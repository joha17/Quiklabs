/**
 * F30 — creación del mundo (carril óptico con láser, portamuestras con rendija simple o doble rendija, carro de la
 * pantalla con platina y fotodiodo, fotómetro con barrido, estuche, luces y cinta) y escenarios docentes.
 */
import type { F30Params, F30World } from '../../simulation/f30-world/types';
import { createF30World } from '../../simulation/f30-world/world';
import { buildObjectsF30, type F30Mode } from './definition';
import { DEFAULT_F30_PARAMS, curricularParams } from './params';
import type { F30Scenario } from './error-scenarios';

export interface PracticeF30Options {
  mode: F30Mode;
  seed: number;
  scenarios?: F30Scenario[];
  params?: Partial<F30Params>;
  /** 'CURRICULAR' (sin ruido, rendijas exactas) o 'REALISTIC' (ruido, desalineación, tolerancias y cero reales). */
  scientificMode?: F30Params['scientificMode'];
}

export function newPracticeF30World(opts: PracticeF30Options): F30World {
  let params: F30Params = { ...structuredClone(DEFAULT_F30_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF30World({ objects: buildObjectsF30(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Alineación: distancias (cm) de las dos lecturas del punto del haz con el portamuestras vacío. */
export const ROUTE_ALIGN_F30 = { near: 50, far: 250, maxIter: 6 };
/** Rendija simple: anchos del tambor (mm), distancia (cm) y órdenes de mínimos leídos en cada ancho. */
export const ROUTE_SINGLE_F30 = { widths: [0.1, 0.05], dCm: 200, orders: [[1, 2], [1]] as number[][] };
/** Doble rendija: configuraciones (par, fuente) a la distancia de trabajo y orden de los máximos. */
export const ROUTE_DOUBLE_F30 = { configs: [{ pair: 0, source: 'red' }, { pair: 1, source: 'red' }, { pair: 0, source: 'green' }] as Array<{ pair: number; source: 'red' | 'green' }>, dCm: 200, order: 3 };
/** Serie en distancia con P1 y el rojo (cm), además de la de 200 cm. */
export const ROUTE_DISTANCE_F30 = { dCm: [100, 150, 250] };
/** Barrido: paso (mm) y alcance (±mm). */
export const ROUTE_SCAN_F30 = { stepMm: 0.1, rangeMm: 40 };

export { DEFAULT_F30_PARAMS };
