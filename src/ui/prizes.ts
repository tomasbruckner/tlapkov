// Výzdoba města, která se nedá získat za hvězdičky: obrázky odměn a co z ní právě přibylo.
import { plural, tr } from '../i18n.ts';
import { PRIZES } from '../sim/data.ts';
import type { Prize, PrizeKey } from '../sim/data.ts';
import { hasPrize } from '../sim/progress.ts';
import type { Progress } from '../sim/progress.ts';
import { DECOR_ART, drawHall } from './art.ts';
import { canvas, el } from './dom.ts';

const W = 150;
const H = 76;

/** Výřez města pro obrázek: střed a šířka v jednotkách mapy, případně i s radnicí. */
const VIEWS: Record<PrizeKey, { x: number; y: number; w: number; hall?: boolean }> = {
  truhliky: { x: -38, y: -38, w: 92, hall: true },
  kote: { x: -42, y: -110, w: 104, hall: true },
  skrabadlo: { x: 94, y: -96, w: 400 },
  drak: { x: 455, y: -306, w: 250 },
  duha: { x: 0, y: -145, w: 620 },
  motyli: { x: 173, y: -55, w: 112 },
  stopy: { x: 15, y: 21, w: 110 },
  oblacek: { x: 318, y: -274, w: 190 },
  vlastovky: { x: -240, y: -222, w: 230 },
  mesicek: { x: 196, y: -351, w: 170 },
  maskot: { x: 42, y: -116, w: 104, hall: true },
};

/** Popisek, za kolik čeho odměna je. */
const NEEDS: Record<Prize['for'], (n: number) => string> = {
  feats: (n) => `${n} ${plural(n, 'úspěch', 'úspěchy', 'úspěchů')}`,
  challenges: (n) => `${n} ${plural(n, 'výzva', 'výzvy', 'výzev')}`,
};

function picture(key: PrizeKey): HTMLCanvasElement {
  const [cv, c] = canvas(W, H);
  const v = VIEWS[key];
  c.translate(W / 2, H / 2);
  c.scale(W / v.w, W / v.w);
  c.translate(-v.x, -v.y);
  if (v.hall) drawHall(c, 0.4, 1);
  DECOR_ART[key](c, 0);
  return cv;
}

/** Co z výzdoby hráč má teď a předtím ne. */
export const newPrizes = (before: Progress, now: Progress): Prize[] =>
  PRIZES.filter((z) => hasPrize(now, z) && !hasPrize(before, z));

/** Řada odměn jednoho druhu, od nejbližší. U chybějících je, kolik je jich potřeba. */
export function prizeRow(p: Progress, kind: Prize['for']): HTMLElement {
  const row = el('div', 'prizes');
  for (const z of PRIZES.filter((x) => x.for === kind)) {
    const has = hasPrize(p, z);
    const item = el('figure', has ? 'done' : '');
    item.append(picture(z.key), el('figcaption', '', z.name), el('small', '', has ? tr('ve městě') : NEEDS[z.for](z.need)));
    row.append(item);
  }
  return row;
}
