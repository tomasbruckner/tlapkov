// Deník: odehrané hry a zachycené chyby. Zůstává v prohlížeči, nikam se neodesílá.
import { CHALLENGES } from '../sim/challenges.ts';
import type { ChallengeKey } from '../sim/challenges.ts';
import { CARDS, LEADERS, STYLES } from '../sim/data.ts';
import type { LeaderKey, StyleKey } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';
import { brief, parseLedger } from '../sim/ledger.ts';
import type { Ledger } from '../sim/ledger.ts';
import { VERSION } from '../version.ts';
import { clock } from './dom.ts';
import { read, store } from './settings.ts';

export interface Played {
  /** Kdy skončila, ISO. */
  at: string;
  version: string;
  seed: number;
  level: number;
  leader: LeaderKey;
  /** Výzva. Obyčejné hry ji nemají. */
  challenge?: ChallengeKey;
  /** left = hráč začal novou hru dřív, než tahle skončila. */
  result: 'won' | 'lost' | 'left';
  wave: number;
  cleared: number;
  /** Délka v sekundách. */
  time: number;
  style: StyleKey | null;
  advisors: string[];
  /** Klíče karet na konci, vylepšené s pluskem. */
  deck: string[];
  /** Zranění a ztráty pro souhrn. Starší záznamy ho nemají. */
  ledger?: Ledger | null;
  /** Co se dělo a co si hráč vybral, z jaké nabídky. */
  log: string[];
}

export interface Fault { at: string; version: string; text: string; count: number }

export const GAMES = 'tlapkov.history';
const FAULTS = 'tlapkov.errors';
export const GAMES_MAX = 50;
const FAULTS_MAX = 10;

function list(text: string | null): Record<string, unknown>[] {
  try {
    const raw: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(raw) ? raw.filter((x) => x && typeof x === 'object') : [];
  } catch {
    return [];
  }
}

/** Načte odehrané hry. Poškozené záznamy vynechá, kvůli poškozenému účtu ale hru nezahodí. */
export function parseGames(text: string | null): Played[] {
  return (list(text) as unknown as Played[]).filter((g) =>
    !Number.isNaN(Date.parse(g.at)) && [g.seed, g.level, g.wave, g.cleared, g.time].every(Number.isFinite)
    && ['won', 'lost', 'left'].includes(g.result) && Object.hasOwn(LEADERS, g.leader)
    && (g.challenge === undefined || Object.hasOwn(CHALLENGES, g.challenge))
    && (g.style === null || Object.hasOwn(STYLES, g.style)) && Array.isArray(g.log))
    .map((g) => ('ledger' in g ? { ...g, ledger: parseLedger(g.ledger) } : g));
}

export function describe(game: Game, log: string[], at = new Date()): Played {
  return {
    at: at.toISOString(), version: VERSION, seed: game.seed, level: game.setup.level, leader: game.setup.leader,
    ...(game.setup.challenge && { challenge: game.setup.challenge }),
    result: game.won ? 'won' : game.phase === 'lost' ? 'lost' : 'left',
    wave: game.wave, cleared: game.cleared, time: Math.round(game.time),
    style: game.leadStyles[0] ?? null, advisors: [...game.advisors],
    ledger: brief(game.ledger),
    deck: game.allCards().filter((c) => c.key in CARDS).map((c) => c.key + (c.alt ? '*' : c.up ? '+' : '')).sort(),
    log,
  };
}

export const games = (): Played[] => parseGames(read(GAMES));

/** Zapíše hru. Když se po výhře hrálo dál, nahradí záznam z výhry (`instead` je jeho čas), ať tam není dvakrát. */
export function addGame(g: Played, instead: string | null = null): void {
  store(GAMES, JSON.stringify([g, ...games().filter((o) => o.at !== instead)].slice(0, GAMES_MAX)));
}

/** Řádek deníku s časem hry. */
export const entry = (game: Game, text: string): string => `${clock(game.time)} ${text}`;

/** Přidá chybu k ostatním. Stejnou jako minule jen započítá, ať opakovaná nevytlačí ostatní. */
export function withFault(faults: Fault[], text: string, at = new Date()): Fault[] {
  const [last, ...rest] = faults;
  const same = last?.text === text && last.version === VERSION;
  const next: Fault = { at: at.toISOString(), version: VERSION, text, count: same ? last.count + 1 : 1 };
  return [next, ...(same ? rest : faults)].slice(0, FAULTS_MAX);
}

export const faults = (): Fault[] =>
  (list(read(FAULTS)) as unknown as Fault[]).filter((f) => typeof f.text === 'string' && Number.isFinite(f.count));

export function addFault(e: unknown): void {
  const text = e instanceof Error ? (e.stack ?? `${e.name}: ${e.message}`) : String(e);
  console.error(e);
  store(FAULTS, JSON.stringify(withFault(faults(), text.slice(0, 1500))));
}

export function wipeJournal(): void {
  store(GAMES, null);
  store(FAULTS, null);
}
