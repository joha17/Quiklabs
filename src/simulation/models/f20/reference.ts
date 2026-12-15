/**
 * Oráculos numéricos de F20 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F20_REFERENCE = {
  /** R1 = 100 Ω, R2 = 200 Ω, V = 5,00 V ⇒ R_eq = 300 Ω, I = 16,667 mA, V1 = 1,667 V, V2 = 3,333 V (±0,01 V). */
  series: { r1: 100, r2: 200, v: 5, req: 300, i: 0.016667, v1: 1.667, v2: 3.333, tolV: 0.01 },
  /** 100 Ω ∥ 200 Ω ⇒ R_eq = 66,667 Ω; I_total = 75,0 mA, I1 = 50,0 mA, I2 = 25,0 mA (±0,2 %). */
  parallel: { r1: 100, r2: 200, v: 5, req: 66.667, i: 0.075, i1: 0.05, i2: 0.025, tolRel: 0.002 },
  /** Red de ocho resistores con 10 V: R234 ≈ 545,4545 Ω, R78 = 3000 Ω, R678 ≈ 297,2973 Ω, R_eq ≈ 1042,7518 Ω, I ≈ 9,59001 mA. */
  mixed: {
    r: { r1: 100, r2: 1000, r3: 2000, r4: 3000, r5: 100, r6: 330, r7: 2000, r8: 1000 },
    v: 10, r234: 545.4545, r78: 3000, r678: 297.2973, req: 1042.7518, i: 0.00959001,
  },
} as const;
