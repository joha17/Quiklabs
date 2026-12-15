/**
 * Ayudantes de prueba de F20: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F20Command, F20DispatchResult } from '../simulation/f20-world/commands';
import type { F20Params, F20World, ReadingF20 } from '../simulation/f20-world/types';
import { dispatchF20, runF20For } from '../simulation/f20-world/world';
import { newPracticeF20World } from '../practices/practice-f20';
import type { F20Scenario } from '../practices/practice-f20/error-scenarios';
import { idealRouteCommandsF20, type RouteIdsF20 } from '../practices/practice-f20/route';

export function worldF20(opts: { seed?: number; scenarios?: F20Scenario[]; params?: Partial<F20Params>; scientificMode?: F20Params['scientificMode'] } = {}): F20World {
  return newPracticeF20World({ mode: 'PRACTICE', seed: opts.seed ?? 120, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF20 = (w: F20World, c: F20Command): F20DispatchResult => dispatchF20(w, c);
export const runF20 = (w: F20World, s: number) => runF20For(w, s);
export const readingOfF20 = (w: F20World, r: F20DispatchResult): ReadingF20 => w.readings[r.id!];

export interface IdealResultF20 {
  w: F20World;
  ids: RouteIdsF20;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF20(seed = 120, scenarios: F20Scenario[] = [], mode?: F20Params['scientificMode'], start?: F20World, resume?: (w: F20World) => F20World): IdealResultF20 {
  let w = start ?? worldF20({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF20(() => w, (c) => cmdF20(w, c), (s) => runF20(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f20/route';
export { fillNotebookF20 } from '../practices/practice-f20/notebook-fill';
export { SF20, MIXED_LAYOUT_F20, NETWORK_IDS_F20, partCurrentF20, partVoltageF20, poweredF20 } from '../simulation/f20-world/world';
