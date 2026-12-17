// Nastavení hráče a bezpečný zápis do prohlížeče.
import { touch } from './device.ts';

export const SPEEDS = [0.5, 1, 2, 3] as const;

/** Další rychlost v pořadí, po nejvyšší přijde nejnižší. */
export const nextSpeed = (speed: number) => SPEEDS[(SPEEDS.findIndex((s) => s === speed) + 1) % SPEEDS.length];

export interface Settings {
  speed: (typeof SPEEDS)[number];
  /** 0 až 1. */
  volume: number;
  muted: boolean;
  /** Zastavit hru, když hráč přepne na jinou záložku nebo okno. */
  autoPause: boolean;
  /** Bubliny s hláškami obránkyň a vůdkyně. */
  quips: boolean;
}

export const SETTINGS = 'tlapkov.settings';

/** Uloží text. V anonymním okně nebo s plným úložištěm se jen nic neuloží. */
export function store(key: string, text: string | null): void {
  try {
    if (text === null) localStorage.removeItem(key);
    else localStorage.setItem(key, text);
  } catch { /* hra musí běžet i bez ukládání */ }
}

export function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** Zapíše všechno, nebo nic. Když se něco zapsat nepovede, vrátí původní stav a řekne false. */
export function storeAll(parts: Record<string, string | null>): boolean {
  const old: [string, string | null][] = []; // jen to, co se už přepsalo
  try {
    for (const [key, text] of Object.entries(parts)) {
      const was = localStorage.getItem(key);
      if (text === null) localStorage.removeItem(key);
      else localStorage.setItem(key, text);
      old.push([key, was]);
    }
    return true;
  } catch {
    // Nejdřív uvolnit místo, aby se původní stav zase vešel.
    for (const [key] of old) store(key, null);
    for (const [key, text] of old) store(key, text);
    return false;
  }
}

let asked = false;

/** Poprosí prohlížeč, ať data hry sám nemaže. Nejvýš jednou za načtení stránky, některý se na to ptá hráče. */
export async function keepStorage(): Promise<void> {
  if (asked) return;
  asked = true;
  try {
    if (!await navigator.storage.persisted()) await navigator.storage.persist();
  } catch { /* prohlížeč to neumí, hra se ukládá i tak */ }
}

/** Načte nastavení, poškozené nebo chybějící hodnoty nahradí výchozími. Telefon hru ve výchozím stavu zastaví, třeba při hovoru. */
export function parseSettings(text: string | null, phone = false): Settings {
  let raw: Partial<Record<keyof Settings, unknown>> = {};
  try {
    raw = (JSON.parse(text ?? '{}') ?? {}) as typeof raw;
  } catch { /* poškozený záznam = výchozí nastavení */ }
  return {
    speed: SPEEDS.find((s) => s === raw.speed) ?? 1,
    volume: typeof raw.volume === 'number' && raw.volume >= 0 && raw.volume <= 1 ? raw.volume : 1,
    muted: raw.muted === true,
    autoPause: typeof raw.autoPause === 'boolean' ? raw.autoPause : phone,
    quips: raw.quips !== false,
  };
}

// Dřív se ukládalo jen vypnutí zvuku.
export const settings: Settings = parseSettings(read(SETTINGS) ?? (read('tlapkov.muted') === '1' ? '{"muted":true}' : null), touch);

export function change(part: Partial<Settings>): void {
  Object.assign(settings, part);
  store(SETTINGS, JSON.stringify(settings));
}
