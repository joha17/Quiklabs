/**
 * Restauración segura de un intento de F23 (§16, `sanitizeOnResume`): la mano suelta el carro y este queda quieto, la
 * bobina deja de deslizarse, no circula corriente y el registro en curso se cierra. El imán en la mano vuelve a su
 * estuche con la guarda y la bobina en la mano, al portabobinas. El tiempo no avanzó con la app cerrada. Función pura compartida por la app y la repetición.
 */
import type { F23World } from '../../simulation/f23-world/types';

export function sanitizeOnResumeF23(w: F23World): void {
  w.cart.held = false;
  w.cart.v = 0;
  w.cart.targetCm = w.cart.xCm;
  w.cart.pushCm = 0;
  w.current = 0;
  w.emf = 0;
  w.logger.lagV = 0;
  for (const [id, c] of Object.entries(w.coils)) {
    c.targetCm = c.offsetCm;
    c.v = 0;
    // La bobina que estaba en la mano vuelve al portabobinas.
    if (c.at === 'hand') {
      c.at = 'rack';
      const o = w.objects[id];
      if (o) o.support = 'rack01';
    }
  }
  if (w.magnet.on === 'hand') {
    w.magnet.on = 'bench';
    w.magnet.keeper = true;
  }
  if (w.recording !== null) {
    const run = w.runs[w.recording];
    if (run) run.tEnd = w.timeS;
    w.recording = null;
  }
  w.energy = { e0: 0, hand: 0, joule: 0, friction: 0, impact: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
