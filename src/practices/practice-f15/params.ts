/**
 * Parámetros de F15 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (tensión máxima, cuerdas, temperatura, diapasones) y se congelan al crear el intento.
 * Ningún valor configurado se presenta como «medición real».
 *
 * Cuerda A: μ = 5,0 g/m; con T = 20 N, v = √(T/μ) = 63,2 m/s y f₁ = v/2L = 15,8 Hz (L = 2,00 m). Cuerda B: 9,8 g/m.
 * Aire a 20 °C: c = 343,4 m/s (lineal) o 343,2 m/s (√T). Diapasones de 440 Hz y 448 − 0,8·(jinete en mm) Hz.
 */
import type { F15Params } from '../../simulation/f15-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F15_PARAMS: F15Params = {
  dtS: 0.05,
  segments: 100,
  courantMax: 1,
  scientificMode: 'REALISTIC',
  L: 2,
  muA: 0.005,
  muB: 0.0098,
  muSpread: 0.03,
  tensionMax: 60,
  tensionBreak: 52,
  tensionSlack: 5,
  gamma: 2,
  freqMax: 120,
  ampMaxMm: 0.5,
  rampS: 0.5,
  pulseW: 0.006,
  pulseA: 0.006,
  sensor: { ranges: [0.01, 0.02], resM: 1e-5, noiseM: 2e-5, offsetM: 0.0008, uncalScale: 1.04, gapM: 0.025, settleS: 1 },
  dyn: { rangeN: 50, resN: 0.1, offsetN: 0.6, settleS: 1.5 },
  balance: { resG: 0.01, offsetG: 0.12, settleS: 1.5, sampleM: 1 },
  rulerResCm: 0.1,
  rulerGapCm: 0.4,
  tube: { L: 1.5, latencyS: 0.0003, clickPaM: 2.4, clickSigmaS: 0.00015, noisePa: 0.03, ambientPa: 0.4 },
  mic: { rangeLow: 20, rangeHigh: 2, resLow: 0.01, resHigh: 0.001, settleS: 1 },
  thermo: { resC: 0.1, offsetC: 0.3, settleS: 2, tauHeatS: 12, tauCoolS: 40, maxC: 40, minC: 10 },
  forks: { f1: 440, f2Base: 448, riderHzPerMm: 0.8, riderMaxMm: 10, ampPa: 0.8, tauS: 5 },
  rates: [800, 2000, 4000, 8000, 16000],
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento (+ deriva del dinamómetro).
  uB: { dynN: 0.1 / s12 + 0.05, massG: 0.01 / s12, rulerCm: 0.1 / s12, thermoC: 0.1 / s12 + 0.1, freqHz: 0.01 / s12 + 0.05 },
  calibration: {
    dyn01: 'pending', balance01: 'verified', ruler01: 'verified', sens1: 'pending', sens2: 'pending', thermo01: 'pending', logger01: 'hypothetical',
    generator01: 'verified', muA: 'hypothetical', muB: 'hypothetical', fork1: 'verified', fork2: 'hypothetical', latency: 'hypothetical',
  },
};

/** Variante curricular: cuerda casi sin pérdidas (γ mínimo para llegar al estacionario), sin ruido ni corrimientos, c lineal en T. */
export function curricularParams(p: F15Params): F15Params {
  return {
    ...p, scientificMode: 'CURRICULAR', gamma: 1.2, muSpread: 0, noiseFactor: 0,
    sensor: { ...p.sensor, uncalScale: 1, offsetM: 0 }, dyn: { ...p.dyn, offsetN: 0 }, balance: { ...p.balance, offsetG: 0 }, thermo: { ...p.thermo, offsetC: 0 },
    forks: { ...p.forks, tauS: 60 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F15_TEACHER_RANGES = {
  tension: [5, 50],
  muA: [0.002, 0.012],
  muB: [0.005, 0.02],
  airC: [10, 40],
  f1: [256, 512],
  riderMm: [0, 10],
} as const;
