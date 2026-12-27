/** Endocrino: señal hormonal en la célula diana y los ejes con sus órganos, vasos, hormonas y retroalimentación. */
import * as THREE from 'three';
import type { AxisState, CalciumState, GlucoseState, HormoneState, WaterState } from '../../../../simulation/atlas-models/endocrine';
import { ORGANS } from '../../../../atlas/anatomy';
import type { SceneBuilder } from '..';
import { cell, chamber, clamp01, COL, ease, type Glyph, gutLoops, helixPoint, lin, mod1, mol, openTube, path, redCells, rodBetween, rodGeometry, wander } from '../bio';
import { dot, cap, ell, type Kit, type MeshOpts, type V3 } from '../kit';
import { kidneyNode, organ, realNode } from '../organs';
import { model, type ModelPack } from '../../models';
import { boundsOf } from '../sdf';

/** Coloca un órgano del cuerpo de referencia como nodo de un circuito, con el tamaño pedido. */
export function node(k: Kit, part: string, ids: string[], at: V3, size: number, o: MeshOpts & { color?: number; turn?: number } = {}): THREE.Group {
  if (k.real && ids.every((id) => model(id))) return realNode(k, part, ids.map((id) => ({ id })), at, size, o);
  const vols = ids.flatMap((id) => ORGANS.find((x) => x.id === id)!.add);
  const b = boundsOf(vols, 0);
  const c = b.getCenter(new THREE.Vector3());
  const d = b.getSize(new THREE.Vector3());
  const s = size / Math.max(d.x, d.y, d.z);
  const g = new THREE.Group();
  g.scale.setScalar(s);
  g.position.set(at[0] - c.x * s, at[1] - c.y * s, at[2] - c.z * s);
  k.part(part, { anchor: at }).group.add(g);
  // La celda se elige para que cada nodo tenga el mismo detalle aparente.
  for (const id of ids) organ(k, id, part, { ...o, into: g, cell: 0.13 / s });
  k.part(part).hit.push(ell(at, [Math.max(0.3, (d.x * s) / 2), Math.max(0.3, (d.y * s) / 2), Math.max(0.3, (d.z * s) / 2)]));
  return g;
}

/** Vía de un circuito: conducto con flecha (estimula) o con barra (frena), y mensajeros que la recorren según `rate`. */
export function lane(k: Kit, part: string, pts: V3[], color: number, glyph: Glyph, o: { n?: number; r?: number; inhibit?: boolean; size?: number; line?: number } = {}): (rate: number, phase: number) => void {
  const p = path(pts);
  const v = new THREE.Vector3();
  const w = new THREE.Vector3();
  if (o.inhibit) {
    // Retroalimentación negativa: línea discontinua acabada en barra.
    const n = 26;
    const s = k.swarm(part, n, color, { geo: rodGeometry(), exact: true });
    for (let i = 0; i < n; i++) { p(i / n, v); p((i + 0.55) / n, w); rodBetween(s, i, v, w, 0.055); }
    p(1, v); p(0.96, w);
    const d = v.clone().sub(w).normalize();
    const m = k.mesh(part, k.own(new THREE.BoxGeometry(1.1, 0.16, 0.3)), color, { at: [v.x, v.y, v.z] });
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  } else {
    k.tube(part, pts, o.line ?? 0.055, color, { hit: false, seg: 50, radial: 6 });
    p(1, v); p(0.95, w);
    const d = v.clone().sub(w).normalize();
    const m = k.mesh(part, k.own(new THREE.ConeGeometry(0.24, 0.6, 14)), color, { at: [v.x, v.y, v.z] });
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d);
  }
  k.part(part).hit.push(...[0.35, 0.65].map((u) => { p(u, v); return ell([v.x, v.y, v.z], 0.32); }));
  const n = o.n ?? 12;
  const s = mol(k, part, n, glyph, color, { exact: true });
  return (rate, phase) => {
    for (let i = 0; i < n; i++) {
      if (i / n >= rate) { s.hide(i); continue; }
      const u = mod1(phase + ((i * 0.618) % 1));
      p(u, v);
      s.set(i, v.x + 0.12 * Math.sin(i * 3 + u * 9), v.y + 0.12 * Math.cos(i * 2 + u * 8), v.z + 0.28, o.size ?? 0.22, u * 4, i, 0);
    }
  };
}

const hormoneSignal: SceneBuilder = (k) => {
  k.view([0.06, 0.14, 1], 1.03);
  // Célula endocrina, vaso y célula diana con las dos vías: receptor de membrana (péptido) y receptor intracelular (esteroide).
  cell(k, 'secretoryCell', [-12, 1, -0.6], [3.4, 4, 2.4], 0xe8a2c8, { nucleus: 'secretoryNucleus', nr: 1.2, nc: [-12.8, -0.6, -0.2], organelles: false });
  const gran = k.swarm('secretoryGranules', 14, 0xffd98a, { geo: dot(k.q), exact: true });
  k.part('secretoryGranules').hit.push(ell([-10.6, 1.8, 0.8], [1.2, 1.2, 0.5]));
  const vp: V3[] = [[-6.4, 9, -0.4], [-6.8, 3, -0.2], [-6.4, -3, -0.2], [-6.8, -9, -0.4]];
  k.mesh('bloodH', k.own(openTube(vp, 1.7, 0.2, { gap: 2.5, seg: 40 })), COL.artery);
  k.part('bloodH').hit.push(cap(vp[0], vp[1], 1.6), cap(vp[1], vp[2], 1.6), cap(vp[2], vp[3], 1.6));
  const rc = redCells(k, 'redCellsH', 16, path(vp), 0.62, 0.7);
  // Célula diana cortada: membrana, citosol y núcleo grande.
  chamber(k, 'targetCell', [ell([6.4, 0, 0], [8.4, 8, 4.4])], 0.42, 0x8fc7dc, { z: -0.3, cell: 0.27 });
  chamber(k, 'targetNucleus', [ell([9.4, -1.8, -0.2], [3.4, 3.4, 2.4])], 0.3, COL.nucleus, { z: -0.1, cell: 0.17, minus: [cap([5.6, -2.6, 0], [7, -2.4, 0], 0.55)] });
  for (const st of [0, 1] as const) { const v = new THREE.Vector3(); k.tube('dnaH', Array.from({ length: 34 }, (_, i): V3 => { helixPoint(i, { x0: 7.2, rise: 0.135, r: 0.42, y: -1.2, z: 0.4 }, st, v); return [v.x, v.y, v.z]; }), 0.12, st ? 0x5fb0ff : 0xff8fa8, { seg: 80, radial: 7 }); }
  k.fuse('dnaH');
  // Receptor acoplado a proteína G y adenilato ciclasa en la membrana.
  const M: V3 = [-1.7, 2.6, 0];
  const rec = new THREE.Group();
  rec.position.set(...M);
  k.part('membraneReceptor', { hit: [ell(M, [1, 0.8, 0.7])], anchor: M }).group.add(rec);
  for (let i = 0; i < 7; i++) k.tube('membraneReceptor', [[-0.9, -0.6 + i * 0.2, 0.1 * (i % 2)], [0.9, -0.6 + i * 0.2 + 0.05, 0.1 * (i % 2)]], 0.13, i % 2 ? 0x9a78e8 : 0xb79cf2, { into: rec });
  k.blob('membraneReceptor', { add: [ell([-1.1, 0.75, 0], [0.5, 0.42, 0.42]), ell([-1.1, -0.75, 0], [0.5, 0.42, 0.42])] }, 0x9a78e8, { cell: 0.1, into: rec });
  const gp = k.swarm('gProtein', 3, 0xf0b254, { geo: dot(k.q), exact: true });
  k.part('gProtein').hit.push(ell([-0.2, 1.7, 0.4], 0.5));
  k.blob('adenylylCyclase', { add: [cap([-1.6, -1.3, 0], [-0.1, -1.4, 0], 0.62, 0.55), ell([0.5, -1.5, 0.1], [0.72, 0.62, 0.6])], blend: 0.3 }, 0x67c587, { cell: 0.12 });
  const nrG = new THREE.Group();
  k.part('nuclearReceptor').group.add(nrG);
  k.blob('nuclearReceptor', { add: [ell([0, 0, 0], [0.8, 0.62, 0.6]), ell([0.72, -0.35, 0], [0.42, 0.42, 0.4])], cut: [ell([-0.35, 0.62, 0.3], 0.36)], blend: 0.3 }, 0xe57a9a, { cell: 0.1, into: nrG });
  k.part('nuclearReceptor').hit.push(ell([3, -3.4, 0.6], [0.9, 0.7, 0.6]));
  const pka = k.ball('kinase', [3.4, 1.9, 0.5], [0.72, 0.58, 0.5], 0x5aa9e6);
  const pep = mol(k, 'peptideHormone', 22, 'dimer', 0xffd23f, { exact: true });
  const ste = mol(k, 'steroidHormone', 22, 'hex', 0xff9a5c, { exact: true });
  const camp = mol(k, 'secondMessengerP', 30, 'pent', 0x7ee0c8, { exact: true });
  k.part('secondMessengerP').hit.push(ell([1.8, 0.2, 0.7], [0.8, 0.8, 0.3]));
  const mr = k.swarm('mrnaH', 42, 0xf5b04c, { r: 0.13, exact: true });
  const newP = k.swarm('newProteinH', 16, 0xf2dc55, { r: 0.2, exact: true });
  const rib = k.swarm('ribosomeH', 4, 0xa9b7d8, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 4; i++) rib.set(i, 6.2 + i * 1.5, 4.6 - 0.3 * (i % 2), 0.4, [0.44, 0.36, 0.36]);
  k.part('ribosomeH').hit.push(cap([6.2, 4.6, 0.4], [10.6, 4.4, 0.4], 0.4));
  const v = new THREE.Vector3();
  const flow = path([[-9.2, 1.6, 0.6], [-7.6, 1.8, 0.8], [-6.6, 0.4, 0.9], [-5, 1.6, 0.8], [-3.2, 2.6, 0.4]]);
  const flowS = path([[-9.2, 1.6, 0.6], [-7.4, 1, 0.8], [-6.4, -1.4, 0.9], [-4, -2.6, 0.7], [-1.8, -3, 0.5], [2.3, -2.9, 0.8]]);
  return (f) => {
    const s = f.s as HormoneState | null;
    const ster = s?.p.hormoneClass === 'steroid';
    const bl = clamp01((s?.blood ?? 0.4) * 1.3);
    rc(f.t * 0.05, () => COL.rbc);
    for (let i = 0; i < 14; i++) { const u = mod1(f.t * 0.22 + i / 14); const y = -0.8 + ((i * 0.618) % 1) * 4; if (!ster && s) gran.set(i, -12 + u * 2.7, y * (1 - u * 0.4), 0.9, 0.26 * (u > 0.93 ? (1 - u) * 14 : 1)); else if (!s) gran.set(i, -11.4 + (i % 4) * 0.5, -0.6 + (i % 5) * 0.7, 0.9, 0.24); else gran.hide(i); }
    for (let i = 0; i < 22; i++) { const u = mod1(f.t * 0.12 + i * 0.618); const on = s && i / 22 < bl; if (on && !ster) { flow(u, v); pep.set(i, v.x, v.y + 0.3 * Math.sin(i * 2) * (1 - u), v.z, 0.27, u * 4, i, 0); } else pep.hide(i); if (on && ster) { flowS(u, v); ste.set(i, v.x, v.y + 0.3 * Math.sin(i * 2) * (1 - u), v.z, 0.27, u * 3, i, 0); } else ste.hide(i); }
    const b = clamp01(s?.bound ?? 0);
    rec.visible = true;
    rec.rotation.z = ster ? 0 : -0.16 * b;
    const act = ster ? 0 : b;
    // La subunidad α se separa y activa la ciclasa; βγ queda junto al receptor.
    const g = act > 0.12 ? ease(0.5 + 0.5 * Math.sin(f.t * 1.4)) : 0;
    gp.set(0, 0 + 0.3 * g, 1.7 - 2.4 * g, 0.45, [0.5, 0.42, 0.4]); gp.set(1, -0.1, 2.35, 0.4, [0.36, 0.42, 0.34]); gp.set(2, 0.45, 2.15, 0.4, [0.28, 0.32, 0.28]);
    const c2 = s?.second ?? 0;
    for (let i = 0; i < 30; i++) { if (i / 30 >= c2) { camp.hide(i); continue; } const u = mod1(f.t * 0.3 + i * 0.618); const w = wander(i, f.t, 0.6); camp.set(i, 0.8 + u * 3 + w[0], -1.4 + u * 3.2 + w[1], 0.8, 0.2, u * 5, i, 0); }
    pka.scale.set(0.72 * (1 + 0.12 * c2), 0.58 * (1 + 0.12 * c2), 0.5);
    const go = ster ? ease((b - 0.08) * 3) : 0;
    const pr = lin([3, -3.4, 0.6], [8.4, -2.2, 0.8], go);
    nrG.position.set(pr[0], pr[1], pr[2]);
    const m = clamp01(s?.mrna ?? 0);
    for (let i = 0; i < 42; i++) { const st = i % 3; const u = mod1(f.t * 0.09 + st / 3); const j = Math.floor(i / 3); if (s && m > 0.05 + st * 0.2) { const a = lin([8.6, -0.6, 0.9], [8.2, 4.8, 0.8], ease(u * 1.2)); mr.set(i, a[0] - 1 + j * 0.15, a[1] + 0.18 * Math.sin(j * 0.9 + f.t * 2), a[2], 1); } else mr.hide(i); }
    const e = clamp01(s?.effect ?? 0);
    for (let i = 0; i < 16; i++) { const u = mod1(f.t * 0.14 + i * 0.618); if (i / 16 < e) newP.set(i, 6 + (i % 4) * 1.5, 5.1 + u * 1.6, 0.9, 0.7 + 0.5 * Math.sin(u * 3)); else newP.hide(i); }
  };
};

/** Tramo de vaso que comunica los nodos de un circuito. */
const vessel = (k: Kit, id: string, pts: V3[], r = 0.9) => {
  k.mesh(id, k.own(openTube(pts, r, 0.14, { gap: 2.6, seg: Math.max(30, pts.length * 12) })), COL.artery);
  for (let i = 0; i < pts.length - 1; i++) k.part(id).hit.push(cap(pts[i], pts[i + 1], r));
  return path(pts);
};

const glucoseLoop: SceneBuilder = (k) => {
  k.view([0, 0.1, 1], 1.02);
  const V: V3[] = [[-13, -0.2, 0], [-6, 0.3, 0.2], [0, -0.1, 0.3], [6, 0.3, 0.2], [13, -0.2, 0]];
  const vp = vessel(k, 'bloodVesselL', V, 1.7);
  // Asas intestinales propias: tubo plegado reconocible.
  if (!k.real) gutLoops(k, 'intestineN', [-10.6, -6.9, 0], 2, 4.4, 5, 0.38);
  else realNode(k, 'intestineN', [{ id: 'smallIntestine' }, { id: 'colon' }], [-10.4, -7, 0], 5.6);
  node(k, 'pancreasN', ['pancreas'], [0.4, 6.2, 0], 7);
  node(k, 'liverN', ['liver'], [-8.6, 6.2, 0], 6.4);
  node(k, 'brainN', ['brain', 'cerebellum'], [9.6, 6.4, 0], 5.2);
  k.blob('muscleN', { add: [cap([4.2, -6.4, 0], [6, -6.2, 0], 0.4, 0.9), ell([8.2, -6, 0], [3, 1.6, 1.4]), cap([10.4, -6.2, 0], [12.4, -6.4, 0], 0.9, 0.4)], blend: 0.6 }, 0xc7544a, { cell: 0.2, stripes: 3, stripeAxis: 1 });
  k.ball('adiposeN', [1, -6.4, 0], [1.6, 1.4, 1.2], 0xffe08a);
  for (const [x, y, r] of [[2, -5.6, 0.8], [0, -7.2, 0.9], [2.1, -7.2, 0.7]]) k.ball('adiposeN', [x, y, 0.3], r, 0xffe9a8);
  const G = mol(k, 'glucoseP', 90, 'hex', COL.glucose, { exact: true });
  const rc = redCells(k, 'redCellsL', 20, vp, 0.5, 0.8);
  const ins = lane(k, 'insulinP', [[0.6, 4.4, 0.4], [1, 2.6, 0.8], [2.6, 0.4, 1.6], [6, -1.4, 1.6], [7.8, -4.2, 1]], 0x4fd0c0, 'dimer', { n: 16, size: 0.3 });
  const ins2 = lane(k, 'insulinP', [[-0.2, 4.4, 0.4], [-1.6, 2.4, 0.9], [-4.6, 2.6, 0.9], [-7.2, 4, 0.8]], 0x4fd0c0, 'dimer', { n: 12, size: 0.3 });
  const glu = lane(k, 'glucagonP', [[1, 7.6, 0.4], [-0.6, 9.2, 0.5], [-4.6, 9.4, 0.5], [-7.4, 8, 0.7]], 0xd87af0, 'tetra', { n: 12, size: 0.3 });
  const gin = path([[-10.6, -4.6, 0.6], [-10.2, -2.6, 0.9], [-9.4, -0.6, 1.2]]);
  const gm = path([[6.4, 0, 1.2], [7.4, -2.4, 1.2], [8, -5, 1.2]]);
  const gl = path([[-6.6, 0.4, 1.3], [-7.2, 2.6, 1.2], [-8, 5, 1.6]]);
  const gb = path([[8, 0.6, 1.2], [8.8, 2.6, 1], [9.2, 5, 1.2]]);
  const st = mol(k, 'glycogenP', 26, 'hex', 0xffce8a, { exact: true });
  k.part('glycogenP').hit.push(ell([-9.4, 6.4, 2.4], [1, 0.7, 0.3]));
  const gt = k.swarm('glut4P', 10, 0x5aa9e6, { geo: dot(k.q), exact: true });
  k.part('glut4P').hit.push(ell([7.6, -4.6, 1.2], [0.8, 0.3, 0.3]));
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as GlucoseState | null;
    const g = s?.g ?? 90;
    rc(f.t * 0.04, () => COL.rbc);
    const n = Math.round(clamp01(g / 260) * 50);
    const mus = clamp01(0.12 + Math.max(0, s?.x ?? 0) * 0.6);
    const store = (s?.x ?? 0) > 0.15 ? 1 : (s?.glu ?? 1) > 0.8 ? -1 : 0;
    for (let i = 0; i < 90; i++) {
      if (i < 50) { if (i < n) { vp(mod1(f.t * 0.045 + i * 0.618), v); const a = i * 2.4; const r = 1.1 * Math.sqrt((i * 0.37) % 1); G.set(i, v.x, v.y + Math.cos(a) * r, v.z + 0.3 + Math.abs(Math.sin(a)) * r * 0.8, 0.26, i, f.t, 0); } else G.hide(i); continue; }
      const j = i - 50;
      const q = j % 4;
      const u = mod1(f.t * 0.18 + j * 0.618);
      const t = j / 40;
      const show = q === 0 ? t < clamp01((s?.gut ?? 0) / 40) : q === 1 ? t < mus : q === 2 ? store !== 0 && t < 0.7 : t < 0.5;
      if (!show || !s) { G.hide(i); continue; }
      (q === 0 ? gin : q === 1 ? gm : q === 2 ? gl : gb)(q === 2 && store < 0 ? 1 - u : u, v);
      G.set(i, v.x + 0.2 * Math.sin(j), v.y, v.z, 0.26, u * 4, j, 0);
    }
    const ph = s?.ph ?? 0;
    const I = clamp01((s?.ins ?? 8) / 70);
    ins(I, ph * 0.16); ins2(I, ph * 0.18);
    glu(clamp01(((s?.glu ?? 0.9) - 0.25) / 1.4), f.t * 0.12);
    // Con insulina, más transportadores GLUT4 llegan a la membrana del músculo.
    for (let i = 0; i < 10; i++) { const on = i / 10 < 0.1 + 0.9 * clamp01(s?.x ?? 0.1); gt.set(i, 5.6 + i * 0.55, on ? -4.62 - 0.06 * Math.abs(i - 4.5) : -5.8, on ? 1.05 : 1.35, [0.2, on ? 0.32 : 0.2, 0.2]); }
    const gy = clamp01((s?.gly ?? 90) / 130);
    for (let i = 0; i < 26; i++) { if (i / 26 < gy) { const a = i * 1.1; st.set(i, -9.4 + Math.cos(a) * (0.2 + i * 0.045), 6.4 + Math.sin(a) * (0.2 + i * 0.032), 2.5, 0.2); } else st.hide(i); }
  };
};

/** Eje de tres niveles: hipotálamo, hipófisis y glándula, con retroalimentación. */
const axisLoop = (stress: boolean): SceneBuilder => (k) => {
  k.view([0, 0.08, 1], 1.02);
  if (k.real) realNode(k, 'headN', [{ id: 'node.hemisphere', color: 0xe3a59c, tones: [0xf3e4d6, 0xd9b08a] }], [-0.8, 7.7, -2.2], 11);
  else k.blob('headN', { add: [ell([-0.6, 7.2, -1.6], [5.4, 3.2, 2])], shape: (d, _x, _y, z) => Math.max(d, z + 1) }, 0xf1b6b0, { cell: 0.26, cap: 0xf7d2cc });
  k.ball('hypothalamusN', [0, 7.4, 0], [1.6, 1.1, 0.9], 0xe58a5c);
  k.tube('hypothalamusN', [[0, 6.6, 0], [0, 5.7, 0]], 0.26, 0xe58a5c, { hit: false });
  k.blob('pituitaryN', { add: [ell([-0.6, 4.7, 0], [0.95, 0.85, 0.7]), ell([0.75, 4.75, 0], [0.62, 0.72, 0.6])], blend: 0.15 }, 0xf0b254, { cell: 0.11 });
  const l1 = lane(k, stress ? 'crhP' : 'trhP', [[-0.8, 6.8, 0.8], [-1.2, 6, 0.9], [-0.9, 5.3, 0.8]], 0xff8fb0, 'tetra', { n: 9, size: 0.19 });
  const lanes: Array<(s: AxisState | null) => void> = [(s) => l1(clamp01((s?.a ?? 1) / 2.4), (s?.ph ?? 0) * 0.6)];
  if (!stress) {
    k.blob('thyroidN', { add: [ell([-1.5, -0.6, 0], [1, 1.9, 0.75]), ell([1.5, -0.6, 0], [1, 1.9, 0.75]), cap([-1, -1.2, 0.2], [1, -1.2, 0.2], 0.5)], blend: 0.5 }, 0xc2553f, { cell: 0.15 });
    k.tube('tracheaN', [[0, 1.8, -0.8], [0, -4, -0.8]], 0.75, 0xe8ded0, { seg: 40, radial: 14 });
    // Células de destino con mitocondrias.
    for (const [x, y, i] of [[7.4, -4.4, 0], [10.6, -2.4, 1], [10.2, -6.4, 2]]) cell(k, 'bodyCellsN', [x, y, 0], [1.9, 1.7, 1.3], [0x8fc7dc, 0xa8d8b0, 0xe8b48a][i], { nr: 0.6, seed: i + 3 });
    const hot = k.swarm('heatN', 24, 0xff9a5c, { r: 0.14, exact: true, glow: 0.4 });
    k.part('heatN', { fixed: true }).hit.push(ell([9, 0.2, 0.6], [1.4, 0.5, 0.4]));
    const l2 = lane(k, 'tshP', [[-0.8, 3.9, 0.6], [-2.4, 3, 0.8], [-2.6, 1.8, 0.8], [-1.8, 1.2, 0.7]], 0xf0a83c, 'dimer', { n: 12, size: 0.28 });
    const l3 = lane(k, 't4P', [[2.6, -0.8, 0.7], [4.6, -1, 0.9], [6, -2.6, 0.9], [7, -3.4, 0.9]], 0x5fb0ff, 'hex', { n: 16, size: 0.28 });
    const fb1 = lane(k, 'feedbackN', [[2.4, 0.8, 0.6], [5, 2, 0.6], [4.6, 4.4, 0.6], [1.9, 4.7, 0.6]], 0xe05a6a, 'hex', { n: 8, inhibit: true, size: 0.22 });
    const fb2 = lane(k, 'feedbackN', [[2.8, 0.4, 0.6], [6.6, 2.4, 0.6], [5.6, 7, 0.6], [2.2, 7.4, 0.6]], 0xe05a6a, 'hex', { n: 8, inhibit: true, size: 0.22 });
    const cold = k.swarm('coldSignal', 12, 0x9fdcff, { geo: dot(k.q), exact: true });
    k.part('coldSignal').hit.push(ell([-5.6, 8.6, 0.6], [1, 0.8, 0.4]));
    lanes.push((s) => {
      const c = s?.c ?? 1;
      l2(clamp01((s?.b ?? 1) / 2.4), (s?.ph ?? 0) * 0.35);
      l3(clamp01(c / 1.8), (s?.ph ?? 0) * 0.3);
      const on = !s || s.p.feedback !== false;
      fb1(on ? clamp01(c / 1.8) : 0, (s?.ph ?? 0) * 0.3); fb2(on ? clamp01(c / 1.8) : 0, (s?.ph ?? 0) * 0.25);
      const dr = clamp01(Number(s?.p.coldDrive ?? 1) / 2);
      for (let i = 0; i < 12; i++) { const u = mod1((s?.ph ?? 0) * 0.3 + i / 12); if (s && i / 12 < dr) cold.set(i, -7 + u * 5.2, 9.2 - u * 1.6 + 0.4 * Math.sin(i), 0.8, 0.17); else cold.hide(i); }
      for (let i = 0; i < 24; i++) { const u = mod1((s?.ph ?? 0) * 0.35 + i * 0.618); if (i / 24 < clamp01((0.6 + 0.4 * c) / 1.6)) hot.set(i, 6.4 + (i % 8) * 0.65, -1.2 + u * 3, 0.8, 1 - u); else hot.hide(i); }
    });
  } else {
    // Suprarrenal cortada: corteza y médula por separado, sobre el riñón.
    if (k.real) realNode(k, 'kidneyA', [{ id: 'node.kidney', color: 0x9a4236 }], [0.4, -7.4, -0.4], 6.6);
    else k.blob('kidneyA', { add: [ell([0, -7, 0], [2.7, 3, 1.5])], cut: [ell([2.6, -7, 0], [1, 1.2, 1.4])], blend: 0.5 }, 0xa04438, { cell: 0.24 });
    chamber(k, 'adrenalCortexN', [ell([-0.2, -2.6, 0], [3, 1.6, 1.3]), ell([-1.2, -1.8, 0], [1.4, 1.3, 1])], 0.62, 0xf0b254, { z: 0.1, cell: 0.16, blend: 0.6 });
    k.blob('adrenalMedullaN', { add: [ell([-0.2, -2.6, 0], [2.1, 0.78, 0.7])] }, 0xb0504a, { cell: 0.13 });
    if (k.real) realNode(k, 'heartN', [{ id: 'heart' }], [8, -0.6, 0], 4.2);
    else k.blob('heartN', { add: [cap([7.6, 0.2, 0], [8.7, -1.8, 0.2], 1.4, 0.5), ell([8.4, 0.4, 0], [1.2, 1, 0.9])], blend: 0.4 }, 0xc2413f, { cell: 0.15 });
    node(k, 'liverN', ['liver'], [8, -5.8, 0], 5);
    k.tube('sympatheticN', [[-2, 7.2, 0.6], [-6, 5.6, 0.4], [-6.4, 1, 0.4], [-3.4, -1.8, 0.5], [-1.8, -2.4, 0.6]], 0.13, 0xf2c84b);
    const l2 = lane(k, 'acthP', [[-0.8, 3.9, 0.6], [-2.6, 2.6, 0.8], [-2.4, 0.6, 0.8], [-1.4, -0.6, 0.9]], 0xf0a83c, 'dimer', { n: 12, size: 0.28 });
    const l3 = lane(k, 'cortisolP', [[2.8, -3, 0.8], [4.6, -3.8, 0.9], [6, -5, 1.2]], 0x5fb0ff, 'hex', { n: 16, size: 0.28 });
    const l4 = lane(k, 'adrenalineP', [[2, -2.2, 0.9], [4.4, -1.6, 0.9], [6.4, -0.6, 0.9]], 0xff5a5a, 'star', { n: 14, size: 0.27 });
    const fb1 = lane(k, 'feedbackN', [[2.6, -1.4, 0.6], [5.2, 1.8, 0.6], [4.6, 4.2, 0.6], [1.9, 4.7, 0.6]], 0xe05a6a, 'hex', { n: 8, inhibit: true, size: 0.22 });
    const fb2 = lane(k, 'feedbackN', [[3, -1.6, 0.6], [6.8, 2.2, 0.6], [5.6, 7, 0.6], [2.2, 7.4, 0.6]], 0xe05a6a, 'hex', { n: 8, inhibit: true, size: 0.22 });
    const sp = k.swarm('impulse', 10, 0xfff07a, { r: 0.18, exact: true, glow: 0.8 });
    const np = path([[-2, 7.2, 0.7], [-6, 5.6, 0.5], [-6.4, 1, 0.5], [-3.4, -1.8, 0.6], [-1.8, -2.4, 0.7]]);
    const v = new THREE.Vector3();
    const hg = k.parts.get('heartN')!.group;
    lanes.push((s) => {
      const c = s?.c ?? 1;
      const a = clamp01(s?.fast ?? 0.1);
      l2(clamp01((s?.b ?? 1) / 3), (s?.ph ?? 0) * 0.35);
      l3(clamp01(c / 2.2), (s?.ph ?? 0) * 0.3);
      l4(a, (s?.ph ?? 0) * 0.9);
      const on = !s || s.p.feedback !== false;
      fb1(on ? clamp01(c / 2.2) : 0, (s?.ph ?? 0) * 0.3); fb2(on ? clamp01(c / 2.2) : 0, (s?.ph ?? 0) * 0.25);
      for (let i = 0; i < 10; i++) { const u = mod1((s?.ph ?? 0) * 1.1 + i / 10); if (s && i / 10 < a) { np(u, v); sp.set(i, v.x, v.y, v.z, 1); } else sp.hide(i); }
      const b = 1 + (0.05 + 0.07 * a) * Math.pow(Math.max(0, Math.sin((s?.ph ?? 0) * (6 + 8 * a))), 3);
      hg.scale.setScalar(b); hg.position.set(8 * (1 - b), -0.6 * (1 - b), 0);
    });
  }
  return (f) => { for (const l of lanes) l(f.s as AxisState | null); };
};

const waterLoop: SceneBuilder = (k) => {
  k.view([0, 0.08, 1], 1.02);
  k.ball('hypothalamusN', [-1.6, 7.8, 0], [1.7, 1.1, 0.9], 0xe58a5c);
  k.blob('pituitaryN', { add: [ell([-2.1, 5.2, 0], [0.8, 0.8, 0.7]), ell([-0.9, 5.2, 0], [0.8, 0.95, 0.7])], blend: 0.15 }, 0xf0b254, { cell: 0.11 });
  k.tubes('adhNeurons', [-0.35, 0, 0.35].map((d) => ({ pts: [[-1.6 + d, 7.6, 0.8], [-1.2 + d * 0.5, 6.3, 0.6], [-0.9 + d * 0.6, 5.2, 0.75]] as V3[], r: 0.08 })), 0xf2c84b);
  const vp = vessel(k, 'bloodVesselL', [[-13, 1, 0], [-6, 1.4, 0.2], [0, 1, 0.3], [6, 1.4, 0.2], [13, 1, 0]], 1.5);
  if (k.real) realNode(k, 'adrenalN', [{ id: 'node.adrenal', color: 0xe0a24c }], [7.4, 6.2, 0], 3.8);
  else k.blob('adrenalN', { add: [ell([7.6, 6, 0], [2.2, 1.1, 1]), ell([6.8, 6.7, 0], [1.1, 1, 0.8])], blend: 0.5 }, 0xf0b254, { cell: 0.15 });
  if (!kidneyNode(k, [-8.4, -5.4, 0], 7.6, 'kidneyPyramids')) { chamber(k, 'kidneyN', [ell([-8.4, -5.4, 0], [2.6, 3.5, 1.6])], 0.75, 0xa8503f, { z: 0.1, cell: 0.2, minus: [ell([-5.7, -5.4, 0], [0.9, 1.1, 1.6])] });
  for (let i = 0; i < 5; i++) { const a = 1.9 + i * 0.62; k.mesh('kidneyPyramids', k.own(new THREE.ConeGeometry(0.62, 1.5, 14)), 0xd97a66, { at: [-8 + Math.cos(a) * 1.25, -5.4 + Math.sin(a) * 1.9, 0], rot: [0, 0, a + Math.PI / 2 + Math.PI] }); }
  k.part('kidneyPyramids').hit.push(ell([-8.7, -5.4, 0.3], [0.7, 1.6, 0.4])); }
  // Conducto colector ampliado: acuaporinas en la membrana.
  k.mesh('collectingDuctN', k.own(openTube([[2, -2.6, 0], [2.3, -6, 0], [2, -9.6, 0]], 1.9, 0.5, { gap: 2.6, seg: 30 })), 0xf3c7a4);
  k.part('collectingDuctN').hit.push(cap([2, -3, -0.4], [2, -9.2, -0.4], 1.8));
  k.tube('zoomLine', [[-6.2, -5, 0.6], [-3, -4.2, 0.6], [0, -4.4, 0.6]], 0.04, 0x8fa6c4, { hit: false });
  k.part('zoomLine', { fixed: true });
  const aq = k.swarm('aquaporinN', 14, 0x5aa9e6, { geo: dot(k.q), exact: true });
  k.part('aquaporinN').hit.push(cap([3.6, -4, 0.9], [3.6, -8, 0.9], 0.3));
  const wt = mol(k, 'waterP', 110, 'water', COL.water, { exact: true });
  const naM = mol(k, 'sodiumIon', 70, 'ion', COL.na, { exact: true });
  const rc = redCells(k, 'redCellsL', 16, vp, 0.48, 0.7);
  const adh = lane(k, 'adhP', [[-0.8, 4.4, 0.6], [-0.6, 2.8, 0.9], [-1.4, 0.8, 1.6], [-0.4, -1.6, 1.4], [1.4, -3.2, 1.6]], 0x4fd0c0, 'pent', { n: 16, size: 0.27 });
  const ald = lane(k, 'aldosteroneP', [[7.2, 4.8, 0.6], [6.4, 2.6, 0.9], [5.6, 0.2, 1.6], [4.4, -2.4, 1.2], [3.4, -3.6, 1]], 0xff9a5c, 'hex', { n: 14, size: 0.27 });
  k.blob('glassN', { add: [cap([-11, 6, 0], [-11, 9, 0], 1, 1.25)], shape: (d, _x, y) => Math.max(d, 5.6 - y, y - 9.2, y > 6 ? -(d + 0.16) : -1) }, 0xbfe6f4, { cell: 0.13, op: 0.5 });
  const drink = path([[-11, 7.6, 0.4], [-9.4, 6, 0.8], [-9.6, 3.4, 1], [-8.4, 1.8, 1.2]]);
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as WaterState | null;
    const osm = s ? s.na / s.w : 287;
    rc(f.t * 0.04, () => COL.rbc);
    const A = clamp01(s?.adh ?? 0.4);
    adh(A, (s?.ph ?? 0) * 0.35);
    ald(clamp01(s?.aldo ?? 0.4), (s?.ph ?? 0) * 0.25);
    for (let i = 0; i < 14; i++) { const on = i / 14 < A; const y = -3.4 - i * 0.4; const sd = i % 2 ? 1 : -1; aq.set(i, 2.1 + sd * (on ? 1.55 : 1.62), y, on ? 1.05 : 0.6, on ? [0.3, 0.2, 0.2] : 0.15); }
    // Proporción visible: más Na+ por agua cuando sube la osmolalidad.
    const nN = Math.round(18 * clamp01(0.5 + (osm - 287) / 24) + 4);
    const urine = clamp01((s?.urine ?? 0.05) / 0.3);
    for (let i = 0; i < 110; i++) {
      if (i < 46) { vp(mod1(f.t * 0.04 + i * 0.618), v); const a = i * 2.4; const r = Math.sqrt((i * 0.37) % 1) * 1; wt.set(i, v.x, v.y + Math.cos(a) * r, v.z + 0.4 + Math.abs(Math.sin(a)) * r * 0.7, i / 46 < clamp01(0.75 - (osm - 287) / 40) ? 0.17 : 0, i, 0, 0); } else if (i < 60) { const u = mod1(f.t * 0.2 + i / 14); if (s && (i - 46) / 14 < clamp01(Number(s.p.waterIntake ?? 0.1) * 3 + (s.thirst ?? 0) * 0.2)) { drink(u, v); wt.set(i, v.x + 0.15 * Math.sin(i), v.y, v.z, 0.2, u, 0, 0); } else wt.hide(i); } else {
        const j = i - 60;
        const u = mod1(f.t * 0.16 + j * 0.618);
        const back = j / 50 < A * 0.92;
        const y = -2.8 - u * 6.6;
        const out = back && u > 0.3 + (j % 5) * 0.1 ? ease((u - 0.3 - (j % 5) * 0.1) * 4) : 0;
        const sd = j % 2 ? 1 : -1;
        const sz = back || u < 0.6 || j / 50 < A * 0.92 + 0.08 + urine ? 0.19 : 0;
        wt.set(i, 2.15 + sd * (0.2 + 0.5 * ((j * 0.37) % 1) + out * 2.6), out > 0 ? -2.8 - (0.3 + (j % 5) * 0.1) * 6.6 : y, 0.9, sz, u * 4, j, 0);
      }
    }
    for (let i = 0; i < 70; i++) { if (i < 34) { if (i < nN) { vp(mod1(f.t * 0.04 + i * 0.618 + 0.31), v); const a = i * 2.1; const r = Math.sqrt((i * 0.61) % 1); naM.set(i, v.x, v.y + Math.cos(a) * r, v.z + 0.6 + Math.abs(Math.sin(a)) * r * 0.7, 0.19); } else naM.hide(i); } else { const j = i - 34; const u = mod1(f.t * 0.14 + j * 0.618); const back = j / 36 < clamp01(0.3 + 0.7 * (s?.aldo ?? 0.4)); const o = back && u > 0.45 ? ease((u - 0.45) * 4) : 0; naM.set(i, 2.1 + (j % 2 ? 1 : -1) * (0.3 + o * 2.4), o > 0 ? -2.8 - 0.45 * 6.6 - (j % 4) * 0.5 : -2.8 - u * 6.6, 1.1, 0.16); } }
  };
};

const calciumLoop: SceneBuilder = (k) => {
  k.view([0, 0.08, 1], 1.02);
  const vp = vessel(k, 'bloodVesselL', [[-13, 0, 0], [-6, 0.4, 0.2], [0, 0, 0.3], [6, 0.4, 0.2], [13, 0, 0]], 1.6);
  k.blob('thyroidN', { add: [ell([-1.4, 6.4, 0], [1, 1.9, 0.75]), ell([1.4, 6.4, 0], [1, 1.9, 0.75]), cap([-1, 5.8, 0.2], [1, 5.8, 0.2], 0.5)], blend: 0.5 }, 0xc2553f, { cell: 0.15 });
  for (const [x, y] of [[-1.5, 7.5], [1.5, 7.5], [-1.5, 5.4], [1.5, 5.4]]) k.ball('parathyroidN', [x, y, 0.72], [0.36, 0.46, 0.3], 0xffd98a);
  if (k.real) realNode(k, 'boneN', [{ id: 'femur.compact', look: 'bone', color: 0xe9dcc0, tones: [0xf6ecd8, 0xf6ecd8] }, { id: 'femur.spongy', look: 'bone', color: 0xd9a896 }, { id: 'femur.marrow', color: 0xf0cc70 }], [-9.8, -6, 0], 9.4);
  else k.blob('boneN', { add: [cap([-11.6, -4.4, 0], [-7.6, -7.6, 0], 0.75), ell([-12, -4.6, 0], 1.05), ell([-11.4, -3.6, 0], 1), ell([-7.2, -7.4, 0], 1.1), ell([-7.6, -8.4, 0], 1)], blend: 0.5 }, 0xf1e6c8, { cell: 0.2 });
  if (!k.real) gutLoops(k, 'intestineN', [0, -6.8, 0], 1.9, 4.2, 5, 0.38);
  else realNode(k, 'intestineN', [{ id: 'smallIntestine' }, { id: 'colon' }], [0, -7, 0], 5.6);
  if (!kidneyNode(k, [9.4, -6, 0], 6.8)) chamber(k, 'kidneyN', [ell([9.4, -6, 0], [2.3, 3.1, 1.5])], 0.7, 0xa8503f, { z: 0.1, cell: 0.2, minus: [ell([7, -6, 0], [0.8, 1, 1.5])] });
  const ca = mol(k, 'calciumIon', 90, 'cube', COL.ca, { exact: true });
  const rc = redCells(k, 'redCellsL', 16, vp, 0.5, 0.7);
  const p1 = lane(k, 'pthP', [[-2, 5.2, 0.9], [-4, 3, 0.9], [-6.6, 1.4, 1.5], [-8.6, -1.6, 1.4], [-9.8, -4, 1]], 0xd87af0, 'dimer', { n: 14, size: 0.27 });
  const p2 = lane(k, 'pthP', [[2, 5.2, 0.9], [4.4, 3, 0.9], [7, 1.2, 1.5], [8.6, -1.4, 1.4], [9.2, -3.2, 1.2]], 0xd87af0, 'dimer', { n: 12, size: 0.27 });
  const vd = lane(k, 'calcitriolP', [[7.2, -7.2, 0.8], [4.8, -7.6, 0.8], [3.2, -6.4, 0.8]], 0xffb04a, 'hex', { n: 10, size: 0.27 });
  const ct = lane(k, 'calcitoninP', [[-2.4, 6.6, 0.9], [-6.8, 5.8, 0.9], [-10.6, 1, 1.3], [-11, -2.4, 0.9]], 0x4fd0c0, 'tetra', { n: 10, size: 0.27 });
  const fb = path([[-9.2, -5.4, 1.2], [-7.6, -3, 1.4], [-6.4, -0.4, 1.4]]);
  const fg = path([[0.6, -4.2, 0.9], [0.4, -2.6, 1.2], [0.2, -0.6, 1.4]]);
  const fk = path([[7.4, 0, 1.4], [8.4, -2.6, 1.3], [9, -5, 1], [7.4, -7, 0.8], [6.6, -10, 0.6]]);
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as CalciumState | null;
    rc(f.t * 0.04, () => COL.rbc);
    const c = clamp01(((s?.ca ?? 9.5) - 5) / 8);
    for (let i = 0; i < 90; i++) {
      if (i < 48) { if (i / 48 < c) { vp(mod1(f.t * 0.04 + i * 0.618), v); const a = i * 2.4; const r = Math.sqrt((i * 0.37) % 1) * 1.05; ca.set(i, v.x, v.y + Math.cos(a) * r, v.z + 0.4 + Math.abs(Math.sin(a)) * r * 0.7, 0.22, f.t + i, i, 0); } else ca.hide(i); continue; }
      const j = i - 48;
      const q = j % 3;
      const flow = q === 0 ? (s?.fb ?? 0) * 3 : q === 1 ? (s?.fg ?? 0.3) * 1.6 : Math.abs(s?.fk ?? 0.3) * 1.6;
      const u = mod1((s?.ph ?? 0) * 0.32 + j * 0.618);
      if (!s || Math.floor(j / 3) / 14 >= clamp01(Math.abs(flow) + (q === 0 ? 0.06 : 0))) { ca.hide(i); continue; }
      (q === 0 ? fb : q === 1 ? fg : fk)(q === 0 && flow < 0 ? 1 - u : u, v);
      ca.set(i, v.x + 0.2 * Math.sin(j), v.y, v.z, 0.22, u * 5, j, 0);
    }
    const ph = (s?.ph ?? 0) * 0.3;
    p1(clamp01((s?.pth ?? 1) / 2.2), ph); p2(clamp01((s?.pth ?? 1) / 2.2), ph); vd(clamp01((s?.vitd ?? 1) / 1.8), ph); ct(clamp01((s?.ct ?? 0.2) / 1.5), ph);
  };
};

export const SCENES: Record<string, SceneBuilder> = { hormoneSignal, glucoseLoop, thyroidLoop: axisLoop(false), stressLoop: axisLoop(true), waterLoop, calciumLoop };
export const MODELS: Record<string, readonly ModelPack[]> = {
  glucoseLoop: ['viscera', 'brain'], thyroidLoop: ['organs'], stressLoop: ['viscera', 'vessels', 'organs'], waterLoop: ['organs'], calciumLoop: ['viscera', 'organs'],
};
