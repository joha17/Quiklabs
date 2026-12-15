/**
 * F20 — creación del mundo (protoboard, componentes, fuente con límite, multímetro y dos sensores de corriente) y
 * escenarios docentes.
 */
import type { F20Params, F20World } from '../../simulation/f20-world/types';
import { createF20World } from '../../simulation/f20-world/world';
import { PARTS_F20, buildObjectsF20, type F20Mode } from './definition';
import { DEFAULT_F20_PARAMS, curricularParams } from './params';
import type { F20Scenario } from './error-scenarios';

export interface PracticeF20Options {
  mode: F20Mode;
  seed: number;
  scenarios?: F20Scenario[];
  params?: Partial<F20Params>;
  /** 'CURRICULAR' (resistores exactos e instrumentos ideales) o 'REALISTIC' (tolerancias, contactos y cargas reales). */
  scientificMode?: F20Params['scientificMode'];
}

export function newPracticeF20World(opts: PracticeF20Options): F20World {
  let params: F20Params = { ...structuredClone(DEFAULT_F20_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF20World({ objects: buildObjectsF20(), parts: PARTS_F20, scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Tensiones de la ruta: 5,00 V para serie y paralelo (§8) y 10,0 V para la red mixta (banco concreto, §4). */
export const ROUTE_V_F20 = { low: 5, mixed: 10, limit: 0.5 };

export { DEFAULT_F20_PARAMS };
