/**
 * Oráculos numéricos de F26 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F26_REFERENCE = {
  /** L = 0,10 H y C = 100 µF ⇒ f₀ = 1/(2π√(10⁻⁵)) = 50,329212 Hz; T = 19,869 ms (la especificación escribe 19,883 ms). */
  frequency: { L: 0.1, C: 100e-6, f0: 50.329212, T: 0.0198692 },
  /** C = 100 µF y V₀ = 5 V ⇒ U₀ = ½·10⁻⁴·25 = 1,25 mJ. */
  energy: { C: 100e-6, V0: 5, U0: 0.00125 },
  /** A T/4 de un LC ideal: v_C = 0 y toda la energía en la bobina: ½Li² = 1,25 mJ con i = V₀√(C/L) = 0,158114 A. */
  quarter: { L: 0.1, C: 100e-6, V0: 5, i: 0.158114, UL: 0.00125 },
} as const;
