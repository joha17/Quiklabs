/**
 * Incertidumbre de F20 (§3): tipo B de cada instrumento digital (± (% de la lectura + dígitos), tomada como
 * rectangular) y propagación de primer orden para R = V/I, R_eq en serie y en paralelo y P = V·I.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u tipo B de un instrumento digital con exactitud ±(pct % de la lectura + d dígitos de resolución `res`). */
export const uDigital = (x: number, pct: number, digits: number, res: number) =>
  finite(x, pct, digits, res) ? (Math.abs(x) * pct / 100 + digits * res) / Math.sqrt(3) : NaN;

/** u de una suma o resta (cuadratura). */
export const uSum = (...u: number[]) => (finite(...u) ? Math.hypot(...u) : NaN);

/** u de un cociente o producto: |y|·√Σ(uᵢ/xᵢ)². */
export const uRel = (y: number, ...pairs: Array<[number, number]>) =>
  finite(y) && pairs.every(([x, u]) => finite(x, u) && x !== 0) ? Math.abs(y) * Math.hypot(...pairs.map(([x, u]) => u / x)) : NaN;

/** u(R_eq) de un paralelo de dos ramas: ∂R/∂Rᵢ = (R_eq/Rᵢ)². */
export const uParallel2 = (r1: number, u1: number, r2: number, u2: number) => {
  if (!finite(r1, u1, r2, u2) || r1 <= 0 || r2 <= 0) return NaN;
  const req = (r1 * r2) / (r1 + r2);
  return Math.hypot((req / r1) ** 2 * u1, (req / r2) ** 2 * u2);
};
