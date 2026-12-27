/** Sistema nervioso: neurona, membrana del axón, sinapsis, unión neuromuscular, reflejo, sistema autónomo, encéfalo y médula. */
import type { ModelPack } from '../../models';
import * as THREE from 'three';
import { HH, PROBE, type AutoState, type AxonState, type ReflexState, type SynapseState } from '../../../../simulation/atlas-models/neuro';
import { ORGANS } from '../../../../atlas/anatomy';
import type { SceneBuilder } from '..';
import { bilayer, chamber, clamp01, COL, decor, ease, lin, mitochondrion, mix, mod1, mol, path, rodBetween, rodGeometry, wander } from '../bio';
import type { Volume } from '../../../../simulation/atlas-world/geometry';
import { RELIEF } from '../bodyModel';
import { both, dot, cap, ell, sphere, type Kit, type V3 } from '../kit';
import { organ, realNode } from '../organs';
import { fieldOf, lip } from '../sdf';

const TAU = Math.PI * 2;
const NERVE = 0xf2c84b;
/** Color del potencial de membrana: azul en reposo, amarillo al despolarizarse. */
const voltage = (v: number) => mix(0x4f7fd0, 0xfff07a, (v + 70) / 90);

const neuron: SceneBuilder = (k) => {
  k.view([0.1, 0.25, 1], 1.04);
  const B: V3 = [-8.6, 0, 0];
  k.part('soma', { anchor: [-8.6, 1.4, 0.8] });
  const arms: Volume[] = [];
  const rnd = decor(7);
  const den: Array<{ pts: V3[]; r: (t: number) => number }> = [];
  const tips: V3[] = [];
  for (let i = 0; i < 7; i++) {
    const a = 0.9 + (i / 6) * 4.5;
    const d: V3 = [Math.cos(a), Math.sin(a), (rnd() - 0.5) * 0.9];
    arms.push(cap(B, [B[0] + d[0] * 2.4, B[1] + d[1] * 2.4, d[2] * 1.4], 1.2, 0.36));
    const p1: V3 = [B[0] + d[0] * 2.2, B[1] + d[1] * 2.2, d[2] * 1.3];
    const p2: V3 = [B[0] + d[0] * 3.9 + (rnd() - 0.5), B[1] + d[1] * 3.9 + (rnd() - 0.5), d[2] * 2.2];
    den.push({ pts: [p1, lin(p1, p2, 0.5), p2], r: (t) => 0.33 - 0.12 * t });
    for (const s of [-1, 0.1, 1.1]) { const b = a + s * 0.5; const e: V3 = [p2[0] + Math.cos(b) * 1.9, p2[1] + Math.sin(b) * 1.9, p2[2] + (rnd() - 0.5) * 1.4]; den.push({ pts: [p2, lin(p2, e, 0.5), e], r: (t) => 0.19 - 0.11 * t }); tips.push(e); }
  }
  k.blob('soma', { add: [ell(B, [1.9, 1.75, 1.6]), ...arms, cap(B, [-5.8, 0, 0], 1.2, 0.42)], blend: 0.7 }, 0xe8b04a, { cell: 0.17, ghost: true, op: 0.95 });
  k.ball('neuronNucleus', B, 0.82, COL.nucleus);
  k.ball('neuronNucleus', [B[0] + 0.2, 0.15, 0.62], 0.28, COL.nucleolus, { hit: false });
  k.tubes('dendrites', den, 0xe8b04a, { radial: 7 });
  const spines = k.swarm('dendrites', 90, 0xf6d38a, { r: 0.085 });
  for (let i = 0; i < spines.n; i++) { const d = den[i % den.length]; const p = lin(d.pts[0], d.pts[2], (i * 0.618) % 1); spines.set(i, p[0], p[1] + (i % 2 ? 0.2 : -0.2), p[2] + 0.1, 1); }
  k.blob('axonHillock', { add: [cap([-6.4, 0, 0], [-5, 0, 0], 0.62, 0.34)] }, 0xffcf5f, { cell: 0.09 });
  k.tube('axonN', [[-5.2, 0, 0], [-2, 0.12, 0], [2, -0.1, 0], [6.6, 0, 0]], 0.26, 0xf4c65a);
  const X0 = -4.5;
  const step = 1.02;
  // 11 nodos de Ranvier entre los internodos: los mismos que resuelve el modelo.
  const at = (i: number): V3 => [X0 + i * step, 0.05 * Math.sin(i), 0];
  for (let i = 0; i < 11; i++) { const a = at(i); const b = at(i + 1); k.tube('myelinSheath', [[a[0] + 0.15, a[1], 0], [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0], [b[0] - 0.15, b[1], 0]], (t) => 0.62 - 0.12 * Math.pow(Math.abs(t * 2 - 1), 4), 0xf3e7d2, { seg: 8 }); }
  k.fuse('myelinSheath', 'axonTerminals');
  const sn = k.swarm('schwannNuclei', 11, COL.nucleus, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 11; i++) { const a = at(i + 0.5); sn.set(i, a[0], a[1] + 0.58, 0.18, [0.26, 0.14, 0.2]); }
  k.part('schwannNuclei').hit.push(...[2, 6].map((i) => ell([at(i + 0.5)[0], 0.65, 0.2], 0.24)));
  const E = at(11);
  const ends: V3[] = [[8.9, 2.4, 0.4], [9.6, 0.9, -0.4], [9.6, -0.8, 0.5], [8.8, -2.4, -0.2]];
  k.tubes('axonTerminals', ends.map((e) => ({ pts: [E, [E[0] + 0.7, e[1] * 0.35, e[2] * 0.4], [E[0] + 1.3, e[1] * 0.8, e[2]], e] as V3[], r: 0.13 })), 0xf4c65a);
  for (const e of ends) k.ball('axonTerminals', e, [0.42, 0.36, 0.36], 0xffb347);
  const nodes = k.swarm('nodeRanvier', 14, 0x4f7fd0, { geo: dot(k.q), exact: true, glow: 0.35 });
  k.part('nodeRanvier').hit.push(...[1, 4, 7].map((i) => ell(at(i), 0.34)));
  const ion = mol(k, 'sodiumIon', 44, 'ion', COL.na, { exact: true });
  const nt = k.swarm('transmitterN', 24, 0x7ee0c8, { r: 0.1 });
  const roads = tips.slice(0, 8).map((e) => path([e, lin(e, B, 0.5), B]));
  const epsp = k.swarm('inputSignal', 8, 0xfff07a, { r: 0.17, exact: true, glow: 0.8 });
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as AxonState | null;
    for (let i = 0; i < 14; i++) {
      const V = s?.V[i] ?? -65;
      const p: V3 = i === 0 ? [-6.6, 0, 0] : i === 1 ? [-5.3, 0, 0] : i === 13 ? [E[0] + 0.2, 0, 0] : at(i - 2);
      const e = clamp01((V + 60) / 90);
      nodes.set(i, p[0], p[1], p[2], [i < 2 ? 0.2 : 0.17 + 0.1 * e, (i < 2 ? 0.55 : 0.36) + 0.3 * e, (i < 2 ? 0.55 : 0.36) + 0.3 * e]);
      nodes.color(i, voltage(V));
      // Entrada de Na+ solo en los nodos que se despolarizan.
      const inn = s ? clamp01(s.m[i] ** 3 * s.h[i] * 3) : 0;
      for (let j = 0; j < 3; j++) { const u = mod1((s?.bt ?? 0) * 0.7 + j / 3); const n = i * 3 + j; if (i > 1 && i < 13 && inn > 0.06) ion.set(n, p[0] + (j - 1) * 0.12, p[1] + 1.5 - 1.2 * u, 0.5, 0.11 + 0.05 * inn); else ion.hide(n); }
    }
    const since = s ? s.bt - s.stimAt : -1;
    roads.forEach((r, i) => { const u = (since + 2.2) / 2.2; if (s && u > 0 && u < 1) { r(u, v); epsp.set(i, v.x, v.y, v.z + 0.25, 1); } else epsp.hide(i); });
    const rel = s ? clamp01((s.bt - s.peak[12]) / 5) : 1;
    for (let i = 0; i < nt.n; i++) { const e = ends[i % 4]; if (s && s.peak[12] > 0 && rel < 1) nt.set(i, e[0] + 0.45 + rel * 1.1, e[1] + (Math.floor(i / 4) - 2.5) * 0.14, e[2] + 0.2 * Math.sin(i), 1 - rel * 0.7); else nt.hide(i); }
  };
};

// ── Proteínas de membrana ────────────────────────────────────────────────────────────────────────────────────────────
/** Canal: cuatro dominios alrededor de un poro que se separan al abrirse. */
export function channel(k: Kit, id: string, at: V3, color: number, o: { ball?: boolean; r?: number; h?: number } = {}): (open: number, inact?: number) => void {
  const r = o.r ?? 0.52;
  const h = o.h ?? 1.35;
  const g = [0, 1, 2, 3].map((i) => {
    const q = new THREE.Group();
    k.part(id).group.add(q);
    k.blob(id, { add: [cap([0, -h, 0], [0, h, 0], r * 0.95, r * 1.05), ell([0.1, h * 0.95, 0.1], r * 1.02)], blend: 0.2 }, i % 2 ? color : mix(color, 0xffffff, 0.2), { cell: r / 5, name: `d${i % 2}`, into: q });
    return q;
  });
  k.part(id).hit.push(cap([at[0], at[1] - h, at[2]], [at[0], at[1] + h, at[2]], r * 2.1));
  const b = o.ball ? k.ball(id, [at[0], at[1] - h - 0.9, at[2]], r * 0.62, 0xe25555, { hit: false }) : null;
  return (open, inact = 0) => {
    g.forEach((q, i) => { const a = (i / 4) * TAU + 0.785; const d = r * (1.02 + 0.55 * open); q.position.set(at[0] + Math.cos(a) * d, at[1], at[2] + Math.sin(a) * d); });
    b?.position.set(at[0] + (1 - inact) * r * 2.3, at[1] - h - 0.75 + inact * 0.72, at[2] + 0.25 * (1 - inact));
  };
}
/** Bomba de Na+/K+: alterna entre abrirse hacia dentro (E1) y hacia fuera (E2). */
export function pump(k: Kit, id: string, at: V3, color: number, s = 1): (toOut: number, squeeze?: number) => void {
  const g = [-1, 1].map((d) => {
    const q = new THREE.Group();
    q.position.set(at[0] + d * 0.62 * s, at[1], at[2]);
    k.part(id).group.add(q);
    k.blob(id, { add: [cap([0, -1.25 * s, 0], [0, 1.25 * s, 0], 0.62 * s, 0.62 * s), ell([d * 0.25 * s, -1.75 * s, 0], [0.85 * s, 0.7 * s, 0.8 * s])], blend: 0.35 * s }, d > 0 ? color : mix(color, 0xffffff, 0.18), { cell: 0.11 * s, name: `p${d}`, into: q });
    return { q, d };
  });
  k.part(id).hit.push(cap([at[0], at[1] - 1.8 * s, at[2]], [at[0], at[1] + 1.3 * s, at[2]], 1.2 * s));
  return (toOut) => { for (const { q, d } of g) q.rotation.z = d * (0.16 - 0.34 * toOut); };
}

const axonMembrane: SceneBuilder = (k) => {
  k.view([0.05, 0.2, 1], 1.03);
  const X = { leak: -8.4, na1: -5.2, na2: -1.7, k1: 2, k2: 5.2, pump: 9 };
  bilayer(k, 'membraneA', { w: 24, d: 5.4, gap: 0.5, at: [0, 0, -2.4], h: 0.95, holes: Object.values(X).map((x) => [x, 2.4, 1.35]) as Array<[number, number, number]> });
  const na = [channel(k, 'naChannel', [X.na1, 0, 0], 0xf0a83c, { ball: true }), channel(k, 'naChannel', [X.na2, 0, 0], 0xf0a83c, { ball: true })];
  const kk = [channel(k, 'kChannel', [X.k1, 0, 0], 0x9a78e8), channel(k, 'kChannel', [X.k2, 0, 0], 0x9a78e8)];
  const leak = channel(k, 'leakChannel', [X.leak, 0, 0], 0x7d9bb5, { r: 0.42 });
  leak(0.35);
  const pm = pump(k, 'nakPump', [X.pump, 0, 0], 0x4fb37e);
  k.part('outsideA', { fixed: true, hit: [ell([-10.6, 4.4, 0], 0.4)] });
  k.part('insideA', { fixed: true, hit: [ell([-10.6, -4.4, 0], 0.4)] });
  const Na = mol(k, 'sodiumIon', 90, 'ion', COL.na);
  const K = mol(k, 'potassiumIon', 90, 'oct', COL.k);
  const atp = mol(k, 'atpMol', 2, 'atp', COL.atp, { exact: true });
  const rnd = decor(5);
  const spot = Array.from({ length: 90 }, (): V3 => [-11.5 + rnd() * 23, rnd(), -2.4 + rnd() * 3.6]);
  return (f) => {
    const s = f.s as AxonState | null;
    const m = s?.m[PROBE] ?? 0.05;
    const h = s?.h[PROBE] ?? 0.6;
    const n = s?.n[PROBE] ?? 0.32;
    const V = s?.V[PROBE] ?? -65;
    const om = ease((m - 0.15) / 0.55);
    const on = ease((n - 0.34) / 0.38);
    for (const c of na) c(om, 1 - ease((h - 0.08) / 0.4));
    for (const c of kk) c(on);
    const iNa = (HH.gNa * m ** 3 * h * (HH.ENa - V)) / 900;
    const iK = (HH.gK * n ** 4 * (V - HH.EK)) / 900;
    const put = (sw: typeof Na, out: number, lanes: number[], cur: number, dir: number, leakIn: number) => {
      const N = sw.n;
      const through = 12;
      for (let i = 0; i < N; i++) {
        if (i < through) {
          const u = mod1(f.t * 0.8 + i / through);
          const x = lanes[i % lanes.length];
          if (cur > 0.03 && i / through < Math.min(1, cur * 1.4)) { sw.set(i, x + 0.08 * Math.sin(i * 3), dir * (3.2 - 6.4 * u), 0.15, 0.22, u * 4, i, 0); continue; }
          if (i === 0 && leakIn > 0) { const w = mod1(f.t * 0.12); sw.set(0, X.leak, dir * (3 - 6 * w), 0.1, 0.17); continue; }
          sw.hide(i);
          continue;
        }
        const q = spot[i];
        const w = wander(i, f.t, 0.3);
        // Distribución: Na+ sobre todo fuera, K+ sobre todo dentro. Un potencial de acción cambia muy poco estas cantidades.
        const top = (i * 0.618) % 1 < out;
        sw.set(i, q[0] + w[0], top ? 2 + q[1] * 3 + w[1] : -2 - q[1] * 3 + w[1], q[2] + w[2] * 0.5, 0.17, w[0], w[1], 0);
      }
    };
    put(Na, 0.9, [X.na1, X.na2], iNa, 1, 0);
    put(K, 0.08, [X.k1, X.k2], iK, -1, 1);
    // Bomba: mantiene los gradientes todo el tiempo, sin relación directa con cada repolarización.
    const c = mod1(f.t * 0.16);
    pm(ease((c - 0.35) / 0.12) - ease((c - 0.88) / 0.1));
    for (let j = 0; j < 3; j++) { const y = c < 0.35 ? -3.4 + ease(c / 0.3) * 3.4 : c < 0.6 ? ease((c - 0.45) / 0.15) * 3 : NaN; if (Number.isNaN(y)) Na.set(12 + j, spot[j][0], 4, 0, 0.17); else Na.set(12 + j, X.pump - 0.3 + j * 0.3, y, 0.7, 0.2); }
    for (let j = 0; j < 2; j++) { const y = c > 0.6 ? (c < 0.86 ? 3.2 - ease((c - 0.6) / 0.22) * 3.2 : -ease((c - 0.9) / 0.1) * 3) : NaN; if (Number.isNaN(y)) K.set(12 + j, spot[j][0], -4, 0, 0.17); else K.set(12 + j, X.pump - 0.2 + j * 0.4, y, 0.7, 0.21); }
    if (c < 0.5) atp.set(0, X.pump + 1.7 - ease(c / 0.3) * 0.5, -2.6, 0.6, 0.3); else atp.hide(0);
    atp.hide(1);
  };
};

/** Terminal, hendidura y membrana postsináptica; sirve para la sinapsis química y para la unión neuromuscular. */
const junction = (nmj: boolean): SceneBuilder => (k) => {
  k.view([0.06, 0.16, 1], 1.04);
  const T = nmj ? 'motorTerminal' : 'presynaptic';
  k.part(T, { anchor: [-3.6, 4.2, 0.4] });
  chamber(k, T, [ell([0, 3.3, 0], [5.2, 2.7, 3]), cap([0, 5, 0], [0, 9.4, 0], 1.25, 1)], 0.42, 0xf0bf5a, { z: 0.3, blend: 1.1, cell: 0.17 });
  mitochondrion(k, 'mitoTerminal', [-2.5, 4.4, 0.2], 0.62, { rot: 0.5 });
  k.tubes('microtubulesS', [-0.35, 0, 0.35].map((x) => ({ pts: [[x, 9, 0], [x * 1.5, 6.4, 0], [x * 5, 4.8, -0.2]] as V3[], r: 0.07 })), 0xd8c9ff);
  if (nmj) k.blob('sarcolemmaN', { add: [ell([0, -4.6, -0.6], [9.5, 5, 3.6])], shape: (d, x, y, z) => Math.max(d, Math.abs(x) < 4.6 ? Math.min(0.2, y + 0.45 + 0.95 * Math.pow(Math.abs(Math.sin(x * 1.65)), 6)) : y + 0.3 - Math.max(0, Math.abs(x) - 4.6) * 0.5, z - 0.35, -6.4 - y) }, 0xd2675c, { cell: 0.17, cap: 0xe79a88, stripes: 3 });
  else chamber(k, 'postsynaptic', [ell([0, -2.8, 0], [5.6, 2.6, 3]), cap([0, -4, 0], [0, -8, 0], 1.3, 1.1)], 0.42, 0xe58f6e, { z: 0.3, blend: 1.1, cell: 0.17 });
  k.part('synCleft', { fixed: true, hit: [cap([-3.4, 0.15, 0.3], [3.4, 0.15, 0.3], 0.18)], anchor: [3.6, 0.15, 0.3] });
  const surf = (x: number) => (nmj ? -0.45 : -2.8 + 2.6 * Math.sqrt(Math.max(0, 1 - (x / 5.6) ** 2)));
  const rx = nmj ? [-3.8, -1.9, 0, 1.9, 3.8] : [-2.8, -1.4, 0, 1.4, 2.8];
  const R = nmj ? 'achReceptor' : 'postReceptor';
  const rec = rx.map((x) => {
    const y = surf(x) - 0.1;
    const g = [-1, 1].map((d) => { const q = new THREE.Group(); q.position.set(x + d * 0.2, y, 0.42); k.part(R).group.add(q); k.blob(R, { add: [cap([0, -0.5, 0], [0, 0.42, 0], 0.17, 0.24)] }, 0x5aa9e6, { cell: 0.05, into: q, name: 'r' }); return { q, d, x }; });
    k.part(R).hit.push(ell([x, y, 0.42], [0.45, 0.6, 0.3]));
    return g;
  });
  const cax = [-2.1, 0.7, 2.3];
  const ca = cax.map((x) => channel(k, 'caChannel', [x, 3.3 - 2.58 * Math.sqrt(1 - (x / 5.2) ** 2), 0.35], 0x3fbfae, { r: 0.15, h: 0.34 }));
  if (nmj) { const e = k.swarm('acetylcholinesterase', 9, 0xf26d9a, { geo: dot(k.q), exact: true }); for (let i = 0; i < 9; i++) e.set(i, -3.9 + i * 0.97, 0.16, 0.5, [0.17, 0.13, 0.13]); k.part('acetylcholinesterase').hit.push(ell([0.95, 0.16, 0.5], 0.22), ell([-0.95, 0.16, 0.5], 0.22)); } else {
    k.tubes('reuptake', [-3.5, 3.5].map((x) => { const y = 3.3 - 2.6 * Math.sqrt(1 - (x / 5.2) ** 2); return { pts: [[x, y - 0.4, 0.4], [x, y + 0.42, 0.4]] as V3[], r: 0.26 }; }), 0xb77ad9);
  }
  const ves = k.swarm('synVesicles', 12, 0xf7dca0, { geo: dot(k.q), exact: true, op: 0.62 });
  const inner = k.swarm('synVesicles', 60, 0x7ee0c8, { r: 0.075, exact: true });
  k.part('synVesicles').hit.push(ell([1.2, 3, 0.4], [1.4, 0.8, 0.5]));
  const nt = k.swarm('neurotransmitter', 84, 0x7ee0c8, { r: 0.095, glow: 0.25 });
  const cai = mol(k, 'calciumIon', 26, 'cube', COL.ca, { exact: true });
  const post = mol(k, 'sodiumIon', 24, 'ion', COL.na, { exact: true });
  const wave = k.swarm('impulse', 5, 0xfff07a, { geo: dot(k.q), exact: true, glow: 0.8 });
  const home = Array.from({ length: 12 }, (_, i): V3 => [-2.6 + (i % 6) * 1.04 + (i > 5 ? 0.5 : 0), i > 5 ? 3.6 : 2.55, 0.25 + 0.25 * Math.sin(i * 2)]);
  const mem = (x: number) => 3.42 - 2.58 * Math.sqrt(Math.max(0, 1 - (x / 5.2) ** 2));
  return (f) => {
    const s = f.s as SynapseState | null;
    const x = s ? mod1(s.cyc) : 0;
    for (let i = 0; i < 5; i++) { const y = 9.4 - (x / 0.15) * 7 - i * 0.3; if (s && x < 0.17 && y > 1.2) wave.set(i, 0, y, 0, [1.05 + (y < 5 ? 1.6 : 0), 0.1, 0.9]); else wave.hide(i); }
    const c = s?.ca ?? 0;
    ca.forEach((h) => h(c > 0.3 || (x > 0.14 && x < 0.3 && s) ? 0.8 : 0));
    for (let i = 0; i < cai.n; i++) { const u = mod1(f.t * 0.6 + i / cai.n); const X = cax[i % 3]; if (i < c * 26) cai.set(i, X + Math.sin(i) * 0.35 * u, mem(X) - 0.6 + u * 1.7, 0.45, 0.11, u * 3, i, 0); else if (i > 17) cai.set(i, -4 + (i - 17) * 1, 0.3 + 0.1 * Math.sin(i + f.t), 0.8, 0.09); else cai.hide(i); }
    for (let i = 0; i < 12; i++) {
      const v = s?.ves[i] ?? 0;
      const h = home[i];
      const go = ease(v / 0.45);
      const y = h[1] + (mem(h[0]) + 0.36 - h[1]) * go;
      const fuse = clamp01((v - 0.45) / 0.3);
      if (v > 0.8) { const b = (v - 0.8) / 0.2; ves.set(i, h[0], mem(h[0]) + 0.4 + (h[1] - mem(h[0]) - 0.4) * b, h[2], 0.2 + 0.16 * b); } else ves.set(i, h[0], y - fuse * 0.3, h[2], [0.36 * (1 + fuse * 0.5), 0.36 * (1 - fuse * 0.75), 0.36]);
      for (let j = 0; j < 5; j++) { const a = j * 1.26; if (v < 0.5 || v > 0.9) inner.set(i * 5 + j, h[0] + Math.cos(a) * 0.17, y + Math.sin(a) * 0.17, h[2] + 0.2, 1); else inner.hide(i * 5 + j); }
    }
    const n = Math.round(clamp01((s?.cleft ?? 0) / 1.6) * nt.n);
    for (let i = 0; i < nt.n; i++) { if (i >= n) { nt.hide(i); continue; } const w = wander(i, f.t * 2, 0.2); const px = -3.6 + 7.2 * ((i * 0.618) % 1); const top = mem(px); const bot = surf(px) + 0.3; nt.set(i, px + w[0], bot + (top - bot) * ((i * 0.37) % 1) * 0.9 + w[1] * 0.2, 0.35 + w[2] * 0.6, 1); }
    const open = s?.open ?? 0;
    for (const g of rec) for (const { q, d, x: X } of g) { q.position.x = X + d * (0.2 + 0.17 * open); q.rotation.z = -d * 0.12 * (1 - open); }
    const inh = s?.p.synType === 'inh';
    for (let i = 0; i < post.n; i++) { const u = mod1(f.t * 0.7 + i / post.n); const X = rx[i % 5]; if (i / post.n < open) { post.set(i, X, surf(X) + 0.5 - 2.4 * u, 0.5, 0.13); post.color(i, inh ? COL.cl : COL.na); } else post.hide(i); }
  };
};

const reflexArc: SceneBuilder = (k) => {
  k.view([0.02, 0.12, 1], 1.02);
  const K: V3 = [3, -1.4, 0];
  // Pierna sentada: fémur horizontal, tibia colgando desde la rodilla.
  k.blob('femurR', { add: [cap([-7.6, -0.5, 0], [2.2, -0.9, 0], 0.55, 0.5), ell([2.7, -1, 0], [0.95, 0.85, 0.8]), ell([-7.8, -0.4, 0], 0.8)], blend: 0.4 }, 0xf1e6c8, { cell: 0.17 });
  const shin = new THREE.Group();
  shin.position.set(...K);
  k.part('tibiaR', { hit: [cap([3.2, -2.6, 0], [3.2, -9, 0], 0.55, 0.4)] }).group.add(shin);
  k.blob('tibiaR', { add: [ell([0.05, -0.95, 0], [0.9, 0.55, 0.8]), cap([0.2, -1.2, 0], [0.2, -7.8, 0], 0.5, 0.36), ell([0.2, -8.2, 0], [0.55, 0.42, 0.5]), cap([0.3, -8.9, 0], [2.6, -9.5, 0], 0.5, 0.32)], blend: 0.35 }, 0xf1e6c8, { cell: 0.17, into: shin });
  k.blob('patellaR', { add: [ell([4.15, -0.55, 0], [0.38, 0.6, 0.55])] }, 0xf7edd2, { cell: 0.1 });
  const quad = k.blob('quadMuscle', { add: [cap([-6.6, 0.8, 0.1], [2, 0.6, 0.1], 0.75, 0.5), ell([-2.4, 1, 0.1], [3.6, 1.2, 1.1])], blend: 0.6 }, 0xc7544a, { cell: 0.2, stripes: 5, stripeAxis: 1 });
  const ham = k.blob('hamstringR', { add: [cap([-6.8, -1.9, 0], [1.8, -2.3, 0], 0.6, 0.35), ell([-2.6, -2.2, 0], [3.2, 0.95, 0.9])], blend: 0.5 }, 0xa8453f, { cell: 0.2, stripes: 5, stripeAxis: 1 });
  const tendon = k.swarm('patellarTendon', 3, 0xf6ead6, { geo: rodGeometry(), exact: true });
  k.part('patellarTendon').hit.push(cap([4.2, -1, 0], [3.7, -2.6, 0], 0.3), cap([2.2, 0.6, 0], [4, 0, 0], 0.28));
  k.blob('muscleSpindle', { add: [ell([-2.2, 1.1, 1.05], [1, 0.32, 0.3])] }, 0xffe08a, { cell: 0.07 });
  k.tube('muscleSpindle', Array.from({ length: 30 }, (_, i): V3 => [-2.7 + i * 0.035, 1.1 + 0.34 * Math.sin(i * 1.3), 1.05 + 0.34 * Math.cos(i * 1.3)]), 0.05, 0x59b7ff, { hit: false });
  // Corte de médula con sus raíces.
  const C: V3 = [-4, 7, 0];
  k.blob('cordSection', { add: [ell(C, [3, 2.3, 0.9])], cut: [ell([C[0], C[1] + 2.4, 0], [0.18, 0.9, 1.2]), ell([C[0], C[1] - 2.4, 0], [0.22, 0.9, 1.2])] }, 0xf7efdc, { cell: 0.15 });
  const horns = fieldOf({ add: [...both([cap([0.95, 1.6, 0], [0.75, 0.1, 0], 0.22, 0.45), ell([1.05, -0.8, 0], [0.75, 0.75, 1])]), cap([-0.6, 0.1, 0], [0.6, 0.1, 0], 0.26)], blend: 0.35 });
  k.blob('grayMatterR', { add: [{ k: 'box', c: C, h: [2.2, 2.1, 1] }], shape: (_d, x, y, z) => Math.max(horns(x - C[0], y - C[1], 0), Math.abs(z) - 0.97) }, 0xc9a6b8, { cell: 0.1 });
  const aff: V3[] = [[-2.2, 1.2, 1.1], [-0.4, 2.6, 1.2], [1.6, 5.2, 1.1], [1.4, 8.6, 1], [-0.6, 9.4, 1], [-2.4, 8.4, 1.05], [-3.2, 7.6, 1.05], [-3.1, 6.7, 1.05]];
  const eff: V3[] = [[-3.05, 6.3, 1.05], [-2.2, 5.2, 1.05], [-0.8, 4.2, 1.1], [-0.9, 2.6, 1.1], [-1.4, 1.6, 1.15]];
  const inh: V3[] = [[-3.15, 6.9, 1.05], [-3.9, 6.8, 1.05], [-4.4, 6.4, 1.05]];
  const eff2: V3[] = [[-4.5, 6.2, 1.05], [-4.6, 4.4, 1.05], [-8.4, 3, 1.05], [-8.6, -1, 1.05], [-5, -2.2, 1.05]];
  k.tube('sensoryNeuron', aff, 0.13, 0x59b7ff);
  k.ball('sensoryNeuron', [1.05, 9, 1], [0.5, 0.42, 0.4], 0x59b7ff);
  k.tube('motorNeuron', eff, 0.14, 0xff8a5c);
  k.ball('motorNeuron', [-3.05, 6.25, 1.05], 0.36, 0xff8a5c);
  k.tube('interneuronR', inh, 0.09, 0xb58cff);
  k.ball('interneuronR', [-3.9, 6.8, 1.05], 0.22, 0xb58cff);
  k.tube('inhibitedMotor', eff2, 0.1, 0x8a94a8);
  k.ball('inhibitedMotor', [-4.5, 6.2, 1.05], 0.28, 0x8a94a8);
  const ham1 = new THREE.Group();
  k.part('reflexHammer', { hit: [cap([7.4, -1.8, 0], [8, 1.8, 0], 0.4)] }).group.add(ham1);
  k.tube('reflexHammer', [[0, 0, 0], [0, 4.6, 0]], 0.13, 0xb9c4d2, { into: ham1 });
  k.blob('reflexHammer', { add: [cap([-0.7, 0, 0], [0.7, 0, 0], 0.42, 0.62)] }, 0xd86a3c, { cell: 0.1, into: ham1 });
  const roads = [path(aff), path(eff), path(inh), path(eff2)];
  const sp = k.swarm('impulse', 16, 0xfff07a, { r: 0.2, exact: true, glow: 0.85 });
  const v = new THREE.Vector3();
  const A = new THREE.Vector3();
  const Bv = new THREE.Vector3();
  return (f) => {
    const s = f.s as ReflexState | null;
    const a = ((s?.knee ?? 0) * 3.2 * Math.PI) / 180;
    shin.rotation.z = a;
    const con = s && s.fired && s.u >= 3.9 ? Math.sin(Math.PI * clamp01((s.u - 3.9) / 1.3)) : 0;
    quad.scale.set(1 - 0.05 * con, 1 + 0.14 * con, 1 + 0.1 * con);
    ham.scale.set(1 + 0.02 * con, 1 - 0.06 * con, 1);
    const pt = k.parts.get('patellaR')!.group;
    pt.position.set(-0.25 * con, 0.25 * con, 0);
    const ins = A.set(0.62, -1.5, 0).applyAxisAngle(new THREE.Vector3(0, 0, 1), a).add(new THREE.Vector3(...K));
    rodBetween(tendon, 0, Bv.set(4.1 - 0.25 * con, -1.05 + 0.25 * con, 0), ins, 0.17);
    rodBetween(tendon, 1, A.set(1.9, 0.62, 0), Bv.set(4 - 0.25 * con, -0.05 + 0.25 * con, 0), 0.19);
    tendon.hide(2);
    const u = s?.u ?? 0;
    const swing = s ? (u < 0.5 ? ease(u / 0.5) : 1 - ease((u - 0.6) / 0.6)) : 0;
    ham1.position.set(7.4 - 2.6 * swing, -1.6, 0);
    ham1.rotation.z = -0.15 + 0.4 * swing;
    for (let i = 0; i < 16; i++) sp.hide(i);
    const run = (r: number, t: number, n: number) => { for (let j = 0; j < 4; j++) { const q = t - j * 0.035; if (q > 0 && q < 1) { roads[r](q, v); sp.set(n + j, v.x, v.y, v.z + 0.12, 1 - j * 0.18); } } };
    if (s) { run(0, u - 1, 0); if (s.fired) { run(2, (u - 2) * 1.2, 8); run(1, u - 3, 4); } }
  };
};
const autonomicMap: SceneBuilder = (k) => {
  k.view([0, 0.06, 1], 1.02);
  if (k.real) realNode(k, 'brainstemA', [{ id: 'brain' }, { id: 'cerebellum' }, { id: 'brainstem' }], [0, 9.2, 0], 5.8);
  else k.blob('brainstemA', { add: [ell([0, 9.6, 0], [2.3, 1.7, 2]), cap([0, 8.6, 0], [0, 6.4, 0], 0.95, 0.6)], blend: 0.5, relief: (x, y, z) => (y > 9 ? RELIEF.gyri(x * 2, y * 2, z * 2) * 0.35 : 0) }, 0xe8a7a0, { cell: 0.17 });
  k.tube('cordA', [[0, 6.6, 0], [0, 0, -0.2], [0, -7.6, 0]], (t) => 0.5 - 0.14 * t, 0xf6e6c8, { seg: 30 });
  const chain = k.swarm('sympatheticChain', 14, 0xff9b4a, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 7; i++) for (const s of [-1, 1]) chain.set(i * 2 + (s > 0 ? 1 : 0), s * 1.25, 3.6 - i * 1.35, 0.2, [0.28, 0.42, 0.28]);
  k.tubes('sympatheticChain', [-1, 1].map((s) => ({ pts: [[s * 1.25, 4.2, 0.2], [s * 1.25, 0, 0.2], [s * 1.25, -5, 0.2]] as V3[], r: 0.08 })), 0xff9b4a);
  // Órganos blanco, con simpático a la izquierda del cordón y parasimpático a la derecha en cada uno.
  const O: Record<string, V3> = { eyeA: [7.4, 8.6, 0], bronchiA: [8, 4.4, 0], heartA: [7.6, 0.2, 0], gutA: [7.8, -4.4, 0], sweatA: [-7.4, 4.2, 0], adrenalA: [-7.2, -0.6, 0], bladderA: [-7, -5.6, 0] };
  k.ball('eyeA', O.eyeA, 1.4, 0xf8f4ea);
  const iris = k.mesh('eyeA', sphere(k.q), 0x4a8ab0, { at: [7.4, 8.6, 1.02], scale: [0.86, 0.86, 0.5] });
  const pupil = k.mesh('eyeA', sphere(k.q), 0x0c1016, { at: [7.4, 8.6, 1.4], scale: [0.4, 0.4, 0.2] });
  const br = new THREE.Group();
  br.position.set(...O.bronchiA);
  k.part('bronchiA', { hit: [ell(O.bronchiA, [1.6, 1.6, 0.6])] }).group.add(br);
  const tree: V3[][] = [[[0, 1.8, 0], [0, 0.6, 0]], [[0, 0.6, 0], [-0.7, 0, 0], [-1.1, -0.9, 0]], [[0, 0.6, 0], [0.7, 0, 0], [1.1, -0.9, 0]], [[-0.7, 0, 0], [-1.6, -0.2, 0]], [[0.7, 0, 0], [1.6, -0.2, 0]]];
  const tubes = tree.map((pts, i) => { const g = new THREE.Group(); br.add(g); k.tube('bronchiA', pts, i ? 0.24 : 0.34, 0xc9dbe0, { into: g }); return g; });
  if (k.real) realNode(k, 'heartA', [{ id: 'heart' }], O.heartA, 3.6);
  else k.blob('heartA', { add: [cap([7.2, 0.8, 0], [8.2, -1.2, 0.2], 1.2, 0.5), ell([7.9, 0.9, -0.1], [0.95, 0.8, 0.8])], blend: 0.4 }, 0xc2413f, { cell: 0.12 });
  if (!k.real) k.tube('heartA', [[7.5, 1.5, 0], [7.5, 2.3, 0], [8.2, 2.5, -0.2], [8.6, 1.8, -0.5]], 0.28, 0xd8322f, { hit: false });
  const gutPath = Array.from({ length: 14 }, (_, i): V3 => [6.3 + (i % 2 ? 2.6 : 0) + 0.2 * Math.sin(i), -3.4 - Math.floor(i / 2) * 0.5, 0.1 * Math.cos(i)]);
  k.tube('gutA', gutPath, 0.24, 0xe5a48c, { seg: 90 });
  const wave = k.swarm('gutA', 6, 0xd07a62, { geo: dot(k.q), exact: true });
  k.blob('sweatA', { add: [ell([-7.4, 5.6, 0], [2, 0.45, 1])] }, 0xe6b394, { cell: 0.14 });
  k.tube('sweatA', Array.from({ length: 26 }, (_, i): V3 => (i < 6 ? [-7.4 + 0.12 * Math.sin(i * 2), 5.6 - i * 0.28, 0.9] : [-7.4 + 0.5 * Math.sin(i * 1.5), 4 - (i - 6) * 0.07, 0.9 + 0.35 * Math.cos(i * 1.5)])), 0.12, 0x6fb6d8);
  const drop = k.swarm('sweatA', 8, 0x9fdcff, { r: 0.17, exact: true });
  if (k.real) { realNode(k, 'adrenalA', [{ id: 'node.kidney', color: 0x9a4236 }], [-7.2, -1.2, -0.2], 3.1); realNode(k, 'adrenalA', [{ id: 'node.adrenal', color: 0xe0a24c }], [-7.1, 0.4, 0.1], 1.6); }
  else k.blob('adrenalA', { add: [ell([-7.2, -1.2, 0], [1, 1.4, 0.7])], cut: [ell([-6.2, -1.2, 0], 0.5)] }, 0xa04438, { cell: 0.13 });
  if (!k.real) k.blob('adrenalA', { add: [ell([-7.2, 0.4, 0.1], [0.95, 0.42, 0.5])] }, 0xf0b254, { cell: 0.09 });
  if (k.real) realNode(k, 'bladderA', [{ id: 'bladder' }], O.bladderA, 2.7);
  else k.ball('bladderA', O.bladderA, [1.25, 1.05, 1], 0xe0b56a);
  const sym = (e: V3, y: number): V3[] => [[Math.sign(e[0]) * 1.25, y, 0.2], [Math.sign(e[0]) * 3.2, (y + e[1]) / 2 - 0.3, 0.2], [e[0] - Math.sign(e[0]) * 1.5, e[1] - 0.35, 0.3]];
  const par = (e: V3, top: boolean): V3[] => (top ? [[Math.sign(e[0]) * 0.5, 7.4, 0.5], [Math.sign(e[0]) * 2.6, Math.max(6.6, (e[1] + 7) / 2), 0.7], [e[0] - Math.sign(e[0]) * 2.6, (e[1] + 4.6) / 2, 0.7], [e[0] - Math.sign(e[0]) * 1.3, e[1] + 0.4, 0.4]] : [[-0.4, -7, 0.3], [-3, -7, 0.4], [e[0] + 1.2, e[1] - 0.3, 0.3]]);
  const S = [sym(O.eyeA, 3.6), sym(O.bronchiA, 2.2), sym(O.heartA, 0.9), sym(O.gutA, -1.8), sym(O.sweatA, 0.9), sym(O.adrenalA, -1.8), sym(O.bladderA, -4.4)];
  const Pn = [par(O.eyeA, true), par(O.bronchiA, true), par(O.heartA, true), par(O.gutA, true)];
  k.tubes('sympatheticNerves', S.map((pts) => ({ pts, r: 0.075 })), 0xff9b4a);
  k.tubes('vagusNerve', Pn.slice(1).map((pts) => ({ pts, r: 0.1 })), 0x5ab4ff);
  k.tube('oculomotorA', Pn[0], 0.08, 0x5ab4ff);
  k.tube('pelvicNerveA', par(O.bladderA, false), 0.08, 0x5ab4ff);
  const roadsS = S.map((q) => path(q));
  const roadsP = [...Pn, par(O.bladderA, false)].map((q) => path(q));
  const ps = k.swarm('impulse', 28, 0xffc08a, { r: 0.17, exact: true, glow: 0.8 });
  const pp = k.swarm('impulse', 20, 0xa8dbff, { r: 0.17, exact: true, glow: 0.8 });
  const v = new THREE.Vector3();
  const gp = path(gutPath);
  return (f) => {
    const s = f.s as AutoState | null;
    const p = (s?.pupil ?? 4) / 8;
    pupil.scale.set(0.8 * p, 0.8 * p, 0.2);
    iris.scale.set(0.86, 0.86, 0.5);
    const b = s?.bronchi ?? 1;
    tubes.forEach((g) => g.scale.set(1, 1, b));
    br.scale.set(1, 1, b);
    k.parts.get('bronchiA')!.group.scale.setScalar(1);
    const h = 1 + 0.09 * Math.pow(Math.max(0, Math.sin(mod1(s?.ph ?? 0) * Math.PI)), 3);
    const hg = k.parts.get('heartA')!.group;
    hg.scale.setScalar(h);
    hg.position.set(O.heartA[0] * (1 - h), 0, 0);
    for (let i = 0; i < 6; i++) { gp(mod1(i / 6 + (s ? f.t * 0.05 * s.gut : 0)), v); wave.set(i, v.x, v.y, v.z + 0.05, 0.27 + 0.1 * Math.min(1.2, s?.gut ?? 1)); }
    for (let i = 0; i < 8; i++) { const u = mod1(f.t * 0.25 + i / 8); if (i / 8 < (s?.sweat ?? 0) * 1.1) drop.set(i, -7.4 + Math.sin(i * 2.2) * 1.3 * u, 6.05 + 0.4 * u, 0.4 + Math.cos(i) * 0.4, 0.5 + u); else drop.hide(i); }
    const S1 = s?.s ?? 0;
    const V1 = s?.v ?? 0;
    for (let i = 0; i < 28; i++) { const u = mod1((s?.pulse ?? 0) + i * 0.25); if (Math.floor(i / 7) / 4 < S1) { roadsS[i % 7](u, v); ps.set(i, v.x, v.y, v.z + 0.1, 1); } else ps.hide(i); }
    for (let i = 0; i < 20; i++) { const u = mod1((s?.pulse ?? 0) + i * 0.25); if (Math.floor(i / 5) / 4 < V1) { roadsP[i % 5](u, v); pp.set(i, v.x, v.y, v.z + 0.1, 1); } else pp.hide(i); }
  };
};

const brain: SceneBuilder = (k) => {
  k.view([0.95, 0.28, 0.6], 1.03);
  const g = ORGANS.find((x) => x.id === 'brain')!;
  const F = fieldOf({ add: g.add, blend: 0.7, relief: RELIEF.gyri });
  const lobes: Array<[string, number, (x: number, y: number, z: number) => number]> = [
    ['temporalLobe', 0x8fc98a, (_x, y, z) => Math.max(y - (162.6 + (z < 2 ? -z * 0.12 : 0)), -z - 3.6)],
    ['frontalLobe', 0xf08f8f, (_x, y, z) => Math.max(162.7 - y, 1.1 - z - (y - 165) * 0.12)],
    ['parietalLobe', 0xf2c25c, (_x, y, z) => Math.max(162.7 - y, z - 1 + (y - 165) * 0.12, -z - 4.4 + (y - 168) * 0.4)],
    ['occipitalLobe', 0x9f8be0, (_x, y, z) => Math.max(z + 3.7 - Math.max(0, y - 162.7) * 0.1, z + 4.5 - (y - 168) * 0.4)],
  ];
  if (k.real) for (const [id, color] of lobes) k.model(id, `brain.${id}`, color);
  else {
    const S = (v: V3, r: V3) => both([ell(v, r)]);
    for (const [id, color, m] of lobes) k.blob(id, { add: g.add, blend: 0.7, relief: RELIEF.gyri, shape: (_d, x, y, z) => Math.max(F(x, y, z), m(x, y, z) + 0.05) }, color, { cell: 0.22, name: id, hit: false });
    k.part('frontalLobe').hit.push(...S([3, 166, 5], [2.4, 3, 2.8]));
    k.part('parietalLobe').hit.push(...S([3, 167.4, -1.8], [2.4, 2.4, 2.4]));
    k.part('occipitalLobe').hit.push(...S([2.8, 164.4, -6], [2.2, 3, 1.8]));
    k.part('temporalLobe').hit.push(...S([4.2, 161, 1.4], [1.8, 1.4, 3.6]));
  }
  organ(k, 'cerebellum', 'cerebellumB');
  organ(k, 'brainstem', 'brainstemB');
  if (!k.model('corpusCallosum', 'brain.corpusCallosum', 0xf8f1e2)) k.blob('corpusCallosum', { add: [cap([0, 165.4, 4], [0, 166.4, 0.4], 0.5, 0.45), cap([0, 166.4, 0.4], [0, 164.8, -3.2], 0.45, 0.6)], blend: 0.3 }, 0xf8f1e2, { cell: 0.12 });
  if (!k.model('thalamus', 'brain.thalamus', 0xd98a5f)) k.blob('thalamus', { add: both([ell([0.9, 163.4, -0.2], [0.7, 0.8, 1.4])]) }, 0xd98a5f, { cell: 0.11 });
  organ(k, 'hypothalamus', 'hypothalamus');
  organ(k, 'pituitary', 'pituitary');
  return () => {};
};

const spinalCordView: SceneBuilder = (k) => {
  k.view([0.25, 0.6, 1]);
  const H = 2;
  k.blob('whiteMatter', { add: [ell([0, 0, 0], [4.4, 9, 3.3])], cut: [ell([0, 0, 3.4], [0.2, 9, 1.3]), ell([0, 0, -3.4], [0.14, 9, 1])], shape: (d, _x, y) => Math.max(d, Math.abs(y) - H) }, 0xf8f0de, { cell: 0.17 });
  const horns = fieldOf({ add: [...both([cap([1.15, 0, -2.2], [0.95, 0, 0], 0.3, 0.55), ell([1.4, 0, 1.15], 0.98)]), cap([-0.9, 0, 0.1], [0.9, 0, 0.1], 0.38)], blend: 0.4 });
  k.blob('grayMatter', { add: [{ k: 'box', c: [0, 0, 0], h: [2.6, H + 0.14, 2.7] }], shape: (_d, x, y, z) => Math.max(horns(x, 0, z), Math.abs(y) - H - 0.12) }, 0xc58fa8, { cell: 0.13 });
  k.tube('centralCanal', [[0, -2.3, 0.1], [0, 2.3, 0.1]], 0.16, 0x7fd0e8, { seg: 3 });
  for (const s of [-1, 1]) {
    k.tubes('dorsalRoot', [-1, 0, 1].map((y) => ({ pts: [[s * 1.3, y, -2.9], [s * 3, y * 0.6, -3.6], [s * 5.2, 0, -2.6]] as V3[], r: 0.2 })), 0x59b7ff);
    k.tubes('ventralRoot', [-1, 0, 1].map((y) => ({ pts: [[s * 1.6, y, 2.6], [s * 3.4, y * 0.6, 2.5], [s * 5.4, 0, 0.4], [s * 6.6, -0.1, -0.8]] as V3[], r: 0.2 })), 0xff8a5c);
    k.ball('dorsalGanglion', [s * 5.6, 0, -2.3], [1, 0.7, 0.7], 0x59b7ff);
    k.tube('spinalNerve', [[s * 6, 0, -1.8], [s * 7.4, -0.3, -0.8], [s * 9.4, -1, 0]], 0.5, NERVE);
  }
  k.blob('meninges', { add: [ell([0, 0, 0], [5.2, 9, 4.1])], shape: (d, _x, y) => lip(0.13, Math.abs(d) - 0.13, y + 0.6, -2 - y) }, 0xd9c3e8, { cell: 0.2, op: 0.6 });
  const ax = k.swarm('tracts', 90, 0xf2d27a, { geo: rodGeometry(), exact: true });
  for (let i = 0; i < 90; i++) { const a = i * 2.4; const r = 2.4 + ((i * 0.37) % 1) * 1.1; ax.set(i, Math.cos(a) * r * 1.2, 2.1, Math.sin(a) * r * 0.9, [0.09, 0.18, 0.09]); }
  k.part('tracts').hit.push(ell([3.3, 2.1, 0], 0.4), ell([-3.3, 2.1, 0], 0.4));
  return () => {};
};

export const SCENES: Record<string, SceneBuilder> = { neuron, axonMembrane, synapse: junction(false), nmj: junction(true), reflexArc, autonomicMap, brain, spinalCord: spinalCordView };
export const MODELS: Record<string, readonly ModelPack[]> = { brain: ['brain', 'organs'], autonomicMap: ['brain', 'vessels', 'viscera', 'organs'] };
