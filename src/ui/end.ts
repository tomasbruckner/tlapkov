// Okno po výhře nebo prohře.
import { plural, tr } from '../i18n.ts';
import { BOSSES, DECORS, LEVELS, UNLOCKS } from '../sim/data.ts';
import { finishGame, openLevels, townAt } from '../sim/progress.ts';
import { app, audio, dropGame, save } from './app.ts';
import { showChallengeEnd } from './challenges.ts';
import { button, clock, el } from './dom.ts';
import { advisorFace, cardFace, leaderFace } from './faces.ts';
import { featNews } from './feats.ts';
import { addGame, describe } from './journal.ts';
import { showMenu } from './menu.ts';
import { backButton, esc, row, showPanel } from './panel.ts';
import { restart } from './session.ts';
import { keepStorage } from './settings.ts';
import { starBar, starsText } from './stars.ts';
import { gap, summary, verdict } from './summary.ts';

export function showEnd(): void {
  app.started = false;
  dropGame();
  const record = describe(app.game, app.log);
  addGame(record);
  if (app.game.setup.challenge) return showChallengeEnd(app.game.setup.challenge, record, showMenu);
  const won = app.game.phase === 'won';
  const { level } = app.game.setup;
  const opened = openLevels(app.progress);
  const last = { won, level, cleared: app.game.cleared, time: app.game.time };
  save(finishGame(app.progress, last));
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
      : `${verdict(record)} ${gap(record)} ${tr('Obyvatelky stihly utéct a město postaví znovu.')}`),
    sums,
    el('h2', 'gain', `+${starsText(app.progress.stars - app.starsBefore)}`),
    starBar(),
    ...featNews(),
    ...(fresh.length ? [
      el('p', 'news', fresh.some((u) => u.kind !== 'leader')
        ? tr('Nově odemčeno. Od příští hry na to můžeš narazit v nabídkách:')
        : tr('Nově odemčeno. Vybereš si ji před novou hrou:')),
      row(...fresh.map((u) => {
        const face = u.kind === 'card' ? cardFace(u.key, false) : u.kind === 'advisor' ? advisorFace(u.key) : leaderFace(u.key);
        face.tabIndex = -1;
        face.classList.add('still');
        return face;
      })),
    ] : []),
    ...(decors.length ? [el('p', 'news', tr('Město má novou výzdobu: {0}', decors.join(', ')))] : []),
    ...(paws > townAt(app.starsBefore).paws ? [el('p', 'news', tr('Na praporu radnice přibyla zlatá tlapka.'))] : []),
    ...(newLevel ? [el('p', 'news', tr('Odemkl se stupeň obtížnosti {0}: {1}.', newLevel, LEVELS[newLevel - 1].text))] : []),
    newLevel
      ? button(tr('Zkusit stupeň {0}', newLevel), 'btn main', () => { save({ ...app.progress, level: newLevel }); restart(); })
      : button(tr('Nová hra'), 'btn main', () => restart()),
    button(tr('Souhrn hry'), 'btn', () => {
      audio.click();
      showPanel(el('h2', '', tr('Souhrn hry')), summary(record), backButton(() => showPanel(...content)));
    }),
    button(tr('Stejná hra znovu'), 'btn', () => restart(app.game.seed, app.game.setup)),
    esc(button(tr('Do menu'), 'btn', () => { audio.click(); showMenu(); })),
  ];
  showPanel(...content);
}
