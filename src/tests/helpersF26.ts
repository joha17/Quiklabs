/**
 * Ayudantes de prueba de F26: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F26Command, F26DispatchResult } from '../simulation/f26-world/commands';
import type { F26Params, F26World, ReadingF26 } from '../simulation/f26-world/types';
import { dispatchF26, runF26For } from '../simulation/f26-world/world';
import { newPracticeF26World } from '../practices/practice-f26';
import type { F26Scenario } from '../practices/practice-f26/error-scenarios';
import { idealRouteCommandsF26, type RouteIdsF26 } from '../practices/practice-f26/route';

export function worldF26(opts: { seed?: number; scenarios?: F26Scenario[]; params?: Partial<F26Params>; scientificMode?: F26Params['scientificMode'] } = {}): F26World {
  return newPracticeF26World({ mode: 'PRACTICE', seed: opts.seed ?? 126, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF26 = (w: F26World, c: F26Command): F26DispatchResult => dispatchF26(w, c);
export const runF26 = (w: F26World, s: number) => runF26For(w, s);
export const readingOfF26 = (w: F26World, r: F26DispatchResult): ReadingF26 => w.readings[r.id!];

export interface IdealResultF26 {
  w: F26World;
  ids: RouteIdsF26;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF26(seed = 126, scenarios: F26Scenario[] = [], mode?: F26Params['scientificMode'], start?: F26World, resume?: (w: F26World) => F26World): IdealResultF26 {
  let w = start ?? worldF26({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF26(() => w, (c) => cmdF26(w, c), (s) => runF26(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f26/route';
export { fillNotebookF26 } from '../practices/practice-f26/notebook-fill';
export { trueLoopF26, channelF26, periodF26, peakF26 } from '../simulation/f26-world/world';
