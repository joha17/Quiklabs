/**
 * Oráculos numéricos de F24 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F24_REFERENCE = {
  /** N = 100, B = 0,10 T, A = 0,002 m², f = 5 Hz ⇒ ε_pico = N·B·A·2πf = 0,628319 V. */
  peak: { N: 100, B: 0.1, A: 0.002, f: 5, vPeak: 0.628319 },
  /** La misma onda sinusoidal ⇒ V_rms = 0,444288 V. */
  rms: { vRms: 0.444288 },
  /** Si se duplica ω sin cambiar N, B ni A, se duplica V_pico. */
  double: { f: 10, vPeak: 1.256637 },
} as const;
