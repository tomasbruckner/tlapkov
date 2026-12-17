// Kreslení bojiště. Ze hry jen čte, nikdy ji nemění.
import { num, tr } from '../i18n.ts';
import { BOSSES, ENEMIES } from '../sim/data.ts';
import type { CardKey, EnemyKey, Side, TargetKind, UnitKey } from '../sim/data.ts';
import { statsOf, wallX } from '../sim/game.ts';
import type { Building, Game, GameEvent, Target, Unit, Wall } from '../sim/game.ts';
import type { Town } from '../sim/progress.ts';
import {
  DECOR_ART, FAR_DECOR, FRONT_DECOR, INK, drawBuilding, drawCat, drawHall, drawPuddle, drawSlime, drawStuck, drawWall, fish, shadow, slimeColor, unitLook, yarn,
} from './art.ts';
import { BossShow, isBoss, spread } from './bosses.ts';
import { STRIKE, drawFighter, drawTrail } from './attacks.ts';
import { Coins } from './coins.ts';
import { Effects, shotTail } from './effects.ts';
import { CLOUDS, JOKES, Jokes, cloud, jokeAt } from './jokes.ts';
import { calm } from './motion.ts';
import { framed, goal } from './pick.ts';
import type { Frame } from './pick.ts';
import { CAT, HALL, HOUSE, SQUARE, Sprites } from './sprites.ts';
import { Talk } from './talk.ts';
import { Townsfolk } from './townsfolk.ts';

const VIEW = 1500; // kolik světových jednotek se vejde na šířku; slizy přicházejí zpoza okraje
const FONT = '"Baloo 2 Variable", "Trebuchet MS", sans-serif';

/** O kolik výš patří ukazatel životů, když má sliz něco na hlavě. */
const HAT: Partial<Record<EnemyKey, number>> = { kral: 52, kralovna: 46, chuva: 26, samanka: 34, hrnec: 34 };

interface Blob { x: number; y: number; vx: number; vy: number; r: number; color: string; age: number; life: number }
interface Text { x: number; y: number; text: string; color: string; size: number; age: number; icon?: boolean }
type Shooter = Extract<GameEvent, { k: 'shot' }>['who'];
interface Shot { x0: number; x1: number; y0: number; y1: number; age: number; dur: number; who: Shooter }
interface Runner { x: number; dir: number; key: UnitKey; alt: boolean; age: number }
interface Sweep { k: 'yarn' | 'salt'; side: Side; age: number }
interface Ring { x: number; color: string; age: number }
/** Kde byl který sliz nakreslený naposledy, ať se rozplácne přesně tam. */
interface Seen { key: EnemyKey; d: number; side: Side; x: number; y: number }
interface Swing { key: UnitKey; x: number; y: number; dir: number; p: number }

const MAX_TEXTS = 40;

export interface Aim {
  /** Co míří: karta na stranu, na hradbu, budova na místo ve městě, nebo přesun vybraných. */
  kind: 'side' | 'wall' | 'slot' | null;
  /** Budova, kterou hráč staví: věž ukáže, kam dostřelí. */
  card?: CardKey;
  /** Místo vybrané budovy, nebo null. */
  building: number | null;
  hover: number | null;
  /** Hradba, ke které by klik poslal vybrané obránkyně. */
  goal: Wall | null;
  /** Rámeček, kterým hráč vybírá obránkyně. */
  frame: Frame | null;
  selected: Set<number>;
  valid: (t: Target) => boolean;
}

export class Scene {
  readonly canvas: HTMLCanvasElement;
  private c: CanvasRenderingContext2D;
  private bg = document.createElement('canvas');
  private W = 0;
  private H = 0;
  private S = 1;
  /** Kolikrát zvětšit čísla, aby šla přečíst i na telefonu. */
  private read = 1;
  private ground = 0;
  private t = 0;
  private shake = 0;
  private flash = 0;
  /** Výzdoba města podle nasbíraných hvězdiček. */
  town: Town = { decors: [], paws: 0 };
  /** Kam sahají panely nahoře na dané straně, v bodech obrazovky. */
  roof: (side: Side) => number = () => 0;
  /** Počítadlo rybek: kam mají doletět a co udělat, když doletí. */
  purse = { at: () => ({ x: 40, y: 34 }), land: () => {} };

  private blobs: Blob[] = [];
  private texts: Text[] = [];
  private shots: Shot[] = [];
  private runners: Runner[] = [];
  private sweeps: Sweep[] = [];
  private rings: Ring[] = [];
  private show = new BossShow({
    say: (x, y, text, color, size) => this.say(x, y, text, color, size),
    spray: (x, y, n, color, v) => this.spray(x, y, n, color, v),
    shake: (n) => { this.shake = Math.max(this.shake, n); },
  });
  private seen: Seen[] = [];
  private swings: Swing[] = [];
  private fx = new Effects();
  private folk = new Townsfolk();
  private jokes = new Jokes();
  readonly talk = new Talk();
  private coins = new Coins(() => this.purse.land());
  private sprites = new Sprites();

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.c = canvas.getContext('2d')!;
  }

  reset(): void {
    this.blobs = [];
    this.texts = [];
    this.shots = [];
    this.runners = [];
    this.sweeps = [];
    this.rings = [];
    this.show.reset();
    this.seen = [];
    this.fx.clear();
    this.folk.clear();
    this.jokes.clear();
    this.talk.clear();
    this.coins.clear();
    this.shake = this.flash = 0;
  }

  resize(bottom: number): void {
    const dpr = Math.min(2, devicePixelRatio || 1);
    this.W = innerWidth;
    this.H = innerHeight;
    this.S = this.W / VIEW;
    this.read = Math.max(1, Math.min(1.6, 0.75 / this.S));
    this.ground = this.H - bottom - 26;
    for (const cv of [this.canvas, this.bg]) {
      cv.width = Math.round(this.W * dpr);
      cv.height = Math.round(this.H * dpr);
    }
    this.c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const b = this.bg.getContext('2d')!;
    b.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.paintBackground(b);
    this.sprites.scale(this.S * dpr);
  }

  worldX(px: number): number { return (px - this.W / 2) / this.S; }
  screenX(x: number): number { return this.W / 2 + x * this.S; }

  /** Strana (a případně hradba), na kterou hráč ukazuje. Při stavbě nejbližší volné místo. */
  targetAt(px: number, game: Game, kind?: TargetKind | null): Target {
    const x = this.worldX(px);
    if (kind === 'slot') return this.slotAt(x, game);
    const side: Side = x < 0 ? 0 : 1;
    const up = game.walls[side].filter((w) => w.up);
    if (up.length < 2) return { side };
    const near = up.sort((a, b) => Math.abs(a.d - Math.abs(x)) - Math.abs(b.d - Math.abs(x)))[0];
    return { side, ring: game.walls[side].indexOf(near) };
  }

  /** Nejbližší volné místo pro budovu, přednostně na straně, kam hráč ukazuje. */
  private slotAt(x: number, game: Game): Target {
    const side: Side = x < 0 ? 0 : 1;
    const open = game.openSlots(side).length ? game.openSlots(side) : game.openSlots();
    const best = open.sort((a, b) => Math.abs(a - x) - Math.abs(b - x))[0];
    return best === undefined ? { side } : { side: best < 0 ? 0 : 1, x: best };
  }

  /** Budova pod myší, nebo null. `slack` je o kolik bodů se smí netrefit prst. */
  buildingAt(px: number, py: number, game: Game, slack = 0): Building | null {
    if (py < this.ground - 110 * this.S - slack || py > this.ground + 14 * this.S + slack) return null;
    const off = (b: Building) => Math.abs(this.screenX(b.x) - px);
    return game.buildings.filter((b) => off(b) < 32 * this.S + slack).sort((a, b) => off(a) - off(b))[0] ?? null;
  }

  /** Bod na obrazovce nad místem ve městě, kam se dá přichytit okénko. */
  above(x: number): { left: number; top: number } {
    return { left: this.screenX(x), top: this.ground - 118 * this.S };
  }

  /** Bod na obrazovce, kam letí karta zahraná na tenhle cíl. */
  spot(t: Target, game: Game): { x: number; y: number } {
    const wall = game.walls[t.side][t.ring ?? 0];
    return { x: this.screenX(t.x ?? (wall ? wallX(wall) : 0)), y: this.ground - 60 * this.S };
  }

  unitAt(px: number, py: number, game: Game): Unit | null {
    let best: Unit | null = null;
    let dist = Math.max(30 * this.S + 8, 24); // prst potřebuje místo i na malé obrazovce
    for (const u of game.units) {
      if (u.inside) continue;
      const d = Math.hypot(this.screenX(u.x) - px, this.ground + this.depth(u) * this.S - 40 * this.S - py);
      if (d < dist) { dist = d; best = u; }
    }
    return best;
  }

  /** Obránkyně v taženém rámečku. */
  unitsIn(f: Frame, game: Game): number[] {
    return framed(game.units.filter((u) => !u.inside).map((u) => {
      const bottom = this.ground + this.depth(u) * this.S;
      return { id: u.id, x: this.screenX(u.x), top: bottom - 80 * this.S, bottom };
    }), f);
  }

  /** Hradba, ke které klik sem pošle vybrané obránkyně, nebo null, když se jím jen vybírá. */
  goalAt(px: number, py: number, game: Game, picked: Set<number>): Wall | null {
    const { side, ring } = this.targetAt(px, game);
    return goal(game.units, picked, this.unitAt(px, py, game), ring === undefined ? game.frontWall(side) : game.walls[side][ring]);
  }

  /** Šipka nad hradbou přesune všechny obránkyně na druhou stranu. */
  arrowAt(px: number, py: number, game: Game, slack = 0): Wall | null {
    return this.arrows(game).find((a) => Math.hypot(a.x - px, a.y - py) < 20 + slack)?.wall ?? null;
  }

  /** Klik, o který nikdo jiný nestál: když je pod ním skrytý vtípek, spustí ho a vrátí jeho zvuk. */
  poke(px: number, py: number): 'meow' | 'click' | null {
    const { W, S, ground, t } = this;
    const found = jokeAt({ px, py, x: this.worldX(px), y: (py - ground) / S, S, W, ground, t, decors: this.town.decors, folk: this.folk.list });
    if (!found) return null;
    this.talk.answer(this.jokes.hit(found), found.x, found.y, found.below);
    if (found.key === 'obyvatelka') this.folk.list[found.i].hop = 0.35;
    return JOKES[found.key].sound;
  }

  private arrows(game: Game): { wall: Wall; x: number; y: number }[] {
    return game.walls.flat()
      .filter((w) => w.up && game.units.some((u) => u.wall === w && !u.inside) && game.frontWall((1 - w.side) as Side))
      .map((wall) => ({ wall, x: this.screenX(wallX(wall)), y: this.ground - 158 * this.S }));
  }

  private depth(o: { id: number }): number { return (o.id % 3) * 7 - 3; }

  // ---------- Události ----------

  /** Boss právě dohrává svůj konec, okno s výsledkem má počkat. */
  get bossEnding(): boolean { return this.show.ending; }

  consume(events: GameEvent[]): void {
    this.show.consume(events);
    this.talk.consume(events);
    const still = calm();
    for (const e of events) {
      switch (e.k) {
        case 'shot':
          this.shots.push({
            x0: e.from, x1: e.to, y0: e.who === 'vez' ? -105 : e.who === 'budova' ? -62 : e.who === 'katapult' ? -70 : e.who === 'balista' ? -44 : e.who === 'kralovna' ? -60 : -38, y1: e.who === 'kralovna' ? -45 : -20, age: 0, who: e.who,
            dur: e.who === 'katapult' ? 0.55 : e.who === 'bomberka' || e.who === 'kralovna' ? 0.4 : 0.2,
          });
          break;
        case 'hit':
          this.say(e.x, -e.r * 1.7 - 8, num(e.n), '#fff', 15 + Math.min(9, e.n));
          this.fx.hit(e.x, e.r);
          break;
        case 'splat': {
          const r = ENEMIES[e.key].radius;
          if (!(e.key in BOSSES)) {
            const at = this.lastSeen(e.key, e.x);
            this.fx.splat(e.key, at?.x ?? e.x, at?.y ?? 4, still);
            if (r > 40) this.shake = 10;
            break;
          }
          this.spray(e.x, -r, 8 + r / 3, slimeColor(e.key), 150 + r * 2);
          if (r > 40) this.shake = 10;
          break;
        }
        case 'flee': this.runners.push({ x: e.x, dir: e.x > 0 ? -1 : 1, key: e.key, alt: e.alt, age: 0 }); break;
        case 'heal': this.say(e.x, -88, `+${num(e.n)}`, '#8ff0c0', 17); break;
        case 'gold': this.say(0, -212, `+${num(e.n)}`, '#ffd24d', e.why === 'tax' ? 24 : 28, true); if (!still) this.payOut(e.n, e.why === 'tax'); break;
        case 'wallHit':
          this.fx.wallHit(e.x, still);
          this.shake = Math.max(this.shake, 2);
          break;
        case 'wallFall':
          this.fx.wallFall(e.x, still);
          this.shake = 22;
          this.say(e.x, -130, tr('Hradba padla!'), '#ff8a76', 30);
          break;
        case 'rage':
          this.say(e.x, -150, tr('Zuří!'), '#ff8a76', 34);
          this.spray(e.x, -80, 20, slimeColor(e.key), 190);
          this.shake = 10;
          break;
        case 'gulp':
          this.say(e.x, -96, tr('Ham!'), '#ffb3a0', 24);
          this.spray(e.x, -30, 10, slimeColor('hltoun'), 130);
          break;
        case 'freed':
          this.rings.push({ x: e.x, color: '#ffd24d', age: 0 });
          this.say(e.x, -96, tr('Je venku!'), '#ffd24d', 22);
          break;
        case 'unload': this.spray(e.x, -50, 14, slimeColor('maly'), 170); break;
        case 'mend': this.rings.push({ x: e.x, color: '#8ff0c0', age: 0 }); break;
        case 'hallHit':
          this.shake = Math.max(this.shake, 6);
          if (still) this.rings.push({ x: 0, color: '#ff8a76', age: 0 });
          else this.flash = 0.35;
          this.fx.hallHit(still);
          break;
        case 'build': this.fx.build(e.x, still); break;
        case 'upgrade':
          this.fx.upgrade(e.x, still);
          this.rings.push({ x: e.x, color: '#ffd24d', age: 0 });
          break;
        case 'yarn':
        case 'salt': this.sweeps.push({ k: e.k, side: e.side, age: 0 }); break;
        case 'meow': this.rings.push({ x: e.x, color: '#ffd24d', age: 0 }); break;
        case 'repair':
        case 'snack': this.rings.push({ x: e.x, color: '#8ff0c0', age: 0 }); break;
        case 'cream': for (const d of [380, 540, 700]) this.spray((e.side ? 1 : -1) * d, -8, 12, '#fffaf0', 130); break;
        case 'fireworks':
          ['#e0567a', '#ffd24d', '#58d3c0', '#b794e8'].forEach((color, i) =>
            this.fx.firework((e.side ? 1 : -1) * (340 + i * 120), -190 - (i % 2) * 70, color, i * 0.1, still));
          break;
        case 'spell': this.rings.push({ x: e.x, color: '#b794e8', age: 0 }); break;
        case 'purse': this.spray(e.x, -60, 22, '#ffd24d', 170); break;
        default: break;
      }
    }
  }

  /** Poslední místo slizu, který se právě rozplácl. Událost zná jen jeho polohu v pravidlech. */
  private lastSeen(key: EnemyKey, x: number): Seen | undefined {
    const side: Side = x < 0 ? 0 : 1;
    const near = this.seen.filter((o) => o.key === key && o.side === side).sort((a, b) => Math.abs(a.d - Math.abs(x)) - Math.abs(b.d - Math.abs(x)))[0];
    if (near) this.seen.splice(this.seen.indexOf(near), 1);
    return near;
  }

  /** Rybky letí k počítadlu: daň od obyvatelek z náměstí, ostatní z radnice. */
  private payOut(n: number, tax: boolean): void {
    const from = (tax ? this.folk.pay() : []).map((x) => ({ x: this.screenX(x), y: this.ground - 44 * this.S }));
    while (from.length < Math.min(6, Math.ceil(n / 2))) from.push({ x: this.screenX((from.length % 3 - 1) * 16), y: this.ground - 60 * this.S });
    this.coins.launch(from, this.purse.at());
  }

  private say(x: number, y: number, text: string, color: string, size: number, icon = false): void {
    if (this.texts.length >= MAX_TEXTS) this.texts.shift();
    this.texts.push({ x: x + (Math.random() - 0.5) * 18, y, text, color, size, age: 0, icon });
  }

  private spray(x: number, y: number, n: number, color: string, v: number): void {
    for (let i = 0; i < n; i++) {
      const a = -Math.PI * Math.random();
      const s = v * (0.4 + Math.random());
      this.blobs.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s * 1.2, r: 2 + Math.random() * 5, color, age: 0,
        life: 0.4 + Math.random() * 0.5,
      });
    }
  }

  // ---------- Snímek ----------

  draw(game: Game, alpha: number, dt: number, aim: Aim): void {
    this.t += dt;
    const c = this.c;
    c.save();
    c.drawImage(this.bg, 0, 0, this.W, this.H);
    if (this.shake > 0.2 && !calm()) {
      c.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake);
    }
    this.shake *= Math.pow(0.02, dt);
    this.drawClouds(c);
    this.jokes.drawSky(c, this.t, this.W, this.ground);

    c.translate(this.W / 2, this.ground);
    c.scale(this.S, this.S);
    this.age(dt);
    this.show.update(game, dt);
    this.show.under(c, game);
    this.folk.step(dt, game.free, game.phase === 'lost' || game.enemies.some((e) => e.d < 215));

    this.jokes.drawFar(c, this.t, calm(), this.sprites);
    this.drawAim(c, game, aim);
    for (const p of game.puddles) this.at((p.side ? 1 : -1) * p.d, 7, 1, () => drawPuddle(c, p.key, p.r, p.left, this.t));
    for (const side of [0, 1] as const) {
      const left = game.cream[side];
      if (left <= 0) continue;
      c.globalAlpha = 0.85 * Math.min(1, left);
      c.fillStyle = '#fffaf0';
      c.beginPath();
      for (let i = 0; i < 8; i++) c.ellipse((side ? 1 : -1) * (330 + i * 62), 7 + (i % 2) * 5, 52, 9, 0, 0, 7);
      c.fill();
    }
    c.globalAlpha = 1;

    this.fx.drawBack(c);
    this.drawTown(c, game, aim.building);
    this.jokes.drawTown(c, this.t, calm(), game.setup.leader);
    this.drawFolk(c, game);
    this.drawUnits(c, game, alpha, aim, false);
    for (const w of game.walls.flat()) this.at(wallX(w) + this.fx.sway(wallX(w)), 4, 1, () => {
      c.save();
      c.scale(...this.fx.stretch(wallX(w)));
      drawWall(c, w.up ? w.hp / w.max : 0, w.outer);
      c.restore();
      if (w.up) this.bar(c, -126 + (w.outer ? 14 : 0), 52, w.hp / w.max, '#9fd8ff', `${Math.ceil(w.hp)}`);
    });
    this.drawUnits(c, game, alpha, aim, true);
    this.drawEnemies(c, game, alpha);
    this.show.over(c, game, this.S, (side) => (this.roof(side) - this.ground) / this.S);
    this.fx.drawSplats(c);
    for (const s of this.swings) this.at(s.x, s.y, s.dir, () => drawTrail(c, s.key, s.p));
    this.drawEffects(c);
    c.restore();
    this.coins.draw(c);
    this.sprites.tidy();

    this.talk.draw(c, { W: this.W, S: this.S, ground: this.ground });
    this.drawArrows(c, game);
    if (aim.frame) this.drawFrame(c, aim.frame, aim.selected.size);
    if (this.flash > 0) {
      c.fillStyle = `rgba(214,52,52,${this.flash * 0.6})`;
      c.fillRect(0, 0, this.W, this.H);
      this.flash -= dt;
    }
  }

  private at(x: number, y: number, dir: number, f: () => void): void {
    this.c.save();
    this.c.translate(x, y);
    if (dir < 0) this.c.scale(-1, 1);
    f();
    this.c.restore();
  }

  private bar(c: CanvasRenderingContext2D, y: number, w: number, f: number, color: string, label?: string): void {
    const h = label ? 12 : 7;
    c.save();
    c.translate(0, y + h);
    c.scale(this.read, this.read);
    y = -h;
    c.fillStyle = INK;
    c.beginPath();
    c.roundRect(-w / 2 - 2, y - 2, w + 4, h + 4, 5);
    c.fill();
    c.fillStyle = color;
    c.beginPath();
    c.roundRect(-w / 2, y, Math.max(2, w * Math.max(0, f)), h, 3);
    c.fill();
    if (label) {
      c.fillStyle = INK;
      c.font = `800 15px ${FONT}`;
      c.textAlign = 'center';
      c.lineWidth = 3;
      c.strokeStyle = 'rgba(255,255,255,.75)';
      c.strokeText(label, 0, y + 11.5);
      c.fillText(label, 0, y + 11.5);
    }
    c.restore();
  }

  private drawTown(c: CanvasRenderingContext2D, game: Game, chosen: number | null): void {
    const decor = (front: boolean) => {
      const keys = this.town.decors.filter((key) => FRONT_DECOR.has(key) === front);
      // Co je daleko od náměstí, se do společného obrázku nevejde.
      for (const key of keys) if (FAR_DECOR.has(key)) this.at(0, 0, 1, () => DECOR_ART[key](c, this.t));
      const near = keys.filter((key) => !FAR_DECOR.has(key));
      if (!near.length) return;
      this.sprites.hold(c, `d${front}`, near.join(), 15, SQUARE, (o) => {
        for (const key of near) {
          o.save();
          DECOR_ART[key](o, this.t);
          o.restore();
        }
      });
    };
    decor(false);
    const used = new Map(game.buildings.map((b) => [b.x, b]));
    for (const x of game.slots) {
      const b = used.get(x);
      this.at(x, 0, 1, () => {
        if (!b) {
          c.setLineDash([7, 6]);
          c.lineWidth = 2.5;
          c.strokeStyle = 'rgba(58,34,56,.35)';
          c.beginPath();
          c.roundRect(-28, -12, 56, 18, 8);
          c.stroke();
          c.setLineDash([]);
          return;
        }
        if (x === chosen) {
          c.beginPath();
          c.ellipse(0, 2, 40, 10, 0, 0, 7);
          c.fillStyle = 'rgba(255,210,77,.55)';
          c.fill();
          c.lineWidth = 2.5;
          c.strokeStyle = '#fff6e0';
          c.stroke();
        }
        shadow(c, 36);
        c.scale(...this.fx.stretch(x));
        if ((b.key === 'vez' || b.key === 'katapult' || b.key === 'balista') && b.side === 0) c.scale(-1, 1);
        // Za padlou hradbou je budova zavřená.
        const open = game.working(b);
        if (!open) c.globalAlpha = 0.55;
        this.sprites.hold(c, `b${x}`, `${b.key}${b.level}${open}`, open ? 15 : 2, HOUSE, (o) => {
          if (!open) o.filter = 'grayscale(0.9)';
          drawBuilding(o, b.key, this.t, b.level);
        });
      });
    }
    this.at(this.fx.sway(0), 2, 1, () => {
      shadow(c, 72);
      const full = game.mods.hallHp;
      const left = game.hall / full;
      this.sprites.hold(c, 'hall', `${left < 0.67}${left < 0.34}${this.town.paws}`, 20, HALL, (o) => drawHall(o, this.t, left, this.town.paws));
      // Radnici, která vydrží jediný zásah, je to vidět celou dobu.
      if (left < 1 || full === 1) this.bar(c, -212, 96, left, '#ff9a86', `${Math.ceil(game.hall)}`);
    });
    decor(true);
  }

  /** Volné obyvatelky na náměstí. Po výhře poskakují. */
  private drawFolk(c: CanvasRenderingContext2D, game: Game): void {
    for (const r of this.folk.list) {
      const t = this.t + r.id * 2.3;
      const walk = r.wait <= 0;
      const hop = game.phase === 'won' ? Math.abs(Math.sin(t * 7)) * 14 : Math.sin((r.hop / 0.35) * Math.PI) * 13;
      this.at(r.x, 10 + (r.id % 3) * 3, r.goal < r.x ? -1 : 1, () => {
        c.scale(0.6, 0.6);
        shadow(c, 18);
        c.translate(0, -Math.max(0, r.hop > 0 || game.phase === 'won' ? hop : 0));
        this.sprites.hold(c, `o${r.id}`, '', walk ? 30 : 12, CAT, (o) => drawCat(o, r.look, { t, walk }));
      });
    }
  }

  /** Kolik z útoku uplynulo, 1 a víc je klid. Trubačka neútočí, v boji troubí do rytmu. */
  private swingOf(u: Unit, game: Game): number {
    const { haste, daunt } = statsOf(u);
    if (!haste && !daunt) return (game.time - u.atkAt) / STRIKE;
    const busy = u.atPost && game.enemies.some((e) => e.side === u.wall.side && e.d < u.wall.d + 200);
    return busy ? ((game.time + u.id * 0.37) % 1.1) / STRIKE : 1;
  }

  private drawUnits(c: CanvasRenderingContext2D, game: Game, alpha: number, aim: Aim, front: boolean): void {
    const list = game.units.filter((u) => !u.inside && statsOf(u).front === front).sort((a, b) => this.depth(a) - this.depth(b));
    const still = calm();
    if (!front) this.swings = [];
    for (const u of list) {
      const x = u.px + (u.x - u.px) * alpha;
      const walk = !u.atPost || Math.abs(u.x - u.px) > 0.5;
      const home = u.wall.side === 0 ? -1 : 1;
      const dir = Math.abs(u.x - u.px) > 0.5 ? Math.sign(u.x - u.px) : home;
      const p = this.swingOf(u, game);
      if (p > 0 && p < 1) this.swings.push({ key: u.key, x, y: this.depth(u), dir, p });
      this.at(x, this.depth(u), dir, () => {
        if (aim.selected.has(u.id)) {
          c.beginPath();
          c.ellipse(0, 1, 24, 8, 0, 0, 7);
          c.fillStyle = 'rgba(255,210,77,.55)';
          c.fill();
          c.lineWidth = 2.5;
          c.strokeStyle = '#fff6e0';
          c.stroke();
        } else shadow(c, 18);
        const look = unitLook(u.key, u.alt);
        const pose = { t: this.t + u.id * 1.37, walk, up: u.card, alt: u.alt, hurt: game.time - u.hurtAt < 0.18 };
        if (game.phase === 'won' && !still) c.translate(0, -Math.abs(Math.sin(pose.t * 7)) * 16);
        if (walk || p < 1) drawFighter(c, u.key, pose, p, still, look);
        else this.sprites.hold(c, `u${u.id}`, `${pose.hurt}`, 14, CAT, (o) => drawCat(o, look, pose));
        if (u.hp < u.max - 0.5) this.bar(c, -100, 34, u.hp / u.max, '#8ff0a0');
      });
    }
  }

  private drawEnemies(c: CanvasRenderingContext2D, game: Game, alpha: number): void {
    const list = [...game.enemies].sort((a, b) => ENEMIES[b.key].radius - ENEMIES[a.key].radius || this.depth(a) - this.depth(b));
    this.seen = [];
    for (const e of list) {
      const r = ENEMIES[e.key].radius;
      const at = e.pd + (e.d - e.pd) * alpha + spread(e);
      const pose = isBoss(e.key) ? this.show.pose(e, at, game) : null;
      const d = pose?.d ?? at;
      const s = e.side === 0 ? -1 : 1;
      const prey = game.swallowed(e);
      this.seen.push({ key: e.key, d: e.d, side: e.side, x: s * d, y: this.depth(e) + 4 });
      this.at(s * d, this.depth(e) + 4, s, () => {
        shadow(c, r);
        c.save();
        if (pose) {
          c.translate(0, pose.y);
          c.scale(pose.w, pose.h);
        }
        this.sprites.slime(c, e.key, {
          t: this.t + e.id * 0.83, moving: Math.abs(e.d - e.pd) > 0.01,
          swing: (game.time - e.atkAt) / 0.3,
          hurt: game.time - e.hurtAt < 0.14, rage: game.enraged(e),
          prey: prey && unitLook(prey.key, prey.alt), riders: e.riders,
        });
        c.restore();
        const stuck = game.puddleAt(e);
        if (stuck) drawStuck(c, stuck.key, r);
      });
      if (pose) this.at(s * d, pose.y, 1, () => this.show.bar(c, e, -r * 1.75 - (HAT[e.key] ?? 12)));
      else if (e.hp < e.max - 0.1) {
        this.at(s * d, 0, 1, () => this.bar(c, -r * 1.75 - (HAT[e.key] ?? 12), Math.max(30, r * 1.3), e.hp / e.max, '#ffb35c'));
      }
    }
  }

  /** Rámeček výběru a kolik obránkyň je vybraných. */
  private drawFrame(c: CanvasRenderingContext2D, f: Frame, n: number): void {
    const [x, y] = [Math.min(f.x0, f.x1), Math.min(f.y0, f.y1)];
    const [w, h] = [Math.abs(f.x1 - f.x0), Math.abs(f.y1 - f.y0)];
    c.fillStyle = 'rgba(255,210,77,.18)';
    c.fillRect(x, y, w, h);
    c.lineWidth = 2;
    c.strokeStyle = '#fff6e0';
    c.strokeRect(x, y, w, h);
    if (!n) return;
    c.font = `800 22px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'alphabetic';
    c.lineWidth = 5;
    c.lineJoin = 'round';
    c.strokeStyle = INK;
    c.strokeText(`${n}`, x + w / 2, y - 8);
    c.fillStyle = '#fff6e0';
    c.fillText(`${n}`, x + w / 2, y - 8);
  }

  private drawAim(c: CanvasRenderingContext2D, game: Game, aim: Aim): void {
    if (!aim.kind) return;
    if (aim.kind === 'slot') return this.drawSlotAim(c, game, aim);
    const hover = aim.hover === null ? null : this.targetAt(aim.hover, game);
    for (const side of [0, 1] as const) {
      const s = side === 0 ? -1 : 1;
      const walls = aim.kind === 'side' ? [undefined] : game.walls[side].filter((w) => w.up);
      for (const w of walls) {
        const ring = w ? game.walls[side].indexOf(w) : -1;
        const target: Target = w && walls.length > 1 ? { side, ring } : { side };
        const ok = aim.valid(target);
        const hot = aim.selected.size ? !!w && aim.goal === w : hover?.side === side && (hover.ring === undefined || !w || hover.ring === ring);
        const color = ok ? '255,226,130' : '214,90,80';
        const x = w ? s * w.d : s * 480;
        const half = w ? 78 : 380;
        const g = c.createLinearGradient(0, -260, 0, 10);
        g.addColorStop(0, `rgba(${color},0)`);
        g.addColorStop(1, `rgba(${color},${hot ? 0.75 : 0.28})`);
        c.fillStyle = g;
        c.fillRect(x - half, -260, half * 2, 290);
        if (ok) {
          const y = -205 - Math.abs(Math.sin(this.t * 4)) * 10;
          c.fillStyle = hot ? '#fff6e0' : 'rgba(255,246,224,.6)';
          c.strokeStyle = INK;
          c.lineWidth = 3;
          c.beginPath();
          for (const [dx, dy] of [[-9, -24], [9, -24], [9, -4], [20, -4], [0, 18], [-20, -4], [-9, -4]]) c.lineTo(x + dx, y + dy);
          c.closePath();
          c.fill();
          c.stroke();
        }
      }
    }
  }

  /** Volná místa pro budovu. Nad tím, kam hráč ukazuje, šipka; věž a katapult ukážou dostřel. */
  private drawSlotAim(c: CanvasRenderingContext2D, game: Game, aim: Aim): void {
    const hover = aim.hover === null ? undefined : this.slotAt(this.worldX(aim.hover), game).x;
    for (const x of game.openSlots()) {
      const hot = x === hover;
      const ok = aim.valid({ side: x < 0 ? 0 : 1, x });
      const color = ok ? '255,226,130' : '214,90,80';
      const g = c.createLinearGradient(0, -150, 0, 10);
      g.addColorStop(0, `rgba(${color},0)`);
      g.addColorStop(1, `rgba(${color},${hot ? 0.8 : 0.3})`);
      c.fillStyle = g;
      c.fillRect(x - 32, -150, 64, 160);
      if (!hot || !ok) continue;
      if (aim.card === 'vez' || aim.card === 'katapult' || aim.card === 'balista') {
        const reach = game.reach({ x, key: aim.card }) * Math.sign(x);
        c.setLineDash([10, 8]);
        c.lineWidth = 3;
        c.strokeStyle = 'rgba(255,246,224,.8)';
        c.beginPath();
        c.moveTo(x, -24);
        c.lineTo(reach, -24);
        c.stroke();
        c.setLineDash([]);
        c.fillStyle = '#fff6e0';
        c.beginPath();
        c.arc(reach, -24, 6, 0, 7);
        c.fill();
      }
      const y = -150 - Math.abs(Math.sin(this.t * 4)) * 10;
      c.fillStyle = '#fff6e0';
      c.strokeStyle = INK;
      c.lineWidth = 3;
      c.beginPath();
      for (const [dx, dy] of [[-9, -24], [9, -24], [9, -4], [20, -4], [0, 18], [-20, -4], [-9, -4]]) c.lineTo(x + dx, y + dy);
      c.closePath();
      c.fill();
      c.stroke();
    }
  }

  private drawArrows(c: CanvasRenderingContext2D, game: Game): void {
    if (game.phase !== 'play') return;
    for (const { wall, x, y } of this.arrows(game)) {
      c.save();
      c.translate(x, y);
      if (wall.side === 1) c.scale(-1, 1);
      c.fillStyle = '#fff3dc';
      c.strokeStyle = INK;
      c.lineWidth = 2.5;
      c.lineJoin = 'round';
      c.beginPath();
      c.arc(0, 0, 15, 0, 7);
      c.fill();
      c.stroke();
      c.fillStyle = INK;
      c.beginPath();
      for (const [dx, dy] of [[-8, -3], [1, -3], [1, -8], [9, 0], [1, 8], [1, 3], [-8, 3]]) c.lineTo(dx, dy);
      c.closePath();
      c.fill();
      c.restore();
    }
  }

  // ---------- Efekty ----------

  private age(dt: number): void {
    const live = <T extends { age: number }>(a: T[], max: (o: T) => number) => {
      for (const o of a) o.age += dt;
      return a.filter((o) => o.age < max(o));
    };
    for (const b of this.blobs) {
      b.vy += 620 * dt;
      b.x += b.vx * dt;
      b.y = Math.min(2, b.y + b.vy * dt);
    }
    for (const r of this.runners) r.x += r.dir * 260 * dt;
    this.blobs = live(this.blobs, (o) => o.life);
    this.texts = live(this.texts, () => 1.1);
    for (const s of this.shots) if (s.age + dt >= s.dur) this.fx.land(s.who, s.x1, s.y1, calm());
    this.shots = live(this.shots, (o) => o.dur);
    this.fx.step(dt);
    this.coins.step(dt);
    this.jokes.step(dt);
    this.runners = live(this.runners, (o) => (Math.abs(o.x) < 25 ? 0 : 4));
    this.sweeps = live(this.sweeps, () => 0.9);
    this.rings = live(this.rings, () => 0.8);
  }

  private drawEffects(c: CanvasRenderingContext2D): void {
    for (const r of this.runners) {
      this.at(r.x, 8, r.dir, () => {
        shadow(c, 18);
        drawCat(c, unitLook(r.key, r.alt), { t: this.t, walk: true, hurt: true });
        c.fillStyle = 'rgba(140,220,110,.85)';
        for (const [x, y, q] of [[-8, -72, 7], [6, -30, 6], [-10, -24, 5], [12, -62, 4]]) {
          c.beginPath();
          c.ellipse(x, y, q, q * 1.3, 0, 0, 7);
          c.fill();
        }
      });
    }
    for (const s of this.shots) {
      const p = s.age / s.dur;
      const x = s.x0 + (s.x1 - s.x0) * p;
      const arc = s.who === 'katapult' ? 130 : s.who === 'bomberka' || s.who === 'kralovna' ? 70 : 12;
      const at = (q: number): [number, number] => [s.x0 + (s.x1 - s.x0) * q, s.y0 + (s.y1 - s.y0) * q - Math.sin(q * Math.PI) * arc];
      const y = at(p)[1];
      shotTail(c, s.who, p, at);
      if (s.who === 'bomberka') {
        yarn(c, x, y, 9, '#e0567a', this.t * 14);
        continue;
      }
      if (s.who === 'carodejka' || s.who === 'kralovna' || s.who === 'katapult') {
        const acid = s.who === 'kralovna';
        const stone = s.who === 'katapult';
        c.fillStyle = stone ? '#b9aec2' : acid ? '#d9ee5e' : '#ffe9a0';
        c.strokeStyle = stone ? INK : acid ? '#56700f' : '#8550c9';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(x, y, acid || stone ? 10 : 7, 0, 7);
        c.fill();
        c.stroke();
        continue;
      }
      const a = Math.atan2(s.y1 - s.y0 - Math.cos(p * Math.PI) * arc * Math.PI, s.x1 - s.x0);
      c.save();
      c.translate(x, y);
      c.rotate(a);
      c.lineWidth = 3;
      c.strokeStyle = INK;
      c.beginPath();
      c.moveTo(-16, 0);
      c.lineTo(8, 0);
      c.stroke();
      c.fillStyle = '#fff3dc';
      c.beginPath();
      c.moveTo(6, -5);
      c.lineTo(16, 0);
      c.lineTo(6, 5);
      c.fill();
      c.restore();
    }
    for (const s of this.sweeps) {
      const p = s.age / 0.9;
      const dir = s.side === 0 ? -1 : 1;
      if (s.k === 'yarn') {
        yarn(c, dir * (120 + p * 800), -44 - Math.abs(Math.sin(p * 14)) * 12, 44, '#e0567a', dir * p * 22);
      } else {
        c.fillStyle = '#fff';
        c.strokeStyle = 'rgba(58,34,56,.5)';
        c.lineWidth = 1;
        for (let i = 0; i < 70; i++) {
          const y = -420 + p * 620 + ((i * 53) % 130);
          if (y > 0) continue;
          const x = dir * (230 + ((i * 97) % 660));
          c.fillRect(x, y, 6, 6);
          c.strokeRect(x, y, 6, 6);
        }
      }
    }
    for (const r of this.rings) {
      const p = r.age / 0.8;
      c.globalAlpha = 1 - p;
      c.lineWidth = 7 * (1 - p) + 1;
      c.strokeStyle = r.color;
      for (const k of [0.6, 1]) {
        c.beginPath();
        c.arc(r.x, -50, 24 + p * 110 * k, 0, 7);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    this.fx.drawFront(c);
    for (const b of this.blobs) {
      c.globalAlpha = 1 - b.age / b.life;
      c.fillStyle = b.color;
      c.beginPath();
      c.arc(b.x, b.y, b.r, 0, 7);
      c.fill();
    }
    c.textAlign = 'center';
    c.lineJoin = 'round';
    for (const t of this.texts) {
      const p = t.age / 1.1;
      c.globalAlpha = p > 0.6 ? (1 - p) / 0.4 : 1;
      const y = t.y - 42 * (1 - Math.pow(1 - p, 3));
      c.font = `800 ${(t.size + 5) * this.read}px ${FONT}`;
      c.lineWidth = 5;
      c.strokeStyle = INK;
      c.strokeText(t.text, t.x, y);
      c.fillStyle = t.color;
      c.fillText(t.text, t.x, y);
      if (t.icon) fish(c, t.x + c.measureText(t.text).width / 2 + 18, y - t.size * 0.3, 13, '#ffd24d');
    }
    c.globalAlpha = 1;
  }

  // ---------- Pozadí ----------

  private drawClouds(c: CanvasRenderingContext2D): void {
    c.fillStyle = 'rgba(255,240,222,.5)';
    for (let i = 0; i < CLOUDS; i++) {
      const { x, y, w } = cloud(i, this.t, this.W, this.ground);
      c.beginPath();
      c.ellipse(x, y, w, w * 0.13, 0, 0, 7);
      c.ellipse(x - w * 0.25, y - w * 0.09, w * 0.4, w * 0.14, 0, 0, 7);
      c.ellipse(x + w * 0.25, y - w * 0.06, w * 0.32, w * 0.12, 0, 0, 7);
      c.fill();
    }
  }

  private paintBackground(b: CanvasRenderingContext2D): void {
    const { W, H, S, ground: G } = this;
    const sky = b.createLinearGradient(0, 0, 0, G);
    sky.addColorStop(0, '#4b4a86');
    sky.addColorStop(0.45, '#b86a92');
    sky.addColorStop(0.8, '#f39a78');
    sky.addColorStop(1, '#ffcf8f');
    b.fillStyle = sky;
    b.fillRect(0, 0, W, H);

    // slunce za radnicí
    const sun = b.createRadialGradient(W / 2, G - 90 * S, 10, W / 2, G - 90 * S, 420 * S);
    sun.addColorStop(0, 'rgba(255,244,200,.95)');
    sun.addColorStop(0.32, 'rgba(255,226,150,.5)');
    sun.addColorStop(1, 'rgba(255,200,140,0)');
    b.fillStyle = sun;
    b.fillRect(0, 0, W, G);

    const ridge = (base: number, amp: number, step: number, color: string, seed: number) => {
      b.fillStyle = color;
      b.beginPath();
      b.moveTo(0, G + 5);
      for (let x = 0; x <= W + step; x += 8) {
        const u = x / (step * S) + seed;
        b.lineTo(x, G - (base + Math.sin(u) * amp + Math.sin(u * 2.3 + 1) * amp * 0.45) * S);
      }
      b.lineTo(W + 10, G + 5);
      b.fill();
    };
    ridge(150, 46, 170, '#c9748a', 1);
    ridge(88, 30, 110, '#a55a80', 4);

    // stromy v dálce
    for (let i = 0; i < 46; i++) {
      const x = ((i * 137.5) % 1760) * S;
      if (Math.abs(x - W / 2) < 250 * S) continue;
      const h = (44 + ((i * 29) % 34)) * S;
      b.fillStyle = i % 2 ? '#7d4370' : '#8b4c77';
      b.beginPath();
      b.ellipse(x, G - h * 0.62, h * 0.34, h * 0.56, 0, 0, 7);
      b.fill();
      b.fillRect(x - 2 * S, G - h * 0.4, 4 * S, h * 0.4);
    }

    const soil = b.createLinearGradient(0, G - 14, 0, H);
    soil.addColorStop(0, '#d9a25f');
    soil.addColorStop(0.18, '#b97a4c');
    soil.addColorStop(1, '#5b3346');
    b.fillStyle = soil;
    b.fillRect(0, G - 10 * S, W, H);
    b.fillStyle = '#efc27c';
    b.fillRect(0, G - 10 * S, W, 5 * S);

    // dlažba ve městě
    for (let x = -250; x < 250; x += 25) {
      b.fillStyle = (x / 25) % 2 ? '#d3bda2' : '#c4ab90';
      b.beginPath();
      b.roundRect(W / 2 + x * S + 1, G - 8 * S, 23 * S, 15 * S, 4 * S);
      b.fill();
    }
    // trsy trávy a kamínky
    for (let i = 0; i < 70; i++) {
      const x = ((i * 211.3) % 1760) * S;
      if (Math.abs(x - W / 2) < 265 * S) continue;
      const y = G + (((i * 17) % 22) - 6) * S;
      b.strokeStyle = i % 3 ? '#a8743f' : '#93602f';
      b.lineWidth = 2 * S;
      b.beginPath();
      for (const k of [-5, 0, 5]) {
        b.moveTo(x + k * 0.5 * S, y);
        b.lineTo(x + k * S, y - (9 + (i % 4) * 2) * S);
      }
      b.stroke();
    }
  }
}


/** Kolikrát se poloměr slizu vejde do obrázku. Kdo má něco na hlavě, potřebuje víc místa. */
const ICON_FIT: Partial<Record<EnemyKey, number>> = {
  kral: 3.1, kralovna: 3.1, skokan: 2.9, dvojce: 2.9, chuva: 3, samanka: 3.2, hrnec: 2.7,
};

/** Malý obrázek slizu pro ohlášení vlny. */
export function slimeIcon(key: EnemyKey, size: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size * 2;
  cv.style.width = cv.style.height = `${size}px`;
  const c = cv.getContext('2d')!;
  const r = ENEMIES[key].radius;
  const k = (size * 2) / (r * (ICON_FIT[key] ?? 2.5));
  c.translate(size, size * 2 - 3);
  c.scale(k, k);
  drawSlime(c, key, { t: 0, moving: false });
  return cv;
}
