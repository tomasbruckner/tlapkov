// Výběr odemčených karet, které se mají objevovat v nabídkách.
import { tr } from '../i18n.ts';
import type { CardKey } from '../sim/data.ts';
import { openCards } from '../sim/progress.ts';
import type { Progress } from '../sim/progress.ts';
import { el } from './dom.ts';
import { cardFace } from './faces.ts';

/** Řada odemčených karet. Kliknutím se karta vypne, nebo zase zapne. */
export function cardPool(p: Progress, onToggle: (key: CardKey) => void): HTMLElement {
  const box = el('div', 'entries pool');
  const off = new Set(p.off);
  for (const key of openCards(p.stars)) {
    const b = cardFace(key, false);
    const state = el('span', 'state', tr('Vypnutá'));
    b.append(state);
    const show = () => {
      b.setAttribute('aria-pressed', String(!off.has(key)));
      state.hidden = !off.has(key);
    };
    b.onclick = () => {
      if (!off.delete(key)) off.add(key);
      onToggle(key);
      show();
    };
    show();
    box.append(b);
  }
  return box;
}
