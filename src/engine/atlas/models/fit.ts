/** Lleva un punto del cuerpo esquemático del atlas al cuerpo real (coeficientes de `scripts/atlas-models/landmarks.mjs`). */
import * as THREE from 'three';
import type { Volume } from '../../../simulation/atlas-world/geometry';
import type { Vec3 } from '../../../simulation/atlas-world/types';
import data from './fit.json';

/** Placas delgadas con núcleo |r|: centros y pesos (los cuatro últimos son el término afín). */
function warp(AT: readonly Vec3[], W: readonly Vec3[], p: Vec3): Vec3 {
  const n = AT.length;
  const o: Vec3 = [0, 0, 0];
  for (let a = 0; a < 3; a++) o[a] = W[n][a] + p[0] * W[n + 1][a] + p[1] * W[n + 2][a] + p[2] * W[n + 3][a];
  for (let i = 0; i < n; i++) {
    const r = Math.hypot(p[0] - AT[i][0], p[1] - AT[i][1], p[2] - AT[i][2]);
    for (let a = 0; a < 3; a++) o[a] += r * W[i][a];
  }
  return o;
}
export const toReal = (p: Vec3): Vec3 => warp(data.at as unknown as Vec3[], data.w as unknown as Vec3[], p);
/** Deformación suave que lleva cada punto de partida a su destino: adapta recorridos y conductos a un órgano real. */
export function warpTo(pairs: ReadonlyArray<readonly [Vec3, Vec3]>): (p: Vec3) => Vec3 {
  const n = pairs.length;
  const N = n + 4;
  const A = Array.from({ length: N }, () => new Float64Array(N + 3));
  pairs.forEach(([a, b], i) => {
    pairs.forEach(([c], j) => { A[i][j] = Math.hypot(a[0] - c[0], a[1] - c[1], a[2] - c[2]); });
    A[i][i] -= 0.05;
    for (let k = 0; k < 4; k++) A[i][n + k] = A[n + k][i] = k ? a[k - 1] : 1;
    for (let k = 0; k < 3; k++) A[i][N + k] = b[k];
  });
  for (let c = 0; c < N; c++) {
    let p = c;
    for (let r = c + 1; r < N; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    for (let r = 0; r < N; r++) if (r !== c) { const f = A[r][c] / A[c][c]; if (f) for (let k = c; k < N + 3; k++) A[r][k] -= f * A[c][k]; }
  }
  const at = pairs.map((q) => q[0]);
  const w = A.map((r, i): Vec3 => [r[N] / r[i], r[N + 1] / r[i], r[N + 2] / r[i]]);
  return (p) => warp(at, w, p);
}
export const volumeToReal = (v: Volume): Volume => (v.k === 'cap' ? { ...v, a: toReal(v.a), b: toReal(v.b) } : { ...v, c: toReal(v.c) });
/** Copia deformada de una malla con `at`: conserva color y cara; las normales se recalculan. */
export function fitGeometry(g: THREE.BufferGeometry, at: (p: Vec3) => Vec3): THREE.BufferGeometry {
  const out = g.clone();
  const p = out.getAttribute('position');
  for (let i = 0; i < p.count; i++) p.setXYZ(i, ...at([p.getX(i), p.getY(i), p.getZ(i)]));
  out.computeVertexNormals();
  return out;
}
