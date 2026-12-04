/**
 * F13 — creación del mundo (resorte con portamasas, discos y aleta; detector de movimiento con gato, protección y placa
 * de referencia; registrador; balanza; péndulo con transportador, regla y fotopuerta) y escenarios docentes.
 */
import type { F13Params, F13World } from '../../simulation/f13-world/types';
import { createF13World } from '../../simulation/f13-world/world';
import { buildObjectsF13, type F13Mode } from './definition';
import { DEFAULT_F13_PARAMS, curricularParams } from './params';
import type { F13Scenario } from './error-scenarios';

export interface PracticeF13Options {
  mode: F13Mode;
  seed: number;
  scenarios?: F13Scenario[];
  params?: Partial<F13Params>;
  /** 'CURRICULAR' (MAS ideal) o 'REALISTIC' (pérdidas, masa del resorte y sensores reales). */
  scientificMode?: F13Params['scientificMode'];
}

export function newPracticeF13World(opts: PracticeF13Options): F13World {
  let params: F13Params = { ...structuredClone(DEFAULT_F13_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF13World({ objects: buildObjectsF13(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Discos de la ruta para las tres masas (portamasas + 1, 2 y 3 discos: 100, 150 y 200 g). */
export const ROUTE_DISKS_F13 = [1, 2, 3];
/** Desplazamiento de la suelta (cm), espera y duración del registro (s), y crestas leídas (N = 10 ciclos). */
export const ROUTE_RUN_F13 = { pullCm: 4, waitS: 0.3, recordS: 5.5, crestA: 1, crestB: 11 };
/** Filas del péndulo: longitud (cm) y amplitud (°). Primero las largas; se acorta antes de subir la fotopuerta. */
export const ROUTE_PENDULUM_F13: Array<{ cm: number; deg: number }> = [
  { cm: 100, deg: 5 },
  { cm: 100, deg: 60 },
  { cm: 50, deg: 5 },
  { cm: 50, deg: 60 },
];

export { DEFAULT_F13_PARAMS };
