/**
 * Restauración segura de un intento de F20 (§16, `sanitizeOnResume`): la salida de la fuente queda apagada (sin
 * disparo pendiente), las piezas a temperatura ambiente, el fusible sin calor acumulado y los instrumentos vuelven a
 * estabilizarse. El tiempo no avanzó con la app cerrada. Función pura compartida por la aplicación y la repetición.
 */
import type { F20World } from '../../simulation/f20-world/types';
import { refresh } from '../../simulation/f20-world/world';

export function sanitizeOnResumeF20(w: F20World): void {
  const s = w.supply;
  s.on = false;
  s.cc = false;
  s.shortS = 0;
  for (const p of Object.values(w.parts)) {
    p.tempC = w.params.ambientC;
    p.filament = 0;
  }
  w.meter.fuseHeat = 0;
  w.meter.settleUntil = Math.round((w.timeS + w.params.meter.settleS) * 1e6) / 1e6;
  for (const se of Object.values(w.sensors)) {
    se.settleUntil = Math.round((w.timeS + w.params.sensor.settleS) * 1e6) / 1e6;
    se.sampleCfg = -1;
  }
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = o.kind === 'board' ? 'bench' : 'tray';
  refresh(w);
}
