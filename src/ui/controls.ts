// Ovládání: bojiště, tlačítka a klávesy.
import { tr } from '../i18n.ts';
import type { Side } from '../sim/data.ts';
import { app, audio, cancel, live, saveGame, scene } from './app.ts';
import { $ } from './dom.ts';
import { report, toast } from './feedback.ts';
import { aimKind, playAt, useCard } from './hand.ts';
import { pickBuilding } from './building.ts';
import { showMenu } from './menu.ts';
import { unseen } from './panel.ts';
import { togglePause } from './session.ts';
import { change, nextSpeed, settings } from './settings.ts';
import { showBoss, showDeck } from './windows.ts';

export function initControls(): void {
  scene.canvas.addEventListener('click', (ev) => {
    if (!live()) return;
    const [x, y] = [ev.clientX, ev.clientY];
    if (app.chosen !== null) return playAt(scene.targetAt(x, app.game, aimKind()));

    const wall = scene.arrowAt(x, y, app.game);
    if (wall) {
      app.picked.clear();
      const ids = app.game.units.filter((u) => u.wall === wall).map((u) => u.id);
      return report(app.game.moveUnits(ids, { side: (1 - wall.side) as Side }));
    }
    const free = !app.picked.size && app.building === null; // klik nic neruší
    const unit = scene.unitAt(x, y, app.game);
    const building = unit || app.picked.size ? null : scene.buildingAt(x, y, app.game);
    if (building) {
      audio.click();
      return pickBuilding(building.x);
    }
    app.building = null;
    if (unit) {
      // Dvojklik vybere všechny stejné u téže hradby.
      if (ev.detail > 1) app.picked = new Set(app.game.units.filter((u) => u.key === unit.key && u.wall === unit.wall).map((u) => u.id));
      else if (ev.shiftKey) app.picked.add(unit.id);
      else app.picked = new Set([unit.id]);
      audio.click();
      return;
    }
    if (app.picked.size) {
      report(app.game.moveUnits([...app.picked], scene.targetAt(x, app.game, aimKind())));
      app.picked.clear();
    }
    // Skrytý vtípek až nakonec, když klik nikomu jinému nepatřil.
    const sound = free ? scene.poke(x, y) : null;
    if (sound) audio[sound]();
  });

  scene.canvas.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    cancel();
  });

  $('draw').onclick = () => { if (live()) report(app.game.redraw()); };
  $('leader').onclick = () => {
    if (!live()) return;
    const no = app.game.useLeader();
    report(no);
    if (!no) scene.talk.leader(app.game.setup.leader, 'skill');
  };
  $('call').onclick = () => { if (live()) report(app.game.callWave()); };
  $('pause').onclick = () => togglePause();
  $('speed').onclick = () => {
    audio.click();
    change({ speed: nextSpeed(settings.speed) });
  };
  $('menu').onclick = () => openMenu();
  $('deck').onclick = () => showDeck();
  $('boss').onclick = () => showBoss();

  addEventListener('keydown', (ev) => {
    if (ev.ctrlKey || ev.altKey || ev.metaKey || ev.repeat) return;
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(ev.code);
    const modal = $('modal');
    if (!modal.hidden) {
      if (unseen()) return; // ať hráč naslepo nevybere odměnu
      if (digit) modal.querySelectorAll<HTMLButtonElement>('.pick')[Number(digit[1]) - 1]?.click();
      if (ev.code === 'Escape') modal.querySelector<HTMLButtonElement>('[data-esc]')?.click();
      return;
    }
    if (digit) {
      const card = app.game.hand[Number(digit[1]) - 1];
      if (card) useCard(card);
      return;
    }
    switch (ev.code) {
      case 'Space': ev.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); togglePause(); break;
      case 'Escape': if (app.chosen !== null || app.picked.size || app.building !== null) cancel(); else openMenu(); break;
      case 'KeyF': $('speed').click(); break;
      case 'KeyM':
        change({ muted: !settings.muted });
        toast(settings.muted ? tr('Zvuk je vypnutý') : tr('Zvuk je zapnutý'));
        break;
      case 'KeyR': $('draw').click(); break;
      case 'KeyQ': $('leader').click(); break;
      case 'KeyN': $('call').click(); break;
      case 'KeyA': case 'ArrowLeft': aimKey(0); break;
      case 'KeyD': case 'ArrowRight': aimKey(1); break;
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) saveGame();
  });
  addEventListener('blur', () => { if (settings.autoPause && live()) togglePause(true); });
  addEventListener('pagehide', saveGame);
  addEventListener('pointerdown', () => audio.unlock(), { capture: true });
  addEventListener('keydown', () => audio.unlock(), { capture: true });
}

/** Z rozehrané hry do menu. Hra se uloží a počká. */
function openMenu(): void {
  if (!app.running || app.browsing || app.ended || app.game.phase !== 'play') return;
  audio.click();
  cancel();
  saveGame();
  showMenu();
}

function aimKey(side: Side): void {
  if (!live()) return;
  if (app.chosen !== null) playAt({ side });
  else if (app.picked.size) {
    report(app.game.moveUnits([...app.picked], { side }));
    app.picked.clear();
  }
}
