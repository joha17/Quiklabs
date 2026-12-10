/**
 * Incertidumbre de F14 (§3): tipo A de las repeticiones y del ajuste, tipo B de cada instrumento y propagación de primer
 * orden para k (pendiente F–x), T de N ciclos, f₀ y b del decaimiento entre dos crestas.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u(T) de T = (t_B − t_A)/N con cada cresta de resolución Δt (rectangular): √2·Δt/√12 / N. */
export const uPeriodCrests = (dt: number, N: number) => (finite(dt, N) && N > 0 ? (Math.SQRT2 * dt) / Math.sqrt(12) / N : NaN);

/** u(f₀) = f₀·u(T)/T. */
export const uFreq = (f: number, T: number, uT: number) => (finite(f, T, uT) && T > 0 ? (Math.abs(f) * uT) / T : NaN);

/** u_B(b) de b = (2m/Δt)·ln(A₁/A₂): √((b u_m/m)² + (2m/Δt)²((u_A/A₁)² + (u_A/A₂)²) + (b u_t/Δt)²). */
export function uDecayB(b: number, m: number, um: number, A1: number, A2: number, uA: number, dt: number, ut: number): number {
  if (!finite(b, m, um, A1, A2, uA, dt, ut) || m <= 0 || dt <= 0 || A1 <= 0 || A2 <= 0) return NaN;
  const c = (2 * m) / dt;
  return Math.hypot((b * um) / m, c * Math.hypot(uA / A1, uA / A2), (b * ut) / dt);
}

/** u_B(k) de la pendiente F–x entre el punto menor y el mayor: k·√((√2 u_F/ΔF)² + (√2 u_x/Δx)²). */
export function uKB(k: number, dF: number, uF: number, dx: number, ux: number): number {
  if (!finite(k, dF, uF, dx, ux) || dF === 0 || dx === 0) return NaN;
  return Math.abs(k) * Math.hypot((Math.SQRT2 * uF) / dF, (Math.SQRT2 * ux) / dx);
}
