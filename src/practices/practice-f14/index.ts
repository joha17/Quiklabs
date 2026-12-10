/**
 * F14 — creación del mundo (base con guía y carro, resorte, émbolo viscoso, motor con excéntrica y cubierta, topes,
 * cámara de posición con tarjeta, sensor de fuerza, acelerómetro y registrador) y escenarios docentes.
 */
import type { F14Params, F14World } from '../../simulation/f14-world/types';
import { createF14World } from '../../simulation/f14-world/world';
import { buildObjectsF14, type F14Mode } from './definition';
import { DEFAULT_F14_PARAMS, curricularParams } from './params';
import type { F14Scenario } from './error-scenarios';

export interface PracticeF14Options {
  mode: F14Mode;
  seed: number;
  scenarios?: F14Scenario[];
  params?: Partial<F14Params>;
  /** 'CURRICULAR' (oscilador ideal) o 'REALISTIC' (aire, dial sin calibrar y sensores reales). */
  scientificMode?: F14Params['scientificMode'];
}

export function newPracticeF14World(opts: PracticeF14Options): F14World {
  let params: F14Params = { ...structuredClone(DEFAULT_F14_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF14World({ objects: buildObjectsF14(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Desplazamientos de la calibración estática de k (cm): tres agarres. */
export const ROUTE_HOLDS_F14 = [2, 4, 6];
/** Suelta (cm) y registros: libre (crestas 1 y 11 = 10 ciclos), amortiguado (crestas 1 y 3) y regímenes. */
export const ROUTE_RUN_F14 = { pullCm: 5, freeS: 7.6, dampedS: 3.4, settleS: 3, crestA: 1, crestB: 11, dampedB: 3 };
/** Dial del ensayo amortiguado y del forzado (kg/s), y diales de los tres regímenes. */
export const ROUTE_DIAL_F14 = 0.4;
export const ROUTE_REGIMES_F14 = [1, 4, 6];
/** Barrido del forzado: frecuencias (Hz), espera al régimen estacionario y duración de cada registro (s). */
export const ROUTE_SWEEP_F14 = { freqs: [1.0, 1.3, 1.5, 1.6, 1.7, 1.9, 2.2], waitS: 6, recordS: 2.6, ampCm: 1 };

export { DEFAULT_F14_PARAMS };
