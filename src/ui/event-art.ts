// Obrázky k událostem. Počátek je dole uprostřed, místa je asi 130 × 98 jednotek.
import type { EnemyKey } from '../sim/data.ts';
import type { EventKey } from '../sim/events.ts';
import {
  ADVISOR_LOOKS, INK, UNIT_LOOKS, WOOD, WOOD_DARK, drawCat, drawSlime, earRoof, ellipse, fish, poly, put, shape, stroke,
} from './art.ts';
import type { Ctx, Look } from './art.ts';

const STRANGERS = {
  toulava: { hair: '#8d8793', eye: '#e0a92b', outfit: '#6b5a4a', trim: '#a08a6a', gear: 'none', style: 'short' },
  matka: { hair: '#b5793f', eye: '#4f9d45', outfit: '#7d8f5a', trim: '#e9d8a6', gear: 'none', style: 'bob' },
  dcera: { hair: '#e9b27a', eye: '#3f74c4', outfit: '#c97a8a', trim: '#fff0dc', gear: 'none', style: 'twins' },
  veteranka: { hair: '#d9dbe4', eye: '#3f74c4', outfit: '#6b3b45', trim: '#c3cad8', gear: 'sword', style: 'long' },
  kovarka: { hair: '#5a3b3b', eye: '#d98f1f', outfit: '#6f5b4d', trim: '#e0853b', gear: 'hammer', style: 'pony' },
  rybarka: { hair: '#4f6f8f', eye: '#4f9d45', outfit: '#2f9aa0', trim: '#fff6e6', gear: 'none', style: 'pony' },
  polykacka: { hair: '#d9733a', eye: '#4f9d45', outfit: '#e0567a', trim: '#ffd24d', gear: 'none', style: 'twins' },
  obchodnice: { hair: '#8a5a3c', eye: '#3f8f63', outfit: '#8d6bc4', trim: '#ffd24d', gear: 'none', style: 'bob' },
  lichvarka: { hair: '#2f3a4f', eye: '#c9433f', outfit: '#4c2f86', trim: '#ffc94d', gear: 'coins', style: 'long' },
  zahradnice: { hair: '#f3cf6b', eye: '#4f9d45', outfit: '#5a9a52', trim: '#fff0dc', gear: 'none', style: 'pony' },
  kote: { hair: '#cfeeda', eye: '#8550c9', outfit: '#8fd6a0', trim: '#fff6e6', gear: 'none', style: 'short' },
} satisfies Record<string, Look>;

const slime = (c: Ctx, key: EnemyKey, x: number, k: number) => put(c, x, 0, k, () => drawSlime(c, key, { t: 0.4, moving: false }));

function egg(c: Ctx, x: number, y: number, k: number, inside: () => void): void {
  put(c, x, y, k, () => {
    shape(c, '#d8f3e0', () => { c.moveTo(0, -78); c.bezierCurveTo(30, -78, 38, 0, 0, 0); c.bezierCurveTo(-38, 0, -30, -78, 0, -78); c.closePath(); }, 0);
    inside();
    stroke(c, INK, 2.8, () => { c.moveTo(0, -78); c.bezierCurveTo(30, -78, 38, 0, 0, 0); c.bezierCurveTo(-38, 0, -30, -78, 0, -78); });
    stroke(c, '#fff', 4, () => { c.moveTo(-14, -54); c.quadraticCurveTo(-19, -42, -19, -32); });
  });
}

/** Spodní půlka puklé skořápky. */
function shell(c: Ctx, x: number): void {
  shape(c, '#d8f3e0', poly(c, x - 24, -22, x - 15, -13, x - 7, -24, x + 2, -13, x + 10, -24, x + 17, -13, x + 24, -21, x + 15, 0, x - 15, 0), 2.6);
}

/** Řádek šanty v truhlíku nebo na záhonu. */
function catnip(c: Ctx, xs: number[], y: number, h: number, bloom: boolean): void {
  for (const x of xs) {
    stroke(c, '#3f8f4f', 3, () => { c.moveTo(x, y); c.lineTo(x, y - h); });
    for (const s of [-1, 1]) shape(c, '#6fc27a', ellipse(c, x + s * 6, y - h * 0.45, 6, 3.4), 1.6);
    if (bloom) for (const i of [0, 1, 2]) shape(c, '#b794e8', ellipse(c, x, y - h - i * 6, 5 - i, 4), 1.4);
    else shape(c, '#6fc27a', ellipse(c, x, y - h, 4, 5), 1.6);
  }
}

function chest(c: Ctx, x: number): void {
  shape(c, WOOD, () => c.roundRect(x - 26, -22, 52, 22, 3), 2.6);
  for (const [dx, dy, col] of [[-13, -25, '#ffd24d'], [12, -25, '#8fb7d9'], [0, -33, '#f2a25c']] as const) fish(c, x + dx, dy, 11, col);
  stroke(c, WOOD_DARK, 3, () => { c.moveTo(x - 24, -12); c.lineTo(x + 24, -12); });
}

const SCENES: Record<EventKey, (c: Ctx) => void> = {
  toulava(c) { drawCat(c, STRANGERS.toulava, { t: 0.4 }); },
  ulovek(c) {
    put(c, -24, 0, 0.9, () => drawCat(c, STRANGERS.rybarka, { t: 0.4 }));
    shape(c, WOOD, () => { c.moveTo(0, -26); c.lineTo(60, -26); c.lineTo(52, 0); c.lineTo(8, 0); c.closePath(); });
    stroke(c, WOOD_DARK, 3, () => { c.moveTo(4, -14); c.lineTo(56, -14); });
    fish(c, 16, -32, 12, '#8fb7d9');
    fish(c, 40, -33, 13, '#f2a25c');
    fish(c, 28, -46, 12, '#ffd24d');
  },
  rodina(c) {
    put(c, -24, 0, 1, () => drawCat(c, STRANGERS.matka, { t: 0.4 }));
    put(c, 18, 2, 0.66, () => drawCat(c, STRANGERS.dcera, { t: 0.4 }));
    put(c, 48, 0, 0.56, () => drawCat(c, { ...STRANGERS.dcera, hair: '#8a5a3c', outfit: '#5b8fc7', style: 'short' }, { t: 0.4 }));
  },
  studna(c) {
    for (const x of [-30, 30]) stroke(c, INK, 8, () => { c.moveTo(x, -30); c.lineTo(x, -78); });
    for (const x of [-30, 30]) stroke(c, WOOD, 4.5, () => { c.moveTo(x, -30); c.lineTo(x, -78); });
    put(c, 0, -22, 0.95, () => drawSlime(c, 'zeleny', { t: 0.4, moving: false }));
    shape(c, '#b9aec2', () => c.roundRect(-38, -32, 76, 32, 5), 2.6);
    stroke(c, '#8f839b', 2, () => { for (const [x, y] of [[-28, -21], [-6, -23], [14, -20], [-18, -10], [6, -9]]) { c.moveTo(x, y); c.lineTo(x + 13, y); } });
    earRoof(c, 46, -74, 22, '#d3573f');
  },
  veteranka(c) { drawCat(c, STRANGERS.veteranka, { t: 0.4 }); },
  zednice(c) {
    put(c, -22, 0, 0.95, () => drawCat(c, ADVISOR_LOOKS.stavitelka, { t: 0.4 }));
    for (const [x, y] of [[18, 0], [40, 0], [29, -12], [51, -12], [40, -24]]) shape(c, '#c96a4a', () => c.roundRect(x - 10, y - 12, 21, 12, 2), 2);
  },
  truhla(c) {
    c.rotate(-0.05);
    shape(c, WOOD, () => c.roundRect(-40, -34, 80, 34, 4), 2.8);
    shape(c, '#c68a4d', () => { c.moveTo(-40, -36); c.quadraticCurveTo(-38, -66, 0, -66); c.quadraticCurveTo(38, -66, 40, -36); c.closePath(); }, 2.8);
    for (const x of [-26, 26]) stroke(c, '#8f839b', 6, () => { c.moveTo(x, -2); c.lineTo(x, -58); });
    shape(c, '#ffc94d', () => c.roundRect(-9, -44, 18, 20, 4));
    shape(c, INK, ellipse(c, 0, -35, 3), 0);
    stroke(c, '#ffd24d', 4, () => { c.moveTo(-56, -50); c.lineTo(-48, -44); c.moveTo(56, -50); c.lineTo(48, -44); c.moveTo(-52, -68); c.lineTo(-44, -59); c.moveTo(52, -68); c.lineTo(44, -59); });
  },
  kovarna(c) {
    put(c, -24, 0, 0.95, () => drawCat(c, STRANGERS.kovarka, { t: 0.4 }));
    shape(c, '#6d6478', () => { c.moveTo(6, -38); c.lineTo(58, -38); c.lineTo(52, -26); c.lineTo(42, -22); c.lineTo(42, -10); c.lineTo(52, 0); c.lineTo(14, 0); c.lineTo(24, -10); c.lineTo(24, -22); c.closePath(); });
    stroke(c, '#ff9a4d', 5, () => { c.moveTo(20, -42); c.lineTo(44, -42); });
    for (const [x, y] of [[22, -54], [34, -60], [46, -53]]) shape(c, '#ffd24d', ellipse(c, x, y, 2.6), 1.2);
  },
  slavnost(c) {
    stroke(c, INK, 2, () => { c.moveTo(-66, -92); c.quadraticCurveTo(0, -72, 66, -92); });
    ['#e0567a', '#ffd24d', '#58d3c0', '#b794e8', '#f2a25c'].forEach((col, i) => {
      const x = -44 + i * 22;
      const y = -84 + (i === 2 ? 3 : i % 2 ? 1 : -2);
      shape(c, col, poly(c, x - 7, y, x + 7, y, x, y + 14), 1.6);
    });
    put(c, -24, 0, 0.8, () => drawCat(c, UNIT_LOOKS.trubacka, { t: 0.4 }));
    put(c, 28, 0, 0.8, () => drawCat(c, ADVISOR_LOOKS.kucharka, { t: 1.1 }));
  },
  hvezda(c) {
    for (const [x, y, n] of [[22, -62, 26], [34, -52, 24], [12, -70, 22]]) stroke(c, '#ffb27a', 4, () => { c.moveTo(x, y); c.lineTo(x + n, y - n); });
    shape(c, '#8a5730', ellipse(c, 0, -4, 50, 9));
    const points = Array.from({ length: 10 }, (_, i) => {
      const r = i % 2 ? 13 : 30;
      const angle = -Math.PI / 2 + 0.3 + i * Math.PI / 5;
      return [Math.cos(angle) * r, -34 + Math.sin(angle) * r];
    }).flat();
    shape(c, '#ffd24d', poly(c, ...points), 3);
    slime(c, 'skokan', -48, 0.7);
    slime(c, 'skokan', 50, 0.6);
  },
  cirkus(c) {
    shape(c, '#fff0dc', poly(c, -62, 0, -62, -40, -22, -84, 18, -40, 18, 0));
    for (const x of [-62, -35, -9]) shape(c, '#d3573f', poly(c, x, 0, x, -40, -22, -84, x + 14, -40, x + 14, 0), 1.6);
    stroke(c, INK, 2.4, () => { c.moveTo(-22, -84); c.lineTo(-22, -96); });
    shape(c, '#ffd24d', poly(c, -22, -96, -8, -91, -22, -87), 1.6);
    put(c, 16, 0, 0.82, () => drawCat(c, STRANGERS.polykacka, { t: 0.4 }));
    shape(c, '#ff9a4d', () => { c.moveTo(36, -32); c.quadraticCurveTo(48, -52, 66, -44); c.quadraticCurveTo(58, -38, 68, -30); c.quadraticCurveTo(52, -22, 36, -32); });
    shape(c, '#ffd24d', ellipse(c, 49, -35, 6, 4), 0);
  },
  chodba(c) {
    shape(c, '#b9aec2', () => { c.moveTo(-46, 0); c.lineTo(-46, -44); c.arc(0, -44, 46, Math.PI, 0); c.lineTo(46, 0); c.closePath(); }, 2.8);
    shape(c, '#2c1c30', () => { c.moveTo(-30, 0); c.lineTo(-30, -42); c.arc(0, -42, 30, Math.PI, 0); c.lineTo(30, 0); c.closePath(); });
    stroke(c, '#8f839b', 2.4, () => { for (const t of [0.5, 1.1, 1.6, 2.1, 2.7]) { c.moveTo(-Math.cos(t) * 32, -44 - Math.sin(t) * 32); c.lineTo(-Math.cos(t) * 44, -44 - Math.sin(t) * 44); } });
    for (const [x, y] of [[-11, -44], [13, -26]]) for (const s of [-6, 6]) {
      shape(c, '#ffd24d', ellipse(c, x + s, y, 4.2, 4.8), 0);
      shape(c, INK, ellipse(c, x + s, y, 1.3, 4), 0);
    }
    for (const [x, n] of [[-50, 9], [-36, 6], [44, 8], [56, 5]]) shape(c, '#8f839b', ellipse(c, x, -n * 0.6, n, n * 0.7), 2);
  },
  karavana(c) {
    put(c, 12, 0, 1, () => {
      c.rotate(0.12);
      shape(c, '#fff0dc', () => { c.moveTo(-34, -36); c.quadraticCurveTo(-36, -84, 4, -84); c.quadraticCurveTo(46, -84, 44, -36); c.closePath(); }, 2.8);
      for (const x of [-12, 20]) stroke(c, '#e0567a', 5, () => { c.moveTo(x, -38); c.quadraticCurveTo(x - 2, -66, x * 0.6 + 3, -82); });
      shape(c, WOOD, () => c.roundRect(-40, -38, 88, 18, 4), 2.6);
      for (const x of [-22, 30]) { shape(c, WOOD_DARK, ellipse(c, x, -13, 14), 2.6); shape(c, '#c99a5b', ellipse(c, x, -13, 5), 1.6); }
    });
    shape(c, '#8a5730', ellipse(c, 26, 1, 42, 8), 2);
    put(c, -42, 0, 0.78, () => drawCat(c, STRANGERS.obchodnice, { t: 0.4 }));
  },
  praporek(c) {
    slime(c, 'zeleny', -8, 1.5);
    stroke(c, INK, 6, () => { c.moveTo(28, -8); c.lineTo(36, -88); });
    stroke(c, '#c99a5b', 3.4, () => { c.moveTo(28, -8); c.lineTo(36, -88); });
    shape(c, '#ffffff', () => { c.moveTo(36, -88); c.quadraticCurveTo(48, -96, 64, -85); c.lineTo(61, -60); c.quadraticCurveTo(46, -70, 33, -62); c.closePath(); });
  },
  vejce(c) {
    egg(c, 0, -8, 1.08, () => put(c, 0, -10, 0.75, () => { c.globalAlpha = 0.45; shape(c, '#58a86a', ellipse(c, 0, -20, 17, 15), 0); c.globalAlpha = 1; }));
    shape(c, WOOD, () => { c.moveTo(-40, -24); c.quadraticCurveTo(0, -12, 40, -24); c.lineTo(30, 0); c.lineTo(-30, 0); c.closePath(); }, 2.6);
    stroke(c, WOOD_DARK, 2.4, () => { for (const x of [-24, -8, 8, 24]) { c.moveTo(x, -18); c.lineTo(x * 0.8, -3); } });
  },
  vejceKote(c) {
    for (const [x, y] of [[-50, -62], [50, -70], [-42, -28], [56, -34]]) stroke(c, '#fff3a8', 3.4, () => { c.moveTo(x - 6, y); c.lineTo(x + 6, y); c.moveTo(x, y - 6); c.lineTo(x, y + 6); });
    put(c, 0, -6, 0.86, () => drawCat(c, STRANGERS.kote, { t: 0.4 }));
    shell(c, 0);
  },
  vejceSliz(c) {
    put(c, 0, -10, 1.7, () => drawSlime(c, 'maly', { t: 0.4, moving: false }));
    shell(c, 0);
    shape(c, '#d8f3e0', poly(c, -14, -62, -8, -54, 0, -63, 7, -54, 14, -61, 9, -76, -8, -77), 2.4);
  },
  lichvarka(c) {
    put(c, -20, 0, 0.95, () => drawCat(c, STRANGERS.lichvarka, { t: 0.4 }));
    shape(c, WOOD, () => c.roundRect(6, -28, 58, 8, 3));
    for (const x of [14, 56]) stroke(c, WOOD_DARK, 5, () => { c.moveTo(x, -20); c.lineTo(x, 0); });
    for (const [x, y] of [[22, -35], [40, -35], [32, -46]]) fish(c, x, y, 10, '#ffd24d');
  },
  dluh(c) {
    slime(c, 'kysely', 14, 0.85);
    slime(c, 'kysely', 43, 0.65);
    put(c, -30, 0, 0.95, () => drawCat(c, STRANGERS.lichvarka, { t: 0.4 }));
    shape(c, '#fff3d6', () => c.roundRect(10, -92, 30, 38, 2));
    stroke(c, '#b5793f', 2.2, () => { for (const y of [-84, -76, -68]) { c.moveTo(15, y); c.lineTo(35, y); } });
  },
  sazenice(c) {
    put(c, -28, 0, 0.95, () => drawCat(c, STRANGERS.zahradnice, { t: 0.4 }));
    catnip(c, [14, 30, 46], -20, 16, false);
    shape(c, WOOD, () => { c.moveTo(0, -22); c.lineTo(60, -22); c.lineTo(54, 0); c.lineTo(6, 0); c.closePath(); });
    stroke(c, WOOD_DARK, 3, () => { c.moveTo(5, -11); c.lineTo(55, -11); });
  },
  uroda(c) {
    catnip(c, [-52, -30, 30, 52], -8, 44, true);
    put(c, 0, 0, 0.85, () => drawCat(c, STRANGERS.zahradnice, { t: 0.4 }));
    catnip(c, [-42, -20, 20, 42], -2, 22, true);
    shape(c, '#8a5730', () => c.roundRect(-64, -6, 128, 8, 4));
  },
  vyprava(c) {
    for (const [x, h] of [[-58, 52], [-50, 66], [54, 60], [62, 46]]) {
      stroke(c, '#5a7d4a', 3, () => { c.moveTo(x, 0); c.lineTo(x, -h); });
      shape(c, WOOD_DARK, ellipse(c, x, -h, 3.4, 9), 1.6);
    }
    put(c, -24, 0, 0.88, () => drawCat(c, ADVISOR_LOOKS.zvedka, { t: 0.4 }));
    put(c, 24, 0, 0.82, () => drawCat(c, ADVISOR_LOOKS.hledacka, { t: 1.1 }));
  },
  vypravaPoklad(c) {
    put(c, -34, 0, 0.9, () => drawCat(c, ADVISOR_LOOKS.zvedka, { t: 0.4 }));
    chest(c, 30);
    stroke(c, '#ffd24d', 4, () => { c.moveTo(6, -52); c.lineTo(0, -60); c.moveTo(30, -58); c.lineTo(30, -68); c.moveTo(54, -52); c.lineTo(60, -60); });
  },
  vypravaNic(c) {
    put(c, -26, 0, 0.88, () => drawCat(c, ADVISOR_LOOKS.zvedka, { t: 0.4, hurt: true }));
    put(c, 24, 0, 0.82, () => drawCat(c, ADVISOR_LOOKS.hledacka, { t: 1.1, hurt: true }));
    for (const [x, y, n] of [[-36, -66, 7], [-18, -24, 6], [16, -60, 6], [32, -20, 7], [-30, -38, 5]]) shape(c, '#7ccf6e', ellipse(c, x, y, n, n * 0.8), 1.8);
    for (const [x, n] of [[-28, 24], [26, 20]]) shape(c, '#7ccf6e', ellipse(c, x, 0, n, 5), 2);
  },
  toulavaPomoc(c) {
    put(c, -42, 0, 0.66, () => drawCat(c, UNIT_LOOKS.ulicnice, { t: 1.1 }));
    put(c, 36, 0, 0.66, () => drawCat(c, UNIT_LOOKS.zoldnerka, { t: 0.8 }));
    put(c, 0, 0, 0.98, () => drawCat(c, STRANGERS.toulava, { t: 0.4 }));
  },
  toulavaSlizy(c) {
    slime(c, 'zeleny', -42, 0.7);
    slime(c, 'zeleny', -10, 0.85);
    put(c, 34, 0, 0.95, () => drawCat(c, STRANGERS.toulava, { t: 0.2, walk: true }));
  },
};

/** Obrázek události doprostřed plochy w × h. */
export function drawEvent(c: Ctx, key: EventKey, w: number, h: number): void {
  c.save();
  c.lineJoin = c.lineCap = 'round';
  c.translate(w / 2, h - 10);
  const k = (h - 18) / 98;
  c.scale(k, k);
  SCENES[key](c);
  c.restore();
}
