// Omezený pohyb: kdo si ho zapnul v systému, nemá mít třesení ani velké efekty.
const query = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : null;

/** Platí hned, i když to hráč přepne uprostřed hry. */
export const calm = (): boolean => !!query?.matches;
