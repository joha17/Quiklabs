/**
 * Ecuaciones de F25 (§3), todas en SI:
 * - Cierre RL: L di/dt + R_tot i = V con R y L lineales; τ = L/R_tot.
 * - Ascenso: i(t) = (V/R_tot)(1 − e^{−t/τ}); v_L(t) = V e^{−t/τ} (bobina ideal); v_R(t) = R i(t).
 * - Extinción: i(t) = I₀ e^{−t/τ'} con τ' = L/R' de la ruta de descarga.
 * - Energía: U_L = ½ L i²; la energía disipada en la extinción es U_L(I₀) (más la caída del diodo si conduce).
 * - Bobina real: los bornes muestran v = R_L i + L di/dt; en régimen, v_L = R_L·I∞ ≠ 0.
 * - Núcleo saturable (flujo lineal por tramos): λ = L₀ i hasta i_sat y λ = L₀ i_sat + L_s (i − i_sat) por encima.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Constante de tiempo (s). */
export const tauRL = (L: number, R: number) => (finite(L, R) && L > 0 && R > 0 ? L / R : NaN);

/** Corriente final (A). */
export const iFinal = (V: number, R: number) => (finite(V, R) && R > 0 ? V / R : NaN);

/** Corriente en el ascenso (A). */
export const riseI = (V: number, R: number, t: number, tau: number) => (finite(V, R, t, tau) && R > 0 && tau > 0 ? (V / R) * (1 - Math.exp(-t / tau)) : NaN);

/** Corriente en la extinción (A). */
export const decayI = (I0: number, t: number, tau: number) => (finite(I0, t, tau) && tau > 0 ? I0 * Math.exp(-t / tau) : NaN);

/** Tensión de una bobina ideal en el ascenso (V). */
export const riseVL = (V: number, t: number, tau: number) => (finite(V, t, tau) && tau > 0 ? V * Math.exp(-t / tau) : NaN);

/** Energía magnética ½Li² (J). */
export const energyL = (L: number, i: number) => (finite(L, i) && L >= 0 ? 0.5 * L * i * i : NaN);

/** Energía de una bobina de flujo lineal por tramos con corriente i (J). */
export function energySat(L0: number, iSat: number, Ls: number, i: number): number {
  if (!finite(L0, Ls, i)) return NaN;
  const a = Math.abs(i);
  if (!(a > iSat)) return 0.5 * L0 * i * i;
  return 0.5 * L0 * iSat * iSat + L0 * iSat * (a - iSat) + 0.5 * Ls * (a - iSat) * (a - iSat);
}

/** τ desde el instante en que el ascenso llega a la fracción `frac` de la corriente final: t / (−ln(1 − frac)). */
export const tauFromRise = (t: number, frac: number) => (finite(t, frac) && frac > 0 && frac < 1 ? t / -Math.log(1 - frac) : NaN);

/** τ desde el instante en que la extinción cae a la fracción `frac` del valor inicial: t / (−ln frac). */
export const tauFromDecay = (t: number, frac: number) => (finite(t, frac) && frac > 0 && frac < 1 ? t / -Math.log(frac) : NaN);

/** L desde τ y la resistencia total del lazo (H). */
export const inductanceFrom = (tau: number, Rtot: number) => (finite(tau, Rtot) && tau > 0 && Rtot > 0 ? tau * Rtot : NaN);

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a); diferencia relativa con signo (%). */
export { linearFit, relDiff } from '../f13/equations';
