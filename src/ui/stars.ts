// Hvězdičky a co se za ně odemyká.
import { plural, tr } from '../i18n.ts';
import { TRAININGS } from '../sim/branches.ts';
import { ADVISORS, CARDS, LEADERS, cardText } from '../sim/data.ts';
import type { Unlock } from '../sim/data.ts';
import { nextGoal, townAt } from '../sim/progress.ts';
import { app } from './app.ts';
import { ADVISOR_LOOKS, LEADER_LOOKS, drawCardArt, unitLook } from './art.ts';
import { button, canvas, el } from './dom.ts';
import { portrait, trainingText } from './faces.ts';

export const starsText = (n: number) => `${n} ${plural(n, 'hvězdička', 'hvězdičky', 'hvězdiček')}`;

function unlockInfo(u: Unlock): { kind: string; name: string; text: string } {
  if (u.kind === 'card') return { kind: tr('Karta'), name: CARDS[u.key].name, text: cardText(u.key, false).replace('\n', ' ') };
  if (u.kind === 'advisor') return { kind: tr('Rádkyně'), ...ADVISORS[u.key] };
  if (u.kind === 'training') return { kind: '', name: TRAININGS[u.key].name, text: trainingText(u.key) };
  const l = LEADERS[u.key];
  return { kind: tr('Vůdkyně'), name: l.name, text: `${tr('Jiný startovní balíček.')} ${l.skill}: ${l.text}` };
}

/** Kolik hvězdiček hráč má a kolik chybí k další odměně. */
export function starBar(): HTMLElement {
  const { from, to, unlock, decor } = nextGoal(app.progress.stars);
  const left = starsText(to - app.progress.stars);
  const box = el('div', 'starbar');
  const track = el('div', 'track');
  track.style.setProperty('--p', String((app.progress.stars - from) / (to - from)));
  const count = el('b', '', String(app.progress.stars));
  count.prepend(el('i', 'star'));
  count.title = starsText(app.progress.stars);
  box.append(count, track, el('span', '', unlock ? tr('Ještě {0} a odemkneš: {1}', left, unlockInfo(unlock).name)
    : decor ? tr('Ještě {0} a město ozdobí: {1}', left, decor)
      : tr('Ještě {0} a na praporu radnice bude {1}. zlatá tlapka', left, townAt(to).paws)));
  return box;
}

export function unlockChip(u: Unlock, show: (text: string) => void): HTMLElement {
  const info = unlockInfo(u);
  const b = button('', 'unlock', () => tell());
  const tell = () => show(`${info.kind} ${info.name}. ${info.text}`.trim());
  b.onmouseenter = b.onfocus = tell;
  if (u.kind === 'card') {
    const [art, c] = canvas(76, 56);
    drawCardArt(c, u.key, 76, 56);
    b.append(art);
  } else {
    const look = u.kind === 'advisor' ? ADVISOR_LOOKS[u.key]
      : u.kind === 'training' ? unitLook(TRAININGS[u.key].units[0], true) : LEADER_LOOKS[u.key];
    b.append(portrait(look, 56, 0.6, 54));
  }
  const price = el('small', '', String(u.stars));
  price.prepend(el('i', 'star'));
  b.append(el('span', '', u.kind === 'leader' ? info.name.split(' ').at(-1) : info.name), price);
  return b;
}
