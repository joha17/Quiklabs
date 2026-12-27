/** Vocabulario común de tejidos, células y moléculas: glifos, bicapas, tubos abiertos, células, ADN y flujos por curvas. */
import * as THREE from 'three';
import type { QualityLevel } from '../../quality';
import { fieldOf } from './sdf';
import type { Volume } from '../../../simulation/atlas-world/geometry';
import { cachedGeometry, curveOf, decor, mergeGeometries, type Kit, type MeshOpts, type Swarm, type V3 } from './kit';

/** Colores de moléculas e iones. La forma del glifo también cambia: el color nunca es la única pista. */
export const COL = {
  artery: 0xe0463c, vein: 0x8c2f45,
  na: 0xffc94d, k: 0xb58cff, ca: 0x6fe3d0, cl: 0x9fe07a, h: 0xff8f6b, glucose: 0xffa04a, fructose: 0xff7bb0, amino: 0x74c6ff, fat: 0xf5e08a, o2: 0xff5a5a, co2: 0xa9b7c6, water: 0x63b8ff,
  atp: 0x8bf07a, adp: 0x4fa65a, pi: 0xd8f5a0, nadh: 0xf28cf0, nad: 0x8d6a94, fad: 0xf5b04c, urea: 0xd8c26a, membrane: 0xf2c27a, tail: 0xf7e3b8, nucleus: 0x8d7fd6, nucleolus: 0x5d4fb0, er: 0x8fb4e8, golgi: 0xf0a860, mito: 0xe8795a, mitoIn: 0xf5b58a,
  lyso: 0x9ad06a, rbc: 0xd9413d, rbcV: 0x8c2f48, plasma: 0xf5dfa8, wbc: 0xdfe6f7, platelet: 0xf0c9a8, protein: 0x5aa9e6, proteinB: 0xe57a9a, proteinC: 0x67c587, proteinD: 0xf0b254, a: 0x5fb0ff, t: 0xffb84d, g: 0x74d68a, c: 0xff7f8e, u: 0xd99bff,
} as const;

export type Glyph = 'ion' | 'oct' | 'cube' | 'tetra' | 'o2' | 'co2' | 'water' | 'hex' | 'pent' | 'amino' | 'fatty' | 'atp' | 'adp' | 'pi' | 'pill' | 'disc' | 'star' | 'dimer';
const at = (g: THREE.BufferGeometry, x = 0, y = 0, z = 0) => g.translate(x, y, z);
function fuse(list: THREE.BufferGeometry[]): THREE.BufferGeometry {
  return mergeGeometries(list.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    n.deleteAttribute('uv');
    return n;
  }))!;
}
/** Glifos de radio cercano a 1. */
export function glyph(kind: Glyph, q: QualityLevel): THREE.BufferGeometry {
  return cachedGeometry(`glyph:${kind}:${q}`, () => {
    const s = q === 'HIGH' ? 12 : q === 'MEDIUM' ? 9 : 7;
    const ball = (r: number) => new THREE.SphereGeometry(r, s, Math.round(s * 0.7));
    switch (kind) {
      case 'oct': return fuse([new THREE.OctahedronGeometry(1.15)]);
      case 'cube': return fuse([new THREE.BoxGeometry(1.45, 1.45, 1.45)]);
      case 'tetra': return fuse([new THREE.TetrahedronGeometry(1.35)]);
      case 'o2': return fuse([at(ball(0.72), -0.5), at(ball(0.72), 0.5)]);
      case 'co2': return fuse([at(ball(0.58), -0.95), ball(0.68), at(ball(0.58), 0.95)]);
      case 'water': return fuse([ball(0.78), at(ball(0.42), -0.62, -0.55), at(ball(0.42), 0.62, -0.55)]);
      case 'hex': return fuse([new THREE.CylinderGeometry(1, 1, 0.55, 6)]);
      case 'pent': return fuse([new THREE.CylinderGeometry(1, 1, 0.55, 5)]);
      case 'amino': return fuse([ball(0.75), at(ball(0.45), 0.85, 0.35), at(new THREE.ConeGeometry(0.4, 0.9, 8), 0, 1)]);
      case 'fatty': return fuse([new THREE.CapsuleGeometry(0.28, 2.6, 3, 8), at(ball(0.5), 0, 1.5)]);
      case 'atp': return fuse([at(new THREE.CylinderGeometry(0.75, 0.75, 0.45, 6), -0.9), at(ball(0.42), 0.15), at(ball(0.42), 0.85), at(ball(0.42), 1.55)]);
      case 'adp': return fuse([at(new THREE.CylinderGeometry(0.75, 0.75, 0.45, 6), -0.7), at(ball(0.42), 0.35), at(ball(0.42), 1.05)]);
      case 'pi': return fuse([ball(0.55)]);
      case 'pill': return fuse([new THREE.CapsuleGeometry(0.5, 1, 4, 10)]);
      case 'disc': return fuse([new THREE.CylinderGeometry(1, 1, 0.3, 14)]);
      case 'star': return fuse([new THREE.OctahedronGeometry(1), new THREE.BoxGeometry(1, 1, 1)]);
      case 'dimer': return fuse([at(ball(0.8), 0, 0.55), at(ball(0.8), 0, -0.55)]);
      default: return fuse([ball(1)]);
    }
  });
}
/** Enjambre de moléculas con su glifo. */
export const mol = (k: Kit, part: string, n: number, kind: Glyph, color: number, o: MeshOpts & { exact?: boolean } = {}): Swarm => k.swarm(part, n, color, { geo: glyph(kind, k.q), ...o });

/** Eritrocito: disco bicóncavo de radio 1. */
export const rbcGeometry = (q: QualityLevel) => cachedGeometry(`rbc:${q}`, () => {
  const p: THREE.Vector2[] = [];
  const n = q === 'HIGH' ? 14 : 9;
  const h = (r: number) => 0.13 + 0.62 * r * r - 0.42 * r ** 4;
  for (let i = 0; i <= n; i++) { const r = (i / n) * 0.86; p.push(new THREE.Vector2(r, -h(r))); }
  for (let i = 1; i < 6; i++) { const a = -Math.PI / 2 + (i / 6) * Math.PI; p.push(new THREE.Vector2(0.8 + Math.cos(a) * 0.24, Math.sin(a) * h(0.86))); }
  for (let i = n; i >= 0; i--) { const r = (i / n) * 0.86; p.push(new THREE.Vector2(r, h(r))); }
  return new THREE.LatheGeometry(p, q === 'HIGH' ? 26 : 16);
});

/**
 * Tubo abierto con pared: se quita un sector mirando a `open` para ver la luz. Marco sin torsión: la abertura mira
 * siempre al mismo lado aunque el tubo gire.
 */
export function openTube(pts: V3[], outer: number | ((t: number) => number), wall: number, o: { gap?: number; open?: V3; seg?: number; radial?: number; closed?: boolean } = {}): THREE.BufferGeometry {
  const curve = curveOf(pts, !!o.closed);
  const seg = o.seg ?? Math.max(8, pts.length * 7);
  const rad = o.radial ?? 22;
  const gap = o.gap ?? 2.4;
  const ref = new THREE.Vector3(...(o.open ?? [0, 0.35, 1])).normalize();
  const R = (t: number) => (typeof outer === 'number' ? outer : outer(t));
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const P = new THREE.Vector3();
  const T = new THREE.Vector3();
  const N = new THREE.Vector3();
  const B = new THREE.Vector3();
  const v = new THREE.Vector3();
  const full = gap <= 0;
  const row = (rad + 1) * 2 + 4;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg;
    curve.getPointAt(t, P);
    curve.getTangentAt(t, T);
    N.copy(ref).addScaledVector(T, -ref.dot(T));
    if (N.lengthSq() < 1e-4) N.set(1, 0, 0).addScaledVector(T, -T.x);
    N.normalize();
    B.crossVectors(T, N);
    const ro = R(t);
    const dir = (a: number) => v.copy(N).multiplyScalar(Math.cos(a)).addScaledVector(B, Math.sin(a));
    const ang = (j: number) => gap / 2 + (j / rad) * (Math.PI * 2 - gap);
    for (const [r, sg] of [[ro, 1], [ro - wall, -1]] as const) for (let j = 0; j <= rad; j++) {
      dir(ang(j));
      pos.push(P.x + v.x * r, P.y + v.y * r, P.z + v.z * r);
      nor.push(v.x * sg, v.y * sg, v.z * sg);
    }
    for (const [a, s] of [[ang(0), -1], [ang(rad), 1]] as const) {
      dir(a);
      const e = v.clone();
      const n = new THREE.Vector3().crossVectors(T, e).multiplyScalar(s);
      for (const r of [ro, ro - wall]) { pos.push(P.x + e.x * r, P.y + e.y * r, P.z + e.z * r); nor.push(n.x, n.y, n.z); }
    }
  }
  const q = (a: number, b: number, c: number, d: number) => idx.push(a, b, c, a, c, d);
  for (let i = 0; i < seg; i++) {
    const a = i * row;
    const b = a + row;
    for (let j = 0; j < rad; j++) {
      q(a + j, a + j + 1, b + j + 1, b + j);
      const k = rad + 1;
      q(a + k + j + 1, a + k + j, b + k + j, b + k + j + 1);
    }
    if (!full) {
      const e = (rad + 1) * 2;
      q(a + e, b + e, b + e + 1, a + e + 1);
      q(a + e + 3, b + e + 3, b + e + 2, a + e + 2);
    }
  }
  // Anillos de los extremos.
  if (!o.closed) for (const [i, f] of [[0, 0], [seg, 1]] as const) for (let j = 0; j < rad; j++) {
    const a = i * row + j;
    const k = rad + 1;
    if (f) q(a, a + 1, a + k + 1, a + k);
    else q(a + 1, a, a + k, a + k + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

export const lin = (a: V3, b: V3, t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const ease = (x: number) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
export const mod1 = (x: number) => ((x % 1) + 1) % 1;

/** Curva con muestreo por longitud para mover partículas. */
export function path(pts: V3[], closed = false): (u: number, out?: THREE.Vector3) => THREE.Vector3 {
  const c = curveOf(pts, closed);
  c.arcLengthDivisions = 120;
  const v = new THREE.Vector3();
  return (u, out = v) => c.getPointAt(closed ? mod1(u) : clamp01(u), out);
}

/** Bicapa lipídica plana en XZ con centro en `y`: cabezas y colas; `holes` deja sitio a las proteínas. */
export function bilayer(k: Kit, part: string, o: { w: number; d: number; y?: number; gap?: number; h?: number; at?: V3; holes?: Array<[number, number, number]>; color?: number; wave?: (x: number, z: number) => number; hit?: boolean }): void {
  const gap = (o.gap ?? 0.42) / Math.sqrt(k.d.geo);
  const h = o.h ?? 0.85;
  const [ax, ay, az] = o.at ?? [0, 0, 0];
  const y0 = (o.y ?? 0) + ay;
  const spots: Array<[number, number, number]> = [];
  const nz = Math.round(o.d / gap);
  const nx = Math.round(o.w / gap);
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = -o.w / 2 + (i + (j % 2) * 0.5) * gap;
    const z = -o.d / 2 + j * gap;
    if (x > o.w / 2 + 0.01 || o.holes?.some(([hx, hz, r]) => Math.hypot(x - hx, z - hz) < r)) continue;
    spots.push([x + ax, y0 + (o.wave?.(x, z) ?? 0), z + az]);
  }
  const heads = k.swarm(part, spots.length * 2, o.color ?? COL.membrane, { geo: cachedGeometry(`lipid:${k.q}`, () => new THREE.SphereGeometry(1, k.q === 'HIGH' ? 10 : 7, k.q === 'HIGH' ? 7 : 5)), exact: true });
  const tails = k.swarm(part, spots.length * 2, COL.tail, { geo: cachedGeometry('tail', () => new THREE.CylinderGeometry(1, 1, 1, 5, 1, true)), exact: true });
  spots.forEach(([x, y, z], i) => {
    for (const s of [1, -1]) {
      const n = i * 2 + (s > 0 ? 0 : 1);
      heads.set(n, x, y + s * h, z, gap * 0.47);
      tails.set(n, x, y + s * h * 0.5, z, [gap * 0.13, h * 0.94, gap * 0.13], s * 0.1);
    }
  });
  if (o.hit !== false) k.part(part, { fixed: true }).hit.push({ k: 'box', c: [ax, y0, az], h: [o.w / 2, h + 0.15, o.d / 2] });
}

/** Célula: membrana translúcida, núcleo opcional y algunos orgánulos. */
export function cell(k: Kit, part: string, c: V3, r: V3 | number, color: number, o: { nucleus?: string | null; nr?: number; nc?: V3; op?: number; organelles?: boolean; seed?: number; ghost?: boolean } = {}): void {
  const R: V3 = typeof r === 'number' ? [r, r, r] : r;
  const m = Math.min(...R);
  k.ball(part, c, R, color, { op: o.op ?? 0.5, ghost: o.ghost ?? true });
  if (o.nucleus !== null) {
    const nr = o.nr ?? m * 0.42;
    const nc = o.nc ?? c;
    k.ball(o.nucleus ?? part, nc, nr, COL.nucleus, { hit: !!o.nucleus });
    k.ball(o.nucleus ?? part, [nc[0] + nr * 0.3, nc[1] + nr * 0.25, nc[2] + nr * 0.72], nr * 0.34, COL.nucleolus, { hit: false });
  }
  if (o.organelles !== false) {
    const rnd = decor(o.seed ?? c[0] * 31 + c[1] * 17 + 5);
    const s = mol(k, part, 9, 'pill', COL.mito, { exact: true });
    for (let i = 0; i < 9; i++) {
      const a = rnd() * 6.28;
      const b = Math.acos(rnd() * 2 - 1);
      const q = 0.62 + rnd() * 0.16;
      s.set(i, c[0] + Math.sin(b) * Math.cos(a) * R[0] * q, c[1] + Math.cos(b) * R[1] * q, c[2] + Math.sin(b) * Math.sin(a) * R[2] * q, m * 0.085, rnd() * 3, rnd() * 3, rnd() * 3);
    }
  }
}

/** Retículo: láminas onduladas apiladas junto al núcleo; Golgi: discos curvados. */
export function reticulum(k: Kit, part: string, c: V3, s: number, color: number = COL.er, dots = true): void {
  for (let i = 0; i < 4; i++) {
    const r = s * (0.75 + i * 0.26);
    const pts: V3[] = [];
    for (let j = 0; j <= 8; j++) { const a = -0.95 + (j / 8) * 1.9; pts.push([c[0] + Math.cos(a) * r - s * 0.6, c[1] + Math.sin(a) * r, c[2] + Math.sin(j * 2.1 + i) * s * 0.06]); }
    k.tube(part, pts, s * 0.075, color, { scale: [1, 1, 1], seg: 22, hit: i === 1 });
  }
  if (!dots) return;
  const n = 34;
  const d = k.swarm(part, n, 0x3e5f9e, { r: s * 0.045, exact: true });
  for (let i = 0; i < n; i++) {
    const q = i % 4;
    const r = s * (0.75 + q * 0.26) + s * 0.09;
    const a = -0.9 + ((i * 0.618) % 1) * 1.8;
    d.set(i, c[0] + Math.cos(a) * r - s * 0.6, c[1] + Math.sin(a) * r, c[2] + 0.05 * s);
  }
}
export function golgi(k: Kit, part: string, c: V3, s: number, color: number = COL.golgi): void {
  for (let i = 0; i < 5; i++) {
    const w = s * (0.62 + 0.14 * Math.sin((i / 4) * Math.PI));
    const pts: V3[] = [];
    for (let j = 0; j <= 6; j++) { const u = (j / 6) * 2 - 1; pts.push([c[0] + u * w, c[1] + (i - 2) * s * 0.21 + u * u * s * 0.16, c[2]]); }
    k.tube(part, pts, (t) => s * (0.06 + 0.05 * Math.pow(Math.abs(t * 2 - 1), 3)), color, { seg: 18, hit: i === 2 });
  }
}

/** Mitocondria cortada: membrana externa translúcida, interna con crestas. */
export function mitochondrion(k: Kit, part: string, c: V3, s: number, o: { inner?: string; rot?: number } = {}): void {
  const g = o.rot ?? 0;
  k.ball(part, c, [s * 1.9, s * 0.92, s * 0.92], COL.mito, { op: 0.45, ghost: true, rot: [0, 0, g] });
  const pts: V3[] = [];
  const n = 13;
  for (let i = 0; i <= n; i++) {
    const u = (i / n) * 2 - 1;
    const h = 0.72 * Math.sqrt(Math.max(0.05, 1 - u * u * 0.92));
    const x = u * 1.66 * s;
    const y = (i % 2 ? h : -h) * s;
    pts.push([c[0] + x * Math.cos(g) - y * Math.sin(g), c[1] + x * Math.sin(g) + y * Math.cos(g), c[2]]);
  }
  k.tube(o.inner ?? part, pts, s * 0.085, COL.mitoIn, { seg: 90, hit: !!o.inner });
}

/** Doble hélice a lo largo de X entre x0 y x1, con pares de bases coloreados. `seq` da la hebra superior 5′→3′. */
export const BASE_COLOR: Record<string, number> = { A: COL.a, T: COL.t, G: COL.g, C: COL.c, U: COL.u };
export function helixPoint(i: number, o: { x0: number; rise: number; r: number; turn?: number; y?: number; z?: number }, strand: 0 | 1, out: THREE.Vector3): THREE.Vector3 {
  const a = (i / (o.turn ?? 10.5)) * Math.PI * 2 + (strand ? Math.PI * 0.86 : 0);
  return out.set(o.x0 + i * o.rise, (o.y ?? 0) + Math.sin(a) * o.r, (o.z ?? 0) + Math.cos(a) * o.r);
}

/** Barra entre dos puntos como instancia de un cilindro unitario. */
const DIR = new THREE.Vector3();
export const rodGeometry = () => cachedGeometry('rod', () => new THREE.CylinderGeometry(1, 1, 1, 7));
export function rodBetween(s: Swarm, i: number, a: THREE.Vector3, b: THREE.Vector3, r: number): void {
  DIR.subVectors(b, a);
  const L = DIR.length();
  if (L < 1e-5) { s.hide(i); return; }
  s.aim(i, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, DIR.divideScalar(L), [r, L, r]);
}

/** Flecha estática. */
export function arrow(k: Kit, part: string, a: V3, b: V3, r: number, color: number, o: MeshOpts = {}): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
  k.rod(part, a, b, r, color, { hit: true, ...o });
  const c = k.mesh(part, k.own(new THREE.ConeGeometry(r * 2.8, r * 7, 14)), color, { at: b, ...o });
  c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
}

/** Movimiento de difusión determinista: función del tiempo del proceso, no aleatoria. */
export const wander = (i: number, t: number, a: number): V3 => [
  a * Math.sin(t * (0.7 + (i % 5) * 0.13) + i * 1.7), a * Math.sin(t * (0.8 + (i % 7) * 0.09) + i * 2.9), a * Math.cos(t * (0.6 + (i % 4) * 0.17) + i * 4.1),
];
export { decor };

/** Mezcla de dos colores hexadecimales. */
const CA = new THREE.Color();
const CB = new THREE.Color();
export const mix = (a: number, b: number, t: number) => CA.setHex(a).lerp(CB.setHex(b), clamp01(t)).getHex();
/** Rojo de la sangre según la saturación: nunca azul. */
export const bloodColor = (sat: number) => mix(COL.rbcV, COL.rbc, (sat - 0.55) / 0.42);

/** Fila de eritrocitos por una curva. `lane` los reparte por la sección. */
export function redCells(k: Kit, part: string, n: number, at: (u: number, out: THREE.Vector3) => THREE.Vector3, r: number, spread: number, o: MeshOpts = {}): (flow: number, color: (u: number) => number, count?: number) => void {
  const s = k.swarm(part, n, 0xffffff, { geo: rbcGeometry(k.q), ...o });
  const v = new THREE.Vector3();
  const rnd = decor(n * 3 + 1);
  const lane = Array.from({ length: s.n }, (): V3 => { const a = rnd() * 6.28; const q = Math.sqrt(rnd()) * spread; return [Math.cos(a) * q, Math.sin(a) * q, rnd() * 6.28]; });
  return (flow, color, count = s.n) => {
    for (let i = 0; i < s.n; i++) {
      if (i >= count) { s.hide(i); continue; }
      const u = mod1(i / count + flow);
      at(u, v);
      s.set(i, v.x + lane[i][0] * 0.4, v.y + lane[i][0], v.z + lane[i][1], r, lane[i][2] + flow * 5, lane[i][2] * 2 + flow * 3, 0.6);
      s.color(i, color(u));
    }
  };
}

/** Pavimento de células planas: una lámina con sus núcleos. */
export function sheet(k: Kit, part: string, nx: number, nz: number, size: V3, color: number, at: (i: number, j: number) => V3, o: { nucleus?: boolean; squash?: number; hit?: boolean } = {}): void {
  const n = nx * nz;
  const c = k.swarm(part, n, color, { geo: cachedGeometry(`tile:${k.q}`, () => roundedBox(k.q)), exact: true });
  const nu = o.nucleus === false ? null : k.swarm(part, n, COL.nucleus, { geo: cachedGeometry(`nuc:${k.q}`, () => new THREE.SphereGeometry(1, 12, 9)), exact: true });
  for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
    const p = at(i, j);
    c.set(i * nz + j, p[0], p[1], p[2], [size[0] * 0.97, size[1] * 0.97, size[2] * 0.97]);
    const m = Math.min(...size);
    nu?.set(i * nz + j, p[0], p[1] + size[1] * 0.12, p[2] + size[2] * 0.62, [Math.min(size[0] * 0.45, m * 0.9), Math.min(size[1] * 0.5, m * 0.8), size[2] * 0.42]);
  }
}
/** Caja con aristas redondeadas de semilado 1. */
export function roundedBox(q: QualityLevel, r = 0.3): THREE.BufferGeometry {
  const n = q === 'HIGH' ? 4 : 3;
  const g = new THREE.BoxGeometry(2, 2, 2, n, n, n);
  const p = g.getAttribute('position');
  const v = new THREE.Vector3();
  const c = new THREE.Vector3();
  const no = g.getAttribute('normal');
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    // Los vértices intermedios se llevan al borde del radio para que la esquina quede curva.
    c.set(Math.max(-1 + r, Math.min(1 - r, v.x)), Math.max(-1 + r, Math.min(1 - r, v.y)), Math.max(-1 + r, Math.min(1 - r, v.z)));
    const d = v.clone().sub(c);
    const m = d.length();
    if (m > 1e-6) { d.divideScalar(m); no.setXYZ(i, d.x, d.y, d.z); v.copy(c).addScaledVector(d, r); p.setXYZ(i, v.x, v.y, v.z); }
  }
  return g;
}
export const tileGeometry = (q: QualityLevel) => cachedGeometry(`tile:${q}`, () => roundedBox(q));

/** Cavidad con pared: cáscara de grosor `wall` hacia dentro, cortada por el plano z = `z` y con orificios. */
export function chamber(k: Kit, part: string, add: Volume[], wall: number, color: number, o: MeshOpts & { z?: number; holes?: Volume[]; blend?: number; cell?: number; minus?: Volume[]; hit?: boolean; relief?: (x: number, y: number, z: number) => number } = {}): void {
  const holes = o.holes?.length ? fieldOf({ add: o.holes }) : null;
  const minus = o.minus?.length ? fieldOf({ add: o.minus }) : null;
  const z0 = o.z ?? Infinity;
  // Labio redondeado: un corte rasante sobre una pared fina dejaría un filo más delgado que la malla.
  const k0 = wall * 0.7;
  const lip = (a: number, b: number) => { const h = Math.max(k0 - Math.abs(a - b), 0) / k0; return Math.max(a, b) + h * h * k0 * 0.25; };
  k.blob(part, {
    add, blend: o.blend ?? 0.5, relief: o.relief,
    shape: (d, x, y, z) => {
      let v = Math.abs(d + wall / 2) - wall / 2;
      if (holes) v = lip(v, -holes(x, y, z));
      if (minus) v = lip(v, -minus(x, y, z));
      return z0 === Infinity ? v : lip(v, z - z0);
    },
  }, color, { cell: o.cell ?? wall / 2, ...o });
}

/** Asas de intestino delgado: tubo plegado que se lee como tal a cualquier escala. */
export function gutLoops(k: Kit, part: string, c: V3, w: number, h: number, n: number, r: number, color = 0xe5a48c): V3[] {
  const pts: V3[] = [];
  for (let i = 0; i <= n * 8; i++) {
    const u = i / 8;
    pts.push([c[0] - w * Math.max(-1, Math.min(1, 1.5 * Math.cos(u * Math.PI))), c[1] + h / 2 - (h * (Math.floor(u) + (u % 1))) / n, c[2] + r * 0.8 * Math.sin(u * Math.PI)]);
  }
  k.tube(part, pts, r, color, { seg: n * 30, radial: 12 });
  return pts;
}
