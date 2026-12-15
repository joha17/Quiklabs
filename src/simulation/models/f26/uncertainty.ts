/**
 * Incertidumbre de F26 (§3): tipo A de las repeticiones, tipo B de cada instrumento y propagación de primer orden
 * para f₀ = 1/(2π√(LC)), f = 1/T, U = ½CV², U = ½LI² y R = 2Lδ/T.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u de un producto o cociente de dos magnitudes: |y|·√((u_a/a)² + (u_b/b)²). */
export const uProd = (y: number, a: number, ua: number, b: number, ub: number) =>
  finite(y, a, ua, b, ub) && a !== 0 && b !== 0 ? Math.abs(y) * Math.hypot(ua / a, ub / b) : NaN;

/** u(f₀) de f₀ = 1/(2π√(LC)): f₀·½·√((u_L/L)² + (u_C/C)²). */
export const uF0 = (f0: number, L: number, uL: number, C: number, uC: number) =>
  finite(f0, L, uL, C, uC) && L > 0 && C > 0 ? Math.abs(f0) * 0.5 * Math.hypot(uL / L, uC / C) : NaN;

/** u(U) de U = ½XY² (X = C o L, Y = V o I): U·√((u_X/X)² + (2u_Y/Y)²). */
export const uEnergy = (U: number, X: number, uX: number, Y: number, uY: number) =>
  finite(U, X, uX, Y, uY) && X !== 0 && Y !== 0 ? Math.abs(U) * Math.hypot(uX / X, (2 * uY) / Y) : NaN;
