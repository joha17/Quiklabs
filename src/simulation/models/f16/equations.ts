/**
 * Ecuaciones de F16 (§3), todas en SI. Las temperaturas absolutas en °C (o K) y las DIFERENCIAS en K: ΔT vale lo mismo
 * en las dos escalas, una temperatura absoluta no.
 * - Calor sensible: Q = m·c·ΔT.
 * - Balance aislado: Σ mᵢ cᵢ (T_eq − T_i) + C_cal (T_eq − T_cal0) = 0 ⇒ T_eq = Σ Cᵢ Tᵢ / Σ Cᵢ.
 * - Calor específico del metal por mezclas: c_m = (m_a c_a + C_cal)(T_eq − T_a0) / (m_m (T_m0 − T_eq)).
 * - Conducción 1D (Fourier): q̇ = −k A ∂T/∂x; gradiente entre dos termopares (T₂ − T₁)/(x₂ − x₁).
 * - Expansión lineal (opcional): ΔL = α L₀ ΔT.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Calor sensible (J): m en kg, c en J/(kg·K), ΔT en K. */
export const sensibleHeat = (m: number, c: number, dT: number) => (finite(m, c, dT) ? m * c * dT : NaN);

/** Temperatura de equilibrio de varios cuerpos aislados (capacidad C en J/K y temperatura inicial). */
export function equilibriumTemp(bodies: Array<{ C: number; T: number }>): number {
  let sC = 0;
  let sCT = 0;
  for (const b of bodies) {
    if (!finite(b.C, b.T) || b.C < 0) return NaN;
    sC += b.C;
    sCT += b.C * b.T;
  }
  return sC > 0 ? sCT / sC : NaN;
}

/** Calor específico del metal por el método de mezclas (J/(kg·K)). */
export function specificHeatByMixing(mw: number, cw: number, Tw0: number, Ccal: number, Teq: number, mm: number, Tm0: number): number {
  if (!finite(mw, cw, Tw0, Ccal, Teq, mm, Tm0) || mm <= 0 || Tm0 === Teq) return NaN;
  return ((mw * cw + Ccal) * (Teq - Tw0)) / (mm * (Tm0 - Teq));
}

/** Capacidad calorífica del vaso interior (J/K) a partir de su masa (kg) y su material. */
export const cupCapacity = (m: number, c: number) => (finite(m, c) && m >= 0 ? m * c : NaN);

/** Gradiente entre dos puntos de la barra (K/m). */
export const gradient = (T1: number, x1: number, T2: number, x2: number) => (finite(T1, x1, T2, x2) && x2 !== x1 ? (T2 - T1) / (x2 - x1) : NaN);

/** Ley de Fourier: potencia conducida (W) con k en W/(m·K), A en m² y dT/dx en K/m. Positiva en el sentido de +x. */
export const fourierFlux = (k: number, A: number, dTdx: number) => (finite(k, A, dTdx) ? -k * A * dTdx : NaN);

/** Expansión lineal (m). */
export const linearExpansion = (alpha: number, L0: number, dT: number) => (finite(alpha, L0, dT) ? alpha * L0 * dT : NaN);

/** Difusividad térmica (m²/s). */
export const diffusivity = (k: number, rho: number, c: number) => (finite(k, rho, c) && rho > 0 && c > 0 ? k / (rho * c) : NaN);

/** Diferencia relativa con signo (%). */
export { relDiff, linearFit } from '../f13/equations';
