/**
 * Balances de F15 (§6, `conservation.ts` propio de la práctica):
 * - Masa: la cuerda (μ·L), la muestra y los diapasones no cambian.
 * - Energía de la cuerda: el esquema de salto de rana conserva EXACTAMENTE la energía discreta escalonada
 *   E^{n+½} = ½ μ Δx Σ ((yⁿ⁺¹ − yⁿ)/h)² + T/(2Δx) Σ (Δyⁿ⁺¹)(Δyⁿ) salvo el trabajo del extremo del excitador y el calor del
 *   amortiguamiento: E − E₀ − W_excitador + Q = 0 desde la última reposición (la mano, el tensor y los golpes reponen).
 */
import type { F15World } from './types';

/** Peso de cada nodo en la energía cinética: 0 en el excitador (desplazamiento impuesto), ½ en un extremo libre. */
export function nodeWeight(w: F15World, i: number): number {
  const N = w.string.y.length - 1;
  if (i === 0) return 0;
  if (i === N) return w.string.farEnd === 'free' ? 0.5 : 0;
  return 1;
}

/** Energía discreta de la cuerda (J). */
export function stringEnergyF15(w: F15World): number {
  const s = w.string;
  if (!s.mounted || s.snapped || s.rest) return 0;
  const N = s.y.length - 1;
  const dx = w.params.L / N;
  const h = s.h;
  let K = 0;
  let U = 0;
  for (let i = 0; i <= N; i++) {
    const v = (s.y[i] - s.yp[i]) / h;
    K += nodeWeight(w, i) * v * v;
  }
  for (let j = 0; j < N; j++) U += (s.y[j + 1] - s.y[j]) * (s.yp[j + 1] - s.yp[j]);
  return 0.5 * s.mu * dx * K + (s.tension / (2 * dx)) * U;
}

/** Desbalance del libro de energía (J): debería quedar en cero salvo el redondeo. */
export function energyResidualF15(w: F15World): number {
  const e = w.energy;
  return stringEnergyF15(w) - e.e0 - e.work + e.heat;
}

/** Masa de las dos cuerdas (la montada y la del carrete, cada una con su muestra de 1 m) y de los diapasones (kg). */
export function totalMassF15(w: F15World): number {
  const l = w.params.L + w.params.balance.sampleM;
  return (w.muTrue.A + w.muTrue.B) * l + 2 * FORK_KG;
}

/** Masa de cada diapasón (kg). */
export const FORK_KG = 0.085;

export function conservedTotalsF15(w: F15World): Record<string, number> {
  return { massKg: totalMassF15(w) };
}
