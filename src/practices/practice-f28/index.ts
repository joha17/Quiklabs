/**
 * F28 — creación del mundo (espectrómetro de red con lámpara de Hg, simulador solar con fibra, riel óptico con lámpara de
 * filamento o panel, luxómetro-radiómetro, polarizadores y filtro) y escenarios docentes.
 */
import type { F28Params, F28World } from '../../simulation/f28-world/types';
import { createF28World } from '../../simulation/f28-world/world';
import { buildObjectsF28, type F28Mode } from './definition';
import { DEFAULT_F28_PARAMS, curricularParams } from './params';
import type { F28Scenario } from './error-scenarios';

export interface PracticeF28Options {
  mode: F28Mode;
  seed: number;
  scenarios?: F28Scenario[];
  params?: Partial<F28Params>;
  /** 'CURRICULAR' (sin ruido ni corrimientos, polarizadores ideales) o 'REALISTIC' (instrumentos y elementos reales). */
  scientificMode?: F28Params['scientificMode'];
}

export function newPracticeF28World(opts: PracticeF28Options): F28World {
  let params: F28Params = { ...structuredClone(DEFAULT_F28_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF28World({ objects: buildObjectsF28(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Calibración con el Hg: espera de calentamiento (s), repeticiones del primer orden. */
export const ROUTE_HG_F28 = { warmS: 40, repeats: 3, slitUm: 100 };
/** Espectro solar: perfil, ganancia y líneas de Fraunhofer que se buscan en el primer orden. */
export const ROUTE_SOLAR_F28 = { profile: 'AM15' as const, gain: 10, lines: ['Ha', 'D', 'Hb'] as const };
/** Ley de la distancia: tensión (V), distancias del índice (cm desde el filamento), panel (cm). */
export const ROUTE_RAIL_F28 = { volts: 6, distCm: [20, 30, 40, 60, 80], panelCm: [18, 40], irrCm: 40 };
/** Polarizadores y filtros: posición del sensor (cm), ángulos del analizador (°), colores de filtro. */
export const ROUTE_OPTICS_F28 = { sensorCm: 40, angles: [0, 30, 60, 90], filters: ['red', 'green', 'blue'] as const };

export { DEFAULT_F28_PARAMS };
