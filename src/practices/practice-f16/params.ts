/**
 * Parámetros de F16 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (masas, temperaturas, capacidad del vaso, k de las barras) y se congelan al crear el
 * intento. Ningún valor configurado se presenta como «medición real».
 *
 * Agua 4186 J/(kg·K); aluminio 900 J/(kg·K), cobre 385 J/(kg·K); bloques de 0,100 kg; vaso interior de aluminio de
 * 40 g (C_cal ≈ 36 J/K); baño de 0,60 kg de agua con plancha de 1000 W; barras de 30 cm y 12,7 mm de diámetro con
 * k = 205 W/(m·K) (aluminio) y 401 W/(m·K) (cobre).
 */
import type { F16Params } from '../../simulation/f16-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F16_PARAMS: F16Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  cWater: 4186,
  rhoWater: 0.998,
  blocks: { al: { m: 0.1, c: 900, rho: 2.70 }, cu: { m: 0.1, c: 385, rho: 8.96 } },
  spread: 0.01,
  cup: { m: 0.04, c: 900, capacityMl: 250, radiusCm: 4 },
  bath: { m: 0.6, pMax: 1000, gain: 150, loss: 1.2, maxC: 90 },
  g: {
    blockBath: { al: 6, cu: 5 }, blockWater: { al: 4, cu: 3.5 }, blockDry: 0.3, blockAir: { al: 0.15, cu: 0.08 },
    waterCup: 3, mixStir: 25, mixStill: 0.4, lidOn: 0.03, lidOff: 0.6, jacket: 0.01, open: 0.3,
  },
  stirS: 1.5,
  probe: { tauS: 2, offsetC: 0.5, scale: 1.02, low: [-10, 50, 0.01], high: [-10, 120, 0.1] },
  thermo: { resC: 0.2, gapCm: 0.3 },
  cyl: { resMl: 2, parallaxMl: 3 },
  balance: { resG: 0.01, offsetG: 0.08, settleS: 1.5 },
  bar: { lenCm: 30, r: 0.00635, k: { al: 205, cu: 401 }, rho: { al: 2700, cu: 8960 }, c: { al: 900, cu: 385 }, h: 10, handleCm: 3 },
  source: { C: 150, pMax: 80, gain: 40, loss: 0.25, setpointC: 80, contact: 3, idleS: 90 },
  tc: { resC: 0.1, noiseC: 0.03 },
  intervals: [1, 2, 5, 10, 30],
  rulerResCm: 0.1,
  rulerGapCm: 0.4,
  roomC: 22,
  jugC: 22,
  burnC: 45,
  dropCm: 3,
  slowTransferS: 10,
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento (+ calibración residual de las sondas).
  uB: { massG: 0.01 / s12, volMl: 2 / s12, thermoC: 0.2 / s12 + 0.1, probeC: 0.01 / s12 + 0.05, tcC: 0.1 / s12 + 0.1, rulerCm: 0.1 / s12 },
  calibration: {
    balance01: 'verified', cyl01: 'verified', thermo01: 'verified', probe1: 'pending', probe2: 'pending', tc1: 'hypothetical', tc2: 'hypothetical', tc3: 'hypothetical',
    logger01: 'hypothetical', cup01: 'hypothetical', blockAl: 'hypothetical', blockCu: 'hypothetical', barAl: 'hypothetical', barCu: 'hypothetical', ruler01: 'verified',
  },
};

/** Variante curricular: sin pérdidas al ambiente en el calorímetro ni en el traslado, sin ruido ni corrimientos de instrumentos. */
export function curricularParams(p: F16Params): F16Params {
  return {
    ...p, scientificMode: 'CURRICULAR', spread: 0, noiseFactor: 0,
    g: { ...p.g, blockAir: { al: 0, cu: 0 }, lidOn: 0, jacket: 0 },
    probe: { ...p.probe, offsetC: 0, scale: 1 }, balance: { ...p.balance, offsetG: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F16_TEACHER_RANGES = {
  waterKg: [0.05, 0.3],
  cWater: [4150, 4200],
  mAl: [0.05, 0.2],
  cAl: [880, 930],
  metalC: [40, 90],
  waterC: [15, 35],
  cupCapacity: [0, 80],
  kAl: [150, 230],
} as const;
