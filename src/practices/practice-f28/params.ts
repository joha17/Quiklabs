/**
 * Parámetros de F28 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos y se congelan al crear el intento. Ningún valor configurado se presenta como «medición
 * real»: el espectro solar es el modelo sintético QL-SOL-SINT v1.0 (ver `models/f28/spectra.ts`).
 *
 * Red de 600 líneas/mm: d = 1,6667 µm; la verde del Hg (546,07 nm) sale a 19,13° en el primer orden y a 40,93° en el
 * segundo. Lámpara de filamento de 6 V y 0,83 A (5 W) a 2850 K: eficacia luminosa de la radiación ≈ 16 lm/W; a 40 cm del
 * filamento, ≈ 30 lx y ≈ 2 W/m².
 */
import type { F28Params } from '../../simulation/f28-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F28_PARAMS: F28Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  linesPerMm: 600,
  pitchSpread: 0.006,
  orderEff: [0.1, 0.3, 0.1, 0.03],
  focalM: 0.178,
  detSlitUm: 100,
  slitMinUm: 20,
  slitMaxUm: 600,
  slitWideUm: 250,
  armMaxDeg: 60,
  tableTolDeg: 0.5,
  tableMaxDeg: 15,
  enc: { resDeg: 0.01, offsetDeg: 0.62 },
  det: { hgCounts: 2600, solarCounts: 240, dark: 38, noise: 2.5, maxCounts: 4095, gains: [1, 10, 100], settleS: 0.3, noLight: 15 },
  hgWarmS: 8,
  bulb: { V0: 6, I0: 0.833, T0: 2850, radFrac: 0.88, glassT: 0.9, tauS: 0.15, housingCm: 4 },
  panel: { radiusM: 0.075, I0cd: 6, efficacy: 300, tauS: 0.05 },
  supplyMaxV: 6.5,
  ambient: { onLx: 280, offLx: 0.6, onW: 1.2, offW: 0.01 },
  lux: { ranges: [20, 200, 2000, 20000], res: [0.01, 0.1, 1, 10], irrRange: 200, irrRes: 0.01, offsetLx: 1.6, offsetW: 0.05, noiseRel: 0.002, settleS: 1, moveS: 0.4 },
  rail: { resCm: 0.1, lenCm: 160, minCm: 8, maxCm: 150 },
  pol: { k1: 0.8, k2: 0.003, k2Damaged: 0.06, ringResDeg: 1 },
  filterPeak: 1,
  dropCm: 5,
  damageCm: 15,
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento; luxómetro ±3 % de la lectura
  // (exactitud declarada típica de clase B), radiómetro ±5 %.
  uB: { encDeg: 0.01 / s12, rulerCm: 0.1 / s12, ringDeg: 1 / s12, luxRel: 0.03 / Math.sqrt(3), irrRel: 0.05 / Math.sqrt(3) },
  calibration: {
    grating01: 'pending', arm01: 'verified', readout01: 'hypothetical', solar01: 'hypothetical', hglamp01: 'verified', rail01: 'verified', bulb01: 'hypothetical',
    panel01: 'hypothetical', lux01: 'pending', pol1: 'hypothetical', pol2: 'hypothetical', filter01: 'hypothetical', solarModel: 'hypothetical',
  },
};

/** Variante curricular: sin ruido ni corrimientos, red con su paso nominal y polarizadores ideales. */
export function curricularParams(p: F28Params): F28Params {
  return {
    ...p, scientificMode: 'CURRICULAR', pitchSpread: 0, noiseFactor: 0,
    enc: { ...p.enc, offsetDeg: 0 }, det: { ...p.det, dark: 0, noise: 0 }, lux: { ...p.lux, offsetLx: 0, offsetW: 0, noiseRel: 0 },
    ambient: { ...p.ambient, offLx: 0, offW: 0 }, pol: { ...p.pol, k1: 1, k2: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F28_TEACHER_RANGES = {
  linesPerMm: [300, 1200],
  bulbV: [0, 6.5],
  slitUm: [20, 600],
  ambientLx: [0, 500],
} as const;
