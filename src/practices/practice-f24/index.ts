/**
 * F24 — creación del mundo (generador de espira giratoria con manivela, imanes, escobillas, carga resistiva e
 * instrumentos) y escenarios docentes.
 */
import type { F24Params, F24World } from '../../simulation/f24-world/types';
import { createF24World } from '../../simulation/f24-world/world';
import { buildObjectsF24, type F24Mode } from './definition';
import { DEFAULT_F24_PARAMS, curricularParams } from './params';
import type { F24Scenario } from './error-scenarios';

export interface PracticeF24Options {
  mode: F24Mode;
  seed: number;
  scenarios?: F24Scenario[];
  params?: Partial<F24Params>;
  /** 'CURRICULAR' (campo exacto y pérdidas mínimas) o 'REALISTIC' (rozamientos, ruido y desvíos declarados). */
  scientificMode?: F24Params['scientificMode'];
}

export function newPracticeF24World(opts: PracticeF24Options): F24World {
  let params: F24Params = { ...structuredClone(DEFAULT_F24_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF24World({ objects: buildObjectsF24(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/**
 * Ruta: tres rapideces de manivela (0,5, 1,0 y 1,5 rev/s → rotor a 2,5, 5 y 7,5 Hz con el engranaje 5:1), la
 * comparación a 1,0 rev/s y la carga de 10 Ω para el balance de potencia.
 */
export const ROUTE_F24 = { speeds: [0.5, 1, 1.5], compare: 1, loadIdx: 3, settleS: 3 };

export { DEFAULT_F24_PARAMS };
