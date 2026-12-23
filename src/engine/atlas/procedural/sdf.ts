/**
 * Generador de superficies orgánicas: cada órgano se describe con volúmenes simples (los mismos del dominio) unidos
 * suavemente, con cortes y relieve opcionales, y se convierte en una malla indexada con redes de superficie.
 * Normales analíticas por gradiente: el sombreado queda liso con pocos triángulos.
 */
import * as THREE from 'three';
import type { Volume } from '../../../simulation/atlas-world/geometry';

export type Field = (x: number, y: number, z: number) => number;

const volumeDistance = (v: Volume): Field => {
  if (v.k === 'cap') {
    const [ax, ay, az] = v.a;
    const bx = v.b[0] - ax, by = v.b[1] - ay, bz = v.b[2] - az;
    const L2 = bx * bx + by * by + bz * bz || 1e-9;
    const { ra, rb } = v;
    return (x, y, z) => {
      const px = x - ax, py = y - ay, pz = z - az;
      let t = (px * bx + py * by + pz * bz) / L2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - bx * t, dy = py - by * t, dz = pz - bz * t;
      return Math.sqrt(dx * dx + dy * dy + dz * dz) - (ra + (rb - ra) * t);
    };
  }
  if (v.k === 'ell') {
    const [cx, cy, cz] = v.c;
    const [rx, ry, rz] = v.r;
    return (x, y, z) => {
      const px = (x - cx) / rx, py = (y - cy) / ry, pz = (z - cz) / rz;
      const k0 = Math.sqrt(px * px + py * py + pz * pz);
      if (k0 < 1e-6) return -Math.min(rx, ry, rz);
      const qx = px / rx, qy = py / ry, qz = pz / rz;
      return (k0 * (k0 - 1)) / Math.sqrt(qx * qx + qy * qy + qz * qz);
    };
  }
  const [cx, cy, cz] = v.c;
  const [hx, hy, hz] = v.h;
  return (x, y, z) => {
    const qx = Math.abs(x - cx) - hx, qy = Math.abs(y - cy) - hy, qz = Math.abs(z - cz) - hz;
    const ox = Math.max(qx, 0), oy = Math.max(qy, 0), oz = Math.max(qz, 0);
    return Math.sqrt(ox * ox + oy * oy + oz * oz) + Math.min(Math.max(qx, qy, qz), 0);
  };
};

export interface BlobSpec {
  add: Volume[];
  cut?: Volume[];
  /** Radio de fusión entre volúmenes. */
  blend?: number;
  cutBlend?: number;
  /** Relieve sumado a la distancia (surcos, haustras, lóbulos). */
  relief?: Field;
  /** Transformación final del campo (cáscaras, recortes). */
  shape?: (d: number, x: number, y: number, z: number) => number;
}

export function fieldOf(s: BlobSpec): Field {
  const add = s.add.map(volumeDistance);
  const cut = (s.cut ?? []).map(volumeDistance);
  const k = s.blend ?? 0;
  const kc = s.cutBlend ?? k * 0.5;
  return (x, y, z) => {
    let d = add[0](x, y, z);
    for (let i = 1; i < add.length; i++) {
      const e = add[i](x, y, z);
      if (k > 0) {
        const h = Math.max(k - Math.abs(d - e), 0) / k;
        d = Math.min(d, e) - h * h * k * 0.25;
      } else if (e < d) d = e;
    }
    if (s.relief) d += s.relief(x, y, z);
    for (const c of cut) {
      const e = -c(x, y, z);
      if (kc > 0) {
        const h = Math.max(kc - Math.abs(d - e), 0) / kc;
        d = Math.max(d, e) + h * h * kc * 0.25;
      } else if (e > d) d = e;
    }
    return s.shape ? s.shape(d, x, y, z) : d;
  };
}

/** Caja que encierra los volúmenes sumados, con margen. */
export function boundsOf(vols: Volume[], pad: number): THREE.Box3 {
  const b = new THREE.Box3();
  const p = new THREE.Vector3();
  for (const v of vols) {
    if (v.k === 'cap') {
      for (const [c, r] of [[v.a, v.ra], [v.b, v.rb]] as const) {
        b.expandByPoint(p.set(c[0] - r, c[1] - r, c[2] - r));
        b.expandByPoint(p.set(c[0] + r, c[1] + r, c[2] + r));
      }
    } else {
      const r = v.k === 'ell' ? v.r : v.h;
      b.expandByPoint(p.set(v.c[0] - r[0], v.c[1] - r[1], v.c[2] - r[2]));
      b.expandByPoint(p.set(v.c[0] + r[0], v.c[1] + r[1], v.c[2] + r[2]));
    }
  }
  return b.expandByScalar(pad);
}

/** Malla de la superficie d = 0 dentro de la caja; `cell` es el lado de la celda. */
export function meshField(f: Field, box: THREE.Box3, cell: number, color?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number): THREE.BufferGeometry {
  const size = box.getSize(new THREE.Vector3());
  const nx = Math.max(4, Math.ceil(size.x / cell) + 2);
  const ny = Math.max(4, Math.ceil(size.y / cell) + 2);
  const nz = Math.max(4, Math.ceil(size.z / cell) + 2);
  const ox = box.min.x - cell * 0.5, oy = box.min.y - cell * 0.5, oz = box.min.z - cell * 0.5;
  const v = new Float32Array(nx * ny * nz);
  const at = (i: number, j: number, k: number) => i + nx * (j + ny * k);
  // Primera pasada por bloques de 4³: los que quedan lejos de la superficie se rellenan sin evaluar cada punto.
  const B = 4;
  const far = cell * B * 1.15;
  for (let k0 = 0; k0 < nz; k0 += B) for (let j0 = 0; j0 < ny; j0 += B) for (let i0 = 0; i0 < nx; i0 += B) {
    const c = f(ox + (i0 + 1.5) * cell, oy + (j0 + 1.5) * cell, oz + (k0 + 1.5) * cell);
    const skip = Math.abs(c) > far * 1.6;
    for (let k = k0; k < Math.min(nz, k0 + B); k++) for (let j = j0; j < Math.min(ny, j0 + B); j++) for (let i = i0; i < Math.min(nx, i0 + B); i++) {
      v[at(i, j, k)] = skip ? c : f(ox + i * cell, oy + j * cell, oz + k * cell);
    }
  }
  const pos: number[] = [];
  const idx: number[] = [];
  const cellV = new Int32Array(nx * ny * nz).fill(-1);
  const corner = [[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0], [0, 0, 1], [1, 0, 1], [0, 1, 1], [1, 1, 1]];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const val = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    let inside = 0;
    for (let c = 0; c < 8; c++) {
      val[c] = v[at(i + corner[c][0], j + corner[c][1], k + corner[c][2])];
      if (val[c] < 0) inside++;
    }
    if (inside === 0 || inside === 8) continue;
    let sx = 0, sy = 0, sz = 0, n = 0;
    for (const [a, b] of edges) {
      const va = val[a], vb = val[b];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      sx += corner[a][0] + (corner[b][0] - corner[a][0]) * t;
      sy += corner[a][1] + (corner[b][1] - corner[a][1]) * t;
      sz += corner[a][2] + (corner[b][2] - corner[a][2]) * t;
      n++;
    }
    cellV[at(i, j, k)] = pos.length / 3;
    pos.push(ox + (i + sx / n) * cell, oy + (j + sy / n) * cell, oz + (k + sz / n) * cell);
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) idx.push(a, c, b, a, d, c);
    else idx.push(a, b, c, a, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = v[at(i, j, k)] < 0;
    if (a !== v[at(i + 1, j, k)] < 0) quad(cellV[at(i, j - 1, k - 1)], cellV[at(i, j, k - 1)], cellV[at(i, j, k)], cellV[at(i, j - 1, k)], !a);
    if (a !== v[at(i, j + 1, k)] < 0) quad(cellV[at(i - 1, j, k - 1)], cellV[at(i - 1, j, k)], cellV[at(i, j, k)], cellV[at(i, j, k - 1)], !a);
    if (a !== v[at(i, j, k + 1)] < 0) quad(cellV[at(i - 1, j - 1, k)], cellV[at(i, j - 1, k)], cellV[at(i, j, k)], cellV[at(i - 1, j, k)], !a);
  }
  const N = pos.length / 3;
  const nor = new Float32Array(N * 3);
  const col = color ? new Float32Array(N * 3) : null;
  const tint = new THREE.Color();
  const e = cell * 0.35;
  for (let q = 0; q < N; q++) {
    let x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
    let gx = 0, gy = 0, gz = 0;
    for (let pass = 0; pass < 2; pass++) {
      gx = f(x + e, y, z) - f(x - e, y, z);
      gy = f(x, y + e, z) - f(x, y - e, z);
      gz = f(x, y, z + e) - f(x, y, z - e);
      const L = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
      gx /= L; gy /= L; gz /= L;
      if (pass === 0) {
        // Un paso hacia la superficie exacta: silueta más lisa que la rejilla.
        const d = Math.max(-cell * 0.5, Math.min(cell * 0.5, f(x, y, z)));
        x -= gx * d; y -= gy * d; z -= gz * d;
      }
    }
    pos[q * 3] = x; pos[q * 3 + 1] = y; pos[q * 3 + 2] = z;
    nor[q * 3] = gx; nor[q * 3 + 1] = gy; nor[q * 3 + 2] = gz;
    if (col) {
      tint.setHex(color!(x, y, z, gx, gy, gz));
      col[q * 3] = tint.r; col[q * 3 + 1] = tint.g; col[q * 3 + 2] = tint.b;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (col) g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
