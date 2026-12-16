// Srovnání dvou měření obtížnosti.

/** Kolik her skončilo výhrou a kolik jich bylo. */
export type Score = [won: number, games: number];
export interface Baseline { version: string; games: number; scores: Record<string, Score> }

/** O kolik procentních bodů se podíl výher změnil a jestli je to víc, než dělá náhoda (dvě směrodatné odchylky). */
export function compare([won0, n0]: Score, [won1, n1]: Score): { points: number; real: boolean } {
  const change = won1 / n1 - won0 / n0;
  const p = (won0 + won1) / (n0 + n1);
  const noise = Math.sqrt(p * (1 - p) * (1 / n0 + 1 / n1));
  return { points: 100 * change, real: Math.abs(change) > 2 * noise };
}
