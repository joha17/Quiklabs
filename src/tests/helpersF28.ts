/**
 * Ayudantes de prueba de F28: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F28Command, F28DispatchResult } from '../simulation/f28-world/commands';
import type { F28Params, F28World, ReadingF28 } from '../simulation/f28-world/types';
import { dispatchF28, runF28For } from '../simulation/f28-world/world';
import { newPracticeF28World } from '../practices/practice-f28';
import type { F28Scenario } from '../practices/practice-f28/error-scenarios';
import { idealRouteCommandsF28, type RouteIdsF28 } from '../practices/practice-f28/route';

export function worldF28(opts: { seed?: number; scenarios?: F28Scenario[]; params?: Partial<F28Params>; scientificMode?: F28Params['scientificMode'] } = {}): F28World {
  return newPracticeF28World({ mode: 'PRACTICE', seed: opts.seed ?? 128, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF28 = (w: F28World, c: F28Command): F28DispatchResult => dispatchF28(w, c);
export const runF28 = (w: F28World, s: number) => runF28For(w, s);
export const readingOfF28 = (w: F28World, r: F28DispatchResult): ReadingF28 => w.readings[r.id!];

export interface IdealResultF28 {
  w: F28World;
  ids: RouteIdsF28;
  fails: { c: F28Command; r: F28DispatchResult }[];
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF28(seed = 128, scenarios: F28Scenario[] = [], mode?: F28Params['scientificMode'], start?: F28World, resume?: (w: F28World) => F28World): IdealResultF28 {
  let w = start ?? worldF28({ seed, scenarios, scientificMode: mode });
  const fails: IdealResultF28['fails'] = [];
  const ids = idealRouteCommandsF28(
    () => w,
    (c) => {
      const r = cmdF28(w, c);
      if (!r.ok) fails.push({ c, r });
      return r;
    },
    (s) => runF28(w, s),
    { resume: resume ? () => (w = resume(w)) : undefined },
  );
  return { w, ids, fails };
}

export * from '../practices/practice-f28/route';
export { fillNotebookF28 } from '../practices/practice-f28/notebook-fill';
