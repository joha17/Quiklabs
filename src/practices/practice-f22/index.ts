/**
 * F22 — creación del mundo (fuente y amperímetro, balanza magnética con soporte y placas, teslámetro, electroimán con
 * goniómetro, varilla, espira y sensor de fuerza y torque) y escenarios docentes.
 */
import type { F22Params, F22World } from '../../simulation/f22-world/types';
import { createF22World } from '../../simulation/f22-world/world';
import { buildObjectsF22, type F22Mode } from './definition';
import { DEFAULT_F22_PARAMS, curricularParams } from './params';
import type { F22Scenario } from './error-scenarios';

export interface PracticeF22Options {
  mode: F22Mode;
  seed: number;
  scenarios?: F22Scenario[];
  params?: Partial<F22Params>;
  /** 'CURRICULAR' (campo uniforme, sin ruido) o 'REALISTIC' (bordes del campo, ceros corridos y ruido). */
  scientificMode?: F22Params['scientificMode'];
}

export function newPracticeF22World(opts: PracticeF22Options): F22World {
  let params: F22Params = { ...structuredClone(DEFAULT_F22_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF22World({ objects: buildObjectsF22(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Serie F contra I (A, con la placa de 3 cm y 5 pares de imanes) y corriente de las series de L y de B. */
export const ROUTE_CURRENTS_F22 = [0.5, 1, 1.5, 2];
export const ROUTE_I_F22 = 2;
/** Placas de la serie F contra L y pares de imanes de la serie F contra B. */
export const ROUTE_PLATES_F22 = ['p1', 'p2', 'p3', 'p4'] as const;
export const ROUTE_MAGNETS_F22 = [2, 3, 4, 5];
/** Varilla: campo (T), corriente (A) y ángulos (°). Espira: campo, corriente y ángulos. */
export const ROUTE_ROD_F22 = { b: 0.3, i: 2, angles: [0, 30, 60, 90, 120] };
export const ROUTE_LOOP_F22 = { b: 0.2, i: 0.5, angles: [30, 60, 90] };

export { DEFAULT_F22_PARAMS };
