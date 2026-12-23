/** Defensa: capilar linfático, ganglio, inflamación, fagocitosis y respuesta adaptativa. */
import * as THREE from 'three';
import type { ImmuneState, InflamState, LymphState, PhagoState } from '../../../../simulation/atlas-models/tissue';
import type { SceneBuilder } from '..';
import { cell, chamber, clamp01, COL, decor, ease, lin, mod1, mol, openTube, path, redCells, rodBetween, rodGeometry, sheet, tileGeometry, wander } from '../bio';
import { cachedGeometry, dot, cap, ell, mergeGeometries, sphere, type V3 } from '../kit';
import { leukocyte } from './heart';

const TAU = Math.PI * 2;
const LYM = 0x8fd9a8;

/** Anticuerpo en Y: dos brazos con sitio de unión y un tallo. */
export const antibody = () => cachedGeometry('igg', () => {
  const rod = (a: V3, b: V3, r: number) => { const v = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const g = new THREE.CapsuleGeometry(r, v.length(), 3, 7); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), v.clone().normalize())); g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2); return g; };
  return mergeGeometries([rod([0, -1, 0], [0, 0, 0], 0.24), rod([0, 0.05, 0], [-0.75, 0.85, 0], 0.22), rod([0, 0.05, 0], [0.75, 0.85, 0], 0.22), rod([-0.32, 0.12, 0.1], [-0.95, 0.75, 0.1], 0.13), rod([0.32, 0.12, 0.1], [0.95, 0.75, 0.1], 0.13)])!;
});
const bacGeo = () => cachedGeometry('bact', () => { const g = new THREE.CapsuleGeometry(0.42, 1, 5, 12); g.rotateZ(Math.PI / 2); return g; });

const lymphCapillary: SceneBuilder = (k) => {
  k.view([0.1, 0.24, 1], 1.02);
  const bp: V3[] = [[-13, 4.6, 0], [-5, 4.2, 0.2], [3, 4.8, 0.1], [13, 4.2, 0]];
  k.mesh('bloodCapillaryL', k.own(openTube(bp, 1.5, 0.22, { gap: 2.5, seg: 60 })), 0xe0605a);
  k.part('bloodCapillaryL').hit.push(cap(bp[0], bp[1], 1.4), cap(bp[1], bp[2], 1.4), cap(bp[2], bp[3], 1.4));
  const rc = redCells(k, 'redCellsC', 22, path(bp), 0.62, 0.45);
  // Capilar linfático de extremo ciego que se continúa en un vaso con válvulas.
  const lp: V3[] = [[-10.5, -3.4, 0], [-5, -3.2, 0.2], [0, -3.6, 0.1], [6, -3.2, 0], [13, -3.6, 0]];
  k.mesh('lymphCapillaryP', k.own(openTube(lp, (t) => 1.4 + 0.25 * t + 0.22 * Math.abs(Math.sin(t * Math.PI * 4)), 0.2, { gap: 2.5, seg: 80 })), LYM);
  k.part('lymphCapillaryP').hit.push(cap(lp[0], lp[1], 1.4), cap(lp[1], lp[2], 1.4), cap(lp[2], lp[3], 1.5), cap(lp[3], lp[4], 1.6));
  k.blob('lymphCapillaryP', { add: [ell([-10.7, -3.4, 0], [1.3, 1.42, 1.42])], shape: (d, x, _y, z) => Math.max(d, -(d + 0.24), x + 10.4, z - 0.75) }, LYM, { cell: 0.13 });
  const doors = [-8.8, -6.6, -4.4, -2.2].map((x) => { const g = new THREE.Group(); g.position.set(x, -2.05, 0.2); k.part('endothelialFlaps').group.add(g); k.mesh('endothelialFlaps', tileGeometry(k.q), 0x6cc48a, { into: g, at: [0.75, 0, 0], scale: [0.8, 0.1, 0.9] }); k.part('endothelialFlaps').hit.push(ell([x + 0.7, -2, 0.3], [0.8, 0.3, 0.8])); return g; });
  const anch = k.swarm('anchoringFilaments', 12, 0xf6ead6, { geo: rodGeometry(), exact: true, outline: false });
  for (let i = 0; i < 12; i++) rodBetween(anch, i, new THREE.Vector3(-8.6 + i * 0.75, -1.9, 0.6), new THREE.Vector3(-9 + i * 0.85, 0.2, 0.7), 0.035);
  k.part('anchoringFilaments').hit.push(ell([-5, -0.8, 0.7], [1.4, 0.5, 0.2]));
  const vx = [2.6, 8];
  const valves = vx.map((x) => [1, -1].map((d) => { const g = new THREE.Group(); g.position.set(x, -3.45 + d * 1.35, 0); k.part('lymphValve').group.add(g); k.blob('lymphValve', { add: [cap([0, 0, 0], [1.5, -d * 1.15, 0], 0.16, 0.12)], shape: (_e, X, Y, Z) => { const t = clamp01(X / 1.5); return Math.max(Math.abs(Y + d * 1.15 * Math.pow(t, 1.4)) - 0.11, -X, X - 1.5, Math.abs(Z) - 1.05 * Math.sqrt(1 - 0.35 * t)); } }, 0x4fae78, { cell: 0.09, name: `v${d}`, into: g }); return { g, d }; }));
  k.part('lymphValve').hit.push(...vx.map((x) => ell([x + 0.7, -3.45, 0.2], [0.8, 1.1, 0.7])));
  k.part('interstitium', { fixed: true, hit: [ell([5.6, 0.8, 0.4], [1.6, 0.8, 0.6])], anchor: [5.6, 0.8, 0.6] });
  for (const [x, y, i] of [[-10.6, 0.9, 0], [0.6, 0.4, 1], [9.6, 0.6, 2]]) cell(k, 'tissueCellsL', [x, y, -0.8], [1.8, 1.1, 1], [0xf0b7a0, 0xf2c8a0, 0xf0b7a0][i], { nr: 0.5, seed: i + 1, ghost: false, op: 0.95 });
  const W = k.swarm('plasmaFluid', 130, 0xbfe6ff, { r: 0.12, outline: false });
  const P = mol(k, 'plasmaProtein', 34, 'dimer', COL.plasma, { outline: false });
  k.part('plasmaFluid').hit.push(ell([3.4, 1.6, 0.8], 0.5));
  const LY = [0, 1, 2].map((i) => { const g = new THREE.Group(); k.part('lymphocytesL').group.add(g); leukocyte(k, 'lymphocytesL', 'lymphocyte', 0.55, g); g.userData.i = i; return g; });
  k.part('lymphocytesL').hit.push(ell([5, -3.4, 0.6], 0.6));
  const bl = path(bp);
  const ly = path(lp);
  const v = new THREE.Vector3();
  const A = new THREE.Vector3();
  return (f) => {
    const s = f.s as LymphState | null;
    rc(f.t * 0.05, (u) => (u < 0.5 ? COL.rbc : 0xb63a40));
    const isf = s?.isf ?? 1;
    const filt = clamp01((s?.filt ?? 0.12) * 4.5);
    const lym = clamp01((s?.lymph ?? 0.1) * 5);
    const fill = clamp01((isf - 0.6) / 1.1);
    const put = (sw: typeof W, i: number, sz: number) => {
      const k3 = i % 3;
      const r = (i * 0.618) % 1;
      if (k3 === 0) { if (r > 0.25 + 0.75 * filt) { sw.hide(i); return; } const u = mod1(f.t * 0.12 + i * 0.37); bl(0.12 + 0.6 * r, A); sw.set(i, A.x + u * 0.8, A.y - 0.6 - u * (3 + 1.4 * r), 0.9 - 0.2 * u, sz); } else if (k3 === 1) { if (r > fill) { sw.hide(i); return; } const w = wander(i, f.t, 0.4); sw.set(i, -11 + 23 * ((i * 0.7549) % 1) + w[0], -1.2 + 3.4 * ((i * 0.29) % 1) + w[1], 0.8 + w[2] * 0.6, sz); } else { if (r > 0.2 + 0.8 * lym) { sw.hide(i); return; } const u = mod1((s?.ph ?? 0) * 0.12 + i * 0.37); if (u < 0.2) { const x = -8.4 + (i % 4) * 2.2; const q = u / 0.2; sw.set(i, x + 0.3 * q, -0.6 - q * 2.4, 0.7, sz); } else { ly(0.12 + ((u - 0.2) / 0.8) * 0.88, A); const a = i * 2.4; sw.set(i, A.x, A.y + Math.sin(a) * 0.8, A.z + 0.4 + 0.3 * Math.cos(a), sz); } }
    };
    for (let i = 0; i < W.n; i++) put(W, i, 1);
    for (let i = 0; i < P.n; i++) put(P, i, 0.2);
    const op = clamp01(0.25 + (isf - 1) * 2 + 0.35 * lym);
    doors.forEach((g, i) => { g.rotation.z = -op * (0.5 + 0.12 * Math.sin(f.t * 1.4 + i)); });
    const va = s?.valve ?? 0;
    valves.forEach((pair, j) => pair.forEach(({ g, d }) => { const o = clamp01(0.5 + 0.5 * (j ? -va : va)); g.rotation.z = d * (0.62 * o - 0.02); }));
    LY.forEach((g, i) => { ly(0.45 + 0.55 * mod1((s?.ph ?? 0) * 0.09 + i / 3), v); g.position.set(v.x, v.y - 0.1, v.z + 0.5); });
  };
};

const lymphNode: SceneBuilder = (k) => {
  k.view([0.06, 0.16, 1], 1.03);
  // Ganglio cortado: cápsula, seno subcapsular, corteza con folículos, paracorteza y médula hacia el hilio.
  const B = [ell([-0.6, 0, 0], [6.4, 7.4, 4]), ell([-1.6, 0, 0], [6, 6.6, 3.8])];
  const hil = [ell([7, -0.6, 0], [2.7, 3, 4])];
  chamber(k, 'nodeCapsule', B, 0.42, 0xf0d2ae, { z: 0.1, blend: 0.5, cell: 0.2, minus: hil });
  k.blob('nodeCortex', { add: B, cut: hil, blend: 0.5, shape: (d, _x, _y, z) => Math.max(d + 0.95, -(d + 3), z + 0.1) }, 0x9ec9e6, { cell: 0.23, cap: 0xc2dff0 });
  k.blob('paracortex', { add: B, cut: hil, blend: 0.5, shape: (d, _x, _y, z) => Math.max(d + 3.05, -(d + 4.4), z + 0.1) }, 0xf0c27a, { cell: 0.2, cap: 0xf7d9a4 });
  k.blob('nodeMedulla', { add: [ell([1.4, -0.3, 0], [3.6, 3.2, 3])], cut: hil, relief: (x, y) => 0.36 * Math.sin(x * 2.2 + 1) * Math.sin(y * 2.4), shape: (d, _x, _y, z) => Math.max(d, z - 0.05) }, 0xe59a94, { cell: 0.18, cap: 0xf0b8b0 });
  const F: V3[] = [];
  for (let i = 0; i < 7; i++) { const a = 1.05 + (i / 6) * 4.2; F.push([-0.9 + Math.cos(a) * 4.7, Math.sin(a) * 5.5, 0]); }
  F.forEach((p) => { k.ball('lymphFollicles', p, [1.15, 1.15, 0.6], 0x5b93c8); k.ball('germinalCenter', [p[0], p[1], 0.28], [0.68, 0.68, 0.5], 0xe8f2fa); });
  k.fuse('lymphFollicles', 'germinalCenter');
  const aff: V3[][] = [[[-11.6, 7.4, 0.6], [-8.4, 5.6, 0.4], [-5.4, 4.8, 0.2]], [[-13, 1.4, 0.6], [-10, 0.9, 0.4], [-6.8, 0.6, 0.2]], [[-11.6, -6.6, 0.6], [-8.6, -5.2, 0.4], [-5.6, -4.6, 0.2]]];
  k.tubes('afferentVessels', aff.map((pts) => ({ pts, r: 0.52 })), LYM);
  const eff: V3[] = [[3.6, -1.6, 0.4], [7, -2.4, 0.5], [10, -3.4, 0.4], [13, -4.6, 0.3]];
  k.tube('efferentVessel', eff, 0.72, LYM);
  k.tubes('nodeVessels', [{ pts: [[13, 1.8, 0.4], [8, 1.2, 0.5], [4, 0.8, 0.4], [1.4, 1.8, 0.2], [-1.4, 2.6, 0.2]], r: 0.3 }], COL.artery);
  k.tubes('nodeVessels', [{ pts: [[13, 0.8, 0.4], [8, 0.2, 0.5], [4, -0.1, 0.4], [1, -1.4, 0.2], [-1.6, -2.4, 0.2]], r: 0.34 }], COL.vein);
  const L = k.swarm('lymphocytesN', 150, 0x6a5ac8, { r: 0.2, outline: false });
  k.part('lymphocytesN').hit.push(ell([-2.6, 0.8, 0.4], [0.5, 1.4, 0.3]));
  const D = [0, 1, 2, 3].map((i) => { const g = new THREE.Group(); k.part('dendriticN').group.add(g); k.blob('dendriticN', { add: [ell([0, 0, 0], 0.42), ...[0, 1, 2, 3, 4, 5].map((j) => cap([0, 0, 0], [Math.cos(j * 1.05) * 1, Math.sin(j * 1.05) * 1, 0.1 * (j % 2)], 0.15, 0.05))], blend: 0.2 }, 0xf0a04a, { cell: 0.09, name: 'd', into: g }); g.userData.i = i; return g; });
  k.part('dendriticN').hit.push(ell([-2.6, -2.2, 0.5], 0.6));
  const ap = aff.map((q) => path(q));
  const ep = path(eff);
  const v = new THREE.Vector3();
  const mid: V3[] = [[-2.8, 2.2, 0.4], [-3.4, 0, 0.4], [-2.8, -2.4, 0.4]];
  return (f) => {
    for (let i = 0; i < L.n; i++) {
      const g = i % 5;
      if (g < 2) { const u = mod1(f.t * 0.07 + i * 0.618); const r = i % 3; if (u < 0.4) { ap[r](u / 0.4, v); L.set(i, v.x, v.y, v.z + 0.55, 1); } else if (u < 0.75) { const q = (u - 0.4) / 0.35; const p0: V3 = [aff[r][2][0], aff[r][2][1], 0.35]; const p = q < 0.5 ? lin(p0, mid[r], q * 2) : lin(mid[r], [3.4, -1.5, 0.5], q * 2 - 1); L.set(i, p[0] + 0.3 * Math.sin(i), p[1] + 0.3 * Math.cos(i * 2), 0.4, 0.9); } else { ep((u - 0.75) / 0.25, v); L.set(i, v.x, v.y, v.z + 0.75, 1); } } else { const p = F[i % 7]; const w = wander(i, f.t * 0.6, 0.14); const a = i * 2.4; const r = 0.55 + 0.6 * ((i * 0.37) % 1); if (g < 4) L.set(i, p[0] + Math.cos(a) * r + w[0], p[1] + Math.sin(a) * r + w[1], 0.62, 0.72); else { const b = 1.2 + ((i * 0.618) % 1) * 3.9; L.set(i, -0.3 + Math.cos(b) * 2.7 + w[0], Math.sin(b) * 3.6 + w[1], 0.1, 0.72); } }
    }
    D.forEach((g, i) => { const w = wander(i + 4, f.t * 0.5, 0.3); g.position.set([-2.5, -3, -2.2, -1.2][i] + w[0], [2.9, 0.6, -2.4, -3.6][i] + w[1], 0.35); g.rotation.z = f.t * 0.1 + i; });
  };
};

const inflammation: SceneBuilder = (k) => {
  k.view([0.12, 0.26, 1], 1.02);
  const bp: V3[] = [[-13, -3.4, 0], [-5, -3.2, 0.2], [3, -3.6, 0.1], [13, -3.2, 0]];
  const ves = k.mesh('inflVessel', k.own(openTube(bp, 2.2, 0.24, { gap: 2.5, seg: 60 })), 0xe0605a);
  k.part('inflVessel').hit.push(cap(bp[0], bp[1], 2), cap(bp[1], bp[2], 2), cap(bp[2], bp[3], 2));
  const endo = k.swarm('endotheliumI', 16, 0xf0a090, { geo: dot(k.q), exact: true });
  k.part('endotheliumI').hit.push(cap([-12, -1.1, 0.4], [12, -1.1, 0.4], 0.2));
  // Tejido con la zona lesionada, una astilla y bacterias.
  sheet(k, 'tissueI', 12, 2, [1.06, 0.72, 0.9], 0xf3c0a4, (i, j) => [-11.9 + i * 2.16, 7.2 - (i % 2) * 0.18, 0.4 - j * 1.9]);
  const dam = k.swarm('injuredTissue', 10, 0x9a5a4a, { geo: tileGeometry(k.q), exact: true });
  k.part('injuredTissue').hit.push(ell([0.4, 6.6, 0.8], [2.4, 0.9, 0.8]));
  k.blob('splinter', { add: [cap([1.6, 10.4, 0.8], [0.2, 4.2, 0.9], 0.55, 0.1)] }, 0xb98a5a, { cell: 0.1 });
  const bac = k.swarm('bacteriaI', 9, 0x7fbf4a, { geo: bacGeo(), exact: true });
  k.part('bacteriaI').hit.push(ell([-0.8, 4.4, 1], [1, 0.5, 0.4]));
  const mast = new THREE.Group();
  k.part('mastCell', { hit: [ell([-5.6, 3.4, 0.4], [1.5, 1.3, 1])] }).group.add(mast);
  mast.position.set(-5.6, 3.4, 0.4);
  k.mesh('mastCell', sphere(k.q), 0xd8a0e0, { into: mast, scale: [1.5, 1.3, 1], op: 0.6, ghost: true });
  k.mesh('mastCell', sphere(k.q), COL.nucleus, { into: mast, scale: 0.5 });
  const gr = k.swarm('mastCell', 26, 0x8a3aa0, { r: 0.15, exact: true, outline: false, into: mast });
  const med = k.swarm('mediators', 80, 0xc05ad8, { r: 0.11, outline: false });
  k.part('mediators').hit.push(ell([-3, 1.4, 0.9], [0.8, 0.8, 0.3]));
  const wbc = (id: string, kind: 'neutrophil' | 'monocyte', n: number, r: number) => { const p = k.part(id); return Array.from({ length: n }, () => { const g = new THREE.Group(); p.group.add(g); leukocyte(k, id, kind, r, g); return g; }); };
  const neu = wbc('neutrophilP', 'neutrophil', 8, 0.78);
  const mac = wbc('macrophageP', 'monocyte', 4, 1.1);
  k.part('neutrophilP').hit.push(ell([2, 0.8, 0.8], 0.8));
  k.part('macrophageP').hit.push(ell([4.4, 3.6, 0.8], 1.1));
  const plasma = k.swarm('exudate', 60, 0xf7e2a0, { r: 0.12, outline: false });
  k.part('exudate').hit.push(ell([6, 0.6, 0.8], [0.8, 0.8, 0.3]));
  const rc = redCells(k, 'redCellsI', 26, path(bp), 0.72, 0.8);
  const rnd = decor(8);
  const bp0 = Array.from({ length: 9 }, (): V3 => [-1.8 + rnd() * 3.8, 3.6 + rnd() * 1.6, 0.8 + rnd() * 0.6]);
  const vp = path(bp);
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as InflamState | null;
    const md = s?.med ?? 0;
    const pm = s?.perm ?? 0;
    // Vasodilatación: aumenta el calibre y el flujo se hace más lento.
    ves.scale.set(1, 1 + 0.16 * md, 1);
    ves.position.y = 3.35 * 0.16 * md;
    rc(f.t * (0.05 - 0.02 * md), () => COL.rbc);
    for (let i = 0; i < 16; i++) endo.set(i, -12 + i * 1.6, -1.06 + 0.3 * md, 0.5, [0.76 * (1 - 0.3 * pm), 0.17, 0.9]);
    const d0 = clamp01((s?.debris ?? 0.7) * 1.4);
    for (let i = 0; i < 10; i++) { if (i / 10 < d0) dam.set(i, -1.6 + (i % 5) * 0.95, 6.9 - Math.floor(i / 5) * 0.9, 1.1, [0.42, 0.34, 0.4], i, i * 0.7, i * 1.3); else dam.hide(i); }
    const bn = clamp01((s?.debris ?? 0.7) / Math.max(0.1, s?.dmg ?? 0.7)) * 9;
    bp0.forEach((p, i) => { const w = wander(i, f.t, 0.2); if (i < bn) bac.set(i, p[0] + w[0], p[1] + w[1], p[2], 0.42, 0, 0, i + w[2]); else bac.hide(i); });
    for (let i = 0; i < 26; i++) { const a = i * 2.4; const r = 0.5 + 0.35 * ((i * 0.37) % 1); if (i / 26 > md * 0.8) gr.set(i, Math.cos(a) * r * 1.4, Math.sin(a) * r * 1.2, 0.5, 1); else gr.hide(i); }
    for (let i = 0; i < med.n; i++) { if (i / med.n > md) { med.hide(i); continue; } const u = mod1(f.t * 0.1 + i * 0.618); const a = lin([-5.6, 3.2, 0.9], [-9 + 18 * ((i * 0.7549) % 1), -0.6, 0.9], u); med.set(i, a[0], a[1] + Math.sin(i + u * 5) * 0.5, a[2] + 0.3, 1); }
    // Marginación, rodamiento, diapédesis y quimiotaxis hacia la lesión.
    const crew = (list: THREE.Group[], amt: number, sp: number, off: number, goal: (i: number) => V3) => list.forEach((g, i) => {
      const on = amt * list.length > i;
      const u = mod1(f.t * sp + i / list.length + off);
      vp(0.12 + 0.3 * ((i * 0.618) % 1), v);
      let p: V3;
      const top: V3 = [v.x + 1.6, -1.75, 0.9];
      const outP: V3 = [v.x + 2.1, 0.4, 0.9];
      if (!on) p = [-12.4 + mod1(f.t * 0.05 + i / list.length + off) * 25, -3.4 + 0.9 * Math.sin(i * 2), 0.9];
      else if (u < 0.2) p = lin([v.x - 0.6, -3, 0.9], top, u / 0.2);
      else if (u < 0.35) p = lin(top, outP, (u - 0.2) / 0.15);
      else { const e = ease(Math.min(1, (u - 0.35) / 0.35)); p = lin(outP, goal(i), e); }
      const sq = on && u > 0.18 && u < 0.36 ? 0.6 : 1;
      g.position.set(...p); g.scale.set(sq, 2 - sq > 1.3 ? 1.35 : 1, 1); g.rotation.z = f.t * 0.4 + i;
    });
    crew(neu, s?.neu ?? 0, 0.05, 0, (i) => [-2 + (i % 4) * 1.2, 3.3 + (i % 3) * 0.8, 1.6]);
    crew(mac, s?.mac ?? 0, 0.035, 0.4, (i) => [-2.6 + i * 1.9, 3.6 + (i % 2) * 1.2, 2]);
    mac.forEach((g, i) => { g.visible = (s?.mac ?? 0) * 4 > i - 0.4 || !s; });
    for (let i = 0; i < plasma.n; i++) { if (i / plasma.n > pm) { plasma.hide(i); continue; } const u = mod1(f.t * 0.12 + i * 0.618); plasma.set(i, -10 + 21 * ((i * 0.7549) % 1) + u, -1 + u * 5.6, 0.7 + 0.3 * Math.sin(i), 1); }
  };
};

const phagocyte: SceneBuilder = (k) => {
  k.view([0.04, 0.12, 1], 1.03);
  // Macrófago cortado cuya membrana avanza en pseudópodos alrededor de la bacteria.
  const N = 90;
  const C: V3 = [2.2, 0, 0];
  const mem = k.swarm('macrophageP', N * 2, 0xf2c27a, { geo: dot(k.q), exact: true });
  k.part('macrophageP').hit.push(ell([2.6, 0, -0.6], [6.4, 6.4, 0.4]));
  const body = k.mesh('cytoplasm', k.own(new THREE.CircleGeometry(1, N)), 0x6f8fc4, { op: 0.5, outline: false });
  k.part('cytoplasm').hit.push(ell([4.6, -3.4, -0.2], [1.6, 0.8, 0.2]));
  k.part('cytoplasm');
  k.blob('macNucleus', { add: [ell([6.2, 1.2, 0], [1.6, 2, 1.1]), ell([7.2, -0.4, 0], [1.2, 1.2, 1])], blend: 0.5, cut: [ell([4.6, 0.2, 0.4], 0.8)] }, COL.nucleus, { cell: 0.16 });
  for (const [x, y, r] of [[3.6, -4.6, 0.5], [7.2, -3.6, 1.2], [2.8, 4.6, 0.2]]) k.ball('mitoP', [x, y, 0.1], [0.75, 0.36, 0.34], COL.mito, { rot: [0, 0, r] });
  const lys = k.swarm('lysosome', 6, 0x9ad06a, { geo: dot(k.q), exact: true });
  const enz = k.swarm('lysosomalEnzymes', 60, 0x3f8f3a, { r: 0.12, exact: true, outline: false });
  k.part('lysosome').hit.push(ell([5, -1.6, 0.4], 0.62));
  k.part('lysosomalEnzymes').hit.push(ell([5, -1.6, 1], 0.2));
  const ph = k.swarm('phagosome', 40, 0xf2a35a, { geo: dot(k.q), exact: true });
  k.part('phagosome').hit.push(ell([1.4, 0, 0.2], [1.9, 1.5, 0.5]));
  const bac = new THREE.Group();
  k.part('bacterium', { hit: [ell([-7, 0.2, 0.3], [1.6, 0.8, 0.7])], anchor: [-7, 0.2, 0.6] }).group.add(bac);
  const bm = k.mesh('bacterium', k.own((() => { const g = new THREE.CapsuleGeometry(0.72, 1.7, 8, 20); g.rotateZ(Math.PI / 2); return g; })()), 0x7fbf4a, { into: bac });
  const fl = k.swarm('bacterium', 16, 0x5f9a34, { geo: rodGeometry(), exact: true, outline: false, into: bac });
  for (let i = 0; i < 16; i++) { const x = -0.9 + (i % 8) * 0.26; const d = i < 8 ? 1 : -1; fl.set(i, x, d * 0.95, 0.1, [0.03, 0.5, 0.03], 0, 0, x * 0.4 * -d); }
  const ops = k.swarm('opsoninP', 12, 0x5aa9e6, { geo: antibody(), exact: true });
  k.part('opsoninP').hit.push(ell([-7, 1.6, 0.4], [1.2, 0.4, 0.3]));
  const frag = mol(k, 'fragmentsP', 26, 'amino', 0x9fce6a, { exact: true });
  k.part('fragmentsP').hit.push(ell([2, 0.4, 0.8], 0.3));
  const rec = k.swarm('phagoReceptor', 14, 0xb48cf0, { geo: cachedGeometry('yrec', () => { const g = new THREE.CapsuleGeometry(0.12, 0.5, 3, 7); return g; }), exact: true });
  k.part('phagoReceptor').hit.push(ell([-3, 0, 0.4], [0.4, 1.4, 0.3]));
  const mhc = k.swarm('mhc2', 5, 0xf26d9a, { geo: cachedGeometry('mhc', () => mergeGeometries([new THREE.CapsuleGeometry(0.15, 0.5, 3, 7).translate(-0.18, 0, 0), new THREE.CapsuleGeometry(0.15, 0.5, 3, 7).translate(0.18, 0, 0), new THREE.SphereGeometry(0.2, 8, 6).translate(-0.2, 0.42, 0), new THREE.SphereGeometry(0.2, 8, 6).translate(0.2, 0.42, 0)])!), exact: true });
  k.part('mhc2').hit.push(ell([5.8, 5.6, 0.4], [0.9, 0.5, 0.3]));
  const pepM = k.swarm('mhc2', 5, 0x9fce6a, { r: 0.16, exact: true });
  const pos = body.geometry.getAttribute('position');
  return (f) => {
    const s = f.s as PhagoState | null;
    const u = s?.u ?? 0;
    // 0 quimiotaxis · 1 reconocimiento · 2 rodea · 3 fagosoma · 4 fusión con lisosoma · 5 digestión y presentación.
    const bx0 = u < 1 ? -10.5 + ease(u) * 6 : u < 2 ? -4.5 + 0.1 * (u - 1) : u < 3 ? -4.4 + ease(u - 2) * 2.4 : u < 4 ? -2 + ease(u - 3) * 3.4 : 1.4;
    const wrap = u < 1.3 ? 0 : u < 3 ? ease((u - 1.3) / 1.6) : 0;
    const R = 6;
    const shape = (a: number): [number, number] => {
      let r = R + 0.32 * Math.sin(a * 5 + f.t * 0.5) + 0.22 * Math.sin(a * 9 - f.t * 0.4);
      const da = Math.atan2(Math.sin(a - Math.PI), Math.cos(a - Math.PI));
      // Dos brazos a los lados de la partícula y una hendidura en medio.
      r += wrap * (4 * Math.exp(-Math.pow((Math.abs(da) - 0.33) / 0.15, 2)) - 1.5 * Math.exp(-Math.pow(da / 0.2, 2)));
      return [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r * (1 - 0.0 * wrap)];
    };
    for (let i = 0; i < N; i++) { const a = (i / N) * TAU; const [x, y] = shape(a); const [x2, y2] = shape(a + 0.01); const dx = x2 - x; const dy = y2 - y; const L = Math.hypot(dx, dy) || 1; for (const q of [0, 1]) mem.set(i * 2 + q, x + (dy / L) * q * 0.36, y - (dx / L) * q * 0.36, 0, [0.25, 0.25, 0.34]); }
    pos.setXYZ(0, C[0], C[1], -0.35);
    for (let i = 0; i <= N; i++) { const [x, y] = shape((i / N) * TAU); pos.setXYZ(i + 1, x, y, -0.35); }
    pos.needsUpdate = true;
    const dig = clamp01((u - 4.4) / 1.3);
    bac.position.set(bx0, 0, 0.35);
    bac.visible = dig < 0.97;
    bm.scale.setScalar(1 - 0.75 * dig);
    fl.mesh.visible = dig < 0.1;
    const op = Number(s?.p.opsonins ?? 0.6);
    for (let i = 0; i < 12; i++) { const x = -1 + (i % 6) * 0.42; const d = i < 6 ? 1 : -1; if (i / 12 < op && dig < 0.2) ops.set(i, bx0 + x, d * 1.05, 0.5, 0.36, 0, 0, d > 0 ? Math.PI : 0); else ops.hide(i); }
    const inn = u >= 2.8;
    for (let i = 0; i < 40; i++) { const a = (i / 40) * TAU; const k1 = inn ? ease((u - 2.8) / 0.4) : 0; if (k1 > 0.05) ph.set(i, bx0 + Math.cos(a) * 2.2, Math.sin(a) * 1.45, 0.05, 0.2 * k1); else ph.hide(i); }
    const fuse = ease((u - 3.7) / 0.7);
    const L0: V3[] = [[5, -1.6, 0.3], [4.2, 2.8, 0.3], [5.4, -4, 0.3], [3.2, -3.2, 0.3], [6.4, 4, 0.3], [2.6, 3.9, 0.3]];
    const act = Math.min(6, Math.round(6 * Math.min(1, Number(s?.p.lysosomes ?? 1) + 0.17)));
    L0.forEach((p, i) => { const go = i < 2 ? fuse : 0; const e: V3 = [bx0 + (i ? 0.8 : 1.5), i ? 1.3 : -1.1, 0.3]; const q = lin(p, e, go); if (i < act) lys.set(i, q[0], q[1], q[2], 0.6 * (1 - 0.45 * go)); else lys.hide(i); for (let j = 0; j < 10; j++) { const a = j * 2.4; const n = i * 10 + j; if (i >= act) { enz.hide(n); continue; } if (go > 0.9) { const w = wander(n, f.t * 1.6, 0.5); enz.set(n, bx0 + Math.cos(a) * 1.3 + w[0], Math.sin(a) * 0.8 + w[1] * 0.6, 0.95, 1); } else enz.set(n, q[0] + Math.cos(a) * 0.3, q[1] + Math.sin(a) * 0.3, 0.92, 1); } });
    for (let i = 0; i < 26; i++) { const w = wander(i, f.t, 0.3); if (dig > i / 26) frag.set(i, bx0 + Math.cos(i * 2.4) * 1.3 * ((i * 0.37) % 1) + w[0], Math.sin(i * 2.4) * 0.9 * ((i * 0.61) % 1) + w[1], 0.8, 0.17, i, f.t, 0); else frag.hide(i); }
    for (let i = 0; i < 14; i++) { const a = Math.PI + (i - 6.5) * 0.075; const [x, y] = shape(a); rec.set(i, x - 0.4 * Math.cos(a - Math.PI), y - 0.4 * Math.sin(a - Math.PI), 0.3, 1, 0, 0, a + Math.PI / 2); }
    const pr = ease((u - 5.1) / 0.8);
    for (let i = 0; i < 5; i++) { const a = 0.85 + i * 0.17; const [x, y] = shape(a); const q = lin([1.4, 0.8, 0.6], [x + Math.cos(a) * 0.4, y + Math.sin(a) * 0.4, 0.4], pr); if (pr > 0.02 || !s) { mhc.set(i, s ? q[0] : x, s ? q[1] : y, q[2], 1, 0, 0, a - Math.PI / 2); pepM.set(i, (s ? q[0] : x) + Math.cos(a) * 0.62, (s ? q[1] : y) + Math.sin(a) * 0.62, 0.45, 1); } else { mhc.hide(i); pepM.hide(i); } }
  };
};

const immuneResponse: SceneBuilder = (k) => {
  k.view([0.02, 0.14, 1], 1.02);
  const G = (id: string, n: number, make: (g: THREE.Group, i: number) => void, hit: V3, r = 1) => { const p = k.part(id); p.hit.push(ell(hit, r)); return Array.from({ length: n }, (_, i) => { const g = new THREE.Group(); p.group.add(g); make(g, i); return g; }); };
  const round = (id: string, color: number, r: number, nr: number, rec: number | null) => (g: THREE.Group) => {
    k.mesh(id, sphere(k.q), color, { into: g, scale: r, op: 0.72 });
    k.mesh(id, sphere(k.q), COL.nucleus, { into: g, scale: nr, at: [0.1 * r, 0, 0], outline: false });
    if (rec !== null) { const s = k.swarm(id, 10, rec, { geo: cachedGeometry('recS', () => new THREE.CapsuleGeometry(0.09, 0.3, 3, 6)), exact: true, outline: false, into: g }); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; s.set(i, Math.cos(a) * r * 1.05, Math.sin(a) * r * 1.05, 0.1, 1, 0, 0, a - Math.PI / 2); } }
  };
  const vir = k.swarm('antigenP', 44, 0xe0503a, { geo: cachedGeometry('virus', () => { const parts: THREE.BufferGeometry[] = [new THREE.SphereGeometry(0.3, 12, 9)]; for (let i = 0; i < 12; i++) { const a = i * 2.4; const b = Math.acos(1 - 2 * ((i + 0.5) / 12)); const d = new THREE.Vector3(Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)); const s = new THREE.SphereGeometry(0.08, 6, 5); s.translate(d.x * 0.4, d.y * 0.4, d.z * 0.4); parts.push(s); } return mergeGeometries(parts)!; }), exact: true });
  k.part('antigenP').hit.push(ell([-9.6, 4.4, 0.4], [1.8, 1.2, 0.5]));
  const mac = G('macrophageP', 3, (g) => leukocyte(k, 'macrophageP', 'monocyte', 1.35, g), [-9.6, -1.4, 0.4], 1.3);
  const den = G('dendriticCell', 1, (g) => { k.blob('dendriticCell', { add: [ell([0, 0, 0], [1.1, 1, 0.9]), ...[0, 1, 2, 3, 4, 5, 6].map((j) => cap([0, 0, 0], [Math.cos(j * 0.9) * 2.3, Math.sin(j * 0.9) * 2.1, 0.2 * (j % 2)], 0.4, 0.1))], blend: 0.4 }, 0xf0a04a, { cell: 0.15, into: g }); k.mesh('dendriticCell', sphere(k.q), COL.nucleus, { into: g, at: [0, 0, 0.62], scale: 0.52, outline: false }); }, [-4.2, 4.6, 0.4], 1.5);
  const th = G('tHelper', 5, round('tHelper', 0x5aa9e6, 0.95, 0.62, 0x2f6fb0), [0.2, 4.6, 0.4]);
  const tk = G('tKiller', 7, round('tKiller', 0xd85a6a, 0.95, 0.62, 0x9a2a3a), [5.4, 5.2, 0.4]);
  const bc = G('bCell', 5, round('bCell', 0x67c587, 0.95, 0.62, 0x2f8f5a), [0.4, -1.4, 0.4]);
  const pc = G('plasmaCell', 7, (g) => { k.mesh('plasmaCell', sphere(k.q), 0x8fd6c0, { into: g, scale: [1.35, 1, 0.9], op: 0.75 }); k.mesh('plasmaCell', sphere(k.q), COL.nucleus, { into: g, at: [-0.55, 0, 0.1], scale: 0.5, outline: false }); for (let i = 0; i < 3; i++) k.tube('plasmaCell', [[0.1 + i * 0.25, -0.5, 0.55], [0.25 + i * 0.27, 0, 0.6], [0.1 + i * 0.25, 0.5, 0.55]], 0.06, COL.er, { into: g, outline: false }); }, [5.6, -1.6, 0.4], 1.2);
  const me = G('memoryCell', 6, round('memoryCell', 0xb48cf0, 0.8, 0.56, 0xf2dc55), [3, -6.6, 0.4]);
  const ab = k.swarm('antibodyP', 64, 0x4fd0c0, { geo: antibody(), exact: true });
  k.part('antibodyP').hit.push(ell([10.4, -1.4, 0.4], [1.2, 1.4, 0.4]));
  const inf = G('infectedCell', 3, (g, i) => { k.mesh('infectedCell', sphere(k.q), 0xe8b48a, { into: g, scale: [1.5, 1.3, 1], op: 0.8 }); k.mesh('infectedCell', sphere(k.q), COL.nucleus, { into: g, scale: 0.5, outline: false }); const s = k.swarm('infectedCell', 6, 0xe0503a, { r: 0.16, exact: true, outline: false, into: g }); for (let j = 0; j < 6; j++) s.set(j, Math.cos(j + i) * 0.95, Math.sin(j + i) * 0.75, 0.75, 1); }, [10.6, 5.2, 0.4], 1.4);
  const sig = k.swarm('cytokinesP', 40, 0xf5d04c, { r: 0.12, exact: true, outline: false });
  k.part('cytokinesP').hit.push(ell([-1.6, 4.4, 1], [0.6, 0.6, 0.3]));
  const V0 = Array.from({ length: 44 }, (_, i): V3 => [-12.4 + 5.6 * ((i * 0.618) % 1), 2.2 + 5 * ((i * 0.7549) % 1), 0.4 + 0.5 * Math.sin(i)]);
  const set = (list: THREE.Group[], amt: number, home: (i: number) => V3, a = 0.18) => list.forEach((g, i) => { const on = clamp01(amt * list.length - i + (i === 0 ? 0.001 : 0)); g.visible = on > 0.03; g.scale.setScalar(ease(on)); const w = wander(i + list.length, f0 * 0.5, a); const p = home(i); g.position.set(p[0] + w[0], p[1] + w[1], p[2]); });
  let f0 = 0;
  return (f) => {
    const s = f.s as ImmuneState | null;
    f0 = f.t;
    const nV = s ? Math.min(44, Math.round(44 * (1 - Math.exp(-s.ag * 0.4)))) : 12;
    const ap = clamp01(s?.apc ?? 0.5);
    for (let i = 0; i < 44; i++) { const w = wander(i, f.t, 0.35); if (i < nV) vir.set(i, V0[i][0] + w[0], V0[i][1] + w[1], V0[i][2], 0.95, w[0] * 2, i, 0); else vir.hide(i); }
    set(mac, s ? 0.34 + 0.66 * clamp01(s.innate) : 1, (i) => { const c = s ? clamp01(s.innate) : 0; return [-10.6 + i * 2.1, -2 + c * (3 + (i % 2) * 1.5), 0.5]; });
    den.forEach((g) => { const p = lin([-7.4, 3.4, 0.5], [-3.6, 4.6, 0.4], ease(ap * 1.3)); g.position.set(...p); g.rotation.z = 0.1 * Math.sin(f.t * 0.6); });
    const e = clamp01(s?.eff ?? 0);
    set(th, 0.2 + 0.8 * e, (i) => [[-0.6, 4.6, 0.5], [0.8, 6.4, 0.2], [1.2, 3.2, 0.2], [-1, 7.6, 0], [2.4, 5, 0]][i] as V3);
    set(tk, s ? 0.14 + 0.86 * e : 1, (i) => [5 + (i % 3) * 1.9, 7.2 - Math.floor(i / 3) * 1.9, 0.5 - (i % 2) * 0.4]);
    set(bc, 0.2 + 0.8 * e, (i) => [[0, -1.4, 0.5], [1.4, -3, 0.2], [-1.6, -2.6, 0.2], [-0.6, 0.6, 0.1], [1.8, -0.2, 0]][i] as V3);
    set(pc, s ? clamp01(s.plasma) : 1, (i) => [4.8 + (i % 3) * 2.6, -0.4 - Math.floor(i / 3) * 2.2, 0.5 - (i % 2) * 0.4]);
    set(me, s ? clamp01(s.mem * 1.6) : 1, (i) => [-2 + i * 1.95, -7 + (i % 2) * 0.5, 0.3]);
    set(inf, s ? clamp01(s.ag / 2.2) * (1 - 0.6 * e) : 1, (i) => [11.4 - (i % 2) * 0.6, 7 - i * 2.2, 0.2]);
    const nA = Math.round(64 * (1 - Math.exp(-(s?.ab ?? 0.8) * 1.1)));
    for (let i = 0; i < 64; i++) {
      if (i >= nA) { ab.hide(i); continue; }
      const u = mod1(f.t * 0.06 + i * 0.618);
      // La mitad circula; la otra mitad se une a los antígenos visibles.
      if (i % 2 && nV > i % 44) { const p = V0[i % 44]; const w = wander(i % 44, f.t, 0.35); const a = i * 2.4; ab.set(i, p[0] + w[0] + Math.cos(a) * 0.66, p[1] + w[1] + Math.sin(a) * 0.66, p[2] + 0.1, 0.32, 0, 0, a + Math.PI / 2); } else ab.set(i, 11 - u * 20, -4.8 + 1.6 * Math.sin(i * 1.7) + u * 3.4, 1.1, 0.34, 0, i, f.t * 0.5 + i);
    }
    for (let i = 0; i < 40; i++) { const u = mod1(f.t * 0.2 + i * 0.618); if (i / 40 < ap * (0.3 + e)) { const g = i % 3; const a = g === 0 ? lin([-3.4, 4.6, 1], [-1, 4.6, 1], u) : g === 1 ? lin([0, 4.2, 1], [4.6, 5.6, 1], u) : lin([-0.4, 3.8, 1], [0, -0.6, 1], u); sig.set(i, a[0] + 0.3 * Math.sin(i * 3), a[1] + 0.3 * Math.cos(i * 2), a[2], 1); } else sig.hide(i); }
  };
};

export const SCENES: Record<string, SceneBuilder> = { lymphCapillary, lymphNode, inflammation, phagocyte, immuneResponse };
