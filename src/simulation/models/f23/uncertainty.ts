/**
 * Incertidumbre de F23 (§3): tipo A de las repeticiones, tipo B de cada instrumento y propagación de primer orden para
 * k = ε/v, cocientes de picos y la energía eléctrica.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u de un cociente q = a/b: |q|·√((u_a/a)² + (u_b/b)²). */
export const uQuotient = (q: number, a: number, ua: number, b: number, ub: number) =>
  finite(q, a, ua, b, ub) && a !== 0 && b !== 0 ? Math.abs(q) * Math.hypot(ua / a, ub / b) : NaN;
