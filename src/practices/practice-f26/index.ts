/**
 * F26 — creación del mundo (fuente, tablero LC con S1, S2 y barrera de descarga, capacitores y bobinas enchufables,
 * multímetro LCR, osciloscopio con punta y pinza de corriente) y escenarios docentes.
 */
import type { F26Params, F26World } from '../../simulation/f26-world/types';
import { createF26World } from '../../simulation/f26-world/world';
import { buildObjectsF26, type F26Mode } from './definition';
import { DEFAULT_F26_PARAMS, curricularParams } from './params';
import type { F26Scenario } from './error-scenarios';

export interface PracticeF26Options {
  mode: F26Mode;
  seed: number;
  scenarios?: F26Scenario[];
  params?: Partial<F26Params>;
  /** 'CURRICULAR' (componentes nominales, instrumentos ideales) o 'REALISTIC' (tolerancias, fugas, cargas, ruido). */
  scientificMode?: F26Params['scientificMode'];
}

export function newPracticeF26World(opts: PracticeF26Options): F26World {
  let params: F26Params = { ...structuredClone(DEFAULT_F26_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF26World({ objects: buildObjectsF26(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/**
 * Ensayos de la ruta: tensión de carga, escalas y base de tiempo de cada configuración. El CH1 dispara en bajada al
 * 80 % de la tensión de carga (justo después de cerrar S2).
 */
export const ROUTE_F26 = {
  V: 5,
  vdiv1: 2,
  vdiv2: 0.05,
  trials: [
    { cap: 'c100u', ind: 'l100m', tdiv: 0.01, cycles: 3 },
    { cap: 'c47u', ind: 'l100m', tdiv: 0.01, cycles: 4 },
    { cap: 'c100u', ind: 'l220m', tdiv: 0.02, cycles: 3 },
  ],
} as const;

export { DEFAULT_F26_PARAMS };
