/**
 * Incertidumbre de F19 (§3): tipo A de las repeticiones, tipo B de cada instrumento (resolución y exactitud del
 * multímetro) y propagación de primer orden para R = V/I y P = V·I.
 */
export { mean, sampleStd, typeA, combinedMean, quantize, decimalsOf, uDifference } from '../f101/uncertainty';

const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** u de una lectura digital: resolución rectangular y exactitud relativa `acc` (fracción) rectangular. */
export const uDigital = (x: number, res: number, acc: number) => (finite(x, res, acc) ? Math.hypot(res / Math.sqrt(12), (acc * Math.abs(x)) / Math.sqrt(3)) : NaN);

/** u(R) de R = V/I: R·√((u_V/V)² + (u_I/I)²). */
export const uResistance = (R: number, V: number, uV: number, I: number, uI: number) =>
  finite(R, V, uV, I, uI) && V !== 0 && I !== 0 ? Math.abs(R) * Math.hypot(uV / V, uI / I) : NaN;

/** u(P) de P = V·I: P·√((u_V/V)² + (u_I/I)²). */
export const uPower = (P: number, V: number, uV: number, I: number, uI: number) =>
  finite(P, V, uV, I, uI) && V !== 0 && I !== 0 ? Math.abs(P) * Math.hypot(uV / V, uI / I) : NaN;
