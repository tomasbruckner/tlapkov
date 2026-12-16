/**
 * Tiká desetkrát za sekundu, i když stránka není vidět. Schované nebo zakryté stránce prohlížeč
 * zastaví kreslení a časovače zpomalí až na jeden tik za minutu. Ve workeru je ale nechává běžet.
 */
export function steadyTicker(onTick: () => void): void {
  const code = 'setInterval(() => postMessage(0), 100);';
  const worker = new Worker(URL.createObjectURL(new Blob([code], { type: 'text/javascript' })));
  worker.onmessage = onTick;
}
