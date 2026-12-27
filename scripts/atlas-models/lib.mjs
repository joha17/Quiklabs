/** Lectura, soldadura, simplificación y análisis de mallas para los modelos del atlas. */
import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { MeshoptSimplifier } from 'meshoptimizer/simplifier';
import { MeshBVH } from 'three-mesh-bvh';

await MeshoptSimplifier.ready;

/** OBJ mínimo: solo vértices y caras; los datos ajenos se leen como texto, nunca se ejecutan. */
export function readObj(path) {
  const pos = [];
  const idx = [];
  for (const l of readFileSync(path, 'utf8').split('\n')) {
    if (l.startsWith('v ')) { const p = l.trim().split(/\s+/); pos.push(+p[1], +p[2], +p[3]); }
    else if (l.startsWith('f ')) {
      const f = l.trim().split(/\s+/).slice(1).map((t) => parseInt(t, 10) - 1);
      for (let i = 2; i < f.length; i++) idx.push(f[0], f[i - 1], f[i]);
    }
  }
  return { pos: Float64Array.from(pos), idx: Uint32Array.from(idx) };
}
export function readGlb(path) {
  const b = readFileSync(path);
  const n = b.readUInt32LE(12);
  const g = JSON.parse(b.subarray(20, 20 + n).toString('utf8'));
  const bin = b.subarray(20 + n + 8);
  const read = (i) => {
    const a = g.accessors[i];
    const v = g.bufferViews[a.bufferView];
    const size = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type];
    const T = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }[a.componentType];
    const w = T.BYTES_PER_ELEMENT;
    const at = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
    const stride = v.byteStride ?? size * w;
    const out = new T(a.count * size);
    const dv = new DataView(bin.buffer, bin.byteOffset + at);
    const get = { 5126: 'getFloat32', 5125: 'getUint32', 5123: 'getUint16', 5121: 'getUint8' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < size; c++) out[k * size + c] = dv[get](k * stride + c * w, true);
    return out;
  };
  const out = new Map();
  for (const nd of g.nodes) if (nd.mesh !== undefined) {
    const p = g.meshes[nd.mesh].primitives[0];
    out.set(nd.name, { pos: Float64Array.from(read(p.attributes.POSITION)), idx: Uint32Array.from(read(p.indices)) });
  }
  return out;
}

/** Une vértices repetidos y quita triángulos nulos. */
export function weld(m, eps = 1e-3) {
  const map = new Map();
  const pos = [];
  const to = new Uint32Array(m.pos.length / 3);
  for (let i = 0; i < to.length; i++) {
    const k = `${Math.round(m.pos[i * 3] / eps)},${Math.round(m.pos[i * 3 + 1] / eps)},${Math.round(m.pos[i * 3 + 2] / eps)}`;
    let j = map.get(k);
    if (j === undefined) { j = pos.length / 3; map.set(k, j); pos.push(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]); }
    to[i] = j;
  }
  const idx = [];
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [to[m.idx[i]], to[m.idx[i + 1]], to[m.idx[i + 2]]];
    if (a !== b && b !== c && a !== c) idx.push(a, b, c);
  }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
}
export const mapPos = (m, f) => {
  const pos = new Float64Array(m.pos.length);
  for (let i = 0; i < pos.length; i += 3) { const p = f(m.pos[i], m.pos[i + 1], m.pos[i + 2]); pos[i] = p[0]; pos[i + 1] = p[1]; pos[i + 2] = p[2]; }
  return { ...m, pos };
};
export const flip = (m) => { const idx = m.idx.slice(); for (let i = 0; i < idx.length; i += 3) { const t = idx[i]; idx[i] = idx[i + 1]; idx[i + 1] = t; } return { ...m, idx }; };
export function volume(m) {
  let v = 0;
  const p = m.pos;
  for (let i = 0; i < m.idx.length; i += 3) {
    const [a, b, c] = [m.idx[i] * 3, m.idx[i + 1] * 3, m.idx[i + 2] * 3];
    v += p[a] * (p[b + 1] * p[c + 2] - p[b + 2] * p[c + 1]) - p[a + 1] * (p[b] * p[c + 2] - p[b + 2] * p[c]) + p[a + 2] * (p[b] * p[c + 1] - p[b + 1] * p[c]);
  }
  return v / 6;
}
export function simplify(pos, idx, tris, err = 1, flags = ['Prune']) {
  if (idx.length / 3 <= tris) return idx;
  return MeshoptSimplifier.simplify(idx, pos, 3, Math.floor(tris) * 3, err, flags)[0];
}
/** Deja solo los vértices que se usan y reordena los atributos con ellos. */
export function compact(m) {
  const n = m.pos.length / 3;
  const to = new Int32Array(n).fill(-1);
  const keep = [];
  for (const i of m.idx) if (to[i] < 0) { to[i] = keep.length; keep.push(i); }
  const pick = (a, s) => { const o = new a.constructor(keep.length * s); keep.forEach((k, i) => { for (let c = 0; c < s; c++) o[i * s + c] = a[k * s + c]; }); return o; };
  return { pos: pick(m.pos, 3), item: m.item && pick(m.item, 1), idx: Uint32Array.from(m.idx, (i) => to[i]), mix: m.mix && pick(m.mix, 1), axis: m.axis && pick(m.axis, 3) };
}
export function normals(m) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(Float32Array.from(m.pos), 3));
  g.setIndex(new THREE.BufferAttribute(Uint32Array.from(m.idx), 1));
  g.computeVertexNormals();
  return g;
}
export function bvhOf(list) {
  const nT = list.reduce((s, m) => s + m.idx.length, 0);
  const nP = list.reduce((s, m) => s + m.pos.length, 0);
  const pos = new Float32Array(nP);
  const idx = new Uint32Array(nT);
  let p = 0;
  let t = 0;
  for (const m of list) { pos.set(m.pos, p); for (let i = 0; i < m.idx.length; i++) idx[t + i] = m.idx[i] + p / 3; p += m.pos.length; t += m.idx.length; }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setIndex(new THREE.BufferAttribute(idx, 1));
  return new MeshBVH(g);
}
const DIRS = Array.from({ length: 40 }, (_, i) => { const u = (i + 0.5) / 40; const a = i * 2.399963; const r = Math.sqrt(u); return [r * Math.cos(a), r * Math.sin(a), Math.sqrt(1 - u)]; });
/** Oclusión ambiental: cuánta luz llega a cada vértice con todas las piezas del mismo grupo alrededor. */
export function ambient(m, bvh, reach) {
  const nor = normals(m).getAttribute('normal');
  const out = new Float32Array(m.pos.length / 3);
  const ray = new THREE.Ray();
  const [n, t, b, d] = [0, 1, 2, 3].map(() => new THREE.Vector3());
  for (let i = 0; i < out.length; i++) {
    n.fromBufferAttribute(nor, i);
    t.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize();
    b.crossVectors(n, t);
    let o = 0;
    for (const [x, y, z] of DIRS) {
      d.set(0, 0, 0).addScaledVector(t, x).addScaledVector(b, y).addScaledVector(n, z);
      ray.direction.copy(d);
      ray.origin.set(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]).addScaledVector(n, 0.04);
      const h = bvh.raycastFirst(ray, THREE.DoubleSide, 0, reach);
      if (h) o += 1 - (h.distance / reach) ** 1.5;
    }
    out[i] = 1 - (o / DIRS.length) * 0.86;
  }
  return out;
}
/** Grosor local hacia dentro: el tendón es la parte delgada de los extremos del músculo. */
export function thickness(m, bvh, max) {
  const nor = normals(m).getAttribute('normal');
  const out = new Float32Array(m.pos.length / 3);
  const ray = new THREE.Ray();
  const n = new THREE.Vector3();
  for (let i = 0; i < out.length; i++) {
    n.fromBufferAttribute(nor, i);
    ray.direction.copy(n).negate();
    ray.origin.set(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]).addScaledVector(n, -0.02);
    out[i] = bvh.raycastFirst(ray, THREE.DoubleSide, 0, max)?.distance ?? max;
  }
  return out;
}
/** Eje principal de una nube de puntos (dirección de las fibras) por iteración de potencias. */
export function principal(pos, list) {
  const c = [0, 0, 0];
  for (const i of list) for (let k = 0; k < 3; k++) c[k] += pos[i * 3 + k] / list.length;
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const i of list) for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) M[a][b] += (pos[i * 3 + a] - c[a]) * (pos[i * 3 + b] - c[b]);
  let v = [0.3, 1, 0.2];
  for (let k = 0; k < 60; k++) { v = M.map((r) => r[0] * v[0] + r[1] * v[1] + r[2] * v[2]); const l = Math.hypot(...v) || 1; v = v.map((x) => x / l); }
  let [lo, hi] = [Infinity, -Infinity];
  for (const i of list) { const t = (pos[i * 3] - c[0]) * v[0] + (pos[i * 3 + 1] - c[1]) * v[1] + (pos[i * 3 + 2] - c[2]) * v[2]; lo = Math.min(lo, t); hi = Math.max(hi, t); }
  return { c, v, lo, hi };
}
/** Volúmenes de selección: elipsoides sobre la superficie (k-medias) con el tamaño de cada zona. */
export function clusters(pos, k) {
  const n = pos.length / 3;
  k = Math.min(k, n);
  const C = [];
  // Semillas alejadas entre sí.
  const d2 = new Float32Array(n).fill(Infinity);
  let far = 0;
  for (let j = 0; j < k; j++) {
    C.push([pos[far * 3], pos[far * 3 + 1], pos[far * 3 + 2]]);
    let best = -1;
    for (let i = 0; i < n; i++) { const d = (pos[i * 3] - C[j][0]) ** 2 + (pos[i * 3 + 1] - C[j][1]) ** 2 + (pos[i * 3 + 2] - C[j][2]) ** 2; if (d < d2[i]) d2[i] = d; if (d2[i] > best) { best = d2[i]; far = i; } }
  }
  const own = new Uint16Array(n);
  for (let it = 0; it < 8; it++) {
    const S = C.map(() => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      let b = Infinity;
      for (let j = 0; j < k; j++) { const d = (pos[i * 3] - C[j][0]) ** 2 + (pos[i * 3 + 1] - C[j][1]) ** 2 + (pos[i * 3 + 2] - C[j][2]) ** 2; if (d < b) { b = d; own[i] = j; } }
      const s = S[own[i]]; s[0] += pos[i * 3]; s[1] += pos[i * 3 + 1]; s[2] += pos[i * 3 + 2]; s[3]++;
    }
    S.forEach((s, j) => { if (s[3]) C[j] = [s[0] / s[3], s[1] / s[3], s[2] / s[3]]; });
  }
  const lo = C.map(() => [Infinity, Infinity, Infinity]);
  const hi = C.map(() => [-Infinity, -Infinity, -Infinity]);
  for (let i = 0; i < n; i++) for (let a = 0; a < 3; a++) { lo[own[i]][a] = Math.min(lo[own[i]][a], pos[i * 3 + a]); hi[own[i]][a] = Math.max(hi[own[i]][a], pos[i * 3 + a]); }
  const r2 = (x) => Math.round(x * 100) / 100;
  return C.map((_, j) => [0, 1, 2].map((a) => r2((lo[j][a] + hi[j][a]) / 2)).concat([0, 1, 2].map((a) => r2(Math.max(0.12, ((hi[j][a] - lo[j][a]) / 2) * 1.08))))).filter((h) => h.every(Number.isFinite));
}

/** Tubo por puntos, con extremos cerrados. */
export function tubeMesh(pts, r0, r1, seg = 24, radial = 9) {
  const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, 1, radial, false);
  const p = g.getAttribute('position');
  const curve = g.parameters.path;
  const c = new THREE.Vector3();
  const v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, c); const r = r0 + ((r1 - r0) * i) / seg; for (let j = 0; j <= radial; j++) { const k = i * (radial + 1) + j; v.fromBufferAttribute(p, k).sub(c).multiplyScalar(r).add(c); p.setXYZ(k, v.x, v.y, v.z); } }
  return weld({ pos: Float64Array.from(p.array), idx: Uint32Array.from(g.index.array) });
}

/**
 * Une varios sólidos contiguos en una sola superficie: campo de distancia en rejilla, cierre de `gap` cm en las juntas y
 * superficie por celdas (surface nets).
 */
export function union(list, cell, gap, tris) {
  const box = boxOf(list, gap + cell * 2);
  const G = grid(list, box, cell, gap + cell * 3);
  for (let i = 0; i < G.F.length; i++) G.F[i] -= gap;
  return nets(G, cell, tris, gap);
}
/**
 * Pieza tallada: une `list`, y `field(d, x, y, z, e)` devuelve el sólido final a partir de la distancia `d` a esa unión y de
 * las distancias `e` a otras mallas (`others`). Sirve para cortes, cáscaras y restas con tapa.
 */
export function carve(list, { cell, tris, field, others = [], pad = 0, reach = 3, box, islands }) {
  box ??= boxOf(list, pad + cell * 3);
  const G = grid(list, box, cell, reach);
  const E = others.map((o) => grid(o, box, cell, reach).F);
  const [nx, ny, nz] = G.n;
  const e = [];
  for (let z = 0, i = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++, i++) {
    E.forEach((f, k) => { e[k] = Math.min(f[i], reach); });
    G.F[i] = field(Math.min(G.F[i], reach), box.lo.x + x * cell, box.lo.y + y * cell, box.lo.z + z * cell, e);
  }
  return nets(G, cell, tris, 0, islands);
}
const boxOf = (list, pad) => {
  const lo = new THREE.Vector3(Infinity, Infinity, Infinity);
  const hi = new THREE.Vector3(-Infinity, -Infinity, -Infinity);
  for (const m of list) for (let i = 0; i < m.pos.length; i += 3) { const p = new THREE.Vector3().fromArray(m.pos, i); lo.min(p); hi.max(p); }
  return { lo: lo.subScalar(pad), hi: hi.addScalar(pad) };
};
/** Distancia con signo a la unión de varias mallas, en una rejilla. */
function grid(list, { lo, hi }, cell, reach) {
  const [nx, ny, nz] = ['x', 'y', 'z'].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 1);
  const F = new Float32Array(nx * ny * nz).fill(1e3);
  const at = (x, y, z) => x + nx * (y + ny * z);
  const p = new THREE.Vector3();
  const h = {};
  const ray = new THREE.Ray();
  for (const m of list) {
    const b = bvhOf([m]);
    // Dentro o fuera por votación de los tres ejes: las mallas de origen tienen huecos y una sola dirección se equivoca.
    const vote = new Int8Array(F.length);
    const N = [nx, ny, nz];
    for (let a = 0; a < 3; a++) {
      const [u, v] = [(a + 1) % 3, (a + 2) % 3];
      const o = [0, 0, 0];
      for (let j = 0; j < N[v]; j++) for (let i = 0; i < N[u]; i++) {
        o[a] = lo.getComponent(a) - 60; o[u] = lo.getComponent(u) + i * cell + 1.3e-4; o[v] = lo.getComponent(v) + j * cell + 2.1e-4;
        ray.origin.fromArray(o);
        ray.direction.set(a === 0 ? 1 : 0, a === 1 ? 1 : 0, a === 2 ? 1 : 0);
        const hits = b.raycast(ray, THREE.DoubleSide).map((q) => q.distance - 60).sort((x, y) => x - y).filter((d, k, l) => !k || d - l[k - 1] > 1e-5);
        if (!hits.length || hits.length % 2) { if (!hits.length) for (let k = 0; k < N[a]; k++) { const c = [0, 0, 0]; c[a] = k; c[u] = i; c[v] = j; vote[at(...c)] -= 2; } continue; }
        let h2 = 0;
        for (let k = 0; k < N[a]; k++) {
          while (h2 < hits.length && hits[h2] < k * cell) h2++;
          const c = [0, 0, 0]; c[a] = k; c[u] = i; c[v] = j;
          vote[at(...c)] += h2 % 2 ? 1 : -1;
        }
      }
    }
    for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
      const i = at(x, y, z);
      const inside = vote[i] > 0;
      p.set(lo.x + x * cell, lo.y + y * cell, lo.z + z * cell);
      const near = b.closestPointToPoint(p, h, 0, inside ? Infinity : reach);
      F[i] = Math.min(F[i], inside ? -near.distance : near ? near.distance : 1e3);
    }
  }
  return { F, n: [nx, ny, nz], lo };
}
/** Superficie por celdas del campo, suavizada, sin restos sueltos y simplificada. */
function nets({ F, n: [nx, ny, nz], lo }, cell, tris, gap, islands = 0.06) {
  const at = (x, y, z) => x + nx * (y + ny * z);
  const pos = [];
  const idx = [];
  const id = new Int32Array(F.length).fill(-1);
  const g = (x, y, z) => F[at(x, y, z)];
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let n = 0;
    const s = [0, 0, 0];
    for (const [a, c] of EDGES) {
      const [u, v] = [g(x + a[0], y + a[1], z + a[2]), g(x + c[0], y + c[1], z + c[2])];
      if (u < 0 === v < 0) continue;
      const t = u / (u - v);
      for (let k = 0; k < 3; k++) s[k] += a[k] + (c[k] - a[k]) * t;
      n++;
    }
    if (!n) continue;
    id[at(x, y, z)] = pos.length / 3;
    pos.push(lo.x + (x + s[0] / n) * cell, lo.y + (y + s[1] / n) * cell, lo.z + (z + s[2] / n) * cell);
  }
  const quad = (a, b, c, d, f) => { if ([a, b, c, d].some((i) => i < 0)) return; if (f) idx.push(a, b, c, a, c, d); else idx.push(a, c, b, a, d, c); };
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const i = g(x, y, z) < 0;
    if (i !== g(x + 1, y, z) < 0) quad(id[at(x, y - 1, z - 1)], id[at(x, y, z - 1)], id[at(x, y, z)], id[at(x, y - 1, z)], i);
    if (i !== g(x, y + 1, z) < 0) quad(id[at(x - 1, y, z - 1)], id[at(x - 1, y, z)], id[at(x, y, z)], id[at(x, y, z - 1)], i);
    if (i !== g(x, y, z + 1) < 0) quad(id[at(x - 1, y - 1, z)], id[at(x, y - 1, z)], id[at(x, y, z)], id[at(x - 1, y, z)], i);
  }
  let m = { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
  if (volume(m) < 0) m = flip(m);
  // Deshace el cierre y suaviza el escalonado de la rejilla.
  if (gap) { const nor = normals(m).getAttribute('normal'); for (let i = 0; i < m.pos.length; i++) m.pos[i] -= nor.array[i] * gap; }
  const nb = Array.from({ length: m.pos.length / 3 }, () => new Set());
  for (let i = 0; i < m.idx.length; i += 3) for (let k = 0; k < 3; k++) nb[m.idx[i + k]].add(m.idx[i + ((k + 1) % 3)]);
  for (const w of [0.6, -0.62, 0.6, -0.62]) { const q = m.pos.slice(); nb.forEach((l, i) => { for (let a = 0; a < 3; a++) { let t = 0; for (const j of l) t += q[j * 3 + a]; m.pos[i * 3 + a] += (t / l.size - q[i * 3 + a]) * w; } }); }
  // Quita los restos sueltos.
  const P = [...nb.keys()];
  const root = (i) => { while (P[i] !== i) i = P[i] = P[P[i]]; return i; };
  nb.forEach((l, i) => l.forEach((j) => { P[root(i)] = root(j); }));
  const size = new Map();
  P.forEach((_, i) => size.set(root(i), (size.get(root(i)) ?? 0) + 1));
  m.idx = m.idx.filter((_, i) => size.get(root(m.idx[i - (i % 3)])) > nb.length * islands);
  m.idx = simplify(m.pos, m.idx, tris, 0.05);
  return compact(m);
}
/** Divide cada triángulo en cuatro. */
export function subdivide(m) {
  const pos = [...m.pos];
  const mid = new Map();
  const at = (a, b) => { const k = a < b ? `${a},${b}` : `${b},${a}`; let i = mid.get(k); if (i === undefined) { i = pos.length / 3; mid.set(k, i); for (let c = 0; c < 3; c++) pos.push((pos[a * 3 + c] + pos[b * 3 + c]) / 2); } return i; };
  const idx = [];
  for (let i = 0; i < m.idx.length; i += 3) { const [a, b, c] = m.idx.subarray(i, i + 3); const [x, y, z] = [at(a, b), at(b, c), at(c, a)]; idx.push(a, x, z, x, b, y, z, y, c, x, y, z); }
  return { pos: Float32Array.from(pos), idx: Uint32Array.from(idx) };
}
/** Vecinos de cada vértice. */
export function neighbours(m) {
  const nb = Array.from({ length: m.pos.length / 3 }, () => new Set());
  for (let i = 0; i < m.idx.length; i += 3) for (let k = 0; k < 3; k++) { nb[m.idx[i + k]].add(m.idx[i + ((k + 1) % 3)]); nb[m.idx[i + ((k + 1) % 3)]].add(m.idx[i + k]); }
  return nb;
}
/** Divide y redondea una malla de pocas caras sin encogerla (Taubin). */
export function refine(m, times = 2) {
  for (let t = 0; t < times; t++) {
    m = subdivide(m);
    const nb = neighbours(m);
    for (const w of [0.55, -0.4, 0.55, -0.4, 0.5, -0.45]) { const q = m.pos.slice(); nb.forEach((l, i) => { for (let a = 0; a < 3; a++) { let s = 0; for (const j of l) s += q[j * 3 + a]; m.pos[i * 3 + a] += (s / l.size - q[i * 3 + a]) * w; } }); }
  }
  return m;
}
const EDGES = (() => { const c = []; for (let i = 0; i < 8; i++) for (const b of [1, 2, 4]) if (!(i & b)) c.push([[i & 1, (i >> 1) & 1, i >> 2], [(i | b) & 1, ((i | b) >> 1) & 1, (i | b) >> 2]]); return c; })();
