/**
 * Balances de F20 (§6, `conservation.ts` propio de la práctica):
 * - Carga: KCL en cada nodo de la solución (Σ I que sale = 0) — la verifica `kclResiduals` del solucionador.
 * - Potencia: en cada paso la potencia que entrega la fuente es la que disipan resistores, bombillo, puentes,
 *   contactos, derivadores e instrumentos (más la resistencia interna): ΣP = 0 salvo gmin y el redondeo.
 * - Energía: el libro acumula lo entregado y lo disipado desde el inicio; cerrar el libro = conservar la energía.
 * - Inventario: ninguna pieza aparece ni desaparece (un componente quemado reemplazado va al descarte y se cuenta allí).
 */
import type { F20World } from './types';

/** Desbalance de potencia del último paso (W). */
export const powerResidualF20 = (w: F20World) => w.circuit.pSupplied - w.circuit.pDissipated;

/** Desbalance del libro de energía (J). */
export const energyResidualF20 = (w: F20World) => w.energy.supplied - w.energy.dissipated;

/** Piezas del inventario (resistores, puentes, interruptor, bombillo y sensores, con sus repuestos). */
export function totalPartsF20(w: F20World): number {
  return Object.values(w.parts).reduce((s, p) => s + 1 + p.spares, 0) + (w.evidence.discarded ?? 0);
}

export function conservedTotalsF20(w: F20World): Record<string, number> {
  return { parts: totalPartsF20(w) };
}
