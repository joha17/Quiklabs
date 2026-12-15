/**
 * Ecuaciones de F27 (§3), todas en SI:
 * - Impedancia del RLC serie: Z = R + j(ωL − 1/(ωC)); |Z| = √[R² + (ωL − 1/(ωC))²]; fase φ = atan((ωL − 1/(ωC))/R).
 * - Corriente eficaz con fuente senoidal estacionaria: I_rms = V_rms/|Z|; V_R = I·R.
 * - Resonancia: ω₀ = 1/√(LC), f₀ = ω₀/(2π); factor de calidad Q = ω₀L/R = (1/R)√(L/C).
 * - Amortiguamiento: L q̈ + R q̇ + q/C = v(t); α = R/(2L); ω_d = √(ω₀² − α²) (subamortiguado).
 * - Potencia: P = I_rms² R = V_rms I_rms cos φ (real); S = V_rms I_rms (aparente).
 * - Ancho de banda de media potencia: Δf = f₀/Q (para Q no muy chico).
 * - Decremento logarítmico: δ = ln(x_n / x_{n+1}) = α·T_d; Q ≈ π/δ para amortiguamiento débil.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** ω₀ = 1/√(LC) (rad/s). */
export const omega0 = (L: number, C: number) => (finite(L, C) && L > 0 && C > 0 ? 1 / Math.sqrt(L * C) : NaN);

/** f₀ = 1/(2π√(LC)) (Hz). */
export const resonanceHz = (L: number, C: number) => omega0(L, C) / (2 * Math.PI);

/** Reactancia neta ωL − 1/(ωC) (Ω). */
export const reactance = (f: number, L: number, C: number) => {
  if (!finite(f, L, C) || f <= 0 || L < 0 || C <= 0) return NaN;
  const w = 2 * Math.PI * f;
  return w * L - 1 / (w * C);
};

/** |Z| del RLC serie (Ω). */
export const impedanceMag = (f: number, R: number, L: number, C: number) => {
  const X = reactance(f, L, C);
  return finite(X, R) && R >= 0 ? Math.hypot(R, X) : NaN;
};

/** Fase de la impedancia φ = atan(X/R) (rad): positiva por encima de f₀ (la corriente atrasa). */
export const impedancePhase = (f: number, R: number, L: number, C: number) => {
  const X = reactance(f, L, C);
  return finite(X, R) && R > 0 ? Math.atan2(X, R) : NaN;
};

/** Corriente eficaz (A). */
export const currentRms = (Vrms: number, f: number, R: number, L: number, C: number) => {
  const Z = impedanceMag(f, R, L, C);
  return finite(Vrms, Z) && Z > 0 ? Vrms / Z : NaN;
};

/** Factor de calidad Q = ω₀L/R. */
export const qualityFactor = (R: number, L: number, C: number) => (finite(R) && R > 0 ? (omega0(L, C) * L) / R : NaN);

/** α = R/(2L) (1/s). */
export const alphaOf = (R: number, L: number) => (finite(R, L) && L > 0 ? R / (2 * L) : NaN);

/** ω_d = √(ω₀² − α²) (rad/s); NaN si no es subamortiguado. */
export const dampedOmega = (R: number, L: number, C: number) => {
  const w0 = omega0(L, C);
  const a = alphaOf(R, L);
  return finite(w0, a) && w0 > a ? Math.sqrt(w0 * w0 - a * a) : NaN;
};

/** Potencia en un resistor con corriente eficaz I (W). */
export const powerR = (Irms: number, R: number) => (finite(Irms, R) ? Irms * Irms * R : NaN);

/** Potencia real P = V I cos φ y aparente S = V I (W, VA). */
export const realPower = (Vrms: number, Irms: number, phiRad: number) => (finite(Vrms, Irms, phiRad) ? Vrms * Irms * Math.cos(phiRad) : NaN);
export const apparentPower = (Vrms: number, Irms: number) => (finite(Vrms, Irms) ? Vrms * Irms : NaN);

/** Q desde el ancho de banda de media potencia: f₀/(f₂ − f₁). */
export const qFromBandwidth = (f0: number, f1: number, f2: number) => (finite(f0, f1, f2) && f2 > f1 ? f0 / (f2 - f1) : NaN);

/** α desde dos picos de igual signo separados un período amortiguado T_d: ln(x₁/x₂)/T_d (1/s). */
export const alphaFromPeaks = (x1: number, x2: number, Td: number) => (finite(x1, x2, Td) && Td > 0 && x1 / x2 > 0 ? Math.log(x1 / x2) / Td : NaN);

/** Q desde el decremento: ω₀/(2α) con ω₀² = ω_d² + α² y ω_d = 2π/T_d. */
export const qFromDecay = (alpha: number, Td: number) => {
  if (!finite(alpha, Td) || alpha <= 0 || Td <= 0) return NaN;
  const wd = (2 * Math.PI) / Td;
  return Math.sqrt(wd * wd + alpha * alpha) / (2 * alpha);
};

/** Pico a pico → eficaz de una senoide (÷ 2√2). */
export const ppToRms = (vpp: number) => (finite(vpp) ? vpp / (2 * Math.SQRT2) : NaN);

/** Diferencia relativa con signo (%). */
export { relDiff } from '../f13/equations';
