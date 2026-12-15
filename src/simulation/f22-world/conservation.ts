/**
 * Balances de F22 (§6, `conservation.ts` propio de la práctica):
 * - Masa: el portaimanes con todos sus pares (en el platillo o en la caja) no cambia.
 * - Energía eléctrica: el calor de Joule de los conductores (placa, varilla y espira) es EXACTAMENTE el calor guardado
 *   en ellos más el cedido al aire: el paso térmico explícito usa la misma potencia y la misma pérdida que el libro.
 */
import type { F22World } from './types';

/** Masa del portaimanes con todos sus pares de imanes (g). */
export const totalMassF22 = (w: F22World) => w.params.magnets.yokeG + w.params.magnets.nMax * w.params.magnets.pairG;

/** Calor guardado en los conductores respecto de la sala (J). */
export function storedHeatF22(w: F22World): number {
  const t = w.thermal;
  const p = w.params.thermal;
  return p.cPlate * (t.plate - t.room) + p.cRod * (t.rod - t.room) + p.cLoop * (t.loop - t.room);
}

/** Desbalance del libro de energía (J): debería quedar en cero salvo el redondeo. */
export const energyResidualF22 = (w: F22World) => storedHeatF22(w) - (w.energy.joule - w.energy.toAir);

export function conservedTotalsF22(w: F22World): Record<string, number> {
  return { massG: totalMassF22(w) };
}
