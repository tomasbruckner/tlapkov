// Pohyb karet: dobrání, zahrání, odložení, cesta do balíčku a vylepšení. Karta, která už není ve hře, doletí jako duch.
import { $, el } from './dom.ts';
import { calm } from './motion.ts';

interface Point { x: number; y: number }

const quiet = () => calm() || document.hidden;
const middle = (r: DOMRect): Point => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

/** Vrstva nad oknem, na kterou se nedá klikat ani se do ní dostat klávesnicí. */
function layer(): HTMLElement {
  let box = $('ghosts');
  if (!box) {
    box = el('div');
    box.id = 'ghosts';
    box.inert = true;
    document.body.append(box);
  }
  return box;
}

/** Vytrhne kartu ze stránky a nechá ji viset přesně tam, kde byla. */
function lift(e: HTMLElement): Point | null {
  const r = e.getBoundingClientRect();
  // V telefonu jsou karty v okně a v ruce různě velké, duch má zůstat takový, jaký byl.
  const look = getComputedStyle(e);
  const size = ['--card-w', '--card-h', '--art'].map((v) => `${v}:${look.getPropertyValue(v)};`).join('');
  e.remove();
  if (quiet() || !r.width) return null;
  e.className = e.className.replace(/\b(new|sel|off|pick|drag)\b/g, '');
  e.style.cssText = `${size}left:${r.left}px;top:${r.top}px;width:${r.width}px`;
  layer().append(e);
  return middle(r);
}

function fly(e: HTMLElement, frames: Keyframe[], duration: number, delay = 0, easing = 'ease-in'): Promise<unknown> {
  const run = e.animate(frames, { duration, delay, easing, fill: 'both' });
  return run.finished.then(() => e.remove(), () => e.remove());
}

const away = (from: Point, to: Point) => `${to.x - from.x}px ${to.y - from.y}px`;

// ---------- Ruka ----------

/** Nové karty přiletí od tlačítka Nová ruka, postupně jedna za druhou. */
export function dealCards(cards: HTMLElement[]): void {
  if (!cards.length || quiet()) return;
  const from = middle($('draw').getBoundingClientRect());
  const spots = cards.map((e) => middle(e.getBoundingClientRect())); // nejdřív všechno změřit, pak teprve hýbat
  cards.forEach((e, i) => e.animate([
    { translate: away(spots[i], from), scale: '.35', rotate: '28deg', opacity: 0 },
    { opacity: 1, offset: 0.35 },
    { translate: '0 0', scale: '1', rotate: '0deg' },
  ], { duration: 300, delay: i * 45, easing: 'cubic-bezier(.2,.8,.3,1.1)', fill: 'backwards' }));
}

/** Ostatní karty se po zahrání nebo dobrání přisunou. places = kde stály předtím. */
export function slideCards(places: Map<HTMLElement, number>): void {
  if (quiet()) return;
  const moves = [...places].filter(([e]) => e.isConnected).map(([e, left]) => [e, left - e.offsetLeft] as const);
  for (const [e, dx] of moves) if (Math.abs(dx) > 2) e.animate([{ translate: `${dx}px 0` }, { translate: '0 0' }], { duration: 170, easing: 'ease-out' });
}

/** Zahraná karta: letí na místo, kam ji hráč poslal, a tam zmizí. Bez cíle se rozplyne nad rukou. */
export function castCard(e: HTMLElement, to: Point | null): void {
  const from = lift(e);
  if (!from) return;
  const end = to ?? { x: from.x, y: from.y - 190 };
  void fly(e, [
    { translate: '0 0', scale: '1', filter: 'brightness(1)' },
    { translate: to ? '0 -40px' : '0 -70px', scale: '1.08', filter: 'brightness(1.5)', opacity: 1, offset: 0.35 },
    { translate: away(from, end), scale: to ? '.18' : '1.25', filter: 'brightness(2)', opacity: to ? 0.2 : 0 },
  ], to ? 330 : 380);
}

/** Odložená ruka odletí k tlačítku Nová ruka. */
export function tossCard(e: HTMLElement, i: number): void {
  const from = lift(e);
  if (from) void fly(e, [{ translate: '0 0', scale: '1', opacity: 1 }, { translate: away(from, middle($('draw').getBoundingClientRect())), scale: '.3', rotate: '40deg', opacity: 0 }], 220, i * 22);
}

// ---------- Okna mezi vlnami ----------

const toDeck = (from: Point): Keyframe => ({ translate: away(from, middle($('deck').getBoundingClientRect())), scale: '.14', opacity: 0.3 });

function bumpDeck(): void {
  $('deck').animate([{ scale: 1 }, { scale: 1.16 }, { scale: 1 }], 220);
}

/** Vybraná nebo koupená karta letí do balíčku. */
export function keepCard(e: HTMLElement): void {
  const from = lift(e);
  if (from) void fly(e, [{ translate: '0 0', scale: '1' }, { translate: '0 -18px', scale: '1.1', offset: 0.3 }, toDeck(from)], 460).then(bumpDeck);
}

/** Karta se otočí na vylepšenou (better), zableskne se a letí do balíčku. */
export function upgradeCard(e: HTMLElement, better: HTMLElement): void {
  const from = lift(e);
  if (!from) return;
  better.style.cssText = e.style.cssText;
  const flip = 'perspective(700px)';
  void fly(e, [{ transform: `${flip} rotateY(0) scale(1)` }, { transform: `${flip} rotateY(90deg) scale(1.15)` }], 170).then(() => {
    const burst = el('i', 'burst');
    burst.style.cssText = `left:${from.x}px;top:${from.y}px`;
    layer().append(burst, better);
    void fly(burst, [{ scale: '.2', opacity: 1, rotate: '0deg' }, { scale: '1.25', opacity: 0, rotate: '50deg' }], 620, 0, 'ease-out');
    void fly(better, [
      { transform: `${flip} rotateY(-90deg) scale(1.15)`, filter: 'brightness(2.2)' },
      { transform: `${flip} rotateY(0) scale(1.2)`, filter: 'brightness(1)', offset: 0.22 },
      { transform: `${flip} rotateY(0) scale(1.2)`, translate: '0 0', scale: '1', opacity: 1, offset: 0.68 },
      { transform: `${flip} rotateY(0) scale(1.2)`, ...toDeck(from) },
    ], 900, 0, 'ease-in-out').then(bumpDeck);
  });
}

/** Odstraněná karta se zkroutí a spadne. */
export function dropCard(e: HTMLElement): void {
  if (lift(e)) void fly(e, [{ translate: '0 0', rotate: '0deg', opacity: 1, filter: 'grayscale(0)' }, { translate: '30px 240px', rotate: '34deg', scale: '.7', opacity: 0, filter: 'grayscale(1)' }], 420);
}
