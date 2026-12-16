import '@fontsource-variable/baloo-2';
import './style.css';
import { LANGS, LANG_KEY, lang, num, plural, tr } from '../i18n.ts';
import { STEP } from '../sim/bot.ts';
import {
  ADVISORS, BOSSES, CARDS, DECORS, ENEMIES, LEADERS, LEADER_KEYS, LEVELS, RULES, STYLE_KEYS, UNLOCKS, cardText,
} from '../sim/data.ts';
import type { Side, Unlock } from '../sim/data.ts';
import { EVENTS, REWARDS, WAVE_COUNT } from '../sim/encounters.ts';
import type { Group } from '../sim/encounters.ts';
import { Game } from '../sim/game.ts';
import type { Card, Choice, GameEvent, Path, Setup, Target } from '../sim/game.ts';
import {
  NEW_PROGRESS, addWaves, finishGame, hasLeader, nextGoal, openLevels, parseProgress, townAt, unlockedKeys, winStars,
} from '../sim/progress.ts';
import type { Progress } from '../sim/progress.ts';
import { gamesTable, hasNews, newsList, newsRead, reportBox, versionText } from './about.ts';
import { ADVISOR_LOOKS, LEADER_LOOKS, UNIT_LOOKS, drawCardArt, drawCat, drawEvent, drawSlime, fish } from './art.ts';
import { Audio } from './audio.ts';
import { backupEntries, openBackup, packBackup } from './backup.ts';
import type { Opened } from './backup.ts';
import { $, button, canvas, choice, clock, el, put } from './dom.ts';
import { advisorFace, cardFace, leaderFace, portrait, styleTag } from './faces.ts';
import { glossary } from './glossary.ts';
import { addFault, addGame, describe, entry, games, wipeJournal } from './journal.ts';
import { Scene, slimeIcon } from './scene.ts';
import { GAME, SAVE, SPEEDS, change, keepStorage, read, settings, store, storeAll } from './settings.ts';
import { steadyTicker } from './ticker.ts';

store(LANG_KEY, lang); // ať se jazyk nezmění, až přibude uložený postup

// Texty přímo v index.html jsou česky, přeloží se jednou při načtení.
document.documentElement.lang = lang;
for (const e of document.body.querySelectorAll('*')) {
  for (const a of ['title', 'aria-label']) if (e.hasAttribute(a)) e.setAttribute(a, tr(e.getAttribute(a)!));
  for (const n of e.childNodes) {
    if (n.nodeType === Node.TEXT_NODE && n.nodeValue!.trim()) n.nodeValue = tr(n.nodeValue!.trim());
  }
}

const scene = new Scene($<HTMLCanvasElement>('stage'));
const audio = new Audio();

const RESTORED = 'restored'; // značka, která přežije obnovení stránky po nahrání zálohy
let progress = parseProgress(read(SAVE));
scene.town = townAt(progress.stars);
let starsBefore = progress.stars; // stav na začátku hry, podle něj se pozná, co přibylo
let credited = 0; // za kolik odražených vln už jsou hvězdičky připsané
let log: string[] = []; // deník rozehrané hry
let crashed = false; // chyba v průběhu hry, už se nic neposouvá ani neukládá

// Číslo z adresy platí jen pro první hru, „Nová hra“ má být opravdu nová.
let urlSeed = Number(new URLSearchParams(location.search).get('seed')) || undefined;
let game = newGame(urlSeed);
let started = false; // je rozehraná hra, ke které se dá z menu vrátit
let restored = false; // rozehraná hra je z minula, hráč se v ní musí nejdřív rozkoukat
let running = false; // hra běží (menu je zavřené)
let paused = false;
let browsing = false; // prohlíží balíček
let chosen: number | null = null; // vybraná karta
let picked = new Set<number>(); // vybrané obránkyně
let hover: number | null = null;
let shownChoice: Choice | null = null;
let ended = false;

function newGame(seed = Math.floor(Math.random() * 1e6) + 1, setup?: Setup): Game {
  return new Game(seed, setup ?? { level: progress.level, leader: progress.leader, unlocked: unlockedKeys(progress) });
}

function save(p: Progress): void {
  progress = p;
  scene.town = townAt(p.stars);
  store(SAVE, JSON.stringify(p));
}

const savedGame = () => ({ starsBefore, credited, log, state: game.save() });

/** Uloží rozehranou hru, aby se k ní šlo vrátit i po zavření prohlížeče. */
function saveGame(): void {
  if (started) store(GAME, JSON.stringify(savedGame()));
}

/** Načte rozehranou hru z minula. Vrátí false, když žádná není nebo nejde načíst. */
function loadGame(): boolean {
  try {
    const raw = JSON.parse(read(GAME) ?? 'null');
    const old = raw && Game.load(raw.state);
    if (!old) return false;
    game = old;
    credited = Number.isInteger(raw.credited) ? raw.credited : old.cleared;
    starsBefore = Number.isInteger(raw.starsBefore) ? raw.starsBefore : progress.stars;
    log = Array.isArray(raw.log) ? raw.log.map(String) : [];
    return true;
  } catch {
    return false;
  }
}

/** Zapíše do deníku, co se stalo nebo co si hráč vybral. Klíče místo jmen, aby nezáležel jazyk. */
const note = (text: string) => { log.push(entry(game, text)); };

const live = () => running && !paused && !browsing && game.phase === 'play';

// ---------- Karty ----------

/** Kolik karta s proměnlivým účinkem dá právě teď. */
function nowText(card: Card): string {
  const now = game.now(card);
  if (!now) return '';
  return tr('Teď {0}', (now.gold ? '+' : '') + num(now.n));
}

const handEls = new Map<number, HTMLButtonElement>();

function syncHand(): void {
  const box = $('hand');
  const ids = game.hand.map((c) => c.id);
  for (const [id, e] of handEls) {
    if (ids.includes(id)) continue;
    e.remove();
    handEls.delete(id);
    if (chosen === id) chosen = null;
  }
  game.hand.forEach((card, i) => {
    let e = handEls.get(card.id);
    if (!e) {
      e = cardFace(card.key, card.up, String(i + 1));
      e.classList.add('new');
      if (card.loan) e.classList.add('loan');
      if (game.now(card)) e.append(el('span', 'now'));
      e.style.animationDelay = `${i * 35}ms`;
      e.addEventListener('pointerdown', (ev) => startDrag(ev, card));
      // Klávesnice: Enter na kartě. Myš řeší startDrag.
      e.addEventListener('click', (ev) => { if (ev.detail === 0) useCard(card); });
      handEls.set(card.id, e);
    }
    // Karta se mohla při dobrání hned vrátit, pořadí proto hlídáme u každé.
    if (box.children[i] !== e) box.insertBefore(e, box.children[i] ?? null);
    put(e.querySelector('.key')!, String(i + 1));
    put(e.querySelector('.cost')!, String(game.cost(card)));
    e.classList.toggle('sale', !card.loan && game.cost(card) < CARDS[card.key].cost);
    const now = e.querySelector<HTMLElement>('.now');
    if (now) put(now, nowText(card));
    const no = game.whyNot(card);
    e.classList.toggle('off', no !== null && game.phase === 'play');
    e.classList.toggle('sel', chosen === card.id);
    e.title = no && game.phase === 'play' ? tr(no) : '';
  });
}

/** Zahraje kartu bez cíle, nebo ji vybere a čeká na cíl. */
function useCard(card: Card): void {
  picked.clear();
  if (!live()) return paused ? toast(tr('Hra stojí. Karty můžeš jen číst')) : undefined;
  if (chosen === card.id) {
    chosen = null;
    return;
  }
  const no = game.whyNot(card);
  if (no) return refuse(no);
  if (CARDS[card.key].target === 'none') {
    chosen = null;
    report(game.play(card.id));
  } else chosen = card.id;
}

function playAt(target: Target): void {
  if (chosen === null) return;
  const no = game.play(chosen, target);
  if (!no) chosen = null;
  report(no);
}

function report(no: string | null): void {
  if (no) refuse(no);
  else audio.click();
}

function refuse(text: string): void {
  audio.deny();
  toast(tr(text));
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;
function toast(text: string): void {
  const t = $('toast');
  t.textContent = text;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 1500);
}

function banner(text: string): void {
  const b = $('banner');
  b.textContent = text;
  b.classList.remove('show');
  void b.offsetWidth; // restart animace
  b.classList.add('show');
}

// ---------- Ovládání myší ----------

let drag: { card: Card; x: number; y: number; moved: boolean } | null = null;

function startDrag(ev: PointerEvent, card: Card): void {
  if (ev.button !== 0) return;
  drag = { card, x: ev.clientX, y: ev.clientY, moved: false };
}

const overField = (y: number) => y < innerHeight - $('bottom').offsetHeight - 4;

addEventListener('pointermove', (ev) => {
  hover = overField(ev.clientY) ? ev.clientX : null;
  if (!drag || drag.moved || Math.hypot(ev.clientX - drag.x, ev.clientY - drag.y) < 12) return;
  drag.moved = true;
  if (chosen !== drag.card.id && CARDS[drag.card.key].target !== 'none') useCard(drag.card);
});

addEventListener('pointerup', (ev) => {
  if (!drag) return;
  const { card, moved } = drag;
  drag = null;
  if (!moved) return useCard(card);
  if (!overField(ev.clientY)) {
    chosen = null;
    return;
  }
  if (CARDS[card.key].target === 'none') useCard(card);
  else if (chosen === card.id) playAt(scene.targetAt(ev.clientX, game));
});
addEventListener('pointercancel', () => { drag = null; });

scene.canvas.addEventListener('click', (ev) => {
  if (!live()) return;
  const [x, y] = [ev.clientX, ev.clientY];
  if (chosen !== null) return playAt(scene.targetAt(x, game));

  const wall = scene.arrowAt(x, y, game);
  if (wall) {
    picked.clear();
    const ids = game.units.filter((u) => u.wall === wall).map((u) => u.id);
    return report(game.moveUnits(ids, { side: (1 - wall.side) as Side }));
  }
  const unit = scene.unitAt(x, y, game);
  if (unit) {
    // Dvojklik vybere všechny stejné u téže hradby.
    if (ev.detail > 1) picked = new Set(game.units.filter((u) => u.key === unit.key && u.wall === unit.wall).map((u) => u.id));
    else if (ev.shiftKey) picked.add(unit.id);
    else picked = new Set([unit.id]);
    audio.click();
    return;
  }
  if (picked.size) {
    report(game.moveUnits([...picked], scene.targetAt(x, game)));
    picked.clear();
  }
});
scene.canvas.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  cancel();
});

function cancel(): void {
  chosen = null;
  picked.clear();
}

// ---------- Tlačítka a klávesy ----------

$('draw').onclick = () => { if (live()) report(game.redraw()); };
$('leader').onclick = () => { if (live()) report(game.useLeader()); };
$('call').onclick = () => { if (live()) report(game.callWave()); };
$('pause').onclick = () => togglePause();
$('speed').onclick = () => {
  audio.click();
  change({ speed: SPEEDS[settings.speed % SPEEDS.length] });
};
$('menu').onclick = () => openMenu();
$('deck').onclick = () => showDeck();
$('boss').onclick = () => showBoss();

function togglePause(to = !paused): void {
  if (!running || ended || game.phase !== 'play') return;
  paused = to;
  cancel();
  const b = $('banner');
  b.classList.remove('show');
  b.classList.toggle('stay', paused);
  if (paused) b.textContent = tr('Pauza');
  saveGame();
}

/** Z rozehrané hry do menu. Hra se uloží a počká. */
function openMenu(): void {
  if (!running || browsing || ended || game.phase !== 'play') return;
  audio.click();
  cancel();
  saveGame();
  showMenu();
}

/** Z menu zpátky do rozehrané hry. Hra z minula začne pauzou. */
function resume(): void {
  close();
  running = true;
  shownChoice = null;
  togglePause(restored);
  if (restored && paused) toast(tr('Až se rozkoukáš, pokračuj mezerníkem'));
  restored = false;
}

addEventListener('keydown', (ev) => {
  if (ev.ctrlKey || ev.altKey || ev.metaKey || ev.repeat) return;
  const digit = /^(?:Digit|Numpad)([1-9])$/.exec(ev.code);
  const modal = $('modal');
  if (!modal.hidden) {
    if (digit) modal.querySelectorAll<HTMLButtonElement>('.pick')[Number(digit[1]) - 1]?.click();
    if (ev.code === 'Escape') modal.querySelector<HTMLButtonElement>('[data-esc]')?.click();
    return;
  }
  if (digit) {
    const card = game.hand[Number(digit[1]) - 1];
    if (card) useCard(card);
    return;
  }
  switch (ev.code) {
    case 'Space': ev.preventDefault(); (document.activeElement as HTMLElement | null)?.blur(); togglePause(); break;
    case 'Escape': if (chosen !== null || picked.size) cancel(); else openMenu(); break;
    case 'KeyF': $('speed').click(); break;
    case 'KeyM':
      change({ muted: !settings.muted });
      toast(settings.muted ? tr('Zvuk je vypnutý') : tr('Zvuk je zapnutý'));
      break;
    case 'KeyR': $('draw').click(); break;
    case 'KeyQ': $('leader').click(); break;
    case 'KeyN': $('call').click(); break;
    case 'KeyA': case 'ArrowLeft': aimKey(0); break;
    case 'KeyD': case 'ArrowRight': aimKey(1); break;
  }
});

function aimKey(side: Side): void {
  if (!live()) return;
  if (chosen !== null) playAt({ side });
  else if (picked.size) {
    report(game.moveUnits([...picked], { side }));
    picked.clear();
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) saveGame();
});
addEventListener('blur', () => { if (settings.autoPause && live()) togglePause(true); });
addEventListener('pagehide', saveGame);
addEventListener('pointerdown', () => audio.unlock(), { capture: true });
addEventListener('keydown', () => audio.unlock(), { capture: true });

// ---------- Ukazatele ----------

$('draw').append(el('span', 'fill'), el('span', 'big'), el('b', '', tr('Nová ruka')), el('small'));
$('draw').title = tr('Odhodí ruku a dobere novou (R). Dokud běží časovač, stojí rybku za každou zbývající sekundu');

function dressLeader(): void {
  const key = game.setup.leader;
  const { name, skill, text } = LEADERS[key];
  const b = $('leader');
  // Portrét je až za výplní, aby ho nepřekryla.
  b.replaceChildren(el('span', 'fill'), el('b', '', skill), el('small'), portrait(LEADER_LOOKS[key], 92, 0.94, 86));
  b.title = `${name} (Q): ${text}`;
  $('wave-title').parentElement!.title = levelText(game.setup.level);
}

const levelText = (level: number) =>
  `${tr('Stupeň {0}', level)}: ${LEVELS.slice(level > 1 ? 1 : 0, level).map((l) => l.text).join('. ')}`;

dressLeader();
fish($<HTMLCanvasElement>('fish-icon').getContext('2d')!, 31, 22, 21, '#ffc94d');
{
  const c = $<HTMLCanvasElement>('cat-icon').getContext('2d')!;
  c.translate(27, 91);
  c.scale(1.02, 1.02);
  drawCat(c, UNIT_LOOKS.drapalka, { t: 0.4 });
}

let hudKey = '';
let shownWave = game.nextWave;

function syncHud(): void {
  put($('gold'), String(Math.floor(game.gold)));
  put($('tax'), tr('+{0} za {1} s', game.tax, Math.ceil(game.taxTimer)));
  put($('people'), `${game.free} / ${game.citizens}`);

  const more = game.wave < WAVE_COUNT;
  put($('wave-title'), tr('Vlna {0} z {1}', game.wave + (more ? 1 : 0), WAVE_COUNT));
  put($('wave-time'), more ? tr('za {0}', clock(game.waveTimer)) : tr('poslední boj'));
  const call = $('call');
  call.hidden = !more;
  put(call, tr('Zavolat hned (+{0})', game.earlyBonus));
  call.title = tr('Zavolá vlnu dřív a dá rybky za ušetřený čas (N)');

  const draw = $('draw');
  const cost = game.redrawCost;
  draw.classList.toggle('ready', cost === 0);
  draw.style.setProperty('--p', String(1 - game.drawTimer / game.drawPeriod));
  put(draw.querySelector('.big')!, cost ? String(cost) : 'R');
  put(draw.querySelector('small')!, cost ? `${cost} ${plural(cost, 'rybka', 'rybky', 'rybek')}` : tr('zdarma'));

  const lead = $('leader');
  const haul = game.hand.length * RULES.leaderGoldPerCard;
  lead.classList.toggle('ready', game.leaderTimer <= 0);
  lead.style.setProperty('--p', String(1 - game.leaderTimer / game.leaderPeriod));
  put(lead.querySelector('small')!, game.leaderTimer > 0
    ? tr('za {0} s', Math.ceil(game.leaderTimer))
    : game.setup.leader === 'micka' ? `+${haul} ${plural(haul, 'rybka', 'rybky', 'rybek')}` : tr('připravený'));

  put($('deck'), tr('Balíček {0}', game.allCards().length));
  put($('pause'), paused ? tr('Pokračovat') : tr('Pauza'));
  put($('speed'), `${settings.speed}×`);
  $('speed').classList.toggle('fast', settings.speed > 1);

  for (const s of [0, 1]) $(`fore-${s}`).classList.toggle('soon', more && game.waveTimer < 12);
  const next = game.nextWave;
  const key = `${game.wave}|${game.advisors.join()}`;
  if (key !== hudKey || next !== shownWave) {
    hudKey = key;
    shownWave = next;
    forecast($('fore-0'), next?.left ?? []);
    forecast($('fore-1'), next?.right ?? []);
    $('boss').hidden = !next;
    if (next) $('boss').replaceChildren(slimeIcon(game.boss, 34), el('small', '', tr('{0}. vlna', WAVE_COUNT)), el('b', '', BOSSES[game.boss].wave));
    $('advisors').replaceChildren(...game.advisors.map((a) => {
      const cv = portrait(ADVISOR_LOOKS[a], 48, 0.78, 66);
      cv.title = `${ADVISORS[a].name}: ${ADVISORS[a].text}`;
      return cv;
    }));
  }
}

function forecast(box: HTMLElement, groups: Group[]): void {
  box.replaceChildren();
  if (groups.length) box.append(tr('Další vlna'), slimeList(groups));
}

function slimeList(groups: Group[]): HTMLElement {
  const list = el('div', 'slimes');
  for (const [key, n] of groups) {
    const item = el('span');
    item.title = ENEMIES[key].name;
    item.append(slimeIcon(key, ENEMIES[key].heavy ? 44 : 30), `${n}×`);
    list.append(item);
  }
  return list;
}

// ---------- Okna ----------

function showPanel(...content: (Node | string)[]): HTMLElement {
  const panel = el('div', 'panel');
  panel.append(...content);
  const modal = $('modal');
  modal.replaceChildren(panel);
  modal.hidden = false;
  return panel;
}

function close(): void {
  $('modal').hidden = true;
  $('modal').replaceChildren();
}

function row(...items: Node[]): HTMLElement {
  const r = el('div', 'row');
  r.append(...items);
  return r;
}

function pickable(e: HTMLButtonElement, onClick: () => void): HTMLButtonElement {
  e.classList.add('pick');
  e.onclick = onClick;
  return e;
}

function esc(b: HTMLButtonElement): HTMLButtonElement {
  b.dataset.esc = '';
  return b;
}

function showChoice(c: Choice): void {
  const done = (f: () => void) => () => { audio.click(); f(); };
  if (c.kind === 'card') {
    showPanel(
      el('h2', '', tr('Vlna {0} odražená', c.wave)),
      el('p', '', c.up
        ? tr('Za těžší cestu jsou karty v nabídce rovnou vylepšené.')
        : tr('Vyber si kartu do balíčku. Menší balíček točí nejlepší karty častěji.')),
      ...styleNote(),
      row(...c.options.map((k, i) => pickable(cardFace(k, c.up, String(i + 1)), done(() => { note(`card ${k} < ${c.options}`); game.pickCard(i); })))),
      esc(button(tr('Nechci žádnou'), 'btn', done(() => { note(`card - < ${c.options}`); game.pickCard(null); }))),
    );
  } else if (c.kind === 'path') {
    showPanel(
      el('h2', '', tr('Kudy přijde {0}. vlna?', c.wave)),
      el('p', '', tr('Průzkumnice našly dvě cesty a jednu stihnete zatarasit. Vyber tu, kterou slizy přijdou.')),
      row(...c.options.map((p, i) => pickable(pathFace(p, i), done(() => { note(`path ${p.reward ?? 'easy'} ${p.wave.name}`); game.pickPath(i); })))),
      el('p', 'guard', tr('Tvoje obrana: vlevo {0}, vpravo {1}.', guard(0), guard(1))),
    );
  } else if (c.kind === 'event') {
    const ev = EVENTS[c.key];
    const [art, ctx] = canvas(180, 150);
    drawEvent(ctx, c.key, 180, 150);
    const body = el('div');
    body.append(el('h2', '', ev.name), el('p', '', c.result ?? ev.text));
    if (c.result !== null) {
      body.append(esc(button(tr('Jít dál'), 'btn main pick', done(() => game.leaveEvent()))));
    } else {
      body.append(el('p', 'guard', tr('Máš {0}.', `${Math.floor(game.gold)} ${plural(Math.floor(game.gold), 'rybku', 'rybky', 'rybek')}`)));
      ev.options.forEach((o, i) => {
        const b = pickable(button('', 'option', () => undefined), () => {
          note(`event ${c.key} ${i + 1}`);
          report(game.pickEvent(i));
          saveGame();
          showChoice(c);
        });
        b.append(el('b', '', o.label), el('span', '', o.hint));
        b.disabled = game.gold < (o.cost ?? 0);
        body.append(b);
      });
    }
    const box = el('div', 'event');
    box.append(art, body);
    showPanel(box);
  } else if (c.kind === 'advisor') {
    showPanel(
      el('h2', '', tr('Přišla ti pomoct rádkyně')),
      el('p', '', tr('Zůstane do konce hry.')),
      ...styleNote(),
      row(...c.options.map((a, i) => pickable(advisorFace(a), done(() => { note(`advisor ${a} < ${c.options}`); game.pickAdvisor(i); })))),
    );
  } else if (c.kind === 'shop') {
    showPanel(
      el('h2', '', tr('Obchodnice vybalila zboží')),
      el('p', '', tr('Každá karta stojí {0} rybek. Máš jich {1}.', game.mods.shopPrice, Math.floor(game.gold))),
      row(...c.options.map((o, i) => {
        const b = pickable(cardFace(o.key, false, String(i + 1)), () => {
          note(`buy ${o.key} < ${c.options.map((x) => x.key)}`);
          report(game.buy(i));
          saveGame();
          showChoice(c);
        });
        b.disabled = o.sold || game.gold < game.mods.shopPrice;
        return b;
      })),
      esc(button(tr('Jít dál'), 'btn main', done(() => game.leaveShop()))),
    );
  } else showImprove(c.wave);
}

/** Řádek s tím, kolik karet kterého stylu hráč má. */
function styleNote(): HTMLElement[] {
  const mine = STYLE_KEYS.map((s) => ({ s, n: game.styleCount(s) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  if (!mine.length) return [];
  const p = el('p', 'styles', tr('Tvoje styly:'));
  for (const { s, n } of mine) {
    const item = el('span');
    item.append(styleTag(s), ` ${n}`);
    p.append(item);
  }
  return [p];
}

/** Cesta na rozcestí: co přijde zleva, co zprava a co za to. */
function pathFace(p: Path, i: number): HTMLButtonElement {
  const b = button('', `path${p.reward ? ' hard' : ''}`, () => undefined);
  const sides = el('span', 'sides');
  for (const [label, groups] of [[tr('Zleva'), p.wave.left], [tr('Zprava'), p.wave.right]] as const) {
    const s = el('span');
    s.append(el('small', '', label), groups.length ? slimeList(groups) : el('i', '', tr('nikdo')));
    sides.append(s);
  }
  b.append(
    el('small', 'tag', p.reward ? tr('Těžší cesta') : tr('Klidnější cesta')), el('b', '', tr(p.wave.name)), sides,
    el('span', 'reward', p.reward ? REWARDS[p.reward] : tr('Běžná odměna')), el('span', 'key', String(i + 1)),
  );
  return b;
}

function guard(side: Side): string {
  const n = game.units.filter((u) => u.wall.side === side).length;
  const wall = game.frontWall(side);
  const units = `${n} ${plural(n, 'obránkyně', 'obránkyně', 'obránkyň')}`;
  return wall ? tr('{0} a hradba {1}', units, Math.ceil(wall.hp)) : units;
}

function showImprove(wave: number): void {
  let sel: Card | null = null;
  const info = el('p', '', tr('Vyber kartu.'));
  const up = button(tr('Vylepšit'), 'btn main', () => { if (sel) { audio.click(); note(`up ${sel.key}`); game.improve(sel.id, 'up'); } });
  const rm = button(tr('Odstranit'), 'btn', () => { if (sel) { audio.click(); note(`remove ${sel.key}`); game.improve(sel.id, 'remove'); } });
  up.disabled = rm.disabled = true;
  const grid = cardGrid((card, e) => {
    sel = card;
    grid.querySelector('.sel')?.classList.remove('sel');
    e.classList.add('sel');
    up.disabled = card.up;
    rm.disabled = !game.canRemove;
    info.textContent = card.up ? tr('Tahle karta už je vylepšená.') : tr('Po vylepšení: {0}', cardText(card.key, true));
  });
  showPanel(
    el('h2', '', tr('Úprava balíčku po {0}. vlně', wave)),
    el('p', '', tr('Jednu kartu můžeš vylepšit, nebo odstranit.')),
    grid, info, up, rm,
    esc(button(tr('Nechat být'), 'btn', () => game.improve(null))),
  );
}

function cardGrid(onPick?: (c: Card, e: HTMLElement) => void): HTMLElement {
  const grid = el('div', 'grid');
  const order = Object.keys(CARDS);
  for (const card of game.allCards().sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))) {
    const e = cardFace(card.key, card.up);
    if (onPick) pickable(e, () => onPick(card, e));
    grid.append(e);
  }
  return grid;
}

function showDeck(): void {
  if (!running || game.phase !== 'play') return;
  browsing = true;
  cancel();
  showPanel(
    el('h2', '', tr('Tvůj balíček')),
    el('p', '', tr('V ruce {0}, k dobrání {1}, odložené {2}.', game.hand.length, game.deck.length, game.discard.length)),
    ...styleNote(),
    cardGrid(),
    esc(button(tr('Zpět do hry'), 'btn main', () => { browsing = false; close(); })),
  );
}

function showBoss(): void {
  if (!running || game.phase !== 'play') return;
  audio.click();
  browsing = true;
  cancel();
  const { wave, tip } = BOSSES[game.boss];
  const text = el('div');
  text.append(
    el('h2', '', wave),
    el('p', '', ENEMIES[game.boss].note), el('h3', '', tr('Jak se připravit')), el('p', '', tip),
  );
  const box = el('div', 'boss');
  box.append(slimeIcon(game.boss, 180), text);
  showPanel(box, esc(button(tr('Zpět do hry'), 'btn main', () => { browsing = false; close(); })));
}

// ---------- Menu ----------

/** Ještě nehrál, nemá tedy před hrou z čeho vybírat. */
const newcomer = () => !progress.games && !progress.stars;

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
function showMenu(note = ''): void {
  running = false;
  const item = (label: string, small: string, main: boolean, onClick: () => void) => {
    const b = button('', `btn${main ? ' main' : ''}`, () => { audio.click(); onClick(); });
    b.append(el('span', '', label));
    if (small) b.append(el('small', '', small));
    return b;
  };
  const list = el('nav', 'menu');
  if (started) {
    const wave = Math.min(game.wave + 1, WAVE_COUNT);
    const where = [tr('Vlna {0} z {1}', wave, WAVE_COUNT), tr('stupeň {0}', game.setup.level), LEADERS[game.setup.leader].name];
    list.append(esc(item(tr('Pokračovat'), where.join(', '), true, resume)));
  }
  list.append(
    item(tr('Nová hra'), '', !started, () => (newcomer() ? showIntro(true) : showSetup())),
    ...(games().length ? [item(tr('Odehrané hry'), '', false, showGames)] : []),
    item(tr('Kdo je kdo'), '', false, showGlossary),
    item(tr('Jak se hraje'), '', false, () => showIntro()),
    item(tr('Nastavení'), '', false, showSettings),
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

const back = (cls = 'btn main') => esc(button(tr('Zpět'), cls, () => { audio.click(); showMenu(); }));

function showGlossary(): void {
  showPanel(el('h2', '', tr('Kdo je kdo')), glossary(progress.stars, () => audio.click()), back());
}

function showNews(): void {
  newsRead();
  showPanel(el('h2', '', tr('Co je nového')), newsList(), back());
}

function showGames(): void {
  showPanel(el('h2', '', tr('Odehrané hry')), gamesTable(), back());
}

/** Rozehraná hra do hlášení. Když ani uložit nejde, aspoň číslo hry. */
function gameState(): unknown {
  try {
    return { log, ...game.save() };
  } catch {
    return { log, seed: game.seed, setup: game.setup };
  }
}

function showReport(): void {
  const { text, copy } = reportBox(started ? gameState() : null);
  showPanel(
    el('h2', '', tr('Hlášení chyby')),
    el('p', '', tr('Samo se nic neodesílá. Zkopíruj text a pošli ho s pár slovy o tom, co se stalo.')),
    text, copy, back('btn'),
  );
}

/** Chyba v průběhu hry. Uložená hra je nejvýš pár sekund stará a zůstává, jak byla. */
function crash(e: unknown): void {
  addFault(e);
  if (crashed) return;
  crashed = true;
  const { text, copy } = reportBox(gameState());
  const saved = started;
  started = running = false;
  showPanel(
    el('h2', '', tr('Něco se pokazilo')),
    el('p', '', saved
      ? tr('Hra se zastavila, ale je uložená. Po obnovení stránky v ní můžeš pokračovat. Pomůže, když pošleš tohle hlášení.')
      : tr('Hra se zastavila. Obnov stránku. Pomůže, když pošleš tohle hlášení.')),
    text, button(tr('Obnovit stránku'), 'btn main', () => location.reload()), copy,
    // Kdyby chybu způsobovala sama uložená hra, jinak by se z ní hráč nedostal.
    ...(saved ? [button(tr('Zahodit hru'), 'btn', () => { store(GAME, null); location.reload(); })] : []),
  );
  copy.classList.remove('main');
}

// Chyby mimo průběh hry, třeba po kliknutí. Hra běží dál, jen se zapíšou.
addEventListener('error', (ev) => {
  if (ev.filename && !ev.filename.startsWith(location.origin)) return; // rozšíření prohlížeče
  addFault(ev.error ?? ev.message);
  toast(tr('Něco se pokazilo. Hlášení najdeš v nastavení'));
});
addEventListener('unhandledrejection', (ev) => addFault(ev.reason));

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
    started = false;
    store(GAME, null);
    wipeJournal();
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
    line(tr('Hlasitost'), volume, tr('Zvuk vypne i klávesa M.')),
    line(tr('Rychlost hry'), choice(SPEEDS.map((s) => [s, `${s}×`]), settings.speed, (speed) => change({ speed })),
      tr('Během hry ji změníš klávesou F.')),
    line(tr('Když přepneš jinam'), choice([[false, tr('Hra běží dál')], [true, tr('Hra se zastaví')]], settings.autoPause,
      (autoPause) => change({ autoPause }))),
    line(tr('Něco nefunguje?'), button(tr('Nahlásit chybu'), 'btn', () => { audio.click(); showReport(); }), versionText()),
    line(tr('Záloha postupu'), actions(
      button(tr('Zálohovat'), 'btn', () => { audio.click(); showBackup(); }),
      button(tr('Nahrát zálohu'), 'btn', () => { audio.click(); showRestore(); }),
    ), tr('Pro jistotu, nebo na jiné zařízení.')),
    line(tr('Hvězdičky a odehrané hry'), wipe, tr('Ukládají se v tomhle prohlížeči.')),
  );
  showPanel(el('h2', '', tr('Nastavení')), box, back());
}

function actions(...items: Node[]): HTMLElement {
  const d = el('div', 'actions');
  d.append(...items);
  return d;
}

const backToSettings = (label = tr('Zpět')) => esc(button(label, 'btn', () => { audio.click(); showSettings(); }));

function textBox(label: string): HTMLTextAreaElement {
  const t = document.createElement('textarea');
  t.className = 'report';
  t.spellcheck = false;
  t.setAttribute('aria-label', label);
  return t;
}

/** Záloha do souboru nebo jako text. */
function showBackup(): void {
  const text = textBox(tr('Text zálohy'));
  text.readOnly = true;
  // Z paměti, ne z úložiště. Záloha tak funguje i tam, kde prohlížeč ukládat nedovolí.
  text.value = packBackup({ progress, history: games(), settings, lang, game: started ? savedGame() : null });
  const file = button(tr('Uložit do souboru'), 'btn main', () => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text.value], { type: 'application/json' }));
    a.download = `tlapkov-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  });
  const copy = button(tr('Zkopírovat text'), 'btn', async () => {
    try {
      await navigator.clipboard.writeText(text.value);
      copy.textContent = tr('Zkopírováno');
    } catch {
      text.focus();
      text.select();
      copy.textContent = tr('Označeno, zkopíruj Ctrl+C');
    }
  });
  showPanel(
    el('h2', '', tr('Záloha postupu')),
    el('p', '', tr('Jsou v ní hvězdičky, rekordy, odehrané hry, nastavení i rozehraná hra. Ulož si soubor, nebo zkopíruj text. Zpátky ho nahraješ v nastavení, třeba na jiném zařízení.')),
    text, actions(file, copy, backToSettings()),
  );
}

/** Nahrání zálohy ze souboru nebo vloženého textu. Přepíše se až po potvrzení. */
function showRestore(): void {
  const text = textBox(tr('Text zálohy'));
  text.placeholder = tr('Sem vlož text zálohy');
  const error = el('p', 'news');
  error.setAttribute('role', 'alert');
  const open = (content: string) => {
    const b = openBackup(content);
    if (typeof b !== 'string') return confirmRestore(b);
    audio.deny();
    error.textContent = {
      foreign: tr('Tohle není záloha Tlapkova. Nic se nezměnilo.'),
      damaged: tr('Záloha je poškozená nebo není celá. Nic se nezměnilo.'),
      newer: tr('Záloha je z novější verze hry. Obnov stránku a zkus to znovu. Nic se nezměnilo.'),
    }[b];
  };
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = '.json,.txt,application/json,text/plain';
  input.hidden = true;
  input.onchange = async () => {
    const f = input.files?.[0];
    input.value = ''; // ať jde vybrat stejný soubor znovu
    if (!f) return;
    const content = f.size > 20e6 ? '' : await f.text().catch(() => ''); // tak velká záloha být nemůže
    if (input.isConnected) open(content);
  };
  const load = button(tr('Nahrát vložený text'), 'btn', () => { audio.click(); open(text.value); });
  load.disabled = true;
  text.oninput = () => { load.disabled = !text.value.trim(); error.textContent = ''; };
  showPanel(
    el('h2', '', tr('Nahrát zálohu')),
    el('p', '', tr('Vyber soubor se zálohou, nebo vlož její text. Než se něco přepíše, hra se zeptá.')),
    text, error, input,
    actions(button(tr('Vybrat soubor'), 'btn main', () => { audio.click(); input.click(); }), load, backToSettings()),
  );
}

/** Ukáže, o co hráč přijde a co dostane, a teprve pak zálohu zapíše. */
function confirmRestore(b: Opened): void {
  const waveText = (wave: number) => tr('Vlna {0} z {1}', Math.min(wave + 1, WAVE_COUNT), WAVE_COUNT);
  const table = el('table', 'compare');
  const line = (tag: string, ...cells: (string | number)[]) => {
    const r = el('tr');
    r.append(...cells.map((c, i) => el(i ? tag : 'th', '', String(c))));
    table.append(r);
  };
  line('th', '', tr('Teď ve hře'), tr('V záloze'));
  line('td', tr('Hvězdičky'), progress.stars, b.progress.stars);
  line('td', tr('Dohrané hry'), progress.games, b.progress.games);
  line('td', tr('Výhry'), progress.wins, b.progress.wins);
  line('td', tr('Rozehraná hra'), started ? waveText(game.wave) : tr('žádná'),
    b.gameLost ? tr('nejde načíst') : b.wave === null ? tr('žádná') : waveText(b.wave));
  const made = new Intl.DateTimeFormat(lang, { dateStyle: 'long' }).format(new Date(b.at));
  const error = el('p', 'news');
  error.setAttribute('role', 'alert');
  const keep = backToSettings(tr('Nechat, jak je'));
  showPanel(
    el('h2', '', tr('Přepsat postup zálohou?')),
    el('p', '', tr('Záloha je z {0}, verze hry {1}. Nahradí i odehrané hry a nastavení.', made, b.version)),
    table,
    ...(b.gameLost ? [el('p', 'news', tr('Rozehranou hru ze zálohy tahle verze načíst neumí. Všechno ostatní se nahraje.'))] : []),
    ...(b.historyLost ? [el('p', 'news', tr('Některé odehrané hry v záloze nejdou přečíst a vynechají se.'))] : []),
    error,
    actions(button(tr('Přepsat'), 'btn sure', () => {
      if (!storeAll(backupEntries(b))) {
        error.textContent = tr('Prohlížeč nedovolil zálohu uložit. Nic se nezměnilo.');
        return;
      }
      started = false; // dosavadní hra by se při odchodu ze stránky zapsala přes nahranou
      history.replaceState(RESTORED, '');
      location.reload(); // jazyk a nastavení se čtou při načtení
    }), keep),
  );
  keep.focus();
}

/** Pravidla hry. Nový hráč z nich jde rovnou do hry, ostatní zpátky do menu. */
function showIntro(first = false): void {
  const how = el('ul', 'how');
  for (const [b, t] of [
    [tr('Hraj karty za rybky.'), tr('Klikni na kartu a pak na stranu, kam má jít, nebo ji tam přetáhni.')],
    [tr('Nech někoho doma.'), tr('Volné obyvatelky platí daň, obránkyně ne.')],
    [tr('Hlídej obě strany.'), tr('Nahoře vidíš, odkud přijde další vlna. Obránkyně můžeš kdykoli přesunout.')],
    [tr('Vybírej cestu.'), tr('Po vlně často rozhodneš, která přijde příště. Těžší cesta má odměnu navíc.')],
    [tr('Drž se stylu.'), tr('Karty se stejným štítkem se navzájem posilují. Nabídka ti vždy jednu takovou přidá.')],
    [tr('Řiď si čas.'), tr('Mezerník hru zastaví, když si chceš přečíst karty. Klávesa F ji zrychlí.')],
    [tr('Sbírej hvězdičky.'), tr('Za každou odraženou vlnu je jedna, i když nakonec prohraješ. Odemykají nové karty a zdobí město.')],
  ]) {
    const li = el('li');
    li.append(el('b', '', b), ` ${t}`);
    how.append(li);
  }
  const text = el('div');
  text.append(el('h2', '', tr('Jak se hraje')), how);
  if (first) text.append(button(tr('Začít hru'), 'btn main', () => { audio.click(); start(); }), back('btn'));
  else text.append(back());
  const box = el('div', 'start');
  box.append(poster(), text);
  showPanel(box).querySelector('button')?.focus();
}

const starsText = (n: number) => `${n} ${plural(n, 'hvězdička', 'hvězdičky', 'hvězdiček')}`;

function unlockInfo(u: Unlock): { kind: string; name: string; text: string } {
  if (u.kind === 'card') return { kind: tr('Karta'), name: CARDS[u.key].name, text: cardText(u.key, false).replace('\n', ' ') };
  if (u.kind === 'advisor') return { kind: tr('Rádkyně'), ...ADVISORS[u.key] };
  const l = LEADERS[u.key];
  return { kind: tr('Vůdkyně'), name: l.name, text: `${tr('Jiný startovní balíček.')} ${l.skill}: ${l.text}` };
}

/** Kolik hvězdiček hráč má a kolik chybí k další odměně. */
function starBar(): HTMLElement {
  const { from, to, unlock, decor } = nextGoal(progress.stars);
  const left = starsText(to - progress.stars);
  const box = el('div', 'starbar');
  const track = el('div', 'track');
  track.style.setProperty('--p', String((progress.stars - from) / (to - from)));
  const count = el('b', '', String(progress.stars));
  count.prepend(el('i', 'star'));
  count.title = starsText(progress.stars);
  box.append(count, track, el('span', '', unlock ? tr('Ještě {0} a odemkneš: {1}', left, unlockInfo(unlock).name)
    : decor ? tr('Ještě {0} a město ozdobí: {1}', left, decor)
      : tr('Ještě {0} a na praporu radnice bude {1}. zlatá tlapka', left, townAt(to).paws)));
  return box;
}

function unlockChip(u: Unlock, show: (text: string) => void): HTMLElement {
  const info = unlockInfo(u);
  const b = button('', 'unlock', () => tell());
  const tell = () => show(`${info.kind} ${info.name}. ${info.text}`);
  b.onmouseenter = b.onfocus = tell;
  if (u.kind === 'card') {
    const [art, c] = canvas(76, 56);
    drawCardArt(c, u.key, 76, 56);
    b.append(art);
  } else {
    const look = u.kind === 'advisor' ? ADVISOR_LOOKS[u.key] : LEADER_LOOKS[u.key];
    b.append(portrait(look, 56, 0.6, 54));
  }
  const price = el('small', '', String(u.stars));
  price.prepend(el('i', 'star'));
  b.append(el('span', '', u.kind === 'leader' ? info.name.split(' ').at(-1) : info.name), price);
  return b;
}

/** Před novou hrou: postup, volba vůdkyně a stupně obtížnosti. */
function showSetup(focus = '.main'): void {
  const pick = (part: Partial<Progress>, from: string) => {
    audio.click();
    save({ ...progress, ...part });
    showSetup(from);
  };

  const records = el('p', 'records', !progress.games
    ? tr('Zatím žádná dohraná hra')
    : [
      `${progress.games} ${plural(progress.games, 'hra', 'hry', 'her')}`,
      `${progress.wins} ${plural(progress.wins, 'výhra', 'výhry', 'výher')}`,
      progress.fastest ? tr('nejrychlejší výhra {0}', clock(progress.fastest)) : tr('nejdál {0}. vlna', progress.bestWave),
    ].join(', '));

  const detail = el('p', 'detail', tr('Najeď na obrázek a uvidíš, co umí.'));
  const unlocks = el('div', 'unlocks');
  // Jen nejbližší odměny, ať se okno vejde na obrazovku. Všechny jsou v Kdo je kdo.
  const soon = UNLOCKS.filter((u) => u.stars > progress.stars).slice(0, 6);
  unlocks.append(...soon.map((u) => unlockChip(u, (text) => put(detail, text))));

  const levels = el('div', 'levels');
  LEVELS.forEach((_, i) => {
    const n = i + 1;
    const b = button(String(n), 'level', () => pick({ level: n }, `.level:nth-child(${n})`));
    b.disabled = n > openLevels(progress);
    b.title = b.disabled ? tr('Odemkneš výhrou na stupni {0}', i) : levelText(n);
    b.setAttribute('aria-pressed', String(n === progress.level));
    levels.append(b);
  });
  const rules = el('ul', 'mods');
  for (const l of LEVELS.slice(progress.level > 1 ? 1 : 0, progress.level)) rules.append(el('li', '', l.text));
  rules.append(el('li', '', tr('Za výhru navíc {0}', starsText(winStars(progress.level)))));
  const open = openLevels(progress);
  if (open < LEVELS.length) rules.append(el('li', 'locked', tr('Stupeň {0} odemkneš výhrou na stupni {1}', open + 1, open)));

  const leaders = el('div', 'leaders');
  LEADER_KEYS.forEach((key, i) => {
    const l = LEADERS[key];
    const b = button('', 'leader', () => pick({ leader: key }, `.leader:nth-child(${i + 1})`));
    const has = hasLeader(progress, key);
    const text = el('span');
    text.append(el('b', '', l.name), el('small', '', has
      ? `${l.skill}: ${l.text}`
      : tr('Odemkneš za {0}', starsText(UNLOCKS.find((u) => u.key === key)!.stars))));
    b.append(portrait(LEADER_LOOKS[key], 64, 0.66, 61), text);
    b.disabled = !has;
    b.setAttribute('aria-pressed', String(key === progress.leader));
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
    ...(started ? [el('p', 'news', tr('Rozehraná hra se začátkem nové zahodí.'))] : []),
    button(tr('Začít hru'), 'btn main', () => { audio.click(); start(); }), back('btn'),
  );
  panel.classList.add('home');
  panel.querySelector<HTMLButtonElement>(focus)?.focus({ preventScroll: true });
}

/** Začne hru se zvoleným nastavením. */
function start(): void {
  const seed = urlSeed;
  urlSeed = undefined;
  restart(seed);
}

function showEnd(): void {
  started = false;
  store(GAME, null);
  addGame(describe(game, log));
  const won = game.phase === 'won';
  const { level } = game.setup;
  const opened = openLevels(progress);
  const last = { won, level, cleared: game.cleared, time: game.time };
  save(finishGame(progress, last));
  void keepStorage(); // teď je o co přijít a hráč nikam nespěchá
  const newLevel = openLevels(progress) > opened ? openLevels(progress) : 0;
  const fresh = UNLOCKS.filter((u) => u.stars > starsBefore && u.stars <= progress.stars);
  const decors = DECORS.filter((d) => d.stars > starsBefore && d.stars <= progress.stars).map((d) => d.name);
  const { paws } = townAt(progress.stars);
  const sums = el('div', 'sums');
  for (const [n, label] of [
    [String(game.cleared), plural(game.cleared, 'odražená vlna', 'odražené vlny', 'odražených vln')],
    [String(game.stats.splats), tr('rozpláclé slizy')],
    [String(Math.floor(game.stats.earned)), tr('vydělané rybky')],
    [clock(game.time), tr('délka hry')],
  ]) {
    const d = el('div');
    d.append(el('b', '', n), label);
    sums.append(d);
  }
  showPanel(
    el('h1', '', won ? tr('Tlapkov je zachráněný!') : tr('Radnice padla')),
    el('p', '', won
      ? BOSSES[game.boss].beaten
      : tr('Slizy prorazily v {0}. vlně. Obyvatelky stihly utéct a město postaví znovu.', game.wave)),
    sums,
    el('h2', 'gain', `+${starsText(progress.stars - starsBefore)}`),
    starBar(),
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
    ...(paws > townAt(starsBefore).paws ? [el('p', 'news', tr('Na praporu radnice přibyla zlatá tlapka.'))] : []),
    ...(newLevel ? [el('p', 'news', tr('Odemkl se stupeň obtížnosti {0}: {1}.', newLevel, LEVELS[newLevel - 1].text))] : []),
    newLevel
      ? button(tr('Zkusit stupeň {0}', newLevel), 'btn main', () => { save({ ...progress, level: newLevel }); restart(); })
      : button(tr('Nová hra'), 'btn main', () => restart()),
    button(tr('Stejná hra znovu'), 'btn', () => restart(game.seed, game.setup)),
    esc(button(tr('Do menu'), 'btn', () => { audio.click(); showMenu(); })),
  );
}

function restart(seed?: number, setup?: Setup): void {
  if (started && game.wave) addGame(describe(game, log));
  log = [];
  game = newGame(seed, setup);
  note(`boss ${game.boss}`);
  started = running = true;
  restored = false;
  starsBefore = progress.stars;
  credited = 0;
  dressLeader();
  handEls.forEach((e) => e.remove());
  handEls.clear();
  scene.reset();
  cancel();
  hudKey = '';
  shownChoice = null;
  ended = paused = browsing = false;
  $('banner').classList.remove('stay');
  close();
  banner(game.setup.level > 1 ? tr('Stupeň {0}', game.setup.level) : tr('Připrav obranu'));
  saveGame();
}

// ---------- Smyčka ----------

function resize(): void { scene.resize($('bottom').offsetHeight); }
addEventListener('resize', resize);

function handle(events: GameEvent[]): void {
  if (!document.hidden) scene.consume(events); // skryté stránce by se efekty jen nahromadily
  audio.consume(events);
  for (const e of events) {
    if (e.k === 'cleared') {
      note(`cleared ${e.n} hall ${Math.ceil(game.hall)} gold ${Math.floor(game.gold)} units ${game.units.length}`);
      save(addWaves(progress, e.n - credited));
      credited = e.n;
      saveGame();
    }
    if (e.k === 'wave') {
      note(`wave ${e.n}`);
      banner(e.n === WAVE_COUNT ? BOSSES[game.boss].coming : tr('Vlna {0}', e.n));
    }
  }
}

let before = performance.now();
let debt = 0;
let unsaved = 0; // sekundy od posledního uložení

/** Posune hru o uplynulý čas, nejvýš o sekundu (třeba po uspání počítače). Na kreslení nezávisí. */
function advance(now: number): void {
  if (crashed) return;
  try {
    step(now);
  } catch (e) {
    crash(e);
  }
}

function step(now: number): void {
  const dt = Math.max(0, Math.min(1, (now - before) / 1000));
  before = now;

  if (live()) {
    debt += dt * settings.speed;
    while (debt >= STEP && game.phase === 'play') {
      game.step(STEP);
      debt -= STEP;
    }
    unsaved += dt;
    if (unsaved > 3) {
      unsaved = 0;
      saveGame();
    }
  }
  if (game.events.length) handle(game.events.splice(0));
  for (const id of picked) if (!game.units.some((u) => u.id === id)) picked.delete(id);

  if (running && game.choice !== shownChoice) {
    shownChoice = game.choice;
    cancel();
    if (shownChoice) showChoice(shownChoice);
    else close();
    saveGame();
  }
  if (running && !ended && (game.phase === 'won' || game.phase === 'lost')) {
    ended = true;
    showEnd();
  }
  syncTitle();
}

/** Když je hráč jinde, dá mu záložka vědět, že na něj hra čeká. */
function syncTitle(): void {
  const waits = !document.hasFocus() && running && game.phase !== 'play';
  const title = waits ? `● ${ended ? tr('Konec hry') : tr('Vyber si')} · Tlapkov` : 'Tlapkov';
  if (document.title !== title) document.title = title;
}

// Kreslení posouvá hru plynule. Když ho prohlížeč zpomalí nebo zastaví, převezme to časovač.
steadyTicker(() => {
  const now = performance.now();
  if (now - before > 150) advance(now);
});

let drawn = before;

function frame(now: number): void {
  if (crashed) return;
  requestAnimationFrame(frame);
  advance(now);
  try {
    draw(now);
  } catch (e) {
    crash(e);
  }
}

function draw(now: number): void {
  const dt = Math.max(0, Math.min(1, (now - drawn) / 1000));
  drawn = now;
  syncHand();
  syncHud();
  const card = game.hand.find((c) => c.id === chosen);
  const target = card ? CARDS[card.key].target : 'none';
  scene.draw(game, live() ? debt / STEP : 1, paused || browsing || (started && !running) ? 0 : dt * (running ? settings.speed : 1), {
    kind: target !== 'none' ? target : picked.size ? 'wall' : null,
    hover,
    selected: picked,
    valid: (t) => (card ? game.whyNot(card, t) === null : !!game.frontWall(t.side)),
  });
}

// Písmo musí být načtené, než se s ním začne kreslit na plátno.
await document.fonts.load('800 20px "Baloo 2 Variable"', 'Žluťoučký').catch(() => undefined);
resize();
started = restored = loadGame();
if (started) dressLeader();
showMenu(!started && read(GAME) ? tr('Rozehraná hra je ze starší verze a nejde načíst.')
  : history.state === RESTORED ? tr('Záloha je nahraná.') : '');
history.replaceState(null, '');
if (!started) store(GAME, null);
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  Object.assign(window, { tlapkov: { get game() { return game; } } });
}
