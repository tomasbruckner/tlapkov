// Výzvy na obrazovce: přehled v menu, podrobnosti před začátkem a okno po skončení.
import { plural, tr } from '../i18n.ts';
import { CHALLENGES, CHALLENGE_KEYS, challengeSetup, modsOf } from '../sim/challenges.ts';
import type { ChallengeKey } from '../sim/challenges.ts';
import { LEADERS } from '../sim/data.ts';
import { variants } from '../sim/encounters.ts';
import { addChallenge } from '../sim/progress.ts';
import { app, audio, save } from './app.ts';
import { LEADER_LOOKS, paw } from './art.ts';
import { celebrate } from './celebrate.ts';
import { button, canvas, clock, el } from './dom.ts';
import { portrait } from './faces.ts';
import { slimeList } from './hud.ts';
import type { Played } from './journal.ts';
import { backButton, esc, showPanel } from './panel.ts';
import { newPrizes, prizeRow } from './prizes.ts';
import { startChallenge } from './session.ts';
import { deckChips, gap, summary, verdict } from './summary.ts';

type ToMenu = () => void;

const count = (): string => tr('{0} z {1}', app.progress.challenges.length, CHALLENGE_KEYS.length);

/** Popisek do menu. */
export const challengesBadge = (): string => (app.progress.challenges.length ? count() : '');

/** Přehled všech výzev a výzdoby za ně. */
export function showChallenges(toMenu: ToMenu): void {
  const list = el('div', 'challenges');
  for (const key of CHALLENGE_KEYS) {
    const { name, text, leader } = CHALLENGES[key];
    const done = app.progress.challenges.includes(key);
    const b = button('', `challenge${done ? ' done' : ''}`, () => { audio.click(); showChallenge(key, toMenu); });
    const words = el('span');
    words.append(el('b', '', name), el('span', '', text));
    const [mark, c] = canvas(34, 34);
    mark.className = 'mark';
    mark.setAttribute('role', 'img');
    mark.setAttribute('aria-label', mark.title = done ? tr('Splněná') : tr('Ještě nesplněná'));
    paw(c, 17, 18, 10, done ? '#b8412f' : 'rgba(255,243,220,.28)');
    b.append(portrait(LEADER_LOOKS[leader], 56, 0.58, 54), words, mark);
    list.append(b);
  }
  showPanel(
    el('h2', '', tr('Výzvy')),
    el('p', '', tr('Krátké hry s vlastními pravidly. Za každou splněnou přibude městu jedna ozdoba. Splněno {0}.', count())),
    prizeRow(app.progress, 'challenges'), list, backButton(toMenu),
  );
}

/** Co výzvu čeká: pravidlo, vlny a balíček. */
function showChallenge(key: ChallengeKey, toMenu: ToMenu): void {
  const { name, text, leader, deck, waves } = CHALLENGES[key];
  const { wavePeriod } = modsOf(challengeSetup(key));
  const part = (title: string, content: HTMLElement) => {
    const box = el('section');
    box.append(el('h3', '', title), content);
    return box;
  };
  const list = el('ol');
  waves.forEach((s, i) => {
    const [{ left, right }] = variants(s);
    const line = el('li');
    line.append(el('b', '', tr('{0}. vlna', i + 1)), slimeList(left), slimeList(right));
    list.append(line);
  });
  const info = el('div', 'challenge-info');
  info.append(
    part(tr('Co přijde zleva a zprava, další vždy za {0} s', wavePeriod), list),
    part(tr('Balíček, který se během hry nemění: {0}', `${deck.length} ${plural(deck.length, 'karta', 'karty', 'karet')}`), deckChips(deck)),
    part(LEADERS[leader].name, el('span', '', `${LEADERS[leader].skill}: ${LEADERS[leader].text}`)),
  );
  const wait = !app.started ? [] : [el('p', 'news', app.game.setup.challenge
    ? tr('Rozehraná výzva se začátkem nové zahodí.') : tr('Rozehraná hra na tebe počká v menu.'))];
  showPanel(
    el('h2', '', name), el('p', '', text), info, ...wait,
    button(tr('Začít výzvu'), 'btn main', () => { audio.click(); startChallenge(key); }),
    backButton(() => showChallenges(toMenu), 'btn'),
  ).querySelector<HTMLButtonElement>('.main')?.focus({ preventScroll: true });
}

/** Okno po výhře nebo prohře. Výzva se do postupu zapíše jen jako splněná. */
export function showChallengeEnd(key: ChallengeKey, record: Played, toMenu: ToMenu): () => void {
  const before = app.progress;
  const won = record.result === 'won';
  if (won) save(addChallenge(before, key));
  const prizes = newPrizes(before, app.progress);
  const again = button(tr('Zkusit znovu'), won ? 'btn' : 'btn main', () => startChallenge(key));
  const others = button(tr('Další výzvy'), won ? 'btn main' : 'btn', () => { audio.click(); showChallenges(toMenu); });
  const content = [
    el('h1', '', won ? tr('Výzva splněná!') : tr('Radnice padla')),
    el('p', '', won
      ? tr('{0}: Tlapkov odolal za {1}.', CHALLENGES[key].name, clock(record.time))
      : `${verdict(record)} ${gap(record)} ${CHALLENGES[key].text}`),
    ...(prizes.length ? [
      el('p', 'news', tr('Město má novou výzdobu: {0}', prizes.map((z) => z.name).join(', '))), prizeRow(app.progress, 'challenges'),
    ] : won ? [el('p', '', tr('Tuhle výzvu už máš splněnou z dřívějška, výzdoba za ni ve městě je.'))] : []),
    ...(won ? [others, again] : [again, others]),
    button(tr('Souhrn hry'), 'btn', () => {
      audio.click();
      showPanel(el('h2', '', tr('Souhrn hry')), summary(record), backButton(() => showPanel(...content)));
    }),
    esc(button(tr('Do menu'), 'btn', () => { audio.click(); toMenu(); })),
  ];
  const panel = showPanel(...content);
  return () => celebrate(panel, won);
}
