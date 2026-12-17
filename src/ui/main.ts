import '@fontsource-variable/baloo-2';
import './style.css';
import './motion.css';
import './touch.css';
import { LANG_KEY, lang, tr } from '../i18n.ts';
import { STEP } from '../sim/bot.ts';
import { BOSSES, CARDS } from '../sim/data.ts';
import type { GameEvent } from '../sim/game.ts';
import { addWaves } from '../sim/progress.ts';
import { app, audio, cancel, dropGame, hasSavedGame, live, loadGame, note, save, saveGame, scene } from './app.ts';
import { restoredNote } from './backup-ui.ts';
import { syncBuilding } from './building.ts';
import { initControls } from './controls.ts';
import { catchErrors, crash } from './crash.ts';
import { $ } from './dom.ts';
import { showEnd } from './end.ts';
import { initExplain } from './explain.ts';
import { checkFeats } from './feats.ts';
import { banner } from './feedback.ts';
import { guideHolds, stepGuide, syncGuide } from './guide.ts';
import { initCardFit } from './card-fit.ts';
import { initHand, syncHand } from './hand.ts';
import { dressLeader, initHud, syncHud } from './hud.ts';
import { showMenu } from './menu.ts';
import { close, holdBack } from './panel.ts';
import { togglePause } from './session.ts';
import { settings, store } from './settings.ts';
import { steadyTicker } from './ticker.ts';
import { initTurn } from './touch.ts';
import { showChoice } from './windows.ts';

catchErrors();

store(LANG_KEY, lang); // ať se jazyk nezmění, až přibude uložený postup

// Texty přímo v index.html jsou česky, přeloží se jednou při načtení.
document.documentElement.lang = lang;
for (const e of document.body.querySelectorAll('*')) {
  for (const a of ['title', 'aria-label']) if (e.hasAttribute(a)) e.setAttribute(a, tr(e.getAttribute(a)!));
  for (const n of e.childNodes) {
    if (n.nodeType === Node.TEXT_NODE && n.nodeValue!.trim()) n.nodeValue = tr(n.nodeValue!.trim());
  }
}

initHud();
initHand();
initCardFit();
initControls();
initExplain();
initTurn(() => { if (live()) togglePause(true); });

function resize(): void { scene.resize($('bottom').offsetHeight); }
addEventListener('resize', resize);
// Lišta prohlížeče v telefonu se schovává a vrací, okno přitom svou velikost hlásit nemusí.
new ResizeObserver(resize).observe(scene.canvas);

function handle(events: GameEvent[]): void {
  if (!document.hidden) scene.consume(events); // skryté stránce by se efekty jen nahromadily
  audio.consume(events);
  for (const e of events) {
    if (e.k === 'cleared') {
      note(`cleared ${e.n} hall ${Math.ceil(app.game.hall)} gold ${Math.floor(app.game.gold)} units ${app.game.units.length}`);
      if (app.game.setup.challenge) {
        if (app.game.phase === 'play') banner(tr('Vlna {0} odražená', e.n)); // okno s odměnou po ní nepřijde
      } else {
        save(addWaves(app.progress, e.n, app.credited));
        app.credited = e.n;
      }
      saveGame();
    }
    if (e.k === 'wave') {
      note(`wave ${e.n}`);
      const bosses = app.game.bossesAt(e.n);
      banner(bosses.length > 1 ? tr('Přicházejí dva bossové!') : bosses.length ? BOSSES[bosses[0]].coming : tr('Vlna {0}', e.n));
    }
  }
}

let before = performance.now();
let debt = 0;
let unsaved = 0; // sekundy od posledního uložení

/** Posune hru o uplynulý čas, nejvýš o sekundu (třeba po uspání počítače). Na kreslení nezávisí. */
function advance(now: number): void {
  if (app.crashed) return;
  try {
    step(now);
  } catch (e) {
    crash(e);
  }
}

function step(now: number): void {
  const dt = Math.max(0, Math.min(1, (now - before) / 1000));
  before = now;

  if (live()) {
    if (!guideHolds()) debt += dt * settings.speed;
    while (debt >= STEP && app.game.phase === 'play') {
      app.game.step(STEP);
      debt -= STEP;
    }
    unsaved += dt;
    if (unsaved > 3) {
      unsaved = 0;
      saveGame();
    }
  }
  if (app.game.events.length) handle(app.game.events.splice(0));
  checkFeats();
  stepGuide();
  for (const id of app.picked) if (!app.game.units.some((u) => u.id === id)) app.picked.delete(id);

  if (app.running && app.game.choice !== app.shownChoice) {
    app.shownChoice = app.game.choice;
    cancel();
    if (app.shownChoice) showAfterBoss(() => showChoice(app.shownChoice!));
    else close();
    saveGame();
  }
  if (app.running && !app.ended && (app.game.phase === 'won' || app.game.phase === 'lost')) {
    app.ended = true;
    showAfterBoss(showEnd);
  }
  syncTitle();
}

/** Výsledek i odměny platí hned, jen okno počká, až boss dohraje svůj konec. V nekonečném režimu se to opakuje. */
function showAfterBoss(show: () => (() => void) | void): void {
  const then = show() ?? undefined;
  if (scene.bossEnding) holdBack(then);
  else then?.();
}

/** Když je hráč jinde, dá mu záložka vědět, že na něj hra čeká. */
function syncTitle(): void {
  const waits = !document.hasFocus() && app.running && app.game.phase !== 'play';
  const title = waits ? `● ${app.ended ? tr('Konec hry') : tr('Vyber si')} · Tlapkov` : 'Tlapkov';
  if (document.title !== title) document.title = title;
}

// Kreslení posouvá hru plynule. Když ho prohlížeč zpomalí nebo zastaví, převezme to časovač.
steadyTicker(() => {
  const now = performance.now();
  if (now - before > 150) advance(now);
});

let drawn = before;

function frame(now: number): void {
  if (app.crashed) return;
  requestAnimationFrame(frame);
  advance(now);
  try {
    draw(now);
  } catch (e) {
    crash(e);
  }
}

function draw(now: number): void {
  const dt = Math.max(0, Math.min(1, (now - drawn) / 1000));
  drawn = now;
  syncHand();
  syncHud();
  syncBuilding();
  syncGuide();
  // Průvodce první hrou mluví sám, hlášky by se mu pletly do výkladu.
  if (live()) scene.talk.step(app.game, dt, !settings.quips || !!app.guide);
  const card = app.game.hand.find((c) => c.id === app.chosen);
  const target = card ? CARDS[card.key].target : 'none';
  scene.draw(app.game, live() ? debt / STEP : 1, app.paused || app.browsing || (app.started && !app.running) ? 0 : dt * (app.running ? settings.speed : 1), {
    kind: target !== 'none' ? target : app.picked.size && !app.frame ? 'wall' : null,
    card: card?.key,
    building: app.building,
    hover: app.hover?.x ?? null,
    goal: !card && app.hover ? scene.goalAt(app.hover.x, app.hover.y, app.game, app.picked) : null,
    frame: app.frame,
    selected: app.picked,
    valid: (t) => (card ? app.game.whyNot(card, t) === null : !!app.game.frontWall(t.side)),
  });
}

// Písmo musí být načtené, než se s ním začne kreslit na plátno.
await document.fonts.load('800 20px "Baloo 2 Variable"', 'Žluťoučký').catch(() => undefined);
resize();
app.started = app.restored = loadGame();
if (app.started) dressLeader();
showMenu(!app.started && hasSavedGame() ? tr('Rozehraná hra je ze starší verze a nejde načíst.') : restoredNote());
if (!app.started) dropGame();
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  Object.assign(window, { tlapkov: { get game() { return app.game; } } });
}
