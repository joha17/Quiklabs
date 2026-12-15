/**
 * Ayudantes de prueba de F13: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F13Command, F13DispatchResult } from '../simulation/f13-world/commands';
import type { F13Params, F13World, ReadingF13 } from '../simulation/f13-world/types';
import { dispatchF13, runF13For } from '../simulation/f13-world/world';
import { newPracticeF13World } from '../practices/practice-f13';
import type { F13Scenario } from '../practices/practice-f13/error-scenarios';
import { idealRouteCommandsF13, type RouteIdsF13 } from '../practices/practice-f13/route';

export function worldF13(opts: { seed?: number; scenarios?: F13Scenario[]; params?: Partial<F13Params>; scientificMode?: F13Params['scientificMode'] } = {}): F13World {
  return newPracticeF13World({ mode: 'PRACTICE', seed: opts.seed ?? 113, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF13 = (w: F13World, c: F13Command): F13DispatchResult => dispatchF13(w, c);
export const runF13 = (w: F13World, s: number) => runF13For(w, s);
export const readingOfF13 = (w: F13World, r: F13DispatchResult): ReadingF13 => w.readings[r.id!];

export interface IdealResultF13 {
  w: F13World;
  ids: RouteIdsF13;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF13(seed = 113, scenarios: F13Scenario[] = [], mode?: F13Params['scientificMode'], start?: F13World, resume?: (w: F13World) => F13World): IdealResultF13 {
  let w = start ?? worldF13({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF13(() => w, (c) => cmdF13(w, c), (s) => runF13(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f13/route';
export { fillNotebookF13 } from '../practices/practice-f13/notebook-fill';
export { springMovingF13, swingingF13, bobZF13 } from '../simulation/f13-world/world';
