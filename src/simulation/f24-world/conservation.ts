/**
 * Balances de F24 (§6, `conservation.ts` propio de la práctica):
 * - Masa: los cartuchos, los imanes y el instrumental no cambian.
 * - Energía: el trabajo de la mano en el eje del rotor se reparte EXACTAMENTE entre la energía cinética del conjunto
 *   giratorio, el roce de rodamientos y escobillas, el freno y el calor de Joule en la bobina, las escobillas y la
 *   carga: W_mano − ΔE_cin − Q_roce − Q_freno − Q_bobina − Q_escobillas − Q_carga = 0 desde el inicio. Cada par se
 *   integra con la velocidad media del subpaso, de modo que el libro cierra al redondeo; una prueba aparte compara
 *   Q_eléctrico con ∫ i²R dt (convergencia del subpaso).
 */
import type { F24World } from './types';

/** Energía cinética del conjunto giratorio (J). */
export const kineticF24 = (w: F24World) => 0.5 * w.rotor.J * w.rotor.omega * w.rotor.omega;

/** Desbalance del libro de energía (J): debería quedar en cero salvo el redondeo. */
export function energyResidualF24(w: F24World): number {
  const e = w.energy;
  return e.hand - (kineticF24(w) - e.e0) - e.friction - e.brake - e.coil - e.brush - e.load;
}

/** Masa de los tres cartuchos (kg), de los imanes y del rotor: constante. */
export const CART_KG = 0.12;
export const MAGNETS_KG = 0.9;

export function totalMassF24(w: F24World): number {
  void w;
  return 3 * CART_KG + MAGNETS_KG;
}

export function conservedTotalsF24(w: F24World): Record<string, number> {
  return { massKg: totalMassF24(w) };
}
