/**
 * Parámetros de F27 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (amplitud del generador, componentes) y se congelan al crear el intento. Ningún valor
 * configurado se presenta como «medición real».
 *
 * Circuito base (valores de ejemplo de la guía, no medidos): L = 100 mH y C = 0,1 µF → f₀ = 1591,55 Hz. Con R = 100 Ω,
 * la bobina (≈ 38 Ω) y la salida de 50 Ω del generador, Q ≈ 1000/188 ≈ 5,3 y el ancho de banda ≈ 300 Hz. Con 680 Ω,
 * Q ≈ 1,3. Generador de 4 Vpp en vacío.
 */
import type { F27Params } from '../../simulation/f27-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F27_PARAMS: F27Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  gen: { vppMax: 10, r50: 50, rLow: 2, tripA: 0.5, freqMin: 10, freqMax: 20000, freqErr: 0.002, ampErr: 0.02 },
  parts: { r10: 10, r100: 100, r680: 680, r2k2: 2200, l100m: 0.1, c100n: 100e-9, c220n: 220e-9, c10u: 10e-6 },
  tolR: 0.01,
  tolL: 0.05,
  tolC: 0.05,
  rCoil: 38,
  esr: 0.3,
  rJumper: 0.02,
  lWire: 1e-6,
  isat: 0.06,
  ratingW: 0.125,
  thermal: { kPerW: 400, tauS: 8, alpha: 0.0005, burnC: 250, ambientC: 25 },
  rKey: 10,
  lcr: { testHz: 1000, digits: 4, settleS: 1, offR: 0.35, offL: 0.0008e-3, scale: 1, rel: 0.005 },
  dmm: { rV: 10e6, rA: 1, settleS: 1.5, vRes: 0.001, aRes: 1e-5 },
  scope: {
    vdivs: [0.05, 0.1, 0.2, 0.5, 1, 2, 5],
    tdivs: [1e-5, 2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 0.01, 0.02, 0.05],
    ptsPerDiv: 25,
    divsV: 8,
    divsT: 10,
    trigLevel: 0,
    humV: 0.08,
  },
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento más su exactitud declarada.
  uB: { lcrRel: 0.005, volt: 0.001 / s12 + 0.002, freqRel: 0.001, phaseDeg: 1, amp: 0.01 / s12 + 0.01 },
  calibration: {
    gen01: 'verified', scope01: 'verified', lcr01: 'verified', dmm01: 'verified',
    r10: 'hypothetical', r100: 'hypothetical', r680: 'hypothetical', r2k2: 'hypothetical', l100m: 'hypothetical', c100n: 'hypothetical', c220n: 'hypothetical', c10u: 'hypothetical',
    rCoil: 'pending', isat: 'pending', thermal: 'pending',
  },
};

/** Variante curricular: componentes nominales e ideales (bobina sin resistencia, capacitores sin ESR, sin ruido). */
export function curricularParams(p: F27Params): F27Params {
  return { ...p, scientificMode: 'CURRICULAR', noiseFactor: 0, rCoil: 0, esr: 0 };
}

/** Rangos permitidos al docente (§7). */
export const F27_TEACHER_RANGES = {
  genVpp: [1, 10],
  r: [10, 2200],
  l: [0.01, 0.5],
  c: [10e-9, 1e-6],
} as const;
