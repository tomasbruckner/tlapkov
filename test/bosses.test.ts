import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, Bot, STEP } from '../src/sim/bot.ts';
import {
  BOSSES, BOSS_KEYS, CARDS, ENEMIES, KING_SHUT, PLOT_AIR, PLOT_FOIL, PLOT_REST, PLOT_SECONDS, QUEEN_RAIN, slimeNote,
} from '../src/sim/data.ts';
import type { BossKey, CardKey, EnemyKey, Side, UnitKey } from '../src/sim/data.ts';
import { STAGES, WAVE_COUNT, variants } from '../src/sim/encounters.ts';
import { Game } from '../src/sim/game.ts';
import type { Enemy, GameEvent } from '../src/sim/game.ts';

/** Soukromé části pravidel, které si test potřebuje připravit. */
type Inside = {
  route: unknown[];
  addEnemy(key: EnemyKey, side: Side, d: number, mul: number): void;
  recruit(key: UnitKey, mul: number, up: boolean, wall: unknown): void;
  build(card: { key: CardKey; up: boolean }, t: { side: Side; x?: number }): void;
};
const inside = (g: Game) => g as unknown as Inside;

function calm(): Game {
  const g = new Game(1);
  g.waveTimer = 1e9;
  return g;
}

function enemy(g: Game, key: EnemyKey, side: Side, d: number): Enemy {
  inside(g).addEnemy(key, side, d, 1);
  return g.enemies.at(-1)!;
}

const run = (g: Game, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) g.step(STEP);
};

const army = (g: Game, side: Side, ...units: [UnitKey, number][]) => {
  for (const [key, n] of units) for (let i = 0; i < n; i++) inside(g).recruit(key, 1.5, true, g.walls[side][0]);
};

/** Odehraje 10. vlnu s danou obranou, bez karet. */
function finale(boss: BossKey, prepare: (g: Game) => void): Game {
  const g = new Game(1);
  g.wave = g.cleared = WAVE_COUNT - 1;
  inside(g).route[WAVE_COUNT - 1] = { wave: variants(STAGES[WAVE_COUNT - 1])[BOSS_KEYS.indexOf(boss)], reward: null };
  g.citizens = 40;
  prepare(g);
  g.waveTimer = 5;
  for (let i = 0; i < 300 / STEP && g.phase === 'play'; i++) g.step(STEP);
  return g;
}

test('každý boss má svou vlnu a všichni tři chodí podobně často', () => {
  const waves = variants(STAGES[WAVE_COUNT - 1]);
  assert.equal(waves.length, BOSS_KEYS.length);
  waves.forEach((w, i) => {
    assert.equal(w.name, BOSSES[BOSS_KEYS[i]].wave);
    assert.ok([...w.left, ...w.right].some(([k]) => k === BOSS_KEYS[i]));
  });
  const seen: Record<string, number> = {};
  for (let seed = 1; seed <= 600; seed++) {
    const { boss } = new Game(seed);
    seen[boss] = (seen[boss] ?? 0) + 1;
  }
  for (const k of BOSS_KEYS) assert.ok(seen[k] > 150 && seen[k] < 250, `${k}: ${seen[k]}`);
});

test('boss ohlášený na začátku opravdu přijde, i po uložení a načtení', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    let g = new Game(seed);
    const { boss } = g;
    g = Game.load(JSON.parse(JSON.stringify(g.save())))!;
    const bot = new Bot(g, BOTS[3]);
    for (let i = 0; i < 1200 / STEP && g.phase !== 'lost' && g.wave < WAVE_COUNT; i++) {
      bot.step(STEP);
      g.step(STEP);
      assert.equal(g.boss, boss);
    }
    if (g.wave === WAVE_COUNT) assert.ok(g.enemies.some((e) => e.key === boss));
  }
});

test('královna plive na hradbu z dálky, přední řada na ni nedosáhne a střelkyně ano', () => {
  const g = calm();
  army(g, 0, ['drapalka', 2]);
  const queen = enemy(g, 'kralovna', 0, 400);
  run(g, 3);
  const hp = queen.hp;
  run(g, 4);
  assert.ok(queen.d > g.walls[0][0].d + 75);
  assert.ok(g.walls[0][0].hp < 100);
  assert.equal(queen.hp, hp);
  assert.ok(g.units.every((u) => u.hp === u.max));
  army(g, 0, ['lucistnice', 1]);
  run(g, 4);
  assert.ok(queen.hp < hp);
});

test('královna se k hradbě nakonec doplazí', () => {
  const g = calm();
  const queen = enemy(g, 'kralovna', 1, 400);
  g.walls[1][0].hp = 1000;
  run(g, 60);
  assert.ok(queen.d - g.walls[1][0].d <= 75);
});

test('osiřelé dvojče zuří a ohlásí to', () => {
  const g = calm();
  const a = enemy(g, 'dvojce', 0, 700);
  const b = enemy(g, 'dvojce', 1, 700);
  run(g, 2);
  assert.equal(g.enraged(b), false);
  const slow = 700 - b.d;
  a.hp = 0;
  g.events.length = 0;
  g.step(STEP);
  assert.ok(g.events.some((e) => e.k === 'rage'));
  assert.equal(g.enraged(b), true);
  const from = b.d;
  run(g, 2);
  assert.ok(Math.abs((from - b.d) / slow - 2) < 0.05);
});

test('každý boss chce jinou přípravu', () => {
  const front = (g: Game) => { for (const s of [0, 1] as const) army(g, s, ['sermirka', 4], ['stitonoska', 2]); };
  const back = (g: Game) => { for (const s of [0, 1] as const) army(g, s, ['lucistnice', 5], ['bomberka', 2]); };
  const oneSided = (g: Game) => {
    army(g, 0, ['drapalka', 2], ['lucistnice', 2]);
    army(g, 1, ['sermirka', 4], ['stitonoska', 2], ['lucistnice', 4], ['bomberka', 1]);
  };
  const result = (prepare: (g: Game) => void) => BOSS_KEYS.map((k) => finale(k, prepare).phase);
  assert.deepEqual(BOSS_KEYS, ['kral', 'kralovna', 'dvojce']);
  assert.deepEqual(result(front), ['won', 'lost', 'won']);
  assert.deepEqual(result(back), ['lost', 'won', 'won']);
  assert.deepEqual(result(oneSided), ['won', 'won', 'lost']);
});

test('na velké slizy klubíčko skoro nepůsobí, ať je to kterýkoli boss', () => {
  for (const k of BOSS_KEYS) assert.ok(ENEMIES[k].heavy);
});

// ---------- Zlom v půlce životů ----------

const count = (g: Game, k: GameEvent['k']) => g.events.filter((e) => e.k === k).length;
const house = (g: Game, key: CardKey, x: number) => inside(g).build({ key, up: false }, { side: x < 0 ? 0 : 1, x });
const half = (e: Enemy) => { e.hp = e.max / 2; };

test('do půlky životů boss svůj kousek nezkouší a pak se na něj nejdřív chystá', () => {
  for (const key of ['kral', 'kralovna'] as const) {
    const g = calm();
    g.walls[0][0].hp = g.walls[0][0].max = 1e6;
    const e = enemy(g, key, 0, 400);
    e.hp = e.max / 2 + 1;
    run(g, 5);
    assert.equal(count(g, 'plot'), 0, key);
    half(e);
    run(g, PLOT_SECONDS - 0.2);
    assert.equal(count(g, 'plot'), 1, key);
    assert.equal(count(g, 'stomp') + count(g, 'rain'), 0, key);
    run(g, 0.4);
    assert.equal(count(g, 'stomp') + count(g, 'rain'), 1, key);
    run(g, PLOT_REST - 1);
    assert.equal(count(g, 'plot'), 1, key);
    run(g, 1 + PLOT_SECONDS);
    assert.equal(count(g, 'stomp') + count(g, 'rain'), 2, `${key} to zkouší pořád dokola`);
  }
});

test('Král skočí rovnou na hradbu a na chvíli zavře budovu nejblíž k ní', () => {
  const g = calm();
  house(g, 'rybarna', 122);
  house(g, 'dvorek', 196);
  house(g, 'domek', -196);
  const king = enemy(g, 'kral', 1, 600);
  half(king);
  const wall = g.walls[1][0];
  run(g, 1);
  assert.equal(g.shaken(wall)!.key, 'dvorek', 'cíl je vidět předem');
  assert.equal(g.atkBonus, CARDS.dvorek.value[0]);
  run(g, PLOT_SECONDS - 0.9);
  assert.ok(king.d <= wall.d + 35);
  assert.ok(wall.hp < wall.max);
  assert.deepEqual(g.buildings.map((b) => g.working(b)), [true, false, true]);
  assert.equal(g.atkBonus, 0);
  king.hp = 0;
  run(g, KING_SHUT);
  assert.ok(g.buildings.every((b) => g.working(b)));
});

test('když boss během chystání ztratí dost životů, kousek nevyjde', () => {
  for (const key of ['kral', 'kralovna'] as const) {
    for (const [part, foiled] of [[PLOT_FOIL + 0.01, 1], [PLOT_FOIL - 0.05, 0]] as const) {
      const g = calm();
      const e = enemy(g, key, 0, 400);
      half(e);
      run(g, 1);
      e.hp -= e.max * part;
      run(g, PLOT_SECONDS);
      assert.equal(count(g, 'foiled'), foiled, key);
      assert.equal(count(g, 'stomp') + count(g, 'rain'), 1 - foiled, key);
    }
  }
  const g = calm();
  const late = enemy(g, 'kral', 0, 400);
  half(late);
  run(g, PLOT_SECONDS - PLOT_AIR / 2);
  late.hp = 1;
  run(g, 1);
  assert.equal(count(g, 'stomp'), 1, 've skoku už ho nic nezastaví');
});

test('kyselý déšť zraní všechny u hradby, ale kdo včas odejde, tomu nic není', () => {
  for (const leave of [false, true]) {
    const g = calm();
    army(g, 0, ['stitonoska', 1], ['lucistnice', 1]);
    run(g, 3);
    const queen = enemy(g, 'kralovna', 0, 700);
    half(queen);
    run(g, 1);
    if (leave) g.moveUnits(g.units.map((u) => u.id), { side: 1 });
    run(g, PLOT_SECONDS);
    assert.equal(count(g, 'rain'), 1);
    for (const u of g.units) assert.ok(Math.abs(u.max - u.hp - (leave ? 0 : queen.atk * QUEEN_RAIN)) < 1e-6, u.key);
  }
});

test('zdravější dvojče hodí druhému svačinu a srovná mu životy podle sebe, každé jednou', () => {
  const g = calm();
  const a = enemy(g, 'dvojce', 0, 700);
  const b = enemy(g, 'dvojce', 1, 700);
  b.hp = b.max * 0.9;
  half(a);
  run(g, PLOT_SECONDS + 0.2);
  assert.equal(count(g, 'share'), 1);
  assert.equal(a.hp, b.hp);
  half(a);
  run(g, PLOT_SECONDS + 0.2);
  assert.equal(count(g, 'share'), 1);
  b.hp = b.max * 0.4;
  run(g, PLOT_SECONDS + 0.2);
  assert.equal(count(g, 'share'), 2);
  assert.equal(b.hp, a.hp);
});

test('stejně oslabeným dvojčatům ani osiřelému svačina nepřijde', () => {
  const g = calm();
  const pair = [enemy(g, 'dvojce', 0, 700), enemy(g, 'dvojce', 1, 700)];
  pair.forEach(half);
  run(g, 5);
  assert.equal(count(g, 'plot'), 0);
  pair[0].hp = pair[0].max * 0.3;
  run(g, 1);
  assert.equal(count(g, 'plot'), 1);
  pair[0].hp = 0;
  run(g, 5);
  assert.equal(count(g, 'share') + count(g, 'foiled'), 0);
  assert.ok(g.enraged(pair[1]));
});

test('rozdělaný kousek i zavřená budova přežijí uložení, starší hra o nich neví', () => {
  const g = calm();
  house(g, 'dvorek', -196);
  half(enemy(g, 'kral', 0, 400));
  run(g, 2);
  const twin = Game.load(JSON.parse(JSON.stringify(g.save())))!;
  for (const x of [g, twin]) run(x, 4);
  assert.deepEqual(twin.save(), g.save());
  assert.ok(g.buildings[0].off > 0);
  const old = JSON.parse(JSON.stringify(g.save()));
  for (const e of old.enemies) delete e.turn;
  for (const b of old.buildings) delete b.off;
  const back = Game.load(old)!;
  assert.deepEqual([back.enemies[0].turn, back.buildings[0].off], [null, 0]);
});

test('každý boss má hlášku, konec a popis zlomu', () => {
  for (const k of BOSS_KEYS) {
    const b = BOSSES[k];
    assert.ok(b.line && b.last && b.plot && b.turn, k);
    assert.ok(slimeNote(k).includes(b.turn), k);
  }
  assert.equal(new Set(BOSS_KEYS.map((k) => BOSSES[k].line)).size, BOSS_KEYS.length);
});
