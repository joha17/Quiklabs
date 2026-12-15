/**
 * Parámetros de F30 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (distancia, pares de la diapositiva, potencia) y se congelan al crear el intento.
 * Ningún valor configurado se presenta como «medición real».
 *
 * Láser de 0,95 mW con haz de 0,6 mm; rojo 650 nm y verde 532 nm con certificado, violeta rotulado 405 nm sin
 * certificado. Con a = 0,10 mm y D = 2,00 m el primer mínimo rojo queda a 13,0 mm; con el par P1 (d = 0,25 mm) la
 * interfranja roja es 5,2 mm. Fotodiodo de 0,1 × 2 mm con 0,42 A/W; fotómetro de 1999 mV con ganancias 10⁴–10⁷ V/A.
 */
import type { F30Params } from '../../simulation/f30-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F30_PARAMS: F30Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  laser: {
    powerMw: 0.95,
    w0Mm: 0.6,
    lambdaNm: { red: 650, green: 532, violet: 405 },
    violetSpreadNm: 4,
    whiteNm: [440, 460, 480, 500, 520, 540, 560, 580, 600, 620, 640, 660],
    certNm: 1,
    rippleRel: 0.004,
  },
  slit: { aMinMm: 0.02, aMaxMm: 0.5, resMm: 0.01, zeroErrMm: 0.006 },
  slide: { pairs: [{ a: 0.04, d: 0.25 }, { a: 0.04, d: 0.5 }, { a: 0.08, d: 0.32 }], pitchMm: 10, windowMm: 1.5, minMm: -2, maxMm: 22 },
  screen: { dMinCm: 20, dMaxCm: 300, dCalMinCm: 50, slitToIndexCm: 3, impactCmS: 30 },
  stage: { rangeMm: 40, resMm: 0.01, steps: [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2], ranges: [10, 20, 40] },
  det: { apertureMm: 0.1, heightMm: 2, responsivity: 0.42 },
  meter: { gains: [1e4, 1e5, 1e6, 1e7], fsMv: 1999, resMv: 1, noiseMv: 0.3, darkA: 8e-9, tauS: 0.005, slowFactor: 25 },
  ambient: { onWm2: 0.5, offWm2: 0.004 },
  spot: { resMm: 0.5, noiseMm: 0.1 },
  tape: { resCm: 0.1, noiseCm: 0.04 },
  fresnelN: 0.25,
  misalign: { offsetMm: 0.8, tiltMrad: 0.6, screwMm: 0.1, screwMrad: 0.1 },
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento (+ colocación de la cinta).
  uB: { yMm: 0.01 / s12, dCm: 0.1 / s12 + 0.1, aMm: 0.01 / s12 + 0.003, lambdaNm: 1, spotMm: 0.5 / s12 },
  calibration: {
    red: 'verified', green: 'verified', violet: 'hypothetical', white: 'hypothetical', single01: 'pending', double01: 'hypothetical', tape01: 'verified', meter01: 'verified', det01: 'pending',
  },
};

/** Variante curricular: sin ruido, sin ondulación ni corriente de oscuridad, láser alineado y rendijas exactas. */
export function curricularParams(p: F30Params): F30Params {
  return {
    ...p, scientificMode: 'CURRICULAR', noiseFactor: 0,
    laser: { ...p.laser, rippleRel: 0 },
    meter: { ...p.meter, darkA: 0 },
    slit: { ...p.slit, zeroErrMm: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F30_TEACHER_RANGES = {
  dCm: [50, 300],
  aMm: [0.02, 0.5],
  dMm: [0.1, 1],
  powerMw: [0.5, 1],
} as const;
