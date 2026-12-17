// Výběr obránkyň na bojišti: kdo je v rámečku a kam vybrané poslat. Bez stránky, ať jde ověřit testem.
import type { Unit, Wall } from '../sim/game.ts';

/** Rámeček tažený myší nebo prstem, v bodech obrazovky. */
export interface Frame { x0: number; y0: number; x1: number; y1: number }
/** Obránkyně na obrazovce: střed a odkud kam sahá na výšku. */
export interface Spot { id: number; x: number; top: number; bottom: number }

/** Koho rámeček zabral. Na šířku rozhoduje střed, protože obránkyně stojí těsně u sebe. */
export function framed(spots: Spot[], f: Frame): number[] {
  const [left, right] = [Math.min(f.x0, f.x1), Math.max(f.x0, f.x1)];
  const [top, bottom] = [Math.min(f.y0, f.y1), Math.max(f.y0, f.y1)];
  return spots.filter((s) => s.x >= left && s.x <= right && s.top <= bottom && s.bottom >= top).map((s) => s.id);
}

/**
 * Hradba, ke které klik pošle vybrané, nebo null, když se jím jen vybírá.
 * `hit` je obránkyně pod kurzorem, `near` nejbližší hradba. Obránkyně u jiné hradby je cíl:
 * plná hradba by jinak neměla kam kliknout.
 */
export function goal(units: Unit[], picked: Set<number>, hit: Unit | null, near: Wall | undefined): Wall | null {
  const chosen = units.filter((u) => picked.has(u.id));
  if (!chosen.length) return null;
  if (hit && chosen.every((u) => u.wall === hit.wall)) return null;
  return (hit?.atPost ? hit.wall : near) ?? null; // kdo jen probíhá kolem, cíl neurčuje
}
