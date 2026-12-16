import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, Bot, STEP } from '../src/sim/bot.ts';
import { UNLOCKS } from '../src/sim/data.ts';
import { Game } from '../src/sim/game.ts';

const everything = { level: 2, leader: 'liza' as const, unlocked: UNLOCKS.map((u) => u.key) };

/** Hraje, dokud neplatí podmínka. Bot začíná pokaždé znovu, aby si nic nepamatoval. */
function playUntil(g: Game, stop: (g: Game) => boolean): Game {
  const bot = new Bot(g, BOTS[3]);
  for (let i = 0; i < 3600 / STEP && !stop(g) && g.phase !== 'won' && g.phase !== 'lost'; i++) {
    bot.step(STEP);
    g.step(STEP);
    g.events.length = 0;
  }
  return g;
}
const copy = (g: Game) => Game.load(JSON.parse(JSON.stringify(g.save())));
const summary = (g: Game) => [g.phase, g.time, g.gold, g.hall, g.stats, g.allCards(), g.advisors];

test('obnovená hra dopadne přesně stejně jako nepřerušená', () => {
  for (const [seed, wave] of [[3, 2], [8, 4], [21, 6], [34, 8]]) {
    const g = playUntil(new Game(seed, everything), (x) => x.wave >= wave && x.phase === 'play' && x.enemies.length > 2);
    const twin = copy(g);
    assert.ok(twin, `hra ${seed}`);
    playUntil(g, () => false);
    playUntil(twin, () => false);
    assert.deepEqual(summary(twin), summary(g), `hra ${seed}`);
  }
});

test('uložit jde i uprostřed volby', () => {
  const kinds = new Set<string>();
  for (let seed = 1; seed <= 12; seed++) {
    for (const wave of [1, 2, 3, 4]) {
      const g = playUntil(new Game(seed), (x) => x.phase === 'choice' && x.cleared >= wave);
      if (g.phase !== 'choice') continue;
      for (let i = 0; i < 4 && g.choice; i++) {
        const twin = copy(g)!;
        kinds.add(g.choice.kind);
        assert.deepEqual(twin.choice, g.choice);
        new Bot(g, BOTS[3]).step(STEP);
        new Bot(twin, BOTS[3]).step(STEP);
        assert.deepEqual(twin.save(), g.save());
      }
    }
  }
  assert.deepEqual([...kinds].sort(), ['advisor', 'card', 'event', 'improve', 'path', 'shop']);
});

test('obránkyně po načtení patří ke stejné hradbě, ne ke kopii', () => {
  const g = playUntil(new Game(5), (x) => x.units.length >= 4);
  const twin = copy(g)!;
  for (const u of twin.units) assert.ok(twin.walls.flat().includes(u.wall));
});

test('poškozenou nebo cizí uloženou hru odmítne a nespadne', () => {
  const good = playUntil(new Game(5), (x) => x.units.length >= 4).save();
  const text = JSON.stringify(good);
  assert.ok(Game.load(JSON.parse(text)));
  for (const bad of [null, undefined, 7, 'x', [], {}, { version: 1 }]) assert.equal(Game.load(bad), null);
  const broken = (change: object) => Game.load({ ...JSON.parse(text), ...change });
  assert.equal(broken({ version: 0 }), null);
  assert.equal(broken({ phase: 'lost' }), null);
  assert.equal(broken({ gold: 'hodně' }), null);
  assert.equal(broken({ gold: null }), null);
  assert.equal(broken({ hand: [{ id: 1, key: 'neznama', up: false }] }), null);
  assert.equal(broken({ advisors: ['neznama'] }), null);
  assert.equal(broken({ units: [{ key: 'drapalka', wall: [0, 7] }] }), null);
  assert.equal(broken({ setup: undefined }), null);
  for (const k of Object.keys(good)) assert.equal(broken({ [k]: undefined }), null, k);
});
