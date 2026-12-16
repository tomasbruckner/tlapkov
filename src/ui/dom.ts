// Drobnosti pro skládání stránky.

export const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

export function el(tag: string, cls = '', text = ''): HTMLElement {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
}

export function button(label: string, cls: string, onClick: () => void): HTMLButtonElement {
  const b = el('button', cls, label) as HTMLButtonElement;
  b.type = 'button';
  b.onclick = onClick;
  return b;
}

/** Zapíše text jen při změně, ať se zbytečně nepřekresluje stránka. */
export function put(e: HTMLElement, text: string): void {
  if (e.textContent !== text) e.textContent = text;
}

/** Plátno s dvojnásobným rozlišením. Kreslí se na něj v rozměrech stránky. */
export function canvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const cv = document.createElement('canvas');
  cv.width = w * 2;
  cv.height = h * 2;
  const c = cv.getContext('2d')!;
  c.scale(2, 2);
  return [cv, c];
}

export const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Řada tlačítek, ze kterých platí právě jedno. */
export function choice<T>(options: [T, string][], current: T, onPick: (v: T) => void): HTMLElement {
  const box = el('div', 'seg');
  for (const [value, label] of options) {
    const b = button(label, '', () => {
      for (const x of box.children) x.setAttribute('aria-pressed', String(x === b));
      onPick(value);
    });
    b.setAttribute('aria-pressed', String(value === current));
    box.append(b);
  }
  return box;
}
