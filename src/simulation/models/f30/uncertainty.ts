/**
 * Incertidumbre de F30 (§3): tipo B de cada instrumento y propagación de primer orden para a = mλ/sen θ,
 * d = nλ/sen θ, Δy = (y₊ − y₋)/2n y la pendiente de Δy frente a D.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/**
 * u de un ancho o separación obtenido de X = kλ/sen θ con sen θ ≈ y/D: X·√((u_y/y)² + (u_D/D)² + (u_λ/λ)²).
 * Todas las magnitudes en unidades coherentes entre sí (y y u_y iguales; D y u_D iguales).
 */
export const uFromPattern = (X: number, y: number, uy: number, D: number, uD: number, lambda: number, ul: number) =>
  finite(X, y, uy, D, uD, lambda, ul) && y !== 0 && D > 0 && lambda > 0 ? Math.abs(X) * Math.hypot(uy / y, uD / D, ul / lambda) : NaN;

/** u de una semidistancia (y₊ − y₋)/2 con u de cada posición: u/√2. */
export const uHalf = (u: number) => (finite(u) ? u / Math.SQRT2 : NaN);

/** u de una posición leída en un barrido de paso h con la resolución r de la platina: √(h²/12 + r²/12). */
export const uFeature = (step: number, res: number) => (finite(step, res) ? Math.sqrt((step * step) / 12 + (res * res) / 12) : NaN);
