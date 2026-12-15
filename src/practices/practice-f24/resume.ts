/**
 * Restauración segura de un intento de F24 (§16, `sanitizeOnResume`): la mano suelta la manivela, el rotor queda quieto
 * (con la app cerrada se habría detenido por rozamiento), la captura en curso se cierra y las piezas que estaban en la
 * mano vuelven a la mesada. El tiempo no avanzó con la app cerrada. Función pura compartida por la aplicación y la
 * repetición del intento.
 */
import type { F24World } from '../../simulation/f24-world/types';

export function sanitizeOnResumeF24(w: F24World): void {
  w.hand.grip = false;
  w.hand.rps = 0;
  w.hand.changedT = w.timeS;
  w.rotor.omega = 0;
  const c = w.circuit;
  c.i = 0;
  c.v = 0;
  c.emf = 0;
  c.looseOpen = false;
  w.hist = { v2: w.hist.v2.map(() => 0), v1: w.hist.v1.map(() => 0), w: w.hist.w.map(() => 0) };
  if (w.recording !== null) {
    const run = w.runs[w.recording];
    if (run) {
      run.done = true;
      if (run.t0 < 0) run.t0 = w.timeS;
      if (!run.flags.includes('TRANSIENT')) run.flags.push('TRANSIENT');
    }
    w.recording = null;
  }
  w.energy = { e0: 0, hand: 0, friction: 0, brake: 0, coil: 0, brush: 0, load: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
