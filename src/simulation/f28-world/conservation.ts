/**
 * Balances de F28 (§6, `conservation.ts` propio de la práctica):
 * - Masa: las piezas del montaje no cambian (se mueven, no se crean ni se destruyen).
 * - Energía óptica en el riel (§17, «el flujo absorbido/reflejado/transmitido no excede la energía incidente»): para
 *   cada elemento atravesado, potencia incidente = transmitida + perdida, con transmitida ≤ incidente. `opticalBudget`
 *   recorre el haz de la fuente al sensor y devuelve el libro; el residuo debe ser cero al redondeo.
 */
import type { F28World, OpticalBudget } from './types';

/** Masa (kg) de las piezas del montaje (hipotética, solo para el balance). */
export const PART_KG: Record<string, number> = {
  hglamp01: 1.2, slit01: 0.35, collimator01: 0.6, grating01: 0.9, arm01: 0.7, readout01: 1.1, solar01: 6.5, fiber01: 0.25, rail01: 3.2, bulb01: 0.45, panel01: 0.6,
  supply01: 2.4, luxhead01: 0.3, lux01: 0.5, cap01: 0.01, pol1: 0.08, pol2: 0.08, filter01: 0.12, tray01: 0.4, lights01: 0.2,
};

export function totalMassF28(w: F28World): number {
  return Object.keys(w.objects).reduce((s, id) => s + (PART_KG[id] ?? 0), 0) + PART_KG.tray01;
}

export function conservedTotalsF28(w: F28World): Record<string, number> {
  return { massKg: totalMassF28(w) };
}

/** Residuo del libro óptico (W): incidente − transmitida − perdida. */
export const budgetResidualF28 = (b: OpticalBudget) => b.incident - b.transmitted - b.lost;
