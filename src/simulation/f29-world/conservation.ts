/**
 * Balances de F29 (§6, `conservation.ts` propio de la práctica):
 * - Piezas: ningún elemento óptico aparece ni desaparece (espejo plano, bloque, lente y los dos espejos esféricos).
 * - Potencia del haz: en cada trazado, entrada = salida por el borde + absorbida (vidrio, espejo) + bloqueada (respaldo,
 *   cabezal) + descartada (rayos de potencia despreciable). Una interfaz reparte R + T = 1 (Fresnel) o refleja todo (RTI).
 */
import type { F29World } from './types';

export const PIECES_F29 = ['mirror01', 'block01', 'lens01', 'concave01', 'convex01'] as const;

export function piecesF29(w: F29World): number {
  return PIECES_F29.filter((id) => !!w.objects[id]).length;
}

/** Desbalance del libro de potencia del último trazado (µW): debería quedar en cero salvo el redondeo. */
export function powerResidualF29(w: F29World): number {
  const p = w.power;
  return p.input - p.out - p.absorbed - p.blocked - p.dropped;
}

export function conservedTotalsF29(w: F29World): Record<string, number> {
  return { pieces: piecesF29(w) };
}
