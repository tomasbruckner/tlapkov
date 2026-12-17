import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, autoplay } from '../src/sim/bot.ts';
import { ADVISOR_KEYS, BOSSES, BOSS_KEYS, RULES, UNLOCKS } from '../src/sim/data.ts';
import { WAVE_COUNT, variants } from '../src/sim/encounters.ts';
import { endlessBoss, endlessStage, waveMul } from '../src/sim/endless.ts';
import { DRAWN_EVENTS } from '../src/sim/events.ts';
import { FEATS } from '../src/sim/feats.ts';
import { Game } from '../src/sim/game.ts';
import { NEW_PROGRESS, addWaves, finishGame, waveStars } from '../src/sim/progress.ts';
import { describe } from '../src/ui/journal.ts';
import { firstPip, waveText } from '../src/ui/wave.ts';

const unlocked = UNLOCKS.map((u) => u.key);
const copy = (g: Game) => Game.load(JSON.parse(JSON.stringify(g.save())));

/** Hra těsně po porážce bosse. */
function beaten(seed = 1): Game {
  const g = new Game(seed, { level: 1, leader: 'micka', unlocked });
  g.wave = WAVE_COUNT;
  g.cleared = WAVE_COUNT - 1;
  g.step(0.05);
  assert.equal(g.phase, 'won');
  g.events.length = 0;
  return g;
}

/** Projde všechna okna mezi vlnami a vrátí jejich druhy. */
function choices(g: Game): string[] {
  const kinds: string[] = [];
  while (g.choice) {
    kinds.push(g.choice.kind);
    if (g.choice.kind === 'card') g.pickCard(null);
    else if (g.choice.kind === 'path') g.pickPath(0);
    else if (g.choice.kind === 'improve') g.improve(null);
    else if (g.choice.kind === 'shop') g.leaveShop();
    else if (g.choice.kind === 'advisor') g.pickAdvisor(0);
    else {
      g.pickEvent(1);
      g.leaveEvent();
    }
  }
  return kinds;
}

/** Zavolá vlnu a hned ji celou odrazí. */
function pass(g: Game): string[] {
  assert.equal(g.callWave(), null);
  g.enemies = [];
  g.step(0.05);
  return choices(g);
}

test('po výhře hra stojí, dokud si hráč nevybere, a pokračovat jde jen z výhry', () => {
  const g = beaten();
  const { time } = g;
  g.step(1);
  assert.deepEqual([g.phase, g.time, g.endless, g.won, g.canCallWave], ['won', time, false, true, false]);

  const fresh = new Game(1);
  fresh.goOn();
  assert.deepEqual([fresh.endless, fresh.won, fresh.phase], [false, false, 'play']);

  g.goOn();
  assert.deepEqual([g.phase, g.endless, g.won], ['choice', true, true]);
  // Odměny za bosse a cesta 11. vlny.
  assert.deepEqual(choices(g), ['card', 'advisor', 'path']);
  assert.equal(g.phase, 'play');
  assert.ok(g.canCallWave && g.nextWave);
  g.goOn(); // podruhé už nic neudělá
  assert.equal(g.phase, 'play');
});

test('odměny a bossové se po 10. vlně střídají pravidelně a nic nedojde', () => {
  const g = beaten(3);
  g.goOn();
  choices(g);
  const seen: string[][] = [];
  for (let w = WAVE_COUNT + 1; w <= 90; w++) {
    assert.equal(g.wave, w - 1);
    assert.equal(g.bossWave, WAVE_COUNT + 3 * Math.ceil((w - WAVE_COUNT) / 3));
    assert.ok(g.boss in BOSSES);
    const boss = g.bossesAt(w)[0] ?? null;
    const list = [...g.nextWave!.left, ...g.nextWave!.right].map(([k]) => k);
    assert.equal(list.find((k) => k in BOSSES) ?? null, boss, `${w}. vlna`);
    assert.equal(!!boss, w === g.bossWave);
    seen.push(pass(g));
  }
  assert.deepEqual(seen.slice(0, 3), [['card', 'shop', 'path'], ['card', 'improve', 'event'], ['card', 'advisor', 'path']]);
  // Rádkyně dojdou, události se začnou opakovat.
  assert.equal(new Set(g.advisors).size, ADVISOR_KEYS.length);
  assert.equal(g.advisors.length, ADVISOR_KEYS.length);
  assert.ok(seen.filter((s) => s.includes('event')).length > DRAWN_EVENTS.length);
});

test('bossové se vystřídají všichni a záleží jen na čísle hry', () => {
  for (let seed = 1; seed <= 20; seed++) {
    const three = [13, 16, 19].map((w) => endlessBoss(seed, w));
    assert.deepEqual([...three].sort(), [...BOSS_KEYS].sort());
    assert.equal(endlessBoss(seed, 22), three[0]);
    assert.deepEqual([11, 12, 14].map((w) => endlessBoss(seed, w)), [null, null, null]);
    for (let w = 11; w < 40; w++) assert.deepEqual(endlessStage(seed, w), endlessStage(seed, w));
  }
  assert.ok(new Set(Array.from({ length: 40 }, (_, i) => variants(endlessStage(i, 11))[0].name)).size >= 6, 'vlny se neopakují');
});

test('slizy po 10. vlně sílí čím dál rychleji, ale na bojišti jich není bez konce', () => {
  for (let w = 2; w <= WAVE_COUNT; w++) assert.equal(waveMul(w), 1 + RULES.waveGrowth * (w - 1));
  for (let w = WAVE_COUNT + 1; w <= 200; w++) assert.ok(waveMul(w) >= waveMul(w - 1) * RULES.endlessGrowth, String(w));
  for (let seed = 1; seed <= 30; seed++) {
    for (let w = 11; w <= 80; w++) {
      const [easy, hard] = variants(endlessStage(seed, w));
      for (const groups of [easy, hard ?? easy].flatMap((v) => [v.left, v.right])) {
        assert.ok(groups.every(([, n]) => Number.isInteger(n) && n > 0));
        assert.ok(groups.reduce((n, [, k]) => n + k, 0) <= 45, `${seed}/${w}`);
      }
    }
  }
});

test('automatický hráč končí výhrou, a když má hrát dál, nakonec prohraje', () => {
  let deepest = 0;
  for (const seed of [2, 5, 6]) {
    const setup = { level: 1, leader: 'micka' as const, unlocked };
    assert.deepEqual([autoplay(new Game(seed, setup), BOTS[3]).phase, autoplay(new Game(seed, setup), BOTS[3]).cleared], ['won', WAVE_COUNT]);
    const g = autoplay(new Game(seed, setup), BOTS[3], undefined, true);
    assert.deepEqual([g.phase, g.won, g.endless], ['lost', true, true]);
    assert.ok(g.wave > WAVE_COUNT);
    deepest = Math.max(deepest, g.cleared);
    const note = describe(g, []);
    assert.deepEqual([note.result, note.cleared], ['won', g.cleared]);
  }
  assert.ok(deepest > WAVE_COUNT + 1);
});

test('hru jde uložit před volbou i po ní a pokračuje stejně', () => {
  const g = beaten(7);
  const twin = copy(g)!;
  assert.ok(twin, 'hra po výhře jde načíst');
  assert.deepEqual([twin.phase, twin.endless], ['won', false]);
  for (const x of [g, twin]) {
    x.goOn();
    choices(x);
    for (let i = 0; i < 4; i++) pass(x);
  }
  assert.deepEqual(twin.save(), g.save());
  assert.equal(g.callWave(), null);
  const later = copy(g)!;
  assert.deepEqual(later.save(), g.save());
  for (const x of [g, later]) for (let i = 0; i < 400; i++) x.step(0.05);
  assert.deepEqual(later.save(), g.save());

  const bad = JSON.parse(JSON.stringify(g.save()));
  bad.route.length = WAVE_COUNT;
  assert.equal(Game.load(bad), null, 'bez příští vlny by hra spadla');
});

test('hvězdičky: po 10. vlně jen za každou druhou a pokaždé jednou', () => {
  assert.deepEqual([0, 1, 9, 10, 11, 12, 13, 14, 20].map(waveStars), [0, 1, 9, 10, 10, 11, 11, 12, 15]);
  let step = NEW_PROGRESS;
  for (let w = 1; w <= 17; w++) step = addWaves(step, w, w - 1);
  assert.equal(step.stars, waveStars(17));
  assert.equal(addWaves(addWaves(NEW_PROGRESS, 11), 14, 11).stars, waveStars(14), 'víc vln najednou');
});

test('výhra zůstane a rekord se zapisuje po každé vlně, ne až po prohře', () => {
  const won = finishGame(addWaves(NEW_PROGRESS, 10), { won: true, level: 1, cleared: 10, time: 600 });
  const p = addWaves(won, 13, 10);
  assert.deepEqual(p, { ...won, stars: won.stars + 1, bestWave: 13 });
  assert.equal(addWaves({ ...p, bestWave: 20 }, 14, 13).bestWave, 20);
  assert.equal(addWaves(NEW_PROGRESS, 4).bestWave, 0);
});

test('ukazatel vlny: poslední je jen v běžné hře, pruh se posouvá po deseti', () => {
  const text = (wave: number, endless?: boolean) => waveText({ wave, endless }).replaceAll(' ', ' ');
  assert.deepEqual([text(0), text(9), text(10), text(10, true), text(23, true)],
    ['Vlna 1 z 10', 'Vlna 10 z 10', 'Vlna 10 z 10', 'Vlna 11', 'Vlna 24']);
  assert.equal(firstPip({ cleared: 10, endless: false }), 1);
  assert.deepEqual([10, 19, 20, 35].map((cleared) => firstPip({ cleared, endless: true })), [11, 11, 21, 31]);
});

test('i po 10. vlně je vidět, kdy přijde další událost, takže chodí i ty s pokračováním', () => {
  const g = beaten();
  assert.equal(g.nextEventWave, undefined);
  g.goOn();
  choices(g);
  assert.equal(g.nextEventWave, 12);
  pass(g);
  pass(g);
  assert.equal(g.nextEventWave, 15);
});

test('úspěch za výhru rozhoduje chvíle výhry, ne co se stane v nekonečném režimu', () => {
  const g = beaten();
  assert.ok(!FEATS.hradba.met(g));
  g.goOn();
  g.fallenWalls = 1;
  assert.ok(!FEATS.hradba.met(g));
});
