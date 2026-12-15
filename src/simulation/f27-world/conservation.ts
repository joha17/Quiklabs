/**
 * Balances de F27 (§6, `conservation.ts` propio de la práctica):
 * - Energía: U − U₀ − W_fuente − W_cambios + Q_calor = 0 desde el inicio. U = ½ L i² del lazo + Σ ½ C v² de todos los
 *   capacitores (dentro o fuera del lazo). La fuente, su resistencia interna, los resistores, la bobina, la ESR, el
 *   multímetro, la llave de descarga y la pinza de masa disipan; los tramos se integran EXACTOS (sumas de
 *   exponenciales). `switching` es la energía que cambia de golpe cuando la red cambia (bobina interrumpida, núcleo que
 *   se satura, capacitor que entra o sale del lazo con su carga).
 * - Carga: la carga de los capacitores del lazo cambia igual en todos (están en serie); fuera del lazo se conserva.
 */
import type { F27World } from './types';

/** Energía de los capacitores (J). */
export function capEnergyF27(w: F27World): number {
  let u = 0;
  for (const p of Object.values(w.parts)) if (p.kind === 'C') u += 0.5 * p.value * p.v * p.v;
  return u;
}

/** Piezas del kit: se conservan (ninguna aparece ni desaparece). */
export function conservedTotalsF27(w: F27World): Record<string, number> {
  return { parts: Object.keys(w.parts).length };
}
