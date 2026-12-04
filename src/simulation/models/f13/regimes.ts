/**
 * Regímenes de validez de F13 (§3): el MAS del resorte vale para un resorte lineal (sin pasar el límite elástico) con
 * amortiguamiento débil; con la aleta el movimiento es amortiguado y no se describe con x = A cos(ωt + φ). El péndulo
 * de ángulo pequeño vale por debajo de ~10° (error < 0,2 %); a más amplitud hay que usar el periodo exacto.
 */
export type ShmRegime = 'shm' | 'damped' | 'invalid';

const INVALID = ['UNPLUGGED', 'NEAR', 'CLIPPED', 'OCCLUDED', 'FALSE_ECHO', 'PUSHED', 'JOLT', 'POST_IMPACT', 'CONFIG_CHANGED', 'SWAY', 'DRIFT', 'LOW_RATE'];

export function classifyRun(flags: string[]): ShmRegime {
  if (flags.some((f) => INVALID.includes(f))) return 'invalid';
  return flags.includes('DAMPED') ? 'damped' : 'shm';
}

/** Amplitud (°) por debajo de la cual T₀ = 2π√(L/g) se aparta menos de 0,2 % del periodo exacto. */
export const SMALL_ANGLE_DEG = 10;
/** Amplitud (°) desde la cual la libreta exige el periodo de gran amplitud. */
export const LARGE_ANGLE_DEG = 30;
/** Factor de calidad bajo el cual el resorte se declara amortiguado (no MAS). */
export const SHM_MIN_Q = 30;
