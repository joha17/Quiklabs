/**
 * Ecuaciones de F24 (§3), todas en SI:
 * - Flujo de una espira de N vueltas y área A en campo uniforme B que gira rígida: Φ(t) = N·B·A·cos(ωt + φ).
 * - Fem: ε(t) = N·B·A·ω·sin(ωt + φ); ε_pico = N·B·A·ω; para una sinusoide V_rms = V_pico/√2.
 * - Circuito: i = ε/(R_bobina + R_escobillas + R_carga); tensión en bornes v = i·R_carga (abierto: v = ε).
 * - Par electromagnético sobre el rotor: τ_em = N·B·A·i·sin(ωt + φ), con τ_em·ω = ε·i (la potencia eléctrica sale de
 *   la mecánica); en régimen y carga resistiva ⟨τ_em⟩ = (N·B·A)²·ω / (2·R_total).
 * - Balance: P_mecánica = τ_eje·ω = P_útil + P_cu + P_fricción + dU/dt; eficiencia η = P_útil/P_mecánica.
 * - Unidades de velocidad: ω (rad/s) = 2π·rpm/60 = 2π·f; frecuencia de la fem de un rotor de 2 polos = rev/s del rotor.
 */
const finite = (...v: number[]) => v.every((x) => Number.isFinite(x));

/** Flujo concatenado (Wb). */
export const fluxLinkage = (N: number, B: number, A: number, phase: number) => (finite(N, B, A, phase) ? N * B * A * Math.cos(phase) : NaN);

/** Fem instantánea (V) con la fase del rotor y su velocidad angular. */
export const emfAt = (N: number, B: number, A: number, omega: number, phase: number) => (finite(N, B, A, omega, phase) ? N * B * A * omega * Math.sin(phase) : NaN);

/** Fem pico (V). */
export const emfPeak = (N: number, B: number, A: number, omega: number) => (finite(N, B, A, omega) ? Math.abs(N * B * A * omega) : NaN);

/** Valor eficaz de una sinusoide (V). */
export const rmsOfPeak = (vp: number) => (finite(vp) ? vp / Math.SQRT2 : NaN);

/** Velocidad angular (rad/s) desde rpm y desde una frecuencia (Hz). */
export const omegaFromRpm = (rpm: number) => (finite(rpm) ? (2 * Math.PI * rpm) / 60 : NaN);
export const omegaFromHz = (f: number) => (finite(f) ? 2 * Math.PI * f : NaN);

/** Tensión en bornes de una carga R con la fem y la resistencia interna (V). */
export const terminalVoltage = (emf: number, rInt: number, rLoad: number) => (finite(emf, rInt, rLoad) && rInt + rLoad > 0 ? (emf * rLoad) / (rInt + rLoad) : NaN);

/** Par electromagnético medio en régimen sinusoidal con carga resistiva (N·m). */
export const meanEmTorque = (k: number, omega: number, rTotal: number) => (finite(k, omega, rTotal) && rTotal > 0 ? (k * k * omega) / (2 * rTotal) : NaN);

/** Potencia disipada por una corriente eficaz en una resistencia (W). */
export const jouleW = (iRms: number, r: number) => (finite(iRms, r) ? iRms * iRms * r : NaN);

/** Eficiencia (adimensional). */
export const efficiency = (pOut: number, pIn: number) => (finite(pOut, pIn) && pIn > 0 ? pOut / pIn : NaN);

/** Recta de mínimos cuadrados y = a + b x con u(b) y u(a); diferencia relativa con signo (%). */
export { linearFit, relDiff } from '../f13/equations';
