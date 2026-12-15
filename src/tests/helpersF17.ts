/**
 * Ayudantes de prueba de F17: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F17Command, F17DispatchResult } from '../simulation/f17-world/commands';
import type { F17Params, F17World, ReadingF17 } from '../simulation/f17-world/types';
import { dispatchF17, runF17For } from '../simulation/f17-world/world';
import { newPracticeF17World } from '../practices/practice-f17';
import type { F17Scenario } from '../practices/practice-f17/error-scenarios';
import { idealRouteCommandsF17, type RouteIdsF17 } from '../practices/practice-f17/route';

export function worldF17(opts: { seed?: number; scenarios?: F17Scenario[]; params?: Partial<F17Params>; scientificMode?: F17Params['scientificMode'] } = {}): F17World {
  return newPracticeF17World({ mode: 'PRACTICE', seed: opts.seed ?? 117, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF17 = (w: F17World, c: F17Command): F17DispatchResult => dispatchF17(w, c);
export const runF17 = (w: F17World, s: number) => runF17For(w, s);
export const readingOfF17 = (w: F17World, r: F17DispatchResult): ReadingF17 => w.readings[r.id!];

export interface IdealResultF17 {
  w: F17World;
  ids: RouteIdsF17;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF17(seed = 117, scenarios: F17Scenario[] = [], mode?: F17Params['scientificMode'], start?: F17World, resume?: (w: F17World) => F17World): IdealResultF17 {
  let w = start ?? worldF17({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF17(() => w, (c) => cmdF17(w, c), (s) => runF17(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f17/route';
export { fillNotebookF17 } from '../practices/practice-f17/notebook-fill';
export { coulombTrueF17, probeTrueF17, potentialTrueF17, paperVF17, separationCm } from '../simulation/f17-world/world';
