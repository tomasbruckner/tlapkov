import {
  ADVISORS, ADVISOR_KEYS, AFTER_WAVE, BOSSES, BOSS_HALF, BOSS_KEYS, CARDS, CARD_KEYS, ENEMIES, GEO, HEAL_PERIOD, HIDE_HASTE, HIDE_KEEP, KING_SHUT,
  KING_SPAWN_PERIOD, KING_STOMP, LEADERS, LOANS, PLOT_AIR, PLOT_FOIL, PLOT_REST, PLOT_SECONDS, QUEEN_RAIN, RULES, SPIT_CREEP, STYLE_KEYS, TWIN_RAGE, UNITS, UNLOCKS, isUnit,
} from './data.ts';
import type { AdvisorKey, BossKey, CardKey, EnemyKey, LeaderKey, Mods, Side, StyleKey, UnitDef, UnitKey, UnlockKey } from './data.ts';
import { branchOpen, unitStats } from './branches.ts';
import { CHALLENGES, modsOf, stagesOf } from './challenges.ts';
import type { ChallengeKey } from './challenges.ts';
import { REWARD_GOLD, REWARD_HOME, REWARD_KEYS, WAVE_COUNT, addBoss } from './encounters.ts';
import type { RewardKey, Stage, WaveDef } from './encounters.ts';
import { DRAWN_EVENTS, EVENTS, hasSequel } from './events.ts';
import type { Effect, EventKey } from './events.ts';
import { BOSS_EVERY, endlessBoss, endlessFate, endlessStage, waveMul } from './endless.ts';
import { tr } from '../i18n.ts';
import { addDamage, addLoss, lateLedger, newLedger, parseLedger, share, waveOfMul } from './ledger.ts';
import type { Credit, Source } from './ledger.ts';
import { Rng } from './rng.ts';

/** Co si hráč zvolil a odemkl před hrou. Spolu s číslem hry určuje celý průběh. */
export interface Setup {
  level: number; // stupeň obtížnosti od 1
  leader: LeaderKey;
  unlocked: UnlockKey[];
  /** Výzva: má vlastní balíček, vlny a pravidla. Mezi vlnami se v ní nic nevybírá. */
  challenge?: ChallengeKey;
}

export const BASE_SETUP: Setup = { level: 1, leader: 'micka', unlocked: [] };

export interface Card {
  id: number;
  key: CardKey;
  up: boolean;
  /** Vylepšená druhou větví, viz branches.ts. Jen spolu s up. */
  alt?: boolean;
  /** Půjčená od Knihovnice: nic nestojí a nikdy nejde do balíčku. */
  loan?: boolean;
}

export interface Wall {
  side: Side;
  outer: boolean;
  d: number; // vzdálenost od středu
  hp: number;
  max: number;
  up: boolean;
  meow: number; // zbývající sekundy zamňoukání
  alarm: boolean; // zamňoukání spustil Poplach Generálky, ne trik
}

export interface Unit {
  id: number;
  key: UnitKey;
  card: boolean; // vylepšená
  alt: boolean; // druhou větví
  x: number; // poloha na mapě (vlevo záporná)
  px: number; // poloha v minulém kroku, pro plynulé kreslení
  hp: number;
  max: number;
  wall: Wall;
  slot: number; // pořadí ve své řadě
  cd: number;
  atkAt: number; // čas posledního útoku
  hurtAt: number;
  atPost: boolean;
  inside: number; // id slizu, který ji spolkl
}

export interface Enemy {
  id: number;
  key: EnemyKey;
  wave?: number; // se kterou vlnou přišel, i když vznikl až z jiného slizu
  side: Side;
  d: number;
  pd: number;
  hp: number;
  max: number;
  atk: number;
  mul: number;
  cd: number;
  spawnCd: number; // do dalšího vypuštění malých slizů nebo léčení
  atkAt: number;
  hurtAt: number;
  jumped: boolean;
  riders: number; // kolik malých slizů ještě nese
  turn: Turn | null; // kousek bosse, null = ještě na něj nedošlo
}

/** Co boss dělá od půlky životů: chystá se, nebo čeká na další pokus. */
export interface Turn {
  plot: number; // kolik sekund se ještě chystá, 0 = nechystá se
  mark: number; // pod kolik životů ho srazit, aby kousek nevyšel
  rest: number; // za kolik sekund to zkusí znovu
}

export interface Building {
  key: CardKey;
  /** Stupeň: 0 základní, 1 jako vylepšená karta, nejvýš RULES.buildingTop. */
  level: number;
  x: number;
  side: Side;
  cd: number;
  atkAt: number;
  builtAt: number;
  off: number; // kolik sekund je ještě zavřená po skoku Krále
}

/** Jedna z cest na rozcestí. Těžší má odměnu navíc. */
export interface Path { wave: WaveDef; reward: RewardKey | null }

/** Loužička po rozpláclém slizu. Zpomaluje slizy, které jsou v ní. */
export interface Puddle { side: Side; d: number; r: number; left: number; key: EnemyKey }

export type Choice =
  | { kind: 'card'; wave: number; options: CardKey[]; up: boolean }
  | { kind: 'path'; wave: number; options: Path[] } // wave = číslo vlny, o které se rozhoduje
  | { kind: 'event'; wave: number; key: EventKey; result: string | null }
  | { kind: 'improve'; wave: number }
  | { kind: 'advisor'; wave: number; options: AdvisorKey[] }
  | { kind: 'shop'; wave: number; options: { key: CardKey; sold: boolean }[] };

export type GameEvent =
  | { k: 'shot'; from: number; to: number; who: 'lucistnice' | 'bomberka' | 'carodejka' | 'vez' | 'katapult' | 'balista' | 'budova' | 'kralovna' }
  | { k: 'hit'; x: number; n: number; r: number }
  | { k: 'splat'; x: number; key: EnemyKey }
  | { k: 'flee'; x: number; key: UnitKey; alt: boolean }
  | { k: 'heal'; x: number; n: number }
  | { k: 'gold'; n: number; why: 'tax' | 'card' | 'wave' | 'leader' }
  | { k: 'wallHit'; x: number }
  | { k: 'wallFall'; x: number }
  | { k: 'rage'; x: number; key: EnemyKey }
  | { k: 'boss'; x: number; key: BossKey } // vyrazil na město
  | { k: 'plot' | 'foiled'; x: number; key: BossKey; first: boolean }
  | { k: 'stomp'; x: number; shut: number | null } // shut = místo zavřené budovy
  | { k: 'rain'; x: number }
  | { k: 'share'; from: number; to: number; n: number }
  | { k: 'gulp' | 'freed' | 'unload' | 'mend'; x: number }
  | { k: 'hallHit' }
  | { k: 'wave'; n: number }
  | { k: 'cleared'; n: number }
  | { k: 'build'; x: number }
  | { k: 'upgrade'; x: number }
  | { k: 'recruit' }
  | { k: 'yarn' | 'salt' | 'cream' | 'fireworks'; side: Side }
  | { k: 'meow' | 'repair' | 'snack' | 'spell' | 'purse'; x: number }
  | { k: 'draw' };

export type Phase = 'play' | 'choice' | 'won' | 'lost';
/**
 * Strana, případně konkrétní hradba (ring = pořadí od radnice, 0 je první), nebo místo pro budovu (x ze seznamu slots).
 */
export interface Target { side: Side; ring?: number; x?: number }

/**
 * Verze uložené hry. Nový údaj ji nemění, starší hra dostane jeho výchozí hodnotu. Když se údaj přejmenuje,
 * zruší nebo začne znamenat něco jiného, zvyš ji a v Game.load starší hru převeď.
 */
const SAVE_VERSION = 1;

/**
 * Výchozí hodnoty pro všechno, co během hry vzniká. Nový údaj patří sem, ne až tam, kde věc vzniká:
 * odtud se doplní i do her uložených dřív, než přibyl.
 */
const FRESH = {
  wall: { up: true, meow: 0, alarm: false },
  unit: { x: 0, px: 0, slot: 99, cd: 0, atkAt: -9, hurtAt: -9, atPost: false, inside: 0, alt: false },
  enemy: { cd: 0, spawnCd: KING_SPAWN_PERIOD, atkAt: -9, hurtAt: -9, jumped: false, riders: 0, turn: null },
  building: { cd: 0, atkAt: -9, off: 0 },
};

const sign = (s: Side) => (s === 0 ? -1 : 1);
export const enemyX = (e: { side: Side; d: number }) => sign(e.side) * e.d;
export const wallX = (w: Wall) => sign(w.side) * w.d;
/** Odměny se po 7. vlně pravidelně střídají po třech: 8. je jako 5., 9. jako 6., 10. jako 7. a tak dál. */
const rhythm = (wave: number) => (wave < 8 ? wave : 5 + ((wave - 5) % 3));
/** Vlastnosti obránkyně i s vylepšením. */
export const statsOf = (u: Unit): UnitDef => unitStats(u.key, u.card, u.alt);

export class Game {
  readonly seed: number;
  readonly setup: Setup;
  readonly mods: Mods;
  phase: Phase = 'play';
  time = 0;
  gold: number;
  citizens: number;
  hall: number;

  hand: Card[] = [];
  deck: Card[] = [];
  discard: Card[] = [];

  walls: [Wall[], Wall[]];
  puddles: Puddle[] = [];
  cream: [number, number] = [0, 0]; // zbývající sekundy smetany vlevo a vpravo
  units: Unit[] = [];
  enemies: Enemy[] = [];
  buildings: Building[] = [];
  slots: number[];
  advisors: AdvisorKey[] = [];

  wave = 0; // kolik vln už vyrazilo
  cleared = 0; // kolik vln je odražených
  endless = false; // po výhře se hraje dál, dokud radnice nepadne
  waveTimer: number;
  taxTimer: number = RULES.taxPeriod;
  drawTimer: number = RULES.drawPeriod;
  leaderTimer: number = RULES.leaderPeriod;

  tricks = 0; // triky zahrané za celou hru
  waveTricks = 0; // triky zahrané od poslední vlny
  /**
   * Kolikrát hráč zahrál kterou kartu, i půjčenou. null = hra je uložená z verze, která to ještě nepočítala.
   * Pak se neví, co v ní bylo dřív, a nesmí se z toho nic vyvozovat.
   */
  cardsPlayed: Partial<Record<CardKey, number>> | null = {};
  fallenWalls = 0; // kolikrát padla hradba; ve hře ze starší verze aspoň tolikrát
  topRush = 0; // nejvíc vln odražených naráz; ve hře ze starší verze aspoň tolik

  choice: Choice | null = null;
  events: GameEvent[] = [];
  stats = { splats: 0, fled: 0, played: 0, earned: 0 };
  /** Kdo kolik zranil a co vzala městu která vlna. */
  ledger = newLedger();

  private pending: { kind: Choice['kind']; wave: number }[] = [];
  private rng: Rng;
  /** Osud: cesty a události. Má vlastní náhodu, aby je neměnilo, jak hráč dobírá karty. */
  private fate: Rng;
  private route: Path[] = []; // co opravdu přijde
  private forks = new Map<number, Path[]>(); // číslo vlny → cesty na výběr
  private omens: EventKey[];
  private returns: EventKey[] = []; // pokračování, která přijdou místo vylosovaných událostí
  private nextId = 1;

  constructor(seed: number, setup: Setup = BASE_SETUP) {
    this.seed = seed;
    this.setup = setup;
    this.mods = modsOf(setup);
    this.gold = this.mods.startGold;
    this.citizens = this.mods.startCitizens;
    this.hall = this.mods.hallHp;
    this.slots = [...this.mods.slots];
    this.waveTimer = this.mods.wavePeriod;
    this.rng = new Rng(seed);
    this.fate = new Rng(seed ^ 0x5f3759df);
    this.omens = this.fate.shuffle([...DRAWN_EVENTS]);
    for (const s of stagesOf(setup)) this.addStage(s, this.fate);
    if (this.mods.bosses > 1) this.drawSecondBoss();
    const wall = (side: Side): Wall => ({
      ...FRESH.wall, side, outer: false, d: GEO.walls[0], hp: this.mods.wallHp, max: this.mods.wallHp,
    });
    this.walls = [[wall(0)], [wall(1)]];
    this.deck = this.rng.shuffle((setup.challenge ? CHALLENGES[setup.challenge] : LEADERS[setup.leader]).deck.map((k) => this.newCard(k)));
    this.drawCards(RULES.handSize);
  }

  /** Losuje se až po všem ostatním, takže stejné číslo hry má na všech stupních stejné cesty. */
  private drawSecondBoss(): void {
    const last = this.route[WAVE_COUNT - 1];
    const [first] = this.bosses;
    const others = BOSS_KEYS.filter((k) => k !== first);
    const second = others[this.fate.int(others.length)];
    // Když první nechal jednu stranu volnou, přijde druhý odtamtud.
    const taken = (s: Side) => (s === 0 ? last.wave.left : last.wave.right).some(([k]) => k === first);
    const side: Side = taken(0) && taken(1) ? (this.fate.int(2) as Side) : taken(0) ? 1 : 0;
    last.wave = addBoss(last.wave, second, side);
  }

  /** Vylosuje další vlnu na konec cesty. */
  private addStage(s: Stage, fate: Rng): void {
    if ('fixed' in s) {
      this.route.push({ wave: s.fixed, reward: null });
      return;
    }
    const draw = (list: WaveDef[]): WaveDef => {
      const { name, left, right } = list[fate.int(list.length)];
      return fate.int(2) ? { name, left, right } : { name, left: right, right: left };
    };
    if ('boss' in s) {
      this.route.push({ wave: draw(s.boss), reward: null });
      return;
    }
    const fork: Path[] = [
      { wave: draw(s.easy), reward: null },
      { wave: draw(s.hard), reward: REWARD_KEYS[fate.int(REWARD_KEYS.length)] },
    ];
    // Kdo předchozí vlnu neodrazí včas, nevybírá si a přijde klidnější.
    this.route.push(fork[0]);
    this.forks.set(this.route.length, fork);
  }

  /** V nekonečném režimu je vždycky známá i příští vlna. */
  private extendRoute(): void {
    while (this.endless && this.route.length <= this.wave) {
      const n = this.route.length + 1;
      this.addStage(endlessStage(this.seed, n), endlessFate(this.seed, n));
    }
  }

  // ---------- Uložení ----------

  /** Celý stav jako prostá data pro JSON. Načtená hra pokračuje přesně stejně. */
  save(): Record<string, unknown> {
    const { mods, events, rng, fate, forks, units, ...plain } = this;
    void mods; // plyne ze stupně obtížnosti
    void events; // jen pro obraz a zvuk
    return {
      ...plain,
      version: SAVE_VERSION,
      rng: rng.state,
      fate: fate.state,
      forks: [...forks],
      units: units.map((u) => ({ ...u, wall: [u.wall.side, this.walls[u.wall.side].indexOf(u.wall)] })),
    };
  }

  /** Načte uloženou hru i ze starší verze. Poškozenou, nebo takovou, kterou nejde správně dohrát, odmítne. */
  static load(data: unknown): Game | null {
    try {
      const d = data as Record<string, any>;
      if (d.version !== SAVE_VERSION || !['play', 'choice', 'won'].includes(d.phase)) return null;
      if (!Number.isFinite(d.seed) || !Array.isArray(d.setup?.unlocked)) return null;
      if (d.choice === undefined || (d.phase === 'choice') !== (d.choice !== null)) return null;
      const setup = { ...BASE_SETUP, ...d.setup };
      if (setup.challenge !== undefined && !Object.hasOwn(CHALLENGES, setup.challenge)) return null;
      const g = new Game(d.seed, setup);
      const now = g.save();
      // Údaj, který hra už nezná: neví se, co s ním, a tiše ho zahodit by hru pokazilo.
      if (Object.keys(d).some((k) => !(k in now))) return null;
      // Co přibylo až po uložení, má hodnotu z nové hry.
      const full: Record<string, any> = { ...now, ledger: lateLedger(d as Game), ...d, setup };
      for (const [k, v] of Object.entries(now)) {
        if (k === 'choice') continue;
        if (typeof full[k] !== typeof v || Array.isArray(full[k]) !== Array.isArray(v) || (typeof v === 'number' && !Number.isFinite(full[k]))) return null;
      }
      const { rng, fate, forks, version, ...plain } = full;
      void version;
      const walls = full.walls.map((side: object[]) => side.map((w) => ({ ...FRESH.wall, ...w })));
      Object.assign(g, plain, {
        rng: new Rng(rng),
        fate: new Rng(fate),
        forks: new Map(forks),
        stats: { ...g.stats, ...full.stats },
        ledger: parseLedger(full.ledger) ?? lateLedger(full as Game),
        cardsPlayed: d.cardsPlayed ?? null, // ne {}, to by tvrdilo, že se dosud nic nezahrálo
        walls,
        units: full.units.map((u: any) => ({ ...FRESH.unit, ...u, wall: walls[u.wall[0]][u.wall[1]] })),
        enemies: full.enemies.map((e: Enemy) => ({ ...FRESH.enemy, ...e, wave: e.wave ?? waveOfMul(e.mul, full.wave) })),
        // Do verze 0.7 měla budova jen vylepšeno ano/ne.
        buildings: full.buildings.map(({ up, ...b }: { up?: boolean }) => ({ ...FRESH.building, level: up ? 1 : 0, ...b })),
      });
      return g.knowsAll() ? g : null;
    } catch {
      return null;
    }
  }

  /** Je všechno, na co hra odkazuje, pořád ve hře? Karta nebo sliz z uložené hry mohly mezitím zmizet. */
  private knowsAll(): boolean {
    const { choice: c } = this;
    const cards = [...this.allCards(), ...this.hand, ...this.buildings].map((x) => x.key);
    const advisors = [...this.advisors];
    const omens = [...this.omens, ...this.returns];
    if (c?.kind === 'card') cards.push(...c.options);
    if (c?.kind === 'shop') cards.push(...c.options.map((o) => o.key));
    if (c?.kind === 'advisor') advisors.push(...c.options);
    if (c?.kind === 'event') omens.push(c.key);
    const waves = [...this.route, ...[...this.forks.values()].flat()].map((p) => p.wave);
    return cards.every((k) => k in CARDS)
      && advisors.every((k) => k in ADVISORS)
      && omens.every((k) => k in EVENTS)
      && this.units.every((u) => u.key in UNITS && u.wall)
      && this.enemies.every((e) => e.key in ENEMIES)
      && waves.every((w) => [...w.left, ...w.right].every(([k]) => k in ENEMIES))
      && (this.endless ? this.route.length > this.wave : this.route.length === this.lastWave)
      && this.setup.leader in LEADERS;
  }

  // ---------- Odvozené hodnoty ----------

  get free(): number { return this.citizens - this.units.filter((u) => this.needsHome(u.key)).length; }

  private needsHome(key: UnitKey): boolean { return !UNITS[key].stray; }

  /** Kolik karta teď stojí. */
  cost(card: Card): number {
    if (card.loan) return 0;
    const off = this.has('bankerka') && this.gold >= RULES.bankGold ? ADVISORS.bankerka.value : 0;
    const more = card.key === 'palisada' ? RULES.palisadeStep * this.walls.flat().filter((w) => w.outer).length : 0;
    return Math.max(0, CARDS[card.key].cost + more - off);
  }

  /** Kolik karet stylu už hráč má, v balíčku i postavených. */
  styleCount(style: StyleKey): number {
    const built = [...this.buildings.map((b) => b.key), ...this.walls.flat().filter((w) => w.outer).map(() => 'palisada' as const)];
    return [...this.allCards().map((c) => c.key), ...built].filter((k) => CARDS[k].style === style).length;
  }

  /** Styly, kterých má hráč nejvíc. Prázdné, dokud nemá žádnou stylovou kartu. */
  get leadStyles(): StyleKey[] {
    const most = Math.max(...STYLE_KEYS.map((s) => this.styleCount(s)));
    return most ? STYLE_KEYS.filter((s) => this.styleCount(s) === most) : [];
  }

  /** Kolik by karta s proměnlivým účinkem dala právě teď, jinak null. */
  now(card: Card): { n: number; gold: boolean } | null {
    const v = this.value(card);
    const gold = (n: number) => ({ n, gold: true });
    switch (card.key) {
      case 'trh': return gold(v * this.free);
      case 'dane': return gold(v * this.taxAt(this.gold - this.cost(card)));
      case 'prehlidka': return gold(v * this.units.length);
      case 'obchod': return gold(this.purse(v, this.gold - this.cost(card)));
      case 'najem': return gold(v * this.buildings.length);
      case 'ohnostroj': return { n: RULES.fireworkBase + v * this.waveTricks, gold: false };
      case 'mesec': return { n: this.purse(v, this.gold - this.cost(card)), gold: false };
      default: return null;
    }
  }

  private purse(max: number, gold: number): number {
    return Math.max(0, Math.min(max, Math.floor(gold)));
  }

  get tax(): number { return this.taxAt(this.gold); }

  private taxAt(gold: number): number {
    if (!this.mods.taxes) return 0;
    const saved = Math.max(0, Math.floor(gold / RULES.kasickaPer));
    const interest = this.buildings.reduce((n, b) => (b.key === 'kasicka' && this.working(b) ? n + Math.min(saved, this.levelValue(b.key, b.level)) : n), 0);
    const market = this.buildings.reduce((n, b) => (b.key === 'trziste' && this.working(b)
      ? n + this.levelValue(b.key, b.level) * this.neighbors(b).length : n), 0);
    return RULES.taxBase + this.free + this.sumBuildings('rybarna') + interest + market;
  }

  get drawPeriod(): number {
    return RULES.drawPeriod - (this.has('postovni') ? ADVISORS.postovni.value : 0);
  }

  get redrawCost(): number { return Math.max(0, Math.ceil(this.drawTimer)); }

  get earlyBonus(): number {
    return Math.floor(this.waveTimer / RULES.earlySecondsPerGold) * (this.has('zvedka') ? ADVISORS.zvedka.value : 1);
  }

  get handSize(): number { return RULES.handSize + (this.has('svadlena') ? ADVISORS.svadlena.value : 0); }

  /** Přijde ještě nějaká vlna? */
  get moreWaves(): boolean { return this.endless || this.wave < this.lastWave; }

  /** Boss je poražený. Platí to, i když hráč pokračuje a pak prohraje. */
  get won(): boolean { return this.phase === 'won' || this.endless; }

  get canCallWave(): boolean { return this.phase === 'play' && this.moreWaves; }

  /** Vlna, která přijde příště. */
  get nextWave(): WaveDef | undefined { return this.route[this.wave]?.wave; }

  /** Po které vlně přijde další událost. Mimo nekonečný režim po poslední události už nic. */
  get nextEventWave(): number | undefined {
    for (let w = this.cleared + 1; this.endless || w < WAVE_COUNT; w++) if (AFTER_WAVE.event.includes(rhythm(w))) return w;
    return undefined;
  }

  /** Číslo poslední vlny před výhrou. Výzva jich má tolik, kolik měla, když začala. */
  get lastWave(): number { return this.setup.challenge ? this.route.length : WAVE_COUNT; }

  /** Číslo nejbližší vlny s bossem, která ještě není odražená. Výzva bosse mít nemusí, pak je to 0. */
  get bossWave(): number {
    if (this.setup.challenge) return this.route.findIndex((_, i) => i >= this.cleared && this.bossesAt(i + 1).length) + 1;
    return this.endless ? WAVE_COUNT + BOSS_EVERY * Math.ceil((this.cleared + 1 - WAVE_COUNT) / BOSS_EVERY) : WAVE_COUNT;
  }

  /** Kteří bossové v té vlně přijdou. Většinou žádný. */
  bossesAt(wave: number): BossKey[] {
    const found = BOSS_KEYS.filter((b) => this.kindsAt(wave).includes(b));
    if (this.setup.challenge) return found;
    if (wave < WAVE_COUNT) return [];
    if (wave > WAVE_COUNT) {
      const boss = endlessBoss(this.seed, wave);
      return boss ? [boss] : [];
    }
    return found.length ? found : ['kral'];
  }

  /** Kdo v té vlně přijde, jak se to ví teď. Na rozcestí se to ještě může změnit. */
  kindsAt(wave: number): EnemyKey[] {
    const def = this.route[wave - 1]?.wave;
    return def ? [...def.left, ...def.right].map(([k]) => k) : [];
  }

  /** Bossové nejbližší bossové vlny. */
  get bosses(): BossKey[] { return this.bossesAt(this.bossWave); }

  /** Nejbližší boss, a když přijdou dva, první z nich. */
  get boss(): BossKey { return this.bosses[0]; }

  /** Přišla po každém rozcestí těžší cesta? */
  get tookHardPaths(): boolean { return [...this.forks.keys()].every((wave) => this.route[wave - 1].reward !== null); }

  /** Dvojče, které zůstalo samo. */
  enraged(e: Enemy): boolean {
    return !!ENEMIES[e.key].twin && !this.enemies.some((o) => o !== e && o.key === e.key && o.hp > 0);
  }

  /** Koho má Hltoun právě v břiše. */
  swallowed(e: Enemy): Unit | undefined { return this.units.find((u) => u.inside === e.id); }

  /** Šamanka a Hltoun s plným břichem zůstávají vzadu, dokud je na jejich straně někdo, kdo bojuje za ně. */
  private hides(e: Enemy): boolean {
    const shy = (o: Enemy) => !!ENEMIES[o.key].heals || !!this.swallowed(o);
    return shy(e) && this.enemies.some((o) => o.side === e.side && !shy(o));
  }

  get atkBonus(): number { return this.sumBuildings('dvorek'); }

  /** Celý balíček bez půjčených karet. */
  allCards(): Card[] { return [...this.hand.filter((c) => !c.loan), ...this.deck, ...this.discard]; }

  has(a: AdvisorKey): boolean { return this.advisors.includes(a); }

  value(c: { key: CardKey; up: boolean }): number { return CARDS[c.key].value[c.up ? 1 : 0]; }

  /** Účinek budovy na daném stupni. Každý stupeň přidá tolik, co vylepšení karty. */
  levelValue(key: CardKey, level: number): number {
    const [base, up] = CARDS[key].value;
    return base + (up - base) * level;
  }

  /** Kolik stojí vylepšit budovu o stupeň, nebo null, když už je na nejvyšším. */
  upgradeCost(b: Building): number | null {
    if (b.level >= RULES.buildingTop) return null;
    return Math.ceil(CARDS[b.key].cost * (RULES.upgradeBase + RULES.upgradeStep * b.level));
  }

  /** Nejvzdálenější stojící hradba na straně. */
  frontWall(side: Side): Wall | undefined {
    return this.walls[side].filter((w) => w.up).sort((a, b) => b.d - a.d)[0];
  }

  /** Obránkyně u hradby. Spolknutá tam není, dokud ji někdo neosvobodí. */
  private crew(w: Wall): Unit[] { return this.units.filter((u) => u.wall === w && !u.inside); }

  private sumBuildings(key: CardKey): number {
    return this.buildings.reduce((n, b) => (b.key === key && this.working(b) ? n + this.levelValue(b.key, b.level) : n), 0);
  }

  /** Budovy hned vedle, na stejné straně a za stejnou hradbou. */
  neighbors(b: Building): Building[] {
    return this.buildings.filter((o) => o !== b && o.side === b.side && Math.abs(o.x - b.x) <= RULES.neighbor);
  }

  /** Budova za padlou hradbou je zavřená, dokud hradbu po vlně neopraví. Po skoku Krále jen na chvíli. */
  working(b: Building): boolean {
    if (b.off > 0) return false;
    const guard = this.walls[b.side].filter((w) => w.d > Math.abs(b.x)).sort((p, q) => p.d - q.d)[0];
    return !guard || guard.up;
  }

  private resolveWall(t: Target): Wall | undefined {
    const w = t.ring === undefined ? undefined : this.walls[t.side][t.ring];
    return w?.up ? w : this.frontWall(t.side);
  }

  // ---------- Akce hráče ----------

  /** Důvod, proč kartu nejde zahrát, nebo null. Bez cíle se kontroluje jen to, co na cíli nezávisí. */
  whyNot(card: Card, target?: Target): string | null {
    if (this.phase !== 'play') return 'Teď hrát nejde';
    const def = CARDS[card.key];
    if (this.gold < this.cost(card)) return 'Málo rybek';
    if ((isUnit(card.key) ? this.needsHome(card.key) : card.key === 'trh') && this.free < 1) return 'Žádná volná obyvatelka';
    if (def.target === 'slot' && !this.openSlots().length) return 'Ve městě není místo';
    if (card.key === 'prehlidka' && !this.units.length) return 'Nemáš žádnou obránkyni';
    if (card.key === 'najem' && !this.buildings.length) return 'Nemáš žádnou budovu';
    if ((card.key === 'mesec' || card.key === 'obchod') && !this.now(card)!.n) return 'Nemáš ušetřené rybky';
    if (card.key === 'salva') {
      const guns = this.guns();
      if (!guns.length) return 'Nemáš žádnou věž';
      if (!guns.some((g) => this.inReach(g.b, g.side).length)) return 'Žádný sliz není na dostřel';
    }
    if (card.key === 'rozkaz' && ![...this.deck, ...this.discard].some((c) => isUnit(c.key))) {
      return 'V balíčku není žádná obránkyně';
    }
    if (card.key === 'ozvena' && !this.echoes().length) return 'Žádný trik není odložený';
    if (def.target === 'none' || !target) return null;

    if (def.target === 'slot') {
      if (target.x === undefined) return this.openSlots(target.side).length ? null : 'Na této straně není místo';
      if (!this.slots.includes(target.x)) return 'Tady stavět nejde';
      return this.openSlots().includes(target.x) ? null : 'Tady už budova stojí';
    }
    if (card.key === 'palisada') {
      return this.walls[target.side].length >= GEO.walls.length ? 'Na této straně už jsou všechny hradby' : null;
    }
    if (def.target === 'side' && def.type === 'trik') {
      return this.enemies.some((e) => e.side === target.side) ? null : 'Na této straně nejsou slizy';
    }
    if (def.target === 'wall') {
      const w = this.resolveWall(target);
      if (!w) return 'Hradba je zbořená';
      if (card.key === 'oprava' && w.hp >= w.max) return 'Hradba je celá';
      if ((card.key === 'mnau' || card.key === 'svacinka') && !this.crew(w).length) return 'U hradby nikdo není';
      if (card.key === 'svacinka' && !this.crew(w).some((u) => u.hp < u.max)) return 'Nikdo tu není zraněný';
    }
    return null;
  }

  /** Zahraje kartu. Vrací důvod neúspěchu, nebo null. */
  play(cardId: number, target?: Target): string | null {
    const i = this.hand.findIndex((c) => c.id === cardId);
    if (i < 0) return 'Karta není v ruce';
    const card = this.hand[i];
    const def = CARDS[card.key];
    // Budova bez zvoleného místa se postaví na první volné.
    if (def.target !== 'none' && def.target !== 'slot' && !target) return 'Vyber cíl';
    const no = this.whyNot(card, target);
    if (no) return no;

    this.gold -= this.cost(card);
    this.hand.splice(i, 1);
    this.stats.played++;
    if (this.cardsPlayed) this.cardsPlayed[card.key] = (this.cardsPlayed[card.key] ?? 0) + 1;
    this.applyCard(card, target ?? { side: this.openSlots()[0] < 0 ? 0 : 1 });
    if (def.type === 'trik') this.afterTrick();
    // Až po účinku, aby si karta nemohla dobrat sama sebe.
    if (def.type !== 'stavba' && card.key !== 'santa' && !card.loan) this.discard.push(card);
    return null;
  }

  /** Co spustí každý zahraný trik: Čajovna a Čarodějka. */
  private afterTrick(): void {
    this.tricks++;
    this.waveTricks++;
    this.earn(this.sumBuildings('cajovna'), 'card');
    for (const u of this.units) {
      const { spell: dmg, soothe } = statsOf(u);
      if (!u.atPost) continue;
      if (soothe) {
        this.healUnits(this.crew(u.wall), soothe);
        u.wall.hp = Math.min(u.wall.max, u.wall.hp + soothe);
        this.emit({ k: 'spell', x: u.x });
      }
      if (!dmg) continue;
      const foes = this.enemies.filter((e) => e.side === u.wall.side);
      if (!foes.length) continue;
      u.atkAt = this.time;
      this.emit({ k: 'spell', x: u.x });
      for (const e of foes) this.hurtEnemy(e, dmg, u.key);
    }
    this.buryEnemies();
  }

  private applyCard(card: Card, t: Target): void {
    const v = this.value(card);
    const key = card.key;
    if (isUnit(key)) {
      this.recruit(key, v, card.up, this.resolveWall(t)!, card.alt);
      return;
    }
    switch (key) {
      case 'brigada': this.earn(v + (this.has('ucetni') ? ADVISORS.ucetni.value : 0), 'card'); break;
      case 'trh': this.earn(v * this.free, 'card'); break;
      case 'dane': this.earn(v * this.tax, 'card'); break;
      case 'prehlidka': this.earn(v * this.units.length, 'card'); break;
      case 'najem': this.earn(v * this.buildings.length, 'card'); break;
      case 'obchod': this.earn(this.purse(v, this.gold), 'card'); break;
      case 'slofik':
        this.drawTimer = 0;
        if (v) this.drawCards(v);
        break;
      case 'domek': this.citizens += v; this.build(card, t); break;
      case 'rybarna':
      case 'kasicka':
      case 'knihovna':
      case 'kovarna':
      case 'sberna':
      case 'stodola':
      case 'balista':
      case 'trziste':
      case 'osetrovna':
      case 'cajovna':
      case 'dvorek':
      case 'katapult':
      case 'vez': this.build(card, t); break;
      case 'palisada': {
        const max = v + (this.has('stavitelka') ? ADVISORS.stavitelka.value : 0);
        const ring = this.walls[t.side].length;
        const w: Wall = { ...FRESH.wall, side: t.side, outer: true, d: GEO.walls[ring], hp: max, max };
        this.walls[t.side].push(w);
        this.slots.push(...GEO.ringSlots[ring].map((d) => sign(t.side) * d));
        this.emit({ k: 'build', x: wallX(w) });
        break;
      }
      case 'santa': this.drawCards(v); break;
      case 'klubicko':
        this.emit({ k: 'yarn', side: t.side });
        for (const e of this.enemies) {
          if (e.side !== t.side) continue;
          this.hurtEnemy(e, v, key);
          e.d = Math.min(GEO.spawn, e.d + (ENEMIES[e.key].heavy ? 25 : 60));
          e.jumped = false;
        }
        this.buryEnemies();
        break;
      case 'sul':
        this.emit({ k: 'salt', side: t.side });
        for (const e of this.enemies) if (e.side === t.side) this.hurtEnemy(e, v, key);
        this.buryEnemies();
        break;
      case 'ohnostroj':
        this.emit({ k: 'fireworks', side: t.side });
        for (const e of this.enemies) if (e.side === t.side) this.hurtEnemy(e, RULES.fireworkBase + v * this.waveTricks, key);
        this.buryEnemies();
        break;
      case 'mesec': {
        const big = this.enemies.filter((e) => e.side === t.side).sort((a, b) => b.hp - a.hp)[0];
        this.emit({ k: 'purse', x: enemyX(big) });
        this.hurtEnemy(big, this.purse(v, this.gold), key);
        this.buryEnemies();
        break;
      }
      case 'salva': this.volley(v); break;
      case 'mnau': {
        const w = this.resolveWall(t)!;
        if (v >= w.meow) w.alarm = false;
        w.meow = Math.max(w.meow, v);
        this.emit({ k: 'meow', x: wallX(w) });
        break;
      }
      case 'oprava': {
        const w = this.resolveWall(t)!;
        w.hp = Math.min(w.max, w.hp + v);
        this.emit({ k: 'repair', x: wallX(w) });
        break;
      }
      case 'rozkaz': this.drawUnits(v); break;
      case 'ozvena':
        for (const c of this.echoes().slice(-v)) {
          if (this.hand.length >= RULES.handMax) break;
          this.discard.splice(this.discard.indexOf(c), 1);
          this.hand.push(c);
        }
        break;
      case 'svacinka': {
        const w = this.resolveWall(t)!;
        this.healUnits(this.crew(w), v);
        this.emit({ k: 'snack', x: wallX(w) });
        break;
      }
      case 'smetana':
        this.cream[t.side] = Math.max(this.cream[t.side], v);
        this.emit({ k: 'cream', side: t.side });
        break;
    }
  }

  /** Odložené triky, které může vrátit Ozvěna. Sama sebe ne, jinak by se točila dokola. */
  private echoes(): Card[] { return this.discard.filter((c) => CARDS[c.key].type === 'trik' && c.key !== 'ozvena'); }

  get leaderPeriod(): number { return RULES.leaderPeriod - (this.has('hodinarka') ? ADVISORS.hodinarka.value : 0); }

  /** Nová ruka: zdarma po uplynutí časovače, jinak za rybku za sekundu. */
  redraw(): string | null {
    if (this.phase !== 'play') return 'Teď dobírat nejde';
    if (this.gold < this.redrawCost) return 'Málo rybek';
    this.gold -= this.redrawCost;
    this.newHand();
    return null;
  }

  /** Schopnost vůdkyně: Výprodej Starostky Micky, Poplach Generálky Lízy, nebo Stavební den Architektky Rózy. */
  useLeader(): string | null {
    if (this.phase !== 'play') return 'Teď to nejde';
    if (this.leaderTimer > 0) return 'Vůdkyně ještě odpočívá';
    if (this.setup.leader === 'liza') {
      if (!this.units.length) return 'Nemáš koho svolat';
      this.healUnits(this.units.filter((u) => !u.inside), RULES.alarmHeal);
      for (const w of this.walls.flat()) {
        if (!this.crew(w).length) continue;
        if (RULES.alarmSeconds > w.meow) w.alarm = true;
        w.meow = Math.max(w.meow, RULES.alarmSeconds);
        this.emit({ k: 'meow', x: wallX(w) });
      }
      this.leaderTimer = this.leaderPeriod;
      return null;
    }
    if (this.setup.leader === 'roza') {
      const hurt = this.walls.flat().filter((w) => w.up && w.hp < w.max);
      if (!hurt.length && !this.buildings.length) return 'Není co opravit a nemáš žádnou budovu';
      for (const w of hurt) {
        w.hp = Math.min(w.max, w.hp + RULES.buildHeal);
        this.emit({ k: 'repair', x: wallX(w) });
      }
      this.earn(this.buildings.length * RULES.buildGold, 'leader');
      this.leaderTimer = this.leaderPeriod;
      return null;
    }
    if (!this.hand.length) return 'Nemáš co vyprodat';
    this.earn(this.hand.length * RULES.leaderGoldPerCard, 'leader');
    this.leaderTimer = this.leaderPeriod;
    this.newHand();
    return null;
  }

  /** Vylepší postavenou budovu na místě x o stupeň. */
  upgrade(x: number): string | null {
    if (this.phase !== 'play') return 'Teď to nejde';
    const b = this.buildings.find((o) => o.x === x);
    if (!b) return 'Tady žádná budova není';
    const cost = this.upgradeCost(b);
    if (cost === null) return 'Budova je na nejvyšším stupni';
    if (this.gold < cost) return 'Málo rybek';
    this.gold -= cost;
    const before = this.levelValue(b.key, b.level);
    b.level++;
    if (b.key === 'domek') this.citizens += this.levelValue(b.key, b.level) - before;
    if (b.key === 'knihovna') b.cd = Math.min(b.cd, this.levelValue(b.key, b.level));
    this.emit({ k: 'upgrade', x });
    return null;
  }

  callWave(): string | null {
    if (!this.canCallWave) return 'Další vlna už není';
    this.earn(this.earlyBonus, 'wave');
    this.sendWave();
    return null;
  }

  /** Přesune obránkyně k jiné stojící hradbě. */
  moveUnits(ids: number[], target: Target): string | null {
    if (this.phase !== 'play') return 'Teď to nejde';
    const w = this.resolveWall(target);
    if (!w) return 'Hradba je zbořená';
    for (const u of this.units) if (ids.includes(u.id) && !u.inside) this.assign(u, w);
    this.reslot();
    return null;
  }

  // ---------- Volby mezi vlnami ----------

  pickCard(i: number | null): void {
    if (this.choice?.kind !== 'card') return;
    if (i !== null) this.gain(this.choice.options[i], this.choice.up);
    this.nextChoice();
  }

  pickAdvisor(i: number): void {
    if (this.choice?.kind !== 'advisor') return;
    const a = this.choice.options[i];
    this.advisors.push(a);
    if (a === 'stavitelka') {
      for (const w of this.walls.flat()) {
        w.max += ADVISORS.stavitelka.value;
        if (w.up) w.hp += ADVISORS.stavitelka.value;
      }
    }
    if (a === 'kucharka') {
      for (const u of this.units) {
        u.max += ADVISORS.kucharka.value;
        u.hp += ADVISORS.kucharka.value;
      }
    }
    if (a === 'hodinarka') this.leaderTimer = Math.max(0, this.leaderTimer - ADVISORS.hodinarka.value);
    if (a === 'postovni') this.drawTimer = Math.min(this.drawTimer, this.drawPeriod);
    this.nextChoice();
  }

  /** Jde kartu vylepšit i druhou větví? */
  canBranch(key: CardKey): boolean { return branchOpen(key, this.setup.unlocked); }

  /** Vylepší kartu první (up) nebo druhou větví (alt), případně ji odstraní. Náhodná vylepšení dávají vždycky první. */
  improve(cardId: number | null, how: 'up' | 'alt' | 'remove' = 'up'): void {
    if (this.choice?.kind !== 'improve') return;
    if (cardId !== null) {
      const card = this.allCards().find((c) => c.id === cardId);
      if (!card) return;
      if (how !== 'remove') {
        if (card.up || (how === 'alt' && !this.canBranch(card.key))) return;
        card.up = true;
        if (how === 'alt') card.alt = true;
      } else {
        if (!this.canRemove) return;
        for (const pile of [this.hand, this.deck, this.discard]) {
          const i = pile.indexOf(card);
          if (i >= 0) pile.splice(i, 1);
        }
      }
    }
    this.nextChoice();
  }

  get canRemove(): boolean { return this.allCards().length > RULES.minDeck; }

  buy(i: number): string | null {
    if (this.choice?.kind !== 'shop') return 'Obchodnice tu není';
    const item = this.choice.options[i];
    if (item.sold) return 'Už koupeno';
    if (this.gold < this.mods.shopPrice) return 'Málo rybek';
    this.gold -= this.mods.shopPrice;
    item.sold = true;
    this.gain(item.key);
    return null;
  }

  leaveShop(): void {
    if (this.choice?.kind === 'shop') this.nextChoice();
  }

  pickPath(i: number): void {
    if (this.choice?.kind !== 'path') return;
    this.route[this.choice.wave - 1] = this.choice.options[i];
    this.nextChoice();
  }

  /** Po výhře hraje dál: vlny sílí, dokud radnice nepadne. Nejdřív si hráč vybere odměny za bosse. */
  goOn(): void {
    if (this.phase !== 'won' || this.setup.challenge) return;
    this.endless = true;
    this.extendRoute();
    this.pending.push({ kind: 'path', wave: this.wave + 1 });
    this.nextChoice();
  }

  /** Rozhodne událost a zapíše, jak dopadla. Dál se jde přes leaveEvent. */
  pickEvent(i: number): string | null {
    if (this.choice?.kind !== 'event' || this.choice.result !== null) return 'Teď není co řešit';
    const o = EVENTS[this.choice.key].options[i];
    if (this.gold < (o.cost ?? 0)) return 'Málo rybek';
    this.gold -= o.cost ?? 0;
    const ok = o.chance === undefined || this.fate.next() < o.chance;
    const { effects, after } = ok || !o.bad ? o : o.bad;
    this.choice.result = [after, ...effects.map((e) => this.applyEffect(e)).filter(Boolean)].join(' ');
    return null;
  }

  leaveEvent(): void {
    if (this.choice?.kind === 'event' && this.choice.result !== null) this.nextChoice();
  }

  /** Vrátí větu pro hráče, když výsledek nejde poznat z popisu volby. */
  private applyEffect(e: Effect): string {
    switch (e.k) {
      case 'gold': this.earn(e.n, 'wave'); break;
      case 'citizens': this.citizens += e.n; break;
      case 'card': this.gain(e.key, e.up); break;
      case 'upgrade': {
        const cards = this.allCards().filter((c) => !c.up);
        const units = cards.filter((c) => isUnit(c.key));
        const pool = e.units && units.length ? units : cards;
        if (!pool.length) return tr('Všechny karty už ale vylepšené jsou.');
        const card = pool[this.fate.int(pool.length)];
        card.up = true;
        return tr('Vylepšená karta: {0}.', CARDS[card.key].name);
      }
      case 'walls':
        for (const w of this.walls.flat()) if (w.up) w.hp = Math.max(1, Math.min(w.max, w.hp + e.n));
        break;
      case 'wallMax':
        for (const w of this.walls.flat()) w.max += e.n;
        break;
      case 'unit': {
        const guards = (s: Side) => this.units.filter((u) => u.wall.side === s).length;
        const wall = this.frontWall(guards(0) <= guards(1) ? 0 : 1) ?? this.frontWall(0) ?? this.frontWall(1);
        this.citizens++;
        if (wall) this.recruit(e.key, 1, false, wall);
        break;
      }
      case 'hall': this.hall = Math.max(1, Math.min(this.mods.hallHp, this.hall + e.n)); break;
      case 'slimes': {
        const kind = e.key ?? 'zeleny';
        const next = this.route[this.wave];
        if (!next) break;
        const more = (g: WaveDef['left']): WaveDef['left'] => {
          const had = g.find(([k]) => k === kind)?.[1] ?? 0;
          return [...g.filter(([k]) => k !== kind), [kind, had + e.n]];
        };
        const { name, left, right } = next.wave;
        this.route[this.wave] = { ...next, wave: { name, left: more(left), right: more(right) } };
        break;
      }
      case 'improve':
      case 'shop': this.pending.unshift({ kind: e.k, wave: this.cleared }); break;
      case 'later': this.returns.push(e.key); break;
      case 'heal': for (const u of this.units) u.hp = u.max; break;
    }
    return '';
  }

  private gain(key: CardKey, up = false): void { this.discard.push({ ...this.newCard(key), up }); }

  private nextChoice(): void {
    const p = this.pending.shift();
    if (!p) {
      this.choice = null;
      this.phase = 'play';
      return;
    }
    this.phase = 'choice';
    const wave = p.wave;
    if (p.kind === 'card') {
      this.choice = { kind: 'card', wave, options: this.offer(3 + (this.has('hledacka') ? ADVISORS.hledacka.value : 0)), up: this.route[wave - 1].reward === 'upcard' };
    } else if (p.kind === 'path') this.choice = { kind: 'path', wave, options: this.forks.get(wave)! };
    else if (p.kind === 'event') this.choice = { kind: 'event', wave, key: this.nextEvent(), result: null };
    else if (p.kind === 'improve') this.choice = { kind: 'improve', wave };
    else if (p.kind === 'shop') {
      this.choice = { kind: 'shop', wave, options: this.offer(3).map((key) => ({ key, sold: false })) };
    } else {
      const options = this.offerAdvisors();
      if (!options.length) return this.nextChoice(); // všechny už radí
      this.choice = { kind: 'advisor', wave, options };
    }
  }

  /** Nejdřív pokračování, jinak další vylosovaná. Událost s pokračováním jen tehdy, když pokračování ještě má kdy přijít. */
  private nextEvent(): EventKey {
    const back = this.returns.shift();
    if (back) return back;
    // V nekonečném režimu události dojdou a začnou se opakovat.
    if (!this.omens.length) this.omens = this.fate.shuffle([...DRAWN_EVENTS]);
    const i = this.omens.findLastIndex((k) => this.nextEventWave !== undefined || !hasSequel(k));
    return this.omens.splice(i, 1)[0];
  }

  /** Není mezi odemykanými věcmi, nebo už ji hráč odemkl. */
  private isOpen(key: CardKey | AdvisorKey): boolean {
    return this.setup.unlocked.includes(key) || !UNLOCKS.some((u) => u.key === key);
  }

  /** Karty na výběr. Jedna vždy patří ke stylu, kterého má hráč nejvíc, ať jde balíček opravdu složit. */
  private offer(n: number): CardKey[] {
    const lead = this.leadStyles;
    const out: CardKey[] = [];
    while (out.length < n) {
      const bag = CARD_KEYS.flatMap((k) => {
        const fits = out.length || !lead.length || lead.includes(CARDS[k].style!);
        return out.includes(k) || !fits || !this.isOpen(k) ? [] : Array<CardKey>(CARDS[k].weight).fill(k);
      });
      out.push(bag[this.rng.int(bag.length)]);
    }
    return this.rng.shuffle(out);
  }

  /** Dvě rádkyně, aspoň jedna podporuje styl. Přednost má styl, kterého má hráč nejvíc. */
  private offerAdvisors(): AdvisorKey[] {
    const all = this.rng.shuffle(ADVISOR_KEYS.filter((a) => this.isOpen(a) && !this.has(a)));
    const lead = this.leadStyles;
    const first = all.find((a) => lead.includes(ADVISORS[a].style!)) ?? all.find((a) => ADVISORS[a].style) ?? all[0];
    return this.rng.shuffle([first, all.find((a) => a !== first)].filter((a) => a !== undefined));
  }

  // ---------- Krok hry ----------

  step(dt: number): void {
    if (this.phase !== 'play') return;
    this.time += dt;
    for (const u of this.units) u.px = u.x;
    for (const e of this.enemies) e.pd = e.d;

    this.drawTimer = Math.max(0, this.drawTimer - dt);
    this.leaderTimer = Math.max(0, this.leaderTimer - dt);
    for (const w of this.walls.flat()) w.meow = Math.max(0, w.meow - dt);
    for (const s of [0, 1] as const) this.cream[s] = Math.max(0, this.cream[s] - dt);
    for (const p of this.puddles) p.left -= dt;
    for (const b of this.buildings) b.off = Math.max(0, b.off - dt);
    if (this.puddles.some((p) => p.left <= 0)) this.puddles = this.puddles.filter((p) => p.left > 0);

    this.taxTimer -= dt;
    if (this.taxTimer <= 0) {
      this.taxTimer += RULES.taxPeriod;
      this.earn(this.tax, 'tax');
    }
    if (this.moreWaves) {
      this.waveTimer -= dt;
      if (this.waveTimer <= 0) this.sendWave();
    }

    this.stepUnits(dt);
    this.stepTowers(dt);
    this.stepBuildings(dt);
    this.buryEnemies();
    this.stepEnemies(dt);
    this.freeUnits();
    if (this.hall <= 0) {
      this.hall = 0;
      this.phase = 'lost';
      return;
    }
    if (this.cleared < this.wave && !this.enemies.length) this.finishWaves();
  }

  private stepUnits(dt: number): void {
    const haste = new Map<Wall, number>();
    for (const u of this.units) {
      const h = statsOf(u).haste;
      if (h && u.atPost) haste.set(u.wall, (haste.get(u.wall) ?? 1) + h);
    }
    for (const u of this.units) {
      if (u.inside) continue;
      const goal = this.postOf(u);
      const gap = goal - u.x;
      const move = GEO.unitSpeed * dt;
      u.x = Math.abs(gap) <= move ? goal : u.x + Math.sign(gap) * move;
      // U zbořené hradby není kde bojovat.
      u.atPost = u.wall.up && Math.abs(goal - u.x) < 20;
      if (!u.atPost) continue;

      const def = statsOf(u);
      if (!this.enemies.some((e) => e.side === u.wall.side)) {
        u.hp = Math.min(u.max, u.hp + this.mods.unitRegen * dt);
      }
      u.cd -= dt * (u.wall.meow > 0 ? 2 : 1) * (haste.get(u.wall) ?? 1);
      if (u.cd > 0) continue;

      if (def.heal) {
        const hurt = this.units
          .filter((o) => o.wall === u.wall && o.atPost && o.hp < o.max)
          .sort((a, b) => a.hp / a.max - b.hp / b.max)
          .slice(0, def.targets || 1);
        if (!hurt.length) continue;
        for (const o of hurt) {
          const n = Math.min(def.heal, o.max - o.hp);
          o.hp += n;
          if (n >= 1) this.emit({ k: 'heal', x: o.x, n });
        }
      } else {
        const foes = this.enemies
          .filter((e) => e.side === u.wall.side && e.hp > 0 && Math.abs(e.d - u.wall.d) <= def.range)
          .sort((a, b) => (def.big ? b.hp - a.hp : a.d - b.d))
          .slice(0, def.targets);
        if (!foes.length) continue;
        if (!def.front) {
          this.emit({ k: 'shot', from: u.x, to: enemyX(foes[0]), who: u.key === 'bomberka' || u.key === 'carodejka' ? u.key : 'lucistnice' });
        }
        const atk = this.attack(u);
        const by = share(
          u.key, this.atkBonus / atk, u.wall.meow > 0 ? 2 : 1, u.wall.alarm ? 'liza' : 'mnau', haste.get(u.wall) ?? 1, this.cheer(u) / atk,
        );
        for (const e of foes) {
          this.hurtEnemy(e, atk, by);
          if (def.push) this.knockBack(e, def.push);
          if (def.bounty && e.hp <= 0) this.earn(def.bounty, 'card');
        }
      }
      u.cd = def.period;
      u.atkAt = this.time;
    }
  }

  /** Síla jednoho útoku i se vším, co ji zvyšuje. */
  attack(u: Unit): number {
    const def = statsOf(u);
    const others = this.mates(u);
    const pack = (def.pack ?? 0) * others.length;
    const greed = def.greed ? Math.min(def.greed, Math.floor(this.gold / RULES.zoldnerkaPer)) : 0;
    const rage = 1 + (def.fury ?? 0) * (1 - u.hp / u.max);
    return def.atk * rage + pack + greed + this.cheer(u) + this.atkBonus;
  }

  private mates(u: Unit): Unit[] { return this.units.filter((o) => o !== u && o.wall === u.wall && o.atPost); }

  /** Kolik síly přidávají Roztleskávačky u stejné hradby. */
  private cheer(u: Unit): number { return this.mates(u).reduce((n, o) => n + (statsOf(o).cheer ?? 0), 0); }

  /** Odhodí sliz od hradby. Velké skoro neposune. */
  private knockBack(e: Enemy, n: number): void {
    e.d = Math.min(GEO.spawn, e.d + (ENEMIES[e.key].heavy ? n * 0.2 : n));
    e.jumped = false;
  }

  /** Budovy, které střílí: věže, katapulty a s Dělostřelkyní i všechny ostatní. */
  private guns(): { b: Building; side: Side; dmg: number; period: number; targets: number; big?: boolean }[] {
    const extra = this.has('delostrelkyne') ? ADVISORS.delostrelkyne.value : 0;
    return this.buildings
      .filter((b) => this.working(b))
      .map((b) => {
        const v = this.levelValue(b.key, b.level);
        if (b.key === 'vez') return { b, side: b.side, dmg: v, period: 1, targets: 1 };
        if (b.key === 'katapult') return { b, side: b.side, dmg: v, period: RULES.katapultPeriod, targets: RULES.katapultTargets };
        if (b.key === 'balista') return { b, side: b.side, dmg: v, period: RULES.balistaPeriod, targets: 1, big: true };
        return { b, side: (b.x < 0 ? 0 : 1) as Side, dmg: extra, period: 1, targets: 1 };
      })
      .filter((g) => g.dmg > 0);
  }

  /** Slizy, na které budova dostřelí: čím blíž hradbě stojí, tím dál. */
  inReach(b: Building, side: Side = b.side): Enemy[] {
    const reach = this.reach(b);
    return this.enemies
      .filter((e) => e.side === side && e.hp > 0 && e.d <= reach)
      .sort((a, b) => a.d - b.d);
  }

  reach(b: { x: number; key: CardKey }): number {
    return Math.abs(b.x) + GEO.towerRange + (b.key === 'balista' ? RULES.balistaRange : 0);
  }

  private shoot(b: Building, e: Enemy, n: number, by: Source, times = 1): void {
    this.emit({ k: 'shot', from: b.x, to: enemyX(e), who: b.key === 'vez' || b.key === 'katapult' || b.key === 'balista' ? b.key : 'budova' });
    this.hurtEnemy(e, n, by, times);
    b.atkAt = this.time;
  }

  private stepTowers(dt: number): void {
    for (const { b, side, dmg, period, targets, big } of this.guns()) {
      b.cd -= dt;
      if (b.cd > 0) continue;
      const near = this.inReach(b, side);
      const foes = (big ? near.sort((p, q) => q.hp - p.hp) : near).slice(0, targets);
      if (!foes.length) continue;
      for (const e of foes) this.shoot(b, e, dmg, b.key);
      b.cd = period;
    }
  }

  /** Knihovna dobírá a Ošetřovna léčí. */
  private stepBuildings(dt: number): void {
    for (const b of this.buildings) {
      if (!this.working(b)) continue;
      const v = this.levelValue(b.key, b.level);
      if (b.key === 'knihovna') {
        b.cd -= dt;
        if (b.cd > 0) continue;
        b.cd = v;
        if (this.hand.length < RULES.handMax) {
          this.drawCards(1);
          this.emit({ k: 'draw' });
        }
      } else if (b.key === 'osetrovna') {
        for (const u of this.units) if (u.wall.side === b.side && u.atPost) u.hp = Math.min(u.max, u.hp + v * dt);
      }
    }
  }

  /** Každá věž vystřelí n× naráz. Když sliz padne, zbylé rány dostane další. */
  private volley(n: number): void {
    for (const { b, side, dmg } of this.guns()) {
      let left = n;
      for (const e of this.inReach(b, side)) {
        const shots = Math.min(left, Math.ceil(e.hp / this.dent(e, dmg)));
        this.shoot(b, e, dmg, 'salva', shots);
        left -= shots;
        if (!left) break;
      }
    }
    this.buryEnemies();
  }

  private stepEnemies(dt: number): void {
    for (const e of [...this.enemies]) {
      if (e.hp <= 0) continue; // padl až teď, třeba o Ježurčiny bodliny
      const def = ENEMIES[e.key];
      const pace = this.slowed(e) * (this.enraged(e) ? TWIN_RAGE : 1);
      if (def.heals) this.mend(e, def.heals * e.mul, dt);
      if (def.spawns && e.d < GEO.spawn - 100) {
        e.spawnCd -= dt;
        if (e.spawnCd <= 0) {
          e.spawnCd = KING_SPAWN_PERIOD;
          this.addEnemy('maly', e.side, e.d - 20, e.mul, e.wave);
          this.addEnemy('maly', e.side, e.d + 10, e.mul, e.wave);
        }
      }

      if (e.key in BOSSES && this.scheme(e, dt)) continue;

      const wall = this.facing(e);
      const here = wall ? this.units.filter((u) => u.wall === wall && u.atPost && u.hp > 0) : [];
      const backs = here.filter((u) => !statsOf(u).front);
      const fronts = here.filter((u) => statsOf(u).front);
      const decoy = here.find((u) => statsOf(u).taunt);
      if (def.jumps && !e.jumped && wall && backs.length && !decoy && e.d <= wall.d + GEO.contact + 4) e.jumped = true;

      const hides = !!wall && this.hides(e);
      const stop = wall ? (e.jumped ? wall.d - 12 : wall.d + (hides ? HIDE_KEEP : GEO.contact)) : GEO.hall;
      const spits = !!def.spits && !!wall && e.d <= wall.d + def.spits;
      if (e.d > stop) {
        e.d = Math.max(stop, e.d - def.speed * (e.jumped ? 2 : spits ? SPIT_CREEP : 1) * pace * dt);
        if (!spits) continue;
      }
      if (hides) {
        e.d = Math.min(stop, e.d + def.speed * HIDE_HASTE * pace * dt);
        continue;
      }
      if (e.riders) this.unload(e);
      e.cd -= dt * pace;
      if (e.cd > 0) continue;
      e.cd = 1;
      e.atkAt = this.time;

      if (!wall) {
        this.blame('hall', e, Math.min(e.atk, this.hall));
        this.hall -= e.atk;
        this.emit({ k: 'hallHit' });
        continue;
      }
      const nearest = (a: Unit[]): Unit | undefined => a.sort((p, q) => p.slot - q.slot)[0];
      if (spits) this.emit({ k: 'shot', from: enemyX(e), to: wallX(wall), who: 'kralovna' });
      const prey = def.spits ? undefined : decoy ?? (def.jumps ? nearest(backs) ?? nearest(fronts) : nearest(fronts));
      if (prey && def.gulps && !this.swallowed(e)) {
        prey.inside = e.id;
        prey.atPost = false;
        this.emit({ k: 'gulp', x: prey.x });
        this.reslot();
      } else if (prey) {
        const { thorns } = statsOf(prey);
        if (thorns) this.hurtEnemy(e, thorns, prey.key);
        this.hurtUnit(prey, e.atk, here);
      } else this.hurtWall(wall, e, e.atk * (def.acid ? 2 : 1));
    }
  }

  /** Hradba, ke které sliz míří. */
  facing(e: Enemy): Wall | undefined {
    return this.walls[e.side]
      .filter((w) => w.up && w.d - 40 <= e.d)
      .sort((a, b) => b.d - a.d)[0];
  }

  /** Zraní obránkyni. Kapitánka mezi těmi, kdo stojí u hradby s ní, ránu zmírní. */
  private hurtUnit(u: Unit, dmg: number, here: Unit[]): void {
    u.hp -= dmg * (1 - Math.max(0, ...here.map((o) => statsOf(o).guard ?? 0)));
    u.hurtAt = this.time;
    if (u.hp > 0) return;
    this.units.splice(this.units.indexOf(u), 1);
    this.stats.fled++;
    this.emit({ k: 'flee', x: u.x, key: u.key, alt: u.alt });
    const { parting } = statsOf(u);
    const { side } = u.wall;
    if (parting) {
      this.emit({ k: 'salt', side });
      for (const o of this.enemies) if (o.side === side && o.hp > 0) this.hurtEnemy(o, parting, u.key);
    }
    if (this.has('naborarka') && u.key !== 'ulicnice') this.recruit('ulicnice', 1, false, u.wall);
    this.reslot();
  }

  private hurtWall(wall: Wall, e: Enemy, dmg: number): void {
    this.blame('walls', e, Math.min(dmg, wall.hp));
    wall.hp -= dmg;
    this.emit({ k: 'wallHit', x: wallX(wall) });
    if (wall.hp <= 0) this.dropWall(wall);
  }

  /** Zapíše, kolik životů vzal sliz hradbě nebo radnici. */
  private blame(what: 'walls' | 'hall', e: Enemy, n: number): void {
    addLoss(this.ledger, what, { wave: Math.max(1, e.wave ?? this.wave), side: e.side }, n, this.time);
  }

  // ---------- Kousky bossů ----------

  /** Dvojče, které potřebuje posilnit: už je na půlce a má míň životů než tohle. */
  hungry(e: Enemy): Enemy | undefined {
    return this.enemies
      .filter((o) => o !== e && o.key === e.key && o.hp > 0 && o.hp < e.hp && o.hp <= o.max * BOSS_HALF)
      .sort((a, b) => a.hp - b.hp)[0];
  }

  /** Budova, kterou Král skokem zavře: otevřená a nejblíž hradbě. Hráč ji vidí předem. */
  shaken(wall: Wall): Building | undefined {
    return this.buildings
      .filter((b) => b.side === wall.side && Math.abs(b.x) < wall.d && this.working(b))
      .sort((a, b) => Math.abs(b.x) - Math.abs(a.x))[0];
  }

  /** Je na čase zkusit kousek? Každý boss ho začne dělat až po zlomu v půlce životů. */
  private plots(e: Enemy): boolean {
    if (ENEMIES[e.key].twin) return !e.turn && !!this.hungry(e);
    return !!this.facing(e) && (e.turn ? e.turn.rest <= 0 : e.hp <= e.max * BOSS_HALF);
  }

  /** Posune chystání bosse. Bojuje u toho dál, jen Král ve skoku ne: tehdy vrací true. */
  private scheme(e: Enemy, dt: number): boolean {
    const key = e.key as BossKey;
    if (!e.turn?.plot) {
      if (e.turn) e.turn.rest = Math.max(0, e.turn.rest - dt);
      if (!this.plots(e)) return false;
      this.emit({ k: 'plot', x: enemyX(e), key, first: !e.turn });
      e.turn = { plot: PLOT_SECONDS, mark: Math.max(0, e.hp - e.max * PLOT_FOIL), rest: PLOT_REST };
      return false;
    }
    const t = e.turn;
    // Dvojče, kterému svačina patřila, mezitím padlo.
    const pointless = ENEMIES[key].twin && !this.hungry(e);
    if (pointless || (e.hp <= t.mark && t.plot > PLOT_AIR)) {
      t.plot = 0;
      if (!pointless) this.emit({ k: 'foiled', x: enemyX(e), key, first: false });
      return false;
    }
    t.plot = Math.max(0, t.plot - dt);
    if (t.plot < 1e-6) {
      t.plot = 0;
      this.pullOff(e);
    }
    return !!ENEMIES[key].spawns && t.plot > 0 && t.plot <= PLOT_AIR;
  }

  /** Kousek vyšel. */
  private pullOff(e: Enemy): void {
    if (ENEMIES[e.key].twin) {
      const o = this.hungry(e)!;
      const n = Math.min(o.max, e.hp) - o.hp;
      o.hp += n;
      this.emit({ k: 'share', from: enemyX(e), to: enemyX(o), n });
      return;
    }
    const wall = this.facing(e);
    if (!wall) return;
    if (ENEMIES[e.key].spits) {
      const here = this.crew(wall).filter((u) => u.atPost);
      this.emit({ k: 'rain', x: wallX(wall) });
      for (const u of here) this.hurtUnit(u, e.atk * QUEEN_RAIN, here);
      return;
    }
    const b = this.shaken(wall);
    if (b) b.off = KING_SHUT;
    e.d = e.pd = Math.min(e.d, wall.d + GEO.contact);
    this.emit({ k: 'stomp', x: wallX(wall), shut: b?.x ?? null });
    this.hurtWall(wall, e, e.atk * KING_STOMP);
  }

  /** Malé slizy seskáčou Chůvě ze zad. */
  private unload(e: Enemy): void {
    if (!e.riders) return;
    for (let i = 0; i < e.riders; i++) this.addEnemy('maly', e.side, e.d + 12 * i - 12, e.mul, e.wave);
    e.riders = 0;
    this.emit({ k: 'unload', x: enemyX(e) });
  }

  /** Šamanka jednou za čas vyléčí ostatní na své straně. Sebe ani jinou Šamanku ne. */
  private mend(e: Enemy, n: number, dt: number): void {
    e.spawnCd -= dt;
    if (e.spawnCd > 0) return;
    const hurt = this.enemies.filter((o) => o.side === e.side && !ENEMIES[o.key].heals && o.hp > 0 && o.hp < o.max);
    if (!hurt.length) return;
    e.spawnCd = HEAL_PERIOD;
    e.atkAt = this.time;
    for (const o of hurt) o.hp = Math.min(o.max, o.hp + n);
    this.emit({ k: 'mend', x: enemyX(e) });
  }

  /** Spolknuté se vezou se slizem. Když už na bojišti není, vrátí se k hradbě. */
  private freeUnits(): void {
    let freed = false;
    for (const u of this.units) {
      if (!u.inside) continue;
      const host = this.enemies.find((e) => e.id === u.inside);
      if (host) u.x = u.px = enemyX(host);
      else {
        u.inside = 0;
        u.slot = 99; // zařadí se na konec
        freed = true;
        this.emit({ k: 'freed', x: u.x });
      }
    }
    if (freed) this.reslot();
  }

  /** Loužička, ve které sliz vězí. Skokani je přeskočí. */
  puddleAt(e: Enemy): Puddle | undefined {
    return ENEMIES[e.key].jumps ? undefined : this.puddles.find((p) => p.side === e.side && Math.abs(p.d - e.d) <= p.r);
  }

  /** Smetana, loužička a Bubenice se nesčítají, platí to nejsilnější. */
  private slowed(e: Enemy): number {
    const daunt = Math.max(0, ...this.units.map((u) => (u.atPost && u.wall.side === e.side ? statsOf(u).daunt ?? 0 : 0)));
    return Math.min(1 - daunt, this.cream[e.side] > 0 ? RULES.creamSlow : this.puddleAt(e) ? RULES.puddleSlow : 1);
  }

  private dropWall(wall: Wall): void {
    wall.hp = 0;
    wall.up = false;
    wall.meow = 0;
    this.fallenWalls++;
    this.emit({ k: 'wallFall', x: wallX(wall) });
    const other = (1 - wall.side) as Side;
    const refuge = this.frontWall(wall.side) ?? this.frontWall(other);
    for (const u of this.units) if (u.wall === wall && refuge) this.assign(u, refuge);
    this.reslot();
  }

  // ---------- Vlny ----------

  private sendWave(): void {
    const def = this.route[this.wave].wave;
    this.wave++;
    this.extendRoute();
    this.waveTricks = 0;
    this.waveTimer = this.mods.wavePeriod;
    const mul = waveMul(this.wave);
    for (const side of [0, 1] as const) {
      let i = 0;
      for (const [key, n] of side === 0 ? def.left : def.right) {
        for (let k = 0; k < n; k++) this.addEnemy(key, side, GEO.spawn + GEO.spawnGap * i++, mul);
      }
    }
    this.emit({ k: 'wave', n: this.wave });
    for (const side of [0, 1] as const) {
      for (const [key] of side === 0 ? def.left : def.right) {
        if (key in BOSSES) this.emit({ k: 'boss', x: sign(side) * GEO.spawn, key: key as BossKey });
      }
    }
  }

  private finishWaves(): void {
    let event = false;
    for (let w = this.cleared + 1; w <= this.wave; w++) {
      this.pending.push({ kind: 'card', wave: w });
      const { reward } = this.route[w - 1];
      if (reward === 'gold') this.earn(REWARD_GOLD, 'wave');
      if (reward === 'home') this.citizens += REWARD_HOME;
      if (reward === 'improve') this.pending.push({ kind: 'improve', wave: w });
      const r = rhythm(w);
      if (AFTER_WAVE.improve.includes(r)) this.pending.push({ kind: 'improve', wave: w });
      if (AFTER_WAVE.advisor.includes(r)) this.pending.push({ kind: 'advisor', wave: w });
      if (AFTER_WAVE.shop.includes(r)) this.pending.push({ kind: 'shop', wave: w });
      event ||= AFTER_WAVE.event.includes(r);
      for (const wall of this.walls.flat()) {
        if (wall.up) wall.hp = this.mods.selfRepair ? Math.min(wall.max, wall.hp + RULES.wallRepair) : Math.max(wall.hp, RULES.wallRebuilt);
        else {
          wall.up = true;
          wall.hp = RULES.wallRebuilt;
        }
      }
      this.forge();
    }
    if (event) this.pending.push({ kind: 'event', wave: this.wave });
    if (this.forks.has(this.wave + 1)) this.pending.push({ kind: 'path', wave: this.wave + 1 });
    this.topRush = Math.max(this.topRush, this.wave - this.cleared);
    this.cleared = this.wave;
    this.emit({ k: 'cleared', n: this.wave });
    if (this.setup.challenge) this.pending = []; // balíček je pevně daný, mezi vlnami se jen hraje dál
    if (!this.endless && this.cleared >= this.lastWave) {
      // Odměny počkají, kdyby hráč chtěl bránit dál.
      this.phase = 'won';
      return;
    }
    this.nextChoice();
  }

  /** Kovárna po vlně vylepší náhodné karty. */
  private forge(): void {
    for (let n = this.sumBuildings('kovarna'); n > 0; n--) {
      const plain = this.allCards().filter((c) => !c.up);
      if (!plain.length) return;
      plain[this.rng.int(plain.length)].up = true;
    }
  }

  private addEnemy(key: EnemyKey, side: Side, d: number, mul: number, wave = Math.max(1, this.wave)): void {
    const def = ENEMIES[key];
    const hp = def.hp * mul * this.mods.enemyHp;
    this.enemies.push({
      ...FRESH.enemy, id: this.nextId++, key, wave, side, d, pd: d, hp, max: hp, atk: def.atk * mul * this.mods.enemyAtk, mul,
      ...(def.heals && { spawnCd: HEAL_PERIOD }), riders: def.riders ?? 0,
    });
  }

  /** Kolik z rány projde. Aspoň 1 vždycky. */
  private dent(e: Enemy, dmg: number): number {
    return Math.max(Math.min(1, dmg), dmg - (ENEMIES[e.key].armor ?? 0));
  }

  /** Zraní sliz a připíše to tomu, kdo za ránu může. Počítají se jen životy, které sliz ještě měl. */
  private hurtEnemy(e: Enemy, dmg: number, by: Source | Credit, times = 1): void {
    const n = this.dent(e, dmg) * times;
    addDamage(this.ledger, by, Math.min(n, e.hp));
    e.hp -= n;
    e.hurtAt = this.time;
    this.emit({ k: 'hit', x: enemyX(e), n, r: ENEMIES[e.key].radius });
  }

  private buryEnemies(): void {
    const dead = this.enemies.filter((e) => e.hp <= 0);
    if (!dead.length) return;
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    this.earn(dead.length * this.sumBuildings('sberna'), 'card');
    for (const e of dead) {
      this.stats.splats++;
      this.emit({ k: 'splat', x: enemyX(e), key: e.key });
      this.puddles.push({ side: e.side, d: e.d, r: ENEMIES[e.key].radius * RULES.puddleSize, left: RULES.puddleSeconds, key: e.key });
      const twin = ENEMIES[e.key].twin && this.enemies.find((o) => o.key === e.key);
      if (twin) this.emit({ k: 'rage', x: enemyX(twin), key: e.key });
      if (ENEMIES[e.key].splits) {
        this.addEnemy('maly', e.side, e.d - 8, e.mul, e.wave);
        this.addEnemy('maly', e.side, e.d + 14, e.mul, e.wave);
      }
      this.unload(e);
    }
  }

  // ---------- Obránkyně a budovy ----------

  private recruit(key: UnitKey, mul: number, up: boolean, wall: Wall, alt = false): void {
    const max = (alt ? unitStats(key, up, alt).hp : UNITS[key].hp * mul) + (this.has('kucharka') ? ADVISORS.kucharka.value : 0);
    this.units.push({ ...FRESH.unit, id: this.nextId++, key, card: up, alt, hp: max, max, wall });
    this.reslot();
    this.emit({ k: 'recruit' });
  }

  private healUnits(units: Unit[], n: number): void {
    for (const u of units) {
      const add = Math.min(n, u.max - u.hp);
      if (add <= 0) continue;
      u.hp += add;
      this.emit({ k: 'heal', x: u.x, n: add });
    }
  }

  private assign(u: Unit, wall: Wall): void {
    if (u.wall === wall) return;
    u.wall = wall;
    u.slot = 99; // zařadí se na konec
    u.atPost = false;
  }

  private reslot(): void {
    for (const wall of this.walls.flat()) {
      for (const front of [true, false]) {
        this.units
          .filter((u) => u.wall === wall && !u.inside && statsOf(u).front === front)
          .sort((a, b) => a.slot - b.slot || a.id - b.id)
          .forEach((u, i) => { u.slot = i; });
      }
    }
  }

  /** Kde má obránkyně stát: přední řada před hradbou, ostatní za ní. */
  private postOf(u: Unit): number {
    const col = u.slot % 6;
    const row = Math.floor(u.slot / 6);
    const d = statsOf(u).front
      ? u.wall.d + 28 - col * 12 - row * 5
      : u.wall.d - 42 - col * 17 - row * 8;
    return sign(u.wall.side) * d;
  }

  /** Volná místa pro budovy, případně jen na jedné straně. */
  openSlots(side?: Side): number[] {
    const used = new Set(this.buildings.map((b) => b.x));
    return this.slots.filter((x) => !used.has(x) && (side === undefined || Math.sign(x) === sign(side)));
  }

  /**
   * Postaví budovu na zvolené místo. Bez něj na první volné na zvolené straně;
   * věž a katapult co nejblíž hradbě, aby dostřelily co nejdál.
   */
  private build(card: Card, t: Target): void {
    const mine = this.openSlots(t.side);
    const far = [...mine].sort((a, b) => Math.abs(b) - Math.abs(a))[0];
    const gun = card.key === 'vez' || card.key === 'katapult' || card.key === 'balista';
    const x = t.x ?? (gun ? far : mine[0]) ?? this.openSlots()[0];
    const side: Side = x < 0 ? 0 : 1;
    const level = card.up ? 1 : 0;
    const cd = card.key === 'knihovna' ? this.levelValue(card.key, level) : 0;
    this.buildings.push({ ...FRESH.building, key: card.key, level, x, side, cd, builtAt: this.time });
    this.emit({ k: 'build', x });
  }

  // ---------- Balíček ----------

  private newCard(key: CardKey): Card { return { id: this.nextId++, key, up: false }; }

  private newHand(): void {
    this.earn(this.hand.filter((c) => !c.loan).length * this.sumBuildings('stodola'), 'card');
    this.discard.push(...this.hand.filter((c) => !c.loan));
    this.hand = [];
    this.drawCards(this.handSize);
    if (this.has('knihovnice')) this.hand.push({ ...this.newCard(LOANS[this.rng.int(LOANS.length)]), loan: true });
    this.drawTimer = this.drawPeriod;
    this.emit({ k: 'draw' });
  }

  private drawCards(n: number): void {
    for (let i = 0; i < n && this.hand.length < RULES.handMax; i++) {
      if (!this.deck.length) this.deck = this.rng.shuffle(this.discard.splice(0));
      const c = this.deck.pop();
      if (!c) return;
      this.hand.push(c);
    }
  }

  private drawUnits(n: number): void {
    for (let i = 0; i < n && this.hand.length < RULES.handMax; i++) {
      const pile = [this.deck, this.discard].find((p) => p.some((c) => isUnit(c.key)));
      if (!pile) return;
      const at = pile.findLastIndex((c) => isUnit(c.key));
      this.hand.push(...pile.splice(at, 1));
    }
  }

  private earn(n: number, why: 'tax' | 'card' | 'wave' | 'leader'): void {
    if (n <= 0) return;
    this.gold += n;
    this.stats.earned += n;
    this.emit({ k: 'gold', n, why });
  }

  private emit(e: GameEvent): void { this.events.push(e); }
}
