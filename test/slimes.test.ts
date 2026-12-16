import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/sim/bot.ts';
import { ENEMIES, RULES, UNITS } from '../src/sim/data.ts';
import type { CardKey, EnemyKey, Side, UnitKey } from '../src/sim/data.ts';
import { STAGES, variants } from '../src/sim/encounters.ts';
import type { Group } from '../src/sim/encounters.ts';
import { Game } from '../src/sim/game.ts';
import type { Card, Enemy, Unit } from '../src/sim/game.ts';

/** Soukromé části pravidel, které si test potřebuje připravit. */
type Inside = {
  addEnemy(key: EnemyKey, side: Side, d: number, mul: number): void;
  recruit(key: UnitKey, mul: number, up: boolean, wall: unknown): void;
  applyCard(card: Card, target: { side: Side }): void;
};
const inside = (g: Game) => g as unknown as Inside;

const FRESH_KINDS: EnemyKey[] = ['hltoun', 'chuva', 'samanka'];

function calm(): Game {
  const g = new Game(1);
  g.waveTimer = g.taxTimer = 1e9;
  g.citizens = 40;
  return g;
}

function enemy(g: Game, key: EnemyKey, d: number, side: Side = 1): Enemy {
  inside(g).addEnemy(key, side, d, 1);
  return g.enemies.at(-1)!;
}

function unit(g: Game, key: UnitKey, side: Side = 1): Unit {
  inside(g).recruit(key, 1, false, g.walls[side][0]);
  return g.units.at(-1)!;
}

const run = (g: Game, seconds: number) => {
  for (let i = 0; i < Math.round(seconds / STEP); i++) g.step(STEP);
};

/** Pustí slizy na pravou hradbu a vrátí, jestli je obrana odrazila. Triky zahraje, když je u hradby plno. */
function holds(units: [UnitKey, number][], tricks: CardKey[], slimes: Group[], mul = 1.8, up = true): boolean {
  const g = calm();
  const wall = g.walls[1][0];
  for (const [key, n] of units) for (let i = 0; i < n; i++) inside(g).recruit(key, up ? 1.5 : 1, up, wall);
  run(g, 3);
  let i = 0;
  for (const [key, n] of slimes) for (let k = 0; k < n; k++) inside(g).addEnemy(key, 1, 795 + 18 * i++, mul);
  const left = [...tricks];
  let wait = 0;
  for (let t = 0; t < 200 && g.enemies.length && wall.up; t += STEP) {
    g.step(STEP);
    wait -= STEP;
    if (!wall.up || !left.length || wait > 0 || g.enemies.filter((e) => e.d < 320).length < 4) continue;
    inside(g).applyCard({ id: 0, key: left.shift()!, up: false }, { side: 1 });
    wait = 4;
  }
  return wall.up && !g.enemies.length;
}

test('nové druhy přicházejí od 5. vlny a dřív ne', () => {
  const kinds = STAGES.map((s) => new Set(variants(s).flatMap((w) => [...w.left, ...w.right].map(([k]) => k))));
  for (const k of FRESH_KINDS) {
    const first = kinds.findIndex((set) => set.has(k)) + 1;
    assert.ok(first >= 5 && first <= 6, `${k}: ${first}`);
  }
  for (const i of [4, 5, 7, 8]) {
    const s = STAGES[i];
    assert.ok('easy' in s);
    for (const list of [s.easy, s.hard]) {
      const with_ = list.filter((w) => [...w.left, ...w.right].some(([k]) => FRESH_KINDS.includes(k)));
      assert.ok(with_.length >= 2, `${i + 1}. vlna`);
    }
  }
});

test('na každý nový sliz platí něco jiného', () => {
  const sixth = 1 + RULES.waveGrowth * 5; // síla v 6. vlně, od které chodí všechny tři
  const base: [UnitKey, number][] = [['drapalka', 1], ['stitonoska', 2]];
  const slimes: Group[][] = [
    [['zeleny', 3], ['hltoun', 4]],
    [['zeleny', 3], ['chuva', 5]],
    [['zeleny', 3], ['samanka', 5]],
  ];
  const result = (units: [UnitKey, number][], tricks: CardKey[] = []) => slimes.map((s) => holds([...base, ...units], tricks, s, sixth));
  assert.deepEqual(result([]), [false, false, false]);
  assert.deepEqual(result([['lucistnice', 2]]), [true, false, false], 'střelkyně osvobodí spolknuté');
  assert.deepEqual(result([], ['sul', 'sul']), [false, true, false], 'zásah všech naráz smete malé slizy');
  assert.deepEqual(result([['sermirka', 1]]), [false, false, true], 'silné rány předeženou léčení');
});

test('Hltoun spolkne obránkyni, couvne z dosahu a po porážce ji vrátí celou', () => {
  const g = calm();
  const cat = unit(g, 'stitonoska');
  run(g, 3);
  const wall = g.walls[1][0];
  const eater = enemy(g, 'hltoun', wall.d + 36);
  enemy(g, 'zeleny', 780).hp = 1e6; // někdo, kdo bojuje za něj
  run(g, 3);
  assert.equal(g.swallowed(eater), cat);
  assert.equal(cat.atPost, false);
  assert.ok(eater.d - wall.d > UNITS.drapalka.range);
  assert.ok(eater.d - wall.d < UNITS.lucistnice.range);
  // Nikam ji poslat nejde, obyvatelku ale dál zabírá.
  g.moveUnits([cat.id], { side: 0 });
  assert.equal(cat.wall, wall);
  assert.equal(g.free, g.citizens - 1);
  const { hp } = cat;
  eater.hp = 0;
  g.events.length = 0;
  run(g, 3);
  assert.ok(g.events.some((e) => e.k === 'freed'));
  assert.ok(!cat.inside && cat.atPost && cat.hp === hp && g.units.includes(cat));
  assert.equal(g.stats.fled, 0);
});

test('Hltoun spolkne nejvýš jednu, a když zbude sám, vrátí se k hradbě', () => {
  const g = calm();
  for (let i = 0; i < 3; i++) unit(g, 'stitonoska');
  run(g, 3);
  const wall = g.walls[1][0];
  const eater = enemy(g, 'hltoun', wall.d + 36);
  eater.hp = 1e6;
  run(g, 10);
  assert.equal(g.units.filter((u) => u.inside).length, 1);
  assert.ok(eater.d <= wall.d + 35 + 1e-6);
  assert.ok(g.units.some((u) => !u.inside && u.hp < u.max));
});

test('spolknutá obránkyně se vrátí, i když mezitím padne její hradba', () => {
  const g = calm();
  const cat = unit(g, 'stitonoska');
  run(g, 3);
  const eater = enemy(g, 'hltoun', g.walls[1][0].d + 36);
  run(g, 1);
  assert.ok(cat.inside);
  g.walls[1][0].hp = 1;
  enemy(g, 'kysely', g.walls[1][0].d + 36);
  run(g, 2);
  assert.equal(g.walls[1][0].up, false);
  for (const e of g.enemies) e.hp = 0;
  run(g, 4);
  assert.ok(!g.enemies.includes(eater) && !cat.inside && cat.atPost);
  assert.equal(cat.wall, g.walls[0][0]);
});

test('Chůva vysype malé slizy u hradby, nebo když ji někdo rozplácne, ale jen jednou', () => {
  const small = (g: Game) => g.enemies.filter((e) => e.key === 'maly').length;
  const far = calm();
  enemy(far, 'chuva', 700).hp = 0;
  far.step(STEP);
  assert.equal(small(far), ENEMIES.chuva.riders);

  const near = calm();
  const nanny = enemy(near, 'chuva', near.walls[1][0].d + 60);
  near.step(STEP);
  assert.equal(small(near), 0);
  run(near, 2);
  assert.equal(small(near), ENEMIES.chuva.riders);
  nanny.hp = 0;
  near.step(STEP);
  assert.equal(small(near), ENEMIES.chuva.riders);
});

test('Šamanka léčí ostatní jen na své straně a drží se za nimi', () => {
  const g = calm();
  const healer = enemy(g, 'samanka', 600);
  const friend = enemy(g, 'velky', 400);
  const other = enemy(g, 'velky', 400, 0);
  friend.hp = other.hp = 50;
  run(g, 8.2);
  assert.ok(Math.abs(friend.hp - 50 - 4 * ENEMIES.samanka.heals!) < 1e-6);
  assert.equal(other.hp, 50);
  run(g, 12);
  const wall = g.walls[1][0];
  assert.ok(wall.hp < wall.max && friend.d < healer.d);
  assert.ok(healer.d - wall.d > UNITS.drapalka.range && healer.d - wall.d < UNITS.lucistnice.range);
  // Když nemá koho léčit, jde bojovat sama.
  friend.hp = 0;
  run(g, 6);
  assert.ok(healer.d - wall.d <= 35 + 1e-6);
});

test('hrnec zeslabí každou ránu, ale aspoň 1 vždycky projde', () => {
  const g = calm();
  const pot = enemy(g, 'hrnec', 700);
  const full = pot.hp;
  inside(g).applyCard({ id: 0, key: 'sul', up: false }, { side: 1 });
  assert.equal(full - pot.hp, 15 - ENEMIES.hrnec.armor!);
  const archer = unit(g, 'lucistnice');
  run(g, 3);
  pot.d = pot.pd = g.walls[1][0].d + 150;
  pot.hp = full;
  archer.cd = 0;
  g.step(STEP);
  assert.equal(full - pot.hp, 1);
});

test('na Velký sliz a Sliz v hrnci platí jiná obrana', () => {
  const result = (units: [UnitKey, number][]) =>
    (['velky', 'hrnec'] as const).map((k) => holds(units, [], [[k, 1]], 1.6, false));
  assert.deepEqual(result([['drapalka', 1], ['lucistnice', 3]]), [true, false]);
  assert.deepEqual(result([['sermirka', 2]]), [false, true]);
});

test('minibossové ve 4. a 7. vlně se střídají a hráč je vidí předem', () => {
  for (const wave of [4, 7]) {
    const stage = STAGES[wave - 1];
    const seen: Record<string, number> = {};
    for (let seed = 1; seed <= 400; seed++) {
      const at = () => {
        const g = new Game(seed);
        g.wave = g.cleared = wave - 1;
        return g;
      };
      const g = at();
      const next = g.nextWave!;
      assert.deepEqual(at().nextWave, next); // stejné číslo hry, stejná vlna
      seen[next.name] = (seen[next.name] ?? 0) + 1;
      if (seed > 20) continue;
      g.callWave();
      for (const side of [0, 1] as const) {
        const sent = (side ? next.right : next.left).flatMap(([k, n]) => Array<EnemyKey>(n).fill(k));
        assert.deepEqual(g.enemies.filter((e) => e.side === side).map((e) => e.key), sent);
      }
    }
    const names = variants(stage).map((w) => w.name);
    assert.ok(names.length >= 2);
    for (const n of names) assert.ok(seen[n] > (400 / names.length) * 0.7, `${n}: ${seen[n]}`);
  }
});

test('uložená hra si pamatuje, kdo je v břiše a kolik malých nese Chůva', () => {
  const g = calm();
  unit(g, 'stitonoska');
  run(g, 3);
  enemy(g, 'hltoun', g.walls[1][0].d + 36);
  enemy(g, 'chuva', 700);
  run(g, 2);
  assert.ok(g.units[0].inside);
  const twin = Game.load(JSON.parse(JSON.stringify(g.save())))!;
  run(g, 40);
  run(twin, 40);
  assert.deepEqual(JSON.parse(JSON.stringify(twin.save())), JSON.parse(JSON.stringify(g.save())));
});

test('hra uložená verzí 0.7, která o nových vlastnostech neví, jde načíst a hrát dál', () => {
  const g = calm();
  unit(g, 'stitonoska');
  run(g, 3);
  enemy(g, 'zeleny', 500);
  const old = JSON.parse(JSON.stringify(g.save()));
  for (const u of old.units) delete u.inside;
  for (const e of old.enemies) delete e.riders;
  const twin = Game.load(old)!;
  assert.ok(twin);
  enemy(twin, 'hltoun', twin.walls[1][0].d + 36);
  run(twin, 2);
  assert.ok(twin.units[0].inside);
});

test('každý sliz, který umí něco zvláštního, to má napsané v předpovědi i v přehledu', () => {
  for (const k of [...FRESH_KINDS, 'hrnec'] as const) {
    assert.ok(ENEMIES[k].hint, k);
    assert.ok(ENEMIES[k].note.length > ENEMIES[k].hint!.length, k);
  }
});
