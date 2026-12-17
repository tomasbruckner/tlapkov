import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, Bot, STEP } from '../src/sim/bot.ts';
import { Game } from '../src/sim/game.ts';
import { openCards, parseProgress } from '../src/sim/progress.ts';
import { backupEntries, openBackup, packBackup } from '../src/ui/backup.ts';
import type { Backup, Opened } from '../src/ui/backup.ts';
import { describe, parseGames } from '../src/ui/journal.ts';
import { keepStorage, parseSettings, storeAll } from '../src/ui/settings.ts';
import { VERSION } from '../src/version.ts';

function played(wave: number): Game {
  const g = new Game(5);
  const bot = new Bot(g, BOTS[3]);
  while (g.wave < wave || g.phase !== 'play') {
    bot.step(STEP);
    g.step(STEP);
    g.events.length = 0;
  }
  return g;
}

const game = played(3);
const full: Backup = {
  progress: { off: [openCards(42)[0]], feats: ['hradba', 'zasoby'], challenges: ['sklo'], stars: 42, games: 7, wins: 2, bestWave: 10, fastest: 612.5, beaten: 2, level: 3, leader: 'micka' },
  history: [describe(game, ['0:58 wave 1']), describe(new Game(3), [])],
  settings: { speed: 2, volume: 0.4, muted: true, autoPause: true, quips: false },
  lang: 'en',
  game: JSON.parse(JSON.stringify({ starsBefore: 40, credited: 2, log: ['0:00 boss x'], state: game.save() })),
};
const text = packBackup(full, new Date('2026-12-16T10:00:00Z'));
const raw = () => JSON.parse(text);
const changed = (part: object) => openBackup(JSON.stringify({ ...raw(), ...part }));
const opened = (b: ReturnType<typeof openBackup>): Opened => {
  assert.ok(typeof b !== 'string', `odmítnutá: ${b}`);
  return b;
};

test('záloha se načte celá a beze změny', () => {
  assert.deepEqual(openBackup(text), {
    ...full, at: '2026-12-16T10:00:00.000Z', version: VERSION, wave: game.wave, gameLost: false, historyLost: false,
  });
});

test('zapíše se přesně to, co pak hra z prohlížeče přečte', () => {
  const entries = backupEntries(opened(openBackup(text)));
  assert.deepEqual(Object.keys(entries).sort(),
    ['tlapkov.game', 'tlapkov.history', 'tlapkov.lang', 'tlapkov.progress', 'tlapkov.settings']);
  assert.deepEqual(parseProgress(entries['tlapkov.progress']), full.progress);
  assert.deepEqual(parseGames(entries['tlapkov.history']), full.history);
  assert.deepEqual(parseSettings(entries['tlapkov.settings']), full.settings);
  assert.equal(entries['tlapkov.lang'], 'en');
  const { state } = JSON.parse(entries['tlapkov.game']!);
  assert.deepEqual(JSON.parse(JSON.stringify(Game.load(state)!.save())), state);
});

test('postup projde zálohou celý, i pole, která přibudou později', () => {
  const progress = { ...full.progress, pozdeji: ['domek'] };
  const sent = JSON.parse(packBackup({ ...full, progress })).progress;
  assert.deepEqual(sent, progress);
  // Co z postupu platí, rozhoduje jen parseProgress.
  assert.deepEqual(opened(changed({ progress: sent })).progress, parseProgress(JSON.stringify(progress)));
});

test('záloha bez rozehrané hry smaže i tu dosavadní', () => {
  for (const none of [null, undefined]) {
    const b = opened(changed({ game: none }));
    assert.deepEqual([b.game, b.wave, b.gameLost], [null, null, false]);
    assert.equal(backupEntries(b)['tlapkov.game'], null);
  }
});

test('text zalomený poštou a s textem okolo se načte', () => {
  const wrapped = text.replace('0:58 wave', '0:58\r\nwave').replaceAll(',"', ',\n"');
  assert.deepEqual(openBackup(`Ahoj, tady je záloha:\n${wrapped}\n-- \nMicka`), openBackup(text));
});

test('useknutou zálohu odmítne na každém místě', () => {
  for (let n = 40; n < text.length; n += 97) assert.equal(openBackup(text.slice(0, n)), 'damaged', String(n));
  assert.equal(openBackup(text.slice(0, -1)), 'damaged');
  assert.equal(openBackup(text.replaceAll('"stars":', '"stars"')), 'damaged');
});

test('cizí soubor odmítne', () => {
  for (const other of ['', 'ahoj', '7', 'null', '[]', '{}', '[{"a":1}]', '{"stars":5}', '{"app":"jina","format":1}', '}{',
    JSON.stringify(full.progress)]) {
    assert.equal(openBackup(other), 'foreign', other);
  }
});

test('zálohu z novějšího formátu odmítne, i kdyby v ní bylo všechno jinak', () => {
  assert.equal(changed({ format: 2 }), 'newer');
  assert.equal(openBackup('{"app":"tlapkov","format":9}'), 'newer');
});

test('chybějící nebo nesmyslné části odmítne, nenahradí je tiše nulou', () => {
  for (const key of ['format', 'version', 'at', 'progress', 'history', 'settings']) {
    for (const bad of [undefined, null, 'x', -1]) {
      if (key === 'version' && bad === 'x') continue;
      assert.equal(changed({ [key]: bad }), 'damaged', `${key}: ${bad}`);
    }
  }
  for (const part of [{ stars: undefined }, { stars: '42' }, { stars: null }, { stars: -1 }, { feats: 'hradba' }, { feats: [5] }, { games: 'x' }, { beaten: null }]) {
    assert.equal(changed({ progress: { ...full.progress, ...part } }), 'damaged', JSON.stringify(part));
  }
  assert.equal(changed({ progress: [], history: {} }), 'damaged');
});

test('když nejde načíst rozehraná hra, zbytek se nahraje a ví se o tom', () => {
  const { state } = raw().game;
  for (const bad of [{ ...raw().game, state: { ...state, version: 0 } }, { ...raw().game, state: { ...state, gold: 'x' } }, {}, 5]) {
    const b = opened(changed({ game: bad }));
    assert.deepEqual([b.gameLost, b.wave, b.game], [true, null, null]);
    assert.deepEqual(b.progress, full.progress);
    assert.equal(backupEntries(b)['tlapkov.game'], null);
  }
});

test('záloha ze starší verze hry se nahraje, co tehdy nebylo, dostane výchozí hodnotu', () => {
  const b = opened(changed({
    version: '0.5.0', lang: undefined, progress: { stars: 12, games: 3 }, settings: { muted: true },
    history: [...raw().history, { ...raw().history[0], leader: 'zrusena' }],
  }));
  assert.equal(b.version, '0.5.0');
  assert.deepEqual(b.progress, parseProgress('{"stars":12,"games":3}'));
  assert.deepEqual(b.settings, { speed: 1, volume: 1, muted: true, autoPause: false, quips: true });
  assert.deepEqual([b.history.length, b.historyLost], [2, true]);
  assert.ok(!('tlapkov.lang' in backupEntries(b)), 'neznámý jazyk nechá ten současný');
});

/** Úložiště, do kterého se vejde jen daný počet znaků. */
function fakeStorage(size: number, start: Record<string, string>): Map<string, string> {
  const data = new Map(Object.entries(start));
  const used = () => [...data].reduce((n, [k, v]) => n + k.length + v.length, 0);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
    getItem: (k: string) => data.get(k) ?? null,
    removeItem: (k: string) => data.delete(k),
    setItem: (k: string, v: string) => {
      const was = data.get(k);
      data.delete(k);
      if (used() + k.length + v.length <= size) return void data.set(k, v);
      if (was !== undefined) data.set(k, was);
      throw new Error('plno');
    },
  } });
  return data;
}

test('zápis je buď celý, nebo žádný', () => {
  const start = { a: 'xxxxxxxx', b: 'y', c: 'z' };
  const room = fakeStorage(100, start);
  assert.equal(storeAll({ a: '1', b: null, d: '2' }), true);
  assert.deepEqual(Object.fromEntries(room), { a: '1', c: 'z', d: '2' });

  const tight = fakeStorage(15, start);
  assert.equal(storeAll({ a: '1', b: 'yyyyyyy', d: '2', c: 'zzzzz' }), false);
  assert.deepEqual(Object.fromEntries(tight), start);

  const full = fakeStorage(0, {});
  assert.equal(storeAll({ a: '1' }), false);
  assert.equal(full.size, 0);
});

test('bez podpory trvalého úložiště se nic nestane', async () => {
  await keepStorage();
});
