// Druhá větev vylepšení. Mění, jak se obránkyně používá, ne jen čísla. Odemyká se výcvikem za hvězdičky.
import { num, tr } from '../i18n.ts';
import { CARDS, UNITS, cardText, isUnit, unitLine } from './data.ts';
import type { CardKey, TrainingKey, UnitDef, UnitKey, UnlockKey } from './data.ts';

export interface Branch {
  name: string;
  /** Čím se liší, první řádek na kartě. */
  role: (u: UnitDef) => string;
  /** Konečné hodnoty. Co tu není, má stejné jako základní karta. */
  unit: Partial<UnitDef>;
}

export const BRANCHES: Record<UnitKey, Branch> = {
  drapalka: {
    name: tr('Divoška'), unit: { hp: 36, atk: 4, targets: 3 },
    role: (u) => tr('Přední řada. Až {0} slizy naráz', u.targets),
  },
  lucistnice: {
    name: tr('Odstřelovačka'), unit: { hp: 18, atk: 14, period: 3, range: 260, big: true },
    role: () => tr('Míří na největší sliz a dostřelí dál'),
  },
  stitonoska: {
    name: tr('Ježurka'), unit: { hp: 80, thorns: 4 },
    role: (u) => tr('Přední řada. Útočníky zraní o {0}', u.thorns!),
  },
  lecitelka: {
    name: tr('Bylinkářka'), unit: { hp: 25, heal: 3.5, targets: 3 },
    role: (u) => tr('Léčí {0} nejzraněnější naráz', u.targets),
  },
  bomberka: {
    name: tr('Dělobuška'), unit: { hp: 25, push: 20 },
    role: (u) => tr('Až {0} slizy naráz a odhodí je', u.targets),
  },
  ulicnice: {
    name: tr('Rošťanda'), unit: { parting: 7 },
    role: (u) => tr('Bez obyvatelky. Když uteče, zraní slizy na straně o {0}', u.parting!),
  },
  partacka: {
    name: tr('Roztleskávačka'), unit: { hp: 30, atk: 3, pack: 0, cheer: 1.5 },
    role: (u) => tr('Ostatní u hradby mají +{0} k útoku', num(u.cheer!)),
  },
  carodejka: {
    name: tr('Zaříkávačka'), unit: { hp: 35, atk: 6, spell: 0, soothe: 12 },
    role: (u) => tr('Tvůj trik vyléčí její hradbu i všechny u ní o {0}', u.soothe!),
  },
  zoldnerka: {
    name: tr('Lovkyně odměn'), unit: { hp: 60, atk: 7, greed: 0, bounty: 2 },
    role: (u) => tr('+{0} rybky za každý sliz, který rozplácne', u.bounty!),
  },
  sermirka: {
    name: tr('Zuřivka'), unit: { hp: 60, atk: 9, fury: 2 },
    role: (u) => tr('Čím víc je zraněná, tím silnější útok, až {0}×', num(1 + u.fury!)),
  },
  trubacka: {
    name: tr('Bubenice'), unit: { hp: 20, haste: 0, daunt: 0.4 },
    role: (u) => tr('Slizy na její straně jsou o {0} % pomalejší', Math.round(u.daunt! * 100)),
  },
  kopinice: {
    name: tr('Harpunářka'), unit: { hp: 20, atk: 8, front: false },
    role: () => tr('Stojí za hradbou a bodá přes ni'),
  },
  kapitanka: {
    name: tr('Ochránkyně'), unit: { hp: 110, guard: 0, taunt: true },
    role: () => tr('Slizy útočí nejdřív na ni, i Skokani'),
  },
};

/** Co výcvik přidá: druhou větev pro několik obránkyň naráz. */
export const TRAININGS: Record<TrainingKey, { name: string; units: UnitKey[] }> = {
  vycvik1: { name: tr('Základní výcvik'), units: ['drapalka', 'lucistnice', 'stitonoska'] },
  vycvik2: { name: tr('Podpůrný výcvik'), units: ['lecitelka', 'bomberka', 'trubacka'] },
  vycvik3: { name: tr('Stylový výcvik'), units: ['ulicnice', 'partacka', 'carodejka', 'zoldnerka'] },
  vycvik4: { name: tr('Mistrovský výcvik'), units: ['sermirka', 'kopinice', 'kapitanka'] },
};

export const TRAINING_KEYS = Object.keys(TRAININGS) as TrainingKey[];

export const trainingOf = (key: UnitKey): TrainingKey => TRAINING_KEYS.find((t) => TRAININGS[t].units.includes(key))!;

/** Může karta dostat druhou větev? Jen obránkyně, pro kterou je odemčený výcvik. */
export const branchOpen = (key: CardKey, unlocked: UnlockKey[]): boolean => isUnit(key) && unlocked.includes(trainingOf(key));

/** Základní karta, vylepšená první větví (krát 1,5) a druhou. */
const FORMS = Object.fromEntries((Object.keys(UNITS) as UnitKey[]).map((key) => {
  const base = UNITS[key];
  const up = { ...base };
  for (const k of ['hp', 'atk', 'heal', 'haste', 'pack', 'spell', 'greed'] as const) if (up[k]) up[k] *= CARDS[key].value[1];
  return [key, [base, up, { ...base, ...BRANCHES[key].unit }]];
})) as Record<UnitKey, [UnitDef, UnitDef, UnitDef]>;

export const unitStats = (key: UnitKey, up: boolean, alt = false): UnitDef => FORMS[key][up ? (alt ? 2 : 1) : 0];

export const formName = (key: CardKey, up: boolean, alt = false): string =>
  (alt && isUnit(key) ? BRANCHES[key].name : CARDS[key].name + (up ? ' +' : ''));

export function formText(key: CardKey, up: boolean, alt = false): string {
  if (!alt || !isUnit(key)) return cardText(key, up);
  const u = unitStats(key, true, true);
  return `${BRANCHES[key].role(u)}\n${unitLine(u)}`;
}
