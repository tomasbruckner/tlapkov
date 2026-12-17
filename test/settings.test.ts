import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SPEEDS, nextSpeed, parseSettings } from '../src/ui/settings.ts';

const DEFAULTS = { speed: 1, volume: 1, muted: false, autoPause: false, quips: true };

test('bez uloženého nastavení platí výchozí, hra se při přepnutí jinam nezastaví', () => {
  assert.deepEqual(parseSettings(null), DEFAULTS);
});

test('nastavení se načte zpátky', () => {
  const s = { speed: 3, volume: 0.4, muted: true, autoPause: true, quips: false };
  assert.deepEqual(parseSettings(JSON.stringify(s)), s);
});

test('poškozené nastavení nahradí výchozím', () => {
  for (const bad of ['', '{', 'null', '7', '[]', '{"speed":9,"volume":-2,"muted":1,"autoPause":"ano","quips":0}']) {
    assert.deepEqual(parseSettings(bad), DEFAULTS, bad);
  }
});

test('rychlosti se přepínají dokola a uloží se i poloviční', () => {
  assert.deepEqual([1, 2, 3, 0.5].map(nextSpeed), [2, 3, 0.5, 1]);
  for (const speed of SPEEDS) assert.equal(parseSettings(JSON.stringify({ speed })).speed, speed);
  assert.equal(parseSettings(JSON.stringify({ speed: 0.25 })).speed, 1);
});
