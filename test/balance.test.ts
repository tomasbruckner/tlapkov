import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS } from '../src/sim/bot.ts';
import { BASE_SETUP } from '../src/sim/game.ts';
import { compare } from '../tools/compare.ts';
import { add, newTally, play } from '../tools/measure.ts';

test('hry rozdělené do dávek dají stejný součet jako najednou', () => {
  const run = (from: number, to: number) => play({ style: BOTS[3], setup: BASE_SETUP, from, to });
  const whole = run(1, 12);
  const sum = newTally();
  for (const part of [run(1, 5), run(6, 6), run(7, 12)]) add(sum, part);
  assert.equal(sum.games, 12);
  for (const k of ['won', 'saves', 'stars', 'lost', 'seen', 'units', 'bosses'] as const) assert.deepEqual(sum[k], whole[k], k);
  assert.ok(Math.abs(sum.time - whole.time) < 1e-6);
});

test('srovnání pozná skutečnou změnu od náhody', () => {
  assert.deepEqual(compare([200, 400], [200, 400]), { points: 0, real: false });
  assert.equal(compare([200, 400], [212, 400]).real, false);
  assert.equal(compare([200, 400], [240, 400]).real, true);
  assert.equal(compare([10, 20], [12, 20]).real, false, 'z mála her se nic nepozná');
  assert.equal(compare([0, 400], [0, 400]).real, false);
  assert.equal(compare([400, 400], [360, 400]).real, true);
});
