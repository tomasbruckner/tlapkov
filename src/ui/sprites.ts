// Předkreslené obrázky. Sliz má přes deset tvarů a kočko-holka kolem šedesáti, plné bojiště by je každý snímek nestihlo.
import { ENEMIES } from '../sim/data.ts';
import type { EnemyKey } from '../sim/data.ts';
import { drawSlime } from './art.ts';
import type { SlimePose } from './art.ts';

type Ctx = CanvasRenderingContext2D;
export interface Box { left: number; top: number; right: number; bottom: number }
interface Held { cv: HTMLCanvasElement; at: number; used: number; sign: string }

const SHARP = 1.4; // kreslí se o něco větší, aby obrázek mezi body obrazovky nezměkl
const SMALL = 32; // větších slizů je na bojišti pár, ty se kreslí rovnou
/** Kam až sahá kresba od počátku u nohou. */
export const CAT: Box = { left: -64, top: -120, right: 74, bottom: 12 };
export const HOUSE: Box = { left: -66, top: -156, right: 66, bottom: 16 };
export const HALL: Box = { left: -84, top: -216, right: 84, bottom: 14 };
export const SQUARE: Box = { left: -280, top: -232, right: 280, bottom: 36 };
const LIMIT = 900;

/**
 * Který předkreslený snímek slizu se hodí. Pohyby v drawSlime se opakují po cycle sekundách,
 * takže poslední snímek naváže na první. Vrátí null, když se má kreslit rovnou.
 */
export function slimeFrame(key: EnemyKey, pose: SlimePose): { id: string; t: number; swing: number } | null {
  if (ENEMIES[key].radius > SMALL || pose.prey || pose.rage) return null;
  const swing = Math.max(0, Math.min(1, pose.swing ?? 1));
  const hits = swing < 1;
  const cycle = (2 * Math.PI) / (pose.moving ? (key === 'skokan' ? 9 : 6) : 3);
  const frames = hits ? 6 : pose.moving ? 24 : 16;
  const f = Math.min(frames - 1, Math.floor(((pose.t % cycle) / cycle) * frames));
  const s = hits ? Math.floor(swing * 5) : 5;
  return {
    id: `${key}${pose.moving ? 'm' : 's'}${f}/${s}${pose.hurt ? 'x' : ''}${pose.riders || ''}`,
    t: (f / frames) * cycle, swing: s / 5,
  };
}

export class Sprites {
  private k = 1;
  private slimes = new Map<string, HTMLCanvasElement>();
  private held = new Map<string, Held>();

  /** Kolik bodů obrazovky má jednotka na bojišti. */
  scale(k: number): void {
    this.k = k * SHARP;
    this.slimes.clear();
    this.held.clear();
  }

  private paint(cv: HTMLCanvasElement, box: Box, draw: (c: Ctx) => void): void {
    const w = Math.ceil((box.right - box.left) * this.k);
    const h = Math.ceil((box.bottom - box.top) * this.k);
    const c = cv.getContext('2d')!;
    if (cv.width !== w || cv.height !== h) {
      cv.width = w;
      cv.height = h;
    } else c.clearRect(0, 0, w, h);
    c.save();
    c.scale(this.k, this.k);
    c.translate(-box.left, -box.top);
    draw(c);
    c.restore();
  }

  private stamp(c: Ctx, cv: HTMLCanvasElement, box: Box): void {
    c.drawImage(cv, box.left, box.top, cv.width / this.k, cv.height / this.k);
  }

  slime(c: Ctx, key: EnemyKey, pose: SlimePose): void {
    const frame = slimeFrame(key, pose);
    if (!frame) return drawSlime(c, key, pose);
    const r = ENEMIES[key].radius;
    const box = { left: -r * 1.8 - 14, top: -r * 3.2 - 30, right: r * 1.8 + 14, bottom: 8 };
    let cv = this.slimes.get(frame.id);
    if (!cv) {
      if (this.slimes.size >= LIMIT) this.slimes.clear();
      cv = document.createElement('canvas');
      this.paint(cv, box, (o) => drawSlime(o, key, { ...pose, t: frame.t, swing: frame.swing }));
      this.slimes.set(frame.id, cv);
    }
    this.stamp(c, cv, box);
  }

  /** Co se hýbe pomalu, stačí překreslit párkrát za sekundu. sign se změní, když to má vypadat jinak hned. */
  hold(c: Ctx, id: string, sign: string, fps: number, box: Box, draw: (c: Ctx) => void): void {
    const now = performance.now() / 1000;
    let s = this.held.get(id);
    if (!s) this.held.set(id, s = { cv: document.createElement('canvas'), at: -9, used: now, sign: '' });
    if (s.sign !== sign || now - s.at >= 1 / fps) {
      this.paint(s.cv, box, draw);
      s.at = now;
      s.sign = sign;
    }
    s.used = now;
    this.stamp(c, s.cv, box);
  }

  /** Zahodí obrázky těch, kdo už na bojišti nejsou. */
  tidy(): void {
    const now = performance.now() / 1000;
    for (const [id, s] of this.held) if (now - s.used > 2) this.held.delete(id);
  }
}
