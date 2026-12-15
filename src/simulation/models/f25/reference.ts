/**
 * Oráculos numéricos de F25 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F25_REFERENCE = {
  /** L = 0,30 H y R_tot = 6,0 Ω ⇒ τ = 0,050 s. */
  tau: { L: 0.3, R: 6, tau: 0.05 },
  /** V = 12 V, t = τ ⇒ I = 2(1 − e⁻¹) = 1,264241 A. */
  rise: { V: 12, R: 6, tau: 0.05, Itau: 1.264241 },
  /** t → ∞ ⇒ I = 2,0 A y v_L ideal = 0 V; U_L = ½·0,30·2² = 0,60 J. */
  steady: { I: 2, VL: 0, U: 0.6 },
} as const;
