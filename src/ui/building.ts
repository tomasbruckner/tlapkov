// Okénko nad postavenou budovou: co dělá a vylepšení za rybky.
import { plural, tr } from '../i18n.ts';
import { CARDS, RULES } from '../sim/data.ts';
import { app, note, scene } from './app.ts';
import { $, el } from './dom.ts';
import { report } from './feedback.ts';

let shown = '';

/** Otevře okénko budovy na místě x. Druhé kliknutí na tutéž ho zavře. */
export function pickBuilding(x: number | null): void {
  app.building = app.building === x ? null : x;
}

export function syncBuilding(): void {
  const box = $('bpanel');
  const g = app.game;
  const b = app.building === null || g.phase !== 'play' ? undefined : g.buildings.find((o) => o.x === app.building);
  if (!b) {
    app.building = null;
    box.hidden = true;
    shown = '';
    return;
  }
  const { left, top } = scene.above(b.x);
  box.style.left = `${Math.max(115, Math.min(innerWidth - 115, left))}px`;
  box.hidden = false;
  box.style.top = `${Math.max(top, box.offsetHeight + 4)}px`; // v nízkém okně by sahalo nad obrazovku
  const cost = g.upgradeCost(b);
  const key = `${b.x}|${b.level}|${g.working(b)}|${Math.ceil(b.off)}|${cost !== null && g.gold >= cost}`;
  if (key === shown) return;
  shown = key;

  const def = CARDS[b.key];
  const parts: (HTMLElement | string)[] = [
    el('b', '', def.name),
    el('span', 'lv', '★'.repeat(b.level) + '☆'.repeat(RULES.buildingTop - b.level)),
    el('small', '', def.text(g.levelValue(b.key, b.level))),
  ];
  if (b.off > 0) parts.push(el('small', 'off', tr('Zavřeno po skoku Krále, ještě {0} s', Math.ceil(b.off))));
  else if (!g.working(b)) parts.push(el('small', 'off', tr('Zavřeno, dokud hradbu neopraví')));
  if (cost === null) parts.push(el('small', '', tr('Nejvyšší stupeň')));
  else {
    parts.push(el('small', '', tr('Potom: {0}', def.text(g.levelValue(b.key, b.level + 1)))));
    const btn = el('button', '', tr('Vylepšit za {0}', `${cost} ${plural(cost, 'rybka', 'rybky', 'rybek')}`)) as HTMLButtonElement;
    btn.type = 'button';
    btn.disabled = g.gold < cost;
    btn.title = btn.disabled ? tr('Málo rybek') : '';
    btn.onclick = () => {
      const level = b.level;
      const no = g.upgrade(b.x);
      if (!no) note(`upgrade ${b.key} ${level + 1}`);
      report(no);
    };
    parts.push(btn);
  }
  box.replaceChildren(...parts);
}
