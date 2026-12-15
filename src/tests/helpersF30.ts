/**
 * Ayudantes de prueba de F30: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F30Command, F30DispatchResult } from '../simulation/f30-world/commands';
import type { F30Params, F30World, ReadingF30 } from '../simulation/f30-world/types';
import { dispatchF30, runF30For } from '../simulation/f30-world/world';
import { newPracticeF30World } from '../practices/practice-f30';
import type { F30Scenario } from '../practices/practice-f30/error-scenarios';
import { idealRouteCommandsF30, type RouteIdsF30 } from '../practices/practice-f30/route';

export function worldF30(opts: { seed?: number; scenarios?: F30Scenario[]; params?: Partial<F30Params>; scientificMode?: F30Params['scientificMode'] } = {}): F30World {
  return newPracticeF30World({ mode: 'PRACTICE', seed: opts.seed ?? 130, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF30 = (w: F30World, c: F30Command): F30DispatchResult => dispatchF30(w, c);
export const runF30 = (w: F30World, s: number) => runF30For(w, s);
export const readingOfF30 = (w: F30World, r: F30DispatchResult): ReadingF30 => w.readings[r.id!];

import { f30StageEvidence } from '../practices/practice-f30/evidence';
import { emptyF30Notebook } from '../practices/practice-f30/notebook';

export interface IdealResultF30 {
  w: F30World;
  ids: RouteIdsF30;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF30(seed = 130, scenarios: F30Scenario[] = [], mode?: F30Params['scientificMode'], start?: F30World, resume?: (w: F30World) => F30World): IdealResultF30 {
  let w = start ?? worldF30({ seed, scenarios, scientificMode: mode });
  // Como la app (adaptador `latch`), la evidencia de etapa se fija después de cada comando: el montaje a oscuras con el
  // láser encendido es un estado que la ruta deja atrás al cerrar.
  const nb0 = emptyF30Notebook();
  const cmd = (c: F30Command) => {
    const r = cmdF30(w, c);
    f30StageEvidence(w, nb0);
    return r;
  };
  const ids = idealRouteCommandsF30(() => w, cmd, (s) => runF30(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f30/route';
export { fillNotebookF30 } from '../practices/practice-f30/notebook-fill';
export { featuresF30, scanningF30, centerMmF30 } from '../simulation/f30-world/world';
