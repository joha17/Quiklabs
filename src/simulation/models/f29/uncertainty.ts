/**
 * Incertidumbre de F29: tipo A de las repeticiones, tipo B del transportador, la regla del banco y el fotómetro, y
 * propagación de primer orden para n = sen θ₁ / sen θ₂, n = 1/sen θc, f = do·di/(do + di) y R = I_R/I₀.
 */
export { mean, sampleStd, typeA, combinedMean } from '../f101/uncertainty';
import { DEG } from './equations';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u(n) de n = sen θ₁ / sen θ₂ con u(θ) en grados: n·√((cot θ₁·u₁)² + (cot θ₂·u₂)²). */
export function uIndex(n: number, t1: number, u1: number, t2: number, u2: number): number {
  if (!finite(n, t1, u1, t2, u2) || t1 <= 0 || t2 <= 0) return NaN;
  return Math.abs(n) * Math.hypot(u1 * DEG / Math.tan(t1 * DEG), u2 * DEG / Math.tan(t2 * DEG));
}

/** u(θc predicho) desde n: |dθ/dn|·u(n) = u(n)/(n·√(n² − 1)) en grados. */
export function uCriticalFromIndex(n: number, un: number): number {
  if (!finite(n, un) || n <= 1) return NaN;
  return un / (n * Math.sqrt(n * n - 1)) / DEG;
}

/** u(f) de f = do·di/(do + di): √((di²·u_do)² + (do²·u_di)²)/(do + di)². */
export function uFocal(dObj: number, uObj: number, dImg: number, uImg: number): number {
  if (!finite(dObj, uObj, dImg, uImg) || dObj + dImg === 0) return NaN;
  return Math.hypot(dImg * dImg * uObj, dObj * dObj * uImg) / (dObj + dImg) ** 2;
}

/** u de un cociente de intensidades R = a/b: R·√((u_a/a)² + (u_b/b)²). */
export const uRatioI = (r: number, a: number, ua: number, b: number, ub: number) =>
  finite(r, a, ua, b, ub) && a > 0 && b > 0 ? Math.abs(r) * Math.hypot(ua / a, ub / b) : NaN;
