/**
 * F23 — creación del mundo (carril con carro e imán, bobinas intercambiables en dos asientos, registrador con
 * voltímetro diferencial y codificador, caja de carga y óhmetro) y escenarios docentes.
 */
import type { F23Params, F23World } from '../../simulation/f23-world/types';
import { createF23World } from '../../simulation/f23-world/world';
import { buildObjectsF23, type F23Mode } from './definition';
import { DEFAULT_F23_PARAMS, curricularParams } from './params';
import type { F23Scenario } from './error-scenarios';

export interface PracticeF23Options {
  mode: F23Mode;
  seed: number;
  scenarios?: F23Scenario[];
  params?: Partial<F23Params>;
  /** 'CURRICULAR' (sin rozamiento ni ruido) o 'REALISTIC' (rozamiento, ruido, corrimientos y tolerancias). */
  scientificMode?: F23Params['scientificMode'];
}

export function newPracticeF23World(opts: PracticeF23Options): F23World {
  let params: F23Params = { ...structuredClone(DEFAULT_F23_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF23World({ objects: buildObjectsF23(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/**
 * Ruta: rapidez nominal de la mano (cm por paso lógico de 0,05 s: 2,5 cm ⇒ 0,5 m/s), doble (5 cm ⇒ 1,0 m/s), punto
 * donde la mano suelta el carro para la prueba de Lenz y tramo recorrido en cada pasada (cm de la mesada).
 */
export const ROUTE_F23 = { stepNominal: 2.5, stepDouble: 5, from: 80, to: 290, release: 140, rateHz: 1000, rangeIdx: 1, lenzLoad: 1 as const };

export { DEFAULT_F23_PARAMS };
