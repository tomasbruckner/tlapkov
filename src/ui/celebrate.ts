// Konec hry: konfety po výhře, sliz stékající po obrazovce po prohře a odhalení toho, co se odemklo.
import { INK, fish, paw, slimeColor, star } from './art.ts';
import { el } from './dom.ts';
import { calm } from './motion.ts';

type Ctx = CanvasRenderingContext2D;
interface Scrap { x: number; y: number; vx: number; vy: number; r: number; turn: number; spin: number; color: string; kind: number }

const COLORS = ['#ffc94d', '#e0567a', '#58d3c0', '#b794e8', '#fff3dc', '#8fd06a'];
const REVEAL = 320; // ms mezi dvěma odhalenými kartami

/** Oživí okno po hře. Při omezeném pohybu zůstane, jak je. */
export function celebrate(panel: HTMLElement, won: boolean): void {
  if (calm()) return;
  panel.classList.add('finale', won ? 'won' : 'lost');
  const fresh = [...panel.querySelectorAll<HTMLElement>('.still')];
  fresh.forEach((e, i) => {
    e.classList.add('fresh');
    e.style.setProperty('--wait', `${500 + i * REVEAL}ms`);
  });
  const scraps: Scrap[] = [];
  if (won) for (const s of [0, 1]) for (let i = 0; i < 70; i++) scraps.push(scrap(s * innerWidth, innerHeight * 0.75, (s ? -1 : 1) * (120 + Math.random() * 620), -520 - Math.random() * 620));
  const bursts = fresh.map((e, i) => ({ e, at: (640 + i * REVEAL) / 1000 }));
  if (!scraps.length && !bursts.length && won) return;
  run(panel, won ? 5 : 3.6, (c, t, dt) => {
    while (bursts.length && bursts[0].at <= t) {
      const r = bursts.shift()!.e.getBoundingClientRect();
      for (let i = 0; i < 26; i++) {
        const a = (i / 26) * 2 * Math.PI;
        scraps.push(scrap(r.left + r.width / 2, r.top + r.height / 2, Math.cos(a) * (190 + Math.random() * 190), Math.sin(a) * 260 - 170, 0.8));
      }
    }
    if (!won) drips(c, t);
    c.globalAlpha = Math.min(1, ((won ? 5 : 3.6) - t) * 1.6);
    for (const s of scraps) {
      s.vy += 620 * dt;
      s.vx *= Math.pow(0.45, dt);
      s.vy = Math.min(s.vy, 190 + s.r * 9); // papír padá pomalu
      s.x += (s.vx + Math.sin(t * 3 + s.r * 5) * 26) * dt;
      s.y += s.vy * dt;
      s.turn += s.spin * dt;
      if (s.y < innerHeight + 20) drawScrap(c, s);
    }
    c.globalAlpha = 1;
  });
}

function scrap(x: number, y: number, vx: number, vy: number, k = 1): Scrap {
  const n = Math.floor(Math.random() * COLORS.length);
  return { x, y, vx, vy, r: (6 + Math.random() * 6) * k, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 12, color: COLORS[n], kind: Math.floor(Math.random() * 6) };
}

function drawScrap(c: Ctx, s: Scrap): void {
  c.save();
  c.translate(s.x, s.y);
  c.rotate(s.turn);
  if (s.kind === 0) fish(c, 0, 0, s.r, s.color);
  else if (s.kind === 1) paw(c, 0, 0, s.r, s.color);
  else {
    // Papírek se v letu překlápí.
    c.scale(1, 0.35 + Math.abs(Math.cos(s.turn * 1.7)) * 0.65);
    c.fillStyle = s.color;
    if (s.kind === 2) star(c, 0, 0, s.r);
    else {
      c.beginPath();
      c.rect(-s.r * 0.7, -s.r * 0.45, s.r * 1.4, s.r * 0.9);
    }
    c.fill();
  }
  c.restore();
}

/** Zelený sliz stéká shora a zase se vytáhne. */
function drips(c: Ctx, t: number): void {
  const w = innerWidth;
  const grow = Math.min(1, t / 1.1);
  const back = Math.max(0, (t - 2.5) / 1.1);
  const depth = innerHeight * 0.13 * (1 - Math.pow(1 - grow, 3)) * (1 - back * back);
  if (depth <= 1) return;
  const n = Math.max(6, Math.round(w / 95));
  const step = w / n;
  c.beginPath();
  c.moveTo(-10, -10);
  c.lineTo(-10, depth * 0.4);
  for (let i = 0; i < n; i++) {
    const long = depth * (0.5 + 0.5 * Math.abs(Math.sin(i * 2.3 + 1))) + Math.sin(t * 2 + i) * 3;
    const x = i * step;
    c.bezierCurveTo(x + step * 0.14, depth * 0.35, x + step * 0.12, long, x + step * 0.42, long);
    c.bezierCurveTo(x + step * 0.74, long, x + step * 0.7, depth * 0.35, x + step, depth * 0.38);
  }
  c.lineTo(w + 10, -10);
  c.closePath();
  c.fillStyle = slimeColor('zeleny');
  c.fill();
  c.lineWidth = 4;
  c.strokeStyle = INK;
  c.stroke();
}

/** Plátno přes celou stránku. Samo zmizí po čase, nebo hned, jak hráč okno zavře. */
function run(panel: HTMLElement, seconds: number, draw: (c: Ctx, t: number, dt: number) => void): void {
  const cv = el('canvas') as HTMLCanvasElement;
  cv.id = 'finale';
  cv.setAttribute('aria-hidden', 'true');
  cv.width = innerWidth;
  cv.height = innerHeight;
  document.body.append(cv);
  const c = cv.getContext('2d')!;
  let t = 0;
  let last = performance.now();
  const frame = (now: number) => {
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    t += dt;
    if (t >= seconds || !panel.isConnected) return cv.remove();
    c.clearRect(0, 0, cv.width, cv.height);
    draw(c, t, dt);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
