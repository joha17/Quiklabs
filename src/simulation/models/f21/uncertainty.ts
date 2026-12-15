/**
 * Incertidumbre de F21 (§3): tipo B de cada instrumento y propagación de primer orden para |B| = √(Bx² + By²),
 * B⊥ = Bh·tan θ y m = 2πr³B/μ₀.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));
const DEG = Math.PI / 180;

/** u(|B|) de |B| = √(Bx² + By²) con u igual en cada componente. */
export const uMagnitude = (bx: number, by: number, u: number) => {
  const m = Math.hypot(bx, by);
  return finite(bx, by, u) && m > 0 ? u : NaN;
};

/** u(B⊥) de B⊥ = Bh·tan θ: √((tan θ·u_Bh)² + (Bh·sec²θ·u_θ)²), θ y u_θ en grados. */
export const uDeflection = (bh: number, ubh: number, thetaDeg: number, uThetaDeg: number) => {
  if (!finite(bh, ubh, thetaDeg, uThetaDeg)) return NaN;
  const t = Math.tan(thetaDeg * DEG);
  const c = Math.cos(thetaDeg * DEG);
  return Math.hypot(t * ubh, (bh / (c * c)) * uThetaDeg * DEG);
};

/** u(m) de m = 2πr³B/μ₀: m·√((3u_r/r)² + (u_B/B)²). */
export const uMoment = (m: number, r: number, ur: number, b: number, ub: number) =>
  finite(m, r, ur, b, ub) && r > 0 && b !== 0 ? Math.abs(m) * Math.hypot((3 * ur) / r, ub / b) : NaN;
