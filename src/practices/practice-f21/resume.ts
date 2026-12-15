/**
 * Restauración segura de un intento de F21 (§16, `sanitizeOnResume`): la fuente queda apagada y sin corriente (el
 * calor del alambre se conserva: es un estado físico), las agujas quietas en su equilibrio y nada queda en la mano.
 * El tiempo no avanzó con la app cerrada. Función pura compartida por la aplicación y la repetición del intento.
 */
import type { F21World } from '../../simulation/f21-world/types';
import { needleEqF21 } from '../../simulation/f21-world/world';

export function sanitizeOnResumeF21(w: F21World): void {
  w.supply.on = false;
  w.supply.iOut = 0;
  w.supply.changedT = w.timeS;
  w.compass.needle = { angle: Math.round(needleEqF21(w, 'compass').eq * 1e6) / 1e6, omega: 0 };
  w.dip.needle = { angle: Math.round(needleEqF21(w, 'dip').eq * 1e6) / 1e6, omega: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
