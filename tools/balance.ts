// Přehraje stovky her a vypíše, jak těžká hra je:  npm run balance -- 400
import { WAVES } from '../src/sim/data.ts';
import { BOTS, autoplay } from '../src/sim/bot.ts';
import { Game } from '../src/sim/game.ts';

const N = Number(process.argv[2] ?? 400);
const perWave = () => new Array<number>(WAVES.length + 1).fill(0);
const list = (a: number[], f: (n: number, w: number) => string) =>
  a.map((n, w) => (n ? `${w}: ${f(n, w)}` : '')).filter(Boolean).join('  ');

for (const style of BOTS) {
  const lost = perWave(), seen = perWave(), gold = perWave(), units = perWave();
  let won = 0, time = 0, saves = 0;
  for (let seed = 1; seed <= N; seed++) {
    let last = 0;
    let fell = false;
    const g = autoplay(new Game(seed), style, (s) => {
      if (s.events.some((e) => e.k === 'wallFall')) fell = true;
      if (s.cleared === last) return;
      last = s.cleared;
      seen[last]++;
      gold[last] += s.gold;
      units[last] += s.units.length;
    });
    if (g.phase === 'won') {
      won++;
      time += g.time;
      if (fell) saves++;
    } else lost[g.wave]++;
  }
  console.log(`\n${style.name}: výhry ${((100 * won) / N).toFixed(0)} %`);
  if (won) console.log(`  průměrná výhra ${(time / won / 60).toFixed(1)} min, z toho po pádu hradby: ${saves} z ${won}`);
  if (won < N) console.log(`  prohry ve vlně   ${list(lost, String)}`);
  if (style.rewards) {
    console.log(`  rybky/obránkyně  ${list(seen, (n, w) => `${(gold[w] / n).toFixed(0)}/${(units[w] / n).toFixed(1)}`)}`);
  }
}
