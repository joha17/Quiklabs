/**
 * Proporciones femeninas del cuerpo de referencia. BodyParts3D solo ofrece un cuerpo masculino completo: esta deformación
 * suave lo lleva a las proporciones medias de una mujer adulta (hombros y cintura más estrechos, pelvis más ancha, miembros
 * y cuello más finos, menor estatura). Se aplica igual a piel, huesos, músculos, vasos y órganos, así todo sigue encajando.
 */
import * as THREE from 'three';
import type { Volume } from '../../../simulation/atlas-world/geometry';
import type { Vec3 } from '../../../simulation/atlas-world/types';
import type { FlowPath } from './index';

/** Estatura femenina respecto a la del modelo. */
const HEIGHT = 0.945;
/** Por altura (cm): ancho, fondo, centro del fondo, eje del brazo, su desplazamiento, su grosor y límite entre tronco y brazo. */
const KNOTS: ReadonlyArray<readonly number[]> = [
  // y, ancho, fondo, centro z, eje x, desplaz., grosor, límite
  [-5, 0.93, 0.93, -3, 28, -0.4, 0.93, 21],
  [8, 0.93, 0.93, -4.5, 28, -0.4, 0.93, 21],
  [30, 0.955, 0.93, -4.5, 28, -0.4, 0.93, 21],
  [46, 0.965, 0.95, -3, 28, -0.4, 0.93, 21],
  [62, 1.03, 1.02, -2, 28, -0.4, 0.93, 21],
  [76, 1.085, 1.05, -2, 28, -0.5, 0.92, 20.5],
  [86, 1.1, 1.06, -1.5, 27, -0.8, 0.9, 19.6],
  [95, 1.075, 1.03, -1, 25, -1.3, 0.88, 18.8],
  [104, 0.985, 0.96, 0, 23, -2, 0.88, 17.4],
  [112, 0.865, 0.91, 0, 21.8, -2.4, 0.87, 16.4],
  [119, 0.865, 0.91, 0, 21, -2.4, 0.86, 16.2],
  [128, 0.895, 0.93, 0, 20.4, -2.2, 0.86, 16.2],
  [136, 0.905, 0.93, -1, 20, -2, 0.87, 16.5],
  [142, 0.9, 0.91, -2, 19, -1.9, 0.88, 17],
  [148, 0.85, 0.88, -1.5, 19, -1.9, 0.88, 17],
  [153, 0.92, 0.94, 0, 19, -1.9, 0.88, 17],
  [160, 0.96, 0.96, 0, 19, -1.9, 0.88, 17],
  [180, 0.965, 0.965, 0, 19, -1.9, 0.88, 17],
];
const Y0 = KNOTS[0][0];
const STEP = 0.25;
const COLS = 7;
/** Tabla fina con interpolación cúbica entre nudos: la deformación no deja escalones en la piel. */
const TABLE = (() => {
  const n = Math.round((KNOTS[KNOTS.length - 1][0] - Y0) / STEP) + 1;
  const out = new Float64Array(n * COLS);
  const slope = (i: number, c: number) => {
    if (i === 0 || i === KNOTS.length - 1) return 0;
    const a = (KNOTS[i][c] - KNOTS[i - 1][c]) / (KNOTS[i][0] - KNOTS[i - 1][0]);
    const b = (KNOTS[i + 1][c] - KNOTS[i][c]) / (KNOTS[i + 1][0] - KNOTS[i][0]);
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  };
  for (let j = 0, k = 0; j < n; j++) {
    const y = Y0 + j * STEP;
    while (k < KNOTS.length - 2 && y > KNOTS[k + 1][0]) k++;
    const [p, q] = [KNOTS[k], KNOTS[k + 1]];
    const h = q[0] - p[0];
    const t = (y - p[0]) / h;
    for (let c = 1; c <= COLS; c++) out[j * COLS + c - 1] = (1 + 2 * t) * (1 - t) ** 2 * p[c] + t * (1 - t) ** 2 * h * slope(k, c) + t * t * (3 - 2 * t) * q[c] + t * t * (t - 1) * h * slope(k + 1, c);
  }
  return out;
})();
const ROWS = TABLE.length / COLS;
const smooth = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Lleva un punto del cuerpo de referencia al cuerpo femenino. */
export function toFemale(p: Readonly<Vec3>): Vec3 {
  const [x, y, z] = p;
  const f = Math.min(ROWS - 1.001, Math.max(0, (y - Y0) / STEP));
  const i = Math.floor(f);
  const t = f - i;
  const at = (c: number) => TABLE[i * COLS + c] * (1 - t) + TABLE[(i + 1) * COLS + c] * t;
  const s = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  // Mandíbula algo más fina que el resto de la cara.
  const jaw = 1 - 0.05 * smooth(156, 151, y) * smooth(146, 150, y) * smooth(-1, 3, z);
  const bx = ax * at(0) * jaw;
  const zc = at(2);
  const bz = zc + (z - zc) * at(1);
  const edge = at(6);
  const half = 0.9 + 2.4 * smooth(124, 135, y);
  const w = smooth(edge - half, edge + half, ax);
  if (w === 0) return [s * bx * HEIGHT, y * HEIGHT, bz * HEIGHT];
  const [c, k] = [at(3), at(5)];
  const lx = c + at(4) + (ax - c) * k;
  const lz = -3 + (z + 3) * k;
  return [s * (bx + (lx - bx) * w) * HEIGHT, y * HEIGHT, (bz + (lz - bz) * w) * HEIGHT];
}

/** Volumen de selección y de etiqueta en el cuerpo femenino. */
export function volumeToFemale(v: Volume): Volume {
  if (v.k === 'cap') return { ...v, a: toFemale(v.a), b: toFemale(v.b) };
  if (v.k !== 'ell') return { ...v, c: toFemale(v.c) };
  const r = v.r.map((h, a) => {
    const [p, q]: [Vec3, Vec3] = [[...v.c], [...v.c]];
    p[a] -= h; q[a] += h;
    return Math.abs(toFemale(q)[a] - toFemale(p)[a]) / 2;
  });
  return { ...v, c: toFemale(v.c), r: [r[0], r[1], r[2]] };
}
export const pathToFemale = (f: FlowPath): FlowPath => {
  const pts = f.pts.slice();
  for (let i = 0; i < pts.length; i += 3) pts.splice(i, 3, ...toFemale([pts[i], pts[i + 1], pts[i + 2]]));
  return { r: f.r * 0.9, pts };
};

/** Atributos de una malla en el cuerpo femenino; las normales siguen la deformación local de la superficie. */
export function femaleSurface(position: THREE.BufferAttribute, normal: THREE.BufferAttribute): { position: THREE.BufferAttribute; normal: THREE.BufferAttribute } {
  const n = position.count;
  const P = new Float32Array(n * 3);
  const N = new Float32Array(n * 3);
  const E = 0.05;
  const [v, a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let i = 0; i < n; i++) {
    const p: Vec3 = [position.getX(i), position.getY(i), position.getZ(i)];
    v.fromBufferAttribute(normal, i);
    a.set(Math.abs(v.y) < 0.8 ? 0 : 1, Math.abs(v.y) < 0.8 ? 1 : 0, 0).cross(v).normalize();
    b.crossVectors(v, a);
    const o = toFemale(p);
    const q = toFemale([p[0] + a.x * E, p[1] + a.y * E, p[2] + a.z * E]);
    const r = toFemale([p[0] + b.x * E, p[1] + b.y * E, p[2] + b.z * E]);
    a.set(q[0] - o[0], q[1] - o[1], q[2] - o[2]);
    b.set(r[0] - o[0], r[1] - o[1], r[2] - o[2]);
    c.crossVectors(a, b).normalize();
    P.set(o, i * 3);
    N.set([c.x, c.y, c.z], i * 3);
  }
  return { position: new THREE.BufferAttribute(P, 3), normal: new THREE.BufferAttribute(N, 3) };
}
