/**
 * Parámetros de F25 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (tensión de la fuente, componentes, separación de las placas) y se congelan al crear el
 * intento. Ningún valor configurado se presenta como «medición real».
 *
 * Circuito base: R = 100 kΩ y C = 10 µF → τ = RC = 1,00 s; con 56 kΩ, τ = 0,56 s. Fuente de 5 V (50 Ω internos,
 * límite de 20 mA). Onda cuadrada suplementaria: 1 kΩ y 100 nF → τ = 100 µs a 1 kHz. Placas de 10 × 10 cm: a 4 mm de aire
 * C = 22,1 pF; con la lámina de 4 mm y εr = 2,5, C = 55,3 pF. Batería de 6 V.
 */
import type { F25Params } from '../../simulation/f25-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F25_PARAMS: F25Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  supply: { vMax: 12, rInt: 50, iLim: 0.02, freqMin: 10, freqMax: 5000, vRes: 0.01 },
  parts: { r56k: 56e3, r100k: 100e3, r1k: 1e3, jumper: 0.05, c10u: 10e-6, c100n: 100e-9 },
  tolR: 0.01,
  tolC: 0.1,
  tolCn: 0.05,
  capLeakR: 50e6,
  capVmax: 16,
  capReverseV: 1,
  rSwitch: 0.05,
  rKey: 1000,
  dmm: { rV: 10e6, rA: 10, settleS: 1, vRes: 0.001, aRes: 1e-7, ohmRes: 10, olOhm: 40e6, fuseA: 0.2 },
  scope: {
    rIn: 10e6,
    vdivs: [0.05, 0.1, 0.2, 0.5, 1, 2, 5],
    tdivs: [1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2],
    ptsPerDiv: 25,
    divsV: 8,
    divsT: 10,
    trigLevel: 1,
  },
  plates: { a: 0.1, thick: 0.002, slabT: 0.004, er: 2.5, dMin: 0.002, dMax: 0.01, feeler: 0.004, vernierResMm: 0.02, zeroM: 0.0003, driftMps: 1e-5, edge: true, leakTauS: 3000, settleS: 1.5 },
  battery: { V: 6 },
  elec: { qRes: 1e-13, vRes: 0.01, offsetQ: 2e-12, uncalScale: 1.04, cStray: 0.5e-12, cRef: 100e-12, settleS: 1.5 },
  rulerGapCm: 0.4,
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento más su exactitud declarada.
  uB: { volt: 0.001 / s12 + 0.002, ohmRel: 0.005, amp: 0.1 / s12 + 0.05, gapMm: 0.02 / s12 + 0.01, chargeNc: 0.0001 / s12 + 0.0005, potV: 0.01 / s12 + 0.01 },
  calibration: {
    dmm01: 'verified', scope01: 'verified', supply01: 'verified', elec01: 'pending', vernier01: 'pending', battery01: 'hypothetical',
    r56k: 'hypothetical', r100k: 'hypothetical', r1k: 'hypothetical', c10u: 'hypothetical', c100n: 'hypothetical', er: 'hypothetical',
  },
};

/** Variante curricular: componentes nominales, instrumentos ideales (sin carga ni ruido), placas sin borde ni parásitas. */
export function curricularParams(p: F25Params): F25Params {
  return {
    ...p, scientificMode: 'CURRICULAR', noiseFactor: 0,
    plates: { ...p.plates, edge: false, zeroM: 0 },
    elec: { ...p.elec, offsetQ: 0, uncalScale: 1, cStray: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F25_TEACHER_RANGES = {
  supplyV: [1, 10],
  r: [10e3, 470e3],
  c: [1e-6, 47e-6],
  gapMm: [2, 10],
  batteryV: [3, 9],
} as const;
