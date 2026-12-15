/**
 * Balances de F21 (§6, `conservation.ts` propio de la práctica):
 * - Masa: el imán, el bloque de acero y el alambre (enrollado + carrete) no cambian.
 * - Energía del alambre: el calor guardado C·(T − T_sala) cambia exactamente por el trabajo eléctrico I²R·dt menos el
 *   calor cedido a la sala h·(T − T_sala)·dt (actualización discreta consistente): U − U₀ − W + Q = 0 desde la última
 *   reposición (cambiar el número de vueltas repone el libro, porque cambia el alambre que se calienta).
 * - Carga: la corriente del circuito serie es la misma en la fuente, el amperímetro y la bobina (un solo lazo).
 */
import type { F21World } from './types';
import { GEOF21 } from './geometry';

/** Largo del alambre enrollado (m). */
export const wireLengthF21 = (w: F21World) => w.coil.sides * w.params.coil.a;

/** Sección del alambre (m²). */
export const wireAreaF21 = (w: F21World) => Math.PI * (w.params.coil.wireMm / 2000) ** 2;

/** Capacidad calorífica del alambre enrollado (J/K). */
export const heatCapF21 = (w: F21World) => w.params.heat.cPerM * wireLengthF21(w);

/** Calor guardado en el alambre respecto de la sala (J). */
export const storedHeatF21 = (w: F21World) => heatCapF21(w) * (w.coil.tempC - w.coil.roomC);

/** Desbalance del libro de energía (J): debería quedar en cero salvo el redondeo. */
export function energyResidualF21(w: F21World): number {
  const e = w.energy;
  return storedHeatF21(w) - e.u0 - e.work + e.lost;
}

/** Masa del imán, del bloque de acero y del alambre total (kg). */
export function totalMassF21(w: F21World): number {
  const p = w.params;
  const mag = 7400 * (p.magnet.len * p.magnet.w * p.magnet.h) * 1e-6;
  const iron = 7850 * p.iron.volM3;
  const wire = 8960 * wireAreaF21(w) * (p.coil.maxSides * p.coil.a + SPOOL_EXTRA_M);
  return mag + iron + wire;
}

/** Alambre que queda siempre en el carrete además del enrollable (m). */
export const SPOOL_EXTRA_M = 10;

export function conservedTotalsF21(w: F21World): Record<string, number> {
  return { massKg: totalMassF21(w) };
}

void GEOF21;
