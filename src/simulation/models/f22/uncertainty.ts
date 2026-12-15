/**
 * Incertidumbre de F22 (§3): tipo B de cada instrumento y propagación de primer orden de F = Δm·g, B = k/L y
 * F = I·L·B·sen θ.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u(F) de F = Δm·g con Δm = m₂ − m₁ (dos lecturas de la balanza): g·√2·u_m (N, u_m en g). */
export const uForceFromMass = (umG: number, g = 9.81) => (finite(umG, g) ? (Math.SQRT2 * umG * g) / 1000 : NaN);

/** u(B) de B = k/L: B·√((u_k/k)² + (u_L/L)²). */
export const uFieldFromSlope = (B: number, k: number, uk: number, L: number, uL: number) =>
  finite(B, k, uk, L, uL) && k !== 0 && L > 0 ? Math.abs(B) * Math.hypot(uk / k, uL / L) : NaN;

/** u(F) de F = I·L·B·sen θ: |F|·√((u_I/I)² + (u_L/L)² + (u_B/B)² + (cot θ·u_θ)²), u_θ en grados. */
export function uWireForce(F: number, I: number, uI: number, L: number, uL: number, B: number, uBf: number, thetaDeg: number, uThetaDeg: number): number {
  if (!finite(F, I, uI, L, uL, B, uBf, thetaDeg, uThetaDeg) || I === 0 || L === 0 || B === 0) return NaN;
  const th = (thetaDeg * Math.PI) / 180;
  const s = Math.sin(th);
  const cot = Math.abs(s) < 1e-9 ? 0 : Math.cos(th) / s;
  return Math.abs(F) * Math.hypot(uI / I, uL / L, uBf / B, cot * ((uThetaDeg * Math.PI) / 180));
}
