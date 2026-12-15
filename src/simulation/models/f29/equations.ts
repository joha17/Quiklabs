/**
 * Ecuaciones de F29 (§3). Ángulos en grados en la interfaz de estas funciones (como se leen en el transportador) y en
 * radianes dentro; distancias de los espejos en cualquier unidad coherente (la práctica usa cm).
 * - Reflexión: θr = θi respecto de la normal verdadera.
 * - Snell: n₁ sen θ₁ = n₂ sen θ₂; reflexión total interna si n₁ > n₂ y θ₁ > θc = arcsen(n₂/n₁).
 * - Fresnel (luz no polarizada): R = (Rs + Rp)/2, T = 1 − R en una interfaz sin absorción.
 * - Espejo esférico paraxial: 1/f = 1/do + 1/di con f = R/2 (cóncavo f > 0, convexo f < 0); m = −di/do.
 * - Dispersión del bloque (Cauchy): n(λ) = A + B/λ², λ en µm.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));
export const DEG = Math.PI / 180;

/** Ángulo refractado (°) de Snell; NaN si hay reflexión total interna o datos inválidos. */
export function snellAngle(n1: number, thetaDeg: number, n2: number): number {
  if (!finite(n1, thetaDeg, n2) || n1 <= 0 || n2 <= 0) return NaN;
  const s = (n1 / n2) * Math.sin(thetaDeg * DEG);
  return Math.abs(s) > 1 ? NaN : Math.asin(s) / DEG;
}

/** Ángulo crítico (°) desde el medio n₁ hacia el n₂ (n₁ > n₂); NaN si n₁ ≤ n₂. */
export function criticalAngle(n1: number, n2: number): number {
  if (!finite(n1, n2) || n1 <= n2 || n2 <= 0) return NaN;
  return Math.asin(n2 / n1) / DEG;
}

/** Índice desde un par (θ₁ en el aire, θ₂ en el material), ambos respecto de la normal (°). */
export function indexFromAngles(theta1Deg: number, theta2Deg: number): number {
  if (!finite(theta1Deg, theta2Deg)) return NaN;
  const s2 = Math.sin(theta2Deg * DEG);
  return s2 > 0 ? Math.sin(theta1Deg * DEG) / s2 : NaN;
}

/** Índice desde el ángulo crítico (°): n = 1/sen θc (contra el aire). */
export const indexFromCritical = (thetaCDeg: number) => (finite(thetaCDeg) && thetaCDeg > 0 && thetaCDeg < 90 ? 1 / Math.sin(thetaCDeg * DEG) : NaN);

/** Reflectancias de Fresnel (s, p y su media) en una interfaz n₁ → n₂ con incidencia θ₁ (°). Con TIR, 1. */
export function fresnel(n1: number, thetaDeg: number, n2: number): { Rs: number; Rp: number; R: number; T: number } {
  const ci = Math.cos(thetaDeg * DEG);
  const si = Math.sin(thetaDeg * DEG);
  const st = (n1 / n2) * si;
  if (Math.abs(st) >= 1) return { Rs: 1, Rp: 1, R: 1, T: 0 };
  const ct = Math.sqrt(1 - st * st);
  const rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct);
  const rp = (n2 * ci - n1 * ct) / (n2 * ci + n1 * ct);
  const R = (rs * rs + rp * rp) / 2;
  return { Rs: rs * rs, Rp: rp * rp, R, T: 1 - R };
}

/** Focal de un espejo esférico de radio R (convexo con R < 0). */
export const mirrorFocal = (R: number) => (finite(R) && R !== 0 ? R / 2 : NaN);

/** Distancia imagen de la ecuación de espejos paraxial (di < 0: imagen virtual detrás del espejo). */
export function mirrorImage(f: number, dObj: number): number {
  if (!finite(f, dObj) || f === 0 || dObj === 0) return NaN;
  const inv = 1 / f - 1 / dObj;
  return inv === 0 ? Infinity : 1 / inv;
}

/** Focal desde un par (do, di) medido. */
export function focalFromPair(dObj: number, dImg: number): number {
  if (!finite(dObj, dImg) || dObj === 0 || dImg === 0) return NaN;
  const s = 1 / dObj + 1 / dImg;
  return s === 0 ? NaN : 1 / s;
}

/** Aumento lateral m = −di/do. */
export const magnification = (dObj: number, dImg: number) => (finite(dObj, dImg) && dObj !== 0 ? -dImg / dObj : NaN);

/** Índice de Cauchy n(λ) = A + B/λ² (λ en nm, B en µm²). */
export const cauchy = (A: number, B: number, lambdaNm: number) => (finite(A, B, lambdaNm) && lambdaNm > 0 ? A + B / (lambdaNm / 1000) ** 2 : NaN);
