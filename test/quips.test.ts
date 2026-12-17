import assert from 'node:assert/strict';
import { test } from 'node:test';
import { trIn } from '../src/i18n.ts';
import { EN } from '../src/i18n/en.ts';
import { BOTS, Bot, STEP } from '../src/sim/bot.ts';
import { BOSSES, GEO, LEADER_KEYS, UNITS } from '../src/sim/data.ts';
import type { UnitKey } from '../src/sim/data.ts';
import { Game } from '../src/sim/game.ts';
import type { GameEvent } from '../src/sim/game.ts';
import { Chatter, GAP, LEADER_QUIPS, REST, UNIT_QUIPS, readTime } from '../src/ui/quips.ts';
import { Talk, boxLeft, wrap } from '../src/ui/talk.ts';

const people = [
  ...(Object.keys(UNITS) as UnitKey[]).map((k) => [k, UNIT_QUIPS[k]] as const),
  ...LEADER_KEYS.map((k) => [k, LEADER_QUIPS[k]] as const),
];
const lines = people.flatMap(([, q]) => Object.values(q).flat());
const en = (s: string) => trIn('en', s);

test('každá obránkyně i vůdkyně má na každou chvíli aspoň dvě věty, dohromady nejmíň tři, česky i anglicky', () => {
  for (const [key, q] of people) {
    for (const [moment, all] of Object.entries(q)) assert.ok(all.length >= 2, `${key}: ${moment}`);
    const all = Object.values(q).flat();
    assert.ok(new Set(all).size >= 3 && new Set(all.map(en)).size >= 3, key);
  }
  for (const s of lines) assert.ok(s.replaceAll(' ', ' ') in EN.text, s);
});

test('žádnou větu neříkají dvě různé postavy a každá se vejde do bubliny', () => {
  assert.equal(new Set(lines).size, lines.length);
  assert.equal(new Set(lines.map(en)).size, lines.length);
  for (const s of [...lines, ...lines.map(en)]) assert.ok(s.length <= 52, `${s.length}: ${s}`);
});

test('mezi hláškami je ticho a stejná věta se nevrátí hned', () => {
  const chat = new Chatter(() => 0);
  const two = ['a', 'b'];
  assert.equal(chat.pick(two, 'arrive'), 'a');
  assert.equal(chat.pick(two, 'arrive'), null);
  chat.step(readTime('a') + GAP.flee + 0.01);
  assert.equal(chat.pick(two, 'arrive'), null, 'příchod počká déle než útěk');
  assert.equal(chat.pick(two, 'flee'), 'b');
  chat.step(60);
  assert.equal(chat.pick(two, 'arrive'), null, 'obě zazněly nedávno');
  chat.step(REST);
  assert.equal(chat.pick(two, 'arrive'), 'a');
});

/** Jedna hra automatického hráče. Na obrazovce běží zrychleně, hlášky dostávají skutečný čas. */
function play(seed: number, speed: number, talk: Talk | null) {
  const game = new Game(seed, { level: 1, leader: 'micka', unlocked: [] });
  const bot = new Bot(game, BOTS[3]);
  const said: { text: string; at: number; end: number; boss: boolean }[] = [];
  let now: string | null = null;
  let real = 0;
  while (game.phase !== 'won' && game.phase !== 'lost' && game.time < 1500) {
    bot.step(STEP);
    game.step(STEP);
    const events: GameEvent[] = game.events.splice(0);
    if (!talk) continue;
    talk.consume(events);
    if (game.phase !== 'play') continue;
    real += STEP / speed;
    talk.step(game, STEP / speed, false);
    const text = talk.now?.text ?? null;
    if (text && text !== now) said.push({ text, at: real, end: real, boss: game.enemies.some((e) => e.key in BOSSES) });
    if (text) said.at(-1)!.end = real;
    now = text;
  }
  return { save: JSON.stringify(game.save()), said };
}

test('hlášky nemění hru: stejné číslo dá s nimi i bez nich totéž', () => {
  for (const seed of [3, 11]) assert.equal(play(seed, 1, new Talk()).save, play(seed, 1, null).save);
});

test('při každé rychlosti jdou hlášky přečíst, neskáčou si do řeči a u bosse je ticho', () => {
  for (const speed of [0.5, 1, 3]) {
    const { said } = play(5, speed, new Talk());
    assert.ok(said.length >= 5, `${speed}×: jen ${said.length}`);
    said.forEach((s, i) => {
      assert.ok(!s.boss, s.text);
      if (i) assert.ok(s.at - said[i - 1].end >= 0.9, `${speed}×: ${s.text}`);
      const before = said.slice(0, i).findLast((o) => o.text === s.text);
      if (before) assert.ok(s.at - before.at >= REST, `${speed}×: znovu ${s.text}`);
    });
    const whole = said.filter((s) => s.end - s.at > readTime(s.text) - 0.3).length;
    assert.ok(whole >= said.length * 0.7, `${speed}×: celé jen ${whole} z ${said.length}`);
  }
});

const field = () => {
  const game = new Game(1, { level: 1, leader: 'liza', unlocked: [] });
  const add = (key: UnitKey) => {
    const card = { id: 900 + game.units.length, key, up: false };
    game.hand.push(card as (typeof game.hand)[number]);
    game.gold = 99;
    assert.equal(game.play(card.id, { side: 1 }), null);
    for (let i = 0; i < 60 && !game.units.at(-1)!.atPost; i++) game.step(STEP);
    return game.units.at(-1)!;
  };
  return { game, add };
};

test('ozve se, když dorazí k hradbě, jen jednou a ne po načtení hry', () => {
  const { game, add } = field();
  const talk = new Talk(() => 0);
  talk.step(game, 0.1, false);
  const u = add('lucistnice');
  talk.step(game, 0.1, false);
  assert.equal(talk.now?.text, UNIT_QUIPS.lucistnice.arrive[0]);
  assert.equal(talk.now?.unit, u.id);
  u.atPost = false;
  talk.step(game, 60, false);
  u.atPost = true;
  talk.step(game, 60, false);
  assert.equal(talk.now, null, 'po přesunu se znovu nehlásí');

  const loaded = new Talk(() => 0);
  loaded.step(game, 0.1, false);
  assert.equal(loaded.now, null);
});

test('útěk, odražená vlna a schopnost vůdkyně mají svou větu', () => {
  const { game, add } = field();
  add('drapalka');
  const talk = new Talk(() => 0.99);
  talk.step(game, 0.1, false);
  talk.consume([{ k: 'flee', x: GEO.walls[0], key: 'kopinice', alt: true }]);
  talk.step(game, 0.1, false);
  assert.ok(UNIT_QUIPS.kopinice.flee.includes(talk.now!.text));
  talk.step(game, 30, false);
  talk.consume([{ k: 'cleared', n: 1 }]);
  talk.step(game, 0.1, false);
  assert.equal(talk.now, null, 'nejdřív se musí okno zavřít a chvilku být klid');
  talk.step(game, 1, false);
  assert.ok(UNIT_QUIPS.drapalka.win.includes(talk.now!.text));
  talk.step(game, 30, false);
  talk.leader('liza', 'skill');
  assert.ok(LEADER_QUIPS.liza.skill.includes(talk.now!.text));
});

test('s vypnutými hláškami, s průvodcem i u bosse všichni mlčí', () => {
  const { game, add } = field();
  const talk = new Talk(() => 0);
  talk.step(game, 0.1, true);
  add('drapalka');
  talk.step(game, 0.1, true);
  talk.leader('liza', 'skill');
  talk.answer('Mňau?', 0, -50);
  assert.equal(talk.now, null);

  talk.step(game, 0.1, false);
  talk.answer('Mňau?', 0, -50);
  assert.ok(talk.now);
  game.enemies.push({ key: 'kral', side: 0, d: 700 } as (typeof game.enemies)[number]);
  talk.step(game, 0.1, false);
  assert.equal(talk.now, null, 'boss umlčí i rozmluvenou');
});

test('bublina se od hradby natahuje k městu a zůstane celá na obrazovce', () => {
  assert.ok(boxLeft(300, 150, 1200, -260) + 150 > 300 && boxLeft(300, 150, 1200, -260) > 270);
  assert.ok(boxLeft(900, 150, 1200, 260) + 150 < 930);
  assert.equal(boxLeft(600, 150, 1200, 0), 525);
  for (const [tip, world] of [[5, -600], [795, 600], [2, 0], [798, 0]]) {
    const x = boxLeft(tip, 240, 800, world);
    assert.ok(x >= 8 && x + 240 <= 792);
  }
});

test('dlouhá věta se zalomí na dva podobné řádky a nic se z ní neztratí', () => {
  const measure = (s: string) => s.length * 8;
  for (const s of [...lines, ...lines.map(en)]) {
    const rows = wrap(s, 210, measure);
    assert.ok(rows.length <= 3, `${rows.join('|')}`);
    assert.equal(rows.join(' '), s);
    for (const r of rows) assert.ok(measure(r) <= 210, r);
  }
});
