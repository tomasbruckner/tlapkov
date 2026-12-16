import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/sim/bot.ts';
import { ADVISORS, CARDS, CARD_KEYS, LOANS, RULES, STYLE_KEYS, UNITS, UNLOCKS } from '../src/sim/data.ts';
import type { CardKey, EnemyKey, Side } from '../src/sim/data.ts';
import { Game } from '../src/sim/game.ts';
import type { Card, Enemy, Target } from '../src/sim/game.ts';

let cardId = 50_000;
const card = (key: CardKey, up = false): Card => ({ id: cardId++, key, up });

function play(g: Game, key: CardKey, target?: Target, up = false): string | null {
  const c = card(key, up);
  g.hand.push(c);
  const no = g.play(c.id, target);
  if (no) g.hand.splice(g.hand.indexOf(c), 1);
  return no;
}

const run = (g: Game, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) g.step(STEP);
};

function slime(g: Game, side: Side, d: number, hp = 1000, key: EnemyKey = 'zeleny'): Enemy {
  const e: Enemy = {
    id: cardId++, key, side, d, pd: d, hp, max: hp, atk: 0, mul: 1,
    cd: 0, spawnCd: 1e9, atkAt: -9, hurtAt: -9, jumped: false, riders: 0, turn: null,
  };
  g.enemies.push(e);
  return e;
}

function calm(gold = 1000): Game {
  const g = new Game(1);
  g.gold = gold;
  g.waveTimer = 1e9;
  g.taxTimer = 1e9;
  g.hand = [];
  return g;
}
const lost = (e: Enemy) => e.max - e.hp;

test('každý styl má od začátku aspoň tři karty a svou rádkyni', () => {
  for (const s of STYLE_KEYS) {
    const open = CARD_KEYS.filter((k) => CARDS[k].style === s && !UNLOCKS.some((u) => u.key === k));
    assert.ok(open.length >= 3, `${s}: ${open.join()}`);
    assert.equal(Object.values(ADVISORS).filter((a) => a.style === s).length, 1, s);
  }
});

test('Uličnice nezabírá obyvatelku a jde poslat, i když už nikdo volný není', () => {
  const g = calm();
  g.citizens = 1;
  play(g, 'ulicnice', { side: 0 });
  assert.equal(g.free, 1);
  play(g, 'drapalka', { side: 0 });
  assert.equal(g.free, 0);
  assert.equal(play(g, 'drapalka', { side: 0 }), 'Žádná volná obyvatelka');
  assert.equal(play(g, 'ulicnice', { side: 0 }), null);
});

test('Parťačka sílí s každou další u stejné hradby', () => {
  const g = calm();
  g.citizens = 20;
  play(g, 'partacka', { side: 1 });
  run(g, 3);
  const p = g.units[0];
  assert.equal(g.attack(p), UNITS.partacka.atk);
  play(g, 'drapalka', { side: 1 });
  play(g, 'drapalka', { side: 1 });
  play(g, 'drapalka', { side: 0 });
  run(g, 3);
  assert.equal(g.attack(p), UNITS.partacka.atk + 2);
});

test('Žoldnéřka sílí s úsporami, ale jen do stropu', () => {
  const g = calm(100);
  play(g, 'zoldnerka', { side: 1 });
  const u = g.units[0];
  g.gold = 35;
  assert.equal(g.attack(u), UNITS.zoldnerka.atk + 3);
  g.gold = 900;
  assert.equal(g.attack(u), UNITS.zoldnerka.atk + UNITS.zoldnerka.greed!);
});

test('Čarodějka a Čajovna reagují na každý trik, ale ne na jiné karty', () => {
  const g = calm(100);
  play(g, 'carodejka', { side: 1 });
  play(g, 'cajovna');
  run(g, 3);
  const near = slime(g, 1, 700);
  const other = slime(g, 0, 700);
  g.gold = 100;
  play(g, 'brigada');
  assert.equal(lost(near), 0);
  g.gold = 100;
  play(g, 'mnau', { side: 1 });
  assert.equal(lost(near), UNITS.carodejka.spell);
  assert.equal(lost(other), 0);
  assert.equal(g.gold, 100 - CARDS.mnau.cost + CARDS.cajovna.value[0]);
});

test('Ohňostroj sílí s triky zahranými v téže vlně a s další vlnou začíná znovu', () => {
  const g = calm();
  const e = slime(g, 1, 700);
  play(g, 'ohnostroj', { side: 1 });
  assert.equal(lost(e), RULES.fireworkBase);
  const before = lost(e);
  play(g, 'ohnostroj', { side: 1 });
  assert.equal(lost(e) - before, RULES.fireworkBase + CARDS.ohnostroj.value[0]);
  g.callWave();
  assert.equal(g.now(card('ohnostroj'))!.n, RULES.fireworkBase);
});

test('Rána měšcem zasáhne největšího podle úspor a rybky neutratí', () => {
  const g = calm(33);
  const small = slime(g, 1, 500, 50);
  const big = slime(g, 1, 700, 400);
  const c = card('mesec');
  g.hand.push(c);
  const shown = g.now(c)!.n;
  g.play(c.id, { side: 1 });
  assert.equal(g.gold, 33 - CARDS.mesec.cost);
  assert.equal(lost(big), 33 - CARDS.mesec.cost);
  assert.equal(lost(big), shown);
  assert.equal(lost(small), 0);
  g.gold = 500;
  play(g, 'mesec', { side: 1 });
  assert.equal(lost(big), shown + CARDS.mesec.value[0]);
});

test('Nájemné platí za budovy a bez budovy nejde zahrát', () => {
  const g = calm();
  assert.equal(play(g, 'najem'), 'Nemáš žádnou budovu');
  play(g, 'domek');
  play(g, 'vez', { side: 0 });
  const before = g.gold;
  play(g, 'najem');
  assert.equal(g.gold, before - CARDS.najem.cost + 2 * CARDS.najem.value[0]);
});

test('Salva: všechny rány věže dopadnou a po padlém slizu jdou na dalšího', () => {
  const g = calm();
  assert.equal(play(g, 'salva'), 'Nemáš žádnou věž');
  play(g, 'vez', { side: 1 });
  slime(g, 1, 700);
  assert.equal(play(g, 'salva'), 'Žádný sliz není na dostřel');
  g.enemies = [];
  slime(g, 1, 400, 8); // dvě rány po 4
  const second = slime(g, 1, 450);
  play(g, 'salva');
  assert.equal(g.enemies.length, 1);
  assert.equal(lost(second), 3 * CARDS.vez.value[0]);
});

test('Dělostřelkyně: i obyčejná budova střílí na své straně', () => {
  const g = calm();
  play(g, 'domek');
  const side: Side = g.buildings[0].x < 0 ? 0 : 1;
  const e = slime(g, side, 450);
  slime(g, (1 - side) as Side, 450);
  g.step(STEP);
  assert.equal(lost(e), 0);
  g.advisors.push('delostrelkyne');
  g.step(STEP);
  assert.equal(lost(e), ADVISORS.delostrelkyne.value);
  assert.equal(lost(g.enemies[1]), 0);
});

test('Náborářka: za uteklou obránkyni přiběhne Uličnice, za Uličnici už nikdo', () => {
  const g = calm();
  g.advisors.push('naborarka');
  g.walls[1][0].hp = 1e6; // ať hradba nespadne dřív, než Uličnice doběhne
  play(g, 'drapalka', { side: 1 });
  run(g, 3);
  const e = slime(g, 1, 290);
  e.atk = 500;
  g.step(STEP);
  assert.deepEqual(g.units.map((u) => u.key), ['ulicnice']);
  run(g, 4);
  assert.equal(g.units.length, 0);
});

test('Knihovnice půjčí trik zdarma, který se nikdy nedostane do balíčku', () => {
  const g = calm(0);
  g.advisors.push('knihovnice');
  const size = g.allCards().length;
  for (let i = 0; i < 12; i++) {
    g.drawTimer = 0;
    g.redraw();
    const loans = g.hand.filter((c) => c.loan);
    assert.equal(loans.length, 1);
    assert.ok(LOANS.includes(loans[0].key));
    assert.equal(g.cost(loans[0]), 0);
    assert.equal(g.allCards().length, size);
  }
  const loan = g.hand.find((c) => c.loan)!;
  loan.key = 'sul';
  slime(g, 1, 700);
  assert.equal(g.play(loan.id, { side: 1 }), null);
  assert.ok(!g.discard.some((c) => c.loan));
});

test('Bankéřka zlevní karty, jen dokud je dost rybek', () => {
  const g = calm(RULES.bankGold);
  const c = card('vez');
  assert.equal(g.cost(c), CARDS.vez.cost);
  g.advisors.push('bankerka');
  assert.equal(g.cost(c), CARDS.vez.cost - ADVISORS.bankerka.value);
  assert.equal(g.cost(card('brigada')), 0);
  play(g, 'vez', { side: 0 });
  assert.equal(g.gold, RULES.bankGold - CARDS.vez.cost + ADVISORS.bankerka.value);
  assert.equal(g.cost(c), CARDS.vez.cost);
});

test('nabídka drží styl, kterého má hráč nejvíc', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const g = new Game(seed);
    const lead = STYLE_KEYS[seed % STYLE_KEYS.length];
    const key = CARD_KEYS.find((k) => CARDS[k].style === lead)!;
    g.discard.push(card(key), card(key));
    for (let i = 0; i < 4; i++) g.callWave();
    g.enemies = [];
    g.step(STEP);
    while (g.choice) {
      const c = g.choice;
      if (c.kind === 'card') {
        assert.ok(c.options.some((k) => CARDS[k].style === lead), `${seed} ${lead}: ${c.options.join()}`);
        assert.equal(new Set(c.options).size, 3);
        g.pickCard(null);
      } else if (c.kind === 'advisor') {
        assert.ok(c.options.some((a) => ADVISORS[a].style === lead), `${seed} ${lead}: ${c.options.join()}`);
        assert.notEqual(c.options[0], c.options[1]);
        g.pickAdvisor(0);
      } else if (c.kind === 'shop') g.leaveShop();
      else if (c.kind === 'path') g.pickPath(0);
      else if (c.kind === 'event') { g.pickEvent(1); g.leaveEvent(); }
      else g.improve(null);
    }
  }
});
