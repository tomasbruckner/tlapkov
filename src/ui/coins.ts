// Rybky letící z bojiště k počítadlu nahoře. Souřadnice jsou body obrazovky.
import { fish } from './art.ts';

interface Coin { x: number; y: number; age: number; dur: number; bend: number }

const MAX = 24;

export class Coins {
  private list: Coin[] = [];
  private to = { x: 0, y: 0 };
  private onLand: () => void;

  constructor(onLand: () => void) { this.onLand = onLand; }

  clear(): void { this.list = []; }

  launch(from: { x: number; y: number }[], to: { x: number; y: number }): void {
    this.to = to;
    from.slice(0, MAX - this.list.length).forEach(({ x, y }, i) => {
      this.list.push({ x, y, age: -i * 0.06, dur: 0.75 + (i % 3) * 0.08, bend: ((i % 5) - 2) * 26 });
    });
  }

  step(dt: number): void {
    for (const o of this.list) o.age += dt;
    const left = this.list.filter((o) => o.age < o.dur);
    if (left.length < this.list.length) this.onLand();
    this.list = left;
  }

  draw(c: CanvasRenderingContext2D): void {
    for (const o of this.list) {
      if (o.age < 0) continue;
      const p = o.age / o.dur;
      const e = p * p * (3 - 2 * p);
      const lift = Math.sin(p * Math.PI);
      const x = o.x + (this.to.x - o.x) * e + o.bend * lift;
      const y = o.y + (this.to.y - o.y) * e - 46 * lift * (1 - p);
      fish(c, x, y, 11 - 2 * p, '#ffd24d');
    }
  }
}
