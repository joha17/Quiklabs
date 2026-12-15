/**
 * Ayudantes de prueba de F25: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F25Command, F25DispatchResult } from '../simulation/f25-world/commands';
import type { F25Params, F25World, ReadingF25 } from '../simulation/f25-world/types';
import { dispatchF25, runF25For } from '../simulation/f25-world/world';
import { newPracticeF25World } from '../practices/practice-f25';
import type { F25Scenario } from '../practices/practice-f25/error-scenarios';
import { idealRouteCommandsF25, type RouteIdsF25 } from '../practices/practice-f25/route';

export function worldF25(opts: { seed?: number; scenarios?: F25Scenario[]; params?: Partial<F25Params>; scientificMode?: F25Params['scientificMode'] } = {}): F25World {
  return newPracticeF25World({ mode: 'PRACTICE', seed: opts.seed ?? 118, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF25 = (w: F25World, c: F25Command): F25DispatchResult => dispatchF25(w, c);
export const runF25 = (w: F25World, s: number) => runF25For(w, s);
export const readingOfF25 = (w: F25World, r: F25DispatchResult): ReadingF25 => w.readings[r.id!];

export interface IdealResultF25 {
  w: F25World;
  ids: RouteIdsF25;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF25(seed = 118, scenarios: F25Scenario[] = [], mode?: F25Params['scientificMode'], start?: F25World, resume?: (w: F25World) => F25World): IdealResultF25 {
  let w = start ?? worldF25({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF25(() => w, (c) => cmdF25(w, c), (s) => runF25(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f25/route';
export { fillNotebookF25 } from '../practices/practice-f25/notebook-fill';
export { trueTauF25, plateCapF25, plateVoltageF25 } from '../simulation/f25-world/world';
