/**
 * Ecuaciones de F23 (§3), todas en SI:
 * - Faraday: ε = −N dΦ/dt = −dΛ/dt; con la bobina quieta y el imán a velocidad v, ε = −(dΛ/ds)·v.
 * - Caso uniforme de control (§8): ε_media = −N·A·ΔB/Δt.
 * - Integral de la fem: ∫ε dt = −ΔΛ (no depende de la rapidez: el área bajo un lóbulo vale Λ_máx).
 * - Circuito RL: L di/dt + (R_bobina + R_carga) i = ε; la tensión en bornes con carga es R_carga·i.
 * - Lenz: la fuerza sobre el imán F = i·dΛ/ds se opone siempre al movimiento relativo (F·v = −ε i ≤ 0 en régimen).
 * - Energía: W_mecánico = ΔK_frenado = E_eléctrica = (R_b + R_c)/R_c² · ∫V² dt.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** fem media de una bobina de N vueltas y área A con un campo uniforme que cambia ΔB en Δt (V). */
export const faradayUniform = (N: number, A: number, dB: number, dt: number) => (finite(N, A, dB, dt) && dt !== 0 ? (-N * A * dB) / dt : NaN);

/** fem instantánea con la bobina quieta: ε = −(dΛ/ds)·v (V). */
export const emfFromMotion = (dlds: number, v: number) => (finite(dlds, v) ? -dlds * v : NaN);

/** Constante de tiempo del circuito (s). */
export const tauRL = (L: number, R: number) => (finite(L, R) && L >= 0 && R > 0 ? L / R : NaN);

/** Energía eléctrica disipada en todo el circuito a partir de ∫V² dt medida sobre la carga (J). */
export const electricEnergy = (v2int: number, Rload: number, Rcoil: number) =>
  finite(v2int, Rload, Rcoil) && Rload > 0 ? ((Rload + Rcoil) / (Rload * Rload)) * v2int : NaN;

/** Energía cinética (J). */
export const kinetic = (m: number, v: number) => (finite(m, v) ? 0.5 * m * v * v : NaN);

/** Pérdida de energía cinética entre la entrada y la salida (J). */
export const kineticLoss = (m: number, vIn: number, vOut: number) => (finite(m, vIn, vOut) ? 0.5 * m * (vIn * vIn - vOut * vOut) : NaN);

/** Constante de la bobina k = |ε_pico|/v (V·s/m): no depende de la rapidez (Faraday con la misma geometría). */
export const peakPerSpeed = (peak: number, v: number) => (finite(peak, v) && v !== 0 ? Math.abs(peak) / Math.abs(v) : NaN);

/** Diferencia relativa con signo (%) y recta de mínimos cuadrados. */
export { linearFit, relDiff } from '../f13/equations';
