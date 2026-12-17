// Okno přes celou hru a jeho součásti. V jednu chvíli je otevřené nejvýš jedno.
import { tr } from '../i18n.ts';
import { audio } from './app.ts';
import { $, button, el } from './dom.ts';

export function showPanel(...content: (Node | string)[]): HTMLElement {
  const panel = el('div', 'panel');
  panel.append(...content);
  const modal = $('modal');
  // Přilétá jen nově otevřené okno, ne to, které se po kliknutí překreslí.
  panel.classList.toggle('in', !!modal.hidden);
  modal.replaceChildren(panel);
  modal.hidden = false;
  return panel;
}

export function close(): void {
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
