/**
 * Ayudantes de prueba de F19: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F19Command, F19DispatchResult } from '../simulation/f19-world/commands';
import type { F19Params, F19World, ReadingF19 } from '../simulation/f19-world/types';
import { dispatchF19, runF19For } from '../simulation/f19-world/world';
import { newPracticeF19World } from '../practices/practice-f19';
import type { F19Scenario } from '../practices/practice-f19/error-scenarios';
import { idealRouteCommandsF19, type RouteIdsF19 } from '../practices/practice-f19/route';

export function worldF19(opts: { seed?: number; scenarios?: F19Scenario[]; params?: Partial<F19Params>; scientificMode?: F19Params['scientificMode'] } = {}): F19World {
  return newPracticeF19World({ mode: 'PRACTICE', seed: opts.seed ?? 119, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF19 = (w: F19World, c: F19Command): F19DispatchResult => dispatchF19(w, c);
export const runF19 = (w: F19World, s: number) => runF19For(w, s);
export const readingOfF19 = (w: F19World, r: F19DispatchResult): ReadingF19 => w.readings[r.id!];

export interface IdealResultF19 {
  w: F19World;
  ids: RouteIdsF19;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF19(seed = 119, scenarios: F19Scenario[] = [], mode?: F19Params['scientificMode'], start?: F19World, resume?: (w: F19World) => F19World): IdealResultF19 {
  let w = start ?? worldF19({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF19(() => w, (c) => cmdF19(w, c), (s) => runF19(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f19/route';
export { fillNotebookF19 } from '../practices/practice-f19/notebook-fill';
export { energizedF19, topologyF19, solveF19, compRF19 } from '../simulation/f19-world/world';
