// Loužičky po rozpláclých slizech.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/sim/bot.ts';
import { ENEMIES, RULES } from '../src/sim/data.ts';
import type { EnemyKey } from '../src/sim/data.ts';
import { BASE_SETUP, Game } from '../src/sim/game.ts';

function calm(): Game {
  const g = new Game(1, BASE_SETUP);
  g.waveTimer = g.taxTimer = 1e9;
  return g;
}
/** Loužička, která sama nezmizí. */
const puddle = (g: Game, d: number, r: number) => g.puddles.push({ side: 1, d, r, left: 1e9, key: 'velky' });
let id = 50_000;
function slime(g: Game, key: EnemyKey, side: 0 | 1, d: number) {
  const e = { id: id++, key, side, d, pd: d, hp: 1000, max: 1000, atk: 2, mul: 1, cd: 0, spawnCd: 10, atkAt: -9, hurtAt: -9, jumped: false, riders: 0, turn: null };
  g.enemies.push(e);
  return e;
}
const run = (g: Game, seconds: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) g.step(STEP); };

test('po slizu zbude loužička podle jeho velikosti a po čase zmizí', () => {
  const g = calm();
  slime(g, 'zeleny', 1, 500).hp = 0;
  slime(g, 'velky', 0, 600).hp = 0;
  g.step(STEP);
  assert.deepEqual(g.puddles.map((p) => [p.side, p.key]), [[1, 'zeleny'], [0, 'velky']]);
  assert.ok(g.puddles[1].r > g.puddles[0].r);
  run(g, RULES.puddleSeconds - 0.5);
  assert.equal(g.puddles.length, 2);
  run(g, 1);
  assert.equal(g.puddles.length, 0);
});

test('v loužičce slizy lezou pomaleji, skokani ji přeskočí a na druhou stranu nepůsobí', () => {
  for (const [key, side, slow] of [['zeleny', 1, true], ['kral', 1, true], ['skokan', 1, false], ['zeleny', 0, false]] as const) {
    const g = calm();
    puddle(g, 600, 200);
    const e = slime(g, key, side, 650);
    run(g, 1);
    const want = ENEMIES[key].speed * (slow ? RULES.puddleSlow : 1);
    assert.ok(Math.abs(650 - e.d - want) < 0.01, `${key} ${side}: ${650 - e.d}`);
  }
});

test('v loužičce slizy i pomaleji útočí, víc loužiček ani smetana se nesčítají', () => {
  const hits = (setup: (g: Game) => void): number => {
    const g = calm();
    setup(g);
    slime(g, 'zeleny', 1, 295);
    run(g, 20);
    return (100 - g.walls[1][0].hp) / 2;
  };
  const dry = hits(() => undefined);
  const wet = hits((g) => puddle(g, 295, 30));
  assert.ok(Math.abs(wet / dry - RULES.puddleSlow) < 0.06, `${wet} / ${dry}`);
  assert.equal(hits((g) => { puddle(g, 295, 30); puddle(g, 300, 40); }), wet);
  const cream = hits((g) => { g.cream[1] = 99; });
  assert.equal(hits((g) => { g.cream[1] = 99; puddle(g, 295, 30); }), cream);
});

test('loužičky se uloží s hrou a hra z verze bez nich se načte', () => {
  const g = calm();
  puddle(g, 400, 30);
  const saved = JSON.parse(JSON.stringify(g.save()));
  assert.deepEqual(Game.load(saved)!.puddles, g.puddles);
  delete saved.puddles;
  assert.deepEqual(Game.load(saved)!.puddles, []);
});
