/**
 * Incertidumbre de F17 (§3): tipo A de las repeticiones, tipo B de cada instrumento y propagación de primer orden para
 * ke = pendiente/|q₁q₂|, E = |F|/q y E = ΔV/Δx.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u de un cociente o producto: |y|·√Σ(uᵢ/xᵢ)². */
export function uRelative(y: number, terms: Array<[number, number]>): number {
  if (!finite(y) || !terms.every(([x, u]) => finite(x, u) && x !== 0)) return NaN;
  return Math.abs(y) * Math.sqrt(terms.reduce((s, [x, u]) => s + (u / x) ** 2, 0));
}

/** u(ke) = ke·√((u_b/b)² + (u_q1/q1)² + (u_q2/q2)²). */
export const uKe = (ke: number, b: number, ub: number, q1: number, uq1: number, q2: number, uq2: number) => uRelative(ke, [[b, ub], [q1, uq1], [q2, uq2]]);

/** u(E) de E = |F|/q: E·√((u_F/F)² + (u_q/q)²). */
export const uField = (E: number, F: number, uF: number, q: number, uq: number) => uRelative(E, [[F, uF], [q, uq]]);
