// Krátké zprávy hráči přes bojiště.
import { tr } from '../i18n.ts';
import { audio } from './app.ts';
import { $ } from './dom.ts';

export function report(no: string | null): void {
  if (no) refuse(no);
  else audio.click();
}

export function refuse(text: string): void {
  audio.deny();
  toast(tr(text));
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
export function toast(text: string): void {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1500);
}

export function banner(text: string): void {
  const b = $('banner');
  b.textContent = text;
  b.classList.remove('show');
  void b.offsetWidth; // restart animace
  b.classList.add('show');
}
