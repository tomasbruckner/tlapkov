// Jazyky. Čeština je přímo v kódu a slouží jako klíč, ostatní jazyky mají slovník ve složce i18n.
// Texty se překládají při načtení stránky, změna jazyka ji proto načte znovu.
import { EN } from './i18n/en.ts';

export interface Dict {
  /** Český text → překlad. {0}, {1}… jsou doplňované hodnoty. */
  text: Record<string, string>;
  /** Česky jednotné číslo → tvary podle pravidel daného jazyka. */
  plural: Record<string, Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }>;
  comma: string;
}

export type Lang = 'cs' | 'en';
export const LANGS: Record<Lang, string> = { cs: 'Čeština', en: 'English' };
export const DICTS: Record<Exclude<Lang, 'cs'>, Dict> = { en: EN };
export const LANG_KEY = 'tlapkov.lang';

/** Zvolený jazyk, jinak podle prohlížeče. Mimo prohlížeč (testy, měření) vždy čeština. */
function pickLang(): Lang {
  if (typeof document === 'undefined') return 'cs';
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && Object.hasOwn(LANGS, saved)) return saved as Lang;
    // Kdo hrál, než hra uměla jiné jazyky, hrál česky.
    if (localStorage.getItem('tlapkov.progress')) return 'cs';
  } catch { /* bez úložiště rozhodne prohlížeč */ }
  return navigator.languages.some((l) => /^(cs|sk)\b/i.test(l)) ? 'cs' : 'en';
}

export const lang: Lang = pickLang();

const dict = (l: Lang): Dict | undefined => (l === 'cs' ? undefined : DICTS[l]);

/** Předložky a jednotky nepatří na konec, resp. začátek řádku. */
const glue = (s: string): string =>
  s.replace(/(?<=^|[\s(])([ksvzuoai]) /gi, '$1\u00a0').replace(/(\d) (?=(?:s|%)(?![a-zá-ž]))/g, '$1\u00a0');

export function trIn(l: Lang, cs: string, ...args: (string | number)[]): string {
  const s = dict(l)?.text[cs.replaceAll('\u00a0', ' ')] ?? cs;
  const full = args.length ? s.replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)])) : s;
  return l === 'cs' ? glue(full) : full;
}

/** Přeloží text do zvoleného jazyka. */
export const tr = (cs: string, ...args: (string | number)[]): string => trIn(lang, cs, ...args);

export function pluralIn(l: Lang, n: number, one: string, few: string, many: string): string {
  const forms = dict(l)?.plural[one];
  if (forms) return forms[new Intl.PluralRules(l).select(n)] ?? forms.other;
  return !Number.isInteger(n) ? few : n === 1 ? one : n >= 2 && n <= 4 ? few : many;
}

export const plural = (n: number, one: string, few: string, many: string): string => pluralIn(lang, n, one, few, many);

/** Číslo nejvýš na jedno desetinné místo. */
export const num = (n: number): string => String(Math.round(n * 10) / 10).replace('.', dict(lang)?.comma ?? ',');
