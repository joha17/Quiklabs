/**
 * Ayudantes de prueba de F27: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F27Command, F27DispatchResult } from '../simulation/f27-world/commands';
import type { F27Params, F27World, ReadingF27 } from '../simulation/f27-world/types';
import { dispatchF27, runF27For } from '../simulation/f27-world/world';
import { newPracticeF27World } from '../practices/practice-f27';
import type { F27Scenario } from '../practices/practice-f27/error-scenarios';
import { idealRouteCommandsF27, type RouteIdsF27 } from '../practices/practice-f27/route';

export function worldF27(opts: { seed?: number; scenarios?: F27Scenario[]; params?: Partial<F27Params>; scientificMode?: F27Params['scientificMode'] } = {}): F27World {
  return newPracticeF27World({ mode: 'PRACTICE', seed: opts.seed ?? 127, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF27 = (w: F27World, c: F27Command): F27DispatchResult => dispatchF27(w, c);
export const runF27 = (w: F27World, s: number) => runF27For(w, s);
export const readingOfF27 = (w: F27World, r: F27DispatchResult): ReadingF27 => w.readings[r.id!];

export interface IdealResultF27 {
  w: F27World;
  ids: RouteIdsF27;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF27(seed = 127, scenarios: F27Scenario[] = [], mode?: F27Params['scientificMode'], start?: F27World, resume?: (w: F27World) => F27World): IdealResultF27 {
  let w = start ?? worldF27({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF27(() => w, (c) => cmdF27(w, c), (s) => runF27(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f27/route';
export { fillNotebookF27 } from '../practices/practice-f27/notebook-fill';
export { loopTruthF27, energyResidualF27 } from '../simulation/f27-world/world';
