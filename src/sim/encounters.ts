// Vlny, cesty a události. Spolu s data.ts jediné místo, kde se mění vyvážení.
import { plural } from './data.ts';
import type { CardKey, EnemyKey, UnitKey } from './data.ts';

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

/** Vlna je buď pevně daná, nebo rozcestí: ze seznamů se losuje jedna klidnější a jedna těžší. */
export type Stage = { fixed: WaveDef } | { easy: WaveDef[]; hard: WaveDef[] };

export const STAGES: Stage[] = [
  { fixed: one('Předvoj', ['zeleny', 3]) },
  {
    easy: [
      one('Zelený houf', ['zeleny', 5]),
      two('Dva houfky', [['zeleny', 3]], [['zeleny', 2]]),
      one('Skákavá hlídka', ['zeleny', 2], ['skokan', 2]),
    ],
    hard: [
      one('Velký houf', ['zeleny', 9]),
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
      one('Kyselá ochutnávka', ['zeleny', 5], ['kysely', 2]),
      two('Skokaní smečka', [['skokan', 5]], [['zeleny', 6]]),
      two('Dělivá dvojice', [['zeleny', 4], ['delivy', 1]], [['zeleny', 3], ['delivy', 1]]),
    ],
  },
  { fixed: two('Velký sliz', [['velky', 1], ['zeleny', 3]], []) },
  {
    easy: [
      both('Dělivé kleště', ['zeleny', 3], ['delivy', 1]),
      one('Kyselá kolona', ['zeleny', 4], ['kysely', 2]),
      both('Hopsavé kleště', ['zeleny', 3], ['skokan', 2]),
    ],
    hard: [
      both('Dělivá záplava', ['zeleny', 4], ['delivy', 3]),
      two('Velký na procházce', [['velky', 1], ['zeleny', 3]], [['zeleny', 5], ['skokan', 3]]),
      both('Kyselé kleště', ['zeleny', 5], ['kysely', 3]),
    ],
  },
  {
    easy: [
      one('Kyselý déšť', ['zeleny', 5], ['kysely', 2]),
      one('Dělivá kolona', ['zeleny', 3], ['delivy', 3]),
      both('Rychlý přepad', ['zeleny', 3], ['skokan', 2]),
    ],
    hard: [
      two('Kyselá potopa', [['zeleny', 5], ['kysely', 4]], [['zeleny', 5], ['kysely', 1]]),
      two('Velký a jeho dvůr', [['velky', 1], ['zeleny', 4]], [['zeleny', 4], ['kysely', 3]]),
      both('Skokaní bouře', ['zeleny', 5], ['skokan', 5]),
    ],
  },
  { fixed: both('Dva Velké slizy', ['velky', 1], ['skokan', 2]) },
  {
    easy: [
      both('Pestrá směs', ['zeleny', 4], ['delivy', 1], ['kysely', 1]),
      both('Hopsavá směs', ['zeleny', 4], ['skokan', 3], ['delivy', 1]),
      two('Velký z boku', [['velky', 1], ['zeleny', 3]], [['zeleny', 4], ['delivy', 2]]),
    ],
    hard: [
      both('Pestrá záplava', ['zeleny', 5], ['delivy', 2], ['kysely', 2]),
      two('Velký z boku a houf', [['velky', 1], ['skokan', 4]], [['zeleny', 6], ['delivy', 3], ['kysely', 1]]),
      both('Skokaní smršť', ['zeleny', 6], ['skokan', 5], ['delivy', 2]),
    ],
  },
  {
    easy: [
      both('Zkouška ohněm', ['zeleny', 4], ['skokan', 2], ['kysely', 2]),
      both('Dělivé jaro', ['zeleny', 3], ['delivy', 3]),
      two('Velký a kyselé', [['velky', 1], ['zeleny', 4]], [['zeleny', 4], ['kysely', 3]]),
    ],
    hard: [
      both('Kyselé peklo', ['zeleny', 7], ['skokan', 3], ['kysely', 4]),
      both('Velké v čele', ['velky', 1], ['zeleny', 5], ['skokan', 3]),
      both('Všechno najednou', ['zeleny', 5], ['skokan', 2], ['delivy', 2], ['kysely', 2]),
    ],
  },
  { fixed: two('Král Sliz', [['skokan', 4]], [['kral', 1], ['zeleny', 6]]) },
];

export const WAVE_COUNT = STAGES.length;

/** Co hráč dostane navíc, když odrazí těžší cestu. */
export type RewardKey = 'gold' | 'upcard' | 'improve';
export const REWARD_GOLD = 25;
export const REWARDS: Record<RewardKey, string> = {
  gold: `Navíc ${REWARD_GOLD} rybek`,
  upcard: 'Karty v odměně budou vylepšené',
  improve: 'Navíc úprava balíčku',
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

const pay = (n: number) => `Zaplatíš ${n} ${plural(n, 'rybku', 'rybky', 'rybek')}.`;

export const EVENTS: Record<EventKey, EventDef> = {
  toulava: {
    name: 'Toulavá kočka', text: 'U brány sedí hubená cizinka. Za pár rybek prý bude bojovat s vámi.',
    options: [
      {
        label: 'Nakrmit ji', hint: `${pay(10)} Na 60 % se přidá jako Drápalka, jinak s rybkami uteče.`, cost: 10, chance: 0.6,
        effects: [{ k: 'unit', key: 'drapalka' }], after: 'Najedla se a bez řečí se postavila k hradbě.',
        bad: { effects: [], after: 'Popadla rybky a už ji nikdo neviděl.' },
      },
      { label: 'Poslat ji dál', hint: 'Nic se nestane.', effects: [], after: 'Pokrčila rameny a odešla do tmy.' },
    ],
  },
  ulovek: {
    name: 'Velký úlovek', text: 'Rybářky sotva dotáhly sítě. Co s tolika rybami?',
    options: [
      { label: 'Prodat je na trhu', hint: 'Dostaneš 20 rybek.', effects: [{ k: 'gold', n: 20 }], after: 'Do večera bylo vyprodáno.' },
      {
        label: 'Nasolit je', hint: 'Do balíčku dostaneš vylepšenou Sůl.', effects: [{ k: 'card', key: 'sul', up: true }],
        after: 'Ryby jsou v sudech a soli zbylo dost i na slizy.',
      },
    ],
  },
  rodina: {
    name: 'Rodina ze sousední vsi', text: 'Slizy jim zaplavily domy. Hledají střechu nad hlavou.',
    options: [
      { label: 'Ubytovat je', hint: `${pay(30)} Přibydou 2 obyvatelky.`, cost: 30, effects: [{ k: 'citizens', n: 2 }], after: 'Večer už jejich koťata honila ocásky po náměstí.' },
      { label: 'Ukázat jim cestu dál', hint: 'Z vděčnosti ti dají 10 rybek.', effects: [{ k: 'gold', n: 10 }], after: 'Dlouho ještě mávaly z kopce.' },
    ],
  },
  studna: {
    name: 'Bublající studna', text: 'Ve studni svítí sliz. Kovářka tvrdí, že v něm jde vylepšit cokoli.',
    options: [
      {
        label: 'Nabrat sliz', hint: 'Vylepší náhodnou kartu. V příští vlně přijde na každé straně 1 zelený sliz navíc.',
        effects: [{ k: 'upgrade' }, { k: 'slimes', n: 1 }], after: 'Povedlo se. Ze studny je ale slyšet naštvané bublání.',
      },
      { label: 'Zasypat studnu', hint: 'Zbylé kamení opraví hradby o 30 životů.', effects: [{ k: 'walls', n: 30 }], after: 'Bublání ustalo a hradby jsou zase o kus pevnější.' },
    ],
  },
  veteranka: {
    name: 'Stará šermířka', text: 'Kdysi porazila tři Velké slizy. Teď hledá žákyně.',
    options: [
      { label: 'Zaplatit výcvik', hint: `${pay(15)} Vylepší náhodnou kartu obránkyně.`, cost: 15, effects: [{ k: 'upgrade', units: true }], after: 'Trénovalo se až do rána.' },
      { label: 'Poslechnout si historky', hint: 'Do balíčku dostaneš Bojové zamňoukání.', effects: [{ k: 'card', key: 'mnau' }], after: 'Ten její válečný pokřik si pamatujete všechny.' },
    ],
  },
  zednice: {
    name: 'Parta zednic', text: 'Jdou kolem s plným vozem cihel a obhlížejí vaše hradby.',
    options: [
      { label: 'Najmout je', hint: `${pay(20)} Hradby budou mít o 25 životů víc a úplně se opraví.`, cost: 20, effects: [{ k: 'wallMax', n: 25 }, { k: 'walls', n: 999 }], after: 'Ráno stály hradby o dvě řady cihel vyšší.' },
      { label: 'Pronajmout jim dvorek', hint: 'Dostaneš 10 rybek.', effects: [{ k: 'gold', n: 10 }], after: 'Přespaly, zaplatily a jely dál.' },
    ],
  },
  truhla: {
    name: 'Truhla v příkopu', text: 'Je zamčená, těžká a něco se v ní hýbe.',
    options: [
      {
        label: 'Otevřít ji', hint: 'Na 60 % je v ní 35 rybek. Jinak vyletí slizy a každá hradba přijde o 25 životů.', chance: 0.6,
        effects: [{ k: 'gold', n: 35 }], after: 'Hýbaly se v ní čerstvé rybky. Je jich plná truhla!',
        bad: { effects: [{ k: 'walls', n: -25 }], after: 'Vyletěly slizy a ohlodaly hradby, než jste je zahnaly.' },
      },
      { label: 'Prodat ji zavřenou', hint: 'Dostaneš 12 rybek.', effects: [{ k: 'gold', n: 12 }], after: 'Kupkyně si ji odvezla a radši se neptala.' },
    ],
  },
  kovarna: {
    name: 'Pojízdná kovárna', text: 'Kovářka na chvíli zastavila na náměstí a pec má ještě teplou.',
    options: [
      { label: 'Zatopit v peci', hint: `${pay(20)} Jednu kartu vylepšíš, nebo odstraníš.`, cost: 20, effects: [{ k: 'improve' }], after: 'Pec žhne. Tak co to bude?' },
      { label: 'Prodat jí staré železo', hint: 'Dostaneš 8 rybek.', effects: [{ k: 'gold', n: 8 }], after: 'Všechno se hodí, říkala a odjela.' },
    ],
  },
  slavnost: {
    name: 'Svátek tlapek', text: 'Celé město chce slavit. Jen jestli je na to vhodná chvíle.',
    options: [
      { label: 'Uspořádat slavnost', hint: `${pay(15)} Přibyde 1 obyvatelka a všechny obránkyně se vyléčí.`, cost: 15, effects: [{ k: 'citizens', n: 1 }, { k: 'heal' }], after: 'Tančilo se celou noc a jedna návštěvnice už zůstala.' },
      { label: 'Slavit doma', hint: 'Dostaneš 10 rybek.', effects: [{ k: 'gold', n: 10 }], after: 'Klidný večer u krbu neuškodil.' },
    ],
  },
};
export const EVENT_KEYS = Object.keys(EVENTS) as EventKey[];
