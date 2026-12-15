/**
 * Balances de F19 (§6, `conservation.ts` propio de la práctica):
 * - Componentes: los cuatro (tres resistores y la lámpara) siguen existiendo; un resistor quemado queda abierto, no
 *   desaparece.
 * - Energía (teorema de Tellegen): en cada subpaso lo que entregan las fuentes (la de laboratorio, la de prueba del
 *   óhmetro y el patrón) se disipa en las resistencias de la red: entregada − disipada = 0 salvo el redondeo.
 * - Carga (Kirchhoff): la carga que sale por el borne + vuelve por el borne −.
 * - Calor: lo que disipan los componentes queda como calor sensible o pasa a la sala.
 */
import type { F19World } from './types';
import { COMP_IDS } from './types';

/** Desbalance del libro de energía eléctrica (J). */
export const energyResidualF19 = (w: F19World) => w.energy.supplied - w.energy.dissipated;

/** Desbalance de carga en los cables de la fuente (C). */
export const chargeResidualF19 = (w: F19World) => w.charge.out - w.charge.back;

export function conservedTotalsF19(w: F19World): Record<string, number> {
  return { components: COMP_IDS.filter((c) => !!w.comps[c]).length };
}
