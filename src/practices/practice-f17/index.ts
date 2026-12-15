/**
 * F17 — creación del mundo (generador de carga, banco de Coulomb con sensor de fuerza, tablero de campo con sonda y
 * electrómetro, papel conductor con fuente y voltímetro) y escenarios docentes.
 */
import type { F17Params, F17World } from '../../simulation/f17-world/types';
import { createF17World } from '../../simulation/f17-world/world';
import { buildObjectsF17, type F17Mode } from './definition';
import { DEFAULT_F17_PARAMS, curricularParams } from './params';
import type { F17Scenario } from './error-scenarios';

export interface PracticeF17Options {
  mode: F17Mode;
  seed: number;
  scenarios?: F17Scenario[];
  params?: Partial<F17Params>;
  /** 'CURRICULAR' (cargas puntuales exactas, sin fugas ni ruido) o 'REALISTIC' (esferas conductoras y sensores reales). */
  scientificMode?: F17Params['scientificMode'];
}

export function newPracticeF17World(opts: PracticeF17Options): F17World {
  let params: F17Params = { ...structuredClone(DEFAULT_F17_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF17World({ objects: buildObjectsF17(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Banco de Coulomb: posición del carro al cargar (cm), serie de posiciones (cm), repeticiones a 10 cm y espera tras mover (s). */
export const ROUTE_COULOMB_F17 = { chargeRail: 30, rails: [30, 20, 15, 12, 10, 8], repeatAt: 10, repeatAway: 11, waitS: 5 };
/** Tablero: punto P de la sonda y punto Q del electrómetro (cm del tablero). */
export const ROUTE_BOARD_F17 = { probe: { gx: 25, gy: 8 }, vprobe: { gx: 25, gy: 24 }, settleS: 2 };
/** Papel: tensión de la fuente (V), puntos del eje (cm) y dos puntos fuera del eje. */
export const ROUTE_MAP_F17 = {
  v: 5,
  points: [[17.5, 17.5], [20, 17.5], [22.5, 17.5], [25, 17.5], [27.5, 17.5], [30, 17.5], [32.5, 17.5], [25, 10], [25, 25]] as Array<[number, number]>,
  zeroAt: [25, 2] as [number, number],
};

export { DEFAULT_F17_PARAMS };
