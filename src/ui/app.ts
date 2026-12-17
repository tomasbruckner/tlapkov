// Stav, o který se dělí všechny části obrazovky: hra, postup hráče a co je zrovna otevřené.
import { FEAT_KEYS } from '../sim/feats.ts';
import type { FeatKey } from '../sim/feats.ts';
import { parseProgress, townOf, unlockedKeys } from '../sim/progress.ts';
import type { Progress } from '../sim/progress.ts';
import { Game } from '../sim/game.ts';
import type { Choice, Setup } from '../sim/game.ts';
import { Audio } from './audio.ts';
import { $ } from './dom.ts';
import { parseGuide } from './guide-steps.ts';
import type { Guide } from './guide-steps.ts';
import { entry } from './journal.ts';
import type { Frame } from './pick.ts';
import { Scene } from './scene.ts';
import { read, store } from './settings.ts';

const SAVE = 'tlapkov.progress';
const GAME = 'tlapkov.game';

export const scene = new Scene($<HTMLCanvasElement>('stage'));
export const audio = new Audio();

const progress = parseProgress(read(SAVE));
scene.town = townOf(progress);
const urlSeed = Number(new URLSearchParams(location.search).get('seed')) || undefined;

export const app = {
  progress,
  /** Hvězdičky na začátku hry, podle nich se pozná, co přibylo. */
  starsBefore: progress.stars,
  /** Za kolik odražených vln už jsou hvězdičky připsané. */
  credited: 0,
  /** Úspěchy splněné v téhle hře. */
  gained: [] as FeatKey[],
  /** Obyčejná hra odložená kvůli výzvě, tak jak se ukládá, nebo null. Uloží se spolu s výzvou a po ní se vrátí. */
  aside: null as unknown,
  /** Kdy se výhra zapsala do postupu a deníku, nebo null. Podle toho se v nekonečném režimu nezapočítá dvakrát. */
  wonAt: null as string | null,
  /** Průvodce první hrou, nebo null, když hráč hraje sám. */
  guide: null as Guide | null,
  /** Deník rozehrané hry. */
  log: [] as string[],
  /** Chyba v průběhu hry, už se nic neposouvá ani neukládá. */
  crashed: false,

  /** Číslo z adresy platí jen pro první hru, „Nová hra“ má být opravdu nová. */
  urlSeed,
  game: newGame(progress, urlSeed),
  /** Je rozehraná hra, ke které se dá z menu vrátit. */
  started: false,
  /** Rozehraná hra je z minula, hráč se v ní musí nejdřív rozkoukat. */
  restored: false,
  /** Hra běží (menu je zavřené). */
  running: false,
  paused: false,
  /** Prohlíží si balíček nebo bosse. */
  browsing: false,
  ended: false,
  /** Výběr, jehož okno je otevřené. */
  shownChoice: null as Choice | null,

  /** Vybraná karta. */
  chosen: null as number | null,
  /** Vybrané obránkyně. */
  picked: new Set<number>(),
  /** Místo budovy, jejíž okénko je otevřené, nebo null. */
  building: null as number | null,
  /** Kde je myš nad bojištěm. */
  hover: null as { x: number; y: number } | null,
  /** Rámeček, kterým hráč zrovna vybírá obránkyně. */
  frame: null as Frame | null,
};

export function newGame(p: Progress, seed = Math.floor(Math.random() * 1e6) + 1, setup?: Setup): Game {
  return new Game(seed, setup ?? { level: p.level, leader: p.leader, unlocked: unlockedKeys(p) });
}

export function save(p: Progress): void {
  app.progress = p;
  scene.town = townOf(p);
  store(SAVE, JSON.stringify(p));
}

/** Rozehraná hra tak, jak se ukládá do prohlížeče i do zálohy. */
export const savedGame = () => ({
  starsBefore: app.starsBefore, credited: app.credited, wonAt: app.wonAt, gained: app.gained, log: app.log, guide: app.guide, state: app.game.save(),
  ...(app.aside !== null && { aside: app.aside }),
});

/** Uloží rozehranou hru, aby se k ní šlo vrátit i po zavření prohlížeče. */
export function saveGame(): void {
  if (app.started) store(GAME, JSON.stringify(savedGame()));
}

/** Načte rozehranou hru z minula. Vrátí false, když žádná není nebo nejde načíst. */
export function loadGame(): boolean {
  let raw: any = null;
  try {
    raw = JSON.parse(read(GAME) ?? 'null');
  } catch { /* poškozený záznam */ }
  return adopt(raw) || adopt(raw?.aside); // když výzva načíst nejde, aspoň hra, která na ni čekala
}

/** Vrátí na stůl hru odloženou kvůli výzvě. */
export function takeBack(): boolean {
  const raw = app.aside;
  app.aside = null;
  return adopt(raw);
}

function adopt(raw: any): boolean {
  try {
    const old = raw && Game.load(raw.state);
    if (!old) return false;
    app.game = old;
    app.credited = Number.isInteger(raw.credited) ? raw.credited : old.cleared;
    app.wonAt = typeof raw.wonAt === 'string' ? raw.wonAt : null;
    app.starsBefore = Number.isInteger(raw.starsBefore) ? raw.starsBefore : app.progress.stars;
    app.gained = FEAT_KEYS.filter((k) => Array.isArray(raw.gained) && raw.gained.includes(k));
    app.guide = parseGuide(raw.guide, old);
    app.log = Array.isArray(raw.log) ? raw.log.map(String) : [];
    app.aside = raw.aside ?? null;
    return true;
  } catch {
    return false;
  }
}

/** Smaže uloženou hru. Když na ni čekala odložená, zůstane uložená ta. */
export const dropGame = (): void => store(GAME, app.aside === null ? null : JSON.stringify(app.aside));
export const hasSavedGame = (): boolean => read(GAME) !== null;

/** Zapíše do deníku, co se stalo nebo co si hráč vybral. Klíče místo jmen, aby nezáležel jazyk. */
export const note = (text: string) => { app.log.push(entry(app.game, text)); };

export const live = () => app.running && !app.paused && !app.browsing && app.game.phase === 'play';

export function cancel(): void {
  app.chosen = null;
  app.picked.clear();
  app.frame = null;
  app.building = null;
}
