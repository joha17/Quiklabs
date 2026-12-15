/**
 * Balances de F25 (§6, `conservation.ts` propio de la práctica):
 * - Energía del circuito: W_L − W₀ − W_fuente + Q_calor = 0 desde el inicio. W_L es la energía magnética de la bobina
 *   enchufada (½Li², o la de flujo lineal por tramos si el núcleo satura); la fuente, los resistores, el bobinado, el
 *   sensor, el diodo (incluida su caída), el amperímetro y las chispas disipan. Cada tramo se integra exacto.
 * - Piezas: el kit no gana ni pierde módulos.
 */
import type { F25World, InductorState } from './types';
import { energySat } from '../models/f25/equations';

/** Energía magnética de una bobina con su corriente (J). */
export function coilEnergyF25(c: InductorState): number {
  return Number.isFinite(c.iSat) ? energySat(c.L, c.iSat, c.Lsat, c.i) : 0.5 * c.L * c.i * c.i;
}

/** Energía magnética almacenada en las bobinas (J). */
export function magneticEnergyF25(w: F25World): number {
  return Object.values(w.coils).reduce((s, c) => s + coilEnergyF25(c), 0);
}

/** Desbalance del libro de energía (J): debería quedar en cero salvo el redondeo. */
export function energyResidualF25(w: F25World): number {
  const e = w.energy;
  return magneticEnergyF25(w) - e.u0 - e.source + e.heat;
}

/** Cantidad de piezas del kit (se conserva). */
export function conservedTotalsF25(w: F25World): Record<string, number> {
  return { parts: Object.keys(w.resistors).length + Object.keys(w.coils).length + 2 };
}
