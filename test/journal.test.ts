import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { CHANGELOG } from '../src/changelog.ts';
import { BOTS, autoplay } from '../src/sim/bot.ts';
import { Game } from '../src/sim/game.ts';
import { describe, parseGames, withFault } from '../src/ui/journal.ts';
import type { Fault } from '../src/ui/journal.ts';

const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));

test('nejnovější záznam v novinkách patří k verzi v package.json', () => {
  const { version } = json('package.json');
  assert.equal(CHANGELOG[0].version, version);
  assert.equal(json('package-lock.json').version, version);
});

test('novinky jdou od nejnovější verze a žádná není prázdná', () => {
  const rank = (v: string) => v.split('.').reduce((n, x) => n * 1000 + Number(x), 0);
  CHANGELOG.forEach((r, i) => {
    assert.match(r.version, /^\d+\.\d+\.\d+$/);
    assert.ok(!Number.isNaN(Date.parse(r.date)) && r.items.length, r.version);
    if (i) assert.ok(rank(CHANGELOG[i - 1].version) > rank(r.version), r.version);
  });
});

test('dohraná hra se zapíše a načte zpátky', () => {
  const g = autoplay(new Game(3), BOTS[3]);
  const p = describe(g, ['0:58 wave 1']);
  assert.equal(p.result, g.phase);
  assert.equal(p.deck.length, g.allCards().length);
  assert.deepEqual(parseGames(JSON.stringify([p])), [p]);
  assert.equal(describe(new Game(3), []).result, 'left');
});

test('poškozené záznamy o hrách vynechá a nespadne', () => {
  const good = describe(new Game(3), []);
  for (const bad of [null, '', '{', 'null', '{}', '7']) assert.deepEqual(parseGames(bad), []);
  const broken = [null, 5, {}, { ...good, leader: 'x' }, { ...good, style: 'x' }, { ...good, time: null }, { ...good, at: 'včera' }];
  assert.deepEqual(parseGames(JSON.stringify([...broken, good])), [good]);
});

test('opakovaná chyba se jen počítá a starých zůstane nejvýš deset', () => {
  let list: Fault[] = [];
  for (let i = 0; i < 100; i++) list = withFault(list, 'stejná');
  assert.deepEqual(list.map((f) => [f.text, f.count]), [['stejná', 100]]);
  for (let i = 0; i < 20; i++) list = withFault(list, `chyba ${i}`);
  assert.equal(list.length, 10);
  assert.equal(list[0].text, 'chyba 19');
});
