import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVELS, UNLOCKS } from '../src/sim/data.ts';
import {
  NEW_PROGRESS, addWaves, finishGame, hasLeader, nextUnlock, openLevels, parseProgress, unlockedKeys,
} from '../src/sim/progress.ts';

test('hvězdičky: jedna za vlnu a pět za výhru', () => {
  let p = addWaves(NEW_PROGRESS, 7);
  p = finishGame(p, { won: false, level: 1, cleared: 7, time: 500 });
  assert.deepEqual([p.stars, p.games, p.wins, p.bestWave, p.fastest], [7, 1, 0, 7, null]);
  p = finishGame(addWaves(p, 10), { won: true, level: 1, cleared: 10, time: 640 });
  assert.deepEqual([p.stars, p.games, p.wins, p.bestWave, p.fastest], [22, 2, 1, 10, 640]);
  p = finishGame(p, { won: true, level: 1, cleared: 10, time: 700 });
  assert.equal(p.fastest, 640);
});

test('další stupeň odemkne jen výhra na nejvyšším otevřeném', () => {
  const win = (p: typeof NEW_PROGRESS, level: number) => finishGame(p, { won: true, level, cleared: 10, time: 600 });
  assert.equal(openLevels(NEW_PROGRESS), 1);
  let p = win(NEW_PROGRESS, 1);
  assert.equal(openLevels(p), 2);
  p = win(p, 1);
  assert.equal(openLevels(p), 2);
  for (let l = 2; l <= LEVELS.length; l++) p = win(p, l);
  assert.equal(openLevels(p), LEVELS.length);
});

test('věci se odemykají přesně na své hranici', () => {
  const first = UNLOCKS[0];
  assert.deepEqual(unlockedKeys({ ...NEW_PROGRESS, stars: first.stars - 1 }), []);
  assert.deepEqual(unlockedKeys({ ...NEW_PROGRESS, stars: first.stars }), [first.key]);
  assert.equal(nextUnlock(0), first);
  assert.equal(nextUnlock(1e6), undefined);
  assert.ok(UNLOCKS.every((u, i) => !i || u.stars > UNLOCKS[i - 1].stars));
  assert.equal(hasLeader(NEW_PROGRESS, 'micka'), true);
  assert.equal(hasLeader(NEW_PROGRESS, 'liza'), false);
  assert.equal(hasLeader({ ...NEW_PROGRESS, stars: 100 }, 'liza'), true);
});

test('uložený postup se načte beze změny a poškozený hru nerozbije', () => {
  const p = { stars: 104, games: 12, wins: 3, bestWave: 10, fastest: 611.5, beaten: 2, level: 3, leader: 'liza' as const };
  assert.deepEqual(parseProgress(JSON.stringify(p)), p);
  for (const bad of [null, '', '{', 'null', '[]', '5', '{"stars":"x","leader":"toString","level":99}']) {
    assert.deepEqual(parseProgress(bad), NEW_PROGRESS, String(bad));
  }
  // Nedá se zvolit nic, co ještě není odemčené.
  const cheat = parseProgress('{"stars":3,"level":5,"leader":"liza"}');
  assert.deepEqual([cheat.level, cheat.leader], [1, 'micka']);
});
