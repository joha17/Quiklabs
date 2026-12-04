/**
 * Restauración segura de un intento de F13 (§16, `sanitizeOnResume`): la masa y el balín quedan en reposo (nadie los
 * sostiene), el registro en curso se cierra y nada queda en la mano. El tiempo no avanzó con la app cerrada. Función
 * pura compartida por la aplicación y la repetición del intento.
 */
import type { F13World } from '../../simulation/f13-world/types';
import { xEqF13 } from '../../simulation/f13-world/conservation';

export function sanitizeOnResumeF13(w: F13World): void {
  const s = w.spring;
  if (s.hanger && s.onHook && !s.fallen) {
    s.held = false;
    s.x = xEqF13(w);
    s.v = 0;
    s.sway = 0;
    s.swayV = 0;
  }
  const pe = w.pendulum;
  pe.held = false;
  pe.theta = 0;
  pe.omega = 0;
  pe.phi = 0;
  pe.phiDot = 0;
  w.gate.blocks = [];
  w.gate.blocked = false;
  w.gate.lastX = 0;
  if (w.recording !== null) {
    const run = w.runs[w.recording];
    if (run) run.t1 = w.timeS;
    w.recording = null;
  }
  w.energy = { spring0: 0, springLost: 0, pend0: 0, pendLost: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
