// Okno přes celou hru a jeho součásti. V jednu chvíli je otevřené nejvýš jedno.
import { tr } from '../i18n.ts';
import { audio } from './app.ts';
import { $, button, el } from './dom.ts';

const LATER = 2450; // ms, než boss dohraje svůj konec
let waiting = 0;

const isButton = (e: Node | string) => e instanceof HTMLButtonElement && e.classList.contains('btn');

/** Tlačítka na konci okna. V telefonu zůstávají vidět, i když se obsah posouvá. */
export function foot(...buttons: (Node | string)[]): HTMLElement {
  const f = el('div', 'foot');
  f.append(...buttons);
  return f;
}

export function showPanel(...content: (Node | string)[]): HTMLElement {
  const panel = el('div', 'panel');
  let end = content.length;
  while (end && isButton(content[end - 1])) end--;
  panel.append(...content.slice(0, end), foot(...content.slice(end)));
  const modal = $('modal');
  // Přilétá jen nově otevřené okno, ne to, které se po kliknutí překreslí.
  panel.classList.toggle('in', !!modal.hidden);
  modal.replaceChildren(panel);
  modal.hidden = false;
  uncover();
  modal.scrollTop = 0; // Chrome si pamatuje posun z minulého okna
  return panel;
}

function uncover(): void {
  clearTimeout(waiting);
  $('modal').classList.remove('wait');
}

/** Otevřené okno schová, dokud boss nedohraje svůj konec. Animace okna začnou, až se ukáže, a s nimi i `then`. */
export function holdBack(then?: () => void): void {
  $('modal').classList.add('wait');
  waiting = window.setTimeout(() => {
    uncover();
    then?.();
  }, LATER);
}

/** Okno je otevřené, ale ještě není vidět. */
export const unseen = (): boolean => $('modal').classList.contains('wait');

export function close(): void {
  uncover();
  $('modal').hidden = true;
  $('modal').replaceChildren();
}

export function row(...items: Node[]): HTMLElement {
  const r = el('div', 'row');
  r.append(...items);
  return r;
}

export function pickable(e: HTMLButtonElement, onClick: () => void): HTMLButtonElement {
  e.classList.add('pick');
  e.onclick = onClick;
  return e;
}

export function esc(b: HTMLButtonElement): HTMLButtonElement {
  b.dataset.esc = '';
  return b;
}

/** Tlačítko zpátky, platí pro něj i Esc. */
export const backButton = (onClick: () => void, cls = 'btn main'): HTMLButtonElement =>
  esc(button(tr('Zpět'), cls, () => { audio.click(); onClick(); }));
