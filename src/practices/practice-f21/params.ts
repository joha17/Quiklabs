/**
 * Parámetros de F21 (§7). Son PROPUESTAS DE SIMULACIÓN (`hypothetical`) salvo que se indique `verified`; el docente
 * puede cambiar los permitidos (sitio, momento del imán, rangos) y se congelan al crear el intento. Ningún valor
 * configurado se presenta como «medición real».
 *
 * Imán de barra de 4 cm con m = 0,8 A·m² (alnico): B axial ≈ 160 µT a 10 cm y 20 µT a 20 cm. Bobina de alambre de
 * cobre esmaltado de 0,5 mm sobre un marco de 20 cm: 10 vueltas con 1,0 A dan 56,6 µT en el centro. El alambre
 * guarda 0,68 J/K por metro y cede 0,0113 W/K por metro (τ = 60 s, ΔT estacionario ≈ 7,8·I² K).
 * Sitios: componentes del campo terrestre propuestas (no calibradas) para el selector del docente.
 */
import type { F21Params } from '../../simulation/f21-world/types';

const s12 = Math.sqrt(12);
const C_PER_M = 8960 * Math.PI * 0.00025 ** 2 * 385;

export const DEFAULT_F21_PARAMS: F21Params = {
  dtS: 0.05,
  scientificMode: 'REALISTIC',
  site: 'sanjose',
  sites: {
    sanjose: { bh: 29.6, bDown: 16.2, decl: -1 },
    quito: { bh: 27.4, bDown: 3.1, decl: -2.5 },
    madrid: { bh: 25.4, bDown: 37.6, decl: -0.3 },
    buenosaires: { bh: 17.8, bDown: -12.4, decl: -9.5 },
  },
  magnet: { m: 0.8, len: 4, w: 1.5, h: 1.5, poleFrac: 0.85, epsCm: 0.3 },
  iron: { volM3: 1.28e-4, chiEff: 3 },
  needle: { kPerT: 8.2e4, zeta: 0.3, frictionDeg: 0.4, tiltFrictionDeg: 3, resDeg: 1, dialGapMm: 2 },
  tesla: { ranges: [200, 2000, 20000], res: [0.1, 1, 10], noise: 0.15, offset: 4, tauS: 0.3, shield: 0.002, settleS: 1.5 },
  coil: { a: 0.2, wireMm: 0.5, pitchMm: 0.6, maxSides: 80, rExtra: 0.15, rho20: 1.72e-8, alpha: 0.00393 },
  heat: { cPerM: C_PER_M, hPerM: C_PER_M / 60, tripC: 75, resetC: 40 },
  supply: { iMax: 3, vMax: 12, slewAps: 2 },
  ammeterRes: 0.01,
  thermoRes: 0.1,
  noiseFactor: 1,
  // Incertidumbres tipo B (estándar): media división rectangular de cada instrumento más su calibración.
  uB: { fieldUT: 0.3, deg: 1 / s12 + 0.3, amp: 0.01 / s12 + 0.005, tempC: 0.5, posCm: 0.1 / s12 },
  calibration: {
    probe1: 'pending', probe2: 'pending', teslameter01: 'pending', compass01: 'verified', dip01: 'hypothetical', ammeter01: 'verified', thermo01: 'pending',
    magnet01: 'hypothetical', iron01: 'hypothetical', frame01: 'verified', sites: 'hypothetical', heat: 'hypothetical',
  },
};

/** Variante curricular: sondas ideales (sin corrimientos ni ruido), pivotes sin fricción y respuesta casi instantánea. */
export function curricularParams(p: F21Params): F21Params {
  return {
    ...p, scientificMode: 'CURRICULAR', noiseFactor: 0,
    tesla: { ...p.tesla, offset: 0, tauS: 0.05 }, needle: { ...p.needle, frictionDeg: 0 },
  };
}

/** Rangos permitidos al docente (§7). */
export const F21_TEACHER_RANGES = {
  magnetM: [0.3, 2.5],
  bh: [10, 45],
  bDown: [-50, 60],
  iMax: [1, 3],
} as const;
