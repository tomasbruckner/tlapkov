// Telefon a tablet: pozná dotykové zařízení, požádá o otočení a umí celou obrazovku.
import { tr } from '../i18n.ts';
import { paw } from './art.ts';
import { canvas, el, button } from './dom.ts';
import { touch } from './device.ts';

const root = () => document.documentElement;

/** Jde hru zvětšit přes celou obrazovku? Na iPhonu ne. */
export const canFill = (): boolean => touch && document.fullscreenEnabled === true && !document.fullscreenElement;

/** Schová lištu prohlížeče, která telefonu na šířku bere pětinu výšky, a podrží hru na šířku. */
export async function fillScreen(): Promise<void> {
  try {
    await root().requestFullscreen({ navigationUI: 'hide' });
    await (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape');
  } catch { /* prohlížeč to nedovolil, hraje se dál s lištou */ }
}

/** Výzva k otočení. Ukazuje ji touch.css, když je telefon na výšku. `stop` mezitím zastaví hru. */
export function initTurn(stop: () => void): void {
  const box = el('div');
  box.id = 'turn';
  box.setAttribute('role', 'status');
  const [art, c] = canvas(120, 120);
  c.lineWidth = 5;
  c.strokeStyle = '#fff3dc';
  c.fillStyle = '#5b3a63';
  c.beginPath();
  c.roundRect(34, 12, 52, 96, 10);
  c.fill();
  c.stroke();
  paw(c, 60, 62, 15, '#ffc94d');
  box.append(
    art, el('h2', '', tr('Otoč telefon na šířku')),
    el('p', '', tr('Na výšku se bojiště nevejde. Hra zatím počká.')),
    el('p', 'small', tr('Když se obraz neotočí, vypni v telefonu zámek otáčení.')),
  );
  if (canFill()) box.append(button(tr('Na celou obrazovku'), 'btn main', () => void fillScreen()));
  document.body.append(box);

  const upright = matchMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 560px)');
  const check = () => { if (upright.matches) stop(); };
  upright.addEventListener('change', check);
  check();
}
