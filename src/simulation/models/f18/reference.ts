/**
 * Oráculos numéricos de F18 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F18_REFERENCE = {
  /** C = 10 μF, V = 5 V ⇒ Q = 50 μC y U = ½·10e−6·25 = 125 μJ. */
  capacitor: { C: 10e-6, V: 5, Q: 50e-6, U: 125e-6 },
  /** R = 100 kΩ, C = 10 μF ⇒ τ = 1,00 s; V_C(τ) = 5(1 − 1/e) ≈ 3,161 V. */
  tau: { R: 100e3, C: 10e-6, tau: 1, V: 5, Vtau: 3.1606 },
  /** R = 1000 Ω, C = 0,1 μF ⇒ τ = 100 μs; escalón de 4 V: tras τ, 2,528 V (63,212 %) y en la descarga 1,472 V. */
  rc: { R: 1000, C: 1e-7, tau: 1e-4, f: 1000, T: 1e-3, V: 4, charge: 2.5285, discharge: 1.4715 },
  /** Placas de 10 × 10 cm a 4 mm: C = ε₀A/d = 22,14 pF; con εr = 2,5 llenando el hueco, 55,34 pF. */
  plates: { A: 0.01, d: 0.004, C: 22.135e-12, er: 2.5, Cd: 55.339e-12 },
} as const;
