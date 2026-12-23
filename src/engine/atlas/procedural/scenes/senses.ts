/** Órganos de los sentidos: ojo, retina, oído, órgano de Corti, vestíbulo, papila gustativa, epitelio olfatorio y piel sensible. */
import * as THREE from 'three';
import { EYE, greenwoodPosition, type ChemState, type EarState, type EyeState, type SomaState, type VestState } from '../../../../simulation/atlas-models/neuro';
import type { SceneBuilder } from '..';
import { chamber, clamp01, COL, decor, ease, lin, mix, mod1, mol, openTube, path, rodBetween, rodGeometry, tileGeometry } from '../bio';
import { cachedGeometry, dot, cap, ell, sphere, tubeGeometry, type Kit, type V3 } from '../kit';

const TAU = Math.PI * 2;
/** 1 mm del ojo = 0,4 unidades; plano principal del ojo reducido en x = −2,2. */
const MM = 0.4;
const PX = -2.2;

const eye: SceneBuilder = (k) => {
  k.view([-0.12, 0.3, 1], 1.02, ['lightRays']);
  const R = 4.6 / 0.4 * 0.4;
  const Z = 0.12;
  const C: V3 = [0.02, 0, 0];
  const front = ell([-4.6, 0, 0], [1.9, 2.5, 2.5]);
  chamber(k, 'sclera', [ell(C, R + 0.45)], 0.3, 0xf6f1e4, { z: Z, cell: 0.17, minus: [front, cap([4, -0.9, 0], [6, -1.2, 0], 0.55)] });
  chamber(k, 'choroid', [ell(C, R + 0.2)], 0.24, 0x8a3f3a, { z: Z, cell: 0.12, minus: [ell([-4.4, 0, 0], [2.6, 3, 3]), cap([4, -0.9, 0], [6, -1.2, 0], 0.55)] });
  chamber(k, 'retina', [ell(C, R)], 0.25, 0xf0b060, { z: Z, cell: 0.115, minus: [ell([-4.6, 0, 0], [4.4, 5, 5]), cap([4, -0.9, 0], [6, -1.2, 0], 0.4)] });
  chamber(k, 'cornea', [ell([-2.9, 0, 0], [2.55, 2.75, 2.75])], 0.24, 0xa8dcf0, { z: Z, cell: 0.1, holes: [{ k: 'box', c: [0.2, 0, 0], h: [3.4, 4, 4] }], op: 0.62 });
  k.ball('fovea', [4.42, 0.1, -0.1], [0.12, 0.42, 0.42], 0xd9803a);
  k.mesh('opticNerve', k.own(openTube([[4.5, -1, 0], [6, -1.5, 0], [8.4, -2.1, -0.2]], 0.66, 0.2, { gap: 2.6, seg: 20 })), 0xf2dcae);
  k.tubes('opticNerve', [-0.24, 0, 0.24].map((d) => ({ pts: [[4.4, -0.95 + d, 0], [6, -1.5 + d, 0], [8.4, -2.1 + d, -0.2]] as V3[], r: 0.11 })), 0xf2c84b, { hit: false, outline: false });
  k.part('opticNerve').hit.push(cap([5, -1.2, 0], [8.2, -2, 0], 0.6));
  k.part('vitreous', { fixed: true, hit: [ell([1.4, 1.4, -0.6], [1, 1, 0.8])], anchor: [1.4, 1.8, 0] });
  k.ball('vitreous', [0.9, 0, -0.1], [3.4, 4, 3.6], 0xbfe6f4, { op: 0.16, hit: false });
  k.part('aqueous', { fixed: true, hit: [ell([-3.9, 0.9, 0], [0.3, 0.6, 0.4])], anchor: [-4, 1, 0] });
  k.blob('ciliaryBody', { add: [ell([-2.5, 3.1, 0], [0.75, 0.6, 0.5]), ell([-2.5, -3.1, 0], [0.75, 0.6, 0.5])], shape: (_d, x, y, z) => { const r = Math.hypot(y, z); return Math.max(Math.hypot((x + 2.5) / 0.85, (r - 3.15) / 0.62) - 1 + 0.12 * Math.sin(Math.atan2(z, y) * 22), z - Z) * 0.6; } }, 0xb8685c, { cell: 0.1, stripes: 6 });
  // El anillo completo del cuerpo ciliar necesita su propia caja: se añade con volúmenes por detrás del corte.
  for (let i = 1; i < 8; i++) { const a = Math.PI / 2 + (i / 8) * Math.PI; k.ball('ciliaryBody', [-2.5, Math.sin(a) * 3.15, Math.cos(a) * 3.15], [0.62, 0.62, 0.62], 0xb8685c, { hit: false, outline: false }); }
  const lens = new THREE.Group();
  lens.position.set(-2.35, 0, 0);
  k.part('lens', { hit: [ell([-2.35, 0, 0], [0.75, 1.75, 1.6])] }).group.add(lens);
  k.mesh('lens', k.own((() => { const g = new THREE.SphereGeometry(1, 32, 24, 0, TAU); return g; })()), 0xe9f6d8, { op: 0.72, into: lens });
  const zon = k.swarm('zonules', 22, 0xf6f0dc, { geo: rodGeometry(), exact: true, outline: false });
  k.part('zonules').hit.push(cap([-2.4, 1.9, 0.1], [-2.5, 2.7, 0.1], 0.14));
  // Iris: dos secciones a los lados de la pupila más el anillo posterior.
  const iris = new THREE.Group();
  iris.position.set(-3.25, 0, 0);
  k.part('iris', { hit: [cap([-3.25, 1.2, 0], [-3.1, 2.5, 0], 0.16), cap([-3.25, -1.2, 0], [-3.1, -2.5, 0], 0.16)] }).group.add(iris);
  const ring = (rin: number) => { const g = new THREE.RingGeometry(rin, 2.7, 40, 3, Math.PI / 2, Math.PI); g.rotateY(Math.PI / 2); return g; };
  const irisM = k.mesh('iris', k.own(ring(1)), 0x4f8fb0, { into: iris, outline: false });
  const edges = [1, -1].map((s) => k.mesh('iris', k.own(new THREE.CapsuleGeometry(0.13, 1, 4, 8)), 0x4f8fb0, { into: iris, at: [0, s * 1.8, 0.05] }));
  k.part('pupil', { fixed: true, hit: [ell([-3.3, 0, 0.1], [0.12, 0.5, 0.3])], anchor: [-3.3, 0, 0.1] });
  // Objeto y rayos. La distancia real no cabe en la vista: el objeto es un símbolo y la distancia está en el parámetro.
  const OX = -10.5;
  k.part('objectE', { fixed: true });
  k.rod('objectE', [OX, -2, 0], [OX, 1.2, 0], 0.12, 0x7ed08a, { hit: true });
  k.mesh('objectE', k.own(new THREE.ConeGeometry(0.42, 1, 14)), 0x7ed08a, { at: [OX, 1.7, 0] });
  const rays = k.swarm('lightRays', 9, 0xfff3a0, { geo: rodGeometry(), exact: true, outline: false, glow: 0.7 });
  const photons = k.swarm('lightRays', 24, 0xffffff, { r: 0.1, exact: true, outline: false, glow: 0.8 });
  k.part('lightRays', { fixed: true }).hit.push(cap([-8, 0, 0.2], [-6.6, 0, 0.2], 0.2));
  const blur = k.ball('retinalImage', [4.35, 0, 0.12], [0.1, 0.2, 0.2], 0xfff3a0, { glow: 0.8, outline: false });
  const sig = k.swarm('impulse', 8, 0xfff07a, { r: 0.14, exact: true, glow: 0.8, outline: false });
  const nerve = path([[4.4, 0.2, 0.15], [4.35, -0.7, 0.15], [5.2, -1.3, 0.25], [8.4, -2.1, 0.1]]);
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const D = new THREE.Vector3();
  let last = -1;
  return (f) => {
    const s = f.s as EyeState | null;
    const pup = ((s?.pupil ?? 3.5) / 2) * MM * 1.25;
    if (Math.abs(pup - last) > 0.01) {
      last = pup;
      const p = irisM.geometry.getAttribute('position');
      for (let j = 0; j <= 3; j++) for (let i = 0; i <= 40; i++) { const r = pup + (2.7 - pup) * (j / 3); const a = Math.PI / 2 + (i / 40) * Math.PI; p.setXYZ(j * 41 + i, 0.12 * (1 - j / 3), Math.sin(a) * r, Math.cos(a) * r); }
      p.needsUpdate = true;
      edges.forEach((e, i) => { const L = 2.7 - pup; e.position.y = (i ? -1 : 1) * (pup + L / 2); e.scale.set(1, L / 1.26, 1); });
    }
    const acc = s?.acc ?? 0;
    // Al acomodar, el músculo ciliar se contrae, las zónulas se aflojan y el cristalino se abomba.
    const th = 0.62 + acc * 0.035;
    const h = 1.72 - acc * 0.03;
    lens.children[0].scale.set(th, h, h);
    for (let i = 0; i < 22; i++) { const a = Math.PI / 2 + (i / 21) * Math.PI; const c = Math.sin(a); const z = Math.cos(a); rodBetween(zon, i, A.set(-2.35 + (i % 2 ? 0.15 : -0.15), c * (h - 0.05), z * (h - 0.05)), B.set(-2.5, c * (2.75 - acc * 0.02), z * 2.75), 0.022); }
    const d = Number(s?.p.objectDistance ?? 1);
    const di = 1000 / (EYE.P0 + acc - 1 / d);
    const xf = PX + di * MM;
    const xr = PX + EYE.retinaMm * MM;
    // Haz desde un punto del objeto: refracción única en el plano principal del ojo reducido y foco según la ecuación de lentes.
    const ox = OX;
    const oy = clamp01(0.4 / d) * 0.25;
    const eR = Math.abs(((xr - xf) / (xf - PX)) * pup);
    for (let i = 0; i < 3; i++) {
      const y = (i - 1) * pup * 0.96;
      const y0 = d > 3 ? y : y * (0.15 + 0.85 * clamp01((d - 0.1) / 3)) + oy * 0;
      const yr = -((xr - xf) / (xf - PX)) * y;
      rodBetween(rays, i * 3, A.set(ox, y0, 0.16), B.set(PX, y, 0.16), 0.035);
      rodBetween(rays, i * 3 + 1, A.set(PX, y, 0.16), B.set(xr, xr < xf ? y * (1 - (xr - PX) / (xf - PX)) : yr, 0.16), 0.035);
      rays.hide(i * 3 + 2);
      for (let j = 0; j < 8; j++) { const n = i * 8 + j; if (!s) { photons.hide(n); continue; } const u = mod1(s.ray * 0.35 + j / 8); const L1 = (PX - ox) / (xr - ox); if (u < L1) D.lerpVectors(A.set(ox, y0, 0.2), B.set(PX, y, 0.2), u / L1); else D.lerpVectors(A.set(PX, y, 0.2), B.set(xr, y * (1 - (xr - PX) / (xf - PX)), 0.2), (u - L1) / (1 - L1)); photons.set(n, D.x, D.y, D.z, 1); }
    }
    blur.scale.set(0.09, 0.09 + eR, 0.09 + eR);
    const act = s ? Math.max(s.rod, s.cone) : 0;
    for (let i = 0; i < 8; i++) { const u = mod1(f.t * 0.35 + i / 8); if (i / 8 < act) { nerve(u, D); sig.set(i, D.x, D.y, D.z + 0.1, 1); } else sig.hide(i); }
  };
};

const retinaLayers: SceneBuilder = (k) => {
  k.view([0.16, 0.1, 1], 1.03);
  // La luz entra por arriba (vítreo) y atraviesa la retina hasta los fotorreceptores.
  const xs = Array.from({ length: 11 }, (_, i) => -6 + i * 1.2);
  const cone = (i: number) => i % 4 === 1;
  const pig = k.swarm('pigmentEpithelium', 12, 0x5b4236, { geo: tileGeometry(k.q), exact: true });
  for (let i = 0; i < 12; i++) pig.set(i, -6.6 + i * 1.2, -7.2, 0, [0.57, 0.5, 1.1]);
  k.part('pigmentEpithelium').hit.push(cap([-6.6, -7.2, 0], [6.6, -7.2, 0], 0.5));
  xs.forEach((x, i) => {
    const c = cone(i);
    const id = c ? 'cones' : 'rods';
    const color = c ? [0x6fb7f2, 0x7bd07a, 0xf08a6a][Math.floor(i / 4) % 3] : 0xb9a6e8;
    k.tube(id, c ? [[x, -4.1, 0], [x, -5.9, 0]] : [[x, -3.9, 0], [x, -6.5, 0]], c ? (t) => 0.42 - 0.26 * t : 0.27, color, { radial: 12 });
    k.tube(id, [[x, -3.6, 0], [x, -3.9, 0]], 0.09, 0xe8dcc0, { hit: false });
    k.ball(id, [x, -2.9, 0], c ? [0.42, 0.75, 0.42] : [0.3, 0.72, 0.3], mix(color, 0xffffff, 0.3));
    k.ball(id, [x, -1.7, 0], 0.38, COL.nucleus);
    k.tube(id, [[x, -1.35, 0], [x, -0.6, 0]], (t) => 0.1 + 0.14 * t, color, { hit: false });
  });
  const discs = k.swarm('photoDiscs', 11 * 9, 0xffffff, { geo: cachedGeometry('disc', () => new THREE.CylinderGeometry(1, 1, 1, 14)), exact: true, outline: false });
  xs.forEach((x, i) => { for (let j = 0; j < 9; j++) { const t = (j + 0.5) / 9; const c = cone(i); discs.set(i * 9 + j, x, c ? -4.1 - t * 1.8 : -3.9 - t * 2.6, 0, [(c ? 0.42 - 0.26 * t : 0.27) + 0.05, 0.045, (c ? 0.42 - 0.26 * t : 0.27) + 0.05]); discs.color(i * 9 + j, c ? 0x34597a : 0x6a4fb0); } });
  k.part('photoDiscs').hit.push(cap([1.2, -4.6, 0.3], [1.2, -5.6, 0.3], 0.2));
  for (let i = 0; i < 6; i++) { const x = -5.4 + i * 2.2; k.ball('bipolarLayer', [x, 1, 0], [0.42, 0.5, 0.42], 0x67c5a0); k.tubes('bipolarLayer', [{ pts: [[x, 0.6, 0], [x, 0, 0], [x - 0.6, -0.5, 0]], r: 0.08 }, { pts: [[x, 0, 0], [x + 0.6, -0.5, 0]], r: 0.08 }, { pts: [[x, 1.4, 0], [x, 2.5, 0]], r: 0.09 }], 0x67c5a0, { hit: false }); }
  for (const x of [-3.2, 3.4]) { k.ball('horizontalCells', [x, 0.05, -0.8], [0.6, 0.34, 0.4], 0xe58ab0); k.tube('horizontalCells', [[x - 2, -0.35, -0.7], [x, 0, -0.8], [x + 2, -0.35, -0.7]], 0.08, 0xe58ab0, { hit: false }); }
  for (const x of [-1.2, 4.6]) { k.ball('amacrineCells', [x, 2.1, -0.8], [0.5, 0.42, 0.4], 0xb7d06a); k.tube('amacrineCells', [[x - 1.2, 2.7, -0.7], [x, 2.4, -0.8], [x + 1.2, 2.7, -0.7]], 0.07, 0xb7d06a, { hit: false }); }
  for (let i = 0; i < 4; i++) { const x = -4.6 + i * 3.1; k.ball('ganglionLayer', [x, 3.6, 0], [0.72, 0.62, 0.6], 0xf2b84b); k.ball('ganglionLayer', [x, 3.65, 0.42], 0.26, COL.nucleus, { hit: false, outline: false }); k.tubes('ganglionLayer', [{ pts: [[x, 3.1, 0], [x - 0.7, 2.6, 0]], r: 0.08 }, { pts: [[x, 3.1, 0], [x + 0.7, 2.6, 0]], r: 0.08 }, { pts: [[x, 4.1, 0], [x + 0.5, 4.7, 0], [x + 2, 4.9, 0], [7.4, 4.95, 0]], r: 0.1 }], 0xf2b84b, { hit: false }); }
  k.fuse('cones', 'rods', 'bipolarLayer', 'horizontalCells', 'amacrineCells', 'ganglionLayer');
  // Detalle ampliado de una molécula de rodopsina con su retinal.
  const G: V3 = [10.6, -3.6, 0];
  const col = [0xb48cf0, 0xc9a6f7, 0x9f7be0, 0xb48cf0, 0xc9a6f7, 0x9f7be0, 0xb48cf0];
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; k.tube('rhodopsin', Array.from({ length: 24 }, (_, j): V3 => { const w = j * 1.75; return [G[0] + Math.cos(a) * 1.15 + Math.cos(w) * 0.2, G[1] - 1.9 + j * 0.165, Math.sin(a) * 1.15 + Math.sin(w) * 0.2]; }), 0.11, col[i], { hit: false }); }
  k.part('rhodopsin').hit.push(ell(G, [1.6, 2.1, 1.5]));
  k.fuse('rhodopsin');
  const ret = k.swarm('retinal', 9, 0xffd23f, { r: 0.2, exact: true });
  const lad = k.swarm('retinal', 8, 0xffd23f, { geo: rodGeometry(), exact: true, outline: false });
  k.tube('zoomLine', [[1.5, -5.2, 0.3], [5, -5.6, 0.6], [8.6, -4.4, 0.3]], 0.035, 0x8fa6c4, { hit: false, outline: false });
  k.part('zoomLine', { fixed: true });
  const ph = k.swarm('photonP', 26, 0xfff3a0, { r: 0.13, outline: false, glow: 0.8 });
  const up = k.swarm('impulse', 26, 0xfff07a, { r: 0.15, exact: true, outline: false, glow: 0.8 });
  const roads = xs.map((x, i) => { const b = Math.min(5, Math.floor(i / 2)); const bx = -5.4 + b * 2.2; const g = -4.6 + Math.min(3, Math.floor(b * 0.7)) * 3.1; return path([[x, -3, 0.45], [x, -0.7, 0.45], [bx, 1, 0.5], [g, 3.6, 0.7], [g + 1.2, 4.8, 0.3], [7.4, 4.95, 0.3]]); });
  const v = new THREE.Vector3();
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  return (f) => {
    const s = f.s as EyeState | null;
    const lux = Number(s?.p.light ?? 2);
    const nP = Math.round(ph.n * clamp01((lux + 3) / 7));
    for (let i = 0; i < ph.n; i++) { const u = mod1(f.t * 0.4 + i * 0.618); if (s && i < nP) ph.set(i, -6 + 12 * ((i * 0.7549) % 1), 6.6 - u * 12, 0.7, 1); else ph.hide(i); }
    const bend = s ? (s.stage === 2 || s.stage === 3 || Math.max(s.rod, s.cone) > 0.5 ? 0.5 - 0.5 * Math.cos(f.t * 1.4) : 0) : 0;
    // Retinal: 11-cis (acodado) → todo-trans (recto) al absorber el fotón.
    let x = G[0] - 0.75;
    let y = G[1] + 0.15;
    let ang = 0.25;
    for (let i = 0; i < 9; i++) { ret.set(i, x, y, 0.1, i === 0 ? 1.5 : 1); a.set(x, y, 0.1); if (i === 4) ang -= 1.25 * (1 - bend); x += Math.cos(ang + (i % 2 ? 0.35 : -0.35)) * 0.27; y += Math.sin(ang + (i % 2 ? 0.35 : -0.35)) * 0.27; b.set(x, y, 0.1); if (i < 8) rodBetween(lad, i, a, b, 0.05); }
    for (let i = 0; i < up.n; i++) { const c = i % 11; const act = s ? (cone(c) ? s.cone : s.rod) : 0; const u = mod1(f.t * 0.3 + i * 0.37); if (act * 26 > i * 0.9) { roads[c](u, v); up.set(i, v.x, v.y, v.z, 1); } else up.hide(i); }
  };
};

/** Espiral coclear: t = 0 base (agudos), 1 ápice (graves). */
const spiral = (t: number, c: V3, s: number): V3 => { const a = t * TAU * 2.6; const r = s * (1.9 - 1.5 * t); return [c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, c[2] + s * t * 1.5]; };

const ear: SceneBuilder = (k) => {
  k.view([0.02, 0.18, 1], 1.03);
  k.blob('pinna', { add: [ell([-10.4, 0.6, 0], [1.6, 4, 1]), ell([-9.8, -3.2, 0], [0.9, 1.2, 0.7])], blend: 0.6, cut: [ell([-9.6, 0.5, 0.7], [0.9, 2.4, 1]), ell([-9.2, -0.2, 0], [0.9, 1.1, 1.4])], cutBlend: 0.4 }, 0xe6b394, { cell: 0.2 });
  k.mesh('earCanal', k.own(openTube([[-9.2, -0.1, 0], [-6.4, 0.35, 0], [-3.9, 0, 0], [-2.6, -0.2, 0]], 1.05, 0.2, { gap: 2.5, seg: 34 })), 0xf0c2a6);
  k.part('earCanal').hit.push(cap([-8.6, 0, 0], [-3.4, 0, 0], 1));
  const drum = k.mesh('eardrum', k.own((() => { const g = new THREE.SphereGeometry(1.15, 26, 10, 0, TAU, 0, 0.75); g.rotateZ(Math.PI / 2 + 0.25); return g; })()), 0xf6d8c4, { at: [-1.5, -0.35, 0] });
  k.part('eardrum').hit.push(ell([-2.4, -0.2, 0], [0.25, 1, 1]));
  k.blob('malleus', { add: [cap([-2.2, -0.5, 0], [-1.7, 1, 0.1], 0.15, 0.2), ell([-1.5, 1.45, 0.1], [0.42, 0.48, 0.4])], blend: 0.2 }, 0xf6edd6, { cell: 0.08 });
  k.blob('incus', { add: [ell([-0.8, 1.35, 0.1], [0.46, 0.5, 0.4]), cap([-0.6, 1.1, 0.1], [0.1, -0.15, 0.1], 0.2, 0.12), cap([-0.7, 1.5, 0], [0.1, 1.7, -0.2], 0.18, 0.1)], blend: 0.2 }, 0xf0dcae, { cell: 0.08 });
  k.tubes('stapes', [{ pts: [[0.15, -0.2, 0.1], [0.6, 0.12, 0.1], [1.15, 0.1, 0.1]], r: 0.09 }, { pts: [[0.15, -0.2, 0.1], [0.6, -0.55, 0.1], [1.15, -0.5, 0.1]], r: 0.09 }], 0xf6edd6);
  k.ball('stapes', [1.2, -0.2, 0.1], [0.09, 0.46, 0.32], 0xf6edd6, { hit: false });
  k.part('ovalWindow', { fixed: true, hit: [ell([1.45, -0.2, 0.1], [0.2, 0.5, 0.4])], anchor: [1.45, -0.2, 0.1] });
  k.ball('ovalWindow', [1.42, -0.2, 0.1], [0.06, 0.56, 0.42], 0x7ee0c8);
  const CC: V3 = [5.6, -1.8, 0];
  const SC = 1.75;
  const pts = Array.from({ length: 54 }, (_, i) => spiral(i / 53, CC, SC));
  k.tube('cochlea', [[1.9, -0.6, 0], [2.6, -2, 0], ...pts.slice(3)], (t) => 0.98 - 0.52 * t, 0xf0d9b4, { op: 0.6, ghost: true, seg: 150, radial: 14 });
  k.tube('basilarM', pts, (t) => 0.16 + 0.1 * t, 0xf08a5a, { seg: 140, scale: [1, 1, 1] });
  k.blob('vestibule', { add: [ell([2.1, 0.2, 0], [0.9, 1.2, 0.8])] }, 0xf0d9b4, { op: 0.7, ghost: true, cell: 0.12 });
  const arc = (c: V3, r: number, u: V3, w: V3): V3[] => Array.from({ length: 13 }, (_, i) => { const a = -0.5 + (i / 12) * (Math.PI + 1); return [c[0] + (u[0] * Math.cos(a) + w[0] * Math.sin(a)) * r, c[1] + (u[1] * Math.cos(a) + w[1] * Math.sin(a)) * r, c[2] + (u[2] * Math.cos(a) + w[2] * Math.sin(a)) * r]; });
  k.tubes('semicircularCanals', [{ pts: arc([2, 2.6, 0], 1.7, [0.8, 0, 0.6], [0, 1, 0]), r: 0.26 }, { pts: arc([2.3, 2.5, -0.2], 1.6, [0.6, 0, -0.8], [0, 1, 0]), r: 0.26 }, { pts: arc([2.9, 1.2, 0], 1.7, [0, 0, 1], [1, 0.1, 0]), r: 0.26 }], 0xb7cfe8);
  k.tube('cochlearNerve', [[5.6, -1.8, -0.8], [7.6, -0.4, -1.4], [9.8, 1.4, -1]], (t) => 0.6 + 0.1 * t, 0xf2c84b);
  k.mesh('eustachianTube', k.own(openTube([[-0.8, -1.6, -0.2], [0.4, -3.6, -0.4], [1.2, -6, -0.2]], 0.42, 0.12, { gap: 2.4, seg: 18 })), 0xe59a94);
  k.part('eustachianTube').hit.push(cap([-0.6, -2, -0.2], [1.1, -5.8, -0.2], 0.4));
  const wave = k.swarm('soundWave', 13, 0x9fdcff, { geo: cachedGeometry('ring', () => { const g = new THREE.TorusGeometry(1, 0.055, 6, 26); g.rotateY(Math.PI / 2); return g; }), exact: true, outline: false, op: 0.85 });
  k.part('soundWave', { fixed: true, hit: [ell([-13.4, 0, 0], [1.6, 2.4, 0.5])] });
  const trav = k.swarm('travellingWave', 40, 0xfff07a, { r: 0.17, exact: true, outline: false, glow: 0.7 });
  k.part('travellingWave', { fixed: true, hit: [ell([7.6, -1.8, 0.4], 0.05)] });
  const sig = k.swarm('impulse', 8, 0xfff07a, { r: 0.17, exact: true, outline: false, glow: 0.8 });
  const nerve = path([[5.6, -1.8, -0.2], [7.6, -0.4, -0.7], [9.8, 1.4, -0.3]]);
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as EarState | null;
    const d = s?.defl ?? 0;
    const amp = Math.abs(d) > 0 ? d : 0;
    const hz = Math.pow(10, Number(s?.p.toneLog ?? 3));
    const loud = clamp01(Number(s?.p.loudness ?? 60) / 110);
    drum.position.x = -1.5 + amp * 0.16;
    const m = k.parts.get('malleus')!.group;
    const i2 = k.parts.get('incus')!.group;
    const st = k.parts.get('stapes')!.group;
    // La cadena gira en torno a un eje que pasa por el martillo y el yunque; el estribo empuja la ventana oval.
    for (const g of [m, i2]) { g.rotation.z = -amp * 0.09; g.position.set(1.5 * amp * 0.09, 1.3 * (1 - Math.cos(amp * 0.09)) + 0, 0); }
    st.position.x = amp * 0.13;
    for (let i = 0; i < 13; i++) { const u = mod1((s?.w ?? 0) / TAU / 5 + i / 13); const x = -15 + u * 12.3; const r = x < -9.3 ? 1 + (-9.3 - x) * 0.32 : 0.78; if (s) wave.set(i, x, x < -9 ? 0 : 0.1, 0, [1, r, r].map((q) => q * (0.6 + 0.5 * loud)) as V3); else wave.hide(i); }
    // Lugar de máxima vibración según Greenwood: la base responde a los agudos y el ápice, a los graves.
    const place = 1 - greenwoodPosition(hz);
    for (let i = 0; i < 40; i++) { const t = i / 39; const env = t < place ? Math.exp(-Math.pow((place - t) / 0.16, 2)) * 0.9 + 0.12 : Math.exp(-Math.pow((t - place) / 0.045, 2)); const p = spiral(t, CC, SC); const y = Math.sin((s?.w ?? 0) - t * 26) * env * loud; if (s) trav.set(i, p[0], p[1], p[2] + 0.35 + y * 0.45, 0.5 + env * loud * 1.5); else trav.hide(i); }
    for (let i = 0; i < 8; i++) { const u = mod1(f.t * 0.4 + i / 8); if (s && i / 8 < s.rate / 180) { nerve(u, v); sig.set(i, v.x, v.y, v.z + 0.5, 1); } else sig.hide(i); }
  };
};

const cortiOrgan: SceneBuilder = (k) => {
  k.view([0.04, 0.12, 1], 1.03);
  const bm = new THREE.Group();
  const D = 1.6;
  k.part('basilarMembrane').group.add(bm);
  k.blob('basilarMembrane', { add: [{ k: 'box', c: [0, -2.9, 0], h: [7.4, 0.26, D] }] }, 0xf08a5a, { cell: 0.14, into: bm, stripes: 6, stripeAxis: 2 });
  k.part('basilarMembrane').hit.push(cap([-6.6, -2.9, 0], [7, -2.9, 0], 0.4));
  const tm = new THREE.Group();
  k.part('tectorialMembrane').group.add(tm);
  k.blob('tectorialMembrane', { add: [cap([-7.4, 2.1, 0], [-3, 2.6, 0], 0.5, 0.62), cap([-3, 2.6, 0], [4.6, 2.3, 0], 0.62, 0.3)], blend: 0.3, shape: (d, _x, _y, z) => Math.max(d, Math.abs(z) - 0.5) }, 0xa9c8ee, { cell: 0.13, into: tm });
  k.part('tectorialMembrane').hit.push(cap([-6, 2.3, 0], [4, 2.4, 0], 0.45));
  const hairs: Array<{ g: THREE.Group; inner: boolean }> = [];
  const hc = (id: string, x: number, inner: boolean) => {
    k.blob(id, { add: inner ? [ell([x, -0.5, 0], [0.8, 1.2, 0.7]), cap([x, 0.2, 0], [x, 0.85, 0], 0.5, 0.55)] : [cap([x, -1, 0], [x + 0.25, 0.9, 0], 0.46, 0.46)], blend: 0.4 }, inner ? 0xe57a9a : 0x67c587, { cell: 0.1, name: `${id}${x}` });
    k.ball(id, [x, inner ? -0.7 : -0.9, inner ? 0.62 : 0.42], 0.3, COL.nucleus, { hit: false });
    const g = new THREE.Group();
    g.position.set(x + (inner ? 0 : 0.25), 1.35, 0.1);
    k.part('stereocilia').group.add(g);
    const s = k.swarm('stereocilia', 9, 0xfff3d0, { geo: rodGeometry(), exact: true, into: g });
    for (let r = 0; r < 3; r++) for (let j = 0; j < 3; j++) s.set(r * 3 + j, (r - 1) * 0.16, 0.2 + r * 0.09, (j - 1) * 0.16, [0.055, 0.4 + r * 0.2, 0.055]);
    k.part('stereocilia').hit.push(ell([x + (inner ? 0 : 0.25), 1.6, 0.1], 0.35));
    hairs.push({ g, inner });
  };
  hc('innerHairCell', -3, true);
  for (const x of [0.4, 1.8, 3.2]) hc('outerHairCells', x, false);
  k.tubes('pillarCells', [{ pts: [[-2, -2.6, 0], [-1.2, 1, 0]], r: 0.2 }, { pts: [[-0.4, -2.6, 0], [-1.1, 1, 0]], r: 0.2 }], 0xf2c879);
  for (const x of [0.4, 1.8, 3.2]) k.blob('supportCells', { add: [cap([x, -2.4, 0], [x + 0.05, -1.7, 0], 0.55, 0.4)] }, 0xd9b9e0, { cell: 0.13, name: `sup${x}` });
  for (let i = 0; i < 3; i++) k.ball('supportCells', [4.7 + i * 0.75, -1.6 - i * 0.35, 0], [0.55, 1 - i * 0.2, 0.5], 0xd9b9e0, { hit: false });
  k.ball('supportCells', [-4.4, -1.4, 0], [0.8, 1.2, 0.6], 0xd9b9e0, { hit: false });
  const fib: V3[][] = [[[-3, -1.7, 0.2], [-3.2, -2.6, 0.3], [-4.6, -3.8, 0.3], [-8.4, -4.8, 0.3]], [[-3, -1.6, -0.2], [-3.4, -2.6, -0.2], [-5, -3.9, -0.2], [-8.4, -5.1, -0.2]], [[1.6, -1.8, 0.5], [-0.8, -2.2, 0.5], [-4.2, -3.6, 0.4], [-8.4, -4.4, 0.4]]];
  k.tubes('cochlearFibers', fib.map((pts, i) => ({ pts, r: i === 2 ? 0.08 : 0.15 })), 0xf2c84b);
  k.part('scalaMedia', { fixed: true, hit: [ell([-0.5, 4.6, 0], 0.4)] });
  const K = mol(k, 'potassiumIon', 40, 'oct', COL.k, { outline: false });
  const gl = k.swarm('neurotransmitter', 20, 0x7ee0c8, { r: 0.09, outline: false });
  const sig = k.swarm('impulse', 10, 0xfff07a, { r: 0.18, exact: true, outline: false, glow: 0.8 });
  const p = [path(fib[0]), path(fib[1])];
  const rnd = decor(3);
  const spot = Array.from({ length: 40 }, (): V3 => [-6 + rnd() * 12, 3.3 + rnd() * 2, (rnd() - 0.5) * 2]);
  const v = new THREE.Vector3();
  const moving = ['basilarMembrane', 'innerHairCell', 'outerHairCells', 'pillarCells', 'supportCells'].map((id) => k.parts.get(id)!.group);
  return (f) => {
    const s = f.s as EarState | null;
    const d = s?.defl ?? 0;
    // Al subir la membrana basilar, la tectoria se desliza y dobla los estereocilios hacia el más alto: se abren los canales de K+.
    for (const g of moving) { g.position.y = d * 0.34; g.rotation.z = d * 0.018; }
    k.parts.get('stereocilia')!.group.position.y = d * 0.34;
    tm.position.set(d * 0.28, d * 0.26, 0);
    for (const h of hairs) h.g.rotation.z = -d * (h.inner ? 0.42 : 0.36);
    const met = s?.met ?? 0;
    for (let i = 0; i < K.n; i++) { const c = i % 4; const X = [-3, 0.65, 2.05, 3.45][c]; if (i < 16) { const u = mod1(f.t * 0.7 + i / 16); if (i / 16 < met) { K.set(i, X + 0.2 * Math.sin(i), 2.1 - u * 2.6 + d * 0.3, 0.6, 0.13, u * 5, i, 0); continue; } } K.set(i, spot[i][0] + 0.2 * Math.sin(f.t + i), spot[i][1], spot[i][2], 0.13, i, f.t * 0.4, 0); }
    const r = clamp01((s?.rate ?? 0) / 200);
    for (let i = 0; i < gl.n; i++) { const u = mod1(f.t + i * 0.618); if (i / gl.n < met * r * 1.5) gl.set(i, -3.3 + 0.6 * ((i * 0.37) % 1), -1.75 - u * 0.5 + d * 0.3, 0.3, 1); else gl.hide(i); }
    for (let i = 0; i < 10; i++) { const u = mod1(f.t * 0.45 + i / 10); if (s && i / 10 < r) { p[i % 2](u, v); sig.set(i, v.x, v.y, v.z + 0.15, 1); } else sig.hide(i); }
  };
};

const vestibular: SceneBuilder = (k) => {
  k.view([0.14, 0.3, 1], 1.03);
  const spin = new THREE.Group();
  const O: V3 = [-5, 0, 0];
  spin.position.set(...O);
  const arc = (u: V3, w: V3, r: number, c: V3): V3[] => Array.from({ length: 17 }, (_, i) => { const a = -0.6 + (i / 16) * (Math.PI + 1.2); return [c[0] + (u[0] * Math.cos(a) + w[0] * Math.sin(a)) * r, c[1] + (u[1] * Math.cos(a) + w[1] * Math.sin(a)) * r, c[2] + (u[2] * Math.cos(a) + w[2] * Math.sin(a)) * r]; });
  const canals = [arc([0.75, 0, 0.66], [0, 1, 0], 2.7, [0, 1.2, 0]), arc([0.66, 0, -0.75], [0, 1, 0], 2.6, [0, 1.2, 0]), arc([0, 0, 1], [1, 0.12, 0], 2.7, [0.6, 0.1, 0])];
  k.part('semicircularCanals', { hit: [ell([-5, 4, 0], [2, 0.5, 1]), ell([-1.9, 0.2, 0], [0.5, 0.4, 1.4])] }).group.add(spin);
  k.mesh('semicircularCanals', k.own(new THREE.BufferGeometry().copy(tubeGeometry(canals[0], 0.42, 60, 14, false))), 0x9fc0e8, { into: spin, ghost: true, op: 0.95 });
  for (const c of canals.slice(1)) k.tube('semicircularCanals', c, 0.42, 0x9fc0e8, { into: spin, ghost: true, op: 0.95, seg: 60, radial: 14 });
  const other = (id: string) => { const g = new THREE.Group(); g.position.set(...O); k.part(id).group.add(g); return g; };
  const gu = other('utricle');
  const gs = other('saccule');
  const ga = other('ampullae');
  k.mesh('utricle', sphere(k.q), 0xc59ae8, { into: gu, at: [0, -0.8, 0], scale: [1.7, 1, 1.2] });
  k.mesh('saccule', sphere(k.q), 0xe89ac0, { into: gs, at: [0.2, -2.7, 0.2], scale: [1, 1.2, 0.9] });
  k.part('utricle').hit.push(ell([-5, -0.8, 0], [1.7, 1, 1.2]));
  k.part('saccule').hit.push(ell([-4.8, -2.7, 0.2], [1, 1.2, 0.9]));
  canals.forEach((c) => k.mesh('ampullae', sphere(k.q), 0x6f9fe0, { into: ga, at: c[1], scale: 0.72 }));
  k.part('ampullae').hit.push(...canals.map((c) => ell([c[1][0] + O[0], c[1][1], c[1][2]], 0.75)));
  k.tube('vestibularNerve', [[-5, -1.8, -0.8], [-6.6, -3.4, -1.4], [-7.4, -6, -1.2]], 0.42, 0xf2c84b);
  const flow = k.swarm('endolymph', 45, 0xe8fbff, { r: 0.13, outline: false, into: spin });
  const cp = canals.map((c) => path(c));
  // Ampolla ampliada: cúpula gelatinosa con las células ciliadas en la cresta.
  const A: V3 = [5.6, 1.6, 0];
  chamber(k, 'ampullaZoom', [ell(A, [3.4, 3, 2.6]), cap([1, 1, 0], [10.2, 1, 0], 1.1)], 0.34, 0x9fc0e8, { z: 0.2, blend: 0.8, cell: 0.15 });
  k.blob('cristaA', { add: [ell([A[0], -0.6, 0], [1.5, 1.1, 1.1])] }, 0xe9b38a, { cell: 0.12 });
  const hc = k.swarm('cristaA', 7, 0xe57a9a, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 7; i++) hc.set(i, A[0] - 0.9 + i * 0.3, 0.25 - Math.abs(i - 3) * 0.08, 0.72, [0.15, 0.36, 0.16]);
  const cup = new THREE.Group();
  cup.position.set(A[0], 0.45, 0.2);
  k.part('cupulaP', { hit: [cap([A[0], 0.8, 0.2], [A[0], 3.6, 0.2], 0.75, 0.6)] }).group.add(cup);
  k.blob('cupulaP', { add: [cap([0, 0.3, 0], [0, 3.2, 0], 0.72, 0.62)] }, 0xffd98a, { into: cup, cell: 0.13, op: 0.72 });
  const st = k.swarm('cupulaP', 14, 0xfffbe8, { geo: rodGeometry(), exact: true, outline: false, into: cup });
  for (let i = 0; i < 14; i++) st.set(i, -0.45 + (i % 7) * 0.15, 0.75, i < 7 ? 0.5 : 0.35, [0.03, 1.3, 0.03]);
  const fl = k.swarm('endolymph', 40, 0xbfe9ff, { r: 0.12, outline: false });
  k.part('endolymph').hit.push(ell([2.4, 1, 0.4], [0.6, 0.6, 0.3]));
  // Mácula ampliada: otolitos sobre gelatina.
  const M: V3 = [5.6, -5, 0];
  k.blob('maculaU', { add: [ell([M[0], M[1] - 0.7, 0], [3.6, 0.6, 1.2])] }, 0xe9b38a, { cell: 0.14 });
  const mh = k.swarm('maculaU', 13, 0xe57a9a, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 13; i++) mh.set(i, M[0] - 2.7 + i * 0.45, M[1] - 0.15, 0.6, [0.16, 0.36, 0.16]);
  const gel = new THREE.Group();
  gel.position.set(...M);
  k.part('otoliths', { hit: [ell([M[0], M[1] + 0.9, 0], [3.2, 0.6, 1])] }).group.add(gel);
  k.mesh('otoliths', tileGeometry(k.q), 0xd7c5f2, { into: gel, at: [0, 0.6, 0], scale: [3.2, 0.24, 0.95], op: 0.7 });
  const oto = k.swarm('otoliths', 54, 0xfaf6ea, { geo: cachedGeometry('oto', () => new THREE.OctahedronGeometry(0.24)), exact: true, into: gel });
  for (let i = 0; i < 54; i++) oto.set(i, -3 + (i % 18) * 0.35, 0.98 + (i % 3) * 0.06, -0.6 + Math.floor(i / 18) * 0.6, 1, i, i * 2, 0);
  const sig = k.swarm('impulse', 14, 0xfff07a, { r: 0.18, exact: true, outline: false, glow: 0.8 });
  const nv = path([[-5, -1.8, -0.2], [-6.6, -3.4, -0.8], [-7.4, -6, -0.6]]);
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as VestState | null;
    const a = s?.ang ?? 0;
    for (const g of [spin, gu, gs, ga]) g.rotation.y = a;
    const c = clamp01(Math.abs(s?.cup ?? 0)) * Math.sign(s?.cup ?? 0);
    // La endolinfa se retrasa respecto al conducto mientras cambia la velocidad: empuja la cúpula en sentido contrario.
    for (let i = 0; i < flow.n; i++) { cp[2 - (i % 3)](mod1(i / flow.n - c * (i % 3 === 0 ? 0.12 : 0.03)), v); flow.set(i, v.x, v.y, v.z, 1); }
    cup.rotation.z = c * 0.5;
    for (let i = 0; i < fl.n; i++) { const u = mod1(i * 0.618 - c * 0.35); const x = 1 + u * 9.2; const y = 1 + (((i * 0.37) % 1) - 0.5) * (Math.abs(x - A[0]) < 2.6 ? 3.6 : 1.4); if (Math.abs(x - A[0]) < 0.9 && y < 3.8) fl.hide(i); else fl.set(i, x, y, 0.4, 1); }
    const o = Math.max(-1.2, Math.min(1.2, s?.oto ?? 0));
    gel.position.x = M[0] - o * 0.55;
    gel.rotation.z = 0;
    const tilt = (Number(s?.p.tilt ?? 0) * Math.PI) / 180;
    for (const id of ['maculaU', 'otoliths']) { const g = k.parts.get(id)!.group; g.rotation.z = -tilt * 0.4; g.position.set(M[0] - (M[0] * Math.cos(tilt * 0.4) + M[1] * Math.sin(tilt * 0.4)), M[1] - (-M[0] * Math.sin(tilt * 0.4) + M[1] * Math.cos(tilt * 0.4)), 0); }
    const rate = clamp01((1 + c * 0.9) / 2);
    for (let i = 0; i < 14; i++) { const u = mod1(f.t * 0.4 + i / 14); if (s && i / 14 < rate) { nv(u, v); sig.set(i, v.x, v.y, v.z, 1); } else sig.hide(i); }
  };
};

const tasteBud: SceneBuilder = (k) => {
  k.view([0.05, 0.2, 1], 1.03);
  k.blob('tongueEpithelium', { add: [ell([0, 0, -0.6], [9, 6, 3])], cut: [ell([0, 0.2, 0.4], [3.6, 4.7, 3]), cap([0, 4, 0.3], [0, 7, 0.3], 0.7, 0.9)], cutBlend: 0.25, shape: (d, x, y, z) => Math.max(d, z - 0.5, y - 4.6 - 0.2 * Math.sin(x * 2), -5 - y) }, 0xe89a94, { cell: 0.24, cap: 0xf6bdb4 });
  const nu = k.swarm('tongueEpithelium', 26, COL.nucleus, { geo: dot(k.q), exact: true, outline: false });
  for (let i = 0; i < 26; i++) { const s = i % 2 ? 1 : -1; nu.set(i, s * (4.3 + (i % 4) * 0.8), -3.6 + Math.floor(i / 2) * 0.62, 0.5, [0.34, 0.2, 0.12]); }
  k.part('tastePore', { fixed: true, hit: [ell([0, 4.8, 0.3], [0.8, 0.4, 0.6])], anchor: [0, 4.8, 0.5] });
  // Cinco cualidades: cada célula receptora está etiquetada en el modelo; no hay mapa de la lengua.
  const color = [0xff8fb0, 0x6fb7f2, 0xf2dc55, 0x7bc06a, 0xc08af0];
  const cells = color.map((c, i) => { const x = (i - 2) * 1.15; const z = 0.5 - Math.abs(i - 2) * 0.1; k.blob('tasteCells', { add: [cap([x * 1.15, -3.4, z], [x * 1.25, 0, z], 0.35, 0.62), cap([x * 1.25, 0, z], [x * 0.25, 4, z], 0.62, 0.22)], blend: 0.3 }, c, { cell: 0.11, name: `t${i}` }); k.ball('tasteCells', [x * 1.25, -0.4, z + 0.5], [0.26, 0.4, 0.2], COL.nucleus, { hit: false }); return k.parts.get('tasteCells')!.materials.at(-2)!; });
  const vil = k.swarm('tasteHairs', 15, 0xfff3e0, { geo: rodGeometry(), exact: true, outline: false });
  for (let i = 0; i < 15; i++) vil.set(i, (i - 7) * 0.09, 4.5 + (i % 3) * 0.07, 0.55, [0.03, 0.75, 0.03], 0, 0, -(i - 7) * 0.02);
  k.part('tasteHairs').hit.push(ell([0, 4.4, 0.55], [0.7, 0.4, 0.2]));
  for (const x of [-2.6, 2.6]) k.ball('basalCells', [x, -3.7, 0.4], [0.6, 0.42, 0.4], 0xf0c879);
  const nerves = color.map((_, i): V3[] => [[(i - 2) * 1.32, -3.5, 0.6], [(i - 2) * 0.9, -4.8, 0.6], [(i - 2) * 0.25, -6.2, 0.5], [(i - 2) * 0.12, -8.4, 0.4]]);
  k.tubes('tasteNerve', nerves.map((pts) => ({ pts, r: 0.13 })), 0xf2c84b);
  const roads = nerves.map((q) => path(q));
  const tast = mol(k, 'tastant', 34, 'hex', 0xffffff, { outline: false });
  const sig = k.swarm('impulse', 20, 0xfff07a, { r: 0.17, exact: true, outline: false, glow: 0.8 });
  const v = new THREE.Vector3();
  const names = ['sweet', 'salty', 'sour', 'bitter', 'umami'];
  return (f) => {
    const s = f.s as ChemState | null;
    const q = Math.max(0, names.indexOf(String(s?.p.tasteType ?? 'sweet')));
    const conc = Number(s?.p.tasteConc ?? 0.5);
    for (let i = 0; i < tast.n; i++) { if (!s || i / tast.n > conc) { tast.hide(i); continue; } const u = mod1((s.drift ?? 0) * 0.14 + i * 0.618); const p = u < 0.6 ? lin([-6 + 12 * ((i * 0.37) % 1), 7.6, 0.8], [((i % 5) - 2) * 0.16, 5, 0.8], ease(u / 0.6)) : [((i % 5) - 2) * 0.12, 5 - (u - 0.6) * 0.6, 0.8]; tast.set(i, p[0], p[1], p[2], 0.2 * Math.min(1, (1 - u) * 6), u * 5, i, 0); tast.color(i, color[q]); }
    cells.forEach((m, i) => { m.userData.u.uGlow.value = Math.max(m.userData.u.uGlow.value, (s?.fire[i] ?? 0) * 0.7); });
    for (let i = 0; i < 20; i++) { const c = i % 5; const u = mod1(f.t * 0.45 + i * 0.25); if (s && Math.floor(i / 5) / 4 < s.fire[c] * 1.3) { roads[c](u, v); sig.set(i, v.x, v.y, v.z + 0.12, 1); } else sig.hide(i); }
  };
};

const olfactory: SceneBuilder = (k) => {
  k.view([0.05, 0.12, 1], 1.03);
  // Bulbo arriba, lámina cribosa en medio, epitelio y moco abajo.
  k.blob('olfactoryBulb', { add: [ell([0, 6.4, 0], [7.4, 1.9, 1.8]), cap([5, 6.6, 0], [10, 7.4, -0.6], 1, 0.7)], blend: 0.8, shape: (d, _x, _y, z) => Math.max(d, z - 0.5) }, 0xf2c79a, { cell: 0.2, cap: 0xffe0bc });
  const gx = [-4.6, -1.5, 1.6, 4.6];
  const color = [0x5aa9e6, 0x67c587, 0xf0b254, 0xd87ac0];
  gx.forEach((x, i) => k.ball('glomeruliO', [x, 5.6, 0.6], 0.62, color[i]));
  k.tubes('mitralCells', gx.map((x) => ({ pts: [[x, 6, 0.6], [x + 0.2, 7, 0.6], [x + 1.4, 7.6, 0.4], [9.6, 7.5, 0]] as V3[], r: 0.1 })), 0xf2c84b);
  for (const x of gx) k.ball('mitralCells', [x + 0.2, 6.9, 0.6], [0.34, 0.4, 0.3], 0xf2c84b, { hit: false });
  k.blob('cribriformPlate', { add: [{ k: 'box', c: [0, 3.2, 0], h: [8, 0.5, 1.5] }], shape: (_d, x, y, z) => { let v = Math.max(Math.abs(y - 3.2) - 0.42, Math.abs(z) - 1.5, Math.abs(x) - 8); for (const h of [-4.6, -1.5, 1.6, 4.6]) v = Math.max(v, 0.42 - Math.hypot(x - h, z - 0.5)); return Math.max(v, z - 0.9); } }, 0xf3e8cb, { cell: 0.15 });
  k.part('cribriformPlate').hit.length = 0;
  k.part('cribriformPlate').hit.push(cap([-7.6, 3.2, 0.2], [-5.4, 3.2, 0.2], 0.45), cap([5.4, 3.2, 0.2], [7.6, 3.2, 0.2], 0.45));
  const N = 12;
  const kind = (i: number) => (i * 3) % 4;
  const X = (i: number) => -7.2 + i * 1.3;
  const roads: Array<ReturnType<typeof path>> = [];
  for (let i = 0; i < N; i++) {
    const x = X(i);
    const c = color[kind(i)];
    k.blob('olfactoryNeurons', { add: [ell([x, -1.2, 0.3], [0.38, 0.62, 0.36]), cap([x, -1.7, 0.3], [x, -3.7, 0.3], 0.2, 0.12), ell([x, -3.9, 0.3], 0.22)], blend: 0.2 }, c, { cell: 0.1, name: `n${i}` });
    const pts: V3[] = [[x, -0.7, 0.3], [x * 0.9 + gx[kind(i)] * 0.1, 1.2, 0.4], [gx[kind(i)], 3.1, 0.5], [gx[kind(i)], 5.4, 0.6]];
    k.tube('olfactoryAxons', pts, 0.07, c, { seg: 14, radial: 6 });
    roads.push(path([[x, -3.8, 0.5], ...pts]));
    if (i < N - 1) k.blob('supportO', { add: [cap([x + 0.65, -3.6, -0.2], [x + 0.65, -0.6, -0.2], 0.4, 0.42)] }, 0xf0b7a8, { cell: 0.17, name: `s${i}` });
  }
  k.fuse('olfactoryNeurons', 'olfactoryAxons', 'supportO', 'glomeruliO', 'mitralCells');
  const cil = k.swarm('olfactoryCilia', N * 6, 0xfff3e0, { geo: rodGeometry(), exact: true, outline: false });
  for (let i = 0; i < N; i++) for (let j = 0; j < 6; j++) cil.set(i * 6 + j, X(i) + (j - 2.5) * 0.12, -4.35, 0.3 + (j % 2) * 0.12, [0.025, 0.75, 0.025], 0, 0, (j - 2.5) * 0.24);
  k.part('olfactoryCilia').hit.push(ell([X(5), -4.3, 0.3], [0.5, 0.35, 0.3]));
  k.part('odorMucus', { fixed: true, hit: [cap([-7.6, -4.7, 0], [7.6, -4.7, 0], 0.5)] });
  k.mesh('odorMucus', tileGeometry(k.q), 0xa8e0d8, { at: [0, -4.6, 0.1], scale: [8.6, 0.62, 1.3], op: 0.4 });
  const od = [mol(k, 'odorantA', 26, 'hex', 0x5fd0ff, { outline: false }), mol(k, 'odorantB', 26, 'cube', 0xffb04a, { outline: false })];
  const sig = k.swarm('impulse', N * 2, 0xfff07a, { r: 0.16, exact: true, outline: false, glow: 0.8 });
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as ChemState | null;
    od.forEach((sw, m) => { const c = Number(s?.p[m ? 'odorB' : 'odorA'] ?? (m ? 0 : 0.5)); for (let i = 0; i < sw.n; i++) { if (!s || i / sw.n >= c) { sw.hide(i); continue; } const u = mod1(s.drift * 0.13 + i * 0.618 + m * 0.3); const x = -9 + 18 * u; const y = -7.6 + 3.1 * ease(u * 1.5) * ((i % 3) / 2 * 0.4 + 0.7); sw.set(i, x + Math.sin(i) * 1.2, y, 0.7, 0.19, u * 4, i, 0); } });
    for (let i = 0; i < N * 2; i++) { const n = i % N; const a = s?.fire[kind(n)] ?? 0; const u = mod1(f.t * 0.35 + i * 0.29); if (a > 0.08 && (i < N || a > 0.4)) { roads[n](u, v); sig.set(i, v.x, v.y, v.z + 0.12, 0.7 + a * 0.6); } else sig.hide(i); }
  };
};

const touchSkin: SceneBuilder = (k) => {
  k.view([0.12, 0.16, 1], 1.02);
  const top = (x: number) => 4.4 + 0.14 * Math.sin(x * 3.1);
  k.blob('epidermisT', { add: [{ k: 'box', c: [0, 3.6, -0.6], h: [9.4, 1.2, 2.4] }], shape: (d, x, y, z) => Math.max(d, y - top(x), 3 + 0.42 * Math.sin(x * 2.1) - y, z - 1) }, 0xeaa988, { cell: 0.2, cap: 0xf6c6aa });
  k.blob('dermisT', { add: [{ k: 'box', c: [0, -0.6, -0.8], h: [9.4, 4.2, 2.2] }], shape: (d, x, y, z) => Math.max(d, y - 3 - 0.42 * Math.sin(x * 2.1) + 0.03, z - 0.2) }, 0xf3c9b4, { cell: 0.26 });
  k.blob('hypodermisT', { add: [{ k: 'box', c: [0, -6.2, -0.8], h: [9.4, 1.5, 2.2] }], relief: (x, y, z) => 0.18 * Math.sin(x * 2.4) * Math.sin(y * 2.6) * Math.cos(z), shape: (d, _x, _y, z) => Math.max(d, z - 0.2) }, 0xf6dd98, { cell: 0.24 });
  k.part('dermisT', { fixed: true }).hit.splice(0, 1, ell([-8, 0.6, 0.3], [0.8, 1.2, 0.3]));
  const ends: Record<string, { pts: V3[]; color: number; i: number }> = {
    merkelC: { pts: [[-6.6, 2.75, 0.7], [-6.4, 1, 0.7], [-5, -2, 0.7], [-1, -4.6, 0.6], [2, -5.6, 0.5], [10, -5.9, 0.4]], color: 0x5aa9e6, i: 0 },
    meissnerC: { pts: [[-3.2, 2, 0.8], [-3, 0, 0.8], [-1.8, -3, 0.7], [1, -4.9, 0.6], [10, -5.6, 0.5]], color: 0x67c587, i: 1 },
    paciniC: { pts: [[1.6, -3.4, 0.9], [2.8, -4.4, 0.8], [5, -5.2, 0.6], [10, -5.3, 0.6]], color: 0xf0b254, i: 2 },
    ruffiniC: { pts: [[4.8, -0.6, 0.9], [5.2, -2.6, 0.8], [6.6, -4.4, 0.7], [10, -5, 0.7]], color: 0xc08af0, i: 3 },
    coldEnd: { pts: [[2.2, 2.7, 0.8], [2.3, 0.6, 0.8], [3.4, -2.6, 0.7], [6, -4.4, 0.7], [10, -4.7, 0.8]], color: 0x7fd6ff, i: 4 },
    warmEnd: { pts: [[6.6, 2.2, 0.8], [6.8, 0, 0.8], [7.6, -3, 0.7], [10, -4.4, 0.8]], color: 0xff7d5a, i: 5 },
  };
  for (const [id, e] of Object.entries(ends)) k.tube(id, e.pts, 0.085, e.color, { seg: 40 });
  for (let i = 0; i < 4; i++) k.ball('merkelC', [-7.2 + i * 0.42, 2.85 + 0.12 * (i % 2), 0.95], [0.24, 0.17, 0.16], 0x5aa9e6);
  k.ball('meissnerC', [-3.2, 2.5, 0.8], [0.5, 0.82, 0.4], 0x67c587, { op: 0.6 });
  k.tube('meissnerC', Array.from({ length: 22 }, (_, i): V3 => [-3.2 + 0.32 * Math.sin(i * 1.7), 1.9 + i * 0.058, 1.05 + 0.1 * Math.cos(i * 1.7)]), 0.06, 0x2f8f5a, { hit: false });
  // Corpúsculo de Pacini: láminas concéntricas alrededor de la terminación.
  const pac = [1.55, 1.25, 0.95, 0.65].map((r, i) => k.ball('paciniC', [1.2, -3, 0.9], [r, r * 0.68, r * 0.6], 0xf0b254, { ghost: i < 3, op: i < 3 ? 0.9 : 1, hit: i === 0 }));
  k.ball('ruffiniC', [4.8, -0.3, 0.9], [1.15, 0.36, 0.34], 0xc08af0, { op: 0.65 });
  k.tubes('ruffiniC', [-0.14, 0, 0.14].map((d) => ({ pts: [[3, -0.3 + d, 0.9], [4.8, -0.3 + d * 2, 1], [6.6, -0.3 + d, 0.9]] as V3[], r: 0.05 })), 0xffffff, { hit: false });
  k.tubes('coldEnd', [[1.6, 3.2], [2.2, 3.5], [2.8, 3.2]].map(([x, y]) => ({ pts: [[2.2, 2.6, 0.8], [x, y, 0.95]] as V3[], r: 0.06 })), 0x7fd6ff, { hit: false });
  k.tubes('warmEnd', [[6, 2.8], [6.6, 3, 0], [7.2, 2.8]].map(([x, y]) => ({ pts: [[6.6, 2.1, 0.8], [x, y, 0.95]] as V3[], r: 0.06 })), 0xff7d5a, { hit: false });
  const tips = [0, 1].map(() => k.mesh('probe', k.own((() => { const g = new THREE.CylinderGeometry(0.3, 0.08, 3, 14); g.translate(0, 1.5, 0); return g; })()), 0xb9c8da, {}));
  k.part('probe', { hit: [cap([-3.2, 5, 0.4], [-3.2, 7.5, 0.4], 0.3)] });
  const roads = Object.values(ends).map((e) => ({ p: path(e.pts), i: e.i }));
  const sig = k.swarm('impulse', 30, 0xfff07a, { r: 0.17, exact: true, outline: false, glow: 0.8 });
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as SomaState | null;
    const p = s?.press ?? 0;
    const sep = Number(s?.p.separation ?? 8);
    const w = Math.min(3.4, 0.35 + sep * 0.09);
    tips.forEach((t, i) => t.position.set(-1.4 + (i ? w : -w), 4.55 + (p > 0.02 ? 0.12 : 1.3) - 0.95 * p, 0.3));
    k.parts.get('epidermisT')!.group.scale.y = 1;
    const sq = 1 - 0.09 * p;
    for (const id of ['epidermisT', 'merkelC', 'meissnerC']) { const g = k.parts.get(id)!.group; g.scale.y = sq; g.position.y = -3.2 * (sq - 1) - 0.22 * p; }
    const def = clamp01((s?.dp ?? 0) * 0.8);
    pac.forEach((m, i) => m.scale.set([1.55, 1.25, 0.95, 0.65][i] * (1 + 0.1 * def), [1.05, 0.85, 0.65, 0.44][i] * (1 - 0.24 * def), [0.93, 0.75, 0.57, 0.39][i]));
    for (let i = 0; i < 30; i++) { const r = roads[i % 6]; const a = s?.fire[r.i] ?? 0; const u = mod1((s?.ph ?? 0) * 0.5 + i * 0.2); if (Math.floor(i / 6) / 5 < a) { r.p(u, v); sig.set(i, v.x, v.y, v.z + 0.12, 1); } else sig.hide(i); }
  };
};

export const SCENES: Record<string, SceneBuilder> = { eye, retinaLayers, ear, cortiOrgan, vestibular, tasteBud, olfactory, touchSkin };
export type { Kit };
