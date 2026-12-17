// Okna o hře samotné: novinky, odehrané hry a hlášení chyby.
import { CHANGELOG } from '../changelog.ts';
import { lang, plural, tr } from '../i18n.ts';
import { CHALLENGES } from '../sim/challenges.ts';
import { LEADERS } from '../sim/data.ts';
import { parseProgress } from '../sim/progress.ts';
import { BUILD, VERSION } from '../version.ts';
import { button, clock, el } from './dom.ts';
import { styleTag } from './faces.ts';
import { faults, games } from './journal.ts';
import type { Played } from './journal.ts';
import { read, settings, store } from './settings.ts';

const SEEN = 'tlapkov.seen';

/** Má hráč od minula novou verzi, o které ještě nečetl? */
export const hasNews = (): boolean => read(SEEN) !== VERSION;
export const newsRead = (): void => store(SEEN, VERSION);

export const versionText = (): string => tr('Verze {0}', VERSION);

const day = (iso: string) => new Intl.DateTimeFormat(lang, { dateStyle: 'medium' }).format(new Date(iso));
const moment = (iso: string) => new Intl.DateTimeFormat(lang, { dateStyle: 'short', timeStyle: 'short' }).format(new Date(iso));

export function newsList(): HTMLElement {
  const box = el('div', 'scroll releases');
  for (const r of CHANGELOG) {
    const list = el('ul');
    list.append(...r.items.map((t) => el('li', '', t)));
    const head = el('h3', '', r.version);
    head.append(el('small', '', day(r.date)));
    box.append(head, list);
  }
  return box;
}

function resultText(g: Played): string {
  if (g.result === 'won') return tr('Výhra');
  return g.result === 'lost' ? tr('Prohra') : tr('Nedohraná');
}

/** Výsledek a čas, kdy hra skončila. Nadpis souhrnu jedné hry. */
export const gameTitle = (g: Played): string =>
  [...(g.challenge ? [CHALLENGES[g.challenge].name] : []), resultText(g), moment(g.at)].join(', ');

export function gamesTable(open: (g: Played) => void): HTMLElement {
  const all = games();
  const done = all.filter((g) => g.result !== 'left' && !g.challenge);
  const wins = done.filter((g) => g.result === 'won').length;
  const box = el('div');
  box.append(el('p', '', done.length
    ? tr('Z posledních {0} máš {1}.',
      `${done.length} ${plural(done.length, 'dohrané hry', 'dohraných her', 'dohraných her')}`,
      `${wins} ${plural(wins, 'výhru', 'výhry', 'výher')}`)
    : tr('Zatím žádná dohraná hra')));
  const table = el('table', 'games');
  const row = (tag: string, ...cells: (string | HTMLElement)[]) => {
    const line = el('tr');
    for (const c of cells) {
      const cell = el(tag);
      cell.append(c);
      line.append(cell);
    }
    table.append(line);
    return line;
  };
  row('th', tr('Kdy'), tr('Výsledek'), tr('Vlna'), tr('Stupeň'), tr('Vůdkyně'), tr('Styl'), tr('Délka'), '');
  for (const g of all) {
    const level = el('span', '', g.challenge ? tr('výzva') : String(g.level));
    if (g.challenge) level.title = CHALLENGES[g.challenge].name;
    row('td', moment(g.at), resultText(g), String(g.wave), level, LEADERS[g.leader].name,
      g.style ? styleTag(g.style) : '–', clock(g.time), button(tr('Souhrn'), 'btn small', () => open(g))).className = g.result;
  }
  const scroll = el('div', 'scroll');
  scroll.append(table);
  box.append(scroll);
  return box;
}

/** Všechno, co je potřeba k dohledání chyby. Osobní údaje v něm nejsou. */
function reportText(state: unknown): string {
  const parts = {
    at: new Date().toISOString(), browser: navigator.userAgent, screen: `${innerWidth}×${innerHeight}@${devicePixelRatio}`,
    lang, settings, progress: parseProgress(read('tlapkov.progress')), errors: faults(), games: games().slice(0, 5), state,
  };
  return [
    `Tlapkov ${VERSION}${BUILD ? ` (${BUILD})` : ''}`,
    ...Object.entries(parts).map(([k, v]) => `${k}: ${JSON.stringify(v)}`),
  ].join('\n');
}

/** Text hlášení s tlačítkem na zkopírování. Hráč vidí přesně to, co pošle. */
export function reportBox(state: unknown): { text: HTMLTextAreaElement; copy: HTMLButtonElement } {
  const text = document.createElement('textarea');
  text.className = 'report';
  text.readOnly = true;
  text.value = reportText(state);
  text.setAttribute('aria-label', tr('Text hlášení'));
  const copy = button(tr('Zkopírovat hlášení'), 'btn main', async () => {
    try {
      await navigator.clipboard.writeText(text.value);
      copy.textContent = tr('Zkopírováno');
    } catch {
      // Prohlížeč přístup ke schránce nepovolil, text aspoň označíme.
      text.focus();
      text.select();
      copy.textContent = tr('Označeno, zkopíruj Ctrl+C');
    }
  });
  return { text, copy };
}
