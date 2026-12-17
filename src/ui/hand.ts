// Karty v ruce: zobrazení, výběr a zahrání.
import { num, tr } from '../i18n.ts';
import { CARDS } from '../sim/data.ts';
import type { TargetKind } from '../sim/data.ts';
import type { Card, Target } from '../sim/game.ts';
import { app, live, scene } from './app.ts';
import { castCard, dealCards, slideCards, tossCard } from './card-fx.ts';
import { $, el, put } from './dom.ts';
import { cardFace } from './faces.ts';
import { refuse, report, toast } from './feedback.ts';

/** Kolik karta s proměnlivým účinkem dá právě teď. */
function nowText(card: Card): string {
  const now = app.game.now(card);
  if (!now) return '';
  return tr('Teď {0}', (now.gold ? '+' : '') + num(now.n));
}

const handEls = new Map<number, HTMLButtonElement>();
/** Naposledy zahraná karta a kam letí. Ostatní, které z ruky zmizí, se odkládají. */
let cast: { id: number; to: { x: number; y: number } | null } | null = null;

export function syncHand(): void {
  const box = $('hand');
  const ids = app.game.hand.map((c) => c.id);
  const old = [...handEls].filter(([id]) => !ids.includes(id));
  const fresh: HTMLElement[] = [];
  // Měřit polohy stojí čas, proto jen když se ruka mění.
  const places = new Map(old.length || ids.length > handEls.size ? [...handEls.values()].map((e) => [e, e.offsetLeft]) : []);
  old.forEach(([id, e], i) => {
    if (cast?.id === id) castCard(e, cast.to);
    else tossCard(e, i);
    handEls.delete(id);
    if (app.chosen === id) app.chosen = null;
  });
  app.game.hand.forEach((card, i) => {
    let e = handEls.get(card.id);
    if (!e) {
      e = cardFace(card.key, card.up, String(i + 1), card.alt);
      if (card.loan) e.classList.add('loan');
      if (app.game.now(card)) e.append(el('span', 'now'));
      e.addEventListener('pointerdown', (ev) => startDrag(ev, card));
      // Klávesnice: Enter na kartě. Myš řeší startDrag.
      e.addEventListener('click', (ev) => { if (ev.detail === 0) useCard(card); });
      handEls.set(card.id, e);
      fresh.push(e);
    }
    // Karta se mohla při dobrání hned vrátit, pořadí proto hlídáme u každé.
    if (box.children[i] !== e) box.insertBefore(e, box.children[i] ?? null);
    put(e.querySelector('.key')!, String(i + 1));
    put(e.querySelector('.cost')!, String(app.game.cost(card)));
    e.classList.toggle('sale', !card.loan && app.game.cost(card) < CARDS[card.key].cost);
    const now = e.querySelector<HTMLElement>('.now');
    if (now) put(now, nowText(card));
    const no = app.game.whyNot(card);
    e.classList.toggle('off', no !== null && app.game.phase === 'play');
    e.classList.toggle('sel', app.chosen === card.id);
    e.title = no && app.game.phase === 'play' ? tr(no) : '';
  });
  slideCards(places);
  dealCards(fresh);
}

/** Zahraje kartu bez cíle, nebo ji vybere a čeká na cíl. */
export function useCard(card: Card): void {
  app.picked.clear();
  app.building = null;
  if (!live()) return app.paused ? toast(tr('Hra stojí. Karty můžeš jen číst')) : undefined;
  if (app.chosen === card.id) {
    app.chosen = null;
    return;
  }
  const no = app.game.whyNot(card);
  if (no) return refuse(no);
  if (CARDS[card.key].target === 'none') {
    app.chosen = null;
    cast = { id: card.id, to: null };
    report(app.game.play(card.id));
  } else app.chosen = card.id;
}

/** Na co míří vybraná karta, nebo null. */
export function aimKind(): TargetKind | null {
  const card = app.game.hand.find((c) => c.id === app.chosen);
  return card ? CARDS[card.key].target : null;
}

export function playAt(target: Target): void {
  if (app.chosen === null) return;
  const id = app.chosen;
  const no = app.game.play(id, target);
  if (!no) cast = { id, to: scene.spot(target, app.game) };
  if (!no) app.chosen = null;
  report(no);
}

export function clearHand(): void {
  handEls.forEach((e) => e.remove());
  handEls.clear();
}

// ---------- Tažení ----------

let drag: { card: Card; x: number; y: number; moved: boolean } | null = null;

function startDrag(ev: PointerEvent, card: Card): void {
  if (ev.button !== 0) return;
  drag = { card, x: ev.clientX, y: ev.clientY, moved: false };
}

const overField = (y: number) => y < innerHeight - $('bottom').offsetHeight - 4;

export function initHand(): void {
  addEventListener('pointermove', (ev) => {
    app.hover = overField(ev.clientY) ? ev.clientX : null;
    if (!drag || drag.moved || Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 12) return;
    drag.moved = true;
    if (app.chosen !== drag.card.id && CARDS[drag.card.key].target !== 'none') useCard(drag.card);
  });

  addEventListener('pointerup', (ev) => {
    if (!drag) return;
    const { card, moved } = drag;
    drag = null;
    if (!moved) return useCard(card);
    if (!overField(ev.clientY)) {
      app.chosen = null;
      return;
    }
    if (CARDS[card.key].target === 'none') useCard(card);
    else if (app.chosen === card.id) playAt(scene.targetAt(ev.clientX, app.game, aimKind()));
  });
  addEventListener('pointercancel', () => { drag = null; });
}
