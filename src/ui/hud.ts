// Ukazatele kolem bojiště: rybky, vlna, předpověď, vůdkyně a nová ruka.
import { num, plural, tr } from '../i18n.ts';
import { CHALLENGES } from '../sim/challenges.ts';
import { ADVISORS, BOSSES, ENEMIES, LEADERS, LEVELS, RULES, slimeNote } from '../sim/data.ts';
import type { EnemyKey } from '../sim/data.ts';
import { STAGES, WAVE_COUNT, variants } from '../sim/encounters.ts';
import type { Group } from '../sim/encounters.ts';
import { app, scene } from './app.ts';
import { ADVISOR_LOOKS, LEADER_LOOKS, UNIT_LOOKS, drawCat, fish } from './art.ts';
import { touch } from './device.ts';
import { $, clock, el, put } from './dom.ts';
import { portrait } from './faces.ts';
import { slimeIcon } from './scene.ts';
import { settings } from './settings.ts';
import { firstPip, waveText } from './wave.ts';

export function initHud(): void {
  scene.roof = (side) => $(`fore-${side}`).getBoundingClientRect().bottom;
  $('draw').append(el('span', 'fill'), el('span', 'big'), el('b', '', tr('Nová ruka')), el('small'));
  $('draw').title = tr('Odhodí ruku a dobere novou (R). Dokud běží časovač, stojí rybku za každou zbývající sekundu');
  dressLeader();
  fish($<HTMLCanvasElement>('fish-icon').getContext('2d')!, 31, 22, 21, '#ffc94d');
  {
    const c = $<HTMLCanvasElement>('cat-icon').getContext('2d')!;
    c.translate(27, 91);
    c.scale(1.02, 1.02);
    drawCat(c, UNIT_LOOKS.drapalka, { t: 0.4 });
  }
  const icon = $('fish-icon');
  scene.purse = {
    at: () => {
      const { left, top, width, height } = icon.getBoundingClientRect();
      return { x: left + width / 2, y: top + height / 2 };
    },
    // Rybka dopadla: počítadlo poskočí.
    land: () => { if (!icon.getAnimations().length) icon.animate([{ scale: 1 }, { scale: 1.35, rotate: '-8deg' }, { scale: 1 }], 190); },
  };
}

export function dressLeader(): void {
  const key = app.game.setup.leader;
  const { name, skill, text } = LEADERS[key];
  const b = $('leader');
  // Portrét je až za výplní, aby ho nepřekryla.
  b.replaceChildren(el('span', 'fill'), el('b', '', skill), el('small'), portrait(LEADER_LOOKS[key], 92, 0.94, 86));
  b.title = `${name} (Q): ${text}`;
  const { challenge, level } = app.game.setup;
  $('wave-title').parentElement!.title = challenge ? `${CHALLENGES[challenge].name}: ${CHALLENGES[challenge].text}` : levelText(level);
}

export const levelText = (level: number) =>
  `${tr('Stupeň {0}', level)}: ${LEVELS.slice(level > 1 ? 1 : 0, level).map((l) => l.text).join('. ')}`;

let hudKey = '';
let shownWave = app.game.nextWave;

/** Po změně hry překreslí i to, co se jinak mění jen s vlnou. */
export const resetHud = (): void => { hudKey = ''; };

export function syncHud(): void {
  put($('gold'), String(Math.floor(app.game.gold)));
  put($('tax'), tr('+{0} za {1} s', app.game.tax, Math.ceil(app.game.taxTimer)));
  put($('people'), `${app.game.free} / ${app.game.citizens}`);

  const more = app.game.moreWaves;
  put($('wave-title'), waveText(app.game, app.game.lastWave));
  put($('wave-time'), more ? tr('za {0}', clock(app.game.waveTimer)) : tr('poslední boj'));
  syncPips();
  const call = $('call');
  call.hidden = !more;
  put(call, tr('Zavolat hned (+{0})', app.game.earlyBonus));
  call.dataset.n = `+${app.game.earlyBonus}`;
  call.title = tr('Zavolá vlnu dřív a dá rybky za ušetřený čas (N)');

  const draw = $('draw');
  const cost = app.game.redrawCost;
  draw.classList.toggle('ready', cost === 0);
  draw.style.setProperty('--p', String(1 - app.game.drawTimer / app.game.drawPeriod));
  put(draw.querySelector('.big')!, cost ? String(cost) : touch ? '0' : 'R');
  put(draw.querySelector('small')!, cost ? `${cost} ${plural(cost, 'rybka', 'rybky', 'rybek')}` : tr('zdarma'));

  const lead = $('leader');
  const haul = app.game.hand.length * RULES.leaderGoldPerCard;
  lead.classList.toggle('ready', app.game.leaderTimer <= 0);
  lead.style.setProperty('--p', String(1 - app.game.leaderTimer / app.game.leaderPeriod));
  put(lead.querySelector('small')!, app.game.leaderTimer > 0
    ? tr('za {0} s', Math.ceil(app.game.leaderTimer))
    : app.game.setup.leader === 'micka' ? `+${haul} ${plural(haul, 'rybka', 'rybky', 'rybek')}` : tr('připravený'));

  put($('deck'), tr('Balíček {0}', app.game.allCards().length));
  $('deck').dataset.n = String(app.game.allCards().length);
  $('pause').classList.toggle('on', app.paused);
  put($('pause'), app.paused ? tr('Pokračovat') : tr('Pauza'));
  put($('speed'), `${num(settings.speed)}×`);
  $('speed').classList.toggle('fast', settings.speed > 1);

  for (const s of [0, 1]) $(`fore-${s}`).classList.toggle('soon', more && app.game.waveTimer < 12);
  const next = app.game.nextWave;
  const key = `${app.game.setup.level}|${app.game.wave}|${app.game.bossWave}|${firstPip(app.game)}|${app.game.advisors.join()}`;
  if (key !== hudKey || next !== shownWave) {
    hudKey = key;
    shownWave = next;
    forecast($('fore-0'), next?.left ?? []);
    forecast($('fore-1'), next?.right ?? []);
    dressPips();
    const { bosses, bossWave } = app.game;
    $('boss').hidden = !next || !bosses.length;
    if (next && bosses.length) {
      $('boss').classList.toggle('duo', bosses.length > 1);
      $('boss').replaceChildren(
        ...bosses.map((b) => slimeIcon(b, 34)), el('small', '', tr('{0}. vlna', bossWave)),
        el('b', '', bosses.length > 1 ? tr('Dva bossové') : BOSSES[bosses[0]].wave),
      );
    }
    $('advisors').replaceChildren(...app.game.advisors.map((a) => {
      const cv = portrait(ADVISOR_LOOKS[a], 48, 0.78, 66);
      cv.title = `${ADVISORS[a].name}: ${ADVISORS[a].text}`;
      return cv;
    }));
    // V telefonu jsou přes sebe a klepnutí je vysvětlí všechny.
    $('advisors').dataset.tip = app.game.advisors.map((a) => `${ADVISORS[a].name}: ${ADVISORS[a].text}`).join('\n');
    $('advisors').dataset.more = app.game.advisors.length > 3 ? `+${app.game.advisors.length - 2}` : '';
  }
}

/** Velký sliz nebo boss, kterého vlna přinese, jinak nic. */
function bossOf(wave: number): EnemyKey | null {
  const [boss] = app.game.bossesAt(wave);
  // Výzva má vlny pevně dané.
  if (app.game.setup.challenge) return boss ?? app.game.kindsAt(wave).find((k) => ENEMIES[k].heavy) ?? null;
  if (wave >= WAVE_COUNT) return boss ?? null;
  const i = wave - 1;
  // Na rozcestí se neví, kterou cestu hráč zvolí.
  if ('easy' in STAGES[i]) return null;
  const heavy = variants(STAGES[i]).flatMap((w) => [...w.left, ...w.right]).find(([k]) => ENEMIES[k].heavy);
  return heavy ? heavy[0] : null;
}

/** Políčka pruhu postupu, jedno za každou vlnu. Bossové vlny mají obrázek slizu. */
function dressPips(): void {
  const first = firstPip(app.game);
  const { lastWave } = app.game;
  $('pips').replaceChildren(...Array.from({ length: lastWave }, (_, i) => {
    const n = first + i;
    const pip = el('span', 'pip');
    const boss = bossOf(n);
    const bosses = app.game.bossesAt(n);
    const names = boss && (bosses.length ? bosses : [boss]).map((k) => ENEMIES[k].name).join(', ');
    pip.title = names ? tr('{0}. vlna: {1}', n, names) : tr('{0}. vlna', n);
    if (boss) {
      pip.classList.add('boss');
      pip.append(slimeIcon(boss, n === lastWave ? 22 : 17));
    }
    return pip;
  }));
  const big = [...$('pips').querySelectorAll<HTMLElement>('.boss')].map((p) => p.title);
  $('pips').parentElement!.dataset.tip = [levelText(app.game.setup.level), ...big].join('\n');
}

/** Odražené vlny jsou plné, ta, co právě běží, svítí, a do další se plní odpočet. */
function syncPips(): void {
  const g = app.game;
  const first = firstPip(g);
  $('pips').querySelectorAll<HTMLElement>('.pip').forEach((pip, i) => {
    const n = first + i;
    pip.classList.toggle('done', n <= g.cleared);
    pip.classList.toggle('fight', n > g.cleared && n <= g.wave);
    const next = n === g.wave + 1;
    pip.classList.toggle('next', next);
    pip.style.setProperty('--p', next ? String(1 - g.waveTimer / g.mods.wavePeriod) : '0');
  });
}

function forecast(box: HTMLElement, groups: Group[]): void {
  box.replaceChildren();
  box.dataset.tip = slimeNotes(groups);
  if (groups.length) box.append(tr('Další vlna'), slimeList(groups), ...hints(groups));
}

const slimeNotes = (groups: Group[]) => [...new Set(groups.map(([key]) => `${ENEMIES[key].name}: ${ENEMIES[key].note}`))].join('\n');

export function slimeList(groups: Group[]): HTMLElement {
  const list = el('div', 'slimes');
  for (const [key, n] of groups) {
    const item = el('span');
    item.title = `${ENEMIES[key].name}: ${slimeNote(key)}`;
    item.append(slimeIcon(key, ENEMIES[key].heavy ? 44 : 30), `${n}×`);
    list.append(item);
  }
  return list;
}

/** U slizů, které mění plán, nestačí obrázek. Každý druh se vysvětlí jednou. */
export function hints(groups: Group[]): HTMLElement[] {
  return [...new Set(groups.map(([key]) => ENEMIES[key]))].filter((e) => e.hint).map((e) => {
    const line = el('span', 'hint');
    line.append(el('b', '', e.name), ` ${e.hint}`);
    return line;
  });
}
