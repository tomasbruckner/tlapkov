// Odehraje dávku her a sečte, jak dopadly. Běží ve vlákně, rozdává je balance.ts.
import { parentPort } from 'node:worker_threads';
import { autoplay } from '../src/sim/bot.ts';
import type { BotStyle } from '../src/sim/bot.ts';
import { RULES } from '../src/sim/data.ts';
import { WAVE_COUNT } from '../src/sim/encounters.ts';
import { Game } from '../src/sim/game.ts';
import type { Setup } from '../src/sim/game.ts';

/** Hry s čísly from až to včetně. */
export interface Batch { style: BotStyle; setup: Setup; from: number; to: number }

const perWave = () => new Array<number>(WAVE_COUNT + 1).fill(0);

export const newTally = () => ({
  games: 0, won: 0, time: 0, saves: 0, stars: 0, own: 0,
  lost: perWave(), seen: perWave(), gold: perWave(), units: perWave(),
  bosses: {} as Record<string, [met: number, beaten: number]>,
});
export type Tally = ReturnType<typeof newTally>;

/** Přičte výsledky jedné dávky k druhým. */
export function add(sum: Tally, part: Tally): void {
  for (const k of ['games', 'won', 'time', 'saves', 'stars', 'own'] as const) sum[k] += part[k];
  for (const k of ['lost', 'seen', 'gold', 'units'] as const) part[k].forEach((n, i) => { sum[k][i] += n; });
  for (const [k, [met, beaten]] of Object.entries(part.bosses)) {
    const b = (sum.bosses[k] ??= [0, 0]);
    b[0] += met;
    b[1] += beaten;
  }
}

export function play({ style, setup, from, to }: Batch): Tally {
  const t = newTally();
  for (let seed = from; seed <= to; seed++) {
    let last = 0;
    let fell = false;
    const g = autoplay(new Game(seed, setup), style, (s) => {
      if (s.events.some((e) => e.k === 'wallFall')) fell = true;
      if (s.cleared === last) return;
      last = s.cleared;
      t.seen[last]++;
      t.gold[last] += s.gold;
      t.units[last] += s.units.length;
    });
    const won = g.phase === 'won';
    t.games++;
    if (g.wave === WAVE_COUNT) {
      const b = (t.bosses[g.boss] ??= [0, 0]);
      b[0]++;
      if (won) b[1]++;
    }
    t.stars += g.cleared + (won ? RULES.winStars : 0);
    if (style.deck) t.own += g.styleCount(style.deck);
    if (won) {
      t.won++;
      t.time += g.time;
      if (fell) t.saves++;
    } else t.lost[g.wave]++;
  }
  return t;
}

parentPort?.on('message', (batch: Batch) => parentPort!.postMessage(play(batch)));
