import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ENEMIES, UNITS } from '../src/sim/data.ts';
import type { EnemyKey, UnitKey } from '../src/sim/data.ts';
import { ATTACKS, STRIKE, drawTrail, force } from '../src/ui/attacks.ts';
import { Coins } from '../src/ui/coins.ts';
import { Effects, MAX_BITS } from '../src/ui/effects.ts';
import { slimeFrame } from '../src/ui/sprites.ts';
import { CROWD, Townsfolk } from '../src/ui/townsfolk.ts';

const KEYS = Object.keys(UNITS) as UnitKey[];

/** Plátno, které jen zapisuje, co se na něj kreslí. */
function recorder(): { c: CanvasRenderingContext2D; log: string[] } {
  const log: string[] = [];
  const c = new Proxy({}, {
    get: (_, name) => (...args: unknown[]) => {
      log.push(`${String(name)}(${args})`);
      return { addColorStop: () => undefined };
    },
    set: (_, name, value) => { log.push(`${String(name)}=${value}`); return true; },
  }) as CanvasRenderingContext2D;
  return { c, log };
}

test('každá obránkyně má vlastní pohyb i stopu útoku', () => {
  assert.deepEqual(Object.keys(ATTACKS).sort(), [...KEYS].sort());
  for (const part of ['body', 'trail'] as const) {
    const looks = KEYS.map((key) => {
      const { c, log } = recorder();
      if (part === 'body') ATTACKS[key].body(c, force(0.3), 0.3);
      else drawTrail(c, key, 0.3);
      return log.join();
    });
    assert.ok(looks.every((l) => l), part);
    assert.equal(new Set(looks).size, KEYS.length, part);
  }
});

test('útok začíná i končí v klidu a stihne se do dalšího', () => {
  assert.equal(force(0), 0);
  assert.equal(force(1), 0);
  assert.equal(force(7), 0);
  assert.ok(force(0.22) > 0.99);
  for (let p = 0; p <= 1; p += 0.01) assert.ok(force(p) >= 0 && force(p) <= 1);
  // Smečka s Trubačkou a Mňau útočí nejrychleji: dvakrát a ještě o 40 %.
  assert.ok(STRIKE <= Math.min(...KEYS.map((k) => UNITS[k].period)) / 2);
});

test('efekty mají strop a samy skončí', () => {
  const fx = new Effects();
  for (let i = 0; i < 60; i++) {
    fx.splat('hrnec', 300, 4, false);
    fx.wallFall(260, false);
    fx.firework(400, -190, '#fff', 0.3, false);
  }
  assert.ok(fx.bits.length <= MAX_BITS);
  fx.build(122, false);
  fx.upgrade(-122, false);
  fx.wallHit(260, false);
  assert.notDeepEqual(fx.stretch(122), [1, 1]);
  for (let i = 0; i < 100; i++) fx.step(0.03);
  assert.equal(fx.bits.length + fx.splats.length, 0);
  assert.deepEqual([fx.stretch(122), fx.stretch(-122), fx.sway(260)], [[1, 1], [1, 1], 0]);
});

test('při omezeném pohybu je kousků málo a nic se netřese', () => {
  const run = (calm: boolean) => {
    const fx = new Effects();
    fx.splat('velky', 300, 4, calm);
    fx.wallFall(260, calm);
    fx.wallHit(-260, calm);
    fx.hallHit(calm);
    fx.build(122, calm);
    fx.step(0.02);
    return { n: fx.bits.length, sway: fx.sway(-260) || fx.sway(0), grow: fx.stretch(122)[1] };
  };
  const still = run(true);
  assert.ok(still.n * 3 < run(false).n);
  assert.deepEqual([still.sway, still.grow], [0, 1]);
});

test('předkreslené snímky: pohyb se opakuje a výjimky se kreslí rovnou', () => {
  const at = (key: EnemyKey, t: number, more = {}) => slimeFrame(key, { t, moving: true, ...more });
  const ids = new Set(Array.from({ length: 500 }, (_, i) => at('zeleny', i * 0.0171)!.id));
  assert.equal(ids.size, 24);
  assert.notEqual(at('zeleny', 1)!.id, at('zeleny', 1, { hurt: true })!.id);
  assert.notEqual(at('zeleny', 1)!.id, at('zeleny', 1, { swing: 0 })!.id);
  assert.notEqual(at('chuva', 1, { riders: 4 })!.id, at('chuva', 1, { riders: 0 })!.id);
  assert.equal(at('hltoun', 1, { prey: {} }), null);
  for (const key of Object.keys(ENEMIES) as EnemyKey[]) if (ENEMIES[key].radius > 40) assert.equal(at(key, 1), null, key);
});

test('na náměstí jsou jen volné obyvatelky a před slizy utečou domů', () => {
  const folk = new Townsfolk();
  const run = (s: number, free: number, danger = false) => { for (let i = 0; i < s * 20; i++) folk.step(0.05, free, danger, () => 0.4); };
  run(1, 0);
  assert.equal(folk.list.length, 0);
  run(1, 3);
  assert.equal(folk.pay().length, 3);
  run(5, 50);
  assert.equal(folk.list.length, CROWD);
  run(6, 1);
  assert.equal(folk.list.length, 1);
  run(3, 5, true);
  assert.equal(folk.list.length, 0);
  // Pauza nikoho nepřidá ani neposune.
  folk.step(0, 5, false);
  assert.equal(folk.list.length, 0);
});

test('rybky doletí k počítadlu a ohlásí se', () => {
  let landed = 0;
  const coins = new Coins(() => { landed++; });
  coins.launch([{ x: 0, y: 0 }, { x: 5, y: 5 }], { x: 100, y: 0 });
  for (let i = 0; i < 40; i++) coins.step(0.05);
  assert.ok(landed >= 1);
  const { c, log } = recorder();
  coins.draw(c);
  assert.equal(log.length, 0);
});
