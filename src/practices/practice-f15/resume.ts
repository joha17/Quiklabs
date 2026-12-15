/**
 * Restauración segura de un intento de F15 (§16, `sanitizeOnResume`): el vibrador y el calefactor quedan apagados, la
 * cuerda quieta (la mano la apaga al volver), los diapasones callados y el registro en curso se cierra. El tiempo no
 * avanzó con la app cerrada. Función pura compartida por la aplicación y la repetición del intento.
 */
import type { F15World } from '../../simulation/f15-world/types';

export function sanitizeOnResumeF15(w: F15World): void {
  const e = w.exciter;
  e.on = false;
  e.drive = 0;
  e.pulseT0 = -1;
  e.changedT = w.timeS;
  const s = w.string;
  for (let i = 0; i < s.y.length; i++) {
    s.y[i] = 0;
    s.yp[i] = 0;
    s.env[i] = 0;
  }
  s.rest = true;
  w.tube.heaterOn = false;
  w.forks.fork1.A0 = 0;
  w.forks.fork2.A0 = 0;
  if (w.recording !== null) {
    const run = w.runs[w.recording];
    if (run) run.tEnd = w.timeS;
    w.recording = null;
  }
  w.energy = { e0: 0, work: 0, heat: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
