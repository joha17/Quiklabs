/**
 * Parámetros de F24 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (campo rotulado, rozamientos, umbral de las escobillas) y se congelan al crear el
 * intento. Ningún valor configurado se presenta como «medición real».
 *
 * Oráculo de la especificación (§8): N = 100, B = 0,10 T, A = 0,002 m² y 5 Hz → V_pico = N·B·A·ω = 0,628319 V y
 * V_rms = 0,444288 V; al duplicar ω se duplica V_pico.
 */
import type { F24Params } from '../../simulation/f24-world/types';

export const DEFAULT_F24_PARAMS: F24Params = {
  dtS: 0.05,
  substeps: 200,
  scientificMode: 'REALISTIC',
  areaM2: 0.002,
  bNarrow: 0.1,
  bWide: 0.06,
  bSpread: 0.03,
  rPerTurn: 0.015,
  rBrush: 0.1,
  jRotor: { '50': 1.6e-4, '100': 2.0e-4, '200': 2.8e-4 },
  jCrank: 8e-5,
  gear: 5,
  frictionC: 0.003,
  frictionB: 1e-5,
  brushFriction: 0.0015,
  brakeMax: 0.03,
  handK: 0.02,
  handMax: 0.25,
  handJitter: 0.01,
  rpsMax: 3,
  loads: [null, 1, 4.7, 10, 22, 47],
  tripA: 0.35,
  tripHeat: 0.004,
  voltmeter: { ranges: [0.2, 2, 20], resRel: 5e-4, acc: 0.005, windowS: 1 },
  scope: { rates: [250, 1000, 4000], windowS: 2, vRanges: [0.5, 2, 10], iRes: 1e-4, tauRes: 1e-5, wRes: 0.01, vNoise: 0.002, iNoise: 0.0005, tauNoise: 0.0003, iDelayS: 0 },
  torque: { offset: 0.004 },
  tacho: { windowS: 0.5, resRpm: 0.1 },
  noiseFactor: 1,
  uB: { vrms: 0.005, rpm: 0.1, torque: 1e-4 },
  calibration: {
    vm01: 'verified', tacho01: 'verified', torque01: 'pending', probe01: 'pending', scope01: 'verified', magnets01: 'hypothetical', rotor01: 'hypothetical', friction: 'hypothetical',
  },
};

/** Variante curricular: campo exacto, rozamientos mínimos, mano firme y sensores sin ruido ni cero pendiente. */
export function curricularParams(p: F24Params): F24Params {
  return {
    ...p, scientificMode: 'CURRICULAR', frictionC: 0.0008, frictionB: 2e-6, brushFriction: 0.0004, rBrush: 0.02, bSpread: 0, noiseFactor: 0, handJitter: 0,
    torque: { offset: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F24_TEACHER_RANGES = {
  bNarrow: [0.05, 0.2],
  frictionC: [0, 0.01],
  brakeMax: [0, 0.06],
  tripA: [0.2, 1],
  handJitter: [0, 0.05],
} as const;
