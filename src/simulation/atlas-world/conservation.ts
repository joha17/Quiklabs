/** Balances: cada modelo valida los suyos; aquí se comprueba además que ninguna cantidad sea NaN, Infinity o indefinida. */
import type { ModelState } from './types';

export function findInvalidNumbers(v: unknown, path = ''): string[] {
  if (typeof v === 'number') return Number.isFinite(v) ? [] : [path || 'value'];
  if (v === undefined || typeof v === 'function') return [path];
  if (Array.isArray(v)) return v.flatMap((x, i) => findInvalidNumbers(x, `${path}[${i}]`));
  if (v && typeof v === 'object') return Object.entries(v).flatMap(([k, x]) => findInvalidNumbers(x, path ? `${path}.${k}` : k));
  return [];
}

/** Diferencia relativa admisible en un balance numérico integrado con paso fijo. */
export const BALANCE_TOLERANCE = 1e-6;

export function balanceError(expected: number, actual: number): number {
  return Math.abs(expected - actual) / Math.max(1, Math.abs(expected));
}

export const isSerializable = (s: ModelState): boolean => findInvalidNumbers(s).length === 0;
