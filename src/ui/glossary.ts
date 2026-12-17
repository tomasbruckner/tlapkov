// Kdo je kdo: přehled obránkyň, slizů, karet a rádkyň v menu.
import { num, plural, tr } from '../i18n.ts';
import { BRANCHES, formText, trainingOf } from '../sim/branches.ts';
import {
  ADVISOR_KEYS, CARDS, CARD_KEYS, ENEMIES, GEO, LEADER_KEYS, RULES, STYLES, STYLE_KEYS, UNITS, UNLOCKS, cardText, isUnit, slimeNote,
} from '../sim/data.ts';
import type { EnemyKey, UnitKey } from '../sim/data.ts';
import { STAGES, WAVE_COUNT, variants } from '../sim/encounters.ts';
import { UNIT_LOOKS } from './art.ts';
import { button, choice, el } from './dom.ts';
import { advisorFace, cardFace, leaderFace, portrait, styleTag } from './faces.ts';
import { slimeIcon } from './scene.ts';

export type Tab = 'units' | 'slimes' | 'cards' | 'people';

/** Tabulka se dvěma sloupci hodnot. Když jsou stejné, spojí je. */
function table(heads: string[], rows: [string, string, string?][]): HTMLElement {
  const t = el('table');
  if (heads.length) {
    const line = el('tr');
    line.append(el('th'), ...heads.map((h) => el('th', '', h)));
    t.append(line);
  }
  for (const [label, a, b] of rows) {
    const line = el('tr');
    line.append(el('th', '', label), el('td', '', a));
    if (heads.length > 1) {
      if (b === undefined || b === a) (line.lastChild as HTMLTableCellElement).colSpan = 2;
      else line.append(el('td', '', b));
    }
    t.append(line);
  }
  return t;
}

function entry(art: HTMLElement, name: string, extra: HTMLElement[], note: string, info: HTMLElement): HTMLElement {
  const box = el('article', 'entry');
  const head = el('h3', '', name);
  const text = el('div');
  text.append(head, ...extra);
  if (note) text.append(el('p', '', note));
  text.append(info);
  box.append(art, text);
  return box;
}

/** Štítek u toho, co hráč ještě nemá odemčené. */
function lockTag(key: string, stars: number): HTMLElement[] {
  const u = UNLOCKS.find((x) => x.key === key);
  if (!u || u.stars <= stars) return [];
  const tag = el('span', 'lock', String(u.stars));
  tag.prepend(el('i', 'star'));
  tag.title = tr('Odemkneš za {0}', `${u.stars} ${plural(u.stars, 'hvězdička', 'hvězdičky', 'hvězdiček')}`);
  return [tag];
}

function unitEntry(key: UnitKey, stars: number): HTMLElement {
  const u = UNITS[key];
  const card = CARDS[key];
  const up = card.value[1];
  const both = (f: (mul: number) => string): [string, string] => [f(1), f(up)];
  const rows: [string, string, string?][] = [
    [tr('Cena'), tr('{0} rybek', card.cost)],
    [tr('Životy'), ...both((m) => String(Math.round(u.hp * m)))],
  ];
  if (u.heal) rows.push([tr('Léčení'), ...both((m) => `${num(u.heal * m)}/s`)]);
  if (u.atk) {
    rows.push([tr('Útok'), ...both((m) => (u.period === 1 ? `${num(u.atk * m)}/s` : tr('{0} za {1} s', num(u.atk * m), num(u.period))))]);
  }
  rows.push([tr('Místo'), u.front ? tr('přední řada') : tr('za hradbou')]);
  const special = u.stray || u.pack || u.spell || u.greed || u.haste || u.targets > 1;
  const second = el('p', 'second');
  second.append(el('b', '', tr('Druhá větev: {0}', BRANCHES[key].name)), ...lockTag(trainingOf(key), stars), el('span', '', formText(key, true, true)));
  const info = el('div');
  info.append(table([tr('základní'), tr('vylepšená')], rows), second);
  return entry(
    portrait(UNIT_LOOKS[key], 92, 0.94, 88), card.name,
    [...(card.style ? [styleTag(card.style)] : []), ...lockTag(key, stars)],
    special ? cardText(key, false).split('\n')[0] : '',
    info,
  );
}

/** Ve které vlně se sliz může objevit poprvé. Malé slizy přicházejí s dělivými. */
function firstWave(key: EnemyKey): number {
  const seek = key === 'maly' ? 'delivy' : key;
  return 1 + STAGES.findIndex((s) => variants(s)
    .some((w) => [...w.left, ...w.right].some(([k]) => k === seek)));
}

function slimeEntry(key: EnemyKey): HTMLElement {
  const e = ENEMIES[key];
  const first = firstWave(key);
  const at = (base: number, wave: number) => num(Math.round(base * (1 + RULES.waveGrowth * (wave - 1))));
  const waves = first === WAVE_COUNT ? [first] : [first, WAVE_COUNT];
  const row = (label: string, base: number): [string, string, string?] =>
    [label, at(base, waves[0]), waves[1] ? at(base, waves[1]) : undefined];
  const art = slimeIcon(key, 92);
  art.style.width = art.style.height = '';
  return entry(art, e.name, [], slimeNote(key), table(waves.map((w) => tr('{0}. vlna', w)), [
    row(tr('Životy'), e.hp),
    row(tr('Útok za sekundu'), e.atk),
    [tr('K hradbě dojde za'), tr('{0} s', Math.round((GEO.spawn - GEO.walls[0] - GEO.contact) / e.speed))],
  ]));
}

/** Naplní okno přehledem a vrátí ho. `stars` rozhoduje, co je ještě zamčené. */
export function glossary(stars: number, click: () => void, start: Tab = 'units'): HTMLElement {
  const box = el('div', 'glossary');
  const body = el('div', 'entries');
  let form = 0; // 0 základní, 1 vylepšené, 2 druhá větev
  const show = (tab: Tab) => {
    body.className = `entries ${tab}`;
    body.scrollTop = 0;
    if (tab === 'units') body.replaceChildren(...CARD_KEYS.filter(isUnit).map((k) => unitEntry(k as UnitKey, stars)));
    else if (tab === 'slimes') {
      body.replaceChildren(
        el('p', '', tr('Slizy s každou vlnou sílí. Na vyšších stupních obtížnosti jsou ještě o něco silnější.')),
        el('p', '', tr('Z rozpláclého slizu zbude na {0} s loužička. Ostatní slizy v ní lezou i útočí o {1} % pomaleji.', RULES.puddleSeconds, Math.round((1 - RULES.puddleSlow) * 100))),
        ...(Object.keys(ENEMIES) as EnemyKey[]).map(slimeEntry),
      );
    } else if (tab === 'cards') {
      const styles = el('div', 'legend');
      for (const s of STYLE_KEYS) {
        const item = el('span');
        item.append(styleTag(s), ` ${STYLES[s].text}`);
        styles.append(item);
      }
      const order = ['eko', 'stavba', 'obrana', 'trik'];
      const cards = CARD_KEYS.filter((k) => form < 2 || isUnit(k)).sort((a, b) => order.indexOf(CARDS[a].type) - order.indexOf(CARDS[b].type));
      body.replaceChildren(
        styles,
        button([tr('Ukázat vylepšené'), tr('Ukázat druhou větev'), tr('Ukázat základní')][form], 'btn small', () => { click(); form = (form + 1) % 3; show('cards'); }),
        ...cards.map((k) => still(cardFace(k, form > 0, '', form === 2), form === 2 && isUnit(k) ? trainingOf(k) : k)),
      );
    } else {
      body.replaceChildren(
        ...LEADER_KEYS.map((k) => still(leaderFace(k), k)), ...ADVISOR_KEYS.map((k) => still(advisorFace(k), k)),
      );
    }
  };
  const still = (face: HTMLElement, key: string) => {
    face.tabIndex = -1;
    face.classList.add('still');
    face.append(...lockTag(key, stars));
    return face;
  };
  box.append(choice<Tab>([
    ['units', tr('Obránkyně')], ['slimes', tr('Slizy')], ['cards', tr('Karty')], ['people', tr('Vůdkyně a rádkyně')],
  ], start, (t) => { click(); show(t); }), body);
  show(start);
  return box;
}
