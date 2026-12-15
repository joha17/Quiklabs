/**
 * Ayudantes de prueba de F23: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F23Command, F23DispatchResult } from '../simulation/f23-world/commands';
import type { F23Params, F23World, ReadingF23 } from '../simulation/f23-world/types';
import { dispatchF23, runF23For } from '../simulation/f23-world/world';
import { newPracticeF23World } from '../practices/practice-f23';
import type { F23Scenario } from '../practices/practice-f23/error-scenarios';
import { idealRouteCommandsF23, type RouteIdsF23 } from '../practices/practice-f23/route';

export function worldF23(opts: { seed?: number; scenarios?: F23Scenario[]; params?: Partial<F23Params>; scientificMode?: F23Params['scientificMode'] } = {}): F23World {
  return newPracticeF23World({ mode: 'PRACTICE', seed: opts.seed ?? 123, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF23 = (w: F23World, c: F23Command): F23DispatchResult => dispatchF23(w, c);
export const runF23 = (w: F23World, s: number) => runF23For(w, s);
export const readingOfF23 = (w: F23World, r: F23DispatchResult): ReadingF23 => w.readings[r.id!];

export interface IdealResultF23 {
  w: F23World;
  ids: RouteIdsF23;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF23(seed = 123, scenarios: F23Scenario[] = [], mode?: F23Params['scientificMode'], start?: F23World, resume?: (w: F23World) => F23World): IdealResultF23 {
  let w = start ?? worldF23({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF23(() => w, (c) => cmdF23(w, c), (s) => runF23(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f23/route';
export { fillNotebookF23 } from '../practices/practice-f23/notebook-fill';
export { ROUTE_F23 } from '../practices/practice-f23';
export { movingF23, cartMovingF23, linkageF23, energyResidualF23 } from '../simulation/f23-world/world';
