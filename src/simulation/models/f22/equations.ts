/**
 * Ecuaciones de F22 (§3), todas en SI:
 * - Conductor recto en un campo uniforme: F = I·L·B·sen θ (θ entre el conductor y B); en la balanza θ = 90°.
 * - Tercera ley de Newton en la balanza: la reacción sobre los imanes cambia la lectura en Δm = F/g (convención del
 *   montaje: conductor empujado hacia arriba ⇒ imanes empujados hacia abajo ⇒ Δm > 0).
 * - Espira de N vueltas y área A: momento magnético μ = N·I·A; τ = μ·B·sen θ (θ entre la normal y B).
 * - Pendientes por el origen: F/I = L·B, F/L = I·B, F/B = I·L.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Fuerza sobre un conductor recto (N). */
export const wireForce = (I: number, L: number, B: number, thetaDeg = 90) =>
  finite(I, L, B, thetaDeg) ? I * L * B * Math.sin((thetaDeg * Math.PI) / 180) : NaN;

/** Torque sobre una espira (N·m). */
export const loopTorque = (N: number, I: number, A: number, B: number, thetaDeg = 90) =>
  finite(N, I, A, B, thetaDeg) ? N * I * A * B * Math.sin((thetaDeg * Math.PI) / 180) : NaN;

/** Momento magnético de una espira (A·m²). */
export const magneticMoment = (N: number, I: number, A: number) => (finite(N, I, A) ? N * I * A : NaN);

/** Fuerza a partir del cambio de lectura de la balanza (N; Δm en g). */
export const forceFromMass = (dmG: number, g = 9.81) => (finite(dmG, g) ? (dmG / 1000) * g : NaN);

/** Cambio de lectura que produce una fuerza (g). */
export const massFromForce = (F: number, g = 9.81) => (finite(F, g) && g > 0 ? (F / g) * 1000 : NaN);

/** Campo a partir de la pendiente F/I y el largo (T). */
export const fieldFromSlope = (kFI: number, L: number) => (finite(kFI, L) && L > 0 ? kFI / L : NaN);

/** sen θ con θ en grados. */
export const sinDeg = (deg: number) => (finite(deg) ? Math.sin((deg * Math.PI) / 180) : NaN);

/**
 * Pendiente por el origen y = k·x por mínimos cuadrados: k = Σxy/Σx², u(k) = √(Σ(y − kx)²/(n − 1)/Σx²).
 * Devuelve null con menos de dos puntos válidos o con Σx² = 0.
 */
export function originFit(xs: number[], ys: number[]): { k: number; uk: number; n: number } | null {
  const pts = xs.map((x, i) => [x, ys[i]] as const).filter(([x, y]) => finite(x, y));
  if (pts.length < 2) return null;
  const sxx = pts.reduce((s, [x]) => s + x * x, 0);
  if (!(sxx > 0)) return null;
  const k = pts.reduce((s, [x, y]) => s + x * y, 0) / sxx;
  const ss = pts.reduce((s, [x, y]) => s + (y - k * x) ** 2, 0);
  return { k, uk: Math.sqrt(ss / (pts.length - 1) / sxx), n: pts.length };
}

/** Diferencia relativa con signo (%). */
export { relDiff } from '../f13/equations';
