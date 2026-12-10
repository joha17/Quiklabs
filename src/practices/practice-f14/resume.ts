/**
 * Restauración segura de un intento de F14 (§16, `sanitizeOnResume`): el motor queda apagado y desembragado, el carro
 * en reposo en su marca (nadie lo sostiene), el registro en curso se cierra y nada queda en la mano. El tiempo no
 * avanzó con la app cerrada. Función pura compartida por la aplicación y la repetición del intento.
 */
import type { F14World } from '../../simulation/f14-world/types';

export function sanitizeOnResumeF14(w: F14World): void {
  const d = w.driver;
  d.on = false;
  d.clutch = false;
  d.drive = 0;
  d.changedT = w.timeS;
  const g = w.glider;
  if (g.onRail && !g.crashed) {
    g.held = false;
    g.x = 0;
    g.v = 0;
  }
  if (w.recording !== null) {
    const run = w.runs[w.recording];
    if (run) run.t1 = w.timeS;
    w.recording = null;
  }
  w.energy = { e0: 0, motorWork: 0, damperHeat: 0, airHeat: 0, impactLoss: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
