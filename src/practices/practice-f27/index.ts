/**
 * F27 — creación del mundo (generador, protoboard con módulos, osciloscopio, medidor LCR y multímetro) y escenarios.
 */
import type { F27Params, F27World } from '../../simulation/f27-world/types';
import { createF27World } from '../../simulation/f27-world/world';
import { buildObjectsF27, type F27Mode } from './definition';
import { DEFAULT_F27_PARAMS, curricularParams } from './params';
import type { F27Scenario } from './error-scenarios';

export interface PracticeF27Options {
  mode: F27Mode;
  seed: number;
  scenarios?: F27Scenario[];
  params?: Partial<F27Params>;
  /** 'CURRICULAR' (componentes ideales) o 'REALISTIC' (tolerancias, bobina con resistencia, saturación, ruido). */
  scientificMode?: F27Params['scientificMode'];
}

export function newPracticeF27World(opts: PracticeF27Options): F27World {
  let params: F27Params = { ...structuredClone(DEFAULT_F27_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF27World({ objects: buildObjectsF27(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Barrido de la ruta: amplitud del generador (Vpp), escalas y frecuencias como fracción de la f₀ predicha. */
export const ROUTE_SWEEP_F27 = { vpp: 4, vdiv1: 1, vdiv2: 0.5, fractions: [0.62, 0.8, 0.9, 0.95, 1, 1.05, 1.11, 1.25, 1.5] };
/** Transitorio: cuadrada de 50 Hz, 4 Vpp, 0,2 ms/div. */
export const ROUTE_STEP_F27 = { vpp: 4, hz: 50, tdiv: 2e-4, vdiv: 0.5 };

export { DEFAULT_F27_PARAMS };
