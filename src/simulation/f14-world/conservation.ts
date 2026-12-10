/**
 * Balances de F14 (§6, `conservation.ts` propio de la práctica):
 * - Masa: el carro (con el acelerómetro) no cambia.
 * - Energía: E = ½ m v² + ½ k x² cambia por el trabajo de la excéntrica (∫ k x_d v dt), el calor del émbolo y del aire
 *   (∫ b v² dt) y lo que se pierde en los golpes contra los topes. E − E₀ − W_motor + Q_émbolo + Q_aire + Q_golpes = 0
 *   desde la última suelta; la mano (tirar, detener) es trabajo externo y reinicia el balance.
 */
import type { F14World } from './types';

/** Coeficiente verdadero del amortiguador acoplado (kg/s): dial × escala, una cuarta parte si la articulación está invertida. */
export function damperBF14(w: F14World): number {
  const d = w.damper;
  if (!d.attached) return 0;
  return d.dial * d.scale * (d.inverted ? 0.25 : 1);
}

/** b total (kg/s): aire y guía más el émbolo. */
export const totalBF14 = (w: F14World) => w.params.bAir + damperBF14(w);

/** Energía mecánica del oscilador (J). */
export function mechEnergyF14(w: F14World): number {
  const g = w.glider;
  if (!g.onRail || !w.springAttached) return 0.5 * w.params.m * g.v * g.v;
  return 0.5 * w.params.m * g.v * g.v + 0.5 * w.params.k * g.x * g.x;
}

/** Desbalance del libro de energía (J): debería quedar en cero salvo el error de integración. */
export function energyResidualF14(w: F14World): number {
  const e = w.energy;
  return mechEnergyF14(w) - e.e0 - e.motorWork + e.damperHeat + e.airHeat + e.impactLoss;
}

export const totalMassF14 = (w: F14World) => w.params.m;

export function conservedTotalsF14(w: F14World): Record<string, number> {
  return { massKg: totalMassF14(w) };
}
