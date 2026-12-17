// Čísla hry: pravidla, karty, slizy, odemykání. Vlny jsou v encounters.ts, události v events.ts.
import { num, plural, tr } from '../i18n.ts';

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
  waveGrowth: 0.21,
  /** Nekonečný režim: o kolik se po 10. vlně síla slizů každou vlnu násobí navíc. */
  endlessGrowth: 1.1,
  /** Za kolik zelených slizů stojí jedna strana klidnější vlny, kolikrát víc těžší a o kolik nejvýš přibude. */
  endlessSize: 10,
  endlessHard: 1.5,
  endlessCrowd: 10,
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
  alarmSeconds: 8,
  alarmHeal: 10,
  creamSlow: 0.5,
  kasickaPer: 10,
  zoldnerkaPer: 10,
  fireworkBase: 6,
  bankGold: 30,
  buildHeal: 20,
  buildGold: 6,
  katapultPeriod: 3,
  katapultTargets: 4,
  /** O kolik je každá další palisáda dražší. */
  palisadeStep: 10,
  balistaPeriod: 3,
  /** O kolik dál než věž dostřelí balista. */
  balistaRange: 120,
  /** Do jaké vzdálenosti jsou dvě budovy sousedky (pro Tržiště). */
  neighbor: 80,
  /** Nejvyšší stupeň budovy (0 = základní). */
  buildingTop: 2,
  /** Vylepšení budovy stojí tuto část ceny karty, a za každý další stupeň o upgradeStep víc. */
  upgradeBase: 0.6,
  upgradeStep: 0.4,
  winStars: 5,
  /** Od kterého stupně obtížnosti je za výhru o 2 hvězdičky víc než na předchozím, ne jen o 1. */
  hardLevel: 6,
  /** Po kolika vlnách nad 10. je další hvězdička. */
  endlessStarEvery: 2,
  /** Loužička po rozpláclém slizu: kolik sekund vydrží a jak rychlé jsou v ní ostatní slizy. */
  puddleSeconds: 8,
  puddleSlow: 0.7,
  /** Jak daleko loužička sahá, v poloměrech slizu. */
  puddleSize: 1.2,
} as const;

// Vzdálenosti od středu města, ve „světových“ jednotkách.
export const GEO = {
  hall: 70,
  /** Hradby od středu: první stojí od začátku, další přidávají palisády. */
  walls: [260, 440, 600],
  spawn: 795,
  spawnGap: 18,
  contact: 35,
  unitSpeed: 220,
  innerSlots: [-196, -122, 122, 196],
  /** Místa pro budovy, která přidá palisáda: za druhou a za třetí hradbou. */
  ringSlots: [[], [318, 386], [498, 566]],
  /** Jak daleko za budovu dostřelí věž. Čím blíž hradbě stojí, tím dál dosáhne. */
  towerRange: 285,
} as const;

// ---------- Obránkyně ----------

export type UnitKey =
  | 'drapalka' | 'lucistnice' | 'stitonoska' | 'lecitelka' | 'bomberka'
  | 'sermirka' | 'trubacka'
  | 'ulicnice' | 'partacka' | 'carodejka' | 'zoldnerka'
  | 'kopinice' | 'kapitanka';

export interface UnitDef {
  hp: number;
  atk: number;
  period: number;
  range: number;
  front: boolean;
  targets: number;
  heal: number;
  /** O kolik zrychlí ostatní u stejné hradby (0.3 = o 30 %). */
  haste?: number;
  /** Nezabírá obyvatelku. */
  stray?: boolean;
  /** Útok navíc za každou další obránkyni u hradby. */
  pack?: number;
  /** Zranění všem slizům na její straně za každý zahraný trik. */
  spell?: number;
  /** Nejvyšší útok navíc z ušetřených rybek. */
  greed?: number;
  /** O jakou část sníží zranění všem obránkyním u své hradby. Nesčítá se. */
  guard?: number;
  // Jen u druhé větve vylepšení, viz branches.ts.
  /** Míří na největší sliz místo nejbližšího. */
  big?: boolean;
  /** Zranění každému, kdo ji praští. */
  thorns?: number;
  /** O kolik odhodí zasažené slizy. */
  push?: number;
  /** Útok navíc pro všechny ostatní u hradby. */
  cheer?: number;
  /** Kolik životů vrátí hradbě i všem u ní za každý zahraný trik. */
  soothe?: number;
  /** Rybky za každý sliz, který sama dorazí. */
  bounty?: number;
  /** Zranění všem slizům na straně, když uteče. */
  parting?: number;
  /** O jakou část útoku zesílí, než přijde o všechny životy. */
  fury?: number;
  /** O jakou část zpomalí slizy na své straně. Nesčítá se. */
  daunt?: number;
  /** Slizy útočí nejdřív na ni. */
  taunt?: boolean;
}

export const UNITS: Record<UnitKey, UnitDef> = {
  drapalka: { hp: 30, atk: 4, period: 1, range: 75, front: true, targets: 1, heal: 0 },
  lucistnice: { hp: 15, atk: 3, period: 1, range: 185, front: false, targets: 1, heal: 0 },
  stitonoska: { hp: 70, atk: 2, period: 1, range: 75, front: true, targets: 1, heal: 0 },
  lecitelka: { hp: 15, atk: 0, period: 1, range: 0, front: false, targets: 0, heal: 3 },
  bomberka: { hp: 20, atk: 6, period: 2.5, range: 155, front: false, targets: 3, heal: 0 },
  sermirka: { hp: 40, atk: 8, period: 1, range: 75, front: true, targets: 1, heal: 0 },
  trubacka: { hp: 15, atk: 0, period: 1, range: 0, front: false, targets: 0, heal: 0, haste: 0.4 },
  ulicnice: { hp: 8, atk: 1, period: 1, range: 75, front: true, targets: 1, heal: 0, stray: true },
  partacka: { hp: 25, atk: 2, period: 1, range: 75, front: true, targets: 1, heal: 0, pack: 1 },
  carodejka: { hp: 20, atk: 3, period: 1, range: 185, front: false, targets: 1, heal: 0, spell: 6 },
  zoldnerka: { hp: 45, atk: 3, period: 1, range: 75, front: true, targets: 1, heal: 0, greed: 8 },
  kopinice: { hp: 28, atk: 6, period: 1, range: 135, front: true, targets: 1, heal: 0 },
  kapitanka: { hp: 45, atk: 4, period: 1, range: 75, front: true, targets: 1, heal: 0, guard: 0.25 },
};

// ---------- Slizy ----------

export type EnemyKey =
  | 'zeleny' | 'skokan' | 'delivy' | 'maly' | 'kysely'
  | 'hltoun' | 'chuva' | 'samanka'
  | 'velky' | 'hrnec' | BossKey;
export type BossKey = 'kral' | 'kralovna' | 'dvojce';

export interface EnemyDef {
  name: string;
  /** Čím je zvláštní, pro přehled v menu. */
  note: string;
  hp: number;
  atk: number;
  speed: number;
  radius: number;
  jumps?: boolean;
  splits?: boolean;
  acid?: boolean;
  heavy?: boolean;
  spawns?: boolean;
  /** Plive na hradbu už z téhle vzdálenosti a přitom se jen pomalu plazí blíž. */
  spits?: number;
  /** Když na bojišti nezbude další stejný, zuří. */
  twin?: boolean;
  /** Místo první rány spolkne obránkyni z přední řady, couvne s ní z dosahu a drží ji, dokud ho někdo nerozplácne. */
  gulps?: boolean;
  /** Kolik malých slizů nese. Seskáčou u hradby, nebo když padne. */
  riders?: number;
  /** Kolik životů vrací ostatním slizům na své straně při každém léčení. Sám se drží za nimi. */
  heals?: number;
  /** O kolik je slabší každá rána, která ho zasáhne. */
  armor?: number;
  /** Krátký popis do předpovědi vlny. */
  hint?: string;
}

export const ENEMIES: Record<EnemyKey, EnemyDef> = {
  zeleny: { name: tr('Zelený sliz'), note: tr('Nic zvláštního, jen jich bývá hodně.'), hp: 12, atk: 2, speed: 30, radius: 24 },
  skokan: { name: tr('Skokan'), note: tr('Přeskočí přední řadu i loužičky a útočí na ty, kdo stojí za hradbou.'), hp: 8, atk: 2, speed: 50, radius: 20, jumps: true },
  delivy: { name: tr('Dělivý sliz'), note: tr('Po porážce se rozpadne na dva malé slizy.'), hp: 24, atk: 3, speed: 25, radius: 30, splits: true },
  maly: { name: tr('Malý sliz'), note: tr('Zbude z dělivého slizu, nosí ho Slizí chůva a vypouští ho Král Sliz.'), hp: 6, atk: 1, speed: 35, radius: 15 },
  kysely: { name: tr('Kyselý sliz'), note: tr('Hradbám dává dvojnásobné zranění.'), hp: 18, atk: 3, speed: 25, radius: 26, acid: true },
  hltoun: {
    name: tr('Hltoun'), hint: tr('spolkne obránkyni z přední řady'),
    note: tr('Spolkne první obránkyni v přední řadě a couvne s ní z jejího dosahu. Vrátí se celá, jakmile ho někdo rozplácne. Pomůžou střelkyně a věže.'),
    hp: 30, atk: 3, speed: 22, radius: 30, gulps: true,
  },
  chuva: {
    name: tr('Slizí chůva'), hint: tr('nese čtyři malé slizy'),
    note: tr('Na zádech nese čtyři malé slizy. Seskáčou, až dojde k hradbě nebo až ji rozplácneš. Pomůžou triky, které zasáhnou celou stranu.'),
    hp: 24, atk: 2, speed: 22, radius: 32, riders: 4,
  },
  samanka: {
    name: tr('Šamanka'), hint: tr('léčí ostatní slizy'),
    note: tr('Každé 2 sekundy léčí ostatní slizy na své straně a drží se za nimi, kam přední řada nedosáhne. Pomůžou silné rány, které sliz porazí dřív, než ho stihne vyléčit.'),
    hp: 16, atk: 1, speed: 24, radius: 25, heals: 5,
  },
  velky: { name: tr('Velký sliz'), note: tr('Malý boss. Klubíčko ho skoro neodhodí.'), hp: 120, atk: 6, speed: 18, radius: 54, heavy: true },
  hrnec: {
    name: tr('Sliz v hrnci'), hint: tr('slabé rány skoro necítí'),
    note: tr('Malý boss. Hrnec na hlavě ubere z každé rány 2. Platí na něj silné rány, slabé ho jen lechtají.'),
    hp: 60, atk: 6, speed: 18, radius: 48, heavy: true, armor: 2,
  },
  kral: { name: tr('Král Sliz'), note: tr('Finální boss. Každých 10 sekund vypustí dva malé slizy.'), hp: 200, atk: 6, speed: 12, radius: 82, heavy: true, spawns: true },
  kralovna: { name: tr('Kyselá královna'), note: tr('Finální boss. Plive kyselinu na hradbu z dálky, kam přední řada dlouho nedosáhne. Obránkyň si nevšímá.'), hp: 180, atk: 1.5, speed: 14, radius: 70, heavy: true, spits: 130 },
  dvojce: { name: tr('Slizí dvojče'), note: tr('Finální boss. Z každé strany přijde jedno. Když první padne, druhé začne zuřit: pohybuje se i útočí dvakrát rychleji.'), hp: 150, atk: 5, speed: 14, radius: 62, heavy: true, twin: true },
};

export const KING_SPAWN_PERIOD = 10;
export const HEAL_PERIOD = 2; // jak často Šamanka léčí
export const HIDE_KEEP = 115; // jak daleko od hradby se drží Šamanka a plný Hltoun, přední řada tam nedosáhne
export const HIDE_HASTE = 3; // kolikrát rychleji couvá
export const SPIT_CREEP = 0.25; // zlomek rychlosti, kterým se plazí, když plive
export const TWIN_RAGE = 2;

/** Zlom bosse: od téhle části životů zkouší svůj kousek. */
export const BOSS_HALF = 0.5;
/** Jak dlouho se na kousek chystá. Bojuje přitom dál. */
export const PLOT_SECONDS = 4;
/** Poslední chvíle chystání, kdy už je ve vzduchu a zarazit nejde. */
export const PLOT_AIR = 0.6;
/** Jakou část životů mu hráč musí během chystání ubrat, aby kousek nevyšel. */
export const PLOT_FOIL = 0.2;
/** Za jak dlouho po kousku se začne chystat znovu. Dvojče svačinu hodí jen jednou. */
export const PLOT_REST = 15;
/** Král dopadne na hradbu silou tolika svých ran a zavře budovu nejblíž k ní na tolik sekund. */
export const KING_STOMP = 1;
export const KING_SHUT = 10;
/** Kyselý déšť zraní každou u hradby silou tolika ran Královny. */
export const QUEEN_RAIN = 2;

export interface BossDef {
  wave: string;
  coming: string;
  beaten: string;
  tip: string;
  /** Co začne dělat v půlce životů. */
  turn: string;
  /** Varování nad bossem, dokud se na to chystá. */
  plot: string;
  /** Hláška při příchodu, u dvojčat i odpověď toho vpravo. */
  line: string;
  reply?: string;
  /** Poslední slova. */
  last: string;
}

/** Finální bossové. V 10. vlně přijde jeden vylosovaný, na nejvyšším stupni dva. V nekonečném režimu se po jednom vracejí. */
export const BOSSES: Record<BossKey, BossDef> = {
  kral: {
    wave: tr('Král Sliz'), coming: tr('Přichází Král Sliz!'), beaten: tr('Král Sliz je jen loužička na dlažbě.'),
    tip: tr('Přijde z jedné strany a pořád přibývají malé slizy. Pomůže pevná přední řada a karty, které zasáhnou víc slizů naráz.'),
    turn: tr('Začne skákat na hradbu. Každý skok jí ubere životy a na {0} s zavře budovu, která je k ní nejblíž.', KING_SHUT),
    plot: tr('Chystá se skočit!'), line: tr('Ta radnice bude moje koupel!'), last: tr('Moje koruna!'),
  },
  kralovna: {
    wave: tr('Kyselá královna'), coming: tr('Přichází Kyselá královna!'), beaten: tr('Po Kyselé královně zbyl jen flek, který nejde vyčistit.'),
    tip: tr('Připrav střelkyně, věže a triky, ať ji zraníš, než rozleptá hradbu. Hodí se i palisáda a oprava hradby.'),
    turn: tr('Začne na obránkyně u hradby spouštět kyselý déšť. Když je včas přesuneš jinam, nic se jim nestane.'),
    plot: tr('Chystá kyselý déšť!'), line: tr('Fuj, tady je čisto. To hned napravím.'), last: tr('Takhle čistě jsem ještě neskončila…'),
  },
  dvojce: {
    wave: tr('Slizí dvojčata'), coming: tr('Přichází Slizí dvojčata!'), beaten: tr('Ze Slizích dvojčat je jedna společná louže.'),
    tip: tr('Potřebuješ obránkyně na obou stranách. Nejlepší je oslabit obě dvojčata stejně a dorazit je krátce po sobě.'),
    turn: tr('Zdravější dvojče hodí tomu oslabenému přes město svačinu a srovná mu životy podle sebe. Každé to udělá nejvýš jednou.'),
    plot: tr('Chystá svačinu pro druhé!'), line: tr('Já to vezmu zleva…'), reply: tr('…a já zprava!'), last: tr('Hlavně že spolu.'),
  },
};

export const BOSS_KEYS = Object.keys(BOSSES) as BossKey[];

/** Jak kousku zabránit. Platí pro všechny bosse stejně. */
export const FOIL_TEXT = tr('Boss se na to vždycky {0} sekundy chystá. Když mu mezitím ubereš životy, které na ukazateli blikají žlutě, nevyjde to.', PLOT_SECONDS);
/** Popis slizu do přehledu a nápověd, u bosse i se zlomem. */
export const slimeNote = (key: EnemyKey): string =>
  (key in BOSSES ? `${ENEMIES[key].note} ${tr('V půlce životů')}: ${BOSSES[key as BossKey].turn} ${FOIL_TEXT}` : ENEMIES[key].note);

// ---------- Karty ----------

export type CardKey =
  | 'brigada' | 'trh' | 'dane' | 'slofik'
  | 'domek' | 'rybarna' | 'dvorek' | 'vez' | 'palisada'
  | UnitKey
  | 'santa' | 'klubicko' | 'mnau' | 'oprava' | 'rozkaz' | 'sul'
  | 'prehlidka' | 'kasicka' | 'svacinka' | 'smetana'
  | 'najem' | 'salva' | 'cajovna' | 'ohnostroj' | 'mesec'
  | 'obchod' | 'katapult' | 'ozvena'
  | 'knihovna' | 'kovarna' | 'sberna' | 'stodola' | 'balista' | 'trziste' | 'osetrovna';

/** Styly balíčku. Karty stejného stylu se navzájem posilují. */
export type StyleKey = 'pevnost' | 'smecka' | 'kouzla' | 'poklad';

export const STYLES: Record<StyleKey, { name: string; text: string }> = {
  pevnost: { name: tr('Pevnost'), text: tr('Věže a budovy') },
  smecka: { name: tr('Smečka'), text: tr('Hodně obránkyň pohromadě') },
  kouzla: { name: tr('Kouzla'), text: tr('Hodně zahraných triků') },
  poklad: { name: tr('Poklad'), text: tr('Ušetřené rybky') },
};

export const STYLE_KEYS = Object.keys(STYLES) as StyleKey[];

export type CardType = 'eko' | 'stavba' | 'obrana' | 'trik';
/** slot = místo ve městě pro budovu, hráč ho vybírá. */
export type TargetKind = 'none' | 'side' | 'wall' | 'slot';

export interface CardDef {
  name: string;
  type: CardType;
  cost: number;
  target: TargetKind;
  /** Hlavní účinek: základní a vylepšený. */
  value: [number, number];
  /** Kolikrát je karta v osudí odměn (0 = nenabízí se). */
  weight: number;
  style?: StyleKey;
  text: (v: number) => string;
}

export { plural };

const fish = (n: number) => `${num(n)} ${plural(n, 'rybka', 'rybky', 'rybek')}`;

/** Poslední řádek karty: životy a útok nebo léčení. */
export function unitLine(u: UnitDef, mul = 1): string {
  const hp = `♥ ${Math.round(u.hp * mul)}`;
  if (!u.heal && !u.atk) return hp;
  return `${hp}, ${u.heal ? tr('léčí {0}/s', num(u.heal * mul))
    : u.period === 1 ? tr('útok {0}/s', num(u.atk * mul)) : tr('útok {0} za {1} s', num(u.atk * mul), num(u.period))}`;
}

/** Vylepšená obránkyně má životy i útok krát 1,5. */
const unitText = (key: UnitKey, role: string) => (mul: number) => {
  const u = UNITS[key];
  return `${u.haste ? tr('Zrychlí ostatní u hradby o {0} %', Math.round(u.haste * mul * 100)) : role}\n${unitLine(u, mul)}`;
};

export const CARDS: Record<CardKey, CardDef> = {
  brigada: {
    name: tr('Brigáda'), type: 'eko', cost: 0, target: 'none', value: [4, 6], weight: 0,
    text: (v) => `+${fish(v)}`,
  },
  trh: {
    name: tr('Rybí trh'), type: 'eko', cost: 4, target: 'none', value: [2, 3], weight: 1,
    text: (v) => tr('+{0} za každou volnou obyvatelku', fish(v)),
  },
  dane: {
    name: tr('Výběr daní'), type: 'eko', cost: 4, target: 'none', value: [2, 3], weight: 1, style: 'poklad',
    text: (v) => tr('Hned vybere daň {0}×', v),
  },
  slofik: {
    name: tr('Šlofík'), type: 'eko', cost: 2, target: 'none', value: [0, 1], weight: 1,
    text: (v) => (v ? tr('Nová ruka je hned zdarma. Dober 1 kartu') : tr('Nová ruka je hned zdarma')),
  },
  domek: {
    name: tr('Domek'), type: 'stavba', cost: 10, target: 'slot', value: [3, 5], weight: 2,
    text: (v) => `+${v} ${plural(v, 'obyvatelka', 'obyvatelky', 'obyvatelek')}`,
  },
  rybarna: {
    name: tr('Rybárna'), type: 'stavba', cost: 15, target: 'slot', value: [2, 3], weight: 1,
    text: (v) => tr('+{0} ke každé dani', fish(v)),
  },
  dvorek: {
    name: tr('Tréninkový dvorek'), type: 'stavba', cost: 18, target: 'slot', value: [1, 1.5], weight: 1, style: 'smecka',
    text: (v) => tr('Obránkyně mají +{0} k útoku', num(v)),
  },
  vez: {
    name: tr('Strážní věž'), type: 'stavba', cost: 20, target: 'slot', value: [4, 6], weight: 1, style: 'pevnost',
    text: (v) => tr('Střílí za {0} každou sekundu. Čím blíž hradbě stojí, tím dál dostřelí', v),
  },
  palisada: {
    name: tr('Palisáda'), type: 'stavba', cost: 25, target: 'side', value: [100, 150], weight: 1, style: 'pevnost',
    text: (v) => tr('Předsunutá hradba (♥ {0}) a 2 místa pro budovy. Na každé straně až 2, každá další je o {1} rybek dražší', v, RULES.palisadeStep),
  },
  drapalka: {
    name: tr('Drápalka'), type: 'obrana', cost: 11, target: 'wall', value: [1, 1.5], weight: 1,
    text: unitText('drapalka', tr('Přední řada.')),
  },
  lucistnice: {
    name: tr('Lučištnice'), type: 'obrana', cost: 14, target: 'wall', value: [1, 1.5], weight: 2,
    text: unitText('lucistnice', tr('Střílí zpoza hradby.')),
  },
  stitonoska: {
    name: tr('Štítonoška'), type: 'obrana', cost: 17, target: 'wall', value: [1, 1.5], weight: 2,
    text: unitText('stitonoska', tr('Přední řada.')),
  },
  lecitelka: {
    name: tr('Léčitelka'), type: 'obrana', cost: 20, target: 'wall', value: [1, 1.5], weight: 1,
    text: unitText('lecitelka', tr('Stojí za hradbou.')),
  },
  bomberka: {
    name: tr('Bombardérka'), type: 'obrana', cost: 25, target: 'wall', value: [1, 1.5], weight: 1,
    text: unitText('bomberka', tr('Až 3 slizy naráz.')),
  },
  santa: {
    name: tr('Šanta'), type: 'trik', cost: 0, target: 'none', value: [2, 3], weight: 1,
    text: (v) => tr('Dober {0} karty. Pak zmizí z balíčku', v),
  },
  klubicko: {
    name: tr('Klubíčko'), type: 'trik', cost: 3, target: 'side', value: [8, 12], weight: 1, style: 'kouzla',
    text: (v) => tr('{0} zranění všem slizům na straně a odhodí je', v),
  },
  mnau: {
    name: tr('Bojové zamňoukání'), type: 'trik', cost: 4, target: 'wall', value: [8, 12], weight: 1,
    text: (v) => tr('Útok u hradby 2× rychlejší na {0} s', v),
  },
  oprava: {
    name: tr('Oprava hradby'), type: 'trik', cost: 5, target: 'wall', value: [50, 75], weight: 1,
    text: (v) => tr('+{0} životů hradbě', v),
  },
  rozkaz: {
    name: tr('Povolávací rozkaz'), type: 'trik', cost: 5, target: 'none', value: [2, 3], weight: 1,
    text: (v) => tr('Dober z balíčku {0} obránkyně', v),
  },
  sul: {
    name: tr('Sůl'), type: 'trik', cost: 8, target: 'side', value: [15, 22], weight: 1, style: 'kouzla',
    text: (v) => tr('{0} zranění všem slizům na straně', v),
  },

  // Pevnost
  najem: {
    name: tr('Nájemné'), type: 'eko', cost: 2, target: 'none', value: [2, 3], weight: 1, style: 'pevnost',
    text: (v) => tr('+{0} za každou budovu', fish(v)),
  },
  salva: {
    name: tr('Salva'), type: 'trik', cost: 4, target: 'none', value: [5, 8], weight: 1, style: 'pevnost',
    text: (v) => tr('Každá věž hned {0}× vystřelí', v),
  },
  // Smečka
  ulicnice: {
    name: tr('Uličnice'), type: 'obrana', cost: 8, target: 'wall', value: [1, 1.5], weight: 1, style: 'smecka',
    text: unitText('ulicnice', tr('Nezabírá obyvatelku.')),
  },
  partacka: {
    name: tr('Parťačka'), type: 'obrana', cost: 18, target: 'wall', value: [1, 1.5], weight: 1, style: 'smecka',
    text: (mul) => unitText('partacka', tr('Útok +{0} za každou další u hradby', num(UNITS.partacka.pack! * mul)))(mul),
  },
  // Kouzla
  carodejka: {
    name: tr('Čarodějka'), type: 'obrana', cost: 16, target: 'wall', value: [1, 1.5], weight: 1, style: 'kouzla',
    text: (mul) => unitText('carodejka', tr('Tvůj trik zraní slizy na její straně o {0}', UNITS.carodejka.spell! * mul))(mul),
  },
  cajovna: {
    name: tr('Čajovna'), type: 'stavba', cost: 10, target: 'slot', value: [2, 3], weight: 1, style: 'kouzla',
    text: (v) => tr('+{0} za každý zahraný trik', fish(v)),
  },
  ohnostroj: {
    name: tr('Ohňostroj'), type: 'trik', cost: 6, target: 'side', value: [3, 5], weight: 1, style: 'kouzla',
    text: (v) => tr('{0} zranění všem na straně, +{1} za každý trik této vlny', RULES.fireworkBase, v),
  },
  // Poklad
  zoldnerka: {
    name: tr('Žoldnéřka'), type: 'obrana', cost: 16, target: 'wall', value: [1, 1.5], weight: 1, style: 'poklad',
    text: (mul) => unitText('zoldnerka', tr('Útok +1 za každých {0} rybek, nejvýš +{1}', RULES.zoldnerkaPer, UNITS.zoldnerka.greed! * mul))(mul),
  },
  mesec: {
    name: tr('Rána měšcem'), type: 'trik', cost: 3, target: 'side', value: [40, 60], weight: 1, style: 'poklad',
    text: (v) => tr('Zraní největší sliz o tolik, kolik máš rybek, nejvýš o {0}', v),
  },
  kasicka: {
    name: tr('Kasička'), type: 'stavba', cost: 10, target: 'slot', value: [5, 8], weight: 1, style: 'poklad',
    text: (v) => tr('Daň +1 za každých {0} ušetřených rybek, nejvýš +{1}', RULES.kasickaPer, v),
  },

  // Odemykají se hvězdičkami, viz UNLOCKS.
  sermirka: {
    name: tr('Šermířka'), type: 'obrana', cost: 17, target: 'wall', value: [1, 1.5], weight: 2,
    text: unitText('sermirka', tr('Přední řada.')),
  },
  trubacka: {
    name: tr('Trubačka'), type: 'obrana', cost: 15, target: 'wall', value: [1, 1.5], weight: 1, style: 'smecka',
    text: unitText('trubacka', ''),
  },
  prehlidka: {
    name: tr('Přehlídka'), type: 'eko', cost: 2, target: 'none', value: [1, 1.5], weight: 1, style: 'smecka',
    text: (v) => tr('+{0} za každou obránkyni', fish(v)),
  },
  svacinka: {
    name: tr('Svačinka'), type: 'trik', cost: 4, target: 'wall', value: [20, 30], weight: 1,
    text: (v) => tr('Vyléčí obránkyně u hradby o {0} životů', v),
  },
  smetana: {
    name: tr('Smetana'), type: 'trik', cost: 5, target: 'side', value: [8, 12], weight: 1, style: 'kouzla',
    text: (v) => tr('Slizy na straně jsou {0} s dvakrát pomalejší', v),
  },
  kopinice: {
    name: tr('Kopinice'), type: 'obrana', cost: 18, target: 'wall', value: [1, 1.5], weight: 1,
    text: unitText('kopinice', tr('Přední řada, dosáhne daleko.')),
  },
  obchod: {
    name: tr('Výhodný obchod'), type: 'eko', cost: 4, target: 'none', value: [15, 22], weight: 1, style: 'poklad',
    text: (v) => tr('Zdvojnásobí zbylé rybky, nejvýš +{0}', v),
  },
  katapult: {
    name: tr('Katapult'), type: 'stavba', cost: 23, target: 'slot', value: [5, 8], weight: 1, style: 'pevnost',
    text: (v) => tr('Každé {0} s zraní až {1} slizy za {2} na své straně', RULES.katapultPeriod, RULES.katapultTargets, v),
  },
  ozvena: {
    name: tr('Ozvěna'), type: 'trik', cost: 2, target: 'none', value: [1, 2], weight: 1, style: 'kouzla',
    text: (v) => (v === 1 ? tr('Vrátí do ruky poslední odložený trik') : tr('Vrátí do ruky {0} poslední odložené triky', v)),
  },
  // Budovy
  knihovna: {
    name: tr('Knihovna'), type: 'stavba', cost: 16, target: 'slot', value: [30, 22], weight: 1, style: 'kouzla',
    text: (v) => tr('Každých {0} s dobere 1 kartu', v),
  },
  kovarna: {
    name: tr('Kovárna'), type: 'stavba', cost: 18, target: 'slot', value: [1, 2], weight: 1,
    text: (v) => (v === 1 ? tr('Po každé vlně vylepší 1 náhodnou kartu') : tr('Po každé vlně vylepší {0} náhodné karty', v)),
  },
  sberna: {
    name: tr('Sběrna slizu'), type: 'stavba', cost: 12, target: 'slot', value: [1, 2], weight: 1, style: 'poklad',
    text: (v) => tr('+{0} za každý rozplácnutý sliz', fish(v)),
  },
  stodola: {
    name: tr('Stodola'), type: 'stavba', cost: 10, target: 'slot', value: [2, 3], weight: 1,
    text: (v) => tr('+{0} za každou kartu, kterou odhodíš při nové ruce', fish(v)),
  },
  balista: {
    name: tr('Balista'), type: 'stavba', cost: 22, target: 'slot', value: [12, 18], weight: 1, style: 'pevnost',
    text: (v) => tr('Každé {0} s zraní největší sliz na své straně za {1}. Dostřelí dál než věž', RULES.balistaPeriod, v),
  },
  trziste: {
    name: tr('Tržiště'), type: 'stavba', cost: 14, target: 'slot', value: [1, 2], weight: 1, style: 'pevnost',
    text: (v) => tr('Daň +{0} za každou budovu hned vedle', v),
  },
  osetrovna: {
    name: tr('Ošetřovna'), type: 'stavba', cost: 15, target: 'slot', value: [1, 1.5], weight: 1, style: 'smecka',
    text: (v) => tr('Obránkyně na její straně se léčí o {0} za sekundu i v boji', num(v)),
  },
  kapitanka: {
    name: tr('Kapitánka'), type: 'obrana', cost: 20, target: 'wall', value: [1, 1.5], weight: 1, style: 'smecka',
    text: (mul) => unitText('kapitanka', tr('Všechny u hradby ztrácejí o {0} % méně životů', Math.round(UNITS.kapitanka.guard! * 100)))(mul),
  },
};

export const CARD_KEYS = Object.keys(CARDS) as CardKey[];

export const isUnit = (key: CardKey): key is UnitKey => CARDS[key].type === 'obrana';

export const cardText = (key: CardKey, up: boolean): string =>
  CARDS[key].text(CARDS[key].value[up ? 1 : 0]);

// ---------- Rádkyně ----------

export type AdvisorKey =
  | 'ucetni' | 'stavitelka' | 'kucharka' | 'postovni' | 'zvedka' | 'svadlena'
  | 'delostrelkyne' | 'naborarka' | 'knihovnice' | 'bankerka'
  | 'hodinarka' | 'hledacka';

export const ADVISORS: Record<AdvisorKey, { name: string; text: string; value: number; style?: StyleKey }> = {
  ucetni: { name: tr('Účetní'), text: tr('Brigáda dává o 2 rybky víc'), value: 2 },
  stavitelka: { name: tr('Stavitelka'), text: tr('Hradby mají o 50 životů víc'), value: 50 },
  kucharka: { name: tr('Kuchařka'), text: tr('Obránkyně mají o 5 životů víc'), value: 5 },
  postovni: { name: tr('Poštovní'), text: tr('Časovač dobírání je o 4 s kratší'), value: 4 },
  zvedka: { name: tr('Zvědka'), text: tr('Za dřív zavolanou vlnu je dvakrát víc rybek'), value: 2 },
  svadlena: { name: tr('Švadlena'), text: tr('Nová ruka má o 1 kartu víc'), value: 1 },
  hodinarka: { name: tr('Hodinářka'), text: tr('Schopnost vůdkyně je připravená o 20 s dřív'), value: 20 },
  hledacka: { name: tr('Hledačka'), text: tr('Po každé vlně vybíráš ze 4 karet'), value: 1 },
  // Mění pravidla, každá podporuje jeden styl.
  delostrelkyne: {
    name: tr('Dělostřelkyně'), text: tr('I ostatní budovy střílí jako věž, za 2 každou sekundu'), value: 2, style: 'pevnost',
  },
  naborarka: { name: tr('Náborářka'), text: tr('Když obránkyně uteče, přiběhne za ni Uličnice'), value: 1, style: 'smecka' },
  knihovnice: { name: tr('Knihovnice'), text: tr('Do každé nové ruky přidá 1 trik zdarma. Po zahrání nebo odložení zmizí'), value: 1, style: 'kouzla' },
  bankerka: {
    name: tr('Bankéřka'), text: tr('Dokud máš aspoň {0} rybek, stojí karty o 4 méně', RULES.bankGold), value: 4, style: 'poklad',
  },
};

/** Z čeho Knihovnice vybírá trik zdarma. */
export const LOANS: CardKey[] = ['klubicko', 'sul', 'ohnostroj', 'mnau'];

export const ADVISOR_KEYS = Object.keys(ADVISORS) as AdvisorKey[];

// ---------- Vůdkyně ----------

export type LeaderKey = 'micka' | 'liza' | 'roza';

export interface LeaderDef {
  name: string;
  /** Název schopnosti na tlačítku. */
  skill: string;
  text: string;
  deck: CardKey[];
}

export const LEADERS: Record<LeaderKey, LeaderDef> = {
  micka: {
    name: tr('Starostka Micka'), skill: tr('Výprodej'),
    text: tr('Odhodí ruku, za každou kartu dá {0} rybky a dobere novou', RULES.leaderGoldPerCard),
    deck: ['brigada', 'brigada', 'brigada', 'drapalka', 'drapalka', 'drapalka', 'lucistnice', 'domek'],
  },
  liza: {
    name: tr('Generálka Líza'), skill: tr('Poplach'),
    text: tr('Všechny obránkyně útočí {0} s dvakrát rychleji a vyléčí se o {1} životů', RULES.alarmSeconds, RULES.alarmHeal),
    deck: ['brigada', 'brigada', 'brigada', 'drapalka', 'drapalka', 'stitonoska', 'rozkaz', 'domek'],
  },
  roza: {
    name: tr('Architektka Róza'), skill: tr('Stavební den'),
    text: tr('Opraví všechny hradby o {0} životů a za každou budovu dá {1} rybek', RULES.buildHeal, RULES.buildGold),
    deck: ['brigada', 'brigada', 'brigada', 'drapalka', 'drapalka', 'lucistnice', 'oprava', 'domek'],
  },
};

export const LEADER_KEYS = Object.keys(LEADERS) as LeaderKey[];

// ---------- Postup mezi hrami ----------

/** Co se odemyká a za kolik nasbíraných hvězdiček. Co tu není, je k dispozici od začátku. */
export type Unlock = { stars: number } & (
  | { kind: 'card'; key: CardKey }
  | { kind: 'advisor'; key: AdvisorKey }
  | { kind: 'leader'; key: LeaderKey }
  | { kind: 'training'; key: TrainingKey }
);
/** Druhá větev vylepšení pro skupinu obránkyň, viz TRAININGS v branches.ts. */
export type TrainingKey = 'vycvik1' | 'vycvik2' | 'vycvik3' | 'vycvik4';
export type UnlockKey = Unlock['key'];

export const UNLOCKS: Unlock[] = [
  { stars: 6, kind: 'card', key: 'sermirka' },
  { stars: 14, kind: 'card', key: 'svacinka' },
  { stars: 23, kind: 'advisor', key: 'zvedka' },
  { stars: 28, kind: 'training', key: 'vycvik1' },
  { stars: 33, kind: 'card', key: 'prehlidka' },
  { stars: 44, kind: 'card', key: 'trubacka' },
  { stars: 56, kind: 'card', key: 'smetana' },
  { stars: 62, kind: 'training', key: 'vycvik2' },
  { stars: 69, kind: 'card', key: 'salva' },
  { stars: 83, kind: 'advisor', key: 'svadlena' },
  { stars: 100, kind: 'leader', key: 'liza' },
  { stars: 109, kind: 'training', key: 'vycvik3' },
  { stars: 118, kind: 'card', key: 'kopinice' },
  { stars: 136, kind: 'advisor', key: 'hodinarka' },
  { stars: 155, kind: 'card', key: 'obchod' },
  { stars: 175, kind: 'card', key: 'katapult' },
  { stars: 196, kind: 'advisor', key: 'hledacka' },
  { stars: 217, kind: 'card', key: 'ozvena' },
  { stars: 238, kind: 'card', key: 'kapitanka' },
  { stars: 249, kind: 'training', key: 'vycvik4' },
  { stars: 260, kind: 'leader', key: 'roza' },
];

export type StarDecorKey = 'lampiony' | 'zahony' | 'kasna' | 'socha' | 'balon';
export type PrizeKey =
  | 'truhliky' | 'kote' | 'skrabadlo' | 'drak' | 'duha'
  | 'motyli' | 'stopy' | 'oblacek' | 'vlastovky' | 'mesicek' | 'maskot';
export type DecorKey = StarDecorKey | PrizeKey;

/** Výzdoba města za další hvězdičky. Jen pro radost, na hru nemá vliv. */
export const DECORS: { stars: number; key: StarDecorKey; name: string }[] = [
  { stars: 300, key: 'lampiony', name: tr('Lampiony') },
  { stars: 340, key: 'zahony', name: tr('Květinové záhony') },
  { stars: 380, key: 'kasna', name: tr('Kašna') },
  { stars: 420, key: 'socha', name: tr('Zlatá socha') },
  { stars: 465, key: 'balon', name: tr('Horkovzdušný balon') },
];
/** Když má město všechno, přibude zlatá tlapka na prapor radnice za každých tolik hvězdiček. */
export const PAW_STARS = 50;

/**
 * Výzdoba, která se za hvězdičky získat nedá. `for` říká, co se počítá, `need` kolik je toho potřeba.
 * Nový druh odměny stačí přidat sem a do `prizeCount` v progress.ts.
 */
export interface Prize { key: PrizeKey; name: string; for: 'feats' | 'challenges'; need: number }

export const PRIZES: Prize[] = [
  { key: 'truhliky', name: tr('Květiny v oknech radnice'), for: 'feats', need: 3 },
  { key: 'kote', name: tr('Kotě na střeše radnice'), for: 'feats', need: 7 },
  { key: 'skrabadlo', name: tr('Velké škrabadlo'), for: 'feats', need: 11 },
  { key: 'drak', name: tr('Papírový drak'), for: 'feats', need: 15 },
  { key: 'duha', name: tr('Duha nad městem'), for: 'feats', need: 20 },
  // Za každou splněnou výzvu jedna.
  { key: 'motyli', name: tr('Motýli na náměstí'), for: 'challenges', need: 1 },
  { key: 'stopy', name: tr('Cestička z tlapek'), for: 'challenges', need: 2 },
  { key: 'oblacek', name: tr('Kočičí obláček'), for: 'challenges', need: 3 },
  { key: 'vlastovky', name: tr('Hejno vlaštovek'), for: 'challenges', need: 4 },
  { key: 'mesicek', name: tr('Měsíček s oušky'), for: 'challenges', need: 5 },
  { key: 'maskot', name: tr('Ochočený sliz na střeše'), for: 'challenges', need: 6 },
];

export interface Mods {
  enemyHp: number;
  enemyAtk: number;
  shopPrice: number;
  /** Kolik sekund je mezi vlnami. */
  wavePeriod: number;
  /** Místa pro budovy ve městě na začátku hry. */
  slots: readonly number[];
  /** Opraví se stojící hradba po vlně o RULES.wallRepair? Jinak se jen dorovná na RULES.wallRebuilt, když je na tom hůř než znovu postavená. */
  selfRepair: boolean;
  /** Kolik životů za sekundu si léčí obránkyně, když na její straně nejsou slizy. */
  unitRegen: number;
  /** Kolik různých bossů přijde v poslední vlně. */
  bosses: 1 | 2;
  /** Životy radnice a hradeb, rybky a obyvatelky na začátku. Mění je jen výzvy. */
  hallHp: number;
  wallHp: number;
  startGold: number;
  startCitizens: number;
  /** Chodí daně? */
  taxes: boolean;
}

/** Stupně obtížnosti. Každý platí i se všemi ztíženími pod sebou. */
export const LEVELS: { text: string; mods: Partial<Mods> }[] = [
  { text: tr('Základní hra bez ztížení'), mods: {} },
  { text: tr('Obchodnice chce za kartu 45 rybek'), mods: { shopPrice: 45 } },
  { text: tr('Slizy mají o 10 % víc životů'), mods: { enemyHp: 1.1 } },
  { text: tr('Slizy útočí o 10 % silněji'), mods: { enemyAtk: 1.1 } },
  { text: tr('Slizy mají o dalších 10 % víc životů'), mods: { enemyHp: 1.2 } },
  // Odsud se mění pravidla, ne jen síla slizů.
  { text: tr('Hradby se po vlně samy opraví jen do {0} životů', RULES.wallRebuilt), mods: { selfRepair: false } },
  { text: tr('Další vlna přijde už za {0} s', 50), mods: { wavePeriod: 50 } },
  { text: tr('Ve městě jsou jen 2 místa pro budovy, na každé straně jedno'), mods: { slots: [GEO.innerSlots[0], GEO.innerSlots[3]] } },
  { text: tr('Obránkyně se mezi boji samy neléčí'), mods: { unitRegen: 0 } },
  { text: tr('V poslední vlně přijdou dva různí bossové'), mods: { bosses: 2 } },
];

export const modsFor = (level: number): Mods => Object.assign(
  {
    enemyHp: 1, enemyAtk: 1, shopPrice: RULES.shopPrice, wavePeriod: RULES.wavePeriod, slots: GEO.innerSlots,
    selfRepair: true, unitRegen: RULES.unitRegen, bosses: 1,
    hallHp: RULES.hallHp, wallHp: RULES.wallHp, startGold: RULES.startGold, startCitizens: RULES.startCitizens, taxes: true,
  },
  ...LEVELS.slice(0, level).map((l) => l.mods),
);

/** Co se děje po které vlně (karta je po každé). */
export const AFTER_WAVE = {
  improve: [3, 6, 9],
  advisor: [4, 7],
  shop: [2, 5, 8],
  event: [3, 6, 9],
};
