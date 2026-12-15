/**
 * Oráculos numéricos de F16 (§8). Son casos de PRUEBA UNITARIA, no las respuestas con que se califica al estudiante.
 */
export const F16_REFERENCE = {
  /** m = 0,20 kg de agua, ΔT = 10 K ⇒ Q = 0,20·4186·10 = 8372 J (±1 J). */
  sensible: { m: 0.2, c: 4186, dT: 10, Q: 8372 },
  /** 0,10 kg de aluminio a 80 °C y 0,20 kg de agua a 20 °C, calorímetro ideal ⇒ T_eq = 25,824 °C (±0,10 °C). */
  equilibrium: { mAl: 0.1, cAl: 900, TAl: 80, mW: 0.2, cW: 4186, TW: 20, Teq: 25.824 },
} as const;
