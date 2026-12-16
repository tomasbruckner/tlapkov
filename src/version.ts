// Hodnoty doplní Vite při sestavení, viz vite.config.ts. Mimo prohlížeč (testy, měření) chybí.
declare const __VERSION__: string;
declare const __BUILD__: string;

/** Číslo verze z package.json. */
export const VERSION = typeof __VERSION__ === 'undefined' ? '0.0.0' : __VERSION__;
/** Commit, ze kterého je hra sestavená, nebo „dev“. */
export const BUILD = typeof __BUILD__ === 'undefined' ? '' : __BUILD__;
