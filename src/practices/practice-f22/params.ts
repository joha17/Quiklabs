/**
 * Parámetros de F22 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (corriente máxima, campo del electroimán, pares de imanes) y se congelan al crear el
 * intento. Ningún valor configurado se presenta como «medición real».
 *
 * Imanes de la balanza: B(n) = 0,0425·n·(1 − 0,015·(n − 1)) T ⇒ 5 pares ≈ 0,200 T. Polos de 5 cm a lo largo del
 * conductor. Placas de 1, 2, 3, 4, 6 y 8 cm (las dos últimas sobrepasan los polos). Varilla de 10 cm; espira de 20
 * vueltas y 10 × 10 cm. Fuente de 0–5 A con 6 V de máximo; la espira (2,4 Ω) limita a ≈ 2,4 A.
 */
import type { F22Params } from '../../simulation/f22-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F22_PARAMS: F22Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  g: 9.81,
  source: { iMax: 5, vMax: 6, tauS: 0.15, tripS: 0.3 },
  ammeter: { ranges: [2, 10], res: [0.001, 0.01] },
  r: { leads: 0.12, holder: 0.03, platePerCm: 0.002, rod: 0.05, loop: 2.4, loose: 0.8, short: 0.01, alpha: 0.0039 },
  magnets: { bPer: 0.0425, sat: 0.015, nMax: 6, yokeG: 152.3, pairG: 8.4 },
  fringeCm: 0.3,
  uniformCm: 1,
  balance: { maxG: 210, resG: 0.01, offsetG: 0.2, tauS: 0.8, settleS: 2, noiseG: 0.004 },
  probe: { ranges: [0.2, 2], res: [1e-4, 1e-3], offsetT: 0.004, noiseT: 1e-4, settleS: 1 },
  em: { bMax: 0.3, tauS: 0.5 },
  rod: { L: 0.1 },
  loop: { N: 20, A: 0.01, iRated: 1.5, inertia: 2e-4, damping: 4e-4 },
  fsensor: { rangeN: 1, resN: 1e-4, noiseN: 1.5e-4, offsetN: 0.003, rangeNm: 0.05, resNm: 1e-5, noiseNm: 1.5e-5, offsetNm: 0.0003, settleS: 1 },
  thermal: { cPlate: 2, hPlate: 0.05, cRod: 10, hRod: 0.08, cLoop: 8, hLoop: 0.05, warnC: 60, blockC: 90, safeC: 35 },
  rulerResCm: 0.1,
  rulerGapCm: 0.5,
  thermoResC: 0.1,
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento más su exactitud declarada.
  uB: { currentA: 0.01 / s12 + 0.005, massG: 0.01 / s12 + 0.004, fieldT: 1e-4 / s12 + 0.002, forceN: 1e-4 / s12 + 2e-4, torqueNm: 1e-5 / s12 + 2e-5, angleDeg: 1 / s12 + 0.5, rulerCm: 0.1 / s12 },
  calibration: {
    ammeter01: 'verified', balance01: 'verified', tesla01: 'pending', fsensor01: 'pending', ruler01: 'verified', stage01: 'verified', thermo01: 'hypothetical',
    magnets01: 'hypothetical', em01: 'hypothetical', loop01: 'verified', rod01: 'verified',
  },
};

/** Variante curricular: campo uniforme sin bordes, sin ruido ni ceros corridos. */
export function curricularParams(p: F22Params): F22Params {
  return {
    ...p, scientificMode: 'CURRICULAR', noiseFactor: 0, fringeCm: 0,
    balance: { ...p.balance, offsetG: 0 }, probe: { ...p.probe, offsetT: 0 }, fsensor: { ...p.fsensor, offsetN: 0, offsetNm: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F22_TEACHER_RANGES = {
  iMax: [2, 5],
  emB: [0.1, 0.3],
  magnets: [1, 6],
} as const;
