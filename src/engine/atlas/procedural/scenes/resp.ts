/** Respiración: pulmones y mecánica, alvéolo, camino del oxígeno, sangre y tejido, hemoglobina. */
import { lip } from '../sdf';
import { toReal } from '../../models/fit';
import * as THREE from 'three';
import { hbSaturation, o2Pressures, type O2State, type VentState } from '../../../../simulation/atlas-models/circulation';
import type { SceneBuilder } from '..';
import { bilayer, bloodColor, cell, clamp01, COL, decor, ease, lin, mitochondrion, mix, mod1, mol, openTube, path, redCells, wander } from '../bio';
import { both, cap, ell, type Kit, type Swarm, type V3 } from '../kit';
import { organ, tubesOf } from '../organs';
import type { ModelPack } from '../../models';

const TAU = Math.PI * 2;

const lungs: SceneBuilder = (k) => {
  k.view([0.22, 0.08, 1], 1.04);
  // Lo que la colección no trae (ramas finas, alvéolos, aire) se deforma al tórax real.
  k.fit = k.real;
  organ(k, 'larynx', 'larynxL');
  tubesOf(k, 'trachea', 'tracheaL');
  tubesOf(k, 'bronchi', 'bronchiL');
  organ(k, 'lungR', 'rightLungL', { op: 0.62, ghost: true, cell: 0.42 });
  organ(k, 'lungL', 'leftLungL', { op: 0.62, ghost: true, cell: 0.42 });
  // Árbol bronquial: ramas que se dividen en dos hasta los racimos alveolares.
  const branches: Array<{ pts: V3[]; r: number }> = [];
  const ends: V3[] = [];
  const rnd = decor(21);
  const inside = (x: number, y: number, z: number) => { const s = Math.sign(x); const q = ((x - s * 7.6) / 4.4) ** 2 + ((y - 124.4) / 11.5) ** 2 + ((z + 0.8) / 5.6) ** 2; return q < 0.92 && Math.hypot(x - 1.6, y - 124.6, z - 4) > 6; };
  const grow = (p: V3, d: V3, r: number, n: number) => {
    const L = 3.1 * Math.pow(0.84, 5 - n);
    const e: V3 = [p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L];
    if (!inside(...e) && n < 5) { ends.push(p); return; }
    branches.push({ pts: [p, [(p[0] + e[0]) / 2 + rnd() * 0.3, (p[1] + e[1]) / 2, (p[2] + e[2]) / 2 + rnd() * 0.3], e], r });
    if (n === 0) { ends.push(e); return; }
    for (const s of [-1, 1]) {
      const a = 0.55 + rnd() * 0.3;
      const v = new THREE.Vector3(...d).applyAxisAngle(new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, 1).normalize(), s * a).applyAxisAngle(new THREE.Vector3(0, 1, 0), (rnd() - 0.5) * 1.6);
      grow(e, [v.x, v.y, v.z], r * 0.72, n - 1);
    }
  };
  for (const s of [-1, 1]) {
    grow([s * 5, 126, -0.8], [s * 0.35, 0.93, 0], 0.34, 4);
    grow([s * 5, 126, -0.8], [s * 0.45, -0.88, 0.1], 0.36, 5);
    grow([s * 5, 126, -0.8], [s * 0.9, 0.05, 0.35], 0.3, 4);
  }
  k.tubes('bronchioles', branches, 0xcfe0e4, { radial: 6, hit: false });
  k.part('bronchioles').hit.push(...branches.filter((b) => b.r > 0.17).map((b) => cap(b.pts[0], b.pts[2], b.r + 0.1)));
  const sacs = k.swarm('alveoliL', ends.length * 5, 0xf2a7a4, { r: 0.42, exact: true });
  const at = k.real ? toReal : (p: V3): V3 => p;
  ends.map(at).forEach((e, i) => { for (let j = 0; j < 5; j++) sacs.set(i * 5 + j, e[0] + Math.cos(j * 1.26) * 0.42, e[1] + Math.sin(j * 1.26) * 0.42, e[2] + (j % 2 ? 0.3 : -0.3), 1); });
  tubesOf(k, 'ribs', 'ribcageL', { pick: (i) => i < 20, op: 0.8, ghost: true, radial: 6 });
  if (!k.model('diaphragmL', 'diaphragm', 0xb84f47, { look: 'muscle', tones: [0xe8dcc6] })) k.blob('diaphragmL', { add: [ell([-4.6, 107.4, -0.4], [9.4, 9, 9]), ell([5, 106.8, -0.4], [9, 8.6, 9])], blend: 2, shape: (d, _x, y) => lip(0.55, Math.abs(d) - 0.55, 105.5 - y) }, 0xb84f47, { cell: 0.4, stripes: 3, stripeAxis: 0 });
  const air = k.swarm('airL', 90, 0xbfe9ff, { r: 0.24, glow: 0.5 });
  const routes = Array.from({ length: 10 }, (_, i) => { const e = ends[Math.floor((i / 10) * ends.length)]; const s = Math.sign(e[0]); const mid: V3 = [(s * 5 + e[0]) / 2, (126 + e[1]) / 2, e[2] / 2];
    // Con el modelo real el aire sigue la laringe, la tráquea y los bronquios principales tal como están en él.
    if (k.real) return path([[0, 152, 2], [0, 147, 1.2], [0, 142, 0.4], [0, 137.6, -0.4], [s * 2.6, 134.2, -0.8], [s * 5.2, 131.2, -0.4], at(mid), at(e)]);
    return path([[0, 156, 9], [0, 150, 2.6], [0, 143, 1.2], [0, 134, -1.6], [0, 128.4, -2.4], [s * 2.6, 127, -1.6], [s * 5, 126, -0.8], mid, e]); });
  const right = k.parts.get('rightLungL')!.group;
  const left = k.parts.get('leftLungL')!.group;
  const inner = [k.parts.get('bronchioles')!.group, k.parts.get('alveoliL')!.group];
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as VentState | null;
    const x = (s?.vol ?? 0) / 2400;
    // El vértice queda fijo; el pulmón crece sobre todo hacia abajo y hacia los lados.
    const sy = 1 + x * 0.55;
    const sx = 1 + x * 0.22;
    for (const g of [right, left, ...inner]) { g.scale.set(sx, sy, sx); g.position.set(0, 136 * (1 - sy), 0); }
    const d = k.parts.get('diaphragmL')!.group;
    const drop = x * 13;
    d.position.y = -drop;
    d.scale.set(1, 1 - Math.min(0.32, x * 0.42), 1);
    d.position.y += 105.5 * (1 - d.scale.y);
    k.parts.get('ribcageL')!.group.rotation.x = -x * 0.1;
    k.parts.get('ribcageL')!.group.scale.set(1 + x * 0.12, 1, 1 + x * 0.12);
    const fl = s?.flow ?? 0;
    // Las partículas entran con flujo positivo y salen con flujo negativo; su avance sigue al volumen movido.
    for (let i = 0; i < air.n; i++) {
      const u = mod1(i * 0.6180339 + ((s?.vol ?? 0) / 500) * 0.75);
      routes[i % routes.length](u, v);
      const edge = Math.min(1, u * 8, (1 - u) * 8);
      air.set(i, v.x + Math.sin(i * 2.4) * 0.28, v.y, v.z + Math.cos(i * 2.4) * 0.28, edge * (Math.abs(fl) > 20 || !s ? 1 : 0.6));
    }
  };
};

const alveolus: SceneBuilder = (k) => {
  k.view([0.12, 0.28, 1], 1.08);
  const c: Array<[V3, number]> = [[[0, 0.6, 0], 4.2], [[-5.2, 3, -1.4], 3], [[5, 3.4, -1.6], 3], [[0.2, 5.8, -1.8], 3.1]];
  k.part('typeICell', { fixed: true, anchor: [-3.4, -1.6, 0.6] });
  k.blob('typeICell', { add: c.map(([p, r]) => ell(p, r)), blend: 0.5, shape: (d, x, _y, z) => lip(0.21, Math.abs(d + 0.2) - 0.21, z - 0.7 - 0.12 * Math.sin(x * 1.3)) }, 0xf3b9b0, { cell: 0.18, cap: 0xffd9cf });
  k.part('alveolarSpace', { fixed: true, hit: [ell([0, 1.2, -1], 1.2)], anchor: [0, 1.4, 0] });
  for (const [x, y, z] of [[-2.9, 2.9, 0.1], [3.2, -1.5, 0.2], [-1.4, -2.9, -1.4]] as V3[]) {
    k.ball('typeIICell', [x, y, z], [0.72, 0.62, 0.66], 0xf0c26a);
    k.ball('typeIICell', [x, y, z + 0.45], 0.3, COL.nucleus, { hit: false });
  }
  const lam = k.swarm('surfactant', 90, 0xbdf0e2, { r: 0.11 });
  for (let i = 0; i < lam.n; i++) { const a = i * 2.399; const y = -0.98 + 1.5 * ((i + 0.5) / lam.n); const r = Math.sqrt(1 - y * y); const p: V3 = [Math.cos(a) * r, y, -Math.abs(Math.sin(a) * r)]; lam.set(i, p[0] * 3.9, 0.6 + p[1] * 3.9, p[2] * 3.9, 1); }
  k.part('surfactant').hit.push(ell([-2.6, -1.9, -1.6], 0.5));
  k.blob('alveolarMacrophage', { add: [ell([1.8, -1.9, -0.6], [0.85, 0.7, 0.75]), ell([2.5, -2.2, -0.4], [0.5, 0.35, 0.4]), ell([1.1, -2.3, -0.3], [0.45, 0.35, 0.4]), ell([2.1, -1.2, -0.5], [0.35, 0.45, 0.35])], blend: 0.35 }, 0xd6dff5, { cell: 0.09 });
  k.ball('alveolarMacrophage', [1.8, -1.85, 0], 0.34, COL.nucleus, { hit: false });
  // Red capilar por detrás y un capilar abierto en primer plano.
  const net: Array<{ pts: V3[]; r: number }> = [];
  for (let i = 0; i < 7; i++) { const a = -1.1 + i * 0.37; net.push({ pts: Array.from({ length: 7 }, (_, j): V3 => { const b = -1.2 + (j / 6) * 2.4; const r = 4.62; return [Math.sin(a) * Math.cos(b * 0.7) * r, 0.6 + Math.sin(b) * r, -Math.abs(Math.cos(a) * Math.cos(b)) * r - 0.05]; }), r: 0.3 }); }
  for (let i = 0; i < 4; i++) { const y = -2.6 + i * 1.8; const r = Math.sqrt(Math.max(0.4, 4.62 ** 2 - y * y)); net.push({ pts: Array.from({ length: 7 }, (_, j): V3 => { const a = -1.35 + (j / 6) * 2.7; return [Math.sin(a) * r, 0.6 + y, -Math.cos(a) * r]; }), r: 0.28 }); }
  k.tubes('capillaryNet', net, 0xc7434a, { hit: false });
  k.part('capillaryNet').hit.push(cap([-1.5, 5, -2.5], [1.5, 5, -2.5], 0.4));
  const way: V3[] = [[-9.5, -4.6, 0.6], [-6, -3.4, 0.6], [-3.4, -4.1, 0.6], [0, -4.75, 0.6], [3.4, -4.1, 0.6], [6, -3.2, 0.6], [9.5, -4.4, 0.6]];
  k.part('capillaryA', { fixed: true });
  k.mesh('capillaryA', k.own(openTube(way, 1.12, 0.14, { gap: 2.7, open: [0, 0.1, 1], seg: 70 })), 0xe2686a);
  k.part('capillaryA').hit.push(cap(way[0], way[1], 1.1), cap(way[4], way[5], 1.1));
  k.part('respMembrane', { fixed: true, hit: [cap([-1.6, -3.62, 0.7], [1.6, -3.62, 0.7], 0.22)], anchor: [0, -3.6, 0.8] });
  k.tube('respMembrane', [[-2.4, -3.2, 0.72], [0, -3.68, 0.72], [2.4, -3.2, 0.72]], 0.07, 0xffe08a, { hit: false, glow: 0.3 });
  const at = path(way);
  const rbc = redCells(k, 'redCellsA', 15, (u, v) => at(u, v), 0.66, 0.32);
  k.part('redCellsA').hit.push(ell([0, -4.75, 0.7], [1, 0.6, 0.6]));
  const o2 = mol(k, 'oxygenMol', 90, 'o2', COL.o2);
  const co2 = mol(k, 'co2Mol', 50, 'co2', COL.co2);
  const rnd = decor(5);
  const spot = Array.from({ length: 90 }, (): V3 => { const a = rnd() * TAU; const b = Math.acos(rnd() * 2 - 1); const r = 3.3 * Math.cbrt(rnd()); return [Math.sin(b) * Math.cos(a) * r, 0.6 + Math.cos(b) * r, -Math.abs(Math.sin(b) * Math.sin(a) * r) * 0.9]; });
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as O2State | null;
    const P = s ? o2Pressures(s) : [102, 98, 97, 44, 40, 24];
    const sv = hbSaturation(P[4]);
    const sc = hbSaturation(P[1]);
    rbc((s?.flow ?? 0) * 0.5, (u) => bloodColor(sv + (sc - sv) * ease((u - 0.25) / 0.3)));
    const nA = Math.round(clamp01(P[0] / 150) * o2.n * 0.62);
    const nJ = Math.round(clamp01((s?.ja ?? 250) / 700) * o2.n * 0.38);
    for (let i = 0; i < o2.n; i++) {
      if (i < nA) { const w = wander(i, f.t, 0.45); o2.set(i, spot[i][0] + w[0], spot[i][1] + w[1], spot[i][2] + w[2], 0.13, w[0] * 3, w[1] * 3, 0); continue; }
      const j = i - nA;
      if (j >= nJ) { o2.hide(i); continue; }
      const u = mod1(f.t * 0.16 + j / nJ);
      const x = -3 + 5.4 * ((j * 0.618) % 1);
      const y0 = -1.7;
      const y1 = -4.6 + 0.09 * x * x;
      const cross = ease(u * 1.25);
      at(clamp01(0.5 + x / 19 + Math.max(0, u - 0.8) * 0.5), v);
      o2.set(i, x + (u > 0.8 ? v.x - x : 0) * ease((u - 0.8) * 5) , y0 + (y1 - y0) * cross, 0.3 + 0.5 * cross, 0.13, u * 6, 0, u * 4);
    }
    const nC = Math.round(co2.n * 0.7);
    for (let i = 0; i < co2.n; i++) {
      if (i >= nC) { co2.hide(i); continue; }
      const u = mod1(f.t * 0.13 + i / nC);
      const x = -4 + 7 * ((i * 0.618 + 0.3) % 1);
      const y0 = -4.6 + 0.09 * x * x;
      co2.set(i, x, y0 + (4.4 + 2 * ((i * 0.37) % 1)) * ease(u), 0.9 - 1.6 * u, 0.12 * Math.min(1, (1 - u) * 5), u * 5, i, 0);
    }
    const br = 1 + 0.02 * Math.sin((s?.breath ?? 0) * TAU);
    k.parts.get('typeICell')!.group.scale.setScalar(br);
  };
};

/** Panorama del recorrido completo: cada estación tiene su propia escala y así se avisa en pantalla. */
const STATIONS: V3[] = [[-13, 8.5, 0], [-13, 3, 0], [-12.6, 1, 0.4], [-11.4, -0.9, 0.8], [-9.6, -2.6, 0.8], [-7, -3, 0.8], [0, 0.4, 1.2], [7.4, -2.8, 0.8], [9.4, -0.6, 0.9], [11.2, 1.4, 0.9], [12.6, 3, 0.9], [4, -6.4, 0.8]];
const oxygenPath: SceneBuilder = (k) => {
  k.view([0, 0.22, 1]);
  k.part('airway', { fixed: true });
  k.mesh('airway', k.own(openTube([[-13, 13.5, 0], [-13, 11, 0], [-13, 7.6, 0], [-13, 5.4, 0]], (t) => 1.35 - 0.45 * t, 0.2, { gap: 1.9, open: [0.3, 0, 1], seg: 20 })), 0xcfe0e4);
  for (let i = 0; i < 6; i++) k.tube('airway', Array.from({ length: 9 }, (_, j): V3 => { const a = 1 + (j / 8) * 4.6; return [-13 + Math.sin(a + 0.3) * (1.42 - i * 0.07), 13 - i * 1.05, Math.cos(a + 0.3) * (1.42 - i * 0.07)]; }), 0.13, 0x9fc6cf, { hit: false, radial: 6 });
  k.part('airway').hit.push(cap([-13, 13, 0], [-13, 6, 0], 1.4, 1));
  k.part('alveolusP', { fixed: true });
  k.blob('alveolusP', { add: [ell([-13, 2.6, 0], 2.7), ell([-15.6, 4.4, -0.6], 1.7), ell([-10.6, 4.6, -0.6], 1.7), cap([-13, 5, 0], [-13, 6, 0], 0.95)], blend: 0.4, cut: [cap([-13, 4, 0], [-13, 8, 0], 0.72)], shape: (d, _x, _y, z) => lip(0.17, Math.abs(d + 0.16) - 0.17, z - 0.55) }, 0xf3b0a8, { cell: 0.14 });
  k.part('barrierP', { fixed: true, hit: [cap([-14.2, 0, 0.7], [-11.8, 0, 0.7], 0.3)], anchor: [-13, 0.1, 0.8] });
  k.tube('barrierP', [[-15, 0.75, 0.6], [-13, -0.08, 0.6], [-11, 0.75, 0.6]], 0.13, 0xffe08a, { hit: false, glow: 0.3 });
  // Circuito: capilar pulmonar → corazón izquierdo → capilar del tejido → corazón derecho → pulmón.
  const art: V3[] = [[-16.4, -1.4, 0.4], [-13, -1.5, 0.5], [-9.4, -2.6, 0.5], [-5, -2.4, 0.5], [-1.6, -0.6, 0.6], [0.9, 0.4, 0.6], [2.4, -1.6, 0.5], [5, -3, 0.5], [9, -2.7, 0.5], [12.6, -3, 0.5]];
  const ven: V3[] = [[12.6, -3, 0.5], [13.4, -5.2, 0.2], [9, -6.6, 0.2], [2, -6.5, 0.2], [-0.6, -4.4, 0.2], [-3, -5.8, 0.2], [-9, -6, 0.2], [-16.2, -5, 0.2], [-17.6, -3, 0.3], [-16.4, -1.4, 0.4]];
  k.part('plasmaO', { fixed: true, anchor: [-9.6, -2.6, 1] });
  k.mesh('plasmaO', k.own(openTube(art, 0.95, 0.13, { gap: 2.5, seg: 110 })), 0xe4605c);
  k.part('plasmaO').hit.push(cap([-10.6, -2.3, 0.5], [-8.6, -2.7, 0.5], 0.95));
  k.part('veinReturn', { fixed: true, hit: [cap([4, -6.55, 0.2], [8, -6.6, 0.2], 0.95)] });
  k.mesh('veinReturn', k.own(openTube(ven, 0.95, 0.13, { gap: 2.5, seg: 110 })), 0x93405a);
  k.part('tissueCapO', { fixed: true, hit: [cap([6.4, -2.95, 0.5], [9, -2.7, 0.5], 0.95)] });
  k.blob('leftHeartO', { add: [cap([0.9, 0.8, 0], [0.4, -3.2, 0], 1.9, 0.7), ell([1.2, 1.7, -0.4], [1.3, 1, 1.1])], blend: 0.6, shape: (d, _x, _y, z) => lip(0.3, Math.abs(d + 0.28) - 0.3, z - 0.35) }, 0xc2413f, { cell: 0.14 });
  k.blob('rightHeartO', { add: [cap([-1.6, -0.2, -0.4], [-0.4, -3.6, -0.4], 1.35, 0.6), ell([-1.7, 1, -0.6], [1.1, 0.9, 1])], blend: 0.5, shape: (d, _x, _y, z) => lip(0.18, Math.abs(d + 0.16) - 0.18, z - 0.1) }, 0x9d4258, { cell: 0.13 });
  k.part('tissueCellO', { fixed: true });
  cell(k, 'tissueCellO', [11.6, 2.6, 0], [3.6, 2.9, 2.6], 0xf0c08a, { nc: [9.8, 3.4, 0.2], nr: 0.9, organelles: false });
  mitochondrion(k, 'mitochondrionO', [12.9, 2.7, 0.9], 0.85, { rot: 0.35 });
  k.part('interstitiumO', { fixed: true, hit: [ell([9.4, -1, 0.9], [1.6, 0.45, 0.6])], anchor: [9.4, -1, 0.9] });
  const fib = k.swarm('interstitiumO', 26, 0xe8dcc0, { r: 0.09 });
  for (let i = 0; i < fib.n; i++) fib.set(i, 6.6 + (i % 13) * 0.5, -1.3 + Math.sin(i * 2) * 0.35, 0.3 + (i % 3) * 0.3, [2.2, 0.5, 0.5], 0, 0, Math.sin(i) * 0.6);
  const A = path(art);
  const V = path(ven);
  const loop = (u: number, v: THREE.Vector3) => (u < 0.5 ? A(u * 2, v) : V((u - 0.5) * 2, v));
  const rbc = redCells(k, 'redCellO', 46, loop, 0.5, 0.3);
  k.part('redCellO').hit.push(ell([-6.4, -2.9, 0.6], [0.8, 0.6, 0.6]));
  const o2 = mol(k, 'oxygenMol', 70, 'o2', COL.o2);
  const co2 = mol(k, 'co2Mol', 60, 'co2', COL.co2);
  const tag = k.swarm('tracer', 1, 0xffffff, { r: 0.42, exact: true, glow: 0.6 });
  k.part('tracer', { fixed: true });
  const inn = path([[-13, 13.6, 0], [-13, 9, 0], [-13, 5, 0], [-13, 2.4, 0.3], [-12.8, 0.2, 0.7], [-12.2, -1.4, 0.8]]);
  const out = path([[8.2, -2.8, 0.7], [9, -1.2, 0.9], [10.6, 0.8, 1], [12.4, 2.2, 1.1]]);
  const outC = path([[12.6, 2.6, 1.1], [11.8, 0.8, 1], [11.2, -1.2, 0.9], [11, -2.8, 0.7]]);
  const innC = path([[-14.4, -1.5, 0.8], [-14, 0.4, 0.7], [-13.6, 3, 0.3], [-13.4, 8, 0.1], [-13.4, 13.6, 0]]);
  const v = new THREE.Vector3();
  const trace = path(STATIONS.slice(0, 11));
  const back = path([[12.6, 2.8, 1.1], [11.2, -2.2, 0.9], [13, -5, 0.8], [6, -6.5, 0.8], [0, -5, 0.8], [-8, -6, 0.8], [-16.6, -4, 0.8], [-14, -1.2, 0.8]]);
  return (f) => {
    const s = f.s as O2State | null;
    const P = s ? o2Pressures(s) : [102, 98, 97, 44, 40, 24];
    const a = hbSaturation(P[2]);
    const b = hbSaturation(P[4]);
    rbc((s?.flow ?? 0) * 0.25, (u) => bloodColor(u < 0.05 ? b + (a - b) * ease(u * 20) : u < 0.42 ? a : u < 0.5 ? a + (b - a) * ease((u - 0.42) * 12) : b));
    const run = (sw: Swarm, p1: (u: number, v?: THREE.Vector3) => THREE.Vector3, p2: (u: number, v?: THREE.Vector3) => THREE.Vector3, share: number, sc: number) => {
      const h = Math.floor(sw.n / 2);
      for (let i = 0; i < sw.n; i++) {
        const first = i < h;
        const j = first ? i : i - h;
        if (j > h * share) { sw.hide(i); continue; }
        const u = mod1(f.t * 0.11 + j / h);
        (first ? p1 : p2)(u, v);
        const w = 0.32 + (first ? 0.35 * Math.sin(u * 3) : 0.2);
        sw.set(i, v.x + Math.sin(i * 2.4) * w, v.y + Math.cos(i * 1.7) * w * 0.6, v.z + Math.sin(i * 3.1) * 0.25, sc * Math.min(1, u * 8, (1 - u) * 8), u * 4, i, 0);
      }
    };
    run(o2, inn, out, clamp01(P[0] / 120), 0.2);
    run(co2, outC, innC, 0.8, 0.18);
    const u = s?.u ?? 0;
    if (u < 11) trace(clamp01((u + 0.2) / 10.4), v);
    else back(u - 11, v);
    tag.set(0, v.x, v.y, v.z + 0.5, 1 + 0.12 * Math.sin(f.t * 5));
    tag.color(0, u < 11 ? COL.o2 : COL.co2);
    const w = Math.sin((s?.flow ?? 0) * 9) * 0.03;
    k.parts.get('leftHeartO')!.group.scale.setScalar(1 + w);
    k.parts.get('rightHeartO')!.group.scale.setScalar(1 + w);
  };
};

/** Tetrámero de hemoglobina con cuatro hemos. */
export function hemoglobinShape(k: Kit, part: string, r: number, o: { into?: THREE.Object3D } = {}): THREE.Vector3[] {
  const p: V3[] = [[-0.62, 0.55, 0.22], [0.62, 0.55, -0.22], [0.62, -0.55, 0.22], [-0.62, -0.55, -0.22]];
  p.forEach((q, i) => {
    k.blob(part, { add: [ell([0, 0, 0], [0.62 * r, 0.56 * r, 0.6 * r]), ell([0.25 * r, 0.22 * r, 0.1 * r], 0.4 * r), ell([-0.26 * r, -0.18 * r, 0.12 * r], 0.4 * r)], blend: 0.2 * r }, i % 2 ? 0xe0705f : 0xb84a58, { cell: r * 0.1, name: 'glob', at: [q[0] * r, q[1] * r, q[2] * r], hit: false, into: o.into });
    k.mesh(part, k.own(new THREE.CylinderGeometry(0.3 * r, 0.3 * r, 0.07 * r, 12)), 0x7d1f2b, { at: [q[0] * r, q[1] * r, q[2] * r + 0.6 * r], rot: [Math.PI / 2 - 0.3, 0, 0.3], into: o.into });
  });
  return p.map((q) => new THREE.Vector3(q[0] * r, q[1] * r, q[2] * r + 0.78 * r));
}

const bloodGas: SceneBuilder = (k) => {
  k.view([0.06, 0.26, 1], 1.05);
  const way: V3[] = [[-13, 0, 0], [-5, 0.15, 0], [5, -0.15, 0], [13, 0, 0]];
  k.part('vesselG', { fixed: true, anchor: [-8.6, 4.5, 0] });
  k.mesh('vesselG', k.own(openTube(way, 5, 0.42, { gap: 2.9, open: [0, 0.22, 1], seg: 40, radial: 34 })), 0xe37a76);
  k.part('vesselG').hit.push(cap([-10, 4.6, -1], [-6, 4.6, -1], 0.4));
  k.part('plasmaG', { fixed: true, hit: [ell([-8.4, -1.6, 1], [1, 1, 0.8])], anchor: [-8.4, -2.4, 1.4] });
  k.part('redCellG', { fixed: true, anchor: [3.4, 3, 0.6] });
  k.blob('redCellG', { add: [ell([0, 0, 0], [5.4, 3.7, 1.9])], cut: [ell([0, 0, 2.3], [2.6, 1.8, 1.1])], cutBlend: 0.9 }, 0xe0554c, { cell: 0.2, ghost: true, op: 0.85 });
  const hb: THREE.Vector3[] = [];
  const spots: V3[] = [[-3, 0.7, 0.4], [-0.9, -1.4, 0.5], [1.2, 1.4, 0.4], [3.1, -0.5, 0.5]];
  spots.forEach((p) => {
    const g = new THREE.Group();
    g.position.set(...p);
    k.part('hemoglobinG').group.add(g);
    hemoglobinShape(k, 'hemoglobinG', 0.78, { into: g }).forEach((q) => hb.push(q.add(g.position)));
    k.part('hemoglobinG').hit.push(ell(p, 0.95));
  });
  k.blob('carbonicAnhydrase', { add: [ell([-0.9, 1.6, 0.9], [0.7, 0.62, 0.55]), ell([-0.5, 1.95, 1], 0.4)], cut: [ell([-0.95, 2.1, 1.2], 0.3)], blend: 0.2 }, 0x7fc86d, { cell: 0.08 });
  k.tubes('chlorideExchanger', [[-0.24], [0.24]].map(([d]) => ({ pts: [[4.2 + d, 1.95 + d * -0.6, 0.6], [4.75 + d, 2.75 + d * -0.6, 0.6]] as V3[], r: 0.24 })), 0xb58cff);
  const o2 = mol(k, 'oxygenMol', 26, 'o2', COL.o2, { exact: true });
  const co2 = mol(k, 'co2Mol', 20, 'co2', COL.co2, { exact: true });
  const bic = mol(k, 'bicarbonateMol', 26, 'tetra', 0x8fd4ff, { exact: true });
  const other = redCells(k, 'redCellG', 9, path([[-14, -2.6, -2.4], [-5, 2.7, -2.8], [4, -2.8, -2.6], [14, 2.2, -2.6]]), 1.5, 0.4);
  const pl = k.swarm('plasmaG', 60, 0xf5dfa8, { r: 0.09 });
  const rnd = decor(2);
  const spot = Array.from({ length: 60 }, (): V3 => { const a = rnd() * TAU; const r = 4.4 * Math.sqrt(rnd()); return [-12 + rnd() * 24, Math.sin(a) * r, -Math.abs(Math.cos(a) * r) * 0.9 + 0.6]; });
  return (f) => {
    const s = f.s as O2State | null;
    const P = s ? o2Pressures(s) : [102, 98, 97, 44, 40, 24];
    const a = hbSaturation(P[2]);
    const b = hbSaturation(P[4]);
    const u = s?.u ?? 5.8;
    const st = Math.floor(u);
    const x = u - st;
    // 16 sitios de hemo visibles: los ocupados siguen la saturación de la sangre en ese tramo del recorrido.
    const sat = st < 5 ? b + (a - b) * 0.3 * (st === 4 ? x : 0) : st === 5 ? b + (a - b) * (0.3 + 0.7 * ease(x)) : st === 6 ? a : st < 8 ? a + (b - a) * ease(x) : b;
    const n = Math.round(sat * 16);
    const load = st === 4 || st === 5;
    const drop = st >= 7 && st < 11;
    const order = (i: number) => (i * 5) % 16;
    for (let i = 0; i < 16; i++) { const p = hb[i]; if (order(i) < n) o2.set(i, p.x, p.y, p.z, 0.2, 0, 0, i); else o2.hide(i); }
    for (let i = 16; i < 26; i++) {
      const q = mod1(f.t * 0.22 + (i - 16) / 10);
      const p = hb[(i * 7) % 16];
      const far: V3 = [p.x * 1.35 + (i % 2 ? 1.5 : -1.5), 5.4, 1.6];
      if (!load && !drop) { if (i < 18) { const w = wander(i, f.t, 0.6); o2.set(i, -8 + w[0] + (i - 16) * 16, 1.6 + w[1], 1, 0.17); } else o2.hide(i); continue; }
      const m = load ? lin(far, [p.x, p.y, p.z], ease(q)) : lin([p.x, p.y, p.z], far, ease(q));
      o2.set(i, m[0], m[1], m[2] + 0.5 * Math.sin(q * 3.1), 0.2 * Math.min(1, q * 6, (1 - q) * 6), q * 5, 0, 0);
    }
    // El CO2 entra en el tejido, la anhidrasa carbónica lo hidrata y el bicarbonato sale a cambio de Cl−; en el pulmón ocurre al revés.
    const ca: V3 = [-0.95, 2.05, 1.5];
    const ex: V3 = [4.5, 2.4, 0.9];
    const lungSide = load;
    for (let i = 0; i < 10; i++) {
      const q = mod1(f.t * 0.16 + i / 10);
      if (!load && !drop && st !== 11) { co2.hide(i); continue; }
      const m = lungSide ? lin(ca, [-4 + i * 0.3, 5.6, 1.4], ease(q)) : lin([-4 + i * 0.3, 5.6, 1.4], ca, ease(q));
      co2.set(i, m[0], m[1], m[2], 0.17 * Math.min(1, q * 6, (1 - q) * 6), q * 4, i, 0);
    }
    const hc = drop || st === 11 ? 0.9 : 0.55;
    for (let i = 10; i < 20; i++) { const w = wander(i, f.t, 0.8); if ((i - 10) / 10 < hc * 0.5) co2.set(i, -10 + (i - 10) * 2.4 + w[0], -3.4 + w[1] * 0.5, 0.8, 0.15, 0, i, 0); else co2.hide(i); }
    for (let i = 0; i < 26; i++) {
      if (i < 8) {
        const q = mod1(f.t * 0.16 + i / 8);
        if (!load && !drop && st !== 11) { bic.hide(i); continue; }
        const m = lungSide ? (q < 0.5 ? lin([8.4, 4, 1], ex, ease(q * 2)) : lin(ex, ca, ease(q * 2 - 1))) : q < 0.5 ? lin(ca, ex, ease(q * 2)) : lin(ex, [8.4, 4, 1], ease(q * 2 - 1));
        bic.set(i, m[0], m[1], m[2] + 0.2, 0.2 * Math.min(1, q * 6, (1 - q) * 6), q * 3, q * 2, 0);
      } else { const w = wander(i, f.t, 0.6); if ((i - 8) / 18 < hc) bic.set(i, -11.5 + (i - 8) * 1.3 + w[0], (i % 2 ? -3.9 : 3.9) * 0.9 + w[1] * 0.4, 0.4 + w[2] * 0.4, 0.18, w[0], w[1], 0); else bic.hide(i); }
    }
    other((s?.flow ?? 0) * 0.3, () => bloodColor(sat));
    const shift = mod1((s?.flow ?? 0) * 0.1) * 24;
    for (let i = 0; i < pl.n; i++) { const q = spot[i]; const px = -12 + mod1((q[0] + 12 + shift) / 24) * 24; pl.set(i, px, q[1], q[2], 1); }
    k.parts.get('redCellG')!.materials[0].color.setHex(mix(0x9c3a4c, 0xe0554c, (sat - 0.55) / 0.42));
  };
};

const tissueCapillary: SceneBuilder = (k) => {
  k.view([0.05, 0.3, 1], 1.05);
  const way: V3[] = [[-12, -3.4, 0], [-5, -3, 0], [2, -3.3, 0], [12, -3, 0]];
  k.part('capillaryWallT', { fixed: true });
  k.mesh('capillaryWallT', k.own(openTube(way, 1.75, 0.2, { gap: 2.7, seg: 60, radial: 26 })), 0xe57a78);
  for (let i = 0; i < 5; i++) k.ball('capillaryWallT', [-9 + i * 4.6, -4.9 + 0.12 * Math.sin(i), -0.1], [0.75, 0.26, 0.5], COL.nucleus, { hit: false });
  k.part('capillaryWallT').hit.push(cap([-10, -4.9, 0], [10, -4.7, 0], 0.4));
  k.part('interstitiumT', { fixed: true, hit: [cap([-8, -0.7, 0.2], [-2, -0.7, 0.2], 0.4)] });
  k.tubes('interstitiumT', Array.from({ length: 9 }, (_, i) => ({ pts: Array.from({ length: 6 }, (_, j): V3 => [-11 + i * 0.5 + j * 4, -0.85 + 0.3 * Math.sin(i * 1.7 + j * 1.3), -1.6 + i * 0.36]), r: 0.06 })), 0xf1e4c6, { hit: false, radial: 5 });
  k.part('tissueCellT', { fixed: true, anchor: [6.4, 5.2, 0] });
  k.blob('tissueCellT', { add: [ell([-1, 3.6, -0.4], [9, 3.4, 3]), ell([6.5, 3.4, -0.4], [4.5, 3, 2.8])], blend: 1 }, 0xf2c791, { ghost: true, op: 0.72, cell: 0.3 });
  k.ball('tissueNucleusT', [-5, 4, 0], 1.35, COL.nucleus);
  k.ball('tissueNucleusT', [-4.6, 4.3, 1], 0.42, COL.nucleolus, { hit: false });
  mitochondrion(k, 'mitochondriaT', [0.4, 3.6, 0.6], 1.15, { rot: 0.2 });
  mitochondrion(k, 'mitochondriaT', [5.6, 4.6, 0.2], 0.85, { rot: -0.4 });
  mitochondrion(k, 'mitochondriaT', [6, 2.2, 0.8], 0.8, { rot: 0.15 });
  const at = path(way);
  const rbc = redCells(k, 'redCellsT', 13, at, 1.05, 0.42);
  k.part('redCellsT').hit.push(ell([-1, -3.2, 0.4], [1.2, 0.9, 0.8]));
  const o2 = mol(k, 'oxygenMol', 60, 'o2', COL.o2);
  const co2 = mol(k, 'co2Mol', 46, 'co2', COL.co2);
  const mito: V3[] = [[0.4, 3.6, 1], [5.6, 4.6, 0.6], [6, 2.2, 1.2]];
  return (f) => {
    const s = f.s as O2State | null;
    const P = s ? o2Pressures(s) : [102, 98, 97, 44, 40, 24];
    const a = hbSaturation(P[2]);
    const b = hbSaturation(P[4]);
    rbc((s?.flow ?? 0) * 0.35, (u) => bloodColor(a + (b - a) * ease((u - 0.15) / 0.65)));
    const n = Math.max(4, Math.round(o2.n * clamp01((s?.use ?? 250) / 420)));
    for (let i = 0; i < o2.n; i++) {
      if (i >= n) { o2.hide(i); continue; }
      const u = mod1(f.t * 0.12 + i / n);
      const x0 = -9 + 16 * ((i * 0.618) % 1);
      const m = mito[i % 3];
      const p = u < 0.45 ? lin([x0, -3, 0.8], [x0 + 0.4, 0.3, 0.9], u / 0.45) : lin([x0 + 0.4, 0.3, 0.9], m, ease((u - 0.45) / 0.55));
      o2.set(i, p[0] + 0.15 * Math.sin(i + f.t), p[1], p[2], 0.2 * Math.min(1, u * 8, (1 - u) * 8), u * 5, i, 0);
    }
    const nc = Math.round(co2.n * clamp01((s?.use ?? 250) / 420));
    for (let i = 0; i < co2.n; i++) {
      if (i >= nc) { co2.hide(i); continue; }
      const u = mod1(f.t * 0.12 + i / nc);
      const m = mito[(i + 1) % 3];
      const p = lin([m[0] + 0.6, m[1] - 0.4, m[2]], [m[0] + 3 - 9 * ((i * 0.37) % 1), -3.2, 0.8], ease(u));
      co2.set(i, p[0], p[1], p[2] + 0.3, 0.17 * Math.min(1, u * 8, (1 - u) * 8), 0, i, u * 4);
    }
  };
};

const hemoglobin: SceneBuilder = (k) => {
  k.view([0.3, 0.3, 1]);
  const spots = [...'0123'].map(() => new THREE.Vector3());
  const p: V3[] = [[-1.25, 1.1, 0.45], [1.25, 1.1, -0.45], [1.25, -1.1, 0.45], [-1.25, -1.1, -0.45]];
  p.forEach((q, i) => {
    const id = i % 2 ? 'betaGlobin' : 'alphaGlobin';
    // Cada globina: ocho hélices alfa cortas alrededor del bolsillo del hemo.
    const list = Array.from({ length: 8 }, (_, j) => {
      const a = (j / 8) * TAU + i;
      const c: V3 = [q[0] + Math.cos(a) * 0.62, q[1] + Math.sin(a) * 0.55, q[2] + Math.sin(a * 2 + i) * 0.45 - 0.15];
      const d = new THREE.Vector3(Math.cos(a * 1.7 + 1), Math.sin(a * 2.1), Math.cos(a * 0.9)).normalize();
      return { pts: Array.from({ length: 15 }, (_, m): V3 => { const t = (m / 14 - 0.5) * 1.15; const w = m * 1.75; const nx = new THREE.Vector3(0, 0, 1).cross(d).normalize(); const ny = d.clone().cross(nx); return [c[0] + d.x * t + (nx.x * Math.cos(w) + ny.x * Math.sin(w)) * 0.17, c[1] + d.y * t + (nx.y * Math.cos(w) + ny.y * Math.sin(w)) * 0.17, c[2] + d.z * t + (nx.z * Math.cos(w) + ny.z * Math.sin(w)) * 0.17]; }), r: 0.075 };
    });
    k.tubes(id, list, i % 2 ? 0xf09a6a : 0xc94f63, { hit: false, radial: 6 });
    k.ball(id, q, [1.12, 1.02, 0.95], i % 2 ? 0xf09a6a : 0xc94f63, { ghost: true, op: 0.6 });
    k.mesh('heme', k.own(new THREE.CylinderGeometry(0.42, 0.42, 0.07, 14)), 0x8a1f33, { at: [q[0], q[1], q[2] + 0.72], rot: [Math.PI / 2 - 0.35, 0, 0.2] });
    k.ball('heme', [q[0], q[1], q[2] + 0.75], 0.13, 0xffb35c, { hit: false });
    k.part('heme').hit.push(ell([q[0], q[1], q[2] + 0.74], 0.4));
    spots[i].set(q[0], q[1] + 0.05, q[2] + 1.02);
  });
  const o2 = mol(k, 'oxygenMol', 4, 'o2', COL.o2, { exact: true });
  return (f) => {
    const n = 2 + 2 * Math.sin(f.t * 0.7);
    spots.forEach((q, i) => { const u = f.s ? clamp01(n - i) : 1; o2.set(i, q.x + (1 - u) * 1.4, q.y + (1 - u) * 1.2, q.z + (1 - u) * 1.5, 0.24, 0, 0, 0.7); });
  };
};

export const SCENES: Record<string, SceneBuilder> = { lungs, alveolus, oxygenPath, bloodGas, tissueCapillary, hemoglobin };
export { bilayer, both };
export const MODELS: Record<string, readonly ModelPack[]> = { lungs: ['viscera', 'bones'] };
