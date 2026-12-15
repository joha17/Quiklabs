/**
 * Restauración segura de un intento de F26 (§16, `sanitizeOnResume`): la fuente queda apagada, S1 abierto, la barrera
 * suelta, el osciloscopio desarmado y el registro en curso se cierra; lo que estaba en la mano vuelve a la mesada. El
 * capacitor conserva su carga (no se va por cerrar la app). Si el lazo estaba cerrado, la energía de la bobina no
 * sobrevive a la pausa: el diodo de protección la disipa y S2 queda abierto. El libro de energía empieza de nuevo desde
 * el estado restaurado. Función pura compartida por la aplicación y la repetición del intento.
 */
import type { F26World } from '../../simulation/f26-world/types';
import { storedEnergyF26 } from '../../simulation/f26-world/conservation';

export function sanitizeOnResumeF26(w: F26World): void {
  w.supply.on = false;
  w.supply.ovp = false;
  w.sw.s1 = false;
  w.sw.s2 = false;
  w.sw.key = false;
  w.iL = 0;
  w.scope.armed = false;
  if (w.recording !== null) {
    const run = w.runs[w.recording];
    if (run) {
      run.tEnd = w.timeS;
      run.done = true;
    }
    w.recording = null;
  }
  w.energy = { u0: storedEnergyF26(w), source: 0, heat: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
