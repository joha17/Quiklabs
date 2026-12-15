/**
 * Restauración segura de un intento de F25 (§16, `sanitizeOnResume`): la fuente queda apagada, la llave de descarga
 * suelta, el osciloscopio desarmado y el registro en curso se cierra; lo que estaba en la mano vuelve a la mesada. Los
 * capacitores y las placas conservan su carga (la carga no se va por cerrar la app). Los libros de energía empiezan de
 * nuevo desde el estado restaurado. El tiempo no avanzó con la app cerrada. Función pura compartida por la aplicación
 * y la repetición del intento.
 */
import type { F25World } from '../../simulation/f25-world/types';
import { circuitEnergyF25, plateEnergyOf } from '../../simulation/f25-world/conservation';
import { plateCapF25 } from '../../simulation/f25-world/world';

export function sanitizeOnResumeF25(w: F25World): void {
  w.supply.on = false;
  w.supply.limited = false;
  w.sw.key = false;
  w.scope.armed = false;
  if (w.recording !== null) {
    const run = w.runs[w.recording];
    if (run) {
      run.tEnd = w.timeS;
      run.done = true;
    }
    w.recording = null;
  }
  w.energy = { u0: circuitEnergyF25(w), source: 0, heat: 0 };
  w.plateEnergy = { u0: plateEnergyOf(plateCapF25(w), w.plates.Q), battery: 0, hand: 0, heat: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
