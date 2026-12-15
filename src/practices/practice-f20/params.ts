/**
 * Parámetros de F20 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (tensión y límite de la fuente, tolerancia de los resistores) y se congelan al crear el
 * intento. Ningún valor configurado se presenta como «medición real».
 *
 * Serie de 100 Ω y 200 Ω con 5,00 V: R_eq = 300 Ω, I = 16,67 mA, V₁ = 1,667 V y V₂ = 3,333 V. Paralelo: R_eq = 66,67 Ω,
 * I = 75,0 mA (50,0 y 25,0 mA por rama). Red mixta de la fuente con 10 V: R_eq = 1042,75 Ω e I = 9,590 mA.
 */
import type { F20Params } from '../../simulation/f20-world/types';

export const DEFAULT_F20_PARAMS: F20Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  supply: {
    vMax: 12, vInit: 0, limitInit: 0.5, limitMin: 0.01, limitMax: 1, rInt: 0.05, shortV: 0.5, tripS: 1,
    meterVFull: 15, meterAFull: 1, meterVRes: 0.1, meterARes: 0.01, gapCm: 0.3, scaleCm: 6,
  },
  meter: {
    vRanges: [2, 20], vRes: [0.001, 0.01], vIn: 1e7,
    aRanges: [0.02, 0.2], aRes: [1e-5, 1e-4], aBurden: [10, 1],
    ohmRanges: [200, 2000, 20000], ohmRes: [0.1, 1, 10], ohmTestA: 0.001, ohmMaxV: 3,
    probeOhm: 0.2, accV: [0.5, 2], accA: [1, 3], accOhm: [0.8, 3],
    settleS: 1, fuseA: 0.25, fuseS: 0.1, beepOhm: 30,
  },
  sensor: { shunt: 0.1, rangeA: 0.2, resA: 1e-5, offsetA: 0.0008, uncalScale: 1.03, noiseA: 4e-6, rates: [2, 20], settleS: 1, calMinA: 0.005 },
  resistor: { tolerance: 0.05, tempco: 0.0002, ratingW: 0.25, rthKW: 160, tauS: 6, hotC: 100, burnC: 260 },
  bulb: { rCold: 10, rHot: 100, pNom: 0.36, tauS: 0.12 },
  rJumper: 0.02,
  rContact: 0.01,
  rContactLoose: 0.8,
  pushDriftCm: 0.03,
  ambientC: 25,
  noiseFactor: 1,
  calibration: {
    supply01: 'pending', meter01: 'verified', cs1: 'pending', cs2: 'pending', resistors: 'hypothetical', contact: 'hypothetical', bulb: 'hypothetical', tempco: 'hypothetical',
  },
};

/** Variante curricular: resistores exactos, sin contactos, instrumentos casi ideales y sin ruido. */
export function curricularParams(p: F20Params): F20Params {
  return {
    ...p, scientificMode: 'CURRICULAR', noiseFactor: 0, rJumper: 1e-4, rContact: 0, rContactLoose: 0,
    supply: { ...p.supply, rInt: 1e-4 },
    meter: { ...p.meter, probeOhm: 0, vIn: 1e9, aBurden: [1e-3, 1e-3] },
    sensor: { ...p.sensor, shunt: 1e-3, offsetA: 0, uncalScale: 1, noiseA: 0 },
    resistor: { ...p.resistor, tolerance: 0, tempco: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F20_TEACHER_RANGES = {
  supplyV: [0, 12],
  limitA: [0.1, 1],
  tolerance: [0, 0.1],
  rContact: [0, 1],
  rJumper: [0, 0.5],
  ammeterResMa: [0.01, 1],
} as const;
