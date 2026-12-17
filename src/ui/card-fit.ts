// Když se popisek na kartu nevejde, zmenší mu písmo, ať se neusekne.
const STEPS = [0.9, 0.8, 0.72];
const TEXT = '.card .face > .text';

function fit(text: HTMLElement): void {
  const face = text.parentElement;
  if (!face || !text.isConnected) return;
  text.style.removeProperty('font-size');
  // Popisek vyplní zbytek karty, takže přetéká, až když sahá pod její rámeček.
  const over = () => text.getBoundingClientRect().bottom > face.getBoundingClientRect().bottom - face.clientTop + 0.5;
  if (!over()) return;
  const base = parseFloat(getComputedStyle(text).fontSize);
  for (const k of STEPS) {
    text.style.fontSize = `${(base * k).toFixed(1)}px`;
    if (!over()) return;
  }
}

/** Hlídá nové karty i změnu velikosti okna. */
export function initCardFit(): void {
  const waiting = new Set<HTMLElement>();
  let all = false;
  let queued = false;
  const later = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      const list = all ? [...document.querySelectorAll<HTMLElement>(TEXT)] : [...waiting];
      all = false;
      waiting.clear();
      list.forEach(fit);
    });
  };
  const add = (n: Node) => {
    const t = (n instanceof Element ? n : n.parentElement)?.closest<HTMLElement>(TEXT);
    if (t) waiting.add(t);
  };
  // Přibude nebo ubude karta: ostatní v řadě se zúží nebo rozšíří, proto znovu všechny.
  const hasCard = (n: Node) => n instanceof Element && (n.matches('.card') || n.querySelector('.card') !== null);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') add(m.target);
      else if ([...m.addedNodes, ...m.removedNodes].some(hasCard)) all = true;
      else if (m.target instanceof Element && m.target.closest(TEXT)) add(m.target);
    }
    if (waiting.size || all) later();
  }).observe(document.body, { childList: true, subtree: true, characterData: true });
  const everything = () => { all = true; later(); };
  addEventListener('resize', everything);
  void document.fonts?.ready.then(everything);
  everything();
}
