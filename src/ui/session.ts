// Začátek, pauza a pokračování hry.
import { tr } from '../i18n.ts';
import { BASE_SETUP } from '../sim/game.ts';
import type { Setup } from '../sim/game.ts';
import { unlockedKeys } from '../sim/progress.ts';
import { app, cancel, newGame, note, saveGame, scene } from './app.ts';
import { touch } from './device.ts';
import { $ } from './dom.ts';
import { banner, toast } from './feedback.ts';
import { newGuide } from './guide-steps.ts';
import { guideHolds } from './guide.ts';
import { clearHand } from './hand.ts';
import { dressLeader, resetHud } from './hud.ts';
import { addGame, describe } from './journal.ts';
import { close } from './panel.ts';

/** Začne hru se zvoleným nastavením. */
export function start(): void {
  const seed = app.urlSeed;
  app.urlSeed = undefined;
  restart(seed);
}

/** Začne hru s průvodcem. Je to obyčejná hra, jen vždycky na nejlehčí stupeň a se Starostkou. */
export function startGuided(): void {
  const seed = app.urlSeed;
  app.urlSeed = undefined;
  restart(seed, { ...BASE_SETUP, unlocked: unlockedKeys(app.progress) });
  app.guide = newGuide(app.game);
  saveGame();
}

export function restart(seed?: number, setup?: Setup): void {
  // Výhra už v deníku je, po prohře hra rozehraná není.
  if (app.started && app.game.wave && app.game.phase !== 'won') addGame(describe(app.game, app.log), app.wonAt);
  app.log = [];
  app.game = newGame(app.progress, seed, setup);
  note(`boss ${app.game.bosses.join(' ')}`);
  app.started = app.running = true;
  app.restored = false;
  app.starsBefore = app.progress.stars;
  app.credited = 0;
  app.gained = [];
  app.wonAt = null;
  app.guide = null;
  dressLeader();
  clearHand();
  scene.reset();
  cancel();
  resetHud();
  app.shownChoice = null;
  app.ended = app.paused = app.browsing = false;
  $('banner').classList.remove('stay');
  close();
  banner(app.game.setup.level > 1 ? tr('Stupeň {0}', app.game.setup.level) : tr('Připrav obranu'));
  saveGame();
}

export function togglePause(to = !app.paused): void {
  if (!app.running || app.ended || app.game.phase !== 'play') return;
  app.paused = to;
  cancel();
  const b = $('banner');
  b.classList.remove('show');
  b.classList.toggle('stay', app.paused);
  if (app.paused) b.textContent = tr('Pauza');
  saveGame();
}

/** Po výhře brání město dál. */
export function goOn(): void {
  app.ended = false;
  app.game.goOn();
  note('endless');
  saveGame();
}

/** Z menu zpátky do rozehrané hry. Hra z minula začne pauzou. */
export function resume(): void {
  close();
  app.running = true;
  app.ended = false; // po výhře se znovu ukáže okno s volbou, jestli hrát dál
  app.shownChoice = null;
  togglePause(app.restored && !guideHolds()); // s průvodcem čas stojí i bez pauzy
  if (app.restored && app.paused) toast(touch ? tr('Až se rozkoukáš, pokračuj tlačítkem nahoře') : tr('Až se rozkoukáš, pokračuj mezerníkem'));
  app.restored = false;
}
