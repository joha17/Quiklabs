/**
 * Oráculos numéricos de F29 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F29_REFERENCE = {
  /** Aire n₁ = 1,00 → vidrio n₂ = 1,50, θ₁ = 30° ⇒ θ₂ = 19,471221°. */
  refraction: { n1: 1, n2: 1.5, theta1: 30, theta2: 19.471221 },
  /** Vidrio 1,50 → aire 1,00 ⇒ θc = 41,810315°. */
  critical: { n1: 1.5, n2: 1, thetaC: 41.810315 },
  /** Cóncavo f = 0,15 m y do = 0,30 m ⇒ di = 0,30 m, m = −1. */
  mirror: { f: 0.15, dObj: 0.3, dImg: 0.3, m: -1 },
  /** Incidencia normal aire → vidrio 1,50: R = 4 %. */
  fresnelNormal: { n1: 1, n2: 1.5, R: 0.04 },
} as const;
