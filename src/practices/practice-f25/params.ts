/**
 * Parámetros de F25 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (tensión de la fuente, componentes) y se congelan al crear el intento. Ningún valor
 * configurado se presenta como «medición real».
 *
 * Circuito base: bobina de 0,30 H con 1,0 Ω de bobinado y resistor de 5,0 Ω → R_tot = 6,0 Ω y τ = 50 ms (oráculo de §8);
 * en modo realista se suman el sensor de corriente (0,10 Ω), el conmutador (0,02 Ω) y la fuente (0,05 Ω). Con 10 Ω,
 * τ ≈ 27 ms. Fuente de 0–12 V con límite de 3 A.
 */
import type { F25Params } from '../../simulation/f25-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F25_PARAMS: F25Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  supply: { vMax: 12, rInt: 0.05, iLim: 3, rCc: 50, freqMin: 0.5, freqMax: 50, vRes: 0.01 },
  parts: { r1: 1, r5: 5, r10: 10, jumper: 0.01, l300: 0.3, l150: 0.15, lsat: 0.3, rL300: 1, rL150: 0.6, rLsat: 1, iSat: 0.8, lSatInc: 0.05 },
  tolR: 0.01,
  tolL: 0.05,
  tolRL: 0.03,
  rSwitch: 0.02,
  diode: { vf: 0.7, rd: 0.05, iMax: 6 },
  sensor: { R: 0.1, range: 2.5, offset: 0.03, gain: 1, lagS: 0, aRes: 0.001 },
  dmm: { rV: 10e6, rA: 0.05, settleS: 1, vRes: 0.001, aRes: 0.001, ohmRes: 0.01, olOhm: 40e6, fuseA: 2.5 },
  scope: {
    rIn: 1e6,
    vdivs: [0.5, 1, 2, 5, 10],
    adivs: [0.1, 0.2, 0.5, 1],
    tdivs: [1e-3, 2e-3, 5e-3, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5],
    ptsPerDiv: 25,
    divsV: 8,
    divsT: 10,
    trigLevel: 1,
  },
  arcI: 0.01,
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento más su exactitud declarada.
  uB: { volt: 0.001 / s12 + 0.002, ohmAbs: 0.02, ohmRel: 0.005, amp: 0.001 / s12 + 0.005, probeA: 0.002 / s12 + 0.01 },
  calibration: {
    dmm01: 'verified', scope01: 'verified', supply01: 'verified', cs01: 'hypothetical', d01: 'hypothetical',
    r1: 'hypothetical', r5: 'hypothetical', r10: 'hypothetical', l300: 'hypothetical', l150: 'hypothetical', lsat: 'pending',
  },
};

/** Variante curricular: componentes nominales, instrumentos ideales (sin carga ni ruido), fuente, conmutador y sensor sin resistencia. */
export function curricularParams(p: F25Params): F25Params {
  return {
    ...p, scientificMode: 'CURRICULAR', noiseFactor: 0, rSwitch: 1e-4,
    supply: { ...p.supply, rInt: 1e-4 },
    sensor: { ...p.sensor, R: 1e-4, offset: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F25_TEACHER_RANGES = {
  supplyV: [1, 12],
  r: [1, 22],
  l: [0.05, 0.5],
} as const;
