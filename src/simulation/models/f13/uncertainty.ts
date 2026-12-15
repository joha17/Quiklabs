/**
 * Incertidumbre de F13 (§3): tipo A de las repeticiones y del ajuste, tipo B de cada instrumento (resolución/√12 o la
 * declarada) y propagación de primer orden para T de N ciclos, k de la pendiente de T² frente a m, k estático y g del
 * péndulo.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u(T) de T = (t_B − t_A)/N con cada cresta de resolución Δt (rectangular): √2·Δt/√12 / N. */
export const uPeriodCrests = (dt: number, N: number) => (finite(dt, N) && N > 0 ? (Math.SQRT2 * dt) / Math.sqrt(12) / N : NaN);

/** u_B(k) de k = 4π²/pendiente: k·√((2u_T/T)² + (u_m/m)²) con el punto de mayor masa. */
export function uKDynB(k: number, T: number, uT: number, m: number, um: number): number {
  if (!finite(k, T, uT, m, um) || T <= 0 || m <= 0) return NaN;
  return Math.abs(k) * Math.hypot((2 * uT) / T, um / m);
}

/** u_B(k) estático de k = g·Δm/Δd: k·√((√2 u_d/Δd)² + (√2 u_m/Δm)²). */
export function uKStaticB(k: number, dd: number, ud: number, dm: number, um: number): number {
  if (!finite(k, dd, ud, dm, um) || dd === 0 || dm === 0) return NaN;
  return Math.abs(k) * Math.hypot((Math.SQRT2 * ud) / dd, (Math.SQRT2 * um) / dm);
}

/** u_B(g) de g = 4π²L/T²: g·√((u_L/L)² + (2u_T/T)²). */
export function uGB(g: number, L: number, uL: number, T: number, uT: number): number {
  if (!finite(g, L, uL, T, uT) || L <= 0 || T <= 0) return NaN;
  return Math.abs(g) * Math.hypot(uL / L, (2 * uT) / T);
}
