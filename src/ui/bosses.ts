// Představení finálních bossů: příchod a hláška, varování před kouskem, kousek sám a konec.
// Ze hry jen čte. Pravidla kousků jsou v src/sim/game.ts.
import { tr } from '../i18n.ts';
import { BOSSES, BOSS_HALF, ENEMIES, PLOT_AIR, PLOT_SECONDS } from '../sim/data.ts';
import type { BossKey, EnemyKey, Side } from '../sim/data.ts';
import { wallX } from '../sim/game.ts';
import type { Enemy, Game, GameEvent } from '../sim/game.ts';
import { INK, drawSlime, ellipse, heart, kingCrown, poly, queenCrown, shape, slimeColor, stroke } from './art.ts';

type Ctx = CanvasRenderingContext2D;

const FONT = '"Baloo 2 Variable", "Trebuchet MS", sans-serif';
const EDGE = 750; // kraj obrazovky ve světových jednotkách
const WARN = '#ffd24d';
const SPEECH = 4; // jak dlouho je vidět bublina
const END = 4.5;

interface Bubble { key: BossKey; x: number; y: number; id: number; text: string; age: number }
interface Ending {
  key: BossKey;
  x: number; // kam dopadne, co po něm zbyde
  from: number; // kde byl boss nakreslený
  age: number;
  to: number | null | undefined; // druhé dvojče, undefined = ještě se neví
}

/** Efekty, které umí bojiště. */
export interface Effects {
  say(x: number, y: number, text: string, color: string, size: number): void;
  spray(x: number, y: number, n: number, color: string, v: number): void;
  shake(n: number): void;
}

/** Posun a zmáčknutí slizu proti tomu, kde ho mají pravidla. */
export interface Pose { d: number; y: number; w: number; h: number }

interface Box { left: number; right: number; top: number; bottom: number }

/**
 * Najde nápisu místo mezi těmi, co už tu jsou: když by se s některým kryl, posune ho nad něj.
 * Bossové mohou přijít dva a stát vedle sebe. Vrací, o kolik se posunul.
 */
export function stack(taken: Box[], box: Box): number {
  const start = box.top;
  for (const o of [...taken].sort((a, b) => b.bottom - a.bottom)) {
    if (box.left >= o.right || box.right <= o.left || box.top >= o.bottom || box.bottom <= o.top) continue;
    const h = box.bottom - box.top;
    box.bottom = o.top - 6;
    box.top = box.bottom - h;
  }
  taken.push(box);
  return box.top - start;
}

export const isBoss = (key: EnemyKey): key is BossKey => key in BOSSES;

/** Rozestup, aby se slizy u hradby úplně nepřekrývaly. */
export const spread = (e: Enemy): number => (e.jumped ? 0 : ((e.id * 7) % 5) * 9 + ENEMIES[e.key].radius * 0.6);

const sign = (s: Side) => (s === 0 ? -1 : 1);
/** Jak vysoko je nad bossem vykřičník. */
const alertY = (key: BossKey) => -ENEMIES[key].radius * 1.75 - (key === 'kral' ? 96 : key === 'kralovna' ? 88 : 108);
const ease = (p: number) => 1 - (1 - p) * (1 - p);

export class BossShow {
  private fx: Effects;
  private t = 0;
  private seen = new Set<number>();
  private drawn = new Map<number, { key: BossKey; x: number }>();
  private shown = new Map<number, { key: BossKey; side: Side; age: number }>(); // kdo zrovna přichází
  private glows: { key: BossKey; side: Side; age: number }[] = [];
  private bubbles: Bubble[] = [];
  private ends: Ending[] = [];
  private landed: { side: Side; age: number }[] = [];
  private rains: { x: number; age: number }[] = [];
  private bars: Box[] = []; // ukazatele životů v tomhle snímku

  constructor(fx: Effects) { this.fx = fx; }

  reset(): void {
    this.seen.clear();
    this.drawn.clear();
    this.shown.clear();
    this.glows = [];
    this.bubbles = [];
    this.ends = [];
    this.landed = [];
    this.rains = [];
  }

  /** Boss právě dohrává svůj konec. */
  get ending(): boolean { return this.ends.some((e) => e.age < 1); }

  consume(events: GameEvent[]): void {
    const { fx } = this;
    for (const e of events) {
      switch (e.k) {
        case 'boss':
          this.glows.push({ key: e.key, side: e.x < 0 ? 0 : 1, age: 0 });
          fx.shake(5);
          break;
        case 'plot': fx.shake(e.first ? 7 : 3); break;
        case 'foiled':
          fx.say(e.x, -ENEMIES[e.key].radius * 1.9, tr('Nevyšlo to!'), '#8ff0c0', 30);
          fx.spray(e.x, -ENEMIES[e.key].radius, 16, WARN, 190);
          break;
        case 'stomp':
          this.landed.push({ side: e.x < 0 ? 0 : 1, age: 0 });
          fx.shake(14);
          fx.spray(e.x, -70, 22, '#a89db3', 210);
          fx.say(e.x, -150, tr('Bum!'), '#ff8a76', 34);
          if (e.shut !== null) fx.spray(e.shut, -40, 14, '#f3dcb4', 150);
          break;
        case 'rain':
          this.rains.push({ x: e.x, age: 0 });
          fx.spray(e.x, -6, 18, slimeColor('kralovna'), 120);
          break;
        case 'share':
          fx.say(e.to, -ENEMIES.dvojce.radius * 2, tr('Mňam!'), '#8ff0c0', 30);
          fx.spray(e.to, -80, 16, '#ff9fc0', 170);
          break;
        case 'splat':
          if (!isBoss(e.key)) break;
          this.ends.push({ key: e.key, x: this.free(e.x), from: this.lastSeen(e.key, e.x), age: 0, to: undefined });
          fx.spray(e.x, -60, 26, e.key === 'kral' ? WARN : slimeColor(e.key), 260);
          break;
        default: break;
      }
    }
  }

  /** Posune čas a podívá se, kdo právě vešel na obrazovku. */
  update(game: Game, dt: number): void {
    this.t += dt;
    const live = <T extends { age: number }>(a: T[], max: number) => {
      for (const o of a) o.age += dt;
      return a.filter((o) => o.age < max);
    };
    this.glows = live(this.glows, 3);
    this.bubbles = live(this.bubbles, SPEECH);
    this.ends = live(this.ends, END);
    this.landed = live(this.landed, 0.35);
    this.rains = live(this.rains, 0.6);
    for (const [id, a] of this.shown) if ((a.age += dt) > 6) this.shown.delete(id);

    for (const e of game.enemies) {
      if (!isBoss(e.key) || this.seen.has(e.id)) continue;
      const door = EDGE - 25;
      const at = e.d + spread(e);
      if (at > door) continue;
      this.seen.add(e.id);
      if (at < door - 40) continue; // načtená hra, přišel už dřív
      this.shown.set(e.id, { key: e.key, side: e.side, age: 0 });
      const { line, reply } = BOSSES[e.key];
      this.speak(e.key, sign(e.side) * at, e.side && reply ? reply : line, e.id);
    }
    for (const o of this.ends) {
      if (o.to !== undefined) continue;
      const other = o.key === 'dvojce' ? game.enemies.find((e) => e.key === o.key) : undefined;
      o.to = other ? sign(other.side) * (other.d + spread(other)) : null;
      if (o.to === null || o.key !== 'dvojce') this.speak(o.key, o.from, BOSSES[o.key].last, 0);
    }
  }

  /** Kde byl poražený boss nakreslený. Ve hře stojí o kousek blíž, viz spread. */
  private lastSeen(key: BossKey, x: number): number {
    const near = [...this.drawn].filter(([, o]) => o.key === key).sort((a, b) => Math.abs(a[1].x - x) - Math.abs(b[1].x - x))[0];
    if (!near) return x;
    this.drawn.delete(near[0]);
    return near[1].x;
  }

  /** Když na stejném místě leží koruna nebo mašle po jiném bossovi, dopadne další vedle, dál od města. */
  private free(x: number): number {
    while (this.ends.some((o) => Math.abs(o.x - x) < 78)) x += Math.sign(x) * 80;
    return x;
  }

  /** Bublina patří nad mrak Královny, poslední slova nad let koruny a šátků. */
  private speak(key: BossKey, x: number, text: string, id: number): void {
    this.bubbles = this.bubbles.filter((b) => b.key !== key || (id && b.id !== id));
    this.bubbles.push({ key, x, y: !id || key === 'kralovna' ? -305 : key === 'kral' ? -218 : -165, id, text, age: 0 });
  }

  /** Jak se má boss zrovna nakreslit: přikrčený, nafouklý, nebo ve skoku. */
  pose(e: Enemy, d: number, game: Game): Pose {
    const p = this.move(e, d, game);
    this.drawn.set(e.id, { key: e.key as BossKey, x: sign(e.side) * p.d });
    return p;
  }

  private move(e: Enemy, d: number, game: Game): Pose {
    const p: Pose = { d, y: 0, w: 1, h: 1 };
    const came = this.shown.get(e.id);
    if (came?.key === 'dvojce' && came.age < 2.5) p.y = -Math.abs(Math.sin(came.age * Math.PI * 2)) * 46;
    const plot = e.turn?.plot ?? 0;
    const down = this.landed.find((o) => o.side === e.side);
    if (e.key === 'kral' && down) {
      // Z hradby sjede zpátky před ni.
      const k = down.age / 0.35;
      const wall = game.facing(e);
      p.d = (wall?.d ?? d) * (1 - k) + d * k;
      p.y = -95 * (1 - k * k);
      p.w = 1.25 - 0.25 * k;
      p.h = 0.75 + 0.25 * k;
      return p;
    }
    if (!plot) return p;
    const wound = Math.min(1, (PLOT_SECONDS - plot) / 1.2);
    const tremble = Math.sin(this.t * 42) * 2.5 * wound;
    if (plot > PLOT_AIR) {
      p.d += tremble;
      if (e.key === 'kralovna') p.w = p.h = 1 + 0.16 * wound;
      else {
        p.w = 1 + 0.16 * wound;
        p.h = 1 - 0.24 * wound;
      }
      return p;
    }
    const air = 1 - plot / PLOT_AIR;
    if (e.key === 'kral') {
      const wall = game.facing(e);
      p.d = d + ((wall?.d ?? d) - d) * air;
      p.y = -Math.sin(air * Math.PI) * 170 - 95 * air;
      p.w = 0.92;
      p.h = 1.1;
    } else if (e.key === 'kralovna') p.w = p.h = 1.16 - 0.16 * air;
    else p.y = -Math.sin(Math.min(1, air * 2) * Math.PI) * 30;
    return p;
  }

  /** Ukazatel životů. Ryska je zlom, žlutě bliká kus, který je potřeba ubrat, aby kousek nevyšel. */
  bar(c: Ctx, e: Enemy, y: number): void {
    const w = ENEMIES[e.key].radius * 1.7;
    const h = 13;
    const at = (hp: number) => -w / 2 + w * Math.max(0, Math.min(1, hp / e.max));
    const plotting = !!e.turn?.plot;
    const x = this.drawn.get(e.id)?.x ?? 0;
    this.bars.push({ left: x - w / 2, right: x + w / 2, top: y - 10, bottom: y + h + 3 });
    shape(c, INK, () => c.roundRect(-w / 2 - 3, y - 3, w + 6, h + 6, 6), 0);
    shape(c, '#ffb35c', () => c.roundRect(-w / 2, y, Math.max(2, at(e.hp) + w / 2), h, 4), 0);
    if (plotting && e.turn!.plot > PLOT_AIR && e.hp > e.turn!.mark) {
      const from = at(e.turn!.mark);
      shape(c, Math.sin(this.t * 12) > -0.2 ? '#fff27a' : WARN, () => c.rect(from, y, at(e.hp) - from, h), 0);
      stroke(c, INK, 2.5, () => { c.moveTo(from, y); c.lineTo(from, y + h); });
    } else if (e.hp > e.max * BOSS_HALF) {
      const m = at(e.max * BOSS_HALF);
      shape(c, INK, () => c.rect(m - 1.5, y, 3, h), 0);
      shape(c, WARN, poly(c, m - 6, y - 10, m + 6, y - 10, m, y - 1), 2);
    }
  }

  // ---------- Pod slizy ----------

  under(c: Ctx, game: Game): void {
    for (const g of this.glows) {
      const s = sign(g.side);
      const a = Math.sin(Math.min(1, g.age / 3) * Math.PI) * 0.55;
      const light = c.createLinearGradient(s * EDGE, 0, s * (EDGE - 330), 0);
      light.addColorStop(0, slimeColor(g.key));
      light.addColorStop(1, 'rgba(255,255,255,0)');
      c.globalAlpha = a;
      c.fillStyle = light;
      c.fillRect(s > 0 ? EDGE - 330 : -EDGE - 10, -900, 340, 930);
    }
    c.globalAlpha = 1;
    for (const a of this.shown.values()) if (a.key === 'kral') this.carpet(c, sign(a.side), a.age);
    for (const e of game.enemies) if (isBoss(e.key) && e.turn?.plot) this.aim(c, e, game);
  }

  /** Králi se před nohama rozvine červený koberec. */
  private carpet(c: Ctx, s: number, age: number): void {
    const end = EDGE + 10 - 330 * ease(Math.min(1, age / 1.2));
    c.globalAlpha = Math.min(1, (6 - age) / 0.8);
    shape(c, '#c93a4b', poly(c, s * (EDGE + 20), -3, s * end, -3, s * (end - 12), 19, s * (EDGE + 20), 19), 2.5);
    stroke(c, '#ffc83d', 3, () => { c.moveTo(s * (EDGE + 20), 2); c.lineTo(s * (end + 2), 2); c.moveTo(s * (EDGE + 20), 14); c.lineTo(s * (end - 6), 14); });
    if (age < 1.3) shape(c, '#a52c3c', ellipse(c, s * end, 2, 14 * (1.1 - age / 1.3) + 5), 2.5);
    c.globalAlpha = 1;
  }

  /** Kam kousek míří. Ať je vidět, co je v ohrožení, dřív, než se to stane. */
  private aim(c: Ctx, e: Enemy, game: Game): void {
    const wall = game.facing(e);
    if (e.key === 'dvojce' || !wall) return;
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 9);
    const x = wallX(wall);
    if (e.key === 'kralovna') {
      c.globalAlpha = 0.3 + 0.25 * pulse;
      shape(c, slimeColor('kralovna'), ellipse(c, x - sign(wall.side) * 22, 8, 118, 15), 0);
      c.globalAlpha = 1;
      return;
    }
    c.globalAlpha = 0.3 + 0.3 * pulse;
    shape(c, '#e0453a', ellipse(c, x, 6, 56, 13), 0);
    c.globalAlpha = 1;
  }

  // ---------- Nad slizy ----------

  /**
   * `scale` je velikost světové jednotky v bodech, ať jdou texty přečíst i v malém okně.
   * `roof` říká, kam na které straně sahají panely. Boss může přijít, i když už je nahoře vidět další vlna.
   */
  over(c: Ctx, game: Game, scale: number, roof: (side: Side) => number = () => -Infinity): void {
    const px = (n: number, min: number) => Math.max(n, min / scale);
    for (const b of game.buildings) if (b.off > 0) this.shut(c, b.x, b.off, px(17, 13));
    for (const [id, a] of this.shown) {
      const e = game.enemies.find((o) => o.id === id);
      if (a.key === 'kralovna' && e) this.cloud(c, sign(e.side) * (e.d + spread(e)), -235, 95, Math.min(1, a.age, 6 - a.age), true);
    }
    for (const e of game.enemies) {
      if (isBoss(e.key) && e.turn?.plot) this.warn(c, e, game);
    }
    for (const r of this.rains) this.drops(c, r.x, 110, 1 - r.age / 0.6);
    for (const o of this.ends) this.end(c, o);
    // Nápisy až nakonec a od nejnižšího, ať se dva bossové vedle sebe nepřekřikují.
    const taken = this.bars.splice(0);
    const low = (key: EnemyKey) => alertY(key as BossKey);
    const plotting = game.enemies.filter((e) => isBoss(e.key) && e.turn && e.turn.plot > PLOT_AIR);
    for (const e of plotting.sort((a, b) => low(b.key) - low(a.key) || a.id - b.id)) this.alert(c, e, px(24, 15), taken);
    for (const b of [...this.bubbles].sort((p, q) => q.y - p.y)) {
      const e = b.id ? game.enemies.find((o) => o.id === b.id) : undefined;
      if (e) b.x = sign(e.side) * (e.d + spread(e));
      this.bubble(c, b, px(24, 14), taken, roof(b.x < 0 ? 0 : 1));
    }
    c.globalAlpha = 1;
  }

  /** Budova zavřená po skoku: hvězdičky kolem střechy a odpočet. */
  private shut(c: Ctx, x: number, left: number, size: number): void {
    for (let i = 0; i < 3; i++) {
      const a = this.t * 4 + (i * Math.PI * 2) / 3;
      star(c, x + Math.cos(a) * 26, -84 + Math.sin(a) * 7, 6);
    }
    this.text(c, tr('{0} s', Math.ceil(left)), x, -98, size, WARN);
  }

  /** Co je v ohrožení a čím. */
  private warn(c: Ctx, e: Enemy, game: Game): void {
    const key = e.key as BossKey;
    const { plot } = e.turn!;
    const s = sign(e.side);
    const r = ENEMIES[key].radius;
    const bx = s * (e.d + spread(e));
    const air = plot <= PLOT_AIR ? 1 - plot / PLOT_AIR : 0;
    const wall = game.facing(e);

    if (key === 'kral' && wall) {
      const b = game.shaken(wall);
      if (b) {
        const k = 1 + Math.abs(Math.sin(this.t * 5)) * 0.12;
        for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
          const px = b.x + sx * 36 * k;
          const py = -42 + sy * 46 * k;
          const corner = () => { c.moveTo(px - sx * 15, py); c.lineTo(px, py); c.lineTo(px, py - sy * 15); };
          stroke(c, INK, 8, corner);
          stroke(c, '#ff6a55', 4, corner);
        }
      }
    }
    if (key === 'kralovna' && wall) {
      const x = wallX(wall) - s * 22;
      this.cloud(c, x, -232, 110, Math.min(1, (PLOT_SECONDS - plot) / 2.5), false);
      if (air) this.drops(c, x, 110, air);
    }
    if (key === 'dvojce') {
      const o = game.hungry(e);
      if (o) {
        const tx = sign(o.side) * (o.d + spread(o));
        // Drží ji vedle sebe, ať nezakrývá ukazatele životů.
        const hold = bx + s * (r + 24);
        const path = (p: number): [number, number] => [hold + (tx - hold) * p, -r * (1.1 + p) - Math.sin(p * Math.PI) * 260];
        c.setLineDash([12, 12]);
        c.lineDashOffset = -this.t * 60;
        stroke(c, 'rgba(255,242,122,.85)', 5, () => {
          c.moveTo(...path(0));
          for (let p = 0.05; p <= 1.001; p += 0.05) c.lineTo(...path(p));
        });
        c.setLineDash([]);
        const [x, y] = path(air);
        c.save();
        c.translate(x, y);
        c.rotate(air * Math.PI * 4);
        snack(c);
        c.restore();
      }
    }
  }

  /** Vykřičník s odpočtem a popiskem nad bossem, který se chystá. */
  private alert(c: Ctx, e: Enemy, size: number, taken: Box[]): void {
    const { plot } = e.turn!;
    const text = BOSSES[e.key as BossKey].plot;
    const bx = sign(e.side) * (e.d + spread(e));
    c.font = `800 ${size}px ${FONT}`;
    const half = c.measureText(text).width / 2 + 10;
    const mid = Math.max(-EDGE + half, Math.min(EDGE - half, bx));
    const low = alertY(e.key as BossKey);
    const y = low + stack(taken, { left: Math.min(mid - half, bx - 22), right: Math.max(mid + half, bx + 22), top: low - 28 - size, bottom: low + 22 });
    const left = (plot - PLOT_AIR) / (PLOT_SECONDS - PLOT_AIR);
    shape(c, '#fff6e0', ellipse(c, bx, y, 19), 3);
    stroke(c, '#e0453a', 6, () => c.arc(bx, y, 14, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left));
    c.font = `800 24px ${FONT}`;
    c.textAlign = 'center';
    c.fillStyle = INK;
    c.fillText('!', bx, y + 8);
    this.text(c, text, bx, y - 28, size, WARN);
  }

  /** Text, který nikdy nepřeteče přes okraj obrazovky. */
  private text(c: Ctx, text: string, x: number, y: number, size: number, color: string): void {
    c.font = `800 ${size}px ${FONT}`;
    c.textAlign = 'center';
    c.lineJoin = 'round';
    const half = c.measureText(text).width / 2 + 10;
    const at = Math.max(-EDGE + half, Math.min(EDGE - half, x));
    c.lineWidth = size / 4;
    c.strokeStyle = INK;
    c.strokeText(text, at, y);
    c.fillStyle = color;
    c.fillText(text, at, y);
  }

  private cloud(c: Ctx, x: number, y: number, w: number, k: number, drips: boolean): void {
    if (k <= 0) return;
    c.globalAlpha = 0.9 * k;
    const puff = (grow: number) => {
      c.beginPath();
      for (const [dx, dy, r] of [[-0.62, 0.06, 0.3], [-0.2, -0.14, 0.4], [0.28, -0.08, 0.36], [0.68, 0.08, 0.27]]) {
        c.moveTo(x + dx * w * k + r * w * k + grow, y + dy * w);
        c.arc(x + dx * w * k, y + dy * w + Math.sin(this.t * 2 + dx * 5) * 3, r * w * k + grow, 0, 7);
      }
    };
    puff(3);
    c.fillStyle = INK;
    c.fill();
    puff(0);
    c.fillStyle = '#b9d63c';
    c.fill();
    if (drips) this.drops(c, x, w * 0.9, 0.35 * k);
    c.globalAlpha = 1;
  }

  private drops(c: Ctx, x: number, w: number, a: number): void {
    c.globalAlpha = Math.max(0, Math.min(1, a * 1.6));
    for (let i = 0; i < 22; i++) {
      const p = (this.t * 2.6 + ((i * 37) % 22) / 22) % 1;
      const dx = (((i * 53) % 100) / 50 - 1) * w;
      const y = -205 + p * 205;
      shape(c, '#d9ee5e', () => { c.moveTo(x + dx, y - 15); c.quadraticCurveTo(x + dx + 8, y, x + dx, y + 3); c.quadraticCurveTo(x + dx - 8, y, x + dx, y - 15); }, 1.8);
    }
    c.globalAlpha = 1;
  }

  private bubble(c: Ctx, b: Bubble, size: number, taken: Box[], roof: number): void {
    c.font = `800 ${size}px ${FONT}`;
    const lines: string[] = [];
    for (const word of b.text.split(' ')) {
      const joined = lines.length ? `${lines.at(-1)} ${word}` : word;
      if (lines.length && c.measureText(joined).width <= size * 12) lines[lines.length - 1] = joined;
      else lines.push(word);
    }
    const w = Math.max(...lines.map((l) => c.measureText(l).width)) / 2 + size * 0.7;
    const h = lines.length * size * 1.12 + size * 0.7;
    const x = Math.max(-EDGE + w + 12, Math.min(EDGE - w - 12, b.x - Math.sign(b.x) * 40));
    const tip = Math.max(x - w + 26, Math.min(x + w - 26, b.x));
    const low = Math.max(b.y + 4, roof + h + 30);
    const tail = low + stack(taken, { left: x - w - 4, right: x + w + 4, top: low - 24 - h, bottom: low });
    const bottom = tail - 20;
    const pop = Math.min(1, b.age / 0.18);
    c.save();
    c.globalAlpha = Math.min(1, (SPEECH - b.age) / 0.4);
    c.translate(tip, tail);
    c.scale(0.5 + 0.5 * pop, 0.5 + 0.5 * pop);
    c.translate(-tip, -tail);
    shape(c, '#fff9ea', () => {
      c.roundRect(x - w, bottom - h, w * 2, h, 16);
      c.moveTo(tip - 13, bottom - 2);
      c.lineTo(tip, tail);
      c.lineTo(tip + 13, bottom - 2);
    }, 5);
    // Vnitřek ještě jednou bez čáry, ať mezi bublinou a ocáskem nezůstane.
    shape(c, '#fff9ea', () => {
      c.roundRect(x - w, bottom - h, w * 2, h, 16);
      c.moveTo(tip - 13, bottom - 4);
      c.lineTo(tip, tail);
      c.lineTo(tip + 13, bottom - 4);
    }, 0);
    c.fillStyle = INK;
    c.textAlign = 'center';
    lines.forEach((l, i) => c.fillText(l, x, bottom - h + size * (1.2 + i * 1.12)));
    c.restore();
  }

  // ---------- Konce ----------

  private end(c: Ctx, o: Ending): void {
    const fade = Math.min(1, (END - o.age) / 0.6);
    c.save();
    c.lineJoin = c.lineCap = 'round';
    const x = o.from + (o.x - o.from) * Math.min(1, o.age / 1.1);
    if (o.key === 'kral') {
      // Koruna vyletí, zatočí se a přistane na loužičce.
      const fly = Math.min(1, o.age / 1.1);
      const bounce = o.age > 1.1 && o.age < 1.5 ? Math.sin(((o.age - 1.1) / 0.4) * Math.PI) * 16 : 0;
      const tilt = o.age > 1.1 ? Math.sin((o.age - 1.1) * 13) * 0.35 * Math.max(0, 1.9 - o.age) + 0.12 : fly * Math.PI * 4 + 0.12;
      c.globalAlpha = fade;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4 + o.age;
        const far = 40 + 150 * ease(Math.min(1, o.age / 0.8));
        c.globalAlpha = Math.max(0, 1 - o.age / 0.8);
        star(c, o.from + Math.cos(a) * far, -70 + Math.sin(a) * far * 0.7, 9);
      }
      c.globalAlpha = fade;
      c.translate(x, -130 * (1 - fly) - Math.sin(fly * Math.PI) * 170 - bounce - 2);
      c.rotate(tilt);
      kingCrown(c);
    } else if (o.key === 'kralovna') {
      // Pomalu se rozteče a z loužičky stoupají bubliny.
      const melt = Math.min(1, o.age / 1.4);
      c.translate(x, 0);
      if (melt < 1) {
        c.save();
        c.globalAlpha = 1 - melt * melt;
        if (o.x < 0) c.scale(-1, 1);
        c.scale(1 + melt * 0.5, Math.max(0.06, 1 - melt));
        drawSlime(c, 'kralovna', { t: this.t, moving: false, hurt: true });
        c.restore();
      } else {
        c.save();
        c.globalAlpha = fade;
        c.translate(0, 4 + (o.age - 1.4) * 5);
        c.rotate(0.22);
        queenCrown(c);
        c.restore();
      }
      for (let i = 0; i < 14; i++) {
        const p = (o.age * 0.55 + i / 14) % 1;
        c.globalAlpha = fade * (1 - p) * Math.min(1, o.age * 3);
        shape(c, i % 3 ? '#e6f58a' : '#fdfcc8', ellipse(c, Math.sin(i * 2.4 + p * 3) * 80, -p * 210, 4 + (i % 4) * 3), 2);
      }
    } else {
      // Šátek prvního přeletí ke druhému. Po posledním zůstanou oba svázané na mašli.
      const p = Math.min(1, o.age / 1.1);
      c.globalAlpha = o.to === null ? fade : 1;
      if (typeof o.to === 'number') {
        if (p < 1) scarf(c, o.from + (o.to - o.from) * p, -80 - Math.sin(p * Math.PI) * 230, this.t * 7, 1);
      } else {
        const y = -190 * (1 - p) - 10;
        if (p < 1) for (const s of [-1, 1]) scarf(c, x + s * 90 * (1 - p), y - Math.sin(p * Math.PI) * 70, s * this.t * 6, s);
        else {
          c.translate(o.x, -12);
          const k = 1 + Math.sin(Math.min(1, (o.age - 1.1) / 0.3) * Math.PI) * 0.35;
          c.scale(k, k);
          bow(c);
          const up = Math.min(1, (o.age - 1.1) / 1.6);
          c.globalAlpha = fade * (1 - up);
          shape(c, '#e0567a', () => heart(c, 0, -34 - up * 80, 15), 2.5);
        }
      }
    }
    c.restore();
  }
}

function star(c: Ctx, x: number, y: number, r: number): void {
  shape(c, WARN, () => {
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      c.lineTo(x + Math.cos(a) * (i % 2 ? r * 0.45 : r), y + Math.sin(a) * (i % 2 ? r * 0.45 : r));
    }
    c.closePath();
  }, 1.8);
}

/** Slizový koláček v papírovém košíčku. */
function snack(c: Ctx): void {
  shape(c, '#c98a4b', poly(c, -15, 0, 15, 0, 10, 19, -10, 19), 2.6);
  stroke(c, INK, 1.4, () => { for (const x of [-5, 0, 5]) { c.moveTo(x, 3); c.lineTo(x * 0.8, 17); } });
  shape(c, '#ff9fc0', () => {
    c.moveTo(-19, 1);
    c.quadraticCurveTo(-20, -12, -9, -13);
    c.quadraticCurveTo(0, -25, 9, -13);
    c.quadraticCurveTo(20, -12, 19, 1);
    c.quadraticCurveTo(0, 7, -19, 1);
  }, 2.6);
  shape(c, '#e0453a', ellipse(c, 0, -20, 5), 2);
}

function scarf(c: Ctx, x: number, y: number, turn: number, s: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(Math.sin(turn) * 0.7);
  shape(c, s > 0 ? '#4f84ea' : '#3f6fd1', () => {
    c.moveTo(-34, -6);
    c.quadraticCurveTo(-12, -16, 4, -5);
    c.quadraticCurveTo(20, 5, 38, -6);
    c.lineTo(34, 8);
    c.quadraticCurveTo(16, 18, 0, 8);
    c.quadraticCurveTo(-14, -2, -32, 8);
    c.closePath();
  }, 2.6);
  c.restore();
}

function bow(c: Ctx): void {
  for (const s of [-1, 1]) {
    shape(c, '#3f6fd1', poly(c, s * 3, 2, s * 24, 20, s * 11, 22), 2.6);
    shape(c, s > 0 ? '#4f84ea' : '#3f6fd1', () => { c.moveTo(0, 0); c.quadraticCurveTo(s * 18, -24, s * 38, -14); c.quadraticCurveTo(s * 42, 8, s * 30, 12); c.quadraticCurveTo(s * 14, 10, 0, 0); }, 2.6);
  }
  shape(c, '#4f84ea', ellipse(c, 0, 0, 8), 2.6);
}
