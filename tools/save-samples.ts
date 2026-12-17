// Uloží ukázkové rozehrané hry z téhle verze:  npm run samples
// Další verze je pak musí umět načíst a dohrát, hlídá to test/save.test.ts.
import { readFileSync, writeFileSync } from 'node:fs';
import { BOTS, Bot, STEP } from '../src/sim/bot.ts';
import { CHALLENGES, challengeSetup } from '../src/sim/challenges.ts';
import { UNLOCKS } from '../src/sim/data.ts';
import type { LeaderKey } from '../src/sim/data.ts';
import { Game } from '../src/sim/game.ts';
import type { Setup } from '../src/sim/game.ts';

const { version } = JSON.parse(readFileSync('package.json', 'utf8')) as { version: string };
const unlocked = UNLOCKS.map((u) => u.key);

/** Odehraje hru a vrátí ji uloženou ve chvíli, kdy poprvé platí podmínka. */
function snap(
  seed: number, leader: LeaderKey, when: (g: Game) => boolean, endless = false, setup: Setup = { level: 1, leader, unlocked },
): Record<string, unknown> | null {
  const g = new Game(seed, setup);
  const bot = new Bot(g, BOTS[3]);
  while (g.phase === 'play' || g.phase === 'choice') {
    if (when(g)) return g.save();
    bot.step(STEP);
    g.step(STEP);
    g.events.length = 0;
    if (endless) g.goOn(); // platí jen po výhře
  }
  return null;
}

/** Stav půl vteřiny před koncem hry, která dopadne takhle. */
function ending(result: 'won' | 'lost'): Record<string, unknown> {
  for (let seed = 1; ; seed++) {
    const g = new Game(seed, { level: 1, leader: 'micka', unlocked });
    const bot = new Bot(g, BOTS[3]);
    const last: string[] = [];
    while (g.phase === 'play' || g.phase === 'choice') {
      last.push(JSON.stringify(g.save()));
      if (last.length > 10) last.shift();
      bot.step(STEP);
      g.step(STEP);
      g.events.length = 0;
    }
    if (g.phase === result) return JSON.parse(last[0]) as Record<string, unknown>;
  }
}

/** První hra, ve které se taková chvíle najde. */
function find(leader: LeaderKey, when: (g: Game) => boolean, endless = false): Record<string, unknown> {
  for (let seed = 1; ; seed++) {
    const s = snap(seed, leader, when, endless);
    if (s) return s;
  }
}

const fight = (g: Game) => g.phase === 'play' && g.enemies.length > 3;
const asks = (kind: string) => (g: Game) => g.choice?.kind === kind;
const samples = {
  start: find('micka', (g) => g.time > 5),
  battle: find('liza', (g) => fight(g) && g.wave === 6 && g.units.length > 3),
  fort: find('roza', (g) => fight(g) && g.wave >= 7 && g.buildings.length > 3 && g.walls.flat().length > 2),
  boss: find('micka', (g) => fight(g) && g.wave === 10 && g.advisors.length === 2),
  card: find('micka', asks('card')),
  path: find('liza', asks('path')),
  shop: find('roza', asks('shop')),
  event: find('micka', asks('event')),
  improve: find('liza', asks('improve')),
  advisor: find('roza', asks('advisor')),
  nearWin: ending('won'),
  nearLoss: ending('lost'),
  challenge: snap(CHALLENGES.sklo.seed, 'roza', (g) => fight(g) && g.wave === 3, false, challengeSetup('sklo'))!,
  endless: find('micka', (g) => fight(g) && g.wave === 13, true),
};
const file = `test/saves/${version}.json`;
const lines = Object.entries(samples).map(([name, state]) => `  ${JSON.stringify(name)}: ${JSON.stringify(state)}`);
writeFileSync(file, `{\n${lines.join(',\n')}\n}\n`);
console.log(`${file}: ${Object.keys(samples).join(', ')}`);
