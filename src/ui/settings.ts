// Nastavení hráče a bezpečný zápis do prohlížeče.

export const SPEEDS = [1, 2, 3] as const;

export interface Settings {
  speed: (typeof SPEEDS)[number];
  /** 0 až 1. */
  volume: number;
  muted: boolean;
  /** Zastavit hru, když hráč přepne na jinou záložku nebo okno. */
  autoPause: boolean;
}

const KEY = 'tlapkov.settings';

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

/** Načte nastavení, poškozené nebo chybějící hodnoty nahradí výchozími. */
export function parseSettings(text: string | null): Settings {
  let raw: Partial<Record<keyof Settings, unknown>> = {};
  try {
    raw = (JSON.parse(text ?? '{}') ?? {}) as typeof raw;
  } catch { /* poškozený záznam = výchozí nastavení */ }
  return {
    speed: SPEEDS.find((s) => s === raw.speed) ?? 1,
    volume: typeof raw.volume === 'number' && raw.volume >= 0 && raw.volume <= 1 ? raw.volume : 1,
    muted: raw.muted === true,
    autoPause: raw.autoPause === true,
  };
}

// Dřív se ukládalo jen vypnutí zvuku.
export const settings: Settings = parseSettings(read(KEY) ?? (read('tlapkov.muted') === '1' ? '{"muted":true}' : null));

export function change(part: Partial<Settings>): void {
  Object.assign(settings, part);
  store(KEY, JSON.stringify(settings));
}
