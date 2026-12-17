// Volné obyvatelky na náměstí před radnicí. Chodí, při dani vyskočí a před slizy utečou dovnitř.
import type { UnitKey } from '../sim/data.ts';
import { UNIT_LOOKS } from './art.ts';
import type { Look } from './art.ts';

export const CROWD = 6; // víc by jich náměstí zakrylo
const EDGE = 112;
const SPEED = 34;

export interface Resident { id: number; look: Look; x: number; goal: number; wait: number; hop: number; home: boolean }

/** Stejné holky, které se dají najmout, jen v domácím a s prázdnýma rukama. */
const FACES: UnitKey[] = ['drapalka', 'lecitelka', 'lucistnice', 'trubacka', 'bomberka', 'stitonoska', 'kopinice', 'ulicnice'];
const DRESS: [string, string][] = [['#e58fa5', '#fff0dc'], ['#7fb0d9', '#ffe08a'], ['#9ac27a', '#fff0dc'], ['#e6b25a', '#8a5730'], ['#b394d6', '#ffe9f0'], ['#e88a6a', '#fff6e0']];

export function homeLook(id: number): Look {
  const [outfit, trim] = DRESS[id % DRESS.length];
  return { ...UNIT_LOOKS[FACES[id % FACES.length]], outfit, trim, gear: 'none' };
}

export class Townsfolk {
  list: Resident[] = [];
  private next = 0;

  clear(): void { this.list = []; }

  /** free = kolik obyvatelek je volných, danger = slizy jsou u radnice. */
  step(dt: number, free: number, danger: boolean, rnd: () => number = Math.random): void {
    const want = danger ? 0 : Math.min(CROWD, free);
    const out = this.list.filter((r) => !r.home);
    for (const r of out.slice(want)) Object.assign(r, { home: true, goal: 0, wait: 0 });
    for (let n = out.length; n < want && dt > 0; n++) {
      const id = this.next++;
      this.list.push({ id, look: homeLook(id), x: 0, goal: this.spot(rnd), wait: n * 0.25, hop: 0, home: false });
    }
    for (const r of this.list) {
      r.hop = Math.max(0, r.hop - dt);
      if (r.wait > 0) {
        r.wait -= dt;
        continue;
      }
      const go = SPEED * (danger ? 4 : r.home ? 2.4 : 1) * dt;
      const gap = r.goal - r.x;
      if (Math.abs(gap) > go) r.x += Math.sign(gap) * go;
      else {
        r.x = r.goal;
        if (r.home) continue;
        r.wait = 1.5 + rnd() * 4;
        r.goal = this.spot(rnd);
      }
    }
    this.list = this.list.filter((r) => !r.home || r.x !== r.goal);
  }

  /** Postranní místa, aby nezakryly dveře. */
  private spot(rnd: () => number): number { return (rnd() < 0.5 ? -1 : 1) * (24 + rnd() * (EDGE - 24)); }

  /** Zaplatily daň. Vrátí, odkud rybky vyletí. */
  pay(): number[] {
    const out = this.list.filter((r) => !r.home);
    out.forEach((r, i) => { r.hop = 0.35 + i * 0.05; });
    return out.map((r) => r.x);
  }
}
