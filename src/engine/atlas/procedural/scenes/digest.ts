/** Digestivo: recorrido del bolo, enzima, enterocito, vellosidad, lobulillo hepático y páncreas. */
import type { ModelPack } from '../../models';
import { realNode } from '../organs';
import * as THREE from 'three';
import type { AbsorbState, DigestState, EnzymeState, LiverState, PancreasState } from '../../../../simulation/atlas-models/tissue';
import type { SceneBuilder } from '..';
import { chamber, clamp01, COL, ease, type Glyph, lin, mitochondrion, mix, mod1, mol, openTube, path, redCells, rodGeometry, wander } from '../bio';
import { bx, cachedGeometry, cap, dot, ell, type V3 } from '../kit';
import { pump } from './neuro';

const TAU = Math.PI * 2;
const SUGAR = 0xffb14a;
const PROT = 0x74c6ff;
const FAT = 0xf7e06a;

const giTract: SceneBuilder = (k) => {
  k.view([0.02, 0.06, 1], 1.02);
  // Tubo desplegado en un plano, con cada órgano abierto por delante.
  k.blob('mouthG', { add: [ell([-1.6, 12.6, 0], [2.8, 1.8, 1.4])], shape: (d, x, _y, z) => Math.max(d, -(d + 0.42), z - 0.1, -3.9 - x) }, 0xe59a94, { cell: 0.17 });
  k.blob('tongueG', { add: [ell([-1.6, 11.9, 0], [1.9, 0.7, 0.8])] }, 0xd86a72, { cell: 0.13 });
  const tooth = k.swarm('teethG', 8, 0xfffaf0, { geo: cachedGeometry('tooth', () => new THREE.CapsuleGeometry(0.16, 0.22, 3, 8)), exact: true });
  for (let i = 0; i < 8; i++) tooth.set(i, -3.5 + (i % 4) * 0.46, i < 4 ? 13.35 : 12.35, 0.35, 1);
  k.part('teethG').hit.push(ell([-2.9, 12.9, 0.4], [0.8, 0.7, 0.3]));
  k.ball('salivaryG', [1.4, 10.9, 0.2], [0.85, 0.6, 0.5], 0xf0c08a);
  k.mesh('esophagusG', k.own(openTube([[0.8, 12.2, 0], [1.3, 10, 0], [1.2, 6.8, 0], [1.6, 4.4, 0]], 0.72, 0.2, { gap: 2.6, seg: 40 })), 0xe0988a);
  k.part('esophagusG').hit.push(cap([1.2, 10.6, 0], [1.4, 5, 0], 0.7));
  if (k.real) { const g = new THREE.Group(); g.position.set(2.5, 2.05, 0); k.part('stomachG').group.add(g); k.model('stomachG', 'gut.stomach', 0xc77a6c, { tones: [0xe6a698], into: g }); k.part('stomachG').hit.push(ell([3.2, 3, -0.6], [2.4, 2.6, 1.8]), ell([2.2, 0, -0.6], [2, 1.6, 1.4])); }
  else chamber(k, 'stomachG', [ell([3.4, 3, 0], [2.3, 2.6, 1.8]), cap([3.6, 1.4, 0], [1.2, -0.6, 0], 1.7, 1), cap([1.2, -0.6, 0], [-0.8, -0.4, 0], 1, 0.7)], 0.42, 0xe08a7c, { z: 0.15, blend: 0.9, cell: 0.16, relief: (x, y, z) => 0.09 * Math.sin((x + y) * 5) * Math.sin(z * 3), minus: [cap([1.5, 5, 0], [2, 3.8, 0], 0.55), cap([-2, -0.3, 0], [-0.4, -0.4, 0], 0.36)] });
  const duo: V3[] = [k.real ? [0.7, -0.75, -0.2] : [-0.8, -0.35, 0], [-2.6, -0.1, 0], [-3.4, -1.4, 0], [-3.4, -3.4, 0], [-2.2, -4.2, 0], [0, -4, 0]];
  k.mesh('duodenumG', k.own(openTube(duo, 0.72, 0.18, { gap: 2.6, seg: 60 })), 0xf0b090);
  k.part('duodenumG').hit.push(...[1, 2, 3, 4].map((i) => cap(duo[i], duo[i + 1] ?? duo[i], 0.7)));
  if (k.real) realNode(k, 'pancreasG', [{ id: 'pancreas' }], [0.9, -2.2, -0.7], 7.4);
  else k.blob('pancreasG', { add: [ell([-1.9, -2.2, -0.4], [1, 1, 0.6]), cap([-1.4, -2, -0.4], [4.4, -1.6, -0.5], 0.75, 0.42)], blend: 0.4, relief: (x, y, z) => 0.1 * Math.sin(x * 4) * Math.sin(y * 4) * Math.cos(z * 4) }, 0xf2c46a, { cell: 0.14 });
  if (!k.real) k.tubes('pancreasG', [{ pts: [[4, -1.6, 0.05], [0, -2, 0.25], [-2.7, -2.4, 0.3]], r: 0.1 }], 0xd99a3a, { hit: false });
  if (k.real) realNode(k, 'liverG', [{ id: 'liver' }], [-4.4, 5.4, -1.2], 8.4);
  else k.blob('liverG', { add: [ell([-4.6, 5.4, -0.6], [3.6, 2.2, 1.6]), cap([-3, 5.8, -0.6], [0, 6, -0.6], 1.5, 0.6)], blend: 0.8 }, 0x9a4030, { cell: 0.24 });
  if (k.real) realNode(k, 'gallbladderG', [{ id: 'gallbladder' }], [-4.7, 2.4, 0.5], 2.4);
  else k.blob('gallbladderG', { add: [cap([-5, 3, 0.5], [-4.4, 1.6, 0.6], 0.42, 0.62)] }, 0x6fae5a, { cell: 0.1 });
  k.tubes('bileDuctG', [{ pts: [[-4.7, 3.3, 0.5], [-3.8, 3.4, 0.4], [-3.4, 1.4, 0.3], [-2.9, -2, 0.3]], r: 0.12 }, { pts: [[-3.4, 4.6, 0.6], [-3.6, 3.8, 0.4], [-3.8, 3.4, 0.4]], r: 0.12 }], 0x6fae5a);
  const jej: V3[] = [[0, -4, 0], ...gutPts(6)];
  k.mesh('jejunumG', k.own(openTube(jej, 0.55, 0.14, { gap: 2.5, seg: 320, radial: 16 })), 0xf0a890);
  k.part('jejunumG').hit.push(...jej.slice(1).filter((_, i) => i % 8 < 7 && i % 4 === 0).map((p, i, a) => cap(p, a[i + 1] ?? p, 0.6)));
  const end = jej[jej.length - 1];
  const col: V3[] = [end, [-6, -10.6, 0], [-7.2, -9.6, 0], [-7.2, -6, 0], [-6.9, -3.4, -0.4], [-4, -2.6, -1.1], [2, -2.8, -1.1], [6.6, -3.2, -0.5], [7.2, -6, 0], [7, -10, 0], [4.6, -11.8, 0], [1.6, -12, 0], [1, -14.2, 0]];
  k.mesh('colonG', k.own(openTube(col.slice(2), (t) => 0.95 - 0.2 * t + 0.16 * Math.abs(Math.sin(t * 60)), 0.2, { gap: 2.4, seg: 200, radial: 14 })), 0xd98a6c);
  k.part('colonG').hit.push(...col.slice(2, -1).map((p, i) => cap(p, col[i + 3], 0.9)));
  k.tube('colonG', [end, [-5.6, -10.6, 0], [-7, -10.2, 0]], 0.42, 0xf0a890, { hit: false });
  k.tube('appendixG', [[-7.6, -10.4, 0], [-7.8, -11.4, 0.1], [-7.2, -12.2, 0.2]], 0.24, 0xd98a6c);
  const all = path([[-2.4, 12.8, 0.4], [-0.6, 12.6, 0.4], [0.9, 12, 0.3], [1.3, 10, 0.2], [1.2, 6.8, 0.2], [1.7, 4.2, 0.4], [3.4, 2.4, 0.7], [2.6, 0.6, 0.6], [0.8, -0.5, 0.4], ...duo.map((p): V3 => [p[0], p[1], 0.2]), ...jej.slice(1), ...col.slice(1)]);
  // Estaciones de la cohorte a lo largo del tubo: boca, esófago, estómago, duodeno, yeyuno-íleon y colon.
  const U = [0, 0.033, 0.09, 0.134, 0.198, 0.65, 0.995];
  const food = [mol(k, 'starchP', 26, 'hex', SUGAR, { exact: true }), mol(k, 'proteinP', 22, 'amino', PROT, { exact: true }), mol(k, 'fatP', 18, 'ion', FAT, { exact: true })];
  const ab = [mol(k, 'sugarAbs', 20, 'hex', 0xffd08a, { exact: true }), mol(k, 'aminoAbs', 18, 'amino', 0xa8dcff, { exact: true }), mol(k, 'lipidAbs', 16, 'ion', 0xfff0a0, { exact: true })];
  for (const id of ['sugarAbs', 'aminoAbs', 'lipidAbs']) k.part(id).hit.push(ell([4, -6, 1], 0.3));
  const bolus = k.ball('bolusP', [0, 0, 0], [0.5, 0.42, 0.42], 0xc98a5a, { hit: false });
  k.part('bolusP', { hit: [ell([-2.4, 12.8, 0.5], [0.5, 0.42, 0.42])], anchor: [-2.4, 12.8, 0.6] });
  const enz = k.swarm('enzymesG', 30, 0xc07af0, { r: 0.13, exact: true });
  k.part('enzymesG').hit.push(ell([3.4, 2, 0.8], 0.4));
  const bil = k.swarm('bileP', 20, 0x7fc85a, { r: 0.13, exact: true });
  k.part('bileP').hit.push(ell([-3.2, 0.4, 0.5], 0.2));
  const bd = path([[-4.6, 2.4, 0.7], [-4.7, 3.3, 0.7], [-3.8, 3.4, 0.6], [-3.4, 1.4, 0.5], [-2.9, -2, 0.5], [-3.3, -3.2, 0.5]]);
  const v = new THREE.Vector3();
  const w0 = new THREE.Vector3();
  return (f) => {
    const s = f.s as DigestState | null;
    const u = s ? Math.min(5.999, s.u) : 2.5;
    const j = Math.floor(u);
    const c = U[j] + (U[j + 1] - U[j]) * (u - j);
    all(c, v);
    bolus.visible = u < 2.2;
    bolus.position.copy(v);
    bolus.scale.setScalar(0.5 * (u > 2 ? 1 - (u - 2) * 4 : 1));
    const spread = j < 2 ? 0.01 : j === 2 ? 0.03 : j === 3 ? 0.04 : 0.09;
    const mx = s?.mix ?? 0;
    food.forEach((sw, t) => {
      const left = s ? s.poly[t] / s.init0[t] : 0.6;
      const prod = s ? s.prod[t] / s.init0[t] : 0.2;
      for (let i = 0; i < sw.n; i++) {
        const r = i / sw.n;
        if (r > left + prod) { sw.hide(i); continue; }
        all(clamp01(c + (((i * 0.618) % 1) - 0.5) * spread), w0);
        const a = i * 2.4 + mx * (j === 2 ? 1.3 : 0.5);
        const rr = j === 2 ? 1.1 : j < 2 ? 0.32 : j === 5 ? 0.6 : 0.36;
        const q = Math.sqrt((i * 0.37) % 1) * rr;
        // Polímero: grande; producto absorbible: pequeño.
        sw.set(i, w0.x + Math.cos(a) * q, w0.y + Math.sin(a) * q, w0.z + 0.42, r < left ? 0.24 : 0.14, a, i, 0);
      }
    });
    ab.forEach((sw, t) => { const n = s ? (s.abs[t] / s.init0[t]) * sw.n : 0; for (let i = 0; i < sw.n; i++) { if (i >= n) { sw.hide(i); continue; } const m = mod1(f.t * 0.12 + i * 0.618); all(0.24 + 0.34 * ((i * 0.7549) % 1), w0); sw.set(i, w0.x + (t - 1) * 0.3, w0.y + m * 0.9, 0.7 + m * 1.3, 0.16 * (1 - m * 0.7), m * 5, i, 0); } });
    const act = !s ? 0.5 : j === 0 ? 0.35 : j === 2 ? 1 : j === 3 ? Number(s.p.pancreatic ?? 1) : j === 4 ? 0.6 : 0;
    for (let i = 0; i < 30; i++) { if (i / 30 >= act) { enz.hide(i); continue; } const a = i * 2.4 - mx * 0.7; const q = Math.sqrt((i * 0.61) % 1) * (j === 2 ? 1.5 : 0.5); all(clamp01(c + (((i * 0.37) % 1) - 0.5) * spread), w0); enz.set(i, w0.x + Math.cos(a) * q, w0.y + Math.sin(a) * q, w0.z + 0.5, 1); }
    for (let i = 0; i < 20; i++) { const m = mod1(f.t * 0.2 + i / 20); if (s && i / 20 < s.bile) { bd(m, w0); bil.set(i, w0.x, w0.y, w0.z, 1); } else bil.hide(i); }
  };
};
/** Asas de yeyuno e íleon: tramos con curva suave en cada vuelta y una ondulación leve, como intestino apoyado. */
function gutPts(n: number): V3[] {
  const out: V3[] = [];
  const pitch = 1.24;
  for (let r = 0; r < n; r++) {
    const s = r % 2 ? -1 : 1;
    const y = -4.1 - pitch * r;
    const x0 = r ? -4.5 * s : 0.9;
    for (let j = 0; j < 5; j++) out.push([x0 + (4.5 * s - x0) * (j / 4), y + 0.1 * Math.sin(j * 1.7 + r), 0.22 * Math.sin(j * 1.3 + r * 2)]);
    if (r < n - 1) for (let j = 1; j < 4; j++) { const a = (j / 4) * Math.PI; out.push([s * (4.5 + (pitch / 2) * Math.sin(a)), y - pitch / 2 + (pitch / 2) * Math.cos(a), 0]); }
  }
  return out;
}

/** Sustrato y productos de cada enzima, con formas que se reconocen sin color. */
const SUB: Record<string, { sub: Glyph; pro: Glyph[]; cs: number; cp: number[]; body: number }> = {
  amylase: { sub: 'hex', pro: ['hex', 'hex'], cs: SUGAR, cp: [SUGAR, 0xffd08a], body: 0x67c587 },
  pepsin: { sub: 'amino', pro: ['amino', 'amino'], cs: PROT, cp: [PROT, 0xa8dcff], body: 0xe57a6a },
  trypsin: { sub: 'amino', pro: ['amino', 'amino'], cs: PROT, cp: [PROT, 0xa8dcff], body: 0xf0b254 },
  peptidase: { sub: 'amino', pro: ['amino', 'amino'], cs: PROT, cp: [PROT, 0xa8dcff], body: 0xb48cf0 },
  lipase: { sub: 'fatty', pro: ['fatty', 'fatty'], cs: FAT, cp: [FAT, 0xf0c04a], body: 0x5aa9e6 },
  lactase: { sub: 'hex', pro: ['hex', 'hex'], cs: 0xffb0d0, cp: [SUGAR, 0xff8fb8], body: 0x4fc0b0 },
  sucrase: { sub: 'hex', pro: ['hex', 'pent'], cs: 0xffc870, cp: [SUGAR, COL.fructose], body: 0x9fc05a },
  carbonic: { sub: 'co2', pro: ['tetra', 'ion'], cs: COL.co2, cp: [0x9fd0e8, COL.h], body: 0xd87ac0 },
};
const enzymeLab: SceneBuilder = (k, o) => {
  const id = String(o?.params?.enzyme ?? 'amylase');
  const E = SUB[id] ?? SUB.amylase;
  k.view([0.06, 0.18, 1], 1.03);
  // Enzima en dos lóbulos: la hendidura es el sitio activo y se cierra sobre el sustrato (ajuste inducido).
  const lobes = [-1, 1].map((d) => {
    const g = new THREE.Group();
    k.part('enzymeP').group.add(g);
    k.blob('enzymeP', { add: [ell([d * 2.5, -0.8, 0], [2.6, 3, 2.3]), ell([d * 3, 1.6, 0.2], [1.9, 1.7, 1.7]), ell([d * 1.4, -2.6, 0], [1.9, 1.5, 1.8]), ell([d * 4, -1.6, -0.3], [1.5, 1.6, 1.5])], cut: [ell([0, 2.4, 0.6], [1.7, 2.9, 2.6])], blend: 0.8, cutBlend: 0.5, relief: (x, y, z) => 0.14 * Math.sin(x * 2.1 + d) * Math.sin(y * 2.3) * Math.sin(z * 2.2 + 1) }, d < 0 ? E.body : mix(E.body, 0xffffff, 0.16), { cell: 0.2, name: `${id}${d}`, into: g });
    return { g, d };
  });
  k.part('enzymeP').hit.push(ell([-2.9, -0.6, 0], [2.6, 3.2, 2.2]), ell([2.9, -0.6, 0], [2.6, 3.2, 2.2]));
  const site = k.swarm('activeSite', 5, 0xffe07a, { geo: dot(k.q), exact: true, glow: 0.3 });
  k.part('activeSite').hit.push(ell([0, -0.4, 1.2], [1, 0.7, 0.7]));
  const S0 = mol(k, 'substrateP', 60, E.sub, E.cs, { exact: true });
  const S1 = mol(k, 'substrateP', 60, E.sub, mix(E.cs, 0xffffff, 0.3), { exact: true });
  const bond = k.swarm('substrateP', 60, 0xf4f0e4, { geo: rodGeometry(), exact: true });
  const P0 = mol(k, 'productP', 60, E.pro[0], E.cp[0], { exact: true });
  const P1 = mol(k, 'productP', 60, E.pro[1], E.cp[1], { exact: true });
  const I = mol(k, 'inhibitorP', 16, 'star', 0xe0435a, { exact: true });
  const h = mol(k, 'protonE', 30, 'ion', COL.h, { exact: true });
  const spot = (i: number): V3 => { const a = i * 2.4; const r = 5.4 + 4.2 * ((i * 0.618) % 1); return [Math.cos(a) * r * 1.15, 1 + Math.sin(a) * r * 0.72, -1 + 2.6 * ((i * 0.7549) % 1)]; };
  k.part('substrateP').hit.push(ell([-9.4, 3.4, 0], [1.4, 1, 0.6]));
  k.part('productP').hit.push(ell([9.4, 3.4, 0], [1.4, 1, 0.6]));
  const G = 0.34;
  return (f) => {
    const s = f.s as EnzymeState | null;
    const c = mod1((s?.c ?? 0) / 4) * 4;
    const st = Math.floor(c);
    const q = c - st;
    // 0 encuentro · 1 ajuste inducido · 2 catálisis · 3 salida de productos.
    const close = !s ? 0 : st === 0 ? 0 : st === 1 ? ease(q) : st === 2 ? 1 : 1 - ease(q * 1.6);
    for (const { g, d } of lobes) { g.rotation.z = d * 0.16 * close; g.position.x = -d * 0.12 * close; }
    for (let i = 0; i < 5; i++) site.set(i, -1.15 + i * 0.575, -0.75 + 0.28 * Math.pow(i - 2, 2) * 0.35, 1.15, 0.24);
    const n = s ? Math.min(59, Math.round((s.s / Math.max(60, s.s0)) * 58)) : 40;
    const m = s ? Math.min(59, Math.round((s.pr / Math.max(60, s.s0)) * 58)) : 6;
    const pair = (i: number, x: number, y: number, z: number, r: number, sp = 1, a = 0) => { const dx = Math.cos(a) * G * sp * r * 3; const dy = Math.sin(a) * G * sp * r * 3; S0.set(i, x - dx, y - dy, z, r, a, 0, a); S1.set(i, x + dx, y + dy, z, r, a, 0, a); if (sp < 1.4) bond.set(i, x, y, z, [0.07, dx || dy ? Math.hypot(dx, dy) * 2 : 0.1, 0.07], 0, 0, a + Math.PI / 2); else bond.hide(i); };
    const mv = s?.mix ?? f.t;
    for (let i = 1; i < 60; i++) { if (i <= n) { const p = spot(i); const w = wander(i, mv * 1.6, 0.8); pair(i, p[0] + w[0], p[1] + w[1], p[2] + w[2], 0.34, 1, w[0] * 2 + i); } else { S0.hide(i); S1.hide(i); bond.hide(i); } }
    for (let i = 1; i < 60; i++) { if (i <= m) { const p = spot(i + 70); const w = wander(i + 30, mv * 1.8, 0.9); P0.set(i, p[0] + w[0], p[1] + w[1], p[2] + w[2], 0.3, i, w[0], 0); const p2 = spot(i + 131); P1.set(i, p2[0] - w[0], p2[1] + w[2], p2[2] + w[1], 0.3, i, w[1], 0); } else { P0.hide(i); P1.hide(i); } }
    const inh = Number(s?.p.inhibitor ?? 0);
    if (s && s.s > 0.4 && st < 3) { const p = st === 0 ? lin([-3, 7.4, 1.4], [0, 0.6, 1.3], ease(q)) : ([0, 0.6 - 0.2 * close, 1.3] as V3); pair(0, p[0], p[1], p[2], 0.62, st === 2 ? 1 + 0.6 * ease(q) : 1, 0.05); } else { S0.hide(0); S1.hide(0); bond.hide(0); }
    if (s && st === 3) { const e = ease(q); P0.set(0, -0.9 - e * 4, 0.5 + e * 5.6, 1.4, 0.6, e * 3, 0, 0); P1.set(0, 0.9 + e * 4, 0.5 + e * 5.6, 1.4, 0.6, e * 3, 0, 0); } else { P0.hide(0); P1.hide(0); }
    for (let i = 0; i < 16; i++) { if (i / 16 >= inh) { I.hide(i); continue; } if (i === 0 && st === 0 && q < 0.5) { I.set(0, 0, 0.6 + q, 1.6, 0.5, f.t, 0, 0); continue; } const p = spot(i + 200); const w = wander(i + 60, mv * 1.5, 0.9); I.set(i, p[0] + w[0], p[1] + w[1], p[2], 0.36, f.t, i, 0); }
    const nH = Math.round(30 * clamp01((7.5 - Number(s?.p.ph ?? 7)) / 6));
    for (let i = 0; i < 30; i++) { if (i < nH) { const p = spot(i + 300); const w = wander(i + 90, mv * 2, 0.8); h.set(i, p[0] + w[0], p[1] + w[1], p[2], 0.15); } else h.hide(i); }
  };
};

const enterocyte: SceneBuilder = (k) => {
  k.view([0.05, 0.12, 1], 1.02);
  // Tres células: la central abierta. Luz arriba, sangre y quilífero abajo.
  for (const x of [-9.6, 9.6]) k.blob('neighborCells', { add: [bx([x, 0, -1.2], [2.6, 5.4, 1.8])], shape: (d) => d + 0.3 }, 0xf0b09a, { cell: 0.3, name: `n${x}` });
  const W = 6.6;
  chamber(k, 'enterocyteBody', [bx([0, 0, -0.8], [W, 5.6, 2.4])], 0.42, 0xf3b8a2, { z: 0.1, blend: 0, cell: 0.22 });
  const mv = k.swarm('microvilli', 34, 0xf6c8b4, { geo: cachedGeometry('mv', () => { const g = new THREE.CapsuleGeometry(1, 5, 5, 12); return g; }), exact: true });
  for (let i = 0; i < 34; i++) mv.set(i, -6.2 + (i % 17) * 0.775, 6.4, i < 17 ? -0.2 : -1.6, [0.24, 0.26, 0.24]);
  k.part('microvilli').hit.push({ k: 'box', c: [0, 6.5, -0.6], h: [6.6, 1, 1] });
  k.ball('enterocyteNucleus', [3.8, -2.6, -0.2], [1.5, 1.8, 1], COL.nucleus);
  k.tubes('tightJunctions', [-1, 1].map((s) => ({ pts: [[s * 6.8, 5.3, 0.1], [s * 6.85, 4.2, 0.1]] as V3[], r: 0.2 })), 0x6a5a8a);
  mitochondrion(k, 'mitoE', [-4.6, -3.4, 0], 0.72, { rot: 1.2 });
  for (let i = 0; i < 4; i++) k.tube('smoothER', [[4.4, 2.8 - i * 0.42, 0.1], [5, 3 - i * 0.42, 0.2], [5.7, 2.8 - i * 0.42, 0.1]], 0.12, COL.er, { hit: i === 1 });
  // Transportadores: SGLT1 y PepT1 arriba; GLUT2, salida de aminoácidos y bomba Na+/K+ abajo.
  const sg = pump(k, 'sglt1', [-4.6, 5.5, 0.55], 0x4fb0d8, 0.55);
  const pp = pump(k, 'peptideCarrier', [-1.5, 5.5, 0.55], 0xb48cf0, 0.55);
  const g2 = pump(k, 'glut2', [-4.4, -5.5, 0.55], 0x5fa85a, 0.55);
  const aa = pump(k, 'aminoExit', [-1.6, -5.5, 0.55], 0x8a6ae0, 0.55);
  const nk = pump(k, 'nakPump', [1.4, -5.5, 0.55], 0xf0a83c, 0.55);
  // Capilar y quilífero.
  const cp: V3[] = [[-10.5, -9.2, 0], [-4, -8.8, 0.2], [1.6, -9.2, 0]];
  k.mesh('villusCapillary', k.own(openTube(cp, 1.35, 0.2, { gap: 2.5, seg: 40 })), COL.artery);
  k.part('villusCapillary').hit.push(cap(cp[0], cp[1], 1.2), cap(cp[1], cp[2], 1.2));
  const rc = redCells(k, 'redCellsV', 12, path(cp), 0.5, 0.5);
  const lp: V3[] = [[3.6, -9.2, 0], [7, -8.8, 0.1], [11, -9.2, 0]];
  k.mesh('lacteal', k.own(openTube(lp, 1.45, 0.2, { gap: 2.5, seg: 40 })), 0x8fd9a8);
  k.part('lacteal').hit.push(cap(lp[0], lp[1], 1.3), cap(lp[1], lp[2], 1.3));
  const glu = mol(k, 'glucoseP', 46, 'hex', SUGAR, { exact: true });
  const ami = mol(k, 'aminoP', 40, 'amino', PROT, { exact: true });
  const fat = mol(k, 'fattyAcid', 40, 'fatty', FAT, { exact: true });
  const na = mol(k, 'sodiumIon', 30, 'ion', COL.na, { exact: true });
  const mic = k.swarm('micelle', 5, 0xc8d86a, { geo: dot(k.q), exact: true, op: 0.85 });
  k.part('micelle').hit.push(ell([3.6, 9, 0.6], 0.6));
  const chy = k.swarm('chylomicron', 8, 0xf7c95a, { geo: dot(k.q), exact: true });
  k.part('chylomicron').hit.push(ell([4.6, 0.2, 0.7], 0.6));
  return (f) => {
    const s = f.s as AbsorbState | null;
    const ph = s?.ph ?? 0;
    const L = s ? s.lumen.map((x, i) => x / [100, 60, 60][i]) : [1, 1, 1];
    const act = (x: number) => 0.5 + 0.5 * Math.sin(x);
    rc(f.t * 0.05, () => COL.rbc);
    sg(1 - act(ph * 5)); pp(1 - act(ph * 5 + 1)); g2(act(ph * 4)); aa(act(ph * 4 + 1.4)); nk(act(ph * 3));
    const run = (sw: typeof glu, i: number, u: number, x0: number, x1: number, bx1: number, sz: number) => {
      const w = wander(i, f.t, 0.25);
      const P: V3[] = [[-5 + ((i * 0.618) % 1) * 9, 9.6, 1], [x0, 6.9, 1], [x0, 4.2, 1.1], [(x0 + x1) / 2 + w[0], 0.4 + w[1], 1], [x1, -4.4, 1.1], [x1, -7, 1], [bx1, -9, 0.9]];
      const q = u * (P.length - 1);
      const j = Math.min(P.length - 2, Math.floor(q));
      const p = lin(P[j], P[j + 1], q - j);
      sw.set(i, p[0], p[1], p[2], sz, u * 6, i, 0);
    };
    const pool = (sw: typeof glu, i: number, frac: number, off: number, sz: number) => { if ((i * 0.618) % 1 > frac) { sw.hide(i); return; } const w = wander(i + off, f.t * 0.8, 0.5); sw.set(i, -8 + 16 * ((i * 0.7549 + off * 0.1) % 1) + w[0], 8.2 + 2.4 * ((i * 0.37) % 1) + w[1] * 0.6, 0.6 + w[2] * 0.5, sz, w[0] * 2, i, 0); };
    for (let i = 0; i < 46; i++) { if (i < 18) { if (L[0] > 0.02 || (s && s.cell[0] > 2)) run(glu, i, mod1(ph * 0.22 + i / 18), -4.6, -4.4, -6 + (i % 5) * 1.1, 0.26); else glu.hide(i); } else pool(glu, i, L[0], 0, 0.25); }
    for (let i = 0; i < 40; i++) { if (i < 14) { if (L[1] > 0.02 || (s && s.cell[1] > 2)) run(ami, i, mod1(ph * 0.2 + i / 14), -1.5, -1.6, -3 + (i % 4) * 1.1, 0.25); else ami.hide(i); } else pool(ami, i, L[1], 3, 0.24); }
    const g = Number(s?.p.naGradient ?? 1);
    for (let i = 0; i < 30; i++) { if (i / 30 >= g) { na.hide(i); continue; } if (i % 2) { const u = mod1(ph * 0.4 + i / 30); na.set(i, -4.1, 8.4 - u * 5, 1.3, 0.14); } else { const u = mod1(ph * 0.35 + i / 30); na.set(i, 1.4, -3.6 - u * 4, 1.3, 0.14); } }
    // Lípidos: micela → difusión de ácidos grasos → reesterificación → quilomicrón → quilífero (nunca al capilar).
    for (let i = 0; i < 5; i++) { const w = wander(i + 40, f.t * 0.6, 0.4); if (L[2] > i / 6) mic.set(i, 1.6 + i * 1.35 + w[0], 8.6 + (i % 2) * 1.1 + w[1], 0.6, 0.55); else mic.hide(i); }
    for (let i = 0; i < 40; i++) { if (i < 24) { const u = mod1(ph * 0.2 + i / 24); if (L[2] < 0.02 && !(s && s.cell[2] > 2)) { fat.hide(i); continue; } const x = 2 + (i % 5) * 0.8; const p = u < 0.5 ? lin([x, 7.8, 1], [x, 4.4, 1], u * 2) : lin([x, 4.4, 1], [5, 2.4, 1], u * 2 - 1); fat.set(i, p[0], p[1], p[2], 0.24, 0, 0, Math.PI / 2 + Math.sin(i)); } else { const j = i - 24; const w = wander((j % 5) + 40, f.t * 0.6, 0.4); const a = j * 2.1; if (L[2] > (j % 5) / 6) fat.set(i, 1.6 + (j % 5) * 1.35 + w[0] + Math.cos(a) * 0.5, 8.6 + ((j % 5) % 2) * 1.1 + w[1] + Math.sin(a) * 0.5, 1, 0.17, 0, 0, a); else fat.hide(i); } }
    for (let i = 0; i < 8; i++) { const u = mod1(ph * 0.12 + i / 8); if (s && s.cell[2] < 0.5 && s.lacteal < 1) { chy.hide(i); continue; } const P: V3[] = [[5, 2, 1], [4.4, -1, 1.1], [5.4, -4.8, 1], [6, -7, 1], [6 + (i % 3) * 1.6, -9, 0.9]]; const q = u * 4; const j = Math.min(3, Math.floor(q)); const p = lin(P[j], P[j + 1], q - j); chy.set(i, p[0], p[1], p[2], 0.26 + 0.28 * Math.min(1, u * 3)); }
  };
};

/** Esfera de pocas caras para epitelios con cientos de células. */
const bead = () => cachedGeometry('bead', () => new THREE.SphereGeometry(1, 10, 7));
const villus: SceneBuilder = (k) => {
  k.view([0.16, 0.22, 1], 1.03);
  const V = (x: number, open: boolean) => {
    const add = [cap([x, -3.4, 0], [x, 6.6, 0], 2.3, 1.9)];
    k.blob('villusCore', { add, shape: (d, _x, y, z) => Math.max(d + 0.95, open ? z - 0.2 : -1, -3.6 - y) }, 0xf7cfc0, { cell: 0.24, name: `c${x}` });
    const n = 12 * 17;
    const c = k.swarm('villusEpithelium', n, 0xf0a08a, { geo: bead(), exact: true });
    const nu = k.swarm('villusEpithelium', n, COL.nucleus, { geo: bead(), exact: true });
    const gb = k.swarm('gobletCells', 14, 0x9fd8b0, { geo: bead(), exact: true });
    let q = 0;
    let g = 0;
    for (let r = 0; r < 12; r++) for (let j = 0; j < 17; j++) {
      const t = r / 11;
      const y = -3.2 + t * 10.6;
      const top = Math.max(0, (y - 6.4) / 2.1);
      const R = (2.35 - 0.045 * (y + 3.4)) * Math.sqrt(Math.max(0, 1 - top * top)) + 0.02;
      const a = (j / 17) * TAU + (r % 2) * 0.18;
      const X = x + Math.cos(a) * R;
      const Z = Math.sin(a) * R;
      if (open && Z > 0.3) continue;
      if ((r * 17 + j) % 13 === 5 && g < 14) { gb.set(g++, X, y, Z, [0.46, 0.56, 0.46]); continue; }
      c.set(q, X, y, Z, [0.5, 0.52, 0.5]);
      nu.set(q, X + Math.cos(a) * 0.36, y, Z + Math.sin(a) * 0.36, 0.2);
      q++;
    }
    k.part('villusEpithelium').hit.push(cap([x - 1.9, -3, 0], [x - 1.7, 6, 0], 0.5), cap([x + 1.9, -3, 0], [x + 1.7, 6, 0], 0.5));
  };
  V(0, true); V(-6, false); V(6, false);
  k.tubes('villusCapillary', [{ pts: [[-1, -5.6, 0.4], [-1, -1, 0.5], [-0.9, 3.4, 0.5], [-0.4, 6.2, 0.5], [0.2, 6.6, 0.5]], r: 0.22 }, ...[0, 1, 2].map((i) => ({ pts: [[-0.95, 0 + i * 1.9, 0.5], [0, 0.6 + i * 1.9, 0.75], [0.95, 0.2 + i * 1.9, 0.5]] as V3[], r: 0.12 }))], COL.artery);
  k.tubes('villusCapillary', [{ pts: [[0.2, 6.6, 0.5], [0.7, 6, 0.5], [0.95, 3.4, 0.5], [1, -1, 0.5], [1, -5.6, 0.4]], r: 0.24 }], COL.vein);
  k.tube('lacteal', [[0, -5.8, 0.3], [0, 0, 0.4], [0, 5.2, 0.4]], 0.38, 0x8fd9a8);
  // Microvellosidades: ampliación del borde de una célula.
  const m = k.swarm('microvilli', 40, 0xf6c8b4, { geo: cachedGeometry('mvs', () => new THREE.CapsuleGeometry(1, 4, 4, 9)), exact: true });
  k.blob('microvilli', { add: [bx([11.4, 3.2, 0], [2.4, 0.8, 1.2])], shape: (d) => d + 0.1 }, 0xf0a08a, { cell: 0.2, name: 'base' });
  for (let i = 0; i < 40; i++) m.set(i, 9.3 + (i % 10) * 0.47, 4.8, -0.9 + Math.floor(i / 10) * 0.6, [0.15, 0.24, 0.15]);
  k.part('microvilli').hit.push(ell([11.4, 4.8, 0.4], [2, 0.8, 0.8]));
  k.tube('zoomLine', [[7.8, 4.8, 0.6], [8.4, 4.6, 0.5], [9, 4.2, 0.4]], 0.04, 0x8fa6c4, { hit: false });
  k.part('zoomLine', { fixed: true });
  // Criptas y capas de la pared.
  for (const x of [-3, 3]) { k.mesh('crypt', k.own(openTube([[x, -3.4, 0.2], [x, -5.4, 0.2], [x, -7, 0.2]], (t) => 0.95 - 0.1 * t, 0.42, { gap: 2.6, seg: 18 })), 0xd9665f); k.part('crypt').hit.push(cap([x, -3.6, 0], [x, -6.8, 0], 0.95)); const st = k.swarm('stemCells', 5, 0x4fd0c0, { geo: bead(), exact: true }); for (let i = 0; i < 5; i++) st.set(i, x - 0.6 + i * 0.3, -6.9 - 0.25 * Math.sin((i / 4) * Math.PI), 0.5, 0.26); k.part('stemCells').hit.push(ell([x, -7, 0.5], [0.7, 0.3, 0.3])); }
  k.blob('muscularisV', { add: [bx([0, -9.2, -0.4], [9.6, 0.62, 2.2])] }, 0xc7544a, { cell: 0.24, stripes: 2, stripeAxis: 1 });
  k.blob('submucosaV', { add: [bx([0, -7.9, -0.6], [9.6, 0.62, 2])] }, 0xf3cdb0, { cell: 0.26 });
  return () => {};
};

const liverLobule: SceneBuilder = (k) => {
  k.view([0.24, 0.74, 1], 1.03);
  const R = 7.6;
  const corner = (i: number): V3 => { const a = (i / 6) * TAU + Math.PI / 6; return [Math.cos(a) * R, 0, Math.sin(a) * R]; };
  k.mesh('centralVein', k.own(openTube([[0, -2.2, 0], [0, 0, 0], [0, 2.8, 0]], 1.1, 0.18, { gap: 0, seg: 8, open: [0.3, 0.2, 1] })), COL.vein);
  k.part('centralVein').hit.push(cap([0, -2, 0], [0, 2.6, 0], 1.1));
  // Cordones de hepatocitos radiales con sinusoides entre ellos.
  const N = 18;
  const M = 8;
  const hp = k.swarm('hepatocytes', N * M * 2, 0xc9785a, { geo: cachedGeometry('hex6', () => { const g = new THREE.SphereGeometry(1, 9, 7); return g; }), exact: true });
  const hn = k.swarm('hepatocytes', N * M, COL.nucleus, { geo: dot(k.q), exact: true });
  const gy = k.swarm('glycogenP', 80, 0xffe0a0, { r: 0.12, exact: true });
  const at = (i: number, j: number): V3 => { const a = (i / N) * TAU + 0.09; const r = 2 + j * 0.72; return [Math.cos(a) * r, 0, Math.sin(a) * r]; };
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const p = at(i, j); if (Math.max(...[0, 1, 2, 3, 4, 5].map((q) => { const a = (q / 6) * TAU; return p[0] * Math.cos(a) + p[2] * Math.sin(a); })) > R * 0.88) continue; for (const l of [0, 1]) hp.set((i * M + j) * 2 + l, p[0], l ? -0.95 : 0.25, p[2], [0.46, 0.62, 0.46]); hn.set(i * M + j, p[0], 0.72, p[2], [0.2, 0.17, 0.2]); }
  k.part('hepatocytes').hit.push(ell([-4, 0.4, 3], [1.6, 0.6, 1.6]), ell([4, 0.4, 3], [1.6, 0.6, 1.6]));
  k.part('glycogenP').hit.push(ell([3, 1, 2.2], 0.4));
  const pv: V3[] = [];
  const ha: V3[] = [];
  const bd: V3[] = [];
  for (let i = 0; i < 6; i++) { const c = corner(i); const a = (i / 6) * TAU + Math.PI / 6; const t: V3 = [-Math.sin(a), 0, Math.cos(a)]; pv.push([c[0], 0, c[2]]); ha.push([c[0] + t[0] * 0.85, 0, c[2] + t[2] * 0.85]); bd.push([c[0] - t[0] * 0.85, 0, c[2] - t[2] * 0.85]); }
  const col = (p: V3): { pts: V3[]; r: number } => ({ pts: [[p[0], -2.2, p[2]], [p[0], 2.2, p[2]]], r: 0.5 });
  k.tubes('portalVeinB', pv.map((p) => ({ ...col(p), r: 0.52 })), 0x7a3a6a);
  k.tubes('hepaticArteryB', ha.map((p) => ({ ...col(p), r: 0.27 })), COL.artery);
  k.tubes('bileDuctB', bd.map((p) => ({ ...col(p), r: 0.3 })), 0x6fae5a);
  const sin: Array<{ pts: V3[]; r: number }> = [];
  for (let i = 0; i < 6; i++) for (const d of [-1, 0, 1]) { const a = (i / 6) * TAU + Math.PI / 6 + d * 0.3; const c = pv[i]; const e: V3 = [Math.cos(a) * 1.2, 0.75, Math.sin(a) * 1.2]; sin.push({ pts: [[c[0], 0.9, c[2]], [Math.cos(a) * 5, 0.95, Math.sin(a) * 5], [Math.cos(a) * 3, 0.95, Math.sin(a) * 3], e], r: 0.17 }); }
  k.tubes('sinusoids', sin, 0xb0486a);
  k.tubes('bileCanaliculi', sin.filter((_, i) => i % 3 !== 1).map((l) => ({ pts: l.pts.map(([x, y, z]): V3 => [x * 0.97 + z * 0.09, y - 0.1, z * 0.97 - x * 0.09]), r: 0.07 })), 0x7fc85a, { radial: 5 });
  const kup = k.swarm('kupfferCells', 9, 0xf0c84a, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 9; i++) { const l = sin[i * 2]; const p = lin(l.pts[1], l.pts[2], 0.5); kup.set(i, p[0], 1.15, p[2], [0.3, 0.17, 0.22]); }
  k.part('kupfferCells').hit.push(...[0, 4].map((i) => { const p = lin(sin[i * 2].pts[1], sin[i * 2].pts[2], 0.5); return ell([p[0], 1.15, p[2]], 0.34); }));
  const nut = mol(k, 'glucoseP', 54, 'hex', SUGAR, { exact: true });
  const am = mol(k, 'ammoniaP', 24, 'tetra', 0xb0e05a, { exact: true });
  const ur = mol(k, 'ureaP', 24, 'pent', COL.urea, { exact: true });
  const bi = k.swarm('bileP', 36, 0x9fe05a, { r: 0.13, exact: true });
  const ro = sin.map((l) => path(l.pts.map(([x, y, z]): V3 => [x, y + 0.24, z])));
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as LiverState | null;
    const ph = s?.ph ?? 0;
    const g = Number(s?.p.portalGlucose ?? 0.7);
    for (let i = 0; i < 54; i++) { if (i / 54 >= 0.15 + 0.85 * g) { nut.hide(i); continue; } const u = mod1(ph * 0.16 + i * 0.618); ro[i % 18](u, v); const inn = i % 3 === 0 && g > 0.35 ? clamp01((u - 0.4) * 5) : 0; nut.set(i, v.x + inn * v.z * 0.12, v.y + 0.08 - inn * 0.2, v.z - inn * v.x * 0.12, 0.2 * (1 - inn), u * 5, i, 0); }
    const n3 = clamp01((s?.nh3 ?? 1) / 2.5);
    for (let i = 0; i < 24; i++) { const u = mod1(ph * 0.14 + i * 0.618); const l = ro[(i * 5) % 18]; l(u, v); if (i / 24 < n3 && u < 0.55) am.set(i, v.x, v.y + 0.12, v.z, 0.19, u * 5, i, 0); else am.hide(i); if (i / 24 < n3 && u >= 0.55) ur.set(i, v.x, v.y + 0.12, v.z, 0.22, u * 5, i, 0); else ur.hide(i); }
    const b = Number(s?.p.bileFlow ?? 1);
    // La bilis va en sentido contrario a la sangre: del centro hacia la tríada.
    for (let i = 0; i < 36; i++) { if (i / 36 >= clamp01(b)) { bi.hide(i); continue; } const u = mod1(ph * 0.13 + i * 0.618); const l = (i % 12) + Math.floor((i % 12) / 2); ro[l % 18](1 - u, v); bi.set(i, v.x * 0.97 + v.z * 0.09, v.y - 0.12, v.z * 0.97 - v.x * 0.09, 1); }
    const G = clamp01((s?.gly ?? 60) / 110);
    for (let i = 0; i < 80; i++) { if (i / 80 < G) { const p = at((i * 5) % N, i % 6); gy.set(i, p[0] + 0.2 * Math.cos(i), 0.86, p[2] + 0.2 * Math.sin(i), 1); } else gy.hide(i); }
  };
};

const pancreasAcinus: SceneBuilder = (k) => {
  k.view([0.06, 0.2, 1], 1.02);
  // Tres acinos con sus gránulos de zimógeno, el conducto y un islote.
  const ac: V3[] = [[-9.6, 4.6, 0], [-11, -0.8, 0], [-8, -5.4, 0]];
  const acin = k.swarm('acinarCells', 27, 0xf2b06a, { geo: dot(k.q), exact: true });
  const an = k.swarm('acinarCells', 27, COL.nucleus, { geo: dot(k.q), exact: true });
  const zy = k.swarm('zymogenP', 110, 0xc05ad8, { r: 0.15, exact: true });
  ac.forEach((c, q) => { for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; acin.set(q * 9 + i, c[0] + Math.cos(a) * 1.75, c[1] + Math.sin(a) * 1.75, 0, [0.95, 0.78, 0.9], 0, 0, a); an.set(q * 9 + i, c[0] + Math.cos(a) * 2.2, c[1] + Math.sin(a) * 2.2, 0.78, 0.27); } k.part('acinarCells').hit.push(ell([c[0] - 1.6, c[1], 0], [0.9, 1.4, 0.8]), ell([c[0], c[1] + 1.7, 0], [1.4, 0.8, 0.8])); });
  k.part('zymogenP').hit.push(ell([-9.6, 4.6, 0.8], 0.5));
  const mainP: V3[] = [[-6, 0.8, 0], [-2, 0.4, 0.1], [3, -0.4, 0], [6.6, -2.2, 0]];
  k.mesh('pancreaticDuct', k.own(openTube(mainP, 0.95, 0.2, { gap: 2.5, seg: 50 })), 0xf3cf9a);
  k.part('pancreaticDuct').hit.push(...[0, 1, 2].map((i) => cap(mainP[i], mainP[i + 1], 0.9)));
  k.tubes('ductCells', ac.map((c) => ({ pts: [[c[0] + 0.4, c[1] * 0.98, 0.2], [c[0] + 2.6, c[1] * 0.7, 0.2], [-6, 0.8 + c[1] * 0.06, 0.1]] as V3[], r: 0.42 })), 0x7fc4d8);
  const dc = k.swarm('ductCells', 16, 0x5fb0cc, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 16; i++) { const t = i / 15; const p = lin(mainP[Math.min(2, Math.floor(t * 3))], mainP[Math.min(3, Math.floor(t * 3) + 1)], (t * 3) % 1); dc.set(i, p[0], p[1] + (i % 2 ? 0.85 : -0.85), 0.42, [0.34, 0.2, 0.26]); }
  // Duodeno.
  k.mesh('duodenumG', k.own(openTube([[8, 8, 0], [8.8, 2, 0], [8.6, -4, 0], [7.4, -9, 0]], 2.5, 0.42, { gap: 2.5, seg: 50 })), 0xf0b090);
  k.part('duodenumG').hit.push(cap([8.2, 7, -0.6], [8.8, 2, -0.6], 2.3), cap([8.8, 1, -0.6], [7.8, -8, -0.6], 2.3));
  // Islote: β en el centro, α en la periferia y algunas δ.
  const I: V3 = [-1.4, -6.4, 0];
  const be = k.swarm('betaCells', 26, 0x5aa9e6, { geo: dot(k.q), exact: true });
  const al = k.swarm('alphaCells', 14, 0xf2885a, { geo: dot(k.q), exact: true });
  const de = k.swarm('deltaCells', 4, 0x7fc85a, { geo: dot(k.q), exact: true });
  const nI = k.swarm('betaCells', 26, COL.nucleus, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 26; i++) { const a = i * 2.4; const r = 1.75 * Math.sqrt((i + 0.4) / 26); be.set(i, I[0] + Math.cos(a) * r, I[1] + Math.sin(a) * r, 0.2 * Math.sin(i), 0.45); nI.set(i, I[0] + Math.cos(a) * r, I[1] + Math.sin(a) * r, 0.42 + 0.2 * Math.sin(i), 0.17); }
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; al.set(i, I[0] + Math.cos(a) * 2.45, I[1] + Math.sin(a) * 2.45, 0, 0.44); }
  for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.6; de.set(i, I[0] + Math.cos(a) * 1.95, I[1] + Math.sin(a) * 1.95, 0.5, 0.36); }
  k.part('betaCells').hit.push(ell(I, [1.5, 1.5, 0.5])); k.part('alphaCells').hit.push(ell([I[0], I[1] + 2.4, 0], [1.2, 0.5, 0.5]), ell([I[0] - 2.4, I[1], 0], [0.5, 1.2, 0.5])); k.part('deltaCells').hit.push(ell([I[0] + 1.6, I[1] + 1.1, 0.5], 0.4));
  const cp: V3[] = [[-5.4, -9.6, 0.2], [-1.4, -9.2, 0.3], [3.4, -9.8, 0.2]];
  k.mesh('isletCapillary', k.own(openTube(cp, 0.85, 0.15, { gap: 2.5, seg: 40 })), COL.artery);
  k.part('isletCapillary').hit.push(cap(cp[0], cp[1], 0.8), cap(cp[1], cp[2], 0.8));
  const rc = redCells(k, 'redCellsP', 12, path(cp), 0.36, 0.26);
  const bic = mol(k, 'bicarbonateP', 44, 'tetra', 0x9fd0e8, { exact: true });
  const hy = mol(k, 'protonE', 50, 'ion', COL.h, { exact: true });
  const ins = mol(k, 'insulinP', 22, 'dimer', 0x4fd0c0, { exact: true });
  const glu = mol(k, 'glucagonP', 18, 'tetra', 0xd87af0, { exact: true });
  const fatD = k.swarm('fatP', 14, FAT, { geo: dot(k.q), exact: true });
  const road = ac.map((c) => path([[c[0] + 0.4, c[1] * 0.98, 0.7], [c[0] + 2.6, c[1] * 0.7, 0.7], [-6, 0.8, 0.6], [-2, 0.4, 0.6], [3, -0.4, 0.6], [6.6, -2.2, 0.7], [8.4, -4.4, 0.8]]));
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as PancreasState | null;
    rc(f.t * 0.05, () => COL.rbc);
    const fl = s?.flow ?? 0;
    const z = s?.zym ?? 0.4;
    for (let i = 0; i < 110; i++) { if (i < 72) { const c = ac[i % 3]; const a = i * 2.4; const r = 0.45 + 0.65 * ((i * 0.618) % 1); if ((i * 0.37) % 1 < 1 - 0.55 * z) zy.set(i, c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r, 0.75, 1); else zy.hide(i); } else { const u = mod1(fl * 0.16 + i * 0.618); if ((i - 72) / 38 < z) { road[i % 3](u, v); zy.set(i, v.x, v.y + 0.25 * Math.sin(i * 3), v.z, 1); } else zy.hide(i); } }
    const b = s?.bic ?? 0.4;
    for (let i = 0; i < 44; i++) { const u = mod1(fl * 0.18 + i * 0.618); if (i / 44 < b) { road[i % 3](0.28 + 0.72 * u, v); bic.set(i, v.x, v.y - 0.28 * Math.sin(i * 2), v.z + 0.1, 0.19, u * 5, i, 0); } else bic.hide(i); }
    const nH = clamp01((8 - (s?.ph ?? 5)) / 5);
    for (let i = 0; i < 50; i++) { if (i / 50 >= nH) { hy.hide(i); continue; } const u = mod1(f.t * 0.06 + i * 0.618); const w = wander(i, f.t, 0.3); hy.set(i, 8.5 + 1.6 * (((i * 0.7549) % 1) * 2 - 1) + w[0], 7.6 - u * 15.4, 0.6 + w[1], 0.19); }
    const nF = Number(s?.p.chymeFat ?? 0.5);
    for (let i = 0; i < 14; i++) { if (i / 14 >= nF) { fatD.hide(i); continue; } const u = mod1(f.t * 0.045 + i * 0.618); const small = clamp01((u - 0.55) * 3) * z; fatD.set(i, 8.5 + 1.4 * (((i * 0.37) % 1) * 2 - 1), 7.6 - u * 15, 0.9, 0.42 * (1 - 0.6 * small)); }
    const out = (sw: typeof ins, n: number, rate: number, r0: number, off: number) => { for (let i = 0; i < n; i++) { const u = mod1(f.t * 0.14 + i * 0.618 + off); if (i / n >= rate) { sw.hide(i); continue; } const a = i * 2.4; const p = u < 0.5 ? lin([I[0] + Math.cos(a) * r0, I[1] + Math.sin(a) * r0 * 0.7, 0.9], [I[0] + Math.cos(a) * 1, -9.3, 0.8], ease(u * 2)) : lin([I[0] + Math.cos(a) * 1, -9.3, 0.8], [3.2, -9.7, 0.8], u * 2 - 1); sw.set(i, p[0], p[1], p[2], 0.22, u * 4, i, 0); } };
    out(ins, 22, s?.ins ?? 0.4, 1.2, 0); out(glu, 18, s?.glu ?? 0.4, 2.4, 0.3);
  };
};

export const SCENES: Record<string, SceneBuilder> = { giTract, enzymeLab, enterocyte, villus, liverLobule, pancreasAcinus };
export const MODELS: Record<string, readonly ModelPack[]> = { giTract: ['viscera', 'organs'] };
