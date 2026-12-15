/**
 * Oráculos numéricos de F21 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F21_REFERENCE = {
  /** B_T = (35, 0, 0) µT y B_imán = (0, 80, 0) µT ⇒ |B| = 87,321 µT a 23,629° de +y hacia +x. */
  perpendicular: { bt: [35, 0, 0] as const, bm: [0, 80, 0] as const, mag: 87.321, angleFromY: 23.629 },
  /** Dipolo lejano: al duplicar r sobre el eje, B cae a 1/8. */
  dipole: { ratio: 8 },
  /** Bobina cuadrada: μ₀ = 4π·10⁻⁷, N = 10, I = 1,0 A, a = 0,20 m ⇒ B_centro ≈ 56,569 µT; N = 20 ⇒ el doble. */
  coil: { N: 10, I: 1, a: 0.2, bUT: 56.569 },
} as const;
