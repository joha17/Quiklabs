/**
 * F18 — creación del mundo (fuente-generador, tablero con conmutador y módulos, multímetro, osciloscopio, placas con
 * lámina, galga y vernier, batería y electrómetro con patrón) y escenarios docentes.
 */
import type { F18Params, F18World } from '../../simulation/f18-world/types';
import { createF18World } from '../../simulation/f18-world/world';
import { buildObjectsF18, type F18Mode } from './definition';
import { DEFAULT_F18_PARAMS, curricularParams } from './params';
import type { F18Scenario } from './error-scenarios';

export interface PracticeF18Options {
  mode: F18Mode;
  seed: number;
  scenarios?: F18Scenario[];
  params?: Partial<F18Params>;
  /** 'CURRICULAR' (componentes nominales, instrumentos ideales) o 'REALISTIC' (tolerancias, cargas, fugas y borde). */
  scientificMode?: F18Params['scientificMode'];
}

export function newPracticeF18World(opts: PracticeF18Options): F18World {
  let params: F18Params = { ...structuredClone(DEFAULT_F18_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF18World({ objects: buildObjectsF18(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Circuito de la ruta: fuente (V), escala del osciloscopio y espera de cada carga y descarga (s). */
export const ROUTE_RC_F18 = { V: 5, vdiv: 2, tdivLong: 1, tdivShort: 0.5, waitS: 11 };
/** Onda cuadrada suplementaria: 1 kΩ, 100 nF, 1 kHz, amplitud 2 V, 100 µs/div. */
export const ROUTE_SQUARE_F18 = { A: 2, hz: 1000, tdiv: 1e-4, vdiv: 1 };
/** Placas: separación de la ruta (mm en la escala del vernier) y espera antes de leer (s). */
export const ROUTE_PLATES_F18 = { gapMm: 4, waitS: 2 };

export { DEFAULT_F18_PARAMS };
