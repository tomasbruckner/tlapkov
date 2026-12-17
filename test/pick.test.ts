import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/sim/game.ts';
import type { Unit } from '../src/sim/game.ts';
import { framed, goal } from '../src/ui/pick.ts';

/** Hra s palisádou vlevo. U hradby i u palisády stojí po dvou. */
function town() {
  const g = new Game(1);
  const give = (key: 'drapalka' | 'palisada', ring?: number) => {
    g.gold = 999;
    g.citizens = 20;
    const card = { ...g.hand[0], id: 9000 + g.time + Math.random(), key, up: false };
    g.hand.push(card);
    assert.equal(g.play(card.id, { side: 0, ring }), null);
  };
  give('drapalka');
  give('drapalka');
  give('palisada');
  give('drapalka', 1);
  give('drapalka', 1);
  const [inner, outer] = g.walls[0];
  for (const u of g.units) u.atPost = true;
  const at = (w: object) => g.units.filter((u) => u.wall === w);
  return { g, inner, outer, at };
}
const ids = (units: Unit[]) => new Set(units.map((u) => u.id));

test('klik na obránkyni u druhé hradby pošle vybrané k ní, i mezi hradbou a palisádou', () => {
  const { g, inner, outer, at } = town();
  assert.deepEqual([at(inner).length, at(outer).length], [2, 2]);
  assert.equal(goal(g.units, ids(at(inner)), at(outer)[0], inner), outer);
  assert.equal(goal(g.units, ids(at(outer)), at(inner)[0], outer), inner);
  assert.equal(goal(g.units, ids(at(outer)), null, inner), inner);
});

test('klik u vlastní hradby jen mění výběr a bez výběru se nikam nejde', () => {
  const { g, inner, outer, at } = town();
  assert.equal(goal(g.units, ids([at(inner)[0]]), at(inner)[1], inner), null);
  assert.equal(goal(g.units, new Set(), at(outer)[0], outer), null);
});

test('výběr od obou hradeb se klikem na jednu sejde u ní a kdo probíhá kolem, cíl nemění', () => {
  const { g, inner, outer, at } = town();
  assert.equal(goal(g.units, ids(g.units), at(outer)[0], outer), outer);
  const runner = at(outer)[0];
  runner.atPost = false;
  assert.equal(goal(g.units, ids(at(inner)), runner, inner), inner);
});

test('rámeček vybere jen ty, jejichž střed zabral, a jde táhnout na všechny strany', () => {
  const spots = [10, 20, 30, 40].map((x, i) => ({ id: i, x, top: 100, bottom: 180 }));
  assert.deepEqual(framed(spots, { x0: 5, y0: 150, x1: 25, y1: 300 }), [0, 1]);
  assert.deepEqual(framed(spots, { x0: 45, y0: 120, x1: 25, y1: 50 }), [2, 3]);
  assert.deepEqual(framed(spots, { x0: 0, y0: 0, x1: 99, y1: 90 }), []);
});
