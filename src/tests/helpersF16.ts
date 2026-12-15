/**
 * Ayudantes de prueba de F16: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F16Command, F16DispatchResult } from '../simulation/f16-world/commands';
import type { F16Params, F16World, ReadingF16 } from '../simulation/f16-world/types';
import { dispatchF16, runF16For } from '../simulation/f16-world/world';
import { newPracticeF16World } from '../practices/practice-f16';
import type { F16Scenario } from '../practices/practice-f16/error-scenarios';
import { idealRouteCommandsF16, type RouteIdsF16 } from '../practices/practice-f16/route';

export function worldF16(opts: { seed?: number; scenarios?: F16Scenario[]; params?: Partial<F16Params>; scientificMode?: F16Params['scientificMode'] } = {}): F16World {
  return newPracticeF16World({ mode: 'PRACTICE', seed: opts.seed ?? 116, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF16 = (w: F16World, c: F16Command): F16DispatchResult => dispatchF16(w, c);
export const runF16 = (w: F16World, s: number) => runF16For(w, s);
export const readingOfF16 = (w: F16World, r: F16DispatchResult): ReadingF16 => w.readings[r.id!];

export interface IdealResultF16 {
  w: F16World;
  ids: RouteIdsF16;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF16(seed = 116, scenarios: F16Scenario[] = [], mode?: F16Params['scientificMode'], start?: F16World, resume?: (w: F16World) => F16World): IdealResultF16 {
  let w = start ?? worldF16({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF16(() => w, (c) => cmdF16(w, c), (s) => runF16(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f16/route';
export { fillNotebookF16 } from '../practices/practice-f16/notebook-fill';
