/**
 * Restauración segura de un intento de F22 (§16, `sanitizeOnResume`): la salida de la fuente y el electroimán quedan
 * apagados (el campo y la corriente caen al volver), la espira queda trabada y quieta y los conductores a temperatura
 * de sala. El tiempo no avanzó con la app cerrada. Función pura compartida por la aplicación y la repetición del intento.
 */
import type { F22World } from '../../simulation/f22-world/types';

export function sanitizeOnResumeF22(w: F22World): void {
  const s = w.source;
  s.output = false;
  s.i = 0;
  s.v = 0;
  s.cv = false;
  s.shortS = 0;
  s.openUntil = 0;
  s.changedT = w.timeS;
  w.em.on = false;
  w.em.b = 0;
  w.em.changedT = w.timeS;
  w.stage.omega = 0;
  w.stage.locked = true;
  w.stand.slip = 0;
  const t = w.thermal;
  t.plate = t.room;
  t.rod = t.room;
  t.loop = t.room;
  w.energy = { joule: 0, toAir: 0, mech: 0, friction: 0 };
  // La balanza vuelve a lo que siente el platillo (sin la fuerza: no hay corriente).
  w.balance.disp = w.params.magnets.yokeG + w.magnets.n * w.params.magnets.pairG;
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
