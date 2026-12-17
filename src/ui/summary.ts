// Souhrn po hře: která vlna a strana městu nejvíc ublížila, kdo dal nejvíc zranění a s čím hra skončila.
// Skládá se jen ze záznamu v deníku, stejný je tedy hned po hře i zpětně v Odehraných hrách.
import { plural, tr } from '../i18n.ts';
import { formName } from '../sim/branches.ts';
import { CARDS, LEADERS } from '../sim/data.ts';
import type { CardKey, LeaderKey, Side } from '../sim/data.ts';
import { ranking, worst } from '../sim/ledger.ts';
import type { Group, Ledger, Source } from '../sim/ledger.ts';
import { clock, el } from './dom.ts';
import type { Played } from './journal.ts';

/** Kolik nejlepších ukázat v každé skupině. */
const TOP = 3;

const whole = (n: number): number => (n > 0 ? Math.max(1, Math.round(n)) : 0);
const lives = (n: number): string => `${whole(n)} ${plural(whole(n), 'život', 'životy', 'životů')}`;
const from = (s: Side): string => (s === 0 ? tr('zleva') : tr('zprava'));

/** Proč hra dopadla, jak dopadla. U záznamu bez účtu prázdné. */
export function verdict(p: Pick<Played, 'result' | 'ledger'>): string {
  const l = p.ledger;
  if (!l) return '';
  const b = worst(l);
  if (!b) return l.since.time ? '' : tr('Slizy nevzaly městu ani jeden život.');
  if (p.result !== 'lost' || !b.hall) {
    if (b.hall && b.walls) return tr('Nejvíc ublížila {0}. vlna {1}: hradby přišly o {2} a radnice o {3}.', b.wave, from(b.side), lives(b.walls), lives(b.hall));
    return b.hall
      ? tr('Nejvíc ublížila {0}. vlna {1}: radnice přišla o {2}.', b.wave, from(b.side), lives(b.hall))
      : tr('Nejvíc ublížila {0}. vlna {1}: hradby přišly o {2}.', b.wave, from(b.side), lives(b.walls));
  }
  const said = tr('{0}. vlna {1} prorazila v {2} k radnici a vzala jí {3}.', b.wave, from(b.side), clock(b.at), lives(b.hall));
  if (!l.last || (l.last.wave === b.wave && l.last.side === b.side)) return said;
  return `${said} ${tr('Poslední ránu jí dala {0}. vlna {1}.', l.last.wave, from(l.last.side))}`;
}

/** Co v souhrnu chybí, protože hra začala ve verzi, která to ještě nepočítala. */
export function gap(p: Pick<Played, 'ledger'>): string {
  if (!p.ledger) return tr('Hra je ze starší verze, ztráty a zranění se v ní ještě nepočítaly.');
  const { time, hall } = p.ledger.since;
  if (!time) return '';
  const said = tr('Hra začala ve starší verzi, počítá se až od {0}.', clock(time));
  return hall >= 1 ? `${said} ${tr('Radnice do té doby přišla o {0}.', lives(hall))}` : said;
}

/** Karty na konci hry: kolikrát je v balíčku která. Vylepšené zvlášť, neznámé vynechá. */
export function deckList(deck: unknown): { key: CardKey; up: boolean; alt?: true; n: number }[] {
  const count = new Map<string, number>();
  for (const c of Array.isArray(deck) ? deck : []) count.set(c, (count.get(c) ?? 0) + 1);
  const order = Object.keys(CARDS);
  return [...count]
    .map(([c, n]) => ({ key: String(c).replace(/[+*]$/, '') as CardKey, up: /[+*]$/.test(String(c)), ...(String(c).endsWith('*') && { alt: true as const }), n }))
    .filter((c) => Object.hasOwn(CARDS, c.key))
    .sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key) || Number(a.up) - Number(b.up) || Number(!!a.alt) - Number(!!b.alt));
}

const part = (title: string, ...content: HTMLElement[]): HTMLElement => {
  const box = el('section');
  box.append(el('h3', '', title), ...content);
  return box;
};

/** Ztracené životy po vlnách, nahoře slizy zleva, dole zprava. */
function lossChart(l: Ledger, waves: number): HTMLElement {
  const top = worst(l);
  const most = Math.max(1, ...l.waves.flatMap((w) => [w.walls[0] + w.hall[0], w.walls[1] + w.hall[1]]));
  const n = Math.max(waves, l.waves.length);
  const grid = el('div', 'losses');
  grid.style.gridTemplateColumns = `auto repeat(${n}, minmax(34px, 1fr))`;
  for (const side of [0, 1] as const) {
    grid.append(el('span', 'side', side === 0 ? tr('Zleva') : tr('Zprava')));
    for (let i = 0; i < n; i++) {
      const cell = el('span', `loss${top?.wave === i + 1 && top.side === side ? ' worst' : ''}`);
      const walls = l.waves[i]?.walls[side] ?? 0;
      const hall = l.waves[i]?.hall[side] ?? 0;
      if (i < l.since.cleared) {
        cell.append(el('b', 'none', '?'));
        cell.title = tr('Z téhle vlny záznam není');
      } else {
        cell.append(el('b', walls + hall ? '' : 'none', String(whole(walls + hall))));
        for (const [what, lost] of [['hall', hall], ['walls', walls]] as const) {
          if (!lost) continue;
          const bar = el('i', what);
          bar.style.setProperty('--p', String(lost / most));
          cell.append(bar);
        }
        cell.title = tr('{0}. vlna {1}: hradby {2}, radnice {3}', i + 1, from(side), whole(walls), whole(hall));
      }
      cell.setAttribute('role', 'img');
      cell.setAttribute('aria-label', cell.title);
      grid.append(cell);
    }
  }
  grid.append(el('span', 'side', tr('Vlna')));
  for (let i = 1; i <= n; i++) grid.append(el('span', `no${top?.wave === i ? ' worst' : ''}`, String(i)));
  return grid;
}

const sourceName = (k: Source): string => (Object.hasOwn(LEADERS, k) ? LEADERS[k as LeaderKey].skill : CARDS[k as CardKey].name);

/** Nejlepší obránkyně, budovy a triky podle zranění. */
function damageTable(l: Ledger): HTMLElement {
  const groups = ranking(l);
  const most = Math.max(1, ...Object.values(groups).map((g) => g[0]?.n ?? 0));
  const box = el('div', 'best');
  for (const [key, title] of [
    ['obrana', tr('Obránkyně')], ['stavba', tr('Budovy')], ['trik', tr('Triky')], ['leader', tr('Vůdkyně')],
  ] as [Group, string][]) {
    const list = groups[key];
    if (key === 'leader' && !list.length) continue;
    const col = el('div');
    col.append(el('small', '', title));
    for (const s of list.slice(0, TOP)) {
      const line = el('span', 'who');
      const bar = el('i');
      bar.style.width = `${Math.max(2, s.n / most * 100)}%`;
      line.append(el('span', '', sourceName(s.key)), el('b', '', String(whole(s.n))), bar);
      col.append(line);
    }
    if (!list.length) col.append(el('span', 'none', tr('žádné zranění')));
    box.append(col);
  }
  return box;
}

export function deckChips(deck: unknown): HTMLElement {
  const box = el('div', 'chips');
  for (const c of deckList(deck)) box.append(el('span', c.up ? 'up' : '', `${c.n > 1 ? `${c.n}× ` : ''}${formName(c.key, c.up, c.alt)}`));
  return box;
}

/** Celý souhrn jedné hry. Nadpis a tlačítka přidá okno, které ho ukazuje. */
export function summary(p: Played): HTMLElement {
  const box = el('div', 'summary');
  const why = verdict(p);
  const missing = gap(p);
  if (why) box.append(el('p', 'why', why));
  if (missing) box.append(el('p', 'gap', missing));
  if (p.ledger) {
    const legend = el('small', 'legend');
    legend.append(el('i', 'hall'), tr('radnice'), el('i', 'walls'), tr('hradby'));
    const losses = part(tr('Ztracené životy'), lossChart(p.ledger, p.wave));
    losses.firstElementChild!.append(legend);
    box.append(losses, part(tr('Kdo dal nejvíc zranění'), damageTable(p.ledger)));
  }
  const cards = deckList(p.deck).reduce((n, c) => n + c.n, 0);
  if (cards) box.append(part(tr('Konečný balíček: {0}', `${cards} ${plural(cards, 'karta', 'karty', 'karet')}`), deckChips(p.deck)));
  return box;
}
