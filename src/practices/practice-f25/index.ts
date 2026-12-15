/**
 * F25 — creación del mundo (fuente, tablero con conmutador y zócalos, módulos de resistores, bobinas, diodo y sensor de
 * corriente, multímetro y osciloscopio con sonda diferencial y sonda de corriente) y escenarios docentes.
 */
import type { F25Params, F25World } from '../../simulation/f25-world/types';
import { createF25World } from '../../simulation/f25-world/world';
import { buildObjectsF25, type F25Mode } from './definition';
import { DEFAULT_F25_PARAMS, curricularParams } from './params';
import type { F25Scenario } from './error-scenarios';

export interface PracticeF25Options {
  mode: F25Mode;
  seed: number;
  scenarios?: F25Scenario[];
  params?: Partial<F25Params>;
  /** 'CURRICULAR' (componentes nominales, instrumentos ideales) o 'REALISTIC' (tolerancias, cargas y ruido). */
  scientificMode?: F25Params['scientificMode'];
}

export function newPracticeF25World(opts: PracticeF25Options): F25World {
  let params: F25Params = { ...structuredClone(DEFAULT_F25_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF25World({ objects: buildObjectsF25(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/**
 * Circuito de la ruta: tensión máxima de la fuente (V; se baja si el rango del sensor no alcanza), escalas del
 * osciloscopio (5 V/div, 0,5 A/div, 50 ms/div: ventana de 0,5 s ≈ 10τ con 25 muestras por τ) y ensayos de ascenso.
 */
export const ROUTE_RL_F25 = { V: 10, vdiv: 5, adiv: 0.5, tdiv: 0.05, tdivShort: 0.02, trials: 3 };

export { DEFAULT_F25_PARAMS };
