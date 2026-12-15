/**
 * Balances de F30 (§6, `conservation.ts` propio de la práctica):
 * - Energía óptica: la potencia que atraviesa la máscara se reparte en la pantalla sin crearse ni perderse. En la
 *   aproximación de Fraunhofer ∫|U|² dy = Σ A²·a (teorema de Parseval); la prueba de ciencia lo verifica numéricamente.
 * - Inventario: la potencia nominal del láser y el paso de la diapositiva no cambian durante el intento.
 */
import type { F30World } from './types';
import { slitIrradiance, type SlitSpec } from '../models/f30/equations';

/** Potencia relativa transmitida por una máscara de rendijas (m): Σ A²·a. */
export const transmittedRel = (slits: SlitSpec[]) => slits.reduce((s, sl) => s + (sl.a > 0 ? sl.A * sl.A * sl.a : 0), 0);

/**
 * Integral numérica de |U|² sobre la pantalla (m) entre ±`halfM` con `n` intervalos (regla del trapecio). Con una
 * pantalla lo bastante ancha coincide con `transmittedRel` (Parseval).
 */
export function screenIntegralRel(slits: SlitSpec[], lambda: number, D: number, halfM: number, n = 20000, regime: 'FRAUNHOFER' | 'FRESNEL' = 'FRAUNHOFER'): number {
  const h = (2 * halfM) / n;
  let s = 0;
  for (let i = 0; i <= n; i++) {
    const y = -halfM + i * h;
    const v = slitIrradiance(slits, lambda, D, y, 0, regime);
    s += i === 0 || i === n ? v / 2 : v;
  }
  return s * h;
}

export function conservedTotalsF30(w: F30World): Record<string, number> {
  return { laserMw: w.params.laser.powerMw, slideMm: w.params.slide.pitchMm };
}
