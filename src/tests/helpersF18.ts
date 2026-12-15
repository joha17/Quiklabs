/**
 * Ayudantes de prueba de F18: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F18Command, F18DispatchResult } from '../simulation/f18-world/commands';
import type { F18Params, F18World, ReadingF18 } from '../simulation/f18-world/types';
import { dispatchF18, runF18For } from '../simulation/f18-world/world';
import { newPracticeF18World } from '../practices/practice-f18';
import type { F18Scenario } from '../practices/practice-f18/error-scenarios';
import { idealRouteCommandsF18, type RouteIdsF18 } from '../practices/practice-f18/route';

export function worldF18(opts: { seed?: number; scenarios?: F18Scenario[]; params?: Partial<F18Params>; scientificMode?: F18Params['scientificMode'] } = {}): F18World {
  return newPracticeF18World({ mode: 'PRACTICE', seed: opts.seed ?? 118, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF18 = (w: F18World, c: F18Command): F18DispatchResult => dispatchF18(w, c);
export const runF18 = (w: F18World, s: number) => runF18For(w, s);
export const readingOfF18 = (w: F18World, r: F18DispatchResult): ReadingF18 => w.readings[r.id!];

export interface IdealResultF18 {
  w: F18World;
  ids: RouteIdsF18;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF18(seed = 118, scenarios: F18Scenario[] = [], mode?: F18Params['scientificMode'], start?: F18World, resume?: (w: F18World) => F18World): IdealResultF18 {
  let w = start ?? worldF18({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF18(() => w, (c) => cmdF18(w, c), (s) => runF18(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f18/route';
export { fillNotebookF18 } from '../practices/practice-f18/notebook-fill';
export { trueTauF18, plateCapF18, plateVoltageF18 } from '../simulation/f18-world/world';
