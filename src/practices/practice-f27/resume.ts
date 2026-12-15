/**
 * Restauración segura de un intento de F27 (§16, `sanitizeOnResume`): el generador queda apagado, la llave suelta, el
 * osciloscopio desarmado y el registro en curso se cierra; lo que estaba en la mano vuelve a la mesada. Los capacitores
 * conservan su carga (no se va por cerrar la app) y la bobina pierde su corriente con el lazo sin fuente. El libro de
 * energía empieza de nuevo desde el estado restaurado. Función pura compartida por la aplicación y la repetición.
 */
import type { F27World } from '../../simulation/f27-world/types';
import { storedEnergyF27 } from '../../simulation/f27-world/world';

export function sanitizeOnResumeF27(w: F27World): void {
  w.gen.on = false;
  w.gen.tripped = false;
  w.key = false;
  w.loopI = 0;
  w.paused = false;
  w.scope.armed = false;
  if (w.recording !== null) {
    const run = w.runs[w.recording];
    if (run) {
      run.tEnd = w.timeS;
      run.done = true;
    }
    w.recording = null;
  }
  w.meter.ms = 0;
  w.energy = { u0: storedEnergyF27(w), source: 0, heat: 0, switching: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
