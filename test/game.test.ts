import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, STEP, autoplay } from '../src/sim/bot.ts';
import { CARDS, CARD_KEYS, RULES, WAVES, cardText } from '../src/sim/data.ts';
import type { CardKey, EnemyKey, Side } from '../src/sim/data.ts';
import { Game } from '../src/sim/game.ts';
import type { Card, Enemy, Target } from '../src/sim/game.ts';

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
    cd: 0, spawnCd: 10, atkAt: -9, hurtAt: -9, jumped: false,
  };
  g.enemies.push(e);
  return e;
}

/** Hra bez vln, s dostatkem rybek. */
function calm(): Game {
  const g = new Game(1);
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
  assert.equal(play(g, 'palisada', { side: 1 }), 'Na této straně už palisáda je');
  assert.equal(play(g, 'rybarna'), null);
  assert.equal(new Set(g.buildings.map((b) => b.x)).size, 5);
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
    else g.leaveShop();
  }
  assert.deepEqual(kinds, ['card', 'card', 'shop']);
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
  assert.equal(CARD_KEYS.length, 20);
  for (const k of CARD_KEYS) {
    assert.notEqual(cardText(k, false), cardText(k, true), k);
    assert.doesNotMatch(cardText(k, true), /undefined|NaN/);
  }
});

test('hra se dá vyhrát a nečinný hráč prohraje', () => {
  const won = Array.from({ length: 30 }, (_, i) => autoplay(new Game(i + 1), BOTS[3])).filter((g) => g.phase === 'won');
  assert.ok(won.length > 5);
  assert.ok(won.every((g) => g.cleared === WAVES.length));
  assert.equal(autoplay(new Game(1), BOTS[0]).phase, 'lost');
});
