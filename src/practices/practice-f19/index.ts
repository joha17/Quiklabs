/**
 * F19 — creación del mundo (protoboard, fuente con límite de corriente, bandeja con tres resistores y la lámpara,
 * dos multímetros, patrón de 1 V y termopar) y escenarios docentes.
 */
import type { F19Params, F19World } from '../../simulation/f19-world/types';
import { createF19World } from '../../simulation/f19-world/world';
import { buildObjectsF19, type F19Mode } from './definition';
import { DEFAULT_F19_PARAMS, curricularParams } from './params';
import type { F19Scenario } from './error-scenarios';

export interface PracticeF19Options {
  mode: F19Mode;
  seed: number;
  scenarios?: F19Scenario[];
  params?: Partial<F19Params>;
  /** 'CURRICULAR' (valores rotulados, sin α en los resistores, instrumentos ideales) o 'REALISTIC' (tolerancias, α, escala y cero de los multímetros). */
  scientificMode?: F19Params['scientificMode'];
}

export function newPracticeF19World(opts: PracticeF19Options): F19World {
  let params: F19Params = { ...structuredClone(DEFAULT_F19_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF19World({ objects: buildObjectsF19(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Ruta: tensiones de la fuente (V) para cada curva, espera tras cada cambio (s) y calentamiento antes de leer el termopar (s). */
export const ROUTE_F19 = {
  curve: { comp: 'r100' as const, volts: [1, 2, 3, 4, 5] },
  second: { comp: 'r50' as const, volts: [1, 1.5, 2, 2.5, 3.5] },
  lamp: { volts: [1.5, 2, 3, 4, 5, 6] },
  settleS: 0.6,
  lampSettleS: 3,
  heatS: 40,
  legs: { a: 'c8', b: 'c12' },
};

export { DEFAULT_F19_PARAMS };
