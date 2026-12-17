// Čím se hra ovládá. Samostatně, ať se na to smí zeptat kdokoli bez kruhových závislostí.

/** Hlavní ovládání je prst. Notebook s dotykovou obrazovkou má pořád myš. */
export const touch: boolean = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
