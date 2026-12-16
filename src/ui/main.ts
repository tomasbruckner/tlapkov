import '@fontsource-variable/baloo-2';
import './style.css';
import { STEP } from '../sim/bot.ts';
import {
  ADVISORS, CARDS, ENEMIES, LEADERS, LEADER_KEYS, LEVELS, RULES, UNLOCKS, cardText, plural,
} from '../sim/data.ts';
import type { AdvisorKey, CardKey, LeaderKey, Side, Unlock } from '../sim/data.ts';
import { EVENTS, REWARDS, WAVE_COUNT } from '../sim/encounters.ts';
import type { Group } from '../sim/encounters.ts';
import { Game } from '../sim/game.ts';
import type { Card, Choice, GameEvent, Path, Setup, Target } from '../sim/game.ts';
import {
  addWaves, finishGame, hasLeader, nextUnlock, openLevels, parseProgress, unlockedKeys, unlocksAt,
} from '../sim/progress.ts';
import type { Progress } from '../sim/progress.ts';
import { ADVISOR_LOOKS, LEADER_LOOKS, UNIT_LOOKS, drawCardArt, drawCat, drawEvent, drawSlime, fish } from './art.ts';
import type { Look } from './art.ts';
import { Audio } from './audio.ts';
import { Scene, slimeIcon } from './scene.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function el(tag: string, cls = '', text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

function button(label: string, cls: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, label) as HTMLButtonElement;
  b.type = 'button';
  b.onclick = onClick;
  return b;
}

/** Zapíše text jen při změně, ať se zbytečně nepřekresluje stránka. */
function put(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

const scene = new Scene($<HTMLCanvasElement>('stage'));
const audio = new Audio();

const SAVE = 'tlapkov.progress';
let progress = parseProgress(localStorage.getItem(SAVE));
let starsBefore = progress.stars; // stav na začátku hry, podle něj se pozná, co přibylo
let credited = 0; // za kolik odražených vln už jsou hvězdičky připsané

// Číslo z adresy platí jen pro první hru, „Nová hra“ má být opravdu nová.
let urlSeed = Number(new URLSearchParams(location.search).get('seed')) || undefined;
let game = newGame(urlSeed);
let running = false; // hra běží (úvodní okno je zavřené)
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
  localStorage.setItem(SAVE, JSON.stringify(p));
}

const live = () => running && !paused && !browsing && game.phase === 'play';

// ---------- Karty ----------

function cardFace(key: CardKey, up: boolean, hint = ''): HTMLButtonElement {
  const def = CARDS[key];
  const b = el('button', `card ${def.type}${up ? ' up' : ''}`) as HTMLButtonElement;
  b.type = 'button';
  const face = el('span', 'face');
  const art = document.createElement('canvas');
  art.width = 262;
  art.height = 172;
  const c = art.getContext('2d')!;
  c.scale(2, 2);
  drawCardArt(c, key, 131, 86, up);
  face.append(art, el('span', 'name', def.name + (up ? ' +' : '')), el('span', 'text', cardText(key, up)));
  b.append(face, el('span', 'cost', String(def.cost)));
  if (hint) b.append(el('span', 'key', hint));
  return b;
}

function portrait(look: Look, size: number, k: number, y: number): HTMLCanvasElement {
  const cv = document.createElement('canvas');
  cv.width = cv.height = size * 2;
  const c = cv.getContext('2d')!;
  c.translate(size * 0.98, y * 2);
  c.scale(k * 2, k * 2);
  drawCat(c, look, { t: 0.4 });
  return cv;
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
      e.style.animationDelay = `${i * 35}ms`;
      e.addEventListener('pointerdown', (ev) => startDrag(ev, card));
      // Klávesnice: Enter na kartě. Myš řeší startDrag.
      e.addEventListener('click', (ev) => { if (ev.detail === 0) useCard(card); });
      handEls.set(card.id, e);
    }
    // Karta se mohla při dobrání hned vrátit, pořadí proto hlídáme u každé.
    if (box.children[i] !== e) box.insertBefore(e, box.children[i] ?? null);
    put(e.querySelector('.key')!, String(i + 1));
    const no = game.whyNot(card);
    e.classList.toggle('off', no !== null && game.phase === 'play');
    e.classList.toggle('sel', chosen === card.id);
    e.title = no && game.phase === 'play' ? no : '';
  });
}

/** Zahraje kartu bez cíle, nebo ji vybere a čeká na cíl. */
function useCard(card: Card): void {
  picked.clear();
  if (!live()) return paused ? toast('Hra stojí. Karty můžeš jen číst') : undefined;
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
  toast(text);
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
$('mute').onclick = () => { audio.toggle(); };
$('deck').onclick = () => showDeck();

function togglePause(to = !paused): void {
  if (!running || ended || game.phase !== 'play') return;
  paused = to;
  cancel();
  const b = $('banner');
  b.classList.remove('show');
  b.classList.toggle('stay', paused);
  if (paused) b.textContent = 'Pauza';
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
    case 'Escape': cancel(); break;
    case 'KeyM': audio.toggle(); break;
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

document.addEventListener('visibilitychange', () => { if (document.hidden && live()) togglePause(true); });
addEventListener('pointerdown', () => audio.unlock(), { capture: true });
addEventListener('keydown', () => audio.unlock(), { capture: true });

// ---------- Ukazatele ----------

$('draw').append(el('span', 'fill'), el('span', 'big'), el('b', '', 'Nová ruka'), el('small'));
$('draw').title = 'Odhodí ruku a dobere novou (R). Dokud běží časovač, stojí rybku za každou zbývající sekundu';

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
  `Stupeň ${level}: ${LEVELS.slice(level > 1 ? 1 : 0, level).map((l) => l.text).join('. ')}`;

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
  put($('tax'), `+${game.tax} za ${Math.ceil(game.taxTimer)} s`);
  put($('people'), `${game.free} / ${game.citizens}`);

  const more = game.wave < WAVE_COUNT;
  put($('wave-title'), `Vlna ${Math.min(game.wave + (more ? 1 : 0), WAVE_COUNT)} z ${WAVE_COUNT}`);
  put($('wave-time'), more ? `za ${clock(game.waveTimer)}` : 'poslední boj');
  const call = $('call');
  call.hidden = !more;
  put(call, `Zavolat hned (+${game.earlyBonus})`);
  call.title = 'Zavolá vlnu dřív a dá rybky za ušetřený čas (N)';

  const draw = $('draw');
  const cost = game.redrawCost;
  draw.classList.toggle('ready', cost === 0);
  draw.style.setProperty('--p', String(1 - game.drawTimer / game.drawPeriod));
  put(draw.querySelector('.big')!, cost ? String(cost) : 'R');
  put(draw.querySelector('small')!, cost ? `za ${cost} ${plural(cost, 'rybku', 'rybky', 'rybek')}` : 'zdarma');

  const lead = $('leader');
  const haul = game.hand.length * RULES.leaderGoldPerCard;
  lead.classList.toggle('ready', game.leaderTimer <= 0);
  lead.style.setProperty('--p', String(1 - game.leaderTimer / RULES.leaderPeriod));
  put(lead.querySelector('small')!, game.leaderTimer > 0
    ? `za ${Math.ceil(game.leaderTimer)} s`
    : game.setup.leader === 'micka' ? `+${haul} ${plural(haul, 'rybka', 'rybky', 'rybek')}` : 'připravený');

  put($('deck'), `Balíček ${game.allCards().length}`);
  put($('pause'), paused ? 'Pokračovat' : 'Pauza');
  put($('mute'), audio.muted ? 'Zvuk vypnutý' : 'Zvuk');

  for (const s of [0, 1]) $(`fore-${s}`).classList.toggle('soon', more && game.waveTimer < 12);
  const next = game.nextWave;
  const key = `${game.wave}|${game.advisors.join()}`;
  if (key !== hudKey || next !== shownWave) {
    hudKey = key;
    shownWave = next;
    forecast($('fore-0'), next?.left ?? []);
    forecast($('fore-1'), next?.right ?? []);
    $('advisors').replaceChildren(...game.advisors.map((a) => {
      const cv = portrait(ADVISOR_LOOKS[a], 48, 0.78, 66);
      cv.title = `${ADVISORS[a].name}: ${ADVISORS[a].text}`;
      return cv;
    }));
  }
}

function forecast(box: HTMLElement, groups: Group[]): void {
  box.replaceChildren();
  if (groups.length) box.append('Další vlna', slimeList(groups));
}

function slimeList(groups: Group[]): HTMLElement {
  const list = el('div', 'slimes');
  for (const [key, n] of groups) {
    const item = el('span');
    item.title = ENEMIES[key].name;
    item.append(slimeIcon(key, key === 'kral' || key === 'velky' ? 44 : 30), `${n}×`);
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
      el('h2', '', `Vlna ${c.wave} odražená`),
      el('p', '', c.up
        ? 'Za těžší cestu jsou karty v nabídce rovnou vylepšené.'
        : 'Vyber si kartu do balíčku. Menší balíček točí nejlepší karty častěji.'),
      row(...c.options.map((k, i) => pickable(cardFace(k, c.up, String(i + 1)), done(() => game.pickCard(i))))),
      esc(button('Nechci žádnou', 'btn', done(() => game.pickCard(null)))),
    );
  } else if (c.kind === 'path') {
    showPanel(
      el('h2', '', `Kudy přijde ${c.wave}. vlna?`),
      el('p', '', 'Průzkumnice našly dvě cesty a jednu stihnete zatarasit. Vyber tu, kterou slizy přijdou.'),
      row(...c.options.map((p, i) => pickable(pathFace(p, i), done(() => game.pickPath(i))))),
      el('p', 'guard', `Tvoje obrana: vlevo ${guard(0)}, vpravo ${guard(1)}.`),
    );
  } else if (c.kind === 'event') {
    const ev = EVENTS[c.key];
    const art = document.createElement('canvas');
    art.width = 360;
    art.height = 300;
    const ctx = art.getContext('2d')!;
    ctx.scale(2, 2);
    drawEvent(ctx, c.key, 180, 150);
    const body = el('div');
    body.append(el('h2', '', ev.name), el('p', '', c.result ?? ev.text));
    if (c.result !== null) {
      body.append(esc(button('Jít dál', 'btn main pick', done(() => game.leaveEvent()))));
    } else {
      body.append(el('p', 'guard', `Máš ${Math.floor(game.gold)} ${plural(Math.floor(game.gold), 'rybku', 'rybky', 'rybek')}.`));
      ev.options.forEach((o, i) => {
        const b = pickable(button('', 'option', () => undefined), () => {
          report(game.pickEvent(i));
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
      el('h2', '', 'Přišla ti pomoct rádkyně'),
      el('p', '', 'Zůstane do konce hry.'),
      row(...c.options.map((a, i) => pickable(advisorFace(a), done(() => game.pickAdvisor(i))))),
    );
  } else if (c.kind === 'shop') {
    showPanel(
      el('h2', '', 'Obchodnice vybalila zboží'),
      el('p', '', `Každá karta stojí ${game.mods.shopPrice} rybek. Máš jich ${Math.floor(game.gold)}.`),
      row(...c.options.map((o, i) => {
        const b = pickable(cardFace(o.key, false, String(i + 1)), () => {
          report(game.buy(i));
          showChoice(c);
        });
        b.disabled = o.sold || game.gold < game.mods.shopPrice;
        return b;
      })),
      esc(button('Jít dál', 'btn main', done(() => game.leaveShop()))),
    );
  } else showImprove(c.wave);
}

/** Cesta na rozcestí: co přijde zleva, co zprava a co za to. */
function pathFace(p: Path, i: number): HTMLButtonElement {
  const b = button('', `path${p.reward ? ' hard' : ''}`, () => undefined);
  const sides = el('span', 'sides');
  for (const [label, groups] of [['Zleva', p.wave.left], ['Zprava', p.wave.right]] as const) {
    const s = el('span');
    s.append(el('small', '', label), groups.length ? slimeList(groups) : el('i', '', 'nikdo'));
    sides.append(s);
  }
  b.append(
    el('small', 'tag', p.reward ? 'Těžší cesta' : 'Klidnější cesta'), el('b', '', p.wave.name), sides,
    el('span', 'reward', p.reward ? REWARDS[p.reward] : 'Běžná odměna'), el('span', 'key', String(i + 1)),
  );
  return b;
}

function guard(side: Side): string {
  const n = game.units.filter((u) => u.wall.side === side).length;
  const wall = game.frontWall(side);
  return `${n} ${plural(n, 'obránkyně', 'obránkyně', 'obránkyň')}${wall ? ` a hradba ${Math.ceil(wall.hp)}` : ''}`;
}

function personFace(look: Look, name: string, text: string): HTMLButtonElement {
  const b = button('', 'person', () => undefined);
  b.append(portrait(look, 110, 1.12, 106), el('b', '', name), el('span', '', text));
  return b;
}
const advisorFace = (a: AdvisorKey) => personFace(ADVISOR_LOOKS[a], ADVISORS[a].name, ADVISORS[a].text);
const leaderFace = (l: LeaderKey) =>
  personFace(LEADER_LOOKS[l], LEADERS[l].name, `${LEADERS[l].skill}: ${LEADERS[l].text}`);

function showImprove(wave: number): void {
  let sel: Card | null = null;
  const info = el('p', '', 'Vyber kartu.');
  const up = button('Vylepšit', 'btn main', () => { if (sel) { audio.click(); game.improve(sel.id, 'up'); } });
  const rm = button('Odstranit', 'btn', () => { if (sel) { audio.click(); game.improve(sel.id, 'remove'); } });
  up.disabled = rm.disabled = true;
  const grid = cardGrid((card, e) => {
    sel = card;
    grid.querySelector('.sel')?.classList.remove('sel');
    e.classList.add('sel');
    up.disabled = card.up;
    rm.disabled = !game.canRemove;
    info.textContent = card.up ? 'Tahle karta už je vylepšená.' : `Po vylepšení: ${cardText(card.key, true)}`;
  });
  showPanel(
    el('h2', '', `Úprava balíčku po ${wave}. vlně`),
    el('p', '', 'Jednu kartu můžeš vylepšit, nebo odstranit.'),
    grid, info, up, rm,
    esc(button('Nechat být', 'btn', () => game.improve(null))),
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
    el('h2', '', 'Tvůj balíček'),
    el('p', '', `V ruce ${game.hand.length}, k dobrání ${game.deck.length}, odložené ${game.discard.length}.`),
    cardGrid(),
    esc(button('Zpět do hry', 'btn main', () => { browsing = false; close(); })),
  );
}

/** Úvod s pravidly. Nový hráč z něj jde rovnou do hry, ostatní zpátky na přehled. */
function showIntro(): void {
  const fresh = !progress.games && !progress.stars;
  const art = document.createElement('canvas');
  art.width = 460;
  art.height = 540;
  const c = art.getContext('2d')!;
  c.translate(170, 500);
  c.save();
  c.scale(5, 5);
  drawCat(c, UNIT_LOOKS.drapalka, { t: 0.4 });
  c.restore();
  c.translate(200, 16);
  c.scale(3, 3);
  drawSlime(c, 'zeleny', { t: 0.4, moving: false });

  const how = el('ul', 'how');
  for (const [b, t] of [
    ['Hraj karty za rybky.', 'Klikni na kartu a pak na stranu, kam má jít, nebo ji tam přetáhni.'],
    ['Nech někoho doma.', 'Volné obyvatelky platí daň, obránkyně ne.'],
    ['Hlídej obě strany.', 'Nahoře vidíš, odkud přijde další vlna. Obránkyně můžeš kdykoli přesunout.'],
    ['Vybírej cestu.', 'Po vlně často rozhodneš, která přijde příště. Těžší cesta má odměnu navíc.'],
    ['Mezerník hru zastaví,', 'když si chceš v klidu přečíst karty.'],
    ['Sbírej hvězdičky.', 'Za každou odraženou vlnu je jedna, i když nakonec prohraješ. Odemykají nové karty.'],
  ]) {
    const li = el('li');
    li.append(el('b', '', b), ` ${t}`);
    how.append(li);
  }
  const text = el('div');
  text.append(
    el('h1', '', 'Tlapkov'),
    el('p', '', 'Slizy se valí na městečko kočko-holek. Ubraň radnici 10 vln a poraz Krále Sliza.'),
    how,
    fresh
      ? button('Začít hru', 'btn main', () => { audio.click(); start(); })
      : esc(button('Zpět', 'btn main', () => { audio.click(); showHome(); })),
  );
  const box = el('div', 'start');
  box.append(art, text);
  showPanel(box).querySelector('button')?.focus();
}

const starsText = (n: number) => `${n} ${plural(n, 'hvězdička', 'hvězdičky', 'hvězdiček')}`;

function unlockInfo(u: Unlock): { kind: string; name: string; text: string } {
  if (u.kind === 'card') return { kind: 'Karta', name: CARDS[u.key].name, text: cardText(u.key, false).replace('\n', ' ') };
  if (u.kind === 'advisor') return { kind: 'Rádkyně', ...ADVISORS[u.key] };
  const l = LEADERS[u.key];
  return { kind: 'Vůdkyně', name: l.name, text: `Jiný startovní balíček. ${l.skill}: ${l.text}` };
}

/** Kolik hvězdiček hráč má a kolik chybí k dalšímu odemčení. */
function starBar(): HTMLElement {
  const next = nextUnlock(progress.stars);
  const from = unlocksAt(progress.stars).at(-1)?.stars ?? 0;
  const box = el('div', 'starbar');
  const track = el('div', 'track');
  track.style.setProperty('--p', String(next ? (progress.stars - from) / (next.stars - from) : 1));
  const count = el('b', '', String(progress.stars));
  count.prepend(el('i', 'star'));
  count.title = starsText(progress.stars);
  box.append(count, track, el('span', '', next
    ? `Ještě ${starsText(next.stars - progress.stars)} a odemkneš: ${unlockInfo(next).name}`
    : 'Všechno je odemčené'));
  return box;
}

function unlockChip(u: Unlock, show: (text: string) => void): HTMLElement {
  const open = u.stars <= progress.stars;
  const info = unlockInfo(u);
  const b = button('', `unlock${open ? ' open' : ''}`, () => tell());
  const tell = () => show(`${info.kind} ${info.name}. ${info.text}`);
  b.onmouseenter = b.onfocus = tell;
  if (u.kind === 'card') {
    const art = document.createElement('canvas');
    art.width = 152;
    art.height = 112;
    const c = art.getContext('2d')!;
    c.scale(2, 2);
    drawCardArt(c, u.key, 76, 56);
    b.append(art);
  } else {
    const look = u.kind === 'advisor' ? ADVISOR_LOOKS[u.key] : LEADER_LOOKS[u.key];
    b.append(portrait(look, 56, 0.6, 54));
  }
  const price = el('small', '', open ? 'Odemčeno' : String(u.stars));
  if (!open) price.prepend(el('i', 'star'));
  b.append(el('span', '', info.name.split(' ').at(-1)), price);
  return b;
}

/** Přehled mezi hrami: postup, volba vůdkyně a stupně obtížnosti. */
function showHome(focus = '.main'): void {
  running = false;
  const pick = (change: Partial<Progress>, back: string) => {
    audio.click();
    save({ ...progress, ...change });
    showHome(back);
  };

  const records = el('p', 'records', !progress.games
    ? 'Zatím žádná dohraná hra'
    : [
      `${progress.games} ${plural(progress.games, 'hra', 'hry', 'her')}`,
      `${progress.wins} ${plural(progress.wins, 'výhra', 'výhry', 'výher')}`,
      progress.fastest ? `nejrychlejší výhra ${clock(progress.fastest)}` : `nejdál ${progress.bestWave}. vlna`,
    ].join(', '));

  const detail = el('p', 'detail', 'Najeď na obrázek a uvidíš, co umí.');
  const unlocks = el('div', 'unlocks');
  unlocks.append(...UNLOCKS.map((u) => unlockChip(u, (text) => put(detail, text))));

  const levels = el('div', 'levels');
  LEVELS.forEach((_, i) => {
    const n = i + 1;
    const b = button(String(n), 'level', () => pick({ level: n }, `.level:nth-child(${n})`));
    b.disabled = n > openLevels(progress);
    b.title = b.disabled ? `Odemkneš výhrou na stupni ${i}` : levelText(n);
    b.setAttribute('aria-pressed', String(n === progress.level));
    levels.append(b);
  });
  const rules = el('ul', 'mods');
  for (const l of LEVELS.slice(progress.level > 1 ? 1 : 0, progress.level)) rules.append(el('li', '', l.text));
  const open = openLevels(progress);
  if (open < LEVELS.length) rules.append(el('li', 'locked', `Stupeň ${open + 1} odemkneš výhrou na stupni ${open}`));

  const leaders = el('div', 'leaders');
  LEADER_KEYS.forEach((key, i) => {
    const l = LEADERS[key];
    const b = button('', 'leader', () => pick({ leader: key }, `.leader:nth-child(${i + 1})`));
    const has = hasLeader(progress, key);
    const text = el('span');
    text.append(el('b', '', l.name), el('small', '', has
      ? `${l.skill}: ${l.text}`
      : `Odemkneš za ${starsText(UNLOCKS.find((u) => u.key === key)!.stars)}`));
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
  choices.append(col('Obtížnost', levels, rules), col('Vůdkyně', leaders));
  const panel = showPanel(
    el('h1', '', 'Tlapkov'), records, starBar(), unlocks, detail, choices,
    button('Začít hru', 'btn main', () => { audio.click(); start(); }),
    button('Jak se hraje', 'btn', () => { audio.click(); showIntro(); }),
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
  const won = game.phase === 'won';
  const { level } = game.setup;
  const opened = openLevels(progress);
  const last = { won, level, cleared: game.cleared, time: game.time };
  save(finishGame(progress, last));
  const newLevel = openLevels(progress) > opened ? openLevels(progress) : 0;
  const fresh = UNLOCKS.filter((u) => u.stars > starsBefore && u.stars <= progress.stars);
  const sums = el('div', 'sums');
  for (const [n, label] of [
    [String(game.cleared), plural(game.cleared, 'odražená vlna', 'odražené vlny', 'odražených vln')],
    [String(game.stats.splats), 'rozpláclé slizy'],
    [String(Math.floor(game.stats.earned)), 'vydělané rybky'],
    [clock(game.time), 'délka hry'],
  ]) {
    const d = el('div');
    d.append(el('b', '', n), label);
    sums.append(d);
  }
  showPanel(
    el('h1', '', won ? 'Tlapkov je zachráněný!' : 'Radnice padla'),
    el('p', '', won
      ? 'Král Sliz je jen loužička na dlažbě.'
      : `Slizy prorazily v ${game.wave}. vlně. Obyvatelky stihly utéct a město postaví znovu.`),
    sums,
    el('h2', 'gain', `+${starsText(progress.stars - starsBefore)}`),
    starBar(),
    ...(fresh.length ? [
      el('p', 'news', fresh.some((u) => u.kind !== 'leader')
        ? 'Nově odemčeno. Od příští hry na to můžeš narazit v nabídkách:'
        : 'Nově odemčeno. Vybereš si ji v přehledu:'),
      row(...fresh.map((u) => {
        const face = u.kind === 'card' ? cardFace(u.key, false) : u.kind === 'advisor' ? advisorFace(u.key) : leaderFace(u.key);
        face.tabIndex = -1;
        face.classList.add('still');
        return face;
      })),
    ] : []),
    ...(newLevel ? [el('p', 'news', `Odemkl se stupeň obtížnosti ${newLevel}: ${LEVELS[newLevel - 1].text}.`)] : []),
    newLevel
      ? button(`Zkusit stupeň ${newLevel}`, 'btn main', () => { save({ ...progress, level: newLevel }); restart(); })
      : button('Nová hra', 'btn main', () => restart()),
    button('Stejná hra znovu', 'btn', () => restart(game.seed, game.setup)),
    esc(button('Přehled', 'btn', () => { audio.click(); showHome(); })),
  );
}

function restart(seed?: number, setup?: Setup): void {
  game = newGame(seed, setup);
  running = true;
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
  close();
  banner(game.setup.level > 1 ? `Stupeň ${game.setup.level}` : 'Připrav obranu');
}

// ---------- Smyčka ----------

function resize(): void { scene.resize($('bottom').offsetHeight); }
addEventListener('resize', resize);

function handle(events: GameEvent[]): void {
  scene.consume(events);
  audio.consume(events);
  for (const e of events) {
    if (e.k === 'cleared') {
      save(addWaves(progress, e.n - credited));
      credited = e.n;
    }
    if (e.k === 'wave') banner(e.n === WAVE_COUNT ? 'Přichází Král Sliz!' : `Vlna ${e.n}`);
  }
}

let before = performance.now();
let debt = 0;

function frame(now: number): void {
  const dt = Math.min(0.1, (now - before) / 1000);
  before = now;

  if (live()) {
    debt += dt;
    while (debt >= STEP && game.phase === 'play') {
      game.step(STEP);
      debt -= STEP;
    }
  }
  if (game.events.length) handle(game.events.splice(0));
  for (const id of picked) if (!game.units.some((u) => u.id === id)) picked.delete(id);

  if (game.choice !== shownChoice) {
    shownChoice = game.choice;
    cancel();
    if (shownChoice) showChoice(shownChoice);
    else close();
  }
  if (!ended && (game.phase === 'won' || game.phase === 'lost')) {
    ended = true;
    showEnd();
  }

  syncHand();
  syncHud();
  const card = game.hand.find((c) => c.id === chosen);
  const target = card ? CARDS[card.key].target : 'none';
  scene.draw(game, live() ? debt / STEP : 1, paused || browsing ? 0 : dt, {
    kind: target !== 'none' ? target : picked.size ? 'wall' : null,
    hover,
    selected: picked,
    valid: (t) => (card ? game.whyNot(card, t) === null : !!game.frontWall(t.side)),
  });
  requestAnimationFrame(frame);
}

// Písmo musí být načtené, než se s ním začne kreslit na plátno.
await document.fonts.load('800 20px "Baloo 2 Variable"', 'Žluťoučký').catch(() => undefined);
resize();
if (progress.games || progress.stars) showHome();
else showIntro();
requestAnimationFrame(frame);

if (import.meta.env.DEV) {
  Object.assign(window, { tlapkov: { get game() { return game; } } });
}
