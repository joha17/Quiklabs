/**
 * Ayudantes de prueba de F22: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F22Command, F22DispatchResult } from '../simulation/f22-world/commands';
import type { F22Params, F22World, ReadingF22 } from '../simulation/f22-world/types';
import { dispatchF22, runF22For } from '../simulation/f22-world/world';
import { newPracticeF22World } from '../practices/practice-f22';
import type { F22Scenario } from '../practices/practice-f22/error-scenarios';
import { idealRouteCommandsF22, type RouteIdsF22 } from '../practices/practice-f22/route';
import { f22StageEvidence } from '../practices/practice-f22/evidence';
import { emptyF22Notebook } from '../practices/practice-f22/notebook';

export function worldF22(opts: { seed?: number; scenarios?: F22Scenario[]; params?: Partial<F22Params>; scientificMode?: F22Params['scientificMode'] } = {}): F22World {
  return newPracticeF22World({ mode: 'PRACTICE', seed: opts.seed ?? 122, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF22 = (w: F22World, c: F22Command): F22DispatchResult => dispatchF22(w, c);
export const runF22 = (w: F22World, s: number) => runF22For(w, s);
export const readingOfF22 = (w: F22World, r: F22DispatchResult): ReadingF22 => w.readings[r.id!];

export interface IdealResultF22 {
  w: F22World;
  ids: RouteIdsF22;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). */
export function idealRouteF22(seed = 122, scenarios: F22Scenario[] = [], mode?: F22Params['scientificMode'], start?: F22World, resume?: (w: F22World) => F22World): IdealResultF22 {
  let w = start ?? worldF22({ seed, scenarios, scientificMode: mode });
  const nb0 = emptyF22Notebook();
  // Como la app y la repetición: la evidencia se fija después de cada comando.
  const latched = (c: F22Command) => {
    const r = cmdF22(w, c);
    f22StageEvidence(w, nb0);
    return r;
  };
  const ids = idealRouteCommandsF22(() => w, latched, (s) => runF22(w, s), { resume: resume ? () => (w = resume(w)) : undefined });
  return { w, ids };
}

export * from '../practices/practice-f22/route';
export { fillNotebookF22 } from '../practices/practice-f22/notebook-fill';
export { bGapF22, plateForceF22, rodForceF22, loopTorqueF22, circuitF22, currentOnF22, wireDzF22, contactF22 } from '../simulation/f22-world/world';
