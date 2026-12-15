/**
 * Oráculos numéricos de F19 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F19_REFERENCE = {
  /** V = 5,00 V sobre 100 Ω ⇒ I = 0,0500 A, P = 0,250 W. */
  r100at5: { V: 5, R: 100, I: 0.05, P: 0.25 },
  /** V = 2,50 V sobre 100 Ω ⇒ I = 0,0250 A, P = 0,0625 W. */
  r100at2p5: { V: 2.5, R: 100, I: 0.025, P: 0.0625 },
  /** Filamento: R₀ = 3,172 Ω a 20 °C, α = 0,0045 1/K, R = 40 Ω ⇒ T ≈ 2600 °C. */
  lamp: { R0: 3.172, alpha: 0.0045, R: 40, T: 2600 },
} as const;
