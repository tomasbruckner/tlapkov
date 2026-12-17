// Vysvětlivky pro dotyk. Co myš ukáže po najetí (title), ukáže podržený prst.
// U věcí, které nejsou tlačítko, stačí klepnout. Karta se podržením zvětší.
import { el } from './dom.ts';

const HOLD_MS = 380;
const STAY_MS = 7000;
/** O kolik se prst smí pohnout, aby to pořád bylo podržení. */
const WOBBLE = 12;

const tip = el('div');
tip.id = 'tip';
tip.setAttribute('role', 'status');
tip.hidden = true;

let down: { id: number; x: number; y: number; on: Element } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let held = false;
let finger = false; // poslední dotek byl prstem, ne myší

/** Prst kartu nebo tlačítko podržel, aby si přečetl, co dělá. Zvednutí už nic nespustí. */
export const wasHeld = (): boolean => held;

/** Text bez klávesových zkratek, které telefon nemá. */
export const withoutKeys = (text: string): string => text.replace(/ \((?:[A-Z]|Esc|mezerník|Space)\)/g, '');

function hide(): void {
  tip.hidden = true;
  tip.replaceChildren();
}

/** Řádky ve tvaru „Jméno: popis“ mají jméno tučně. */
function lines(text: string): HTMLElement[] {
  return withoutKeys(text).split('\n').filter(Boolean).map((t) => {
    const p = el('p');
    const name = /^[^:.]{1,40}:(?= )/.exec(t)?.[0];
    if (name) p.append(el('b', '', name), t.slice(name.length));
    else p.textContent = t;
    return p;
  });
}

/** Kopie karty i s obrázkem, klonování plátna ho samo nepřenese. */
function copyCard(card: HTMLElement): HTMLElement {
  const copy = card.cloneNode(true) as HTMLElement;
  const from = card.querySelectorAll('canvas');
  copy.querySelectorAll('canvas').forEach((cv, i) => cv.getContext('2d')!.drawImage(from[i], 0, 0));
  copy.className = `${card.className.replace(/\b(?:new|sel|pick|off|still|drag)\b/g, '')} big`;
  copy.removeAttribute('style');
  copy.removeAttribute('title');
  copy.removeAttribute('disabled');
  copy.tabIndex = -1;
  return copy;
}

const textOf = (e: Element | null): string => e?.getAttribute('data-tip') || e?.getAttribute('title') || '';

function show(on: Element, holding: boolean): boolean {
  const card = holding ? on.closest<HTMLElement>('.card') : null;
  const what = card ?? on.closest('[data-tip], [title]:not([title=""])');
  if (!what) return false;
  if (card) {
    const words = [textOf(card), textOf(card.querySelector('.style'))].filter(Boolean).join('\n');
    const text = el('div');
    text.append(...lines(words));
    tip.replaceChildren(copyCard(card), ...(words ? [text] : []));
  } else tip.replaceChildren(...lines(textOf(what)));
  tip.classList.toggle('peek', !!card);
  tip.hidden = false;

  const at = what.getBoundingClientRect();
  const [w, h] = [tip.offsetWidth, tip.offsetHeight];
  const top = at.top - h - 8 >= 4 ? at.top - h - 8 : at.bottom + 8 + h <= innerHeight - 4 ? at.bottom + 8 : Math.max(4, at.top - h - 8);
  tip.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, at.left + at.width / 2 - w / 2))}px`;
  tip.style.top = `${top}px`;
  return true;
}

const drop = () => {
  clearTimeout(timer);
  down = null;
};

export function initExplain(): void {
  document.body.append(tip);

  addEventListener('pointerdown', (ev) => {
    finger = ev.pointerType === 'touch';
    held = false;
    hide();
    drop();
    if (!finger || !(ev.target instanceof Element)) return;
    down = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, on: ev.target };
    timer = setTimeout(() => { if (down) held = show(down.on, true); }, HOLD_MS);
  }, { capture: true });

  addEventListener('pointermove', (ev) => {
    if (!down || ev.pointerId !== down.id || Math.hypot(ev.clientX - down.x, ev.clientY - down.y) < WOBBLE) return;
    drop();
    if (held) hide(); // z podržení se stalo tažení
    held = false;
  }, { capture: true });

  const end = (ev: PointerEvent) => {
    if (!down || ev.pointerId !== down.id) return;
    drop();
    if (!held) return;
    if (tip.classList.contains('peek')) hide();
    else timer = setTimeout(hide, STAY_MS);
  };
  addEventListener('pointerup', end);
  addEventListener('pointercancel', (ev) => { end(ev); held = false; });

  addEventListener('click', (ev) => {
    if (!finger || ev.detail === 0) return; // klávesnice
    if (held) {
      held = false;
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    const on = ev.target as Element;
    if (on.closest('button, input, textarea, #stage') || !show(on, false)) return;
    clearTimeout(timer);
    timer = setTimeout(hide, STAY_MS);
  }, { capture: true });

  // Dlouhý stisk by jinak otevřel nabídku prohlížeče. V textu ke zkopírování je naopak potřeba.
  addEventListener('contextmenu', (ev) => {
    if (finger && !(ev.target as Element).closest?.('textarea')) ev.preventDefault();
  });
}
