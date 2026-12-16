// Představení bossů bez plátna: místo kreslení se jen zapisuje, kam přišel který nápis.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { STEP } from '../src/sim/bot.ts';
import { BOSSES, BOSS_KEYS } from '../src/sim/data.ts';
import type { BossKey, EnemyKey, Side } from '../src/sim/data.ts';
import { Game } from '../src/sim/game.ts';
import type { Enemy, GameEvent } from '../src/sim/game.ts';
import { BossShow, spread, stack } from '../src/ui/bosses.ts';

interface Label { text: string; x: number; y: number; w: number }

/** Plátno, které nic nekreslí. Šířka písmene odpovídá zhruba polovině velikosti písma. */
function paper() {
  const labels: Label[] = [];
  let size = 10;
  const state: Record<string, unknown> = {};
  const c = new Proxy(state, {
    get(o, k) {
      if (k === 'measureText') return (s: string) => ({ width: s.length * size * 0.5 });
      if (k === 'fillText') return (text: string, x: number, y: number) => { labels.push({ text, x, y, w: text.length * size * 0.5 }); };
      if (String(k).startsWith('create')) return () => ({ addColorStop() {} });
      return k in o ? o[k as string] : () => undefined;
    },
    set(o, k, v) {
      if (k === 'font') size = Number(/(\d+(?:\.\d+)?)px/.exec(v)![1]);
      o[k as string] = v;
      return true;
    },
  });
  return { c: c as unknown as CanvasRenderingContext2D, labels, get size() { return size; } };
}

function stage(...keys: [BossKey, Side, number][]) {
  const g = new Game(1);
  g.waveTimer = 1e9;
  for (const w of g.walls.flat()) w.hp = w.max = 1e6;
  const add = (g as unknown as { addEnemy(k: EnemyKey, s: Side, d: number, mul: number): void }).addEnemy.bind(g);
  for (const [key, side, d] of keys) {
    add(key, side, d, 1);
    const e = g.enemies.at(-1)!;
    e.d = e.pd = d - spread(e);
  }
  const show = new BossShow({ say() {}, spray() {}, shake() {} });
  const events: GameEvent[] = [];
  /** Jeden snímek jako na bojišti. Vrací nápisy. */
  const frame = (): Label[] => {
    g.step(STEP);
    events.push(...g.events);
    show.consume(g.events.splice(0));
    const p = paper();
    show.update(g, STEP);
    show.under(p.c, g);
    for (const e of g.enemies) if (e.key in BOSSES) {
      show.pose(e, e.d + spread(e), g);
      show.bar(p.c, e, -150);
    }
    show.over(p.c, g, 0.6);
    return p.labels;
  };
  return { g, show, events, frame, boss: (key: BossKey, side?: Side): Enemy => g.enemies.find((e) => e.key === key && (side === undefined || e.side === side))! };
}

/** Žádné dva nápisy se nekryjí. Řádky jedné bubliny jsou od sebe kousek, proto jen 18. */
function clear(labels: Label[], name: string): void {
  labels.forEach((a, i) => labels.slice(i + 1).forEach((b) => {
    const apart = Math.abs(a.x - b.x) >= (a.w + b.w) / 2 || Math.abs(a.y - b.y) >= 18;
    assert.ok(apart, `${name}: „${a.text}“ a „${b.text}“`);
  }));
}
const said = (labels: Label[], text: string) => {
  const all = labels.map((l) => l.text).join(' ');
  return all.includes(text);
};

/** Všechny dvojice, které mohou přijít: dvojčata z obou stran, ostatní z jedné. */
const PAIRS: [string, [BossKey, Side, number][]][] = [
  ['král a královna', [['kral', 1, 724], ['kralovna', 0, 724]]],
  ['dvojčata a král', [['kral', 1, 724], ['dvojce', 0, 724], ['dvojce', 1, 730]]],
  ['dvojčata a královna', [['kralovna', 0, 724], ['dvojce', 0, 730], ['dvojce', 1, 724]]],
];

for (const [name, list] of PAIRS) {
  test(`${name}: každý přijde s vlastní hláškou a bubliny se nekryjí`, () => {
    const s = stage(...list);
    const heard = new Set<BossKey>();
    for (let i = 0; i < 3 / STEP; i++) {
      const labels = s.frame();
      clear(labels, name);
      for (const k of BOSS_KEYS) if (said(labels, BOSSES[k].line)) heard.add(k);
    }
    assert.deepEqual([...heard].sort(), [...new Set(list.map(([k]) => k))].sort());
  });

  test(`${name}: chystají se zároveň a každý má svoje varování`, () => {
    const s = stage(...list.map(([k, side]) => [k, side, 430] as [BossKey, Side, number]));
    for (const e of s.g.enemies) if (e.key !== 'dvojce' || e.side === 0) e.hp = e.max * 0.49;
    const want = [...new Set(list.map(([k]) => k))];
    let together = 0;
    for (let i = 0; i < 5 / STEP; i++) {
      const labels = s.frame();
      clear(labels, name);
      if (want.every((k) => said(labels, BOSSES[k].plot))) together++;
    }
    assert.ok(together > 2 / STEP);
    const done = { kral: 'stomp', kralovna: 'rain', dvojce: 'share' } as const;
    for (const k of want) assert.equal(s.events.filter((e) => e.k === done[k]).length, 1, k);
  });

  test(`${name}: padnou naráz a každý má svůj konec`, () => {
    const s = stage(...list.map(([k, side]) => [k, side, 430] as [BossKey, Side, number]));
    s.frame();
    for (const e of s.g.enemies) e.hp = 0;
    const labels = s.frame();
    assert.ok(s.show.ending);
    clear(labels, name);
    for (const [k] of list) assert.ok(said(labels, BOSSES[k].last), k);
    for (let i = 0; i < 5 / STEP; i++) clear(s.frame(), name);
    assert.equal(s.show.ending, false);
  });
}

test('co zbyde po bossech na stejném místě, leží vedle sebe', () => {
  const show = new BossShow({ say() {}, spray() {}, shake() {} });
  show.consume([{ k: 'splat', x: 300, key: 'kral' }, { k: 'splat', x: 310, key: 'dvojce' }, { k: 'splat', x: -300, key: 'dvojce' }]);
  const spots = (show as unknown as { ends: { x: number }[] }).ends.map((e) => e.x);
  assert.deepEqual(spots, [300, 390, -300]);
});

test('konec jednoho bosse nevezme druhému ani bublinu, ani varování', () => {
  const s = stage(['kral', 1, 430], ['dvojce', 1, 440], ['dvojce', 0, 430]);
  s.boss('kral').hp *= 0.49;
  s.frame();
  s.boss('dvojce', 1).hp = 0;
  const labels = s.frame();
  assert.ok(said(labels, BOSSES.kral.plot));
  assert.ok(!said(labels, BOSSES.dvojce.last), 'první dvojče poslední slova nemá');
  s.boss('dvojce', 0).hp = 0;
  const after = s.frame();
  assert.ok(said(after, BOSSES.kral.plot) && said(after, BOSSES.dvojce.last));
});

test('nápis, který by se kryl s jiným, se posune nad něj, i přes několik', () => {
  const box = (left: number, top: number) => ({ left, right: left + 100, top, bottom: top + 20 });
  const taken = [box(0, -20), box(0, -46)];
  assert.equal(stack(taken, box(200, -20)), 0);
  assert.equal(stack(taken, box(50, -20)), -52);
  assert.equal(taken.length, 4);
});
