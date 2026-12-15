/**
 * Ecuaciones de F21 (§3), todas en SI (T, A, m, A·m²). Vectores como tuplas [x, y, z] en la terna de la mesada
 * (x a lo largo, y hacia el fondo, z hacia arriba).
 * - Superposición: B_total = B_Tierra + B_imán + B_bobina + B_hierro (suma vectorial).
 * - Imán de barra: dos «cargas magnéticas» ±q = ±m/ℓ separadas ℓ (modelo de polos, §3 «límite físico»), suavizadas con
 *   un radio ε para que no haya singularidad; lejos del imán coincide con el dipolo
 *   B = μ₀/4πr³·[3(m·r̂)r̂ − m].
 * - Bobina cuadrada: Biot–Savart exacto de cada tramo recto finito; en el centro de N espiras de lado a,
 *   B = 2√2·μ₀NI/(πa) (no la fórmula de la espira circular μ₀NI/2R).
 * - Brújula: τ = m × B; la aguja se alinea con la componente horizontal del campo local.
 */
export type V3 = [number, number, number];

export const MU0 = 4 * Math.PI * 1e-7;
const K = 1e-7; // μ₀/4π
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a: V3) => Math.hypot(a[0], a[1], a[2]);

/** Módulo de un vector (µT si las componentes lo están). */
export const magnitude = (x: number, y: number, z = 0) => (finite(x, y, z) ? Math.hypot(x, y, z) : NaN);

/** Ángulo del vector horizontal (Bx, By) medido desde +y hacia +x (rumbo de brújula, grados 0–360). */
export function headingDeg(bx: number, by: number): number {
  if (!finite(bx, by) || (bx === 0 && by === 0)) return NaN;
  const d = (Math.atan2(bx, by) * 180) / Math.PI;
  return d < 0 ? d + 360 : d;
}

/** Ángulo de (Bx, By) respecto de +x hacia +y (grados, −180…180). */
export function angleFromXDeg(bx: number, by: number): number {
  if (!finite(bx, by) || (bx === 0 && by === 0)) return NaN;
  return (Math.atan2(by, bx) * 180) / Math.PI;
}

/** Inclinación magnética (grados, positiva hacia abajo) con la componente horizontal Bh y la vertical hacia abajo Bdown. */
export const inclinationDeg = (bh: number, bdown: number) => (finite(bh, bdown) && bh > 0 ? (Math.atan2(bdown, bh) * 180) / Math.PI : NaN);

/** Campo de un dipolo puntual m (A·m²) en el punto r (m) relativo al dipolo (T). Singular en r = 0: devuelve NaN. */
export function dipoleField(m: V3, r: V3): V3 {
  const d = norm(r);
  if (!(d > 0)) return [NaN, NaN, NaN];
  const u = scale(r, 1 / d);
  const k = K / (d * d * d);
  const mu = dot(m, u);
  return [k * (3 * mu * u[0] - m[0]), k * (3 * mu * u[1] - m[1]), k * (3 * mu * u[2] - m[2])];
}

/** Campo en el eje de un dipolo (T) a la distancia r (m): μ₀m/(2πr³). */
export const dipoleAxial = (m: number, r: number) => (finite(m, r) && r > 0 ? (2 * K * m) / (r * r * r) : NaN);

/** Campo en el plano ecuatorial de un dipolo (T): μ₀m/(4πr³). */
export const dipoleEquatorial = (m: number, r: number) => (finite(m, r) && r > 0 ? (K * m) / (r * r * r) : NaN);

/** Momento del dipolo (A·m²) a partir del campo axial B (T) a la distancia r (m). */
export const momentFromAxial = (b: number, r: number) => (finite(b, r) && r > 0 ? (b * r * r * r) / (2 * K) : NaN);

/**
 * Imán de barra como dos polos ±q = ±m/ℓ (A·m) en `center ± ℓ/2·û`, con el norte hacia +û. El suavizado ε (m) evita la
 * singularidad dentro del imán (el punto nunca entra: la sonda choca antes).
 */
export function barMagnetField(center: V3, axis: V3, m: number, ell: number, eps: number, p: V3): V3 {
  const q = m / ell;
  const n = add(center, scale(axis, ell / 2));
  const s = sub(center, scale(axis, ell / 2));
  const term = (pole: V3, sign: number): V3 => {
    const r = sub(p, pole);
    const d2 = dot(r, r) + eps * eps;
    const k = (sign * K * q) / (d2 * Math.sqrt(d2));
    return scale(r, k);
  };
  return add(term(n, 1), term(s, -1));
}

/**
 * Biot–Savart de un tramo recto de A a B con corriente I (A) en el punto P (T):
 * B = μ₀I/4π · (|a| + |b|)/(|a||b|(|a||b| + a·b)) · (a × b), con a = A − P, b = B − P. Sobre la recta del tramo
 * (a × b = 0) devuelve 0; el punto nunca está dentro del conductor.
 */
export function segmentField(A: V3, B: V3, I: number, P: V3): V3 {
  const a = sub(A, P);
  const b = sub(B, P);
  const na = norm(a);
  const nb = norm(b);
  const den = na * nb * (na * nb + dot(a, b));
  if (!(Math.abs(den) > 1e-30)) return [0, 0, 0];
  return scale(cross(a, b), (K * I * (na + nb)) / den);
}

/** Campo en el centro de N espiras cuadradas de lado a (m) con corriente I (A): 2√2·μ₀NI/(πa) (T). */
export const squareCoilCenter = (N: number, I: number, a: number) => (finite(N, I, a) && a > 0 ? (2 * Math.SQRT2 * MU0 * N * I) / (Math.PI * a) : NaN);

/** Campo en el centro de N espiras circulares de radio R (T): μ₀NI/(2R) (la fórmula que NO vale para el marco cuadrado). */
export const circularCoilCenter = (N: number, I: number, R: number) => (finite(N, I, R) && R > 0 ? (MU0 * N * I) / (2 * R) : NaN);

/** Campo en el eje de una espira cuadrada de lado a a la distancia z del centro (T), N espiras. */
export function squareCoilAxial(N: number, I: number, a: number, z: number): number {
  if (!finite(N, I, a, z) || a <= 0) return NaN;
  const h = a / 2;
  return (4 * MU0 * N * I * h * h) / (Math.PI * (h * h + z * z) * Math.sqrt(2 * h * h + z * z));
}

/** Componente horizontal de un campo que desvía la brújula θ (grados) desde el norte con Bh: B⊥ = Bh·tan θ. */
export const fieldFromDeflection = (bh: number, thetaDeg: number) => (finite(bh, thetaDeg) ? bh * Math.tan((thetaDeg * Math.PI) / 180) : NaN);

/** Resistencia de un alambre de cobre (Ω): ρ(T)·L/A con ρ(T) = ρ₂₀(1 + α(T − 20)). */
export const copperResistance = (lenM: number, areaM2: number, tc: number, rho20 = 1.72e-8, alpha = 0.00393) =>
  finite(lenM, areaM2, tc) && areaM2 > 0 ? (rho20 * (1 + alpha * (tc - 20)) * lenM) / areaM2 : NaN;

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a); diferencia relativa con signo (%). */
export { linearFit, relDiff } from '../f13/equations';
