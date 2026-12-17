// Průvodce první hrou na obrazovce: bublina a zvýraznění. Kroky a texty jsou v guide-steps.ts.
import { tr } from '../i18n.ts';
import { wallX } from '../sim/game.ts';
import { app, audio, saveGame, scene } from './app.ts';
import { touch } from './device.ts';
import { $, button, el, put } from './dom.ts';
import { STEPS, accept, advance, place, tip } from './guide-steps.ts';
import type { Box, Spot, Tip } from './guide-steps.ts';
import { read, store } from './settings.ts';

const KEY = 'tlapkov.guide';

/** Kdo průvodce jednou přeskočil, tomu se sám znovu nespustí. */
export const guideWanted = (): boolean => read(KEY) === null;
/** Se smazaným postupem začíná hráč znovu, i s průvodcem. */
export const forgetGuide = (): void => store(KEY, null);

const now = (): Tip | null => (app.guide && app.started ? tip(app.guide, app.game, app) : null);

/** Čas stojí, průvodce čeká na hráče. Hrát karty přitom jde. */
export const guideHolds = (): boolean => !!now()?.hold;

/** Posune průvodce podle toho, co se ve hře stalo. */
export function stepGuide(): void {
  if (!app.guide || !app.started) return;
  const { step } = app.guide;
  if (!advance(app.guide, app.game)) app.guide = null;
  if (app.guide?.step !== step) saveGame();
}

const ring = el('div');
ring.id = 'guide-ring';
const box = el('div');
box.id = 'guide';
box.setAttribute('role', 'status');
const title = el('b');
const count = el('small', 'count');
const text = el('p');
const still = el('small', 'still-time', tr('Čas stojí'));
const ok = button(tr('Rozumím'), 'ok', () => {
  audio.click();
  if (app.guide) accept(app.guide);
  saveGame();
});
const skip = button(tr('Přeskočit průvodce'), 'skip', () => {
  audio.click();
  app.guide = null;
  store(KEY, 'skipped');
  saveGame();
});
const foot = el('div', 'foot');
foot.append(ok, skip);
box.append(title, still, count, text, foot);

export function syncGuide(): void {
  const t = app.running && !app.browsing && !app.ended ? now() : null;
  const inModal = !!t && 'modal' in t.at;
  // Výběr odměny je okno přes celou hru, bublina proto patří do něj.
  const home = inModal ? $('modal') : document.body;
  if (!t || (inModal && home.hidden)) {
    box.remove();
    ring.remove();
    return;
  }
  if (box.parentElement !== home) home.prepend(box);
  put(title, t.title);
  put(count, `${STEPS.indexOf(app.guide!.step) + 1}/${STEPS.length}`);
  // Myš vysvětlivky ukáže sama, na podržení prstu by hráč nepřišel.
  put(text, touch && app.guide!.step === 'tax' && t.button ? `${t.text} ${tr('Podrž prst na čemkoli a uvidíš, co to dělá.')}` : t.text);
  ok.hidden = !t.button;
  still.hidden = !t.hold;
  foot.hidden = inModal; // výběrem průvodce končí, není už co přeskočit

  const at = inModal ? null : boxOf(t.at);
  // Když to, na co se ukazuje, není vidět, zůstane bublina uprostřed.
  const { left, top } = place(at ?? { left: innerWidth / 2, top: innerHeight / 2, width: 0, height: 0 }, { width: box.offsetWidth, height: box.offsetHeight }, { width: innerWidth, height: innerHeight });
  box.style.left = `${Math.round(left)}px`;
  box.style.top = `${Math.round(top)}px`;
  if (!at || ('quiet' in t.at && t.at.quiet)) {
    ring.remove();
    return;
  }
  if (!ring.isConnected) document.body.append(ring);
  ring.classList.toggle('hold', t.hold);
  Object.assign(ring.style, {
    left: `${at.left - 5}px`, top: `${at.top - 5}px`, width: `${at.width + 10}px`, height: `${at.height + 10}px`,
  });
}

/** Kde to na obrazovce je. Hledá se při každém snímku, takže nezáleží na rozložení ani velikosti okna. */
function boxOf(at: Spot): Box | null {
  if ('modal' in at) return null;
  if ('el' in at) {
    const all = [...document.querySelectorAll(at.el)].map((e) => e.getBoundingClientRect()).filter((r) => r.width);
    if (!all.length) return null;
    const left = Math.min(...all.map((r) => r.left));
    const top = Math.min(...all.map((r) => r.top));
    return { left, top, width: Math.max(...all.map((r) => r.right)) - left, height: Math.max(...all.map((r) => r.bottom)) - top };
  }
  if ('card' in at) return $('hand').children[app.game.hand.findIndex((c) => c.id === at.card)]?.getBoundingClientRect() ?? null;
  if ('unit' in at) {
    const unit = app.game.units.find((u) => u.id === at.unit);
    return unit ? onField(unit.x, 70, 84) : null;
  }
  const wall = app.game.frontWall(at.wall);
  return wall ? onField(wallX(wall), 96, 118) : null;
}

/** Obdélník na bojišti nad bodem x, rozměry jsou ve světových jednotkách. */
function onField(x: number, width: number, height: number): Box {
  const scale = scene.screenX(1) - scene.screenX(0);
  const ground = scene.above(x).top + 118 * scale;
  return { left: scene.screenX(x) - (width / 2) * scale, top: ground - height * scale, width: width * scale, height: (height + 8) * scale };
}
