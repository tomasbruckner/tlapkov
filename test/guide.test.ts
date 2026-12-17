import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARDS, isUnit } from '../src/sim/data.ts';
import type { Side } from '../src/sim/data.ts';
import { Game } from '../src/sim/game.ts';
import { Rng } from '../src/sim/rng.ts';
import { STEPS, accept, advance, newGuide, parseGuide, place, tip } from '../src/ui/guide-steps.ts';
import type { Guide, Step, Tip } from '../src/ui/guide-steps.ts';

const STEP = 0.1;

/** Hráč s průvodcem: má vybranou kartu nebo obránkyni a čas mu běží jen tehdy, když ho průvodce nedrží. */
class Player {
  game: Game;
  guide: Guide | null;
  chosen: number | null = null;
  picked = new Set<number>();
  steps: Step[] = [];

  constructor(seed: number) {
    this.game = new Game(seed);
    this.guide = newGuide(this.game);
  }

  get tip(): Tip | null { return this.guide && tip(this.guide, this.game, { chosen: this.chosen, picked: this.picked, paused: false }); }

  /** Dělá, co průvodce chce, dokud se nedostane k tomu kroku. */
  reach(step: Step): void {
    for (let i = 0; i < 2000; i++) {
      this.look();
      if (this.guide?.step === step) return;
      if (this.tip!.hold) this.obey();
      else this.wait();
    }
    assert.fail(`krok ${step} nepřišel`);
  }

  look(): void {
    if (this.guide && !advance(this.guide, this.game)) this.guide = null;
    if (this.guide && this.steps.at(-1) !== this.guide.step) this.steps.push(this.guide.step);
  }

  wait(): void {
    if (this.tip?.hold || this.game.phase !== 'play') return;
    this.game.step(STEP);
  }

  /** Klepne na kartu, nebo na stranu, kam má jít to, co je vybrané. */
  tapCard(id: number): string | null {
    const card = this.game.hand.find((c) => c.id === id)!;
    const no = this.game.whyNot(card);
    if (no) return no;
    if (CARDS[card.key].target === 'none') return this.game.play(id);
    this.chosen = id;
    return null;
  }

  tapWall(side: Side): string | null {
    let no: string | null = 'Nic není vybrané';
    if (this.chosen !== null) no = this.game.play(this.chosen, { side });
    else if (this.picked.size) no = this.game.moveUnits([...this.picked], { side });
    this.chosen = null;
    this.picked.clear();
    return no;
  }

  /** Udělá přesně to, na co průvodce ukazuje. Vrátí důvod, proč to nejde. */
  obey(): string | null {
    const t = this.tip!;
    if (t.button) { accept(this.guide!); return null; }
    if ('card' in t.at) return this.tapCard(t.at.card);
    if ('wall' in t.at) return this.tapWall(t.at.wall);
    if ('unit' in t.at) { this.picked = new Set([t.at.unit]); return null; }
    if ('modal' in t.at) { this.game.pickCard(0); return null; }
    if (t.at.el === '#draw') return this.game.redraw();
    return `Nejde udělat: ${t.title}`;
  }
}

test('kdo průvodce poslechne, dojde všemi kroky až za odměnu po 1. vlně', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const p = new Player(seed);
    for (let i = 0; p.guide && i < 5000; i++) {
      p.look();
      const t = p.tip;
      if (!t) break;
      if (t.hold || 'modal' in t.at) assert.equal(p.obey(), null, `hra ${seed}, krok ${p.guide!.step}: ${t.text}`);
      else p.wait();
    }
    assert.equal(p.guide, null, `hra ${seed} uvázla`);
    assert.equal(p.game.cleared, 1);
    assert.equal(p.game.allCards().length + p.game.buildings.length, 9, 'karta z odměny je v balíčku');
    assert.equal(p.game.hall, 100);
    // Bez Brigády v ruce je první kartou rovnou obránkyně.
    const skipped = STEPS.filter((s) => !p.steps.includes(s));
    assert.ok(skipped.length === 0 || (skipped.length === 1 && skipped[0] === 'hire'), `hra ${seed} přeskočila ${skipped}`);
  }
});

test('kdo si dělá, co chce, nikde neuvázne: když čas stojí, jde udělat, co průvodce chce', () => {
  for (let seed = 1; seed <= 200; seed++) {
    const p = new Player(seed);
    const rng = new Rng(seed * 7 + 1);
    for (let i = 0; p.guide && i < 6000; i++) {
      p.look();
      if (!p.guide) break;
      const { game } = p;
      if (rng.next() < 0.25) {
        const side = rng.int(2) as Side;
        switch (rng.int(7)) {
          case 0: if (game.hand.length) p.tapCard(game.hand[rng.int(game.hand.length)].id); break;
          case 1: p.tapWall(side); break;
          case 2: if (game.units.length) p.picked = new Set([game.units[rng.int(game.units.length)].id]); break;
          case 3: if (rng.next() < 0.1) game.redraw(); break;
          case 4: if (rng.next() < 0.05) game.useLeader(); break;
          case 5: if (rng.next() < 0.02) game.callWave(); break;
          default: p.chosen = null; p.picked.clear();
        }
        if (game.phase !== 'choice') continue;
      }
      const t = p.tip!;
      if (t.hold || 'modal' in t.at) assert.equal(p.obey(), null, `hra ${seed}, krok ${p.guide.step}: ${t.text}`);
      else p.wait();
    }
    assert.equal(p.guide, null, `hra ${seed} uvázla v kroku ${p.guide?.step}`);
  }
});

test('průvodce do hry nesahá: stejné tahy dopadnou stejně i bez něj', () => {
  const p = new Player(7);
  const before = JSON.stringify(p.game.save());
  p.look();
  void p.tip;
  assert.equal(JSON.stringify(p.game.save()), before);
  assert.equal(JSON.stringify(new Game(7).save()), before);
});

test('čas stojí, dokud hráč krok neudělá, a daň přijde až po vysvětlení', () => {
  const p = new Player(7);
  for (let i = 0; i < 50; i++) { p.look(); p.wait(); }
  assert.equal(p.game.time, 0);
  assert.equal(p.guide!.step, 'card');
  p.reach('tax');
  assert.equal(p.tip!.hold, true);
  p.obey();
  assert.equal(p.tip!.hold, false);
  const gold = p.game.gold;
  p.reach('forecast');
  assert.ok(p.game.gold > gold);
});

test('obránkyně na správné straně: přesun si hráč vyzkouší a pošle ji zpátky', () => {
  const p = new Player(7);
  p.look();
  p.obey();
  p.look();
  p.tapCard(p.game.hand.find((c) => isUnit(c.key))!.id);
  p.tapWall(1);
  p.reach('move');
  p.obey();
  assert.deepEqual(p.tip!.at, { wall: 0 });
  p.obey();
  p.look();
  assert.equal(p.guide!.step, 'move', 'vpravo teď nikdo není');
  p.obey();
  assert.deepEqual(p.tip!.at, { wall: 1 });
  p.obey();
  p.look();
  assert.equal(p.guide!.step, 'draw');
});

test('když padne hradba, průvodce nechá hráče bojovat', () => {
  const p = new Player(7);
  p.reach('move');
  p.game.callWave();
  p.game.walls[1][0].up = false;
  p.game.fallenWalls = 1;
  p.look();
  assert.equal(p.guide!.step, 'fight');
  assert.equal(p.tip!.hold, false);
});

test('zastavenou hru nejdřív řekne pustit', () => {
  const p = new Player(7);
  const t = tip(p.guide!, p.game, { chosen: null, picked: new Set(), paused: true });
  assert.deepEqual([t.at, t.hold], [{ el: '#pause' }, false]);
});

test('uložený průvodce pokračuje ve stejném kroku, poškozený se nespustí', () => {
  const p = new Player(7);
  p.reach('tax');
  p.obey();
  const again = parseGuide(JSON.parse(JSON.stringify(p.guide)), p.game)!;
  assert.deepEqual(again, p.guide);
  for (const bad of [undefined, null, 7, 'tax', {}, { step: 'tax' }, { step: 'neco', side: 1 }, { step: 'tax', side: 2 }]) {
    assert.equal(parseGuide(bad, p.game), null);
  }
});

test('bublina nezakryje, na co ukazuje, a vejde se na obrazovku', () => {
  const size = { width: 300, height: 130 };
  for (const screen of [{ width: 1200, height: 750 }, { width: 800, height: 600 }, { width: 740, height: 360 }, { width: 390, height: 780 }]) {
    const w = screen.width;
    const h = screen.height;
    for (const at of [
      { left: 16, top: 12, width: 260, height: 48 }, // rybky
      { left: w - 180, top: 106, width: 164, height: 70 }, // předpověď
      { left: w / 2 - 68, top: h - 190, width: 136, height: 180 }, // karta
      { left: w - 144, top: h - 162, width: 128, height: 150 }, // nová ruka
      { left: w * 0.67, top: h * 0.53, width: 50, height: 63 }, // hradba
    ]) {
      const { left, top } = place(at, size, screen);
      const name = JSON.stringify({ screen, at, left, top });
      assert.ok(left >= 0 && top >= 0 && left + size.width <= w && top + size.height <= h, `mimo obrazovku ${name}`);
      const apart = left + size.width <= at.left || left >= at.left + at.width || top + size.height <= at.top || top >= at.top + at.height;
      assert.ok(apart, `zakrývá ${name}`);
    }
  }
});
