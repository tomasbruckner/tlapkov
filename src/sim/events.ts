// Události mezi vlnami a jejich pokračování.
import { plural, tr } from '../i18n.ts';
import type { CardKey, EnemyKey, UnitKey } from './data.ts';

export type Effect =
  | { k: 'gold'; n: number }
  | { k: 'citizens'; n: number }
  | { k: 'card'; key: CardKey; up?: boolean }
  | { k: 'upgrade'; units?: boolean } // náhodná karta, případně jen obránkyně
  | { k: 'walls'; n: number } // oprava, záporné číslo je poškození
  | { k: 'wallMax'; n: number }
  | { k: 'unit'; key: UnitKey }
  | { k: 'hall'; n: number } // oprava radnice, záporné číslo je poškození
  | { k: 'slimes'; n: number; key?: EnemyKey } // slizy navíc na každé straně příští vlny, bez druhu zelené
  | { k: 'improve' }
  | { k: 'shop' }
  | { k: 'heal' }
  | { k: 'later'; key: EventKey }; // tahle událost přijde místo příští vylosované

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

/** Druhá volba je vždycky zdarma, ať má hráč bez rybek z čeho vybírat. */
export interface EventDef { name: string; text: string; options: [EventOption, EventOption] }

export type EventKey =
  | 'toulava' | 'ulovek' | 'rodina' | 'studna' | 'veteranka' | 'zednice' | 'truhla' | 'kovarna' | 'slavnost'
  | 'hvezda' | 'cirkus' | 'chodba' | 'karavana' | 'praporek'
  | 'vejce' | 'lichvarka' | 'sazenice' | 'vyprava'
  // Pokračování. Nelosují se, přijdou jen po volbě s účinkem later.
  | 'toulavaPomoc' | 'toulavaSlizy' | 'vejceKote' | 'vejceSliz' | 'dluh' | 'uroda' | 'vypravaPoklad' | 'vypravaNic';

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
      {
        label: tr('Poslat ji dál'), hint: tr('Na 60 % se vrátí s pomocí, jinak se slizy v patách.'), chance: 0.6,
        effects: [{ k: 'later', key: 'toulavaPomoc' }], after: tr('Pokrčila rameny a odešla do tmy.'),
        bad: { effects: [{ k: 'later', key: 'toulavaSlizy' }], after: tr('Pokrčila rameny a odešla do tmy.') },
      },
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
      { label: tr('Ubytovat je'), hint: `${pay(30)} ${tr('Přibudou 2 obyvatelky.')}`, cost: 30, effects: [{ k: 'citizens', n: 2 }], after: tr('Večer už jejich koťata honila ocásky po náměstí.') },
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
      { label: tr('Uspořádat slavnost'), hint: `${pay(15)} ${tr('Přibude 1 obyvatelka a všechny obránkyně se vyléčí.')}`, cost: 15, effects: [{ k: 'citizens', n: 1 }, { k: 'heal' }], after: tr('Tančilo se celou noc a jedna návštěvnice už zůstala.') },
      { label: tr('Slavit doma'), hint: tr('Dostaneš 10 rybek.'), effects: [{ k: 'gold', n: 10 }], after: tr('Klidný večer u krbu neuškodil.') },
    ],
  },
  hvezda: {
    name: tr('Padající hvězda'), text: tr('Spadla hned za hradby, ještě žhne a kolem se už stahují slizy.'),
    options: [
      {
        label: tr('Vykopat ji'), hint: tr('Na 50 % vylepší 2 náhodné karty. Jinak v příští vlně přijdou na každé straně 2 skokani navíc.'), chance: 0.5,
        effects: [{ k: 'upgrade' }, { k: 'upgrade' }], after: tr('Kovářka z ní ukula dva poklady a plakala štěstím.'),
        bad: { effects: [{ k: 'slimes', n: 2, key: 'skokan' }], after: tr('Slizy byly rychlejší a po kouscích hvězdy jsou nějak čilé.') },
      },
      { label: tr('Něco si přát'), hint: tr('Radnice se opraví o 20 životů.'), effects: [{ k: 'hall', n: 20 }], after: tr('Ráno bylo na radnici o pár prasklin méně.') },
    ],
  },
  cirkus: {
    name: tr('Potulný cirkus'), text: tr('Akrobatky, žonglérky a jedna kočka, která polyká oheň.'),
    options: [
      { label: tr('Přemluvit polykačku ohně'), hint: `${pay(25)} ${tr('Přidá se jako Bombardérka.')}`, cost: 25, effects: [{ k: 'unit', key: 'bomberka' }], after: tr('Oheň teď radši háže. Po slizech.') },
      { label: tr('Vybírat vstupné'), hint: tr('Dostaneš 12 rybek.'), effects: [{ k: 'gold', n: 12 }], after: tr('Tleskalo se i na hradbách.') },
    ],
  },
  chodba: {
    name: tr('Zapomenutá chodba'), text: tr('Pod radnicí se propadla dlažba a z chodby je slyšet šramot.'),
    options: [
      {
        label: tr('Prozkoumat ji'), hint: tr('Na 60 % tam najdeš 2 nové obyvatelky. Jinak se strop propadne a radnice přijde o 15 životů.'), chance: 0.6,
        effects: [{ k: 'citizens', n: 2 }], after: tr('Schovávaly se tam dvě kočky od minulého útoku.'),
        bad: { effects: [{ k: 'hall', n: -15 }], after: tr('Byl to jen potkan. Pak spadl strop.') },
      },
      { label: tr('Zazdít ji'), hint: tr('Zbylé cihly přidají hradbám 10 životů.'), effects: [{ k: 'wallMax', n: 10 }, { k: 'walls', n: 10 }], after: tr('Zeď drží a šramot přestal.') },
    ],
  },
  karavana: {
    name: tr('Zapadlý vůz'), text: tr('Obchodnice sjela z cesty a vůz se zbožím uvízl v blátě.'),
    options: [
      { label: tr('Vytáhnout vůz'), hint: tr('Obchodnice ti hned nabídne 3 karty na prodej.'), effects: [{ k: 'shop' }], after: tr('Vůz je venku a obchodnice ví, co se sluší.') },
      { label: tr('Půjčit jí lopatu'), hint: tr('Dostaneš 12 rybek.'), effects: [{ k: 'gold', n: 12 }], after: tr('Lopatu vrátila i s rybkami.') },
    ],
  },
  praporek: {
    name: tr('Sliz s bílým praporkem'), text: tr('Stojí před bránou, mává a snaží se něco říct.'),
    options: [
      {
        label: tr('Vyslechnout ho'), hint: tr('Na 60 % prozradí slabiny slizů a vylepší náhodnou kartu obránkyně. Jinak je to past a každá hradba přijde o 20 životů.'), chance: 0.6,
        effects: [{ k: 'upgrade', units: true }], after: tr('Všechno předvedl sám na sobě. Statečný sliz.'),
        bad: { effects: [{ k: 'walls', n: -20 }], after: tr('Zatímco mluvil, ostatní ohlodávali hradby.') },
      },
      { label: tr('Vzít mu praporek'), hint: tr('Do balíčku dostaneš Povolávací rozkaz.'), effects: [{ k: 'card', key: 'rozkaz' }], after: tr('Látka je pevná a místa na písmo dost.') },
    ],
  },

  // ---------- S pokračováním ----------

  vejce: {
    name: tr('Průhledné vejce'), text: tr('Leželo na poli, je teplé a něco se v něm převaluje.'),
    options: [
      {
        label: tr('Zahřívat ho u pece'), hint: tr('Na 65 % se vylíhne kotě, jinak malý sliz.'), chance: 0.65,
        effects: [{ k: 'later', key: 'vejceKote' }], after: tr('Leží v košíku u pece a občas škytne.'),
        bad: { effects: [{ k: 'later', key: 'vejceSliz' }], after: tr('Leží v košíku u pece a občas škytne.') },
      },
      { label: tr('Prodat ho kuchařce'), hint: tr('Dostaneš 12 rybek.'), effects: [{ k: 'gold', n: 12 }], after: tr('Omelety se najedla celá ulice.') },
    ],
  },
  vejceKote: {
    name: tr('Kotě z vejce'), text: tr('Vejce puklo a vylezlo z něj kotě, které trochu svítí.'),
    options: [
      { label: tr('Dát ho do učení'), hint: `${pay(10)} ${tr('Přidá se jako Čarodějka.')}`, cost: 10, effects: [{ k: 'unit', key: 'carodejka' }], after: tr('Vyrostlo přes noc a hůlku drží za správný konec.') },
      { label: tr('Nechat ho ve městě'), hint: tr('Přibude 1 obyvatelka.'), effects: [{ k: 'citizens', n: 1 }], after: tr('Ještě týden po něm zůstávaly svítící tlapky.') },
    ],
  },
  vejceSliz: {
    name: tr('Sliz z vejce'), text: tr('Vejce puklo. Vyskočil z něj malý sliz a kouká na vás jako na mámu.'),
    options: [
      { label: tr('Vykrmit ho'), hint: `${pay(10)} ${tr('Zbude po něm kaluž, která vylepší náhodnou kartu.')}`, cost: 10, effects: [{ k: 'upgrade' }], after: tr('Vyrostl, odhopkal a nechal po sobě svítící kaluž.') },
      { label: tr('Vyhnat ho'), hint: tr('Cestou ohlodá hradby, každá přijde o 15 životů.'), effects: [{ k: 'walls', n: -15 }], after: tr('Loučil se dlouho a s plnou pusou.') },
    ],
  },
  lichvarka: {
    name: tr('Lichvářka'), text: tr('Rozložila stolek u brány. Rybky půjčí každému a na vrácení prý nespěchá.'),
    options: [
      { label: tr('Půjčit si'), hint: tr('Dostaneš 30 rybek. Buď jich pak vrátíš 40, nebo na tebe pošle kyselé slizy.'), effects: [{ k: 'gold', n: 30 }, { k: 'later', key: 'dluh' }], after: tr('Stačil otisk tlapky a měšec je tvůj.') },
      { label: tr('Nechat si poradit'), hint: tr('Do balíčku dostaneš Výběr daní.'), effects: [{ k: 'card', key: 'dane' }], after: tr('Rybky má prý ten, kdo je vybírá.') },
    ],
  },
  dluh: {
    name: tr('Splatnost'), text: tr('Lichvářka je zpátky a za ní stojí kyselé slizy s účtenkou.'),
    options: [
      { label: tr('Splatit dluh'), hint: `${pay(40)} ${tr('Tím to končí.')}`, cost: 40, effects: [], after: tr('Rybky přepočítala dvakrát a popřála hezký den.') },
      { label: tr('Zapřít se'), hint: tr('V příští vlně přijdou na každé straně 2 kyselé slizy navíc.'), effects: [{ k: 'slimes', n: 2, key: 'kysely' }], after: tr('Na dveřích radnice visí vzkaz: Však my se potkáme.') },
    ],
  },
  sazenice: {
    name: tr('Sazenice šanty'), text: tr('Kupkyni zbyl poslední truhlík a nechce ho vézt domů.'),
    options: [
      { label: tr('Zasadit je'), hint: `${pay(10)} ${tr('Až vyrostou, vybereš si 2 obyvatelky, nebo 35 rybek.')}`, cost: 10, effects: [{ k: 'later', key: 'uroda' }], after: tr('Zahradnice k nim postavila hlídku. Proti kočkám.') },
      { label: tr('Usušit je'), hint: tr('Do balíčku dostaneš vylepšenou Šantu.'), effects: [{ k: 'card', key: 'santa', up: true }], after: tr('Voní celá radnice a nikdo v ní nepracuje.') },
    ],
  },
  uroda: {
    name: tr('Šanta kvete'), text: tr('Záhon je plný a voní daleko za hradby.'),
    options: [
      { label: tr('Pozvat celý kraj'), hint: tr('Přibudou 2 obyvatelky.'), effects: [{ k: 'citizens', n: 2 }], after: tr('Dvě návštěvnice usnuly v záhonu a už neodešly.') },
      { label: tr('Prodat úrodu'), hint: tr('Dostaneš 35 rybek.'), effects: [{ k: 'gold', n: 35 }], after: tr('Kupkyně lituje, že ti ten truhlík nechala.') },
    ],
  },
  vyprava: {
    name: tr('Výprava do bažin'), text: tr('Dvě průzkumnice chtějí najít slizí hnízdo. Chybí jim jen zásoby.'),
    options: [
      {
        label: tr('Vybavit je'), hint: `${pay(15)} ${tr('Na 70 % se vrátí s pokladem, jinak s prázdnou.')}`, cost: 15, chance: 0.7,
        effects: [{ k: 'later', key: 'vypravaPoklad' }], after: tr('Zamávaly a zmizely v mlze.'),
        bad: { effects: [{ k: 'later', key: 'vypravaNic' }], after: tr('Zamávaly a zmizely v mlze.') },
      },
      { label: tr('Nechat je doma'), hint: tr('Z dlouhé chvíle opraví hradby o 30 životů.'), effects: [{ k: 'walls', n: 30 }], after: tr('Remcaly, ale zedničinu umí dobře.') },
    ],
  },
  vypravaPoklad: {
    name: tr('Poklad z bažin'), text: tr('Průzkumnice se vrátily a táhnou truhlu ze slizího hnízda.'),
    options: [
      { label: tr('Vzít si rybky'), hint: tr('Dostaneš 45 rybek.'), effects: [{ k: 'gold', n: 45 }], after: tr('Slizy je sbíraly celé roky.') },
      { label: tr('Vzít si nářadí'), hint: tr('Dostaneš 20 rybek a jednu kartu vylepšíš, nebo odstraníš.'), effects: [{ k: 'gold', n: 20 }, { k: 'improve' }], after: tr('Kleště, kladivo a na dně ještě pár rybek.') },
    ],
  },
  vypravaNic: {
    name: tr('Výprava s prázdnou'), text: tr('Průzkumnice jsou zpátky, celé od slizu. Hnízdo nenašly.'),
    options: [
      { label: tr('Dát jim novou práci'), hint: `${pay(10)} ${tr('Jedna se přidá jako Lučištnice.')}`, cost: 10, effects: [{ k: 'unit', key: 'lucistnice' }], after: tr('Na hradbě je aspoň sucho.') },
      { label: tr('Poslat je do vany'), hint: tr('Dostaneš 8 rybek.'), effects: [{ k: 'gold', n: 8 }], after: tr('Z bot jim vypadlo osm rybek. Aspoň něco.') },
    ],
  },
  toulavaPomoc: {
    name: tr('Cizinka se vrátila'), text: tr('Toulavá kočka, kterou jste poslaly dál, stojí zase u brány. Tentokrát s celou smečkou.'),
    options: [
      { label: tr('Pozvat ji na hradby'), hint: tr('Přidá se jako Drápalka.'), effects: [{ k: 'unit', key: 'drapalka' }], after: tr('Slizy prý zná lépe než kdokoli ve městě.') },
      { label: tr('Poslat smečku na lov'), hint: tr('Dostaneš 20 rybek.'), effects: [{ k: 'gold', n: 20 }], after: tr('Do rána nalovily plný koš a zase zmizely.') },
    ],
  },
  toulavaSlizy: {
    name: tr('Slizy v patách'), text: tr('Toulavá kočka přiběhla zpátky a za ní se valí houf slizů.'),
    options: [
      { label: tr('Odlákat je rybkami'), hint: `${pay(15)} ${tr('Slizy odejdou.')}`, cost: 15, effects: [], after: tr('Slizy se rozběhly za rybkami a na město zapomněly.') },
      { label: tr('Zavřít bránu'), hint: tr('V příští vlně přijdou na každé straně 2 zelené slizy navíc.'), effects: [{ k: 'slimes', n: 2 }], after: tr('Kočka proklouzla dovnitř, slizy čekají venku.') },
    ],
  },
};
export const EVENT_KEYS = Object.keys(EVENTS) as EventKey[];

/** Události, kterými může volba pokračovat, ať dopadne jakkoli. */
export const sequels = (o: EventOption): EventKey[] =>
  [...o.effects, ...(o.bad?.effects ?? [])].flatMap((e) => (e.k === 'later' ? [e.key] : []));

/** Má událost pokračování? */
export const hasSequel = (key: EventKey): boolean => EVENTS[key].options.some((o) => sequels(o).length);

/** Události, které se losují. Pokračování mezi nimi nejsou. */
export const DRAWN_EVENTS = EVENT_KEYS.filter((k) => !EVENT_KEYS.some((p) => EVENTS[p].options.some((o) => sequels(o).includes(k))));
