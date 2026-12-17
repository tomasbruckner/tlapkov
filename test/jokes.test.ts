import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trIn } from '../src/i18n.ts';
import { GEO } from '../src/sim/data.ts';
import type { DecorKey } from '../src/sim/data.ts';
import { CLOUDS, JOKES, Jokes, SPOTS, cloud, jokeAt } from '../src/ui/jokes.ts';
import type { Click, JokeKey } from '../src/ui/jokes.ts';

const ALL: DecorKey[] = ['kasna', 'kote'];
/** Klik na místo ve světových jednotkách v okně dané velikosti. */
const at = (x: number, y: number, part: Partial<Click> = {}, W = 1200, ground = 520): Click => {
  const S = W / 1500;
  return { x, y, px: W / 2 + x * S, py: ground + y * S, S, W, ground, t: 0, decors: ALL, folk: [], ...part };
};
const keys = Object.keys(JOKES) as JokeKey[];

test('bez jediné ozdoby je na bojišti aspoň pět vtípků a každý má co říct v obou jazycích', () => {
  assert.ok(keys.filter((k) => !JOKES[k].needs).length >= 5);
  for (const k of keys) {
    assert.ok(JOKES[k].lines.length >= 2, k);
    for (const s of JOKES[k].lines) assert.notEqual(trIn('en', s), s);
  }
});

test('každý vtípek jde najít, ty s výzdobou jen s ní', () => {
  for (const [W, ground] of [[1200, 520], [800, 390]]) {
    const c = cloud(2, 0, W, ground);
    const spots: Record<JokeKey, Click> = {
      spacka: at(SPOTS.spacka.x, SPOTS.spacka.y, {}, W, ground), studna: at(SPOTS.studna.x, SPOTS.studna.y, {}, W, ground),
      ukazatel: at(SPOTS.ukazatel.x, SPOTS.ukazatel.y, {}, W, ground), rybka: at(SPOTS.rybka.x, SPOTS.rybka.y, {}, W, ground),
      kote: at(SPOTS.kote.x, SPOTS.kote.y, {}, W, ground), radnice: at(10, -30, {}, W, ground),
      obyvatelka: at(62, -20, { folk: [{ x: 60 }] }, W, ground),
      mrak: at((c.x - W / 2) / (W / 1500), (c.y - ground) / (W / 1500), {}, W, ground),
    };
    for (const k of keys) {
      assert.equal(jokeAt(spots[k])?.key, k, `${k} v okně ${W}`);
      if (JOKES[k].needs) assert.notEqual(jokeAt({ ...spots[k], decors: [] })?.key, k);
    }
  }
  assert.equal(jokeAt(at(480, -20)), null);
});

test('vtípky na kopci neleží na místech budov, u šipek ani tam, kde stojí obránkyně', () => {
  const slots = [...GEO.innerSlots, ...GEO.ringSlots.flat().flatMap((d) => [-d, d])];
  for (const k of ['spacka', 'studna', 'ukazatel'] as const) {
    const { x, y } = SPOTS[k];
    // Budova se chytá do výšky 110, obránkyně kolem výšky 40 a šipka je nad hradbou ve výšce 158.
    for (const s of slots) assert.ok(Math.abs(x - s) >= 32 || y < -110, `${k} a místo ${s}`);
    for (const w of GEO.walls.flatMap((d) => [-d, d])) assert.ok(Math.hypot(x - w, y + 158) > 20 / (800 / 1500) + 10, `${k} a šipka ${w}`);
  }
});

test('opakované klikání prochází věty dokola a mraky zůstávají na obloze', () => {
  const jokes = new Jokes();
  const { lines } = JOKES.studna;
  const found = { key: 'studna', i: 0, x: 0, y: 0 } as const;
  assert.deepEqual(Array.from({ length: lines.length + 1 }, () => jokes.hit(found)), [...lines, lines[0]]);
  for (let i = 0; i < CLOUDS; i++) for (const t of [0, 100, 5000]) assert.ok(cloud(i, t, 800, 390).y < 390 * 0.6);
});
