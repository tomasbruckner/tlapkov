import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BOTS, Bot, STEP, autoplay } from '../src/sim/bot.ts';
import { CHALLENGES, CHALLENGE_KEYS, challengeSetup } from '../src/sim/challenges.ts';
import type { ChallengeKey } from '../src/sim/challenges.ts';
import { CARDS, DECORS, PRIZES, isUnit } from '../src/sim/data.ts';
import { newFeats } from '../src/sim/feats.ts';
import { Game } from '../src/sim/game.ts';
import { NEW_PROGRESS, addChallenge, hasPrize, parseProgress, townOf } from '../src/sim/progress.ts';
import { describe, parseGames } from '../src/ui/journal.ts';

const begin = (key: ChallengeKey) => new Game(CHALLENGES[key].seed, challengeSetup(key));
const reload = (g: Game) => Game.load(JSON.parse(JSON.stringify(g.save())));
const kinds = (g: Game) => g.allCards().map((c) => c.key).sort();

/** Hraje, dokud neplatí podmínka. Bot začíná pokaždé znovu, aby si nic nepamatoval. */
function playUntil(g: Game, stop: (g: Game) => boolean): Game {
  const bot = new Bot(g, BOTS[3]);
  for (let i = 0; i < 1800 / STEP && !stop(g) && g.phase !== 'won' && g.phase !== 'lost'; i++) {
    bot.step(STEP);
    g.step(STEP);
    g.events.length = 0;
  }
  return g;
}

test('výzev je aspoň pět a každá má vlastní pravidlo', () => {
  assert.ok(CHALLENGE_KEYS.length >= 5);
  assert.equal(new Set(CHALLENGE_KEYS.map((k) => CHALLENGES[k].text)).size, CHALLENGE_KEYS.length);
});

for (const key of CHALLENGE_KEYS) {
  test(`výzva ${key} jde vyhrát, ale ne sama od sebe, a balíček se v ní nemění`, () => {
    const { waves, deck, leader } = CHALLENGES[key];
    let won: Game | undefined;
    for (const style of BOTS.filter((b) => b.pace !== Infinity)) {
      const g = autoplay(begin(key), style, (x) => {
        assert.notEqual(x.phase, 'choice');
        assert.ok(x.allCards().length <= deck.length);
      });
      if (g.phase === 'won') won ??= g;
    }
    assert.ok(won, 'žádný automatický hráč ji nevyhrál');
    assert.equal(won.cleared, waves.length);
    assert.ok(won.time < 8 * 60, 'má být krátká');
    assert.equal(won.setup.leader, leader);
    assert.deepEqual(won.advisors, []);
    assert.equal(autoplay(begin(key), BOTS[0]).phase, 'lost');
  });
}

test('výzva je pokaždé stejná: balíček, ruka i vlny', () => {
  for (const key of CHALLENGE_KEYS) {
    const g = begin(key);
    assert.deepEqual(begin(key).save(), g.save());
    assert.deepEqual(kinds(g), [...CHALLENGES[key].deck].sort());
    assert.equal(g.lastWave, CHALLENGES[key].waves.length);
  }
});

test('každé pravidlo platí', () => {
  assert.ok(CHALLENGES.triky.deck.every((k) => CARDS[k].type === 'trik'));
  assert.ok(!CHALLENGES.posadka.deck.some(isUnit));
  assert.equal(CHALLENGES.vlna.waves.length, 1);
  assert.deepEqual([begin('vlna').waveTimer, begin('vlna').mods.wavePeriod], [120, 120]); // dvě minuty z popisu

  const poor = begin('uspory');
  const { gold } = poor;
  for (let i = 0; i < 25 / STEP; i++) poor.step(STEP);
  assert.deepEqual([poor.tax, poor.gold], [0, gold]);
  poor.callWave();
  assert.ok(poor.gold > gold);
  assert.ok(!CHALLENGES.uspory.deck.some((k) => CARDS[k].type === 'eko'));

  // První zásah radnice je poslední.
  const glass = begin('sklo');
  assert.deepEqual([glass.hall, glass.walls[0][0].max], [1, 50]);
  autoplay(glass, BOTS[0]);
  assert.equal(glass.phase, 'lost');
  assert.equal(glass.ledger.waves.reduce((n, w) => n + w.hall[0] + w.hall[1], 0), 1);
});

test('ukazatel bosse ve výzvě ukazuje nejbližšího, a kde žádný není, nic', () => {
  const g = begin('bossove');
  assert.deepEqual([g.bossWave, g.bosses], [1, ['kral']]);
  g.wave = g.cleared = 1;
  assert.deepEqual([g.bossWave, g.bosses], [2, ['kralovna']]);
  g.wave = g.cleared = 2;
  assert.deepEqual([g.bossWave, g.bosses], [3, ['dvojce']]);
  assert.deepEqual([begin('vlna').bossWave, begin('vlna').bosses], [0, []]);
  const normal = new Game(3);
  assert.deepEqual([normal.lastWave, normal.bossWave, normal.bossesAt(4), normal.bosses.length], [10, 10, [], 1]);
});

test('rozehraná výzva jde uložit, načíst a dohrát přesně stejně', () => {
  for (const key of CHALLENGE_KEYS) {
    const g = playUntil(begin(key), (x) => x.enemies.length > 2 && x.time > 20);
    const twin = reload(g)!;
    assert.ok(twin, key);
    assert.deepEqual([twin.setup, twin.mods, twin.lastWave], [g.setup, g.mods, g.lastWave]);
    playUntil(g, () => false);
    playUntil(twin, () => false);
    assert.deepEqual([twin.phase, twin.time, twin.gold, twin.hall, twin.stats], [g.phase, g.time, g.gold, g.hall, g.stats], key);
  }
});

test('výzva, kterou hra nezná, se nenačte a obyčejná uložená hra výzvou není', () => {
  const state = JSON.parse(JSON.stringify(begin('sklo').save()));
  for (const challenge of ['zrusena', 'toString', null, 5]) assert.equal(Game.load({ ...state, setup: { ...state.setup, challenge } }), null);
  assert.equal(reload(new Game(3))!.setup.challenge, undefined);
  // Když vlny výzvy v další verzi přibudou nebo ubydou, rozehraná se dohraje s těmi, se kterými začala.
  const longer = Game.load({ ...state, route: [...state.route, state.route[0]] })!;
  assert.equal(longer.lastWave, CHALLENGES.sklo.waves.length + 1);
});

test('za výzvu je jen výzdoba: žádné hvězdičky, rekordy, stupně ani úspěchy', () => {
  const p = { ...NEW_PROGRESS, stars: 12, games: 2 };
  assert.deepEqual(addChallenge(p, 'sklo'), { ...p, challenges: ['sklo'] });
  assert.deepEqual(addChallenge(addChallenge(p, 'sklo'), 'sklo').challenges, ['sklo']);
  const g = begin('sklo');
  g.gold = 500;
  g.topRush = 3;
  g.cleared = g.wave = 10;
  assert.deepEqual(newFeats(g, []), []);
});

test('každá splněná výzva přidá jednu ozdobu a jinak se získat nedá', () => {
  const mine = PRIZES.filter((z) => z.for === 'challenges');
  assert.deepEqual(mine.map((z) => z.need), CHALLENGE_KEYS.map((_, i) => i + 1));
  let p = { ...NEW_PROGRESS, stars: 1e5 };
  assert.ok(!mine.some((z) => hasPrize(p, z)));
  CHALLENGE_KEYS.toReversed().forEach((key, i) => {
    p = addChallenge(p, key);
    assert.deepEqual(mine.filter((z) => hasPrize(p, z)), mine.slice(0, i + 1));
  });
  assert.equal(townOf(p).decors.length, DECORS.length + mine.length);
  assert.deepEqual(parseProgress(JSON.stringify(p)).challenges, [...CHALLENGE_KEYS]);
  for (const bad of ['{"challenges":"sklo"}', '{"challenges":null}', '{"challenges":["nic",5]}', '{"stars":5}']) {
    assert.deepEqual(parseProgress(bad).challenges, []);
  }
});

test('v deníku je poznat, o kterou výzvu šlo', () => {
  const played = JSON.parse(JSON.stringify([describe(begin('sklo'), []), describe(new Game(3), [])]));
  assert.deepEqual(parseGames(JSON.stringify(played)).map((g) => g.challenge), ['sklo', undefined]);
  assert.deepEqual(parseGames(JSON.stringify([{ ...played[0], challenge: 'zrusena' }])), []);
});

test('po výzvě nejde bránit dál, skončí poslední vlnou', () => {
  const g = begin('vlna');
  g.cleared = g.wave = g.lastWave;
  g.phase = 'won';
  g.goOn();
  assert.deepEqual([g.phase, g.endless, g.moreWaves], ['won', false, false]);
});
