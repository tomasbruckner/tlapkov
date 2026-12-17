// Druhá větev vylepšení: odemčení, volba a čím se která obránkyně liší.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, Bot, STEP } from '../src/sim/bot.ts';
import { BRANCHES, TRAININGS, TRAINING_KEYS, formName, formText, trainingOf, unitStats } from '../src/sim/branches.ts';
import { CARDS, UNITS, UNLOCKS, cardText } from '../src/sim/data.ts';
import type { CardKey, EnemyKey, UnitKey, UnlockKey } from '../src/sim/data.ts';
import { BASE_SETUP, Game, statsOf } from '../src/sim/game.ts';
import type { Card, Enemy, Unit, Wall } from '../src/sim/game.ts';

const UNIT_KEYS = Object.keys(UNITS) as UnitKey[];
type Inside = {
  recruit(key: UnitKey, mul: number, up: boolean, wall: Wall, alt?: boolean): void;
  addEnemy(key: EnemyKey, side: 0 | 1, d: number, mul: number): void;
  afterTrick(): void;
  forge(): void;
};
const inside = (g: Game) => g as unknown as Inside;

/** Hra bez vln a daní, obránkyně jdou rovnou k levé hradbě. */
function calm(unlocked: UnlockKey[] = []): Game {
  const g = new Game(1, { ...BASE_SETUP, unlocked });
  g.gold = 1000;
  g.waveTimer = g.taxTimer = 1e9;
  return g;
}
function post(g: Game, key: UnitKey, alt: boolean): Unit {
  inside(g).recruit(key, CARDS[key].value[1], true, g.walls[0][0], alt);
  return g.units.at(-1)!;
}
function slime(g: Game, key: EnemyKey, d: number, hp = 1000, atk = 2): Enemy {
  inside(g).addEnemy(key, 0, d, 1);
  return Object.assign(g.enemies.at(-1)!, { hp, max: 1000, atk });
}
const run = (g: Game, seconds: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) g.step(STEP); };
const asking = (g: Game, ...cards: Partial<Card>[]): Card[] => {
  g.phase = 'choice';
  g.choice = { kind: 'improve', wave: 3 };
  g.discard.push(...cards.map((c, i) => ({ id: 900 + i, key: 'drapalka' as CardKey, up: false, ...c })));
  return g.discard.slice(-cards.length);
};

test('každá obránkyně má druhou větev a patří do jednoho výcviku', () => {
  assert.deepEqual(TRAINING_KEYS.flatMap((t) => TRAININGS[t].units).sort(), [...UNIT_KEYS].sort());
  const stars = (key: string) => UNLOCKS.find((u) => u.key === key)?.stars ?? 0;
  for (const t of TRAINING_KEYS) assert.ok(stars(t) > 0, t);
  for (const k of UNIT_KEYS) {
    assert.ok(stars(trainingOf(k)) > stars(k), `${k}: výcvik až po kartě`);
    assert.notEqual(formName(k, true, true), formName(k, true));
    assert.notEqual(formText(k, true, true), cardText(k, true));
    assert.doesNotMatch(formText(k, true, true), /undefined|NaN/);
  }
});

test('první větev i základní karta mají stejná čísla jako dřív', () => {
  for (const k of UNIT_KEYS) {
    assert.equal(unitStats(k, false), UNITS[k]);
    const up = unitStats(k, true);
    assert.deepEqual([up.hp, up.atk, up.heal], [UNITS[k].hp * 1.5, UNITS[k].atk * 1.5, UNITS[k].heal * 1.5], k);
    assert.deepEqual([up.period, up.range, up.front, up.targets, up.guard], [UNITS[k].period, UNITS[k].range, UNITS[k].front, UNITS[k].targets, UNITS[k].guard], k);
  }
});

test('druhou větev nejde zvolit bez výcviku ani u karty, která ji nemá', () => {
  const locked = calm(['vycvik2']);
  const [a] = asking(locked, { key: 'drapalka' });
  assert.equal(locked.canBranch('drapalka'), false);
  locked.improve(a.id, 'alt');
  assert.deepEqual([a.up, a.alt, locked.choice?.kind], [false, undefined, 'improve']);
  locked.improve(a.id, 'up');
  assert.deepEqual([a.up, a.alt, locked.choice], [true, undefined, null]);

  const open = calm([...TRAINING_KEYS]);
  const [b, house, done] = asking(open, { key: 'drapalka' }, { key: 'domek' }, { key: 'lucistnice', up: true });
  for (const c of [house, done]) open.improve(c.id, 'alt');
  assert.deepEqual([house.up, done.alt, open.choice?.kind], [false, undefined, 'improve']);
  open.improve(b.id, 'alt');
  assert.deepEqual([b.up, b.alt, open.choice], [true, true, null]);
});

test('náhodné vylepšení dá vždycky první větev', () => {
  const g = calm([...TRAINING_KEYS]);
  g.buildings.push({ key: 'kovarna', level: 1, x: 122, side: 1, cd: 0, atkAt: -9, off: 0, builtAt: 0 });
  for (let i = 0; i < 3; i++) inside(g).forge();
  const done = g.allCards().filter((c) => c.up);
  assert.ok(done.length > 4);
  assert.ok(done.every((c) => !c.alt));
});

test('karta druhé větve postaví jinou obránkyni a vydrží uložení', () => {
  const g = calm(['vycvik1']);
  const card: Card = { id: 901, key: 'drapalka', up: true, alt: true };
  g.hand.push(card);
  assert.equal(g.play(card.id, { side: 0 }), null);
  const twin = Game.load(JSON.parse(JSON.stringify(g.save())))!;
  for (const x of [g, twin]) {
    assert.deepEqual([x.units[0].alt, x.units[0].max], [true, BRANCHES.drapalka.unit.hp]);
    assert.equal(statsOf(x.units[0]).targets, 3);
    assert.equal(x.discard.find((c) => c.id === card.id)?.alt, true);
  }
});

test('bot umí obě větve, bez výcviku jen první', () => {
  const picks = (unlocked: UnlockKey[], branch?: 'up' | 'alt') => {
    const g = calm(unlocked);
    g.hand = [];
    g.deck = [];
    g.discard = [];
    const cards = asking(g, ...Array.from({ length: 4 }, () => ({})));
    const bot = new Bot(g, { ...BOTS[3], branch });
    for (let i = 0; i < 4; i++) {
      asking(g);
      bot.step(STEP);
    }
    return cards.map((c) => (c.alt ? 2 : c.up ? 1 : 0)).sort().join('');
  };
  assert.equal(picks([]), '1111');
  assert.equal(picks(['vycvik1']), '1122');
  assert.equal(picks(['vycvik1'], 'alt'), '2222');
});

test('Divoška zasáhne tři slizy, Odstřelovačka míří na největší a dostřelí dál', () => {
  for (const [alt, hit] of [[false, 1], [true, 3]] as const) {
    const g = calm();
    post(g, 'drapalka', alt);
    run(g, 2);
    const foes = [300, 305, 310, 315].map((d) => slime(g, 'velky', d));
    run(g, 0.3);
    assert.equal(foes.filter((e) => e.hp < 1000).length, hit);
  }
  for (const alt of [false, true]) {
    const g = calm();
    post(g, 'lucistnice', alt);
    run(g, 2);
    const [near, far] = [slime(g, 'zeleny', 400, 50), slime(g, 'velky', 500)];
    run(g, 0.3);
    assert.deepEqual([near.hp < 50, far.hp < 1000], [!alt, alt]);
  }
});

test('Ježurka bodá útočníky a Rošťanda zraní celou stranu, když uteče', () => {
  const g = calm();
  post(g, 'stitonoska', true);
  run(g, 2);
  const e = slime(g, 'velky', 295);
  g.units[0].cd = 99; // sama neútočí
  run(g, 0.2);
  assert.equal(1000 - e.hp, BRANCHES.stitonoska.unit.thorns);

  const h = calm();
  post(h, 'ulicnice', true).cd = 99;
  run(h, 2);
  h.units[0].cd = 99;
  const [a, b] = [slime(h, 'velky', 295, 1000, 50), slime(h, 'zeleny', 600)];
  run(h, 0.2);
  assert.equal(h.units.length, 0);
  assert.deepEqual([1000 - a.hp, 1000 - b.hp], [BRANCHES.ulicnice.unit.parting, BRANCHES.ulicnice.unit.parting]);
});

test('Bylinkářka léčí tři naráz, Zaříkávačka léčí hradbu i obránkyně každým trikem', () => {
  for (const [alt, healed] of [[false, 1], [true, 3]] as const) {
    const g = calm();
    for (let i = 0; i < 4; i++) post(g, 'stitonoska', false);
    post(g, 'lecitelka', alt);
    run(g, 2);
    slime(g, 'velky', 790); // dokud jsou na straně slizy, nikdo se neléčí sám
    const hurt = g.units.filter((u) => u.key === 'stitonoska');
    for (const u of hurt) u.hp = 10;
    g.units.at(-1)!.cd = 0;
    g.step(STEP);
    assert.equal(hurt.filter((u) => u.hp > 10).length, healed);
  }
  const g = calm();
  const u = post(g, 'carodejka', true);
  run(g, 2);
  u.hp = g.walls[0][0].hp = 10;
  inside(g).afterTrick();
  assert.deepEqual([u.hp, g.walls[0][0].hp], [22, 22]);
});

test('Dělobuška odhazuje slizy, velké skoro ne', () => {
  const g = calm();
  post(g, 'bomberka', true);
  run(g, 2);
  const [small, big] = [slime(g, 'zeleny', 330), slime(g, 'velky', 330)];
  g.units[0].cd = 0;
  g.step(STEP);
  assert.ok(small.d > 345 && big.d > 331 && big.d < 335, `${small.d} ${big.d}`);
});

test('Roztleskávačka posílí ostatní a ne sebe, Zuřivka sílí se zraněním', () => {
  const g = calm();
  const [cheer, other] = [post(g, 'partacka', true), post(g, 'drapalka', false)];
  run(g, 2);
  assert.equal(g.attack(other), 6 + BRANCHES.partacka.unit.cheer!);
  assert.equal(g.attack(cheer), BRANCHES.partacka.unit.atk);

  const h = calm();
  const fury = post(h, 'sermirka', true);
  run(h, 2);
  const calmHit = h.attack(fury);
  fury.hp = fury.max / 2;
  assert.equal(h.attack(fury), calmHit * (1 + BRANCHES.sermirka.unit.fury! / 2));
});

test('Lovkyně odměn vydělává jen na slizech, které sama rozplácne', () => {
  const g = calm();
  post(g, 'zoldnerka', true);
  run(g, 2);
  const { gold } = g;
  slime(g, 'zeleny', 300, 3);
  run(g, 0.2);
  assert.equal(g.gold, gold + BRANCHES.zoldnerka.unit.bounty!);
  slime(g, 'zeleny', 600, 0);
  run(g, 0.2);
  assert.equal(g.gold, gold + BRANCHES.zoldnerka.unit.bounty!);
});

test('Bubenice zpomalí slizy na své straně, dvě se nesčítají', () => {
  const way = (drums: number) => {
    const g = calm();
    for (let i = 0; i < drums; i++) post(g, 'trubacka', true);
    run(g, 2);
    const e = slime(g, 'zeleny', 780);
    run(g, 2);
    return 780 - e.d;
  };
  const slow = way(0) * (1 - BRANCHES.trubacka.unit.daunt!);
  assert.ok(Math.abs(way(1) - slow) < 1e-6);
  assert.equal(way(2), way(1));
});

test('Harpunářka stojí za hradbou, Ochránkyně na sebe stáhne i Skokany', () => {
  const g = calm();
  const u = post(g, 'kopinice', true);
  run(g, 2);
  assert.ok(Math.abs(u.x) < g.walls[0][0].d);

  for (const alt of [false, true]) {
    const h = calm();
    const [archer, captain] = [post(h, 'lucistnice', false), post(h, 'kapitanka', alt)];
    run(h, 2);
    slime(h, 'skokan', 300);
    run(h, 1.5);
    assert.deepEqual([archer.hp < archer.max, captain.hp < captain.max], [!alt, alt]);
  }
});

/** Nejsilnější vlna, kterou udrží tři stejné vylepšené obránkyně. */
function limit(key: UnitKey, alt: boolean, wave: [EnemyKey, number][]): number {
  const holds = (mul: number): boolean => {
    const g = calm();
    g.gold = 60;
    for (let i = 0; i < 3; i++) post(g, key, alt);
    run(g, 3);
    let n = 0;
    for (const [e, count] of wave) for (let i = 0; i < count; i++) inside(g).addEnemy(e, 0, 795 + 18 * n++, mul);
    for (let i = 1; i < 2400 && g.enemies.length; i++) {
      if (key === 'carodejka' && i % 160 === 0) inside(g).afterTrick();
      g.step(STEP);
      g.events.length = 0;
      if (!g.walls[0][0].up) return false;
    }
    return !g.enemies.length;
  };
  let [lo, hi] = [0.2, 12];
  for (let i = 0; i < 6; i++) {
    const mid = Math.sqrt(lo * hi);
    if (holds(mid)) lo = mid;
    else hi = mid;
  }
  return lo;
}

test('žádná větev není lepší na všechno', () => {
  const crowd: [EnemyKey, number][] = [['zeleny', 9]];
  const pot: [EnemyKey, number][] = [['hrnec', 1], ['zeleny', 3]];
  const shaman: [EnemyKey, number][] = [['zeleny', 5], ['samanka', 1]];
  const gulpers: [EnemyKey, number][] = [['zeleny', 4], ['hltoun', 2]];
  const queen: [EnemyKey, number][] = [['kralovna', 1], ['zeleny', 3]];
  for (const [key, second, first] of [
    ['drapalka', crowd, pot], ['lucistnice', pot, shaman], ['bomberka', gulpers, shaman], ['carodejka', queen, crowd], ['ulicnice', crowd, gulpers],
  ] as const) {
    assert.ok(limit(key, true, second) > limit(key, false, second), `${key}: druhá větev má v čem být lepší`);
    assert.ok(limit(key, false, first) > limit(key, true, first), `${key}: první větev má v čem být lepší`);
  }
});
