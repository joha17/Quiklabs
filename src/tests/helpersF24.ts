/**
 * Ayudantes de prueba de F24: rutas del estudiante expresadas con los MISMOS comandos que la escena y el panel
 * accesible (nada de atajos del dominio). Sirven a las pruebas de integración, de repetición y a la demostración.
 */
import type { F24Command, F24DispatchResult } from '../simulation/f24-world/commands';
import type { F24Params, F24World, ReadingF24 } from '../simulation/f24-world/types';
import { dispatchF24, runF24For } from '../simulation/f24-world/world';
import { newPracticeF24World } from '../practices/practice-f24';
import type { F24Scenario } from '../practices/practice-f24/error-scenarios';
import { idealRouteCommandsF24, type RouteIdsF24 } from '../practices/practice-f24/route';
import { f24StageEvidence } from '../practices/practice-f24/evidence';
import { emptyF24Notebook } from '../practices/practice-f24/notebook';

export function worldF24(opts: { seed?: number; scenarios?: F24Scenario[]; params?: Partial<F24Params>; scientificMode?: F24Params['scientificMode'] } = {}): F24World {
  return newPracticeF24World({ mode: 'PRACTICE', seed: opts.seed ?? 124, scenarios: opts.scenarios, params: opts.params, scientificMode: opts.scientificMode });
}
export const cmdF24 = (w: F24World, c: F24Command): F24DispatchResult => dispatchF24(w, c);
export const runF24 = (w: F24World, s: number) => runF24For(w, s);
export const readingOfF24 = (w: F24World, r: F24DispatchResult): ReadingF24 => w.readings[r.id!];

/** Fija la evidencia de etapas como lo hace la aplicación (cada segundo) y la repetición (cada pocos pasos). */
export const latchF24 = (w: F24World) => void f24StageEvidence(w, emptyF24Notebook());

export interface IdealResultF24 {
  w: F24World;
  ids: RouteIdsF24;
}

/** Ruta ideal completa por comandos (la misma que sigue la demostración). Con `latch`, fija la evidencia en cada paso. */
export function idealRouteF24(seed = 124, scenarios: F24Scenario[] = [], mode?: F24Params['scientificMode'], start?: F24World, resume?: (w: F24World) => F24World, latch = false): IdealResultF24 {
  let w = start ?? worldF24({ seed, scenarios, scientificMode: mode });
  const ids = idealRouteCommandsF24(
    () => w,
    (c) => {
      const r = cmdF24(w, c);
      if (latch) latchF24(w);
      return r;
    },
    (s) => {
      runF24(w, s);
      if (latch) latchF24(w);
    },
    { resume: resume ? () => (w = resume(w)) : undefined },
  );
  return { w, ids };
}

export * from '../practices/practice-f24/route';
export { fillNotebookF24 } from '../practices/practice-f24/notebook-fill';
export { spinningF24, stoppedF24, kF24, fieldF24 } from '../simulation/f24-world/world';
