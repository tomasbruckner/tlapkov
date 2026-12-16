// Výzvy: krátké hry s vlastními pravidly. Balíček, vůdkyně, vlny i číslo hry jsou pevně dané, takže je výzva
// pokaždé stejná a nezáleží v ní na tom, co má hráč odemčené. Odměnou je jen výzdoba města, viz PRIZES v data.ts.
import { tr } from '../i18n.ts';
import { modsFor } from './data.ts';
import type { CardKey, LeaderKey, Mods } from './data.ts';
import { STAGES } from './encounters.ts';
import type { Group, Stage } from './encounters.ts';
import type { Setup } from './game.ts';

export type ChallengeKey = 'triky' | 'vlna' | 'sklo' | 'posadka' | 'uspory' | 'bossove';

export interface ChallengeDef {
  name: string;
  /** Čím se liší od obyčejné hry. */
  text: string;
  leader: LeaderKey;
  deck: CardKey[];
  waves: Stage[];
  mods: Partial<Mods>;
  /** Číslo hry, podle kterého se míchá balíček. */
  seed: number;
}

/** Vlna zleva a zprava. Jméno se ukazuje jen na rozcestí a ta ve výzvách nejsou. */
const wave = (left: Group[], right: Group[]): Stage => ({ fixed: { name: '', left, right } });
const both = (...g: Group[]): Stage => wave(g, g);
const cards = (...list: [CardKey, number][]): CardKey[] => list.flatMap(([key, n]) => Array<CardKey>(n).fill(key));

export const CHALLENGES: Record<ChallengeKey, ChallengeDef> = {
  vlna: {
    name: tr('Jedna velká voda'),
    text: tr('Přijde jediná vlna, zato obří a z obou stran. Na přípravu máš dvě minuty.'),
    leader: 'liza', seed: 1, mods: { wavePeriod: 120 },
    deck: cards(['brigada', 4], ['domek', 2], ['drapalka', 2], ['stitonoska', 1], ['lucistnice', 2], ['bomberka', 1], ['rybarna', 1], ['vez', 1], ['sul', 1]),
    waves: [both(['zeleny', 14], ['skokan', 6], ['delivy', 4], ['kysely', 4], ['velky', 1])],
  },
  triky: {
    name: tr('Samé triky'),
    text: tr('V balíčku jsou jen triky: žádné obránkyně, žádné budovy a žádná Brigáda.'),
    leader: 'micka', seed: 1, mods: { wavePeriod: 45, startGold: 20, startCitizens: 10 },
    deck: cards(['klubicko', 3], ['sul', 2], ['ohnostroj', 2], ['smetana', 1], ['oprava', 1], ['ozvena', 1], ['mesec', 1]),
    waves: [
      wave([], [['zeleny', 4]]),
      wave([['zeleny', 4]], [['skokan', 3]]),
      both(['zeleny', 3], ['delivy', 1]),
      both(['zeleny', 4], ['skokan', 2], ['kysely', 1]),
      wave([['velky', 1], ['zeleny', 2]], [['zeleny', 4], ['chuva', 1]]),
    ],
  },
  sklo: {
    name: tr('Radnice ze skla'),
    text: tr('Radnice vydrží jediný zásah a hradby jsou poloviční. Jakmile se některý sliz dostane do města, je konec.'),
    leader: 'roza', seed: 1, mods: { wavePeriod: 45, hallHp: 1, wallHp: 50 },
    deck: cards(['brigada', 3], ['domek', 1], ['drapalka', 2], ['stitonoska', 1], ['lucistnice', 2], ['palisada', 1], ['oprava', 2], ['klubicko', 1]),
    waves: [
      wave([], [['zeleny', 4]]),
      wave([['skokan', 4]], []),
      both(['zeleny', 4], ['kysely', 1]),
      wave([['zeleny', 5], ['hltoun', 1]], [['zeleny', 3], ['skokan', 4]]),
      both(['zeleny', 4], ['kysely', 2], ['delivy', 2]),
    ],
  },
  posadka: {
    name: tr('Město bez posádky'),
    text: tr('Žádné obránkyně, bránit musí budovy. Věže stavěj co nejblíž hradbě.'),
    leader: 'roza', seed: 1, mods: { wavePeriod: 45, startGold: 30 },
    deck: cards(['brigada', 3], ['vez', 2], ['balista', 1], ['katapult', 1], ['palisada', 2], ['najem', 2], ['salva', 2], ['oprava', 1], ['trziste', 1]),
    waves: [
      wave([], [['zeleny', 3]]),
      wave([['zeleny', 4]], [['zeleny', 2]]),
      wave([['zeleny', 4], ['kysely', 1]], [['zeleny', 3], ['skokan', 2]]),
      both(['zeleny', 4], ['delivy', 2]),
      wave([['velky', 1], ['zeleny', 3]], [['zeleny', 6], ['kysely', 2]]),
    ],
  },
  uspory: {
    name: tr('Poslední úspory'),
    text: tr('Daně nechodí a Brigáda v balíčku není. Rybky přidá jen dřív zavolaná vlna.'),
    leader: 'liza', seed: 1, mods: { wavePeriod: 60, startGold: 150, startCitizens: 12, taxes: false },
    deck: cards(['drapalka', 2], ['lucistnice', 2], ['stitonoska', 1], ['ulicnice', 2], ['sermirka', 1], ['mnau', 1], ['klubicko', 1], ['svacinka', 1]),
    waves: [
      wave([], [['zeleny', 5]]),
      wave([['zeleny', 5]], []),
      wave([['zeleny', 3]], [['zeleny', 4], ['delivy', 1]]),
      both(['zeleny', 4], ['kysely', 1]),
      wave([['zeleny', 5], ['skokan', 2]], [['velky', 1], ['zeleny', 3]]),
    ],
  },
  bossove: {
    name: tr('Tři na jednoho'),
    text: tr('Tři vlny a v každé jiný boss: Král Sliz, Kyselá královna a nakonec Slizí dvojčata.'),
    leader: 'micka', seed: 2, mods: { wavePeriod: 50 },
    deck: cards(['brigada', 3], ['domek', 1], ['drapalka', 2], ['stitonoska', 1], ['lucistnice', 2], ['vez', 1], ['mnau', 1], ['oprava', 1]),
    waves: [
      wave([], [['kral', 1], ['zeleny', 4]]),
      wave([['kralovna', 1], ['zeleny', 5]], [['zeleny', 4], ['skokan', 4]]),
      both(['dvojce', 1], ['zeleny', 5], ['kysely', 2]),
    ],
  },
};

export const CHALLENGE_KEYS = Object.keys(CHALLENGES) as ChallengeKey[];

export const challengeSetup = (key: ChallengeKey): Setup =>
  ({ level: 1, leader: CHALLENGES[key].leader, unlocked: [], challenge: key });

export const stagesOf = (s: Setup): Stage[] => (s.challenge ? CHALLENGES[s.challenge].waves : STAGES);
export const modsOf = (s: Setup): Mods => ({ ...modsFor(s.level), ...(s.challenge && CHALLENGES[s.challenge].mods) });
