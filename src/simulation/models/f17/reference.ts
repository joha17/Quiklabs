/**
 * Oráculos numéricos de F17 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F17_REFERENCE = {
  /** q₁ = +10 nC, q₂ = −20 nC, r = 0,10 m ⇒ |F| = 8,98755·10⁹ · 2·10⁻¹⁶ / 0,01 = 1,7975·10⁻⁴ N, atractiva (< 0,5 %). */
  coulomb: { q1: 10e-9, q2: -20e-9, r: 0.1, F: 1.7975e-4, tol: 0.005 },
  /** Mismas cargas a r = 0,20 m ⇒ |F| = 4,494·10⁻⁵ N (cuarta parte, < 0,5 %). */
  scaling: { r: 0.2, F: 4.494e-5, tol: 0.005 },
} as const;
