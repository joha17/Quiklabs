/**
 * Ayudantes de prueba de F14: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F14Command, F14DispatchResult } from '../simulation/f14-world/commands';
import type { F14Params, F14World, ReadingF14 } from '../simulation/f14-world/types';
import { dispatchF14, runF14For } from '../simulation/f14-world/world';
import { newPracticeF14World } from '../practices/practice-f14';
import type { F14Scenario } from '../practices/practice-f14/error-scenarios';
import { idealRouteCommandsF14, type RouteIdsF14 } from '../practices/practice-f14/route';

export function worldF14(opts: { seed?: number; scenarios?: F14Scenario[]; params?: Partial<F14Params>; scientificMode?: F14Params['scientificMode'] } = {}): F14World {
  return newPracticeF14World({ mode: 'PRACTICE', seed: opts.seed ?? 114, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF14 = (w: F14World, c: F14Command): F14DispatchResult => dispatchF14(w, c);
export const runF14 = (w: F14World, s: number) => runF14For(w, s);
export const readingOfF14 = (w: F14World, r: F14DispatchResult): ReadingF14 => w.readings[r.id!];

export interface IdealResultF14 {
  w: F14World;
  ids: RouteIdsF14;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF14(seed = 114, scenarios: F14Scenario[] = [], mode?: F14Params['scientificMode'], start?: F14World, resume?: (w: F14World) => F14World): IdealResultF14 {
  let w = start ?? worldF14({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF14(() => w, (c) => cmdF14(w, c), (s) => runF14(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f14/route';
export { fillNotebookF14 } from '../practices/practice-f14/notebook-fill';
export { gliderMovingF14, drivingF14 } from '../simulation/f14-world/world';
