/**
 * Restauración segura de un intento de F16 (§16, `sanitizeOnResume`): la plancha y la fuente quedan apagadas y el
 * registro en curso se cierra. Un bloque sostenido vuelve a su soporte con la pinza (nadie lo sostiene con la app
 * cerrada). El tiempo no avanzó con la app cerrada. Función pura compartida por la aplicación y la repetición.
 */
import type { F16World } from '../../simulation/f16-world/types';

export function sanitizeOnResumeF16(w: F16World): void {
  w.bath.on = false;
  w.source.on = false;
  w.source.idleSince = -1;
  if (w.recording !== null) {
    const run = w.runs[w.recording];
    if (run) run.tEnd = w.timeS;
    w.recording = null;
  }
  if (w.holding) {
    const b = w.blocks[w.holding];
    b.place = 'rack';
    b.leftBathAt = -1;
    w.holding = null;
  }
  if (w.safety.block?.code === 'BURN') w.safety.block = null;
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
