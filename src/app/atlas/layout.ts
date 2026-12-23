/** Ancho desde el que los paneles laterales dejan de ser cajones; el mismo límite está en `atlas.css`. */
export const NARROW = 1100;
export const isNarrow = (): boolean => innerWidth < NARROW;
