/** Urinario: riñón, nefrona, glomérulo, célula tubular, secreción, concentración y micción. */
import type { ModelPack } from '../../models';
import { realNode } from '../organs';
import * as THREE from 'three';
import { nephronBalance, type BladderState, type NephronState } from '../../../../simulation/atlas-models/tissue';
import type { SceneBuilder } from '..';
import { chamber, clamp01, COL, lin, mitochondrion, mix, mod1, mol, openTube, path, rbcGeometry, redCells, wander } from '../bio';
import { cachedGeometry, cap, dot, ell, bx, type Kit, type V3 } from '../kit';
import { pump } from './neuro';

const TAU = Math.PI * 2;
const URINE = 0xf2d24a;
const TUB = { prox: 0xf0b070, desc: 0x8fd0d8, asc: 0xe58a72, dist: 0xb48cf0, coll: 0xf2d27a };

/** Hélice irregular (ovillo) alrededor de un centro. */
const coil = (c: V3, r: number, turns: number, n: number, sq = 1): V3[] => Array.from({ length: n + 1 }, (_, i): V3 => { const u = i / n; const a = u * turns * TAU; const b = Math.PI * u; return [c[0] + Math.cos(a) * r * (0.35 + 0.65 * Math.sin(b)), c[1] + r * sq * Math.cos(b), c[2] + Math.sin(a) * r * 0.8 * (0.35 + 0.65 * Math.sin(b))]; });
const wiggle = (a: V3, b: V3, n: number, amp: number, z: number): V3[] => Array.from({ length: n * 4 + 1 }, (_, i): V3 => { const u = i / (n * 4); const p = lin(a, b, u); const d = Math.min(1, 6 * u, 6 * (1 - u)); return [p[0] + amp * d * Math.sin(u * n * TAU), p[1] + amp * 0.75 * d * Math.cos(u * n * TAU * 0.5 + 1), z * d * Math.cos(u * n * TAU)]; });

/** Recorrido de la nefrona compartido entre la vista de conjunto y la de concentración. */
const PROX = wiggle([-6.6, 6.2, 0], [-2.2, 3, 0], 3, 1.15, 1.1);
const LOOP: V3[] = [[-2.2, 3, 0], [-2, 1, 0], [-2, -4, 0], [-1.9, -8.4, 0], [-1.1, -9.8, 0], [-0.2, -8.4, 0], [-0.1, -4, 0], [0, 1, 0], [-0.4, 3.4, 0]];
const DIST = wiggle([-0.4, 3.4, 0], [4.6, 6, 0], 2.5, 1, 1);
const COLL: V3[] = [[4.6, 6, 0], [6.2, 5.4, 0], [6.6, 3, 0], [6.6, -3, 0], [6.6, -10.6, 0]];

const nephron: SceneBuilder = (k) => {
  k.view([0.12, 0.12, 1], 1.02);
  // Fondo: corteza y médula para situar cada segmento.
  k.blob('renalCortex', { add: [bx([0, 5.4, -3], [10.6, 5, 0.5])], relief: (x) => 0.12 * Math.sin(x * 1.3) }, 0x9c5244, { cell: 0.4 });
  k.blob('renalMedulla', { add: [bx([0, -5.6, -3], [10.6, 5.8, 0.5])], relief: (x) => 0.12 * Math.sin(x * 3) }, 0x7a3a44, { cell: 0.4 });
  const G: V3 = [-8, 7, 0];
  const tuft = coil(G, 1.15, 5, 70);
  k.tube('glomerulus', tuft, 0.27, COL.artery, { seg: 150, radial: 9 });
  chamber(k, 'bowmanCapsule', [ell(G, [2.15, 2.05, 2]), cap([-6.4, 6.4, 0], [-6, 6, 0], 0.6)], 0.24, 0xf3cf9a, { z: 0.35, blend: 0.5, cell: 0.12 });
  k.tube('afferentArteriole', [[-12.6, 10.4, 0.2], [-10.4, 9.8, 0.3], [-8.4, 8.4, 0.2]], 0.52, COL.artery);
  k.tube('efferentArteriole', [[-8.6, 6, 0.3], [-10.2, 5, 0.4], [-11.4, 3.4, 0.4], [-11, 0.4, 0.3], [-9.6, -2.6, 0.3]], 0.36, 0xb8433f);
  const seg = (id: string, pts: V3[], r: number, w: number, c: number, s: number) => { k.mesh(id, k.own(openTube(pts, r, w, { gap: 2.4, seg: s, radial: 14 })), c); k.part(id).hit.push(...pts.slice(0, -1).filter((_, i) => i % 2 === 0 || pts.length < 9).map((p, i, a) => cap(p, a[i + 1] ?? pts[pts.length - 1], r))); };
  seg('proximalTubule', PROX, 0.68, 0.2, TUB.prox, 110);
  seg('descendingLimb', LOOP.slice(0, 5), 0.42, 0.11, TUB.desc, 50);
  seg('ascendingLimb', LOOP.slice(4), 0.5, 0.17, TUB.asc, 50);
  seg('distalTubule', DIST, 0.6, 0.17, TUB.dist, 90);
  seg('collectingDuct', COLL, 0.82, 0.22, TUB.coll, 60);
  // Vasos rectos y capilares peritubulares.
  k.tubes('peritubular', [{ pts: [[-9.6, -2.6, 0.3], [-5, -3, 1.3], [-3.2, -6, 1.2], [-1.6, -10.9, 1], [1.4, -9, 1.1], [1.8, -3, 1.2], [3, 1.4, 1.2], [9.6, 2.6, 0.6]], r: 0.24 }, { pts: [[-9.6, -2.6, 0.3], [-6.6, 1.6, 1.5], [-4.6, 7.4, 1.7], [-1, 5.8, 1.7], [2.6, 7.6, 1.7], [9.6, 2.6, 0.6]], r: 0.22 }], 0xa83c44);
  const F = mol(k, 'filtrateWater', 150, 'ion', COL.water, { exact: true });
  const N = mol(k, 'sodiumIon', 70, 'ion', COL.na, { exact: true });
  const g = mol(k, 'glucoseP', 40, 'hex', COL.glucose, { exact: true });
  const U = mol(k, 'ureaP', 30, 'pent', COL.urea, { exact: true });
  k.part('filtrateWater').hit.push(ell([-6.4, 7.6, 0.8], 0.4));
  const all = path([[-7, 8.4, 0.6], [-6.4, 6.4, 0.4], ...PROX.slice(1).map((p): V3 => [p[0], p[1], p[2] + 0.15]), ...LOOP.slice(1), ...DIST.slice(1), ...COLL.slice(1)]);
  // Posición a lo largo del recorrido de los límites de segmento.
  const E = [0.03, 0.3, 0.5, 0.64, 0.8, 1];
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  return (f) => {
    const s = f.s as NephronState | null;
    const fl = s?.fl ?? f.t * 0.05;
    const b = nephronBalance(s?.p ?? {}, s?.adh ?? 0.6);
    const G0 = b.gfr || 1;
    const Wf = [1, 1 - b.water.prox / G0, 1 - (b.water.prox + b.water.loop) / G0, 1 - (b.water.prox + b.water.loop) / G0, 1 - (b.water.prox + b.water.loop + b.water.dist) / G0, b.urine / G0];
    const lin1 = (c: number[]) => (u: number) => { for (let i = 1; i < 6; i++) if (u <= E[i]) return c[i - 1] + (c[i] - c[i - 1]) * clamp01((u - E[i - 1]) / (E[i] - E[i - 1])); return c[5]; };
    const keep = { w: lin1(Wf), na: lin1([1, 0.35, 0.35, 0.1, 0.05, b.na.f ? b.na.e / b.na.f : 0]), g: lin1([1, b.glu.f ? b.glu.e / b.glu.f : 0, b.glu.f ? b.glu.e / b.glu.f : 0, b.glu.f ? b.glu.e / b.glu.f : 0, b.glu.f ? b.glu.e / b.glu.f : 0, b.glu.f ? b.glu.e / b.glu.f : 0]), u: lin1([1, 0.75, 0.75, 0.75, 0.72, b.urea.f ? b.urea.e / b.urea.f : 0.5]) };
    const run = (sw: typeof F, kp: (u: number) => number, sz: number, off: number) => {
      for (let i = 0; i < sw.n; i++) {
        if (b.gfr <= 0) { sw.hide(i); continue; }
        const u = mod1(fl * 0.55 + i * 0.618 + off);
        const r = (i * 0.7549 + off) % 1;
        const a = i * 2.4;
        all(u, v);
        if (r < kp(u)) { sw.set(i, v.x + Math.cos(a) * 0.24, v.y + Math.sin(a) * 0.24, v.z + 0.35, sz, u * 9, i, 0); continue; }
        // Reabsorbido: sale del túbulo hacia el capilar durante un tramo corto.
        let u0 = u;
        for (let q = 0; q < 8 && r >= kp(u0); q++) u0 -= 0.01;
        if (r < kp(u0)) { const m = (u - u0) / 0.08; all(u0, w); sw.set(i, w.x + Math.cos(a) * (0.3 + 1.5 * m), w.y + Math.sin(a) * (0.3 + 1.5 * m), w.z + 0.5 + m, sz * (1 - 0.5 * m), u * 9, i, 0); } else sw.hide(i);
      }
    };
    run(F, keep.w, 0.13, 0); run(N, keep.na, 0.12, 0.21); run(g, keep.g, 0.2, 0.43); run(U, keep.u, 0.18, 0.67);
  };
};

const glomerulus: SceneBuilder = (k) => {
  k.view([0.08, 0.16, 1], 1.03);
  // Ampliación: capilar fenestrado, membrana basal, pedicelos y espacio de Bowman.
  const X = 11;
  chamber(k, 'bowmanCapsule', [bx([0, -7.4, -1.2], [X, 1.6, 2.6])], 0.5, 0xf3cf9a, { z: -5, blend: 0, cell: 0.3 });
  k.blob('bowmanCapsule', { add: [bx([0, -8.6, -0.4], [X, 0.42, 2.6])] }, 0xf3cf9a, { cell: 0.24, name: 'floor' });
  const flat = k.swarm('bowmanCapsule', 7, COL.nucleus, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 7; i++) flat.set(i, -9 + i * 3, -8.3, 1.9, [0.6, 0.24, 0.3]);
  // Pared del capilar: endotelio con fenestras, membrana basal continua, pies de podocitos.
  const holes: V3[] = [];
  for (let i = 0; i < 13; i++) for (let j = 0; j < 3; j++) holes.push([-10.2 + i * 1.7, 0.6, 0.9 - j * 1.4]);
  k.blob('fenestratedCapillary', { add: [bx([0, 0.6, -0.8], [X, 0.32, 2.2])], cut: holes.map((h) => cap([h[0], -1, h[2]], [h[0], 2, h[2]], 0.36)) }, 0xe0605a, { cell: 0.17 });
  k.ball('fenestratedCapillary', [5.8, 1.35, 0.4], [1.5, 0.6, 0.9], 0xe0605a, { hit: false }); k.ball('fenestratedCapillary', [5.8, 1.5, 0.8], [0.8, 0.42, 0.6], COL.nucleus, { hit: false });
  k.blob('basalLamina', { add: [bx([0, -0.55, -0.8], [X, 0.26, 2.2])] }, 0x8fd0c8, { cell: 0.2, op: 0.72 });
  // Cuerpos de podocitos con prolongaciones y pedicelos interdigitados (dos tonos).
  const pod: V3[] = [[-5.6, -4.4, 0.4], [5.6, -4.6, 0.2]];
  pod.forEach((p, q) => {
    const arms = Array.from({ length: 5 }, (_, i) => cap(p, [p[0] - 5 + i * 2.5 + (q ? -0.3 : 0.3), -1.9, 0.4 - (i % 2) * 0.8], 0.55, 0.34));
    k.blob('podocytes', { add: [ell(p, [1.9, 1.25, 1.2]), ...arms], blend: 0.6 }, q ? 0x7fb4e6 : 0x9ac8f0, { cell: 0.2, name: `p${q}` });
    k.ball('podocytes', [p[0], p[1], p[2] + 0.75], [0.9, 0.6, 0.62], COL.nucleus, { hit: false });
  });
  const ft = k.swarm('footProcesses', 27 * 2, 0xffffff, { geo: cachedGeometry('foot', () => { const g = new THREE.CapsuleGeometry(0.3, 0.75, 4, 9); return g; }), exact: true });
  for (let i = 0; i < 27; i++) for (const j of [0, 1]) { ft.set(i * 2 + j, -10.4 + i * 0.8, -1.25, 0.9 - j * 1.8, 0.95); ft.color(i * 2 + j, i % 2 ? 0x7fb4e6 : 0x9ac8f0); }
  k.part('footProcesses').hit.push({ k: 'box', c: [0, -1.3, 0.6], h: [X, 0.5, 0.6] });
  const slit = k.swarm('slitDiaphragm', 26, 0x5a4a7a, { geo: cachedGeometry('slit', () => new THREE.BoxGeometry(0.22, 0.08, 2.4)), exact: true });
  for (let i = 0; i < 26; i++) slit.set(i, -10 + i * 0.8, -1.12, 0.1, 1);
  k.part('slitDiaphragm').hit.push(ell([-0.4, -1.1, 1.2], [0.3, 0.2, 0.3]));
  // Techo del capilar y sangre: los eritrocitos y las proteínas grandes no cruzan.
  k.blob('capillaryRoof', { add: [bx([0, 6.2, -0.8], [X, 0.32, 2.2])] }, 0xe0605a, { cell: 0.24 });
  const rc = k.swarm('redCellsG', 9, COL.rbc, { geo: rbcGeometry(k.q), exact: true });
  k.part('redCellsG').hit.push(ell([-2, 4, 0], [1.3, 1.1, 1]));
  const alb = mol(k, 'albuminP', 26, 'dimer', COL.plasma, { exact: true });
  k.part('albuminP').hit.push(ell([4, 3.6, 0.8], [0.7, 0.5, 0.4]));
  const W = mol(k, 'filtrateWater', 130, 'ion', COL.water, { exact: true });
  const N = mol(k, 'sodiumIon', 40, 'ion', COL.na, { exact: true });
  const g = mol(k, 'glucoseP', 34, 'hex', COL.glucose, { exact: true });
  const U = mol(k, 'ureaP', 26, 'pent', COL.urea, { exact: true });
  for (const [id, x] of [['filtrateWater', -8], ['sodiumIon', -3], ['glucoseP', 1], ['ureaP', 8.4]] as const) k.part(id).hit.push(ell([x, -6.4, 1], 0.4));
  return (f) => {
    const s = f.s as NephronState | null;
    const b = nephronBalance(s?.p ?? {}, s?.adh ?? 0.6);
    const rate = clamp01(b.gfr / 200);
    const fl = s?.fl ?? 0;
    for (let i = 0; i < 9; i++) { const u = mod1(f.t * 0.05 + i / 9); const a = i * 1.9 + f.t * 0.2; rc.set(i, -11.4 + u * 22.8, 3.8 + 0.9 * Math.sin(i * 2.3), -0.4 + 0.6 * Math.cos(i * 1.7), 1.2, 1.2 + 0.4 * Math.sin(a), a * 0.4, i); }
    for (let i = 0; i < 26; i++) { const u = mod1(f.t * 0.06 + i * 0.618); alb.set(i, -10.8 + u * 21.6, 1.7 + 3.6 * ((i * 0.7549) % 1), 0.9 + 0.3 * Math.sin(i), 0.34, u * 8, i, 0); }
    const run = (sw: typeof W, sz: number, off: number, dens: number) => {
      for (let i = 0; i < sw.n; i++) {
        const r = (i * 0.7549 + off) % 1;
        const u = mod1(fl * 1.2 + i * 0.618 + off);
        if (r > dens) { sw.hide(i); continue; }
        const hole = holes[(i * 7) % 13 * 3 + (i % 2)];
        const x0 = hole[0] - 5 + 1.5 * Math.sin(i);
        const y0 = 2 + 3.4 * ((i * 0.37) % 1);
        if (i % 5 > 5 * rate + 1.2) { const uu = mod1(f.t * 0.06 + i * 0.618); sw.set(i, -10.8 + 21.6 * uu, y0, 1.1, sz, uu * 8, i, 0); continue; }
        const P: V3[] = [[x0, y0, 1.1], [hole[0], 1.4, hole[2] + 0.1], [hole[0], -0.6, hole[2] + 0.2], [hole[0] + 0.1, -2, 1.4], [hole[0] + 0.6, -5.4 - ((i * 0.37) % 1) * 2, 1.4], [hole[0] + 4, -6.6 - ((i * 0.37) % 1), 1.4]];
        const q = u * 5; const j = Math.min(4, Math.floor(q)); const p = lin(P[j], P[j + 1], q - j);
        if (p[0] > 11 || p[0] < -11) sw.hide(i); else sw.set(i, p[0], p[1], p[2], sz, u * 8, i, 0);
      }
    };
    run(W, 0.16, 0, 1); run(N, 0.16, 0.2, 0.9); run(g, 0.27, 0.4, clamp01(Number(s?.p.plasmaGlucose ?? 90) / 260)); run(U, 0.24, 0.7, 0.8);
  };
};

/** Célula del túbulo proximal entre la luz (izquierda) y el capilar (derecha). */
function tubular(k: Kit) {
  k.view([0.04, 0.12, 1], 1.02);
  for (const y of [-1, 1]) k.blob('neighborCells', { add: [bx([0, y * 7.6, -1.4], [5.2, 2.4, 1.6])], shape: (d) => d + 0.25 }, 0xe8a878, { cell: 0.3, name: `n${y}` });
  chamber(k, 'tubuleCellP', [bx([0, 0, -1], [5.2, 4.9, 2.2])], 0.42, 0xf3bd8c, { z: 0.1, blend: 0, cell: 0.2 });
  const mv = k.swarm('brushBorder', 26, 0xf7d2a8, { geo: cachedGeometry('mvh', () => { const g = new THREE.CapsuleGeometry(1, 5, 5, 11); g.rotateZ(Math.PI / 2); return g; }), exact: true });
  for (let i = 0; i < 26; i++) mv.set(i, -6.1, -4.6 + (i % 13) * 0.77, i < 13 ? -0.3 : -1.8, [0.26, 0.24, 0.24]);
  k.part('brushBorder').hit.push({ k: 'box', c: [-6.2, 0, -0.6], h: [0.9, 4.8, 1] });
  k.ball('tubuleNucleus', [-1.4, 2.9, -0.2], [1.25, 1.1, 0.9], COL.nucleus);
  mitochondrion(k, 'mitoE', [2.7, 3.2, 0], 0.62, { rot: 0.1 }); mitochondrion(k, 'mitoE', [2.7, -3.5, 0], 0.62, { rot: -0.1 });
  // Transportadores orientados en horizontal.
  const side = (id: string, x: number, y: number, c: number) => { const h = new THREE.Group(); const g0 = k.part(id).group; const n0 = g0.children.length; const p = pump(k, id, [0, 0, 0], c, 0.55); k.part(id).hit.pop(); while (g0.children.length > n0) h.add(g0.children[n0]); h.position.set(x, y, 0.6); h.rotation.z = Math.PI / 2; g0.add(h); k.part(id).hit.push(ell([x, y, 0.6], [1, 0.8, 0.6])); return p; };
  const cp: V3[] = [[9.2, 9.6, 0], [8.9, 3, 0.1], [9.2, -3, 0], [9, -9.6, 0]];
  k.mesh('peritubular', k.own(openTube(cp, 1.7, 0.22, { gap: 2.5, seg: 60 })), COL.artery);
  k.part('peritubular').hit.push(cap(cp[0], cp[1], 1.5), cap(cp[1], cp[2], 1.5), cap(cp[2], cp[3], 1.5));
  const rc = redCells(k, 'redCellsC', 16, path([...cp].reverse()), 0.6, 0.55);
  return { side, rc };
}
const poly = (P: V3[], u: number): V3 => { const q = clamp01(u) * (P.length - 1); const j = Math.min(P.length - 2, Math.floor(q)); return lin(P[j], P[j + 1], q - j); };

const tubuleCell: SceneBuilder = (k) => {
  const { side, rc } = tubular(k);
  const s1 = side('sglt2', -5.1, 1, 0x4fb0d8);
  const nh = side('nhe3', -5.1, -2.4, 0xd87ac0);
  const pm = side('basalPump', 5.1, 0.2, 0xf0a83c);
  const g2 = side('glut2', 5.1, 2.1, 0x5fa85a);
  const aq = side('aquaporinC', -5.1, 3.8, 0x5fb8e8);
  const aq2 = side('aquaporinC', 5.1, -2.1, 0x5fb8e8);
  const W = mol(k, 'filtrateWater', 70, 'ion', COL.water, { exact: true });
  const N = mol(k, 'sodiumIon', 60, 'ion', COL.na, { exact: true });
  const K = mol(k, 'potassiumIon', 14, 'oct', COL.k, { exact: true });
  const g = mol(k, 'glucoseP', 50, 'hex', COL.glucose, { exact: true });
  const h = mol(k, 'protonE', 14, 'tetra', COL.h, { exact: true });
  const at = mol(k, 'atpP', 4, 'atp', COL.atp, { exact: true });
  for (const [id, y] of [['filtrateWater', 6], ['sodiumIon', 3.4], ['glucoseP', -5]] as const) k.part(id).hit.push(ell([-9.4, y, 1], 0.4));
  return (f) => {
    const s = f.s as NephronState | null;
    const b = nephronBalance(s?.p ?? {}, s?.adh ?? 0.6);
    const fl = s?.fl ?? 0;
    rc(f.t * 0.05, () => COL.rbc);
    const on = b.gfr > 0;
    const c = (x: number) => 0.5 + 0.5 * Math.sin(fl * 40 + x);
    s1(c(0)); nh(c(1)); pm(c(2)); g2(c(3)); aq(0.5); aq2(0.5);
    const lum = (sw: typeof W, i: number, sz: number, e: number) => { const u = mod1(fl * 0.6 + i * 0.618); if ((i * 0.37) % 1 > e) { sw.hide(i); return; } sw.set(i, -10.6 + 2.8 * ((i * 0.7549) % 1), 9.6 - 19.2 * u, 0.9, sz, u * 9, i, 0); };
    const cross = (sw: typeof W, i: number, n: number, sz: number, y0: number, y1: number, m: number) => { if (!on) { sw.hide(i); return; } const u = mod1(fl * 1.1 * m + i / n); const p = poly([[-9.6, y0 + 1.6 * Math.sin(i), 1], [-7, y0, 1.2], [-4, y0, 1.3], [0, (y0 + y1) / 2 + 0.6 * Math.sin(i * 2), 1], [4, y1, 1.3], [6.4, y1, 1.2], [8.6, y1 - 2, 1]], u); sw.set(i, p[0], p[1], p[2], sz, u * 9, i, 0); };
    for (let i = 0; i < 70; i++) if (i < 28) cross(W, i, 28, 0.16, i % 2 ? 3.8 : 3.8, i % 2 ? -2.1 : -2.1, 1.3); else lum(W, i, 0.16, 0.9);
    for (let i = 0; i < 60; i++) if (i < 14) cross(N, i, 14, 0.18, 1.25, 0.2, 1); else if (i < 26) cross(N, i, 12, 0.18, -2.4, 0.2, 1); else lum(N, i, 0.18, 0.9);
    const load = b.glu.f / 375;
    const ex = b.glu.f ? b.glu.e / b.glu.f : 0;
    for (let i = 0; i < 50; i++) if (i < 14) { if (b.glu.f > 1) cross(g, i, 14, 0.28, 0.75, 2.1, 0.9 * Math.min(1, 0.4 + load)); else g.hide(i); } else { const u = mod1(fl * 0.6 + i * 0.618); lum(g, i, 0.28, clamp01(load * 0.45 * (u < 0.45 ? 1 : ex + (1 - ex) * 0.12 * (1 - u)))); }
    for (let i = 0; i < 14; i++) { const u = mod1(fl * 1.1 + i / 14); if (!on) { K.hide(i); h.hide(i); continue; } const p = poly([[8.6, -1.4, 1.2], [6.2, 0, 1.4], [4, 0.2, 1.4], [1.4, -1 + Math.sin(i), 1.2]], u); K.set(i, p[0], p[1], p[2], 0.2 * (1 - Math.max(0, u * 4 - 3)), u * 5, i, 0); const q = poly([[-1.4, -3, 1.2], [-4.2, -2.5, 1.3], [-6.4, -2.6, 1.3], [-8.4, -4, 1.1]], u); h.set(i, q[0], q[1], q[2], 0.19, u * 5, i, 0); }
    for (let i = 0; i < 4; i++) { const u = mod1(fl * 1.1 + i / 4); const p = lin([2.8, 2.6, 1.3], [4.2, 0.6, 1.4], u); at.set(i, p[0], p[1], p[2], 0.34 * (1 - Math.max(0, u * 6 - 5)), 0, 0, u); }
  };
};

const tubuleSecretion: SceneBuilder = (k) => {
  const { side, rc } = tubular(k);
  const o1 = side('organicAnion', 5.1, 1.4, 0xd85ab0);
  const o2 = side('apicalExporter', -5.1, 1.4, 0xb04ad0);
  const pm = side('basalPump', 5.1, -1.8, 0xf0a83c);
  const A = mol(k, 'organicAcid', 90, 'star', 0xe05ac8, { exact: true });
  const N = mol(k, 'sodiumIon', 40, 'ion', COL.na, { exact: true });
  const at = mol(k, 'atpP', 5, 'atp', COL.atp, { exact: true });
  const W = mol(k, 'filtrateWater', 40, 'ion', COL.water, { exact: true });
  k.part('organicAcid').hit.push(ell([8.8, 4.4, 1.1], [0.6, 1.2, 0.4]), ell([-9.4, -5, 1], [0.8, 1.4, 0.4]));
  k.part('filtrateWater').hit.push(ell([-9.4, 6.6, 1], 0.4));
  return (f) => {
    const s = f.s as NephronState | null;
    const fl = s?.fl ?? 0;
    const b = nephronBalance(s?.p ?? {}, s?.adh ?? 0.6);
    const sec = Number(s?.p.secretionRate ?? 1);
    rc(f.t * 0.05, () => COL.rbc);
    const c = (x: number) => 0.5 + 0.5 * Math.sin(fl * 40 * Math.min(1, sec) + x);
    o1(c(0)); o2(c(1.4)); pm(c(2.8));
    const nS = Math.min(28, Math.round(22 * sec));
    for (let i = 0; i < 90; i++) {
      if (i < 28) { if (i >= nS) { A.hide(i); continue; } const u = mod1(fl * 1.2 + i / Math.max(1, nS)); const p = poly([[8.8, 5 + Math.sin(i), 1.2], [6.6, 1.6, 1.3], [4, 1.4, 1.4], [0, 1.4 + 0.7 * Math.sin(i * 2), 1.1], [-4, 1.4, 1.4], [-6.8, 1.3, 1.3], [-9, -1 - Math.sin(i), 1]], u); A.set(i, p[0], p[1], p[2], 0.29, u * 9, 0, i); } else if (i < 44) { const u = mod1(f.t * 0.05 + i * 0.618); A.set(i, 8.4 + 1 * ((i * 0.7549) % 1), 9.4 - 18.8 * (1 - u), 1.2, 0.27, u * 9, 0, i); } else {
        // En la luz: poco filtrado arriba y mucho más después del transportador.
        const u = mod1(fl * 0.6 + i * 0.618); const y = 9.6 - 19.2 * u; const r = (i * 0.37) % 1; if (b.gfr > 0 && r < (y > 1.2 ? 0.14 : 0.14 + 0.42 * Math.min(1.8, sec))) A.set(i, -10.6 + 2.8 * ((i * 0.7549) % 1), y, 1, 0.27, u * 9, 0, i); else A.hide(i);
      }
    }
    for (let i = 0; i < 40; i++) { const u = mod1(fl * 0.6 + i * 0.618); if (b.gfr > 0) W.set(i, -10.7 + 3 * ((i * 0.7549) % 1), 9.6 - 19.2 * u, 0.7, 0.15); else W.hide(i); const v = mod1(fl * 1.1 + i / 40); if (i % 3) { const p = poly([[2, -3 + Math.sin(i), 1.2], [4, -1.9, 1.4], [6.4, -1.8, 1.4], [8.4, -3, 1.2]], v); N.set(i, p[0], p[1], p[2], 0.17); } else N.hide(i); }
    for (let i = 0; i < 5; i++) { const u = mod1(fl * 1.1 + i / 5); const p = lin([2.8, -3, 1.3], [4.3, -1.5, 1.4], u); at.set(i, p[0], p[1], p[2], 0.34 * (1 - Math.max(0, u * 6 - 5)), 0, 0, u); }
  };
};

const concentration: SceneBuilder = (k) => {
  k.view([0.05, 0.1, 1], 1.02);
  // Gradiente medular: bandas cuya densidad de puntos y tono crecen hacia la papila.
  for (let i = 0; i < 6; i++) k.blob('medullaryGradient', { add: [bx([0.6, 6.8 - i * 3.3, -2.6], [9.8, 1.65, 0.5])] }, mix(0x9c6a5a, 0x5a1f3e, i / 5), { cell: 0.45, name: `b${i}` });
  k.fuse('medullaryGradient');
  const L: V3[] = [[-6, 9.6, 0], [-6, 4, 0], [-6, -4, 0], [-5.8, -8.4, 0], [-4.4, -9.9, 0], [-3, -8.4, 0], [-2.8, -4, 0], [-2.8, 4, 0], [-2.6, 7.4, 0], [-0.6, 8.6, 0]];
  const seg = (id: string, pts: V3[], r: number, w: number, c: number, s: number) => { k.mesh(id, k.own(openTube(pts, r, w, { gap: 2.4, seg: s, radial: 16 })), c); k.part(id).hit.push(...pts.slice(0, -1).map((p, i) => cap(p, pts[i + 1], r))); };
  seg('descendingLimb', L.slice(0, 5), 0.8, 0.18, TUB.desc, 50);
  seg('ascendingLimb', L.slice(4, 8), 0.95, 0.3, TUB.asc, 50);
  const D: V3[] = [[-2.8, 4, 0], [-2.6, 7, 0], [-1, 8.6, 0], [1.4, 7.6, 0], [3.4, 8.8, 0], [5.4, 8.2, 0], [6, 6.2, 0]];
  seg('distalTubule', D, 0.95, 0.26, TUB.dist, 60);
  const C: V3[] = [[6, 6.2, 0], [6.1, 0, 0], [6.1, -10.6, 0]];
  seg('collectingDuct', C, 1.3, 0.34, TUB.coll, 60);
  k.tubes('vasaRecta', [{ pts: [[1.2, 9.6, 0.6], [0.9, 0, 0.6], [1.1, -8.4, 0.6], [1.9, -9.6, 0.6], [2.7, -8.4, 0.6], [2.9, 0, 0.6], [2.6, 9.6, 0.6]], r: 0.36 }], 0xb8433f);
  const aq = k.swarm('aquaporinC', 26, 0x5fb8e8, { geo: cachedGeometry('aqh', () => { const g = new THREE.TorusGeometry(0.24, 0.13, 7, 12); g.rotateY(Math.PI / 2); return g; }), exact: true });
  k.part('aquaporinC').hit.push(ell([4.8, -2, 0.5], [0.4, 3, 0.4]));
  const nk = k.swarm('nkcc', 14, 0xf0d04a, { geo: cachedGeometry('nkccg', () => { const g = new THREE.CapsuleGeometry(0.2, 0.4, 4, 9); g.rotateZ(Math.PI / 2); return g; }), exact: true });
  for (let i = 0; i < 14; i++) nk.set(i, i % 2 ? -1.95 : -3.6, -7.4 + i * 0.82, 0.55, 1);
  k.part('nkcc').hit.push(ell([-2, -2, 0.6], [0.4, 3, 0.3]));
  const W = mol(k, 'filtrateWater', 130, 'ion', COL.water, { exact: true });
  const N = mol(k, 'sodiumIon', 150, 'ion', COL.na, { exact: true });
  const U = mol(k, 'ureaP', 40, 'pent', COL.urea, { exact: true });
  k.part('sodiumIon').hit.push(ell([-8.4, -8.8, 0.4], [0.8, 0.8, 0.3])); k.part('ureaP').hit.push(ell([4, -9.4, 0.4], [0.5, 0.5, 0.3])); k.part('filtrateWater').hit.push(ell([-6, 9.2, 0.6], 0.4));
  const all = path([...L.slice(0, 8), ...D.slice(1), ...C.slice(1)]);
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  const E = [0, 0.27, 0.5, 0.72, 1];
  return (f) => {
    const s = f.s as NephronState | null;
    const fl = s?.fl ?? 0;
    const b = nephronBalance(s?.p ?? {}, s?.adh ?? 0.6);
    const adh = s?.adh ?? 0.6;
    const L0 = b.gfr - b.water.prox || 1;
    const keepW = [1, 1 - b.water.loop / L0, 1 - b.water.loop / L0, 1 - (b.water.loop + b.water.dist) / L0, b.urine / L0];
    const keepN = [1, 1, 0.28, 0.14, b.na.f ? b.na.e / b.na.f / 0.35 : 0];
    const seg1 = (c: number[], u: number) => { for (let i = 1; i < 5; i++) if (u <= E[i]) return c[i - 1] + (c[i] - c[i - 1]) * ((u - E[i - 1]) / (E[i] - E[i - 1])); return c[4]; };
    for (let i = 0; i < 26; i++) { const y = 4 - (i % 13) * 1.05; const d = i < 13 ? -1 : 1; if ((i * 0.618) % 1 < 0.08 + 0.92 * adh) aq.set(i, 6.1 + d * 1.18, y, 0.62, 1); else aq.hide(i); }
    const run = (sw: typeof W, kp: number[], n: number, sz: number, off: number) => { for (let i = 0; i < n; i++) { if (b.gfr <= 0) { sw.hide(i); continue; } const u = mod1(fl * 0.55 + i * 0.618 + off); const r = (i * 0.7549 + off) % 1; const a = i * 2.4; all(u, v); if (r < seg1(kp, u)) { sw.set(i, v.x + Math.cos(a) * 0.4, v.y + Math.sin(a) * 0.4, v.z + 0.55, sz, u * 9, i, 0); continue; } let u0 = u; for (let q = 0; q < 10 && r >= seg1(kp, u0); q++) u0 -= 0.008; if (r < seg1(kp, u0)) { const m = (u - u0) / 0.08; all(u0, w); const d = w.x > 4 ? -1 : i % 2 ? 1 : -1; sw.set(i, w.x + d * (0.4 + 2.4 * m), w.y, 0.9, sz * (1 - 0.4 * m), u * 9, i, 0); } else sw.hide(i); } };
    run(W, keepW, 130, 0.18, 0);
    run(N, keepN, 60, 0.16, 0.31);
    // Soluto en el intersticio: más denso hacia abajo.
    for (let i = 60; i < 150; i++) { const q = Math.pow((i * 0.618) % 1, 0.45); const x0 = [-8, -4.4, -1.2, 4][i % 4]; const wv = wander(i, f.t * 0.5, 0.14); N.set(i, x0 + 0.9 * (((i * 0.37) % 1) - 0.5) + wv[0], 7.4 - 17 * q + wv[1], 0.5, 0.15); }
    for (let i = 0; i < 40; i++) { const q = Math.pow((i * 0.618) % 1, 0.4); const wv = wander(i + 9, f.t * 0.5, 0.14); if (i < 28) { if (i / 28 < 0.4 + 0.6 * adh) U.set(i, [4.1, -4.4, 8.4][i % 3] + 0.5 * (((i * 0.37) % 1) - 0.5) + wv[0], -1 - 8.8 * q + wv[1], 0.6, 0.22, i, 0, 0); else U.hide(i); } else { const u = 0.72 + 0.28 * mod1(fl * 0.55 + i * 0.618); all(u, v); U.set(i, v.x + 0.5 * Math.sin(i), v.y, 0.7, 0.22, i, 0, 0); } }
  };
};

const bladder: SceneBuilder = (k, o) => {
  k.view([0.08, 0.12, 1], 1.02);
  const male = (o?.params?.sex ?? o?.sex) === 'm';
  // Vejiga cortada con pared que se adelgaza al llenarse: dos mallas que escalan sobre el volumen.
  const wall = new THREE.Group();
  k.part('detrusorM').group.add(wall);
  wall.position.set(2, -4.6, 0);
  k.blob('detrusorM', { add: [ell([0, 4.4, 0], [4.2, 4, 3.4])], relief: (x, y, z) => 0.1 * Math.sin(x * 3) * Math.sin(y * 3) * Math.cos(z * 3), shape: (d, x, y, z) => Math.max(d, -(d + 0.75), z - 0.2, -(Math.hypot(x, z) - 0.5 + Math.max(0, y - 1.6) * 9)) }, 0xe08a7c, { cell: 0.2, into: wall });
  k.part('detrusorM').hit.push(ell([-1.8, 0.4, -0.4], [0.9, 3, 2]), ell([5.8, 0.4, -0.4], [0.9, 3, 2]), ell([2, 3.6, -0.4], [2.6, 0.8, 2]));
  const ur = k.mesh('urineP', dot(k.q), URINE, { into: wall, op: 0.82 });
  ur.scale.set(3.5, 3.3, 2.75); ur.position.set(0, 4.4, -0.55);
  k.part('urineP').hit.push(ell([2, -2, 0], [2, 1.2, 1.6]));
  const uret: V3[][] = [[[-6.4, 10.4, -0.6], [-5, 6, -0.6], [-3.4, 1, -0.8], [-0.8, -2.6, -0.9]], [[9.8, 10.4, -0.6], [8.6, 6, -0.6], [7, 1, -0.8], [4.8, -2.6, -0.9]]];
  k.tubes('uretersP', uret.map((pts) => ({ pts, r: 0.36 })), 0xf0c08a);
  const yE = male ? -10.6 : -8.6;
  if (male) k.blob('prostateR', { add: [ell([2, -6.6, 0], [2.1, 1.4, 1.6])], shape: (d, x, _y, z) => Math.max(d, z - 0.15, 0.62 - Math.hypot(x - 2, z)) }, 0xd8a0b8, { cell: 0.13 });
  k.mesh('urethraU', k.own(openTube([[2, -4.4, 0], [2, -7, 0], [2, yE - 1.6, 0]], 0.62, 0.18, { gap: 2.5, seg: 30 })), 0xf3b8a2);
  k.part('urethraU').hit.push(cap([2, -8, 0], [2, yE - 1.4, 0], 0.6));
  const ring = (id: string, y: number, r: number, c: number, n: number) => { const s = k.swarm(id, n * 2, c, { geo: dot(k.q), exact: true }); k.part(id).hit.push(ell([2, y, 0], [1.6, 0.7, 1])); return (cl: number) => { for (let i = 0; i < n; i++) for (const d of [0, 1]) { const a = (i / n) * TAU; const R = r + 0.5 * (1 - cl); s.set(i * 2 + d, 2 + Math.cos(a) * R, y + (d ? 0.32 : -0.32), Math.sin(a) * R, [0.42, 0.36, 0.42]); } }; };
  const inn = ring('internalSphincter', -4.9, 0.86, 0xf0a08a, 12);
  const ext = ring('externalSphincter', yE, 0.92, 0xb8332f, 12);
  k.blob('pelvicFloor', { add: [cap([-3, yE + 0.6, -0.4], [0.6, yE, -0.4], 0.42), cap([7, yE + 0.6, -0.4], [3.4, yE, -0.4], 0.42)] }, 0xc7544a, { cell: 0.14 });
  // Control nervioso: médula sacra, protuberancia y corteza.
  k.blob('sacralCord', { add: [cap([-10.4, -4, 0], [-10.4, -8, 0], 1.3)], shape: (d, _x, _y, z) => Math.max(d, z - 0.7) }, 0xf3e3b8, { cell: 0.16 });
  k.blob('sacralCord', { add: [cap([-10.4, -4.4, 0.6], [-10.4, -7.6, 0.6], 0.5)] }, 0xd9a0a8, { cell: 0.1, name: 'grey' });
  if (k.real) realNode(k, 'pontineCenter', [{ id: 'brainstem' }], [-10.4, 3.4, 0], 5.4);
  else k.blob('pontineCenter', { add: [ell([-10.4, 4.4, 0], [1.4, 1.2, 1.2]), cap([-10.4, 3.4, -0.2], [-10.4, 1.4, -0.2], 0.62)], blend: 0.4 }, 0xe8c0a0, { cell: 0.15 });
  if (k.real) realNode(k, 'cortexControl', [{ id: 'brain' }, { id: 'cerebellum' }], [-10.4, 8.8, 0], 6.4);
  else k.blob('cortexControl', { add: [ell([-10.4, 8.6, 0], [2.7, 1.9, 1.8])], relief: (x, y, z) => 0.17 * Math.sin(x * 4 + Math.sin(y * 3)) * Math.sin(y * 4) + 0.1 * Math.sin(z * 5) }, 0xf0b0a8, { cell: 0.13 });
  k.tubes('spinalTract', [{ pts: [[-10.7, 6.8, 0.2], [-10.7, 5.4, 0.4]], r: 0.13 }, { pts: [[-10.4, 1.4, 0], [-10.4, -2.8, 0]], r: 0.3 }], 0xf3dc8a);
  const af: V3[] = [[-1.9, -1, 0.2], [-4.6, -2.4, 0.5], [-7.4, -4.4, 0.6], [-10, -5, 1]];
  const ef: V3[] = [[-10, -6.4, 1], [-7.4, -6, 0.6], [-4.6, -4.2, 0.5], [-1.4, -3, 0.2]];
  const pu: V3[] = [[-10, -7.4, 1], [-7, -8.6, 0.6], [-3, yE - 1, 0.6], [1, yE, 0.9]];
  k.tubes('pelvicNerve', [{ pts: af, r: 0.15 }, { pts: ef, r: 0.15 }], 0xf5d04c);
  k.tube('pudendalNerve', pu, 0.15, 0xf0a04a);
  const up: V3[] = [[-10.2, -4.4, 0.9], [-10.2, -1, 0.5], [-10.2, 3.4, 1.4], [-10.2, 7, 1.9]];
  const sp = k.swarm('nerveSignal', 40, 0xffffff, { r: 0.19, exact: true, glow: 0.9 });
  k.part('nerveSignal').hit.push(ell([-6, -3.4, 0.8], 0.24));
  const drop = k.swarm('urineP', 60, URINE, { r: 0.18, exact: true });
  const uP = uret.map((p) => path(p.map(([x, y, z]): V3 => [x, y, z + 0.5])));
  const R = [af, ef, pu, up].map((p) => path(p));
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as BladderState | null;
    const q = clamp01((s?.vol ?? 180) / 700);
    const sz = 0.5 + 0.62 * Math.cbrt(Math.max(0.01, q));
    const sq = 1 - 0.06 * (s?.det ?? 0);
    wall.scale.set(sz * sq, sz * sq, sz);
    
    inn(s?.inner ?? 1); ext(s?.ext ?? 1);
    const uf = Number(s?.p.ureterFlow ?? 1.5);
    const v2 = s?.mode === 2;
    for (let i = 0; i < 60; i++) { if (i < 20) { const u = mod1(f.t * 0.14 * Math.min(2, uf) + i / 20); if (uf > 0 && i % 10 < 2 + uf * 4) { uP[i % 2](u, v); drop.set(i, v.x, v.y, v.z, 1); } else drop.hide(i); } else { const u = mod1(f.t * 0.9 + i * 0.618); const op = v2 ? clamp01((s!.flow / 60) / 20) : 0; if ((i - 20) / 40 < op) drop.set(i, 2 + 0.24 * Math.sin(i * 3), -4.4 - u * (yE < -9 ? 9.4 : 7.4), 0.4, 1); else drop.hide(i); } }
    const sig = s?.signal ?? 0;
    for (let i = 0; i < 40; i++) { const g = Math.floor(i / 10); const u = mod1(f.t * 0.45 + (i % 10) / 10); const on = g === 0 ? sig : g === 1 ? (v2 ? s!.det : 0) : g === 2 ? s?.ext ?? 1 : sig * 0.9; if ((i % 10) / 10 < on - 0.05) { R[g](u, v); sp.set(i, v.x, v.y, v.z + 0.2, 1); } else sp.hide(i); }
  };
};

const kidney: SceneBuilder = (k) => {
  k.view([0.08, 0.1, 1], 1.03);
  if (k.real) {
    k.model('renalCapsule', 'kidney.capsule', 0xd0a088, { tones: [0xe6c4ac] });
    k.model('renalCortex', 'kidney.cortex', 0x8e3a30, { tones: [0xb8685a] });
    k.model('renalMedulla', 'kidney.medulla', 0x74222c, { tones: [0x8c3038], look: 'muscle' });
    k.model('renalPelvis', 'kidney.pelvis', 0xe6c98c);
    k.tube('uretersP', [[2.9, -0.7, -0.1], [4.3, -1.6, 0], [5, -4, 0.1], [4.9, -7, 0.1], [4.5, -10.5, 0]], (t) => 0.62 - 0.24 * t, 0xe6c98c);
    // Ramas interlobares: entran por el hilio y suben entre las pirámides hasta la unión corticomedular.
    const gaps = [1.02, 1.92, 2.52, 2.98, 3.62, 4.12, 4.6];
    const fan = (o: V3, d: number, z: number): V3[][] => gaps.map((a) => { const c = Math.cos(a + d); const s = Math.sin(a + d); return [o, [c * 1.9 + 0.4, s * 2.9, z + 0.3], [c * 3 - 0.1, s * 4.6, z], [c * 3.6 - 0.2, s * 5.5, z - 0.05], [Math.cos(a + d + 0.24) * 3.9 - 0.2, Math.sin(a + d + 0.24) * 5.8, z - 0.1]]; });
    const taper = (r: number) => (t: number) => r * (1 - 0.6 * t);
    k.tubes('renalArtery', [{ pts: [[9.6, 1.9, 0.5], [6, 1.5, 0.8], [2.6, 0.9, 1.1]], r: 0.46 }, ...fan([2.6, 0.9, 1.1], 0, 0.42).map((pts) => ({ pts, r: taper(0.15) }))], COL.artery);
    k.tubes('renalVein', [{ pts: [[9.6, 0.2, 0.9], [6, 0.1, 1.1], [2.8, -0.1, 1.4]], r: 0.6 }, ...fan([2.8, -0.1, 1.4], 0.1, 0.4).map((pts) => ({ pts, r: taper(0.18) }))], COL.vein);
    k.tubes('nephronMark', [1.7, 2.25, 2.75, 3.4, 4.35].map((a) => { const c = Math.cos(a); const s = Math.sin(a); return { pts: [[c * 4.7 - 0.2, s * 6.5, 0.32], [c * 4.4 - 0.2, s * 6.1, 0.48], [c * 3.4 - 0.1, s * 4.9, 0.36], [c * 3.1, s * 4.5, 0.42], [c * 3.6 - 0.3, s * 5, 0.52], [c * 4.5 - 0.4, s * 6.3, 0.54]] as V3[], r: 0.05 }; }), 0xf7e6b0);
    return () => {};
  }
  const body = [ell([-0.6, 3.2, 0], [4.8, 4.6, 3]), ell([-0.6, -3.2, 0], [4.8, 4.6, 3]), ell([-1.8, 0, 0], [4.2, 4.6, 3])];
  const hil = [ell([4.6, 0, 0], [2.6, 2.6, 4])];
  k.blob('renalCapsule', { add: body, cut: hil, blend: 1.2, cutBlend: 0.6, shape: (d, _x, _y, z) => Math.max(d, -(d + 0.22), z - 0.2) }, 0xe0b090, { cell: 0.2 });
  k.blob('renalCortex', { add: body, cut: hil, blend: 1.2, cutBlend: 0.6, shape: (d, _x, _y, z) => Math.max(d + 0.24, z - 0.05) }, 0xa4483c, { cell: 0.24, cap: 0xc96a58 });
  // Pirámides con la papila hacia los cálices.
  const A = [1.25, 1.95, 2.65, 3.3, 3.95, 4.6].map((a) => a + 0.2);
  const py = A.map((a) => { const o: V3 = [Math.cos(a) * 4 - 0.6, Math.sin(a) * 6 , 0.1]; const i: V3 = [Math.cos(a) * 1.7 + 0.5, Math.sin(a) * 2.9, 0.1]; return { o, i }; });
  py.forEach((p, q) => { k.blob('renalMedulla', { add: [cap(p.o, p.i, 1.15, 0.3)], shape: (d, _x, _y, z) => Math.max(d, z - 0.3) }, 0x8a2f3a, { cell: 0.13, name: `py${q}`, stripes: 5, stripeAxis: q % 2 ? 0 : 1 }); });
  k.fuse('renalMedulla');
  k.blob('renalPelvis', { add: [...py.map((p) => cap([p.i[0] * 1.05 + 0.2, p.i[1] * 0.92, 0.5], [2.2, p.i[1] * 0.2, 0.5], 0.42, 0.62)), cap([2.2, 0.3, 0.5], [5, -1, 0.4], 0.9, 0.6)], blend: 0.4 }, 0xf2d27a, { cell: 0.15 });
  k.tube('uretersP', [[5, -1, 0.4], [6.2, -3, 0.4], [6.4, -6, 0.3], [6.2, -10, 0.2]], 0.5, 0xf2d27a);
  const ar: V3[] = [[10, 1.8, 0.6], [6, 1.6, 0.8], [3.4, 1.2, 1]];
  k.tubes('renalArtery', [{ pts: ar, r: 0.5 }, ...A.slice(0, 5).map((a, i) => { const b = a + 0.33; return { pts: [[3.4, 1.2, 1], [Math.cos(b) * 2.2 + 0.4, Math.sin(b) * 3, 0.8], [Math.cos(b) * 4 - 0.6, Math.sin(b) * 5.4, 0.45], [Math.cos(b + 0.3) * 4.2 - 0.6, Math.sin(b + 0.3) * 6.2, 0.35]] as V3[], r: i < 9 ? 0.16 : 0.1 }; })], COL.artery);
  k.tubes('renalVein', [{ pts: [[10, 0.2, 1], [6, 0.2, 1.2], [3.2, 0, 1.3]], r: 0.62 }, ...A.slice(0, 5).map((a) => { const b = a + 0.42; return { pts: [[3.2, 0, 1.3], [Math.cos(b) * 2.2 + 0.4, Math.sin(b) * 3, 1], [Math.cos(b) * 4 - 0.6, Math.sin(b) * 5.2, 0.5]] as V3[], r: 0.17 }; })], COL.vein);
  // Nefronas de referencia (muy aumentadas) sobre la corteza.
  k.tubes('nephronMark', A.slice(1, 5).map((a) => { const c = Math.cos(a - 0.26); const s0 = Math.sin(a - 0.26); return { pts: [[c * 4.5 - 0.6, s0 * 6.6, 0.6], [c * 4.1 - 0.5, s0 * 6, 0.8], [c * 3 - 0.2, s0 * 4.6, 0.6], [c * 2.7, s0 * 4.2, 0.7], [c * 3.2 - 0.3, s0 * 4.7, 0.9], [c * 4.2 - 0.7, s0 * 6.2, 0.9]] as V3[], r: 0.09 }; }), 0xf7e6b0);
  return () => {};
};

export const SCENES: Record<string, SceneBuilder> = { kidney, nephron, glomerulus, tubuleCell, tubuleSecretion, concentration, bladder };
export const MODELS: Record<string, readonly ModelPack[]> = { kidney: ['organs'], bladder: ['brain'] };
