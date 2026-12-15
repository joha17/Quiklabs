/**
 * F21 — creación del mundo (brújula, bandeja e imán, tablero con pórtico y sonda Hall 1, bloque de acero, teslámetro,
 * inclinómetro con selector de sitio, marco de la bobina con sonda 2, carrete, termopar, amperímetro, inversor y fuente)
 * y escenarios docentes.
 */
import type { F21Params, F21World } from '../../simulation/f21-world/types';
import { createF21World } from '../../simulation/f21-world/world';
import { buildObjectsF21, type F21Mode } from './definition';
import { DEFAULT_F21_PARAMS, curricularParams } from './params';
import type { F21Scenario } from './error-scenarios';

export interface PracticeF21Options {
  mode: F21Mode;
  seed: number;
  scenarios?: F21Scenario[];
  params?: Partial<F21Params>;
  /** 'CURRICULAR' (instrumentos ideales) o 'REALISTIC' (corrimientos, ruido, retardo y fricción). */
  scientificMode?: F21Params['scientificMode'];
}

export function newPracticeF21World(opts: PracticeF21Options): F21World {
  let params: F21Params = { ...structuredClone(DEFAULT_F21_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF21World({ objects: buildObjectsF21(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Campo terrestre: brújula en la mesada, inclinómetro y tres componentes con la sonda 1 en un rincón de la cuadrícula. */
export const ROUTE_EARTH_F21 = { gx: -18, gy: -18, waitS: 20 };
/** Mapa: imán en el centro con el norte hacia +x; seis puntos a 12 cm y dos puntos del eje a 10 y 20 cm. */
export const ROUTE_MAP_F21 = {
  points: [[12, 0], [8.5, 8.5], [0, 12], [-8.5, 8.5], [-12, 0], [0, -12]] as Array<[number, number]>,
  axial: [10, 20],
};
/** Superposición: brújula en el eje del imán (este) a 15 y 20 cm. */
export const ROUTE_SUPER_F21 = { r: [15, 20], waitS: 25 };
/** Bobina: N = 10 para la serie en I (con I = 0 e invertida) y N = 5, 10, 15, 20 a 1,0 A. */
export const ROUTE_COIL_F21 = { nI: 10, currents: [0, 0.5, 1, 1.5, 2], reverse: 1, turns: [5, 10, 15, 20], iN: 1, settleS: 3, coolS: 20 };

export { DEFAULT_F21_PARAMS };
