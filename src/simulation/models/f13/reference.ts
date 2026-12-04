/**
 * Oráculos numéricos de F13 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F13_REFERENCE = {
  /** m = 0,10 kg, k = 40 N/m ⇒ T = 2π√(0,10/40) = 0,31416 s (±0,003 s, ideal). */
  spring: { m: 0.1, k: 40, T: 0.31416, tol: 0.003 },
  /** L = 1,00 m, g = 9,81 m/s² ⇒ T = 2π√(1/9,81) = 2,006 s (±0,02 s a 5°). */
  pendulum: { L: 1, g: 9.81, T: 2.006, tol: 0.02, ampDeg: 5 },
  /** Gran amplitud (no lineal): T(60°)/T₀ = 2K(sen 30°)/π = 1,07318; T(90°)/T₀ = 1,18034. */
  large: { ratio60: 1.07318, ratio90: 1.18034, tolRel: 2e-4 },
} as const;
