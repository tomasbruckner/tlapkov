// Skryté vtípky na bojišti: kde jsou, co se po kliknutí stane a jak vypadají.
// Na klik přijdou na řadu poslední, až po kartách, šipkách, obránkyních a budovách (viz controls.ts). Na hru nemají vliv.
import { tr } from '../i18n.ts';
import type { DecorKey, LeaderKey } from '../sim/data.ts';
import { INK, LEADER_LOOKS, drawCat, drawSlime, ellipse, fish, heart, poly, shape, stroke } from './art.ts';
import type { Ctx } from './art.ts';
import type { Box, Sprites } from './sprites.ts';

export type JokeKey = 'mrak' | 'spacka' | 'studna' | 'ukazatel' | 'radnice' | 'obyvatelka' | 'rybka' | 'kote';

export interface Joke {
  /** Co se postupně ozve, pořád dokola. */
  lines: string[];
  sound: 'meow' | 'click';
  /** Jak dlouho je kliknutí vidět. */
  seconds: number;
  /** Jen s touhle výzdobou města. */
  needs?: DecorKey;
}

export const JOKES: Record<JokeKey, Joke> = {
  mrak: { lines: [tr('Mňau… totiž, fouká.'), tr('Jsem beránek. Vážně.'), tr('Vrrr. To byl hrom.')], sound: 'meow', seconds: 3.6 },
  spacka: { lines: [tr('Ještě pět minut…'), tr('Mám volno. Asi od narození.'), tr('Slizy? Vzbuď mě až na oběd.')], sound: 'meow', seconds: 3 },
  studna: { lines: [tr('Tady dole nikdo není!'), tr('Jsem jen hodně hustá voda.'), tr('Já jsem ten hodný. Psst.')], sound: 'click', seconds: 2.4 },
  ukazatel: { lines: [tr('Bažina: pěšky den, plazením týden.'), tr('Kdo ten ukazatel otočil? Já ne.'), tr('Slizům vstup zakázán. Číst ale neumí.')], sound: 'click', seconds: 3 },
  radnice: { lines: [tr('Úřední hodiny: od šlofíku do šlofíku.'), tr('Razítko je na obědě.'), tr('Klepeš potřetí. Děláme, že spíme.')], sound: 'click', seconds: 3 },
  obyvatelka: { lines: [tr('Mňau?'), tr('Daně už jsem platila!'), tr('Nešťouchat, já tady bydlím.')], sound: 'meow', seconds: 1 },
  rybka: { lines: [tr('Blub! Nejsem na prodej!'), tr('Jsem zlatá. Přání plním jen v úterý.')], sound: 'click', seconds: 1, needs: 'kasna' },
  kote: { lines: [tr('Vrrr…'), tr('Ten mrak by šel kousnout.')], sound: 'meow', seconds: 2.4, needs: 'kote' },
};

/** Místa ve světových jednotkách, y je střed. Všechno je mimo řadu budov, u země nebo na kopci za bojištěm. */
export const SPOTS = {
  spacka: { x: -340, y: -125, r: 24 },
  studna: { x: 360, y: -152, r: 26 },
  ukazatel: { x: -690, y: -34, r: 26 },
  rybka: { x: 159, y: -84, r: 20 },
  kote: { x: -41, y: -114, r: 18 },
} as const;
const FINGER = 22; // nejmenší poloměr v bodech obrazovky, ať se trefí i prst

/** Mraky plují přes celou oblohu. Poloha je v bodech obrazovky. */
export const CLOUDS = 5;
export function cloud(i: number, t: number, W: number, ground: number): { x: number; y: number; w: number } {
  return {
    w: 90 + (i % 3) * 40,
    x: ((t * (5 + i * 1.5) + i * 390) % (W + 400)) - 200,
    y: ground * (0.2 + ((i * 37) % 40) / 120),
  };
}

/** Kam se kliklo a co je zrovna na bojišti. */
export interface Click {
  /** Body obrazovky. */
  px: number; py: number;
  /** Světové jednotky. */
  x: number; y: number;
  /** Kolik bodů obrazovky má světová jednotka. */
  S: number;
  W: number; ground: number; t: number;
  decors: readonly DecorKey[];
  folk: readonly { x: number }[];
}

/** Co se našlo. Bublina patří nad bod x, y (světové jednotky), u mraku pod něj. */
export interface Found { key: JokeKey; i: number; x: number; y: number; below?: boolean }

/** Vtípek pod kurzorem, nebo null. Co je vpředu, má přednost. */
export function jokeAt(q: Click): Found | null {
  const near = (o: { x: number; y: number; r: number }) => Math.hypot(q.x - o.x, q.y - o.y) < Math.max(o.r, FINGER / q.S);
  const i = q.folk.findIndex((r) => Math.abs(q.x - r.x) < Math.max(11, 12 / q.S) && q.y > -44 && q.y < 18);
  if (i >= 0) return { key: 'obyvatelka', i, x: q.folk[i].x, y: -50 };
  for (const key of ['kote', 'rybka', 'spacka', 'studna', 'ukazatel'] as const) {
    const { needs } = JOKES[key];
    if ((!needs || q.decors.includes(needs)) && near(SPOTS[key])) return { key, i: 0, x: SPOTS[key].x, y: SPOTS[key].y - 28 };
  }
  if (q.y < 4 && q.y > (Math.abs(q.x) < 30 ? -160 : -84) && Math.abs(q.x) < 60) return { key: 'radnice', i: 0, x: 38, y: -60 };
  for (let n = 0; n < CLOUDS; n++) {
    const c = cloud(n, q.t, q.W, q.ground);
    if (Math.abs(q.px - c.x) < c.w * 0.8 && Math.abs(q.py - c.y) < Math.max(FINGER, c.w * 0.22)) {
      return { key: 'mrak', i: n, x: (c.x - q.W / 2) / q.S, y: (c.y + c.w * 0.16 - q.ground) / q.S, below: true };
    }
  }
  return null;
}

type C = Ctx;
const WELL: Box = { left: -34, top: -74, right: 34, bottom: 8 };
const NAP: Box = { left: -34, top: -40, right: 34, bottom: 8 };
const FUR = '#8d8793';

export class Jokes {
  /** Kolikrát se na co kliklo, před kolika sekundami naposledy a na který kus (mrak). */
  private hits = new Map<JokeKey, { n: number; age: number; i: number }>();

  clear(): void { this.hits.clear(); }

  step(dt: number): void { for (const h of this.hits.values()) h.age += dt; }

  /** Spustí vtípek a vrátí, co se při něm řekne. */
  hit({ key, i }: Found): string {
    const n = (this.hits.get(key)?.n ?? 0) + 1;
    this.hits.set(key, { n, age: 0, i });
    const { lines } = JOKES[key];
    return lines[(n - 1) % lines.length];
  }

  /** Jak daleko vtípek je: 0 právě začal, 1 a víc nic neběží. */
  private p(key: JokeKey): number { return (this.hits.get(key)?.age ?? Infinity) / JOKES[key].seconds; }

  /** Mrak, na který se kliklo, je na chvíli kočka. Kreslí se v bodech obrazovky, hned po mracích. */
  drawSky(c: C, t: number, W: number, ground: number): void {
    const p = this.p('mrak');
    if (p >= 1) return;
    const { x, y, w } = cloud(this.hits.get('mrak')!.i, t, W, ground);
    const at = x - w * 0.25;
    c.save();
    c.globalAlpha = Math.min(1, p * 8, (1 - p) * 5);
    c.fillStyle = '#ffe9da';
    for (const s of [-1, 1]) {
      c.beginPath();
      poly(c, at + s * w * 0.1, y - w * 0.2, at + s * w * 0.27, y - w * 0.36, at + s * w * 0.31, y - w * 0.13)();
      c.fill();
    }
    c.beginPath();
    ellipse(c, at, y - w * 0.1, w * 0.36, w * 0.17)();
    c.fill();
    c.lineCap = 'round';
    for (const s of [-1, 1]) stroke(c, INK, 2.4, () => { const e = at + s * w * 0.14; c.moveTo(e - w * 0.05, y - w * 0.13); c.quadraticCurveTo(e, y - w * 0.08, e + w * 0.05, y - w * 0.13); });
    stroke(c, INK, 2, () => { c.moveTo(at - w * 0.04, y - w * 0.07); c.quadraticCurveTo(at - w * 0.02, y - w * 0.04, at, y - w * 0.07); c.quadraticCurveTo(at + w * 0.02, y - w * 0.04, at + w * 0.04, y - w * 0.07); });
    c.restore();
  }

  /** Kopce a okraj cesty, za vším ostatním. */
  drawFar(c: C, t: number, still: boolean, sprites: Sprites): void {
    const put = (key: 'spacka' | 'studna' | 'ukazatel', down: number, f: () => void) => {
      c.save();
      c.lineJoin = c.lineCap = 'round';
      c.translate(SPOTS[key].x, SPOTS[key].y + down);
      f();
      c.restore();
    };
    const nap = this.p('spacka');
    put('spacka', 8, () => {
      if (nap < 1) napper(c, t, true, still ? 0 : Math.sin(Math.min(1, nap * 4) * Math.PI) * 5);
      else sprites.hold(c, 'spacka', '', still ? 1 : 10, NAP, (o) => napper(o, t, false, 0));
    });
    const dip = this.p('studna');
    put('studna', 22, () => {
      if (dip < 1) well(c, t, still ? 1 : Math.min(1, Math.sin(dip * Math.PI) * 1.8), true);
      // Jednou za čas vykoukne sám, jen po oči.
      else sprites.hold(c, 'studna', '', still ? 1 : 12, WELL, (o) => well(o, t, still ? 0.3 : Math.max(0, Math.sin(t * 0.55) * 4 - 3) * 0.42, false));
    });
    const turn = this.p('ukazatel');
    put('ukazatel', 34, () => {
      const n = this.hits.get('ukazatel')?.n ?? 0;
      const to = n % 2 ? 1 : -1;
      sign(c, turn < 0.2 && !still ? -to * Math.cos((turn / 0.2) * Math.PI) : to);
    });
  }

  /** Radnice a výzdoba, hned po městě. */
  drawTown(c: C, t: number, still: boolean, leader: LeaderKey): void {
    const knock = this.p('radnice');
    if (knock < 1) {
      c.save();
      c.translate(38, -42);
      c.beginPath();
      c.arc(0, 0, 9, 0, 7);
      c.fillStyle = '#ffe9a0';
      c.fill();
      c.clip();
      const up = still ? 1 : Math.min(1, Math.sin(knock * Math.PI) * 2.4);
      c.translate(-1.5, 24 + (1 - up) * 20);
      c.scale(0.44, 0.44);
      drawCat(c, LEADER_LOOKS[leader], { t });
      c.restore();
      stroke(c, INK, 2.2, ellipse(c, 38, -42, 10));
    }
    const jump = this.p('rybka');
    if (jump < 1) {
      c.save();
      c.translate(159 - 24 + jump * 48, -78 - Math.sin(jump * Math.PI) * (still ? 22 : 46));
      c.rotate(still ? 0 : -0.9 + jump * 1.8);
      fish(c, 0, 0, 10, '#ffc94d');
      c.restore();
    }
    const purr = this.p('kote');
    if (purr < 1) {
      for (let i = 0; i < 3; i++) {
        const q = still ? 0.5 : (purr * 1.6 - i * 0.2);
        if (q <= 0 || q >= 1) continue;
        c.globalAlpha = Math.sin(q * Math.PI);
        shape(c, '#ff9fc0', () => heart(c, -52 + i * 12, -126 - q * 22, 5), 1.6);
        c.globalAlpha = 1;
      }
    }
  }
}

/** Šedá kočka stočená na kopci. Vzbuzená otevře jedno oko. */
function napper(c: C, t: number, awake: boolean, hop: number): void {
  const breath = Math.sin(t * 1.4) * 0.8;
  c.translate(0, -hop);
  shape(c, FUR, () => c.ellipse(4, -9 - breath / 2, 19, 11 + breath, 0, 0, 7), 2);
  stroke(c, INK, 8, () => { c.moveTo(20, -4); c.quadraticCurveTo(14, 2, -4, 0); });
  stroke(c, FUR, 4.6, () => { c.moveTo(20, -4); c.quadraticCurveTo(14, 2, -4, 0); });
  for (const s of [-1, 1]) shape(c, FUR, poly(c, -12 + s * 2, -14, -12 + s * 9, -25, -12 + s * 10, -9), 1.8);
  shape(c, FUR, ellipse(c, -12, -8, 11, 9.5), 2);
  shape(c, '#fff0dc', ellipse(c, -13, -4.5, 5, 3.4), 0);
  if (awake) {
    shape(c, '#ffd24d', ellipse(c, -8, -10, 3.2), 1.4);
    shape(c, INK, ellipse(c, -8, -10, 1.1, 2.3), 0);
  }
  for (const x of awake ? [-17] : [-17, -8]) stroke(c, INK, 1.6, () => { c.moveTo(x - 2.6, -10); c.quadraticCurveTo(x, -7.6, x + 2.6, -10); });
  shape(c, '#e0567a', ellipse(c, -13, -6, 1.5), 0);
}

/** Studna se střechou. up = jak moc z ní sliz kouká. */
function well(c: C, t: number, up: number, awake: boolean): void {
  for (const s of [-1, 1]) stroke(c, INK, 6, () => { c.moveTo(s * 18, -14); c.lineTo(s * 18, -48); });
  for (const s of [-1, 1]) stroke(c, '#b5793f', 3, () => { c.moveTo(s * 18, -14); c.lineTo(s * 18, -48); });
  shape(c, '#4c3a52', () => c.ellipse(0, -20, 20, 5, 0, 0, 7), 2);
  if (up > 0.01) {
    c.save();
    c.beginPath();
    c.rect(-30, -80, 60, 61);
    c.clip();
    c.translate(0, -19 + (1 - up) * 26);
    drawSlime(c, 'maly', { t, moving: awake });
    c.restore();
  }
  shape(c, '#b9aec2', () => { c.moveTo(-20, -20); c.quadraticCurveTo(0, -12, 20, -20); c.lineTo(18, 0); c.quadraticCurveTo(0, 5, -18, 0); c.closePath(); }, 2.2);
  for (const [x, y] of [[-9, -9], [5, -10], [-2, -3], [12, -5]]) stroke(c, 'rgba(58,34,56,.45)', 1.6, () => { c.moveTo(x - 3, y); c.lineTo(x + 3, y); });
  shape(c, '#b8412f', poly(c, -27, -44, 0, -64, 27, -44), 2.2);
}

/** Ukazatel do bažiny. dir = kam míří, mezi -1 a 1 se zrovna otáčí. */
function sign(c: C, dir: number): void {
  shape(c, '#8a5730', () => c.roundRect(-3, -52, 6, 54, 2), 2);
  c.save();
  c.translate(0, -40);
  c.scale(dir, 1);
  shape(c, '#e2c193', poly(c, -20, -9, 16, -9, 27, 0, 16, 9, -20, 9), 2.2);
  // Kaňka místo nápisu, přečte se po kliknutí.
  c.translate(-2, 8);
  c.scale(0.5, 0.5);
  drawSlime(c, 'maly', { t: 0, moving: false });
  c.restore();
}
