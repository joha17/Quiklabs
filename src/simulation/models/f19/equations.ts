/**
 * Ecuaciones de F19 (§3), todas en SI:
 * - Ley de Ohm para un conductor óhmico: V = R·I (R constante); en general R = V/I en cada punto.
 * - Potencia: P = V·I = I²R = V²/R.
 * - Dependencia con la temperatura: R(T) = R₀[1 + α(T − T₀)] ⇒ T = T₀ + (R/R₀ − 1)/α.
 * - Desviación respecto del valor nominal (%) y la recta I = V/R (pendiente 1/R).
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Corriente por un conductor de resistencia R a la tensión V (A). */
export const ohmCurrent = (V: number, R: number) => (finite(V, R) && R > 0 ? V / R : NaN);

/** Resistencia de un punto V, I (Ω). */
export const resistanceOf = (V: number, I: number) => (finite(V, I) && I !== 0 ? V / I : NaN);

/** Potencia disipada (W). */
export const powerOf = (V: number, I: number) => (finite(V, I) ? V * I : NaN);

/** Resistencia a la temperatura T (Ω) con R₀ a T₀. */
export const resistanceAtT = (R0: number, alpha: number, T: number, T0 = 20) => (finite(R0, alpha, T, T0) ? R0 * (1 + alpha * (T - T0)) : NaN);

/** Temperatura que corresponde a una resistencia R (°C) con R₀ a T₀ (filamento: α del tungsteno). */
export const tempFromR = (R: number, R0: number, alpha: number, T0 = 20) => (finite(R, R0, alpha, T0) && R0 > 0 && alpha !== 0 ? T0 + (R / R0 - 1) / alpha : NaN);

/** Desviación respecto del nominal (%). */
export const deviationPct = (R: number, nominal: number) => (finite(R, nominal) && nominal !== 0 ? ((R - nominal) / nominal) * 100 : NaN);

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a); diferencia relativa con signo (%). */
export { linearFit, relDiff } from '../f13/equations';
