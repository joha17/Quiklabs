/**
 * Ecuaciones de F13 (§3), todas en SI y con los ángulos en RADIANES:
 * - Resorte ideal: ω = √(k/m_ef), T = 2π√(m_ef/k), m_ef = m + c·m_resorte (c = 1/3 si se calibra).
 * - MAS: x = A cos(ωt + φ), v = −Aω sen(ωt + φ).
 * - Péndulo de ángulo pequeño: T₀ = 2π√(L/g); a gran amplitud se integra θ¨ + (g/L) sen θ = 0, cuyo periodo exacto es
 *   T = 4√(L/g)·K(sen(θ₀/2)) con K la integral elíptica completa de primera especie.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Frecuencia angular del resorte (rad/s). */
export const springOmega = (k: number, m: number) => (finite(k, m) && k > 0 && m > 0 ? Math.sqrt(k / m) : NaN);

/** Periodo del resorte ideal (s). */
export const springPeriod = (k: number, m: number) => (finite(k, m) && k > 0 && m > 0 ? 2 * Math.PI * Math.sqrt(m / k) : NaN);

/** Masa efectiva (kg) con la fracción c de la masa propia del resorte. */
export const effectiveMass = (m: number, ms: number, c = 1 / 3) => (finite(m, ms, c) ? m + c * ms : NaN);

/** k (N/m) a partir de la pendiente de T² frente a m (s²/kg). */
export const kFromSlope = (slope: number) => (finite(slope) && slope > 0 ? (4 * Math.PI * Math.PI) / slope : NaN);

/** Posición y velocidad del MAS. */
export const shmX = (A: number, w: number, phi: number, t: number) => A * Math.cos(w * t + phi);
export const shmV = (A: number, w: number, phi: number, t: number) => -A * w * Math.sin(w * t + phi);

/** Fase (rad, en (−π, π]) de una cresta de x en el instante t: ωt + φ = 0. */
export function phaseFromCrest(w: number, t: number): number {
  if (!finite(w, t)) return NaN;
  let p = -w * t;
  p = ((((p + Math.PI) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI)) - Math.PI;
  return p <= -Math.PI ? p + 2 * Math.PI : p;
}

/** Periodo del péndulo de ángulo pequeño (s). */
export const pendulumT0 = (L: number, g: number) => (finite(L, g) && L > 0 && g > 0 ? 2 * Math.PI * Math.sqrt(L / g) : NaN);

/** Integral elíptica completa de primera especie K(k) por la media aritmético-geométrica. */
export function ellipticK(k: number): number {
  if (!finite(k) || Math.abs(k) >= 1) return NaN;
  let a = 1;
  let b = Math.sqrt(1 - k * k);
  for (let i = 0; i < 30 && Math.abs(a - b) > 1e-15; i++) {
    const an = (a + b) / 2;
    b = Math.sqrt(a * b);
    a = an;
  }
  return Math.PI / (2 * a);
}

/** Periodo exacto del péndulo a amplitud θ₀ (rad). */
export function pendulumPeriod(L: number, g: number, theta0: number): number {
  if (!finite(L, g, theta0) || L <= 0 || g <= 0) return NaN;
  const k = Math.sin(Math.abs(theta0) / 2);
  return 4 * Math.sqrt(L / g) * ellipticK(k);
}

/** Serie de amplitud finita: T ≈ T₀(1 + θ₀²/16 + 11θ₀⁴/3072) (θ₀ en rad). */
export const pendulumSeries = (L: number, g: number, theta0: number) => pendulumT0(L, g) * (1 + (theta0 * theta0) / 16 + (11 * theta0 ** 4) / 3072);

/** g (m/s²) de un periodo de ángulo pequeño. */
export const gFromPendulum = (L: number, T: number) => (finite(L, T) && T > 0 ? (4 * Math.PI * Math.PI * L) / (T * T) : NaN);

/** Grados → radianes (las ecuaciones nunca reciben grados). */
export const rad = (deg: number) => (deg * Math.PI) / 180;

/** Discrepancia relativa (%) de a respecto de b. */
export function relDiff(a: number, b: number): number {
  if (!finite(a, b) || b === 0) return NaN;
  return (100 * (a - b)) / b;
}

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a) (null con menos de 2 puntos; u = 0 con 2). */
export function linearFit(xs: number[], ys: number[]): { a: number; b: number; ub: number; ua: number } | null {
  const pts: Array<[number, number]> = [];
  for (let i = 0; i < Math.min(xs.length, ys.length); i++) if (finite(xs[i], ys[i])) pts.push([xs[i], ys[i]]);
  const n = pts.length;
  if (n < 2) return null;
  const xm = pts.reduce((s, p) => s + p[0], 0) / n;
  const ym = pts.reduce((s, p) => s + p[1], 0) / n;
  let sxx = 0;
  let sxy = 0;
  for (const [x, y] of pts) {
    sxx += (x - xm) ** 2;
    sxy += (x - xm) * (y - ym);
  }
  if (sxx <= 0) return null;
  const b = sxy / sxx;
  const a = ym - b * xm;
  const ss = pts.reduce((s, [x, y]) => s + (y - a - b * x) ** 2, 0);
  const s2 = n > 2 ? ss / (n - 2) : 0;
  return { a, b, ub: Math.sqrt(s2 / sxx), ua: Math.sqrt(s2 * (1 / n + (xm * xm) / sxx)) };
}
