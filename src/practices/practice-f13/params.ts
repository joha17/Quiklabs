/**
 * Parámetros de F13 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (k, g, L inicial, amortiguamiento, resolución del detector) y se congelan al crear el
 * intento. Ningún valor configurado se presenta como «medición real».
 *
 * Con k = 40 N/m, el portamasas de 50 g y 1–3 discos de 50 g (100–200 g colgados) el periodo va de 0,32 s a 0,45 s y
 * la masa queda ≈ 0,70 m sobre el detector: fuera del rango de 0,6 m (satura) y dentro del de 1,2 m.
 */
import type { F13Params } from '../../simulation/f13-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F13_PARAMS: F13Params = {
  dtS: 0.05,
  subSteps: 10,
  scientificMode: 'REALISTIC',
  g: 9.81,
  k: 40,
  springMass: 0.012,
  L0cm: 15,
  xMax: 0.25,
  hangerKg: 0.05,
  diskKg: [0.05, 0.05, 0.05, 0.05],
  vaneKg: 0.006,
  bAir: 0.004,
  bVane: 0.15,
  cPend: 0.004,
  bobKg: 0.064,
  bobRcm: 1.25,
  sensor: { ranges: [0.6, 1.2], minM: 0.15, resM: 0.001, noiseM: 0.0004, settleS: 1, offsetM: 0.012, uncalScale: 1.03 },
  rates: [5, 10, 25, 50],
  gateResS: 0.0001,
  balance: { resG: 0.01, offsetG: 0.6 },
  scaleResCm: 0.1,
  protractorResDeg: 1,
  scaleGapCm: 18,
  protractorGapCm: 1.4,
  protractorRcm: 12,
  driftMaxCm: 1,
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular; la fotopuerta, su resolución y la respuesta (0,2 ms).
  uB: { sensorM: 0.001 / s12, gateS: 0.0002, balanceG: 0.01 / s12, scaleCm: 0.1 / s12, protractorDeg: 1 / s12 },
  calibration: {
    sensor01: 'pending', logger01: 'hypothetical', gate01: 'verified', balance01: 'verified', scale01: 'verified', protractor01: 'verified',
    k: 'hypothetical', g: 'hypothetical', springMass: 'hypothetical', damping: 'hypothetical',
  },
};

/** Variante curricular ideal: resorte sin masa propia, sin rozamiento ni ruido, masas nominales exactas. */
export function curricularParams(p: F13Params): F13Params {
  return {
    ...p, scientificMode: 'CURRICULAR', springMass: 0, bAir: 0, cPend: 0, noiseFactor: 0, sensor: { ...p.sensor, uncalScale: 1, offsetM: 0 },
    balance: { ...p.balance, offsetG: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F13_TEACHER_RANGES = {
  k: [10, 100],
  g: [9.75, 9.85],
  L: [0.3, 1.5],
  bAir: [0, 0.15],
  sensorResM: [0.0002, 0.005],
} as const;
