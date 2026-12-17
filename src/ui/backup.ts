// Záloha postupu jako text. Bez stránky, ať jde ověřit testy. Nahrává se buď celá, nebo vůbec.
import { LANGS, LANG_KEY } from '../i18n.ts';
import type { Lang } from '../i18n.ts';
import { Game } from '../sim/game.ts';
import { parseProgress } from '../sim/progress.ts';
import type { Progress } from '../sim/progress.ts';
import { VERSION } from '../version.ts';
import { GAMES, GAMES_MAX, parseGames } from './journal.ts';
import type { Played } from './journal.ts';
import { SETTINGS, parseSettings } from './settings.ts';
import type { Settings } from './settings.ts';

// Pod stejnými klíči ukládá app.ts.
const SAVE = 'tlapkov.progress';
const GAME = 'tlapkov.game';

/** Zvýší se, když by starší hra novou zálohu přečetla špatně. */
const FORMAT = 1;

export interface Backup {
  progress: Progress;
  history: Played[];
  settings: Settings;
  /** null = jazyk, který tahle verze nezná. */
  lang: Lang | null;
  /** Rozehraná hra tak, jak se ukládá do prohlížeče, nebo null. */
  game: unknown;
}

export interface Opened extends Backup {
  at: string;
  version: string;
  /** Kolik vln v rozehrané hře už vyrazilo. null = žádná v záloze není, nebo nejde načíst. */
  wave: number | null;
  /** Rozehraná hra v záloze je, ale načíst nejde. */
  gameLost: boolean;
  /** Některé odehrané hry nešly přečíst a chybí. */
  historyLost: boolean;
}

/** Proč zálohu nejde nahrát: není od nás, je poškozená, nebo je z novější verze. */
export type Refusal = 'foreign' | 'damaged' | 'newer';

export function packBackup(b: Backup, at = new Date()): string {
  return JSON.stringify({ app: 'tlapkov', format: FORMAT, version: VERSION, at: at.toISOString(), ...b });
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const isCount = (v: unknown) => Number.isInteger(v) && (v as number) >= 0;

const isList = (v: unknown) => Array.isArray(v) && v.every((x) => typeof x === 'string');

/** parseProgress nesmysly tiše nahradí nulou. Tady by tím hráč o postup přišel, proto se zálohy s nimi odmítnou. */
const goodProgress = (p: unknown): p is Record<string, unknown> => isObject(p) && isCount(p.stars)
  && [p.feats, p.challenges].every((l) => l === undefined || isList(l))
  && [p.games, p.wins, p.bestWave, p.beaten].every((n) => n === undefined || isCount(n));

/** Přečte a ověří zálohu. Nic nikam nezapisuje. */
export function openBackup(text: string): Opened | Refusal {
  let raw: unknown;
  try {
    // Poštovní programy dlouhý text zalomí a kolem něj něco připíšou.
    raw = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1).replace(/[\r\n]+/g, ' '));
  } catch {
    return text.includes('"tlapkov"') ? 'damaged' : 'foreign';
  }
  if (!isObject(raw) || raw.app !== 'tlapkov') return 'foreign';
  const { format, version, at, progress, history, settings, lang, game } = raw;
  if (!isCount(format) || !format) return 'damaged';
  if (format as number > FORMAT) return 'newer';
  if (typeof version !== 'string' || typeof at !== 'string' || Number.isNaN(Date.parse(at))) return 'damaged';
  if (!goodProgress(progress) || !Array.isArray(history) || !isObject(settings)) return 'damaged';

  const played = parseGames(JSON.stringify(history));
  const loaded = isObject(game) ? Game.load(game.state) : null;
  return {
    at, version,
    progress: parseProgress(JSON.stringify(progress)),
    history: played.slice(0, GAMES_MAX),
    settings: parseSettings(JSON.stringify(settings)),
    lang: typeof lang === 'string' && Object.hasOwn(LANGS, lang) ? lang as Lang : null,
    game: loaded ? game : null,
    wave: loaded ? loaded.wave : null,
    gameLost: !loaded && game !== null && game !== undefined,
    historyLost: played.length < history.length,
  };
}

/** Co zapsat do prohlížeče, aby v něm byl stav ze zálohy. null = smazat. */
export function backupEntries(b: Backup): Record<string, string | null> {
  return {
    [SAVE]: JSON.stringify(b.progress),
    [GAMES]: JSON.stringify(b.history),
    [SETTINGS]: JSON.stringify(b.settings),
    [GAME]: b.game ? JSON.stringify(b.game) : null,
    ...(b.lang && { [LANG_KEY]: b.lang }),
  };
}
