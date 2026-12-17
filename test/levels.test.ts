// Stupně obtížnosti 6–10: každý mění jedno pravidlo a platí i se všemi pod sebou.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, STEP, autoplay } from '../src/sim/bot.ts';
import { BOSS_KEYS, GEO, LEVELS, RULES, modsFor } from '../src/sim/data.ts';
import type { Mods, Side, UnitKey } from '../src/sim/data.ts';
import { STAGES, WAVE_COUNT, addBoss, variants } from '../src/sim/encounters.ts';
import type { WaveDef } from '../src/sim/encounters.ts';
import { BASE_SETUP, Game } from '../src/sim/game.ts';

type Inside = {
  route: { wave: WaveDef }[];
  omens: string[];
  recruit(key: UnitKey, mul: number, up: boolean, wall: unknown): void;
};
const inside = (g: Game) => g as unknown as Inside;
const at = (level: number, seed = 1) => new Game(seed, { ...BASE_SETUP, level });
const run = (g: Game, seconds: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) g.step(STEP); };

/** Pošle vlnu a hned ji nechá porazit. */
function beat(g: Game): void {
  assert.equal(g.callWave(), null);
  g.enemies = [];
  g.step(STEP);
}

/** Pravidlo platí od daného stupně nahoru a pod ním ne. */
function from(level: number, rule: (g: Game) => boolean): void {
  for (let l = 1; l <= LEVELS.length; l++) assert.equal(rule(at(l)), l >= level, `stupeň ${l}`);
}

test('stupňů je deset, každý přidá právě jedno ztížení a nic z nižších nezruší', () => {
  assert.equal(LEVELS.length, 10);
  for (let l = 2; l <= LEVELS.length; l++) {
    const [was, now] = [modsFor(l - 1), modsFor(l)];
    const changed = (Object.keys(now) as (keyof Mods)[]).filter((k) => now[k] !== was[k]);
    assert.equal(changed.length, 1, `stupeň ${l}`);
  }
});

test('stupně 1 až 5 se nezměnily', () => {
  const base = { wavePeriod: 60, slots: GEO.innerSlots, selfRepair: true, unitRegen: 1, bosses: 1, hallHp: 100, wallHp: 100, startGold: 15, startCitizens: 5, taxes: true };
  const old = [[1, 1, 30], [1, 1, 45], [1.1, 1, 45], [1.1, 1.1, 45], [1.2, 1.1, 45]];
  old.forEach(([enemyHp, enemyAtk, shopPrice], i) => assert.deepEqual(modsFor(i + 1), { ...base, enemyHp, enemyAtk, shopPrice }));
});

test('od 6. stupně se hradba po vlně sama neopraví, jen nezůstane horší než znovu postavená', () => {
  const after = (level: number, hp: number) => {
    const g = at(level);
    g.walls[0][0].hp = hp;
    beat(g);
    return g.walls[0][0].hp;
  };
  from(6, (g) => { g.walls[0][0].hp = 60; beat(g); return g.walls[0][0].hp === 60; });
  assert.deepEqual([after(5, 60), after(5, 5), after(5, 95)], [60 + RULES.wallRepair, 5 + RULES.wallRepair, RULES.wallHp]);
  assert.deepEqual([after(6, 60), after(6, 5), after(6, 100)], [60, RULES.wallRebuilt, 100]);

  const g = at(6);
  Object.assign(g.walls[1][0], { hp: 0, up: false });
  beat(g);
  assert.deepEqual([g.walls[1][0].up, g.walls[1][0].hp], [true, RULES.wallRebuilt], 'zbořená se pořád postaví znovu');
});

test('od 7. stupně chodí vlny po 50 sekundách, i ta první', () => {
  from(7, (g) => { run(g, 51); return g.wave === 1; });
  const g = at(7);
  g.callWave();
  assert.equal(g.waveTimer, 50);
});

test('od 8. stupně jsou ve městě 2 místa pro budovy, palisáda přidá další', () => {
  from(8, (g) => g.openSlots(0).length === 1 && g.openSlots(1).length === 1);
  const g = at(8);
  g.gold = 500;
  g.hand = (['rybarna', 'vez', 'domek', 'palisada', 'domek'] as const).map((key, i) => ({ id: 900 + i, key, up: false }));
  assert.equal(g.play(900), null);
  assert.equal(g.play(901), null);
  assert.equal(g.play(902), 'Ve městě není místo');
  assert.equal(g.play(903, { side: 0 }), null);
  assert.equal(g.openSlots(0).length, 2);
  assert.equal(g.play(904), null);
});

test('od 9. stupně se obránkyně samy neléčí', () => {
  const heals = (g: Game) => {
    inside(g).recruit('stitonoska', 1, false, g.walls[0][0]);
    run(g, 2);
    g.units[0].hp = 10;
    run(g, 5);
    return g.units[0].hp > 10;
  };
  from(9, (g) => !heals(g));
  const g = at(9);
  inside(g).recruit('lecitelka', 1, false, g.walls[0][0]);
  assert.ok(heals(g), 'Léčitelka léčí dál');
});

test('na 10. stupni přijdou v poslední vlně dva různí bossové, každá dvojice a z obou stran', () => {
  from(10, (g) => g.bosses.length === 2);
  const pairs = new Set<string>();
  for (let seed = 1; seed <= 60; seed++) {
    const g = at(10, seed);
    const { left, right } = inside(g).route[WAVE_COUNT - 1].wave;
    const has = (side: typeof left) => side.some(([k]) => (BOSS_KEYS as string[]).includes(k));
    assert.ok(has(left) && has(right), `hra ${seed}`);
    pairs.add(g.bosses.join('+'));

    // Ostatní vlny a události jsou stejné jako na nižším stupni.
    const low = at(9, seed);
    assert.deepEqual(inside(g).route.slice(0, -1), inside(low).route.slice(0, -1));
    assert.deepEqual(inside(g).omens, inside(low).omens);
    assert.ok(g.bosses.includes(low.boss), 'druhý boss přijde k tomu, který by přišel i tak');
  }
  assert.deepEqual([...pairs].sort(), ['kral+dvojce', 'kral+kralovna', 'kralovna+dvojce']);
});

test('oba bossové opravdu vyrazí a hra se vyhraje až po porážce obou', () => {
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const g = at(10, seed);
    g.wave = g.cleared = WAVE_COUNT - 1;
    g.callWave();
    const { bosses } = g;
    for (const b of bosses) assert.ok(g.enemies.some((e) => e.key === b), b);
    g.enemies = g.enemies.filter((e) => e.key === bosses[1]);
    g.step(STEP);
    assert.equal(g.phase, 'play');
    g.enemies = [];
    g.step(STEP);
    assert.equal(g.phase, 'won');
  }
});

test('druhý boss se přidá na svou stranu, dvojčata na obě, a původní vlna se nezmění', () => {
  const stage = STAGES[WAVE_COUNT - 1];
  const king = variants(stage)[0];
  const copy = structuredClone(king);
  const count = (w: WaveDef, side: Side, key: string) => (side ? w.right : w.left).filter(([k]) => k === key).length;
  const queen = addBoss(king, 'kralovna', 0);
  assert.deepEqual([count(queen, 0, 'kralovna'), count(queen, 1, 'kralovna')], [1, 0]);
  const twins = addBoss(king, 'dvojce', 0);
  assert.deepEqual([count(twins, 0, 'dvojce'), count(twins, 1, 'dvojce')], [1, 1]);
  assert.deepEqual(king, copy);
});

test('rozehraná hra na 10. stupni se načte i se svými pravidly', () => {
  const g = at(10, 3);
  beat(g);
  while (g.choice) {
    if (g.choice.kind === 'card') g.pickCard(0);
    else if (g.choice.kind === 'path') g.pickPath(0);
    else break;
  }
  const twin = Game.load(JSON.parse(JSON.stringify(g.save())))!;
  assert.ok(twin);
  assert.deepEqual([twin.mods, twin.slots, twin.bosses, twin.waveTimer], [g.mods, g.slots, g.bosses, g.waveTimer]);
});

// Jak často se vyhrává, měří `npm run balance`. Tady stačí, že to jde, i hráči, který se novým pravidlům nepřizpůsobí.
test('10. stupeň se dá vyhrát', () => {
  const won = (seed: number) => autoplay(at(10, seed), BOTS[3]).phase === 'won';
  // Od 20, protože hru s tímhle číslem bot teď vyhraje. Po změně vyvážení se najde jiná.
  assert.ok(Array.from({ length: 40 }, (_, i) => i + 20).some(won));
});
