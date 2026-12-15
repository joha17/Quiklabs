/**
 * Regímenes de F14 (§3): subamortiguado (ζ < 1, oscila con envolvente exponencial), crítico (ζ = 1, (A + B t)e^(−ω₀t))
 * y sobreamortiguado (ζ > 1, suma de dos exponenciales). El forzado estacionario vale para el modelo lineal: un golpe
 * contra los topes lo invalida.
 */
export type DampingClass = 'under' | 'critical' | 'over';

export const DAMPING_CLASSES: DampingClass[] = ['under', 'critical', 'over'];

/** Clase teórica según ζ (con una banda de ±3 % alrededor del crítico). */
export function classOfZeta(zeta: number): DampingClass | null {
  if (!Number.isFinite(zeta) || zeta < 0) return null;
  if (zeta < 0.97) return 'under';
  if (zeta <= 1.03) return 'critical';
  return 'over';
}

/** Constantes de tiempo (s) que hay que esperar para considerar estacionario el forzado: 5·(2m/b). */
export const STEADY_TAUS = 5;

/** Banderas que invalidan un registro para el modelo lineal. */
export const INVALID_RUN = ['UNPLUGGED', 'CLIPPED', 'OCCLUDED', 'IMPACT', 'POST_IMPACT', 'CONFIG_CHANGED', 'B_CHANGED', 'DRIFT', 'ALIASED', 'FORCED_START'];
