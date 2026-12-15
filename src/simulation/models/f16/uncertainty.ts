/**
 * Incertidumbre de F16 (§3): tipo B de cada instrumento y propagación de primer orden (derivadas numéricas centradas)
 * para Q = m c ΔT, c por mezclas, C_cal = m c y q̇ = −k A ΔT/Δx.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/**
 * Propagación de primer orden: u(f) = √Σ (∂f/∂xᵢ · uᵢ)² con derivadas centradas. Variables con u = 0 no aportan.
 */
export function propagate(f: (x: number[]) => number, x: number[], u: number[]): number {
  if (!finite(...x, ...u)) return NaN;
  const f0 = f(x);
  if (!Number.isFinite(f0)) return NaN;
  let s = 0;
  for (let i = 0; i < x.length; i++) {
    if (!u[i]) continue;
    const h = Math.max(Math.abs(x[i]) * 1e-6, 1e-9);
    const a = x.slice();
    const b = x.slice();
    a[i] += h;
    b[i] -= h;
    const d = (f(a) - f(b)) / (2 * h);
    if (!Number.isFinite(d)) return NaN;
    s += (d * u[i]) ** 2;
  }
  return Math.sqrt(s);
}
