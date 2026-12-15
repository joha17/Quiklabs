/**
 * Ecuaciones de F28 (§3), todas en SI salvo donde se indica:
 * - Red de difracción con incidencia oblicua α (red girada respecto del haz): d·(sen(θ − α) + sen α) = m·λ, con θ medido
 *   desde la dirección del haz sin desviar. Con α = 0 queda d·sen θ = m·λ.
 * - Fuente puntual isótropa: E(r) = P/(4π r²) en campo lejano y sin absorción; con el sensor girado α: E·cos α.
 * - Disco lambertiano de radio a (fuente extendida) en su eje: E(r) = I₀/(r² + a²), que tiende a I₀/r² lejos.
 * - Fotometría: E_v = K·E_e, con K = 683 lm/W · ∫V(λ)S(λ)dλ / ∫S(λ)dλ (eficacia luminosa de la radiación).
 * - Malus con polarizadores reales (transmitancias k₁ paralela y k₂ cruzada) sobre luz no polarizada:
 *   I/I₀ = ½[(k₁² + k₂²) cos²θ + 2 k₁k₂ sen²θ]; ideal (k₁ = 1, k₂ = 0): ½ cos²θ.
 * - Sol a 1 UA: desplazar el sensor Δr cambia E en (R/(R + Δr))², imperceptible en el laboratorio.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));
export const DEG = Math.PI / 180;
/** Unidad astronómica (m). */
export const AU_M = 1.495978707e11;

/** Ángulo de difracción (°) del orden m para λ (m) con paso d (m) e incidencia α (°); NaN si el orden no existe. */
export function gratingAngle(lambda: number, d: number, m: number, alphaDeg = 0): number {
  if (!finite(lambda, d, m, alphaDeg) || d <= 0) return NaN;
  const s = (m * lambda) / d - Math.sin(alphaDeg * DEG);
  if (Math.abs(s) > 1) return NaN;
  return alphaDeg + Math.asin(s) / DEG;
}

/** Longitud de onda (m) que sale al ángulo θ (°) en el orden m con incidencia α (°). */
export function gratingLambda(thetaDeg: number, d: number, m: number, alphaDeg = 0): number {
  if (!finite(thetaDeg, d, m, alphaDeg) || m === 0 || d <= 0) return NaN;
  return (d * (Math.sin((thetaDeg - alphaDeg) * DEG) + Math.sin(alphaDeg * DEG))) / m;
}

/** Paso de la red (m) desde una línea conocida λ (m) vista en el orden m al ángulo θ (°), incidencia normal. */
export function gratingPitch(lambda: number, thetaDeg: number, m: number): number {
  if (!finite(lambda, thetaDeg, m) || m === 0) return NaN;
  const s = Math.sin(thetaDeg * DEG);
  return s !== 0 ? (m * lambda) / s : NaN;
}

/** Paso desde los ángulos del orden +m y −m (la media de |θ| compensa una red levemente girada). */
export function gratingPitchTwoSides(lambda: number, thetaPlus: number, thetaMinus: number, m = 1): number {
  if (!finite(lambda, thetaPlus, thetaMinus)) return NaN;
  return gratingPitch(lambda, (Math.abs(thetaPlus) + Math.abs(thetaMinus)) / 2, m);
}

/** Irradiancia de una fuente puntual isótropa (W/m²) de potencia radiante P (W) a r (m). */
export const pointIrradiance = (P: number, r: number) => (finite(P, r) && r > 0 && P >= 0 ? P / (4 * Math.PI * r * r) : NaN);

/** Potencia radiante (W) desde una irradiancia (W/m²) medida a r (m), suponiendo fuente puntual isótropa. */
export const radiantPowerFrom = (E: number, r: number) => (finite(E, r) && r > 0 ? 4 * Math.PI * r * r * E : NaN);

/** Cociente E(r₂)/E(r₁) de una fuente puntual. */
export const inverseSquareRatio = (r1: number, r2: number) => (finite(r1, r2) && r1 > 0 && r2 > 0 ? (r1 / r2) ** 2 : NaN);

/** Iluminancia en el eje de un disco lambertiano de intensidad axial I₀ (cd) y radio a (m) a r (m). */
export const diskAxial = (I0: number, a: number, r: number) => (finite(I0, a, r) && r >= 0 ? I0 / (r * r + a * a) : NaN);

/** Proyección del sensor girado α (°): cos α (0 si mira hacia otro lado). */
export const cosineResponse = (alphaDeg: number) => (finite(alphaDeg) ? Math.max(0, Math.cos(alphaDeg * DEG)) : NaN);

/** Malus con polarizadores reales (k₁ paralela, k₂ cruzada) sobre luz no polarizada: I/I₀. */
export function malus(thetaDeg: number, k1 = 1, k2 = 0): number {
  if (!finite(thetaDeg, k1, k2)) return NaN;
  const c2 = Math.cos(thetaDeg * DEG) ** 2;
  return 0.5 * ((k1 * k1 + k2 * k2) * c2 + 2 * k1 * k2 * (1 - c2));
}

/** Cociente de irradiancia solar al alejar el sensor Δr (m) estando a R (m) del Sol. */
export const solarShiftRatio = (dr: number, R = AU_M) => (finite(dr, R) && R > 0 ? (R / (R + dr)) ** 2 : NaN);

/** Pendiente de log E frente a log r (−2 para una fuente puntual) y su incertidumbre. */
export { linearFit, relDiff } from '../f13/equations';

/** Pendiente log–log con los pares (r, E) válidos (r > 0, E > 0). */
export function logLogSlope(rs: number[], Es: number[]): { b: number; ub: number; a: number } | null {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let i = 0; i < Math.min(rs.length, Es.length); i++) {
    if (finite(rs[i], Es[i]) && rs[i] > 0 && Es[i] > 0) {
      xs.push(Math.log(rs[i]));
      ys.push(Math.log(Es[i]));
    }
  }
  if (xs.length < 2) return null;
  const n = xs.length;
  const xm = xs.reduce((s, x) => s + x, 0) / n;
  const ym = ys.reduce((s, y) => s + y, 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (let i = 0; i < n; i++) {
    sxx += (xs[i] - xm) ** 2;
    sxy += (xs[i] - xm) * (ys[i] - ym);
  }
  const b = sxy / sxx;
  const a = ym - b * xm;
  let ss = 0;
  for (let i = 0; i < n; i++) ss += (ys[i] - a - b * xs[i]) ** 2;
  const ub = n > 2 ? Math.sqrt(ss / (n - 2) / sxx) : 0;
  return { b, ub, a };
}
