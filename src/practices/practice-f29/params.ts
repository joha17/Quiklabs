/**
 * Parámetros de F29 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (material del bloque, radios de los espejos, pérdidas) y se congelan al crear el intento.
 * Ningún valor configurado se presenta como «medición real».
 *
 * Bloque de vidrio crown: n = A + B/λ² con A = 1,4875 y B = 0,003538 µm² → n(532 nm) = 1,500 (θc = 41,81°),
 * n(635 nm) = 1,496, n(450 nm) = 1,505. Espejos esféricos de R = ±30 cm (f = ±15 cm). Transportador de 0,5°.
 */
import type { F29Params } from '../../simulation/f29-world/types';

const s12 = Math.sqrt(12);

export const DEFAULT_F29_PARAMS: F29Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  block: { R: 5, A: 1.4875, B: 0.003538, spread: 0.002, alpha: 0.01, material: 'glass' },
  planeMirror: { len: 10, refl: 0.95 },
  disc: { R: 12, resDeg: 0.5, gapCm: 0.3, settleS: 0.5, noiseDeg: 0.1 },
  lamp: {
    power: { none: 1500, red: 900, green: 1000, blue: 700 },
    lambda: { none: 550, red: 635, green: 532, blue: 450 },
    multiSep: 1,
    divergenceDeg: 0,
  },
  detector: { maxHigh: 2000, maxLow: 200, resHigh: 1, resLow: 0.1, noise: 0.4, ambient: 6, offsetHigh: 4, offsetLow: 0.8, acceptDeg: 2.5, settleS: 1 },
  bench: { Rconcave: 30, Rconvex: -30, spread: 0.02, poleOff: 1.2, apSmall: 1, apLarge: 4.5, objMm: 20, sharpMm: 0.5, resRuler: 0.1, gapCm: 0.5, settleS: 0.5, refl: 0.9 },
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular del disco, de la regla y de la escala de la pantalla; 1 % del fotómetro.
  uB: { angleDeg: 0.5 / s12 + 0.1, rulerCm: 0.1 / s12, intensityRel: 0.01, imageMm: 0.5 / s12 },
  calibration: {
    platform01: 'verified', detector: 'hypothetical', bench01: 'verified', screen01: 'verified', blockIndex: 'hypothetical', Rconcave: 'hypothetical', Rconvex: 'hypothetical', lamp01: 'hypothetical',
  },
};

/** Variante curricular: n = 1,500 en verde exacto, espejos ideales sin pérdidas, sin ruido ni corrimientos del fotómetro. */
export function curricularParams(p: F29Params): F29Params {
  return {
    ...p, scientificMode: 'CURRICULAR', noiseFactor: 0,
    block: { ...p.block, spread: 0, alpha: 0 },
    planeMirror: { ...p.planeMirror, refl: 1 },
    detector: { ...p.detector, ambient: 0, offsetHigh: 0, offsetLow: 0, noise: 0 },
    bench: { ...p.bench, spread: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F29_TEACHER_RANGES = {
  blockN: [1.45, 1.6],
  Rconcave: [20, 60],
  Rconvex: [-60, -20],
  mirrorRefl: [0.8, 1],
  alpha: [0, 0.05],
} as const;
