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
  const point = (x: number, y: number, how: { twice?: boolean; add?: boolean; slack?: number }) => {
    if (!live()) return;
    if (app.chosen !== null) return playAt(scene.targetAt(x, app.game, aimKind()));

    const unit = scene.unitAt(x, y, app.game);
    const goal = how.add ? null : scene.goalAt(x, y, app.game, app.picked);
    const wall = scene.arrowAt(x, y, app.game, how.slack);
    // S výběrem je šipka nad jinou hradbou jen další místo, kam vybrané poslat.
    if (wall && (!goal || goal === wall && app.game.units.some((u) => app.picked.has(u.id) && u.wall === wall))) {
      app.picked.clear();
      const ids = app.game.units.filter((u) => u.wall === wall).map((u) => u.id);
      return report(app.game.moveUnits(ids, { side: (1 - wall.side) as Side }));
    }
    const free = !app.picked.size && app.building === null; // klik nic neruší
    const building = unit || app.picked.size ? null : scene.buildingAt(x, y, app.game, how.slack);
    if (building) {
      audio.click();
      return pickBuilding(building.x);
    }
    app.building = null;
    if (unit && !goal) {
      // Dvojklik vybere všechny stejné u téže hradby.
      if (how.twice) app.picked = new Set(app.game.units.filter((u) => u.key === unit.key && u.wall === unit.wall).map((u) => u.id));
      else if (how.add) {
        if (!app.picked.delete(unit.id)) app.picked.add(unit.id);
      }
      // Prst nemá pravé tlačítko, výběr zruší druhé klepnutí.
      else if (how.slack && app.picked.size === 1 && app.picked.has(unit.id)) app.picked.clear();
      else app.picked = new Set([unit.id]);
      audio.click();
      return;
    }
    if (goal) {
      report(app.game.moveUnits([...app.picked], { side: goal.side, ring: app.game.walls[goal.side].indexOf(goal) }));
      app.picked.clear();
    } else if (app.picked.size && !how.add) {
      report('Hradba je zbořená');
      app.picked.clear();
    }
    // Skrytý vtípek až nakonec, když klik nikomu jinému nepatřil.
    const sound = free ? scene.poke(x, y) : null;
    if (sound) audio[sound]();
  };

  // Prst: rozhoduje, kde se zvedne. Událost click by po delším podržení vůbec nepřišla.
  let finger = false;
  let last = { at: 0, x: 0, y: 0 };
  let press: { id: number; x: number; y: number } | null = null;
  /** Tažení po bojišti bez karty: rámeček vybere všechny, které zabere. S Shiftem je přidá k už vybraným. */
  let pull: { id: number; x: number; y: number; keep: number[]; on: boolean } | null = null;
  let pulled = false; // click po tažení už nic nedělá
  scene.canvas.addEventListener('pointerdown', (ev) => {
    finger = ev.pointerType === 'touch';
    if (finger && ev.isPrimary) press = { id: ev.pointerId, x: ev.clientX, y: ev.clientY };
    if (!ev.isPrimary || ev.button !== 0) return;
    pulled = false;
    if (!live() || app.chosen !== null) return;
    pull = { id: ev.pointerId, x: ev.clientX, y: ev.clientY, keep: ev.shiftKey ? [...app.picked] : [], on: false };
    scene.canvas.setPointerCapture(ev.pointerId); // ať rámeček neskončí o panel nebo kartu
  });
  scene.canvas.addEventListener('pointermove', (ev) => {
    if (ev.pointerId !== pull?.id) return;
    if (!pull.on && Math.hypot(ev.clientX - pull.x, ev.clientY - pull.y) < (finger ? 24 : 12)) return;
    // Mezitím hru něco zastavilo, nebo hráč výběr zrušil.
    if (!live() || app.chosen !== null || (pull.on && !app.frame)) {
      app.frame = null;
      pull = null;
      pulled = true;
      return;
    }
    pull.on = pulled = true;
    app.building = null;
    app.frame = { x0: pull.x, y0: pull.y, x1: ev.clientX, y1: ev.clientY };
    app.picked = new Set([...pull.keep, ...scene.unitsIn(app.frame, app.game)]);
  });
  const letGo = (ev: PointerEvent) => {
    if (ev.pointerId !== pull?.id) return;
    if (app.frame && app.picked.size) audio.click();
    app.frame = null;
    pull = null;
  };
  scene.canvas.addEventListener('pointerup', letGo);
  scene.canvas.addEventListener('pointercancel', (ev) => {
    press = null;
    letGo(ev);
  });
  scene.canvas.addEventListener('pointerup', (ev) => {
    if (ev.pointerId !== press?.id) return;
    const still = Math.hypot(ev.clientX - press.x, ev.clientY - press.y) < 24;
    press = null;
    if (pulled) return;
    // S vybranou kartou jde prstem po bojišti hledat místo, jinak je posun omyl.
    if (!still && app.chosen === null) return;
    const twice = ev.timeStamp - last.at < 350 && Math.hypot(ev.clientX - last.x, ev.clientY - last.y) < 30;
    last = { at: ev.timeStamp, x: ev.clientX, y: ev.clientY };
    point(ev.clientX, ev.clientY, { twice, slack: 8 });
  });
  scene.canvas.addEventListener('click', (ev) => {
    if (!finger && !pulled) point(ev.clientX, ev.clientY, { twice: ev.detail > 1, add: ev.shiftKey });
  });

  scene.canvas.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    if (!finger) cancel();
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
    if (!document.hidden) return;
    if (settings.autoPause && live()) togglePause(true); // telefon událost blur hlásit nemusí
    saveGame();
  });
  addEventListener('blur', () => { if (settings.autoPause && live()) togglePause(true); });
  addEventListener('pagehide', saveGame);
  addEventListener('pointerdown', () => audio.unlock(), { capture: true });
  addEventListener('pointerup', () => audio.unlock(), { capture: true }); // dotyk povolí zvuk až při zvednutí prstu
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
