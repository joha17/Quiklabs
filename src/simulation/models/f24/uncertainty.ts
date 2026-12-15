/**
 * Incertidumbre de F24 (§3): tipo B de cada instrumento digital (± (% de la lectura + dígitos), rectangular) y
 * propagación de primer orden para ε = N·B·A·ω, la pendiente V_pico(ω) y la eficiencia η = P_útil/P_entrada.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u de un cociente q = a/b: |q|·√((u_a/a)² + (u_b/b)²). */
export const uQuotient = (q: number, a: number, ua: number, b: number, ub: number) =>
  finite(q, a, ua, b, ub) && a !== 0 && b !== 0 ? Math.abs(q) * Math.hypot(ua / a, ub / b) : NaN;

/** u tipo B de una lectura digital ± (rel·|x| + res), rectangular. */
export const uDigital = (x: number, rel: number, res: number) => (finite(x, rel, res) ? (Math.abs(x) * rel + res) / Math.sqrt(3) : NaN);
