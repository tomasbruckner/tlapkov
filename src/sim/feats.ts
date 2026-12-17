// Úspěchy: co hráč dokázal během jedné hry. Odměnou je jen výzdoba města, viz PRIZES v data.ts.
import { tr } from '../i18n.ts';
import { CARDS, UNITS, isUnit } from './data.ts';
import type { CardKey, LeaderKey, StyleKey } from './data.ts';
import { WAVE_COUNT } from './encounters.ts';
import type { Game } from './game.ts';

export type FeatKey =
  | 'pevnost' | 'smecka' | 'kouzla' | 'poklad'
  | 'bezvezi' | 'bezbudov' | 'beztriku' | 'bezstrelkyn'
  | 'hradba' | 'nalehko' | 'neutekla' | 'rychle' | 'tezsi'
  | 'liza' | 'roza'
  | 'dvevlny' | 'zasoby' | 'mesto' | 'armada' | 'carovani';

export interface FeatDef {
  name: string;
  text: string;
  /** Je splněný? Ptá se i během hry. Co rozehraná hra ze starší verze nemůže doložit, splněné není. */
  met: (g: Game) => boolean;
}

/** Hranice v podmínkách, ať se neliší od textu. */
const STYLE_CARDS = 6;
const SMALL_DECK = 10;
const FAST_MINUTES = 8;
const SAVINGS = 200;
const FULL_TOWN = 8;
const ARMY = 30;
const TRICKS = 8;

/** Odrazil všechny vlny a k tomu platí podmínka. Rozhoduje chvíle výhry, ne co se stane potom v nekonečném režimu. */
const win = (more: (g: Game) => boolean) => (g: Game): boolean => !g.endless && g.cleared >= WAVE_COUNT && more(g);

/** Za celou hru nezahrál žádnou takovou kartu. */
const never = (cards: (key: CardKey) => boolean) => win((g) => {
  const done = g.cardsPlayed;
  return done !== null && !(Object.keys(done) as CardKey[]).some(cards);
});

const ofStyle = (style: StyleKey) => win((g) => g.styleCount(style) >= STYLE_CARDS);
const ledBy = (leader: LeaderKey) => win((g) => g.setup.leader === leader);

const GUNS: CardKey[] = ['vez', 'balista', 'katapult'];

export const FEATS: Record<FeatKey, FeatDef> = {
  // Styly balíčku
  pevnost: {
    name: tr('Kočičí hrad'), met: ofStyle('pevnost'),
    text: tr('Vyhraj s aspoň {0} kartami stylu Pevnost. Počítají se i postavené budovy.', STYLE_CARDS),
  },
  smecka: {
    name: tr('Všechny za jednu'), met: ofStyle('smecka'),
    text: tr('Vyhraj s aspoň {0} kartami stylu Smečka. Počítají se i postavené budovy.', STYLE_CARDS),
  },
  kouzla: {
    name: tr('Čáry máry'), met: ofStyle('kouzla'),
    text: tr('Vyhraj s aspoň {0} kartami stylu Kouzla. Počítají se i postavené budovy.', STYLE_CARDS),
  },
  poklad: {
    name: tr('Truhla plná rybek'), met: ofStyle('poklad'),
    text: tr('Vyhraj s aspoň {0} kartami stylu Poklad. Počítají se i postavené budovy.', STYLE_CARDS),
  },
  // Bez něčeho
  bezvezi: {
    name: tr('Věže nepotřebujeme'), met: never((k) => GUNS.includes(k)),
    text: tr('Vyhraj bez Strážní věže, Balisty a Katapultu.'),
  },
  bezbudov: {
    name: tr('Pod širým nebem'), met: never((k) => CARDS[k].type === 'stavba'),
    text: tr('Vyhraj bez jediné budovy i palisády.'),
  },
  beztriku: {
    name: tr('Bez triků'), met: win((g) => g.tricks === 0),
    text: tr('Vyhraj bez jediného triku.'),
  },
  bezstrelkyn: {
    name: tr('Tváří v tvář'), met: never((k) => isUnit(k) && !UNITS[k].front && UNITS[k].atk > 0),
    text: tr('Vyhraj bez obránkyň, které střílí zpoza hradby.'),
  },
  // Jiný průběh hry
  hradba: {
    name: tr('Hradba není všechno'), met: win((g) => g.fallenWalls > 0),
    text: tr('Vyhraj, i když ti během hry padla hradba.'),
  },
  nalehko: {
    name: tr('Nalehko'), met: win((g) => g.allCards().length <= SMALL_DECK),
    text: tr('Vyhraj a měj na konci v balíčku nejvýš {0} karet.', SMALL_DECK),
  },
  neutekla: {
    name: tr('Všechny v pořádku'), met: win((g) => g.stats.fled === 0),
    text: tr('Vyhraj tak, aby ti za celou hru neutekla ani jedna obránkyně.'),
  },
  rychle: {
    name: tr('Než vystydne oběd'), met: win((g) => g.time <= FAST_MINUTES * 60),
    text: tr('Vyhraj do {0} minut hry. Vlny můžeš volat dřív.', FAST_MINUTES),
  },
  tezsi: {
    name: tr('Vždycky tou těžší'), met: win((g) => g.tookHardPaths),
    text: tr('Vyhraj a na každém rozcestí zvol těžší cestu.'),
  },
  liza: {
    name: tr('Rozkaz zní jasně'), met: ledBy('liza'),
    text: tr('Vyhraj s Generálkou Lízou.'),
  },
  roza: {
    name: tr('Všechno podle plánu'), met: ledBy('roza'),
    text: tr('Vyhraj s Architektkou Rózou.'),
  },
  // Jdou splnit i ve hře, která skončí prohrou
  dvevlny: {
    name: tr('Dvě mouchy jednou ranou'), met: (g) => g.topRush >= 2,
    text: tr('Odraz dvě vlny najednou. Druhou zavolej dřív, než padne první.'),
  },
  zasoby: {
    name: tr('Zásoby na zimu'), met: (g) => g.gold >= SAVINGS,
    text: tr('Měj ušetřených {0} rybek.', SAVINGS),
  },
  mesto: {
    name: tr('Plné město'), met: (g) => g.buildings.length >= FULL_TOWN,
    text: tr('Měj ve městě {0} budov naráz. Místo přidají palisády.', FULL_TOWN),
  },
  armada: {
    name: tr('Kočičí armáda'), met: (g) => g.units.length >= ARMY,
    text: tr('Měj {0} obránkyň naráz.', ARMY),
  },
  carovani: {
    name: tr('Kouzelnické číslo'), met: (g) => g.waveTricks >= TRICKS,
    text: tr('Zahraj {0} triků během jedné vlny.', TRICKS),
  },
};

export const FEAT_KEYS = Object.keys(FEATS) as FeatKey[];

/** Co hráč v téhle hře právě splnil a ještě to nemá. Ve výzvě nic: má vlastní pravidla i začátek. */
export const newFeats = (g: Game, have: FeatKey[]): FeatKey[] =>
  g.setup.challenge ? [] : FEAT_KEYS.filter((k) => !have.includes(k) && FEATS[k].met(g));
