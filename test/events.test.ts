import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, Bot, STEP } from '../src/sim/bot.ts';
import { AFTER_WAVE, CARDS, RULES, isUnit } from '../src/sim/data.ts';
import { WAVE_COUNT } from '../src/sim/encounters.ts';
import { DRAWN_EVENTS, EVENTS, EVENT_KEYS, hasSequel, sequels } from '../src/sim/events.ts';
import type { Effect, EventKey } from '../src/sim/events.ts';
import { Game } from '../src/sim/game.ts';

/** Hra zastavená na dané události po 3. vlně, s dostatkem rybek a poškozeným městem. */
function at(key: EventKey, seed = 1): Game {
  const g = new Game(seed);
  g.gold = 100;
  g.wave = g.cleared = 3;
  g.hall = 60;
  for (const w of g.walls.flat()) w.hp = 50;
  g.phase = 'choice';
  g.choice = { kind: 'event', wave: 3, key, result: null };
  return g;
}

const copy = (g: Game): Game => Game.load(JSON.parse(JSON.stringify(g.save())))!;

/** Odklikne všechny volby kromě události. Když na nějakou narazí, vrátí ji. */
function skip(g: Game): EventKey | null {
  while (g.choice) {
    const c = g.choice;
    if (c.kind === 'event') return c.key;
    if (c.kind === 'card') g.pickCard(null);
    else if (c.kind === 'improve') g.improve(null);
    else if (c.kind === 'advisor') g.pickAdvisor(0);
    else if (c.kind === 'shop') g.leaveShop();
    else g.pickPath(0);
  }
  return null;
}

/** Odbude další vlnu a zastaví se u události, když po ní nějaká přijde. */
function nextWave(g: Game): EventKey | null {
  skip(g); // událost mohla otevřít úpravu balíčku nebo obchod
  assert.equal(g.callWave(), null);
  g.enemies = [];
  g.step(STEP);
  return skip(g);
}

/** Hraje až k události po dané vlně. Předchozím událostem dá druhou volbu. */
function eventAfter(g: Game, wave: number): EventKey {
  for (;;) {
    const key = nextWave(g);
    if (key && g.cleared >= wave) return key;
    if (key) decide(g, 1);
  }
}

function decide(g: Game, i: number): void {
  assert.equal(g.pickEvent(i), null);
  g.leaveEvent();
}

/** Podstrčí hře událost, která má přijít jako další vylosovaná. */
function rig(g: Game, key: EventKey): Game {
  const state = JSON.parse(JSON.stringify(g.save()));
  state.omens = [...state.omens.filter((k: EventKey) => k !== key), key];
  return Game.load(state)!;
}

/** Ověří, že se stalo přesně to, co účinky slibují, a nic jiného. */
function check(name: string, before: Game, g: Game, effects: Effect[], cost: number): void {
  const sum = (k: Effect['k']) => effects.reduce((n, e) => n + (e.k === k && 'n' in e ? e.n : 0), 0);
  const units = effects.flatMap((e) => (e.k === 'unit' ? [e.key] : []));
  assert.equal(g.gold, before.gold - cost + sum('gold'), `${name}: rybky`);
  assert.equal(g.citizens, before.citizens + sum('citizens') + units.length, `${name}: obyvatelky`);
  assert.deepEqual(g.units.map((u) => u.key), units, `${name}: obránkyně`);
  assert.equal(g.hall, Math.min(RULES.hallHp, before.hall + sum('hall')), `${name}: radnice`);
  for (const w of g.walls.flat()) {
    assert.equal(w.max, 100 + sum('wallMax'), `${name}: výška hradeb`);
    assert.equal(w.hp, Math.max(1, Math.min(w.max, 50 + sum('walls'))), `${name}: hradby`);
  }
  const cards = effects.flatMap((e) => (e.k === 'card' ? [[e.key, !!e.up]] : []));
  assert.deepEqual(g.discard.map((c) => [c.key, c.up]), cards, `${name}: nové karty`);
  const better = g.allCards().filter((c) => c.up && !g.discard.includes(c));
  const ups = effects.filter((e) => e.k === 'upgrade');
  assert.equal(better.length, ups.length, `${name}: vylepšené karty`);
  if (ups.some((e) => e.units)) assert.ok(better.every((c) => isUnit(c.key)), name);
  const total = (x: Game, key: string) => [x.nextWave!.left, x.nextWave!.right].map((s) => s.find(([k]) => k === key)?.[1] ?? 0);
  for (const key of ['zeleny', 'skokan', 'kysely']) {
    const more = effects.reduce((n, e) => n + (e.k === 'slimes' && (e.key ?? 'zeleny') === key ? e.n : 0), 0);
    assert.deepEqual(total(g, key), total(before, key).map((n) => n + more), `${name}: ${key}`);
  }
}

test('událostí je dost, aspoň 3 mají pokračování a druhá volba je vždy zdarma', () => {
  assert.ok(DRAWN_EVENTS.length >= 18);
  assert.ok(DRAWN_EVENTS.filter(hasSequel).length >= 3);
  for (const k of EVENT_KEYS) assert.ok(!EVENTS[k].options[1].cost, k);
});

test('popis volby říká cenu, šanci i všechna čísla', () => {
  for (const key of EVENT_KEYS) {
    for (const o of EVENTS[key].options) {
      const name = `${key}: ${o.label}`;
      const hint = o.hint.replaceAll(' ', ' ');
      if (o.cost) assert.ok(hint.startsWith(`Zaplatíš ${o.cost} `), name);
      assert.equal(o.chance !== undefined, !!o.bad, name);
      assert.equal(hint.includes('%'), o.chance !== undefined, name);
      if (o.chance !== undefined) assert.ok(hint.includes(`Na ${Math.round(o.chance * 100)} %`), name);
      for (const e of [...o.effects, ...(o.bad?.effects ?? [])]) {
        if ('n' in e && e.n !== 999) assert.ok(hint.includes(String(Math.abs(e.n))), `${name}: ${e.k}`);
        if (e.k === 'unit') assert.ok(hint.includes(CARDS[e.key].name), name);
      }
      // Dokud pokračování nepřijde, výsledek neprozradí, které to bude.
      if (o.bad && sequels(o).length) assert.equal(o.after, o.bad.after, name);
    }
  }
});

test('každá volba každé události udělá přesně to, co slibuje, ať vyjde, nebo ne', () => {
  for (const key of EVENT_KEYS) {
    EVENTS[key].options.forEach((o, i) => {
      const seen = new Set<boolean>();
      for (let seed = 1; seed <= 25; seed++) {
        const name = `${key} ${i + 1}, hra ${seed}`;
        const g = at(key, seed);
        const before = copy(g);
        assert.equal(g.pickEvent(i), null, name);
        assert.ok(g.choice?.kind === 'event' && g.choice.result, name);
        const { returns } = g.save() as { returns: EventKey[] };
        const late = (list: Effect[]) => list.flatMap((e) => (e.k === 'later' ? [e.key] : []));
        // Který konec nastal, poznáme podle věty, u pokračování podle toho, které se chystá.
        const ok = !o.bad || (sequels(o).length ? returns[0] === late(o.effects)[0] : g.choice.result.startsWith(o.after));
        seen.add(ok);
        const effects = ok ? o.effects : o.bad!.effects;
        assert.deepEqual(returns, late(effects), name);
        check(name, before, g, effects, o.cost ?? 0);
        g.leaveEvent();
        const opens = effects.find((e) => e.k === 'shop' || e.k === 'improve')?.k;
        assert.equal((g.choice as Game['choice'])?.kind, opens, name);
      }
      assert.equal(seen.size, o.bad ? 2 : 1, `${key} ${i + 1}`);
    });
  }
});

test('radnice se opraví nejvýš na plno a událost ji nikdy nezboří', () => {
  const full = at('hvezda');
  full.hall = 95;
  full.pickEvent(1);
  assert.equal(full.hall, RULES.hallHp);
  for (let seed = 1; seed <= 20; seed++) {
    const g = at('chodba', seed);
    g.hall = 5;
    g.pickEvent(0);
    assert.ok(g.hall === 5 || g.hall === 1);
  }
});

test('pokračování opravdu přijde jako příští událost, i po uložení a načtení', () => {
  for (const key of EVENT_KEYS.filter(hasSequel)) {
    EVENTS[key].options.forEach((o, i) => {
      if (!sequels(o).length) return;
      for (const wave of [3, 6]) {
        const came = new Set<EventKey>();
        for (let seed = 1; seed <= 20; seed++) {
          let g = new Game(seed);
          if (wave === 6) eventAfter(g, 3);
          if (g.choice) {
            // První událost nesmí nechat pokračování, které by podstrčenou událost předběhlo.
            (g.choice as { key: EventKey }).key = 'ulovek';
            decide(g, 0);
          }
          g = rig(g, key);
          assert.equal(eventAfter(g, wave), key);
          assert.equal(g.nextEventWave, wave + 3);
          g.gold = 100;
          decide(g, i);
          const twin = copy(g);
          const back = eventAfter(twin, wave + 3);
          assert.equal(twin.cleared, wave + 3);
          assert.ok(sequels(o).includes(back), `${key} → ${back}`);
          assert.equal(eventAfter(g, wave + 3), back, 'stejně jako bez uložení');
          came.add(back);
        }
        assert.deepEqual([...came].sort(), [...sequels(o)].sort(), `${key} po ${wave}. vlně`);
      }
    });
  }
});

test('pokračování nepřijde samo od sebe a po poslední události už nic nezačíná', () => {
  for (let seed = 1; seed <= 60; seed++) {
    const g = new Game(seed);
    for (const wave of AFTER_WAVE.event) {
      const key = eventAfter(g, wave);
      assert.ok(DRAWN_EVENTS.includes(key), `${seed}: ${key}`);
      if (wave === AFTER_WAVE.event.at(-1)) assert.ok(!hasSequel(key), `${seed}: ${key}`);
      // Volba bez pokračování, ať je vidět jen losování.
      g.gold = 100;
      decide(g, EVENTS[key].options.findIndex((o) => !sequels(o).length));
    }
  }
});

test('časem přijde každá událost', () => {
  const seen = new Set<EventKey>();
  for (let seed = 1; seed <= 300; seed++) {
    const g = new Game(seed);
    for (let w = 1; w < WAVE_COUNT; w++) {
      const key = nextWave(g);
      if (!key) continue;
      seen.add(key);
      g.gold = 100;
      decide(g, seed % 2);
    }
  }
  assert.deepEqual(EVENT_KEYS.filter((k) => !seen.has(k)), []);
});

test('stejné číslo hry a stejné volby dají stejné události, ať hráč dobírá karty jakkoli', () => {
  const run = (seed: number, redraw: boolean) => {
    const g = new Game(seed);
    const out: unknown[] = [];
    for (let w = 1; w < WAVE_COUNT; w++) {
      if (redraw) { g.gold = 100; g.redraw(); }
      const key = nextWave(g);
      if (!key) continue;
      g.gold = 100;
      const i = EVENTS[key].options.findIndex((o) => sequels(o).length);
      out.push(key);
      decide(g, Math.max(0, i));
    }
    return out;
  };
  for (let seed = 1; seed <= 20; seed++) assert.deepEqual(run(seed, true), run(seed, false));
});

test('hra uložená před pokračováními jde načíst a neznámé pokračování se odmítne', () => {
  const g = at('rodina');
  const old = JSON.parse(JSON.stringify(g.save()));
  delete old.returns;
  old.omens = ['studna', 'kovarna', 'toulava']; // starší verze měla jen 9 událostí
  const twin = Game.load(old)!;
  assert.ok(twin);
  decide(twin, 1);
  assert.equal(eventAfter(twin, 6), 'toulava');
  decide(twin, 1);
  assert.ok(['toulavaPomoc', 'toulavaSlizy'].includes(eventAfter(twin, 9)));
  assert.equal(Game.load({ ...old, returns: ['neznama'] }), null);
});

test('automatický hráč vyřeší každou událost, i bez rybek', () => {
  for (const key of EVENT_KEYS) {
    for (const style of BOTS) {
      for (const gold of [0, 100]) {
        const g = at(key);
        g.gold = gold;
        const bot = new Bot(g, style);
        for (let i = 0; i < 10 && g.phase === 'choice'; i++) bot.step(STEP);
        assert.equal(g.phase, 'play', `${key}, ${style.name}, ${gold}`);
      }
    }
  }
});
