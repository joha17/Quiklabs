/**
 * Restauración segura de un intento de F28 (§16, `sanitizeOnResume`): las lámparas quedan apagadas (frías), el obturador
 * del simulador cerrado, la fuente del riel apagada y nada queda en la mano. El tiempo no avanzó con la app cerrada.
 * Función pura compartida por la aplicación y la repetición del intento.
 */
import type { F28World } from '../../simulation/f28-world/types';

export function sanitizeOnResumeF28(w: F28World): void {
  w.hg.on = false;
  w.hg.warm = 0;
  w.solar.lampOn = false;
  w.solar.shutter = false;
  w.rail.supplyOn = false;
  w.rail.filamentK = 300;
  w.rail.panelOut = 0;
  w.rail.changedT = w.timeS;
  w.spectro.settleUntil = w.timeS;
  w.budget = { incident: 0, transmitted: 0, lost: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
