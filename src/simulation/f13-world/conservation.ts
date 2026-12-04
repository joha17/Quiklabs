/**
 * Balances de F13 (§6, `conservation.ts` propio de la práctica):
 * - Masa: portamasas + discos + aleta se conservan (en el resorte, en el soporte o en la balanza).
 * - Energía mecánica del resorte respecto del equilibrio, ½·m_ef·v² + ½·k·(x − x_eq)², más lo disipado por el aire y
 *   la aleta (∫ b v² dt), igual a la energía entregada al soltar. Lo mismo para el péndulo: ½·m·(Lω)² + m·g·L(1 − cos θ)
 *   más lo disipado en el pivote y el aire. La mano (tirar, detener) es trabajo externo: reinicia el balance.
 */
import type { F13World } from './types';

/** Masa colgada del resorte (kg): portamasas, discos y aleta. */
export function loadMassF13(w: F13World): number {
  const s = w.spring;
  const p = w.params;
  if (!s.hanger) return 0;
  let m = p.hangerKg;
  for (let i = 0; i < s.disks; i++) m += p.diskKg[i] ?? 0.05;
  if (s.vane) m += p.vaneKg;
  return m;
}

/** Masa efectiva del oscilador (kg): carga + un tercio de la masa propia del resorte. */
export const effMassF13 = (w: F13World) => loadMassF13(w) + w.params.springMass / 3;

/** Elongación de equilibrio (m): (m + m_resorte/2)·g/k. */
export const xEqF13 = (w: F13World) => ((loadMassF13(w) + w.params.springMass / 2) * w.params.g) / w.params.k;

/** Energía mecánica del resorte respecto de su equilibrio (J). */
export function springEnergyF13(w: F13World): number {
  const s = w.spring;
  if (!s.hanger || s.fallen) return 0;
  const dx = s.x - xEqF13(w);
  return 0.5 * effMassF13(w) * s.v * s.v + 0.5 * w.params.k * dx * dx;
}

/** Energía mecánica del péndulo (J) con el cero en el punto más bajo. */
export function pendulumEnergyF13(w: F13World): number {
  const p = w.params;
  const pe = w.pendulum;
  const L = pe.L;
  return 0.5 * p.bobKg * L * L * (pe.omega * pe.omega + pe.phiDot * pe.phiDot) + p.bobKg * p.g * L * (1 - Math.cos(pe.theta) * Math.cos(pe.phi));
}

export function totalMassF13(w: F13World): number {
  const p = w.params;
  return p.hangerKg + p.diskKg.slice(0, 4).reduce((s, m) => s + m, 0) + p.vaneKg;
}

export function conservedTotalsF13(w: F13World): Record<string, number> {
  return { massKg: totalMassF13(w) };
}
