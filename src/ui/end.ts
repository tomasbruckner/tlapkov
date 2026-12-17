// Okno po výhře nebo prohře.
import { plural, tr } from '../i18n.ts';
import { BOSSES, DECORS, LEADERS, LEVELS, UNLOCKS } from '../sim/data.ts';
import { finishGame, openLevels, townAt } from '../sim/progress.ts';
import { app, audio, dropGame, save, saveGame } from './app.ts';
import { celebrate } from './celebrate.ts';
import { showChallengeEnd } from './challenges.ts';
import { button, clock, el } from './dom.ts';
import { advisorFace, cardFace, leaderFace, trainingFace } from './faces.ts';
import { featNews } from './feats.ts';
import { addGame, describe } from './journal.ts';
import { showMenu } from './menu.ts';
import { backButton, esc, row, showPanel } from './panel.ts';
import { goOn, restart } from './session.ts';
import { LEADER_QUIPS } from './quips.ts';
import { keepStorage, settings } from './settings.ts';
import { starBar, starsText } from './stars.ts';
import { gap, summary, verdict } from './summary.ts';

/** Po výhře jde hrát dál. */
function onward(): HTMLElement {
  const b = button(tr('Bránit dál'), 'btn', () => { audio.click(); goOn(); });
  b.title = tr('Za každou druhou odraženou vlnu dostaneš hvězdičku');
  return b;
}

/** Co k tomu řekne vůdkyně. */
function lastWord(won: boolean): HTMLElement[] {
  if (!settings.quips) return [];
  const { leader } = app.game.setup;
  const lines = LEADER_QUIPS[leader][won ? 'won' : 'lost'];
  const p = el('p', 'quip', lines[Math.floor(Math.random() * lines.length)]);
  p.append(el('small', '', LEADERS[leader].name));
  return [p];
}

/** Vrací oslavu. Spustí se, až bude okno vidět. */
export function showEnd(): () => void {
  const record = describe(app.game, app.log);
  const { challenge } = app.game.setup;
  if (challenge) {
    app.started = false;
    dropGame();
    addGame(record);
    return showChallengeEnd(challenge, record, showMenu);
  }
  const won = app.game.phase === 'won';
  const closed = app.wonAt !== null; // výhra už se započítala, jen se znovu ukazuje, nebo se po ní hrálo dál
  if (!won || !closed) {
    addGame(record, app.wonAt);
    if (won) app.wonAt = record.at;
  }
  const { level } = app.game.setup;
  const opened = openLevels(app.progress);
  const last = { won: app.game.won, level, cleared: app.game.cleared, time: app.game.time };
  if (!closed) save(finishGame(app.progress, last));
  if (won) {
    // Dokud hráč nezačne novou hru, může se k téhle vrátit, i po zavření okna.
    saveGame();
  } else {
    app.started = false;
    dropGame();
  }
  void keepStorage(); // teď je o co přijít a hráč nikam nespěchá
  const newLevel = openLevels(app.progress) > opened ? openLevels(app.progress) : 0;
  const fresh = UNLOCKS.filter((u) => u.stars > app.starsBefore && u.stars <= app.progress.stars);
  const decors = DECORS.filter((d) => d.stars > app.starsBefore && d.stars <= app.progress.stars).map((d) => d.name);
  const { paws } = townAt(app.progress.stars);
  const sums = el('div', 'sums');
  for (const [n, label] of [
    [String(app.game.cleared), plural(app.game.cleared, 'odražená vlna', 'odražené vlny', 'odražených vln')],
    [String(app.game.stats.splats), tr('rozpláclé slizy')],
    [String(Math.floor(app.game.stats.earned)), tr('vydělané rybky')],
    [clock(app.game.time), tr('délka hry')],
  ]) {
    const d = el('div');
    d.append(el('b', '', n), label);
    sums.append(d);
  }
  const content = [
    el('h1', '', won ? tr('Tlapkov je zachráněný!') : tr('Radnice padla')),
    el('p', '', won
      ? app.game.bosses.map((b) => BOSSES[b].beaten).join(' ')
      : app.game.endless ? `${tr('Slizy prorazily až v {0}. vlně. Boss je poražený a výhra platí.', app.game.wave)} ${verdict(record)}`
      : `${verdict(record)} ${gap(record)} ${tr('Obyvatelky stihly utéct a město postaví znovu.')}`),
    ...lastWord(won),
    sums,
    el('h2', 'gain', `+${starsText(app.progress.stars - app.starsBefore)}`),
    starBar(),
    ...featNews(),
    ...(fresh.length ? [
      el('p', 'news', fresh.some((u) => u.kind !== 'leader')
        ? tr('Nově odemčeno. Od příští hry na to můžeš narazit:')
        : tr('Nově odemčeno. Vybereš si ji před novou hrou:')),
      row(...fresh.map((u) => {
        const face = u.kind === 'card' ? cardFace(u.key, false) : u.kind === 'advisor' ? advisorFace(u.key)
          : u.kind === 'training' ? trainingFace(u.key) : leaderFace(u.key);
        face.tabIndex = -1;
        face.classList.add('still');
        return face;
      })),
    ] : []),
    ...(decors.length ? [el('p', 'news', tr('Město má novou výzdobu: {0}', decors.join(', ')))] : []),
    ...(paws > townAt(app.starsBefore).paws ? [el('p', 'news', tr('Na praporu radnice přibyla zlatá tlapka.'))] : []),
    ...(newLevel ? [el('p', 'news', tr('Odemkl se stupeň obtížnosti {0}: {1}.', newLevel, LEVELS[newLevel - 1].text))] : []),
    ...(won ? [el('p', '', tr('Výhra už platí. Když budeš bránit dál, vlny porostou, dokud radnice nepadne.'))] : []),
    newLevel
      ? button(tr('Zkusit stupeň {0}', newLevel), 'btn main', () => { save({ ...app.progress, level: newLevel }); restart(); })
      : button(tr('Nová hra'), 'btn main', () => restart()),
    ...(won ? [onward()] : []),
    button(tr('Souhrn hry'), 'btn', () => {
      audio.click();
      showPanel(el('h2', '', tr('Souhrn hry')), summary(record), backButton(() => showPanel(...content)));
    }),
    button(tr('Stejná hra znovu'), 'btn', () => restart(app.game.seed, app.game.setup)),
    esc(button(tr('Do menu'), 'btn', () => { audio.click(); showMenu(); })),
  ];
  const panel = showPanel(...content);
  return () => { if (!won || !closed) celebrate(panel, won); };
}
