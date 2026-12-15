/**
 * Ayudantes de prueba de F21: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F21Command, F21DispatchResult } from '../simulation/f21-world/commands';
import type { F21Params, F21World, ReadingF21 } from '../simulation/f21-world/types';
import { dispatchF21, runF21For } from '../simulation/f21-world/world';
import { newPracticeF21World } from '../practices/practice-f21';
import type { F21Scenario } from '../practices/practice-f21/error-scenarios';
import { idealRouteCommandsF21, type RouteIdsF21 } from '../practices/practice-f21/route';

export function worldF21(opts: { seed?: number; scenarios?: F21Scenario[]; params?: Partial<F21Params>; scientificMode?: F21Params['scientificMode'] } = {}): F21World {
  return newPracticeF21World({ mode: 'PRACTICE', seed: opts.seed ?? 121, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF21 = (w: F21World, c: F21Command): F21DispatchResult => dispatchF21(w, c);
export const runF21 = (w: F21World, s: number) => runF21For(w, s);
export const readingOfF21 = (w: F21World, r: F21DispatchResult): ReadingF21 => w.readings[r.id!];

export interface IdealResultF21 {
  w: F21World;
  ids: RouteIdsF21;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF21(seed = 121, scenarios: F21Scenario[] = [], mode?: F21Params['scientificMode'], start?: F21World, resume?: (w: F21World) => F21World): IdealResultF21 {
  let w = start ?? worldF21({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF21(() => w, (c) => cmdF21(w, c), (s) => runF21(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f21/route';
export { fillNotebookF21 } from '../practices/practice-f21/notebook-fill';
export { coilCenterUTF21, fieldAtF21, needleMovingF21 } from '../simulation/f21-world/world';
