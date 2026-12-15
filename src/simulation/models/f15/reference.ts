/**
 * Oráculos numéricos de F15 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F15_REFERENCE = {
  /** T = 20 N, μ = 0,005 kg/m ⇒ v = 63,246 m/s; L = 2,00 m ⇒ f₁ = 15,811 Hz, f₃ = 47,434 Hz. */
  string: { T: 20, mu: 0.005, v: 63.246, L: 2, f1: 15.811, f3: 47.434 },
  /** c(20 °C) = 331,3 + 0,606·20 = 343,42 m/s; λ(440 Hz) = 0,7805 m. */
  sound: { tc: 20, c: 343.42, f: 440, lambda: 0.7805 },
  /** 440 y 444 Hz ⇒ f_p = 4 Hz, envolvente cada 0,25 s. */
  beats: { f1: 440, f2: 444, fb: 4, Tb: 0.25 },
  /** Tubo abierto–abierto de 1,50 m a 20 °C ⇒ f₁ = 114,47 Hz. */
  tube: { L: 1.5, f1: 114.47 },
} as const;
