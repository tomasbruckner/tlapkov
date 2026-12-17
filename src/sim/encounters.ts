// Vlny a cesty. Spolu s data.ts a events.ts jediné místo, kde se mění vyvážení.
import { tr } from '../i18n.ts';
import type { BossKey, EnemyKey, Side } from './data.ts';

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
