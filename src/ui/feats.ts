// Úspěchy na obrazovce: zpráva během boje, řádky na konci hry a přehled v menu.
import { plural, tr } from '../i18n.ts';
import { PRIZES } from '../sim/data.ts';
import { FEATS, FEAT_KEYS, newFeats } from '../sim/feats.ts';
import type { FeatKey } from '../sim/feats.ts';
import { addFeats, prizeLeft } from '../sim/progress.ts';
import { app, audio, note, save, saveGame } from './app.ts';
import { paw } from './art.ts';
import { canvas, el } from './dom.ts';
import { newPrizes, prizeRow } from './prizes.ts';

const SHOW_MS = 4500;

// Vlastní prvek, ne #toast ani #banner: ty patří hře a zpráva by se v nich ztratila.
const box = el('div');
box.id = 'feat';
box.setAttribute('role', 'status');
document.body.append(box);

const queue: HTMLElement[] = [];
let busy = false;

function icon(size: number, done: boolean): HTMLCanvasElement {
  const [cv, c] = canvas(size, size);
  paw(c, size / 2, size * 0.54, size * 0.3, done ? '#b8412f' : 'rgba(255,243,220,.28)');
  return cv;
}

/** Zprávy jdou po jedné, ať ani víc úspěchů naráz nezakryje boj. */
function next(): void {
  const item = queue.shift();
  busy = !!item;
  box.replaceChildren(...(item ? [item] : []));
  if (item) setTimeout(next, SHOW_MS);
}

/** Zapíše a ohlásí, co hráč ve hře právě splnil. Volá se po každém kroku hry. */
export function checkFeats(): void {
  if (!app.running || app.ended) return;
  const got = newFeats(app.game, app.progress.feats);
  if (!got.length) return;
  const before = app.progress;
  save(addFeats(before, got)); // hned, aby o ně hráč nepřišel zavřením okna
  app.gained = [...app.gained, ...got];
  for (const k of got) note(`feat ${k}`);
  saveGame();
  if (app.game.phase === 'won' || app.game.phase === 'lost') return; // řekne to okno na konci hry
  audio.feat();
  for (const k of got) queue.push(message(tr('Nový úspěch'), FEATS[k].name));
  const prizes = newPrizes(before, app.progress);
  if (prizes.length) queue.push(message(tr('Nová výzdoba města'), prizes.map((z) => z.name).join(', ')));
  if (!busy) next();
}

function message(small: string, text: string): HTMLElement {
  const m = el('div');
  const words = el('span');
  words.append(el('small', '', small), el('b', '', text));
  m.append(icon(36, true), words);
  return m;
}

/** Co v právě dohrané hře přibylo, do okna na konci hry. Když nic, nic. */
export function featNews(): HTMLElement[] {
  queue.length = 0;
  box.replaceChildren(); // zpráva z posledních vteřin by zakryla nadpis
  if (!app.gained.length) return [];
  const had = { ...app.progress, feats: app.progress.feats.filter((k) => !app.gained.includes(k)) };
  const list = el('div', 'feats gained');
  list.append(...app.gained.map((k) => featRow(k, true)));
  const prizes = newPrizes(had, app.progress);
  return [
    el('p', 'news', plural(app.gained.length, 'Nový úspěch:', 'Nové úspěchy:', 'Nové úspěchy:')), list,
    ...(prizes.length ? [el('p', 'news', tr('Město má novou výzdobu: {0}', prizes.map((z) => z.name).join(', ')))] : []),
  ];
}

function featRow(key: FeatKey, done: boolean): HTMLElement {
  const row = el('article', `feat${done ? ' done' : ''}`);
  const text = el('div');
  text.append(el('b', '', FEATS[key].name), el('span', '', FEATS[key].text));
  row.append(icon(38, done), text);
  return row;
}

const countText = (): string => tr('{0} z {1}', app.progress.feats.length, FEAT_KEYS.length);

/** Popisek do menu. */
export const featsBadge = (): string => (app.progress.feats.length ? countText() : '');

/** Přehled všech úspěchů a výzdoby za ně. Nejdřív ty, které chybí. */
export function featsView(): HTMLElement[] {
  const { feats } = app.progress;
  const goal = PRIZES.find((z) => z.for === 'feats' && prizeLeft(app.progress, z));
  const left = goal ? prizeLeft(app.progress, goal) : 0;
  const intro = goal
    ? tr('Splněno {0}. Ještě {1} a město ozdobí: {2}', countText(), `${left} ${plural(left, 'úspěch', 'úspěchy', 'úspěchů')}`, goal.name)
    : tr('Splněno {0}. Město už má všechnu výzdobu, kterou za ně může dostat.', countText());
  const list = el('div', 'feats');
  for (const [title, keys] of [
    [tr('Chybí'), FEAT_KEYS.filter((k) => !feats.includes(k))], [tr('Splněné'), feats],
  ] as const) {
    if (keys.length) list.append(el('h3', '', title), ...keys.map((k) => featRow(k, feats.includes(k))));
  }
  return [el('p', '', intro), prizeRow(app.progress, 'feats'), list];
}
