// Okno před novou hrou.
import { plural, tr } from '../i18n.ts';
import { LEADERS, LEADER_KEYS, LEVELS, UNLOCKS } from '../sim/data.ts';
import { WAVE_COUNT } from '../sim/encounters.ts';
import { hasLeader, openCards, openLevels, toggleCard, winStars } from '../sim/progress.ts';
import type { Progress } from '../sim/progress.ts';
import { app, audio, save } from './app.ts';
import { LEADER_LOOKS } from './art.ts';
import { touch } from './device.ts';
import { button, clock, el, put } from './dom.ts';
import { portrait } from './faces.ts';
import { levelText } from './hud.ts';
import { backButton, showPanel } from './panel.ts';
import { cardPool } from './pool.ts';
import { start } from './session.ts';
import { starBar, starsText, unlockChip } from './stars.ts';

function showPool(toMenu: () => void): void {
  showPanel(
    el('h2', '', tr('Karty v nabídkách')),
    el('p', '', tr('Odemčené karty, které nechceš potkávat, můžeš kliknutím vypnout. Ostatní pak budou chodit častěji.')),
    cardPool(app.progress, (key) => { audio.click(); save(toggleCard(app.progress, key)); }),
    backButton(() => showSetup(toMenu)),
  );
}

/** Před novou hrou: postup, volba vůdkyně a stupně obtížnosti. */
export function showSetup(toMenu: () => void, focus = '.main'): void {
  const pick = (part: Partial<Progress>, from: string) => {
    audio.click();
    save({ ...app.progress, ...part });
    showSetup(toMenu, from);
  };

  const records = el('p', 'records', !app.progress.games
    ? tr('Zatím žádná dohraná hra')
    : [
      `${app.progress.games} ${plural(app.progress.games, 'hra', 'hry', 'her')}`,
      `${app.progress.wins} ${plural(app.progress.wins, 'výhra', 'výhry', 'výher')}`,
      ...(app.progress.fastest ? [tr('nejrychlejší výhra {0}', clock(app.progress.fastest))] : []),
      // Po výhře je to zajímavé až v nekonečném režimu.
      ...(!app.progress.fastest || app.progress.bestWave > WAVE_COUNT ? [tr('nejdál {0}. vlna', app.progress.bestWave)] : []),
    ].join(', '));

  const detail = el('p', 'detail', touch ? tr('Klepni na obrázek a uvidíš, co umí.') : tr('Najeď na obrázek a uvidíš, co umí.'));
  const unlocks = el('div', 'unlocks');
  // Jen nejbližší odměny, ať se okno vejde na obrazovku. Všechny jsou v Kdo je kdo.
  const soon = UNLOCKS.filter((u) => u.stars > app.progress.stars).slice(0, 6);
  unlocks.append(...soon.map((u) => unlockChip(u, (text) => put(detail, text))));

  const levels = el('div', 'levels');
  LEVELS.forEach((_, i) => {
    const n = i + 1;
    const b = button(String(n), 'level', () => pick({ level: n }, `.level:nth-child(${n})`));
    b.disabled = n > openLevels(app.progress);
    b.title = b.disabled ? tr('Odemkneš výhrou na stupni {0}', i) : levelText(n);
    b.setAttribute('aria-pressed', String(n === app.progress.level));
    levels.append(b);
  });
  const rules = el('ul', 'mods');
  for (const l of LEVELS.slice(app.progress.level > 1 ? 1 : 0, app.progress.level)) rules.append(el('li', '', l.text));
  rules.append(el('li', '', tr('Za výhru navíc {0}', starsText(winStars(app.progress.level)))));
  const open = openLevels(app.progress);
  if (open < LEVELS.length) rules.append(el('li', 'locked', tr('Stupeň {0} odemkneš výhrou na stupni {1}', open + 1, open)));

  const leaders = el('div', 'leaders');
  LEADER_KEYS.forEach((key, i) => {
    const l = LEADERS[key];
    const b = button('', 'leader', () => pick({ leader: key }, `.leader:nth-child(${i + 1})`));
    const has = hasLeader(app.progress, key);
    const text = el('span');
    text.append(el('b', '', l.name), el('small', '', has
      ? `${l.skill}: ${l.text}`
      : tr('Odemkneš za {0}', starsText(UNLOCKS.find((u) => u.key === key)!.stars))));
    b.append(portrait(LEADER_LOOKS[key], 64, 0.66, 61), text);
    b.disabled = !has;
    b.setAttribute('aria-pressed', String(key === app.progress.leader));
    leaders.append(b);
  });

  const col = (title: string, ...items: Node[]) => {
    const d = el('section');
    d.append(el('h3', '', title), ...items);
    return d;
  };
  const choices = el('div', 'choices');
  choices.append(col(tr('Obtížnost'), levels, rules), col(tr('Vůdkyně'), leaders));
  const panel = showPanel(
    el('h2', '', tr('Nová hra')), records, starBar(), ...(soon.length ? [unlocks, detail] : []), choices,
    ...(app.started && app.game.phase !== 'won' ? [el('p', 'news', tr('Rozehraná hra se začátkem nové zahodí.'))] : []),
    button(tr('Začít hru'), 'btn main', () => { audio.click(); start(); }),
    ...(openCards(app.progress.stars).length ? [button(tr('Karty v nabídkách'), 'btn', () => { audio.click(); showPool(toMenu); })] : []),
    backButton(toMenu, 'btn'),
  );
  panel.classList.add('home');
  panel.querySelector<HTMLButtonElement>(focus)?.focus({ preventScroll: true });
}
