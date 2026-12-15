/**
 * Ecuaciones de F18 (§3), todas en SI:
 * - Capacitancia: C = Q/V; placas paralelas ideales C = ε₀ εr A/d; lámina de espesor t < d: C = ε₀ A/(d − t + t/εr);
 *   lámina insertada una fracción f del área: C = ε₀ A [(1 − f)/d + f/(d − t + t/εr)].
 * - Corrección de borde (Palmer, placas cuadradas de lado a): C ≈ C_ideal · (1 + (d/πa)(1 + ln(πa/d))).
 * - Energía: U = ½ C V² = Q²/(2C) = ½ Q V.
 * - RC: carga V_C(t) = V(1 − e^{−t/τ}); descarga V_C(t) = V₀ e^{−t/τ}; τ = R C; I(t) = (V/R) e^{−t/τ}.
 * - Onda cuadrada ±A: el capacitor oscila entre ±A·tanh(T/4τ) sin reiniciar la carga en cada semiciclo.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Permitividad del vacío (F/m). */
export const EPS0 = 8.8541878128e-12;

/** Capacitancia de placas paralelas ideales (F). */
export const plateCapacitance = (A: number, d: number, er = 1) => (finite(A, d, er) && A > 0 && d > 0 && er > 0 ? (EPS0 * er * A) / d : NaN);

/** Capacitancia con una lámina de espesor t y permitividad εr que cubre la fracción f del área (F). */
export function slabCapacitance(A: number, d: number, t: number, er: number, f = 1): number {
  if (!finite(A, d, t, er, f) || A <= 0 || d <= 0 || er <= 0) return NaN;
  const tt = Math.max(0, Math.min(t, d));
  const ff = Math.max(0, Math.min(1, f));
  return EPS0 * A * ((1 - ff) / d + ff / (d - tt + tt / er));
}

/** Factor de corrección de borde de Palmer para placas cuadradas de lado a separadas d (adimensional, ≥ 1). */
export const edgeFactor = (a: number, d: number) => (finite(a, d) && a > 0 && d > 0 ? 1 + (d / (Math.PI * a)) * (1 + Math.log((Math.PI * a) / d)) : NaN);

/** Capacitancia desde la carga y la tensión (F). */
export const capacitanceQV = (Q: number, V: number) => (finite(Q, V) && V !== 0 ? Q / V : NaN);

/** Carga (C). */
export const chargeOf = (C: number, V: number) => (finite(C, V) ? C * V : NaN);

/** Energía almacenada ½CV² (J). */
export const energyCV = (C: number, V: number) => (finite(C, V) ? 0.5 * C * V * V : NaN);

/** Energía almacenada Q²/2C (J). */
export const energyQC = (Q: number, C: number) => (finite(Q, C) && C > 0 ? (Q * Q) / (2 * C) : NaN);

/** Constante de tiempo (s). */
export const tauRC = (R: number, C: number) => (finite(R, C) && R > 0 && C > 0 ? R * C : NaN);

/** Tensión de carga del capacitor (V). */
export const chargeV = (V: number, t: number, tau: number) => (finite(V, t, tau) && tau > 0 ? V * (1 - Math.exp(-t / tau)) : NaN);

/** Tensión de descarga del capacitor (V). */
export const dischargeV = (V0: number, t: number, tau: number) => (finite(V0, t, tau) && tau > 0 ? V0 * Math.exp(-t / tau) : NaN);

/** Corriente de carga (A). */
export const chargeI = (V: number, R: number, t: number, tau: number) => (finite(V, R, t, tau) && R > 0 && tau > 0 ? (V / R) * Math.exp(-t / tau) : NaN);

/** τ desde el instante en que la carga llega a una fracción `frac` de la excursión: t / (−ln(1 − frac)). */
export const tauFromCharge = (t: number, frac: number) => (finite(t, frac) && frac > 0 && frac < 1 ? t / -Math.log(1 - frac) : NaN);

/** τ desde el instante en que la descarga cae a la fracción `frac` del valor inicial: t / (−ln frac). */
export const tauFromDischarge = (t: number, frac: number) => (finite(t, frac) && frac > 0 && frac < 1 ? t / -Math.log(frac) : NaN);

/** Amplitud del estado estacionario del capacitor con onda cuadrada ±A de período T (V). */
export const squareSteadyAmp = (A: number, T: number, tau: number) => (finite(A, T, tau) && tau > 0 ? A * Math.tanh(T / (4 * tau)) : NaN);

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a); diferencia relativa con signo (%). */
export { linearFit, relDiff } from '../f13/equations';
