/**
 * Incertidumbre de F18 (§3): tipo A de las repeticiones, tipo B de cada instrumento y propagación de primer orden
 * para Q = CV, U = ½CV², τ = RC, C = Q/V, C = ε₀A/d y εr = C_d/C_a.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u de un producto o cociente de dos magnitudes: |y|·√((u_a/a)² + (u_b/b)²). */
export const uProd = (y: number, a: number, ua: number, b: number, ub: number) =>
  finite(y, a, ua, b, ub) && a !== 0 && b !== 0 ? Math.abs(y) * Math.hypot(ua / a, ub / b) : NaN;

/** u(U) de U = ½CV²: U·√((u_C/C)² + (2u_V/V)²). */
export const uEnergy = (U: number, C: number, uC: number, V: number, uV: number) =>
  finite(U, C, uC, V, uV) && C !== 0 && V !== 0 ? Math.abs(U) * Math.hypot(uC / C, (2 * uV) / V) : NaN;

/** u de τ leído en un cruce de un registro muestreado a fs (rectangular de una muestra) más la del instante de disparo. */
export const uCrossing = (fs: number) => (finite(fs) && fs > 0 ? Math.SQRT2 / (fs * Math.sqrt(12)) : NaN);
