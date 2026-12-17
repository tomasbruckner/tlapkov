import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, STEP, autoplay } from '../src/sim/bot.ts';
import { CARDS, CARD_KEYS, GEO, LEVELS, RULES, UNLOCKS, cardText } from '../src/sim/data.ts';
import { WAVE_COUNT } from '../src/sim/encounters.ts';
import type { CardKey, EnemyKey, Side } from '../src/sim/data.ts';
import { BASE_SETUP, Game } from '../src/sim/game.ts';
import type { Card, Enemy, Setup, Target } from '../src/sim/game.ts';

let cardId = 10_000;
/** Dá kartu do ruky a hned ji zahraje. */
function play(g: Game, key: CardKey, target?: Target, up = false): string | null {
  const card: Card = { id: cardId++, key, up };
  g.hand.push(card);
  const no = g.play(card.id, target);
  if (no) g.hand.splice(g.hand.indexOf(card), 1);
  return no;
}

const run = (g: Game, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) g.step(STEP);
};

function slime(g: Game, key: EnemyKey, side: Side, d: number, hp = 1000): Enemy {
  const e: Enemy = {
    id: cardId++, key, side, d, pd: d, hp, max: hp, atk: 2, mul: 1,
    cd: 0, spawnCd: 10, atkAt: -9, hurtAt: -9, jumped: false, riders: 0, turn: null,
  };
  g.enemies.push(e);
  return e;
}

/** Hra bez vln, s dostatkem rybek. */
function calm(setup?: Setup): Game {
  const g = new Game(1, setup);
  g.gold = 1000;
  g.waveTimer = 1e9;
  g.taxTimer = 1e9;
  return g;
}

test('stejné číslo hry dá stejný průběh', () => {
  const a = autoplay(new Game(42), BOTS[3]);
  const b = autoplay(new Game(42), BOTS[3]);
  assert.deepEqual([a.phase, a.time, a.gold, a.stats], [b.phase, b.time, b.gold, b.stats]);
});

test('daň = základ + volné obyvatelky + rybárny a obránkyně ji snižují', () => {
  const g = calm();
  assert.equal(g.tax, 7);
  play(g, 'drapalka', { side: 0 });
  assert.equal(g.tax, 6);
  play(g, 'rybarna');
  assert.equal(g.tax, 8);
  const before = g.gold;
  g.taxTimer = 0.01;
  run(g, 0.1);
  assert.equal(g.gold, before + 8);
});

test('bez volné obyvatelky nejde poslat další obránkyni', () => {
  const g = calm();
  for (let i = 0; i < 5; i++) assert.equal(play(g, 'drapalka', { side: 0 }), null);
  assert.equal(play(g, 'drapalka', { side: 0 }), 'Žádná volná obyvatelka');
  play(g, 'domek');
  assert.equal(g.free, 3);
});

test('budovy a Šanta mizí z balíčku, ostatní karty se vrací', () => {
  const g = calm();
  const n = g.allCards().length;
  play(g, 'domek');
  play(g, 'santa');
  assert.equal(g.allCards().length, n);
  play(g, 'brigada');
  assert.equal(g.allCards().length, n + 1);
});

test('město má omezený počet míst a palisáda přidá dvě', () => {
  const g = calm();
  for (let i = 0; i < RULES.slots; i++) assert.equal(play(g, 'rybarna'), null);
  assert.equal(play(g, 'rybarna'), 'Ve městě není místo');
  assert.equal(play(g, 'palisada', { side: 1 }), null);
  assert.equal(play(g, 'rybarna'), null);
  assert.equal(new Set(g.buildings.map((b) => b.x)).size, 5);
});

test('na každé straně jdou dvě palisády, každá další je dražší', () => {
  const g = calm();
  const card = (): Card => ({ id: cardId++, key: 'palisada', up: false });
  assert.equal(g.cost(card()), CARDS.palisada.cost);
  assert.equal(play(g, 'palisada', { side: 1 }), null);
  assert.equal(g.cost(card()), CARDS.palisada.cost + RULES.palisadeStep);
  assert.equal(play(g, 'palisada', { side: 1 }), null);
  assert.equal(play(g, 'palisada', { side: 1 }), 'Na této straně už jsou všechny hradby');
  assert.deepEqual(g.walls[1].map((w) => w.d), [...GEO.walls]);
  assert.equal(g.openSlots(1).length, 6);
  // Obránkyně jde poslat ke konkrétní hradbě.
  play(g, 'drapalka', { side: 1, ring: 1 });
  assert.equal(g.units[0].wall, g.walls[1][1]);
});

test('budova za padlou hradbou je zavřená, dokud ji po vlně neopraví', () => {
  const g = calm();
  play(g, 'palisada', { side: 1 });
  const x = GEO.ringSlots[1][0];
  play(g, 'rybarna', { side: 1, x });
  const tax = g.tax;
  const wall = g.walls[1][1];
  slime(g, 'zeleny', 1, wall.d + 30).atk = 999;
  run(g, 1.2);
  assert.equal(wall.up, false);
  assert.equal(g.working(g.buildings[0]), false);
  assert.equal(g.tax, tax - CARDS.rybarna.value[0]);
  g.enemies = [];
  g.wave = 1;
  run(g, 0.1);
  assert.equal(g.working(g.buildings[0]), true);
});

test('budovu jde postavit na zvolené volné místo', () => {
  const g = calm();
  const [x] = g.openSlots(1);
  assert.equal(play(g, 'domek', { side: 1, x }), null);
  assert.equal(g.buildings[0].x, x);
  assert.equal(play(g, 'rybarna', { side: 1, x }), 'Tady už budova stojí');
  assert.equal(play(g, 'rybarna', { side: 1, x: 5 }), 'Tady stavět nejde');
  play(g, 'rybarna', { side: 1 });
  assert.equal(play(g, 'rybarna', { side: 1 }), 'Na této straně není místo');
  assert.equal(play(g, 'rybarna'), null, 'bez místa se postaví na první volné');
});

test('věž blíž hradbě dostřelí dál', () => {
  const g = calm();
  const [near, far] = [...g.openSlots(1)].sort((a, b) => a - b);
  play(g, 'vez', { side: 1, x: near });
  play(g, 'vez', { side: 1, x: far });
  const [a, b] = g.buildings;
  assert.ok(g.reach(b) > g.reach(a));
  const e = slime(g, 'zeleny', 1, (g.reach(a) + g.reach(b)) / 2);
  assert.deepEqual([g.inReach(a).length, g.inReach(b)], [0, [e]]);
});

test('postavenou budovu jde dvakrát vylepšit', () => {
  const g = calm();
  play(g, 'domek', { side: 0 });
  const b = g.buildings[0];
  const people = g.citizens;
  const gold = g.gold;
  const cost = g.upgradeCost(b)!;
  assert.equal(cost, Math.ceil(CARDS.domek.cost * RULES.upgradeBase));
  assert.equal(g.upgrade(b.x), null);
  assert.equal(g.gold, gold - cost);
  assert.equal(g.citizens, people + CARDS.domek.value[1] - CARDS.domek.value[0]);
  assert.equal(g.upgrade(b.x), null);
  assert.equal(b.level, RULES.buildingTop);
  assert.equal(g.upgrade(b.x), 'Budova je na nejvyšším stupni');
  assert.equal(g.upgrade(12345), 'Tady žádná budova není');
  g.gold = CARDS.rybarna.cost;
  play(g, 'rybarna', { side: 1 }, true);
  assert.equal(g.buildings[1].level, 1, 'vylepšená karta postaví budovu rovnou na 1. stupni');
  assert.equal(g.upgrade(g.buildings[1].x), 'Málo rybek');
});

test('nové budovy: Knihovna, Kovárna, Sběrna, Stodola, Tržiště, Ošetřovna', () => {
  const g = calm();
  play(g, 'knihovna', { side: 0 });
  const hand = g.hand.length;
  run(g, CARDS.knihovna.value[0] + 0.1);
  assert.equal(g.hand.length, hand + 1, 'Knihovna dobrala');

  play(g, 'sberna', { side: 0 });
  slime(g, 'zeleny', 1, 700, 1);
  slime(g, 'zeleny', 1, 700, 1);
  let gold = g.gold;
  play(g, 'sul', { side: 1 });
  assert.equal(g.gold, gold - CARDS.sul.cost + 2 * CARDS.sberna.value[0]);

  play(g, 'stodola', { side: 1 });
  gold = g.gold;
  const cards = g.hand.length;
  g.drawTimer = 0;
  g.redraw();
  assert.equal(g.gold, gold + cards * CARDS.stodola.value[0]);

  const before = g.tax;
  const [x] = g.openSlots(1);
  play(g, 'trziste', { side: 1, x });
  const next = g.neighbors(g.buildings.at(-1)!).length;
  assert.ok(next >= 1);
  assert.equal(g.tax, before + next * CARDS.trziste.value[0]);
});

test('Kovárna vylepší po vlně kartu a Ošetřovna léčí i v boji', () => {
  const g = calm();
  play(g, 'kovarna', { side: 0 });
  play(g, 'osetrovna', { side: 1 });
  play(g, 'drapalka', { side: 1 });
  run(g, 2);
  const u = g.units[0];
  u.hp = 10;
  slime(g, 'zeleny', 1, 760);
  run(g, 1);
  assert.ok(u.hp >= 10 + CARDS.osetrovna.value[0] * 0.9);
  const plain = g.allCards().filter((c) => !c.up).length;
  g.enemies = [];
  g.wave = 1;
  run(g, 0.1);
  assert.equal(g.allCards().filter((c) => !c.up).length, plain - 1);
});

test('Balista míří na největší sliz a dostřelí dál než věž', () => {
  const g = calm();
  const [x] = g.openSlots(1);
  play(g, 'balista', { side: 1, x });
  const b = g.buildings[0];
  assert.equal(g.reach(b), Math.abs(x) + GEO.towerRange + RULES.balistaRange);
  const small = slime(g, 'zeleny', 1, 400, 30);
  const big = slime(g, 'zeleny', 1, g.reach(b) - 5, 300);
  run(g, 0.1);
  assert.equal(big.hp, 300 - CARDS.balista.value[0]);
  assert.equal(small.hp, 30);
});

test('dobrání stojí rybku za sekundu a po časovači je zdarma', () => {
  const g = new Game(1);
  g.gold = 30;
  run(g, 5);
  assert.equal(g.redrawCost, 15);
  g.redraw();
  assert.equal(g.gold, 15);
  assert.equal(g.hand.length, RULES.handSize);
  g.gold = 0;
  assert.equal(g.redraw(), 'Málo rybek');
  play(g, 'brigada');
  g.drawTimer = 0;
  assert.equal(g.redraw(), null);
});

test('karty se při dobírání neztrácejí ani nemnoží', () => {
  const g = calm();
  const ids = () => g.allCards().map((c) => c.id).sort((a, b) => a - b);
  const before = ids();
  for (let i = 0; i < 20; i++) g.redraw();
  assert.deepEqual(ids(), before);
});

test('slizy útočí nejdřív na přední řadu, skokan na střelkyně', () => {
  const g = calm();
  play(g, 'stitonoska', { side: 1 });
  play(g, 'lucistnice', { side: 1 });
  run(g, 2);
  slime(g, 'zeleny', 1, 300);
  run(g, 1.2);
  const [tank, archer] = g.units;
  assert.ok(tank.hp < tank.max);
  assert.equal(archer.hp, archer.max);
  g.enemies = [];
  slime(g, 'skokan', 1, 300);
  run(g, 1.5);
  assert.ok(archer.hp < archer.max);
});

test('kyselý sliz dává hradbě dvojnásobek', () => {
  const g = calm();
  slime(g, 'zeleny', 0, 295);
  slime(g, 'kysely', 1, 295);
  run(g, 0.5);
  assert.equal(g.walls[0][0].hp, 98);
  assert.equal(g.walls[1][0].hp, 96);
});

test('dělivý sliz se rozpadne na dva malé', () => {
  const g = calm();
  slime(g, 'delivy', 0, 500, 5);
  play(g, 'sul', { side: 0 });
  assert.deepEqual(g.enemies.map((e) => e.key), ['maly', 'maly']);
});

test('Král Sliz vypouští malé slizy', () => {
  const g = calm();
  slime(g, 'kral', 1, 600);
  run(g, 10.2);
  assert.equal(g.enemies.filter((e) => e.key === 'maly').length, 2);
});

test('po pádu hradby obránkyně přejdou na druhou stranu a slizy jdou na radnici', () => {
  const g = calm();
  play(g, 'lucistnice', { side: 0 });
  run(g, 2);
  g.walls[0][0].hp = 1;
  slime(g, 'zeleny', 0, 295);
  run(g, 1);
  assert.equal(g.walls[0][0].up, false);
  assert.equal(g.units[0].wall.side, 1);
  assert.equal(play(g, 'drapalka', { side: 0 }), 'Hradba je zbořená');
  run(g, 10);
  assert.ok(g.hall < RULES.hallHp);
  run(g, 60);
  assert.equal(g.phase, 'lost');
});

test('z palisády ustoupí k vnitřní hradbě na stejné straně', () => {
  const g = calm();
  play(g, 'palisada', { side: 0 });
  play(g, 'lucistnice', { side: 0 });
  assert.equal(g.units[0].wall.outer, true);
  run(g, 3);
  g.walls[0][1].hp = 1;
  slime(g, 'zeleny', 0, 475);
  run(g, 0.5);
  assert.equal(g.units[0].wall, g.walls[0][0]);
});

test('odražená vlna opraví hradby a nabídne odměnu', () => {
  const g = new Game(3);
  g.callWave();
  assert.equal(g.gold, RULES.startGold + 30);
  g.walls[0][0].hp = 50;
  g.walls[1][0].hp = 0;
  g.walls[1][0].up = false;
  g.enemies = [];
  run(g, 0.1);
  assert.equal(g.walls[0][0].hp, 70);
  assert.equal(g.walls[1][0].hp, 30);
  assert.equal(g.phase, 'choice');
  assert.ok(g.choice?.kind === 'card' && new Set(g.choice.options).size === 3);
  const n = g.allCards().length;
  g.pickCard(0);
  assert.equal(g.allCards().length, n + 1);
  assert.equal(g.choice?.kind, 'path');
  g.pickPath(0);
  assert.equal(g.phase, 'play');
});

test('dvě vlny najednou dají obě sady odměn', () => {
  const g = new Game(3);
  g.callWave();
  g.callWave();
  g.enemies = [];
  run(g, 0.1);
  const kinds: string[] = [];
  while (g.choice) {
    kinds.push(g.choice.kind);
    if (g.choice.kind === 'card') g.pickCard(null);
    else if (g.choice.kind === 'path') g.pickPath(0);
    else g.leaveShop();
  }
  assert.deepEqual(kinds, ['card', 'card', 'shop', 'path']);
});

test('vylepšení a odstranění karty', () => {
  const g = calm();
  g.choice = { kind: 'improve', wave: 3 };
  g.phase = 'choice';
  const card = g.allCards()[0];
  g.improve(card.id, 'up');
  assert.equal(card.up, true);
  assert.equal(g.phase, 'play');
  g.choice = { kind: 'improve', wave: 6 };
  g.improve(card.id, 'remove');
  assert.ok(!g.allCards().includes(card));
});

test('Povolávací rozkaz dobírá jen obránkyně', () => {
  const g = calm();
  g.discard.push(...g.hand.splice(0));
  play(g, 'rozkaz');
  assert.equal(g.hand.length, 2);
  assert.ok(g.hand.every((c) => CARDS[c.key].type === 'obrana'));
});

test('každá karta má text pro základní i vylepšenou verzi a ty se liší', () => {
  assert.equal(CARD_KEYS.length, 47);
  for (const k of CARD_KEYS) {
    assert.notEqual(cardText(k, false), cardText(k, true), k);
    assert.doesNotMatch(cardText(k, true), /undefined|NaN/);
  }
});

test('hra se dá vyhrát a nečinný hráč prohraje', () => {
  const won = Array.from({ length: 30 }, (_, i) => autoplay(new Game(i + 1), BOTS[3])).filter((g) => g.phase === 'won');
  assert.ok(won.length > 5);
  assert.ok(won.every((g) => g.cleared === WAVE_COUNT));
  assert.equal(autoplay(new Game(1), BOTS[0]).phase, 'lost');
});

// ---------- Odemykané karty, rádkyně a vůdkyně ----------

const EVERYTHING = UNLOCKS.map((u) => u.key);

test('Šermířka jde do první řady a Trubačka zrychlí ostatní u hradby', () => {
  const hits = (key?: CardKey) => {
    const g = calm();
    play(g, 'sermirka', { side: 1 });
    if (key) play(g, key, { side: 1 });
    run(g, 2);
    const e = slime(g, 'zeleny', 1, 300);
    run(g, 10);
    return Math.round((e.max - e.hp) / 8);
  };
  assert.equal(hits(), 10);
  assert.equal(hits('trubacka'), 14);
});

test('Přehlídka platí za obránkyně a Kasička za ušetřené rybky', () => {
  const g = calm();
  assert.equal(play(g, 'prehlidka'), 'Nemáš žádnou obránkyni');
  play(g, 'drapalka', { side: 0 });
  play(g, 'drapalka', { side: 1 });
  const before = g.gold;
  play(g, 'prehlidka');
  assert.equal(g.gold, before - CARDS.prehlidka.cost + 2);
  play(g, 'kasicka');
  g.gold = 39;
  assert.equal(g.tax, 2 + 3 + 3);
  g.gold = 500;
  assert.equal(g.tax, 2 + 3 + 5);
});

test('Svačinka vyléčí obránkyně u jedné hradby, ale ne nad maximum', () => {
  const g = calm();
  play(g, 'stitonoska', { side: 0 });
  play(g, 'drapalka', { side: 0 });
  assert.equal(play(g, 'svacinka', { side: 0 }), 'Nikdo tu není zraněný');
  assert.equal(play(g, 'svacinka', { side: 1 }), 'U hradby nikdo není');
  g.units[0].hp = 10;
  g.units[1].hp = 25;
  assert.equal(play(g, 'svacinka', { side: 0 }), null);
  assert.deepEqual(g.units.map((u) => u.hp), [30, 30]);
});

test('Smetana zpomalí pohyb i útok jen na jedné straně a jen na chvíli', () => {
  const g = calm();
  const a = slime(g, 'zeleny', 0, 700);
  const b = slime(g, 'zeleny', 1, 700);
  play(g, 'smetana', { side: 0 });
  run(g, 4);
  assert.ok(Math.abs(700 - a.d - 60) < 2);
  assert.ok(Math.abs(700 - b.d - 120) < 2);
  run(g, 5);
  assert.equal(g.cream[0], 0);
});

test('Zvědka zdvojnásobí odměnu za dřívější vlnu a Švadlena přidá kartu do ruky', () => {
  const g = new Game(1);
  g.advisors.push('zvedka', 'svadlena');
  assert.equal(g.earlyBonus, 60);
  g.gold = 100;
  g.redraw();
  assert.equal(g.hand.length, 6);
});

test('Generálka Líza zrychlí obránkyně na obou stranách a vyléčí je', () => {
  const g = calm({ ...BASE_SETUP, leader: 'liza' });
  assert.ok(g.allCards().some((c) => c.key === 'rozkaz'));
  g.leaderTimer = 0;
  assert.equal(g.useLeader(), 'Nemáš koho svolat');
  play(g, 'drapalka', { side: 0 });
  play(g, 'drapalka', { side: 1 });
  g.units[0].hp = 5;
  assert.equal(g.useLeader(), null);
  assert.equal(g.units[0].hp, 15);
  assert.deepEqual(g.walls.flat().map((w) => w.meow), [8, 8]);
  assert.equal(g.leaderTimer, RULES.leaderPeriod);
});

test('zamčené karty a rádkyně se nenabízejí, odemčené ano', () => {
  const offered = (setup: Setup) => {
    const seen = new Set<string>();
    for (let seed = 1; seed <= 120; seed++) {
      const g = new Game(seed, setup);
      for (let i = 0; i < 4; i++) g.callWave();
      g.enemies = [];
      g.step(STEP);
      while (g.choice) {
        const c = g.choice;
        if (c.kind === 'card') { c.options.forEach((k) => seen.add(k)); g.pickCard(null); }
        else if (c.kind === 'advisor') { c.options.forEach((k) => seen.add(k)); g.pickAdvisor(0); }
        else if (c.kind === 'shop') { c.options.forEach((o) => seen.add(o.key)); g.leaveShop(); }
        else if (c.kind === 'path') g.pickPath(0);
        else if (c.kind === 'event') { g.pickEvent(1); g.leaveEvent(); }
        else g.improve(null);
      }
    }
    return seen;
  };
  const base = offered(BASE_SETUP);
  const all = offered({ ...BASE_SETUP, unlocked: EVERYTHING });
  for (const u of UNLOCKS) {
    if (u.kind === 'leader' || u.kind === 'training') continue;
    assert.ok(!base.has(u.key), u.key);
    assert.ok(all.has(u.key), u.key);
  }
});

test('stupně obtížnosti se sčítají', () => {
  const top = new Game(1, { ...BASE_SETUP, level: LEVELS.length });
  const { enemyHp, enemyAtk, shopPrice } = top.mods;
  assert.deepEqual({ enemyHp, enemyAtk, shopPrice }, { enemyHp: 1.2, enemyAtk: 1.1, shopPrice: 45 });
  top.callWave();
  assert.ok(Math.abs(top.enemies[0].hp - 14.4) < 1e-9);
  assert.ok(Math.abs(top.enemies[0].atk - 2.2) < 1e-9);
  assert.equal(new Game(1).mods.enemyHp, 1);
});
