/**
 * Ecuaciones de F14 (§3), todas en SI:
 * - Oscilador: m x¨ + b x˙ + k x = F₀ cos(ω_d t); energía E = ½ m v² + ½ k x².
 * - Libre subamortiguado: A(t) = A₀ e^(−b t / 2m), ω_a = √(k/m − (b/2m)²); la energía decae como e^(−b t / m).
 * - Potencia disipada P_b = b v² ≥ 0 y balance dE/dt = F_ext v − b v².
 * - Forzado estacionario (lineal): X = F₀ / √((k − m ω²)² + (b ω)²), desfase δ = atan2(b ω, k − m ω²) ∈ [0, π]
 *   (la posición atrasa δ respecto de la fuerza) y potencia media ⟨P⟩ = ½ F₀ X ω sen δ = ½ b ω² X².
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Frecuencia angular natural (rad/s). */
export const omega0 = (k: number, m: number) => (finite(k, m) && k > 0 && m > 0 ? Math.sqrt(k / m) : NaN);

/** Coeficiente de amortiguamiento crítico b_c = 2√(k m) (kg/s). */
export const bCritical = (k: number, m: number) => (finite(k, m) && k > 0 && m > 0 ? 2 * Math.sqrt(k * m) : NaN);

/** Razón de amortiguamiento adimensional ζ = b / (2√(k m)). */
export const zetaOf = (b: number, k: number, m: number) => (finite(b) ? b / bCritical(k, m) : NaN);

/** Frecuencia angular amortiguada (rad/s); NaN si el sistema no oscila (ζ ≥ 1). */
export function omegaDamped(k: number, m: number, b: number): number {
  if (!finite(k, m, b) || k <= 0 || m <= 0) return NaN;
  const g = b / (2 * m);
  const s = k / m - g * g;
  return s > 0 ? Math.sqrt(s) : NaN;
}

/** Envolvente A(t) = A₀ e^(−b t / 2m) (m). */
export const envelope = (A0: number, b: number, m: number, t: number) => (finite(A0, b, m, t) && m > 0 ? A0 * Math.exp((-b * t) / (2 * m)) : NaN);

/** Cociente de energía E(t)/E₀ ≈ e^(−b t / m) (promedio por ciclo, subamortiguado débil). */
export const energyRatio = (b: number, m: number, t: number) => (finite(b, m, t) && m > 0 ? Math.exp((-b * t) / m) : NaN);

/** b a partir de dos crestas separadas Δt: b = (2m/Δt)·ln(A₁/A₂). */
export function bFromDecay(m: number, A1: number, A2: number, dt: number): number {
  if (!finite(m, A1, A2, dt) || dt <= 0 || A1 <= 0 || A2 <= 0) return NaN;
  return ((2 * m) / dt) * Math.log(A1 / A2);
}

/** Amplitud estacionaria del forzado (m). */
export function steadyAmplitude(F0: number, k: number, m: number, b: number, w: number): number {
  if (!finite(F0, k, m, b, w)) return NaN;
  const d = Math.hypot(k - m * w * w, b * w);
  return d > 0 ? Math.abs(F0) / d : NaN;
}

/** Desfase de la posición respecto de la fuerza (rad, 0…π). */
export const phaseLag = (k: number, m: number, b: number, w: number) => (finite(k, m, b, w) ? Math.atan2(b * w, k - m * w * w) : NaN);

/** Frecuencia angular del pico de amplitud: √(ω₀² − b²/(2m²)); NaN si no hay pico (b ≥ √2·√(km)). */
export function omegaPeak(k: number, m: number, b: number): number {
  if (!finite(k, m, b) || k <= 0 || m <= 0) return NaN;
  const s = k / m - (b * b) / (2 * m * m);
  return s > 0 ? Math.sqrt(s) : NaN;
}

/** Potencia media entregada por la fuerza en régimen estacionario: ½ F₀ X ω sen δ (W). */
export const meanPower = (F0: number, X: number, w: number, delta: number) => (finite(F0, X, w, delta) ? 0.5 * F0 * X * w * Math.sin(delta) : NaN);

/** Factor de calidad Q = m ω₀ / b. */
export const qualityFactor = (k: number, m: number, b: number) => (finite(k, m, b) && b > 0 ? (m * omega0(k, m)) / b : NaN);

/** Energía mecánica (J). */
export const mechEnergy = (m: number, k: number, x: number, v: number) => (finite(m, k, x, v) ? 0.5 * m * v * v + 0.5 * k * x * x : NaN);

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a). */
export { linearFit, relDiff } from '../f13/equations';
