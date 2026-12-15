/**
 * Parámetros de F19 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (tensión máxima, límite de corriente, resistencia del voltímetro y del amperímetro,
 * temperatura de la sala, tolerancia) y se congelan al crear el intento. Ningún valor configurado se presenta como
 * «medición real».
 *
 * Resistores de 10, 50 y 100 Ω ± 5 %, 0,5 W. Lámpara de 6 V / 0,15 A: R(6 V) = 40 Ω y, con α = 0,0045 1/K y el
 * filamento a 2600 °C, R₂₀ = 40/(1 + 0,0045·2580) = 3,17 Ω. Fuente de 0–12 V con límite de 0,1–1 A (0,5 A al inicio).
 * Multímetros: voltímetro de 1 MΩ, derivaciones de 0,05 Ω (2 A) y 1 Ω (200 mA, fusible de 0,4 A).
 */
import type { F19Params } from '../../simulation/f19-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F19_PARAMS: F19Params = {
  dtS: 0.05,
  substeps: 10,
  scientificMode: 'REALISTIC',
  ambientC: 20,
  supply: { vMax: 12, iLimDefault: 0.5, iLimMin: 0.1, iLimMax: 1, leadOhm: 0.05, needleV: 15, needleA: 1, needleRes: 0.2, tiltBias: 0.03, gapCm: 0.3 },
  resistor: { values: [10, 50, 100], tolPct: 5, pMax: 0.5, alpha: 2e-4, rth: 150, cth: 0.067, driftC: 150, burnC: 220 },
  lamp: { r20: 3.1716, alpha: 0.0045, hotC: 2600, vRated: 6, iRated: 0.15, kCond: 1e-4, cth: 1e-4 },
  meter: { rinV: 1e6, shuntA2: 0.05, shuntmA: 1, iOhm200: 1e-3, iOhm2k: 1e-4, leadOhm: 0.3, fuseA: 0.4, gainSpread: 0.012, offA: 0.00015, noiseCounts: 1, counts: 2000 },
  contact: { ok: 0.005, looseMin: 0.5, looseMax: 30 },
  ref: { v: 1, r: 10 },
  thermo: { resC: 0.1, offsetC: 0.6, tauS: 2, legFrac: 0.35 },
  jumperOhm: 0.01,
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media cuenta rectangular + exactitud de cada instrumento (relativas en V, A y Ω).
  uB: { volt: 0.005, amp: 0.008, ohm: 0.008, thermoC: 0.1 / s12 + 0.3, supplyV: 0.2 / s12 + 0.2 },
  calibration: {
    mm1: 'pending', mm2: 'pending', ref01: 'verified', ps01: 'hypothetical', thermo01: 'pending', r10: 'hypothetical', r50: 'hypothetical', r100: 'hypothetical',
    lamp: 'hypothetical', board01: 'verified',
  },
};

/** Variante curricular: resistores al valor rotulado y sin α, instrumentos sin error de escala ni cero, sin ruido. */
export function curricularParams(p: F19Params): F19Params {
  return {
    ...p, scientificMode: 'CURRICULAR', noiseFactor: 0,
    meter: { ...p.meter, gainSpread: 0, offA: 0 }, thermo: { ...p.thermo, offsetC: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F19_TEACHER_RANGES = {
  vMax: [0, 12],
  iLim: [0.1, 1],
  rinV: [1e5, 1e7],
  shuntA: [0.001, 1],
  ambientC: [15, 35],
  tolPct: [1, 10],
} as const;
