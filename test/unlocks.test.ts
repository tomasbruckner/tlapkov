// Karty, rádkyně a vůdkyně z druhé poloviny postupu.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/sim/bot.ts';
import { ADVISORS, CARDS, RULES, UNITS, UNLOCKS } from '../src/sim/data.ts';
import type { AdvisorKey, CardKey, EnemyKey, Side } from '../src/sim/data.ts';
import { BASE_SETUP, Game } from '../src/sim/game.ts';
import type { Card, Enemy, Setup, Target } from '../src/sim/game.ts';

let id = 20_000;
function calm(setup: Partial<Setup> = {}): Game {
  const g = new Game(1, { ...BASE_SETUP, ...setup });
  g.gold = 1000;
  g.waveTimer = g.taxTimer = 1e9;
  return g;
}
function play(g: Game, key: CardKey, target?: Target, up = false): string | null {
  const card: Card = { id: id++, key, up };
  g.hand.push(card);
  const no = g.play(card.id, target);
  if (no) g.hand.splice(g.hand.indexOf(card), 1);
  return no;
}
function slime(g: Game, key: EnemyKey, side: Side, d: number, atk = 2): Enemy {
  const e: Enemy = { id: id++, key, side, d, pd: d, hp: 1000, max: 1000, atk, mul: 1, cd: 0, spawnCd: 10, atkAt: -9, hurtAt: -9, jumped: false, riders: 0, turn: null };
  g.enemies.push(e);
  return e;
}
const run = (g: Game, seconds: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) g.step(STEP); };

test('Kopinice dosáhne dál než Drápalka', () => {
  for (const [key, hits] of [['drapalka', false], ['kopinice', true]] as const) {
    const g = calm();
    play(g, key, { side: 0 });
    run(g, 2);
    const e = slime(g, 'kral', 0, 385);
    run(g, 0.5);
    assert.equal(e.hp < e.max, hits, key);
  }
});

test('Výhodný obchod zdvojnásobí zbylé rybky, nejvýš po strop', () => {
  for (const [gold, up, want] of [[14, false, 20], [100, false, 111], [100, true, 118]] as const) {
    const g = calm();
    g.gold = gold;
    assert.equal(play(g, 'obchod', undefined, up), null);
    assert.equal(g.gold, want);
  }
  const g = calm();
  g.gold = CARDS.obchod.cost;
  assert.equal(play(g, 'obchod'), 'Nemáš ušetřené rybky');
});

test('Katapult zraní víc slizů naráz, jen na své straně a jednou za pár sekund', () => {
  const g = calm();
  play(g, 'katapult', { side: 1 });
  assert.ok(g.buildings[0].x > 0);
  const near = Array.from({ length: 6 }, () => slime(g, 'velky', 1, 470));
  const other = slime(g, 'velky', 0, 470);
  run(g, RULES.katapultPeriod - 0.2);
  const dmg = CARDS.katapult.value[0];
  assert.deepEqual(near.map((e) => 1000 - e.hp).sort(), [0, 0, dmg, dmg, dmg, dmg]);
  assert.equal(other.hp, 1000);
});

test('Ozvěna vrátí poslední odložený trik, ale nikdy sama sebe', () => {
  const g = calm();
  g.hand = [];
  assert.equal(play(g, 'ozvena'), 'Žádný trik není odložený');
  slime(g, 'velky', 0, 600);
  for (const k of ['sul', 'klubicko'] as const) play(g, k, { side: 0 });
  assert.equal(play(g, 'ozvena'), null);
  assert.deepEqual(g.hand.map((c) => c.key), ['klubicko']);
  assert.equal(play(g, 'ozvena', undefined, true), null);
  assert.deepEqual(g.hand.map((c) => c.key), ['klubicko', 'sul']);
  assert.equal(play(g, 'ozvena'), 'Žádný trik není odložený');
  assert.equal(g.allCards().filter((c) => c.key === 'ozvena').length, 2);
});

test('Kapitánka chrání celou hradbu a dvě se nesčítají', () => {
  const lost = (captains: number): number => {
    const g = calm();
    play(g, 'stitonoska', { side: 0 });
    for (let i = 0; i < captains; i++) play(g, 'kapitanka', { side: 0 });
    run(g, 2);
    slime(g, 'zeleny', 0, 295, 10);
    run(g, 0.1);
    return g.units.reduce((n, u) => n + u.max - u.hp, 0);
  };
  const less = 10 * (1 - UNITS.kapitanka.guard!);
  assert.deepEqual([lost(0), lost(1), lost(2)], [10, less, less]);
});

test('Hodinářka zkrátí odpočinek vůdkyně, Hledačka přidá kartu na výběr', () => {
  const g = calm();
  const advise = (a: AdvisorKey) => {
    g.phase = 'choice';
    g.choice = { kind: 'advisor', wave: 4, options: [a] };
    g.pickAdvisor(0);
  };
  advise('hodinarka');
  assert.equal(g.leaderTimer, RULES.leaderPeriod - ADVISORS.hodinarka.value);
  g.leaderTimer = 0;
  g.useLeader();
  assert.equal(g.leaderTimer, RULES.leaderPeriod - ADVISORS.hodinarka.value);
  advise('hledacka');
  g.waveTimer = 0;
  run(g, 0.1);
  g.enemies = [];
  run(g, 0.1);
  assert.ok(g.choice?.kind === 'card' && new Set(g.choice.options).size === 4);
});

test('Stavební den Architektky Rózy opraví hradby a zaplatí za budovy', () => {
  const g = calm({ leader: 'roza' });
  g.leaderTimer = 0;
  assert.equal(g.useLeader(), 'Není co opravit a nemáš žádnou budovu');
  play(g, 'domek');
  play(g, 'rybarna');
  g.walls[0][0].hp = 50;
  g.walls[1][0].hp = 95;
  const { gold } = g;
  assert.equal(g.useLeader(), null);
  assert.equal(g.gold, gold + 2 * RULES.buildGold);
  assert.deepEqual([g.walls[0][0].hp, g.walls[1][0].hp], [50 + RULES.buildHeal, 100]);
  assert.equal(g.useLeader(), 'Vůdkyně ještě odpočívá');
});

test('zamčené věci se v nabídkách neobjeví, ani když je Hledačka', () => {
  const locked = new Set<string>(UNLOCKS.map((u) => u.key));
  const offer = (g: Game) => (g as unknown as { offer(n: number): CardKey[] }).offer(4);
  for (let seed = 1; seed <= 60; seed++) {
    assert.ok(offer(new Game(seed)).every((k) => !locked.has(k)));
  }
});
