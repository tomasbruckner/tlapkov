// Hlavní menu a okna, do kterých se z něj chodí.
import { LANGS, LANG_KEY, lang, num, tr } from '../i18n.ts';
import { CHALLENGES } from '../sim/challenges.ts';
import { LEADERS } from '../sim/data.ts';
import { NEW_PROGRESS } from '../sim/progress.ts';
import { gameTitle, gamesTable, hasNews, newsList, newsRead, reportBox, versionText } from './about.ts';
import { app, audio, dropGame, save, saveGame, savedGame } from './app.ts';
import { UNIT_LOOKS, drawCat, drawSlime } from './art.ts';
import { backupButtons } from './backup-ui.ts';
import { challengesBadge, showChallenges } from './challenges.ts';
import { gameState } from './crash.ts';
import { touch } from './device.ts';
import { button, canvas, choice, el } from './dom.ts';
import { featsBadge, featsView } from './feats.ts';
import { glossary } from './glossary.ts';
import { forgetGuide, guideWanted } from './guide.ts';
import { games, wipeJournal } from './journal.ts';
import { backButton, esc, foot, showPanel } from './panel.ts';
import { resume, returnGame, start, startGuided } from './session.ts';
import { SPEEDS, change, settings, store } from './settings.ts';
import { showSetup } from './setup.ts';
import { starBar } from './stars.ts';
import { summary } from './summary.ts';
import { canFill, fillScreen } from './touch.ts';
import { waveText } from './wave.ts';

/** Ještě nehrál, nemá tedy před hrou z čeho vybírat. */
const newcomer = () => !app.progress.games && !app.progress.stars;

/** Kočka proti slizu, obrázek k menu a pravidlům. */
function poster(): HTMLCanvasElement {
  const [art, c] = canvas(230, 270);
  c.translate(85, 250);
  c.save();
  c.scale(2.5, 2.5);
  drawCat(c, UNIT_LOOKS.drapalka, { t: 0.4 });
  c.restore();
  c.translate(100, 8);
  c.scale(1.5, 1.5);
  drawSlime(c, 'zeleny', { t: 0.4, moving: false });
  return art;
}

/** Hlavní menu. Otevírá se po načtení, po hře a během ní. */
export function showMenu(note = ''): void {
  app.running = false;
  if (!app.started && app.aside !== null) returnGame(); // výzva skončila, na řadě je zase hra, která na ni čekala
  const item = (label: string, small: string, main: boolean, onClick: () => void) => {
    const b = button('', `btn${main ? ' main' : ''}`, () => { audio.click(); onClick(); });
    b.append(el('span', '', label));
    if (small) b.append(el('small', '', small));
    return b;
  };
  const list = el('nav', 'menu');
  if (app.started) {
    const { phase, lastWave, setup: { challenge, level, leader } } = app.game;
    const where = [phase === 'won' && !challenge ? tr('Po výhře můžeš bránit dál') : waveText(app.game, lastWave),
      ...(challenge ? [CHALLENGES[challenge].name] : [tr('stupeň {0}', level), LEADERS[leader].name])];
    list.append(esc(item(tr('Pokračovat'), where.join(', '), true, resume)));
  }
  list.append(
    // Dokud na výzvu čeká rozehraná hra, nejde začít nová, aby o ni hráč nepřišel.
    app.aside !== null ? item(tr('Zpět k odložené hře'), tr('vzdáš výzvu'), false, () => { returnGame(); showMenu(); })
      : item(tr('Nová hra'), '', !app.started, () => (!newcomer() ? showSetup(() => showMenu()) : guideWanted() ? startGuided() : start())),
    item(tr('Výzvy'), challengesBadge(), false, () => showChallenges(showMenu)),
    ...(games().length ? [item(tr('Odehrané hry'), '', false, showGames)] : []),
    item(tr('Úspěchy'), featsBadge(), false, showFeats),
    item(tr('Kdo je kdo'), '', false, showGlossary),
    item(tr('Jak se hraje'), '', false, () => showIntro()),
    item(tr('Nastavení'), '', false, showSettings),
    ...(canFill() ? [item(tr('Na celou obrazovku'), '', false, () => void fillScreen().then(() => showMenu()))] : []),
  );
  const text = el('div');
  text.append(
    el('h1', '', 'Tlapkov'),
    el('p', '', tr('Slizy se valí na městečko kočko-holek. Ubraň radnici 10 vln a poraz bosse, který přijde v té poslední.')),
    ...(note ? [el('p', 'news', note)] : []),
    list,
  );
  if (!newcomer()) text.append(starBar());
  else newsRead(); // komu je hra celá nová, nepotřebuje novinky
  const version = button(versionText(), 'version', () => { audio.click(); showNews(); });
  version.append(hasNews() ? el('b', '', tr('Co je nového')) : el('span', '', tr('Co je nového')));
  text.append(version);
  const box = el('div', 'start');
  box.append(poster(), text);
  showPanel(box).querySelector<HTMLButtonElement>('.main')?.focus({ preventScroll: true });
}

const back = (cls?: string) => backButton(() => showMenu(), cls);

function showGlossary(): void {
  showPanel(el('h2', '', tr('Kdo je kdo')), glossary(app.progress.stars, () => audio.click()), back());
}

function showFeats(): void {
  showPanel(el('h2', '', tr('Úspěchy')), ...featsView(), back());
}

function showNews(): void {
  newsRead();
  showPanel(el('h2', '', tr('Co je nového')), newsList(), back());
}

function showGames(): void {
  showPanel(el('h2', '', tr('Odehrané hry')), gamesTable((g) => {
    audio.click();
    showPanel(el('h2', '', gameTitle(g)), summary(g), backButton(showGames));
  }), back());
}

function showReport(): void {
  const { text, copy } = reportBox(app.started ? gameState() : null);
  showPanel(
    el('h2', '', tr('Hlášení chyby')),
    el('p', '', tr('Samo se nic neodesílá. Zkopíruj text a pošli ho s pár slovy o tom, co se stalo.')),
    text, copy, back('btn'),
  );
}

function showSettings(): void {
  const line = (label: string, control: HTMLElement, hint = '') => {
    const d = el('div', 'line');
    d.append(el('b', '', label), control);
    if (hint) d.append(el('small', '', hint));
    return d;
  };
  const volume = document.createElement('input');
  volume.type = 'range';
  volume.max = '100';
  volume.value = String(settings.muted ? 0 : Math.round(settings.volume * 100));
  volume.setAttribute('aria-label', tr('Hlasitost'));
  volume.oninput = () => change(volume.value === '0' ? { muted: true } : { muted: false, volume: Number(volume.value) / 100 });
  volume.onchange = () => audio.click();

  const wipe = button(tr('Smazat postup'), 'btn', () => {
    if (!wipe.classList.contains('sure')) {
      wipe.classList.add('sure');
      wipe.textContent = tr('Opravdu smazat všechno?');
      return;
    }
    app.started = false;
    app.aside = null;
    dropGame();
    wipeJournal();
    forgetGuide();
    save(NEW_PROGRESS);
    showMenu(tr('Postup je smazaný.'));
  });

  const box = el('div', 'settings');
  box.append(
    line(tr('Jazyk'), choice(Object.entries(LANGS), lang as string, (l) => {
      if (l === lang) return;
      store(LANG_KEY, l);
      saveGame();
      location.reload();
    })),
    line(tr('Hlasitost'), volume, touch ? '' : tr('Zvuk vypne i klávesa M.')),
    line(tr('Rychlost hry'), choice(SPEEDS.map((s) => [s, `${num(s)}×`]), settings.speed, (speed) => change({ speed })),
      touch ? '' : tr('Během hry ji změníš klávesou F.')),
    line(tr('Když přepneš jinam'), choice([[false, tr('Hra běží dál')], [true, tr('Hra se zastaví')]], settings.autoPause,
      (autoPause) => change({ autoPause }))),
    line(tr('Hlášky'), choice([[true, tr('Zapnuté')], [false, tr('Vypnuté')]], settings.quips, (quips) => change({ quips })),
      tr('Co obránkyně a vůdkyně občas prohodí.')),
    line(tr('Něco nefunguje?'), button(tr('Nahlásit chybu'), 'btn', () => { audio.click(); showReport(); }), versionText()),
    line(tr('Záloha postupu'), backupButtons({
      progress: app.progress, game: app.started ? savedGame() : null, audio, showPanel, showSettings, forget: () => { app.started = false; },
    }), tr('Pro jistotu, nebo na jiné zařízení.')),
    line(tr('Hvězdičky a odehrané hry'), wipe, tr('Ukládají se v tomhle prohlížeči.')),
  );
  showPanel(el('h2', '', tr('Nastavení')), box, back());
}

/** Pravidla hry v kostce a hra s průvodcem, i pro toho, kdo už hrál. */
function showIntro(): void {
  const how = el('ul', 'how');
  for (const [b, t] of [
    [tr('Hraj karty za rybky.'), touch ? tr('Klepni na kartu a pak na stranu, kam má jít, nebo ji tam přetáhni.') : tr('Klikni na kartu a pak na stranu, kam má jít, nebo ji tam přetáhni.')],
    ...(touch ? [[tr('Podrž prst.'), tr('Karta se zvětší a tlačítko nebo ukazatel řekne, co dělá.')]] : []),
    [tr('Nech někoho doma.'), tr('Volné obyvatelky platí daň, obránkyně ne.')],
    [tr('Hlídej obě strany.'), tr('Nahoře vidíš, odkud přijde další vlna. Obránkyně můžeš kdykoli přesunout. Tažením přes ně jich vybereš víc naráz.')],
    [tr('Vybírej cestu.'), tr('Po vlně často rozhodneš, která přijde příště. Těžší cesta má odměnu navíc.')],
    [tr('Drž se stylu.'), tr('Karty se stejným štítkem se navzájem posilují. Nabídka ti vždy jednu takovou přidá.')],
    [tr('Řiď si čas.'), touch ? tr('Tlačítkem nahoře hru zastavíš, když si chceš přečíst karty. Vedle něj je rychlost.') : tr('Mezerník hru zastaví, když si chceš přečíst karty. Klávesa F ji zrychlí nebo zpomalí.')],
    [tr('Sbírej hvězdičky.'), tr('Za každou odraženou vlnu je jedna, i když nakonec prohraješ. Odemykají nové karty a zdobí město.')],
  ]) {
    const li = el('li');
    li.append(el('b', '', b), ` ${t}`);
    how.append(li);
  }
  const text = el('div');
  text.append(el('h2', '', tr('Jak se hraje')), how);
  // Stejně jako v menu: dokud na výzvu čeká rozehraná hra, nejde začít nová.
  const buttons = [back('btn')];
  if (app.aside === null) {
    if (app.started && app.game.phase !== 'won') text.append(el('p', 'news', tr('Rozehraná hra se začátkem nové zahodí.')));
    buttons.unshift(button(tr('Hrát s průvodcem'), 'btn main', () => { audio.click(); startGuided(); }));
  }
  text.append(foot(...buttons));
  const box = el('div', 'start');
  box.append(poster(), text);
  showPanel(box).querySelector<HTMLButtonElement>('.main')?.focus({ preventScroll: true });
}
