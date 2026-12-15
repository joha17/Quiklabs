/**
 * Restauración segura de un intento de F29 (§16, `sanitizeOnResume`): las dos fuentes quedan apagadas (nadie mira un
 * haz al volver), el interbloqueo se libera con la fuente en la mesada y las piezas que estaban en la mano vuelven a su
 * bandeja. El disco, el elemento, el fotómetro y los carros conservan su pose. Función pura compartida por la
 * aplicación y la repetición del intento.
 */
import type { F29World } from '../../simulation/f29-world/types';
import { GEOF29 } from '../../simulation/f29-world/geometry';

export function sanitizeOnResumeF29(w: F29World): void {
  w.lamp.on = false;
  w.lamp.interlocked = false;
  w.bench.objLampOn = false;
  w.platform.settleUntil = w.timeS;
  w.detector.settleUntil = w.timeS + w.params.detector.settleS;
  w.bench.vibUntil = w.timeS;
  w.bench.settleUntil = w.timeS;
  for (const o of Object.values(w.objects)) {
    if (o.support !== 'hand') continue;
    if (o.id === 'lamp01') {
      const L = GEOF29.lamp;
      o.support = 'bench';
      o.pose = { x: (L.x0 + L.x1) / 2, y: (L.y0 + L.y1) / 2, z: 0, rotationRad: 0 };
    } else o.support = o.id === 'mirror01' || o.id === 'block01' ? 'case01' : 'case02';
    o.pose = { ...o.pose, z: 0 };
  }
}
