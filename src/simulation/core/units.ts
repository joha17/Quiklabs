/** Unidades de tiempo biológico y de longitud del atlas. Funciones puras: el texto lo pone la interfaz. */
import type { BioUnit } from '../atlas-world/types';

const SECONDS: Record<Exclude<BioUnit, 'ev'>, number> = { ms: 1e-3, s: 1, min: 60, h: 3600, d: 86_400, wk: 604_800, mo: 2_629_800 };

/** Segundos biológicos; `null` cuando el modelo usa tiempo didáctico sin escala física. */
export const bioSeconds = (bt: number, unit: BioUnit): number | null => (unit === 'ev' || !Number.isFinite(bt) ? null : bt * SECONDS[unit]);

export interface Quantity { value: number; unit: string; digits: number }

const STEPS: Array<[number, string, number]> = [[31_557_600, 'yr', 1], [2_629_800, 'mo', 1], [86_400, 'd', 1], [3600, 'h', 1], [60, 'min', 1], [1, 's', 1], [1e-3, 'ms', 2], [0, 'us', 0]];

/** Expresa un tiempo en la unidad que da un número cómodo de leer. */
export function niceTime(seconds: number): Quantity {
  const a = Math.abs(seconds);
  if (a === 0) return { value: 0, unit: 's', digits: 0 };
  const [k, unit, digits] = STEPS.find(([min]) => a >= min)!;
  const value = seconds / (k || 1e-6);
  return { value, unit, digits: Math.abs(value) >= 100 ? 0 : Math.min(digits, Math.abs(value) >= 10 ? 1 : 2) };
}

const LENGTHS: Array<[number, string]> = [[1, 'm'], [1e-2, 'cm'], [1e-3, 'mm'], [1e-6, 'um'], [0, 'nm']];

export function niceLength(m: number): Quantity {
  const [k, unit] = LENGTHS.find(([min]) => m >= min * 0.9999)!;
  const value = m / (k || 1e-9);
  return { value, unit, digits: value < 10 && Math.abs(value - Math.round(value)) > 0.01 ? 1 : 0 };
}

/** Mayor longitud de la serie 1-2-5 que cabe en `max` metros. */
export function roundLength(max: number): number {
  if (!(max > 0) || !Number.isFinite(max)) return 0;
  const p = 10 ** Math.floor(Math.log10(max));
  const k = max / p;
  return (k >= 5 ? 5 : k >= 2 ? 2 : 1) * p;
}
