/**
 * Balances de F18 (§6, `conservation.ts` propio de la práctica):
 * - Carga: cada capacitor conserva su carga salvo por las corrientes que la escena le conecta; la carga neta del
 *   circuito (Σ C·v) solo cambia por corrientes resueltas en el dominio.
 * - Energía del circuito: Σ ½ C v² − U₀ − W_fuente + Q_calor = 0 desde el inicio (la fuente, los resistores, las fugas,
 *   la llave de descarga, el amperímetro y la pinza de masa disipan; el tramo de la fuente se integra exacto).
 * - Energía de las placas: U − U₀ − W_batería − W_mano + Q_descarga = 0 (con la batería conectada la mano entrega
 *   −½V²ΔC y la batería V²ΔC; con la carga fija la mano entrega todo ΔU).
 */
import type { F18World } from './types';

/** Energía almacenada en los capacitores del circuito (J). */
export function circuitEnergyF18(w: F18World): number {
  return Object.values(w.caps).reduce((s, c) => s + 0.5 * c.C * c.v * c.v, 0);
}

/** Desbalance del libro de energía del circuito (J): debería quedar en cero salvo el redondeo. */
export function energyResidualF18(w: F18World): number {
  const e = w.energy;
  return circuitEnergyF18(w) - e.u0 - e.source + e.heat;
}

/** Energía de las placas (J). */
export function plateEnergyOf(C: number, Q: number): number {
  return C > 0 ? (Q * Q) / (2 * C) : 0;
}

/** Masa de las piezas no cambia; lo que se conserva de forma verificable es la cantidad de piezas. */
export function conservedTotalsF18(w: F18World): Record<string, number> {
  return { parts: Object.keys(w.resistors).length + Object.keys(w.caps).length };
}
