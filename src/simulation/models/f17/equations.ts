/**
 * Ecuaciones de F17 (§3), todas en SI:
 * - Ley de Coulomb: F = ke·q₁q₂/r² sobre la recta que une las cargas (positiva = repulsión).
 * - Campo de cargas puntuales: E⃗ = Σ ke·qᵢ (r⃗ − r⃗ᵢ)/|r⃗ − r⃗ᵢ|³; fuerza sobre una carga de prueba F⃗ = q·E⃗.
 * - Potencial: V = Σ ke·qᵢ/rᵢ respecto del infinito; E⃗ = −∇V.
 * - Esferas conductoras (modo realista): cada carga induce un dipolo p = 4πε₀R³E en la otra esfera; la fuerza entre
 *   las dos queda F = ke[q₁q₂/r² − 2R³(q₁² + q₂²)/r⁵] (primer orden en R/r: la inducción siempre atrae).
 * - Pantalla conectada a tierra a la distancia d de una carga: la imagen −q a 2d la atrae con ke·q²/(2d)².
 */
import { linearFit, relDiff } from '../f13/equations';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Constante de Coulomb (N·m²/C²): 1/(4πε₀) con la definición SI vigente. */
export const KE = 8.9875517923e9;

/** Fuerza de Coulomb (N) entre dos cargas puntuales (C) a r metros: positiva si se repelen. */
export const coulombForce = (q1: number, q2: number, r: number, ke = KE) => (finite(q1, q2, r) && r > 0 ? (ke * q1 * q2) / (r * r) : NaN);

/** Fuerza entre dos esferas conductoras de radio R (m) con la corrección de inducción de primer orden (N, + repulsión). */
export const sphereForce = (q1: number, q2: number, r: number, R: number, ke = KE) =>
  finite(q1, q2, r, R) && r > 2 * R ? ke * ((q1 * q2) / (r * r) - (2 * R ** 3 * (q1 * q1 + q2 * q2)) / r ** 5) : NaN;

/** Atracción de una carga por su imagen en un plano conectado a tierra a d metros (N, siempre hacia el plano). */
export const imageForce = (q: number, d: number, ke = KE) => (finite(q, d) && d > 0 ? (ke * q * q) / (4 * d * d) : NaN);

/** Campo (N/C) de cargas puntuales en el plano: [Ex, Ey] en (x, y) m. */
export function fieldAt(charges: Array<{ q: number; x: number; y: number }>, x: number, y: number, ke = KE): [number, number] {
  let ex = 0;
  let ey = 0;
  for (const c of charges) {
    const dx = x - c.x;
    const dy = y - c.y;
    const d2 = dx * dx + dy * dy;
    if (d2 <= 0) return [NaN, NaN];
    const k = (ke * c.q) / (d2 * Math.sqrt(d2));
    ex += k * dx;
    ey += k * dy;
  }
  return [ex, ey];
}

/** Potencial (V) de cargas puntuales en (x, y) m respecto del infinito. */
export function potentialAt(charges: Array<{ q: number; x: number; y: number }>, x: number, y: number, ke = KE): number {
  let v = 0;
  for (const c of charges) {
    const d = Math.hypot(x - c.x, y - c.y);
    if (d <= 0) return NaN;
    v += (ke * c.q) / d;
  }
  return v;
}

/** Magnitud de un vector de dos componentes. */
export const magnitude = (x: number, y: number) => (finite(x, y) ? Math.hypot(x, y) : NaN);

/** ke a partir de la pendiente de |F| contra 1/r² (N·m²) y el producto de las cargas (C²). */
export const keFromSlope = (slope: number, q1: number, q2: number) => (finite(slope, q1, q2) && q1 * q2 !== 0 ? slope / Math.abs(q1 * q2) : NaN);

/** Campo uniforme entre dos electrodos paralelos (V/m): E = ΔV/d. */
export const uniformField = (dv: number, d: number) => (finite(dv, d) && d > 0 ? dv / d : NaN);

/** Ajuste por mínimos cuadrados de ln|F| contra ln r: el exponente n de F ∝ r⁻ⁿ (n = −pendiente). */
export function powerExponent(rs: number[], fs: number[]): number {
  const pts = rs.map((r, i) => [r, Math.abs(fs[i])]).filter(([r, f]) => r > 0 && f > 0 && finite(r, f));
  if (pts.length < 2) return NaN;
  const fit = linearFit(pts.map(([r]) => Math.log(r)), pts.map(([, f]) => Math.log(f)));
  return fit ? -fit.b : NaN;
}

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a); diferencia relativa con signo (%). */
export { linearFit, relDiff };
