/**
 * Oráculos numéricos de F30 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F30_REFERENCE = {
  /** a = 0,10 mm; λ = 550 nm; D = 2,00 m ⇒ primer mínimo y ≈ 11,0 mm (ángulo pequeño). */
  firstMin: { a: 0.1e-3, lambda: 550e-9, D: 2, y: 11.0e-3 },
  /** d = 0,25 mm; λ = 550 nm; D = 2,00 m ⇒ interfranja Δy ≈ 4,4 mm. */
  fringe: { d: 0.25e-3, lambda: 550e-9, D: 2, dy: 4.4e-3 },
  /** Reducir a a la mitad duplica aproximadamente la distancia al primer mínimo (paraxial). */
  trend: { ratio: 2 },
} as const;
