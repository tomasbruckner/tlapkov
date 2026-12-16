import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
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
  assert.equal(broken({ choice: { kind: 'card', wave: 1, options: ['neznama'], up: false }, phase: 'choice' }), null);
  assert.equal(broken({ omens: ['neznama'] }), null);
  assert.equal(broken({ zruseny: 1 }), null);
  assert.equal(broken({ setup: undefined }), null);
  for (const k of Object.keys(good)) assert.equal(broken({ [k]: undefined }), null, k);
});

test('hra uložená dřív, než přibyl nový údaj, dostane jeho výchozí hodnotu a jde dohrát', () => {
  const g = playUntil(new Game(8, everything), (x) => x.wave >= 6 && x.enemies.length > 2 && x.buildings.length > 1);
  const old = JSON.parse(JSON.stringify(g.save()));
  delete old.waveTricks;
  delete old.cream;
  delete old.stats.fled;
  for (const e of old.enemies) delete e.spawnCd;
  for (const u of old.units) delete u.atPost;
  for (const b of old.buildings) delete b.cd;
  for (const w of old.walls.flat()) delete w.meow;
  const twin = Game.load(old)!;
  assert.ok(twin);
  assert.deepEqual([twin.waveTricks, twin.cream, twin.stats.fled], [0, [0, 0], 0]);
  assert.equal(twin.gold, g.gold);
  playUntil(twin, () => false);
  assert.ok(twin.phase === 'won' || twin.phase === 'lost');
  healthy(twin);
});

/** Ve stavu hry nikde nechybí číslo. JSON by z NaN udělal null. */
function healthy(g: Game, name = ''): void {
  const look = (v: unknown, path: string): void => {
    if (typeof v === 'number') assert.ok(Number.isFinite(v), `${name} ${path}`);
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) look(x, `${path}.${k}`);
    else assert.notEqual(v, undefined, `${name} ${path}`);
  };
  look(g.save(), 'hra');
}

const fields = (list: object[]) => [...new Set(list.flatMap((x) => Object.keys(x)))].filter((k) => k !== 'loan').sort();

// Když tenhle test selže, přišli by hráči po aktualizaci o rozehranou hru. Poradí komentář u SAVE_VERSION v game.ts.
for (const file of readdirSync('test/saves')) {
  test(`hry uložené ve verzi ${file.replace('.json', '')} jdou načíst a dohrát`, () => {
    const samples = JSON.parse(readFileSync(`test/saves/${file}`, 'utf8')) as Record<string, any>;
    const today = playUntil(new Game(8, everything), (x) => x.wave >= 6 && x.enemies.length > 2 && x.buildings.length > 1);
    for (const [name, state] of Object.entries(samples)) {
      const g = Game.load(state)!;
      assert.ok(g, name);
      assert.deepEqual([g.gold, g.time, g.phase, g.hand], [state.gold, state.time, state.phase, state.hand], name);
      for (const part of ['units', 'enemies', 'buildings'] as const) {
        if (g[part].length) assert.deepEqual(fields(g[part]), fields(today[part]), `${name}: ${part} mají všechny údaje`);
      }
      assert.deepEqual(fields(g.walls.flat()), fields(today.walls.flat()), `${name}: hradby mají všechny údaje`);
      healthy(g, name);
      playUntil(g, () => false);
      assert.ok(g.phase === 'won' || g.phase === 'lost', name);
      healthy(g, name);
    }
  });
}
