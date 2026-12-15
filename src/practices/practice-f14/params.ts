/**
 * Parámetros de F14 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (m, k, recorrido, amortiguamiento del aire) y se congelan al crear el intento. Ningún
 * valor configurado se presenta como «medición real».
 *
 * Con m = 0,20 kg y k = 20 N/m: ω₀ = 10 rad/s (f₀ = 1,59 Hz) y b_c = 2√(km) = 4 kg/s. El dial del émbolo llega a 6 kg/s
 * para cubrir los tres regímenes (la especificación proponía 0–2 kg/s, que no alcanza el crítico: DECISIONES F14-6).
 * Una excéntrica de 1 cm da F₀ = k·a = 0,20 N.
 */
import type { F14Params } from '../../simulation/f14-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F14_PARAMS: F14Params = {
  dtS: 0.05,
  subSteps: 10,
  scientificMode: 'REALISTIC',
  m: 0.2,
  k: 20,
  bAir: 0.004,
  dialMax: 6,
  dialStep: 0.01,
  dialSpread: 0.08,
  travel: 0.2,
  railHalf: 0.3,
  restitution: 0.5,
  hardImpactV: 0.4,
  ampMaxCm: 5,
  freqMax: 5,
  freqSafe: 4,
  rampS: 1,
  camera: { ranges: [0.05, 0.15], resM: [0.0001, 0.0003], noiseM: 0.0002, settleS: 1, offsetM: 0.006, uncalScale: 1.03 },
  rates: [10, 25, 50, 100],
  force: { rangeN: 2, resN: 0.001, noiseN: 0.002, offsetN: 0.04, settleS: 1 },
  dialResKgS: 0.05,
  dialGapCm: 0.6,
  dialArcCm: 1.96,
  encoderOffsetDeg: 0,
  driftMaxCm: 1,
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento.
  uB: { cameraM: 0.0003 / s12, forceN: 0.001 / s12 + 0.002, dialKgS: 0.05 / s12, encoderHz: 0.01 / s12 },
  calibration: {
    camera01: 'pending', force01: 'hypothetical', logger01: 'hypothetical', damper01: 'pending', motor01: 'verified',
    m: 'verified', k: 'hypothetical', bAir: 'hypothetical', travel: 'hypothetical', F0: 'hypothetical',
  },
};

/** Variante curricular ideal: sin aire ni ruido, dial exacto y sensores sin corrimientos. */
export function curricularParams(p: F14Params): F14Params {
  return {
    ...p, scientificMode: 'CURRICULAR', bAir: 0, noiseFactor: 0, dialSpread: 0, camera: { ...p.camera, uncalScale: 1, offsetM: 0 }, force: { ...p.force, offsetN: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F14_TEACHER_RANGES = {
  m: [0.05, 0.5],
  k: [5, 80],
  bAir: [0, 0.05],
  travel: [0.1, 0.3],
  ampCm: [0, 5],
  freq: [0.2, 4],
} as const;
