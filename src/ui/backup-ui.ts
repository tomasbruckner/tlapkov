// Obrazovky zálohy: uložení, nahrání a potvrzení. Obsah zálohy řeší backup.ts.
import { lang, tr } from '../i18n.ts';
import { CHALLENGES } from '../sim/challenges.ts';
import type { Setup } from '../sim/game.ts';
import type { Progress } from '../sim/progress.ts';
import type { Audio } from './audio.ts';
import { backupEntries, openBackup, packBackup } from './backup.ts';
import type { Opened } from './backup.ts';
import { button, el } from './dom.ts';
import { games } from './journal.ts';
import { settings, storeAll } from './settings.ts';
import { waveText } from './wave.ts';

/** Co je teď ve hře a čím se okna ovládají. */
export interface Now {
  progress: Progress;
  /** Rozehraná hra tak, jak se ukládá, nebo null. */
  game: { state: Record<string, unknown> } | null;
  audio: Audio;
  showPanel: (...content: (Node | string)[]) => HTMLElement;
  showSettings: () => void;
  /** Přestane rozehranou hru ukládat. */
  forget: () => void;
}

const RESTORED = 'restored'; // značka v historii stránky, přežije její obnovení

/** Po nahrání zálohy a obnovení stránky jednou řekne, že se to povedlo. */
export function restoredNote(): string {
  if (history.state !== RESTORED) return '';
  history.replaceState(null, '');
  return tr('Záloha je nahraná.');
}

/** Tlačítka do nastavení. */
export const backupButtons = (now: Now): HTMLElement => actions(
  button(tr('Zálohovat'), 'btn', () => { now.audio.click(); showBackup(now); }),
  button(tr('Nahrát zálohu'), 'btn', () => { now.audio.click(); showRestore(now); }),
);

function actions(...items: Node[]): HTMLElement {
  const d = el('div', 'actions');
  d.append(...items);
  return d;
}

function backToSettings(now: Now, label = tr('Zpět')): HTMLButtonElement {
  const b = button(label, 'btn', () => { now.audio.click(); now.showSettings(); });
  b.dataset.esc = '';
  return b;
}

function textBox(label: string): HTMLTextAreaElement {
  const t = document.createElement('textarea');
  t.className = 'report';
  t.spellcheck = false;
  t.setAttribute('aria-label', label);
  return t;
}

/** Záloha do souboru nebo jako text. */
function showBackup(now: Now): void {
  const text = textBox(tr('Text zálohy'));
  text.readOnly = true;
  // Z paměti, ne z úložiště. Záloha tak funguje i tam, kde prohlížeč ukládat nedovolí.
  text.value = packBackup({ progress: now.progress, history: games(), settings, lang, game: now.game });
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
  now.showPanel(
    el('h2', '', tr('Záloha postupu')),
    el('p', '', tr('Jsou v ní hvězdičky, úspěchy, výzvy, rekordy, odehrané hry, nastavení i rozehraná hra. Ulož si soubor, nebo zkopíruj text. Zpátky ho nahraješ v nastavení, třeba na jiném zařízení.')),
    text, actions(file, copy, backToSettings(now)),
  );
}

/** Nahrání zálohy ze souboru nebo vloženého textu. Přepíše se až po potvrzení. */
function showRestore(now: Now): void {
  const text = textBox(tr('Text zálohy'));
  text.placeholder = tr('Sem vlož text zálohy');
  const error = el('p', 'news');
  error.setAttribute('role', 'alert');
  const open = (content: string) => {
    const b = openBackup(content);
    if (typeof b !== 'string') return confirmRestore(now, b);
    now.audio.deny();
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
  const load = button(tr('Nahrát vložený text'), 'btn', () => { now.audio.click(); open(text.value); });
  load.disabled = true;
  text.oninput = () => { load.disabled = !text.value.trim(); error.textContent = ''; };
  now.showPanel(
    el('h2', '', tr('Nahrát zálohu')),
    el('p', '', tr('Vyber soubor se zálohou, nebo vlož její text. Než se něco přepíše, hra se zeptá.')),
    text, error, input,
    actions(button(tr('Vybrat soubor'), 'btn main', () => { now.audio.click(); input.click(); }), load, backToSettings(now)),
  );
}

/** Ukáže, o co hráč přijde a co dostane, a teprve pak zálohu zapíše. */
function confirmRestore(now: Now, b: Opened): void {
  const where = (game: unknown) => {
    const { state } = game as { state: { wave: number; endless?: boolean; route: unknown[]; setup: Setup } };
    const text = waveText(state, state.route.length);
    return state.setup.challenge ? `${CHALLENGES[state.setup.challenge].name}: ${text}` : text;
  };
  const table = el('table', 'compare');
  const line = (tag: string, ...cells: (string | number)[]) => {
    const r = el('tr');
    r.append(...cells.map((c, i) => el(i ? tag : 'th', '', String(c))));
    table.append(r);
  };
  line('th', '', tr('Teď ve hře'), tr('V záloze'));
  line('td', tr('Hvězdičky'), now.progress.stars, b.progress.stars);
  line('td', tr('Úspěchy'), now.progress.feats.length, b.progress.feats.length);
  line('td', tr('Výzvy'), now.progress.challenges.length, b.progress.challenges.length);
  line('td', tr('Dohrané hry'), now.progress.games, b.progress.games);
  line('td', tr('Výhry'), now.progress.wins, b.progress.wins);
  line('td', tr('Rozehraná hra'), now.game ? where(now.game) : tr('žádná'),
    b.gameLost ? tr('nejde načíst') : b.wave === null ? tr('žádná') : where(b.game));
  const made = new Intl.DateTimeFormat(lang, { dateStyle: 'long' }).format(new Date(b.at));
  const error = el('p', 'news');
  error.setAttribute('role', 'alert');
  const keep = backToSettings(now, tr('Nechat, jak je'));
  now.showPanel(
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
      now.forget(); // dosavadní hra by se při odchodu ze stránky zapsala přes nahranou
      history.replaceState(RESTORED, '');
      location.reload(); // jazyk a nastavení se čtou při načtení
    }), keep),
  );
  keep.focus();
}
