/**
 * Parámetros de F26 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (tensión de carga, componentes) y se congelan al crear el intento. Ningún valor
 * configurado se presenta como «medición real».
 *
 * Lazo base: L = 0,10 H (3,2 Ω de alambre) y C = 100 µF bipolar → f₀ = 50,33 Hz, T₀ = 19,87 ms, Q ≈ 9,7. Con 47 µF,
 * f₀ = 73,4 Hz; con 0,22 H, f₀ = 33,9 Hz. La bobina de alambre fino (47 Ω) deja Q ≈ 0,7: sin oscilación visible.
 * Fuente de 0 a 20 V con 220 Ω de carga en el tablero (τ de carga = 22 ms con 100 µF). Osciloscopio de 25 muestras por
 * división: con 10 ms/div, 2,5 kS/s (50 muestras por ciclo); con 1 s/div, 25 S/s (aliasing, E26).
 */
import type { F26Params } from '../../simulation/f26-world/types';


export const DEFAULT_F26_PARAMS: F26Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  supply: { vMax: 20, rInt: 0.5, vRes: 0.01 },
  rCharge: 220,
  rSwitch: 0.05,
  rKey: 100,
  cBoard: 1e-9,
  parts: { c100u: 100e-6, c47u: 47e-6, ce100: 100e-6, l100m: 0.1, l220m: 0.22, lhr: 0.1, rl100m: 3.2, rl220m: 6.8, rlhr: 47 },
  tolC: 0.05,
  tolL: 0.03,
  tolRL: 0.05,
  capLeakR: 20e6,
  capVmax: 16,
  capReverseV: 1,
  dmm: { rV: 10e6, rTest: 1000, testHz: 1000, settleV: 1, settleLC: 2, vRes: 0.001, ohmRes: 0.01, cRes: 0.01, lRes: 0.1, leadR: 0.25, scaleLC: 1, olOhm: 40e6 },
  scope: {
    rIn: 10e6,
    vdivs: [0.05, 0.1, 0.2, 0.5, 1, 2, 5],
    vdivs2: [0.01, 0.02, 0.05, 0.1, 0.2, 0.5],
    tdivs: [1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1],
    ptsPerDiv: 25,
    divsV: 8,
    divsT: 10,
    humV: 0.4,
    humHz: 60,
  },
  clamp: { sens: 1, offset: 0.012, delayS: 0 },
  flybackI: 0.005,
  touchV: 2,
  safeV: 0.5,
  dropCm: 3,
  impactCm: 25,
  geometryTolCm: 0.02,
  noiseFactor: 1,
  // Incertidumbres tipo B (relativas a la lectura) más la resolución de cada instrumento.
  uB: { volt: 0.005, ohmRel: 0.01, capRel: 0.02, indRel: 0.02, scopeRel: 0.02 },
  calibration: {
    dmm01: 'verified', scope01: 'verified', supply01: 'verified', clamp01: 'pending',
    c100u: 'hypothetical', c47u: 'hypothetical', ce100: 'hypothetical', l100m: 'hypothetical', l220m: 'hypothetical', lhr: 'hypothetical',
  },
};

/** Variante curricular: componentes nominales, instrumentos ideales (sin carga, ruido ni corrimiento de la pinza). */
export function curricularParams(p: F26Params): F26Params {
  return { ...p, scientificMode: 'CURRICULAR', noiseFactor: 0, clamp: { ...p.clamp, offset: 0 } };
}

/** Rangos permitidos al docente (§7). */
export const F26_TEACHER_RANGES = {
  supplyV: [1, 10],
  c: [22e-6, 220e-6],
  l: [0.05, 0.5],
} as const;
