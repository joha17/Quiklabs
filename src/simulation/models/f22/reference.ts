/**
 * Oráculos numéricos de F22 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F22_REFERENCE = {
  /** Balanza: I = 2,00 A, L = 0,030 m, B = 0,20 T ⇒ F = 0,0120 N ⇒ |Δm| = 1,223 g (g = 9,81). */
  balance: { I: 2, L: 0.03, B: 0.2, F: 0.012, dmG: 1.2232 },
  /** Varilla: I = 2,00 A, L = 0,10 m, B = 0,30 T, θ = 90° ⇒ F = 0,060 N; θ = 30° ⇒ 0,030 N. */
  rod: { I: 2, L: 0.1, B: 0.3, F90: 0.06, F30: 0.03 },
  /** Espira: N = 20, A = 0,0100 m², I = 0,50 A, B = 0,20 T, θ = 90° ⇒ τ = 0,020 N·m; μ = 0,10 A·m². */
  loop: { N: 20, A: 0.01, I: 0.5, B: 0.2, tau: 0.02, mu: 0.1 },
} as const;
