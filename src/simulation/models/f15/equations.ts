/**
 * Ecuaciones de F15 (§3), todas en SI:
 * - Onda en la cuerda: v = √(T/μ); modos con dos extremos fijos f_n = n·v/2L (λ_n = 2L/n) y con el lejano libre
 *   f_n = (2n − 1)·v/4L; nodos (fijo–fijo) a x = L − m·λ/2; v = λ·f.
 * - Pulso: v = Δx/Δt entre dos sensores; la reflexión en un extremo fijo invierte el pulso y en uno libre no.
 * - Sonido en el aire: c ≈ 331,3 + 0,606·T (lineal) o c = 331,3·√(1 + T/273,15); dos micrófonos: c = Δd/Δt.
 * - Tubo abierto–abierto: f_n = n·c/2L; pulsaciones: f_p = |f₁ − f₂|, período de la envolvente 1/f_p.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Rapidez de la onda en la cuerda (m/s). */
export const waveSpeed = (T: number, mu: number) => (finite(T, mu) && T > 0 && mu > 0 ? Math.sqrt(T / mu) : NaN);

/** Masa por unidad de longitud (kg/m) de una muestra de m gramos y ℓ metros. */
export const linearDensity = (mG: number, lM: number) => (finite(mG, lM) && lM > 0 ? mG / 1000 / lM : NaN);

/** Frecuencia del modo n con dos extremos fijos (Hz). */
export const harmonicFixed = (n: number, v: number, L: number) => (finite(n, v, L) && L > 0 && n >= 1 ? (n * v) / (2 * L) : NaN);

/** Frecuencia del modo n con un extremo libre (Hz). */
export const harmonicFree = (n: number, v: number, L: number) => (finite(n, v, L) && L > 0 && n >= 1 ? ((2 * n - 1) * v) / (4 * L) : NaN);

/** Longitud de onda del modo n con dos extremos fijos (m). */
export const lambdaFixed = (n: number, L: number) => (finite(n, L) && n >= 1 ? (2 * L) / n : NaN);

/** Rapidez a partir de la distancia y el tiempo de vuelo (m/s). */
export const speedFromTimes = (dx: number, dt: number) => (finite(dx, dt) && dt !== 0 ? dx / dt : NaN);

/** Rapidez del sonido, modelo lineal (m/s, T en °C). */
export const soundSpeedLinear = (tc: number) => (finite(tc) ? 331.3 + 0.606 * tc : NaN);

/** Rapidez del sonido, gas ideal (m/s, T en °C). */
export const soundSpeedIdeal = (tc: number) => (finite(tc) && tc > -273.15 ? 331.3 * Math.sqrt(1 + tc / 273.15) : NaN);

/** Fundamental de un tubo abierto en los dos extremos (Hz). */
export const tubeOpenOpen = (c: number, L: number) => (finite(c, L) && L > 0 ? c / (2 * L) : NaN);

/** Fundamental de un tubo cerrado en un extremo (Hz). */
export const tubeOpenClosed = (c: number, L: number) => (finite(c, L) && L > 0 ? c / (4 * L) : NaN);

/** Frecuencia de las pulsaciones (Hz). */
export const beatFreq = (f1: number, f2: number) => (finite(f1, f2) ? Math.abs(f1 - f2) : NaN);

/** f_p a partir de los instantes de dos máximos de la envolvente separados N pulsaciones. */
export const beatFromMaxima = (ta: number, tb: number, N: number) => (finite(ta, tb, N) && N > 0 && tb !== ta ? N / Math.abs(tb - ta) : NaN);

/** Posiciones de los nodos internos (m desde el excitador) del modo n con dos extremos fijos. */
export function nodesFixed(n: number, L: number): number[] {
  if (!finite(n, L) || n < 1) return [];
  const lam = (2 * L) / n;
  return Array.from({ length: n - 1 }, (_, m) => L - (m + 1) * (lam / 2));
}

/** Longitud de onda en el aire (m). */
export const lambdaOf = (c: number, f: number) => (finite(c, f) && f > 0 ? c / f : NaN);

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a); diferencia relativa con signo (%). */
export { linearFit, relDiff } from '../f13/equations';
