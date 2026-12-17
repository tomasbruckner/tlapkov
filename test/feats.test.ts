import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { BOTS, Bot, STEP } from '../src/sim/bot.ts';
import { CARD_KEYS, DECORS, PRIZES, RULES } from '../src/sim/data.ts';
import type { CardKey, LeaderKey } from '../src/sim/data.ts';
import { WAVE_COUNT } from '../src/sim/encounters.ts';
import { FEATS, FEAT_KEYS, newFeats } from '../src/sim/feats.ts';
import type { FeatKey } from '../src/sim/feats.ts';
import { BASE_SETUP, Game } from '../src/sim/game.ts';
import { NEW_PROGRESS, addFeats, hasPrize, parseProgress, prizeLeft, townOf } from '../src/sim/progress.ts';

/** Vyhraná hra, která sama o sobě žádný úspěch nesplní. */
function plainWin(leader: LeaderKey = 'micka'): Game {
  const g = new Game(5, { ...BASE_SETUP, leader });
  g.cleared = g.wave = WAVE_COUNT;
  g.phase = 'won';
  g.time = 660;
  g.tricks = 4;
  g.stats.fled = 2;
  g.cardsPlayed = { vez: 1, lucistnice: 1, klubicko: 4 };
  give(g, ...Array<CardKey>(5).fill('brigada'));
  return g;
}
let id = 9000;
function give(g: Game, ...keys: CardKey[]): void {
  g.discard.push(...keys.map((key) => ({ id: id++, key, up: false })));
}
const met = (g: Game) => FEAT_KEYS.filter((k) => FEATS[k].met(g));
const reload = (g: Game) => Game.load(JSON.parse(JSON.stringify(g.save())))!;

/** Zahraje kartu doopravdy, bez ohledu na cenu a na to, co je v ruce. */
function playCard(g: Game, key: CardKey, target: Parameters<Game['play']>[1] = { side: 1 }): void {
  g.gold = 150;
  g.citizens = 99;
  g.hand = [{ id: id++, key, up: false }];
  assert.equal(g.play(g.hand[0].id, target), null, key);
}
/** Posouvá hru, dokud neplatí podmínka. */
function run(g: Game, until: (g: Game) => boolean): void {
  for (let i = 0; i < 400 / STEP && !until(g); i++) g.step(STEP);
  assert.ok(until(g));
}

test('je jich aspoň 15, obyčejná výhra ani nová hra žádný nesplní', () => {
  assert.ok(FEAT_KEYS.length >= 15);
  assert.deepEqual(met(plainWin()), []);
  assert.deepEqual(met(new Game(1)), []);
});

/** Co je potřeba k obyčejné výhře přidat, aby úspěch platil, a čím se těsně pokazí. */
const WINS: Partial<Record<FeatKey, { make: (g: Game) => void; spoil: (g: Game) => void; leader?: LeaderKey }>> = {
  pevnost: { make: (g) => give(g, 'vez', 'vez', 'najem', 'balista', 'trziste', 'palisada'), spoil: (g) => g.discard.pop() },
  smecka: { make: (g) => give(g, 'dvorek', 'ulicnice', 'ulicnice', 'partacka', 'partacka', 'osetrovna'), spoil: (g) => g.discard.pop() },
  kouzla: { make: (g) => give(g, 'sul', 'sul', 'klubicko', 'carodejka', 'cajovna', 'ohnostroj'), spoil: (g) => g.discard.pop() },
  poklad: { make: (g) => give(g, 'dane', 'kasicka', 'zoldnerka', 'mesec', 'mesec', 'sberna'), spoil: (g) => g.discard.pop() },
  bezvezi: { make: (g) => { g.cardsPlayed = { domek: 2, lucistnice: 1 }; }, spoil: (g) => { g.cardsPlayed!.balista = 1; } },
  bezbudov: {
    make: (g) => { g.cardsPlayed = { lucistnice: 1 }; },
    spoil: (g) => { g.cardsPlayed!.palisada = 1; },
  },
  beztriku: { make: (g) => { g.tricks = 0; }, spoil: (g) => { g.tricks = 1; } },
  bezstrelkyn: { make: (g) => { g.cardsPlayed = { vez: 1, drapalka: 5, lecitelka: 2 }; }, spoil: (g) => { g.cardsPlayed!.bomberka = 1; } },
  hradba: { make: (g) => { g.fallenWalls = 1; }, spoil: (g) => { g.fallenWalls = 0; } },
  nalehko: { make: (g) => { g.discard.length -= 3; }, spoil: (g) => give(g, 'brigada') },
  neutekla: { make: (g) => { g.stats.fled = 0; }, spoil: (g) => { g.stats.fled = 1; } },
  rychle: { make: (g) => { g.time = 480; }, spoil: (g) => { g.time = 481; } },
  tezsi: { make: (g) => takePaths(g, () => 1), spoil: (g) => takePaths(g, (wave) => (wave === 6 ? 0 : 1)) },
  liza: { make: () => undefined, spoil: (g) => { g.cleared = WAVE_COUNT - 1; }, leader: 'liza' },
  roza: { make: () => undefined, spoil: (g) => { g.cleared = WAVE_COUNT - 1; }, leader: 'roza' },
};

/** Vybere na každém rozcestí cestu. */
function takePaths(g: Game, pick: (wave: number) => number): void {
  const { phase } = g;
  for (const [wave, options] of (g.save() as any).forks) {
    g.choice = { kind: 'path', wave, options };
    g.pickPath(pick(wave));
  }
  g.phase = phase;
}

for (const [key, { make, spoil, leader }] of Object.entries(WINS)) {
  test(`za výhru: ${FEATS[key as FeatKey].name}`, () => {
    const g = plainWin(leader);
    // Bez budov je to i bez věží.
    const extra = key === 'bezbudov' ? ['bezvezi', 'bezbudov'] : [key];
    make(g);
    assert.deepEqual(met(g), extra);
    g.cleared = WAVE_COUNT - 1;
    assert.deepEqual(met(g), [], 'bez výhry neplatí');
    g.cleared = WAVE_COUNT;
    spoil(g);
    assert.ok(!met(g).includes(key as FeatKey));
  });
}

test('postavené budovy a palisády se do stylu počítají', () => {
  const g = new Game(5);
  for (const x of [-196, -122, 122, 196]) playCard(g, 'vez', { side: x < 0 ? 0 : 1, x });
  playCard(g, 'palisada', { side: 0 });
  playCard(g, 'palisada', { side: 1 });
  g.cleared = WAVE_COUNT;
  assert.ok(met(g).includes('pevnost'));
});

test('zahrané karty se počítají, i půjčené od Knihovnice', () => {
  const g = new Game(5);
  playCard(g, 'drapalka');
  playCard(g, 'drapalka');
  playCard(g, 'domek', { side: 1, x: 122 });
  g.hand = [{ id: id++, key: 'mnau', up: false, loan: true }];
  run(g, (x) => x.units.every((u) => u.atPost));
  assert.equal(g.play(g.hand[0].id, { side: 1 }), null);
  assert.deepEqual(g.cardsPlayed, { drapalka: 2, domek: 1, mnau: 1 });
  assert.equal(g.tricks, 1);
  assert.deepEqual(reload(g).cardsPlayed, g.cardsPlayed);
});

test('během hry: dvě vlny najednou', () => {
  const g = new Game(5);
  for (let i = 0; i < 8; i++) for (const side of [0, 1] as const) playCard(g, 'sermirka', { side });
  g.callWave();
  run(g, (x) => x.cleared === 1);
  while (g.choice) g.choice.kind === 'path' ? g.pickPath(0) : g.pickCard(null);
  assert.equal(g.topRush, 1);
  assert.ok(!met(g).includes('dvevlny'));
  g.callWave();
  g.callWave();
  run(g, (x) => x.cleared === 3);
  assert.equal(g.topRush, 2);
  assert.ok(met(g).includes('dvevlny'));
  assert.ok(met(reload(g)).includes('dvevlny'));
});

test('během hry: ušetřené rybky', () => {
  const g = new Game(5);
  g.gold = 199.9;
  assert.deepEqual(met(g), []);
  g.gold = 200;
  assert.deepEqual(met(g), ['zasoby']);
});

test('během hry: plné město', () => {
  const g = new Game(5);
  for (const side of [0, 1] as const) playCard(g, 'palisada', { side });
  const slots = g.openSlots();
  assert.equal(slots.length, RULES.slots + 4, 'místa na osm budov stačí dvě palisády');
  slots.forEach((x, i) => {
    assert.ok(!met(g).includes('mesto'), `${i} budov`);
    playCard(g, 'domek', { side: x < 0 ? 0 : 1, x });
  });
  assert.ok(met(g).includes('mesto'));
});

test('během hry: armáda', () => {
  const g = new Game(5);
  for (let i = 0; i < 29; i++) playCard(g, 'ulicnice');
  assert.ok(!met(g).includes('armada'));
  playCard(g, 'ulicnice');
  assert.ok(met(g).includes('armada'));
});

test('během hry: hodně triků v jedné vlně', () => {
  const g = new Game(5);
  for (let i = 0; i < 7; i++) playCard(g, 'santa');
  assert.ok(!met(g).includes('carovani'));
  playCard(g, 'santa');
  assert.ok(met(g).includes('carovani'));
  g.callWave();
  assert.ok(!met(g).includes('carovani'), 'další vlna počítá znovu');
});

test('pád hradby se zapíše a po načtení zůstane', () => {
  const g = new Game(5);
  g.callWave();
  run(g, (x) => x.fallenWalls === 1);
  assert.ok(g.walls.flat().some((w) => !w.up));
  assert.equal(reload(g).fallenWalls, 1);
});

/** Stejná hra, jak by ji uložila verze, která zahrané karty ani hradby nepočítala. */
function fromOld(g: Game): Game {
  const old = JSON.parse(JSON.stringify(g.save()));
  for (const k of ['cardsPlayed', 'fallenWalls', 'topRush']) delete old[k];
  return Game.load(old)!;
}

test('hra ze starší verze nedostane úspěch, který nemůže doložit', () => {
  const g = new Game(5);
  playCard(g, 'drapalka');
  const old = fromOld(g);
  assert.equal(old.cardsPlayed, null);
  // Ani po dalším uložení a zahrání karty se z neznáma nestane nula.
  playCard(old, 'drapalka');
  const again = reload(old);
  assert.equal(again.cardsPlayed, null);
  for (const x of [old, again]) {
    x.cleared = WAVE_COUNT;
    for (const k of ['bezvezi', 'bezbudov', 'bezstrelkyn', 'hradba', 'dvevlny'] as const) assert.ok(!met(x).includes(k), k);
  }
  // Co se stalo až po načtení, doložit jde.
  old.fallenWalls++;
  assert.ok(met(old).includes('hradba'));
});

test('uložené hry z minulých verzí se po dohrání nechlubí tím, co nevědí', () => {
  for (const file of readdirSync('test/saves')) {
    const samples = JSON.parse(readFileSync(`test/saves/${file}`, 'utf8')) as Record<string, any>;
    for (const [name, state] of Object.entries(samples)) {
      const g = Game.load(state)!;
      assert.equal(g.cardsPlayed === null, !('cardsPlayed' in state), `${file} ${name}`);
    }
  }
});

test('v celé odehrané hře sedí záznam s tím, co se stalo', () => {
  const g = new Game(8);
  const bot = new Bot(g, BOTS[3]);
  let falls = 0;
  while (g.phase === 'play' || g.phase === 'choice') {
    bot.step(STEP);
    g.step(STEP);
    falls += g.events.splice(0).filter((e) => e.k === 'wallFall').length;
  }
  assert.equal(g.fallenWalls, falls);
  assert.equal(Object.values(g.cardsPlayed!).reduce((a, b) => a + b, 0), g.stats.played);
});

test('každý úspěch se ohlásí jen jednou', () => {
  const g = new Game(5);
  g.gold = 500;
  assert.deepEqual(newFeats(g, []), ['zasoby']);
  assert.deepEqual(newFeats(g, ['zasoby']), []);
});

test('úspěchy se ukládají s postupem, neznámé a opakované se zahodí', () => {
  const p = addFeats(addFeats(NEW_PROGRESS, ['zasoby']), ['hradba', 'zasoby']);
  assert.deepEqual(p.feats, ['hradba', 'zasoby']);
  assert.deepEqual(parseProgress(JSON.stringify(p)), p);
  assert.deepEqual(parseProgress('{"feats":["zasoby","nic",5,"zasoby"]}').feats, ['zasoby']);
  for (const bad of ['{"feats":"zasoby"}', '{"feats":null}', '{"stars":5}']) assert.deepEqual(parseProgress(bad).feats, []);
});

test('výzdoba za úspěchy přibývá po jedné a za hvězdičky se získat nedá', () => {
  const kinds = new Set(PRIZES.map((z) => z.key));
  assert.ok(DECORS.every((d) => !(kinds as Set<string>).has(d.key)));
  const rich = { ...NEW_PROGRESS, stars: 1e5 };
  assert.deepEqual(townOf(rich).decors, DECORS.map((d) => d.key));
  let last = 0;
  for (const z of PRIZES.filter((x) => x.for === 'feats')) {
    assert.ok(z.need > last && z.need <= FEAT_KEYS.length, z.key);
    last = z.need;
    const almost = { ...NEW_PROGRESS, feats: FEAT_KEYS.slice(0, z.need - 1) };
    assert.deepEqual([hasPrize(almost, z), prizeLeft(almost, z)], [false, 1]);
    assert.ok(!townOf(almost).decors.includes(z.key));
    assert.ok(townOf({ ...NEW_PROGRESS, feats: FEAT_KEYS.slice(0, z.need) }).decors.includes(z.key));
  }
  assert.equal(townOf({ ...rich, feats: [...FEAT_KEYS] }).decors.length, DECORS.length + PRIZES.filter((z) => z.for === 'feats').length);
});

test('podmínky bez karet vycházejí ze skutečných karet', () => {
  // Kdyby přibyla nová karta, kterou podmínka nezná, test připomene, že se na ni má myslet.
  const breaks = (key: FeatKey) => CARD_KEYS.filter((card) => {
    const g = plainWin();
    g.cardsPlayed = { [card]: 1 };
    return !met(g).includes(key);
  });
  assert.deepEqual(breaks('bezvezi').sort(), ['balista', 'katapult', 'vez']);
  assert.deepEqual(breaks('bezstrelkyn').sort(), ['bomberka', 'carodejka', 'lucistnice']);
  assert.ok(breaks('bezbudov').includes('palisada') && breaks('bezbudov').includes('domek'));
});
