// Vlny, cesty a události. Spolu s data.ts jediné místo, kde se mění vyvážení.
import { plural, tr } from '../i18n.ts';
import type { BossKey, CardKey, EnemyKey, Side, UnitKey } from './data.ts';

// ---------- Vlny ----------

export type Group = [EnemyKey, number];
export interface WaveDef {
  name: string;
  left: Group[];
  right: Group[];
}

const one = (name: string, ...g: Group[]): WaveDef => ({ name, left: [], right: g });
const both = (name: string, ...g: Group[]): WaveDef => ({ name, left: g, right: g });
const two = (name: string, left: Group[], right: Group[]): WaveDef => ({ name, left, right });

/** Vlna je pevně daná, s vylosovaným bossem nebo minibossem, nebo rozcestí: ze seznamů se losuje jedna klidnější a jedna těžší. */
export type Stage = { fixed: WaveDef } | { boss: WaveDef[] } | { easy: WaveDef[]; hard: WaveDef[] };

export const STAGES: Stage[] = [
  { fixed: one('Předvoj', ['zeleny', 3]) },
  {
    easy: [
      one('Zelený houf', ['zeleny', 5]),
      two('Dva houfky', [['zeleny', 3]], [['zeleny', 2]]),
      one('Skákavá hlídka', ['zeleny', 2], ['skokan', 2]),
    ],
    hard: [
      one('Velký houf', ['zeleny', 8]),
      one('Skokani v trávě', ['zeleny', 5], ['skokan', 4]),
      both('Zelené kleště', ['zeleny', 5]),
    ],
  },
  {
    easy: [
      one('Skokani v čele', ['zeleny', 4], ['skokan', 2]),
      one('Dělivé překvapení', ['zeleny', 3], ['delivy', 1]),
      both('Zelené kleště', ['zeleny', 3]),
    ],
    hard: [
      one('Kyselá ochutnávka', ['zeleny', 4], ['kysely', 2]),
      two('Skokaní smečka', [['skokan', 4]], [['zeleny', 5]]),
      two('Dělivá dvojice', [['zeleny', 4], ['delivy', 1]], [['zeleny', 3], ['delivy', 1]]),
    ],
  },
  {
    boss: [
      two('Velký sliz', [['velky', 1], ['zeleny', 3]], []),
      two('Sliz v hrnci', [['hrnec', 1], ['zeleny', 3]], []),
    ],
  },
  {
    easy: [
      both('Dělivé kleště', ['zeleny', 3], ['delivy', 1]),
      one('Kyselá kolona', ['zeleny', 4], ['kysely', 2]),
      both('Hopsavé kleště', ['zeleny', 3], ['skokan', 2]),
      one('Hladový host', ['zeleny', 4], ['hltoun', 1]),
      one('Chůva na výletě', ['zeleny', 4], ['chuva', 1]),
    ],
    hard: [
      both('Dělivá záplava', ['zeleny', 4], ['delivy', 3]),
      two('Velký na procházce', [['velky', 1], ['zeleny', 3]], [['zeleny', 5], ['skokan', 3]]),
      both('Kyselé kleště', ['zeleny', 5], ['kysely', 3]),
      both('Hladové kleště', ['zeleny', 5], ['hltoun', 2]),
      both('Slizí školka', ['zeleny', 4], ['chuva', 2]),
    ],
  },
  {
    easy: [
      one('Kyselý déšť', ['zeleny', 5], ['kysely', 2]),
      one('Dělivá kolona', ['zeleny', 3], ['delivy', 3]),
      both('Rychlý přepad', ['zeleny', 3], ['skokan', 2]),
      one('Šamanka na cestách', ['zeleny', 6], ['samanka', 1]),
      two('Host a chůva', [['zeleny', 3], ['hltoun', 1]], [['zeleny', 2], ['chuva', 1]]),
    ],
    hard: [
      two('Kyselá potopa', [['zeleny', 5], ['kysely', 4]], [['zeleny', 5], ['kysely', 1]]),
      two('Velký a jeho dvůr', [['velky', 1], ['zeleny', 4]], [['zeleny', 4], ['kysely', 3]]),
      both('Skokaní bouře', ['zeleny', 5], ['skokan', 5]),
      both('Léčivý průvod', ['zeleny', 6], ['kysely', 1], ['samanka', 1]),
      two('Hlad a školka', [['zeleny', 5], ['hltoun', 3]], [['zeleny', 4], ['chuva', 2]]),
    ],
  },
  {
    boss: [
      both('Dva Velké slizy', ['velky', 1], ['skokan', 2]),
      both('Dva slizy v hrnci', ['hrnec', 1], ['skokan', 2]),
      two('Velký a hrnec', [['velky', 1], ['skokan', 2]], [['hrnec', 1], ['skokan', 2]]),
    ],
  },
  {
    easy: [
      both('Pestrá směs', ['zeleny', 4], ['delivy', 1], ['kysely', 1]),
      both('Hopsavá směs', ['zeleny', 4], ['skokan', 3], ['delivy', 1]),
      two('Velký z boku', [['velky', 1], ['zeleny', 3]], [['zeleny', 4], ['delivy', 2]]),
      both('Hostina', ['zeleny', 4], ['hltoun', 1], ['samanka', 1]),
      both('Výlet se školkou', ['zeleny', 4], ['skokan', 2], ['chuva', 1]),
    ],
    hard: [
      both('Pestrá záplava', ['zeleny', 5], ['delivy', 2], ['kysely', 2]),
      two('Velký z boku a houf', [['velky', 1], ['skokan', 4]], [['zeleny', 6], ['delivy', 3], ['kysely', 1]]),
      both('Skokaní smršť', ['zeleny', 6], ['skokan', 5], ['delivy', 2]),
      both('Velká hostina', ['zeleny', 6], ['hltoun', 2], ['samanka', 1]),
      two('Hrnec a školka', [['hrnec', 1], ['zeleny', 4], ['samanka', 1]], [['zeleny', 5], ['chuva', 2]]),
    ],
  },
  {
    easy: [
      both('Zkouška ohněm', ['zeleny', 4], ['skokan', 2], ['kysely', 2]),
      both('Dělivé jaro', ['zeleny', 3], ['delivy', 3]),
      two('Velký a kyselé', [['velky', 1], ['zeleny', 4]], [['zeleny', 4], ['kysely', 3]]),
      both('Šamančin kruh', ['zeleny', 5], ['skokan', 1], ['samanka', 1]),
      both('Hlad a drobotina', ['zeleny', 3], ['hltoun', 1], ['chuva', 1]),
    ],
    hard: [
      both('Kyselé peklo', ['zeleny', 7], ['skokan', 3], ['kysely', 4]),
      both('Velké v čele', ['velky', 1], ['zeleny', 5], ['skokan', 3]),
      both('Všechno najednou', ['zeleny', 5], ['skokan', 2], ['delivy', 2], ['kysely', 2]),
      both('Hrnce v čele', ['hrnec', 1], ['zeleny', 4], ['samanka', 1]),
      both('Nenasytná horda', ['zeleny', 5], ['skokan', 2], ['hltoun', 2], ['chuva', 2]),
    ],
  },
  {
    boss: [
      two('Král Sliz', [['skokan', 4]], [['kral', 1], ['zeleny', 6]]),
      two('Kyselá královna', [['skokan', 4]], [['kralovna', 1], ['zeleny', 6]]),
      both('Slizí dvojčata', ['dvojce', 1], ['zeleny', 3]),
    ],
  },
];

/** Všechny vlny, které můžou přijít jako n-tá. */
export const variants = (s: Stage): WaveDef[] => ('fixed' in s ? [s.fixed] : 'boss' in s ? s.boss : [...s.easy, ...s.hard]);

export const WAVE_COUNT = STAGES.length;

/** Přidá do bossovy vlny druhého bosse v čele dané strany. Dvojčata přijdou vždycky z obou stran. */
export function addBoss(w: WaveDef, key: BossKey, side: Side): WaveDef {
  const join = (s: Side, g: Group[]): Group[] => (key === 'dvojce' || s === side ? [[key, 1], ...g] : g);
  return { name: w.name, left: join(0, w.left), right: join(1, w.right) };
}

/** Co hráč dostane navíc, když odrazí těžší cestu. */
export type RewardKey = 'gold' | 'upcard' | 'improve' | 'home';
export const REWARD_GOLD = 35;
export const REWARD_HOME = 2;
export const REWARDS: Record<RewardKey, string> = {
  gold: tr('Navíc {0} rybek', REWARD_GOLD),
  home: tr('Přistěhují se {0} obyvatelky', REWARD_HOME),
  upcard: tr('Karty v odměně budou vylepšené'),
  improve: tr('Navíc úprava balíčku'),
};
export const REWARD_KEYS = Object.keys(REWARDS) as RewardKey[];

// ---------- Události ----------

export type Effect =
  | { k: 'gold'; n: number }
  | { k: 'citizens'; n: number }
  | { k: 'card'; key: CardKey; up?: boolean }
  | { k: 'upgrade'; units?: boolean } // náhodná karta, případně jen obránkyně
  | { k: 'walls'; n: number } // oprava, záporné číslo je poškození
  | { k: 'wallMax'; n: number }
  | { k: 'unit'; key: UnitKey }
  | { k: 'slimes'; n: number } // zelené slizy navíc na každé straně příští vlny
  | { k: 'improve' }
  | { k: 'heal' };

export interface EventOption {
  label: string;
  hint: string;
  cost?: number;
  effects: Effect[];
  after: string;
  /** Šance na úspěch. Když nevyjde, platí `bad`. */
  chance?: number;
  bad?: { effects: Effect[]; after: string };
}

export interface EventDef { name: string; text: string; options: [EventOption, EventOption] }

export type EventKey =
  | 'toulava' | 'ulovek' | 'rodina' | 'studna' | 'veteranka' | 'zednice' | 'truhla' | 'kovarna' | 'slavnost';

const pay = (n: number) => tr('Zaplatíš {0}.', `${n} ${plural(n, 'rybku', 'rybky', 'rybek')}`);

export const EVENTS: Record<EventKey, EventDef> = {
  toulava: {
    name: tr('Toulavá kočka'), text: tr('U brány sedí hubená cizinka. Za pár rybek prý bude bojovat s vámi.'),
    options: [
      {
        label: tr('Nakrmit ji'), hint: `${pay(10)} ${tr('Na 60 % se přidá jako Drápalka, jinak s rybkami uteče.')}`, cost: 10, chance: 0.6,
        effects: [{ k: 'unit', key: 'drapalka' }], after: tr('Najedla se a bez řečí se postavila k hradbě.'),
        bad: { effects: [], after: tr('Popadla rybky a už ji nikdo neviděl.') },
      },
      { label: tr('Poslat ji dál'), hint: tr('Nic se nestane.'), effects: [], after: tr('Pokrčila rameny a odešla do tmy.') },
    ],
  },
  ulovek: {
    name: tr('Velký úlovek'), text: tr('Rybářky sotva dotáhly sítě. Co s tolika rybami?'),
    options: [
      { label: tr('Prodat je na trhu'), hint: tr('Dostaneš 20 rybek.'), effects: [{ k: 'gold', n: 20 }], after: tr('Do večera bylo vyprodáno.') },
      {
        label: tr('Nasolit je'), hint: tr('Do balíčku dostaneš vylepšenou Sůl.'), effects: [{ k: 'card', key: 'sul', up: true }],
        after: tr('Ryby jsou v sudech a soli zbylo dost i na slizy.'),
      },
    ],
  },
  rodina: {
    name: tr('Rodina ze sousední vsi'), text: tr('Slizy jim zaplavily domy. Hledají střechu nad hlavou.'),
    options: [
      { label: tr('Ubytovat je'), hint: `${pay(30)} ${tr('Přibydou 2 obyvatelky.')}`, cost: 30, effects: [{ k: 'citizens', n: 2 }], after: tr('Večer už jejich koťata honila ocásky po náměstí.') },
      { label: tr('Ukázat jim cestu dál'), hint: tr('Z vděčnosti ti dají 10 rybek.'), effects: [{ k: 'gold', n: 10 }], after: tr('Dlouho ještě mávaly z kopce.') },
    ],
  },
  studna: {
    name: tr('Bublající studna'), text: tr('Ve studni svítí sliz. Kovářka tvrdí, že v něm jde vylepšit cokoli.'),
    options: [
      {
        label: tr('Nabrat sliz'), hint: tr('Vylepší náhodnou kartu. V příští vlně přijde na každé straně 1 zelený sliz navíc.'),
        effects: [{ k: 'upgrade' }, { k: 'slimes', n: 1 }], after: tr('Povedlo se. Ze studny je ale slyšet naštvané bublání.'),
      },
      { label: tr('Zasypat studnu'), hint: tr('Zbylé kamení opraví hradby o 30 životů.'), effects: [{ k: 'walls', n: 30 }], after: tr('Bublání ustalo a hradby jsou zase o kus pevnější.') },
    ],
  },
  veteranka: {
    name: tr('Stará šermířka'), text: tr('Kdysi porazila tři Velké slizy. Teď hledá žákyně.'),
    options: [
      { label: tr('Zaplatit výcvik'), hint: `${pay(15)} ${tr('Vylepší náhodnou kartu obránkyně.')}`, cost: 15, effects: [{ k: 'upgrade', units: true }], after: tr('Trénovalo se až do rána.') },
      { label: tr('Poslechnout si historky'), hint: tr('Do balíčku dostaneš Bojové zamňoukání.'), effects: [{ k: 'card', key: 'mnau' }], after: tr('Ten její válečný pokřik si pamatujete všechny.') },
    ],
  },
  zednice: {
    name: tr('Parta zednic'), text: tr('Jdou kolem s plným vozem cihel a obhlížejí vaše hradby.'),
    options: [
      { label: tr('Najmout je'), hint: `${pay(20)} ${tr('Hradby budou mít o 25 životů víc a úplně se opraví.')}`, cost: 20, effects: [{ k: 'wallMax', n: 25 }, { k: 'walls', n: 999 }], after: tr('Ráno stály hradby o dvě řady cihel vyšší.') },
      { label: tr('Pronajmout jim dvorek'), hint: tr('Dostaneš 10 rybek.'), effects: [{ k: 'gold', n: 10 }], after: tr('Přespaly, zaplatily a jely dál.') },
    ],
  },
  truhla: {
    name: tr('Truhla v příkopu'), text: tr('Je zamčená, těžká a něco se v ní hýbe.'),
    options: [
      {
        label: tr('Otevřít ji'), hint: tr('Na 60 % je v ní 35 rybek. Jinak vyletí slizy a každá hradba přijde o 25 životů.'), chance: 0.6,
        effects: [{ k: 'gold', n: 35 }], after: tr('Hýbaly se v ní čerstvé rybky. Je jich plná truhla!'),
        bad: { effects: [{ k: 'walls', n: -25 }], after: tr('Vyletěly slizy a ohlodaly hradby, než jste je zahnaly.') },
      },
      { label: tr('Prodat ji zavřenou'), hint: tr('Dostaneš 12 rybek.'), effects: [{ k: 'gold', n: 12 }], after: tr('Kupkyně si ji odvezla a radši se neptala.') },
    ],
  },
  kovarna: {
    name: tr('Pojízdná kovárna'), text: tr('Kovářka na chvíli zastavila na náměstí a pec má ještě teplou.'),
    options: [
      { label: tr('Zatopit v peci'), hint: `${pay(20)} ${tr('Jednu kartu vylepšíš, nebo odstraníš.')}`, cost: 20, effects: [{ k: 'improve' }], after: tr('Pec žhne. Tak co to bude?') },
      { label: tr('Prodat jí staré železo'), hint: tr('Dostaneš 8 rybek.'), effects: [{ k: 'gold', n: 8 }], after: tr('Všechno se hodí, říkala a odjela.') },
    ],
  },
  slavnost: {
    name: tr('Svátek tlapek'), text: tr('Celé město chce slavit. Jen jestli je na to vhodná chvíle.'),
    options: [
      { label: tr('Uspořádat slavnost'), hint: `${pay(15)} ${tr('Přibyde 1 obyvatelka a všechny obránkyně se vyléčí.')}`, cost: 15, effects: [{ k: 'citizens', n: 1 }, { k: 'heal' }], after: tr('Tančilo se celou noc a jedna návštěvnice už zůstala.') },
      { label: tr('Slavit doma'), hint: tr('Dostaneš 10 rybek.'), effects: [{ k: 'gold', n: 10 }], after: tr('Klidný večer u krbu neuškodil.') },
    ],
  },
};
export const EVENT_KEYS = Object.keys(EVENTS) as EventKey[];
