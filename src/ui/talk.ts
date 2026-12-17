// Bubliny na bojišti: kdo zrovna mluví, kde bublina visí a jak vypadá. Texty a časování jsou v quips.ts.
// Ze hry jen čte. V jednu chvíli je vidět nejvýš jedna bublina a nikdy není nad slizy.
import { BOSSES } from '../sim/data.ts';
import type { LeaderKey, UnitKey } from '../sim/data.ts';
import type { Game, GameEvent } from '../sim/game.ts';
import { INK, LEADER_LOOKS, drawCat } from './art.ts';
import type { Ctx } from './art.ts';
import { calm } from './motion.ts';
import { Chatter, LEADER_QUIPS, UNIT_QUIPS, readTime } from './quips.ts';

const FONT = '"Baloo 2 Variable", "Trebuchet MS", sans-serif';
const CHEER = 0.6; // jak dlouho po zavření oken se ozve radost z odražené vlny
const LEADER_SHARE = 0.3; // jak často po vlně mluví vůdkyně místo obránkyně
/** Obránkyně: kam ukazuje zobáček a kde bublina začíná. Pod ní zůstane ukazatel životů i šipka nad hradbou. */
const HEAD = 104;
const OVER_WALL = 190;
/** Vůdkyně mluví ze střechy radnice. */
const ROOF = 226;

export interface Bubble {
  text: string;
  age: number;
  /** Kam ukazuje, ve světových jednotkách od země. */
  x: number; y: number;
  /** Spodek bubliny, ve světových jednotkách od země. */
  base: number;
  /** Bublina visí pod bodem, ne nad ním. */
  below?: boolean;
  /** Obránkyně, se kterou se hýbe. */
  unit?: number;
  leader?: LeaderKey;
}

/** Rozměry obrazovky, jak je má bojiště. */
export interface View { W: number; S: number; ground: number }

/** Boss a jeho představení mají přednost, ostatní mlčí. */
const bossHere = (game: Game): boolean => game.enemies.some((e) => e.key in BOSSES);

export class Talk {
  now: Bubble | null = null;
  private chat: Chatter;
  private rnd: () => number;
  private game: Game | null = null;
  /** Kdo už u hradby byl. Podruhé ani po přesunu se nehlásí. */
  private met = new Set<number>();
  private fled: { key: UnitKey; x: number } | null = null;
  private cheer = 0;
  private quiet = false;

  constructor(rnd: () => number = Math.random) {
    this.rnd = rnd;
    this.chat = new Chatter(rnd);
  }

  clear(): void {
    this.now = this.fled = this.game = null;
    this.cheer = 0;
    this.met.clear();
  }

  consume(events: GameEvent[]): void {
    for (const e of events) {
      if (e.k === 'flee') this.fled = { key: e.key, x: e.x };
      if (e.k === 'cleared') this.cheer = CHEER;
    }
  }

  /**
   * Posune čas a podívá se, jestli má někdo co říct. Volá se jen, když hra běží, v pauze a pod okny bublina počká.
   * dt jsou skutečné sekundy bez ohledu na rychlost hry, ať se text dá přečíst i při 3×. quiet = nikdo nemluví.
   */
  step(game: Game, dt: number, quiet: boolean): void {
    if (game !== this.game) {
      // V načtené hře už obránkyně u hradeb stojí, ty nepřišly teď.
      this.game = game;
      this.met = new Set(game.units.filter((u) => u.atPost).map((u) => u.id));
    }
    this.chat.step(dt);
    const come = game.units.filter((u) => u.atPost && !this.met.has(u.id));
    for (const u of come) this.met.add(u.id);
    const { fled } = this;
    this.fled = null;

    this.quiet = quiet || bossHere(game);
    if (this.quiet) {
      this.now = null;
      this.cheer = 0;
      return;
    }
    this.follow(game, dt);
    if (fled) this.unit(fled.key, 'flee', fled.x);
    else if (this.cheer > 0) {
      this.cheer -= dt;
      if (this.cheer <= 0) this.celebrate(game);
    } else if (come.length) this.unit(come[0].key, 'arrive', come[0].x, come[0].id);
  }

  private follow(game: Game, dt: number): void {
    const b = this.now;
    if (!b) return;
    b.age += dt;
    const u = b.unit === undefined ? undefined : game.units.find((o) => o.id === b.unit && !o.inside);
    if (u) b.x = u.x;
    if (b.age >= readTime(b.text) || (b.unit !== undefined && !u)) this.now = null;
  }

  private unit(key: UnitKey, moment: 'arrive' | 'flee' | 'win', x: number, unit?: number): void {
    const text = this.chat.pick(UNIT_QUIPS[key][moment], moment);
    if (text) this.now = { text, age: 0, x, y: HEAD, base: OVER_WALL, unit };
  }

  private celebrate(game: Game): void {
    const stand = game.units.filter((u) => u.atPost && !u.inside);
    if (!stand.length || this.rnd() < LEADER_SHARE) return this.leader(game.setup.leader, 'win');
    const u = stand[Math.min(stand.length - 1, Math.floor(this.rnd() * stand.length))];
    this.unit(u.key, 'win', u.x, u.id);
  }

  /** Vůdkyně použila schopnost, nebo chválí odraženou vlnu. */
  leader(key: LeaderKey, moment: 'skill' | 'win'): void {
    if (this.quiet) return;
    const text = this.chat.pick(LEADER_QUIPS[key][moment], moment);
    if (text) this.now = { text, age: 0, x: 0, y: ROOF - 14, base: ROOF, leader: key };
  }

  /** Odpověď na kliknutí na vtípek. Přijde vždycky hned, kromě chvil, kdy nikdo mluvit nemá. */
  answer(text: string, x: number, y: number, below = false): void {
    if (this.quiet) return;
    this.now = { text, age: 0, x, y: -y, base: below ? -y - 14 : -y + 14, below };
    this.chat.hold(text);
  }

  /** Kreslí se v bodech obrazovky, ať je písmo čitelné i v malém okně. */
  draw(c: Ctx, v: View): void {
    const b = this.now;
    if (!b) return;
    const left = readTime(b.text) - b.age;
    const size = Math.max(14, Math.min(20, 19 * v.S));
    c.save();
    c.font = `700 ${size}px ${FONT}`;
    const lines = wrap(b.text, size * 13, (s) => c.measureText(s).width);
    const face = b.leader ? size * 2.3 : 0;
    const w = Math.max(...lines.map((s) => c.measureText(s).width)) + size * 1.3 + face;
    const h = Math.max(lines.length * size * 1.1 + size * 0.7, face && size * 2.6);
    const tip = { x: v.W / 2 + b.x * v.S, y: v.ground - b.y * v.S };
    const x = boxLeft(tip.x, w, v.W, b.x);
    const y = v.ground - b.base * v.S - (b.below ? 0 : h);
    const edge = b.below ? y : y + h;

    c.globalAlpha = Math.max(0, Math.min(1, left * 5, b.age * 10 + 0.1));
    if (!calm() && b.age < 0.16) {
      const k = 0.7 + (b.age / 0.16) * 0.3;
      c.translate(tip.x, tip.y);
      c.scale(k, k);
      c.translate(-tip.x, -tip.y);
    }
    c.lineJoin = 'round';
    c.fillStyle = '#fff6e0';
    c.strokeStyle = INK;
    c.lineWidth = 2.5;
    c.beginPath();
    c.roundRect(x, y, w, h, size * 0.65);
    c.fill();
    c.stroke();
    // Zobáček přes okraj, aby čára mezi nimi zmizela.
    const root = Math.max(x + size, Math.min(x + w - size, tip.x));
    const inner = edge + (b.below ? 1.6 : -1.6);
    c.beginPath();
    c.moveTo(root - size * 0.38, inner);
    c.lineTo(tip.x, tip.y);
    c.lineTo(root + size * 0.38, inner);
    c.fill();
    c.stroke();
    if (b.leader) {
      c.save();
      c.beginPath();
      c.rect(x + 2, y - size, face + size * 0.4, h + size - 2);
      c.clip();
      c.translate(x + size * 1.5, y + h + size * 1.35);
      c.scale(size / 24, size / 24);
      drawCat(c, LEADER_LOOKS[b.leader], { t: 0.4 });
      c.restore();
    }
    c.fillStyle = INK;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    lines.forEach((s, i) => c.fillText(s, x + face + (w - face) / 2, y + h / 2 + (i - (lines.length - 1) / 2) * size * 1.1 + size * 0.06));
    c.restore();
  }
}

/** Levý okraj bubliny. Od hradby se natahuje k městu, nikdy ven ke slizům, a nepřečuhuje z obrazovky. */
export function boxLeft(tip: number, w: number, W: number, world: number): number {
  const at = world < -100 ? tip - 22 : world > 100 ? tip - w + 22 : tip - w / 2;
  return Math.max(8, Math.min(W - 8 - w, at));
}

/** Rozdělí větu na řádky, které se vejdou do šířky max. Krátké poslední slovo nenechá samotné. */
export function wrap(text: string, max: number, measure: (s: string) => number): string[] {
  const full = measure(text);
  if (full <= max) return [text];
  const room = Math.min(max, full / Math.ceil(full / max) * 1.18);
  const lines: string[] = [];
  for (const word of text.split(' ')) {
    const last = lines.at(-1);
    if (last !== undefined && measure(`${last} ${word}`) <= room) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}
