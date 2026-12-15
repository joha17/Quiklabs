/**
 * Oráculos numéricos de F23 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F23_REFERENCE = {
  /** N = 100, A = 0,010 m², ΔB = +0,20 T en 0,50 s ⇒ ε_media = −0,400 V (normal positiva). */
  uniform: { N: 100, A: 0.01, dB: 0.2, dt: 0.5, emf: -0.4 },
  /** Mismo ΔB en 0,25 s ⇒ −0,800 V. */
  doubleRate: { N: 100, A: 0.01, dB: 0.2, dt: 0.25, emf: -0.8 },
  /** Sin cambio de flujo ⇒ 0 V. */
  static: { N: 100, A: 0.01, dB: 0, dt: 0.5, emf: 0 },
} as const;
