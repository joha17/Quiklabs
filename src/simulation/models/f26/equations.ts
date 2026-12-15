/**
 * Ecuaciones de F26 (§3), todas en SI:
 * - LC ideal: L q̈ + q/C = 0; ω₀ = 1/√(LC); f₀ = 1/(2π√(LC)); T₀ = 2π√(LC).
 * - Energía: U = q²/(2C) + ½ L i² = ½ C v² + ½ L i² (constante solo si R = 0).
 * - Con pérdidas: L q̈ + R q̇ + q/C = 0; α = R/(2L), ω_d = √(ω₀² − α²); la envolvente decae como e^{−αt} y la energía
 *   como e^{−2αt}; el decremento logarítmico por período es δ = α·T_d, de modo que R = 2Lδ/T_d.
 * - Factor de calidad Q = ω₀L/R = (1/R)√(L/C); amortiguamiento crítico R_c = 2√(L/C).
 *
 * El circuito es lineal: el estado x = (v, i) obedece x' = A x + b con A y b constantes entre dos acciones. La solución
 * EXACTA es x(t) = x∞ + e^{At}(x₀ − x∞) con x∞ = −A⁻¹b; la exponencial de una matriz 2 × 2 tiene forma cerrada
 * (oscilatoria, crítica o sobreamortiguada). No hay integrador que pueda divergir con un paso de 50 ms y ciclos de 20 ms.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Frecuencia angular natural (rad/s). */
export const omega0 = (L: number, C: number) => (finite(L, C) && L > 0 && C > 0 ? 1 / Math.sqrt(L * C) : NaN);

/** Frecuencia natural (Hz). */
export const f0LC = (L: number, C: number) => (finite(L, C) && L > 0 && C > 0 ? 1 / (2 * Math.PI * Math.sqrt(L * C)) : NaN);

/** Período natural (s). */
export const periodLC = (L: number, C: number) => (finite(L, C) && L > 0 && C > 0 ? 2 * Math.PI * Math.sqrt(L * C) : NaN);

/** Período amortiguado (s), NaN si no oscila. */
export function dampedPeriod(L: number, C: number, R: number): number {
  if (!finite(L, C, R) || L <= 0 || C <= 0 || R < 0) return NaN;
  const w0 = 1 / Math.sqrt(L * C);
  const a = R / (2 * L);
  return a < w0 ? (2 * Math.PI) / Math.sqrt(w0 * w0 - a * a) : NaN;
}

/** Energía del capacitor ½Cv² (J). */
export const energyC = (C: number, v: number) => (finite(C, v) && C >= 0 ? 0.5 * C * v * v : NaN);

/** Energía de la bobina ½Li² (J). */
export const energyL = (L: number, i: number) => (finite(L, i) && L >= 0 ? 0.5 * L * i * i : NaN);

/** Corriente máxima de un LC ideal cargado a V₀: I = V₀√(C/L) (A). */
export const iMaxLC = (V0: number, L: number, C: number) => (finite(V0, L, C) && L > 0 && C >= 0 ? V0 * Math.sqrt(C / L) : NaN);

/** Factor de calidad (adimensional). */
export const qFactor = (L: number, C: number, R: number) => (finite(L, C, R) && L > 0 && C > 0 && R > 0 ? Math.sqrt(L / C) / R : Infinity);

/** Resistencia crítica 2√(L/C) (Ω). */
export const rCritical = (L: number, C: number) => (finite(L, C) && L > 0 && C > 0 ? 2 * Math.sqrt(L / C) : NaN);

/** Decremento logarítmico entre dos picos separados n períodos: δ = ln(V₁/V_{1+n})/n. */
export const logDecrement = (v1: number, vn: number, n = 1) => (finite(v1, vn, n) && v1 > 0 && vn > 0 && n > 0 ? Math.log(v1 / vn) / n : NaN);

/** Resistencia efectiva del lazo desde el decremento: R = 2Lδ/T (Ω). */
export const rFromDecrement = (L: number, delta: number, T: number) => (finite(L, delta, T) && L > 0 && T > 0 ? (2 * L * delta) / T : NaN);

// ─────────────────────────── Solución exacta del sistema lineal 2 × 2 ───────────────────────────

/** Matriz 2 × 2 por filas [a, b; c, d]. */
export type M2 = [number, number, number, number];
export type V2 = [number, number];

/** e^{At} en forma cerrada: A = sI + N con s = tr/2; según el discriminante, cos/sen, cosh/senh o lineal. */
export function expm2(A: M2, t: number): M2 {
  const [a, b, c, d] = A;
  const s = (a + d) / 2;
  const det = a * d - b * c;
  const disc = s * s - det;
  // e^{At} = e^{st}[c0·I + c1·(A − sI)]; k0 = e^{st}c0 y k1 = e^{st}c1.
  let k0: number;
  let k1: number;
  if (disc < -1e-12 * Math.max(1, s * s)) {
    const w = Math.sqrt(-disc);
    const es = Math.exp(s * t);
    k0 = es * Math.cos(w * t);
    k1 = (es * Math.sin(w * t)) / w;
  } else if (disc > 1e-12 * Math.max(1, s * s)) {
    // Sobreamortiguado: e^{st}cosh(mt) y e^{st}senh(mt)/m con las dos exponenciales separadas (sin desbordes en
    // sistemas rígidos, donde m·t es enorme).
    const m = Math.sqrt(disc);
    const e1 = Math.exp((s + m) * t);
    const e2 = Math.exp((s - m) * t);
    k0 = (e1 + e2) / 2;
    k1 = (e1 - e2) / (2 * m);
  } else {
    const es = Math.exp(s * t);
    k0 = es;
    k1 = es * t;
  }
  return [k0 + k1 * (a - s), k1 * b, k1 * c, k0 + k1 * (d - s)];
}

/** x∞ = −A⁻¹ b (A invertible). */
export function equilibrium2(A: M2, b: V2): V2 {
  const [a, bb, c, d] = A;
  const det = a * d - bb * c;
  if (!Number.isFinite(det) || Math.abs(det) < 1e-300) return [0, 0];
  return [-(d * b[0] - bb * b[1]) / det, -(-c * b[0] + a * b[1]) / det];
}

/** Estado a t de x' = A x + b desde x₀ (exacto). */
export function solve2(A: M2, b: V2, x0: V2, t: number): V2 {
  const xe = equilibrium2(A, b);
  const E = expm2(A, t);
  const dx: V2 = [x0[0] - xe[0], x0[1] - xe[1]];
  return [xe[0] + E[0] * dx[0] + E[1] * dx[1], xe[1] + E[2] * dx[0] + E[3] * dx[1]];
}

/** Matriz del lazo RLC serie con conductancia G en paralelo con C: v' = (I_s − Gv − i)/C, i' = (v − Ri)/L. */
export const rlcMatrix = (L: number, C: number, R: number, G: number): M2 => [-G / C, -1 / C, 1 / L, -R / L];

/** Oscilación libre de un LC con pérdidas desde v₀ e i₀ = 0 (sin fuente). */
export function freeRLC(L: number, C: number, R: number, v0: number, t: number): { v: number; i: number } {
  const [v, i] = solve2(rlcMatrix(L, C, R, 0), [0, 0], [v0, 0], t);
  return { v, i };
}

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a); diferencia relativa con signo (%). */
export { linearFit, relDiff } from '../f13/equations';
