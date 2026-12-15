/**
 * F15 — creación del mundo (cuerda con excitador, tensor y dinamómetro, sensores ópticos, balanza, tubo acústico con
 * altavoz, micrófono, termómetro y calefactor, diapasones y registrador) y escenarios docentes.
 */
import type { F15Params, F15World } from '../../simulation/f15-world/types';
import { createF15World } from '../../simulation/f15-world/world';
import { buildObjectsF15, type F15Mode } from './definition';
import { DEFAULT_F15_PARAMS, curricularParams } from './params';
import type { F15Scenario } from './error-scenarios';

export interface PracticeF15Options {
  mode: F15Mode;
  seed: number;
  scenarios?: F15Scenario[];
  params?: Partial<F15Params>;
  /** 'CURRICULAR' (cuerda casi ideal, c lineal) o 'REALISTIC' (pérdidas, c con √T y sensores reales). */
  scientificMode?: F15Params['scientificMode'];
}

export function newPracticeF15World(opts: PracticeF15Options): F15World {
  let params: F15Params = { ...structuredClone(DEFAULT_F15_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF15World({ objects: buildObjectsF15(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Tensión de la ruta (N), posiciones de los sensores para el pulso (cm desde el excitador) y amplitud del pulso (mm). */
export const ROUTE_TENSION_F15 = 20;
export const ROUTE_PULSE_F15 = { s1Cm: 60, s2Cm: 140, mm: 6, rateHz: 8000 };
/** Modos estacionarios de la ruta, espera al estacionario y duración del registro (s). */
export const ROUTE_MODES_F15 = { modes: [3, 4, 5], waitS: 6, recordS: 0.6, ampMm: 0.3, rateHz: 2000 };
/** Tubo: micrófono a dos distancias (cm desde la boca), calentamiento (°C sobre la sala). */
export const ROUTE_TUBE_F15 = { micA: 40, micB: 120, rateHz: 16000, heatC: 8 };
/** Diapasones: jinete (mm), registros de cada uno solo y de los dos, máximos de la envolvente. */
export const ROUTE_FORKS_F15 = { riderMm: 5, soloS: 0.5, beatS: 2.6, maxA: 1, maxB: 9, rateHz: 4000 };

export { DEFAULT_F15_PARAMS };
