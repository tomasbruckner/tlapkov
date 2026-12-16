import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/sim/bot.ts';
import { ENEMIES, RULES } from '../src/sim/data.ts';
import { REWARD_GOLD, STAGES, WAVE_COUNT, variants } from '../src/sim/encounters.ts';
import type { RewardKey, WaveDef } from '../src/sim/encounters.ts';
import { EVENTS, EVENT_KEYS } from '../src/sim/events.ts';
import type { EventKey } from '../src/sim/events.ts';
import { Game } from '../src/sim/game.ts';
import type { Choice } from '../src/sim/game.ts';

/** Pošle vlnu a hned ji nechá porazit. */
function beat(g: Game): void {
  assert.equal(g.callWave(), null);
  g.enemies = [];
  g.step(STEP);
}

/** Odklikne volby až po první daného druhu. Vrací druhy, které přeskočila. */
function skipTo(g: Game, kind?: Choice['kind']): string[] {
  const seen: string[] = [];
  while (g.choice && g.choice.kind !== kind) {
    const c = g.choice;
    seen.push(c.kind);
    if (c.kind === 'card') g.pickCard(null);
    else if (c.kind === 'improve') g.improve(null);
    else if (c.kind === 'advisor') g.pickAdvisor(0);
    else if (c.kind === 'shop') g.leaveShop();
    else if (c.kind === 'path') g.pickPath(0);
    else { g.pickEvent(1); g.leaveEvent(); }
  }
  return seen;
}

const count = (w: WaveDef) => [...w.left, ...w.right].reduce((n, [, c]) => n + c, 0);

/** Hra zastavená na dané události, s dostatkem rybek. */
function at(key: EventKey, seed = 1): Game {
  const g = new Game(seed);
  g.gold = 100;
  g.phase = 'choice';
  g.choice = { kind: 'event', wave: 3, key, result: null };
  return g;
}

test('po vlnách se střídá rozcestí a událost, před bossy se nevybírá', () => {
  const g = new Game(5);
  const extra: string[] = [];
  for (let w = 1; w < WAVE_COUNT; w++) {
    beat(g);
    const kinds = skipTo(g).filter((k) => k === 'path' || k === 'event');
    extra.push(kinds.join('+'));
  }
  assert.deepEqual(extra, ['path', 'path', 'event', 'path', 'path', 'event', 'path', 'path', 'event']);
  assert.ok('boss' in STAGES[3] && 'boss' in STAGES[6] && 'boss' in STAGES[9]);
});

test('vybraná cesta je opravdu ta, která přijde, a ohlášení jí odpovídá', () => {
  for (const pick of [0, 1]) {
    const g = new Game(8);
    beat(g);
    skipTo(g, 'path');
    assert.ok(g.choice?.kind === 'path' && g.choice.wave === 2);
    const [easy, hard] = g.choice.options;
    assert.equal(easy.reward, null);
    assert.ok(hard.reward);
    const want = g.choice.options[pick].wave;
    g.pickPath(pick);
    assert.equal(g.phase, 'play');
    assert.equal(g.nextWave, want);
    g.callWave();
    assert.equal(g.enemies.length, count(want));
    for (const side of [0, 1] as const) {
      const n = (side ? want.right : want.left).reduce((a, [, c]) => a + c, 0);
      assert.equal(g.enemies.filter((e) => e.side === side).length, n);
    }
  }
});

test('kdo zavolá vlnu dřív, než odrazí předchozí, dostane klidnější cestu', () => {
  const g = new Game(8);
  const easy = g.nextWave && (g.callWave(), g.nextWave);
  g.callWave();
  assert.equal(g.enemies.length, 3 + count(easy!));
  g.enemies = [];
  g.step(STEP);
  skipTo(g, 'path');
  assert.ok(g.choice?.kind === 'path' && g.choice.wave === 3);
});

test('těžší cesta dá slíbenou odměnu navíc', () => {
  const seen = new Set<RewardKey>();
  for (let seed = 1; seed < 60 && seen.size < 3; seed++) {
    const g = new Game(seed);
    beat(g);
    skipTo(g, 'path');
    if (g.choice?.kind !== 'path') throw new Error('chybí rozcestí');
    const reward = g.choice.options[1].reward!;
    if (seen.has(reward)) continue;
    seen.add(reward);
    g.pickPath(1);
    g.callWave();
    const before = g.gold;
    g.enemies = [];
    g.step(STEP);
    const offer = g.choice as Choice | null;
    assert.ok(offer?.kind === 'card');
    assert.equal(offer.up, reward === 'upcard');
    assert.equal(g.gold - before, reward === 'gold' ? REWARD_GOLD : 0);
    if (reward === 'upcard') {
      const key = offer.options[0];
      g.pickCard(0);
      assert.ok(g.discard.some((c) => c.key === key && c.up));
    }
    assert.equal(skipTo(g).includes('improve'), reward === 'improve');
  }
  assert.equal(seen.size, 3);
});

test('stejné číslo hry má stejné cesty bez ohledu na dobírání karet, různá čísla různé', () => {
  const forks = (seed: number, redraw = false) => {
    const g = new Game(seed);
    if (redraw) g.redraw(); // jiné dobírání karet osud nezmění
    const out: string[] = [];
    for (let w = 1; w < WAVE_COUNT; w++) {
      beat(g);
      while (g.choice) {
        skipTo(g, 'path');
        if (g.choice?.kind !== 'path') break;
        out.push(JSON.stringify(g.choice.options));
        g.pickPath(0);
      }
    }
    return out.join();
  };
  assert.equal(forks(3), forks(3, true));
  assert.equal(new Set([1, 2, 3, 4, 5, 6, 7, 8].map((s) => forks(s))).size, 8);
});

test('události se v jedné hře neopakují', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const g = new Game(seed);
    const keys: string[] = [];
    for (let w = 1; w < WAVE_COUNT; w++) {
      beat(g);
      skipTo(g, 'event');
      if (g.choice?.kind === 'event') keys.push(g.choice.key);
      skipTo(g);
    }
    assert.equal(new Set(keys).size, 3);
  }
});

test('každá událost má vždy aspoň jednu volbu zdarma a jde dohrát oběma cestami', () => {
  for (const key of EVENT_KEYS) {
    assert.ok(EVENTS[key].options.some((o) => !o.cost), key);
    for (const i of [0, 1]) {
      const g = at(key);
      assert.equal(g.pickEvent(i), null);
      assert.ok(g.choice?.kind === 'event' && g.choice.result);
      assert.notEqual(g.pickEvent(i), null); // podruhé už ne
      g.leaveEvent();
      skipTo(g);
      assert.equal(g.phase, 'play');
    }
  }
});

test('bez rybek placená volba neprojde a nic nestojí', () => {
  const g = at('kovarna');
  g.gold = 5;
  assert.equal(g.pickEvent(0), 'Málo rybek');
  assert.equal(g.gold, 5);
  g.leaveEvent(); // bez rozhodnutí se odejít nedá
  assert.equal(g.choice?.kind, 'event');
});

test('účinky událostí odpovídají popisu', () => {
  let g = at('rodina');
  g.pickEvent(0);
  assert.deepEqual([g.gold, g.citizens], [70, RULES.startCitizens + 2]);

  g = at('ulovek');
  g.pickEvent(1);
  assert.ok(g.discard.some((c) => c.key === 'sul' && c.up));

  g = at('zednice');
  g.walls[0][0].hp = 10;
  g.pickEvent(0);
  assert.deepEqual([g.walls[0][0].hp, g.walls[0][0].max], [125, 125]);

  g = at('veteranka');
  g.pickEvent(0);
  const up = g.allCards().filter((c) => c.up);
  assert.ok(up.length === 1 && ['drapalka', 'lucistnice'].includes(up[0].key));
  assert.ok(g.choice?.kind === 'event' && g.choice.result?.includes('Vylepšená karta: '));

  g = at('kovarna');
  g.pickEvent(0);
  g.leaveEvent();
  assert.equal(g.choice?.kind, 'improve');
});

test('studna přidá slizy do příští vlny, i když tam žádné zelené nejsou', () => {
  const g = at('studna');
  g.wave = g.cleared = 9; // příště boss: na jedné straně jen skokani
  const before = [g.nextWave!.left, g.nextWave!.right];
  g.pickEvent(0);
  const n = (list: WaveDef['left']) => list.find(([k]) => k === 'zeleny')?.[1];
  assert.deepEqual([n(g.nextWave!.left), n(g.nextWave!.right)], before.map((l) => (n(l) ?? 0) + 1));
  // Sdílená data vln zůstala beze změny.
  const [king] = variants(STAGES[9]);
  assert.deepEqual([n(king.left), n(king.right)], [undefined, 6]);
});

test('risk může vyjít i nevyjít a poškození hradbu nezboří', () => {
  let good = 0;
  for (let seed = 1; seed <= 200; seed++) {
    const g = at('truhla', seed);
    g.walls[0][0].hp = 10;
    g.pickEvent(0);
    if (g.gold === 135) good++;
    else assert.deepEqual([g.gold, g.walls[0][0].hp, g.walls[1][0].hp], [100, 1, 75]);
  }
  assert.ok(good > 95 && good < 145, String(good));

  const joined = Array.from({ length: 40 }, (_, i) => {
    const g = at('toulava', i + 1);
    g.pickEvent(0);
    assert.equal(g.gold, 90);
    assert.equal(g.citizens, RULES.startCitizens + g.units.length);
    return g.units.length;
  });
  assert.ok(joined.includes(1) && joined.includes(0));
});

test('v datech vln jsou jen známé slizy a těžší cesta je vždy větší', () => {
  for (const s of STAGES) {
    for (const w of variants(s)) {
      assert.ok(count(w) > 0 && w.name);
      for (const [k, n] of [...w.left, ...w.right]) assert.ok(ENEMIES[k] && n > 0);
    }
    if (!('hard' in s)) continue;
    const hp = (w: WaveDef) => [...w.left, ...w.right].reduce((n, [k, c]) => n + (ENEMIES[k].hp * (k === 'delivy' ? 1.5 : 1) + ENEMIES.maly.hp * (ENEMIES[k].riders ?? 0)) * c, 0);
    const mean = (l: WaveDef[]) => l.reduce((n, w) => n + hp(w), 0) / l.length;
    assert.ok(mean(s.hard) > mean(s.easy) * 1.2);
  }
});
