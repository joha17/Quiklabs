/** Metabolismo energético: célula, mitocondria, glucólisis, piruvato, Krebs, cadena respiratoria y ATP sintasa. */
import * as THREE from 'three';
import { ETC, type EtcState, type GlycoState, type KrebsState, type PyruvateState } from '../../../../simulation/atlas-models/cell';
import type { SceneBuilder } from '..';
import { bilayer, clamp01, COL, decor, ease, golgi, lin, mitochondrion, mod1, mol, reticulum, rodBetween, rodGeometry, wander } from '../bio';
import { both, cap, ell, type Kit, type Swarm, type V3 } from '../kit';

const TAU = Math.PI * 2;

// ── Célula ───────────────────────────────────────────────────────────────────────────────────────────────────────────
const cellView: SceneBuilder = (k) => {
  k.view([0.25, 0.35, 1]);
  k.part('plasmaMembrane', { fixed: true, anchor: [-4.6, 3.6, 0] });
  k.blob('plasmaMembrane', { add: [ell([0, 0, 0], [6.6, 5.2, 5])], relief: (x, y, z) => 0.12 * Math.sin(x * 1.7) * Math.sin(y * 1.9 + z) }, 0xf0b98a, { cell: 0.3, ghost: true, op: 0.7 });
  k.blob('nucleus', { add: [ell([-1.1, 0.5, 0], 2.05)], cut: [ell([-0.4, 1, 2.1], 1.5)], cutBlend: 0.1 }, COL.nucleus, { cell: 0.13, cap: 0xc9c2f2 });
  k.ball('nucleolus', [-0.9, 0.7, 0.35], 0.62, COL.nucleolus);
  const pores = k.swarm('nucleus', 26, 0x5a4bb0, { r: 0.13, exact: true, outline: false });
  for (let i = 0; i < 26; i++) { const y = 1 - (2 * (i + 0.5)) / 26; const a = i * 2.4; const r = Math.sqrt(1 - y * y); pores.set(i, -1.1 + Math.cos(a) * r * 2.05, 0.5 + y * 2.05, Math.sin(a) * r * 2.05, 1); }
  k.tube('chromatin', Array.from({ length: 26 }, (_, i): V3 => [-1.1 + Math.sin(i * 1.9) * 1.1, 0.5 + Math.cos(i * 1.3) * 1.05, 0.2 + Math.sin(i * 0.9) * 0.9]), 0.075, 0xf2a0c8, { seg: 160, radial: 6 });
  for (let i = 0; i < 4; i++) {
    const r = 2.45 + i * 0.36;
    k.tube('roughER', Array.from({ length: 9 }, (_, j): V3 => { const a = 2.2 + (j / 8) * 2; return [-1.1 + Math.cos(a) * r, 0.5 + Math.sin(a) * r * 0.95, Math.sin(j * 1.9 + i) * 0.35]; }), 0.13, COL.er, { seg: 40, hit: i === 1 });
  }
  const rib = k.swarm('ribosomes', 90, 0x3f5fae, { r: 0.085, exact: true, outline: false });
  const rnd = decor(4);
  for (let i = 0; i < 90; i++) {
    if (i < 60) { const q = i % 4; const r = 2.45 + q * 0.36 + 0.17; const a = 2.25 + rnd() * 1.9; rib.set(i, -1.1 + Math.cos(a) * r, 0.5 + Math.sin(a) * r * 0.95, 0.12 + rnd() * 0.2); } else rib.set(i, 1.6 + rnd() * 3.2, -1.5 + rnd() * 3.4, -1 + rnd() * 3);
  }
  k.tubes('smoothER', [0, 1, 2, 3].map((i) => ({ pts: Array.from({ length: 7 }, (_, j): V3 => [0.9 + Math.sin(j * 1.4 + i) * 0.7 + i * 0.35, -3.4 + j * 0.28 + Math.cos(i * 2 + j) * 0.25, 0.7 + Math.cos(j * 1.2 + i * 1.6) * 0.8]), r: 0.12 })), 0x79c7c0);
  golgi(k, 'golgi', [2.6, 1.5, 1.2], 1.35);
  const ves = k.swarm('vesicles', 9, 0xf7cf9a, { r: 0.2, exact: true });
  for (let i = 0; i < 9; i++) { const a = i * 0.9; ves.set(i, 2.6 + Math.cos(a) * 1.7, 2.1 + Math.sin(a) * 0.9 + 0.3, 1.2 + Math.sin(i * 2) * 0.5); }
  mitochondrion(k, 'mitochondria', [3.9, -1.2, 0.9], 0.68, { rot: 0.5 });
  mitochondrion(k, 'mitochondria', [-3.7, -2.6, 1.3], 0.6, { rot: -0.4 });
  mitochondrion(k, 'mitochondria', [0.4, 3.6, 1.1], 0.55, { rot: 0.2 });
  k.ball('lysosome', [4, 0.8, -0.8], 0.55, COL.lyso, { op: 0.75 });
  k.ball('lysosome', [-2.5, -3.2, -0.6], 0.42, COL.lyso, { op: 0.75 });
  k.ball('peroxisome', [2.4, -2.9, -0.8], 0.42, 0x6fa8dc, { op: 0.8 });
  for (const [a, r] of [[[1.6, -1.1, 1.8], [0, 0, 0.3]], [[2.1, -0.7, 1.8], [Math.PI / 2, 0, 0.3]]] as Array<[V3, V3]>) {
    const s = k.swarm('centrioles', 9, 0xf0e08a, { geo: rodGeometry(), exact: true, into: (() => { const g = new THREE.Group(); g.position.set(...a); g.rotation.set(...r); k.part('centrioles').group.add(g); return g; })() });
    for (let i = 0; i < 9; i++) s.set(i, Math.cos((i / 9) * TAU) * 0.2, 0, Math.sin((i / 9) * TAU) * 0.2, [0.055, 0.62, 0.055]);
  }
  k.part('centrioles').hit.push(ell([1.85, -0.9, 1.8], 0.5));
  k.tubes('cytoskeleton', Array.from({ length: 12 }, (_, i) => { const a = i * 0.52; return { pts: [[1.8, -0.9, 1.6], [1.8 + Math.cos(a) * 2, -0.9 + Math.sin(a) * 1.8, 0.4], [Math.cos(a) * 5.4 + 0.4, Math.sin(a) * 4.2, Math.sin(i * 3) * 1.6]] as V3[], r: 0.03 }; }), 0xd8c9ff, { hit: false, radial: 5, op: 0.8 });
  k.part('cytoskeleton').hit.push(cap([1.8, -0.9, 1.2], [4.6, -2.8, 0.4], 0.15), cap([1.8, -0.9, 1.2], [5, 1.5, 0.4], 0.15));
  return () => {};
};

// ── Mitocondria ──────────────────────────────────────────────────────────────────────────────────────────────────────
const mitochondrionView: SceneBuilder = (k) => {
  k.view([0.35, 0.45, 1]);
  const L = 6.2;
  k.part('outerMembrane', { fixed: true, anchor: [-5, 2.1, 0] });
  k.blob('outerMembrane', { add: [cap([-L + 2.6, 0, 0], [L - 2.6, 0, 0], 2.75)], shape: (d, _x, y, z) => Math.max(Math.abs(d + 0.1) - 0.1, z + y * 0.25 - 0.55) }, COL.mito, { cell: 0.16 });
  // Crestas: láminas internas que entran desde ambos lados, unidas a la membrana interna.
  k.blob('innerMembrane', {
    add: [cap([-L + 2.6, 0, 0], [L - 2.6, 0, 0], 2.35)],
    shape: (d, x, y, z) => {
      const shell = Math.abs(d + 0.08) - 0.09;
      const i = Math.round(x / 1.05);
      const fx = Math.abs(x - i * 1.05) - 0.17;
      const depth = i % 2 ? y + 1 : -y + 1;
      const fold = Math.max(fx, -depth, d + 0.05);
      const hollow = Math.max(fx + 0.12, -depth + 0.14);
      return Math.max(Math.min(shell, Math.max(fold, -hollow)), z + y * 0.25 - 0.5);
    },
  }, COL.mitoIn, { cell: 0.115, cap: 0xffd9b8 });
  k.part('intermembraneSpace', { fixed: true, hit: [cap([-3.6, 2.55, 0], [3.6, 2.55, 0], 0.14)], anchor: [2.6, 2.55, 0] });
  k.part('matrix', { fixed: true, hit: [ell([0.52, 0, -0.6], [0.3, 0.9, 0.6])], anchor: [0.52, 0.6, 0.2] });
  const m = mol(k, 'matrix', 46, 'ion', 0xffe9d2, { exact: false, outline: false });
  const rnd = decor(9);
  const spots = Array.from({ length: m.n }, (): V3 => [-4.6 + rnd() * 9.2, -1.6 + rnd() * 3.2, -1.4 + rnd() * 1.5]);
  k.tube('mtDNA', Array.from({ length: 12 }, (_, i): V3 => [2.1 + Math.cos((i / 12) * TAU) * 0.4, 0.2 + Math.sin((i / 12) * TAU) * 0.52, 0.35 + Math.sin(i * 1.6) * 0.1]), 0.05, 0xb48cf0, { closed: true, seg: 60 });
  const lolly = k.swarm('atpSynthaseM', 60, 0x6fd06a, { r: 0.1, exact: true, outline: false });
  let n = 0;
  for (let i = -4; i <= 4; i++) for (let j = 0; j < 4; j++) for (const s of [-1, 1]) if (n < 60) lolly.set(n++, i * 1.05 + s * 0.29, (i % 2 ? 1 : -1) * (-0.6 + j * 0.62) + (i % 2 ? 0.3 : -0.3), 0.36 - j * 0.02);
  k.part('atpSynthaseM', { hit: [ell([1.34, 0.4, 0.35], [0.14, 1, 0.14])] });
  return (f) => spots.forEach((p, i) => { const w = wander(i, f.t, 0.12); m.set(i, p[0] + w[0], p[1] + w[1], p[2] + w[2], 0.05); });
};

// ── Metabolitos: cadenas de carbonos con fosfatos ────────────────────────────────────────────────────────────────────
class Chains {
  private c: Swarm;
  private p: Swarm;
  private n = 0;
  private m = 0;
  constructor(k: Kit, part: string, carbons: number, phosphates: number) {
    this.c = k.swarm(part, carbons, 0x93a1b8, { r: 0.24, exact: true });
    this.p = mol(k, part, phosphates, 'tetra', COL.pi, { exact: true });
  }
  begin(): void { this.n = 0; this.m = 0; }
  /** Cadena de `carbons` carbonos en zigzag con `ph` fosfatos en los extremos. */
  add(x: number, y: number, z: number, carbons: number, ph: number, s = 1, turn = 0, tint = 0x93a1b8): void {
    const ring = carbons >= 5;
    for (let i = 0; i < carbons; i++) {
      const a = ring ? (i / carbons) * TAU + turn : 0;
      const px = ring ? Math.cos(a) * 0.46 : (i - (carbons - 1) / 2) * 0.36;
      const py = ring ? Math.sin(a) * 0.46 : (i % 2 ? 0.12 : -0.12);
      this.c.set(this.n, x + px * s, y + py * s, z, s);
      this.c.color(this.n++, tint);
    }
    const w = ring ? 0.86 : (carbons * 0.36) / 2 + 0.3;
    for (let j = 0; j < ph; j++) this.p.set(this.m++, x + (j % 2 ? 1 : -1) * w * s, y, z, 0.24 * s, turn);
  }
  end(): void { while (this.n < this.c.n) this.c.hide(this.n++); while (this.m < this.p.n) this.p.hide(this.m++); }
}

/** Enzima esquemática: globular con hendidura que se cierra al trabajar. */
function enzyme(k: Kit, part: string, c: V3, r: number, color: number, seed: number): void {
  const rnd = decor(seed);
  const add = [ell([0, -r * 0.35, 0], [r, r * 0.72, r * 0.75]), ell([-r * 0.62, r * 0.3, 0], [r * 0.52, r * 0.62, r * 0.6]), ell([r * 0.62, r * 0.3, 0], [r * 0.52, r * 0.62, r * 0.6]), ...[0, 1, 2].map(() => ell([(rnd() - 0.5) * r * 1.6, -r * 0.3 - rnd() * r * 0.5, (rnd() - 0.5) * r * 0.7], r * (0.3 + rnd() * 0.2)))];
  k.part(part, { at: c });
  k.blob(part, { add, blend: r * 0.35, cut: [ell([0, r * 0.66, r * 0.1], [r * 0.4, r * 0.56, r * 0.9])], cutBlend: r * 0.12 }, color, { cell: r / 9 });
}

export const GLYCO_ENZYMES = ['hexokinase', 'pgi', 'pfk1', 'aldolase', 'tpi', 'gapdh', 'pgk', 'pgm', 'enolase', 'pyruvateKinase'];
const GLY_CP: Array<[number, number]> = [[6, 0], [6, 1], [6, 1], [6, 2], [3, 1], [3, 1], [3, 2], [3, 1], [3, 1], [3, 1], [3, 0]];
const glycolysis: SceneBuilder = (k) => {
  k.view([0, 0.35, 1]);
  const tone = [0x5aa9e6, 0x67c587, 0xf26d6d, 0xf0b254, 0xa98be8, 0xe57a9a, 0x4fc3c7, 0x8fbf5a, 0xd99a5b, 0xf26d6d];
  const st: V3[] = GLYCO_ENZYMES.map((_, i) => (i < 5 ? [-7.2 + i * 3.6, 2.6, 0] : [7.2 - (i - 5) * 3.6, -2.6, 0]));
  GLYCO_ENZYMES.forEach((id, i) => enzyme(k, id, st[i], 1.05, tone[i], i + 3));
  k.tubes('pathway', [{ pts: st.slice(0, 5).map((p): V3 => [p[0], p[1] + 0.95, -0.9]), r: 0.05 }, { pts: [[7.2, 3.55, -0.9], [9.2, 2.4, -0.9], [9.2, -0.5, -0.9], [7.2, -1.65, -0.9]], r: 0.05 }, { pts: st.slice(5).map((p): V3 => [p[0], p[1] + 0.95, -0.9]), r: 0.05 }], 0x54657e, { hit: false, outline: false });
  k.part('pathway', { fixed: true });
  const ch = new Chains(k, 'metabolite', 30, 8);
  const atp = mol(k, 'atpMol', 6, 'atp', COL.atp, { exact: true });
  const adp = mol(k, 'adpMol', 6, 'adp', COL.adp, { exact: true });
  const nadh = mol(k, 'nadhMol', 3, 'star', COL.nadh, { exact: true });
  const spot = (i: number): V3 => (i < 10 ? [st[i][0], st[i][1] + 0.95, 0.35] : [-10.4, -1.6, 0.35]);
  return (f) => {
    const s = f.s as GlycoState | null;
    const kk = s?.k ?? 0;
    const x = s?.x ?? 0.2;
    const n = s ? s.mols : 1;
    ch.begin();
    const a = spot(kk);
    const b = kk === 4 ? null : spot(kk + 1);
    const mv = ease((x - 0.72) / 0.28);
    const p: V3 = kk === 4 ? [a[0] + (mv < 0.5 ? 2 * mv * 2 : (1 - mv) * 4), a[1] + (st[5][1] - st[4][1]) * mv, 0.35] : lin(a, b!, mv);
    const done = x > 0.5;
    const [c, ph] = GLY_CP[done ? kk + 1 : kk];
    if (n) {
      if (c === 6) ch.add(p[0], p[1], p[2], 6, ph, 1, 0.5);
      else for (const d of [-1, 1]) ch.add(p[0], p[1] + d * 0.34, p[2] + 0.1, 3, ph, 0.95);
    }
    for (let i = 0; i < Math.min(2, s?.glc ?? 1); i++) ch.add(-10.6 - i * 1.4, 3.6, 0.35, 6, 0, 0.8);
    const py = Math.min(4, s?.pyr ?? 0);
    for (let i = 0; i < py; i++) ch.add(-10.4 - (i % 2) * 1.5, -1.8 - Math.floor(i / 2) * 0.9, 0.35, 3, 0, 0.8, 0, 0x7d5a9a);
    ch.end();
    // Cofactores: el ATP se gasta en 1 y 3, se obtiene en 7 y 10; el NADH, en 6.
    for (let i = 0; i < 6; i++) { atp.hide(i); adp.hide(i); }
    for (let i = 0; i < 3; i++) nadh.hide(i);
    const spend = kk === 0 || kk === 2;
    const gain = kk === 6 || kk === 9;
    if (s && n && (spend || gain)) for (let i = 0; i < (gain ? 2 : 1); i++) {
      const d = i ? 0.9 : -0.9;
      const near = ease(Math.min(x / 0.42, 1));
      const far = ease((x - 0.58) / 0.4);
      const y = a[1] + 0.3 + (1 - near) * 1.5 + far * 1.5;
      const fst = spend ? atp : adp;
      const snd = spend ? adp : atp;
      (x < 0.5 ? fst : snd).set(i, a[0] + d * (gain ? 1 : 0.9), y, 0.7, 0.3, 0, 0, 0.4 * d);
    }
    if (s && kk === 5) for (let i = 0; i < 2; i++) { const far = ease((x - 0.55) / 0.4); nadh.set(i, a[0] + (i ? 0.9 : -0.9), a[1] + 0.4 + far * 1.4 + (1 - ease(x / 0.4)) * 1.2, 0.7, 0.32); nadh.color(i, x < 0.5 ? COL.nad : COL.nadh); }
    GLYCO_ENZYMES.forEach((id, i) => { const w = s && i === kk && n ? Math.sin(Math.PI * clamp01((x - 0.15) / 0.6)) : 0; const g = k.parts.get(id)!.group; g.scale.set(1 - 0.1 * w, 1 + 0.06 * w, 1 - 0.04 * w); });
  };
};

const pyruvate: SceneBuilder = (k) => {
  k.view([0, 0.25, 1]);
  bilayer(k, 'mitoMembrane', { w: 5, d: 4, y: 0, at: [2.6, 0, 0], holes: [[0, 0, 0.9]] });
  k.part('mitoMembrane').group.rotation.z = Math.PI / 2;
  k.part('mitoMembrane').group.position.set(0, -2.6, 0);
  k.blob('pyruvateCarrier', { add: both([cap([0.6, 0, -1], [0.6, 0, 1], 0.42)]).map((v) => v), blend: 0.1 }, 0x5aa9e6, { cell: 0.12, rot: [0, Math.PI / 2, 0], hit: false });
  k.part('pyruvateCarrier', { hit: [ell([0, 0, 0], [1.1, 0.9, 1])] });
  k.part('pdhComplex', { at: [4.6, 0, 0] });
  const sub = k.swarm('pdhComplex', 24, 0xf0b254, { r: 0.52, exact: true });
  for (let i = 0; i < 24; i++) { const y = 1 - (2 * (i + 0.5)) / 24; const a = i * 2.4; const r = Math.sqrt(1 - y * y); sub.set(i, Math.cos(a) * r * 1.35, y * 1.35, Math.sin(a) * r * 1.35); sub.color(i, [0xf0b254, 0xe57a5a, 0xf7d58a][i % 3]); }
  k.part('pdhComplex').hit.push(ell([0, 0, 0], 1.8));
  enzyme(k, 'lactateDh', [-4.6, -2.4, 0], 1.2, 0x9a7be0, 11);
  const ch = new Chains(k, 'pyruvateP', 45, 4);
  const co2 = mol(k, 'co2Mol', 8, 'co2', COL.co2, { exact: true });
  const coa = mol(k, 'acetylCoAP', 8, 'pill', 0xffd166, { exact: true });
  const nadh = mol(k, 'nadhMol', 2, 'star', COL.nadh, { exact: true });
  return (f) => {
    const s = f.s as PyruvateState | null;
    const u = s?.u ?? 0;
    const aer = s?.aerobic ?? true;
    ch.begin();
    const start: V3 = [-6.4, 1.6, 0];
    let p: V3;
    let c = 3;
    if (aer) {
      if (u < 1) p = lin(start, [-1.8, 0, 0], ease(u));
      else if (u < 2) p = lin([-1.8, 0, 0], [2.4, 0, 0], ease(u - 1));
      else { p = lin([2.4, 0.2, 0], [4.6, 2.1, 0], ease((u - 2) * 1.4)); if (u > 2.8) c = 2; if (u > 3.2) p = lin([4.6, 2.1, 0], [7.4, 1.6, 0], ease((u - 3.2) / 0.8)); }
    } else p = u < 1 ? lin(start, [-4.6, -1.3, 0.4], ease(u)) : u < 3 ? [-4.6, -1.3, 0.4] : lin([-4.6, -1.3, 0.4], [-7.6, -3, 0], ease(u - 3));
    if (!s?.done) ch.add(p[0], p[1], p[2] + 0.3, c, 0, 1, 0, !aer && u > 2 ? 0xc05a5a : 0x93a1b8);
    const left = Math.max(0, (s?.pyr ?? 4) - 1);
    for (let i = 0; i < left; i++) ch.add(-7.2 - (i % 2) * 1.4, 3.4 - Math.floor(i / 2) * 0.8, 0, 3, 0, 0.75);
    for (let i = 0; i < Math.min(5, s?.lac ?? 0); i++) ch.add(-7.6 - (i % 2) * 1.4, -3.2 - Math.floor(i / 2) * 0.7, 0, 3, 0, 0.75, 0, 0xc05a5a);
    ch.end();
    for (let i = 0; i < 8; i++) {
      if (i < (s?.acoa ?? 0)) coa.set(i, 7.4 + (i % 2) * 1, 1.6 - Math.floor(i / 2) * 0.9, 0, 0.36, 0, 0, 1.57); else coa.hide(i);
      if (i < (s?.co2 ?? 0)) co2.set(i, 5 + (i % 4) * 0.8, 3.4 + Math.floor(i / 4) * 0.6, 0, 0.26); else co2.hide(i);
    }
    if (s && aer && u > 2.8) { co2.set(7, 4.6 + (u - 2.8) * 0.8, 2.4 + (u - 2.8) * 1.1, 0.2, 0.28); nadh.set(0, 6 + (u - 2.8), -1.2 - (u - 2.8), 0.3, 0.34); } else nadh.hide(0);
    if (s && !aer) { nadh.set(1, -3.6 + Math.max(0, u - 2) * 0.8, -1.4 + Math.abs(u - 2) * 0.6, 0.4, 0.34); nadh.color(1, u < 2 ? COL.nadh : COL.nad); } else nadh.hide(1);
    k.parts.get('pdhComplex')!.group.rotation.y = s && aer && u > 2 ? Math.sin((u - 2) * Math.PI) * 0.4 : 0;
  };
};

export const KREBS_ENZYMES = ['citrateSynthase', 'aconitase', 'idh', 'akgdh', 'scs', 'sdh', 'fumarase', 'mdh'];
const krebs: SceneBuilder = (k) => {
  k.view([0, 0.3, 1]);
  const R = 5;
  const pos = (i: number, r = R): V3 => { const a = Math.PI / 2 - (i / 8) * TAU; return [Math.cos(a) * r, Math.sin(a) * r, 0]; };
  const tone = [0x5aa9e6, 0x67c587, 0xf26d6d, 0xf0b254, 0xa98be8, 0x4fc3c7, 0x8fbf5a, 0xe57a9a];
  KREBS_ENZYMES.forEach((id, i) => { const p = pos(i); enzyme(k, id, [p[0], p[1] - 0.6, -0.2], 1, tone[i], i + 20); });
  k.tube('krebsRing', Array.from({ length: 24 }, (_, i): V3 => { const p = pos(i / 3); return [p[0], p[1], -1.1]; }), 0.06, 0x54657e, { closed: true, hit: false, outline: false });
  k.part('krebsRing', { fixed: true });
  const ch = new Chains(k, 'metabolite', 26, 2);
  const co2 = mol(k, 'co2Mol', 12, 'co2', COL.co2, { exact: true });
  const nadh = mol(k, 'nadhMol', 14, 'star', COL.nadh, { exact: true });
  const fad = mol(k, 'fadh2Mol', 6, 'disc', COL.fad, { exact: true });
  const gtp = mol(k, 'gtpMol', 6, 'atp', COL.atp, { exact: true });
  const C = [4, 6, 6, 5, 4, 4, 4, 4];
  return (f) => {
    const s = f.s as KrebsState | null;
    const kk = s?.k ?? 0;
    const x = s?.x ?? 0;
    const fr = kk + ease((x - 0.6) / 0.4);
    const p = pos(fr, R);
    ch.begin();
    const done = x > 0.5;
    const n = done ? C[(kk + 1) % 8] : C[kk];
    ch.add(p[0], p[1] + 0.35, 0.6, n, 0, 1, 0.4);
    const ac = s?.acoa ?? 2;
    for (let i = 0; i < Math.min(5, ac); i++) {
      const act = i === 0 && kk === 0;
      if (act && done) continue;
      const q: V3 = act ? lin([0, 8.4, 0.6], [0.3, 5.9, 0.6], ease(x / 0.5)) : [-1.2 - i * 1.2, 8.4, 0.6];
      ch.add(q[0], q[1], q[2], 2, 0, 1, 0, 0xc9972e);
    }
    ch.end();
    const fly = ease((x - 0.5) / 0.5);
    const place = (sw: Swarm, made: number, now: boolean, home: (i: number) => V3, sc: number) => {
      const st = pos(kk);
      for (let i = 0; i < sw.n; i++) {
        if (i < made) sw.set(i, ...home(i), sc);
        else if (i === made && now && done) { const q = lin([st[0], st[1], 0.8], home(i), fly); sw.set(i, q[0], q[1], q[2], sc); } else sw.hide(i);
      }
    };
    place(co2, s?.co2 ?? 0, kk === 2 || kk === 3, (i) => [8.2 + (i % 3) * 0.95, -2.4 - Math.floor(i / 3) * 0.7, 0], 0.28);
    place(nadh, s?.nadh ?? 0, kk === 2 || kk === 3 || kk === 7, (i) => [-1.5 + (i % 5) * 0.75, 0.9 - Math.floor(i / 5) * 0.75, 0], 0.27);
    place(fad, s?.fadh2 ?? 0, kk === 5, (i) => [-1.5 + i * 0.75, -1.4, 0], 0.27);
    place(gtp, s?.gtp ?? 0, kk === 4, (i) => [-1.5 + i * 0.75, -2.3, 0], 0.22);
    KREBS_ENZYMES.forEach((id, i) => { const w = s && i === kk ? Math.sin(Math.PI * clamp01(x / 0.7)) : 0; k.parts.get(id)!.group.scale.setScalar(1 + 0.08 * w); });
  };
};

// ── Cadena respiratoria ──────────────────────────────────────────────────────────────────────────────────────────────
/** Orientación común con la ATP sintasa: matriz arriba, espacio intermembrana abajo. */
const respChain: SceneBuilder = (k) => {
  k.view([0.08, 0.18, 1], 1.02);
  const X = { I: -9.6, II: -5.4, III: -0.8, IV: 4.2, S: 9.4 };
  bilayer(k, 'innerMitoMembrane', { w: 27, d: 5.2, gap: 0.52, h: 0.95, at: [0, 0, -2.4], holes: [[X.I, 2.4, 2], [X.II, 2.4, 1], [X.III, 2.4, 1.7], [X.IV, 2.4, 1.4], [X.S - 0.2, 2.4, 1.6], [12.5, 2.4, 0.6]] });
  k.part('matrixSide', { fixed: true, hit: [ell([-2.6, 5.4, -1.5], 0.4)], anchor: [-2.6, 5.4, -1.5] });
  k.part('imsSide', { fixed: true, hit: [ell([-2.6, -4.2, -1.5], 0.4)], anchor: [-2.6, -4.2, -1.5] });
  // Complejo I: brazo de membrana y brazo hacia la matriz (forma de L).
  k.blob('complexI', { add: [cap([X.I - 1.1, 0, 0], [X.I + 1.2, 0, 0], 1.15), cap([X.I - 1, 0.6, 0], [X.I - 1.5, 3.8, 0], 0.95, 0.75), ell([X.I - 0.6, 2.6, 0.2], 0.8)], blend: 0.6 }, 0x4c93d9, { cell: 0.17 });
  k.blob('complexII', { add: [ell([X.II, 0.2, 0], [0.75, 0.95, 0.75]), ell([X.II - 0.1, 1.9, 0], [1, 1.05, 0.9])], blend: 0.5 }, 0x8f7be0, { cell: 0.15 });
  k.blob('complexIII', { add: [...[-0.62, 0.62].flatMap((d) => [cap([X.III + d, -1.7, 0], [X.III + d, 1.6, 0], 0.72, 0.8), ell([X.III + d * 1.2, 2.3, 0], 0.72)])], blend: 0.35 }, 0x55b98a, { cell: 0.15 });
  k.blob('complexIV', { add: [cap([X.IV - 0.4, -1.1, 0], [X.IV - 0.3, 1.2, 0], 1), cap([X.IV + 0.6, -0.9, 0], [X.IV + 0.5, 1, 0], 0.8), ell([X.IV - 0.2, -1.7, 0], [0.9, 0.7, 0.7])], blend: 0.4 }, 0xe2874e, { cell: 0.15 });
  // ATP sintasa en miniatura: gira con el mismo ángulo que calcula el modelo.
  const rotor = new THREE.Group();
  rotor.position.set(X.S - 0.4, 0, 0);
  k.part('atpSynthaseM', { hit: [cap([X.S - 0.4, 0, 0], [X.S - 0.4, 3.6, 0], 1, 1.3)] }).group.add(rotor);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; k.tube('atpSynthaseM', [[Math.cos(a) * 0.62, -0.95, Math.sin(a) * 0.62], [Math.cos(a) * 0.62, 0.95, Math.sin(a) * 0.62]], 0.27, i ? 0xf3c65a : 0xff7a4d, { into: rotor, radial: 7, seg: 2 }); }
  k.tube('atpSynthaseM', [[0, 0.9, 0], [0.12, 2, 0], [0, 3.6, 0]], 0.26, 0xf07a5a, { into: rotor, radial: 7 });
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; k.ball('atpSynthaseM', [X.S - 0.4 + Math.cos(a) * 0.85, 3.3, Math.sin(a) * 0.85], [0.62, 0.95, 0.62], i % 2 ? 0x8fd07a : 0x4fa65a, { hit: false }); }
  k.blob('atpSynthaseM', { add: [cap([X.S + 0.75, -0.9, 0], [X.S + 0.75, 1, 0], 0.5), cap([X.S + 0.9, 1, 0], [X.S + 1, 4, 0], 0.16), cap([X.S + 1, 4.2, 0], [X.S - 0.3, 4.5, 0], 0.24)], blend: 0.2 }, 0x7d93b0, { cell: 0.11, hit: false });
  k.tubes('uncoupler', [[-0.3, 0], [0.3, 0], [0, 0.3], [0, -0.3]].map(([x, z]) => ({ pts: [[12.5 + x, -0.95, z], [12.5 + x, 0.95, z]] as V3[], r: 0.2 })), 0xb0657a);
  const q = mol(k, 'ubiquinone', 2, 'disc', 0xffe066, { exact: true });
  const cyt = k.swarm('cytochromeC', 1, 0xe05252, { r: 0.42, exact: true });
  const e = k.swarm('electron', 6, 0xfff27a, { r: 0.15, exact: true, glow: 0.7 });
  const h = k.swarm('protonIon', 130, COL.h, { r: 0.15, outline: false });
  const nadh = mol(k, 'nadhMol', 3, 'star', COL.nadh, { exact: true });
  const suc = mol(k, 'fadh2Mol', 2, 'disc', COL.fad, { exact: true });
  const o2 = mol(k, 'oxygenMol', 4, 'o2', COL.o2, { exact: true });
  const w = mol(k, 'waterMol', 3, 'water', COL.water, { exact: true });
  const atp = mol(k, 'atpMol', 3, 'atp', COL.atp, { exact: true });
  const adp = mol(k, 'adpMol', 3, 'adp', COL.adp, { exact: true });
  const nPump = 10;
  const nBack = 8;
  const free = h.n - nPump - nBack - 3;
  const rnd = decor(3);
  const bath = Array.from({ length: free }, (): V3 => [-13 + rnd() * 26, 0, -1.9 + rnd() * 3.8]);
  const depth = Array.from({ length: free }, () => rnd());
  return (f) => {
    const s = f.s as EtcState | null;
    const ph = s?.ph ?? 0;
    const x = mod1(ph);
    const dp = s?.dp ?? 130;
    const flow = s ? clamp01(s.jp / 5) : 0;
    const share1 = s && s.pairs1 + s.pairs2 > 0 ? num(s, 'nadhSupply') / Math.max(1e-6, num(s, 'nadhSupply') + num(s, 'fadh2Supply')) : 0.7;
    const viaI = (Math.floor(ph) * 0.618) % 1 < share1;
    // Un par de electrones: I (o II) → Q → III → citocromo c → IV → O2.
    const src: V3 = viaI ? [X.I - 1.4, 3.6, 0.6] : [X.II, 2, 0.8];
    const legs: V3[] = [src, viaI ? [X.I + 0.9, 0.1, 1.2] : [X.II, 0.1, 0.9], [X.III - 0.9, 0.1, 1.1], [X.III + 0.4, -1.9, 0.9], [X.IV - 0.4, -2.2, 0.9], [X.IV, 0.6, 1.1], [X.IV, 1.7, 1]];
    const T = x * 6;
    const seg = Math.min(5, Math.floor(T));
    const pe = lin(legs[seg], legs[seg + 1], ease(T - seg));
    for (let i = 0; i < 2; i++) if (s && flow > 0.02) e.set(i, pe[0] + (i ? 0.18 : -0.18), pe[1] + (i ? 0.1 : -0.1), pe[2] + 0.15, 1); else e.hide(i);
    for (let i = 2; i < 6; i++) e.hide(i);
    q.set(0, seg === 1 ? pe[0] : lin(legs[2], [viaI ? X.I + 1.4 : X.II + 1, 0.1, 1.1], ease((T - 2) / 2))[0], 0.1, 0.9, 0.4, 1.57);
    q.set(1, X.II + 1.6 + Math.sin(ph * 2) * 0.6, 0.25, -0.7, 0.36, 1.57);
    const cx = seg === 3 ? pe[0] : seg < 3 ? X.III + 0.6 : lin([X.IV - 0.4, 0, 0], [X.III + 0.6, 0, 0], ease((T - 4.4) / 1.4))[0];
    cyt.set(0, cx, -2.25, 0.4, 1);
    for (let i = 0; i < 3; i++) {
      const u = mod1(ph + i / 3);
      if (s && viaI && i === 0) nadh.set(0, X.I - 1.5 - (1 - ease(x * 5)) * 1.6 - ease((x - 0.35) * 3) * 1.2, 4.6 + ease((x - 0.35) * 3) * 1, 0.6, 0.38, 0, 0, ph); else nadh.set(i, X.I - 2.6 - i * 0.9, 5.2 + Math.sin(u * TAU) * 0.2, 0.2, 0.3);
      nadh.color(i, i === 0 && viaI && x > 0.2 ? COL.nad : COL.nadh);
      w.set(i, X.IV + 0.7 + mod1(ph * 0.5 + i / 3) * 1.6, 2 + mod1(ph * 0.5 + i / 3) * 2.6, 0.6, flow > 0.02 ? 0.3 : 0);
    }
    suc.set(0, X.II - 0.2, 3.3 + (viaI ? 0.3 : 0), 0.5, 0.34);
    suc.set(1, X.II + 0.8, 3.7, 0.3, 0.3);
    const ox = s ? num(s, 'oxygen') : 1;
    for (let i = 0; i < 4; i++) { const on = i < Math.round(ox * 4); const u = i === 0 ? ease(mod1(ph) * 1.2) : 0; if (on) o2.set(i, X.IV - 1.4 - (i % 2) * 1 + u * 1.2, 4 + Math.floor(i / 2) * 0.8 - u * 2, 0.5, 0.32); else o2.hide(i); }
    // H+: 4 por el complejo I, 4 por el III y 2 por el IV; el II no bombea.
    let n = 0;
    const lanes: Array<[number, number, boolean]> = [[X.I + 0.9, 4, viaI], [X.III, 4, true], [X.IV + 0.2, 2, true]];
    lanes.forEach(([lx, m, on], li) => { for (let i = 0; i < m; i++) { const u = mod1(ph - 0.16 * li + i * 0.05); if (s && on && flow > 0.02 && u > 0.1 && u < 0.9) h.set(n++, lx - 0.4 + i * 0.27, 2.2 - ease((u - 0.1) / 0.8) * 4.8, 1.25, 1.15); else h.hide(n++); } });
    const ang = s?.ang ?? 0;
    rotor.rotation.y = ang;
    for (let i = 0; i < nBack; i++) {
      const u = mod1((ang / TAU) + i / nBack);
      const a = u * TAU + 0.35;
      if (!s || s.jH < 0.02) { h.hide(n++); continue; }
      if (u < 0.12) h.set(n++, X.S + 0.35, -2.4 + (u / 0.12) * 2.4, 0.5, 1.1);
      else if (u > 0.88) h.set(n++, X.S + 0.35, ((u - 0.88) / 0.12) * 2.4, -0.3, 1.1);
      else h.set(n++, X.S - 0.4 + Math.cos(a) * 0.95, 0, Math.sin(a) * 0.95, 1.1);
    }
    for (let i = 0; i < 3; i++) { const u = mod1(f.t * 0.5 + i / 3); if (s && s.jl > 0.12) h.set(n++, 12.5, -2.2 + u * 4.4, 0.2, 1.1); else h.hide(n++); }
    // La densidad de H+ a cada lado representa el gradiente: más diferencia de potencial, más abajo.
    const low = 0.5 + 0.47 * clamp01(dp / 200);
    for (let i = 0; i < free; i++) {
      const [bx, , bz] = bath[i];
      const d = wander(i, f.t, 0.25);
      const below = (i * 0.618) % 1 < low;
      h.set(n++, bx + d[0], below ? -1.7 - depth[i] * 2.6 + d[1] : 1.8 + depth[i] * 3.8 + d[1], bz + d[2] * 0.6, 0.85);
    }
    for (let i = 0; i < 3; i++) {
      const u = mod1((ang / TAU) * ETC.atpPerTurn / 3 + i / 3);
      const a = (i / 3) * TAU + 0.4;
      const r = 1.4 + (u > 0.6 ? (u - 0.6) * 5 : (0.35 - Math.min(0.35, u)) * 5);
      const px: V3 = [X.S - 0.4 + Math.cos(a) * r, 3.3 + (u > 0.6 ? (u - 0.6) * 3 : 0), Math.abs(Math.sin(a)) * r];
      if (u > 0.5) { atp.set(i, ...px, 0.3); adp.hide(i); } else { adp.set(i, ...px, 0.3); atp.hide(i); }
    }
  };
};
const num = (s: { p: Record<string, unknown> }, id: string) => Number(s.p[id] ?? 0);

// ── ATP sintasa ──────────────────────────────────────────────────────────────────────────────────────────────────────
const atpSynthase: SceneBuilder = (k) => {
  k.view([0.35, 0.22, 1], 1.02, ['innerMitoMembrane']);
  bilayer(k, 'innerMitoMembrane', { w: 15, d: 7.5, gap: 0.5, h: 1.05, at: [0, 0, -3], holes: [[0, 3, 2.2], [2.9, 3, 1.35]] });
  const spin = new THREE.Group();
  k.part('cRing', { hit: [cap([0, -1.4, 0], [0, 1.4, 0], 1.95)] }).group.add(spin);
  for (let i = 0; i < ETC.ring; i++) {
    const a = (i / ETC.ring) * TAU;
    const c = Math.cos(a);
    const z = Math.sin(a);
    // Cada subunidad c es una horquilla de dos hélices; una lleva otro color para poder contar las vueltas.
    k.tube('cRing', [[c * 1.22, -1.35, z * 1.22], [c * 1.22, 1.35, z * 1.22]], 0.36, i ? 0xeab54a : 0xff6b4a, { into: spin, seg: 3, radial: 8, outline: false });
    k.tube('cRing', [[c * 1.72, -1.35, z * 1.72], [c * 1.72, 1.35, z * 1.72]], 0.38, i ? 0xf7cf72 : 0xff8a66, { into: spin, seg: 3, radial: 9 });
  }
  const shaft = new THREE.Group();
  k.part('gammaShaft', { hit: [cap([0, 1.5, 0], [0, 6.8, 0], 0.62, 0.5)] }).group.add(shaft);
  k.blob('gammaShaft', { add: [cap([0.18, 1.5, 0], [-0.12, 4, 0.1], 0.62, 0.5), cap([-0.12, 4, 0.1], [0.12, 7, 0], 0.5, 0.34), ell([0.95, 2, 0], [0.75, 0.5, 0.55])], blend: 0.35, relief: (x, y, z) => 0.07 * Math.sin(Math.atan2(z, x) * 2 + y * 3.4) }, 0xe8604c, { cell: 0.12, into: shaft });
  const head = (id: string, i: number, color: number) => {
    const g = new THREE.Group();
    k.part(id).group.add(g);
    k.blob(id, { add: [cap([0, -1.15, 0], [0, 1.05, 0], 1, 0.92), ell([-0.25, -1.4, 0], [0.75, 0.6, 0.8]), ell([0.15, 0.4, 0.3], [0.9, 0.9, 0.9])], blend: 0.45 }, color, { cell: 0.15, into: g, name: `h${i % 2}`, hit: false });
    const a = (i / 6) * TAU;
    k.part(id).hit.push(cap([Math.cos(a) * 1.72, 4.1, -Math.sin(a) * 1.72], [Math.cos(a) * 1.72, 6.4, -Math.sin(a) * 1.72], 0.95));
    return g;
  };
  const alphas = [1, 3, 5].map((i) => head('alphaSubunit', i, 0x3f8f6a));
  const betas = [0, 2, 4].map((i) => head('betaSubunit', i, 0x9ad87a));
  const place = (g: THREE.Group, i: number, out: number, tilt: number) => { const a = (i / 6) * TAU; g.position.set(Math.cos(a) * (1.72 + out), 5.2, -Math.sin(a) * (1.72 + out)); g.rotation.set(0, a, 0); g.rotateZ(-tilt); };
  alphas.forEach((g, i) => place(g, i * 2 + 1, 0, 0));
  k.blob('aSubunit', { add: [cap([2.75, -1.35, 0], [2.75, 1.3, 0], 0.85), cap([3.4, -1.2, 0.5], [3.4, 1.2, 0.5], 0.55), cap([3.4, -1.2, -0.5], [3.4, 1.2, -0.5], 0.55)], blend: 0.3, cut: [cap([2.2, -2.2, 0.62], [2.2, 0, 0.62], 0.24), cap([2.2, 0, -0.62], [2.2, 2.2, -0.62], 0.24)], cutBlend: 0.08 }, 0x6b8fc4, { cell: 0.12 });
  k.tubes('peripheralStalk', [0.22, -0.22].map((z) => ({ pts: [[3.5, -0.6, z], [3.6, 2, z], [3.5, 4.4, z * 1.2], [2.8, 6.6, z], [1.3, 7.5, z]] as V3[], r: 0.24 })), 0x8d79c9);
  k.blob('oscp', { add: [ell([0, 7.75, 0], [1.5, 0.45, 1.3]), ell([1.2, 7.6, 0], [0.7, 0.5, 0.6])], blend: 0.4 }, 0xb7a6ea, { cell: 0.14 });
  k.part('matrixSide', { fixed: true, hit: [ell([-5.6, 4.6, 0], 0.35)] });
  k.part('imsSide', { fixed: true, hit: [ell([-5.6, -3.4, 0], 0.35)] });
  const h = k.swarm('protonIon', 74, COL.h, { r: 0.2, outline: false, glow: 0.25 });
  const atp = mol(k, 'atpMol', 3, 'atp', COL.atp, { exact: true });
  const adp = mol(k, 'adpMol', 3, 'adp', COL.adp, { exact: true });
  const pi = mol(k, 'phosphateMol', 3, 'tetra', COL.pi, { exact: true });
  const rnd = decor(8);
  const free = Math.max(0, h.n - ETC.ring);
  const bath = Array.from({ length: free }, (): V3 => { const a = rnd() * TAU; const r = 2.2 + rnd() * 4.4; return [Math.cos(a) * r, rnd(), Math.sin(a) * r * 0.7]; });
  k.cut = null;
  return (f) => {
    const s = f.s as EtcState | null;
    const ang = s?.ang ?? 0;
    // Síntesis: visto desde la matriz, el rotor gira en sentido antihorario.
    spin.rotation.y = ang;
    shaft.rotation.y = ang;
    betas.forEach((g, i) => {
      // Cada β pasa por abierta → laxa → tensa → abierta, desfasada 120° de las otras dos.
      const u = mod1(ang / TAU - i / 3);
      const open = u < 0.18 ? 1 - ease(u / 0.18) : u > 0.82 ? ease((u - 0.82) / 0.18) : 0;
      const tight = Math.max(0, 1 - Math.abs(u - 0.6) / 0.2);
      place(g, i * 2, 0.34 * open - 0.1 * tight, 0.13 * open);
      const a = ((i * 2) / 6) * TAU;
      const at = (r: number, y: number, d = 0): V3 => [Math.cos(a + d) * r, y, -Math.sin(a + d) * r];
      const run = !!s;
      const near = 2.95;
      if (run && u < 0.6) {
        const r = near + (1 - ease(u / 0.26)) * 2.6;
        adp.set(i, ...at(r, 4.9 + (r - near) * 0.35), 0.36, 0, a, 0.3);
        pi.set(i, ...at(r + 0.1, 5.75 + (r - near) * 0.35, 0.12), 0.34);
        atp.hide(i);
      } else if (run) {
        const r = near + ease((u - 0.8) / 0.2) * 3;
        atp.set(i, ...at(r, 5.1 + (r - near) * 0.4), 0.38, 0, a, 0.3);
        adp.hide(i);
        pi.hide(i);
      } else { atp.hide(i); adp.set(i, ...at(near, 4.9), 0.36, 0, a, 0.3); pi.set(i, ...at(near + 0.1, 5.7, 0.12), 0.34); }
    });
    // H+: entra desde el espacio intermembrana por un semicanal, da casi una vuelta unido a c y sale a la matriz por el otro.
    for (let i = 0; i < ETC.ring; i++) {
      const u = mod1((ang + (i / ETC.ring) * TAU) / TAU);
      const a = 0.3 + u * (TAU - 0.6);
      if (!s) { if (i % 2) h.hide(i); else h.set(i, Math.cos(a) * 2.02, 0, -Math.sin(a) * 2.02, 1.1); continue; }
      if (u < 0.09) h.set(i, 2.2, -3 + (u / 0.09) * 3, 0.62, 1.1);
      else if (u > 0.91) h.set(i, 2.2, ((u - 0.91) / 0.09) * 3, -0.62, 1.1);
      else h.set(i, Math.cos(a) * 2.02, 0, -Math.sin(a) * 2.02, 1.1);
    }
    const low = 0.5 + 0.46 * clamp01((s?.dp ?? 130) / 200);
    for (let i = 0; i < free; i++) {
      const [x, y, z] = bath[i];
      const d = wander(i, f.t, 0.3);
      h.set(ETC.ring + i, x + d[0], (i * 0.618) % 1 < low ? -1.9 - y * 2.4 + d[1] : 1.9 + y * 3 + d[1], z + d[2], 0.9);
    }
  };
};

export const SCENES: Record<string, SceneBuilder> = { cell: cellView, mitochondrion: mitochondrionView, glycolysis, pyruvate, krebs, respChain, atpSynthase };
export { enzyme, reticulum, rodBetween };
