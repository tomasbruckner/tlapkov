// Kroky průvodce první hrou: na co se čeká, co se hráči řekne a kam ukázat. Bez stránky, ať jde ověřit testy.
// Hru jen čte. Nic v ní nemění, takže s průvodcem platí stejná pravidla a stejná náhoda.
import { tr } from '../i18n.ts';
import { CARDS, RULES, isUnit } from '../sim/data.ts';
import type { Side } from '../sim/data.ts';
import type { Game } from '../sim/game.ts';

export const STEPS = ['card', 'hire', 'tax', 'forecast', 'move', 'draw', 'more', 'call', 'fight', 'reward'] as const;
export type Step = (typeof STEPS)[number];

/** Kde průvodce je. Ukládá se s rozehranou hrou. */
export interface Guide {
  step: Step;
  /** Odkud přijde první vlna. */
  side: Side;
  /** Hráč vysvětlení v tomhle kroku odklepl. */
  ok: boolean;
  /** Co už hráč zažil, i kdyby to bylo dřív, než na to přišla řada. */
  moved: boolean;
  redrawn: boolean;
  taxed: boolean;
  /** Jak hra vypadala naposledy, změna se pozná porovnáním. */
  seen: { draw: number; tax: number; homes: Map<number, Side> };
}

/** Na co průvodce ukazuje: karta v ruce, hradba, obránkyně, prvek stránky, nebo okno s výběrem. */
export type Spot =
  | { card: number }
  | { wall: Side; quiet?: boolean } // quiet = jen se k ní přichytí, nezvýrazní ji
  | { unit: number }
  | { el: string } // selektor, víc prvků se zvýrazní dohromady
  | { modal: true };

export interface Tip {
  title: string;
  text: string;
  at: Spot;
  /** Čas stojí, dokud hráč krok neudělá. */
  hold: boolean;
  /** Krok stačí odklepnout. */
  button?: true;
}

/** Co má hráč zrovna vybrané. */
export interface Hands { chosen: number | null; picked: ReadonlySet<number>; paused: boolean }

const look = (game: Game): Guide['seen'] => ({
  draw: game.drawTimer, tax: game.taxTimer, homes: new Map(game.units.map((u) => [u.id, u.wall.side])),
});

export const newGuide = (game: Game): Guide => ({
  step: 'card', side: game.nextWave?.right.length ? 1 : 0, ok: false, moved: false, redrawn: false, taxed: false, seen: look(game),
});

/** Načte průvodce uloženého s hrou. Poškozený záznam nebo hra bez něj = žádný průvodce. */
export function parseGuide(raw: unknown, game: Game): Guide | null {
  const r = (raw ?? {}) as Partial<Guide>;
  if (!STEPS.includes(r.step as Step) || (r.side !== 0 && r.side !== 1)) return null;
  return {
    step: r.step!, side: r.side, ok: r.ok === true, moved: r.moved === true, redrawn: r.redrawn === true, taxed: r.taxed === true, seen: look(game),
  };
}

const guards = (game: Game, side: Side) => game.units.filter((u) => u.wall.side === side).length;

/** Udělal hráč, na co krok čeká? */
function done(g: Guide, game: Game): boolean {
  switch (g.step) {
    case 'card': return game.stats.played > 0;
    case 'hire': return game.units.length > 0;
    case 'tax': return g.ok && g.taxed;
    case 'forecast': return g.ok || game.wave > 0;
    case 'move': return g.moved && guards(game, g.side) > 0;
    case 'draw': return g.redrawn;
    case 'more': return game.wave > 0 || guards(game, g.side) > 1;
    case 'call': return game.wave > 0;
    case 'fight': return game.cleared > 0;
    case 'reward': return game.choice?.kind !== 'card';
  }
}

/** Podívá se na hru a posune průvodce. Vrátí false, když už skončil. */
export function advance(g: Guide, game: Game): boolean {
  const now = look(game);
  // Oba časovače jen klesají, nahoru skočí s novou rukou a s daní.
  if (now.draw > g.seen.draw) g.redrawn = true;
  if (now.tax > g.seen.tax) g.taxed = true;
  for (const [id, side] of now.homes) if ((g.seen.homes.get(id) ?? side) !== side) g.moved = true;
  g.seen = now;

  if (game.phase === 'won' || game.phase === 'lost') return false;
  // Odražená vlna přeskočí všechno, na co hráč nepočkal.
  if (game.cleared > 0) g.step = 'reward';
  // Padlá hradba taky: k ní už nikoho poslat nejde a teď je potřeba bojovat.
  else if (game.fallenWalls && STEPS.indexOf(g.step) < STEPS.indexOf('fight')) g.step = 'fight';
  while (done(g, game)) {
    const next = STEPS[STEPS.indexOf(g.step) + 1];
    if (!next) return false;
    Object.assign(g, { step: next, ok: false });
  }
  return true;
}

/** Hráč odklepl vysvětlení. */
export function accept(g: Guide): void {
  g.ok = true;
  g.taxed = false; // daň má přijít až potom, co ví, oč jde
}

export function tip(g: Guide, game: Game, hands: Hands): Tip {
  const t = explain(g, game, hands);
  if (!hands.paused || g.step === 'reward') return t;
  return { title: t.title, text: tr('Hra je zastavená. Pusť ji tlačítkem Pokračovat.'), at: { el: '#pause' }, hold: false };
}

function explain(g: Guide, game: Game, hands: Hands): Tip {
  const right = g.side === 1;
  switch (g.step) {
    case 'card': {
      const job = game.hand.find((c) => c.key === 'brigada');
      if (!job) return { title: tr('Postav obránkyni'), ...hire(game, flip(g.side), hands) };
      return {
        title: tr('Zahraj kartu'), hold: true, at: { card: job.id },
        text: tr('Klepni na kartu {0}. Nic nestojí a přidá ti {1} rybky.', CARDS.brigada.name, game.value(job)),
      };
    }
    // Zatím na druhou stranu, než přijde vlna. Až hráč uvidí předpověď, bude mít proč ji přesunout.
    case 'hire': return { title: tr('Postav obránkyni'), ...hire(game, flip(g.side), hands) };
    case 'tax': return {
      title: tr('Rybky a daň'), at: { el: '.stat' }, hold: !g.ok,
      ...(g.ok
        ? { text: tr('Čas zase běží. Počkej, až daň přijde.') }
        : { text: tr('Každých {0} s dostaneš daň. Platí ji jen volné obyvatelky, obránkyně ne.', RULES.taxPeriod), button: true }),
    };
    case 'forecast': return {
      title: tr('Kdo přijde příště'), at: { el: `#fore-${g.side}` }, hold: true, button: true,
      text: right
        ? tr('Tady vidíš, jaké slizy přijdou a odkud. Tahle vlna přijde zprava.')
        : tr('Tady vidíš, jaké slizy přijdou a odkud. Tahle vlna přijde zleva.'),
    };
    case 'move': return { title: tr('Přesuň obránkyni'), ...move(g, game, hands) };
    case 'draw': return {
      title: tr('Dober si karty'), at: { el: '#draw' }, hold: game.redrawCost === 0,
      text: game.redrawCost === 0
        ? tr('Nová ruka je zdarma. Klepni na ni: zbylé karty odložíš a dobereš nové.')
        : tr('Nová ruka bude za chvíli zdarma, dřív stojí rybky. Zatím můžeš hrát, co máš.'),
    };
    case 'more': return { title: tr('Jedna nestačí'), ...hire(game, g.side, hands) };
    case 'call': return {
      title: tr('Vlna se blíží'), at: { el: '#call' }, hold: !g.ok,
      ...(g.ok
        ? { text: tr('Čas zase běží. Hraj další karty, nebo vlnu zavolej.') }
        : { text: tr('Vlna přijde sama. Když ji zavoláš dřív, dostaneš rybky navíc.'), button: true }),
    };
    case 'fight': return {
      title: tr('Ubraň hradbu'), at: { wall: flip(g.side), quiet: true }, hold: false,
      text: tr('Obránkyně bojují samy. Ty hraj dál karty a posílej další.'),
    };
    case 'reward': return {
      title: tr('Vyber si odměnu'), at: { modal: true }, hold: false,
      text: tr('Karta ti přibude do balíčku a budeš ji dobírat. Dál už to zvládneš bez průvodce.'),
    };
  }
}

const flip = (s: Side) => (1 - s) as Side;

/** Jak k hradbě dostat obránkyni. Čas stojí jen tehdy, když to jde udělat hned, jinak by hra uvázla. */
function hire(game: Game, side: Side, { chosen }: Hands): Omit<Tip, 'title'> {
  const units = game.hand.filter((c) => isUnit(c.key));
  if (units.some((c) => c.id === chosen && !game.whyNot(c))) {
    return { text: side ? tr('Teď klepni vpravo k hradbě.') : tr('Teď klepni vlevo k hradbě.'), at: { wall: side }, hold: true };
  }
  const card = units.find((c) => !game.whyNot(c));
  if (card) {
    const { name } = CARDS[card.key];
    const cost = game.cost(card);
    return {
      text: side
        ? tr('Vyber kartu {0} za {1} rybek a pošli ji vpravo k hradbě.', name, cost)
        : tr('Vyber kartu {0} za {1} rybek a pošli ji vlevo k hradbě.', name, cost),
      at: { card: card.id }, hold: true,
    };
  }
  const job = game.hand.find((c) => c.key === 'brigada');
  if (units.length && job) {
    return { text: tr('Na obránkyni nemáš dost rybek. Zahraj kartu {0}.', CARDS.brigada.name), at: { card: job.id }, hold: true };
  }
  if (units.length) return { text: tr('Na obránkyni nemáš dost rybek. Počkej na daň.'), at: { el: '.stat' }, hold: false };
  return game.redrawCost === 0
    ? { text: tr('V ruce žádnou obránkyni nemáš. Klepni na Novou ruku, je zdarma.'), at: { el: '#draw' }, hold: true }
    : { text: tr('V ruce žádnou obránkyni nemáš. Nová ruka bude za chvíli zdarma.'), at: { el: '#draw' }, hold: false };
}

function move(g: Guide, game: Game, hands: Hands): Omit<Tip, 'title'> {
  const free = game.units.filter((u) => !u.inside);
  if (!free.length) return hire(game, g.side, hands);
  const picked = free.find((u) => hands.picked.has(u.id));
  if (picked) {
    const to = flip(picked.wall.side);
    return { text: to ? tr('Teď klepni vpravo k hradbě.') : tr('Teď klepni vlevo k hradbě.'), at: { wall: to }, hold: true };
  }
  const at = { unit: free[0].id };
  if (guards(game, g.side)) return { text: tr('Obránkyně můžeš kdykoli přesunout. Zkus to a klepni na ni.'), at, hold: true };
  return {
    text: g.side
      ? tr('Slizy přijdou zprava, ale tam nikdo není. Klepni na obránkyni.')
      : tr('Slizy přijdou zleva, ale tam nikdo není. Klepni na obránkyni.'),
    at, hold: true,
  };
}

// ---------- Umístění ----------

export interface Box { left: number; top: number; width: number; height: number }
export interface Size { width: number; height: number }

const GAP = 12;
const EDGE = 8;

/** Kam dát bublinu, aby nezakryla to, na co ukazuje: nad, pod, vedle. Když se nevejde nikam, aspoň celá na obrazovku. */
export function place(at: Box, size: Size, screen: Size): { left: number; top: number } {
  const maxLeft = screen.width - size.width - EDGE;
  const maxTop = screen.height - size.height - EDGE;
  const clamp = (v: number, max: number) => Math.max(EDGE, Math.min(max, v));
  const left = clamp(at.left + (at.width - size.width) / 2, maxLeft);
  const top = clamp(at.top + (at.height - size.height) / 2, maxTop);
  const above = at.top - GAP - size.height;
  const below = at.top + at.height + GAP;
  const before = at.left - GAP - size.width;
  const after = at.left + at.width + GAP;
  if (above >= EDGE) return { left, top: above };
  if (below <= maxTop) return { left, top: below };
  if (before >= EDGE) return { left: before, top };
  if (after <= maxLeft) return { left: after, top };
  return { left, top: clamp(above, maxTop) };
}
