/**
 * Incertidumbre de F25 (§3): tipo A de las repeticiones, tipo B de cada instrumento y propagación de primer orden
 * para τ = L/R, L = τ·R_tot y U = ½LI².
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u de un producto o cociente de dos magnitudes: |y|·√((u_a/a)² + (u_b/b)²). */
export const uProd = (y: number, a: number, ua: number, b: number, ub: number) =>
  finite(y, a, ua, b, ub) && a !== 0 && b !== 0 ? Math.abs(y) * Math.hypot(ua / a, ub / b) : NaN;

/** u(U) de U = ½LI²: U·√((u_L/L)² + (2u_I/I)²). */
export const uEnergy = (U: number, L: number, uL: number, I: number, uI: number) =>
  finite(U, L, uL, I, uI) && L !== 0 && I !== 0 ? Math.abs(U) * Math.hypot(uL / L, (2 * uI) / I) : NaN;

/** u de un instante leído en un cruce de un registro muestreado a fs (rectangular de una muestra) más la del disparo. */
export const uCrossing = (fs: number) => (finite(fs) && fs > 0 ? Math.SQRT2 / (fs * Math.sqrt(12)) : NaN);
