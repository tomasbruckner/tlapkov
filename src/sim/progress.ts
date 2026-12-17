// Postup mezi hrami. Jen čisté funkce, ukládání řeší UI.
import { CHALLENGE_KEYS } from './challenges.ts';
import type { ChallengeKey } from './challenges.ts';
import { DECORS, LEADERS, LEVELS, PAW_STARS, PRIZES, RULES, UNLOCKS } from './data.ts';
import type { CardKey, DecorKey, LeaderKey, Prize, Unlock, UnlockKey } from './data.ts';
import { WAVE_COUNT } from './encounters.ts';
import { FEAT_KEYS } from './feats.ts';
import type { FeatKey } from './feats.ts';

export interface Progress {
  /** Odemčené karty, které si hráč vypnul, aby mu neředily nabídku. */
  off: CardKey[];
  /** Splněné úspěchy. */
  feats: FeatKey[];
  /** Splněné výzvy. */
  challenges: ChallengeKey[];
  stars: number;
  games: number;
  wins: number;
  bestWave: number;
  /** Nejrychlejší výhra v sekundách. */
  fastest: number | null;
  /** Nejvyšší poražený stupeň obtížnosti, 0 = zatím žádný. */
  beaten: number;
  /** Naposledy zvolené nastavení. */
  level: number;
  leader: LeaderKey;
}

export const NEW_PROGRESS: Progress = {
  off: [], feats: [], challenges: [], stars: 0, games: 0, wins: 0, bestWave: 0, fastest: null, beaten: 0, level: 1, leader: 'micka',
};

/** Načte uložený postup. Poškozené nebo chybějící hodnoty nahradí výchozími. */
export function parseProgress(text: string | null): Progress {
  let raw: Record<string, unknown> = {};
  try {
    const v: unknown = JSON.parse(text ?? '{}');
    if (v && typeof v === 'object') raw = v as Record<string, unknown>;
  } catch { /* poškozený záznam = začínáme znovu */ }
  const count = (v: unknown, max = 1e9) => (typeof v === 'number' && v > 0 ? Math.min(max, Math.floor(v)) : 0);
  const p: Progress = {
    off: openCards(count(raw.stars)).filter((k) => Array.isArray(raw.off) && raw.off.includes(k)),
    feats: FEAT_KEYS.filter((k) => Array.isArray(raw.feats) && raw.feats.includes(k)),
    challenges: CHALLENGE_KEYS.filter((k) => Array.isArray(raw.challenges) && raw.challenges.includes(k)),
    stars: count(raw.stars),
    games: count(raw.games),
    wins: count(raw.wins),
    bestWave: count(raw.bestWave),
    fastest: typeof raw.fastest === 'number' && raw.fastest > 0 ? raw.fastest : null,
    beaten: count(raw.beaten, LEVELS.length),
    level: 1,
    leader: 'micka',
  };
  p.level = Math.max(1, Math.min(openLevels(p), count(raw.level)));
  const leader = raw.leader as LeaderKey;
  if (typeof leader === 'string' && Object.hasOwn(LEADERS, leader) && hasLeader(p, leader)) p.leader = leader;
  return p;
}

export const unlocksAt = (stars: number): Unlock[] => UNLOCKS.filter((u) => u.stars <= stars);
/** Odemčené karty. Jen ty jde vypnout: se všemi vypnutými má hráč stejnou nabídku jako na začátku. */
export const openCards = (stars: number): CardKey[] => unlocksAt(stars).flatMap((u) => (u.kind === 'card' ? [u.key] : []));
/** Co se může v nové hře objevit navíc k základu. */
export const unlockedKeys = (p: Progress): UnlockKey[] =>
  unlocksAt(p.stars).map((u) => u.key).filter((k) => !(p.off as UnlockKey[]).includes(k));
export const toggleCard = (p: Progress, key: CardKey): Progress =>
  ({ ...p, off: p.off.includes(key) ? p.off.filter((k) => k !== key) : [...p.off, key] });
export const nextUnlock = (stars: number): Unlock | undefined => UNLOCKS.find((u) => u.stars > stars);

/** Jak je město vyzdobené. */
export interface Town { decors: DecorKey[]; paws: number }

export const townAt = (stars: number): Town => ({
  decors: DECORS.filter((d) => d.stars <= stars).map((d) => d.key),
  paws: Math.max(0, Math.floor((stars - DECORS.at(-1)!.stars) / PAW_STARS)),
});

/** Přidá splněné úspěchy, v pořadí, v jakém jsou v přehledu. */
export const addFeats = (p: Progress, keys: FeatKey[]): Progress =>
  ({ ...p, feats: FEAT_KEYS.filter((k) => p.feats.includes(k) || keys.includes(k)) });

/**
 * Uzavře vyhranou výzvu. Nic jiného za ni není: hvězdičky, rekordy, úspěchy ani další stupeň, jinak by se
 * v krátké hře daly snadno nasbírat.
 */
export const addChallenge = (p: Progress, key: ChallengeKey): Progress =>
  ({ ...p, challenges: CHALLENGE_KEYS.filter((k) => p.challenges.includes(k) || k === key) });

/** Kolik má hráč toho, za co je výzdoba navíc. */
const prizeCount = (p: Progress): Record<Prize['for'], number> => ({ feats: p.feats.length, challenges: p.challenges.length });

/** Kolik ještě chybí k výzdobě, 0 = hráč ji má. */
export const prizeLeft = (p: Progress, prize: Prize): number => Math.max(0, prize.need - prizeCount(p)[prize.for]);
export const hasPrize = (p: Progress, prize: Prize): boolean => !prizeLeft(p, prize);

/** Město se vší výzdobou, za hvězdičky i za ostatní. Duha patří za všechno, proto jsou odměny první. */
export function townOf(p: Progress): Town {
  const { decors, paws } = townAt(p.stars);
  return { decors: [...PRIZES.filter((z) => hasPrize(p, z)).map((z) => z.key), ...decors], paws };
}

/** Na co hráč právě sbírá: odemčení, výzdobu, nebo další zlatou tlapku. Vždycky nějaký cíl je. */
export function nextGoal(stars: number): { from: number; to: number; unlock?: Unlock; decor?: string } {
  const steps = [...UNLOCKS, ...DECORS].map((s) => s.stars);
  const from = steps.filter((s) => s <= stars).at(-1) ?? 0;
  const unlock = nextUnlock(stars);
  if (unlock) return { from, to: unlock.stars, unlock };
  const decor = DECORS.find((d) => d.stars > stars);
  if (decor) return { from, to: decor.stars, decor: decor.name };
  const paw = from + townAt(stars).paws * PAW_STARS;
  return { from: paw, to: paw + PAW_STARS };
}

/** Kolik stupňů obtížnosti si hráč může zvolit. */
export const openLevels = (p: Progress): number => Math.min(LEVELS.length, p.beaten + 1);

export const hasLeader = (p: Progress, key: LeaderKey): boolean =>
  !UNLOCKS.some((u) => u.key === key && u.stars > p.stars);

/** Kolik hvězdiček je za odražené vlny: jedna za každou, po poslední pevné už jen za každou druhou. */
export const waveStars = (cleared: number): number =>
  Math.min(cleared, WAVE_COUNT) + Math.floor(Math.max(0, cleared - WAVE_COUNT) / RULES.endlessStarEvery);

/**
 * Hvězdičky za odražené vlny, `credited` z nich už je připsaných. Připisují se hned, aby o ně hráč zavřením okna nepřišel.
 * V nekonečném režimu je hra už uzavřená výhrou, proto se hned zapisuje i rekord.
 */
export const addWaves = (p: Progress, cleared: number, credited = 0): Progress => ({
  ...p,
  stars: p.stars + waveStars(cleared) - waveStars(credited),
  bestWave: cleared > WAVE_COUNT ? Math.max(p.bestWave, cleared) : p.bestWave,
});

/** Za výhru 5 hvězdiček, 1 navíc za každý stupeň nad první a od 6. stupně ještě jedna k tomu. */
export const winStars = (level: number): number =>
  RULES.winStars + level - 1 + Math.max(0, level - RULES.hardLevel + 1);

export interface Result { won: boolean; level: number; cleared: number; time: number }

/** Uzavře hru: hvězdičky za výhru, rekordy a další stupeň. Hvězdičky za vlny už jsou připsané. */
export function finishGame(p: Progress, r: Result): Progress {
  return {
    ...p,
    stars: p.stars + (r.won ? winStars(r.level) : 0),
    games: p.games + 1,
    wins: p.wins + (r.won ? 1 : 0),
    bestWave: Math.max(p.bestWave, r.cleared),
    fastest: r.won ? Math.min(p.fastest ?? Infinity, r.time) : p.fastest,
    beaten: r.won ? Math.max(p.beaten, r.level) : p.beaten,
  };
}
