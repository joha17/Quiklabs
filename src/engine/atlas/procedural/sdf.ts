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

/** Intersección con canto redondeado para paredes finas de semigrosor `w`: evita filos más delgados que la malla. */
export const lip = (w: number, a: number, ...rest: number[]): number => {
  const k = w * 1.4;
  for (const b of rest) {
    const h = Math.max(k - Math.abs(a - b), 0) / k;
    a = Math.max(a, b) + h * h * k * 0.25;
  }
  return a;
};

/**
 * Miembro continuo: cápsulas encadenadas punta con punta, con el radio interpolado por una curva. Fusionarlas de dos en
 * dos sumaría volumen en cada unión y el brazo saldría con bultos.
 */
const chainDistance = (caps: Cap[]): Field => {
  const n = caps.length;
  const r = [caps[0].ra, ...caps.slice(1).map((c, i) => (c.ra + caps[i].rb) / 2), caps[n - 1].rb];
  const len = caps.map((c) => Math.hypot(c.b[0] - c.a[0], c.b[1] - c.a[1], c.b[2] - c.a[2]) || 1e-6);
  // Pendientes monótonas: el radio nunca pasa de los valores dados.
  const m = r.map((_, i) => {
    if (i === 0 || i === n) return 0;
    const a = (r[i] - r[i - 1]) / len[i - 1], b = (r[i + 1] - r[i]) / len[i];
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  m[0] = (r[1] - r[0]) / len[0];
  m[n] = (r[n] - r[n - 1]) / len[n - 1];
  return (x, y, z) => {
    let best = Infinity;
    for (let i = 0; i < n; i++) {
      const { a, b } = caps[i];
      const L = len[i];
      const bx = b[0] - a[0], by = b[1] - a[1], bz = b[2] - a[2];
      const px = x - a[0], py = y - a[1], pz = z - a[2];
      let t = (px * bx + py * by + pz * bz) / (L * L);
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - bx * t, dy = py - by * t, dz = pz - bz * t;
      const t2 = t * t, t3 = t2 * t;
      const rad = (2 * t3 - 3 * t2 + 1) * r[i] + (t3 - 2 * t2 + t) * L * m[i] + (3 * t2 - 2 * t3) * r[i + 1] + (t3 - t2) * L * m[i + 1];
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz) - rad;
      if (d < best) best = d;
    }
    return best;
  };
};

type Cap = Extract<Volume, { k: 'cap' }>;
/** Reúne las cápsulas que empiezan donde termina otra. */
function parts(vols: Volume[]): Field[] {
  const out: Array<Cap[] | Volume> = [];
  for (const v of vols) {
    const c = v.k === 'cap' ? out.find((o): o is Cap[] => Array.isArray(o) && Math.hypot(...o[o.length - 1].b.map((q, i) => q - v.a[i])) < 0.01) : undefined;
    if (c) c.push(v as Cap);
    else out.push(v.k === 'cap' ? [v] : v);
  }
  return out.map((o) => (!Array.isArray(o) ? volumeDistance(o) : o.length === 1 ? volumeDistance(o[0]) : chainDistance(o)));
}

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
  const add = parts(s.add);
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
  const cells: number[] = [];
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
    cells.push(i, j, k);
    pos.push(ox + (i + sx / n) * cell, oy + (j + sy / n) * cell, oz + (k + sz / n) * cell);
  }
  const quads: number[] = [];
  const quad = (a: number, b: number, c: number, d: number, flip: boolean) => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) quads.push(a, d, c, b);
    else quads.push(a, b, c, d);
  };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const a = v[at(i, j, k)] < 0;
    if (a !== v[at(i + 1, j, k)] < 0) quad(cellV[at(i, j - 1, k - 1)], cellV[at(i, j, k - 1)], cellV[at(i, j, k)], cellV[at(i, j - 1, k)], !a);
    if (a !== v[at(i, j + 1, k)] < 0) quad(cellV[at(i - 1, j, k - 1)], cellV[at(i - 1, j, k)], cellV[at(i, j, k)], cellV[at(i, j, k - 1)], !a);
    if (a !== v[at(i, j, k + 1)] < 0) quad(cellV[at(i - 1, j - 1, k)], cellV[at(i, j - 1, k)], cellV[at(i, j, k)], cellV[at(i - 1, j, k)], !a);
  }
  const N = pos.length / 3;
  /** Arista viva dentro de una celda: punto que mejor cumple los planos de todas las caras que la cruzan. */
  const crease = (q: number): void => {
    const [i, j, k] = [cells[q * 3], cells[q * 3 + 1], cells[q * 3 + 2]];
    const pl: number[] = [];
    const h = cell * 0.04;
    for (const [a, b] of edges) {
      const va = v[at(i + corner[a][0], j + corner[a][1], k + corner[a][2])], vb = v[at(i + corner[b][0], j + corner[b][1], k + corner[b][2])];
      if (va < 0 === vb < 0) continue;
      const t = va / (va - vb);
      const x = ox + (i + corner[a][0] + (corner[b][0] - corner[a][0]) * t) * cell;
      const y = oy + (j + corner[a][1] + (corner[b][1] - corner[a][1]) * t) * cell;
      const z = oz + (k + corner[a][2] + (corner[b][2] - corner[a][2]) * t) * cell;
      const d = f(x, y, z);
      const gx = f(x + h, y, z) - d, gy = f(x, y + h, z) - d, gz = f(x, y, z + h) - d;
      const L = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
      pl.push(gx / L, gy / L, gz / L, (gx * x + gy * y + gz * z) / L - d);
    }
    const p = [pos[q * 3], pos[q * 3 + 1], pos[q * 3 + 2]];
    const m = pl.length / 4;
    for (let it = 0; it < 24; it++) {
      let fx = 0, fy = 0, fz = 0;
      for (let e2 = 0; e2 < pl.length; e2 += 4) {
        const r = pl[e2 + 3] - pl[e2] * p[0] - pl[e2 + 1] * p[1] - pl[e2 + 2] * p[2];
        fx += pl[e2] * r; fy += pl[e2 + 1] * r; fz += pl[e2 + 2] * r;
      }
      p[0] += fx / m; p[1] += fy / m; p[2] += fz / m;
    }
    pos[q * 3] = Math.max(ox + i * cell, Math.min(ox + (i + 1) * cell, p[0]));
    pos[q * 3 + 1] = Math.max(oy + j * cell, Math.min(oy + (j + 1) * cell, p[1]));
    pos[q * 3 + 2] = Math.max(oz + k * cell, Math.min(oz + (k + 1) * cell, p[2]));
  };
  const nor = new Float32Array(N * 3);
  const col = new Float32Array(N * 3);
  const tint = new THREE.Color();
  const e = cell * 0.35;
  const sharp = new Uint8Array(N);
  for (let q = 0; q < N; q++) {
    let x = pos[q * 3], y = pos[q * 3 + 1], z = pos[q * 3 + 2];
    let gx = 0, gy = 0, gz = 0;
    for (let pass = 0; pass < 2; pass++) {
      gx = f(x + e, y, z) - f(x - e, y, z);
      gy = f(x, y + e, z) - f(x, y - e, z);
      gz = f(x, y, z + e) - f(x, y, z - e);
      const L = Math.sqrt(gx * gx + gy * gy + gz * gz) || 1;
      gx /= L; gy /= L; gz /= L;
      if (pass === 0 && (L < e * 1.84 || Math.abs(f(x, y, z)) > cell * 0.05)) {
        // El punto medio de la celda no cae en la superficie: aquí hay una arista (corte, borde de un orificio).
        crease(q);
        sharp[q] = 1;
        x = pos[q * 3]; y = pos[q * 3 + 1]; z = pos[q * 3 + 2];
      } else if (pass === 0) {
        // Un paso hacia la superficie exacta: silueta más lisa que la rejilla.
        const d = Math.max(-cell * 0.5, Math.min(cell * 0.5, f(x, y, z)));
        x -= gx * d; y -= gy * d; z -= gz * d;
      }
    }
    pos[q * 3] = x; pos[q * 3 + 1] = y; pos[q * 3 + 2] = z;
    nor[q * 3] = gx; nor[q * 3 + 1] = gy; nor[q * 3 + 2] = gz;
    // Oclusión: si al alejarse de la superficie el campo crece menos de lo debido, hay otra pared cerca (surco, pliegue).
    let ao = 1;
    for (const h of [cell * 1.6, cell * 4.5]) ao -= 0.42 * (1 - Math.max(0, Math.min(1, f(x + gx * h, y + gy * h, z + gz * h) / h)));
    if (color) tint.setHex(color(x, y, z, gx, gy, gz)); else tint.setRGB(1, 1, 1);
    // En sombra la carne se ve más roja, no gris.
    col[q * 3] = tint.r * Math.pow(ao, 0.8); col[q * 3 + 1] = tint.g * ao; col[q * 3 + 2] = tint.b * ao;
  }
  // Cada cuadrilátero se parte a lo largo de la arista si la hay; si no, por la diagonal corta.
  const d2 = (a: number, b: number) => (pos[a * 3] - pos[b * 3]) ** 2 + (pos[a * 3 + 1] - pos[b * 3 + 1]) ** 2 + (pos[a * 3 + 2] - pos[b * 3 + 2]) ** 2;
  for (let q = 0; q < quads.length; q += 4) {
    const [a, b, c, d] = [quads[q], quads[q + 1], quads[q + 2], quads[q + 3]];
    const ac = sharp[a] + sharp[c], bd = sharp[b] + sharp[d];
    if (ac === bd ? d2(a, c) <= d2(b, d) : ac > bd) idx.push(a, b, c, a, c, d);
    else idx.push(a, b, d, b, c, d);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}
