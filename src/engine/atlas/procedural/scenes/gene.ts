/** Célula y genes: célula animal, núcleo, membrana, duplicación, transcripción, procesamiento, traducción, plegamiento y proteínas. */
import * as THREE from 'three';
import { PROTEINS, type MembraneState, type ProteinState } from '../../../../simulation/atlas-models/cell';
import { codonToAa, complement, INS_MRNA, REP, TX, txDirection, type AminoState, type FoldingState, type ReplicationState, type SplicingState, type TranscriptionState, type TranslationState } from '../../../../simulation/atlas-models/genetics';
import type { SceneBuilder } from '..';
import { BASE_COLOR, bilayer, clamp01, COL, ease, golgi, helixPoint, lin, mitochondrion, mix, mod1, mol, path, reticulum, rodBetween, rodGeometry, wander } from '../bio';
import { bx, cachedGeometry, cap, dot, ell, mergeGeometries, type Kit, type Swarm, type V3 } from '../kit';
import { channel, pump } from './neuro';

const TAU = Math.PI * 2;
const DNA1 = 0x5f8fe0;
const DNA2 = 0x3fb8b0;
const NEWS = 0xf0a04a;
const RNA = 0xe0588a;
/** Colores de aminoácidos por carácter: apolar, polar, ácido, básico. */
const AAC = (a: string) => ('AVLIMFWPG'.includes(a) ? 0xf2c04a : 'DE'.includes(a) ? 0xe85a5a : 'KRH'.includes(a) ? 0x5a8ff0 : 0x6fcf8a);

/** Hebra de nucleótidos: fosfato-azúcar continuo y bases con forma distinta para purinas y pirimidinas. */
function strand(k: Kit, part: string, n: number, color: number, basePart = 'bases') {
  const b = k.swarm(part, n, color, { geo: dot(k.q), exact: true });
  const l = k.swarm(part, n, color, { geo: rodGeometry(), exact: true, outline: false });
  const r = k.swarm(basePart, n, 0xffffff, { geo: cachedGeometry('base', () => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); return g; }), exact: true });
  const D = new THREE.Vector3(); const last = new THREE.Vector3(); let li = -9;
  return {
    set(i: number, p: THREE.Vector3, to: THREE.Vector3, base: string, s = 1, len = 0.46) {
      b.set(i, p.x, p.y, p.z, 0.2 * s);
      if (li === i - 1 && last.distanceTo(p) < 1.6) rodBetween(l, i, last, p, 0.1 * s); else l.hide(i);
      last.copy(p); li = i;
      D.subVectors(to, p); const L = D.length() || 1; D.divideScalar(L);
      r.aim(i, p.x, p.y, p.z, D, [0.17 * s, Math.min(L * len, 1.05) * (base === 'A' || base === 'G' ? 1.08 : 0.92), 0.12 * s]);
      r.color(i, BASE_COLOR[base] ?? 0xffffff);
    },
    hide(i: number) { b.hide(i); l.hide(i); r.hide(i); if (li === i - 1) li = -9; },
    tint: (i: number, c: number) => b.color(i, c),
  };
}
/** Punta de flecha que marca el extremo 3′ de cada hebra. */
const tip = (k: Kit, part: string, color: number) => { const m = k.mesh(part, cachedGeometry('tip3', () => { const g = new THREE.ConeGeometry(0.34, 0.8, 12); g.rotateZ(-Math.PI / 2); return g; }), color); return (p: THREE.Vector3, d: 1 | -1, on = true) => { m.visible = on; m.position.copy(p); m.position.x += d * 0.5; m.rotation.z = d > 0 ? 0 : Math.PI; }; };

const animalCell: SceneBuilder = (k) => {
  k.view([0.14, 0.28, 1], 1.03);
  // Célula abierta: media membrana y los orgánulos a la vista.
  k.blob('plasmaMembrane', { add: [ell([0, 0, 0], [11, 8.4, 5.6])], relief: (x, y, z) => 0.14 * Math.sin(x * 1.1) * Math.sin(y * 1.2) * Math.sin(z * 1.4), shape: (d, _x, _y, z) => Math.max(d, -(d + 0.5), z - 0.4) }, 0xf0b890, { cell: 0.34 });
  k.blob('cytosol', { add: [ell([0, 0, 0], [10.5, 7.9, 5.1])], shape: (d, _x, _y, z) => Math.max(d, z + 1.7) }, 0x7f9fc8, { cell: 0.45, outline: false });
  k.blob('cellNucleus', { add: [ell([-2.6, 1, 0], [3.3, 3, 2.6])], shape: (d, x, y) => Math.max(d, -Math.max(d + 0.26, 0.2 - Math.max(0, x + 2.6) - Math.max(0, y - 1) * 0.3)) }, COL.nucleus, { cell: 0.17 });
  k.ball('nucleolusD', [-2.2, 1, 0.6], 0.9, COL.nucleolus);
  k.tubes('chromatin', Array.from({ length: 5 }, (_, i) => ({ pts: Array.from({ length: 8 }, (_, j): V3 => { const a = j * 1.3 + i * 1.7; const r = 1.1 + 0.9 * ((j * 0.37 + i * 0.2) % 1); return [-2.6 + Math.cos(a) * r * 1.1, 1 + Math.sin(a) * r, 0.7 + 0.5 * Math.sin(j + i)]; }), r: 0.1 })), 0x5fc0d8, { radial: 6 });
  reticulum(k, 'roughER', [2.4, 2.6, 0], 1.05);
  for (let i = 0; i < 4; i++) k.tube('smoothER', [[1.4 + i * 0.4, -1.8 - i * 0.55, 0], [2.8 + i * 0.4, -1.3 - i * 0.55, 0.3], [4.2 + i * 0.3, -2 - i * 0.55, 0.1], [5.4, -1.5 - i * 0.5, 0.2]], 0.2, 0xb8a0e8, { hit: i === 1 });
  golgi(k, 'golgiF', [6.4, 1.4, 0.2], 1.35);
  const ves = k.swarm('transportVesicle', 14, COL.golgi, { geo: dot(k.q), exact: true });
  k.part('transportVesicle').hit.push(ell([8, 2.6, 0.6], [0.6, 0.6, 0.4]));
  mitochondrion(k, 'mitoE', [-6.4, -3, 0.2], 0.85, { rot: 0.4 }); mitochondrion(k, 'mitoE', [0.2, -5.2, 0.2], 0.85, { rot: -0.2 }); mitochondrion(k, 'mitoE', [7, -3.4, 0.2], 0.72, { rot: 0.9 });
  for (const [x, y] of [[-7.8, 1.4], [-3.6, -4.6], [4.4, -5]]) { k.ball('lysosome', [x, y, 0.2], 0.62, 0x9ad06a, { op: 0.85 }); k.ball('lysosome', [x + 0.1, y, 0.7], 0.26, 0x3f8f3a, { hit: false, outline: false }); }
  for (const r of [0, Math.PI / 2]) { const g = new THREE.Group(); g.position.set(-0.1 + (r ? 0.75 : 0), -2.5 + (r ? 0.1 : 0), 0.7); g.rotation.z = r; k.part('centrosome').group.add(g); for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; k.rod('centrosome', [Math.cos(a) * 0.28, -0.5, Math.sin(a) * 0.28], [Math.cos(a) * 0.28, 0.5, Math.sin(a) * 0.28], 0.085, 0xf0a04a, { into: g, hit: false, outline: false }); } }
  k.part('centrosome').hit.push(ell([0.3, -2.5, 0.7], 0.7));
  k.tubes('cytoskeleton', Array.from({ length: 11 }, (_, i) => { const a = (i / 11) * TAU + 0.2; return { pts: [[0.3, -2.5, -0.8], [Math.cos(a) * 5, -1.4 + Math.sin(a) * 3.8, -1.2], [Math.cos(a) * 9.6, Math.sin(a) * 7, -1.2]] as V3[], r: 0.07 }; }), 0x9fd8a8, { radial: 5 });
  const rib = k.swarm('ribosomes', 70, 0x7a4a9a, { r: 0.13, exact: true, outline: false });
  let n = 0; for (let i = 0; n < 70 && i < 400; i++) { const x = -10 + 20 * ((i * 0.618) % 1); const y = -7.2 + 14.4 * ((i * 0.7549) % 1); if ((x / 9.4) ** 2 + (y / 6.9) ** 2 < 1 && Math.hypot((x + 2.6) / 3.8, (y - 1) / 3.5) > 1) rib.set(n++, x, y, -0.6, 1); }
  k.part('ribosomes').hit.push(ell([-6.4, 4.4, -0.4], [1, 0.7, 0.3]));
  k.fuse('mitoE', 'lysosome', 'centrosome', 'roughER', 'smoothER', 'golgiF');
  return (f) => { for (let i = 0; i < 14; i++) { const u = mod1(f.t * 0.05 + i / 14); const p = i % 2 ? lin([4, 2.4, 0.7], [6, 1.6, 0.8], u) : lin([7.6, 1.6, 0.7], [9.8, 3.4 - (i % 3), 0.6], u); ves.set(i, p[0], p[1] + 0.3 * Math.sin(i * 2), p[2], 0.26); } };
};

const nucleus: SceneBuilder = (k) => {
  k.view([0.16, 0.3, 1], 1.03);
  const pores: V3[] = Array.from({ length: 34 }, (_, i) => { const y = 1 - (2 * (i + 0.5)) / 34; const a = i * 2.4; const r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; });
  const holes = pores.filter((p) => p[2] < 0.2);
  k.blob('nuclearEnvelope', { add: [ell([0, 0, 0], 8)], cut: holes.map((p) => cap([p[0] * 7, p[1] * 7, p[2] * 7], [p[0] * 9, p[1] * 9, p[2] * 9], 0.5)), shape: (d, _x, _y, z) => Math.max(d, -(d + 0.5), z - 1.4) }, COL.nucleus, { cell: 0.3 });
  const ring = k.swarm('nuclearPores', holes.length, 0xf0c860, { geo: cachedGeometry('pore', () => { const g = new THREE.TorusGeometry(0.62, 0.2, 7, 14); g.rotateX(Math.PI / 2); return g; }), exact: true });
  holes.forEach((p, i) => { ring.aim(i, p[0] * 7.42, p[1] * 7.42, p[2] * 7.42, new THREE.Vector3(...p), 1); });
  k.part('nuclearPores').hit.push(...holes.slice(4, 14).map((p) => ell([p[0] * 7.7, p[1] * 7.7, p[2] * 7.7], 0.7)));
  k.blob('nucleolusD', { add: [ell([2.2, -1.6, 0], [2.1, 1.9, 1.8])], relief: (x, y, z) => 0.16 * Math.sin(x * 4) * Math.sin(y * 4) * Math.sin(z * 4) }, COL.nucleolus, { cell: 0.17 });
  // Cromatina: collar de nucleosomas; los tramos sueltos son activos y los apretados, silenciados.
  const N = 190; const pts: V3[] = [];
  for (let i = 0; i < 40; i++) { const a = i * 1.15; const r = 3 + 2.4 * Math.sin(i * 0.7); const y = 5.2 * Math.sin(i * 0.41 + 0.4); pts.push([Math.cos(a) * r - 0.8, y, Math.sin(a) * r * 0.55 - 0.4]); }
  k.tube('chromatin', pts, 0.09, 0x5fc0d8, { seg: 420, radial: 6 });
  const h = k.swarm('histones', N, 0xf2b8c8, { geo: cachedGeometry('hist', () => new THREE.CylinderGeometry(0.27, 0.27, 0.24, 9)), exact: true });
  const P = path(pts); const v = new THREE.Vector3(); for (let i = 0; i < N; i++) { P(i / N, v); h.set(i, v.x, v.y, v.z, 1, i, i * 0.7, 0); } k.part('histones').hit.push(ell([-2.4, 3.2, 1], [0.8, 0.8, 0.4]));
  const m = k.swarm('mrnaStrand', 24, RNA, { geo: glyphRna(), exact: true }); k.part('mrnaStrand').hit.push(ell([-5, -4, 0.6], 0.6));
  return (f) => { for (let i = 0; i < 24; i++) { const p = holes[(i * 5) % holes.length]; const u = mod1(f.t * 0.06 + i * 0.618); const r = 3 + u * 7.4; m.set(i, p[0] * r, p[1] * r, p[2] * r + 0.4, 0.8, u * 4, i, i); } };
};
const glyphRna = () => cachedGeometry('rnaBit', () => { const c = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.7, 0, 0), new THREE.Vector3(-0.25, 0.25, 0), new THREE.Vector3(0.25, -0.25, 0), new THREE.Vector3(0.7, 0, 0)]); return new THREE.TubeGeometry(c, 12, 0.1, 6); });

const membrane: SceneBuilder = (k) => {
  k.view([0.05, 0.2, 1], 1.03);
  const X = { ch: -7.4, glu: -2.6, na: 2.6, re: 7.4 };
  bilayer(k, 'lipidBilayer', { w: 23, d: 5.2, at: [0, 0, -2.3], holes: Object.values(X).map((x): [number, number, number] => [x, 1.8, 1.25]) });
  k.part('lipidBilayer', { anchor: [-10.6, 0.6, 0.2] });
  const cho = k.swarm('cholesterol', 26, 0xf0e07a, { geo: cachedGeometry('chol', () => new THREE.CapsuleGeometry(0.15, 0.5, 3, 7)), exact: true });
  for (let i = 0; i < 26; i++) { const x = -11 + ((i * 1.71) % 22); cho.set(i, x, (i % 2 ? 0.45 : -0.45), 0.3, 1, 0, 0, 0.1); } k.part('cholesterol').hit.push(ell([0, 0.5, 0.4], [0.3, 0.4, 0.2]));
  const ch = channel(k, 'ionChannelM', [X.ch, 0, -0.1], 0x4fb0d8, { r: 0.55, h: 1.5 });
  const gl = pump(k, 'glutM', [X.glu, 0.15, 0.1], 0x67c587, 0.95);
  const na = pump(k, 'nakPumpM', [X.na, 0.15, 0.1], 0xf0a83c, 1);
  k.blob('receptorM', { add: [cap([X.re - 0.45, -1.6, 0], [X.re - 0.45, 1.5, 0], 0.42), cap([X.re + 0.45, -1.6, 0], [X.re + 0.45, 1.5, 0], 0.42), ell([X.re - 0.8, 2.3, 0], [0.8, 0.9, 0.7]), ell([X.re + 0.8, 2.3, 0], [0.8, 0.9, 0.7]), ell([X.re, -2.3, 0], [1.1, 0.8, 0.7])], blend: 0.35 }, 0xb48cf0, { cell: 0.13 });
  k.tubes('glycocalyx', Array.from({ length: 9 }, (_, i) => { const x = -10.8 + i * 2.7; return { pts: [[x, 1.1, -1.2], [x + 0.2, 1.9, -1.1], [x - 0.1, 2.6, -1.2]] as V3[], r: 0.09 }; }), 0x9fd8b0, { radial: 6 });
  k.tubes('glycocalyx', Array.from({ length: 9 }, (_, i) => { const x = -10.8 + i * 2.7; return { pts: [[x + 0.1, 2.2, -1.15], [x + 0.6, 2.9, -1]] as V3[], r: 0.08 }; }), 0x9fd8b0, { radial: 6, hit: false });
  const O = mol(k, 'oxygenP', 30, 'o2', COL.o2, { exact: true });
  const N = mol(k, 'sodiumIon', 64, 'ion', COL.na, { exact: true, outline: false });
  const K = mol(k, 'potassiumIon', 60, 'oct', COL.k, { exact: true, outline: false });
  const G = mol(k, 'glucoseP', 34, 'hex', COL.glucose, { exact: true });
  const A = mol(k, 'atpP', 5, 'atp', COL.atp, { exact: true });
  const L = mol(k, 'ligandP', 8, 'star', 0xf26d9a, { exact: true });
  const S = mol(k, 'secondMessenger', 26, 'pent', 0xf5d04c, { exact: true, outline: false });
  for (const [id, p] of [['oxygenP', [-10.4, 4.6, 1]], ['sodiumIon', [-5, 5, 1]], ['potassiumIon', [-5, -5, 1]], ['glucoseP', [-1.4, 5, 1]], ['atpP', [4, -4, 1]], ['ligandP', [9, 5, 1]], ['secondMessenger', [8.6, -4.8, 1]]] as Array<[string, V3]>) k.part(id).hit.push(ell(p, 0.45));
  return (f) => {
    const s = f.s as MembraneState | null;
    const ph = s?.ph ?? 0; const op = Number(s?.p.channelOpen ?? 0.4);
    ch(op); const cy = mod1(ph * 0.4); gl(cy < 0.5 ? 1 - ease(cy * 2) : ease(cy * 2 - 1));
    const pc = mod1(s?.pump ?? 0); na(pc < 0.5 ? ease(pc * 2) : 1 - ease(pc * 2 - 1));
    for (let i = 0; i < 30; i++) { const u = mod1(f.t * 0.07 + i * 0.618); const x = -11 + 22 * ((i * 0.7549) % 1); const w = wander(i, f.t, 0.3); O.set(i, x + w[0], 6 - 11.5 * u, 0.9 + 0.3 * w[2], 0.22, w[0] * 3, i, 0); }
    const inNa = clamp01((s?.na ?? 12) / 40); const inK = clamp01((s?.k ?? 140) / 150);
    const cloud = (sw: Swarm, i: number, out: boolean, sz: number, o: number) => { const w = wander(i + o, f.t * 0.8, 0.4); sw.set(i, -11 + 22 * ((i * 0.618 + o * 0.1) % 1) + w[0], (out ? 1 : -1) * (3.4 + 2.6 * ((i * 0.7549) % 1)) + w[1], 0.7 + w[2] * 0.6, sz, w[0] * 2, i, 0); };
    for (let i = 0; i < 64; i++) { if (i < 6) { const u = mod1(ph * 0.5 + i / 6); if (i / 6 < op + 0.05) N.set(i, X.ch, 4 - 8 * u, 0.7, 0.2); else N.hide(i); } else if (i < 9) { const u = pc < 0.5 ? pc * 2 : 1; const y = u < 0.35 ? -4 + u * 8 : u < 0.7 ? -1.1 : -1.1 + (u - 0.7) * 15; if (pc < 0.52) N.set(i, X.na - 0.4 + (i - 6) * 0.4, y, 1, 0.2); else N.hide(i); } else if (i < 47) cloud(N, i, true, 0.2, 0); else if ((i - 47) / 17 < inNa) cloud(N, i, false, 0.2, 3); else N.hide(i); }
    for (let i = 0; i < 60; i++) { if (i < 2) { if (pc >= 0.5) { const u = pc * 2 - 1; const y = u < 0.35 ? 4.4 - u * 9 : u < 0.7 ? 1.2 : 1.2 - (u - 0.7) * 17; K.set(i, X.na - 0.25 + i * 0.5, y, 1, 0.24); } else K.hide(i); } else if (i < 50) { if ((i - 2) / 48 < inK) cloud(K, i, false, 0.23, 7); else K.hide(i); } else cloud(K, i, true, 0.23, 9); }
    const go = Number(s?.p.glucoseOut ?? 5) / 20; const gi = clamp01((s?.glu ?? 1) / 12); const tr = Number(s?.p.glut ?? 0.6) > 0;
    for (let i = 0; i < 34; i++) { if (i === 0) { if (tr && go > 0) { const u = cy < 0.5 ? cy * 2 : 1; G.set(0, X.glu, u < 0.4 ? 4.4 - u * 8 : u < 0.7 ? 1.2 - (u - 0.4) * 5 : -0.3 - (u - 0.7) * 13, 1, cy < 0.52 ? 0.32 : 0.01); } else G.hide(0); } else if (i < 21) { if ((i - 1) / 20 < 0.15 + go) cloud(G, i, true, 0.3, 4); else G.hide(i); } else if ((i - 21) / 13 < gi) cloud(G, i, false, 0.3, 6); else G.hide(i); }
    const at = Number(s?.p.atpSupply ?? 1);
    for (let i = 0; i < 5; i++) { const w = wander(i, f.t, 0.3); if (i / 5 < at) { if (i === 0 && pc < 0.5) A.set(0, X.na + 1.7 - pc, -2.4, 1.1, 0.42 * (1 - pc), 0, 0, 0.4); else A.set(i, X.na + 1.6 + i * 0.7 + w[0], -4 - (i % 2) * 0.9 + w[1], 1, 0.36, 0, 0, i); } else A.hide(i); }
    for (let i = 0; i < 8; i++) { const w = wander(i + 5, f.t, 0.4); if (i === 0) { const u = mod1(ph * 0.12); L.set(0, X.re, u < 0.3 ? 5.4 - (u / 0.3) * 2.8 : u < 0.85 ? 2.6 : 2.6 + (u - 0.85) * 18, 0.9, 0.4); } else L.set(i, 5.2 + (i * 0.83) % 6 + w[0], 4 + (i % 3) + w[1], 0.8, 0.33, 0, 0, w[2]); }
    const uu = mod1(ph * 0.12); for (let i = 0; i < 26; i++) { const u = mod1(ph * 0.35 + i / 26); if (uu > 0.32 && i / 26 < (uu - 0.3) * 2.2) { const a = -Math.PI / 2 + ((i * 0.618) % 1 - 0.5) * 2.4; S.set(i, X.re + Math.cos(a) * (0.8 + 3 * u), -2.8 + Math.sin(a) * (0.4 + 2.8 * u), 1, 0.17, i, 0, u * 4); } else S.hide(i); }
  };
};

const replication: SceneBuilder = (k) => {
  k.view([0.04, 0.12, 1], 1.02);
  const n = REP.len; const G = { x0: -11.6, rise: 0.49, r: 1.15 };
  const top = strand(k, 'laggingTemplate', n, DNA1); const bot = strand(k, 'leadingTemplate', n, DNA2);
  const lead = strand(k, 'leadingStrand', n, NEWS); const lag = strand(k, 'okazakiFragments', n, NEWS);
  const T = [tip(k, 'laggingTemplate', DNA1), tip(k, 'leadingTemplate', DNA2), tip(k, 'leadingStrand', NEWS), tip(k, 'okazakiFragments', NEWS)];
  const mover = (id: string, at: V3, r: number) => { const g = new THREE.Group(); k.part(id, { hit: [ell(at, r)], anchor: at }).group.add(g); return g; };
  const hel = mover('helicase', [2, 0, 0.4], 1.2);
  { const s = k.swarm('helicase', 6, 0xf5d04c, { geo: dot(k.q), exact: true, into: hel }); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; s.set(i, 0, Math.cos(a) * 1.0, Math.sin(a) * 1.0, [0.62, 0.6, 0.6]); } }
  const topo = mover('topoisomerase', [8, 0, 0.6], 1.1);
  k.blob('topoisomerase', { add: [cap([-0.7, -1.3, 0.4], [0.7, -1.3, 0.4], 0.6), cap([-0.9, -1.1, 0.4], [-0.9, 1.1, 0.4], 0.46), cap([0.9, -1.1, 0.4], [0.9, 1.1, 0.4], 0.46)], blend: 0.3 }, 0xd87ac0, { cell: 0.12, into: topo });
  const clampPol = (id: string, c: number, at: V3) => { const g = mover(id, at, 1.3); k.blob(id, { add: [ell([0, 0.7, 0], [1.25, 0.95, 1.1]), ell([-0.8, -0.55, 0.1], [0.7, 0.85, 0.9]), ell([0.8, -0.55, 0.1], [0.62, 0.8, 0.9])], blend: 0.3 }, c, { cell: 0.13, into: g, op: 0.72 }); k.mesh(id, cachedGeometry('ringP', () => { const t = new THREE.TorusGeometry(0.95, 0.24, 9, 22); t.rotateY(Math.PI / 2); return t; }), mix(c, 0xffffff, 0.3), { into: g, at: [-1.5, 0, 0] }); return g; };
  const pLead = clampPol('polymeraseLead', 0x67c587, [-2, -3.6, 0.4]); const pLag = clampPol('polymeraseLag', 0x5aa9e6, [-5, 3.6, 0.4]);
  const prim = mover('primase', [0, 3.4, 0.6], 0.8); k.blob('primase', { add: [ell([0, 0, 0], [0.8, 0.7, 0.7]), ell([0.5, 0.5, 0], 0.5)], blend: 0.2 }, 0xe0503a, { cell: 0.11, into: prim, op: 0.85 });
  const lig = mover('ligase', [-7, 3.6, 0.7], 0.8); k.blob('ligase', { add: [cap([-0.6, 0, 0], [0.6, 0, 0], 0.46), ell([0, 0.55, 0], 0.5)], blend: 0.2 }, 0xb48cf0, { cell: 0.1, into: lig, op: 0.9 });
  const ssb = k.swarm('ssbProteins', 14, 0x9fd8b0, { geo: dot(k.q), exact: true }); k.part('ssbProteins').hit.push(ell([-0.6, 2.6, 0.7], 0.5));
  const nt = mol(k, 'nucleotidesP', 44, 'pent', 0xffffff, { exact: true }); k.part('nucleotidesP').hit.push(ell([-9.6, -6.2, 1], 0.4), ell([-9.6, 6.2, 1], 0.4), ell([9.6, 6.2, 0], 0.3), ell([9.6, -6.2, 0], 0.3));
  for (const [id, p] of [['laggingTemplate', [-10, 2.6, 0]], ['leadingTemplate', [-10, -2.6, 0]], ['leadingStrand', [-8, -3.6, 0]], ['okazakiFragments', [-8, 3.8, 0]], ['bases', [6, 0, 0]]] as Array<[string, V3]>) k.part(id).hit.push(ell(p, [1.4, 0.4, 0.4]));
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const c = new THREE.Vector3(); const m = new THREE.Vector3();
  const Y = 2.55; const gap = 1.7;
  const pos = (i: number, fork: number, st: 0 | 1, tw: number, o: THREE.Vector3) => { const d = ease((fork - i) / 6); helixPoint(i + tw, G, st, o); o.x = G.x0 + i * G.rise; if (d > 0) { const y = (st ? -1 : 1) * (Y - 0.3 * Math.sin(i * 0.3)); o.y += (y - o.y) * d; o.z += (0 - o.z) * d; } return o; };
  return (f) => {
    const s = f.s as ReplicationState | null;
    const seq = s?.seq ?? 'ATGC'.repeat(12); const fork = s?.fork ?? 22; const tw = ((s?.twist ?? 0) * 0.15) % 10.5; const L = s ? s.lead : 19;
    const fr = s?.frags ?? [{ hi: 12, lo: 0, pos: 0, primer: 0, lig: false }];
    for (let i = 0; i < n; i++) {
      pos(i, fork, 0, tw, a); pos(i, fork, 1, tw, b);
      const ot = i < fork - 1 ? m.set(a.x, a.y + 1, a.z) : m.copy(b); top.set(i, a, ot, seq[i], 1, i < fork - 1 ? 0.8 : 0.46);
      const ob = i < fork - 1 ? m.set(b.x, b.y - 1, b.z) : m.copy(a); bot.set(i, b, ob, complement(seq[i]), 1, i < fork - 1 ? 0.8 : 0.46);
      if (i < L) { c.set(b.x, b.y - gap, 0); lead.set(i, c, m.set(b.x, b.y, 0), seq[i], 1, 0.46); } else lead.hide(i);
      const F = fr.find((q) => i >= q.lo && i < q.hi);
      if (F && i >= F.pos) { const pr = i >= F.hi - F.primer; c.set(a.x, a.y + gap, 0); lag.set(i, c, m.set(a.x, a.y, 0), complement(seq[i], pr), 1, 0.46); lag.tint(i, pr ? 0xe0503a : NEWS); } else lag.hide(i);
    }
    T[0](pos(n - 1, fork, 0, tw, a), 1); T[1](pos(0, fork, 1, tw, a), -1); c.set(G.x0 + Math.max(0, Math.floor(L) - 1) * G.rise, -Y - gap, 0); T[2](c, 1, L > 1);
    const ac = [...fr].reverse().find((q) => q.pos > q.lo); const cur = ac ?? fr[fr.length - 1]; if (cur) { c.set(G.x0 + Math.ceil(cur.pos) * G.rise, Y + gap, 0); T[3](c, -1); } else T[3](c, -1, false);
    hel.position.set(G.x0 + (fork - 0.5) * G.rise, 0, 0); hel.rotation.x = f.t * 2; hel.visible = fork < n;
    topo.position.set(Math.min(G.x0 + (fork + 9) * G.rise, 13), 0, 0); topo.visible = fork < n - 9; topo.scale.y = 1 + 0.08 * Math.sin(f.t * 3);
    pLead.position.set(G.x0 + L * G.rise, -Y - gap * 0.5, 0.1); pLead.rotation.set(Math.PI, 0, 0); pLead.visible = L < n;
    pLag.visible = !!ac; if (ac) { pLag.position.set(G.x0 + ac.pos * G.rise, Y + gap * 0.5, 0.1); pLag.rotation.y = Math.PI; }
    const pb = s?.stage === 1 && fr.length > 0; const lf = fr[fr.length - 1]; prim.visible = pb || !s; if (lf) prim.position.set(G.x0 + (lf.hi - 1.5) * G.rise, Y + gap + 0.8, 0.7); else prim.position.set(0, 4.4, 0.7);
    const li = s?.stage === 5 ? fr.map((q) => q.lig).lastIndexOf(true) : -1; lig.visible = li >= 0 || !s; lig.position.set(li >= 0 ? G.x0 + (fr[li].hi - 0.5) * G.rise : -6, Y + gap + 0.75, 0.6);
    const lo = lf ? lf.hi : 0; for (let i = 0; i < 14; i++) { const x = lo + 1 + i * 1.6; if (x < fork - 2) { pos(x, fork, 0, tw, a); ssb.set(i, a.x, a.y + 0.45, a.z + 0.2, [0.42, 0.36, 0.42]); } else ssb.hide(i); }
    const av = Number(s?.p.nucleotides ?? 1); for (let i = 0; i < 44; i++) { const w = wander(i, f.t, 0.5); if (i / 44 >= av * 0.7) { nt.hide(i); continue; } nt.set(i, -11.5 + 23 * ((i * 0.618) % 1) + w[0], (i % 2 ? 1 : -1) * (5.6 + 1.2 * ((i * 0.7549) % 1)) + w[1], w[2], 0.24, w[0] * 2, w[1] * 2, 0); nt.color(i, BASE_COLOR['ATGC'[i % 4]]); }
  };
};

const transcription: SceneBuilder = (k) => {
  k.view([0.04, 0.12, 1], 1.02);
  const n = TX.len; const G = { x0: -11.6, rise: 0.54, r: 1.15 };
  const top = strand(k, 'dnaTop', n, DNA1); const bot = strand(k, 'dnaBottom', n, DNA2); const rna = strand(k, 'mrnaStrand', 40, RNA, 'mrnaStrand');
  const T = [tip(k, 'dnaTop', DNA1), tip(k, 'dnaBottom', DNA2), tip(k, 'mrnaStrand', RNA)];
  k.part('dnaTop').hit.push(ell([-9, 1, 0], [1.4, 0.4, 0.4])); k.part('dnaBottom').hit.push(ell([-9, -1, 0], [1.4, 0.4, 0.4])); k.part('bases').hit.push(ell([9, 0, 0], [1.2, 0.5, 0.4]));
  k.part('mrnaStrand').hit.push(ell([-3.6, 5.4, 0], [2, 0.7, 0.4]));
  const pro = new THREE.Group(); k.part('promoter', { hit: [ell([-10, -2.4, 0], [1.7, 0.4, 0.5])], anchor: [-10, -2.2, 0.4] }).group.add(pro); k.box('promoter', [0, 0, 0], [1.6, 0.17, 1.2], 0xf5d04c, { into: pro, hit: false }); k.rod('promoter', [1.5, 0.1, 0], [1.5, 1, 0], 0.09, 0xf5d04c, { into: pro, hit: false }); k.mesh('promoter', cachedGeometry('tip3', () => { const g = new THREE.ConeGeometry(0.34, 0.8, 12); g.rotateZ(-Math.PI / 2); return g; }), 0xf5d04c, { into: pro, at: [2, 1, 0], scale: 0.8 });
  const pol = new THREE.Group(); k.part('rnaPolymerase', { hit: [ell([-6, 0.4, -0.4], [2.6, 2.4, 1.6])], anchor: [-6, 2, 0.8] }).group.add(pol);
  k.blob('rnaPolymerase', { add: [ell([-0.6, 1.2, -0.7], [2.7, 1.9, 1.5]), ell([0.6, -1.4, -0.7], [2.5, 1.6, 1.4]), ell([2, 0.4, -0.8], [1.3, 1.7, 1.2])], blend: 0.7 }, 0x67c587, { cell: 0.2, into: pol, op: 0.5, ghost: false });
  const nt = mol(k, 'nucleotidesP', 34, 'pent', 0xffffff, { exact: true }); k.part('nucleotidesP').hit.push(ell([8, -5, 0.6], 0.4), ell([9.4, 5.6, 0], 0.3));
  const term = k.swarm('releaseSignal', 1, 0xe0503a, { geo: cachedGeometry('stopH', () => new THREE.CylinderGeometry(0.55, 0.55, 0.3, 8)), exact: true }); k.part('releaseSignal').hit.push(ell([10.6, -2.4, 0], 0.5));
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const m = new THREE.Vector3(); const p = new THREE.Vector3();
  return (f) => {
    const s = f.s as TranscriptionState | null;
    const seq = s?.top ?? 'ATGC'.repeat(11); const dir = s ? txDirection(s.p) : 1; const at = (q: number) => (dir > 0 ? q : n - 1 - q);
    const len = s ? s.rna.length : 0; const pos = s?.pos ?? TX.promoter; const open = s ? s.open * (1 - ease(s.free * 2)) : 0;
    const X = (i: number) => G.x0 + i * G.rise;
    const cx = at(pos - 2.5);
    for (let i = 0; i < n; i++) { helixPoint(i, G, 0, a); helixPoint(i, G, 1, b); const d = open * ease((5.4 - Math.abs(i - cx)) / 2.4); if (d > 0) { a.y += (1.55 - a.y) * d; a.z += (-0.2 - a.z) * d; b.y += (-1.55 - b.y) * d; b.z += (-0.2 - b.z) * d; } top.set(i, a, d > 0.4 ? m.set(a.x, a.y - 1, a.z) : b, seq[i], 1, d > 0.4 ? 0.8 : 0.46); if (i === n - 1) T[0](a, 1); bot.set(i, b, d > 0.4 ? m.set(b.x, b.y + 1, b.z) : a, complement(seq[i]), 1, d > 0.4 ? 0.8 : 0.46); if (i === 0) T[1](b, -1); }
    // El híbrido ARN-ADN ocupa unas 7 bases; lo más antiguo (5′) ya salió de la polimerasa.
    const side = dir > 0 ? -1 : 1; const free = s?.free ?? 0; const hx = X(at(pos - 1)); let shown = false;
    for (let j = 0; j < 40; j++) {
      if (j >= len) { rna.hide(j); continue; }
      const back = len - 1 - j; 
      if (back < 7) p.set(X(at(pos - 1 - back)), side * 1.55 + -side * 0.95, 0.15); else { const q = back - 7; p.set(hx - dir * (7 * G.rise + 0.35 * q - 0.1 * Math.sin(q)), -side * (0.6 + 4.2 * ease(q / 9) + 0.35 * Math.sin(q * 0.7)), 0.5 + 0.5 * Math.sin(q * 0.5)); }
      if (free > 0) { const fl: V3 = [-8 + j * 0.42, -side * (5.2 + 0.4 * Math.sin(j * 0.6 + f.t)), 0.6]; const e = ease(free * 1.6); p.set(p.x + (fl[0] - p.x) * e, p.y + (fl[1] - p.y) * e, p.z + (fl[2] - p.z) * e); }
      m.set(p.x, p.y + (back < 7 && free < 0.3 ? side : -side) * 1, p.z); rna.set(j, p, m, s!.rna[j], 1, 0.62);
      if (j === len - 1) { T[2](p, free > 0.5 ? 1 : (dir as 1 | -1)); shown = true; }
    }
    if (!shown) T[2](p, 1, false);
    const e0 = s && s.stage === 0 ? 1 - ease(s.t / 1.8) : 0; pol.position.set(X(at(pos - 1.5)) - dir * 0.2, e0 * 5 + (s ? 3.6 * ease(free * 1.8 - 0.4) : 0), 0); pol.rotation.y = dir > 0 ? 0 : Math.PI; if (dir < 0) pol.position.z = -1.2; else pol.position.z = 0;
    pro.position.set(X(at(2.6)), -2.1, 0); pro.rotation.y = dir > 0 ? 0 : Math.PI;
    term.set(0, X(at(TX.end + 1)), -2.1, 0, 1, Math.PI / 2);
    const av = Number(s?.p.nucleotides ?? 1); for (let i = 0; i < 34; i++) { if (i / 34 >= av) { nt.hide(i); continue; } const w = wander(i, f.t, 0.6); nt.set(i, -10 + 21 * ((i * 0.618) % 1) + w[0], (i % 2 ? 4.4 : -4.4) + (i % 2 ? 1 : -1) * 1.6 * ((i * 0.7549) % 1) + w[1], -0.6 + w[2], 0.24, w[0] * 2, w[1], 0); nt.color(i, BASE_COLOR['AUGC'[i % 4]]); }
  };
};

const splicing: SceneBuilder = (k) => {
  k.view([0.02, 0.1, 1], 1.03);
  // Longitudes proporcionales: exones como tramos gruesos numerados por anillos, intrones como cadena fina.
  const U = 0.052; const L = { e: [60, 45, 75], i: [90, 110] };
  const seg = (id: string, n: number, c: number, r: number) => { const s = k.swarm(id, n, c, { geo: dot(k.q), exact: true }); const l = k.swarm(id, n, c, { geo: rodGeometry(), exact: true, outline: false }); const v0 = new THREE.Vector3(); return (P: V3[], on = true) => { let ok = false; for (let i = 0; i < n; i++) { if (!on || !P[i]) { s.hide(i); l.hide(i); ok = false; continue; } const v = new THREE.Vector3(...P[i]); s.set(i, v.x, v.y, v.z, r); if (ok) rodBetween(l, i, v0, v, r * 0.8); else l.hide(i); v0.copy(v); ok = true; } }; };
  const EN = [9, 7, 11]; const IN = [16, 19];
  const EC = [0xf0a04a, 0x5fb8e8, 0x8fd06a];
  const ex = EN.map((n, i) => seg('exons', n, EC[i], 0.36)); const ins = IN.map((n) => seg('introns', n, 0x9a93b8, 0.15));
  const mk = k.swarm('exonMarks', 6, 0xffffff, { geo: cachedGeometry('mark', () => { const t = new THREE.TorusGeometry(0.46, 0.09, 6, 18); t.rotateY(Math.PI / 2); return t; }), exact: true, outline: false });
  k.part('exonMarks').hit.push(ell([-9.6, 0, 0.6], 0.4));
  const cp = k.mesh('cap5', dot(k.q), 0xe0503a, { scale: 0.62 }); k.part('cap5').hit.push(ell([-11.2, 0, 0], 0.6));
  const pA = k.swarm('polyA', 22, 0xf5e05a, { geo: dot(k.q), exact: true }); k.part('polyA').hit.push(ell([10.6, 0, 0], [1.6, 0.5, 0.4]));
  k.part('exons').hit.push(ell([-9.2, 0, 0], [1.6, 0.5, 0.4]), ell([1.2, 0, 0], [1.2, 0.5, 0.4])); k.part('introns').hit.push(ell([-4.6, 0, 0], [2, 0.5, 0.4]), ell([-4.6, 5, 0], [1, 0.4, 0.3]), ell([-4.6, -5, 0], [1, 0.4, 0.3]));
  const sp = [0, 1].map(() => { const g = new THREE.Group(); k.part('spliceosome').group.add(g); k.blob('spliceosome', { add: [ell([-1.2, 0.2, 0], [1.2, 1.1, 1]), ell([1.2, 0.2, 0], [1.2, 1.1, 1]), ell([0, 1.3, -0.2], [1.3, 1, 1]), ell([-0.4, -1, 0], [0.8, 0.7, 0.8]), ell([0.7, -0.9, 0], [0.7, 0.7, 0.8])], blend: 0.3 }, 0x7fb0a0, { cell: 0.15, into: g, op: 0.55, name: 'sp' }); return g; });
  k.part('spliceosome').hit.push(ell([-4.6, 1.4, 0.4], [1.8, 1.4, 0.9]));
  const line = (x0: number, len: number, n: number, y = 0): V3[] => Array.from({ length: n }, (_, i): V3 => [x0 + (len * (i + 0.5)) / n, y + 0.12 * Math.sin(x0 + i), 0]);
  const mixP = (A: V3[], B: V3[], e: number) => A.map((p, i) => lin(p, B[i], e));
  /** Lazo: el extremo 5′ del intrón se une al punto de ramificación y deja una cola corta. */
  const lariat = (c: V3, n: number, R: number): V3[] => Array.from({ length: n }, (_, i): V3 => { const m = n - 4; if (i < m) { const a = -Math.PI / 2 - 0.3 + (i / (m - 1)) * (TAU - 0.05); return [c[0] + Math.cos(a) * R, c[1] + Math.sin(a) * R, c[2]]; } return [c[0] + 0.35 + (i - m) * 0.32, c[1] - R - 0.15 - (i - m) * 0.2, c[2]]; });
  return (f) => {
    const s = f.s as SplicingState | null; const u = s?.u ?? 0; const alt = !!s?.p.exonSkip && s.p.exonSkip !== 'false';
    const lenE = L.e.map((x) => x * U); const lenI = L.i.map((x) => x * U);
    const xs = (cut1: number, cut2: number, drop: number) => { const w = [lenE[0], lenI[0] * (1 - cut1), lenE[1] * (1 - drop), lenI[1] * (1 - cut2), lenE[2]]; const tot = w.reduce((p, q) => p + q, 0); let x = -tot / 2; return w.map((q) => { const r = [x, q] as [number, number]; x += q; return r; }); };
    // 0 transcrito · 1 casquete · 2 ensamblaje · 3 primer corte · 4 segundo corte y unión · 5 cola poli-A.
    const c1 = ease(u - 3); const c2 = ease(alt ? u - 3 : u - 4); const S = xs(c1, c2, alt ? c1 : 0);
    ex[0](line(S[0][0], S[0][1], EN[0])); ex[2](line(S[4][0], S[4][1], EN[2]));
    const l1: V3 = [-6.4, 5.4 - 0.4 * Math.sin(f.t * 0.5), 0]; const l2: V3 = [alt ? 2.4 : 5.6, 5.6 + 0.3 * Math.sin(f.t * 0.6), 0];
    const run = (sw: (typeof ins)[0], sl: [number, number], full: number, n: number, e: number, L0: V3, R: number) => { const base = line(sl[0] + sl[1] / 2 - full / 2, full, n); const bow = base.map((p, i): V3 => [p[0], p[1] + Math.sin((Math.PI * i) / (n - 1)) * 3 * ease(clamp01(u - 2)) * (1 - e), 0]); sw(mixP(bow, lariat(L0, n, R), e), e < 0.999 || u < 5.6); };
    run(ins[0], S[1], lenI[0], IN[0], c1, l1, 1.3); run(ins[1], S[3], lenI[1], IN[1], c2, l2, 1.5);
    const mid = line(S[2][0], lenE[1], EN[1]); ex[1](alt ? mixP(mid, mid.map((p): V3 => [p[0] - 1.6, 5.4, 0]), c1) : mid);
    const mks = [[S[0], 1], [S[2], 2], [S[4], 3]] as Array<[[number, number], number]>; let q = 0; mks.forEach(([sl, c], j) => { const l = lenE[j]; for (let i = 0; i < c; i++) { const x = sl[0] + l / 2 + (i - (c - 1) / 2) * 0.42; if (alt && j === 1) mk.set(q++, x - 1.6 * c1, 5.4 * c1, 0, 1); else mk.set(q++, x, 0.12 * Math.sin(sl[0] + i), 0, 1); } });
    const cpE = ease(u - 1); cp.visible = cpE > 0.02; cp.position.set(S[0][0] - 0.35 - (1 - cpE) * 2, (1 - cpE) * 3, 0);
    const pe = ease(u - 5) * 22; for (let i = 0; i < 22; i++) if (i < pe) pA.set(i, S[4][0] + S[4][1] + 0.25 + i * 0.29, 0.25 * Math.sin(i * 0.7 + f.t), 0, 0.22); else pA.hide(i);
    [[S[1], c1, 0], [S[3], c2, 1]].forEach(([sl, c, j]) => { const g = sp[j as number]; const a = sl as [number, number]; const inn = ease(u - 1.9 - (j as number) * 0.15); const out = alt ? ease(u - 4) : ease(u - 3.95 - (j as number)); const vis = inn * (1 - out); g.visible = vis > 0.02 && !(alt && j === 1 && (c as number) > 0.5); g.position.set(a[0] + a[1] / 2, 0.9 + (1 - inn) * 4 + out * 4, 0.6); g.scale.setScalar(Math.max(0.05, vis) * 1.1); });
  };
};

/** ARNt en L: brazo aceptor arriba y anticodón abajo. */
const trnaGeo = () => cachedGeometry('trna', () => { const t = (p: number[][], r: number) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((q) => new THREE.Vector3(...q))), 22, r, 7); return mergeGeometries([t([[0, -2.3, 0], [0.24, -1.2, 0.1], [0.1, 0, 0], [0.2, 1, 0], [0.05, 2.1, 0]], 0.2), t([[0, -2.3, 0], [-0.24, -1.2, -0.1], [-0.12, 0, 0], [-0.2, 0.9, 0], [-0.1, 1.5, 0]], 0.2), t([[-0.1, 0.4, 0], [-0.75, 0.75, 0.1], [-0.95, 0.2, 0], [-0.2, 0.1, 0]], 0.15), t([[0.1, 0.4, 0], [0.75, 0.55, -0.1], [0.9, 0, 0], [0.2, 0, 0]], 0.15)])!; });
const translation: SceneBuilder = (k) => {
  k.view([0.03, 0.1, 1], 1.03);
  const cod = INS_MRNA.length / 3; const W = 2.5; const nb = INS_MRNA.length;
  const small = k.blob('smallSubunit', { add: [ell([-0.4, -3.4, -1.2], [5, 1.7, 1.7]), ell([3.4, -2.7, -1.2], [1.7, 1.3, 1.4])], blend: 0.6, relief: (x, y, z) => 0.14 * Math.sin(x * 2.3) * Math.sin(y * 3) * Math.sin(z * 2.6) }, 0x8fb0e0, { cell: 0.24, op: 0.82 });
  const large = k.blob('largeSubunit', { add: [ell([0, 3.4, -1.7], [5.4, 4, 2]), ell([-4.2, 5, -1.7], [1.5, 1.8, 1.4]), ell([4, 5.6, -1.7], [1.5, 1.7, 1.3]), ell([0, 7, -1.7], [1.8, 1.3, 1.4])], blend: 0.7, relief: (x, y, z) => 0.18 * Math.sin(x * 2) * Math.sin(y * 2.3) * Math.sin(z * 2.2), shape: (d, x, y, z) => Math.max(d, -(Math.hypot(x + 0.4, z + 0.5) - 0.75 + (y < 3.4 ? 9 : 0))) }, 0x5f86c8, { cell: 0.27, op: 0.6 });
  const mr = k.swarm('mrnaT', nb, RNA, { geo: dot(k.q), exact: true }); const mb = k.swarm('mrnaT', nb, 0xffffff, { geo: cachedGeometry('base', () => { const g = new THREE.BoxGeometry(1, 1, 1); g.translate(0, 0.5, 0); return g; }), exact: true });
  k.part('mrnaT').hit.push(ell([-9, -1.9, 0.4], [1.8, 0.5, 0.4]), ell([9, -1.9, 0.4], [1.8, 0.5, 0.4]));
  const ids = ['trnaE', 'trnaP', 'trnaA']; const tc = [0x9aa8b8, 0x67c587, 0xf0a04a];
  const tr = ids.map((id, i) => { const g = new THREE.Group(); k.part(id, { hit: [ell([(i - 1) * W, 1, 0.6], [0.9, 2, 0.5])], anchor: [(i - 1) * W, 1, 0.9] }).group.add(g); k.mesh(id, trnaGeo(), tc[i], { into: g }); const ab = [-1, 0, 1].map((q) => k.mesh(id, cachedGeometry(`acb${id}${q}`, () => new THREE.BoxGeometry(0.42, 0.7, 0.3)), 0xffffff, { into: g, at: [q * 0.62, -2.75, 0] })); return { g, ab }; });
  const pc = k.swarm('peptide', 14, 0xffffff, { geo: dot(k.q), exact: true }); const pl = k.swarm('peptide', 14, 0xf4ead0, { geo: rodGeometry(), exact: true, outline: false });
  k.part('peptide').hit.push(ell([-0.4, 5, 0.8], [0.8, 1.6, 0.5]));
  const rel = k.ball('releaseFactor', [W, 1, 0.6], [0.9, 2.2, 0.7], 0xe0503a, { op: 0.85 });
  const gtp = mol(k, 'gtpP', 6, 'atp', 0xa8f07a, { exact: true }); k.part('gtpP').hit.push(ell([6.6, 0.4, 0.8], 0.4));
  k.part('largeSubunit', { anchor: [4.4, 6, 0] }); k.part('smallSubunit', { anchor: [-4.4, -3.6, 0.4] });
  const setT = (i: number, codon: number, x: number, y: number, on: boolean, rot = 0) => { const t = tr[i]; t.g.visible = on && codon >= 0 && codon < cod; if (!t.g.visible) return; t.g.position.set(x, y, 0.55); t.g.rotation.z = rot; const c = INS_MRNA.slice(codon * 3, codon * 3 + 3); t.ab.forEach((m, q) => { (m.material as THREE.MeshToonMaterial).color.setHex(BASE_COLOR[complement(c[q] ?? 'A', true)]); }); };
  const A = new THREE.Vector3(); const B = new THREE.Vector3();
  return (f) => {
    const s = f.s as TranslationState | null; const i = s?.i ?? 1; const sub = s?.sub ?? 2; const x = s?.x ?? 0.2; const pep = s?.pep ?? 'M'; const e = ease(x);
    // El codón P queda en x = 0; durante la translocación el ARNm avanza un codón hacia la izquierda.
    const P = sub === 0 ? 0 : i - 1 + (sub === 3 ? e : 0);
    for (let b = 0; b < nb; b++) { const cx = (Math.floor(b / 3) - P) * W + ((b % 3) - 1) * 0.62; const far = Math.max(0, Math.abs(cx) - 5.5); const y = -2.35 - 0.05 * far * far * 0.4 + (far ? 0.2 * Math.sin(cx) : 0); if (cx < -15 || cx > 15) { mr.hide(b); mb.hide(b); continue; } mr.set(b, cx, y, 0.55, 0.32); mb.set(b, cx, y + 0.12, 0.55, [0.42, 0.6, 0.3]); mb.color(b, BASE_COLOR[INS_MRNA[b]]); }
    const Y = 1.35; const X0 = (c: number) => (c - P) * W;
    const init = sub === 0 ? e : 1; small.position.y = -(1 - init) * 2.6 * (sub === 0 && x < 0.5 ? 1 : 0); large.position.y = sub === 0 ? 7 * (1 - ease(x * 2 - 1)) : sub === 4 ? 5 * ease(x * 1.6 - 0.6) : 0; large.visible = !(sub === 0 && x < 0.25);
    if (sub === 0) { setT(1, 0, X0(0), Y + (1 - ease(x * 2)) * 6, true); setT(0, -1, 0, 0, false); setT(2, -1, 0, 0, false); } else if (sub === 1) { setT(1, i - 1, X0(i - 1), Y, true); setT(2, i, X0(i) + (1 - e) * 5, Y + (1 - e) * 4.5, true, -(1 - e) * 0.5); setT(0, i - 2, X0(i - 2) - e * 5, Y + e * 4, i >= 2 && x < 0.9, e * 0.5); } else if (sub === 2) { setT(1, i - 1, X0(i - 1), Y, true, -0.1 * e); setT(2, i, X0(i), Y, true, 0.12 * e); setT(0, -1, 0, 0, false); } else if (sub === 3) { setT(0, i - 1, X0(i - 1), Y, true, -0.1 * (1 - e)); setT(1, i, X0(i), Y, true); setT(2, -1, 0, 0, false); } else { setT(1, i - 1, X0(i - 1), Y + 5 * ease(x * 1.6 - 0.6), true); setT(0, i - 2, X0(i - 2) - e * 5, Y + e * 4, x < 0.6, e * 0.5); setT(2, -1, 0, 0, false); }
    rel.visible = sub === 4 || !s; if (sub === 4) rel.position.set(W, 1.2 + (1 - ease(x * 2.4)) * 5, 0.6);
    // La cadena crece por el extremo que está unido al ARNt; el primer aminoácido (N-terminal) va por delante en el túnel.
    const holder = sub === 0 ? 0 : sub === 1 || sub === 4 ? i - 1 : i; const onA = sub === 2 ? ease(x * 1.4) : 1;
    const hx = sub === 2 ? X0(i - 1) + (X0(i) - X0(i - 1)) * onA : X0(holder); const out = sub === 4 ? ease(x * 1.8 - 0.8) * 5 : 0;
    const n = pep.length; const drop = sub === 0 ? (1 - ease(x * 2)) * 6 : 0;
    for (let j = 0; j < 14; j++) { if (j < n) { const back = n - 1 - j; const w = sub === 2 ? back + onA : back; const bx0 = hx + (-0.4 - hx) * ease(w / 3); A.set(bx0 + 0.42 * Math.sin(w * 1.5) * ease(w / 2), 3.85 + w * 0.68 + drop + out, 0.75); pc.set(j, A.x, A.y, A.z, 0.42); pc.color(j, AAC(pep[j])); if (j > 0) rodBetween(pl, j, B, A, 0.13); else pl.hide(j); B.copy(A); } else if (j === n && (sub === 1 || sub === 2) && s) { const t = tr[2].g.position; if (sub === 1) A.set(t.x + 0.1, t.y + 2.5, 0.75); else A.set(X0(i), 3.85, 0.75); pc.set(j, A.x, A.y, A.z, 0.42); pc.color(j, AAC(codonToAa(INS_MRNA.slice(i * 3, i * 3 + 3)))); if (sub === 2 && onA > 0.5) rodBetween(pl, j, B, A, 0.13); else pl.hide(j); } else { pc.hide(j); pl.hide(j); } }
    for (let q = 0; q < 6; q++) { const w = wander(q, f.t, 0.4); gtp.set(q, 7 + (q % 3) * 1.1 + w[0], 0.4 - Math.floor(q / 3) * 1.4 + w[1], 0.6, 0.36, 0, 0, q); }
  };
};

const aminoacids: SceneBuilder = (k) => {
  k.view([0.04, 0.12, 1], 1.05);
  // Dos aminoácidos en bolas y varillas: grupo amino, carbono alfa, carboxilo y cadena lateral.
  const AT = { N: 0x5a8ff0, C: 0x6a7382, O: 0xe85a5a, H: 0xf2f4f8, S: 0xf2dc55 } as const;
  type At = { e: keyof typeof AT; p: V3; part: string };
  const mk = (r: 'ala' | 'ser'): At[] => [{ e: 'N', p: [-1.6, 0.3, 0], part: 'aminoGroup' }, { e: 'H', p: [-2, 1.1, 0.3], part: 'aminoGroup' }, { e: 'H', p: [-2.3, -0.4, 0], part: 'aminoGroup' }, { e: 'C', p: [0, 0, 0], part: 'alphaCarbon' }, { e: 'H', p: [0, 0.5, 0.95], part: 'alphaCarbon' }, { e: 'C', p: [1.5, 0.5, 0], part: 'carboxylGroup' }, { e: 'O', p: [1.7, 1.75, 0], part: 'carboxylGroup' }, { e: 'O', p: [2.6, -0.3, 0], part: 'carboxylGroup' }, { e: 'H', p: [3.4, 0.1, 0], part: 'carboxylGroup' }, { e: 'C', p: [-0.1, -1.5, 0.1], part: 'sideChain' }, ...(r === 'ala' ? [[-1, -1.9, 0.2], [0.7, -1.9, 0.6], [0.1, -1.9, -0.9]].map((p): At => ({ e: 'H', p: p as V3, part: 'sideChain' })) : [{ e: 'O', p: [1.1, -2.1, 0.2], part: 'sideChain' }, { e: 'H', p: [1.1, -2.95, 0.4], part: 'sideChain' }, { e: 'H', p: [-0.9, -1.9, 0.5], part: 'sideChain' }, { e: 'H', p: [-0.3, -1.6, -0.9], part: 'sideChain' }] as At[])];
  const BO: Array<[number, number, number]> = [[0, 1, 1], [0, 2, 1], [0, 3, 1], [3, 4, 1], [3, 5, 1], [5, 6, 2], [5, 7, 1], [7, 8, 1], [3, 9, 1], [9, 10, 1], [9, 11, 1], [9, 12, 1]];
  const R = { N: 0.52, C: 0.5, O: 0.5, H: 0.31, S: 0.55 };
  const M = (['ala', 'ser'] as const).map((r) => { const l = mk(r); const g = new THREE.Group(); const bo = BO.map((b) => (r === 'ser' && b[0] === 9 && b[1] === 11 ? ([10, 11, 1] as [number, number, number]) : b)); if (r === 'ser') bo.push([9, 12, 1], [9, 13, 1]); return { l, g, bo }; });
  const parts = ['aminoGroup', 'alphaCarbon', 'carboxylGroup', 'sideChain', 'waterMol'];
  const SW = Object.fromEntries(parts.map((p) => [p, k.swarm(p, 16, 0xffffff, { geo: dot(k.q), exact: true })])) as Record<string, Swarm>;
  const bd = k.swarm('covalentBonds', 40, 0xd8dee8, { geo: rodGeometry(), exact: true, outline: false }); k.part('covalentBonds').hit.push(ell([-3.9, 1.3, 0.2], [0.4, 0.2, 0.2]));
  const pb = k.swarm('peptideBond', 1, 0xf5d04c, { geo: rodGeometry(), exact: true, glow: 0.5 }); k.part('peptideBond').hit.push(ell([0, 1.3, 0.2], [0.7, 0.4, 0.3]));
  for (const [id, p] of [['aminoGroup', [-5.6, 1.4, 0.2]], ['alphaCarbon', [-3.9, 1, 0.3]], ['carboxylGroup', [-2.2, 1.9, 0.2]], ['sideChain', [-4, -0.6, 0.3]], ['waterMol', [0.2, 5.7, 0.5]]] as Array<[string, V3]>) k.part(id).hit.push(ell(p, [0.9, 0.8, 0.5]));
  const en = new THREE.Group(); k.part('synthetase', { hit: [ell([0.4, -5, -0.4], [3.6, 2, 1.4])], anchor: [2.6, -5, 0.6] }).group.add(en);
  k.blob('synthetase', { add: [ell([-2, -5.2, -0.6], [2.2, 1.9, 1.7]), ell([1.7, -5.4, -0.6], [2.6, 1.9, 1.7]), ell([4, -4, -0.6], [1.3, 1.6, 1.2])], cut: [ell([0, -3.8, 0.6], [1.1, 1.4, 1.4])], blend: 0.6 }, 0x67c587, { cell: 0.18, into: en, op: 0.85 });
  const tr = k.mesh('trnaA', trnaGeo(), 0xf0a04a); k.part('trnaA').hit.push(ell([4.6, -4.4, 0.8], [0.8, 1.6, 0.4]));
  const at = mol(k, 'atpP', 2, 'atp', COL.atp, { exact: true }); k.part('atpP').hit.push(ell([-4.6, -4, 0.8], 0.6));
  const A = new THREE.Vector3(); const B = new THREE.Vector3();
  return (f) => {
    const s = f.s as AminoState | null; const u = s?.u ?? 0; const j = Math.max(0, u - 3); const e = ease(j * 1.6); const syn = ease((u - 4) * 1.5);
    const sep = 3.95 - 1.35 * ease((u - 2.6) * 2) - 0.45 * e; const cnt: Record<string, number> = Object.fromEntries(parts.map((p) => [p, 0])); let nb = 0;
    // Aminoácido 1 a la izquierda, 2 a la derecha: el carboxilo del primero mira al amino del segundo.
    const up = syn * 1.6; const P = M.map((m, i) => m.l.map((a): V3 => { let p: V3 = [a.p[0] + (i ? sep : -sep), a.p[1] + 1.2 + up, a.p[2]]; const isW = (i === 0 && (a === m.l[7] || a === m.l[8])) || (i === 1 && a === m.l[2]); if (isW) { const W: V3 = a === m.l[7] ? [0.2, 5.6, 0.4] : a === m.l[8] ? [0.9, 6, 0.4] : [-0.5, 6, 0.4]; p = lin(p, W, e); } return p; }));
    const hi = Math.floor(u);
    M.forEach((m, i) => { m.l.forEach((a, q) => { const w = (i === 0 && (q === 7 || q === 8)) || (i === 1 && q === 2); const id = w && e > 0.5 ? 'waterMol' : a.part; const n = cnt[id]++; const p = P[i][q]; const pulse = (hi === 0 && a.part === 'aminoGroup') || (hi === 1 && a.part === 'carboxylGroup') || (hi === 2 && a.part === 'sideChain') ? 1 + 0.12 * Math.sin(f.t * 5) : 1; SW[id].set(n, p[0], p[1], p[2], R[a.e] * pulse); SW[id].color(n, AT[a.e]); }); m.bo.forEach(([x, y, o]) => { if (e > 0.25 && ((i === 0 && x === 5 && y === 7) || (i === 1 && x === 0 && y === 2))) return; A.set(...P[i][x]); B.set(...P[i][y]); for (let d = 0; d < o; d++) { const of = o === 2 ? (d ? 0.14 : -0.14) : 0; A.x += of; B.x += of; rodBetween(bd, nb++, A, B, o === 2 ? 0.09 : 0.13); A.x -= of; B.x -= of; } }); });
    if (e > 0.5) { A.set(...P[0][7]); B.set(...P[1][2]); rodBetween(bd, nb++, A, B, 0.12); }
    while (nb < 40) bd.hide(nb++); for (const p of parts) for (let q = cnt[p]; q < 16; q++) SW[p].hide(q);
    if (e > 0.55) { A.set(...P[0][5]); B.set(...P[1][0]); rodBetween(pb, 0, A, B, 0.2); } else pb.hide(0);
    const sh = s ? syn : 1; en.visible = tr.visible = sh > 0.02; en.position.y = -(1 - sh) * 5; tr.position.set(4.9 - 0.7 * ease((u - 4.4) * 2), -4.4 - (1 - sh) * 5, 0.9); tr.rotation.z = 0.2; for (let q = 0; q < 2; q++) if (sh > 0.1) at.set(q, -4.6 + q * 3 * ease((u - 4.3) * 2), -3.6 - q * 0.4 - (1 - sh) * 5, 1, 0.55, 0, 0, 0.3); else at.hide(q);
  };
};

const folding: SceneBuilder = (k) => {
  k.view([0.05, 0.14, 1], 1.03);
  const n = 58;
  const ch = k.swarm('chain', n, 0xffffff, { geo: dot(k.q), exact: true }); const ln = k.swarm('chain', n, 0xf4ead0, { geo: rodGeometry(), exact: true, outline: false });
  k.part('chain').hit.push(ell([-8, 1, 0.4], [3, 2.4, 1]));
  // Retículo, aparato de Golgi y chaperona en barril abierto.
  reticulum(k, 'roughER', [4.6, 3.4, -1.6], 1.35); golgi(k, 'golgiF', [5, -3, -0.6], 1.9);
  const bar = new THREE.Group(); k.part('chaperoneP', { hit: [ell([-2.4, -4.2, -0.4], [2, 2.4, 1.2])], anchor: [-2.4, -5.6, 1] }).group.add(bar); bar.position.set(-2.4, -4.2, 0);
  const br = k.swarm('chaperoneP', 28, 0xffffff, { geo: dot(k.q), exact: true, into: bar }); let m = 0; for (let r = 0; r < 4; r++) for (let i = 0; i < 7; i++) { const a = -Math.PI * 1.12 + (i / 6) * Math.PI * 1.24; br.set(m, Math.cos(a) * 1.85, -1.8 + r * 1.15, Math.sin(a) * 1.5, [0.78, 0.66, 0.7]); br.color(m++, r % 2 ? 0xb48cf0 : 0xc8a8f8); }
  k.blob('plasmaMembrane', { add: [bx([11.4, 0, -1], [0.45, 6.8, 2.2])], relief: (_x, y) => 0.14 * Math.sin(y * 1.3) }, COL.membrane, { cell: 0.24 });
  const ves = k.swarm('transportVesicle', 5, COL.golgi, { geo: dot(k.q), exact: true, op: 0.62 }); k.part('transportVesicle').hit.push(ell([8.4, -2, 0.6], 0.9));
  const pr = k.swarm('foldedProtein', 6, 0xf2c04a, { geo: cachedGeometry('fold', () => mergeGeometries([new THREE.SphereGeometry(0.5, 10, 7), new THREE.SphereGeometry(0.42, 10, 7).translate(0.45, 0.2, 0.1), new THREE.SphereGeometry(0.4, 10, 7).translate(-0.3, 0.42, 0), new THREE.SphereGeometry(0.36, 10, 7).translate(0.05, -0.45, 0.15)])!), exact: true });
  k.part('foldedProtein').hit.push(ell([5, 3.4, 0.4], 0.7));
  const seqC = (i: number) => AAC('MALWMRLLPLLALLALWGPDPAAAFVNQHLCGSHLVEALYLVCGERGFFYTPKTRREAEDLQV'[i % 62]);
  const ext = (i: number, t: number): V3 => [-12 + i * 0.27, 1 + 0.5 * Math.sin(i * 0.9 + t), 0.4 * Math.cos(i * 0.9 + t)];
  // Estructura secundaria: dos hélices y una lámina de tres hebras; terciaria: compacta.
  const sec = (i: number): V3 => { if (i < 20) { const a = i * 1.745; return [-11 + i * 0.3, 2.8 + 0.62 * Math.sin(a), 0.62 * Math.cos(a)]; } if (i < 38) { const s = Math.floor((i - 20) / 6); const q = (i - 20) % 6; return [-9 + (s % 2 ? 5 - q : q) * 0.72, 0.6 - s * 0.85, 0.22 * (q % 2)]; } const a = i * 1.745; return [-11 + (i - 38) * 0.3, -3.2 + 0.62 * Math.sin(a), 0.62 * Math.cos(a)]; };
  const ter = (i: number): V3 => { if (i < 20) { const a = i * 1.745; return [-1.45 + i * 0.15, 0.95 + 0.42 * Math.sin(a), 0.5 + 0.42 * Math.cos(a)]; } if (i < 38) { const s = Math.floor((i - 20) / 6); const q = (i - 20) % 6; return [-1.2 + (s % 2 ? 5 - q : q) * 0.48, 0.2 - s * 0.42, -0.6 + 0.12 * (q % 2)]; } const a = i * 1.745; return [-1.45 + (i - 38) * 0.15, -1.05 + 0.4 * Math.sin(a), 0.45 + 0.4 * Math.cos(a)]; };
  const mis = (i: number): V3 => [1.9 * Math.sin(i * 2.1), 1.7 * Math.cos(i * 1.37), 0.9 * Math.sin(i * 3.3)];
  const V = path([[0.6, 0.4, 0.6], [4.4, 3.6, 0.6], [7, 1.4, 0.7], [5.4, -2.4, 0.9], [7.6, -3, 0.9], [9.6, -2, 0.8], [11, -1.4, 0.8], [13, -1.2, 0.8]]);
  const A = new THREE.Vector3(); const B = new THREE.Vector3();
  return (f) => {
    const s = f.s as FoldingState | null; const u = s?.u ?? 0; const fo = s?.fold ?? 0; const mi = s?.mis ?? 0; const chOn = s ? s.p.chaperone !== false && s.p.chaperone !== 'false' : true;
    const e1 = ease(u - 0.4); const e2 = ease(clamp01(u - 1.4) * clamp01(fo * 1.5 + 0.1)); const mv = ease((u - 2) * 2); const heat = Number(s?.p.temp ?? 37) > 39 ? 0.25 : 0.05;
    bar.visible = chOn; const C: V3 = chOn ? lin([-7.6, 0, 0], [-2.4, -4, 0.8], mv * (1 - ease((u - 2.85) * 6))) : [-6, 0, 0]; const go = ease((u - 2.9) * 5);
    V(clamp01((u - 3) / 2), B); const D: V3 = [B.x, B.y, B.z + 0.4]; const sc = 1 - 0.55 * go; const O = u >= 2.9 ? lin(C, D, go) : C;
    for (let i = 0; i < n; i++) { const x = ext(i, f.t * 0.8); const y = sec(i); let p = lin(x, y, e1); const t = ter(i); const b = mis(i); const q = lin(t, b, ease(mi * 1.6)); p = lin(p, [O[0] + q[0] * sc, O[1] + q[1] * sc, O[2] + q[2] * sc], e2); const w = wander(i, f.t * 2, heat); A.set(p[0] + w[0], p[1] + w[1], p[2] + w[2]); ch.set(i, A.x, A.y, A.z, 0.25 * (1 - 0.35 * go)); ch.color(i, mi > 0.4 ? mix(seqC(i), 0x7a6a6a, 0.5) : seqC(i)); if (i) rodBetween(ln, i, B, A, 0.1); else ln.hide(0); B.copy(A); }
    for (let i = 0; i < 5; i++) { if (i === 0) { V(clamp01((u - 3) / 2), A); if (u > 3.5) ves.set(0, A.x, A.y, A.z + 0.4, 1.25); else ves.hide(0); } else { const q = mod1(f.t * 0.05 + i / 4); V(0.55 + 0.42 * q, A); ves.set(i, A.x, A.y - 1.4 + (i % 3) * 1.2, A.z - 0.8, 0.6 * (q > 0.9 ? 1 - (q - 0.9) * 9 : 1)); } }
    for (let i = 0; i < 6; i++) { const q = mod1(f.t * 0.05 + i / 6); if (i < 4) { V(0.55 + 0.42 * mod1(f.t * 0.05 + (i + 1) / 4), A); pr.set(i, A.x, A.y - 1.4 + ((i + 1) % 3) * 1.2, A.z - 0.7, 0.5); } else pr.set(i, 3.6 + (i - 4) * 1.8, 3.4 + 0.4 * Math.sin(q * 6), 0.2, 0.55); }
  };
};

/** Diez proteínas con su ciclo de trabajo; la elegida se reconstruye al cambiar el parámetro. */
const proteins: SceneBuilder = (k, o) => {
  const id = String(o?.params?.protein ?? 'nak'); const steps = PROTEINS[id]?.steps ?? 6;
  k.view([0.05, 0.16, 1], 1.05);
  const cyc = (s: ProteinState | null) => { const c = s ? s.c % steps : 0.6; const st = Math.floor(c); return { st, q: ease(c - st), c, n: s ? Math.floor(s.c / steps) : 0 }; };
  const lig = (sw: Swarm, i: number, p: V3, s: number, a = 0) => sw.set(i, p[0], p[1], p[2], s, 0, 0, a);
  const Mem = (x = 1.7, w = 15) => bilayer(k, 'lipidBilayer', { w, d: 4.4, at: [0, 0, -1.9], holes: [[0, 1.6, x]] });
  const bg = (sw: Swarm, from: number, n: number, out: boolean, sz: number, f: { t: number }) => { for (let i = 0; i < n; i++) { const w = wander(i + from, f.t * 0.8, 0.4); sw.set(from + i, -7 + 14 * ((i * 0.618 + 0.13) % 1) + w[0], (out ? 1 : -1) * (3.6 + 2 * ((i * 0.7549) % 1)) + w[1], 0.4 + w[2] * 0.6, sz, i, w[0], 0); } };
  if (id === 'nak') {
    Mem(1.9); const p = pump(k, 'proteinBody', [0, 0.15, 0.2], 0xf0a83c, 1.35);
    const N = mol(k, 'sodiumIon', 24, 'ion', COL.na, { exact: true }); const K = mol(k, 'potassiumIon', 22, 'oct', COL.k, { exact: true }); const A = mol(k, 'atpP', 1, 'atp', COL.atp, { exact: true }); const P = mol(k, 'phosphateP', 1, 'pi', COL.pi, { exact: true });
    k.part('sodiumIon').hit.push(ell([-4, 4.6, 0.6], 0.4)); k.part('potassiumIon').hit.push(ell([-4, -4.6, 0.6], 0.4)); k.part('atpP').hit.push(ell([3, -3.4, 1], 0.5)); k.part('phosphateP').hit.push(ell([1.8, -2.6, 1], 0.3));
    return (f) => { const { st, q } = cyc(f.s as ProteinState | null); p(st < 1 ? 0 : st === 1 ? 0 : st === 2 ? q : st < 5 ? 1 : 1 - q); bg(N, 3, 21, true, 0.24, f); bg(K, 2, 20, false, 0.26, f);
      for (let i = 0; i < 3; i++) { const x = -0.45 + i * 0.45; const y = st === 0 ? -4.4 + q * 3.2 : st === 1 ? -1.2 : st === 2 ? -1.2 + q * 1.8 : st === 3 ? 0.6 + q * 4 : 9; if (y < 8 && st <= 3) lig(N, i, [x, y, 1.3], 0.26); else N.hide(i); }
      for (let i = 0; i < 2; i++) { const x = -0.3 + i * 0.6; if (st === 4) lig(K, i, [x, 4.6 - q * 3.6, 1.3], 0.28); else if (st === 5) lig(K, i, [x, 1 - q * 5.2, 1.3], 0.28); else K.hide(i); }
      if (st <= 1) lig(A, 0, st === 0 ? [3.6 - q * 0.6, -3.6, 1.1] : lin([3, -3.6, 1.1], [1.6, -2.3, 1.2], q), 0.5, 0.4); else lig(A, 0, [2.4 + (st - 2 + q) * 0.7, -3.4 - (st - 2 + q) * 0.4, 1.1], 0.4 * Math.max(0.01, 1 - (st - 2 + q) * 0.35), 0.4);
      if (st >= 2 && st <= 4) lig(P, 0, [1.7, -2.2, 1.4], 0.36); else if (st === 5) lig(P, 0, [1.7 + q, -2.2 - q * 2.4, 1.4], 0.36 * (1 - 0.6 * q)); else P.hide(0); };
  }
  if (id === 'channel' || id === 'aquaporin') {
    const aq = id === 'aquaporin'; Mem(aq ? 2 : 1.6); const g = channel(k, 'proteinBody', [0, 0, 0], aq ? 0x5fb8e8 : 0x4fb0d8, { r: aq ? 0.72 : 0.66, h: 1.7 });
    const I = mol(k, aq ? 'waterMol' : 'sodiumIon', 44, aq ? 'water' : 'ion', aq ? COL.water : COL.na, { exact: true }); k.part(aq ? 'waterMol' : 'sodiumIon').hit.push(ell([-3.6, 4.6, 0.6], 0.4)); const H = aq ? mol(k, 'protonE', 8, 'ion', COL.h, { exact: true }) : null; if (H) k.part('protonE').hit.push(ell([4, 4.6, 0.6], 0.3));
    return (f) => { const s = f.s as ProteinState | null; const { st, q } = cyc(s); const op = aq ? 0.35 : st === 0 ? q : st === 1 ? 1 : 1 - q; g(op); const ph = s?.c ?? f.t; for (let i = 0; i < 9; i++) { const u = mod1(ph * (aq ? 0.33 : 0.6) + i / 9); if (aq || (st === 1 || (st === 0 && q > 0.7))) lig(I, i, [0, 4.4 - 8.8 * u, 0.9], aq ? 0.3 : 0.25, aq ? (u < 0.5 ? 0 : Math.PI) : 0); else I.hide(i); } bg(I, 9, 20, true, aq ? 0.27 : 0.24, f); bg(I, 29, 15, false, aq ? 0.27 : 0.24, f); if (H) for (let i = 0; i < 8; i++) { const u = mod1(f.t * 0.12 + i / 8); lig(H, i, [2 + (i % 4) * 1.1 - u, 2.4 + 2.4 * Math.abs(u - 0.5) * 2, 1], 0.2); } };
  }
  if (id === 'glut') {
    Mem(1.9); const p = pump(k, 'proteinBody', [0, 0.15, 0.2], 0x67c587, 1.3); const G = mol(k, 'glucoseP', 24, 'hex', COL.glucose, { exact: true }); k.part('glucoseP').hit.push(ell([-3.6, 4.6, 0.6], 0.4));
    return (f) => { const { st, q } = cyc(f.s as ProteinState | null); p(st === 0 ? 1 : st === 1 ? 1 - q : st === 2 ? 0 : q); lig(G, 0, st === 0 ? [0, 4.6 - q * 3.6, 1.3] : st === 1 ? [0, 1 - q * 1.6, 1.3] : st === 2 ? [0, -0.6 - q * 4, 1.3] : [0, -5, 1.3], st === 3 ? 0.01 : 0.42, st + q); bg(G, 1, 18, true, 0.33, f); bg(G, 19, 5, false, 0.33, f); };
  }
  if (id === 'receptor') {
    Mem(1.9); const g = [-1, 1].map((d) => { const h = new THREE.Group(); k.part('proteinBody').group.add(h); k.blob('proteinBody', { add: [cap([0, -1.6, 0], [0, 1.5, 0], 0.46), ell([d * 0.35, 2.5, 0], [1, 1.1, 0.9]), ell([d * 0.3, -2.5, 0], [0.95, 0.9, 0.8])], blend: 0.35 }, d > 0 ? 0xb48cf0 : 0xc8a8f8, { cell: 0.13, name: `r${d}`, into: h }); return { h, d }; }); k.part('proteinBody').hit.push(cap([0, -2.6, 0], [0, 2.8, 0], 1.5));
    const L = mol(k, 'ligandP', 9, 'star', 0xf26d9a, { exact: true }); const P = mol(k, 'phosphateP', 4, 'pi', COL.pi, { exact: true }); const S = mol(k, 'secondMessenger', 30, 'pent', 0xf5d04c, { exact: true, outline: false }); k.part('ligandP').hit.push(ell([-4, 4.8, 0.6], 0.5)); k.part('phosphateP').hit.push(ell([0, -3.2, 1], 0.4)); k.part('secondMessenger').hit.push(ell([3.6, -4.6, 0.6], 0.4));
    return (f) => { const { st, q } = cyc(f.s as ProteinState | null); const cl = st === 0 ? 0 : st === 1 ? q : st === 2 ? 1 : 1 - q; for (const { h, d } of g) h.position.x = d * (1.5 - 0.62 * cl); lig(L, 0, st === 0 ? [0, 6 - q * 2.8, 1] : st < 3 ? [0, 3.2, 1] : [0, 3.2 + q * 3, 1], 0.5, f.t * 0.2); for (let i = 1; i < 9; i++) { const w = wander(i, f.t, 0.4); lig(L, i, [-6.4 + i * 1.5 + w[0], 5.2 + (i % 3) * 0.6 + w[1], 0.2], 0.36, i); } for (let i = 0; i < 4; i++) if (st >= 1 && st < 3 && (st > 1 || q > 0.6)) lig(P, i, [(i % 2 ? 1 : -1) * 1, -2.4 - Math.floor(i / 2) * 0.7, 1.1], 0.3); else P.hide(i); for (let i = 0; i < 30; i++) { const u = mod1(f.t * 0.35 + i / 30); const on = st === 2 ? q + 0.2 : st === 3 ? 1 - q : 0; if (i / 30 < on) { const a = -Math.PI / 2 + (((i * 0.618) % 1) - 0.5) * 2.6; lig(S, i, [Math.cos(a) * (1 + 4 * u), -3 + Math.sin(a) * 3 * u, 0.9], 0.19, i); } else S.hide(i); } };
  }
  if (id === 'hemoglobin') {
    const P0: V3[] = [[-1.75, 1.6, 0], [1.75, 1.6, 0], [-1.75, -1.6, 0], [1.75, -1.6, 0]]; const g = P0.map((p, i) => { const h = new THREE.Group(); k.part('proteinBody').group.add(h); k.blob('proteinBody', { add: [ell([0, 0, 0], [1.75, 1.6, 1.5]), ell([p[0] * 0.3, p[1] * 0.4, 0.2], [1.2, 1.1, 1.1])], cut: [ell([p[0] * 0.55, p[1] * 0.35, 1.5], [0.8, 0.55, 0.9])], blend: 0.4, relief: (x, y, z) => 0.12 * Math.sin(x * 3) * Math.sin(y * 3) * Math.sin(z * 3) }, i % 3 ? 0xd85a5a : 0xf08a7a, { cell: 0.14, name: `h${i}`, into: h }); k.mesh('hemeGroup', cachedGeometry('hemeD', () => { const t = new THREE.CylinderGeometry(0.62, 0.62, 0.16, 4); return t; }), 0x8a2020, { into: h, at: [p[0] * 0.55, p[1] * 0.35, 1.15], rot: [0.9, 0.4, 0] }); return h; }); k.part('proteinBody').hit.push(ell([0, 0, 0], [3.8, 3.4, 1.6])); k.part('hemeGroup').hit.push(...P0.map((p) => ell([p[0] * 1.55, p[1] * 1.35, 1.2], 0.6)));
    const O = mol(k, 'oxygenP', 22, 'o2', COL.o2, { exact: true }); k.part('oxygenP').hit.push(ell([-6.4, 3, 0.4], 0.5));
    return (f) => { const s = f.s as ProteinState | null; const { st, q, n } = cyc(s); const rel = n % 2 === 1; const b = rel ? 4 - st - q : st + q; const R = clamp01(b / 4); g.forEach((h, i) => { h.position.set(P0[i][0] * (1.06 - 0.1 * R), P0[i][1] * (1.05 - 0.08 * R), 0); h.rotation.z = (i < 2 ? 1 : -1) * 0.13 * (1 - R); }); for (let i = 0; i < 4; i++) { const p: V3 = [P0[i][0] * 1.5, P0[i][1] * 1.32, 1.75]; const far: V3 = [P0[i][0] * 3.6, P0[i][1] * 2.4, 1.2]; const e = clamp01(b - i); if (e > 0.02) lig(O, i, lin(far, p, ease(e)), 0.34); else O.hide(i); } for (let i = 4; i < 22; i++) { const w = wander(i, f.t, 0.6); const a = i * 2.4; lig(O, i, [Math.cos(a) * (5.4 + (i % 3)) + w[0], Math.sin(a) * (4 + (i % 3) * 0.5) + w[1], w[2]], 0.3, w[0] * 2); } };
  }
  if (id === 'enzymeP') {
    const l = [-1, 1].map((d) => { const h = new THREE.Group(); k.part('proteinBody').group.add(h); k.blob('proteinBody', { add: [ell([d * 2, -0.6, 0], [2.2, 2.6, 2]), ell([d * 2.5, 1.5, 0.1], [1.5, 1.5, 1.5])], cut: [ell([0, 2.2, 0.6], [1.5, 2.7, 2.4])], blend: 0.7 }, d > 0 ? 0x67c587 : 0x8fd8a8, { cell: 0.17, name: `e${d}`, into: h }); return { h, d }; }); k.part('proteinBody').hit.push(ell([0, -0.6, 0], [4, 2.8, 2])); const S = mol(k, 'substrateP', 14, 'hex', COL.glucose, { exact: true }); const P = mol(k, 'productP', 20, 'pent', 0xf07ac0, { exact: true }); k.part('substrateP').hit.push(ell([-5.6, 4, 0.4], 0.5)); k.part('productP').hit.push(ell([5.6, 4, 0.4], 0.5));
    return (f) => { const { st, q } = cyc(f.s as ProteinState | null); const c = st === 0 ? 0 : st === 1 ? q : st === 2 ? 1 : 1 - q; for (const { h, d } of l) h.rotation.z = d * 0.17 * c; if (st < 3) lig(S, 0, st === 0 ? [-3 + 3 * q, 6 - q * 5.2, 1.2] : [0, 0.8 - 0.3 * c, 1.2], 0.6 * (st === 2 ? 1 - 0.5 * q : 1), q); else S.hide(0); for (const i of [0, 1]) if (st === 2 && q > 0.5) lig(P, i, [(i ? 1 : -1) * 0.5 * q, 0.6, 1.3], 0.45); else if (st === 3) lig(P, i, [(i ? 1 : -1) * (0.5 + 4 * q), 0.6 + 4.4 * q, 1.3], 0.45, q * 3); else P.hide(i); for (let i = 1; i < 14; i++) { const w = wander(i, f.t, 0.5); lig(S, i, [-7.4 + (i % 5) * 1 + w[0], 5 - Math.floor(i / 5) * 2.6 + w[1], w[2]], 0.38, i); } for (let i = 2; i < 20; i++) { const w = wander(i + 20, f.t, 0.5); lig(P, i, [4.6 + (i % 4) * 0.9 + w[0], 5 - Math.floor(i / 4) * 1.9 + w[1], w[2]], 0.33, i); } };
  }
  // Motores sobre su vía: miosina en actina, quinesina hacia el extremo (+) y dineína hacia el (−).
  const my = id === 'myosin'; const sg = id === 'dynein' ? -1 : 1; const c = my ? 0xe57a6a : id === 'kinesin' ? 0x5aa9e6 : 0xd87ac0;
  const track = my ? 'actinP' : 'microtubule'; const nT = my ? 60 : 13 * 26;
  const tk = k.swarm(track, nT, 0xffffff, { geo: dot(k.q), exact: true, outline: my });
  if (my) for (let i = 0; i < 60; i++) { const a = (i >> 1) * 0.48 + (i % 2) * Math.PI; tk.set(i, -11.6 + (i >> 1) * 0.8, -3 + Math.sin(a) * 0.42, Math.cos(a) * 0.42, 0.52); tk.color(i, i % 2 ? 0x8fd0c8 : 0x6fb8b0); } else for (let r = 0; r < 26; r++) for (let i = 0; i < 13; i++) { const a = (i / 13) * TAU; const j = r * 13 + i; tk.set(j, -11.8 + r * 0.94 + i * 0.05, -4 + Math.sin(a) * 1.25, Math.cos(a) * 1.25, [0.47, 0.34, 0.34]); tk.color(j, r % 2 ? 0x7fc4b0 : 0xa8dcc8); }
  k.part(track).hit.push(cap([-11, my ? -3 : -4, 0], [11, my ? -3 : -4, 0], my ? 0.8 : 1.3));
  const heads = [0, 1].map((i) => { const h = new THREE.Group(); k.part('proteinBody').group.add(h); k.blob('proteinBody', { add: [ell([0, 0, 0], [0.85, 0.72, 0.7]), ell([0.3, 0.45, 0], [0.55, 0.5, 0.5])], blend: 0.25 }, i ? mix(c, 0xffffff, 0.28) : c, { cell: 0.11, name: `m${i}`, into: h }); return h; }); k.part('proteinBody').hit.push(ell([0, my ? -1.6 : -2, 0.3], [1.8, 1.2, 0.8]));
  const nk = k.swarm('neckLinker', 2, mix(c, 0xffffff, 0.4), { geo: rodGeometry(), exact: true }); const sk = k.swarm('neckLinker', 1, mix(c, 0xffffff, 0.4), { geo: rodGeometry(), exact: true }); k.part('neckLinker').hit.push(cap([0, -0.6, 0.3], [0, 2, 0.3], 0.3));
  const cargo = k.mesh(my ? 'thickFilament' : 'cargoVesicle', my ? k.own((() => { const g = new THREE.CylinderGeometry(0.75, 0.75, 22, 16); g.rotateZ(Math.PI / 2); return g; })()) : dot(k.q), my ? 0xb8433f : 0xf0b86a, my ? { at: [0, 2.8, 0] } : { scale: 2, op: 0.82 }); k.part(my ? 'thickFilament' : 'cargoVesicle').hit.push(my ? cap([-10, 2.8, 0], [10, 2.8, 0], 0.75) : ell([0, 3.6, 0], 2));
  const A = mol(k, 'atpP', 2, 'atp', COL.atp, { exact: true }); const P = mol(k, 'phosphateP', 2, 'pi', COL.pi, { exact: true }); k.part('atpP').hit.push(ell([3.6, -0.6, 0.8], 0.5)); k.part('phosphateP').hit.push(ell([-3.4, -0.6, 0.8], 0.35));
  const a = new THREE.Vector3(); const b = new THREE.Vector3(); const at0 = tk.mesh.position;
  return (f) => {
    const s = f.s as ProteinState | null; const { st, q, n } = cyc(s); const y0 = my ? -1.95 : -2.3; const stp = 1.88;
    if (my) {
      // 0 une · 1 golpe de potencia · 2 llega ATP y suelta · 3 hidrólisis e inclina · 4 cabeza cargada.
      const att = st === 0 ? q : st === 1 ? 1 : st === 2 ? 1 - q : 0; const tl = st === 1 ? q : st === 2 ? 1 : st === 3 ? 1 - q : 0; const X = 1.5 - 2.1 * tl;
      heads[0].position.set(X, y0 + 0.7 * (1 - att), 0.3); heads[0].rotation.z = 0.5 - 1.1 * tl; heads[1].position.set(X + 4.4, y0 + 0.95, 0.3); heads[1].rotation.z = 0.3;
      a.set(X, y0 + 0.9 + 0.7 * (1 - att), 0.3); rodBetween(nk, 0, a, b.set(-1.6, 1.9, 0.3), 0.2); rodBetween(nk, 1, a.set(X + 4.4, y0 + 1.8, 0.3), b.set(3.4, 1.9, 0.3), 0.2); sk.hide(0); at0.x = -((n + (st > 1 ? 1 : st === 1 ? q : 0)) * 1.6) % 1.6;
      if (st === 2) lig(A, 0, lin([4, -0.4, 1], [X + 0.3, y0 + 0.4, 1], q), 0.4); else if (st === 3) lig(A, 0, [X + 0.3, y0 + 1, 1], 0.4 * (1 - 0.4 * q)); else A.hide(0); A.hide(1); if (st === 4 || (st === 0 && q < 0.7)) lig(P, 0, [X + 0.7, y0 + 1.2 * (1 - att) + 0.3, 1.1], 0.27); else if (st === 1) lig(P, 0, [X + 0.7 + q * 2.4, y0 + 0.4 + q, 1.1], 0.27 * (1 - 0.6 * q)); else P.hide(0); P.hide(1); return;
    }
    // Marcha mano sobre mano: la cámara sigue al motor y la vía se desplaza dos dímeros por paso.
    const g = (st + q) / 4; const sw = ease(clamp01(g * 1.6 - 0.3)); const lead = n % 2; const mv = sw * stp; at0.x = -sg * mv;
    const mvI = lead ? 0 : 1; heads.forEach((h, i) => { const m = i === mvI; const x = m ? sg * (-stp / 2 + stp * sw) : sg * (stp / 2 - stp * sw); h.position.set(x, y0 + (m ? 1.1 * Math.sin(Math.PI * sw) : 0), 0.4 + (i ? 0.35 : -0.35)); h.rotation.y = sg > 0 ? 0 : Math.PI; rodBetween(nk, i, a.set(h.position.x, h.position.y + 0.6, h.position.z), b.set(0, id === 'dynein' ? 0.6 : 0, 0.4), 0.16); }); rodBetween(sk, 0, a.set(0, id === 'dynein' ? 0.6 : 0, 0.4), b.set(-sg * 0.3, 2, 0.2), 0.18); cargo.position.set(-sg * 0.4, 3.7 + 0.12 * Math.sin(f.t * 2), 0);
    const fh = heads[mvI === 0 ? 1 : 0].position; if (st < 2) { const p = lin([sg * 4.2, -0.2, 1], [fh.x, fh.y + 0.2, 1.3], ease(g * 3)); lig(A, 0, p, 0.38); } else A.hide(0); A.hide(1); if (st >= 2) lig(P, 0, [fh.x - sg * (g - 0.5) * 6, fh.y + (g - 0.5) * 2.4, 1.3], 0.26); else P.hide(0); P.hide(1);
  };
};

export const SCENES: Record<string, SceneBuilder> = { animalCell, nucleus, membrane, replication, transcription, splicing, translation, aminoacids, folding, proteins };
