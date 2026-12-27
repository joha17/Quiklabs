/**
 * Cuerpo de referencia (adulto de 172 cm, posición anatómica): parámetros comunes de los que salen la geometría, los
 * volúmenes de selección y los de contacto. Centímetros; Y hacia arriba, Z hacia delante, +X = izquierda del cuerpo.
 * Anatómico simplificado: proporciones y relaciones reconocibles, no medidas clínicas.
 */
import type { Vec3 } from '../simulation/atlas-world/types';
import { both, cap, ell, mirrorX, type Volume } from '../simulation/atlas-world/geometry';

export type SystemId = 'integumentary' | 'skeletal' | 'muscular' | 'cardiovascular' | 'nervous' | 'endocrine' | 'lymphatic' | 'respiratory' | 'digestive' | 'urinary' | 'reproductive';
export type Sex = 'f' | 'm';

export const PAL = {
  skin: 0xe6b394, bone: 0xf1e6c8, cartilage: 0xb9d7dc, muscle: 0xc7544a, tendon: 0xf0e2cf, artery: 0xd8322f, vein: 0x7d2b45, heart: 0xb93a3a,
  nerve: 0xf2c84b, brain: 0xe8a7a0, lung: 0xe79a94, airway: 0xc9dbe0, liver: 0x8e3b2e, stomach: 0xdd8f7c, gut: 0xe5a48c, colon: 0xc9806c, bile: 0x6f9a3a,
  pancreas: 0xe8c47a, kidney: 0xa04438, urine: 0xe9cf6a, lymph: 0x77b56a, gland: 0xb07cc6, uterus: 0xd57683, ovary: 0xf0d3c0, spleen: 0x8c3f5d, fat: 0xf3d98b,
} as const;

export interface Organ {
  id: string;
  sys: SystemId[];
  color: number;
  add: Volume[];
  cut?: Volume[];
  blend?: number;
  cell?: number;
  /** Relieve o recorte que aplica el motor (por nombre). */
  relief?: 'gyri' | 'rings' | 'lobes' | 'rugae' | 'folia' | 'dome' | 'lung';
  stripes?: { f: number; axis: 0 | 1 | 2 };
  sex?: Sex;
}
export interface Tubes {
  id: string;
  sys: SystemId[];
  color: number;
  list: Array<{ pts: Vec3[]; r: number; r2?: number; haustra?: number }>;
  sex?: Sex;
}

const mir = (p: Vec3[]): Vec3[] => p.map((q) => [-q[0], q[1], q[2]]);
const pair = (pts: Vec3[], r: number, r2?: number) => [{ pts, r, r2 }, { pts: mir(pts), r, r2 }];

// ── Columna ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const SPINE: Array<[number, number]> = [[151, -1.6], [146, -1.4], [141, -2.4], [135, -4.6], [128, -6.3], [120, -6.8], [112, -5.2], [105, -3], [100, -2.6], [96, -4]];
export function spineZ(y: number): number {
  for (let i = 0; i < SPINE.length - 1; i++) {
    const [y0, z0] = SPINE[i];
    const [y1, z1] = SPINE[i + 1];
    if (y <= y0 && y >= y1) {
      const t = (y0 - y) / (y0 - y1);
      return z0 + (z1 - z0) * (t * t * (3 - 2 * t) * 0.5 + t * 0.5);
    }
  }
  return y > SPINE[0][0] ? SPINE[0][1] : SPINE[SPINE.length - 1][1];
}
function vertebrae(from: number, to: number, n: number, r0: number, r1: number): Volume[] {
  const out: Volume[] = [];
  for (let i = 0; i < n; i++) {
    const t = n > 1 ? i / (n - 1) : 0;
    const y = from + (to - from) * t;
    const z = spineZ(y);
    const r = r0 + (r1 - r0) * t;
    const h = (Math.abs(to - from) / (n - 1)) * 0.36;
    out.push(ell([0, y, z], [r, h * 1.42, r * 0.82]));
    out.push(cap([0, y, z - r * 1.3], [0, y - h * 1.4, z - r * 2.4], 0.42, 0.34));
    out.push(...both([cap([r * 0.6, y, z - r * 0.9], [r * 1.75, y, z - r * 1.25], 0.4, 0.3)]));
  }
  return out;
}

// ── Manos y pies ─────────────────────────────────────────────────────────────────────────────────────────────────────
const FINGERS: Array<{ base: Vec3; tip: Vec3 }> = [
  { base: [29.4, 77.6, 3.6], tip: [28.6, 69.6, 5] }, { base: [31, 77, 3.4], tip: [30.9, 67.8, 4.8] },
  { base: [32.6, 77.3, 3.2], tip: [33, 68.9, 4.5] }, { base: [34, 78, 2.9], tip: [35.2, 71.4, 4] },
];
// El pulgar queda hacia fuera: palmas al frente en posición anatómica.
const THUMB = { base: [33.6, 83.6, 4.4] as Vec3, tip: [37.4, 77.6, 6.4] as Vec3 };
const WRIST: Vec3 = [30.6, 86, 2];
const mix = (a: Vec3, b: Vec3, t: number): Vec3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const flipHand = (p: Vec3): Vec3 => [WRIST[0] * 2 - p[0] + 0.8, p[1], p[2]];
const digits = [...FINGERS.map((f) => ({ base: flipHand(f.base), tip: flipHand(f.tip) })), { base: THUMB.base, tip: THUMB.tip }];
const handBones: Volume[] = digits.flatMap(({ base, tip }, i) => {
  const thumb = i === 4;
  const out: Volume[] = [cap(mix(WRIST, base, 0.34), base, 0.55, 0.62)];
  const cuts = thumb ? [0, 0.55, 1] : [0, 0.48, 0.78, 1];
  for (let k = 0; k < cuts.length - 1; k++) out.push(cap(mix(base, tip, cuts[k] + 0.06), mix(base, tip, cuts[k + 1] - 0.02), 0.52 - k * 0.06, 0.46 - k * 0.06));
  return out;
});
handBones.push(ell([30.6, 84.6, 2.2], [2.1, 1.3, 1]));
const handFlesh: Volume[] = [ell([31, 80.8, 2.9], [3.7, 4.8, 1.5]), ...digits.map((d) => cap(mix(WRIST, d.base, 0.7), d.tip, 1, 0.72))];
const TOES = [8.2, 9.7, 10.9, 12, 13];
const footBones: Volume[] = [
  cap([9.6, 3.2, -5.6], [9.6, 4.6, -1], 1.9, 1.7), ell([9.4, 5.2, 0], [2, 1.7, 2.6]), ell([10, 4, 3.2], [2.8, 1.4, 1.8]),
  ...TOES.flatMap((x, i) => [cap([9.4 + (x - 9.4) * 0.5, 3.4, 4.6], [x + 0.6, 1.7, 9.6 - i * 0.55], 0.6, 0.55), cap([x + 0.7, 1.5, 10.6 - i * 0.6], [x + 0.9, 1.2, 13.4 - i * 0.85], 0.5, 0.42)]),
];

const E: Vec3 = [25, 111, -1.4];

/** Silueta de la piel. Los dos cuerpos comparten esqueleto y órganos; cambian hombros, tórax, cintura y cadera. */
const silhouette = (o: { neck: number; trap: number; deltoid: number; arm: number; chest: Vec3; waist: Vec3; hip: Vec3; gluteal: Vec3; thigh: number; calf: number; front: Volume[] }): Volume[] => [
  ell([0, 162, 0.6], [7.5, 9.6, 9.2]), ell([0, 154.6, 3.6], [5.4, 5.4, 5.6]),
  cap([0, 153, -1], [0, 141, -1.6], o.neck, o.neck + 0.7), ...both([cap([3, 143.4, -2.4], [15, 138.8, -1.6], o.trap, o.trap + 0.7)]),
  ell([0, 127, -0.4], o.chest), ell([0, 110, 0], o.waist), ell([0, 95.5, -0.6], o.hip),
  ...both([
    ell([7, 91, -5.4], o.gluteal), ell([18.2, 136.2, -1], [o.deltoid, 6, 5.4]),
    cap([19.4, 135, -1], [23, 120, -1.2], o.arm + 0.5, o.arm), cap([23, 120, -1.2], E, o.arm, o.arm * 0.86), cap(E, [27, 102, 0], o.arm * 0.88, o.arm * 0.88), cap([27, 102, 0], [30.4, 87, 1.9], o.arm * 0.92, 2.5),
    cap([8.8, 90, 0], [9.6, 70, 0.6], o.thigh, o.thigh * 0.83), cap([9.6, 70, 0.6], [9.6, 50, 0.4], o.thigh * 0.83, 5.4), cap([9.6, 50, 0.4], [9.8, 36, -1.4], 5.4, o.calf + 0.7), cap([9.8, 36, -1.4], [9.6, 11, -1.6], o.calf + 0.7, 3.2),
    cap([9.6, 4.8, -4], [10.2, 4.4, 2], 3.4, 3), ...o.front,
  ]),
];
export const SKIN: Record<Sex, Volume[]> = {
  f: silhouette({ neck: 4.4, trap: 2.9, deltoid: 4.3, arm: 3.7, chest: [14.4, 15, 9.4], waist: [11.8, 14, 8.2], hip: [16.2, 10.5, 9.6], gluteal: [8, 8.8, 7], thigh: 8.9, calf: 4.7, front: [ell([6.3, 122.4, 6.2], [5, 5.2, 4.9])] }),
  m: silhouette({ neck: 5.4, trap: 4.2, deltoid: 6.2, arm: 4.7, chest: [16.8, 15.5, 10.4], waist: [13.4, 15, 9], hip: [14.2, 10, 9.4], gluteal: [7.2, 8, 6.4], thigh: 8.4, calf: 5.1, front: [ell([7, 128, 6], [6.6, 4.4, 4.2])] }),
};

/** Partes finas de la piel: fusión pequeña para que se distingan dedos, nariz, labios y orejas. */
export const SKIN_FINE: Volume[] = [
  ...both([cap([30.2, 88.4, 1.8], [30.8, 84, 2.4], 2.5, 2.2), ...handFlesh, cap([9.7, 5, -2], [10.3, 3.4, 6], 3.2, 2.6), ...TOES.map((x, i) => cap([x + 0.2, 2.2, 7.6 - i * 0.4], [x + 0.9, 1.4, 13.6 - i * 0.9], 1.25 - i * 0.04, i ? 0.72 - i * 0.03 : 1.05)), ell([7.7, 158.4, -0.4], [0.8, 2.9, 1.7])]),
  cap([0, 160.4, 9.2], [0, 156.8, 10.6], 0.62, 1), ...both([ell([0.85, 156.5, 10.2], [0.75, 0.7, 0.8]), cap([1.4, 161.4, 8.7], [4.4, 161.2, 7.2], 0.55, 0.45)]),
];
export const LIPS: Volume[] = both([cap([0.35, 153.62, 9.15], [2, 153.12, 8.35], 0.4, 0.14), cap([0, 152.72, 9.1], [1.75, 153, 8.4], 0.5, 0.18)]);
/** Facciones: cuencas, huesos de la cara y párpados. */
export const FACE = {
  sockets: both([ell([2.95, 159, 10.4], [2.1, 1.35, 2.1])]),
  bones: [
    cap([0, 160, 8.9], [0, 156.9, 10.3], 0.62, 0.85), ell([0, 150.3, 7.3], [2, 1.5, 1.5]),
    ...both([ell([0.85, 156.35, 9.9], [0.72, 0.62, 0.85]), cap([1.2, 161, 8.3], [4.2, 161, 6.7], 0.9, 0.7), ell([4.2, 156.7, 5.3], [1.9, 1.5, 1.8])]),
  ],
  lids: both([ell([2.95, 158.9, 7.55], [1.5, 0.95, 1.05])]),
};

export const ORGANS: Organ[] = [
  // ── Esquelético ──
  {
    id: 'skull', sys: ['skeletal'], color: PAL.bone, blend: 1.4, cell: 0.42,
    add: [ell([0, 163.6, -0.4], [6.8, 7.6, 8.4]), ell([0, 157, 4.6], [4.8, 6, 4]), ...both([ell([4.7, 157, 5.2], [1.6, 1.6, 2.4]), cap([5.8, 157.2, 3.4], [6.3, 157.6, -0.6], 0.7, 0.7)]), ell([0, 152.9, 6.4], [2.9, 2.1, 2.4])],
    cut: [...both([ell([2.9, 159, 9], [1.9, 1.75, 3.2])]), ell([0, 155.9, 9.4], [1.05, 1.7, 2.4]), ell([0, 150, 1.5], [4.4, 3.4, 4.6])],
  },
  { id: 'mandible', sys: ['skeletal'], color: 0xe9dcb8, blend: 0.6, cell: 0.32, add: both([cap([5.5, 155.4, 1.6], [5, 150.2, 2.4], 0.9, 1), cap([5, 150.2, 2.4], [2.6, 148.6, 7.4], 1.05, 1.1), cap([2.6, 148.6, 7.4], [0, 148.3, 8.6], 1.1, 1.15)]) },
  { id: 'cervical', sys: ['skeletal'], color: PAL.bone, blend: 0.4, cell: 0.3, add: vertebrae(149.5, 138, 7, 1.15, 1.4) },
  { id: 'thoracicV', sys: ['skeletal'], color: 0xeadfbe, blend: 0.4, cell: 0.36, add: vertebrae(136, 111.5, 12, 1.4, 2) },
  { id: 'lumbar', sys: ['skeletal'], color: PAL.bone, blend: 0.5, cell: 0.36, add: vertebrae(108.6, 97.6, 5, 2.1, 2.5) },
  { id: 'sacrum', sys: ['skeletal'], color: 0xe6d9b4, blend: 1.2, cell: 0.36, add: [cap([0, 95, -4.8], [0, 88.6, -7.4], 3.1, 1.3), ...both([ell([2.6, 94.4, -4.8], [2, 2.2, 1.6])]), cap([0, 88, -7.4], [0, 85.6, -6.4], 0.9, 0.5)] },
  { id: 'sternum', sys: ['skeletal'], color: PAL.bone, blend: 0.8, cell: 0.32, add: [ell([0, 133, 7.6], [2.7, 2.4, 0.8]), ell([0, 125.6, 9], [1.8, 6, 0.75]), cap([0, 119.6, 9], [0, 117.8, 8.8], 0.6, 0.4)] },
  { id: 'clavicles', sys: ['skeletal'], color: 0xeadfbe, blend: 0.6, cell: 0.32, add: both([cap([1.9, 135.6, 6.6], [8.6, 137.4, 5.6], 0.85, 0.65), cap([8.6, 137.4, 5.6], [17, 139.4, -0.8], 0.65, 0.85)]) },
  {
    id: 'scapulae', sys: ['skeletal'], color: PAL.bone, blend: 0.9, cell: 0.36,
    add: both([cap([8.2, 136.4, -8], [9.6, 122.6, -9.2], 0.5, 0.6), cap([9.6, 122.6, -9.2], [15.8, 134.6, -4.6], 0.6, 0.9), ell([10.6, 131, -8.4], [2.7, 5, 0.55]), cap([8.4, 134.6, -9.6], [17.4, 139.4, -3.8], 0.55, 0.9), ell([16.2, 135.6, -2.8], [1.1, 1.9, 1.5])]),
  },
  { id: 'humeri', sys: ['skeletal'], color: PAL.bone, blend: 1, cell: 0.36, add: both([ell([18.4, 136.2, -1.4], 2.3), cap([19.4, 134.6, -1.2], [24.6, 113, -1.4], 1.35, 1.2), cap([22.9, 111.9, -1.4], [27, 111.6, -1.4], 1.15, 1.05)]) },
  { id: 'radii', sys: ['skeletal'], color: 0xeadfbe, blend: 0.6, cell: 0.3, add: both([ell([26.4, 109.3, -0.9], [1.1, 0.8, 1.1]), cap([26.5, 108.6, -0.9], [32, 88, 2.1], 0.72, 0.95), ell([31.9, 87, 2.2], [1.4, 1, 1])]) },
  { id: 'ulnae', sys: ['skeletal'], color: PAL.bone, blend: 0.6, cell: 0.3, add: both([cap([24.2, 111.4, -2.9], [24.7, 107, -1.8], 1.1, 0.95), cap([24.7, 107, -1.8], [29.2, 87.4, 1.6], 0.85, 0.6)]) },
  { id: 'handBones', sys: ['skeletal'], color: 0xf4ecd2, blend: 0.15, cell: 0.24, add: both(handBones) },
  {
    id: 'pelvisBone', sys: ['skeletal'], color: PAL.bone, blend: 1.3, cell: 0.42,
    add: both([ell([8.6, 97.4, -1.6], [5.4, 6.4, 5]), ell([8.6, 91, 0], [3.1, 3.2, 3]), cap([7.4, 90, 2], [1.2, 88, 4.6], 1.4, 1.2), cap([7, 88.6, -2.4], [4.8, 83.6, -1.4], 1.7, 1.5), cap([4.8, 83.8, -1.2], [1.4, 87.2, 3.8], 1.2, 1)]),
    cut: [ell([0, 100.5, 1.6], [11.6, 9.6, 6]), ell([0, 90, -1.6], [5.4, 9, 5]), ...both([ell([9.3, 90.6, 0.3], 2.25)])],
  },
  {
    id: 'femora', sys: ['skeletal'], color: 0xf4ebd0, blend: 1.2, cell: 0.42,
    add: both([ell([9.2, 90.6, 0.3], 2.1), cap([9.4, 90.4, 0.2], [12.4, 87.4, -0.4], 1.3, 1.5), ell([12.9, 88, -0.6], [1.5, 2, 1.6]), cap([12.5, 86, -0.4], [9.9, 54, 0.4], 1.6, 1.5), ell([8.2, 49.8, -0.3], [1.7, 2.2, 2.7]), ell([11.3, 49.8, -0.3], [1.7, 2.2, 2.7])]),
  },
  { id: 'patellae', sys: ['skeletal'], color: PAL.bone, cell: 0.28, add: both([ell([9.7, 50.2, 4], [1.8, 2, 0.95])]) },
  { id: 'tibiae', sys: ['skeletal'], color: 0xeadfbe, blend: 1, cell: 0.36, add: both([ell([9.7, 45.6, -0.2], [3.4, 1.5, 2.4]), cap([9.3, 44, 0.5], [9, 10, -1.1], 1.7, 1.05), ell([9, 8.6, -1.1], [1.7, 1.4, 1.6]), ell([7.6, 7.4, -1], [0.7, 1.2, 0.9])]) },
  { id: 'fibulae', sys: ['skeletal'], color: PAL.bone, blend: 0.6, cell: 0.3, add: both([ell([12.6, 43.4, -1.6], [0.95, 1, 0.95]), cap([12.5, 43, -1.6], [11.7, 9, -1.9], 0.55, 0.6), ell([11.6, 6.9, -1.7], [0.75, 1.5, 0.95])]) },
  { id: 'footBones', sys: ['skeletal'], color: 0xf4ecd2, blend: 0.35, cell: 0.3, add: both(footBones) },

  // ── Muscular ──
  { id: 'facialM', sys: ['muscular'], color: 0xcf6257, blend: 1.4, cell: 0.42, stripes: { f: 5, axis: 1 }, add: [ell([0, 162.4, 0.4], [7.1, 8.9, 8.7]), ell([0, 154.6, 3.8], [5, 5, 5.1]), ...both([ell([4.9, 153.6, 3.6], [1.6, 3.2, 2.4])])], cut: [...both([ell([2.9, 159.2, 9.4], [1.7, 1.25, 2.6])]), ell([0, 152.6, 9.6], [2, 0.4, 2.4]), ell([0, 156.6, 10.4], [0.9, 1.1, 2])] },
  { id: 'neckM', sys: ['muscular'], color: 0xbd4c43, blend: 0.8, cell: 0.36, stripes: { f: 5, axis: 0 }, add: both([cap([5.4, 154.6, -1.6], [1.8, 137.4, 5.4], 1.3, 1), cap([2.6, 150, -3.4], [4.2, 140, -3], 2.1, 2.4), cap([1.2, 148, 2], [1.4, 138.6, 4], 0.9, 0.9)]) },
  { id: 'trapezius', sys: ['muscular'], color: 0xb84a42, blend: 2, cell: 0.42, stripes: { f: 4, axis: 1 }, add: [cap([0, 149, -4.4], [0, 138, -6.6], 1.6, 2.4), ...both([cap([2, 144, -4.4], [15, 139.8, -3.2], 1.7, 2), cap([1.6, 136.6, -8.2], [10, 134.4, -9.2], 1.8, 1.4)]), cap([0, 136, -8.6], [0, 120.6, -9.8], 2.6, 0.7)] },
  { id: 'deltoids', sys: ['muscular'], color: 0xd26157, blend: 1, cell: 0.42, stripes: { f: 4, axis: 0 }, add: both([ell([20, 134.4, -1.2], [4.1, 5.6, 5]), cap([20.6, 131, -1.1], [22.2, 124.4, -1.1], 3.2, 1.1)]) },
  { id: 'pectorals', sys: ['muscular'], color: 0xd46a5e, blend: 1.6, cell: 0.45, stripes: { f: 3.4, axis: 1 }, add: both([ell([7.2, 129, 7.4], [6.6, 5.2, 2.5]), cap([11, 131, 6.6], [18.8, 129.4, 2.6], 3.2, 1.3)]) },
  { id: 'lats', sys: ['muscular'], color: 0xb0453e, blend: 2.4, cell: 0.45, stripes: { f: 3.4, axis: 1 }, add: both([ell([9.4, 119.6, -6.6], [5.8, 9.4, 3]), cap([12.4, 124, -5.8], [18.2, 130.4, -2.4], 2.8, 1.1), ell([4, 109, -6.4], [3.4, 8, 2.4])]) },
  { id: 'biceps', sys: ['muscular'], color: 0xd66b5f, blend: 0.8, cell: 0.34, stripes: { f: 5, axis: 0 }, add: both([cap([20.6, 131, 1.2], [22.8, 121.6, 1.7], 1.2, 2.35), cap([22.8, 121.6, 1.7], [25.4, 110.8, 0.6], 2.35, 0.6)]) },
  { id: 'triceps', sys: ['muscular'], color: 0xb94b43, blend: 0.8, cell: 0.34, stripes: { f: 5, axis: 0 }, add: both([cap([20.2, 131.6, -3.6], [22.4, 122, -4], 1.4, 2.3), cap([22.4, 122, -4], [24.4, 112.4, -3.2], 2.3, 0.8)]) },
  { id: 'forearmM', sys: ['muscular'], color: 0xc9584d, blend: 0.7, cell: 0.34, stripes: { f: 5, axis: 0 }, add: both([cap([26.6, 111, -0.6], [28.2, 101, 0.6], 1.6, 2), cap([28.2, 101, 0.6], [31.4, 88.4, 2.2], 2, 0.7), cap([24.2, 110, 0], [26, 101, 0.4], 1.5, 1.9), cap([26, 101, 0.4], [29.4, 88.4, 2], 1.9, 0.6)]) },
  { id: 'abdominals', sys: ['muscular'], color: 0xd87266, blend: 0.35, cell: 0.36, stripes: { f: 4.5, axis: 0 }, add: both([ell([2.8, 118.6, 8], [2.6, 3.2, 1.5]), ell([2.8, 112.4, 8.3], [2.6, 3, 1.5]), ell([2.8, 106.4, 8.3], [2.6, 3, 1.5]), ell([2.5, 97.4, 8], [2.3, 6, 1.4])]) },
  { id: 'obliques', sys: ['muscular'], color: 0xc05046, blend: 1.8, cell: 0.45, stripes: { f: 3.4, axis: 1 }, add: both([ell([8.8, 108.6, 3], [3.9, 9.6, 5.8]), ell([11.6, 104, -0.6], [2.6, 6, 6]), cap([12.6, 125.6, 3.4], [11.4, 115, 5.6], 1.4, 1.8), cap([13.6, 125, -0.4], [12.6, 115, 0.6], 1.4, 1.6)]) },
  { id: 'glutes', sys: ['muscular'], color: 0xb84840, blend: 1.6, cell: 0.45, stripes: { f: 3.2, axis: 1 }, add: both([ell([7, 91.4, -6.6], [6.4, 7.4, 4.6]), ell([12, 95, -2.6], [3, 5, 4.6])]) },
  { id: 'quadriceps', sys: ['muscular'], color: 0xd06156, blend: 0.9, cell: 0.45, stripes: { f: 4, axis: 0 }, add: both([cap([9.6, 89, 4.6], [10, 72, 5.4], 1.8, 2.9), cap([10, 72, 5.4], [9.7, 53.4, 4.4], 2.9, 0.9), cap([13.6, 84, 1.8], [13.6, 70, 2.4], 2.2, 3.1), cap([13.6, 70, 2.4], [11.2, 54, 3], 3.1, 1), cap([7, 74, 3.6], [6.8, 60, 3.4], 2.2, 2.9), cap([6.8, 60, 3.4], [8.6, 53, 3.4], 2.8, 1)]) },
  { id: 'hamstrings', sys: ['muscular'], color: 0xb0453e, blend: 0.8, cell: 0.45, stripes: { f: 4, axis: 0 }, add: both([cap([7, 85, -3.6], [7.4, 69, -4.2], 2, 2.9), cap([7.4, 69, -4.2], [7, 47, -3], 2.9, 0.7), cap([10.6, 84, -4], [11.6, 68, -4.2], 1.9, 2.8), cap([11.6, 68, -4.2], [12.2, 47, -2.6], 2.8, 0.7)]) },
  { id: 'adductors', sys: ['muscular'], color: 0xc4544a, blend: 1.2, cell: 0.42, stripes: { f: 4, axis: 0 }, add: both([cap([3.4, 86, 1.6], [5.6, 76, 0.4], 2.2, 3.2), cap([5.6, 76, 0.4], [8.2, 60, -0.4], 3.1, 1.1)]) },
  { id: 'calves', sys: ['muscular'], color: 0xc9584d, blend: 0.8, cell: 0.4, stripes: { f: 4.5, axis: 0 }, add: both([cap([7.8, 46, -3], [7.7, 37.4, -4.4], 1.3, 2.6), cap([7.7, 37.4, -4.4], [9.2, 23, -4.2], 2.6, 1), cap([11.6, 46, -3], [11.8, 38, -4.4], 1.3, 2.5), cap([11.8, 38, -4.4], [9.8, 23, -4.2], 2.5, 1), cap([9.5, 24, -4.2], [9.6, 6.4, -5.4], 1, 0.55)]) },
  { id: 'tibialis', sys: ['muscular'], color: 0xd46a5e, blend: 0.6, cell: 0.36, stripes: { f: 5, axis: 0 }, add: both([cap([11.4, 43.4, 1.4], [11.2, 33, 1.6], 1.2, 1.7), cap([11.2, 33, 1.6], [8.4, 9, 2], 1.7, 0.45), cap([13.2, 42, -1], [13.2, 30, -1], 1.2, 1.5), cap([13.2, 30, -1], [12.2, 9, -2.4], 1.5, 0.45)]) },

  // ── Cardiovascular ──
  { id: 'heart', sys: ['cardiovascular'], color: PAL.heart, blend: 1.6, cell: 0.34, add: [cap([0.6, 127.6, 3], [4.8, 121.6, 5.6], 3.4, 1.7), ell([-1.8, 126, 3.2], [2.6, 3.4, 2.8]), ell([1.4, 129.2, 1.2], [2.8, 2.2, 2.4])] },

  // ── Nervioso ──
  { id: 'brain', sys: ['nervous'], color: PAL.brain, blend: 0.25, cell: 0.32, relief: 'gyri', add: both([ell([3.05, 165, 1.8], [2.95, 4.9, 5.4]), ell([3, 164.6, -3.4], [2.9, 4.7, 4.4]), ell([4.2, 161.4, 1.4], [2.2, 2.4, 4.2])]) },
  { id: 'cerebellum', sys: ['nervous'], color: 0xd98d8a, blend: 0.5, cell: 0.26, relief: 'folia', add: both([ell([2.1, 158.8, -4.8], [2.6, 2.1, 2.3])]) },
  { id: 'brainstem', sys: ['nervous'], color: 0xf0c9a0, blend: 0.9, cell: 0.26, add: [cap([0, 161, -0.8], [0, 157.6, -1.4], 1.2, 1.5), cap([0, 157.4, -1.4], [0, 152.4, -2.4], 1.1, 0.75)] },
  { id: 'eyes', sys: ['nervous'], color: 0xf7f5ee, cell: 0.2, add: both([ell([2.9, 159, 7.7], 1.2)]) },
  { id: 'innerEar', sys: ['nervous'], color: 0xe0b35a, blend: 0.3, cell: 0.2, add: both([ell([5.4, 158.4, -0.4], 0.75), cap([5.6, 159, -0.6], [5.9, 160.2, -1], 0.3, 0.3)]) },

  // ── Endocrino ──
  { id: 'hypothalamus', sys: ['endocrine'], color: 0xd9a4e0, cell: 0.2, add: [ell([0, 160.4, 1.4], [1, 0.8, 1.1])] },
  { id: 'pituitary', sys: ['endocrine'], color: 0xb35fd0, blend: 0.3, cell: 0.14, add: [ell([0, 158.5, 1.8], [0.75, 0.55, 0.65]), cap([0, 159.8, 1.6], [0, 158.8, 1.8], 0.2, 0.2)] },
  { id: 'pineal', sys: ['endocrine'], color: 0x8f79d8, cell: 0.14, add: [ell([0, 161, -2.4], [0.5, 0.45, 0.7])] },
  { id: 'thyroid', sys: ['endocrine'], color: 0xc05a86, blend: 0.6, cell: 0.2, add: [...both([cap([1.7, 142.6, 2.6], [2, 146, 1.7], 1, 0.6)]), cap([-1.4, 143, 3.3], [1.4, 143, 3.3], 0.55, 0.55)] },
  { id: 'parathyroids', sys: ['endocrine'], color: 0xf0b23e, cell: 0.12, add: both([ell([1.7, 145, 0.6], 0.36), ell([1.6, 142.6, 1.1], 0.36)]) },
  { id: 'adrenals', sys: ['endocrine'], color: 0xe6b552, blend: 0.5, cell: 0.2, add: [cap([4.6, 113, -5], [6.6, 112, -5.4], 0.9, 0.6), cap([-4.6, 111, -5], [-6.6, 110, -5.4], 0.9, 0.6)] },

  // ── Linfático ──
  { id: 'thymus', sys: ['lymphatic', 'endocrine'], color: 0xe3b7a6, blend: 0.7, cell: 0.28, relief: 'lobes', add: both([ell([1.2, 131, 6], [1.5, 3.4, 0.9])]) },
  { id: 'spleen', sys: ['lymphatic'], color: PAL.spleen, blend: 0.8, cell: 0.34, add: [ell([10, 110.6, -3.6], [2, 4.8, 3.2])], cut: [ell([6.6, 110.6, -1.6], [2.4, 4, 3])] },
  { id: 'tonsils', sys: ['lymphatic'], color: 0xd98f8a, cell: 0.16, add: both([ell([2, 152, 2], [0.7, 1, 0.8])]) },

  // ── Respiratorio ──
  { id: 'nasalCavity', sys: ['respiratory'], color: 0xe9b0a4, blend: 1, cell: 0.28, add: [...both([ell([0.9, 157, 6], [0.8, 2.6, 3.8])]), cap([0, 155.6, 1.4], [0, 149, 0.6], 1.3, 1.2)] },
  { id: 'larynx', sys: ['respiratory'], color: PAL.cartilage, blend: 0.5, cell: 0.2, add: [ell([0, 147.4, 2.2], [1.7, 1.8, 1.6]), cap([0, 149, 1.4], [0, 150.6, 0.8], 0.8, 0.5), cap([-1.2, 145.4, 2], [1.2, 145.4, 2], 0.7, 0.7)] },
  { id: 'lungR', sys: ['respiratory'], color: PAL.lung, blend: 2, cell: 0.4, relief: 'lung', add: [ell([-7.4, 125.4, -0.6], [5.2, 11, 6.8]), ell([-6, 133.6, -1.4], [3.4, 4, 4.2]), ell([-7.8, 118.6, -1.4], [5.4, 6, 6.6])], cut: [ell([-3.5, 107.4, 0], [11.5, 9.4, 10]), ell([0.4, 125.4, 3.2], [4.2, 5.4, 4.6])] },
  { id: 'lungL', sys: ['respiratory'], color: 0xe0908a, blend: 2, cell: 0.4, relief: 'lung', add: [ell([7.6, 125.4, -0.8], [5, 11, 6.8]), ell([6, 133.6, -1.4], [3.4, 4, 4.2]), ell([8.2, 118.4, -1.6], [5, 6, 6.4])], cut: [ell([5, 106.8, 0], [10.5, 9.2, 10]), ell([2.6, 124.6, 4], [5, 6, 4.8])] },
  { id: 'diaphragm', sys: ['respiratory'], color: 0xb84f47, blend: 2, cell: 0.42, relief: 'dome', add: [ell([-4.6, 107.4, -0.4], [9.4, 9, 9]), ell([5, 106.8, -0.4], [9, 8.6, 9])] },

  // ── Digestivo ──
  { id: 'mouth', sys: ['digestive'], color: 0xd7747a, blend: 0.8, cell: 0.26, add: [ell([0, 151.4, 5], [2.2, 1.2, 3.2]), cap([0, 151, 2.6], [0, 149, 2], 1.4, 1)] },
  { id: 'salivary', sys: ['digestive'], color: 0xe9c08c, cell: 0.22, relief: 'lobes', add: both([ell([5.6, 154.4, 1], [0.9, 1.9, 1.3]), ell([3.6, 149.4, 3.6], [1, 0.8, 1.3])]) },
  { id: 'stomach', sys: ['digestive'], color: PAL.stomach, blend: 1.6, cell: 0.36, add: [ell([6.2, 113, -0.2], [3.2, 3.2, 3.2]), cap([6.4, 111, 0.6], [5, 104.4, 3.4], 3, 2.6), cap([5, 104.2, 3.4], [-0.8, 103.4, 3.2], 2.4, 1.3)] },
  { id: 'liver', sys: ['digestive'], color: PAL.liver, blend: 2.6, cell: 0.42, add: [ell([-6, 109.6, 0.8], [6.8, 5.6, 7]), cap([-2, 111.2, 3.2], [4.6, 111.6, 4.8], 3.4, 1.3)], cut: [ell([0, 100.4, 0], [15, 5.6, 13])] },
  { id: 'gallbladder', sys: ['digestive'], color: PAL.bile, blend: 0.4, cell: 0.2, add: [cap([-4.4, 105.8, 4.2], [-5.4, 103.2, 6.4], 0.6, 1.25)] },
  { id: 'pancreas', sys: ['digestive', 'endocrine'], color: PAL.pancreas, blend: 0.9, cell: 0.26, relief: 'lobes', add: [ell([-2.8, 101.6, -0.6], [1.9, 2.1, 1.3]), cap([-2, 102.4, -0.4], [3, 104.2, -1], 1.2, 1.1), cap([3, 104.2, -1], [8, 107, -3], 1.1, 0.65)] },
  { id: 'rectum', sys: ['digestive'], color: 0xb66d5c, blend: 0.8, cell: 0.3, add: [cap([0.4, 90.2, -4.6], [0, 85.6, -4.8], 1.6, 1.9), cap([0, 85.6, -4.8], [0, 82, -3.6], 1.7, 0.9)] },

  // ── Urinario ──
  { id: 'kidneys', sys: ['urinary'], color: PAL.kidney, blend: 0.6, cell: 0.28, add: [ell([6.2, 107.4, -5], [2.5, 4.8, 2]), ell([-6.2, 105.6, -5], [2.5, 4.8, 2])], cut: [ell([3.4, 107.4, -4.6], [1.5, 1.8, 1.4]), ell([-3.4, 105.6, -4.6], [1.5, 1.8, 1.4])] },
  { id: 'bladder', sys: ['urinary'], color: 0xe0b56a, blend: 1, cell: 0.28, add: [ell([0, 88.6, 3.6], [3.2, 2.6, 2.8]), cap([0, 87.4, 3], [0, 85.4, 2.4], 1.6, 0.8)] },

  // ── Reproductor ──
  { id: 'uterus', sys: ['reproductive'], sex: 'f', color: PAL.uterus, blend: 1, cell: 0.22, add: [cap([0, 90.8, -0.8], [0, 92.6, 0.4], 1, 1.3), ell([0, 94.4, 2], [2.4, 1.9, 1.9])] },
  { id: 'ovaries', sys: ['reproductive', 'endocrine'], sex: 'f', color: PAL.ovary, cell: 0.2, add: both([ell([5.6, 93.2, -0.6], [1.5, 0.95, 0.9])]) },
  { id: 'vagina', sys: ['reproductive'], sex: 'f', color: 0xc8606f, blend: 0.5, cell: 0.22, add: [cap([0, 90.4, -1], [0, 83, 1], 1, 0.9)] },
  { id: 'testes', sys: ['reproductive', 'endocrine'], sex: 'm', color: 0xf0d8c4, cell: 0.22, add: both([ell([1.9, 78.4, 4.6], [1.4, 2.1, 1.5])]) },
  { id: 'epididymides', sys: ['reproductive'], sex: 'm', color: 0xd99a76, blend: 0.4, cell: 0.18, add: both([cap([2.2, 80.6, 3.4], [2.4, 78.2, 2.8], 0.75, 0.5), cap([2.4, 78.2, 2.8], [2, 76.4, 3.4], 0.5, 0.5)]) },
  { id: 'prostate', sys: ['reproductive'], sex: 'm', color: 0xc77a86, blend: 0.6, cell: 0.22, add: both([ell([0.8, 84.2, 1.8], [1.3, 1.3, 1.3])]) },
  { id: 'seminalVesicles', sys: ['reproductive'], sex: 'm', color: 0xe6b8a0, blend: 0.4, cell: 0.2, relief: 'lobes', add: both([cap([0.8, 86, -0.4], [2.8, 88, -1.4], 0.6, 0.9)]) },
  { id: 'penis', sys: ['reproductive'], sex: 'm', color: 0xd9998a, blend: 0.6, cell: 0.26, add: [cap([0, 84.6, 4.6], [0, 83.4, 7.6], 1.1, 1.25), cap([0, 83.4, 7.6], [0, 76.6, 8.8], 1.25, 1.2)] },
];

// ── Estructuras tubulares ────────────────────────────────────────────────────────────────────────────────────────────
const RIB = Array.from({ length: 12 }, (_, i) => {
  const y0 = 135.4 - i * 2.15;
  const w = [6.6, 9, 10.6, 11.7, 12.4, 12.8, 13, 12.9, 12.6, 12, 11, 9.4][i];
  const d = [5.4, 7.2, 8.4, 9, 9.3, 9.4, 9.2, 8.8, 8.2, 7.6, 7, 6][i];
  const end = i < 7 ? 1 : i < 10 ? 0.86 - (i - 7) * 0.07 : 0.5 - (i - 10) * 0.12;
  const zb = spineZ(y0) - 0.6;
  const drop = [3.6, 5, 6.2, 7, 7.8, 8.6, 9.2, 9.6, 9.6, 9.2, 6.4, 5][i];
  const pts: Vec3[] = [];
  for (let k = 0; k <= 10; k++) {
    const t = (k / 10) * end;
    const a = -Math.PI / 2 + t * Math.PI * 0.93;
    const x = Math.cos(a) * w + 1.4 * (1 - t);
    const z = Math.sin(a) * d * (a < 0 ? 1.02 : 0.98) - 0.2;
    pts.push([Math.max(1.4, x), y0 - drop * Math.pow(t, 1.15), k === 0 ? zb : Math.max(z, zb - 2.4)]);
  }
  return pts;
});
/** Cartílagos costales: del extremo de la costilla al esternón (las falsas se unen a la de arriba). */
const COSTAL = RIB.slice(0, 10).map((p, i): Vec3[] => {
  const a = p[p.length - 1];
  const y = i < 7 ? 133.4 - i * 2.1 : 119.6 - (i - 7) * 0.3;
  return [a, [a[0] * 0.6 + 0.7, a[1] * 0.62 + y * 0.38 - (i > 3 ? 0.5 : 0), Math.max(a[2], 7.6) + 0.5], [1.7, y, 8.7]];
});

const SMALL: Vec3[] = (() => {
  const pts: Vec3[] = [[-0.8, 103.4, 3.2], [-4.6, 103.4, 1.6], [-5.2, 100.4, 0.2], [-2.6, 98.4, -0.2], [2.4, 99.4, 1], [6, 100, 2.6]];
  const rows = 6;
  for (let r = 0; r < rows; r++) {
    const y = 99 - r * 2.05;
    const w = 6.8 - Math.max(0, r - 3) * 1.4;
    for (let k = 0; k <= 6; k++) {
      const t = k / 6;
      const x = (r % 2 ? -1 : 1) * (w - 2 * w * t);
      const front = Math.sin(t * Math.PI);
      pts.push([x, y + Math.sin(k * 2.4 + r) * 0.8, 3.2 + front * 2.6 + Math.cos(k * 3.1 + r * 1.7) * 1]);
    }
  }
  pts.push([-5.4, 88.4, 2], [-8, 90.4, 1.8]);
  return pts;
})();
export const COLON: Vec3[] = [[-8.8, 88.6, 2.4], [-9.4, 92, 1.8], [-9.8, 98, 0.8], [-9.6, 102.6, 1.4], [-6.4, 103, 4.4], [-1, 100.8, 6.6], [4, 101.6, 6.2], [8.8, 105.4, 2.6], [10.2, 104.6, -0.6], [10.2, 98, -1], [9.8, 91.8, 0.4], [6.2, 89, 1.8], [3, 91.4, -0.4], [0.6, 90.8, -3.6]];

export const TUBES: Tubes[] = [
  { id: 'ribs', sys: ['skeletal'], color: PAL.bone, list: RIB.flatMap((p) => pair(p, 0.52)) },
  { id: 'costalCartilage', sys: ['skeletal'], color: PAL.cartilage, list: COSTAL.flatMap((p) => pair(p, 0.46)) },
  { id: 'aorta', sys: ['cardiovascular'], color: PAL.artery, list: [{ pts: [[0.6, 128.6, 2.6], [-0.4, 132, 2.4], [0.4, 134.2, 0.6], [1.6, 133.8, -2.4], [1.6, 129, -4], [1.3, 118, -4], [0.8, 108, -2], [0.6, 101, -0.6]], r: 1.15, r2: 0.8 }] },
  {
    id: 'arteries', sys: ['cardiovascular'], color: PAL.artery,
    list: [
      ...pair([[0.6, 101, -0.6], [4.6, 95.6, 0.6], [8.4, 89, 3], [9.4, 72, 1.8], [8.8, 54, -2], [9.6, 46, -2.6], [9.9, 28, -2], [8.6, 9, 0.4], [9.8, 4.8, 6]], 0.62, 0.2),
      ...pair([[9.4, 42, -2.4], [11.4, 28, -2.8], [11, 9, -3]], 0.26, 0.16),
      ...pair([[1, 134.2, 0.4], [6, 137.2, 2.4], [15, 135, 0.6], [21, 128, 0.6], [24.6, 113, 0.6], [27.6, 102, 1.4], [30.9, 87, 3], [31.4, 80.6, 3.8]], 0.52, 0.18),
      ...pair([[25.2, 110, 0.4], [26.4, 101, 0], [29.4, 88, 2.6]], 0.24, 0.15),
      ...pair([[1, 134.6, 0.4], [2.4, 141, 1.2], [3.6, 149, 0.8], [3.8, 155, 0.6], [5.8, 161, 1.6], [5.4, 166, 3]], 0.44, 0.14),
      ...pair([[1, 108, -2.4], [3.4, 107, -4.2], [5.2, 106.6, -4.8]], 0.36, 0.25),
      { pts: [[1, 111, -2.6], [-1.4, 111, 0], [-5, 110, 1.4]], r: 0.36, r2: 0.2 }, { pts: [[1, 111, -2.6], [4.6, 110, -2.4], [8.6, 110.6, -3]], r: 0.32, r2: 0.2 },
      { pts: [[0.9, 108, -2], [0.6, 102, 1.6], [-2, 96, 3.4], [-5, 92, 3]], r: 0.34, r2: 0.15 }, { pts: [[0.8, 104, -1.2], [3.4, 98, 1], [7, 93, 1]], r: 0.26, r2: 0.13 },
    ],
  },
  { id: 'venaCava', sys: ['cardiovascular'], color: PAL.vein, list: [{ pts: [[-2.4, 128, 2.2], [-2.3, 133, 1.8], [-2.2, 136, 1.2]], r: 0.95, r2: 0.8 }, { pts: [[-2.2, 124.6, 2.2], [-2, 116, -1.6], [-1.6, 108, -2.8], [-1.4, 100, -1.6]], r: 1.05, r2: 0.9 }] },
  {
    id: 'veins', sys: ['cardiovascular'], color: PAL.vein,
    list: [
      ...pair([[1.6, 100, -1.6], [5.4, 95, -0.4], [7.4, 88.6, 2.6], [8, 72, 0.4], [7.6, 54, -3], [8, 45, -3.6], [7.4, 28, -3], [7.4, 9, 1], [8.6, 5, 5.6]], 0.6, 0.22),
      ...pair([[7.2, 87, 5.4], [6, 70, 5], [5.8, 50, 1.6], [6.4, 30, 0.6], [6.8, 9, 1.6]], 0.26, 0.18),
      ...pair([[2.2, 136, 1.2], [7.4, 136.4, 4], [15.4, 133.6, 2], [20, 127, 1.6], [23.6, 113, 1.8], [26.4, 102, 2.4], [29.8, 87, 3.4]], 0.5, 0.2),
      ...pair([[2.2, 136, 1.2], [3.8, 142, 1.6], [5, 150, 0.2], [5.4, 156, -1.4], [4.6, 163, -5]], 0.46, 0.2),
      ...pair([[1.7, 107.4, -2.8], [3.4, 106.2, -3.8], [5.2, 105.8, -4.2]], 0.42, 0.3),
      { pts: [[-4.4, 109, 1], [-1.6, 105.6, 0.4], [-0.4, 100, 2], [2.4, 95, 3.4]], r: 0.48, r2: 0.18 },
    ],
  },
  { id: 'pulmonaryVessels', sys: ['cardiovascular'], color: 0xa8405a, list: [{ pts: [[1.4, 128.4, 4], [1.8, 131, 2.4], [-1, 131.4, 0], [-5, 129.4, -1], [-8, 126, -1.4]], r: 0.95, r2: 0.3 }, { pts: [[1.8, 131, 2.4], [4.4, 131, 0], [7.4, 128, -1.4]], r: 0.85, r2: 0.3 }, { pts: [[-5, 129.4, -1], [-7, 133, -1]], r: 0.4, r2: 0.18 }, { pts: [[4.6, 131, 0], [6.4, 134.4, -1]], r: 0.4, r2: 0.18 }] },
  { id: 'spinalCord', sys: ['nervous'], color: 0xf6dd8e, list: [{ pts: [152.4, 146, 140, 134, 126, 118, 110, 105].map((y): Vec3 => [0, y, spineZ(y) - 1.7]), r: 0.72, r2: 0.5 }, ...[-0.5, 0, 0.5].map((x) => ({ pts: [[x * 0.4, 105.4, spineZ(105) - 1.7], [x, 99, -4.4], [x * 1.4, 92, -6.4]] as Vec3[], r: 0.22, r2: 0.12 }))] },
  {
    id: 'nerves', sys: ['nervous'], color: PAL.nerve,
    list: [
      ...pair([[0.5, 142, -4], [6, 138.6, -2], [15.4, 134, -0.4], [21.4, 125, -1], [24.2, 112, -2.4], [27.6, 100, -0.6], [30.6, 86, 2.6], [30.6, 76, 4]], 0.42, 0.12),
      ...pair([[0.5, 140.6, -4.4], [7, 136.8, -1.6], [16, 131.6, 0.6], [22.6, 122, 1], [25.6, 110, 0.8], [28.4, 98, 1.6], [31.6, 86, 3.4], [33, 76, 4.4]], 0.34, 0.1),
      ...pair([[1, 97, -5], [5, 91, -7], [8.4, 84, -5], [9.6, 66, -3.6], [9.6, 50, -3.8], [9.8, 30, -3.2], [9.2, 9, -2.4], [10.2, 3.6, 5]], 0.58, 0.14),
      ...pair([[1, 102, -4.4], [5.6, 96, 0.6], [9, 88, 4.2], [9.4, 74, 3], [8, 60, 2]], 0.36, 0.1),
      ...pair([[9.7, 48, -3.6], [12.8, 42, -1], [12.4, 26, 1], [10.6, 8, 2.4]], 0.26, 0.1),
      ...Array.from({ length: 9 }, (_, i) => 133 - i * 2.6).flatMap((y, i) => pair([[0.6, y, spineZ(y) - 1.6], [6.5, y - 0.8, -7], [11.4 + i * 0.12, y - 3.4, -1], [8.6, y - 6, 6]], 0.18, 0.08)),
      ...pair([[1, 153, -1.4], [3.4, 147, 0.4], [3, 137, 1], [2, 126, -1.4], [1.6, 114, -1.6]], 0.24, 0.12),
    ],
  },
  { id: 'opticNerves', sys: ['nervous'], color: 0xf0d37a, list: pair([[2.9, 159, 6.6], [1.4, 159.6, 3.6], [0, 159.8, 2.2]], 0.3, 0.3) },
  { id: 'trachea', sys: ['respiratory'], color: PAL.airway, list: [{ pts: [[0, 145, 2], [0, 138, 0.4], [0, 131.4, -1.4]], r: 0.95, haustra: 13 }] },
  {
    id: 'bronchi', sys: ['respiratory'], color: 0xb8ccd2,
    list: [
      { pts: [[0, 131.6, -1.4], [-3, 129.4, -1.6], [-5.6, 126, -1.6]], r: 0.75, r2: 0.5 }, { pts: [[0, 131.6, -1.4], [3.6, 129.2, -1.8], [6, 126.4, -1.8]], r: 0.68, r2: 0.48 },
      ...([[-5, 127, -1.6, -5.6, 134, -2], [-5.6, 126, -1.6, -9, 125.6, 2.4], [-5.6, 126, -1.6, -7.6, 118, -3.4], [-6.4, 122.6, -2.2, -9.8, 119.6, 1], [5, 127.6, -1.8, 5.8, 134, -2], [6, 126.4, -1.8, 9.4, 126, 1.6], [6, 126.4, -1.8, 8, 118, -3.4], [6.8, 122.6, -2.4, 10.2, 119.8, 0.6]] as number[][]).map((q) => ({ pts: [[q[0], q[1], q[2]], [(q[0] + q[3]) / 2, (q[1] + q[4]) / 2 + 0.5, (q[2] + q[5]) / 2], [q[3], q[4], q[5]]] as Vec3[], r: 0.42, r2: 0.16 })),
    ],
  },
  { id: 'esophagus', sys: ['digestive'], color: 0xc77a70, list: [{ pts: [[0, 149, 0.2], [0, 143, -0.4], [0, 133, -2.8], [0.6, 122, -3], [2.6, 114.6, -1.6], [4.6, 113, -0.8]], r: 0.72 }] },
  { id: 'smallIntestine', sys: ['digestive'], color: PAL.gut, list: [{ pts: SMALL, r: 1.15 }] },
  { id: 'colon', sys: ['digestive'], color: PAL.colon, list: [{ pts: COLON, r: 2, haustra: 24 }, { pts: [[-8.4, 88.4, 2], [-7.2, 86.6, 1.6], [-6.4, 87.2, 0.4]], r: 0.42 }] },
  { id: 'ureters', sys: ['urinary'], color: 0xe9c98a, list: [{ pts: [[3.6, 106.6, -4.4], [3.6, 100, -2.6], [4.2, 92.6, -1.4], [2.4, 88.4, 1.8]], r: 0.36 }, { pts: [[-3.6, 104.8, -4.4], [-3.6, 99, -2.6], [-4.2, 92.6, -1.4], [-2.4, 88.4, 1.8]], r: 0.36 }] },
  { id: 'urethraF', sys: ['urinary'], sex: 'f', color: 0xe0b56a, list: [{ pts: [[0, 85.8, 2.6], [0, 82.6, 3]], r: 0.45 }] },
  { id: 'urethraM', sys: ['urinary'], sex: 'm', color: 0xe0b56a, list: [{ pts: [[0, 85.8, 2.4], [0, 82.4, 2.4], [0, 83.4, 6.6], [0, 76, 8.8]], r: 0.4 }] },
  { id: 'uterineTubes', sys: ['reproductive'], sex: 'f', color: 0xd88a92, list: pair([[2, 94.8, 2], [4.4, 96, 1.4], [6.6, 95.2, 0.2], [6.6, 93.8, -0.6]], 0.34, 0.6) },
  { id: 'vasDeferens', sys: ['reproductive'], sex: 'm', color: 0xe8d2b0, list: pair([[2.1, 77, 3.2], [2.9, 82, 3.4], [5, 89.4, 5], [4.6, 91.4, 1.6], [1.6, 88, -0.8], [0.5, 85, 0.8]], 0.26) },
  { id: 'thoracicDuct', sys: ['lymphatic'], color: PAL.lymph, list: [{ pts: [[-0.4, 104, -3.4], [0, 118, -5], [0.6, 130, -4], [3, 137, -1], [5.4, 136.8, 2]], r: 0.4 }] },
  {
    id: 'lymphVessels', sys: ['lymphatic'], color: 0x8cc37d,
    list: [
      ...pair([[8, 5, 5], [7.4, 20, 1.6], [7, 44, 0.6], [6.6, 66, 4], [6.6, 87, 5.2], [3.4, 96, 0], [0.4, 104, -3]], 0.26, 0.34), ...pair([[10.6, 6, 4], [11.6, 28, 2], [10.4, 50, -3.6], [9, 72, 4.6], [7.4, 87, 5]], 0.2, 0.26),
      ...pair([[32, 78, 4], [29, 96, 2.4], [25.4, 111, 1.6], [21.6, 124, 2.4], [15.6, 132, 3], [6, 136.6, 3]], 0.22, 0.32), ...pair([[5.6, 157, 2], [4.8, 149, 2.4], [4, 141, 2.4], [5, 136.8, 2.4]], 0.22, 0.3), ...pair([[9, 121, 7.4], [12, 127, 5], [15, 131.6, 3]], 0.18, 0.24),
    ],
  },
];

/** Ganglios (se dibujan como un enjambre): cuello, axila, ingle, abdomen, codo y rodilla. */
export const NODES: Vec3[] = (() => {
  const half: Vec3[] = [[4.8, 149, 2.4], [4.2, 145, 2.8], [4, 141, 2.4], [5.2, 137.6, 3], [15, 131.8, 3], [16.6, 129.6, 2], [13.4, 129.8, 4], [17.4, 127, 0.8], [12.2, 126.6, 5], [6.8, 87.4, 5.4], [8, 85.4, 5.6], [5.8, 85, 5.4], [7, 82.4, 5.4], [3.2, 96, 0], [2.2, 100, -1.6], [25.2, 111.6, 1.6], [10.2, 50, -3.8]];
  return [...half, ...half.map((p): Vec3 => [-p[0], p[1], p[2]]), [0.4, 104, -3.2], [-1, 106, -1], [1.6, 130, -2]];
})();
export const NODES_ORGAN = { id: 'lymphNodes', sys: ['lymphatic'] as SystemId[], color: 0x5fa052 };

/** Cavidades corporales (recorrido de planos y cavidades). */
export const CAVITIES: Array<{ id: string; color: number; add: Volume[]; blend?: number }> = [
  { id: 'cranialCavity', color: 0x7fb6e8, add: [ell([0, 163.6, -0.4], [6, 6.6, 7.6])] },
  { id: 'vertebralCanal', color: 0x9ad0b0, add: [150, 142, 134, 126, 118, 110, 102, 96].slice(0, -1).map((y, i, a) => cap([0, y, spineZ(y) - 1.7], [0, a[i + 1] ?? 95, spineZ(a[i + 1] ?? 95) - 1.7], 1, 1)) },
  { id: 'thoracicCavity', color: 0xf0a08c, blend: 3, add: both([ell([6.4, 125.6, -0.2], [6, 11.4, 7.6])]) },
  { id: 'abdominalCavity', color: 0xf0cf7a, blend: 3, add: [ell([0, 105, 1.6], [10.8, 9.4, 7])] },
  { id: 'pelvicCavity', color: 0xc9a0dc, blend: 2, add: [ell([0, 90, 0], [6, 5.6, 5.4])] },
];
export const mirrored = mirrorX;

/** Piezas del cuerpo por sistema, para el árbol y las pruebas. */
export function bodyParts(sys: SystemId, sex: Sex = 'f'): string[] {
  const ok = (o: { sys: SystemId[]; sex?: Sex }) => o.sys.includes(sys) && (!o.sex || o.sex === sex);
  const out = [...ORGANS.filter(ok).map((o) => o.id), ...TUBES.filter(ok).map((o) => o.id)];
  if (sys === 'lymphatic') out.push('lymphNodes');
  if (sys === 'integumentary') out.push('skin', 'scalpHair', 'nails');
  return out;
}
/** Volúmenes de contacto del cuerpo para el desmontaje. */
export function bodyVolumes(ids: string[]): Record<string, Volume[]> {
  const out: Record<string, Volume[]> = {};
  for (const o of ORGANS) if (ids.includes(o.id)) out[o.id] = o.add;
  for (const t of TUBES) if (ids.includes(t.id)) out[t.id] = t.list.flatMap((l) => l.pts.slice(1).map((p, i) => cap(l.pts[i], p, l.r, l.r2 ?? l.r)));
  return out;
}
