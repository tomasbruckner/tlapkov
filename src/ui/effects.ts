// Efekty na bojišti: rozplácnutí, suť z hradby, prach ze stavby, ohňostroj. Jen obraz, pravidla o nich nevědí.
import { ENEMIES, GEO } from '../sim/data.ts';
import type { EnemyKey } from '../sim/data.ts';
import type { GameEvent } from '../sim/game.ts';
import { INK, drawSlime, slimeColor, star } from './art.ts';

type Ctx = CanvasRenderingContext2D;
type Shooter = Extract<GameEvent, { k: 'shot' }>['who'];
type Kind = 'drop' | 'rock' | 'puff' | 'spark' | 'star' | 'poke';

interface Bit {
  kind: Kind; x: number; y: number; vx: number; vy: number; r: number; color: string;
  /** Záporné stáří = ještě nezačal. */
  age: number; life: number; rot: number; spin: number;
  /** Už leží na zemi. */
  down: boolean;
}
interface Splat { key: EnemyKey; x: number; y: number; dir: number; age: number }
interface Wave { x: number; color: string; size: number; age: number }
interface Pop { kind: 'build' | 'upgrade'; age: number }

/** Víc kousků naráz nikdo nepřečte a brzdily by. Nejstarší ustoupí novým. */
export const MAX_BITS = 280;
const SPLAT = 0.34;
const WAVE = 0.55;
const BUILD = 0.75;
const UPGRADE = 0.7;
const JOLT = 0.24;
const FALL: Record<Kind, number> = { drop: 640, rock: 900, puff: -26, spark: 210, star: -40, poke: 0 };

const rnd = (from: number, to: number) => from + Math.random() * (to - from);
const out = (p: number) => 1 - Math.pow(1 - p, 3);

export class Effects {
  bits: Bit[] = [];
  splats: Splat[] = [];
  private waves: Wave[] = [];
  private pops = new Map<number, Pop>();
  private jolts = new Map<number, number>();

  clear(): void {
    this.bits = [];
    this.splats = [];
    this.waves = [];
    this.pops.clear();
    this.jolts.clear();
  }

  private add(kind: Kind, x: number, y: number, vx: number, vy: number, r: number, color: string, life: number, age = 0): void {
    if (this.bits.length >= MAX_BITS) this.bits.shift();
    this.bits.push({ kind, x, y, vx, vy, r, color, age, life, rot: rnd(0, 6), spin: rnd(-9, 9), down: false });
  }

  // ---------- Co se stalo ----------

  /** Sliz se rozplácne na placku a kapky se rozletí do stran. Loužička, která zbude, má význam v pravidlech a kreslí se jinde. */
  splat(key: EnemyKey, x: number, y: number, calm: boolean): void {
    const r = ENEMIES[key].radius;
    const color = slimeColor(key);
    this.splats.push({ key, x, y, dir: Math.sign(x) || 1, age: 0 });
    const n = calm ? 4 : Math.round(7 + r / 3);
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * (0.12 + 0.76 * ((i + Math.random()) / n));
      const v = (190 + r * 2.4) * rnd(0.55, 1.15);
      this.add('drop', x + Math.cos(a) * r * 0.5, y - r * 0.5, Math.cos(a) * v, Math.sin(a) * v, rnd(2.4, 4.5 + r * 0.07), color, rnd(0.65, 1));
    }
    if (calm || r <= 40) return;
    this.waves.push({ x, color, size: r * 3.2, age: 0 });
    this.dust(x, r, 8, color);
  }

  hit(x: number, r: number): void {
    this.add('poke', x + rnd(-0.4, 0.4) * r, -r * rnd(0.6, 1.2), 0, 0, 10 + Math.min(8, r * 0.16), '#ffffff', 0.15);
  }

  /** Hradba se sesype: kusy zdiva létají, zem zvlní prach. */
  wallFall(x: number, calm: boolean): void {
    const wood = Math.abs(x) > GEO.walls[0] + 1;
    this.jolts.delete(x);
    this.dust(x, 40, calm ? 4 : 14, wood ? '#d9b98c' : '#d6cddc');
    if (calm) return;
    this.waves.push({ x, color: wood ? '#f0d9ad' : '#efe8f3', size: 250, age: 0 });
    for (let i = 0; i < 20; i++) {
      const y = -8 - (i / 20) * 104;
      this.add('rock', x + rnd(-18, 18), y, rnd(-1, 1) * (110 - y * 1.1), rnd(-260, -40), rnd(7, 14),
        wood ? (i % 2 ? '#b5793f' : '#c68a4d') : (i % 3 ? '#b9aec2' : '#cfc6d6'), rnd(1.3, 1.9));
    }
  }

  wallHit(x: number, calm: boolean): void {
    const wood = Math.abs(x) > GEO.walls[0] + 1;
    if (!calm) this.jolts.set(x, 0);
    for (let i = 0; i < 2; i++) this.add('rock', x + Math.sign(x) * 16, rnd(-70, -25), Math.sign(x) * rnd(30, 120), rnd(-150, -50), rnd(3, 5), wood ? '#c68a4d' : '#cfc6d6', 0.6);
  }

  hallHit(calm: boolean): void {
    if (calm) return;
    this.jolts.set(0, 0);
    for (let i = 0; i < 5; i++) this.add('rock', rnd(-60, 60), rnd(-130, -60), rnd(-90, 90), rnd(-130, -20), rnd(4, 7), i % 2 ? '#f7e3c4' : '#d3573f', 0.9);
  }

  /** Stavba: z prachu za lešením vyroste budova. */
  build(x: number, calm: boolean): void {
    if (calm) return;
    this.pops.set(x, { kind: 'build', age: 0 });
    this.dust(x, 30, 9, '#f3dcb4');
    for (let i = 0; i < 6; i++) this.add('star', x + rnd(-30, 30), rnd(-60, -15), 0, 0, rnd(5, 8), '#fff3dc', 0.22, -i * 0.08);
    this.dust(x, 34, 6, '#f3dcb4', -0.45);
  }

  upgrade(x: number, calm: boolean): void {
    const n = calm ? 4 : 12;
    if (!calm) this.pops.set(x, { kind: 'upgrade', age: 0 });
    for (let i = 0; i < n; i++) this.add('star', x + rnd(-34, 34), rnd(-70, -5), rnd(-14, 14), rnd(-90, -40), rnd(5, 9), '#ffd24d', rnd(0.6, 1), -rnd(0, 0.25));
  }

  firework(x: number, y: number, color: string, wait: number, calm: boolean): void {
    if (calm) {
      this.add('poke', x, y, 0, 0, 26, color, 0.5);
      return;
    }
    const up = 0.26;
    this.add('spark', x, -50, 0, (y + 50) / up, 3, '#fff3dc', up, -wait);
    for (let i = 0; i < 20; i++) {
      const a = (i / 20) * 2 * Math.PI;
      const v = i % 2 ? 230 : 150;
      this.add('spark', x, y, Math.cos(a) * v, Math.sin(a) * v, i % 2 ? 3.4 : 2.6, i % 2 ? color : '#fff3dc', rnd(0.55, 0.85), -wait - up);
    }
    this.add('poke', x, y, 0, 0, 34, '#ffffff', 0.16, -wait - up);
  }

  /** Střela doletěla. */
  land(who: Shooter, x: number, y: number, calm: boolean): void {
    if (calm) return;
    if (who === 'bomberka') {
      this.add('poke', x, y - 8, 0, 0, 24, '#ffd9e6', 0.18);
      for (let i = 0; i < 8; i++) this.add('drop', x, y - 6, rnd(-170, 170), rnd(-240, -60), rnd(2, 3.6), i % 2 ? '#e0567a' : '#ffb3c8', 0.55);
      this.dust(x, 16, 3, '#ffe6ee');
    } else if (who === 'katapult') {
      for (let i = 0; i < 4; i++) this.add('rock', x, -10, rnd(-130, 130), rnd(-210, -90), rnd(4, 7), '#b9aec2', 0.8);
      this.dust(x, 20, 4, '#d9c4a8');
    } else if (who === 'carodejka') {
      for (let i = 0; i < 4; i++) this.add('star', x, y - 4, rnd(-90, 90), rnd(-90, 40), rnd(4, 6), i % 2 ? '#e0c8ff' : '#ffd24d', 0.4);
    } else if (who === 'balista') {
      this.add('poke', x, y - 6, 0, 0, 26, '#fff3dc', 0.18);
      for (let i = 0; i < 4; i++) this.add('rock', x, y, rnd(-60, 120) * (Math.sign(x) || 1), rnd(-190, -60), rnd(3, 5), '#c99a5b', 0.6);
    }
  }

  private dust(x: number, w: number, n: number, color: string, age = 0): void {
    for (let i = 0; i < n; i++) {
      const side = i % 2 ? 1 : -1;
      this.add('puff', x + side * rnd(0, w), rnd(-14, 2), side * rnd(20, 60 + w), rnd(-40, -5), rnd(8, 15), color, rnd(0.5, 0.95), age);
    }
  }

  // ---------- Co z toho plyne pro budovy a hradby ----------

  /** Vodorovné trhnutí hradby nebo radnice po ráně. */
  sway(x: number): number {
    const age = this.jolts.get(x);
    return age === undefined ? 0 : Math.sin(age * 70) * 4 * (1 - age / JOLT);
  }

  /** Jak je budova právě zmáčknutá nebo natažená. */
  stretch(x: number): [number, number] {
    const pop = this.pops.get(x);
    if (!pop) return [1, 1];
    if (pop.kind === 'upgrade') {
      const p = pop.age / UPGRADE;
      const k = Math.sin(p * Math.PI * 3) * (1 - p) * 0.2;
      return [1 - k * 0.7, 1 + k];
    }
    const p = pop.age / BUILD;
    if (p < 0.5) return [0.9, Math.max(0.04, p * 2)];
    const k = Math.sin((p - 0.5) * 2 * Math.PI * 2) * (1 - p) * 0.4;
    return [1 - k * 0.8, 1 + k];
  }

  // ---------- Běh a kreslení ----------

  step(dt: number): void {
    for (const b of this.bits) {
      b.age += dt;
      if (b.age < 0 || b.down) continue;
      b.vy += FALL[b.kind] * dt;
      if (b.kind === 'puff' || b.kind === 'spark') {
        const drag = Math.pow(b.kind === 'puff' ? 0.06 : 0.12, dt);
        b.vx *= drag;
        b.vy *= drag;
      }
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.rot += b.spin * dt;
      if (b.y < 4 || b.vy < 0) continue;
      if (b.kind === 'drop') {
        b.down = true;
        b.y = 4 + b.r;
      } else if (b.kind === 'rock') {
        b.y = 4;
        b.vy *= -0.34;
        b.vx *= 0.55;
        b.spin *= 0.5;
        b.down = b.vy > -45;
      }
    }
    this.bits = this.bits.filter((b) => b.age < b.life);
    for (const s of this.splats) s.age += dt;
    this.splats = this.splats.filter((s) => s.age < SPLAT);
    for (const w of this.waves) w.age += dt;
    this.waves = this.waves.filter((w) => w.age < WAVE);
    for (const [x, pop] of this.pops) if ((pop.age += dt) >= (pop.kind === 'build' ? BUILD : UPGRADE)) this.pops.delete(x);
    for (const [x, age] of this.jolts) {
      if (age + dt >= JOLT) this.jolts.delete(x);
      else this.jolts.set(x, age + dt);
    }
  }

  /** Vrstva na zemi, pod postavami. */
  drawBack(c: Ctx): void {
    for (const w of this.waves) {
      const p = out(w.age / WAVE);
      c.globalAlpha = 0.75 * (1 - w.age / WAVE);
      c.strokeStyle = w.color;
      c.lineWidth = 9 * (1 - p) + 1.5;
      c.beginPath();
      c.ellipse(w.x, 5, w.size * p, w.size * 0.13 * p, 0, 0, 7);
      c.stroke();
    }
    for (const b of this.bits) {
      if (b.kind !== 'drop' || !b.down) continue;
      c.globalAlpha = 0.85 * (1 - b.age / b.life);
      c.fillStyle = b.color;
      c.beginPath();
      c.ellipse(b.x, b.y, b.r * 1.7, b.r * 0.5, 0, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;
  }

  /** Placky ze slizů patří mezi slizy. */
  drawSplats(c: Ctx): void {
    for (const s of this.splats) {
      const p = out(Math.min(1, s.age / (SPLAT * 0.75)));
      c.save();
      c.globalAlpha = Math.min(1, (1 - s.age / SPLAT) * 3);
      c.translate(s.x, s.y);
      c.scale((1 + 0.75 * p) * (s.dir < 0 ? -1 : 1), 1 - 0.86 * p);
      drawSlime(c, s.key, { t: 0, moving: false, hurt: true, riders: 0 });
      c.restore();
    }
    c.globalAlpha = 1;
  }

  drawFront(c: Ctx): void {
    for (const [x, pop] of this.pops) pop.kind === 'build' ? scaffold(c, x, pop.age / BUILD) : beam(c, x, pop.age / UPGRADE);
    c.lineCap = 'round';
    for (const b of this.bits) {
      if (b.age < 0 || (b.kind === 'drop' && b.down)) continue;
      const p = b.age / b.life;
      c.fillStyle = b.color;
      switch (b.kind) {
        case 'puff':
          c.globalAlpha = 0.6 * (1 - p);
          c.beginPath();
          c.arc(b.x, b.y, b.r * (0.8 + p * 1.3), 0, 7);
          c.fill();
          break;
        case 'spark':
          c.globalAlpha = 1 - p * p;
          c.strokeStyle = b.color;
          c.lineWidth = b.r;
          c.beginPath();
          c.moveTo(b.x - b.vx * 0.07, b.y - b.vy * 0.07);
          c.lineTo(b.x, b.y);
          c.stroke();
          break;
        case 'drop': {
          // Kapka se v letu protáhne po směru letu.
          const v = Math.hypot(b.vx, b.vy);
          c.globalAlpha = 1;
          c.beginPath();
          c.ellipse(b.x, b.y, b.r * (1 + v / 420), b.r, Math.atan2(b.vy, b.vx), 0, 7);
          c.fill();
          break;
        }
        case 'rock':
          c.globalAlpha = p > 0.7 ? (1 - p) / 0.3 : 1;
          c.save();
          c.translate(b.x, b.y);
          c.rotate(b.rot);
          c.beginPath();
          c.roundRect(-b.r, -b.r * 0.55, b.r * 2, b.r * 1.1, 2);
          c.fill();
          if (b.r > 5) {
            c.lineWidth = 2;
            c.strokeStyle = INK;
            c.stroke();
          }
          c.restore();
          break;
        case 'star':
          c.globalAlpha = 1 - p * p;
          star(c, b.x, b.y, b.r * (0.6 + Math.sin(p * Math.PI) * 0.6));
          c.fill();
          break;
        case 'poke':
          c.globalAlpha = 1 - p;
          poke(c, b.x, b.y, b.r * (0.5 + 0.7 * p), b.rot);
          break;
      }
    }
    c.globalAlpha = 1;
  }
}

/** Záblesk rány: čtyři špičky. */
function poke(c: Ctx, x: number, y: number, r: number, turn: number): void {
  c.beginPath();
  for (let i = 0; i < 8; i++) {
    const a = turn + (i * Math.PI) / 4;
    const q = i % 2 ? r * 0.3 : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.fill();
}

/** Lešení, které po dostavění spadne stranou. */
function scaffold(c: Ctx, x: number, p: number): void {
  const fall = Math.max(0, (p - 0.5) / 0.5);
  c.save();
  c.translate(x, 2);
  c.globalAlpha = 1 - fall;
  c.lineCap = 'round';
  for (const s of [-1, 1]) {
    c.save();
    c.translate(s * 32, 0);
    c.rotate(s * fall * fall * 1.4);
    for (const [color, width] of [[INK, 6.5], ['#c99a5b', 3.4]] as const) {
      c.strokeStyle = color;
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(0, 0);
      c.lineTo(0, -74);
      for (const y of [-20, -48]) {
        c.moveTo(0, y);
        c.lineTo(-s * 30, y - 9);
      }
      c.stroke();
    }
    c.restore();
  }
  c.restore();
}

/** Zlatý sloup světla nad vylepšenou budovou. */
function beam(c: Ctx, x: number, p: number): void {
  const w = 34 * (1 - p * 0.6);
  const g = c.createLinearGradient(0, -230, 0, 4);
  g.addColorStop(0, 'rgba(255,226,130,0)');
  g.addColorStop(1, 'rgba(255,236,160,.85)');
  c.globalAlpha = 1 - p;
  c.fillStyle = g;
  c.fillRect(x - w, -230, w * 2, 234);
  c.globalAlpha = 1;
}

/** Stopa za letící střelou. at(p) je místo, kde byla v čase p. */
export function shotTail(c: Ctx, who: Shooter, p: number, at: (p: number) => [number, number]): void {
  const color = who === 'bomberka' ? '#ffb3c8' : who === 'carodejka' ? '#cfa8ff' : who === 'katapult' ? '#e6dcea' : '#fff3dc';
  const r = who === 'bomberka' || who === 'katapult' ? 7 : who === 'carodejka' ? 6 : 2.4;
  c.fillStyle = color;
  for (let i = 1; i <= 4; i++) {
    const q = p - i * 0.09;
    if (q <= 0) break;
    const [x, y] = at(q);
    c.globalAlpha = 0.5 - i * 0.1;
    c.beginPath();
    c.arc(x, y, r * (1 - i * 0.16), 0, 7);
    c.fill();
  }
  c.globalAlpha = 1;
}
