/**
 * Oráculos numéricos de F14 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F14_REFERENCE = {
  /** m = 0,20 kg, b = 0,12 kg/s, A₀ = 0,05 m ⇒ A(5 s) = 0,05·e^(−0,12·5/0,40) = 0,011157 m (< 1 %). */
  envelope: { m: 0.2, b: 0.12, A0: 0.05, t: 5, A: 0.011157, tolRel: 0.01 },
  /** E(5 s)/E₀ ≈ e^(−b t / m) = e^(−3) = 0,0498 (< 2 % promediado por ciclo). */
  energy: { m: 0.2, b: 0.12, t: 5, ratio: 0.0498, tolRel: 0.02 },
  /** Oscilador de la estación: k = 20 N/m, m = 0,20 kg ⇒ ω₀ = 10 rad/s, f₀ = 1,5915 Hz, b_c = 4 kg/s. */
  natural: { k: 20, m: 0.2, w0: 10, f0: 1.59155, bc: 4 },
} as const;
