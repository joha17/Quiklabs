/**
 * Parámetros de F23 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos y se congelan al crear el intento. Ningún valor configurado se presenta como «medición
 * real» (§1, parámetros `pending`).
 *
 * Imán de NdFeB Ø 2,5 × 5 cm (B_r ≈ 1,25 T): m = B_r·V/μ₀ ≈ 24,4 A·m², 184 g. Bobinas de cobre con devanado r 3,8–5,8 cm
 * y 6 cm de largo (factor de llenado 0,7): A = 200 vueltas (0,25 Ω, 2,8 mH), B y C = 400 vueltas (0,99 Ω, 11,3 mH,
 * L por la fórmula de Wheeler para bobinas multicapa). C es maciza (sin paso).
 */
import type { F23Params } from '../../simulation/f23-world/types';

const s12 = Math.sqrt(12);
const coil = (N: number, R: number, L: number, solid = false) => ({ N, R, L, r1: 0.038, r2: 0.058, len: 0.06, solid });

export const DEFAULT_F23_PARAMS: F23Params = {
  dtS: 0.05,
  subSteps: 50,
  scientificMode: 'REALISTIC',
  mu0: 1.25663706212e-6,
  gSI: 9.80665,
  magnet: { m: 24.4, len: 0.05, r: 0.0125, massKg: 0.184, dipoles: 16, keeperFactor: 0.04, chipLoss: 0.04 },
  cart: { massKg: 0.25, muRoll: 0.004, restitution: 0.35, handVmax: 2.5, handTauS: 0.05, hitSafe: 1.2, hitDanger: 2.0 },
  coils: { coilA: coil(200, 0.25, 0.0028), coilB: coil(400, 0.99, 0.0113), coilC: coil(400, 0.99, 0.0113, true) },
  radialNodes: 4,
  volt: { ranges: [0.2, 2, 20], bits: 16, noiseV: 0.0004, offsetV: 0.008, zin: 1e7, settleS: 0.5, gainSpread: 0.004 },
  encoder: { resCm: 0.01 },
  ohm: { resOhm: 0.001, leadOhm: 0.06, settleS: 1, spread: 0.02 },
  shortOhm: 0.01,
  rates: [100, 500, 1000, 2000, 5000],
  minSamplesPerLobe: 12,
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar).
  uB: { V: 0.0005, v: 0.002, ohm: 0.002, mass: 0.1 / s12 },
  calibration: {
    logger01: 'hypothetical', encoder01: 'verified', ohm01: 'verified', magnet01: 'pending', coilA: 'pending', coilB: 'pending', coilC: 'pending', cart01: 'verified',
  },
};

/** Variante curricular: sin rozamiento ni ruido, voltímetro sin corrimiento, bobinas con su R nominal. */
export function curricularParams(p: F23Params): F23Params {
  return {
    ...p, scientificMode: 'CURRICULAR', noiseFactor: 0,
    cart: { ...p.cart, muRoll: 0 }, volt: { ...p.volt, offsetV: 0, gainSpread: 0 }, ohm: { ...p.ohm, spread: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F23_TEACHER_RANGES = {
  magnetM: [5, 40],
  coilN: [50, 800],
  muRoll: [0, 0.02],
  handVmax: [0.5, 3],
} as const;

/**
 * Coherencia de una bobina configurada (F23-E33, para el docente): con el mismo devanado, R crece como N² y L como N².
 * Devuelve el desvío relativo de R/N² y L/N² frente a la bobina A; mayor que 25 % indica un diseño inconsistente.
 */
export function coilConsistency(p: F23Params, id: keyof F23Params['coils']): { r: number; l: number } {
  const a = p.coils.coilA;
  const c = p.coils[id];
  const k = (c.N / a.N) ** 2;
  return { r: c.R / (a.R * k) - 1, l: c.L / (a.L * k) - 1 };
}
