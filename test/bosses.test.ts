import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, Bot, STEP } from '../src/sim/bot.ts';
import { BOSSES, BOSS_KEYS, ENEMIES } from '../src/sim/data.ts';
import type { BossKey, EnemyKey, Side, UnitKey } from '../src/sim/data.ts';
import { STAGES, WAVE_COUNT, variants } from '../src/sim/encounters.ts';
import { Game } from '../src/sim/game.ts';
import type { Enemy } from '../src/sim/game.ts';

/** Soukromé části pravidel, které si test potřebuje připravit. */
type Inside = {
  route: unknown[];
  addEnemy(key: EnemyKey, side: Side, d: number, mul: number): void;
  recruit(key: UnitKey, mul: number, up: boolean, wall: unknown): void;
};
const inside = (g: Game) => g as unknown as Inside;

function calm(): Game {
  const g = new Game(1);
  g.waveTimer = 1e9;
  return g;
}

function enemy(g: Game, key: EnemyKey, side: Side, d: number): Enemy {
  inside(g).addEnemy(key, side, d, 1);
  return g.enemies.at(-1)!;
}

const run = (g: Game, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) g.step(STEP);
};

const army = (g: Game, side: Side, ...units: [UnitKey, number][]) => {
  for (const [key, n] of units) for (let i = 0; i < n; i++) inside(g).recruit(key, 1.5, true, g.walls[side][0]);
};

/** Odehraje 10. vlnu s danou obranou, bez karet. */
function finale(boss: BossKey, prepare: (g: Game) => void): Game {
  const g = new Game(1);
  g.wave = g.cleared = WAVE_COUNT - 1;
  inside(g).route[WAVE_COUNT - 1] = { wave: variants(STAGES[WAVE_COUNT - 1])[BOSS_KEYS.indexOf(boss)], reward: null };
  g.citizens = 40;
  prepare(g);
  g.waveTimer = 5;
  for (let i = 0; i < 300 / STEP && g.phase === 'play'; i++) g.step(STEP);
  return g;
}

test('každý boss má svou vlnu a všichni tři chodí podobně často', () => {
  const waves = variants(STAGES[WAVE_COUNT - 1]);
  assert.equal(waves.length, BOSS_KEYS.length);
  waves.forEach((w, i) => {
    assert.equal(w.name, BOSSES[BOSS_KEYS[i]].wave);
    assert.ok([...w.left, ...w.right].some(([k]) => k === BOSS_KEYS[i]));
  });
  const seen: Record<string, number> = {};
  for (let seed = 1; seed <= 600; seed++) {
    const { boss } = new Game(seed);
    seen[boss] = (seen[boss] ?? 0) + 1;
  }
  for (const k of BOSS_KEYS) assert.ok(seen[k] > 150 && seen[k] < 250, `${k}: ${seen[k]}`);
});

test('boss ohlášený na začátku opravdu přijde, i po uložení a načtení', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let g = new Game(seed);
    const { boss } = g;
    g = Game.load(JSON.parse(JSON.stringify(g.save())))!;
    const bot = new Bot(g, BOTS[3]);
    for (let i = 0; i < 1200 / STEP && g.phase !== 'lost' && g.wave < WAVE_COUNT; i++) {
      bot.step(STEP);
      g.step(STEP);
      assert.equal(g.boss, boss);
    }
    if (g.wave === WAVE_COUNT) assert.ok(g.enemies.some((e) => e.key === boss));
  }
});

test('královna plive na hradbu z dálky, přední řada na ni nedosáhne a střelkyně ano', () => {
  const g = calm();
  army(g, 0, ['drapalka', 2]);
  const queen = enemy(g, 'kralovna', 0, 400);
  run(g, 3);
  const hp = queen.hp;
  run(g, 4);
  assert.ok(queen.d > g.walls[0][0].d + 75);
  assert.ok(g.walls[0][0].hp < 100);
  assert.equal(queen.hp, hp);
  assert.ok(g.units.every((u) => u.hp === u.max));
  army(g, 0, ['lucistnice', 1]);
  run(g, 4);
  assert.ok(queen.hp < hp);
});

test('královna se k hradbě nakonec doplazí', () => {
  const g = calm();
  const queen = enemy(g, 'kralovna', 1, 400);
  g.walls[1][0].hp = 1000;
  run(g, 60);
  assert.ok(queen.d - g.walls[1][0].d <= 75);
});

test('osiřelé dvojče zuří a ohlásí to', () => {
  const g = calm();
  const a = enemy(g, 'dvojce', 0, 700);
  const b = enemy(g, 'dvojce', 1, 700);
  run(g, 2);
  assert.equal(g.enraged(b), false);
  const slow = 700 - b.d;
  a.hp = 0;
  g.events.length = 0;
  g.step(STEP);
  assert.ok(g.events.some((e) => e.k === 'rage'));
  assert.equal(g.enraged(b), true);
  const from = b.d;
  run(g, 2);
  assert.ok(Math.abs((from - b.d) / slow - 2) < 0.05);
});

test('každý boss chce jinou přípravu', () => {
  const front = (g: Game) => { for (const s of [0, 1] as const) army(g, s, ['sermirka', 4], ['stitonoska', 2]); };
  const back = (g: Game) => { for (const s of [0, 1] as const) army(g, s, ['lucistnice', 4], ['bomberka', 2]); };
  const oneSided = (g: Game) => {
    army(g, 0, ['drapalka', 2], ['lucistnice', 2]);
    army(g, 1, ['sermirka', 4], ['stitonoska', 2], ['lucistnice', 4], ['bomberka', 1]);
  };
  const result = (prepare: (g: Game) => void) => BOSS_KEYS.map((k) => finale(k, prepare).phase);
  assert.deepEqual(BOSS_KEYS, ['kral', 'kralovna', 'dvojce']);
  assert.deepEqual(result(front), ['won', 'lost', 'won']);
  assert.deepEqual(result(back), ['lost', 'won', 'won']);
  assert.deepEqual(result(oneSided), ['won', 'won', 'lost']);
});

test('na velké slizy klubíčko skoro nepůsobí, ať je to kterýkoli boss', () => {
  for (const k of BOSS_KEYS) assert.ok(ENEMIES[k].heavy);
});
