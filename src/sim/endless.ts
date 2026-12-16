// Nekonečný režim: vlny po poslední pevné vlně. Skládají se samy z čísla hry a čísla vlny, takže se nemusí ukládat.
import { BOSSES, RULES } from './data.ts';
import type { BossKey, EnemyKey } from './data.ts';
import { STAGES, WAVE_COUNT } from './encounters.ts';
import type { Group, Stage, WaveDef } from './encounters.ts';
import { Rng } from './rng.ts';

/** Kdo může vlnu vést. Cena říká, za kolik zelených slizů stojí, `max` nejvíc kusů na jedné straně. */
const LEADS: Partial<Record<EnemyKey, { name: string; cost: number; max: number }>> = {
  skokan: { name: 'Skokaní invaze', cost: 1, max: 12 },
  kysely: { name: 'Kyselá invaze', cost: 1.5, max: 10 },
  delivy: { name: 'Dělivá invaze', cost: 2.5, max: 8 },
  samanka: { name: 'Sraz šamanek', cost: 2, max: 2 },
  hltoun: { name: 'Hladová invaze', cost: 2.5, max: 4 },
  chuva: { name: 'Velká školka', cost: 3, max: 4 },
  hrnec: { name: 'Pochod hrnců', cost: 7, max: 3 },
  velky: { name: 'Pochod Velkých slizů', cost: 9, max: 3 },
};
const LEAD_KEYS = Object.keys(LEADS) as EnemyKey[];
/** Česká jména vln, klíče pro překlad. */
export const ENDLESS_NAMES = Object.values(LEADS).map((l) => l.name);

/** Po kolika vlnách se vrací boss. */
export const BOSS_EVERY = 3;
const BOSS_WAVES = (STAGES[WAVE_COUNT - 1] as { boss: WaveDef[] }).boss;

const bossIn = (w: WaveDef) => [...w.left, ...w.right].map(([k]) => k).find((k): k is BossKey => k in BOSSES)!;
const past = (wave: number) => Math.max(0, wave - WAVE_COUNT);
const rngOf = (seed: number, wave: number) => new Rng(seed ^ Math.imul(wave, 0x9e3779b1));

/** Kolikrát jsou slizy silnější než v 1. vlně. Po poslední pevné vlně roste síla čím dál rychleji, aby hra jednou skončila. */
export const waveMul = (wave: number): number =>
  (1 + RULES.waveGrowth * (wave - 1)) * RULES.endlessGrowth ** past(wave);

/** Bossová vlna, nebo null. Všichni bossové se vystřídají, než se některý vrátí. */
function bossWave(seed: number, wave: number): WaveDef | null {
  if (past(wave) % BOSS_EVERY) return null;
  const turn = past(wave) / BOSS_EVERY - 1;
  return new Rng(seed).shuffle([...BOSS_WAVES])[turn % BOSS_WAVES.length];
}

export function endlessBoss(seed: number, wave: number): BossKey | null {
  const w = bossWave(seed, wave);
  return w && bossIn(w);
}

/** Jedna strana: kdo ji vede, a zbytek síly doplní zelení. */
function side(size: number, leads: [EnemyKey, number][]): Group[] {
  let left = size;
  const groups = leads.map(([key, part]): Group => {
    const { cost, max } = LEADS[key]!;
    const n = Math.max(1, Math.min(max, Math.round((size * part) / cost)));
    left -= n * cost;
    return [key, n];
  });
  return [['zeleny', Math.max(3, Math.round(left))], ...groups];
}

/** Buď z obou stran totéž, nebo z každé strany někdo jiný. */
function compose(size: number, rng: Rng): WaveDef {
  const [a, b] = rng.shuffle([...LEAD_KEYS]);
  const { name } = LEADS[a]!;
  if (rng.int(2)) return { name, left: side(size, [[a, 0.6]]), right: side(size, [[b, 0.6]]) };
  const same = side(size, [[a, 0.4], [b, 0.25]]);
  return { name, left: same, right: same };
}

/** Vlna po poslední pevné: každá třetí je s bossem, ostatní jsou rozcestí. */
export function endlessStage(seed: number, wave: number): Stage {
  const extra = Math.min(RULES.endlessCrowd, past(wave));
  const boss = bossWave(seed, wave);
  if (boss) {
    const more = (g: Group[]) => g.map(([k, n]): Group => [k, k in BOSSES ? n : n + extra]);
    return { boss: [{ name: boss.name, left: more(boss.left), right: more(boss.right) }] };
  }
  const rng = rngOf(seed, wave);
  const size = RULES.endlessSize + extra;
  return { easy: [compose(size, rng)], hard: [compose(size * RULES.endlessHard, rng)] };
}

/** Náhoda, kterou se losují strany a odměna za těžší cestu. Nezávisí na tom, co hráč dělal. */
export const endlessFate = (seed: number, wave: number): Rng => rngOf(~seed, wave);
