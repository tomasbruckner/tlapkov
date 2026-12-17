// Jak která obránkyně útočí: pohyb těla a stopa po ráně. Počátek je u nohou, dívá se doprava.
import type { UnitKey } from '../sim/data.ts';
import { INK, UNIT_LOOKS, drawCat, fish, heart, paw, star } from './art.ts';
import type { Pose } from './art.ts';

type Ctx = CanvasRenderingContext2D;

/** Jak dlouho útok trvá v sekundách hry. Nejrychlejší obránkyně útočí asi po půl sekundě. */
export const STRIKE = 0.42;

/** Síla rozmachu v čase p (0 až 1): rychle ven, pomalu zpátky. */
export function force(p: number): number {
  if (p <= 0 || p >= 1) return 0;
  if (p < 0.22) return 1 - Math.pow(1 - p / 0.22, 2);
  const q = (p - 0.22) / 0.78;
  return 1 - q * q * (3 - 2 * q);
}

interface Attack {
  /** Posune tělo. k je síla rozmachu. */
  body: (c: Ctx, k: number, p: number) => void;
  /** Stopa po ráně, kreslí se až přes slizy. */
  trail: (c: Ctx, p: number, k: number) => void;
}

const line = (c: Ctx, color: string, width: number, path: () => void): void => {
  c.beginPath();
  path();
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
};
const blob = (c: Ctx, color: string, x: number, y: number, rx: number, ry = rx): void => {
  c.beginPath();
  c.ellipse(x, y, rx, ry, 0, 0, 7);
  c.fillStyle = color;
  c.fill();
};

/** Srpek od úhlu a do úhlu b, uprostřed nejširší. */
function crescent(c: Ctx, color: string, x: number, y: number, r: number, a: number, b: number, width: number): void {
  c.beginPath();
  c.arc(x, y, r, a, b, b < a);
  const m = (a + b) / 2;
  c.quadraticCurveTo(x + Math.cos(m) * (r - width) * 1.12, y + Math.sin(m) * (r - width) * 1.12, x + Math.cos(a) * r, y + Math.sin(a) * r);
  c.fillStyle = color;
  c.fill();
}

const fillStar = (c: Ctx, color: string, x: number, y: number, r: number): void => {
  star(c, x, y, r);
  c.fillStyle = color;
  c.fill();
  c.lineWidth = 1.6;
  c.strokeStyle = INK;
  c.stroke();
};

export const ATTACKS: Record<UnitKey, Attack> = {
  // Skočí po slizu a škrábne oběma tlapkami.
  drapalka: {
    body: (c, k, p) => { c.translate(17 * k, -15 * Math.sin(p * Math.PI)); c.rotate(0.16 * k); },
    trail: (c, p) => {
      for (const [from, flip] of [[0, 1], [0.28, -1]]) {
        const q = (p - from) / 0.5;
        if (q <= 0 || q >= 1) continue;
        c.globalAlpha = 1 - q;
        for (const i of [-1, 0, 1]) {
          const x = 46 + i * 9;
          line(c, i ? '#fff6e0' : '#ffd27a', 4.5 * (1 - q) + 1, () => {
            c.moveTo(x - 9, -34 - 19 * flip);
            c.quadraticCurveTo(x + 8, -34, x - 5 + 14 * q, -34 + 21 * flip);
          });
        }
      }
    },
  },
  // Pustí tětivu a trhne to s ní dozadu.
  lucistnice: {
    body: (c, k) => { c.translate(-7 * k, 0); c.rotate(-0.09 * k); },
    trail: (c, p) => {
      c.globalAlpha = 0.9 * (1 - p);
      for (const i of [-1, 0, 1]) line(c, '#fff6e0', 2.4, () => { c.moveTo(32 + p * 34, -30 + i * 8); c.lineTo(48 + p * 52 - Math.abs(i) * 9, -30 + i * 10); });
      line(c, '#e9d8a6', 1.6, () => { c.moveTo(13, -48); c.quadraticCurveTo(13 + Math.sin(p * 40) * 9 * (1 - p), -28, 13, -8); });
    },
  },
  // Strčí štítem, až se vzduch zavlní.
  stitonoska: {
    body: (c, k) => { c.translate(20 * k, 0); c.scale(1 + 0.07 * k, 1 - 0.05 * k); },
    trail: (c, p) => {
      c.globalAlpha = 1 - p;
      for (const i of [0, 1, 2]) {
        const q = p * 30 - i * 8;
        if (q > 0) line(c, i ? '#cfe0ff' : '#ffffff', 5 - i, () => c.arc(40 + q, -28, 18 + q * 0.5, -0.85, 0.85));
      }
    },
  },
  // Zvedne hůl a kolem ní vyletí srdíčka.
  lecitelka: {
    body: (c, k) => c.translate(0, -6 * k),
    trail: (c, p) => {
      c.globalAlpha = 0.8 * (1 - p);
      line(c, '#8ff0c0', 3, () => c.ellipse(0, 1, 14 + p * 34, 4 + p * 9, 0, 0, 7));
      for (const i of [0, 1, 2]) {
        c.beginPath();
        heart(c, 10 + i * 13 + Math.sin(p * 7 + i * 2) * 4, -76 - p * 40 - (i % 2) * 12, 6);
        c.fillStyle = i % 2 ? '#8ff0c0' : '#58d3c0';
        c.fill();
      }
    },
  },
  // Hodí klubíčko přes hlavu a za rukou zůstane obláček.
  bomberka: {
    body: (c, k, p) => { c.translate(0, -8 * Math.sin(p * Math.PI)); c.rotate(p < 0.1 ? -0.22 : 0.3 * k); },
    trail: (c, p) => {
      c.globalAlpha = 0.7 * (1 - p);
      crescent(c, '#ffd9e6', 4, -38, 36, -2.5, -2.5 + 2.3 * Math.min(1, p * 2.4), 9);
      for (const i of [0, 1, 2]) blob(c, '#fff3dc', 30 + i * 9 + p * 12, -52 + i * 7, 5 + p * 8 - i);
    },
  },
  // Velký sek shora dolů.
  sermirka: {
    body: (c, k) => { c.translate(13 * k, 0); c.rotate(0.12 * k); },
    trail: (c, p) => {
      const to = -1.75 + 2.9 * Math.min(1, p * 2.6);
      c.globalAlpha = p < 0.4 ? 0.95 : (1 - p) / 0.6;
      crescent(c, '#f2c14e', 22, -32, 49, Math.max(-1.75, to - 2.5), to, 19);
      crescent(c, '#ffffff', 22, -32, 46, Math.max(-1.75, to - 2), to, 11);
    },
  },
  // Neútočí, troubí ostatním do boje.
  trubacka: {
    body: (c, k) => { c.rotate(-0.13 * k); c.scale(1 + 0.05 * k, 1 + 0.03 * k); },
    trail: (c, p) => {
      c.globalAlpha = 0.85 * (1 - p);
      for (const i of [0, 1, 2]) line(c, '#ffe08a', 3.4 - i * 0.6, () => c.arc(34, -54, 12 + i * 10 + p * 22, -0.95, 0.5));
      for (const i of [0, 1]) {
        const x = 46 + i * 20 + p * 18;
        const y = -72 - i * 10 - p * 20;
        blob(c, '#fff6e0', x, y, 4.4, 3.4);
        line(c, '#fff6e0', 2.2, () => { c.moveTo(x + 4, y); c.lineTo(x + 4, y - 14); c.lineTo(x + 11, y - 11); });
      }
    },
  },
  // Vyskočí a praští slizu pánví. Hvězdičky vidí sliz.
  ulicnice: {
    body: (c, k, p) => { c.translate(11 * k, -23 * Math.sin(p * Math.PI)); c.rotate(0.34 * k); },
    trail: (c, p) => {
      c.globalAlpha = 1 - p * p;
      if (p < 0.5) line(c, '#ffffff', 4 * (1 - p), () => {
        for (let i = 0; i < 6; i++) {
          const a = i * 1.05 + 0.3;
          c.moveTo(60 + Math.cos(a) * 9, -34 + Math.sin(a) * 9);
          c.lineTo(60 + Math.cos(a) * (14 + p * 26), -34 + Math.sin(a) * (14 + p * 26));
        }
      });
      for (const i of [0, 1, 2]) fillStar(c, '#ffd24d', 66 + Math.cos(p * 8 + i * 2.1) * 17, -56 + Math.sin(p * 8 + i * 2.1) * 6, 5.5);
    },
  },
  // Máchne praporem a po slizu zbude otisk tlapky.
  partacka: {
    body: (c, k) => { c.translate(9 * k, 0); c.rotate(0.26 * k); },
    trail: (c, p) => {
      c.globalAlpha = 0.85 * (1 - p);
      const w = 62 * Math.min(1, p * 3);
      c.beginPath();
      c.moveTo(44, -70);
      c.bezierCurveTo(44 + w * 0.5, -84, 44 + w * 0.7, -44, 46 + w, -38);
      c.bezierCurveTo(44 + w * 0.6, -28, 44 + w * 0.4, -60, 44, -50);
      c.fillStyle = '#e2694f';
      c.fill();
      paw(c, 66, -26, 10 + p * 5, '#ffe08a');
    },
  },
  // Vznese se nad kouzelným kruhem a z hůlky sršejí jiskry.
  carodejka: {
    body: (c, k) => c.translate(0, -10 * k),
    trail: (c, p) => {
      c.globalAlpha = 0.9 * (1 - p);
      line(c, '#b794e8', 3, () => c.ellipse(0, 2, 26, 7, 0, 0, 7));
      line(c, '#ffe9a0', 2, () => {
        for (let i = 0; i < 5; i++) {
          const a = i * 2.51 + p * 5;
          c.lineTo(Math.cos(a) * 24, 2 + Math.sin(a) * 6.5);
        }
        c.closePath();
      });
      for (let i = 0; i < 5; i++) {
        const a = i * 1.26 + p * 9;
        fillStar(c, i % 2 ? '#ffd24d' : '#e0c8ff', 28 + Math.cos(a) * (8 + p * 22), -50 + Math.sin(a) * (8 + p * 18), 4.6);
      }
    },
  },
  // Roztočí měšec na řemínku, pár rybek vylétne.
  zoldnerka: {
    body: (c, k) => { c.translate(10 * k, 0); c.rotate(0.2 * k); },
    trail: (c, p) => {
      c.globalAlpha = 0.8 * (1 - p);
      const a = -2.6 + p * 8;
      line(c, '#e8c48c', 5, () => c.arc(46, -34, 25, a - 2.2, a));
      for (const i of [0, 1, 2]) fish(c, 56 + p * (14 + i * 13), -44 - i * 9 + p * p * 52, 6, '#ffd24d');
    },
  },
  // Bodne dopředu, kam ostatní nedosáhnou.
  kopinice: {
    body: (c, k) => { c.translate(13 * k, 2 * k); c.rotate(-0.05 * k); },
    trail: (c, p) => {
      c.globalAlpha = 1 - p;
      for (const i of [-1, 0, 1]) line(c, i ? '#bfe9ec' : '#ffffff', i ? 2.4 : 4.4 * (1 - p), () => {
        c.moveTo(34 + p * 40, -32 + i * 9);
        c.lineTo(88 + p * 16 - Math.abs(i) * 16, -52 + i * 8);
      });
      if (p < 0.45) fillStar(c, '#ffffff', 96, -55, 11 * (1 - p));
    },
  },
  // Výpad a dva rychlé seky do kříže.
  kapitanka: {
    body: (c, k) => { c.translate(19 * k, 0); c.scale(1 + 0.05 * k, 1 - 0.06 * k); },
    trail: (c, p) => {
      for (const [from, s] of [[0, 1], [0.2, -1]]) {
        const q = (p - from) / 0.6;
        if (q <= 0 || q >= 1) continue;
        c.globalAlpha = 1 - q;
        const go = Math.min(1, q * 3);
        line(c, s > 0 ? '#ffffff' : '#bcd2ff', 6 * (1 - q) + 1, () => { c.moveTo(48, -36 - 24 * s); c.lineTo(48 + 42 * go, -36 + (-24 + 48 * go) * s); });
      }
      if (p > 0.3) {
        c.globalAlpha = 1 - p;
        c.beginPath();
        heart(c, 69, -48 - p * 22, 6);
        c.fillStyle = '#e0567a';
        c.fill();
      }
    },
  },
};

/** Obránkyně i s pohybem při útoku. p = kolik z útoku uplynulo, 1 a víc je klid. Bez skoků a výpadů, když má být klid. */
export function drawFighter(c: Ctx, key: UnitKey, pose: Pose, p: number, still = false, look = UNIT_LOOKS[key]): void {
  const k = force(p);
  c.save();
  if (k && !still) ATTACKS[key].body(c, k, p);
  drawCat(c, look, { ...pose, swing: 1 - k });
  c.restore();
}

export function drawTrail(c: Ctx, key: UnitKey, p: number): void {
  if (p <= 0 || p >= 1) return;
  c.save();
  c.lineCap = c.lineJoin = 'round';
  ATTACKS[key].trail(c, p, force(p));
  c.restore();
}
