// Přehraje stovky her a vypíše, jak těžká hra je:  npm run balance -- 400
import { BOSSES, BOSS_KEYS, LEADER_KEYS, LEADERS, LEVELS, RULES, STYLES, STYLE_KEYS, UNLOCKS } from '../src/sim/data.ts';
import { WAVE_COUNT } from '../src/sim/encounters.ts';
import { BOTS, autoplay } from '../src/sim/bot.ts';
import type { BotStyle } from '../src/sim/bot.ts';
import { BASE_SETUP, Game } from '../src/sim/game.ts';
import type { Setup } from '../src/sim/game.ts';

const N = Number(process.argv[2] ?? 400);
const perWave = () => new Array<number>(WAVE_COUNT + 1).fill(0);
const list = (a: number[], f: (n: number, w: number) => string) =>
  a.map((n, w) => (n ? `${w}: ${f(n, w)}` : '')).filter(Boolean).join('  ');

function measure(style: BotStyle, setup: Setup) {
  const lost = perWave(), seen = perWave(), gold = perWave(), units = perWave();
  const bosses: Record<string, [number, number]> = {}; // boss → kolik her se k němu dostalo, kolik ho porazilo
  let won = 0, time = 0, saves = 0, stars = 0, own = 0;
  for (let seed = 1; seed <= N; seed++) {
    let last = 0;
    let fell = false;
    const g = autoplay(new Game(seed, setup), style, (s) => {
      if (s.events.some((e) => e.k === 'wallFall')) fell = true;
      if (s.cleared === last) return;
      last = s.cleared;
      seen[last]++;
      gold[last] += s.gold;
      units[last] += s.units.length;
    });
    if (g.wave === WAVE_COUNT) {
      const b = (bosses[g.boss] ??= [0, 0]);
      b[0]++;
      if (g.phase === 'won') b[1]++;
    }
    stars += g.cleared + (g.phase === 'won' ? RULES.winStars : 0);
    if (style.deck) own += g.styleCount(style.deck);
    if (g.phase === 'won') {
      won++;
      time += g.time;
      if (fell) saves++;
    } else lost[g.wave]++;
  }
  return { bosses, lost, seen, gold, units, won, time, saves, rate: `${((100 * won) / N).toFixed(0)} %`, stars: (stars / N).toFixed(1), own: (own / N).toFixed(1) };
}

for (const style of BOTS) {
  const r = measure(style, BASE_SETUP);
  console.log(`\n${style.name}: výhry ${r.rate}, hvězdiček za hru ${r.stars}`);
  if (r.won) console.log(`  průměrná výhra ${(r.time / r.won / 60).toFixed(1)} min, z toho po pádu hradby: ${r.saves} z ${r.won}`);
  if (r.won < N) console.log(`  prohry ve vlně   ${list(r.lost, String)}`);
  if (style.rewards) {
    console.log(`  rybky/obránkyně  ${list(r.seen, (n, w) => `${(r.gold[w] / n).toFixed(0)}/${(r.units[w] / n).toFixed(1)}`)}`);
  }
}

const best = BOTS[3];
console.log(`\n${best.name} podle toho, jakou cestu volí`);
for (const [path, label] of [['easy', 'vždy klidnější'], ['hard', 'vždy těžší'], ['smart', 'podle síly obrany']] as const) {
  console.log(`  ${label.padEnd(18)} ${measure({ ...best, path }, BASE_SETUP).rate}`);
}
console.log(`\n${best.name} proti bossům (kolik her, které se k bossovi dostaly, skončilo výhrou)`);
{
  const styles: [string, BotStyle][] = [['sám podle karet', best], ...STYLE_KEYS.map((deck): [string, BotStyle] => [STYLES[deck].name, { ...best, deck }])];
  for (const [label, style] of styles) {
    const { bosses } = measure(style, BASE_SETUP);
    console.log(`  ${label.padEnd(16)} ${BOSS_KEYS.map((k) => `${BOSSES[k].wave}: ${((100 * bosses[k][1]) / bosses[k][0]).toFixed(0)} % z ${bosses[k][0]}`).join('   ')}`);
  }
}
console.log(`\n${best.name} podle stylu balíčku (bez odemčených věcí / se vším, karet stylu na konci hry)`);
for (const deck of STYLE_KEYS) {
  const [a, b] = [[], UNLOCKS.map((u) => u.key)].map((unlocked) => measure({ ...best, deck }, { ...BASE_SETUP, unlocked }));
  console.log(`  ${STYLES[deck].name.padEnd(9)} ${a.rate} / ${b.rate}   karet ${a.own} / ${b.own}`);
}
console.log(`\n${best.name} podle stupně obtížnosti (bez odemčených věcí / se vším)`);
const all = UNLOCKS.map((u) => u.key);
for (const leader of LEADER_KEYS) {
  const rows = LEVELS.map((_, i) => {
    const [a, b] = [[], all].map((unlocked) => measure(best, { level: i + 1, leader, unlocked }).rate);
    return `${i + 1}: ${a} / ${b}`;
  });
  console.log(`  ${LEADERS[leader].name.padEnd(17)} ${rows.join('   ')}`);
}

console.log(`\n${best.name}, stupeň 1, po jednom odemčení`);
for (const u of UNLOCKS) {
  if (u.kind !== 'leader') console.log(`  ${u.key.padEnd(10)} ${measure(best, { ...BASE_SETUP, unlocked: [u.key] }).rate}`);
}
