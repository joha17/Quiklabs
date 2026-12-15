/**
 * Incertidumbre de F15 (§3): tipo A de las repeticiones, tipo B de cada instrumento y propagación de primer orden para
 * μ = m/ℓ, v = √(T/μ), v = Δx/Δt, c = Δd/Δt y f_p = N/Δt.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u(μ) de μ = m/ℓ: μ·√((u_m/m)² + (u_ℓ/ℓ)²). */
export const uMu = (mu: number, m: number, um: number, l: number, ul: number) =>
  finite(mu, m, um, l, ul) && m > 0 && l > 0 ? Math.abs(mu) * Math.hypot(um / m, ul / l) : NaN;

/** u(v) de v = √(T/μ): v/2·√((u_T/T)² + (u_μ/μ)²). */
export const uSqrtSpeed = (v: number, T: number, uT: number, mu: number, umu: number) =>
  finite(v, T, uT, mu, umu) && T > 0 && mu > 0 ? (Math.abs(v) / 2) * Math.hypot(uT / T, umu / mu) : NaN;

/** u(v) de v = Δx/Δt: v·√((u_Δx/Δx)² + (u_Δt/Δt)²). */
export const uRatio = (v: number, d: number, ud: number, t: number, ut: number) =>
  finite(v, d, ud, t, ut) && d !== 0 && t !== 0 ? Math.abs(v) * Math.hypot(ud / d, ut / t) : NaN;

/** u de un instante leído en un registro muestreado a fs (rectangular de una muestra): 1/(fs·√12). */
export const uSampleTime = (fs: number) => (finite(fs) && fs > 0 ? 1 / (fs * Math.sqrt(12)) : NaN);
