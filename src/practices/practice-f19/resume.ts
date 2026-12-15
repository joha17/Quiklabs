/**
 * Restauración segura de un intento de F19 (§16, `sanitizeOnResume`): la salida de la fuente queda apagada y los
 * componentes a la temperatura de la sala (el tiempo con la app cerrada alcanzó para enfriarlos); las pantallas de
 * los multímetros vuelven a empezar su compuerta. Función pura compartida por la aplicación y la repetición.
 */
import { COMP_IDS, type F19World } from '../../simulation/f19-world/types';

export function sanitizeOnResumeF19(w: F19World): void {
  w.supply.out = false;
  w.supply.mode = 'OFF';
  w.supply.vOut = 0;
  w.supply.iOut = 0;
  for (const c of COMP_IDS) {
    const s = w.comps[c];
    s.tC = w.params.ambientC;
    s.dTdt = 0;
    s.i = 0;
    s.p = 0;
  }
  w.thermo.tJ = w.params.ambientC;
  for (const m of Object.values(w.meters)) {
    m.gateT0 = w.timeS;
    m.gateSum = 0;
    m.gateDt = 0;
    m.gateMin = Infinity;
    m.gateMax = -Infinity;
    m.shown = null;
  }
  w.point++;
  w.changedT = w.timeS;
  w.energy = { supplied: 0, dissipated: 0, stored: 0, toRoom: 0 };
  w.charge = { out: 0, back: 0 };
  for (const o of Object.values(w.objects)) if (o.support === 'hand') o.support = 'bench';
}
