// Začátek, pauza a pokračování hry.
import { tr } from '../i18n.ts';
import type { Setup } from '../sim/game.ts';
import { app, cancel, newGame, note, saveGame, scene } from './app.ts';
import { $ } from './dom.ts';
import { banner, toast } from './feedback.ts';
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

export function restart(seed?: number, setup?: Setup): void {
  if (app.started && app.game.wave) addGame(describe(app.game, app.log));
  app.log = [];
  app.game = newGame(app.progress, seed, setup);
  note(`boss ${app.game.bosses.join(' ')}`);
  app.started = app.running = true;
  app.restored = false;
  app.starsBefore = app.progress.stars;
  app.credited = 0;
  app.gained = [];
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

/** Z menu zpátky do rozehrané hry. Hra z minula začne pauzou. */
export function resume(): void {
  close();
  app.running = true;
  app.shownChoice = null;
  togglePause(app.restored);
  if (app.restored && app.paused) toast(tr('Až se rozkoukáš, pokračuj mezerníkem'));
  app.restored = false;
}
