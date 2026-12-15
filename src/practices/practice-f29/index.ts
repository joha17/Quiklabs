/**
 * F29 — creación del mundo (mesa de rayos con fuente, plataforma giratoria, espejo plano, bloque semicircular y
 * fotómetro; banco de espejos con espejos cóncavo y convexo, objeto luminoso y media pantalla) y escenarios docentes.
 */
import type { F29Params, F29World } from '../../simulation/f29-world/types';
import { createF29World } from '../../simulation/f29-world/world';
import { buildObjectsF29, type F29Mode } from './definition';
import { DEFAULT_F29_PARAMS, curricularParams } from './params';
import type { F29Scenario } from './error-scenarios';

export interface PracticeF29Options {
  mode: F29Mode;
  seed: number;
  scenarios?: F29Scenario[];
  params?: Partial<F29Params>;
  /** 'CURRICULAR' (n = 1,500, espejos ideales) o 'REALISTIC' (tolerancias del lote, pérdidas y ruido). */
  scientificMode?: F29Params['scientificMode'];
}

export function newPracticeF29World(opts: PracticeF29Options): F29World {
  let params: F29Params = { ...structuredClone(DEFAULT_F29_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF29World({ objects: buildObjectsF29(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Giros del disco para la reflexión y la refracción (°), y el de Fresnel. */
export const ROUTE_REFLECT_F29 = [20, 40, 60];
export const ROUTE_REFRACT_F29 = [20, 40, 60];
export const ROUTE_FRESNEL_F29 = 40;
/** Banco: índice del carro del espejo (cm) y distancias objeto–polo (cm) de las tres filas; distancia del convexo. */
export const ROUTE_BENCH_F29 = { mirrorS: 10, doCm: [40, 50, 60], convexDo: 40 };

export { DEFAULT_F29_PARAMS };
