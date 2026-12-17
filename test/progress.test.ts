import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DECORS, LEVELS, PAW_STARS, UNLOCKS } from '../src/sim/data.ts';
import {
  NEW_PROGRESS, addWaves, finishGame, hasLeader, nextGoal, nextUnlock, openCards, openLevels, parseProgress, toggleCard, townAt, unlockedKeys,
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
  assert.deepEqual(parseProgress(JSON.stringify(p)), { ...p, off: [], feats: [], challenges: [] });
  for (const bad of [null, '', '{', 'null', '[]', '5', '{"stars":"x","leader":"toString","level":99}']) {
    assert.deepEqual(parseProgress(bad), NEW_PROGRESS, String(bad));
  }
  // Nedá se zvolit nic, co ještě není odemčené.
  const cheat = parseProgress('{"stars":3,"level":5,"leader":"liza"}');
  assert.deepEqual([cheat.level, cheat.leader], [1, 'micka']);
});

test('dosavadní odemčení zůstala na svých hranicích, nikdo o nic nepřijde', () => {
  const old = [[6, 'sermirka'], [14, 'svacinka'], [23, 'zvedka'], [33, 'prehlidka'], [44, 'trubacka'], [56, 'smetana'], [69, 'salva'], [83, 'svadlena'], [100, 'liza']];
  for (const [stars, key] of old) assert.ok(UNLOCKS.some((u) => u.key === key && u.stars <= Number(stars)), String(key));
});

test('vždycky je na co sbírat a postup k cíli nikdy neklesne pod nulu', () => {
  const kinds = new Set<string>();
  let last = 0;
  for (let stars = 0; stars < 1000; stars++) {
    const g = nextGoal(stars);
    assert.ok(g.from <= stars && stars < g.to, `${stars}: ${g.from}–${g.to}`);
    assert.ok(g.to >= last);
    last = g.to;
    kinds.add(g.unlock ? 'unlock' : g.decor ? 'decor' : 'paw');
  }
  assert.deepEqual([...kinds], ['unlock', 'decor', 'paw']);
});

test('výzdoba přibývá po jedné a pak zlaté tlapky bez konce', () => {
  const end = DECORS.at(-1)!.stars;
  assert.ok(DECORS[0].stars > UNLOCKS.at(-1)!.stars);
  assert.deepEqual(townAt(DECORS[0].stars - 1), { decors: [], paws: 0 });
  assert.deepEqual(townAt(end), { decors: DECORS.map((d) => d.key), paws: 0 });
  assert.equal(townAt(end + PAW_STARS - 1).paws, 0);
  assert.equal(townAt(end + PAW_STARS * 7).paws, 7);
});

test('na vyšším stupni je za výhru víc hvězdiček, za prohru ne', () => {
  const stars = [5, 6, 7, 8, 9, 11, 13, 15, 17, 19];
  assert.equal(stars.length, LEVELS.length);
  for (let level = 1; level <= LEVELS.length; level++) {
    const r = { level, cleared: 10, time: 600 };
    assert.equal(finishGame(NEW_PROGRESS, { ...r, won: true }).stars, stars[level - 1]);
    assert.equal(finishGame(NEW_PROGRESS, { ...r, won: false }).stars, 0);
  }
});

test('kdo dřív porazil 5. stupeň, nic neztratí a rovnou má otevřený 6.', () => {
  const p = parseProgress('{"stars":412,"games":30,"wins":14,"bestWave":10,"fastest":601,"beaten":5,"level":5,"leader":"roza"}');
  assert.deepEqual([p.stars, p.games, p.wins, p.beaten, p.level, p.leader], [412, 30, 14, 5, 5, 'roza']);
  assert.equal(openLevels(p), 6);
  // Komu chybí 5. stupeň, tomu se nové neotevřou.
  assert.equal(openLevels({ ...p, beaten: 4 }), 5);
});

test('vypnuté karty se do hry nedostanou a se všemi vypnutými je nabídka jako na začátku', () => {
  let p = { ...NEW_PROGRESS, stars: 1000 };
  p = toggleCard(p, 'smetana');
  assert.ok(!unlockedKeys(p).includes('smetana'));
  assert.deepEqual(parseProgress(JSON.stringify(p)).off, ['smetana']);
  assert.deepEqual(toggleCard(p, 'smetana').off, []);
  for (const k of openCards(p.stars)) if (!p.off.includes(k)) p = toggleCard(p, k);
  const locked = new Set<string>(UNLOCKS.flatMap((u) => (u.kind === 'card' ? [u.key] : [])));
  assert.ok(unlockedKeys(p).every((k) => !locked.has(k)));
  // Vypnout jde jen odemčená karta. Základní ne, jinak by nabídka mohla dojít.
  assert.deepEqual(parseProgress('{"stars":60,"off":["domek","katapult","smetana","nic",5]}').off, ['smetana']);
  assert.deepEqual(parseProgress('{"stars":60,"off":"smetana"}').off, []);
});
