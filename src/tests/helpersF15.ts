/**
 * Ayudantes de prueba de F15: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F15Command, F15DispatchResult } from '../simulation/f15-world/commands';
import type { F15Params, F15World, ReadingF15 } from '../simulation/f15-world/types';
import { dispatchF15, runF15For } from '../simulation/f15-world/world';
import { newPracticeF15World } from '../practices/practice-f15';
import type { F15Scenario } from '../practices/practice-f15/error-scenarios';
import { idealRouteCommandsF15, type RouteIdsF15 } from '../practices/practice-f15/route';

export function worldF15(opts: { seed?: number; scenarios?: F15Scenario[]; params?: Partial<F15Params>; scientificMode?: F15Params['scientificMode'] } = {}): F15World {
  return newPracticeF15World({ mode: 'PRACTICE', seed: opts.seed ?? 115, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF15 = (w: F15World, c: F15Command): F15DispatchResult => dispatchF15(w, c);
export const runF15 = (w: F15World, s: number) => runF15For(w, s);
export const readingOfF15 = (w: F15World, r: F15DispatchResult): ReadingF15 => w.readings[r.id!];

export interface IdealResultF15 {
  w: F15World;
  ids: RouteIdsF15;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF15(seed = 115, scenarios: F15Scenario[] = [], mode?: F15Params['scientificMode'], start?: F15World, resume?: (w: F15World) => F15World): IdealResultF15 {
  let w = start ?? worldF15({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF15(() => w, (c) => cmdF15(w, c), (s) => runF15(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f15/route';
export { fillNotebookF15 } from '../practices/practice-f15/notebook-fill';
export { stringMovingF15, modeHzF15, waveSpeedF15, soundSpeedF15 } from '../simulation/f15-world/world';
