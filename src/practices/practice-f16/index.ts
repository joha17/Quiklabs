/**
 * F16 — creación del mundo (baño caliente con termómetro de referencia, baño de hielo, sondas, calorímetro, balanza,
 * probeta, bloques de aluminio y cobre, barras con fuente caliente, termopares y registrador) y escenarios docentes.
 */
import type { F16Params, F16World } from '../../simulation/f16-world/types';
import { createF16World } from '../../simulation/f16-world/world';
import { buildObjectsF16, type F16Mode } from './definition';
import { DEFAULT_F16_PARAMS, curricularParams } from './params';
import type { F16Scenario } from './error-scenarios';

export interface PracticeF16Options {
  mode: F16Mode;
  seed: number;
  scenarios?: F16Scenario[];
  params?: Partial<F16Params>;
  /** 'CURRICULAR' (calorímetro sin pérdidas, instrumentos ideales) o 'REALISTIC' (pérdidas declaradas e instrumentos reales). */
  scientificMode?: F16Params['scientificMode'];
}

export function newPracticeF16World(opts: PracticeF16Options): F16World {
  let params: F16Params = { ...structuredClone(DEFAULT_F16_PARAMS), ...(opts.params ?? {}) };
  if (opts.scientificMode === 'CURRICULAR') params = curricularParams(params);
  return createF16World({ objects: buildObjectsF16(), scenarios: opts.scenarios ?? [], mode: opts.mode }, opts.seed, params);
}

/** Baño a 80 °C; agua de cada mezcla (mL); altura de la punta de la sonda 1 (cm); golpes de agitador por tanda. */
export const ROUTE_MIX_F16 = { bathC: 80, waterMl: 200, tipCm: 2.5, strokes: 6, maxWaitS: 400 };
/** Termopares (cm desde el extremo metálico), intervalo de muestreo (s) y duración del registro (s). */
export const ROUTE_COND_F16 = { xs: [5, 12, 20], intervalS: 1, recordS: 300 };

export { DEFAULT_F16_PARAMS };
