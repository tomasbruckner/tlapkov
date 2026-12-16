// Všechny obrázky se kreslí kódem. Počátek souřadnic je vždy u nohou, nahoru je záporné y.
import { ENEMIES, isUnit } from '../sim/data.ts';
import type { AdvisorKey, CardKey, DecorKey, EnemyKey, LeaderKey, UnitKey } from '../sim/data.ts';
import type { EventKey } from '../sim/encounters.ts';

type Ctx = CanvasRenderingContext2D;

export const INK = '#3a2238';

function shape(c: Ctx, fill: string | CanvasGradient, path: () => void, line = 2.2): void {
  c.beginPath();
  path();
  c.fillStyle = fill;
  c.fill();
  if (line) {
    c.lineWidth = line;
    c.strokeStyle = INK;
    c.stroke();
  }
}

function stroke(c: Ctx, color: string, width: number, path: () => void): void {
  c.beginPath();
  path();
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

const ellipse = (c: Ctx, x: number, y: number, rx: number, ry = rx) => () => c.ellipse(x, y, rx, ry, 0, 0, 7);
const poly = (c: Ctx, ...p: number[]) => () => {
  c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.closePath();
};

export function shadow(c: Ctx, w: number): void {
  c.beginPath();
  c.ellipse(0, 1, w, w * 0.2, 0, 0, 7);
  c.fillStyle = 'rgba(58,34,56,.24)';
  c.fill();
}

// ---------- Kočko-holky ----------

type Gear =
  | 'claws' | 'bow' | 'shield' | 'staff' | 'bomb' | 'sword' | 'horn'
  | 'ledger' | 'hammer' | 'ladle' | 'letter' | 'scope' | 'needle'
  | 'sash' | 'marshal' | 'none'
  | 'pan' | 'banner' | 'wand' | 'purse' | 'cannonball' | 'drum' | 'book' | 'coins'
  | 'spear' | 'captain' | 'clock' | 'basket' | 'plan';
type Hair = 'short' | 'pony' | 'bob' | 'long' | 'twins';

export interface Look {
  hair: string;
  eye: string;
  outfit: string;
  trim: string;
  gear: Gear;
  style: Hair;
}

export const UNIT_LOOKS: Record<UnitKey, Look> = {
  drapalka: { hair: '#f0883e', eye: '#4f9d45', outfit: '#c9433f', trim: '#ffd27a', gear: 'claws', style: 'short' },
  lucistnice: { hair: '#8a5a3c', eye: '#d98f1f', outfit: '#3f8f63', trim: '#e9d8a6', gear: 'bow', style: 'pony' },
  stitonoska: { hair: '#c9cede', eye: '#3f74c4', outfit: '#4a69a8', trim: '#dfe6f5', gear: 'shield', style: 'bob' },
  lecitelka: { hair: '#fff0dc', eye: '#c2569a', outfit: '#eef6f4', trim: '#3fb0a5', gear: 'staff', style: 'long' },
  bomberka: { hair: '#4a3f5e', eye: '#e0a92b', outfit: '#f0b63a', trim: '#7a4b2a', gear: 'bomb', style: 'twins' },
  sermirka: { hair: '#b8433c', eye: '#3f74c4', outfit: '#3b3a5c', trim: '#f2c14e', gear: 'sword', style: 'pony' },
  trubacka: { hair: '#f3cf6b', eye: '#4f9d45', outfit: '#4c8fc4', trim: '#fff0dc', gear: 'horn', style: 'bob' },
  ulicnice: { hair: '#8d8793', eye: '#e0a92b', outfit: '#7a8f5a', trim: '#c9a06a', gear: 'pan', style: 'twins' },
  partacka: { hair: '#4a3f5e', eye: '#c9433f', outfit: '#d9643a', trim: '#ffe08a', gear: 'banner', style: 'pony' },
  carodejka: { hair: '#b794e8', eye: '#4f9d45', outfit: '#4c2f86', trim: '#ffd24d', gear: 'wand', style: 'long' },
  zoldnerka: { hair: '#2f3a4f', eye: '#e0a92b', outfit: '#7a4b2a', trim: '#ffc94d', gear: 'purse', style: 'short' },
  kopinice: { hair: '#f5dcc0', eye: '#3f74c4', outfit: '#2f7f86', trim: '#ffd27a', gear: 'spear', style: 'long' },
  kapitanka: { hair: '#5a3b3b', eye: '#4f9d45', outfit: '#2f4f8f', trim: '#ffffff', gear: 'captain', style: 'pony' },
};

export const LEADER_LOOKS: Record<LeaderKey, Look> = {
  micka: { hair: '#e9a25c', eye: '#3f8f63', outfit: '#6d4aa0', trim: '#ffc94d', gear: 'sash', style: 'bob' },
  liza: { hair: '#6b4a3a', eye: '#4f9d45', outfit: '#a8343f', trim: '#ffc94d', gear: 'marshal', style: 'long' },
  roza: { hair: '#e58fa5', eye: '#3f74c4', outfit: '#3f7f5f', trim: '#ffe08a', gear: 'plan', style: 'twins' },
};

export const ADVISOR_LOOKS: Record<AdvisorKey, Look> = {
  ucetni: { hair: '#5b5f78', eye: '#4f9d45', outfit: '#4d5a7a', trim: '#f3ead7', gear: 'ledger', style: 'bob' },
  stavitelka: { hair: '#c8763a', eye: '#3f74c4', outfit: '#d98a2b', trim: '#5a3b28', gear: 'hammer', style: 'pony' },
  kucharka: { hair: '#f5dcc0', eye: '#8a5a3c', outfit: '#ffffff', trim: '#d9534a', gear: 'ladle', style: 'twins' },
  postovni: { hair: '#3f3650', eye: '#d98f1f', outfit: '#3f7fb5', trim: '#ffd27a', gear: 'letter', style: 'short' },
  zvedka: { hair: '#7a8a5a', eye: '#d98f1f', outfit: '#5a7d4a', trim: '#e9d8a6', gear: 'scope', style: 'pony' },
  svadlena: { hair: '#d99ab8', eye: '#8550c9', outfit: '#7a5aa8', trim: '#ffd9e6', gear: 'needle', style: 'long' },
  delostrelkyne: { hair: '#c8553a', eye: '#4f9d45', outfit: '#54606f', trim: '#e0853b', gear: 'cannonball', style: 'bob' },
  naborarka: { hair: '#e9b27a', eye: '#3f74c4', outfit: '#b8412f', trim: '#fff0dc', gear: 'drum', style: 'twins' },
  knihovnice: { hair: '#8a5a3c', eye: '#8550c9', outfit: '#5b4a86', trim: '#f3ead7', gear: 'book', style: 'long' },
  bankerka: { hair: '#f5dcc0', eye: '#3f8f63', outfit: '#2f6f5b', trim: '#ffd24d', gear: 'coins', style: 'bob' },
  hodinarka: { hair: '#8d8793', eye: '#d98f1f', outfit: '#7a4b2a', trim: '#ffc94d', gear: 'clock', style: 'twins' },
  hledacka: { hair: '#d9733a', eye: '#4f9d45', outfit: '#6f7f3a', trim: '#e9d8a6', gear: 'basket', style: 'short' },
};

export interface Pose {
  t: number;
  walk?: boolean;
  /** 0 = právě udeřila, 1 = klid. */
  swing?: number;
  hurt?: boolean;
  up?: boolean;
}

const SKIN = '#ffe3cd';

/** Postava je asi 80 jednotek vysoká a dívá se doprava. */
export function drawCat(c: Ctx, look: Look, pose: Pose): void {
  const { t } = pose;
  const swing = 1 - Math.min(1, pose.swing ?? 1);
  const step = pose.walk ? Math.sin(t * 16) : 0;
  const bob = pose.walk ? Math.abs(step) * 3 : Math.sin(t * 2.6) * 1.1;
  c.save();
  c.lineJoin = c.lineCap = 'round';
  c.translate(swing * 5, 0);

  // ocásek
  const wag = Math.sin(t * 3.2) * 5;
  const tail = () => {
    c.moveTo(-8, -16);
    c.bezierCurveTo(-25, -12, -29 + wag * 0.5, -34, -21 + wag, -45);
  };
  stroke(c, INK, 9.5, tail);
  stroke(c, look.hair, 5.5, tail);

  // nohy
  for (const s of [-1, 1]) {
    const lift = pose.walk ? Math.max(0, step * s) * 4 : 0;
    shape(c, look.trim, () => c.roundRect(s * 6 - 4.5 + step * s * 2, -11 - lift, 10, 11, 4), 2);
  }

  c.translate(0, -bob);
  if (look.style === 'long') {
    shape(c, look.hair, () => c.roundRect(-20, -62, 38, 42, 14));
  }
  if (look.style === 'pony') {
    shape(c, look.hair, () => {
      c.moveTo(-12, -64);
      c.bezierCurveTo(-36, -68, -36 - step * 3, -38, -25, -33);
      c.bezierCurveTo(-25, -44, -18, -48, -10, -50);
    });
  }
  if (look.style === 'twins') {
    for (const s of [-1, 1]) {
      shape(c, look.hair, () => c.ellipse(s * 21, -46 + step * s, 6.5, 13, s * -0.25, 0, 7));
    }
  }

  // oblečení
  shape(c, look.outfit, () => {
    c.moveTo(-8, -37);
    c.lineTo(8, -37);
    c.quadraticCurveTo(13, -20, 15, -9);
    c.quadraticCurveTo(0, -5, -15, -9);
    c.quadraticCurveTo(-13, -20, -8, -37);
  });
  stroke(c, look.trim, 3, () => { c.moveTo(-13, -12.5); c.quadraticCurveTo(0, -8.5, 13, -12.5); });
  if (look.gear === 'sash') stroke(c, look.trim, 5, () => { c.moveTo(-8, -34); c.lineTo(11, -16); });

  if (look.gear === 'shield' || look.gear === 'bow') drawArm(c, look, -1, swing);

  // hlava
  for (const s of [-1, 1]) {
    const twitch = Math.sin(t * 1.7 + s) > 0.97 ? 2 : 0;
    shape(c, look.hair, poly(c, s * 4, -70, s * 14, -86 + twitch, s * 18, -63));
    shape(c, '#f7a8a8', poly(c, s * 9, -71, s * 13.2, -79 + twitch, s * 15, -67), 0);
  }
  shape(c, SKIN, ellipse(c, 0, -54, 18, 16.5));

  // obličej
  const blink = (t * 0.31) % 1 > 0.965 || pose.hurt;
  for (const x of [-4, 9]) {
    if (blink) {
      stroke(c, INK, 2, () => { c.moveTo(x - 3, -53); c.quadraticCurveTo(x, -50, x + 3, -53); });
    } else {
      shape(c, INK, ellipse(c, x, -53, 3.5, 4.8), 0);
      shape(c, look.eye, ellipse(c, x, -51.8, 2.4, 3), 0);
      shape(c, '#fff', ellipse(c, x + 1, -55, 1.35), 0);
    }
  }
  c.globalAlpha = 0.5;
  shape(c, '#ff9a94', ellipse(c, -9, -46.5, 3, 1.7), 0);
  shape(c, '#ff9a94', ellipse(c, 13, -46.5, 2.6, 1.7), 0);
  c.globalAlpha = 1;
  stroke(c, INK, 1.5, () => {
    c.moveTo(-0.5, -46.5);
    c.quadraticCurveTo(1, -44.5, 2.5, -46.5);
    c.quadraticCurveTo(4, -44.5, 5.5, -46.5);
  });

  // ofina
  shape(c, look.hair, () => {
    c.moveTo(-18.5, -50);
    c.bezierCurveTo(-21, -76, 20, -78, 18.5, -54);
    c.quadraticCurveTo(14, -58, 13, -63);
    c.quadraticCurveTo(9, -58, 5, -63);
    c.quadraticCurveTo(0, -57, -5, -63);
    c.quadraticCurveTo(-8, -56, -12, -57);
    c.quadraticCurveTo(-13, -50, -18.5, look.style === 'short' ? -48 : -42);
    c.closePath();
  });
  if (look.gear === 'ladle') {
    shape(c, '#fff', () => { c.roundRect(-11, -84, 24, 12, 4); c.ellipse(1, -87, 15, 8, 0, 0, 7); });
  }
  if (look.gear === 'ledger') {
    stroke(c, INK, 1.6, () => { c.ellipse(-4, -53, 5.8, 5.8, 0, 0, 7); c.moveTo(14.8, -53); c.ellipse(9, -53, 5.8, 5.8, 0, 0, 7); });
  }
  if (look.gear === 'sash') {
    shape(c, '#4d3379', () => { c.roundRect(-8, -90, 18, 16, 2); });
    shape(c, '#4d3379', ellipse(c, 1, -74, 15, 3.4));
    stroke(c, look.trim, 3, () => { c.moveTo(-7, -78); c.lineTo(9, -78); });
  }

  if (look.gear === 'marshal') {
    shape(c, '#7d2530', () => { c.moveTo(-17, -71); c.quadraticCurveTo(-16, -88, 1, -89); c.quadraticCurveTo(18, -88, 19, -71); c.closePath(); });
    shape(c, INK, () => { c.moveTo(-2, -71); c.quadraticCurveTo(14, -76, 25, -68); c.quadraticCurveTo(12, -67, -2, -71); }, 1.5);
    stroke(c, look.trim, 3, () => { c.moveTo(-15, -74); c.lineTo(17, -74); });
    paw(c, 1, -81, 4, look.trim);
  }

  if (look.gear === 'captain') {
    shape(c, look.outfit, () => { c.moveTo(-17, -71); c.bezierCurveTo(-26, -88, 10, -96, 21, -82); c.quadraticCurveTo(22, -74, 18, -71); c.closePath(); });
    stroke(c, look.trim, 3.4, () => { c.moveTo(-16, -72); c.lineTo(18, -72); });
    shape(c, '#e0567a', () => heart(c, 13, -80, 5), 1.4);
  }

  if (look.gear === 'plan') {
    shape(c, '#ffc94d', () => { c.moveTo(-17, -70); c.bezierCurveTo(-16, -92, 18, -92, 19, -70); c.closePath(); });
    shape(c, '#ffc94d', () => c.roundRect(-20, -73, 43, 6, 3), 2);
    stroke(c, '#d98a2b', 3, () => { c.moveTo(1, -86); c.lineTo(1, -75); });
  }

  if (look.gear === 'wand') {
    shape(c, look.outfit, () => { c.moveTo(-13, -70); c.quadraticCurveTo(-7, -82, -10, -93); c.quadraticCurveTo(8, -88, 15, -70); c.closePath(); });
    shape(c, look.outfit, ellipse(c, 1, -69, 23, 4.6));
    stroke(c, look.trim, 3, () => { c.moveTo(-11, -74); c.quadraticCurveTo(1, -71, 13, -74); });
  }

  if (look.gear !== 'shield' && look.gear !== 'bow') drawArm(c, look, -1, 0);
  drawArm(c, look, 1, swing);
  drawGear(c, look, swing, t);
  if (pose.up) {
    c.fillStyle = '#ffd24d';
    c.strokeStyle = INK;
    c.lineWidth = 1.6;
    star(c, -17, -72, 6.5);
    c.fill();
    c.stroke();
  }
  c.restore();
}

function drawArm(c: Ctx, look: Look, s: number, swing: number): void {
  const hx = s > 0 ? 15 + swing * 7 : -12;
  const hy = s > 0 ? -24 - swing * 6 : -21;
  const arm = () => { c.moveTo(s * 7, -33); c.quadraticCurveTo(s * 12, -29, hx, hy); };
  stroke(c, INK, 8.5, arm);
  stroke(c, look.outfit, 5, arm);
  shape(c, SKIN, ellipse(c, hx, hy, 3.6), 1.8);
}

function drawGear(c: Ctx, look: Look, swing: number, t: number): void {
  const hx = 15 + swing * 7;
  const hy = -24 - swing * 6;
  switch (look.gear) {
    case 'claws':
      for (let i = -1; i <= 1; i++) {
        stroke(c, INK, 4, () => { c.moveTo(hx + 1, hy + i * 4); c.lineTo(hx + 12, hy + i * 5 - 2); });
        stroke(c, '#f4f7ff', 2, () => { c.moveTo(hx + 1, hy + i * 4); c.lineTo(hx + 12, hy + i * 5 - 2); });
      }
      if (swing > 0.3) {
        c.globalAlpha = swing;
        for (let i = 0; i < 3; i++) stroke(c, '#fff', 3, () => c.arc(hx - 6, hy + 4, 30 + i * 6, -0.9, 0.7));
        c.globalAlpha = 1;
      }
      break;
    case 'bow': {
      const pull = swing > 0 ? 0 : 6;
      const bow = () => { c.moveTo(hx - 2, hy - 20); c.quadraticCurveTo(hx + 15, hy, hx - 2, hy + 20); };
      stroke(c, '#fff6e0', 1.4, () => { c.moveTo(hx - 2, hy - 20); c.lineTo(hx - 2 - pull, hy); c.lineTo(hx - 2, hy + 20); });
      stroke(c, INK, 6, bow);
      stroke(c, '#b5793f', 3, bow);
      if (!swing) stroke(c, INK, 2, () => { c.moveTo(hx - 8, hy); c.lineTo(hx + 16, hy); });
      break;
    }
    case 'shield':
      shape(c, '#86a4dc', ellipse(c, hx + 3, hy + 1, 15, 18), 2.6);
      stroke(c, look.trim, 3, ellipse(c, hx + 3, hy + 1, 10.5, 13.5));
      fish(c, hx + 3, hy + 1, 7, '#ffd27a');
      break;
    case 'staff': {
      stroke(c, INK, 5.5, () => { c.moveTo(hx, hy + 18); c.lineTo(hx + 3, hy - 30); });
      stroke(c, '#c99a5b', 2.6, () => { c.moveTo(hx, hy + 18); c.lineTo(hx + 3, hy - 30); });
      c.globalAlpha = 0.35 + swing * 0.5;
      shape(c, '#b9fff0', ellipse(c, hx + 3, hy - 34, 13 + Math.sin(t * 4) * 1.5), 0);
      c.globalAlpha = 1;
      shape(c, '#58d3c0', () => heart(c, hx + 3, hy - 33, 8));
      break;
    }
    case 'spear': {
      const out = swing * 22;
      stroke(c, INK, 6, () => { c.moveTo(hx - 16 + out, hy + 12); c.lineTo(hx + 30 + out, hy - 14); });
      stroke(c, '#c99a5b', 3, () => { c.moveTo(hx - 16 + out, hy + 12); c.lineTo(hx + 30 + out, hy - 14); });
      shape(c, '#eef3ff', poly(c, hx + 26 + out, hy - 19, hx + 46 + out, hy - 23, hx + 33 + out, hy - 8), 2);
      shape(c, '#c9433f', () => { c.moveTo(hx + 25 + out, hy - 11); c.lineTo(hx + 20 + out, hy + 3); c.lineTo(hx + 16 + out, hy - 4); c.closePath(); }, 1.5);
      break;
    }
    case 'captain': {
      const a = 0.35 + swing * 1.2;
      const tip = (r: number, bend = 0): [number, number] => [hx + Math.sin(a) * r + bend, hy - Math.cos(a) * r];
      const blade = () => { c.moveTo(hx, hy + 3); c.quadraticCurveTo(...tip(18, 8), ...tip(36)); };
      stroke(c, INK, 6.5, blade);
      stroke(c, '#eef3ff', 3.2, blade);
      stroke(c, INK, 5, () => c.arc(hx, hy - 1, 6, -0.6, 2));
      stroke(c, '#ffc94d', 2.4, () => c.arc(hx, hy - 1, 6, -0.6, 2));
      break;
    }
    case 'clock':
      shape(c, '#ffc94d', ellipse(c, hx + 6, hy - 4, 13), 2.4);
      shape(c, '#fffaf0', ellipse(c, hx + 6, hy - 4, 9), 1.6);
      stroke(c, INK, 2, () => { c.moveTo(hx + 6, hy - 10); c.lineTo(hx + 6, hy - 4); c.lineTo(hx + 10, hy - 2); });
      shape(c, '#ffc94d', () => c.roundRect(hx + 3, hy - 22, 6, 6, 2), 1.8);
      break;
    case 'basket':
      stroke(c, INK, 4, () => c.arc(hx + 6, hy + 1, 12, Math.PI, 0));
      for (const [x, y, col] of [[1, -3, '#ffd24d'], [11, -4, '#e0567a'], [6, -8, '#58d3c0']] as const) shape(c, col, () => c.roundRect(hx + x - 4, hy + y - 7, 9, 13, 2), 1.5);
      shape(c, '#c99a5b', () => { c.moveTo(hx - 9, hy); c.lineTo(hx + 21, hy); c.lineTo(hx + 17, hy + 14); c.lineTo(hx - 5, hy + 14); c.closePath(); }, 2.2);
      stroke(c, WOOD_DARK, 1.6, () => { c.moveTo(hx - 7, hy + 7); c.lineTo(hx + 19, hy + 7); });
      break;
    case 'plan':
      stroke(c, INK, 13, () => { c.moveTo(hx - 3, hy + 9); c.lineTo(hx + 12, hy - 18); });
      stroke(c, '#8fc2ee', 8.6, () => { c.moveTo(hx - 3, hy + 9); c.lineTo(hx + 12, hy - 18); });
      stroke(c, '#fff', 1.6, () => { c.moveTo(hx - 3, hy + 5); c.lineTo(hx + 10, hy - 17); });
      stroke(c, '#c9433f', 3, () => { c.moveTo(hx, hy - 8); c.lineTo(hx + 9, hy - 2); });
      break;
    case 'bomb':
      if (swing < 0.5) yarn(c, hx + 4, hy - 5, 9, '#e0567a');
      break;
    case 'ledger':
      shape(c, '#b5533f', () => c.roundRect(hx - 4, hy - 10, 18, 20, 2));
      shape(c, '#fff8e8', () => c.roundRect(hx - 1, hy - 7, 13, 14, 1), 1.2);
      break;
    case 'hammer':
      // Nakloněné od obličeje, ať ho hlavice nezakryje.
      stroke(c, INK, 5.5, () => { c.moveTo(hx - 1, hy + 8); c.lineTo(hx + 12, hy - 20); });
      stroke(c, '#c99a5b', 2.6, () => { c.moveTo(hx - 1, hy + 8); c.lineTo(hx + 12, hy - 20); });
      shape(c, '#aab2c5', () => c.roundRect(hx + 4, hy - 30, 20, 11, 3));
      break;
    case 'ladle':
      stroke(c, INK, 4.5, () => { c.moveTo(hx, hy + 6); c.lineTo(hx + 4, hy - 20); });
      shape(c, '#c3cad8', () => c.arc(hx + 8, hy - 22, 7, 0, Math.PI));
      break;
    case 'letter':
      shape(c, '#fff8e8', () => c.roundRect(hx - 4, hy - 9, 22, 15, 2));
      stroke(c, INK, 1.5, () => { c.moveTo(hx - 3, hy - 8); c.lineTo(hx + 7, hy); c.lineTo(hx + 17, hy - 8); });
      break;
    case 'sword':
    case 'marshal': {
      const a = 0.3 + swing * 1.3;
      const tip = look.gear === 'sword' ? 36 : 30;
      const at = (r: number, side = 0): [number, number] =>
        [hx + Math.sin(a) * r + Math.cos(a) * side, hy - Math.cos(a) * r + Math.sin(a) * side];
      stroke(c, INK, 6.5, () => { c.moveTo(...at(-5)); c.lineTo(...at(tip)); });
      stroke(c, '#eef3ff', 3.2, () => { c.moveTo(...at(5)); c.lineTo(...at(tip)); });
      stroke(c, INK, 6, () => { c.moveTo(...at(5, -7)); c.lineTo(...at(5, 7)); });
      stroke(c, look.trim, 3, () => { c.moveTo(...at(5, -7)); c.lineTo(...at(5, 7)); });
      if (swing > 0.3) {
        c.globalAlpha = swing;
        stroke(c, '#fff', 4, () => c.arc(hx - 4, hy, 38, -1.3, 0.6));
        c.globalAlpha = 1;
      }
      break;
    }
    case 'horn':
      stroke(c, INK, 7, () => { c.moveTo(8, -43); c.lineTo(28, -47); });
      stroke(c, '#ffc94d', 3.6, () => { c.moveTo(8, -43); c.lineTo(28, -47); });
      shape(c, '#ffc94d', poly(c, 25, -50, 38, -59, 41, -41, 26, -43));
      shape(c, '#c9433f', () => { c.moveTo(13, -42); c.lineTo(25, -44); c.lineTo(26, -28); c.lineTo(20, -32); c.lineTo(15, -26); c.closePath(); }, 1.8);
      break;
    case 'scope':
      stroke(c, INK, 10, () => { c.moveTo(hx - 5, hy + 1); c.lineTo(hx + 8, hy - 6); });
      stroke(c, '#b5793f', 6, () => { c.moveTo(hx - 5, hy + 1); c.lineTo(hx + 8, hy - 6); });
      stroke(c, INK, 13, () => { c.moveTo(hx + 10, hy - 7); c.lineTo(hx + 16, hy - 10); });
      stroke(c, '#ffd27a', 8.5, () => { c.moveTo(hx + 10, hy - 7); c.lineTo(hx + 16, hy - 10); });
      break;
    case 'needle':
      stroke(c, '#e0567a', 2.4, () => { c.moveTo(hx + 9, hy - 25); c.bezierCurveTo(hx + 30, hy - 20, hx - 2, hy - 2, hx + 17, hy + 8); });
      stroke(c, INK, 4.5, () => { c.moveTo(hx - 2, hy + 8); c.lineTo(hx + 9, hy - 27); });
      stroke(c, '#e6ecf7', 2.2, () => { c.moveTo(hx - 2, hy + 8); c.lineTo(hx + 9, hy - 27); });
      break;
    case 'pan': {
      const a = 0.5 + swing * 1.1;
      const px = hx + Math.sin(a) * 24;
      const py = hy - Math.cos(a) * 24;
      stroke(c, INK, 6, () => { c.moveTo(hx - 1, hy + 3); c.lineTo(px, py); });
      stroke(c, '#b5793f', 3, () => { c.moveTo(hx - 1, hy + 3); c.lineTo(hx + Math.sin(a) * 12, hy - Math.cos(a) * 12); });
      shape(c, '#6d7488', ellipse(c, px, py, 11), 2.4);
      shape(c, '#8d95aa', ellipse(c, px, py, 6.5), 0);
      break;
    }
    case 'banner':
      stroke(c, INK, 5.5, () => { c.moveTo(hx, hy + 18); c.lineTo(hx + 4, hy - 46); });
      stroke(c, '#c99a5b', 2.6, () => { c.moveTo(hx, hy + 18); c.lineTo(hx + 4, hy - 46); });
      shape(c, '#c9433f', () => {
        const f = Math.sin(t * 4) * 2;
        c.moveTo(hx + 4, hy - 46);
        c.quadraticCurveTo(hx + 16, hy - 50 + f, hx + 30, hy - 43 + f);
        c.lineTo(hx + 23, hy - 34 + f);
        c.lineTo(hx + 29, hy - 25 + f);
        c.quadraticCurveTo(hx + 15, hy - 30 + f, hx + 3, hy - 25);
        c.closePath();
      }, 2);
      paw(c, hx + 13, hy - 37, 4.6, '#ffe08a');
      break;
    case 'wand':
      stroke(c, INK, 5, () => { c.moveTo(hx - 2, hy + 6); c.lineTo(hx + 11, hy - 16); });
      stroke(c, '#c99a5b', 2.4, () => { c.moveTo(hx - 2, hy + 6); c.lineTo(hx + 11, hy - 16); });
      c.globalAlpha = 0.35 + swing * 0.5;
      shape(c, '#ffe9a0', ellipse(c, hx + 13, hy - 20, 11 + swing * 8 + Math.sin(t * 4)), 0);
      c.globalAlpha = 1;
      shape(c, '#ffd24d', () => star(c, hx + 13, hy - 20, 8), 1.6);
      break;
    case 'purse': {
      // Měšec na řemínku, kterým se točí.
      const a = 0.9 + swing * 1.2;
      const px = hx + Math.sin(a) * 17;
      const py = hy - Math.cos(a) * 17;
      stroke(c, INK, 3, () => { c.moveTo(hx, hy); c.lineTo(px, py); });
      shape(c, '#c99a5b', ellipse(c, px + 4, py + 3, 10.5, 11.5), 2.2);
      stroke(c, '#b8412f', 3, () => { c.moveTo(px - 2, py - 7); c.lineTo(px + 7, py - 7); });
      fish(c, px + 4, py + 5, 5.5, '#ffd24d');
      break;
    }
    case 'cannonball':
      shape(c, '#4a4658', ellipse(c, hx + 7, hy - 3, 12), 2.4);
      shape(c, '#8d88a0', ellipse(c, hx + 3, hy - 8, 3), 0);
      stroke(c, '#c99a5b', 2.6, () => { c.moveTo(hx + 12, hy - 14); c.quadraticCurveTo(hx + 15, hy - 22, hx + 22, hy - 21); });
      shape(c, '#ffb13d', () => star(c, hx + 23, hy - 22, 5.5), 1.2);
      break;
    case 'drum':
      shape(c, '#fff6e6', () => c.roundRect(hx - 9, hy - 2, 26, 17, 3), 2.2);
      stroke(c, '#c9433f', 2.2, () => { c.moveTo(hx - 8, hy); c.lineTo(hx - 1, hy + 13); c.lineTo(hx + 5, hy); c.lineTo(hx + 11, hy + 13); c.lineTo(hx + 16, hy); });
      shape(c, '#ffe9c4', ellipse(c, hx + 4, hy - 2, 13, 4), 2);
      stroke(c, INK, 3.4, () => { c.moveTo(hx + 2, hy - 8); c.lineTo(hx + 17, hy - 21); });
      shape(c, '#c99a5b', ellipse(c, hx + 2, hy - 8, 3), 1.4);
      break;
    case 'book':
      shape(c, '#8550c9', () => c.roundRect(hx - 7, hy - 12, 26, 22, 2), 2.2);
      shape(c, '#fff8e8', () => { c.moveTo(hx + 6, hy - 8); c.quadraticCurveTo(hx, hy - 12, hx - 5, hy - 9); c.lineTo(hx - 5, hy + 6); c.quadraticCurveTo(hx, hy + 3, hx + 6, hy + 7); c.quadraticCurveTo(hx + 12, hy + 3, hx + 17, hy + 6); c.lineTo(hx + 17, hy - 9); c.quadraticCurveTo(hx + 12, hy - 12, hx + 6, hy - 8); }, 1.4);
      shape(c, '#ffd24d', () => star(c, hx + 6, hy - 22, 5.5), 1.3);
      break;
    case 'coins':
      for (let i = 0; i < 4; i++) shape(c, '#ffd24d', ellipse(c, hx + 7 + (i % 2 ? 1.5 : 0), hy + 2 - i * 5, 9.5, 4), 1.8);
      fish(c, hx + 8, hy - 26, 7, '#ffd24d');
      break;
    case 'sash':
    case 'none':
      break;
  }
}

// ---------- Slizy ----------

const SLIME: Record<EnemyKey, [string, string, string]> = {
  zeleny: ['#a5e67c', '#58b548', '#2f7a35'],
  skokan: ['#8fe6ec', '#35a9c4', '#1b6a8a'],
  delivy: ['#ffb3d4', '#e2619f', '#9c2f6c'],
  maly: ['#ffc8de', '#ec83b2', '#a84478'],
  kysely: ['#f7f39a', '#d2c828', '#8c7f12'],
  hltoun: ['#ffc0a8', '#e0654f', '#8a2a36'],
  chuva: ['#c9e6ff', '#6f9fe0', '#34569c'],
  samanka: ['#b5f2dc', '#3fae93', '#1c6257'],
  velky: ['#7fd08a', '#2f8f5b', '#17593b'],
  hrnec: ['#f2c193', '#c07a45', '#6f3d22'],
  kral: ['#c9a2f5', '#8550c9', '#4c2686'],
  kralovna: ['#e6f58a', '#a3c22b', '#56700f'],
  dvojce: ['#ffc09a', '#ee7048', '#97302a'],
};

export const slimeColor = (k: EnemyKey): string => SLIME[k][1];

export interface SlimePose {
  t: number;
  moving: boolean;
  swing?: number;
  hurt?: boolean;
  rage?: boolean;
  /** Koho má Hltoun v břiše. */
  prey?: Look;
  /** Kolik malých slizů Chůva ještě nese. */
  riders?: number;
}

/** Dívá se doleva (k městu na pravé straně); pro levou stranu se zrcadlí. */
/** Loužička po rozpláclém slizu. Na konci se scvrkne, aby bylo vidět, že přestává platit. */
export function drawPuddle(c: Ctx, key: EnemyKey, r: number, left: number, t: number): void {
  const [light, mid, dark] = SLIME[key];
  const k = Math.min(1, 0.35 + left * 0.4);
  const w = r * 1.15 * k;
  const h = Math.max(5, r * 0.22) * k;
  c.save();
  c.lineJoin = 'round';
  c.globalAlpha = 0.9 * Math.min(1, left);
  shape(c, mid, () => {
    c.moveTo(-w, 0);
    c.bezierCurveTo(-w * 0.95, -h * 1.1, -w * 0.4, -h * 0.75, -w * 0.1, -h);
    c.bezierCurveTo(w * 0.35, -h * 1.3, w * 0.9, -h * 0.9, w, 0);
    c.bezierCurveTo(w * 0.85, h * 1.1, w * 0.3, h * 0.7, 0, h);
    c.bezierCurveTo(-w * 0.4, h * 1.2, -w * 0.9, h, -w, 0);
  }, 2);
  shape(c, light, ellipse(c, -w * 0.35, -h * 0.35, w * 0.28, h * 0.22), 0);
  const p = (t * 0.7 + r) % 1;
  shape(c, light, ellipse(c, w * 0.35, -h * 0.1 - p * 5, 2.6 * (1 - p) + 0.8), 0);
  shape(c, dark, ellipse(c, w * 0.6, h * 0.25, w * 0.12, h * 0.18), 0);
  c.restore();
}

/** Lepkavý okraj přes spodek slizu, který v loužičce vězí. */
export function drawStuck(c: Ctx, key: EnemyKey, r: number): void {
  const [light, mid] = SLIME[key];
  c.save();
  c.globalAlpha = 0.9;
  shape(c, mid, () => {
    c.moveTo(-r * 1.15, 3);
    for (let i = 0; i < 4; i++) c.quadraticCurveTo(r * (-1.15 + i * 0.575 + 0.29), -9 - (i % 2) * 5, r * (-1.15 + (i + 1) * 0.575), 1);
    c.quadraticCurveTo(0, 13, -r * 1.15, 3);
  }, 2);
  shape(c, light, ellipse(c, -r * 0.5, 2, r * 0.22, 1.8), 0);
  c.restore();
}

export function drawSlime(c: Ctx, key: EnemyKey, pose: SlimePose): void {
  const r = ENEMIES[key].radius;
  const [light, mid, dark] = SLIME[key];
  const speed = key === 'skokan' ? 9 : r > 40 ? 3.2 : 6;
  const wave = Math.sin(pose.t * speed);
  const swing = 1 - Math.min(1, pose.swing ?? 1);
  const hop = pose.moving ? Math.max(0, wave) * (key === 'skokan' ? 26 : r > 40 ? 4 : 8) : 0;
  const sq = pose.moving ? 1 + (wave > 0 ? -0.1 : 0.12) * Math.abs(wave) : 1 + Math.sin(pose.t * 3) * 0.035;
  const full = pose.prey ? 1.22 : 1; // s plným břichem se nafoukne
  const w = r * 1.12 * sq * (1 + swing * 0.12) * full;
  const h = (r * 1.62 / sq) * full;

  c.save();
  c.lineJoin = c.lineCap = 'round';
  c.translate(-swing * 9, -hop);

  if (key === 'chuva') {
    // Malé slizy se drží na hřbetě, zadní jsou schované za přední.
    const spots = [[0.5, 1.02], [-0.42, 1.08], [0.82, 0.62], [0.06, 1.2]];
    spots.slice(0, pose.riders ?? ENEMIES.chuva.riders).forEach(([x, y], i) => {
      c.save();
      c.translate(w * x, -h * y + r * 0.3 - Math.abs(Math.sin(pose.t * 5 + i * 1.3)) * r * 0.1);
      c.scale(r * 0.026, r * 0.026);
      drawSlime(c, 'maly', { t: pose.t * 1.3 + i, moving: false });
      c.restore();
    });
  }

  const g = c.createRadialGradient(-w * 0.25, -h * 0.72, r * 0.1, 0, -h * 0.4, r * 1.5);
  g.addColorStop(0, light);
  g.addColorStop(0.65, mid);
  g.addColorStop(1, dark);
  c.globalAlpha = 0.95;
  shape(c, g, () => {
    c.moveTo(-w, -h * 0.14);
    c.bezierCurveTo(-w * 0.98, -h * 0.72, -w * 0.55, -h, 0, -h);
    c.bezierCurveTo(w * 0.55, -h, w * 0.98, -h * 0.72, w, -h * 0.14);
    c.quadraticCurveTo(w * 1.02, 0, w * 0.82, 0);
    c.quadraticCurveTo(w * 0.5, 3, 0, 1);
    c.quadraticCurveTo(-w * 0.5, 3, -w * 0.82, 0);
    c.quadraticCurveTo(-w * 1.02, 0, -w, -h * 0.14);
  }, Math.max(2.2, r * 0.07));
  c.globalAlpha = 1;

  if (key === 'delivy') {
    c.setLineDash([4, 5]);
    stroke(c, dark, 2, () => { c.moveTo(w * 0.22, -h * 0.94); c.quadraticCurveTo(w * 0.1, -h * 0.5, w * 0.22, -3); });
    c.setLineDash([]);
    c.globalAlpha = 0.45;
    shape(c, dark, ellipse(c, w * 0.6, -h * 0.35, r * 0.2), 0);
    c.globalAlpha = 1;
  }
  if (key === 'kysely' || key === 'kralovna') {
    for (let i = 0; i < 4; i++) {
      const p = (pose.t * 0.6 + i * 0.27) % 1;
      c.globalAlpha = 1 - p;
      shape(c, '#fdfcc8', ellipse(c, Math.sin(i * 2.4) * w * 0.6, -h * (0.5 + p * 0.85), r * 0.1 + i * 0.5), 1);
    }
    c.globalAlpha = 1;
  }
  if (key === 'velky') {
    c.globalAlpha = 0.5;
    c.save();
    c.translate(w * 0.36, -h * 0.28);
    c.rotate(0.4);
    stroke(c, '#eafbe6', 3.2, () => {
      c.moveTo(-15, 0); c.lineTo(13, 0);
      for (const x of [-7, 0, 7]) { c.moveTo(x, -6); c.lineTo(x, 6); }
      c.moveTo(13, 0); c.lineTo(20, -6); c.moveTo(13, 0); c.lineTo(20, 6);
    });
    c.restore();
    c.globalAlpha = 1;
  }

  if (pose.prey) {
    c.save();
    c.translate(w * 0.44, -h * 0.08);
    c.scale(r * 0.019, r * 0.019);
    c.globalAlpha = 0.9;
    drawCat(c, pose.prey, { t: pose.t });
    c.restore();
    c.globalAlpha = 0.25;
    shape(c, mid, ellipse(c, w * 0.44, -h * 0.46, r * 0.58, r * 0.8), 0);
    c.globalAlpha = 1;
  }

  // lesk
  c.globalAlpha = 0.75;
  shape(c, '#fff', () => c.ellipse(-w * 0.45, -h * 0.76, r * 0.2, r * 0.1, -0.6, 0, 7), 0);
  c.globalAlpha = 1;

  // obličej
  const ey = -h * 0.46;
  const es = r * 0.13 + 1.4;
  for (const x of [-w * 0.46, w * 0.06]) {
    if (pose.hurt) {
      stroke(c, INK, 2.4, () => {
        c.moveTo(x - es, ey - es); c.lineTo(x + es, ey + es);
        c.moveTo(x + es, ey - es); c.lineTo(x - es, ey + es);
      });
    } else {
      shape(c, INK, ellipse(c, x, ey, es, es * 1.35), 0);
      shape(c, '#fff', ellipse(c, x - es * 0.25, ey - es * 0.5, es * 0.36), 0);
    }
  }
  if (key === 'kralovna' && !pose.hurt) {
    for (const x of [-w * 0.46, w * 0.06]) {
      stroke(c, INK, 2.6, () => {
        for (const k of [0, 1, 2]) { c.moveTo(x + es * (0.5 + k * 0.2), ey - es * (1 - k * 0.5)); c.lineTo(x + es * (1.3 + k * 0.3), ey - es * (1.7 - k * 0.65)); }
      });
    }
  } else if (r > 25 && key !== 'chuva' && key !== 'samanka') {
    for (const s of [-1, 1]) {
      const x = s < 0 ? -w * 0.46 : w * 0.06;
      stroke(c, INK, 2.6, () => { c.moveTo(x - s * es * 1.2, ey - es * 1.6); c.lineTo(x + s * es * 1.2, ey - es * 2.4); });
    }
  }
  const mx = -w * 0.2;
  if (key === 'hltoun' && !pose.prey) {
    // Pusa přes celé břicho.
    const o = r * (0.34 + Math.max(0, Math.sin(pose.t * 4)) * 0.1 + swing * 0.24);
    const my = ey + r * 0.3;
    shape(c, '#7a2346', () => {
      c.moveTo(-w * 0.86, my);
      c.quadraticCurveTo(mx, my + r * 0.1, w * 0.5, my);
      c.quadraticCurveTo(mx, my + o * 2.5, -w * 0.86, my);
      c.closePath();
    }, 2.6);
    shape(c, '#ff8fa3', ellipse(c, mx, my + o * 0.95, r * 0.26, r * 0.13), 0);
    for (const x of [-0.6, 0.18]) shape(c, '#fff', poly(c, w * x, my + r * 0.03, w * x + r * 0.2, my + r * 0.05, w * x + r * 0.1, my + r * 0.26), 1.6);
  } else shape(c, '#7a2346', () => {
    const o = r * (0.09 + swing * 0.2);
    c.moveTo(mx - r * 0.2, ey + r * 0.28);
    c.quadraticCurveTo(mx, ey + r * 0.3 + o * 2.4, mx + r * 0.2, ey + r * 0.28);
    c.closePath();
  }, 1.8);

  if (key === 'skokan') {
    stroke(c, INK, 5, () => { c.moveTo(0, -h); c.quadraticCurveTo(3, -h - 9, 9, -h - 11); });
    stroke(c, '#59a94a', 2.6, () => { c.moveTo(0, -h); c.quadraticCurveTo(3, -h - 9, 9, -h - 11); });
    shape(c, '#78c95c', () => c.ellipse(13, -h - 12, 7, 4, -0.3, 0, 7), 1.8);
  }
  if (key === 'chuva') {
    // Čepec, pod bradou mašle.
    shape(c, '#fff6e6', () => {
      c.moveTo(-w * 0.86, -h * 0.62);
      c.quadraticCurveTo(-w * 0.62, -h * 1.12, w * 0.1, -h * 1.02);
      c.quadraticCurveTo(w * 0.02, -h * 0.82, -w * 0.02, -h * 0.74);
      c.quadraticCurveTo(-w * 0.5, -h * 0.82, -w * 0.86, -h * 0.62);
      c.closePath();
    }, 2.2);
    shape(c, '#e0567a', ellipse(c, -w * 0.02, -h * 0.84, r * 0.11), 1.6);
  }
  if (key === 'samanka') {
    // Parůžky z větví s lístky a hůl se srdcem, které při léčení zasvítí.
    for (const s of [-1, 1]) {
      const twig = () => {
        c.moveTo(s * w * 0.3, -h * 0.9);
        c.quadraticCurveTo(s * w * 0.36, -h * 1.3, s * w * 0.72, -h * 1.5);
        c.moveTo(s * w * 0.42, -h * 1.22);
        c.lineTo(s * w * 0.2, -h * 1.46);
      };
      stroke(c, INK, 7, twig);
      stroke(c, '#b5793f', 3.4, twig);
      shape(c, '#ffd24d', () => c.ellipse(s * w * 0.78, -h * 1.5, r * 0.2, r * 0.11, s * -0.6, 0, 7), 1.6);
      shape(c, '#ffd24d', () => c.ellipse(s * w * 0.16, -h * 1.5, r * 0.18, r * 0.1, s * 0.9, 0, 7), 1.6);
    }
    const sx = w * 1.12;
    stroke(c, INK, 7, () => { c.moveTo(sx, 0); c.lineTo(sx, -h * 1.34); });
    stroke(c, '#b5793f', 3.4, () => { c.moveTo(sx, 0); c.lineTo(sx, -h * 1.34); });
    if (swing > 0) {
      c.globalAlpha = swing * 0.6;
      shape(c, '#b6ffdf', ellipse(c, sx, -h * 1.46, r * (0.4 + (1 - swing) * 0.9)), 0);
      c.globalAlpha = 1;
    }
    shape(c, '#8ff0c0', () => heart(c, sx, -h * 1.46, r * 0.3), 2.2);
  }
  if (key === 'hrnec') {
    // Hrnec vzhůru dnem, ucha trčí do stran.
    c.save();
    c.translate(0, -h * 0.7);
    c.rotate(-0.06 + Math.sin(pose.t * 3.2) * 0.02);
    for (const s of [-1, 1]) {
      const ear = () => c.ellipse(s * w * 0.98, -r * 0.22, r * 0.2, r * 0.15, 0, 0, 7);
      stroke(c, INK, 10, ear);
      stroke(c, '#8f9db8', 4.6, ear);
    }
    shape(c, '#a9b6cf', () => {
      c.moveTo(-w * 0.96, 0);
      c.lineTo(-w * 0.8, -r * 0.94);
      c.quadraticCurveTo(0, -r * 1.14, w * 0.8, -r * 0.94);
      c.lineTo(w * 0.96, 0);
      c.quadraticCurveTo(0, -r * 0.16, -w * 0.96, 0);
      c.closePath();
    }, 3.4);
    shape(c, '#c9d4e8', () => c.roundRect(-w * 1.02, -r * 0.14, w * 2.04, r * 0.2, r * 0.1), 3);
    c.globalAlpha = 0.6;
    stroke(c, '#fff', 4, () => { c.moveTo(-w * 0.62, -r * 0.78); c.lineTo(-w * 0.7, -r * 0.3); });
    c.globalAlpha = 1;
    c.restore();
  }
  if (key === 'kralovna') {
    c.save();
    c.translate(0, -h + 7);
    shape(c, '#f4f0ff', () => {
      c.moveTo(-30, 3);
      c.quadraticCurveTo(-32, -14, -22, -16);
      c.quadraticCurveTo(-14, -14, -11, -20);
      c.quadraticCurveTo(-6, -40, 0, -42);
      c.quadraticCurveTo(6, -40, 11, -20);
      c.quadraticCurveTo(14, -14, 22, -16);
      c.quadraticCurveTo(32, -14, 30, 3);
      c.quadraticCurveTo(0, -5, -30, 3);
    }, 3.2);
    shape(c, '#58d3c0', () => { c.moveTo(0, -32); c.lineTo(7, -20); c.lineTo(0, -9); c.lineTo(-7, -20); c.closePath(); }, 2.2);
    for (const x of [-21, 21]) shape(c, '#e0567a', ellipse(c, x, -8, 4), 2);
    c.restore();
  }
  if (key === 'dvojce') {
    // Šátek přes čelo, uzel vzadu.
    const knot = Math.sin(pose.t * 5) * 4;
    shape(c, '#3f6fd1', () => { c.moveTo(w * 0.72, -h * 0.72); c.lineTo(w * 1.12, -h * 0.86 + knot); c.lineTo(w * 1.02, -h * 0.66 + knot); c.closePath(); }, 2.6);
    shape(c, '#3f6fd1', () => { c.moveTo(w * 0.72, -h * 0.72); c.lineTo(w * 1.1, -h * 0.58 - knot); c.lineTo(w * 0.94, -h * 0.5 - knot); c.closePath(); }, 2.6);
    shape(c, '#4f84ea', () => {
      c.moveTo(-w * 0.72, -h * 0.79);
      c.quadraticCurveTo(0, -h * 0.97, w * 0.72, -h * 0.79);
      c.lineTo(w * 0.83, -h * 0.65);
      c.quadraticCurveTo(0, -h * 0.82, -w * 0.83, -h * 0.65);
      c.closePath();
    }, 2.8);
    if (pose.rage) {
      for (let i = 0; i < 4; i++) {
        const p = (pose.t * 1.1 + i * 0.25) % 1;
        c.globalAlpha = 0.9 * (1 - p);
        shape(c, '#fff3ec', ellipse(c, (i % 2 ? 1 : -1) * w * (0.35 + p * 0.5), -h * (1 + p * 0.45), r * (0.1 + p * 0.13)), 2);
      }
      c.globalAlpha = 1;
    }
  }
  if (key === 'kral') {
    c.save();
    c.translate(0, -h + 8);
    shape(c, '#ffc83d', poly(c, -34, 4, -40, -34, -20, -16, 0, -44, 20, -16, 40, -34, 34, 4), 3.4);
    for (const [x, y, col] of [[-40, -36, '#e0567a'], [0, -46, '#58d3c0'], [40, -36, '#e0567a']] as const) {
      shape(c, col, ellipse(c, x, y, 6), 2.4);
    }
    stroke(c, '#e09a1a', 4, () => { c.moveTo(-32, -2); c.lineTo(32, -2); });
    c.restore();
  }
  c.restore();
}

// ---------- Budovy ----------

const WOOD = '#b5793f';
const WOOD_DARK = '#8a5730';
const PLASTER = '#f7e3c4';

function windowAt(c: Ctx, x: number, y: number, r = 7): void {
  shape(c, '#ffd977', ellipse(c, x, y, r), 2);
  stroke(c, INK, 1.6, () => { c.moveTo(x - r, y); c.lineTo(x + r, y); c.moveTo(x, y - r); c.lineTo(x, y + r); });
}

function door(c: Ctx, x: number, w: number, h: number): void {
  shape(c, WOOD_DARK, () => { c.moveTo(x - w / 2, 0); c.lineTo(x - w / 2, -h + w / 2); c.arc(x, -h + w / 2, w / 2, Math.PI, 0); c.lineTo(x + w / 2, 0); });
  shape(c, '#ffc94d', ellipse(c, x + w * 0.25, -h * 0.4, 1.8), 0);
}

/** Střecha s kočičíma ušima. */
function earRoof(c: Ctx, w: number, y: number, h: number, color: string): void {
  shape(c, color, () => {
    c.moveTo(-w, y);
    c.lineTo(-w * 0.86, y - h * 1.25);
    c.lineTo(-w * 0.36, y - h * 0.78);
    c.quadraticCurveTo(0, y - h * 0.9, w * 0.36, y - h * 0.78);
    c.lineTo(w * 0.86, y - h * 1.25);
    c.lineTo(w, y);
    c.quadraticCurveTo(0, y + 5, -w, y);
  });
  c.globalAlpha = 0.45;
  shape(c, '#ffd9c9', poly(c, -w * 0.78, y - h * 0.5, -w * 0.78, y - h * 0.98, -w * 0.5, y - h * 0.66), 0);
  shape(c, '#ffd9c9', poly(c, w * 0.78, y - h * 0.5, w * 0.78, y - h * 0.98, w * 0.5, y - h * 0.66), 0);
  c.globalAlpha = 1;
}

/** Radnice. Zlaté tlapky z postupu jsou na praporu, od druhé i s počtem. */
export function drawHall(c: Ctx, t: number, health: number, paws = 0): void {
  c.save();
  c.lineJoin = c.lineCap = 'round';
  shape(c, PLASTER, () => c.roundRect(-58, -84, 116, 84, 4), 2.8);
  shape(c, '#e2c193', () => c.rect(-58, -14, 116, 14), 2.2);
  shape(c, PLASTER, () => c.roundRect(-27, -138, 54, 60, 3), 2.8);
  earRoof(c, 70, -82, 34, '#d3573f');
  shape(c, PLASTER, () => c.roundRect(-25, -140, 50, 44, 3), 2.8);
  earRoof(c, 35, -136, 27, '#b8412f');
  shape(c, '#fffaf0', ellipse(c, 0, -118, 13), 2.4);
  stroke(c, INK, 2.2, () => {
    c.moveTo(0, -118); c.lineTo(Math.sin(t * 0.5) * 9, -118 - Math.cos(t * 0.5) * 9);
    c.moveTo(0, -118); c.lineTo(5, -114);
  });
  door(c, 0, 30, 46);
  for (const x of [-38, 38]) windowAt(c, x, -42, 10);
  // vlajka
  stroke(c, INK, 3, () => { c.moveTo(0, -156); c.lineTo(0, -192); });
  const f = Math.sin(t * 4) * 4;
  shape(c, '#ffc94d', () => {
    c.moveTo(0, -192);
    c.quadraticCurveTo(14, -196 + f, 30, -190 + f);
    c.lineTo(22, -182 + f * 0.6);
    c.lineTo(30, -174 + f);
    c.quadraticCurveTo(14, -178 + f, 0, -174);
  }, 2);
  if (paws) {
    shape(c, '#b8412f', () => {
      c.moveTo(0, -196);
      c.quadraticCurveTo(22, -202 + f, 46, -194 + f);
      c.lineTo(37, -182 + f * 0.6);
      c.lineTo(46, -168 + f);
      c.quadraticCurveTo(22, -176 + f, 0, -168);
    }, 2.2);
    paw(c, paws > 1 ? 11 : 17, -183 + f * 0.5, 6.5, '#ffd24d');
    if (paws > 1) {
      c.fillStyle = '#ffd24d';
      c.font = '800 16px "Baloo 2 Variable", sans-serif';
      c.fillText(String(paws), 21, -177 + f * 0.6);
    }
  }
  if (health < 0.67) stroke(c, INK, 2.2, () => { c.moveTo(-50, -70); c.lineTo(-40, -60); c.lineTo(-46, -52); c.lineTo(-34, -24); });
  if (health < 0.34) stroke(c, INK, 2.2, () => { c.moveTo(50, -74); c.lineTo(42, -58); c.lineTo(50, -48); c.lineTo(22, -18); });
  c.restore();
}

export function drawBuilding(c: Ctx, key: CardKey, t: number, level = 0): void {
  c.save();
  c.lineJoin = c.lineCap = 'round';
  switch (key) {
    case 'domek':
      shape(c, PLASTER, () => c.roundRect(-25, -42, 50, 42, 3));
      earRoof(c, 33, -40, 26, '#5b8fc7');
      door(c, -8, 15, 25);
      windowAt(c, 13, -23, 6.5);
      break;
    case 'rybarna':
      shape(c, '#cfe5e6', () => c.roundRect(-28, -40, 56, 40, 3));
      for (let i = 0; i < 4; i++) {
        shape(c, i % 2 ? '#fff6e6' : '#2f9aa0', () => {
          c.moveTo(-32 + i * 16, -44); c.lineTo(-16 + i * 16, -44);
          c.lineTo(-16 + i * 16, -32); c.arc(-24 + i * 16, -32, 8, 0, Math.PI);
          c.closePath();
        }, 1.8);
      }
      shape(c, WOOD, () => c.rect(-30, -14, 60, 14));
      fish(c, -10, -18, 9, '#8fb7d9');
      fish(c, 12, -18, 9, '#f2a25c');
      shape(c, '#fff6e6', () => c.roundRect(-18, -68, 36, 19, 5));
      fish(c, 0, -58, 10, '#2f9aa0');
      break;
    case 'dvorek':
      shape(c, '#c9a06a', () => c.roundRect(-31, -7, 62, 7, 2));
      shape(c, WOOD, () => c.rect(-20, -58, 11, 52));
      for (let y = -52; y < -10; y += 6) stroke(c, '#f2d9a8', 2.6, () => { c.moveTo(-20, y); c.lineTo(-9, y + 3); });
      shape(c, '#c9433f', () => c.roundRect(-29, -66, 29, 10, 4));
      shape(c, '#f2e2c0', ellipse(c, 15, -38, 13), 2.2);
      shape(c, '#e0567a', ellipse(c, 15, -38, 8), 1.6);
      shape(c, '#fff', ellipse(c, 15, -38, 3), 1.2);
      stroke(c, INK, 3.5, () => { c.moveTo(8, -26); c.lineTo(4, -7); c.moveTo(22, -26); c.lineTo(26, -7); });
      break;
    case 'vez':
      shape(c, '#b9aec2', poly(c, -19, 0, -14, -76, 14, -76, 19, 0));
      stroke(c, '#8f839b', 2, () => {
        for (const [x, y] of [[-10, -18], [4, -32], [-8, -50], [5, -62], [6, -10]]) { c.moveTo(x, y); c.lineTo(x + 8, y); }
      });
      shape(c, WOOD, () => c.roundRect(-22, -90, 44, 17, 2));
      c.save();
      c.translate(0, -84);
      c.scale(0.5, 0.5);
      drawCat(c, UNIT_LOOKS.lucistnice, { t });
      c.restore();
      shape(c, WOOD, () => c.roundRect(-22, -88, 44, 14, 2));
      break;
    case 'palisada':
      drawWall(c, 1, true);
      break;
    case 'cajovna':
      shape(c, '#f3d9c2', () => c.roundRect(-27, -38, 54, 38, 3));
      earRoof(c, 35, -36, 22, '#8d6bc4');
      door(c, -12, 14, 23);
      windowAt(c, 12, -21, 6);
      shape(c, '#58b3a6', () => { c.ellipse(26, -9, 10, 8, 0, 0, 7); }, 2);
      stroke(c, '#58b3a6', 3.4, () => { c.moveTo(34, -10); c.lineTo(41, -15); });
      stroke(c, INK, 1.8, () => { c.moveTo(20, -16); c.lineTo(32, -16); });
      c.globalAlpha = 0.7;
      for (const s of [0, 1]) stroke(c, '#fff', 2.4, () => { const y = -20 - s * 2; c.moveTo(23 + s * 6, y); c.quadraticCurveTo(27 + s * 6 + Math.sin(t * 2 + s) * 2, y - 6, 23 + s * 6, y - 12); });
      c.globalAlpha = 1;
      break;
    case 'kasicka':
      shape(c, '#c9a06a', () => c.roundRect(-30, -8, 60, 8, 2));
      for (const s of [-1, 1]) shape(c, '#f2a7b8', poly(c, s * 8, -55, s * 23, -66, s * 25, -42));
      shape(c, '#f2a7b8', ellipse(c, 0, -32, 28, 25), 2.6);
      stroke(c, INK, 4.5, () => { c.moveTo(-9, -51); c.lineTo(9, -51); });
      for (const s of [-1, 1]) stroke(c, INK, 2.4, () => { c.moveTo(s * 11 - 4, -35); c.quadraticCurveTo(s * 11, -39, s * 11 + 4, -35); });
      stroke(c, INK, 1.8, () => { c.moveTo(-5, -28); c.quadraticCurveTo(-2.5, -25, 0, -28); c.quadraticCurveTo(2.5, -25, 5, -28); });
      fish(c, 1, -16, 8, '#ffd24d');
      break;
    case 'katapult': {
      const arm = -0.75 + Math.sin(t * 1.5) * 0.04;
      for (const x of [-21, 19]) {
        shape(c, WOOD_DARK, ellipse(c, x, -9, 9.5), 2.4);
        shape(c, '#e2c193', ellipse(c, x, -9, 3), 1.4);
      }
      shape(c, WOOD, () => c.roundRect(-31, -21, 62, 9, 2));
      shape(c, '#c68a4d', poly(c, -3, -20, 9, -54, 15, -54, 21, -20));
      c.save();
      c.translate(11, -46);
      c.rotate(arm);
      shape(c, WOOD, () => c.roundRect(-44, -4, 58, 8, 3));
      shape(c, '#b9aec2', ellipse(c, -42, -10, 10), 2.4);
      shape(c, WOOD_DARK, () => { c.arc(-42, -5, 12, 0, Math.PI); c.closePath(); }, 2.2);
      c.restore();
      shape(c, '#c9433f', ellipse(c, 11, -46, 4), 1.8);
      break;
    }
    case 'knihovna':
      shape(c, '#e9d6f2', () => c.roundRect(-27, -44, 54, 44, 3));
      earRoof(c, 35, -42, 24, '#4a7fb5');
      door(c, -11, 15, 25);
      // police s knihami ve výloze
      shape(c, '#fff6e6', () => c.roundRect(2, -34, 22, 22, 2), 2);
      ['#e0567a', '#58b3a6', '#ffc94d', '#8d6bc4'].forEach((col, i) => shape(c, col, () => c.rect(4.5 + i * 4.6, -31 + (i % 2) * 3, 3.6, 16 - (i % 2) * 3), 1));
      stroke(c, INK, 1.8, () => { c.moveTo(2, -14); c.lineTo(24, -14); });
      break;
    case 'kovarna': {
      shape(c, '#8f839b', () => c.rect(14, -70, 10, 30), 2.2);
      c.globalAlpha = 0.55;
      for (let i = 0; i < 3; i++) {
        const p = (t * 0.5 + i / 3) % 1;
        shape(c, '#e8e1ee', ellipse(c, 19 + Math.sin(p * 6 + i) * 4, -76 - p * 34, 5 + p * 5), 0);
      }
      c.globalAlpha = 1;
      shape(c, '#b9aec2', () => c.roundRect(-28, -42, 56, 42, 3));
      shape(c, '#6b4b3a', poly(c, -33, -40, 0, -62, 33, -40));
      // výheň
      shape(c, '#3a2238', () => { c.moveTo(-20, 0); c.lineTo(-20, -18); c.arc(-11, -18, 9, Math.PI, 0); c.lineTo(-2, 0); });
      shape(c, '#ff9a3c', ellipse(c, -11, -7, 6 + Math.sin(t * 6) * 1, 5), 0);
      // kovadlina
      shape(c, '#5b5566', poly(c, 4, -18, 30, -18, 26, -12, 20, -12, 22, 0, 10, 0, 12, -12, 6, -12));
      break;
    }
    case 'sberna':
      shape(c, WOOD, () => c.roundRect(-24, -40, 48, 40, 4));
      for (const y of [-30, -12]) stroke(c, WOOD_DARK, 3, () => { c.moveTo(-24, y); c.lineTo(24, y); });
      shape(c, '#7fd36b', () => { c.moveTo(-24, -40); c.quadraticCurveTo(-12, -54 - Math.sin(t * 3) * 3, 0, -44); c.quadraticCurveTo(12, -56, 24, -40); c.closePath(); });
      shape(c, '#7fd36b', ellipse(c, -15, -30, 4, 7), 1.6);
      shape(c, '#fff6e6', () => c.roundRect(-14, -74, 28, 17, 5));
      fish(c, 0, -65, 8, '#ffd24d');
      break;
    case 'stodola':
      shape(c, '#c9433f', poly(c, -28, 0, -28, -38, -16, -54, 16, -54, 28, -38, 28, 0));
      shape(c, '#fff6e6', poly(c, -31, -36, -17, -57, 17, -57, 31, -36, 27, -33, 15, -51, -15, -51, -27, -33), 1.8);
      shape(c, WOOD_DARK, () => c.rect(-12, -26, 24, 26), 2);
      stroke(c, '#fff6e6', 2.6, () => { c.moveTo(-12, -26); c.lineTo(12, 0); c.moveTo(12, -26); c.lineTo(-12, 0); });
      shape(c, '#ffd977', ellipse(c, 0, -40, 5), 1.8);
      break;
    case 'balista': {
      for (const x of [-20, 18]) {
        shape(c, WOOD_DARK, ellipse(c, x, -9, 9), 2.4);
        shape(c, '#e2c193', ellipse(c, x, -9, 3), 1.4);
      }
      shape(c, WOOD, () => c.roundRect(-30, -21, 60, 9, 2));
      shape(c, '#c68a4d', poly(c, -6, -20, 0, -40, 6, -20));
      c.save();
      c.translate(0, -42);
      c.rotate(-0.18);
      shape(c, WOOD, () => c.roundRect(-30, -4, 56, 8, 3));
      stroke(c, WOOD_DARK, 4.5, () => { c.moveTo(18, -24); c.quadraticCurveTo(30, 0, 18, 24); });
      stroke(c, '#f3e6cf', 1.6, () => { c.moveTo(18, -24); c.lineTo(-16, 0); c.lineTo(18, 24); });
      stroke(c, INK, 3, () => { c.moveTo(-16, 0); c.lineTo(34, 0); });
      shape(c, '#cfc6d6', poly(c, 34, -5, 44, 0, 34, 5));
      c.restore();
      break;
    }
    case 'trziste':
      shape(c, WOOD, () => c.roundRect(-30, -24, 60, 24, 2));
      stroke(c, INK, 3, () => { c.moveTo(-26, -24); c.lineTo(-26, -58); c.moveTo(26, -24); c.lineTo(26, -58); });
      for (let i = 0; i < 5; i++) {
        shape(c, i % 2 ? '#fff6e6' : '#e0567a', () => {
          c.moveTo(-34 + i * 13.6, -64); c.lineTo(-20.4 + i * 13.6, -64);
          c.lineTo(-20.4 + i * 13.6, -54); c.arc(-27.2 + i * 13.6, -54, 6.8, 0, Math.PI);
          c.closePath();
        }, 1.8);
      }
      fish(c, -13, -30, 8, '#8fb7d9');
      fish(c, 8, -30, 8, '#f2a25c');
      shape(c, '#ffd24d', ellipse(c, 22, -30, 5), 1.6);
      break;
    case 'osetrovna':
      shape(c, '#fff6e6', () => c.roundRect(-27, -42, 54, 42, 3));
      earRoof(c, 35, -40, 22, '#e0567a');
      door(c, 11, 15, 24);
      c.beginPath();
      heart(c, -10, -22, 8);
      c.fillStyle = '#e0567a';
      c.fill();
      c.lineWidth = 1.8;
      c.strokeStyle = INK;
      c.stroke();
      break;
    default:
      break;
  }
  // Hvězdička za každý stupeň.
  for (let i = 0; i < level; i++) {
    c.fillStyle = '#ffd24d';
    c.strokeStyle = INK;
    c.lineWidth = 1.8;
    star(c, 24 - i * 17, key === 'vez' ? -104 : -76, 8);
    c.fill();
    c.stroke();
  }
  c.restore();
}

/** Výzdoba, která patří před radnici a domy. Ostatní je za nimi. */
export const FRONT_DECOR: ReadonlySet<DecorKey> = new Set(['zahony', 'truhliky', 'kote']);

/** Výzdoba města z postupu. */
export const DECOR_ART: Record<DecorKey, (c: Ctx, t: number) => void> = {
  lampiony(c, t) {
    for (const s of [-1, 1]) {
      const at = (p: number): [number, number] => [s * (48 + p * 194), -100 - p * 8 + Math.sin(p * Math.PI) * 34];
      stroke(c, INK, 2.2, () => { c.moveTo(...at(0)); for (let p = 0.1; p <= 1.01; p += 0.1) c.lineTo(...at(p)); });
      ['#ffd24d', '#e0567a', '#58d3c0', '#f2a25c', '#b794e8'].forEach((col, i) => {
        const [x, y] = at(0.12 + i * 0.19);
        c.globalAlpha = 0.28 + Math.sin(t * 2 + i) * 0.06;
        shape(c, '#ffe9a0', ellipse(c, x, y + 12, 17), 0);
        c.globalAlpha = 1;
        shape(c, col, ellipse(c, x, y + 12, 8, 9.5), 2);
        stroke(c, INK, 2.4, () => { c.moveTo(x - 4, y + 2.5); c.lineTo(x + 4, y + 2.5); });
      });
    }
  },
  zahony(c) {
    for (const s of [-1, 1]) {
      for (const [from, n] of [[78, 4], [156, 4], [226, 2]] as const) {
        shape(c, '#5f9a4a', () => c.ellipse(s * (from + n * 6 - 5), 9, n * 7 + 5, 6, 0, 0, 7), 2);
        for (let i = 0; i < n; i++) {
          const x = s * (from + i * 12);
          const y = 2 - (i % 2) * 5;
          shape(c, ['#e0567a', '#ffd24d', '#ffffff', '#b794e8'][(i + n) % 4], ellipse(c, x, y, 5.4), 1.8);
          shape(c, i % 2 ? '#ffc94d' : '#fff3dc', ellipse(c, x, y, 1.9), 0);
        }
      }
    }
  },
  kasna(c, t) {
    c.translate(159, 0);
    shape(c, '#b9aec2', () => c.roundRect(-32, -18, 64, 18, 5), 2.4);
    shape(c, '#b9aec2', () => c.rect(-5, -70, 10, 54), 2.2);
    shape(c, '#cfc6d6', () => { c.moveTo(-22, -66); c.lineTo(22, -66); c.quadraticCurveTo(16, -52, 0, -52); c.quadraticCurveTo(-16, -52, -22, -66); c.closePath(); }, 2.2);
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const p = (t * 0.9 + i / 5) % 1;
        c.globalAlpha = 0.9 * (1 - p * 0.6);
        shape(c, '#a9def5', ellipse(c, s * p * 26, -86 - Math.sin(p * Math.PI) * 14 + p * p * 64, 3.6), 0);
      }
    }
    c.globalAlpha = 1;
    fish(c, 0, -82, 13, '#ffd24d');
  },
  socha(c) {
    c.translate(-159, 0);
    shape(c, '#b9aec2', () => c.roundRect(-25, -10, 50, 10, 2), 2.2);
    shape(c, '#cfc6d6', () => c.rect(-19, -54, 38, 44), 2.2);
    paw(c, 0, -32, 7, '#e0a92b');
    c.translate(0, -54);
    c.scale(0.86, 0.86);
    const gold = { hair: '#ffd24d', eye: '#b5791f', outfit: '#f0b63a', trim: '#ffe9a0', gear: 'sword', style: 'bob' } as const;
    drawCat(c, gold, { t: 0.4 });
  },
  balon(c, t) {
    c.translate(-470 + Math.sin(t * 0.12) * 60, -330 + Math.sin(t * 0.7) * 8);
    stroke(c, INK, 2, () => { for (const s of [-1, 1]) { c.moveTo(s * 22, 28); c.lineTo(s * 9, 62); } });
    shape(c, WOOD, () => c.roundRect(-12, 60, 24, 17, 4), 2.4);
    for (const s of [-1, 1]) shape(c, '#f2a25c', poly(c, s * 12, -34, s * 36, -56, s * 40, -18), 2.6);
    shape(c, '#f2a25c', () => { c.moveTo(-18, 34); c.bezierCurveTo(-58, 2, -46, -46, 0, -46); c.bezierCurveTo(46, -46, 58, 2, 18, 34); c.closePath(); }, 2.8);
    shape(c, '#fff3dc', () => { c.moveTo(-8, 34); c.bezierCurveTo(-24, 2, -20, -40, 0, -46); c.bezierCurveTo(20, -40, 24, 2, 8, 34); c.closePath(); }, 2);
    for (const s of [-1, 1]) stroke(c, INK, 3, () => { c.moveTo(s * 11 - 5, -8); c.quadraticCurveTo(s * 11, -14, s * 11 + 5, -8); });
    stroke(c, INK, 2.2, () => { c.moveTo(-6, 2); c.quadraticCurveTo(-3, 6, 0, 2); c.quadraticCurveTo(3, 6, 6, 2); });
  },
  truhliky(c, t) {
    for (const s of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x = s * 38 - 12 + i * 6;
        const y = -31 - (i % 2) * 4 + Math.sin(t * 1.6 + i + s) * 0.6;
        shape(c, '#5f9a4a', ellipse(c, x, y + 4, 4.6), 1.4);
        shape(c, ['#e0567a', '#ffffff', '#ffd24d'][(i + (s > 0 ? 1 : 0)) % 3], ellipse(c, x, y, 3.8), 1.5);
      }
      shape(c, WOOD, () => c.roundRect(s * 38 - 16, -27, 32, 9, 2), 2);
      shape(c, '#5f9a4a', ellipse(c, s * 38 - 10, -20, 2.6, 5), 1.2);
      shape(c, '#5f9a4a', ellipse(c, s * 38 + 9, -19, 2.6, 6), 1.2);
    }
  },
  kote(c, t) {
    c.translate(-41, -109);
    const breath = Math.sin(t * 1.4) * 0.7;
    stroke(c, INK, 7.6, () => { c.moveTo(11, 1); c.quadraticCurveTo(21, 1, 17, 12); });
    stroke(c, '#f2a25c', 4, () => { c.moveTo(11, 1); c.quadraticCurveTo(21, 1, 17, 12); });
    shape(c, '#f2a25c', () => c.ellipse(2, -5 - breath / 2, 15, 9.5 + breath, 0, 0, 7), 2);
    for (const x of [1, 6, 11]) stroke(c, '#c9743a', 2, () => { c.moveTo(x, -13 - breath); c.lineTo(x + 1.5, -8); });
    for (const s of [-1, 1]) shape(c, '#f2a25c', poly(c, -10 + s * 2, -9, -10 + s * 8, -16, -10 + s * 8.5, -5), 1.8);
    shape(c, '#f2a25c', ellipse(c, -10, -3, 9, 7.5), 2);
    for (const s of [-1, 1]) stroke(c, INK, 1.5, () => { c.moveTo(-10 + s * 4 - 2, -4); c.quadraticCurveTo(-10 + s * 4, -2, -10 + s * 4 + 2, -4); });
    shape(c, '#e0567a', ellipse(c, -10, -0.5, 1.3), 0);
    // chrápe
    const p = (t * 0.35) % 1;
    c.globalAlpha = 0.9 * Math.sin(p * Math.PI);
    stroke(c, '#fff6e0', 2.2, () => { const x = -24 - p * 7; const y = -16 - p * 16; c.moveTo(x, y); c.lineTo(x + 7, y); c.lineTo(x, y + 7); c.lineTo(x + 7, y + 7); });
    c.globalAlpha = 1;
  },
  skrabadlo(c, t) {
    c.translate(93, 0);
    shape(c, '#c9a06a', () => c.roundRect(-30, -8, 60, 8, 3), 2.4);
    shape(c, '#e2c193', () => c.rect(-7, -152, 14, 145), 2.4);
    for (let y = -146; y < -10; y += 8) stroke(c, WOOD, 2.2, () => { c.moveTo(-7, y); c.lineTo(7, y + 4); });
    // domeček a plošinky
    shape(c, '#8d6bc4', () => c.roundRect(-24, -112, 48, 34, 7), 2.4);
    shape(c, INK, ellipse(c, 0, -95, 11), 0);
    for (const s of [-1, 1]) shape(c, '#ffd24d', ellipse(c, s * 4, -96, 2.2), 0);
    shape(c, '#e0567a', () => c.roundRect(-34, -120, 46, 8, 4), 2.2);
    shape(c, '#e0567a', () => c.roundRect(-27, -160, 54, 9, 4), 2.2);
    // klubíčko na provázku
    const swing = Math.sin(t * 1.8) * 5;
    stroke(c, INK, 1.8, () => { c.moveTo(22, -152); c.lineTo(22 + swing, -130); });
    yarn(c, 22 + swing, -124, 7, '#58b3a6');
    c.translate(-3, -160);
    c.scale(0.5, 0.5);
    drawCat(c, UNIT_LOOKS.ulicnice, { t });
  },
  drak(c, t) {
    c.translate(470 + Math.sin(t * 0.4) * 26, -322 + Math.sin(t * 0.9) * 12);
    c.rotate(-0.35 + Math.sin(t * 0.9 + 1) * 0.09);
    stroke(c, 'rgba(58,34,56,.6)', 1.6, () => { c.moveTo(0, 6); c.quadraticCurveTo(-40, 70, -150, 130); });
    // ocas z mašliček
    const tail = (p: number): [number, number] => [-46 - p * 62, 6 + p * 26 + Math.sin(t * 3 + p * 6) * 7];
    stroke(c, INK, 2, () => { c.moveTo(-40, 4); for (let p = 0; p <= 1; p += 0.1) c.lineTo(...tail(p)); });
    ['#58d3c0', '#ffd24d', '#b794e8'].forEach((col, i) => {
      const [x, y] = tail(0.3 + i * 0.33);
      for (const s of [-1, 1]) shape(c, col, poly(c, x, y, x + s * 8, y - 6, x + s * 8, y + 6), 1.6);
    });
    fish(c, 4, 0, 40, '#e0567a');
    shape(c, '#fff3dc', () => { c.moveTo(14, -22); c.quadraticCurveTo(4, 0, 14, 22); c.quadraticCurveTo(-6, 18, -8, 0); c.quadraticCurveTo(-6, -18, 14, -22); c.closePath(); }, 2);
    shape(c, '#ffffff', ellipse(c, 24, -6, 6), 1.8);
    shape(c, INK, ellipse(c, 25.5, -6, 2.6), 0);
  },
  duha(c) {
    c.globalAlpha = 0.5;
    ['#e0567a', '#f2a25c', '#ffd24d', '#7fd36b', '#6fb7e8', '#b794e8'].forEach((col, i) =>
      stroke(c, col, 10, () => c.ellipse(0, 0, 246 - i * 9.5, 288 - i * 9.5, 0, Math.PI, 0)));
    c.globalAlpha = 1;
  },
};

/** Hradba; health 0 = trosky. */
export function drawWall(c: Ctx, health: number, outer: boolean): void {
  c.save();
  c.lineJoin = c.lineCap = 'round';
  if (health <= 0) {
    for (const [x, y, r] of [[-16, 0, 0.5], [4, -2, -0.3], [16, 1, 1.1], [-4, -8, 0.1]]) {
      c.save();
      c.translate(x, y);
      c.rotate(r);
      shape(c, outer ? WOOD : '#a89db3', () => c.roundRect(-14, -9, 28, 10, 2));
      c.restore();
    }
    c.restore();
    return;
  }
  if (outer) {
    for (let i = -2; i <= 2; i++) {
      const tall = -78 - (i % 2 ? 6 : 0);
      shape(c, i % 2 ? WOOD : '#c68a4d', poly(c, i * 9 - 5, 0, i * 9 - 5, tall, i * 9, tall - 13, i * 9 + 5, tall, i * 9 + 5, 0));
    }
    for (const y of [-24, -58]) shape(c, WOOD_DARK, () => c.roundRect(-25, y - 4, 50, 8, 2));
  } else {
    shape(c, '#b9aec2', poly(c, -18, 0, -15, -92, 15, -92, 18, 0), 2.6);
    shape(c, '#cfc6d6', () => c.roundRect(-21, -104, 42, 16, 2), 2.4);
    for (const x of [-21, -6, 9]) shape(c, '#cfc6d6', () => c.roundRect(x, -115, 12, 13, 2), 2.2);
    stroke(c, '#8f839b', 2, () => {
      for (const [x, y] of [[-12, -18], [2, -34], [-10, -52], [3, -70], [4, -12], [-9, -80]]) { c.moveTo(x, y); c.lineTo(x + 9, y); }
    });
    shape(c, '#ffc94d', () => { c.moveTo(-8, -86); c.lineTo(8, -86); c.lineTo(8, -62); c.lineTo(0, -54); c.lineTo(-8, -62); c.closePath(); }, 1.8);
    paw(c, 0, -72, 4.4, '#b8412f');
  }
  if (health < 0.67) stroke(c, INK, 2.2, () => { c.moveTo(-12, -86); c.lineTo(-4, -72); c.lineTo(-10, -62); c.lineTo(2, -44); });
  if (health < 0.34) stroke(c, INK, 2.2, () => { c.moveTo(13, -60); c.lineTo(3, -42); c.lineTo(10, -30); c.lineTo(-6, -8); });
  c.restore();
}

// ---------- Drobnosti ----------

function star(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const q = i % 2 ? r * 0.45 : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath();
}

function heart(c: Ctx, x: number, y: number, r: number): void {
  c.moveTo(x, y + r);
  c.bezierCurveTo(x - r * 1.7, y - r * 0.2, x - r * 0.7, y - r * 1.4, x, y - r * 0.4);
  c.bezierCurveTo(x + r * 0.7, y - r * 1.4, x + r * 1.7, y - r * 0.2, x, y + r);
}

export function fish(c: Ctx, x: number, y: number, r: number, color: string): void {
  shape(c, color, () => {
    c.moveTo(x + r, y);
    c.quadraticCurveTo(x + r * 0.1, y - r * 0.95, x - r * 0.65, y - r * 0.1);
    c.lineTo(x - r * 1.25, y - r * 0.55);
    c.lineTo(x - r * 1.25, y + r * 0.55);
    c.lineTo(x - r * 0.65, y + r * 0.1);
    c.quadraticCurveTo(x + r * 0.1, y + r * 0.95, x + r, y);
  }, Math.max(1.2, r * 0.17));
  shape(c, INK, ellipse(c, x + r * 0.5, y - r * 0.14, r * 0.12), 0);
}

export function paw(c: Ctx, x: number, y: number, r: number, color: string): void {
  shape(c, color, ellipse(c, x, y + r * 0.35, r * 0.85, r * 0.7), 0);
  for (const [dx, dy] of [[-0.95, -0.35], [-0.35, -0.85], [0.35, -0.85], [0.95, -0.35]]) {
    shape(c, color, ellipse(c, x + dx * r, y + dy * r, r * 0.3, r * 0.38), 0);
  }
}

export function yarn(c: Ctx, x: number, y: number, r: number, color: string, spin = 0): void {
  shape(c, color, ellipse(c, x, y, r), Math.max(2, r * 0.12));
  c.save();
  c.translate(x, y);
  c.rotate(spin);
  c.globalAlpha = 0.55;
  for (const k of [-0.5, 0, 0.5]) stroke(c, '#fff', Math.max(1.2, r * 0.09), () => c.ellipse(k * r * 0.4, 0, r * 0.75, r * 0.4, 0.8 + k, 0, 3.4));
  c.restore();
}

const ICON: Partial<Record<CardKey, (c: Ctx) => void>> = {
  brigada(c) {
    stroke(c, INK, 8, () => { c.moveTo(22, -76); c.lineTo(-8, -30); });
    stroke(c, '#c99a5b', 4.5, () => { c.moveTo(22, -76); c.lineTo(-8, -30); });
    shape(c, '#f2c14e', poly(c, -18, -40, 2, -26, -8, -2, -38, -18));
    stroke(c, '#b5793f', 2, () => { c.moveTo(-14, -30); c.lineTo(-27, -13); c.moveTo(-7, -26); c.lineTo(-17, -8); });
    fish(c, 24, -20, 13, '#8fb7d9');
  },
  trh(c) {
    c.translate(0, -2);
    c.scale(1.2, 1.2);
    drawBuilding(c, 'rybarna', 0);
  },
  dane(c) {
    shape(c, '#c99a5b', () => { c.moveTo(-11, -56); c.bezierCurveTo(-46, -34, -40, -2, 0, -2); c.bezierCurveTo(40, -2, 46, -34, 11, -56); c.closePath(); });
    shape(c, '#c99a5b', poly(c, -11, -56, -18, -72, 0, -66, 18, -72, 11, -56));
    stroke(c, '#b8412f', 5, () => { c.moveTo(-12, -56); c.lineTo(12, -56); });
    fish(c, 2, -28, 17, '#ffd24d');
  },
  slofik(c) {
    shape(c, '#e0567a', () => c.ellipse(0, -10, 42, 12, 0, 0, 7));
    shape(c, '#f0883e', () => c.ellipse(0, -24, 30, 17, 0, 0, 7));
    shape(c, '#f0883e', poly(c, -28, -34, -27, -50, -16, -41));
    shape(c, '#f0883e', poly(c, -14, -42, -6, -54, -3, -39));
    stroke(c, INK, 2, () => { c.moveTo(-23, -27); c.quadraticCurveTo(-20, -24, -17, -27); c.moveTo(-11, -27); c.quadraticCurveTo(-8, -24, -5, -27); });
    c.fillStyle = '#fff6e6';
    c.font = '800 22px "Baloo 2 Variable", sans-serif';
    c.fillText('Z', 10, -50);
    c.font = '800 15px "Baloo 2 Variable", sans-serif';
    c.fillText('z', 27, -62);
  },
  santa(c) {
    stroke(c, INK, 6, () => { c.moveTo(0, -2); c.quadraticCurveTo(3, -36, 0, -60); });
    stroke(c, '#59a94a', 3, () => { c.moveTo(0, -2); c.quadraticCurveTo(3, -36, 0, -60); });
    for (const [x, y, a] of [[-16, -22, -0.5], [17, -28, 0.5], [-14, -46, -0.6], [15, -50, 0.6]]) {
      shape(c, '#78c95c', () => c.ellipse(x, y, 16, 8, a, 0, 7));
    }
    for (const [x, y] of [[0, -64], [-6, -72], [6, -73], [0, -82]]) shape(c, '#b794e8', ellipse(c, x, y, 5.5), 1.8);
  },
  klubicko(c) {
    stroke(c, '#e0567a', 4, () => { c.moveTo(20, -8); c.bezierCurveTo(50, -2, 30, 4, -44, -2); });
    yarn(c, 0, -36, 30, '#e0567a');
  },
  mnau(c) {
    c.save();
    c.translate(-18, 2);
    drawCat(c, UNIT_LOOKS.drapalka, { t: 0 });
    c.restore();
    for (let i = 0; i < 3; i++) stroke(c, '#ffd24d', 4.5, () => c.arc(-2, -46, 18 + i * 11, -0.6, 0.6));
  },
  oprava(c) {
    c.save();
    c.translate(-12, 0);
    c.scale(0.72, 0.72);
    drawWall(c, 0.5, false);
    c.restore();
    c.translate(22, -30);
    c.rotate(0.5);
    stroke(c, INK, 8, () => { c.moveTo(0, 26); c.lineTo(0, -16); });
    stroke(c, '#c99a5b', 4.5, () => { c.moveTo(0, 26); c.lineTo(0, -16); });
    shape(c, '#aab2c5', () => c.roundRect(-16, -28, 32, 15, 3));
  },
  prehlidka(c) {
    for (const [x, look] of [[-30, 'stitonoska'], [26, 'lucistnice'], [-3, 'drapalka']] as const) {
      c.save();
      c.translate(x, x === -3 ? 2 : -4);
      c.scale(0.78, 0.78);
      drawCat(c, UNIT_LOOKS[look], { t: 0.4 });
      c.restore();
    }
    fish(c, 48, -70, 11, '#ffd24d');
  },
  svacinka(c) {
    shape(c, '#5b8fc7', () => { c.moveTo(-40, -30); c.lineTo(40, -30); c.lineTo(30, -3); c.quadraticCurveTo(0, 2, -30, -3); c.closePath(); });
    shape(c, '#8a5730', ellipse(c, 0, -31, 40, 9));
    fish(c, -10, -44, 19, '#f2a25c');
    fish(c, 17, -38, 14, '#8fb7d9');
    paw(c, 0, -15, 7, '#fff3dc');
    shape(c, '#58d3c0', () => heart(c, 26, -70, 11));
  },
  smetana(c) {
    shape(c, '#fffaf0', () => { c.ellipse(-12, -7, 42, 8, 0, 0, 7); });
    c.save();
    c.translate(20, -34);
    c.rotate(-1);
    shape(c, '#cfe0ee', () => { c.moveTo(-17, 24); c.lineTo(-17, -10); c.quadraticCurveTo(-16, -18, -9, -22); c.lineTo(-9, -32); c.lineTo(9, -32); c.lineTo(9, -22); c.quadraticCurveTo(16, -18, 17, -10); c.lineTo(17, 24); c.closePath(); });
    stroke(c, '#5b8fc7', 4, () => { c.moveTo(-15, -2); c.lineTo(15, -2); });
    c.restore();
    shape(c, '#fffaf0', () => { c.moveTo(-9, -55); c.quadraticCurveTo(-30, -40, -27, -8); c.lineTo(-9, -8); c.quadraticCurveTo(-14, -30, -2, -42); c.closePath(); });
  },
  najem(c) {
    put(c, -14, 0, 1.1, () => drawBuilding(c, 'domek', 0.4));
    c.translate(32, -34);
    c.rotate(0.35);
    stroke(c, INK, 8, () => { c.moveTo(0, 2); c.lineTo(0, 30); c.moveTo(0, 20); c.lineTo(9, 20); c.moveTo(0, 28); c.lineTo(9, 28); });
    stroke(c, '#ffc94d', 4.4, () => { c.moveTo(0, 2); c.lineTo(0, 30); c.moveTo(0, 20); c.lineTo(9, 20); c.moveTo(0, 28); c.lineTo(9, 28); });
    stroke(c, INK, 8.4, ellipse(c, 0, -8, 9));
    stroke(c, '#ffc94d', 4.6, ellipse(c, 0, -8, 9));
  },
  salva(c) {
    put(c, -26, 0, 0.66, () => drawBuilding(c, 'vez', 0.4));
    for (const [x, y] of [[-2, -62], [4, -44], [0, -26]]) {
      stroke(c, INK, 5, () => { c.moveTo(x, y); c.lineTo(x + 38, y + 7); });
      stroke(c, '#fff0c2', 2.2, () => { c.moveTo(x, y); c.lineTo(x + 38, y + 7); });
      shape(c, '#aab2c5', poly(c, x + 49, y + 9, x + 37, y + 1, x + 35, y + 12), 1.8);
    }
  },
  ohnostroj(c) {
    for (const [x, y, r, col] of [[-20, -62, 22, '#e0567a'], [24, -70, 17, '#ffd24d'], [16, -32, 19, '#58d3c0']] as const) {
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5;
        const ray = () => { c.moveTo(x + Math.cos(a) * r * 0.35, y + Math.sin(a) * r * 0.35); c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); };
        stroke(c, INK, 5.4, ray);
        stroke(c, col, 3, ray);
      }
    }
    stroke(c, INK, 4, () => { c.moveTo(-32, 0); c.lineTo(-25, -22); });
    shape(c, '#c9433f', poly(c, -33, -20, -18, -16, -22, -32), 1.8);
  },
  mesec(c) {
    stroke(c, '#fff0c2', 5, () => { c.moveTo(-50, -74); c.quadraticCurveTo(-30, -76, -18, -62); c.moveTo(-52, -54); c.quadraticCurveTo(-40, -55, -30, -46); });
    put(c, 20, 0, 0.62, () => drawSlime(c, 'velky', { t: 0.4, moving: false }));
    c.translate(-20, -50);
    c.rotate(0.6);
    shape(c, '#c99a5b', () => { c.moveTo(-6, -15); c.bezierCurveTo(-26, -2, -20, 19, 0, 19); c.bezierCurveTo(20, 19, 26, -2, 6, -15); c.closePath(); }, 2.6);
    shape(c, '#c99a5b', poly(c, -6, -15, -10, -25, 0, -21, 10, -25, 6, -15), 2.2);
    stroke(c, '#b8412f', 4, () => { c.moveTo(-7, -15); c.lineTo(7, -15); });
    fish(c, 1, 4, 10, '#ffd24d');
  },
  obchod(c) {
    for (const [x, n] of [[-28, 2], [20, 5]] as const) {
      for (let i = 0; i < n; i++) {
        shape(c, '#e0a92b', ellipse(c, x, -7 - i * 10, 19, 7), 2);
        shape(c, '#ffd24d', ellipse(c, x, -10 - i * 10, 19, 7), 2);
      }
    }
    fish(c, -28, -21, 10, '#e09a1a');
    fish(c, 20, -51, 10, '#e09a1a');
    stroke(c, INK, 8, () => { c.moveTo(-32, -44); c.lineTo(-12, -70); c.moveTo(-26, -71); c.lineTo(-11, -71); c.lineTo(-12, -56); });
    stroke(c, '#78c95c', 4.4, () => { c.moveTo(-32, -44); c.lineTo(-12, -70); c.moveTo(-26, -71); c.lineTo(-11, -71); c.lineTo(-12, -56); });
  },
  ozvena(c) {
    for (let i = 2; i >= 0; i--) {
      c.globalAlpha = 1 - i * 0.28;
      c.save();
      c.translate(-18 + i * 19, -4 - i * 5);
      c.rotate(-0.16 + i * 0.15);
      shape(c, '#b794e8', () => c.roundRect(-20, -62, 40, 58, 6), 2.6);
      shape(c, '#ffd24d', () => star(c, 0, -33, 12), 2);
      c.restore();
    }
    c.globalAlpha = 1;
  },
  rozkaz(c) {
    shape(c, '#fff3d6', () => c.roundRect(-28, -72, 56, 64, 3));
    shape(c, '#e9d3a2', () => c.roundRect(-34, -80, 68, 12, 6));
    shape(c, '#e9d3a2', () => c.roundRect(-34, -12, 68, 12, 6));
    paw(c, 0, -42, 15, '#b8412f');
  },
  sul(c) {
    c.save();
    c.translate(6, -44);
    c.rotate(2.5);
    shape(c, '#dcecf4', poly(c, -15, 24, -12, -14, 12, -14, 15, 24));
    shape(c, '#aab2c5', () => { c.moveTo(-13, -14); c.quadraticCurveTo(0, -34, 13, -14); c.closePath(); });
    c.restore();
    for (const [x, y] of [[-20, -18], [-28, -8], [-12, -6], [-8, -18], [-32, -22], [-20, -4], [0, -8]]) {
      shape(c, '#fff', () => c.rect(x - 2.5, y - 2.5, 5, 5), 1.4);
    }
  },
};

const STRANGERS = {
  toulava: { hair: '#8d8793', eye: '#e0a92b', outfit: '#6b5a4a', trim: '#a08a6a', gear: 'none', style: 'short' },
  matka: { hair: '#b5793f', eye: '#4f9d45', outfit: '#7d8f5a', trim: '#e9d8a6', gear: 'none', style: 'bob' },
  dcera: { hair: '#e9b27a', eye: '#3f74c4', outfit: '#c97a8a', trim: '#fff0dc', gear: 'none', style: 'twins' },
  veteranka: { hair: '#d9dbe4', eye: '#3f74c4', outfit: '#6b3b45', trim: '#c3cad8', gear: 'sword', style: 'long' },
  kovarka: { hair: '#5a3b3b', eye: '#d98f1f', outfit: '#6f5b4d', trim: '#e0853b', gear: 'hammer', style: 'pony' },
  rybarka: { hair: '#4f6f8f', eye: '#4f9d45', outfit: '#2f9aa0', trim: '#fff6e6', gear: 'none', style: 'pony' },
} satisfies Record<string, Look>;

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
};

function put(c: Ctx, x: number, y: number, k: number, f: () => void): void {
  c.save();
  c.translate(x, y);
  c.scale(k, k);
  f();
  c.restore();
}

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

/** Obrázek karty doprostřed plochy w × h. */
export function drawCardArt(c: Ctx, key: CardKey, w: number, h: number, up = false): void {
  c.save();
  c.lineJoin = c.lineCap = 'round';
  c.translate(w / 2, h - 5);
  const k = (h - 10) / 92;
  c.scale(k, k);
  if (isUnit(key)) drawCat(c, UNIT_LOOKS[key], { t: 0.4, up });
  else if (ICON[key]) ICON[key]!(c);
  else {
    const s = key === 'vez' ? 0.68 : key === 'palisada' || key === 'kovarna' ? 0.9 : 1.2;
    c.scale(s, s);
    drawBuilding(c, key, 0.4);
  }
  c.restore();
}
