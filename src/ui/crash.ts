// Co se stane, když hra narazí na chybu.
import { tr } from '../i18n.ts';
import { reportBox } from './about.ts';
import { app, dropGame } from './app.ts';
import { button, el } from './dom.ts';
import { toast } from './feedback.ts';
import { addFault } from './journal.ts';
import { showPanel } from './panel.ts';

/** Rozehraná hra do hlášení. Když ani uložit nejde, aspoň číslo hry. */
export function gameState(): unknown {
  try {
    return { log: app.log, ...app.game.save() };
  } catch {
    return { log: app.log, seed: app.game.seed, setup: app.game.setup };
  }
}

/** Chyba v průběhu hry. Uložená hra je nejvýš pár sekund stará a zůstává, jak byla. */
export function crash(e: unknown): void {
  addFault(e);
  if (app.crashed) return;
  app.crashed = true;
  const { text, copy } = reportBox(gameState());
  const saved = app.started;
  app.started = app.running = false;
  showPanel(
    el('h2', '', tr('Něco se pokazilo')),
    el('p', '', saved
      ? tr('Hra se zastavila, ale je uložená. Po obnovení stránky v ní můžeš pokračovat. Pomůže, když pošleš tohle hlášení.')
      : tr('Hra se zastavila. Obnov stránku. Pomůže, když pošleš tohle hlášení.')),
    text, button(tr('Obnovit stránku'), 'btn main', () => location.reload()), copy,
    // Kdyby chybu způsobovala sama uložená hra, jinak by se z ní hráč nedostal.
    ...(saved ? [button(tr('Zahodit hru'), 'btn', () => { dropGame(); location.reload(); })] : []),
  );
  copy.classList.remove('main');
}

/** Chyby mimo průběh hry, třeba po kliknutí. Hra běží dál, jen se zapíšou. */
export function catchErrors(): void {
  addEventListener('error', (ev) => {
    if (ev.filename && !ev.filename.startsWith(location.origin)) return; // rozšíření prohlížeče
    addFault(ev.error ?? ev.message);
    toast(tr('Něco se pokazilo. Hlášení najdeš v nastavení'));
  });
  addEventListener('unhandledrejection', (ev) => addFault(ev.reason));
}
