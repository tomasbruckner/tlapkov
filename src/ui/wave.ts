// Jak se ukazuje číslo vlny a pruh postupu. Bez stránky, ať jde ověřit testy.
import { tr } from '../i18n.ts';
import { WAVE_COUNT } from '../sim/encounters.ts';

/** Vlna, která přijde příště, nebo poslední. V nekonečném režimu žádná poslední není. */
export const waveText = (g: { wave: number; endless?: boolean }, last = WAVE_COUNT): string => (g.endless
  ? tr('Vlna {0}', g.wave + 1)
  : tr('Vlna {0} z {1}', Math.min(g.wave + 1, last), last));

/** Číslo první vlny v pruhu postupu. V nekonečném režimu se pruh po každých deseti odražených vlnách posune. */
export const firstPip = (g: { cleared: number; endless: boolean }): number =>
  (g.endless ? Math.floor(g.cleared / WAVE_COUNT) * WAVE_COUNT + 1 : 1);
