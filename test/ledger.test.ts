import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { BOTS, Bot, STEP, autoplay } from '../src/sim/bot.ts';
import { RULES, UNITS } from '../src/sim/data.ts';
import type { CardKey, EnemyKey, Side } from '../src/sim/data.ts';
import { BASE_SETUP, Game } from '../src/sim/game.ts';
import type { Card, Enemy, Target } from '../src/sim/game.ts';
import { addLoss, newLedger, parseLedger, ranking, share, waveOfMul, worst } from '../src/sim/ledger.ts';
import type { Ledger } from '../src/sim/ledger.ts';
import { describe, parseGames } from '../src/ui/journal.ts';
import type { Played } from '../src/ui/journal.ts';
import { deckList, gap, verdict } from '../src/ui/summary.ts';

let id = 50_000;

function play(g: Game, key: CardKey, target?: Target, up = false): void {
  const c: Card = { id: id++, key, up };
  g.hand.push(c);
  assert.equal(g.play(c.id, target), null, key);
}

function slime(g: Game, side: Side, d: number, more: Partial<Enemy> = {}, key: EnemyKey = 'zeleny'): Enemy {
  const e: Enemy = {
    id: id++, key, side, d, pd: d, hp: 1000, max: 1000, atk: 0, mul: 1,
    cd: 0, spawnCd: 1e9, atkAt: -9, hurtAt: -9, jumped: false, riders: 0, turn: null, ...more,
  };
  g.enemies.push(e);
  return e;
}

function calm(setup = BASE_SETUP): Game {
  const g = new Game(1, setup);
  g.gold = 1000;
  g.citizens = 50;
  g.waveTimer = g.taxTimer = 1e9;
  g.hand = [];
  return g;
}

const run = (g: Game, seconds: number) => { for (let i = 0; i < Math.round(seconds / STEP); i++) g.step(STEP); };
const finish = (g: Game): Game => {
  const bot = new Bot(g, BOTS[3]);
  for (let i = 0; i < 3600 / STEP && g.phase !== 'won' && g.phase !== 'lost'; i++) {
    bot.step(STEP);
    g.step(STEP);
    g.events.length = 0;
  }
  return g;
};
const near = (a: number | undefined, b: number, text = '') => assert.ok(Math.abs((a ?? 0) - b) < 1e-6, `${text} ${a} ≠ ${b}`);
const total = (l: Ledger) => Object.values(l.damage).reduce((a, b) => a + b, 0);
const lost = (g: Game) => g.enemies.reduce((n, e) => n + e.max - e.hp, 0);

test('zranění trikem patří triku a přebytečná síla rány se nepočítá', () => {
  const g = calm();
  slime(g, 0, 600);
  slime(g, 0, 600, { hp: 5, max: 5 });
  slime(g, 1, 600);
  play(g, 'sul', { side: 0 });
  assert.deepEqual(g.ledger.damage, { sul: 15 + 5 });
  play(g, 'klubicko', { side: 1 });
  play(g, 'mesec', { side: 1 });
  assert.deepEqual(g.ledger.damage, { sul: 20, klubicko: 8, mesec: 40 });
});

test('Čarodějka má zásluhu na tom, co přidala k triku, a Salva na výstřelech věží', () => {
  const g = calm();
  play(g, 'carodejka', { side: 0 });
  run(g, 10);
  slime(g, 0, 900);
  play(g, 'sul', { side: 0 });
  assert.deepEqual(g.ledger.damage, { sul: 15, carodejka: UNITS.carodejka.spell });

  const t = calm();
  play(t, 'vez', { side: 0 });
  slime(t, 0, 300);
  play(t, 'salva');
  assert.deepEqual(t.ledger.damage, { salva: 5 * 4 });
  run(t, 0.2);
  assert.deepEqual({ ...t.ledger.damage }, { salva: 20, vez: 4 });
});

test('přidaná síla patří Tréninkovému dvorku, zrychlení Trubačce a zamňoukání', () => {
  const g = calm();
  play(g, 'dvorek', { side: 0 });
  play(g, 'drapalka', { side: 0 });
  run(g, 10);
  slime(g, 0, g.walls[0][0].d + 28, { hp: 1e5, max: 1e5 });
  run(g, 10);
  const { drapalka, dvorek } = g.ledger.damage;
  near(dvorek! / drapalka!, 1 / UNITS.drapalka.atk, 'dvorek');
  near(total(g.ledger), lost(g), 'bez zrychlení');

  play(g, 'trubacka', { side: 0 });
  play(g, 'mnau', { side: 0 });
  run(g, 6);
  assert.ok(g.ledger.damage.mnau! > 0);
  near(total(g.ledger), lost(g), 'dohromady je to přesně to, co slizu ubylo');
  run(g, 10);
  assert.ok(g.ledger.damage.trubacka! > 0);
  const before = g.ledger.damage.mnau;
  run(g, 10);
  assert.equal(g.ledger.damage.mnau, before, 'po skončení už zamňoukání nic nedává');
  near(total(g.ledger), lost(g));
});

test('útoky navíc díky Poplachu patří vůdkyni, ne triku', () => {
  const g = calm({ ...BASE_SETUP, leader: 'liza' });
  play(g, 'drapalka', { side: 0 });
  run(g, 10);
  slime(g, 0, g.walls[0][0].d + 28, { hp: 1e5, max: 1e5 });
  g.leaderTimer = 0;
  assert.equal(g.useLeader(), null);
  run(g, 5);
  near(g.ledger.damage.liza, g.ledger.damage.drapalka!);
  assert.equal(g.ledger.damage.mnau, undefined);
  assert.deepEqual(ranking(g.ledger).leader.map((x) => x.key), ['liza']);
});

test('podíly na ráně dají vždycky dohromady jednu', () => {
  for (const bonus of [0, 0.25]) for (const meow of [1, 2]) for (const haste of [1, 1.4, 2.2]) {
    const c = share('drapalka', bonus, meow, 'mnau', haste);
    near(Object.values(c).reduce((a, b) => a + b, 0), 1);
    near((c.drapalka ?? 0) + (c.dvorek ?? 0), 1 / (meow * haste));
  }
});

test('Roztleskávačka má zásluhu na síle, kterou přidá ostatním', () => {
  near(share('drapalka', 0.1, 1, 'mnau', 1, 0.3).partacka!, 0.3);
  const both = share('partacka', 0, 2, 'mnau', 1.4, 0.3);
  near(Object.values(both).reduce((a, b) => a + b, 0), 1);
  near(both.partacka!, 1 / 2.8);
});

test('ztráta patří vlně, se kterou sliz přišel, i když už běží další', () => {
  const g = calm();
  g.wave = 5;
  slime(g, 1, g.walls[1][0].d + 60, { atk: 30, wave: 3 });
  run(g, 20);
  const { walls, hall, at } = g.ledger.waves[2];
  assert.deepEqual([walls, hall[0], hall[1] > 0, at[0], at[1] > 0], [[0, RULES.wallHp], 0, true, 0, true]);
  assert.equal(g.ledger.waves.length, 3);
  near(hall[1], RULES.hallHp - g.hall);
});

test('malé slizy z rozpadlého patří ke stejné vlně', () => {
  const g = calm();
  g.wave = 6;
  slime(g, 0, 600, { hp: 1, wave: 4 }, 'delivy');
  play(g, 'sul', { side: 0 });
  assert.deepEqual(g.enemies.map((e) => [e.key, e.wave]), [['maly', 4], ['maly', 4]]);
});

test('v celých hrách sedí ztráty radnice a po prohře je jasná vlna i strana', () => {
  let lostGames = 0;
  for (let seed = 1; seed <= 12; seed++) {
    const g = autoplay(new Game(seed, { ...BASE_SETUP, level: 5 }), BOTS[seed % BOTS.length]);
    near(g.ledger.waves.reduce((n, w) => n + w.hall[0] + w.hall[1], 0), RULES.hallHp - g.hall, `hra ${seed}`);
    if (g.phase !== 'lost') continue;
    lostGames++;
    const b = worst(g.ledger)!;
    assert.ok(b.hall > 0 && b.at > 0 && b.at <= g.time && b.wave <= g.wave);
    assert.match(verdict(describe(g, [])), /^\d+\. vlna (zleva|zprava) prorazila v\s\d+:\d\d k\s/);
  }
  assert.ok(lostGames > 2, `proher ${lostGames}`);
});

test('věta o prohře: hlavní viník a kdo dal poslední ránu', () => {
  const l = newLedger();
  addLoss(l, 'walls', { wave: 2, side: 1 }, 300, 50);
  addLoss(l, 'hall', { wave: 4, side: 0 }, 70, 130);
  addLoss(l, 'hall', { wave: 6, side: 1 }, 30, 250);
  const said = (result: Played['result'], ledger = l) => verdict({ result, ledger }).replaceAll(' ', ' ');
  assert.equal(said('lost'), '4. vlna zleva prorazila v 2:10 k radnici a vzala jí 70 životů. Poslední ránu jí dala 6. vlna zprava.');
  assert.equal(said('won'), 'Nejvíc ublížila 4. vlna zleva: radnice přišla o 70 životů.');
  assert.equal(said('won', newLedger()), 'Slizy nevzaly městu ani jeden život.');
});

test('rozehraná hra si účet pamatuje a pokračuje v něm stejně', () => {
  const g = new Game(8);
  const bot = new Bot(g, BOTS[3]);
  while (g.wave < 4 || g.phase !== 'play' || g.enemies.length < 3) { bot.step(STEP); g.step(STEP); }
  const twin = Game.load(JSON.parse(JSON.stringify(g.save())))!;
  assert.deepEqual(twin.ledger, g.ledger);
  assert.ok(total(g.ledger) > 0);
  assert.deepEqual(finish(twin).ledger, finish(g).ledger);
});

test('z poškozeného účtu se hra nerozbije, jen začne počítat znovu', () => {
  const g = autoplay(new Game(3), BOTS[0]);
  const state = JSON.parse(JSON.stringify({ ...new Game(3).save(), hall: 40, time: 99 }));
  for (const bad of [{}, { ...state.ledger, waves: [{}] }, { ...state.ledger, damage: { sul: 'x' } }, { ...state.ledger, last: 5 }]) {
    assert.equal(parseLedger(bad), null);
    const twin = Game.load({ ...state, ledger: bad })!;
    assert.deepEqual(twin.ledger.since, { time: 99, cleared: 0, hall: 60 });
    const record = { ...describe(g, []), ledger: bad as unknown as Ledger };
    assert.deepEqual(parseGames(JSON.stringify([record])), [{ ...record, ledger: null }]);
  }
});

test('vlna slizu ze staré hry se pozná podle jeho síly', () => {
  for (let w = 1; w <= 10; w++) assert.equal(waveOfMul(1 + RULES.waveGrowth * (w - 1), 10), w);
  assert.equal(waveOfMul(99, 7), 7);
});

// Verze, které účet ještě neměly. Novější ukázky už ho mají celý.
for (const file of readdirSync('test/saves')) {
  test(`hra z verze ${file.replace('.json', '')} skončí poctivým souhrnem`, () => {
    for (const [name, state] of Object.entries(JSON.parse(readFileSync(`test/saves/${file}`, 'utf8'))) as [string, any][]) {
      if (state.ledger) continue;
      const g = Game.load(state)!;
      assert.deepEqual(g.ledger, { ...newLedger(), since: { time: state.time, cleared: state.cleared, hall: RULES.hallHp - state.hall } }, name);
      for (const e of g.enemies) assert.ok(e.wave! > g.cleared && e.wave! <= g.wave, `${name}: sliz z vlny ${e.wave}`);
      finish(g);
      const p = parseGames(JSON.stringify([describe(g, [])]))[0];
      near(g.ledger.since.hall + g.ledger.waves.reduce((n, w) => n + w.hall[0] + w.hall[1], 0), RULES.hallHp - g.hall, name);
      assert.match(gap(p), /^Hra začala ve\sstarší verzi/, name);
      assert.doesNotMatch(verdict(p) + gap(p), /NaN|undefined|null/, name);
      if (g.phase === 'lost') assert.match(verdict(p), /prorazila/, name);
    }
  });
}

test('záznam bez účtu se načte a řekne, že v něm údaje nejsou', () => {
  const { ledger, ...old } = describe(autoplay(new Game(3), BOTS[0]), []);
  assert.ok(ledger);
  const [p] = parseGames(JSON.stringify([old]));
  assert.deepEqual(p, old);
  assert.equal(verdict(p), '');
  assert.match(gap(p), /starší verze/);
});

test('konečný balíček sečte stejné karty a vylepšené ukáže zvlášť', () => {
  assert.deepEqual(deckList(['sul', 'brigada', 'sul+', 'brigada', 'zrusena']), [
    { key: 'brigada', up: false, n: 2 }, { key: 'sul', up: false, n: 1 }, { key: 'sul', up: true, n: 1 },
  ]);
  assert.deepEqual(deckList(['drapalka*', 'drapalka+']), [{ key: 'drapalka', up: true, n: 1 }, { key: 'drapalka', up: true, alt: true, n: 1 }]);
  assert.deepEqual(deckList(undefined), []);
});
