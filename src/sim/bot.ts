// Jednoduchý automatický hráč pro ověřování obtížnosti.
import { unitStats } from './branches.ts';
import { ADVISORS, CARDS, RULES, isUnit } from './data.ts';
import type { CardKey, Side, StyleKey } from './data.ts';
import { EVENTS } from './events.ts';
import type { Card, Game, Target } from './game.ts';

export interface BotStyle {
  name: string;
  /** Sekundy mezi zahranými kartami; Infinity = nehraje. */
  pace: number;
  /** Bere a kupuje nové karty. */
  rewards: boolean;
  /** Používá i vůdkyni a vylepšování. */
  full: boolean;
  /** Kterou cestu volí: vždy klidnější, vždy těžší, nebo podle síly obrany. */
  path: 'easy' | 'hard' | 'smart';
  /** Který styl balíčku skládá. Bez něj se drží toho, kterého už má nejvíc. */
  deck?: StyleKey;
  /** Kterou větví vylepšuje, když má na výběr. Bez toho tou, které má u téže karty méně. */
  branch?: 'up' | 'alt';
}

export const BOTS: BotStyle[] = [
  { name: 'Nic nedělá', pace: Infinity, rewards: false, full: false, path: 'easy' },
  { name: 'Jen startovní balíček', pace: 1.5, rewards: false, full: false, path: 'easy' },
  { name: 'Bere nové karty', pace: 1.5, rewards: true, full: false, path: 'easy' },
  { name: 'Využívá všechno', pace: 1.5, rewards: true, full: true, path: 'smart' },
  { name: 'Využívá všechno, pomalu', pace: 4, rewards: true, full: true, path: 'smart' },
];

/** Od nejužitečnější. Pořadí vychází z měření: o kolik častěji se vyhraje, když hráč kartu dostane na výběr. */
const TASTE: CardKey[] = [
  'domek', 'vez', 'dvorek', 'katapult', 'ulicnice', 'rybarna', 'prehlidka', 'kapitanka', 'sermirka', 'palisada', 'stitonoska', 'najem',
  'balista', 'sberna', 'trziste', 'osetrovna', 'knihovna', 'kovarna', 'stodola',
  'kopinice', 'trubacka', 'lucistnice', 'bomberka', 'partacka', 'drapalka', 'trh', 'salva', 'dane', 'carodejka', 'ohnostroj', 'sul',
  'zoldnerka', 'obchod', 'ozvena', 'mesec', 'kasicka', 'cajovna', 'smetana', 'lecitelka', 'santa', 'oprava', 'mnau', 'svacinka',
  'klubicko', 'rozkaz', 'slofik', 'brigada',
];
/** Odemčené karty, které si hráč s tímhle úsudkem v „Kartách v nabídkách“ nechá zapnuté. Víc jich jen ředí nabídku. */
export const KEPT: CardKey[] = ['katapult', 'prehlidka', 'kapitanka', 'salva'];
/** O kolik míst si v pořadí polepší karta rozestavěného stylu. */
const STYLE_PULL = 7;
/** O kolik míst klesne za každý kus, který už má. */
const COPY_DROP = 5;

export class Bot {
  private wait = 0;
  private game: Game;
  private style: BotStyle;

  constructor(game: Game, style: BotStyle) {
    this.game = game;
    this.style = style;
  }

  private get lead(): StyleKey | undefined { return this.style.deck ?? this.game.leadStyles[0]; }

  /** Čím nižší číslo, tím radši kartu má. */
  private taste(k: CardKey): number {
    const copies = [...this.game.allCards(), ...this.game.buildings].filter((c) => c.key === k).length;
    return TASTE.indexOf(k) + copies * COPY_DROP - (CARDS[k].style && CARDS[k].style === this.lead ? STYLE_PULL : 0);
  }

  /** Kolik rybek si nechává stranou, když z úspor něco má. */
  private get reserve(): number {
    const g = this.game;
    const pays = g.has('bankerka') || g.buildings.some((b) => b.key === 'kasicka') || g.units.some((u) => u.key === 'zoldnerka' && !u.alt);
    return pays && g.units.length >= g.wave + 4 ? RULES.bankGold : 0;
  }

  step(dt: number): void {
    const g = this.game;
    if (g.phase === 'choice') return this.choose();
    if (g.phase !== 'play' || this.style.pace === Infinity) return;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = this.style.pace;

    let best: { card: Card; target: Target; score: number } | undefined;
    for (const card of g.hand) {
      const { target, score } = this.rate(card);
      // Budova jde i na druhou stranu, když na zvolené není místo.
      if (CARDS[card.key].target === 'slot' && !g.openSlots(target.side).length) target.side = (1 - target.side) as Side;
      if (CARDS[card.key].type !== 'eko' && score < 8 && g.gold - g.cost(card) < this.reserve && !g.enemies.length) continue;
      if (score > (best?.score ?? 0) && !g.whyNot(card, target)) best = { card, target, score };
    }
    if (best) g.play(best.card.id, best.target);
    else if (this.style.full && this.upgrade()) return;
    else if (this.style.full && g.leaderTimer <= 0 && this.leaderPays()) g.useLeader();
    else if (g.drawTimer <= 0 || g.gold >= g.redrawCost + 30) g.redraw();
  }

  /** Vylepší nejlevněji vylepšitelnou budovu, když na to zbývá. */
  private upgrade(): boolean {
    const g = this.game;
    if (g.wave < 1) return false;
    const cheapest = g.buildings
      .map((b) => ({ b, cost: g.upgradeCost(b) }))
      .filter((o): o is { b: typeof o.b; cost: number } => o.cost !== null && g.working(o.b))
      .sort((p, q) => p.cost - q.cost)[0];
    if (!cheapest || g.gold - cheapest.cost < this.reserve + 15) return false;
    return g.upgrade(cheapest.b.x) === null;
  }

  private leaderPays(): boolean {
    const g = this.game;
    if (g.setup.leader === 'micka') return g.hand.length >= 3;
    if (g.setup.leader === 'roza') return g.buildings.length >= 2 || g.walls.flat().some((w) => w.up && w.hp <= 70);
    return g.units.length >= 3 && g.enemies.filter((e) => e.d < 440).length >= 3;
  }

  private threat(s: Side): number {
    const next = this.game.nextWave;
    const soon = ((s === 0 ? next?.left : next?.right) ?? []).reduce((n, [, c]) => n + c, 0);
    return this.game.enemies.filter((e) => e.side === s).length + soon / 2;
  }

  private weakSide(): Side {
    const g = this.game;
    const need = (s: Side) => {
      const power = g.units.filter((u) => u.wall.side === s).length
        + g.buildings.filter((b) => (b.key === 'vez' || b.key === 'katapult') && b.side === s).length;
      return g.frontWall(s) ? (this.threat(s) + 1) / (power + 1) : -1;
    };
    return need(0) > need(1) ? 0 : 1;
  }

  private rate(card: Card): { target: Target; score: number } {
    const g = this.game;
    const weak: Target = { side: this.weakSide() };
    const count = (s: Side) => g.enemies.filter((e) => e.side === s).length;
    const hot: Target = { side: count(0) >= count(1) ? 0 : 1 };
    const close = g.enemies.filter((e) => e.side === hot.side && e.d < 440).length;
    const wall = g.frontWall(hot.side);
    const t = (target: Target, score: number) => ({ target, score });

    if (isUnit(card.key)) {
      const allies = (s: Side) => g.units.filter((u) => u.wall.side === s).length;
      const { pack, cheer } = unitStats(card.key, card.up, card.alt);
      if (pack || cheer) return t({ side: allies(0) >= allies(1) ? 0 : 1 }, 6);
      if (card.key === 'ulicnice') return t(weak, 6.2);
      return t(weak, (card.key === 'lecitelka' || card.key === 'trubacka') && allies(weak.side) < 3 ? 0 : 6);
    }
    // S Čajovnou nebo Čarodějkou se vyplatí zahrát trik i na pár slizů.
    const engine = g.buildings.some((b) => b.key === 'cajovna') || g.units.some((u) => u.key === 'carodejka');
    const mage = engine || this.lead === 'kouzla';
    const crowd = mage ? 1 : 3;
    const near = mage ? g.enemies.filter((e) => e.side === hot.side && e.d < 620).length : close;
    const zap = mage && near >= 2 ? 6.4 : 5;
    switch (card.key) {
      case 'brigada': return t(weak, 10);
      case 'trh': return t(weak, g.free >= 3 ? 9 : 0);
      case 'dane': return t(weak, g.tax >= 4 ? 8 : 0);
      case 'domek': return t(weak, g.free > 3 ? 0 : 7.5);
      case 'rybarna': return t(weak, g.wave < 8 ? 7 : 0);
      case 'prehlidka': return t(weak, g.units.length >= 4 ? 9 : 0);
      case 'kasicka': return t(weak, g.wave < 7 ? 6.5 : 0);
      case 'obchod': return t(weak, g.now(card)!.n >= 8 ? 9.2 : 0);
      case 'ozvena': return t(weak, near >= crowd ? zap - 0.2 : 0);
      case 'najem': return t(weak, g.buildings.length >= 2 ? 9 : 0);
      case 'cajovna': return t(weak, g.wave < 8 && g.allCards().filter((c) => CARDS[c.key].type === 'trik').length >= 2 ? 6.5 : 0);
      case 'salva': return t(weak, g.enemies.filter((e) => e.d < 440).length >= 2 ? 6.3 : 0);
      case 'ohnostroj': return t(hot, near >= Math.min(2, crowd) ? zap - 0.1 : 0); // až po ostatních tricích
      case 'mesec': {
        const dmg = g.now(card)!.n;
        return t(hot, dmg >= 15 && g.enemies.some((e) => e.side === hot.side && e.hp >= dmg * 0.7) ? 6.1 : 0);
      }
      case 'svacinka': {
        const hurt = g.units.filter((u) => u.wall === wall).reduce((n, u) => n + Math.min(20, u.max - u.hp), 0);
        return t(hot, hurt >= 35 ? 6.5 : 0);
      }
      case 'dvorek':
      case 'balista':
      case 'katapult':
      case 'vez': return t(weak, 7);
      case 'sberna': return t(weak, g.wave < 7 ? 6.8 : 0);
      case 'knihovna':
      case 'kovarna': return t(weak, g.wave < 7 ? 6.5 : 0);
      case 'stodola': return t(weak, g.wave < 6 ? 6 : 0);
      case 'trziste': {
        const around = (x: number) => g.buildings.filter((o) => Math.sign(o.x) === Math.sign(x) && Math.abs(o.x - x) <= RULES.neighbor).length;
        const x = g.openSlots().sort((p, q) => around(q) - around(p))[0];
        return x === undefined ? t(weak, 0) : t({ side: x < 0 ? 0 : 1, x }, around(x) ? 6.6 : 0);
      }
      case 'osetrovna': return t(weak, g.units.filter((u) => u.wall.side === weak.side).length >= 3 ? 6.5 : 0);
      case 'palisada': return t(weak, g.enemies.length ? 0 : 4);
      case 'santa': return t(weak, 9.5);
      case 'rozkaz': return t(weak, g.free >= 2 && g.gold >= 20 ? 5.5 : 0);
      case 'oprava': return t(hot, wall && wall.hp < 50 ? 6.5 : 0);
      case 'mnau':
      case 'klubicko':
      case 'smetana':
      case 'sul': return t(hot, near >= crowd ? zap : 0);
      default: return t(weak, 0);
    }
  }

  /** Kterou větví kartu vylepší. Střídá je, ať má v balíčku od každé. */
  private fork(key: CardKey): 'up' | 'alt' {
    if (!this.game.canBranch(key)) return 'up';
    const same = this.game.allCards().filter((c) => c.key === key && c.up);
    return this.style.branch ?? (same.filter((c) => c.alt).length * 2 < same.length ? 'alt' : 'up');
  }

  private choose(): void {
    const g = this.game;
    const c = g.choice!;
    const price = g.mods.shopPrice;
    if (c.kind === 'card') {
      if (!this.style.rewards) return g.pickCard(null);
      const order = c.options.map((k, i) => ({ k, i })).sort((a, b) => this.taste(a.k) - this.taste(b.k));
      return g.pickCard(order[0].i);
    }
    if (c.kind === 'shop') {
      if (this.style.rewards) {
        c.options.forEach((o, i) => {
          const wanted = CARDS[o.key].type !== 'trik' || CARDS[o.key].style === this.lead;
          if (wanted && g.gold >= price) g.buy(i);
        });
      }
      return g.leaveShop();
    }
    if (c.kind === 'advisor') return g.pickAdvisor(Math.max(0, c.options.findIndex((a) => ADVISORS[a].style === this.lead)));
    if (c.kind === 'path') {
      const strong = g.units.length >= c.wave + 4 && g.walls.flat().every((w) => w.hp >= 70);
      return g.pickPath(this.style.path === 'hard' || (this.style.path === 'smart' && strong) ? 1 : 0);
    }
    if (c.kind === 'event') {
      const cost = EVENTS[c.key].options[0].cost ?? 0;
      g.pickEvent(this.style.full && g.gold >= cost ? 0 : 1);
      return g.leaveEvent();
    }
    if (!this.style.full) return g.improve(null);
    const pick = g.allCards()
      .filter((k) => !k.up && k.key !== 'domek')
      .sort((a, b) => this.taste(a.key) - this.taste(b.key))[0];
    g.improve(pick?.id ?? null, pick && this.fork(pick.key));
  }
}

export const STEP = 0.05;

/** Odehraje celou hru bez obrazu. Skončí výhrou, s `endless` hraje dál, dokud radnice nepadne. */
export function autoplay(game: Game, style: BotStyle, watch?: (g: Game) => void, endless = false): Game {
  const bot = new Bot(game, style);
  for (let i = 0; i < 3600 / STEP; i++) {
    if (game.phase === 'won' && endless) game.goOn();
    if (game.phase === 'won' || game.phase === 'lost') break;
    bot.step(STEP);
    game.step(STEP);
    watch?.(game);
    game.events.length = 0;
  }
  return game;
}
