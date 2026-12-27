/**
 * Lo que no viene tal cual en las colecciones: piel neutra de maniquí, uñas, músculos superficiales que BodyParts3D 4.0 no
 * trae (cara, recto del abdomen y dorsal ancho, obtenidos del relieve de la piel), pulmones y órganos femeninos del Human
 * Reference Atlas encajados en el mismo cuerpo, y el recorrido de la sangre por el centro de los vasos.
 */
import * as THREE from 'three';
import { carve, bvhOf, compact, flip, mapPos, normals, principal, simplify, tubeMesh, union, volume, weld } from './lib.mjs';
import { femaleSkin } from './female.mjs';

const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const boxOf = (m) => { const lo = [Infinity, Infinity, Infinity]; const hi = [-Infinity, -Infinity, -Infinity]; for (let i = 0; i < m.pos.length; i++) { lo[i % 3] = Math.min(lo[i % 3], m.pos[i]); hi[i % 3] = Math.max(hi[i % 3], m.pos[i]); } return { lo, hi, c: lo.map((x, a) => (x + hi[a]) / 2) }; };
const neighbours = (m) => { const n = Array.from({ length: m.pos.length / 3 }, () => new Set()); for (let i = 0; i < m.idx.length; i += 3) for (let k = 0; k < 3; k++) { const a = m.idx[i + k]; const b = m.idx[i + ((k + 1) % 3)]; n[a].add(b); n[b].add(a); } return n.map((s) => [...s]); };
/** Alisa los vértices elegidos con el resto fijo: una protuberancia se convierte en la membrana más corta de su borde. */
function relax(m, inside, times) {
  const nb = neighbours(m);
  const list = [];
  for (let i = 0; i < nb.length; i++) if (inside(m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2])) list.push(i);
  for (let k = 0; k < times; k++) for (const i of list) for (let a = 0; a < 3; a++) { let s = 0; for (const j of nb[i]) s += m.pos[j * 3 + a]; m.pos[i * 3 + a] += (s / nb[i].length - m.pos[i * 3 + a]) * 0.95; }
}

/** Capa muscular bajo la piel: `region(x,y,z,n)` devuelve peso (0 = fuera), fibras, tono y surco. */
function sheet(skin, under, region, { gap = 0.2, thick = 0.5, min = 0.12, max = 1.5, tris = 3000 }) {
  const nor = normals(skin).getAttribute('normal');
  const n = skin.pos.length / 3;
  const N = new THREE.Vector3();
  const ray = new THREE.Ray();
  const W = new Array(n);
  const D = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    N.fromBufferAttribute(nor, i);
    W[i] = region(skin.pos[i * 3], skin.pos[i * 3 + 1], skin.pos[i * 3 + 2], N);
    if (!W[i]) continue;
    ray.origin.set(skin.pos[i * 3], skin.pos[i * 3 + 1], skin.pos[i * 3 + 2]);
    ray.direction.copy(N).negate();
    D[i] = under?.raycastFirst(ray, THREE.DoubleSide, 0, max)?.distance ?? max;
  }
  const nb = neighbours(skin);
  for (let k = 0; k < 14; k++) for (let i = 0; i < n; i++) if (W[i]) { let s = D[i]; let c = 1; for (const j of nb[i]) if (W[j]) { s += Math.min(D[j], D[i] + 0.12); c++; } D[i] = s / c; }
  // El borde de cada músculo se suaviza antes de recortarlo.
  for (let k = 0; k < 18; k++) { const q = W.map((r) => r?.w ?? -1); W.forEach((r, i) => { if (!r) return; let t = clamp(q[i], -1.5, 1.5); for (const j of nb[i]) t += clamp(q[j], -1.5, 1.5); r.w = t / (nb[i].length + 1); }); }
  // Vértices con su capa exterior e interior; los triángulos del borde se recortan justo donde el peso llega a cero.
  const V = [];
  const vert = (w, r, d, P, q) => { V.push({ w, r, d, P, q }); return V.length - 1; };
  const own = new Int32Array(n).fill(-1);
  const cut = new Map();
  const get = (i) => (own[i] >= 0 ? own[i] : (own[i] = vert(W[i].w, W[i], D[i], [...skin.pos.subarray(i * 3, i * 3 + 3)], [...nor.array.subarray(i * 3, i * 3 + 3)])));
  const between = (i, j) => {
    const k = i < j ? `${i},${j}` : `${j},${i}`;
    if (!cut.has(k)) { const t = W[i].w / (W[i].w - W[j].w); const l = (a, c) => a + (c - a) * t; const near = W[i].w > 0 ? W[i] : W[j]; cut.set(k, vert(0, near, l(D[i], D[j]), [0, 1, 2].map((a) => l(skin.pos[i * 3 + a], skin.pos[j * 3 + a])), [0, 1, 2].map((a) => l(nor.array[i * 3 + a], nor.array[j * 3 + a])))); }
    return cut.get(k);
  };
  const face = [];
  for (let i = 0; i < skin.idx.length; i += 3) {
    const t = [skin.idx[i], skin.idx[i + 1], skin.idx[i + 2]];
    if (!t.every((v) => W[v]) || t.every((v) => W[v].w <= 0)) continue;
    const poly = [];
    for (let k = 0; k < 3; k++) { const [a, c] = [t[k], t[(k + 1) % 3]]; if (W[a].w > 0) poly.push(get(a)); if (W[a].w > 0 !== W[c].w > 0) poly.push(between(a, c)); }
    for (let k = 2; k < poly.length; k++) face.push(poly[0], poly[k - 1], poly[k]);
  }
  // Fuera los retazos sueltos.
  const P = V.map((_, i) => i);
  const root = (i) => { while (P[i] !== i) i = P[i] = P[P[i]]; return i; };
  for (let i = 0; i < face.length; i += 3) { P[root(face[i])] = root(face[i + 1]); P[root(face[i + 1])] = root(face[i + 2]); }
  const size = new Map();
  for (let i = 0; i < face.length; i += 3) size.set(root(face[i]), (size.get(root(face[i])) ?? 0) + 3);
  const keep = face.filter((_, i) => size.get(root(face[i - (i % 3)])) > face.length * 0.03);
  face.length = 0;
  for (const i of keep) face.push(i);
  const N2 = V.length;
  const pos = new Float32Array(N2 * 6);
  const mix = new Float32Array(N2 * 2);
  const axis = new Float32Array(N2 * 6);
  V.forEach((v, i) => {
    const w = smooth(0, 1, clamp(v.w));
    // Cerca del borde la lámina se hunde en lo que tiene debajo: el contorno visible es su unión con el hueso, sin filo suelto.
    const top = Math.max(v.r.min ?? min, v.d - gap) + (v.r.groove ?? 0);
    const e = smooth(0, 0.8, clamp(v.w));
    const out = v.d < max * 0.9 ? top + (Math.max(top, v.d + 0.07) - top) * (1 - e) : top + (1 - w) * thick * 0.8;
    for (let a = 0; a < 3; a++) {
      pos[i * 3 + a] = v.P[a] - v.q[a] * out;
      pos[(N2 + i) * 3 + a] = v.P[a] - v.q[a] * (out + 0.03 + thick * w);
      axis[i * 3 + a] = axis[(N2 + i) * 3 + a] = v.r.fib[a];
    }
    mix[i] = mix[N2 + i] = v.r.mix ?? 0;
  });
  const idx = [];
  const edge = new Map();
  for (let i = 0; i < face.length; i += 3) {
    const t = face.slice(i, i + 3);
    idx.push(...t, t[0] + N2, t[2] + N2, t[1] + N2);
    for (let k = 0; k < 3; k++) { const [a, c] = [t[k], t[(k + 1) % 3]]; if (edge.has(`${c},${a}`)) edge.delete(`${c},${a}`); else edge.set(`${a},${c}`, [a, c]); }
  }
  for (const [a, c] of edge.values()) idx.push(c, a, a + N2, c, a + N2, c + N2);
  const m = compact({ pos, idx: Uint32Array.from(idx), mix, axis });
  m.idx = simplify(m.pos, m.idx, tris, 0.05);
  return Object.assign(compact(m), { fibres: 'given', ctx: 'muscle' });
}
const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };

/** Centro de un tubo por niveles de distancia sobre su superficie, desde el extremo más cercano al corazón. */
function centreline(m, from, step = 1.1) {
  const n = m.pos.length / 3;
  const nb = neighbours(m);
  const seen = new Int32Array(n).fill(-1);
  let comp = [];
  for (let i = 0; i < n; i++) if (seen[i] < 0) { const c = [i]; seen[i] = i; for (let k = 0; k < c.length; k++) for (const j of nb[c[k]]) if (seen[j] < 0) { seen[j] = i; c.push(j); } if (c.length > comp.length) comp = c; }
  const P = (i) => [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]];
  const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
  const start = comp.reduce((a, b) => (dist(P(b), from) < dist(P(a), from) ? b : a));
  const D = new Float64Array(n).fill(Infinity);
  D[start] = 0;
  let front = [start];
  while (front.length) { const next = new Set(); for (const i of front) for (const j of nb[i]) { const d = D[i] + dist(P(i), P(j)); if (d < D[j] - 1e-6) { D[j] = d; next.add(j); } } front = [...next]; }
  // Vuelve desde el punto más lejano: sigue una sola rama hasta el origen.
  let far = comp.reduce((a, b) => (D[b] > D[a] ? b : a));
  const len = D[far];
  const bins = new Map();
  for (const i of comp) { const b = Math.floor(D[i] / step); bins.set(b, [...(bins.get(b) ?? []), i]); }
  const pts = [];
  let r = 0;
  let c = P(far);
  for (let b = Math.floor(len / step); b >= 0; b--) {
    const near = (bins.get(b) ?? []).filter((i) => dist(P(i), c) < step * 2.2 + 1);
    if (!near.length) continue;
    const q = [0, 1, 2].map((a) => near.reduce((s, i) => s + m.pos[i * 3 + a], 0) / near.length);
    r += near.reduce((s, i) => s + dist(P(i), q), 0) / near.length;
    pts.push(q);
    c = q;
  }
  return { pts: pts.reverse(), r: r / Math.max(1, pts.length), len };
}

export async function derived({ parts, add, want, hra, raw }) {
  const on = (p) => !want || want.includes(p);

  // ── Piel neutra ──
  let skin = null;
  if (on('skin') || on('muscles')) {
    const body = raw(/^Skin$/)[0];
    relax(body, (x, y, z) => Math.abs(x) < 4.7 && y > 72.5 && y < 89.5 && z > 0.5 - Math.abs(x) * 0.1, 2600);
    skin = weld(body, 1e-3);
  }
  const eyes = boxOf(raw(/^Left sclera$/)[0]).c;
  const lip = raw(/^Lip$/)[0];
  const mouth = boxOf(lip);
  if (on('skin')) {
    const lipB = bvhOf([lip]);
    const ears = raw(/^External ear$/);
    parts.delete('skin');
    const surface = (id, m) => {
      const t = new THREE.Vector3();
      const hit = {};
      const mix = new Float32Array(m.pos.length / 3);
      for (let i = 0; i < mix.length; i++) { t.fromArray(m.pos, i * 3); if (Math.abs(t.y - mouth.c[1]) < 3 && t.z > mouth.lo[2]) mix[i] = 0.5 * (1 - smooth(0.05, 0.3, lipB.closestPointToPoint(t, hit).distance)); }
      // La cabeza y las manos conservan más detalle que el resto.
      const fine = [];
      const rest = [];
      for (let i = 0; i < m.idx.length; i += 3) { const v = m.idx[i] * 3; ((m.pos[v + 1] > 149 || (Math.abs(m.pos[v]) > 23 && m.pos[v + 1] < 90)) ? fine : rest).push(m.idx[i], m.idx[i + 1], m.idx[i + 2]); }
      const idx = [...simplify(m.pos, Uint32Array.from(fine), 30000, 0.05, ['LockBorder']), ...simplify(m.pos, Uint32Array.from(rest), 26000, 0.05, ['LockBorder'])];
      add(id, id, Object.assign(compact({ pos: m.pos, idx: Uint32Array.from(idx), mix }), { ctx: id }));
      for (const e of ears) add(id, id, { ...e, ctx: id });
    };
    surface('skin', skin);
    surface('skinF', femaleSkin(skin));

    // Uñas: láminas curvas proyectadas sobre el dorso de cada falange distal.
    const sb = bvhOf([skin]);
    const pos = [];
    const tri = [];
    for (const [re, toe] of [[/^Distal phalanx of (left|right) (thumb|index finger|middle finger|ring finger|little finger)$/, false], [/^Distal phalanx of (left|right) (big toe|second toe|third toe|fourth toe|little toe)$/, true]]) for (const b of raw(re)) {
      const e = principal(b.pos, [...Array(b.pos.length / 3).keys()]);
      let ax = new THREE.Vector3(...e.v);
      if ((toe ? -ax.z : ax.y) > 0) ax.negate();
      const thumb = /thumb/.test(b.name);
      const s = Math.sign(e.c[0]);
      const up = toe ? new THREE.Vector3(0, 1, 0) : thumb ? new THREE.Vector3(s * 0.75, 0.1, -0.65) : new THREE.Vector3(0, 0, -1);
      up.addScaledVector(ax, -up.dot(ax)).normalize();
      const side = new THREE.Vector3().crossVectors(up, ax);
      const L = (e.hi - e.lo) / 2;
      const big = /thumb|big toe/.test(b.name);
      const [hu, hv] = [toe ? (big ? 0.62 : 0.3) : big ? 0.72 : 0.58, toe ? (big ? 0.68 : 0.34) : big ? 0.62 : 0.47];
      const at = new THREE.Vector3(...e.c).addScaledVector(ax, L + (toe ? 0.1 : 0.12) - hu * 0.55);
      const base = pos.length / 3;
      const K = 10;
      let ok = true;
      const grid = [];
      for (let i = 0; i <= K; i++) for (let j = 0; j <= K; j++) {
        let u = (i / K) * 2 - 1;
        let v = (j / K) * 2 - 1;
        // Rectángulo redondeado.
        const k = Math.max(Math.abs(u), Math.abs(v)) / ((Math.abs(u) ** 3.2 + Math.abs(v) ** 3.2) ** (1 / 3.2) || 1);
        u *= k; v *= k;
        const o = at.clone().addScaledVector(ax, u * hu).addScaledVector(side, v * hv).addScaledVector(up, 3);
        const h = sb.raycastFirst(new THREE.Ray(o, up.clone().negate()), THREE.DoubleSide, 0, 6);
        if (!h) ok = false;
        const edge = Math.max(Math.abs(u), Math.abs(v)) > 0.98 && u < 0.9;
        grid.push(h ? h.point.addScaledVector(up, edge ? 0.005 : 0.05) : o);
      }
      if (!ok) continue;
      for (const g of grid) pos.push(g.x, g.y, g.z);
      for (let i = 0; i < K; i++) for (let j = 0; j < K; j++) { const a = base + i * (K + 1) + j; tri.push(a, a + K + 1, a + 1, a + 1, a + K + 1, a + K + 2); }
    }
    const nails = { pos: Float32Array.from(pos), idx: Uint32Array.from(tri), ctx: 'none', hits: 20 };
    add('nails', 'skin', nails);
    console.log('uñas', pos.length / 3 / 121);
    // Globos oculares para la cara.
    const eb = raw(/^(Left|Right) (sclera|iris|lens)$/).map((m) => { const q = compact({ pos: m.pos, idx: simplify(m.pos, m.idx, /iris/.test(m.name) ? 500 : 900, 0.05) }); q.mix = new Float32Array(q.pos.length / 3).fill(/iris/.test(m.name) ? 0.5 : /lens/.test(m.name) ? 1 : 0); q.ctx = 'none'; return q; });
    for (const m of eb) add('faceEyes', 'skin', m);
  }

  // ── Músculos que faltan ──
  if (on('muscles')) {
    const deep = bvhOf([...raw(/(external oblique|serratus anterior|pectoralis major|rib|costal cartilage|longissimus thoracis|iliocostalis (lumborum|thoracis)|hip bone|serratus posterior inferior)$/), ...raw(/trapezius$|teres major$|scapula$/)]);
    add('abdominals', 'muscles', sheet(skin, deep, (x, y, z, n) => {
      const ax = Math.abs(x);
      if (z < 0 || y < 88 || y > 128 || n.z < 0.15) return null;
      const half = 7.4 * smooth(84, 104, y) + 0.4;
      const w = Math.min((half - ax) / 0.8, (ax - 0.22) / 0.5, (y - 88) / 2, (127 - y) / 2);
      // Intersecciones tendinosas.
      const line = [104.5, 111.4, 118.2].reduce((s, h) => s + Math.exp(-(((y - h - 0.5 * Math.sin(ax * 0.9) - (h > 118 ? ax * 0.16 : 0)) / 0.42) ** 2)), 0);
      return { w, fib: [0, 1, 0], mix: 0.5 * clamp(line * 0.8 + smooth(94, 89, y)), groove: 0.13 * line };
    }, { gap: 0.36, thick: 0.34, min: -0.5, tris: 7000 }));
    const arm = [16.5, 134, -2];
    add('lats', 'muscles', sheet(skin, deep, (x, y, z, n) => {
      const ax = Math.abs(x);
      if (z > 2.2 || y < 98 || y > 133 || ax > 15.6 || (ax < 9 && n.z > 0.1) || (ax > 9 && n.x * Math.sign(x) < -0.05)) return null;
      const top = 121.5 + (ax - 1) * 0.62;
      const low = 99 + clamp(ax / 11) * 6;
      const w = Math.min((top - y) / 1.2, (y - low) / 1.4, (ax - 0.35) / 0.4, (1.0 - z + (y - 112) * 0.06) / 1.4, (15.4 - ax) / 0.8);
      const s = Math.sign(x);
      return { w, fib: unit([s * (arm[0] - ax), arm[1] - y, arm[2] - z]), mix: 0.5 * smooth(1.2, -1.2, ax - (6.6 - (y - 99) * 0.27)) };
    }, { gap: 0.4, thick: 0.42, min: 0.05, tris: 7000 }));

    // Cara: capa entre el cráneo y la piel. Cada región da un grosor que baja de cero en su borde, así se hunde en el hueso.
    const bones = raw(/^(Frontal bone|(left |right )?(parietal|temporal|zygomatic|nasal) bone|Occipital bone|Sphenoid bone|Mandible|(left |right )?maxilla)$/i);
    const [ex, ey, ez] = eyes;
    const my = mouth.c[1];
    const region = (x, y, z) => {
      const ax = Math.abs(x);
      const s = Math.sign(x) || 1;
      const eye = Math.hypot((ax - ex) / 1.18, y - ey);
      const lipD = Math.hypot(ax / 1.75, y > my ? (y - my) * 0.62 : y - my);
      const fan = Math.hypot((z - 0.2) / 1.2, y - (ey - 0.4));
      const jaw = (y - (my - 4.2)) / (ey - 2.0 - (my - 4.2));
      const front = clamp((z - 3) / 1.2);
      return [
        // Región, peso, dirección de las fibras, grosor sobre el hueso.
        ['ojo', Math.min(1 - (eye - 2.0) / 0.9, front * 2), [-(y - ey) * s, (ax - ex) / 1.4, 0], 9],
        ['boca', Math.min(1 - (lipD - 1.2) / 0.7, front * 2), [-(y - my) * s * 1.4, ax / 1.4, 0], 9],
        ['frente', Math.min((y - ey - 1.0) / 0.8, (5.6 - ax) / 1.6, (ey + 6.6 - 0.05 * ax * ax - y) / 1.6, z / 1.5), [s * 0.08 * ax, 1, 0.1], 0.42],
        ['temporal', Math.min((ax - 4.4) / 0.8, (5.5 - fan) / 2.2, (y - ey + 1.6) / 0.8, (z + 5) / 2), [0.15 * s, y - (ey - 3), z - 2.4], 0.5 + 1.7 * smooth(-2.5, 2.5, z)],
        ['cigomático', Math.min((ey - 1.4 - y) / 0.7, (y - my + 1.5) / 0.9, (ax - 1.4) / 0.4, (6.6 - ax) / 1.6, (z - 1.6) / 2.4) * 0.95, [s * 0.75, 1, -0.55], 9],
        ['masetero', Math.min((ax - 3.6) / 0.6, jaw * 4, (1.05 - jaw) * 5, (z - (-1.4 + jaw * 2.0)) / 1.0, (3.8 + jaw * 1.6 - z) / 1.0), [0, 1, 0.42], 1.15],
        ['mentón', Math.min((my - 0.5 - y) / 0.5, (5 - ax) / 1.6, (y - my + 4.4) / 0.9, (z - 3.4) / 1.2) * 0.9, [s * 0.3, 1, 0], 9],
        ['nariz', Math.min((ey + 1.4 - y) / 0.7, (y - my - 2.2) / 0.5, (1.7 - ax) / 0.35) * 0.8, [s * 0.9, 0.5, -0.5], 9],
      ].sort((p, q) => q[1] - p[1]);
    };
    const faceSkin = compact({ pos: skin.pos, idx: skin.idx.filter((_, i, l) => { const t = i - (i % 3); return [0, 1, 2].every((c) => skin.pos[l[t + c] * 3 + 1] > my - 16); }) });
    // La piel de origen es una doble pared: un punto está dentro si la pared más cercana es la interior, es decir,
    // aquella cuya normal mira hacia el lado opuesto de la cabeza.
    const shell = bvhOf([faceSkin]);
    const ray = new THREE.Ray();
    const g = shell.geometry;
    const gi = g.index.array;
    const gp = g.getAttribute('position');
    const [A, B, C] = [0, 1, 2].map(() => new THREE.Vector3());
    const inner = new Uint8Array(gi.length / 3);
    for (let i = 0; i < inner.length; i++) {
      A.fromBufferAttribute(gp, gi[i * 3]); B.fromBufferAttribute(gp, gi[i * 3 + 1]); C.fromBufferAttribute(gp, gi[i * 3 + 2]);
      ray.origin.copy(A).add(B).add(C).divideScalar(3);
      ray.direction.copy(B.sub(A).cross(C.sub(A))).normalize();
      ray.origin.addScaledVector(ray.direction, 0.02);
      inner[i] = shell.raycastFirst(ray, THREE.DoubleSide) ? 1 : 0;
    }
    const near = {};
    const enclosed = (x, y, z) => { shell.closestPointToPoint(A.set(x, y, z), near); return inner[near.faceIndex] === 1; };
    const face = carve([faceSkin], { cell: 0.15, tris: 15000, others: [bones], reach: 2.4, islands: 0.012,
      box: { lo: new THREE.Vector3(-9.6, my - 5.6, -7), hi: new THREE.Vector3(9.6, ey + 8.4, Math.max(...faceSkin.pos.filter((_, i) => i % 3 === 2)) + 0.6) },
      field: (d, x, y, z, [bone]) => {
        if (d > 0 && d < 2.4 && enclosed(x, y, z)) d = -d - 0.2;
        else if (d >= 2.4 && bone < 2.4 && enclosed(x, y, z)) d = -2.4;
        const r = region(x, y, z);
        const [, w, , t] = r[0];
        const ax = Math.abs(x);
        const groove = 0.16 * (1 - smooth(0, 0.35, w - r[1][1]));
        // Lo que no apoya en hueso (mejilla, labios, nariz) se limita por la piel y por su propio contorno.
        const thick = t > 5 ? smooth(0, 0.7, w) * 3 - 0.08 : t * smooth(0, 1, w) - 0.08;
        // El contorno libre se adelgaza hacia dentro: ningún borde queda como un corte recto.
        const inset = (r[0][0] === 'nariz' ? 0.36 : r[0][0] === 'boca' ? 0.26 : 0.34) + (t > 5 ? 1.5 * (1 - smooth(-0.1, 1.1, w)) ** 2 : 0);
        const lids = z > ez - 1.5 ? 0.8 * (1 - Math.hypot((ax - ex) / 1.45, (y - ey) / 0.72)) : -1;
        const slit = z > 4 ? 0.3 * (1 - Math.hypot(ax / 2.5, (y - my) / 0.2)) : -1;
        return Math.max(t > 5 ? d + inset + groove : t > 0.45 && y > ey - 2 ? d + 0.2 : -9, bone - thick + groove * 0.5, -bone - 0.5, lids, slit, t > 5 ? -w * 0.6 - 0.12 : -1);
      } });
    face.mix = new Float32Array(face.pos.length / 3);
    face.axis = new Float32Array(face.pos.length);
    for (let i = 0; i < face.mix.length; i++) {
      const [x, y, z] = face.pos.subarray(i * 3, i * 3 + 3);
      const r = region(x, y, z)[0];
      face.axis.set(unit(r[2]), i * 3);
      face.mix[i] = r[0] === 'frente' ? 0.45 * smooth(ey + 4.2, ey + 6.2, y) : 0;
    }
    add('facialM', 'muscles', Object.assign(face, { fibres: 'given', ctx: 'muscle' }));
    for (const m of raw(/^(Left|Right) (sclera|iris|lens)$/)) { const q = compact({ pos: m.pos, idx: simplify(m.pos, m.idx, 500, 0.05) }); q.mix = new Float32Array(q.pos.length / 3).fill(/iris/.test(m.name) ? 0.5 : /lens/.test(m.name) ? 1 : 0); q.ctx = 'none'; add('muscleEyes', 'muscles', q); }
  }

  // ── Hígado de una pieza ──
  if (on('viscera')) {
    parts.delete('liver');
    const segs = raw(/^(Hepatovenous segment \w+|Caudate lobe of liver)$/);
    add('liver', 'viscera', Object.assign(union(segs, 0.26, 0.2, 9000), { ctx: 'none' }));

    const H = hra();
    const pick = (re) => [...H].filter(([k]) => re.test(k)).map(([, m]) => m);
    // Pulmones: del tórax femenino de referencia al tórax real, por tramos de altura (base, corazón y vértice).
    const Y = [[0.355, 112], [0.38, 114.4], [0.444, 127.6], [0.53, 138.4], [0.59, 143.6]];
    const lift = (y) => { let k = 0; while (k < Y.length - 2 && y > Y[k + 1][0]) k++; const [a, b] = [Y[k], Y[k + 1]]; return a[1] + ((y - a[0]) / (b[0] - a[0])) * (b[1] - a[1]); };
    const lung = (x, y, z) => [(x + 0.005) * 95, lift(y), (z + 0.156) * 107 - 7.7];
    const heart = bvhOf(raw(/^(Wall of ventricle|Wall of (left|right) atrium)$/));
    const lungs = [];
    const lobe = (re) => pick(re).map((m) => { let q = weld(mapPos(m, lung), 1e-3); if (volume(q) < 0) q = flip(q); return q; });
    const LOBES = {
      lungL: [/left_(anterior|apical|posterior)_broncho|lingula_(superior|inferior)_broncho/, /left_(superior|posterior_basal|anterior_basal|lateral_basal|medial_basal)_broncho/],
      lungR: [/right_(anterior|apical|posterior)_broncho/, /right_(medial|lateral)_broncho/, /right_(superior|posterior_basal|anterior_basal|lateral_basal|medial_basal)_broncho/],
    };
    for (const id in LOBES) for (const re of LOBES[id]) {
      const m = union(lobe(re), 0.32, 0.42, 5200);
      // Respeta costillas y corazón: ningún punto del pulmón los atraviesa.
      const p = new THREE.Vector3();
      const h = {};
      for (let k = 0; k < 3; k++) for (let i = 0; i < m.pos.length; i += 3) {
        p.fromArray(m.pos, i);
        const r = Math.hypot(p.x / 12.5, (p.z - 1) / 9.9);
        if (r > 1) { m.pos[i] /= r; m.pos[i + 2] = 1 + (m.pos[i + 2] - 1) / r; }
        p.fromArray(m.pos, i);
        const q = heart.closestPointToPoint(p, h);
        if (q.distance < 0.25) { m.pos[i] += Math.sign(p.x - 2) * (0.3 - q.distance); }
      }
      lungs.push(m);
      add(id, 'viscera', Object.assign(m, { ctx: 'lung' }));
    }
    // Las ramas bronquiales finas se quedan dentro del pulmón.
    const air = parts.get('bronchi').list[0];
    const wall = bvhOf(lungs);
    const inside = new Uint8Array(air.pos.length / 3);
    const o = new THREE.Vector3();
    const ray = new THREE.Ray();
    for (let i = 0; i < inside.length; i++) {
      o.fromArray(air.pos, i * 3);
      let v = 0;
      for (const d of [[1, 0.013, 0.021], [0.017, 1, 0.011], [0.019, 0.007, 1], [-1, 0.02, 0.01], [0.01, -1, 0.02]]) { ray.origin.copy(o); ray.direction.set(...d).normalize(); v += wall.raycast(ray, THREE.DoubleSide).length % 2; }
      inside[i] = v >= 3 || Math.abs(o.x) < 4.6 ? 1 : 0;
    }
    air.idx = air.idx.filter((_, i) => { const t = i - (i % 3); return inside[air.idx[t]] && inside[air.idx[t + 1]] && inside[air.idx[t + 2]]; });
    Object.assign(air, compact(air));
    // Órganos femeninos: la pelvis de referencia encaja en la pelvis real.
    const fem = (x, y, z) => [((x + 0.167) / 0.317) * 29.1 - 14.6, ((y + 0.047) / 0.212) * 20.8 + 82.9, ((z + 0.182) / 0.182) * 14.8 - 9.8];
    const put = (id, re, tris, a) => {
      for (const [k, m] of H) if (re.test(k)) { let q = weld(mapPos(m, fem), 1e-3); q = compact({ pos: q.pos, idx: q.idx }); q.mix = new Float32Array(q.pos.length / 3).fill(a?.test(k) ? 0.5 : 0); q.idx = simplify(q.pos, q.idx, Math.max(60, tris * 1), 0.03); add(id, 'viscera', Object.assign(compact(q), { ctx: 'none' })); }
    };
    const U = pick(/^VH_F_(body_of_uterus|fundus_of_uterus|cornua|lower_uterine_segment|(posterior|anterior)_wall_of_uterus|cervix|cervicovaginal_junction)$/).map((m) => weld(mapPos(m, fem), 1e-3)).map((m) => (volume(m) < 0 ? flip(m) : m));
    add('uterus', 'viscera', Object.assign(union(U, 0.12, 0.08, 3200), { ctx: 'none' }));
    put('ovaries', /_ovary$/, 800);
    put('vagina', /_vagina$/, 1800);
    put('uterineTubes', /(ampulla|isthmus|fibria|infundibulum)_of_(uterine|fallopian)_tube|uterine_tube_infundibulum/, 700);
    put('ovarianLig', /(ovarian_ligament|round_ligament_of_uterus|broad_ligament)/, 900);
    put('bladderF', /fundus_of_urinary_bladder|urinary_bladder_neck/, 900);
  }

  // ── Recorrido de la sangre ──
  if (on('vessels')) {
    const root = [1, 132, 2];
    const flow = (id, re, min, top) => {
      const list = raw(re).filter((m) => m.idx.length > 150).map((m) => centreline(m, root)).filter((c) => c.len > min && c.r > 0.13 && c.pts.length > 3).sort((a, b) => b.r * b.len - a.r * a.len).slice(0, top);
      parts.get(id).paths = list.map((c) => ({ r: +c.r.toFixed(2), pts: c.pts.flat().map((x) => +x.toFixed(2)) }));
    };
    const NO = /penis|testic|nerve|biliary|bronch|segment|cerebr|occipital|callosal|temporal|frontal|pariet/i;
    const pick2 = (re) => (n) => re.test(n) && !NO.test(n);
    flow('arteries', pick2(/arter|aorta|trunk/i), 5, 46);
    flow('veins', pick2(/vein|vena cava/i), 5, 40);
    // Puentes: la colección deja un hueco entre la carótida común y la interna, y la yugular acaba en el cuello.
    for (const s of ['left', 'right']) {
      const S = s === 'left' ? 1 : -1;
      const end = (m, top) => { const b = boxOf(m); const y = top ? b.hi[1] : b.lo[1]; const c = [0, 0, 0]; let k = 0; for (let i = 0; i < m.pos.length; i += 3) if (Math.abs(m.pos[i + 1] - y) < 0.7) { c[0] += m.pos[i]; c[1] += m.pos[i + 1]; c[2] += m.pos[i + 2]; k++; } return c.map((x) => x / k); };
      const one = (re) => raw((n) => re.test(n) && new RegExp(`\\b${s}\\b`, 'i').test(n))[0];
      const a = end(one(/common carotid artery$/i), true);
      const b = end(one(/internal carotid artery$/i), false);
      add('arteries', 'vessels', Object.assign(tubeMesh([[a[0], a[1] - 0.6, a[2]], a, a.map((x, i) => (x + b[i]) / 2 + (i === 0 ? S * 0.25 : 0)), b, [b[0], b[1] + 0.5, b[2]]], 0.34, 0.24), { ctx: 'vessel' }));
      const j = end(one(/internal jugular vein$/i), true);
      add('veins', 'vessels', Object.assign(tubeMesh([[j[0], j[1] - 0.6, j[2]], j, [j[0] + S * 0.5, (j[1] + 156) / 2, j[2] - 0.5], [S * 3.6, 156, -1.2], [S * 4.6, 158, -2.4]], 0.5, 0.36), { ctx: 'vessel' }));
    }
  }
}
