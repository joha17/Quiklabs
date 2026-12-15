/**
 * Balances de F26 (§6, `conservation.ts` propio de la práctica):
 * - Energía: U − U₀ − W_fuente + Q_calor = 0 desde el inicio, con U = Σ ½Cv² (capacitores dentro y fuera del tablero y
 *   la capacitancia del tablero) + ½ L i² de la bobina enchufada. W_fuente se integra EXACTO (∫v dt de la solución
 *   lineal) y Q_calor por cuadratura de Gauss de las potencias disipadas (bobina, resistencia de carga, fugas, barrera,
 *   instrumentos): su diferencia es un control real del integrador, no una identidad. Los saltos instantáneos (reparto
 *   de carga al enchufar, sobretensión inductiva al abrir S2, dedos que descargan) se cuentan como calor en el acto.
 * - Piezas: la cantidad de capacitores y bobinas no cambia.
 */
import type { F26World } from './types';

/** Capacitancia total del nodo C (F): capacitores enchufados (C y auxiliar) más el tablero. */
export function nodeCapF26(w: F26World): number {
  let C = w.params.cBoard;
  for (const s of ['c', 'cp'] as const) {
    const id = w.slots[s];
    if (id && w.caps[id]) C += w.caps[id].C;
  }
  return C;
}

/** Energía almacenada (J). */
export function storedEnergyF26(w: F26World): number {
  let U = 0.5 * w.params.cBoard * w.vNode * w.vNode;
  for (const [id, c] of Object.entries(w.caps)) {
    const onBoard = w.slots.c === id || w.slots.cp === id;
    const v = onBoard ? w.vNode : c.v;
    U += 0.5 * c.C * v * v;
  }
  const lid = w.slots.l;
  if (lid && w.inds[lid]) U += 0.5 * w.inds[lid].L * w.iL * w.iL;
  return U;
}

/** Desbalance del libro de energía (J): debería quedar en el orden del redondeo de la cuadratura. */
export function energyResidualF26(w: F26World): number {
  const e = w.energy;
  return storedEnergyF26(w) - e.u0 - e.source + e.heat;
}

/** Cantidad de piezas (no cambia). */
export function conservedTotalsF26(w: F26World): Record<string, number> {
  return { parts: Object.keys(w.caps).length + Object.keys(w.inds).length };
}
