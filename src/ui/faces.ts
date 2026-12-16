// Obrázky karet a postav, společné pro hru i přehledy v menu.
import { tr } from '../i18n.ts';
import { ADVISORS, CARDS, LEADERS, STYLES, cardText } from '../sim/data.ts';
import type { AdvisorKey, CardKey, LeaderKey, StyleKey } from '../sim/data.ts';
import { ADVISOR_LOOKS, LEADER_LOOKS, drawCardArt, drawCat } from './art.ts';
import type { Look } from './art.ts';
import { button, canvas, el } from './dom.ts';

export function cardFace(key: CardKey, up: boolean, hint = ''): HTMLButtonElement {
  const def = CARDS[key];
  const b = button('', `card ${def.type}${up ? ' up' : ''}`, () => undefined);
  const face = el('span', 'face');
  const [art, c] = canvas(131, 80);
  drawCardArt(c, key, 131, 80, up);
  face.append(art, el('span', 'name', def.name + (up ? ' +' : '')), el('span', 'text', cardText(key, up)));
  b.append(face, el('span', 'cost', String(def.cost)));
  if (def.style) b.append(styleTag(def.style));
  if (hint) b.append(el('span', 'key', hint));
  return b;
}

export function styleTag(s: StyleKey): HTMLElement {
  const tag = el('span', `style ${s}`, STYLES[s].name);
  tag.title = tr('Styl {0}: {1}', STYLES[s].name, STYLES[s].text.toLowerCase());
  return tag;
}

export function portrait(look: Look, size: number, k: number, y: number): HTMLCanvasElement {
  const [cv, c] = canvas(size, size);
  c.translate(size * 0.49, y);
  c.scale(k, k);
  drawCat(c, look, { t: 0.4 });
  return cv;
}

function personFace(look: Look, name: string, text: string): HTMLButtonElement {
  const b = button('', 'person', () => undefined);
  b.append(portrait(look, 110, 1.12, 106), el('b', '', name), el('span', '', text));
  return b;
}

export function advisorFace(a: AdvisorKey): HTMLButtonElement {
  const { name, text, style } = ADVISORS[a];
  const b = personFace(ADVISOR_LOOKS[a], name, text);
  if (style) b.querySelector('b')!.after(styleTag(style));
  return b;
}

export const leaderFace = (l: LeaderKey): HTMLButtonElement =>
  personFace(LEADER_LOOKS[l], LEADERS[l].name, `${LEADERS[l].skill}: ${LEADERS[l].text}`);
