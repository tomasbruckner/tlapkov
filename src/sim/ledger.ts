// Účet hry: kdo kolik zranil a kolik životů vzala městu která vlna. Čte ho souhrn po hře.
import { CARDS, RULES } from './data.ts';
import type { CardKey, LeaderKey, Side } from './data.ts';

/** Kdo za zranění může: obránkyně, budova nebo trik, u Poplachu vůdkyně. */
export type Source = CardKey | LeaderKey;
/** Jak se o jednu ránu dělí ti, kdo za ni můžou. Dohromady 1. */
export type Credit = Partial<Record<Source, number>>;

/** Co vzala městu jedna vlna, vždy [zleva, zprava]. */
export interface WaveLoss {
  walls: [number, number];
  hall: [number, number];
  /** Čas, kdy poprvé zasáhla radnici, 0 = nikdy. */
  at: [number, number];
}

export interface Ledger {
  /**
   * Odkdy se počítá. Ve hře rozehrané ve verzi, která účet neměla, to není začátek: pak je tu čas,
   * počet už odražených vln a kolik životů do té doby ztratila radnice.
   */
  since: { time: number; cleared: number; hall: number };
  damage: Partial<Record<Source, number>>;
  /** Pořadí je číslo vlny bez jedné. Vlna, která nic nevzala, může na konci chybět. */
  waves: WaveLoss[];
  /** Vlna a strana, která radnici zasáhla naposledy. */
  last: { wave: number; side: Side } | null;
}

export const newLedger = (): Ledger => ({ since: { time: 0, cleared: 0, hall: 0 }, damage: {}, waves: [], last: null });

const nothing = (): WaveLoss => ({ walls: [0, 0], hall: [0, 0], at: [0, 0] });

/** Účet pro hru uloženou dřív, než ho hra vedla. Co bylo předtím, se už nezjistí. */
export const lateLedger = (g: { time: number; cleared: number; hall: number }): Ledger =>
  ({ ...newLedger(), since: { time: g.time, cleared: g.cleared, hall: RULES.hallHp - g.hall } });

/** Ze které vlny je sliz ve staré uložené hře. Síla slizu roste s číslem jeho vlny. */
export const waveOfMul = (mul: number, sent: number): number =>
  Math.max(1, Math.min(sent, Math.round((mul - 1) / RULES.waveGrowth) + 1));

/**
 * Rozdělí ránu obránkyně. Kdo zrychluje, má zásluhu na útocích navíc, a kdo přidává sílu, na přidané síle.
 * `bonus` = jakou část síly přidal Tréninkový dvorek, `cheer` = jakou Roztleskávačky, `meow` a `haste` = kolikrát rychleji díky nim útočí.
 */
export function share(who: CardKey, bonus: number, meow: number, meowBy: Source, haste: number, cheer = 0): Credit {
  const more = meow - 1 + (haste - 1);
  const extra = more > 0 ? 1 - 1 / (meow * haste) : 0;
  const out: Credit = { [who]: (1 - extra) * (1 - bonus - cheer) };
  if (bonus > 0) out.dvorek = (1 - extra) * bonus;
  if (cheer > 0) out.partacka = (out.partacka ?? 0) + (1 - extra) * cheer;
  if (meow > 1) out[meowBy] = extra * (meow - 1) / more;
  if (haste > 1) out.trubacka = extra * (haste - 1) / more;
  return out;
}

export function addDamage(l: Ledger, by: Source | Credit, n: number): void {
  if (n <= 0) return;
  for (const [k, part] of Object.entries(typeof by === 'string' ? { [by]: 1 } : by) as [Source, number][]) {
    l.damage[k] = (l.damage[k] ?? 0) + n * part;
  }
}

export function addLoss(l: Ledger, what: 'walls' | 'hall', e: { wave: number; side: Side }, n: number, time: number): void {
  if (n <= 0) return;
  while (l.waves.length < e.wave) l.waves.push(nothing());
  const w = l.waves[e.wave - 1];
  w[what][e.side] += n;
  if (what === 'walls') return;
  w.at[e.side] ||= time;
  l.last = { wave: e.wave, side: e.side };
}

// ---------- Co z účtu plyne ----------

export interface Blow { wave: number; side: Side; walls: number; hall: number; at: number }

/** Vlna a strana, které nejvíc ublížily: radnici, a když na ni nikdo nedosáhl, tak hradbám. Null = nikdo ničemu. */
export function worst(l: Ledger): Blow | null {
  const all = l.waves.flatMap((w, i) => ([0, 1] as const).map((side): Blow =>
    ({ wave: i + 1, side, walls: w.walls[side], hall: w.hall[side], at: w.at[side] })));
  const top = all.sort((a, b) => b.hall - a.hall || b.walls - a.walls || a.wave - b.wave)[0];
  return top && top.hall + top.walls > 0 ? top : null;
}

export type Group = 'obrana' | 'stavba' | 'trik' | 'leader';

/** Původci zranění po skupinách, nejlepší první. Co hra nezná nebo po zaokrouhlení nic nedalo, vynechá. */
export function ranking(l: Ledger): Record<Group, { key: Source; n: number }[]> {
  const out: Record<Group, { key: Source; n: number }[]> = { obrana: [], stavba: [], trik: [], leader: [] };
  for (const [k, n] of Object.entries(l.damage) as [Source, number][]) {
    if (Math.round(n) < 1) continue;
    const type = k in CARDS ? CARDS[k as CardKey].type : 'leader';
    if (type !== 'eko') out[type].push({ key: k, n });
  }
  for (const list of Object.values(out)) list.sort((a, b) => b.n - a.n);
  return out;
}

// ---------- Zápis do deníku a zpátky ----------

const round = (n: number) => Math.round(n * 10) / 10;

/** Zaokrouhlená kopie, ať deník her v prohlížeči zbytečně neroste. */
export const brief = (l: Ledger): Ledger => ({
  since: { time: round(l.since.time), cleared: l.since.cleared, hall: round(l.since.hall) },
  damage: Object.fromEntries(Object.entries(l.damage).map(([k, n]) => [k, round(n)])),
  waves: l.waves.map((w) => ({
    walls: [round(w.walls[0]), round(w.walls[1])], hall: [round(w.hall[0]), round(w.hall[1])], at: [round(w.at[0]), round(w.at[1])],
  })),
  last: l.last && { ...l.last },
});

/** Načte uložený účet. Poškozený vrátí jako null, hra ani záznam o ní se kvůli němu nezahodí. */
export function parseLedger(raw: unknown): Ledger | null {
  const good = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const pair = (p: unknown) => Array.isArray(p) && p.length === 2 && p.every(good);
  try {
    const { since, damage, waves, last } = raw as Ledger;
    if (![since.time, since.cleared, since.hall].every(good)) return null;
    if (!damage || typeof damage !== 'object' || !Object.values(damage).every(good)) return null;
    if (!Array.isArray(waves) || !waves.every((w) => pair(w.walls) && pair(w.hall) && pair(w.at))) return null;
    if (last !== null && !(Number.isInteger(last.wave) && last.wave > 0 && (last.side === 0 || last.side === 1))) return null;
    return { since, damage, waves, last };
  } catch {
    return null;
  }
}
