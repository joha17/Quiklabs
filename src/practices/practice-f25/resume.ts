/**
 * Restauración segura de un intento de F25 (§16, `sanitizeOnResume`): la fuente queda apagada y el osciloscopio
 * desarmado; el registro en curso se cierra; lo que estaba en la mano vuelve a la mesada. La corriente de la bobina se
 * conserva y se extingue por la fuente apagada (que sigue conectada con su resistencia interna) o por el diodo: la
 * energía física no desaparece por cerrar la app. El libro de energía empieza de nuevo desde el estado restaurado. El
 * tiempo no avanzó con la app cerrada. Función pura compartida por la aplicación y la repetición del intento.
 */
import type { F25World } from '../../simulation/f25-world/types';
import { magneticEnergyF25 } from '../../simulation/f25-world/conservation';

export function sanitizeOnResumeF25(w: F25World): void {
  w.supply.on = false;
  w.supply.limited = false;
  w.scope.armed = false;
  if (w.recording !== null) {
    const run = w.runs[w.recording];
    if (run) {
      run.tEnd = w.timeS;
      run.done = true;
    }
    w.recording = null;
  }
  w.energy = { u0: magneticEnergyF25(w), source: 0, heat: 0, arc: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
