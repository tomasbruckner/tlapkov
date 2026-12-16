// Veškerá čísla hry. Vyvážení se mění jen tady.

export type Side = 0 | 1; // 0 = vlevo, 1 = vpravo

export const RULES = {
  startGold: 15,
  startCitizens: 5,
  taxPeriod: 10,
  taxBase: 2,
  handSize: 5,
  handMax: 8,
  drawPeriod: 20,
  wavePeriod: 60,
  waveGrowth: 0.15,
  earlySecondsPerGold: 2,
  slots: 4,
  hallHp: 100,
  wallHp: 100,
  wallRepair: 20,
  wallRebuilt: 30,
  unitRegen: 1,
  leaderPeriod: 60,
  leaderGoldPerCard: 3,
  shopPrice: 30,
  minDeck: 5,
} as const;

// Vzdálenosti od středu města, ve „světových“ jednotkách.
export const GEO = {
  hall: 70,
  wall: 260,
  outerWall: 440,
  spawn: 795,
  spawnGap: 18,
  contact: 35,
  unitSpeed: 220,
  innerSlots: [-196, -122, 122, 196],
  outerSlots: [318, 386],
  towerReach: 480,
} as const;

// ---------- Obránkyně ----------

export type UnitKey = 'drapalka' | 'lucistnice' | 'stitonoska' | 'lecitelka' | 'bomberka';

export interface UnitDef {
  hp: number;
  atk: number;
  period: number;
  range: number;
  front: boolean;
  targets: number;
  heal: number;
}

export const UNITS: Record<UnitKey, UnitDef> = {
  drapalka: { hp: 30, atk: 4, period: 1, range: 75, front: true, targets: 1, heal: 0 },
  lucistnice: { hp: 15, atk: 3, period: 1, range: 185, front: false, targets: 1, heal: 0 },
  stitonoska: { hp: 70, atk: 2, period: 1, range: 75, front: true, targets: 1, heal: 0 },
  lecitelka: { hp: 15, atk: 0, period: 1, range: 0, front: false, targets: 0, heal: 3 },
  bomberka: { hp: 20, atk: 6, period: 2.5, range: 155, front: false, targets: 3, heal: 0 },
};

// ---------- Slizy ----------

export type EnemyKey = 'zeleny' | 'skokan' | 'delivy' | 'maly' | 'kysely' | 'velky' | 'kral';

export interface EnemyDef {
  name: string;
  hp: number;
  atk: number;
  speed: number;
  radius: number;
  jumps?: boolean;
  splits?: boolean;
  acid?: boolean;
  heavy?: boolean;
  spawns?: boolean;
}

export const ENEMIES: Record<EnemyKey, EnemyDef> = {
  zeleny: { name: 'Zelený sliz', hp: 12, atk: 2, speed: 30, radius: 24 },
  skokan: { name: 'Skokan', hp: 8, atk: 2, speed: 50, radius: 20, jumps: true },
  delivy: { name: 'Dělivý sliz', hp: 24, atk: 3, speed: 25, radius: 30, splits: true },
  maly: { name: 'Malý sliz', hp: 6, atk: 1, speed: 35, radius: 15 },
  kysely: { name: 'Kyselý sliz', hp: 18, atk: 3, speed: 25, radius: 26, acid: true },
  velky: { name: 'Velký sliz', hp: 120, atk: 6, speed: 18, radius: 54, heavy: true },
  kral: { name: 'Král Sliz', hp: 200, atk: 6, speed: 12, radius: 82, heavy: true, spawns: true },
};

export const KING_SPAWN_PERIOD = 10;

type Group = [EnemyKey, number];
export interface WaveDef {
  left: Group[];
  right: Group[];
}

export const WAVES: WaveDef[] = [
  { left: [], right: [['zeleny', 3]] },
  { left: [['zeleny', 5]], right: [] },
  { left: [], right: [['zeleny', 4], ['skokan', 2]] },
  { left: [['velky', 1], ['zeleny', 3]], right: [] },
  { left: [['zeleny', 3], ['delivy', 1]], right: [['zeleny', 3], ['delivy', 1]] },
  { left: [], right: [['kysely', 2], ['zeleny', 5]] },
  { left: [['velky', 1], ['skokan', 2]], right: [['velky', 1], ['skokan', 2]] },
  {
    left: [['zeleny', 3], ['delivy', 2], ['kysely', 1]],
    right: [['zeleny', 3], ['delivy', 2], ['kysely', 1]],
  },
  {
    left: [['zeleny', 4], ['skokan', 2], ['kysely', 2]],
    right: [['zeleny', 4], ['skokan', 2], ['kysely', 2]],
  },
  { left: [['skokan', 4]], right: [['kral', 1], ['zeleny', 6]] },
];

// ---------- Karty ----------

export type CardKey =
  | 'brigada' | 'trh' | 'dane' | 'slofik'
  | 'domek' | 'rybarna' | 'dvorek' | 'vez' | 'palisada'
  | UnitKey
  | 'santa' | 'klubicko' | 'mnau' | 'oprava' | 'rozkaz' | 'sul';

export type CardType = 'eko' | 'stavba' | 'obrana' | 'trik';
export type TargetKind = 'none' | 'side' | 'wall';

export interface CardDef {
  name: string;
  type: CardType;
  cost: number;
  target: TargetKind;
  /** Hlavní účinek: základní a vylepšený. */
  value: [number, number];
  /** Kolikrát je karta v osudí odměn (0 = nenabízí se). */
  weight: number;
  text: (v: number) => string;
}

export const plural = (n: number, one: string, few: string, many: string): string =>
  !Number.isInteger(n) ? few : n === 1 ? one : n >= 2 && n <= 4 ? few : many;

const fish = (n: number) => `${n} ${plural(n, 'rybka', 'rybky', 'rybek')}`;
const num = (n: number) => String(n).replace('.', ',');

/** Vylepšená obránkyně má životy i útok krát 1,5. */
const unitText = (key: UnitKey, role: string) => (mul: number) => {
  const u = UNITS[key];
  const pace = u.period === 1 ? '/s' : ` za\u00a0${num(u.period)}\u00a0s`;
  const power = u.heal ? `léčí ${num(u.heal * mul)}/s` : `útok ${num(u.atk * mul)}${pace}`;
  return `${role}\n♥ ${Math.round(u.hp * mul)}, ${power}`;
};

export const CARDS: Record<CardKey, CardDef> = {
  brigada: {
    name: 'Brigáda', type: 'eko', cost: 0, target: 'none', value: [4, 6], weight: 0,
    text: (v) => `+${fish(v)}`,
  },
  trh: {
    name: 'Rybí trh', type: 'eko', cost: 4, target: 'none', value: [2, 3], weight: 1,
    text: (v) => `+${fish(v)} za každou volnou obyvatelku`,
  },
  dane: {
    name: 'Výběr daní', type: 'eko', cost: 5, target: 'none', value: [2, 3], weight: 1,
    text: (v) => `Hned vybere daň ${v}×`,
  },
  slofik: {
    name: 'Šlofík', type: 'eko', cost: 2, target: 'none', value: [0, 1], weight: 1,
    text: (v) => `Novou ruku můžeš dobrat hned a zdarma${v ? '. Dober 1 kartu' : ''}`,
  },
  domek: {
    name: 'Domek', type: 'stavba', cost: 10, target: 'none', value: [3, 5], weight: 2,
    text: (v) => `+${v} ${plural(v, 'obyvatelka', 'obyvatelky', 'obyvatelek')}`,
  },
  rybarna: {
    name: 'Rybárna', type: 'stavba', cost: 15, target: 'none', value: [2, 3], weight: 1,
    text: (v) => `+${fish(v)} ke každé dani`,
  },
  dvorek: {
    name: 'Tréninkový dvorek', type: 'stavba', cost: 18, target: 'none', value: [1, 1.5], weight: 1,
    text: (v) => `Všechny obránkyně mají +${num(v)} k útoku`,
  },
  vez: {
    name: 'Strážní věž', type: 'stavba', cost: 20, target: 'side', value: [4, 6], weight: 1,
    text: (v) => `Na zvolené straně střílí za ${v} každou sekundu`,
  },
  palisada: {
    name: 'Palisáda', type: 'stavba', cost: 25, target: 'side', value: [100, 150], weight: 1,
    text: (v) => `Předsunutá hradba (♥ ${v}) a 2 místa pro budovy`,
  },
  drapalka: {
    name: 'Drápalka', type: 'obrana', cost: 11, target: 'wall', value: [1, 1.5], weight: 1,
    text: unitText('drapalka', 'Přední řada.'),
  },
  lucistnice: {
    name: 'Lučištnice', type: 'obrana', cost: 14, target: 'wall', value: [1, 1.5], weight: 2,
    text: unitText('lucistnice', 'Střílí zpoza hradby.'),
  },
  stitonoska: {
    name: 'Štítonoška', type: 'obrana', cost: 17, target: 'wall', value: [1, 1.5], weight: 2,
    text: unitText('stitonoska', 'Přední řada.'),
  },
  lecitelka: {
    name: 'Léčitelka', type: 'obrana', cost: 20, target: 'wall', value: [1, 1.5], weight: 1,
    text: unitText('lecitelka', 'Stojí za hradbou.'),
  },
  bomberka: {
    name: 'Bombardérka', type: 'obrana', cost: 25, target: 'wall', value: [1, 1.5], weight: 1,
    text: unitText('bomberka', 'Až 3 slizy naráz.'),
  },
  santa: {
    name: 'Šanta', type: 'trik', cost: 0, target: 'none', value: [2, 3], weight: 1,
    text: (v) => `Dober ${v} karty. Pak zmizí z balíčku`,
  },
  klubicko: {
    name: 'Klubíčko', type: 'trik', cost: 3, target: 'side', value: [8, 12], weight: 1,
    text: (v) => `${v} zranění všem slizům na straně a odhodí je`,
  },
  mnau: {
    name: 'Bojové zamňoukání', type: 'trik', cost: 4, target: 'wall', value: [8, 12], weight: 1,
    text: (v) => `Útok u hradby 2× rychlejší na ${v}\u00a0s`,
  },
  oprava: {
    name: 'Oprava hradby', type: 'trik', cost: 5, target: 'wall', value: [50, 75], weight: 1,
    text: (v) => `+${v} životů hradbě`,
  },
  rozkaz: {
    name: 'Povolávací rozkaz', type: 'trik', cost: 5, target: 'none', value: [2, 3], weight: 1,
    text: (v) => `Dober z balíčku ${v} obránkyně`,
  },
  sul: {
    name: 'Sůl', type: 'trik', cost: 8, target: 'side', value: [15, 22], weight: 1,
    text: (v) => `${v} zranění všem slizům na straně`,
  },
};

export const CARD_KEYS = Object.keys(CARDS) as CardKey[];

export const START_DECK: CardKey[] = [
  'brigada', 'brigada', 'brigada',
  'drapalka', 'drapalka', 'drapalka',
  'lucistnice', 'domek',
];

export const isUnit = (key: CardKey): key is UnitKey => CARDS[key].type === 'obrana';

export const cardText = (key: CardKey, up: boolean): string =>
  CARDS[key].text(CARDS[key].value[up ? 1 : 0]);

// ---------- Rádkyně ----------

export type AdvisorKey = 'ucetni' | 'stavitelka' | 'kucharka' | 'postovni';

export const ADVISORS: Record<AdvisorKey, { name: string; text: string; value: number }> = {
  ucetni: { name: 'Účetní', text: 'Brigáda dává o 2 rybky víc', value: 2 },
  stavitelka: { name: 'Stavitelka', text: 'Hradby mají o 50 životů víc', value: 50 },
  kucharka: { name: 'Kuchařka', text: 'Obránkyně mají o 5 životů víc', value: 5 },
  postovni: { name: 'Poštovní', text: 'Časovač dobírání je o 4 s kratší', value: 4 },
};

export const ADVISOR_KEYS = Object.keys(ADVISORS) as AdvisorKey[];

/** Co se děje po které vlně (karta je po každé). */
export const AFTER_WAVE = {
  improve: [3, 6, 9],
  advisor: [4, 7],
  shop: [2, 5, 8],
};
