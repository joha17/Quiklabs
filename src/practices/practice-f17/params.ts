/**
 * Parámetros de F17 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (cargas, separación, tensión del papel) y se congelan al crear el intento. Ningún valor
 * configurado se presenta como «medición real».
 *
 * Oráculo del spec: q₁ = +10 nC, q₂ = −20 nC, r = 0,10 m → |F| = ke·|q₁q₂|/r² = 1,7975·10⁻⁴ N (atractiva); a 0,20 m,
 * 4,494·10⁻⁵ N. ke = 8,9875517923·10⁹ N·m²/C².
 */
import type { F17Params } from '../../simulation/f17-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F17_PARAMS: F17Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  ke: 8.9875517923e9,
  // Esferas de Ø 2 cm: el contacto es r = 2 cm. La inducción mutua corrige |F| ≈ 0,5 % a 10 cm (DECISIONES F17-2).
  sphereR: 0.01,
  beadR: 0.01,
  probeR: 0.006,
  rMinCm: 2,
  rMaxCm: 42,
  gen: { maxNc: 50, resNc: 0.1, biasMax: 0.015 },
  leakTauS: 7200,
  force: {
    ranges: [5e-4, 5e-3], res: [1e-7, 1e-6], offsetN: 6e-6, uncalScale: 1.05, noiseN: 5e-8, f0: 3, zeta: 0.08, rates: [1, 5, 20], knockN: 8e-6, tiltMax: 15,
  },
  calMassKg: 20e-6,
  g: 9.80665,
  driftRate: 0.05,
  driftMax: 1,
  rulerResCm: 0.1,
  rulerGapCm: 0.5,
  caliperResCm: 0.01,
  probe: { rangeN: 5e-4, resN: 1e-7, offsetN: 3e-6, noiseN: 3e-8, settleS: 1.5 },
  electrometer: { resV: 1, rangeV: 5000, floatV: 80, settleS: 1 },
  supply: { maxV: 15, safeV: 12, resV: 0.01 },
  meter: { resV: 0.01, offsetV: 0.02, noiseV: 0.003, transientS: 2 },
  paper: { w: 50, h: 35, step: 0.5 },
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento (+ entrega del generador y deriva).
  uB: {
    chargeNc: 0.1 / s12 + 0.1, rulerCm: 0.1 / s12 + 0.05, forceMn: 1e-4 / s12 + 2e-4, probeMn: 1e-4 / s12 + 1e-4, potentialV: 1 / s12, voltageV: 0.01 / s12 + 0.005,
    supplyV: 0.01 / s12,
  },
  calibration: {
    gen01: 'hypothetical', force01: 'pending', calmass01: 'verified', ruler01: 'verified', caliper01: 'verified', probemeter01: 'pending', electrometer01: 'pending',
    source01: 'verified', meter01: 'pending', paper01: 'hypothetical', ke: 'verified',
  },
};

/** Variante curricular: cargas puntuales exactas, sin fugas, ruido, corrimientos, error de entrega ni de escala. */
export function curricularParams(p: F17Params): F17Params {
  return {
    ...p, scientificMode: 'CURRICULAR', noiseFactor: 0, leakTauS: 0,
    gen: { ...p.gen, biasMax: 0 },
    force: { ...p.force, offsetN: 0, uncalScale: 1, zeta: 0.3 },
    probe: { ...p.probe, offsetN: 0 },
    meter: { ...p.meter, offsetV: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F17_TEACHER_RANGES = {
  q1Nc: [-50, 50],
  q2Nc: [-50, 50],
  rCm: [5, 40],
  paperV: [1, 12],
} as const;
