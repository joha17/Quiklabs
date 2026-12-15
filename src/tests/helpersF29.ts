/**
 * Ayudantes de prueba de F29: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F29Command, F29DispatchResult } from '../simulation/f29-world/commands';
import type { F29Params, F29World, ReadingF29 } from '../simulation/f29-world/types';
import { dispatchF29, runF29For } from '../simulation/f29-world/world';
import { newPracticeF29World } from '../practices/practice-f29';
import type { F29Scenario } from '../practices/practice-f29/error-scenarios';
import { idealRouteCommandsF29, type RouteIdsF29 } from '../practices/practice-f29/route';

export function worldF29(opts: { seed?: number; scenarios?: F29Scenario[]; params?: Partial<F29Params>; scientificMode?: F29Params['scientificMode'] } = {}): F29World {
  return newPracticeF29World({ mode: 'PRACTICE', seed: opts.seed ?? 129, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF29 = (w: F29World, c: F29Command): F29DispatchResult => dispatchF29(w, c);
export const runF29 = (w: F29World, s: number) => runF29For(w, s);
export const readingOfF29 = (w: F29World, r: F29DispatchResult): ReadingF29 => w.readings[r.id!];

export interface IdealResultF29 {
  w: F29World;
  ids: RouteIdsF29;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF29(seed = 129, scenarios: F29Scenario[] = [], mode?: F29Params['scientificMode'], start?: F29World, resume?: (w: F29World) => F29World): IdealResultF29 {
  let w = start ?? worldF29({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF29(() => w, (c) => cmdF29(w, c), (s) => runF29(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f29/route';
export { fillNotebookF29 } from '../practices/practice-f29/notebook-fill';
export { beamAngleF29, beamPsiF29, bestFocusF29, benchImageF29, criticalTrueF29, trueIndexF29, traceF29, poleSF29, detectorPowerF29 } from '../simulation/f29-world/world';
