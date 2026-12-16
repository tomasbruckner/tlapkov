import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { DICTS, pluralIn, trIn } from '../src/i18n.ts';
import type { Dict, Lang } from '../src/i18n.ts';
import { STAGES, variants } from '../src/sim/encounters.ts';
import { ENDLESS_NAMES } from '../src/sim/endless.ts';

const sources = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.ts') && !f.includes('i18n'))
  .map((f) => ({ f, text: readFileSync(`src/${f}`, 'utf8') }));

const all = (text: string, re: RegExp): string[] => [...text.matchAll(re)].map((m) => m[1]);

/** Všechny české texty, které hra ukazuje. */
const texts = new Set<string>();
const plurals = new Set<string>();
for (const { f, text } of sources) {
  for (const s of all(text, /\btr\(\s*'([^']+)'/g)) texts.add(s);
  for (const s of all(text, /\bplural\([^']*?'([^']+)'/g)) plurals.add(s);
  // Důvody, proč něco nejde. Pravidla je vracejí česky a přeloží je až UI.
  if (f.endsWith('game.ts')) for (const s of all(text, /(?:return|\?|:) '([A-ZÁ-Ž][^']* [^']*)'/g)) texts.add(s);
}
for (const s of STAGES) for (const w of variants(s)) texts.add(w.name);
for (const name of ENDLESS_NAMES) texts.add(name);
const html = readFileSync('index.html', 'utf8').split('<body>')[1];
for (const s of [...all(html, /(?:title|aria-label)="([^"]+)"/g), ...all(html, />([a-zá-ž][^<>]*)</gi)]) texts.add(s);

const holes = (s: string) => [...s.matchAll(/\{\d\}/g)].map((m) => m[0]).sort().join();

for (const [lang, dict] of Object.entries(DICTS) as [Exclude<Lang, 'cs'>, Dict][]) {
  test(`${lang}: přeložené je všechno a nic nepřebývá`, () => {
    assert.ok(texts.size > 250, `našlo se jen ${texts.size} textů`);
    assert.deepEqual([...texts].filter((s) => !(s in dict.text)), [], 'chybí');
    assert.deepEqual(Object.keys(dict.text).filter((s) => !texts.has(s)), [], 'přebývá');
    assert.deepEqual([...plurals].filter((s) => !(s in dict.plural)), [], 'chybí tvary');
    assert.deepEqual(Object.keys(dict.plural).filter((s) => !plurals.has(s)), [], 'přebývají tvary');
  });

  test(`${lang}: překlady doplňují stejné hodnoty a nezbyla v nich čeština`, () => {
    for (const [cs, s] of Object.entries(dict.text)) {
      assert.equal(holes(s), holes(cs), cs);
      assert.doesNotMatch(s, /[ěščřžýůďťň]/i, cs);
    }
  });
}

test('množné číslo podle jazyka', () => {
  const fish = (l: Lang, n: number) => pluralIn(l, n, 'rybka', 'rybky', 'rybek');
  assert.deepEqual([1, 2, 5, 1.5, 0].map((n) => fish('cs', n)), ['rybka', 'rybky', 'rybek', 'rybky', 'rybek']);
  const hen = (n: number) => pluralIn('en', n, 'obránkyně', 'obránkyně', 'obránkyň');
  assert.notEqual(hen(1), hen(2));
  assert.equal(hen(0), hen(5));
});

test('chybějící překlad ukáže češtinu a doplní hodnoty', () => {
  assert.equal(trIn('en', 'Nepřeložený text {1}, {0}', 'x', 2), 'Nepřeložený text 2, x');
});

test('čeština nenechá krátká slova a jednotky na konci řádku', () => {
  assert.equal(trIn('cs', 'Kočka u hradby za 5 s'), 'Kočka u\u00a0hradby za 5\u00a0s');
});
