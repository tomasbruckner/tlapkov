// Přehraje stovky her na polovině jader a vypíše, jak těžká hra je:  npm run balance -- 400
// Výsledky srovná s tools/balance.json. S přepínačem --save je tam uloží jako nový základ.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { availableParallelism, constants, setPriority } from 'node:os';
import { Worker } from 'node:worker_threads';
import { BOTS } from '../src/sim/bot.ts';
import type { BotStyle } from '../src/sim/bot.ts';
import { BOSSES, BOSS_KEYS, LEADER_KEYS, LEADERS, LEVELS, STYLES, STYLE_KEYS, UNLOCKS } from '../src/sim/data.ts';
import { BASE_SETUP } from '../src/sim/game.ts';
import type { Setup } from '../src/sim/game.ts';
import { compare } from './compare.ts';
import type { Baseline, Score } from './compare.ts';
import { add, newTally } from './measure.ts';
import type { Batch, Tally } from './measure.ts';

const args = process.argv.slice(2);
const N = Number(args.find((a) => !a.startsWith('--')) ?? 400);
if (!Number.isInteger(N) || N < 1) throw new Error('Počet her musí být celé kladné číslo, třeba: npm run balance -- 400');
const started = performance.now();

// ---------- Vlákna ----------

const BATCH = 20; // her najednou, ať se práce rozdělí rovnoměrně
const queue: { batch: Batch; done: (t: Tally) => void }[] = [];

/** Zařadí měření. Dávky ze všech měření se míchají, takže jádra nečekají jedno na druhé. */
function measure(style: BotStyle, setup: Setup): Promise<Tally> {
  const sum = newTally();
  return new Promise((resolve) => {
    for (let from = 1; from <= N; from += BATCH) {
      queue.push({
        batch: { style, setup, from, to: Math.min(N, from + BATCH - 1) },
        done: (t) => {
          add(sum, t);
          if (sum.games === N) resolve(sum);
        },
      });
    }
  });
}

function runQueue(): void {
  // Ať se dá u počítače mezitím pracovat.
  setPriority(constants.priority.PRIORITY_LOW);
  const threads = Math.min(queue.length, Math.max(1, Math.floor(availableParallelism() / 2)));
  for (let i = 0; i < threads; i++) {
    const worker = new Worker(new URL('./measure.ts', import.meta.url));
    let job: (typeof queue)[number] | undefined;
    const next = () => {
      job = queue.shift();
      if (job) worker.postMessage(job.batch);
      else void worker.terminate();
    };
    worker.on('message', (t: Tally) => { job!.done(t); next(); });
    worker.on('error', (e) => { throw e; });
    next();
  }
}

// ---------- Co se měří ----------

const best = BOTS[3];
const all = UNLOCKS.map((u) => u.key);
const full: Setup = { ...BASE_SETUP, unlocked: all };

const bots = BOTS.map((style) => ({ style, run: measure(style, BASE_SETUP) }));
const paths = ([['easy', 'vždy klidnější'], ['hard', 'vždy těžší'], ['smart', 'podle síly obrany']] as const)
  .map(([path, label]) => ({ label, run: measure({ ...best, path }, BASE_SETUP) }));
const styles = STYLE_KEYS.map((deck) => ({
  name: STYLES[deck].name, bare: measure({ ...best, deck }, BASE_SETUP), full: measure({ ...best, deck }, full),
}));
const leaders = LEADER_KEYS.map((leader) => ({
  name: LEADERS[leader].name,
  levels: LEVELS.map((_, i) => [[], all].map((unlocked) => measure(best, { level: i + 1, leader, unlocked }))),
}));
const unlocks = UNLOCKS.filter((u) => u.kind !== 'leader')
  .map((u) => ({ key: u.key, run: measure(best, { ...BASE_SETUP, unlocked: [u.key] }) }));
runQueue();

// ---------- Výpis ----------

const FILE = new URL('./balance.json', import.meta.url);
const old = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) as Baseline : null;
const scores: Record<string, Score> = {};
const moved: string[] = [];

/** Podíl výher a o kolik bodů se liší od základu. Vykřičník = víc, než dělá náhoda. */
function rate(name: string, [won, games]: Score): string {
  scores[name] = [won, games];
  const pct = `${((100 * won) / games).toFixed(0)} %`;
  const diff = old?.scores[name] && compare(old.scores[name], [won, games]);
  if (!diff || !Math.round(diff.points)) return pct;
  const text = `${diff.points > 0 ? '+' : '−'}${Math.abs(diff.points).toFixed(0)}`;
  if (diff.real) moved.push(`${name}: ${pct} (${text})`);
  return `${pct} (${text}${diff.real ? '!' : ''})`;
}
const wins = (name: string, t: Tally) => rate(name, [t.won, t.games]);
const list = (a: number[], f: (n: number, w: number) => string) =>
  a.map((n, w) => (n ? `${w}: ${f(n, w)}` : '')).filter(Boolean).join('  ');

for (const { style, run } of bots) {
  const r = await run;
  console.log(`\n${style.name}: výhry ${wins(style.name, r)}, hvězdiček za hru ${(r.stars / N).toFixed(1)}`);
  if (r.won) console.log(`  průměrná výhra ${(r.time / r.won / 60).toFixed(1)} min, z toho po pádu hradby: ${r.saves} z ${r.won}`);
  if (r.won < N) console.log(`  prohry ve vlně   ${list(r.lost, String)}`);
  if (style.rewards) {
    console.log(`  rybky/obránkyně  ${list(r.seen, (n, w) => `${(r.gold[w] / n).toFixed(0)}/${(r.units[w] / n).toFixed(1)}`)}`);
  }
}

console.log(`\n${best.name} podle toho, jakou cestu volí`);
for (const { label, run } of paths) console.log(`  ${label.padEnd(18)} ${wins(`cesta ${label}`, await run)}`);

console.log(`\n${best.name} proti bossům (kolik her, které se k bossovi dostaly, skončilo výhrou)`);
for (const [label, run] of [['sám podle karet', bots[3].run], ...styles.map((s) => [s.name, s.bare])] as [string, Promise<Tally>][]) {
  const { bosses } = await run;
  const cells = BOSS_KEYS.map((k) => {
    const [met, beaten] = bosses[k] ?? [0, 0];
    return `${BOSSES[k].wave}: ${met ? `${rate(`${BOSSES[k].wave}, ${label}`, [beaten, met])} z ${met}` : '–'}`;
  });
  console.log(`  ${label.padEnd(16)} ${cells.join('   ')}`);
}

console.log(`\n${best.name} podle stylu balíčku (bez odemčených věcí / se vším, karet stylu na konci hry)`);
for (const s of styles) {
  const [a, b] = [await s.bare, await s.full];
  console.log(`  ${s.name.padEnd(9)} ${wins(`${s.name} bez odemčených`, a)} / ${wins(`${s.name} se vším`, b)}   karet ${(a.own / N).toFixed(1)} / ${(b.own / N).toFixed(1)}`);
}

console.log(`\n${best.name} podle stupně obtížnosti (bez odemčených věcí / se vším)`);
for (const { name, levels } of leaders) {
  const cells: string[] = [];
  for (const [i, [a, b]] of levels.entries()) {
    const where = `${name}, stupeň ${i + 1}`;
    cells.push(`${i + 1}: ${wins(`${where} bez odemčených`, await a)} / ${wins(`${where} se vším`, await b)}`);
  }
  console.log(`  ${name.padEnd(17)} ${cells.join('   ')}`);
}

console.log(`\n${best.name}, stupeň 1, po jednom odemčení`);
for (const { key, run } of unlocks) console.log(`  ${key.padEnd(10)} ${wins(`jen ${key}`, await run)}`);

// ---------- Srovnání se základem ----------

const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { version: string };
console.log(`\nZměřeno za ${((performance.now() - started) / 1000).toFixed(0)} s.`);
if (old) {
  console.log(`Proti základu (verze ${old.version}, ${old.games} her): ${moved.length ? 'víc, než dělá náhoda, se liší' : 'žádný rozdíl nad rámec náhody.'}`);
  for (const m of moved) console.log(`  ${m}`);
}
if (args.includes('--save')) {
  const rows = Object.entries(scores).map(([k, v]) => `    ${JSON.stringify(k)}: ${JSON.stringify(v)}`);
  writeFileSync(FILE, `{\n  "version": "${version}",\n  "games": ${N},\n  "scores": {\n${rows.join(',\n')}\n  }\n}\n`);
  console.log('Uloženo jako nový základ do tools/balance.json.');
} else if (!old) console.log('Základ ke srovnání zatím není, uložíš ho přepínačem --save.');
