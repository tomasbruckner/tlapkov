// Okna během hry: výběry mezi vlnami, balíček a boss.
import { plural, tr } from '../i18n.ts';
import { formName, formText } from '../sim/branches.ts';
import { BOSSES, CARDS, ENEMIES, FOIL_TEXT, STYLE_KEYS } from '../sim/data.ts';
import type { Side } from '../sim/data.ts';
import { REWARDS } from '../sim/encounters.ts';
import { EVENTS, sequels } from '../sim/events.ts';
import type { Card, Choice, Path } from '../sim/game.ts';
import { app, audio, cancel, note, saveGame } from './app.ts';
import { dropCard, keepCard, upgradeCard } from './card-fx.ts';
import { button, canvas, el } from './dom.ts';
import { drawEvent } from './event-art.ts';
import { advisorFace, cardFace, styleTag } from './faces.ts';
import { report } from './feedback.ts';
import { hints, slimeList } from './hud.ts';
import { close, esc, pickable, row, showPanel } from './panel.ts';
import { slimeIcon } from './scene.ts';

export function showChoice(c: Choice): void {
  const done = (f: () => void) => () => { audio.click(); f(); };
  if (c.kind === 'card') {
    showPanel(
      el('h2', '', tr('Vlna {0} odražená', c.wave)),
      el('p', '', c.up
        ? tr('Za těžší cestu jsou karty v nabídce rovnou vylepšené.')
        : tr('Vyber si kartu do balíčku. Menší balíček točí nejlepší karty častěji.')),
      ...styleNote(),
      row(...c.options.map((k, i) => {
        const face = cardFace(k, c.up, String(i + 1));
        return pickable(face, done(() => { note(`card ${k} < ${c.options}`); app.game.pickCard(i); keepCard(face); }));
      })),
      esc(button(tr('Nechci žádnou'), 'btn', done(() => { note(`card - < ${c.options}`); app.game.pickCard(null); }))),
    );
  } else if (c.kind === 'path') {
    showPanel(
      el('h2', '', tr('Kudy přijde {0}. vlna?', c.wave)),
      el('p', '', tr('Průzkumnice našly dvě cesty a jednu stihnete zatarasit. Vyber tu, kterou slizy přijdou.')),
      row(...c.options.map((p, i) => pickable(pathFace(p, i), done(() => { note(`path ${p.reward ?? 'easy'} ${p.wave.name}`); app.game.pickPath(i); })))),
      el('p', 'guard', tr('Tvoje obrana: vlevo {0}, vpravo {1}.', guard(0), guard(1))),
    );
  } else if (c.kind === 'event') {
    const ev = EVENTS[c.key];
    const [art, ctx] = canvas(180, 150);
    drawEvent(ctx, c.key, 180, 150);
    const body = el('div');
    body.append(el('h2', '', ev.name), el('p', '', c.result ?? ev.text));
    if (c.result !== null) {
      body.append(esc(button(tr('Jít dál'), 'btn main pick', done(() => app.game.leaveEvent()))));
    } else {
      body.append(el('p', 'guard', tr('Máš {0}.', `${Math.floor(app.game.gold)} ${plural(Math.floor(app.game.gold), 'rybku', 'rybky', 'rybek')}`)));
      ev.options.forEach((o, i) => {
        const b = pickable(button('', 'option', () => undefined), () => {
          note(`event ${c.key} ${i + 1}`);
          report(app.game.pickEvent(i));
          saveGame();
          showChoice(c);
        });
        const back = sequels(o).length ? app.game.nextEventWave : undefined;
        b.append(el('b', '', o.label), el('span', '', back ? `${o.hint} ${tr('Pokračování přijde po {0}. vlně.', back)}` : o.hint));
        b.disabled = app.game.gold < (o.cost ?? 0);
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
      row(...c.options.map((a, i) => pickable(advisorFace(a), done(() => { note(`advisor ${a} < ${c.options}`); app.game.pickAdvisor(i); })))),
    );
  } else if (c.kind === 'shop') {
    showPanel(
      el('h2', '', tr('Obchodnice vybalila zboží')),
      el('p', '', tr('Každá karta stojí {0} rybek. Máš jich {1}.', app.game.mods.shopPrice, Math.floor(app.game.gold))),
      row(...c.options.map((o, i) => {
        const b = pickable(cardFace(o.key, false, String(i + 1)), () => {
          note(`buy ${o.key} < ${c.options.map((x) => x.key)}`);
          const no = app.game.buy(i);
          if (!no) keepCard(b);
          report(no);
          saveGame();
          showChoice(c);
        });
        b.disabled = o.sold || app.game.gold < app.game.mods.shopPrice;
        return b;
      })),
      esc(button(tr('Jít dál'), 'btn main', done(() => app.game.leaveShop()))),
    );
  } else showImprove(c.wave);
}

/** Řádek s tím, kolik karet kterého stylu hráč má. */
function styleNote(): HTMLElement[] {
  const mine = STYLE_KEYS.map((s) => ({ s, n: app.game.styleCount(s) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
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
    ...hints([...p.wave.left, ...p.wave.right]),
    el('span', 'reward', p.reward ? REWARDS[p.reward] : tr('Běžná odměna')), el('span', 'key', String(i + 1)),
  );
  return b;
}

function guard(side: Side): string {
  const n = app.game.units.filter((u) => u.wall.side === side).length;
  const wall = app.game.frontWall(side);
  const units = `${n} ${plural(n, 'obránkyně', 'obránkyně', 'obránkyň')}`;
  return wall ? tr('{0} a hradba {1}', units, Math.ceil(wall.hp)) : units;
}

function showImprove(wave: number): void {
  let sel: Card | null = null;
  let face: HTMLElement | null = null;
  const info = el('p', '', tr('Vyber kartu.'));
  const up = button(tr('Vylepšit'), 'btn main', () => { if (sel) { audio.click(); note(`up ${sel.key}`); app.game.improve(sel.id, 'up'); upgradeCard(face!, cardFace(sel.key, true)); } });
  const rm = button(tr('Odstranit'), 'btn', () => { if (sel) { audio.click(); note(`remove ${sel.key}`); app.game.improve(sel.id, 'remove'); dropCard(face!); } });
  up.disabled = rm.disabled = true;
  // Dvě větve vedle sebe, ať je vidět rozdíl. Kliknutí na jednu z nich kartu rovnou vylepší.
  const forks = el('div', 'forks');
  forks.hidden = true;
  const fork = (card: Card, alt: boolean) => {
    const b = pickable(button('', 'option', () => undefined), () => {
      audio.click();
      note(`up ${card.key}${alt ? '*' : ''}`);
      app.game.improve(card.id, alt ? 'alt' : 'up');
      upgradeCard(face!, cardFace(card.key, true, '', alt));
    });
    b.append(el('b', '', formName(card.key, true, alt)), el('span', '', formText(card.key, true, alt)));
    return b;
  };
  const grid = cardGrid((card, e) => {
    sel = card;
    face = e;
    grid.querySelector('.sel')?.classList.remove('sel');
    e.classList.add('sel');
    up.disabled = card.up;
    rm.disabled = !app.game.canRemove;
    const two = !card.up && app.game.canBranch(card.key);
    up.hidden = two;
    forks.hidden = !two;
    if (two) forks.replaceChildren(fork(card, false), fork(card, true));
    info.textContent = card.up ? tr('Tahle karta už je vylepšená.') : two ? tr('Vyber jednu ze dvou větví:')
      : tr('Po vylepšení: {0}', formText(card.key, true));
  });
  showPanel(
    el('h2', '', tr('Úprava balíčku po {0}. vlně', wave)),
    el('p', '', tr('Jednu kartu můžeš vylepšit, nebo odstranit.')),
    grid, info, forks, up, rm,
    esc(button(tr('Nechat být'), 'btn', () => app.game.improve(null))),
  );
}

function cardGrid(onPick?: (c: Card, e: HTMLElement) => void): HTMLElement {
  const grid = el('div', 'grid');
  const order = Object.keys(CARDS);
  for (const card of app.game.allCards().sort((a, b) => order.indexOf(a.key) - order.indexOf(b.key))) {
    const e = cardFace(card.key, card.up, '', card.alt);
    if (onPick) pickable(e, () => onPick(card, e));
    grid.append(e);
  }
  return grid;
}

export function showDeck(): void {
  if (!app.running || app.game.phase !== 'play') return;
  app.browsing = true;
  cancel();
  showPanel(
    el('h2', '', tr('Tvůj balíček')),
    el('p', '', tr('V ruce {0}, k dobrání {1}, odložené {2}.', app.game.hand.length, app.game.deck.length, app.game.discard.length)),
    ...styleNote(),
    cardGrid(),
    esc(button(tr('Zpět do hry'), 'btn main', () => { app.browsing = false; close(); })),
  );
}

export function showBoss(): void {
  if (!app.running || app.game.phase !== 'play') return;
  audio.click();
  app.browsing = true;
  cancel();
  const { bosses } = app.game;
  const boxes = bosses.map((key) => {
    const { wave, tip, turn } = BOSSES[key];
    const text = el('div');
    text.append(
      el('h2', '', wave),
      el('p', '', ENEMIES[key].note),
      el('h3', '', tr('V půlce životů')), el('p', '', turn), el('h3', '', tr('Jak se připravit')), el('p', '', tip),
    );
    const box = el('div', bosses.length > 1 ? 'boss duo' : 'boss');
    box.append(slimeIcon(key, bosses.length > 1 ? 120 : 180), text);
    return box;
  });
  showPanel(...boxes, el('p', '', FOIL_TEXT), esc(button(tr('Zpět do hry'), 'btn main', () => { app.browsing = false; close(); })));
}
