/**
 * Restauración segura de un intento de F17 (§16, `sanitizeOnResume`): la fuente queda apagada, la punta levantada, la
 * pesa patrón fuera del gancho y el voladizo del sensor en su equilibrio con la ventana de muestras vacía. Las cargas se
 * conservan (el tiempo no avanzó con la app cerrada). Función pura compartida por la aplicación y la repetición.
 */
import type { F17World } from '../../simulation/f17-world/types';
import { coulombTrueF17 } from '../../simulation/f17-world/world';

export function sanitizeOnResumeF17(w: F17World): void {
  if (w.supply.on) {
    w.supply.on = false;
    w.paper.version++;
  }
  w.tip.pressed = false;
  w.coulomb.calIn = false;
  w.coulomb.movedT = w.timeS - 10;
  w.paper.changedT = w.timeS - 10;
  const f = w.force;
  f.u = coulombTrueF17(w);
  f.du = 0;
  f.samples = [];
  f.nextSampleT = w.timeS;
  w.probeSensor.settleUntil = w.timeS + w.params.probe.settleS;
  w.electrometer.settleUntil = w.timeS + w.params.electrometer.settleS;
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
