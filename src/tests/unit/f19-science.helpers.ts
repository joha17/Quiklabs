/** Ayudantes de la prueba de ciencia de F19: el circuito de la ruta sin calibraciones (cableado con la salida apagada). */
import type { CompId, F19World } from '../../simulation/f19-world/types';
import { buildRoute } from '../../practices/practice-f19/route';
import { cmdF19, runF19 } from '../helpersF19';

export { CIRCUIT_F19 } from '../../practices/practice-f19/route';
export { cmdF19, idealRouteF19, runF19, worldF19 } from '../helpersF19';

export function buildRouteRaw(w: F19World, comp: CompId) {
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmdF19(w, { type: 'equipPpe', item, on: true });
  cmdF19(w, { type: 'startWork' });
  cmdF19(w, { type: 'secureBoard', on: true });
  cmdF19(w, { type: 'setCurrentLimit', a: 0.5 });
  buildRoute(() => w, (c) => cmdF19(w, c), comp);
  runF19(w, 0.1);
}
