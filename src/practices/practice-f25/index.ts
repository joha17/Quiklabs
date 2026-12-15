/**
 * F25 — creación del mundo (fuente-generador, tablero con conmutador y módulos, multímetro, osciloscopio, placas con
 * lámina, galga y vernier, batería y electrómetro con patrón) y escenarios docentes.
 */
import type { F25Params, F25World } from '../../simulation/f25-world/types';
import { createF25World } from '../../simulation/f25-world/world';
import { buildObjectsF25, type F25Mode } from './definition';
import { DEFAULT_F25_PARAMS, curricularParams } from './params';
import type { F25Scenario } from './error-scenarios';

export interface PracticeF25Options {
  mode: F25Mode;
  seed: number;
  scenarios?: F25Scenario[];
  params?: Partial<F25Params>;
  /** 'CURRICULAR' (componentes nominales, instrumentos ideales) o 'REALISTIC' (tolerancias, cargas, fugas y borde). */
  scientificMode?: F25Params['scientificMode'];
}

export function newPracticeF25World(opts: PracticeF25Options): F25World {
  let params: F25Params = { ...structuredClone(DEFAULT_F25_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF25World({ objects: buildObjectsF25(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Circuito de la ruta: fuente (V), escala del osciloscopio y espera de cada carga y descarga (s). */
export const ROUTE_RC_F25 = { V: 5, vdiv: 2, tdivLong: 1, tdivShort: 0.5, waitS: 11 };
/** Onda cuadrada suplementaria: 1 kΩ, 100 nF, 1 kHz, amplitud 2 V, 100 µs/div. */
export const ROUTE_SQUARE_F25 = { A: 2, hz: 1000, tdiv: 1e-4, vdiv: 1 };
/** Placas: separación de la ruta (mm en la escala del vernier) y espera antes de leer (s). */
export const ROUTE_PLATES_F25 = { gapMm: 4, waitS: 2 };

export { DEFAULT_F25_PARAMS };
