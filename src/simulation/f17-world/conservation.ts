/**
 * Balances de F17 (§6, `conservation.ts` propio de la práctica):
 * - Carga: la carga total de los conductores cambia solo por lo que entrega el generador, lo que se lleva la varilla de
 *   tierra y lo que se fuga al aire: Σq − Q_entregada + Q_tierra + Q_fugada = 0 en todo instante. El contacto entre
 *   esferas reparte la carga sin cambiar la suma.
 * - Masa: ninguna pieza cambia de masa (las esferas, la pesa patrón y el papel son sólidos sin consumo).
 */
import type { ChargeId, F17World } from './types';

export const CHARGE_IDS: ChargeId[] = ['A', 'B', 'c1', 'c2', 'c3', 'probe'];

/** Carga total de los conductores (C). */
export const totalChargeF17 = (w: F17World) => CHARGE_IDS.reduce((s, k) => s + w.q[k], 0);

/** Desbalance del libro de carga (C): debería quedar en cero salvo el redondeo. */
export function chargeResidualF17(w: F17World): number {
  const l = w.ledger;
  return totalChargeF17(w) - l.delivered + l.grounded + l.leaked;
}

/** Masa de las piezas que pueden moverse (kg): esferas, fuentes, sonda, pantalla y pesa patrón. */
export const MASS_KG = { sphere: 0.012, bead: 0.004, probe: 0.002, shield: 0.18, calMass: 20e-6 };

export const totalMassF17 = () => 2 * MASS_KG.sphere + 3 * MASS_KG.bead + MASS_KG.probe + MASS_KG.shield + MASS_KG.calMass;

export function conservedTotalsF17(w: F17World): Record<string, number> {
  return { chargeC: chargeResidualF17(w) + w.initialTotals.chargeC, massKg: totalMassF17() };
}
