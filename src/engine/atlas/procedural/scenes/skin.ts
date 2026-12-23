/** Piel y tejidos: tejidos básicos, bloque de piel, epidermis, herida, folículo, uña, colágeno y queratina, difusión y ósmosis. */
import * as THREE from 'three';
import type { DiffusionState } from '../../../../simulation/atlas-models/cell';
import type { ThermoState } from '../../../../simulation/atlas-models/endocrine';
import type { EpidermisState, HairState, NailState, TourState, WoundState } from '../../../../simulation/atlas-models/tissue';
import type { SceneBuilder } from '..';
import { cell, clamp01, COL, decor, ease, golgi, mix, mod1, mol, openTube, path, redCells, reticulum, rodBetween, rodGeometry, sheet, tileGeometry, wander } from '../bio';
import { cachedGeometry, dot, cap, ell, sphere, type Kit, type V3 } from '../kit';
import { fieldOf } from '../sdf';
import { leukocyte, plateletGeometry } from './heart';

const TAU = Math.PI * 2;
type F3 = (x: number, z: number) => number;
/** Bloque de tejido con techo y suelo ondulados y cara frontal plana. */
export function slab(k: Kit, id: string, x: [number, number], z: [number, number], bottom: F3, top: F3, color: number, o: { cell?: number; cap?: number; minus?: Parameters<typeof fieldOf>[0]['add']; name?: string; hit?: V3; op?: number; relief?: (x: number, y: number, z: number) => number } = {}): THREE.Mesh {
  let lo = Infinity;
  let hi = -Infinity;
  for (let i = 0; i <= 12; i++) for (let j = 0; j <= 4; j++) { const X = x[0] + ((x[1] - x[0]) * i) / 12; const Z = z[0] + ((z[1] - z[0]) * j) / 4; lo = Math.min(lo, bottom(X, Z)); hi = Math.max(hi, top(X, Z)); }
  const pad = (hi - lo) * 0.12 + 0.25;
  const c: V3 = [(x[0] + x[1]) / 2, (lo + hi) / 2, (z[0] + z[1]) / 2];
  const h: V3 = [(x[1] - x[0]) / 2, (hi - lo) / 2 + pad, (z[1] - z[0]) / 2];
  const m = o.minus?.length ? fieldOf({ add: o.minus, blend: 0.05 }) : null;
  const g = k.blob(id, { add: [{ k: 'box', c, h }], relief: o.relief, shape: (d, X, y, Z) => { const v = Math.max(d, (y - top(X, Z)) * 0.8, (bottom(X, Z) - y) * 0.8); return m ? Math.max(v, -m(X, y, Z)) : v; } }, color, { cell: o.cell ?? 0.24, cap: o.cap, name: o.name, hit: false, op: o.op });
  k.part(id).hit.push(o.hit ? ell(o.hit, 0.7) : { k: 'box', c, h: [h[0], (hi - lo) / 2, h[2]] });
  return g;
}

const tissues: SceneBuilder = (k) => {
  k.view([0.08, 0.34, 1], 1.03);
  // Cuatro muestras: epitelio, conectivo, músculo (esquelético, cardíaco y liso) y nervioso.
  const E: V3 = [-9.4, 4.3, 0];
  slab(k, 'epitheliumT', [E[0] - 3.8, E[0] + 3.8], [-1.6, 1.4], () => E[1] - 2.6, () => E[1] - 2, 0xf2c4b0, { cell: 0.24 });
  sheet(k, 'epitheliumT', 8, 3, [0.46, 1.1, 0.48], 0xf09a86, (i, j) => [E[0] - 3.3 + i * 0.94, E[1] - 0.9, -1 + j * 0.98]);
  const vil = k.swarm('epitheliumT', 8 * 3 * 9, 0xffd0c2, { geo: rodGeometry(), exact: true, outline: false });
  for (let i = 0; i < 8; i++) for (let j = 0; j < 3; j++) for (let q = 0; q < 9; q++) vil.set((i * 3 + j) * 9 + q, E[0] - 3.3 + i * 0.94 + ((q % 3) - 1) * 0.24, E[1] + 0.36, -1 + j * 0.98 + (Math.floor(q / 3) - 1) * 0.24, [0.07, 0.42, 0.07]);
  const C: V3 = [0, 4.3, 0];
  const rnd = decor(9);
  const fib: Array<{ pts: V3[]; r: number }> = [];
  for (let i = 0; i < 16; i++) { const y = C[1] - 2.4 + rnd() * 3.4; const z = -1.4 + rnd() * 2.4; const s = (rnd() - 0.5) * 2.4; fib.push({ pts: [[C[0] - 3.7, y, z], [C[0] - 1.2, y + s * 0.5 + 0.3, z], [C[0] + 1.2, y + s * 0.6 - 0.3, z], [C[0] + 3.7, y + s, z]], r: 0.13 }); }
  k.tubes('connectiveT', fib, 0xf4e6cf);
  k.tubes('connectiveT', Array.from({ length: 6 }, (_, i) => ({ pts: [[C[0] - 3.6, C[1] - 2 + i * 0.6, 0.6], [C[0] - 1, C[1] - 1 + i * 0.4, 1], [C[0] + 1, C[1] - 1.8 + i * 0.6, 0.8], [C[0] + 3.6, C[1] - 1.4 + i * 0.5, 0.5]] as V3[], r: 0.05 })), 0xd98a3a);
  for (const [x, y] of [[-2, 0.2], [1.5, -1.3], [2.3, 0.6]]) { k.blob('connectiveT', { add: [ell([x, C[1] + y, 0.9], [0.62, 0.3, 0.25]), cap([x - 0.4, C[1] + y, 0.9], [x - 1.4, C[1] + y + 0.25, 0.9], 0.18, 0.04), cap([x + 0.4, C[1] + y, 0.9], [x + 1.4, C[1] + y - 0.25, 0.9], 0.18, 0.04)], blend: 0.2 }, 0x8fd0b0, { cell: 0.09, name: `f${x}` }); k.ball('connectiveT', [x, C[1] + y, 1.1], [0.28, 0.17, 0.14], COL.nucleus, { hit: false, outline: false }); }
  k.ball('connectiveT', [0.2, C[1] + 0.7, 0.9], 0.55, 0xffe08a);
  // Músculos.
  const M = -4.2;
  for (let i = 0; i < 5; i++) { const y = M + 1.7 - i * 0.85; const z = i % 2 ? 0.35 : -0.35; k.blob('skeletalT', { add: [cap([-13, y, z], [-6.6, y, z], 0.48)], shape: (d, x) => Math.max(d, Math.abs(x + 9.8) - 3) }, 0xd2675c, { cell: 0.15, stripes: 7, name: `sk${i}` }); }
  const nk = k.swarm('skeletalT', 12, COL.nucleus, { geo: dot(k.q), exact: true, outline: false });
  for (let i = 0; i < 12; i++) { const r = i % 5; nk.set(i, -12.2 + i * 0.44, M + 1.7 - r * 0.85 + 0.4, (r % 2 ? 0.35 : -0.35) + 0.24, [0.28, 0.1, 0.12]); }
  for (let i = 0; i < 4; i++) { const y = M + 1.8 - i * 1.3; for (let j = 0; j < 2; j++) k.blob('cardiacT', { add: [cap([-3 + j * 3, y, 0], [-0.4 + j * 3, y, 0], 0.42), ...(i < 3 ? [cap([-2.6 + j * 3, y, 0], [-1.2 + j * 3, y - 1.3, 0], 0.26)] : [])], blend: 0.3 }, 0xc2413f, { cell: 0.13, stripes: 7, name: `ca${i}${j}` }); k.ball('cardiacT', [-1.7, y, 0.42], [0.3, 0.18, 0.12], COL.nucleus, { hit: false, outline: false }); k.box('cardiacT', [-0.2, y, 0], [0.05, 0.46, 0.44], 0x5a1f2b, { hit: false }); }
  for (let i = 0; i < 7; i++) { const x = 6.6 + (i % 2) * 2.4 + Math.floor(i / 2) * 0.3; const y = M + 1.7 - i * 0.56; k.blob('smoothT', { add: [ell([x, y, 0], [2.1, 0.36, 0.36])] }, 0xe58a80, { cell: 0.13, name: `sm${i}` }); k.ball('smoothT', [x, y, 0.3], [0.36, 0.14, 0.1], COL.nucleus, { hit: false, outline: false }); }
  // Nervioso.
  const N: V3 = [9.4, 4.4, 0];
  const den: Array<{ pts: V3[]; r: (t: number) => number }> = [];
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + 0.3; den.push({ pts: [N, [N[0] + Math.cos(a) * 1.4, N[1] + Math.sin(a) * 1.1, 0.2], [N[0] + Math.cos(a + 0.2) * 2.5, N[1] + Math.sin(a + 0.2) * 2, -0.2]], r: (t) => 0.3 - 0.22 * t }); }
  k.ball('nervousT', N, [0.95, 0.85, 0.7], 0xf2b84b);
  k.ball('nervousT', [N[0], N[1], 0.6], 0.34, COL.nucleus, { hit: false });
  k.tubes('nervousT', den, 0xf2b84b);
  k.tube('nervousT', [[N[0], N[1], 0], [N[0] + 2, N[1] - 1.8, 0.3], [N[0] + 4, N[1] - 2.2, 0]], 0.16, 0xf2b84b);
  for (const [x, y] of [[-2.4, 1.4], [2.6, 1.7], [-1.6, -1.9]]) { k.ball('nervousT', [N[0] + x, N[1] + y, -0.4], 0.34, 0x8fb8e8); k.tubes('nervousT', Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU; return { pts: [[N[0] + x, N[1] + y, -0.4], [N[0] + x + Math.cos(a) * 0.95, N[1] + y + Math.sin(a) * 0.85, -0.4]] as V3[], r: 0.07 }; }), 0x8fb8e8, { hit: false }); }
  k.fuse('nervousT', 'connectiveT');
  return () => {};
};

const PAP: F3 = (x, z) => 2.9 + 0.36 * Math.sin(x * 1.9) * Math.cos(z * 1.4);
const TOPS: F3 = (x) => 4.7 + 0.1 * Math.sin(x * 2.7);
const skinBlock: SceneBuilder = (k) => {
  k.view([0.42, 0.42, 1], 1.02);
  const X: [number, number] = [-7.4, 7.4];
  const Z: [number, number] = [-3.6, 2.4];
  // Hueco para ver el folículo y la glándula en el corte.
  const minus = [cap([-2.6, -4.4, 2.4], [-1.9, 5.2, 2.4], 1, 0.36), ell([3.2, -1.8, 2.4], [1.5, 1.4, 1.2])];
  slab(k, 'epidermis', X, Z, (x, z) => PAP(x, z), TOPS, 0xe6a583, { cell: 0.22, cap: 0xf4bf9f, minus: [minus[0]], hit: [-6, 4.4, 2] });
  slab(k, 'papillaryDermis', X, Z, () => 1.9, (x, z) => PAP(x, z) - 0.04, 0xf7b9a4, { cell: 0.25, minus, hit: [-6, 2.3, 2.2] });
  slab(k, 'reticularDermis', X, Z, () => -3.2, () => 1.86, 0xf3cdbb, { cell: 0.3, minus, hit: [-6, -0.8, 2.2] });
  slab(k, 'hypodermis', X, Z, () => -7, () => -3.24, 0xf7dc92, { cell: 0.27, minus, hit: [-6, -5, 2.2], relief: (x, y, z) => 0.2 * (Math.abs(Math.sin(x * 1.5) * Math.sin(y * 1.6 + 0.4)) - 0.4) * (z > 1.6 ? 1 : 0.6) });
  const fl = k.swarm('reticularDermis', 40, 0xfff1e4, { geo: rodGeometry(), exact: true, outline: false });
  const rnd = decor(3);
  for (let i = 0; i < 40; i++) { const x = -7 + rnd() * 14; const y = -2.9 + rnd() * 4.4; if (Math.abs(x + 2.3) < 1.5 || Math.hypot(x - 3.2, y + 1.8) < 1.9) continue; fl.set(i, x, y, 2.42, [0.045, 0.9 + rnd() * 0.7, 0.045], 0, 0, rnd() * 3); }
  // Folículo piloso, glándula sebácea y músculo erector.
  const hair = new THREE.Group();
  hair.position.set(-2.55, -3.6, 2.2);
  k.part('hairShaft', { hit: [cap([-2.5, -3.4, 2.2], [-1.4, 9, 2.2], 0.22)] }).group.add(hair);
  k.tube('hairShaft', [[0, 0, 0], [0.35, 4, 0], [0.8, 8.8, 0], [1.7, 12.4, 0]], (t) => 0.2 - 0.08 * t, 0x5a3a2a, { into: hair, seg: 30 });
  k.blob('hairFollicleS', { add: [ell([-2.65, -3.9, 1.9], [0.72, 0.9, 0.66]), cap([-2.6, -3.4, 1.8], [-1.95, 4.3, 1.8], 0.5, 0.42)], cut: [cap([-2.6, -4, 2.45], [-1.9, 5, 2.45], 0.42, 0.36)], blend: 0.3 }, 0xd98872, { cell: 0.14 });
  k.ball('dermalPapilla', [-2.65, -4.2, 2.3], [0.26, 0.34, 0.24], 0xd2413f);
  k.blob('sebaceousGland', { add: [ell([-1.1, 1.2, 2.1], [0.75, 0.5, 0.5]), ell([-0.8, 0.55, 2.1], [0.6, 0.5, 0.5]), ell([-1.3, 1.8, 2.1], [0.45, 0.42, 0.4])], blend: 0.25 }, 0xffe27a, { cell: 0.11 });
  const arr = k.swarm('arrector', 1, 0xc7544a, { geo: rodGeometry(), exact: true });
  k.part('arrector').hit.push(cap([-3, -1.4, 2.1], [-5.6, 2.2, 2.1], 0.2));
  // Glándula sudorípara: ovillo y conducto hasta el poro.
  const coil: V3[] = Array.from({ length: 44 }, (_, i): V3 => [3.2 + Math.sin(i * 0.95) * (0.95 - (i % 9) * 0.05), -2.6 + i * 0.036, 2.2 + 0.35 * Math.cos(i * 0.95)]);
  const duct: V3[] = [...coil, [3.3, 0.6, 2.25], [3.2, 2.6, 2.4], [3.35, 3.4, 2.45], [3.15, 4, 2.45], [3.3, 4.75, 2.4]];
  k.tube('sweatGland', duct, 0.14, 0x5fb0d6, { seg: 200 });
  const drop = k.swarm('sweatDrops', 26, 0xa8e2ff, { geo: dot(k.q), exact: true });
  k.part('sweatDrops', { fixed: true }).hit.push(ell([3.3, 5, 2.2], [0.5, 0.3, 0.4]));
  // Vasos: arteriola, asas capilares, vénula.
  const loops: Array<{ pts: V3[]; r: number }> = [];
  const veins: Array<{ pts: V3[]; r: number }> = [];
  for (const x of [-6.2, -4.6, 0.9, 5, 6.5]) { loops.push({ pts: [[x - 0.35, 0.9, 2.5], [x - 0.22, 2.1, 2.52], [x, 2.75, 2.54]], r: 0.1 }); veins.push({ pts: [[x, 2.75, 2.54], [x + 0.22, 2.1, 2.52], [x + 0.35, 0.5, 2.5]], r: 0.11 }); }
  k.tubes('dermalVessels', [{ pts: [[-7.4, 0.9, 2.5], [-3.6, 0.8, 2.3], [0, 0.9, 2.5], [7.4, 0.9, 2.5]], r: 0.2 }, { pts: [[5.4, 0.9, 2.5], [5.6, -2.4, 2.5], [6, -6.6, 2.5]], r: 0.24 }, ...loops], COL.artery);
  k.tubes('dermalVessels', [{ pts: [[-7.4, 0.45, 2.5], [-3.6, 0.35, 2.3], [0, 0.45, 2.5], [7.4, 0.45, 2.5]], r: 0.24 }, { pts: [[6.1, 0.45, 2.5], [6.4, -2.4, 2.5], [6.8, -6.6, 2.5]], r: 0.28 }, ...veins], COL.vein);
  const cells = redCells(k, 'dermalVessels', 40, path([[-7.2, 0.9, 2.62], [-3.6, 0.8, 2.5], [0, 0.9, 2.7], [7.2, 0.9, 2.7]]), 0.13, 0.05, { outline: false });
  k.tubes('dermalNerve', [{ pts: [[-7.4, -2.2, 2.5], [-5, -2, 2.5], [-3.9, 0, 2.5], [-3.8, 2.4, 2.5]], r: 0.1 }, { pts: [[-5, -2, 2.5], [-5.4, 0.6, 2.5], [-5.3, 2.4, 2.5]], r: 0.08 }], 0xf2c84b);
  k.ball('dermalNerve', [-3.8, 2.55, 2.5], [0.2, 0.36, 0.16], 0x67c587);
  k.ball('dermalNerve', [0.7, -4.6, 2.4], [0.72, 0.46, 0.4], 0xf0b254);
  k.tube('dermalNerve', [[0.7, -4.6, 2.5], [-1.2, -5.6, 2.5], [-7.4, -5.8, 2.5]], 0.1, 0xf2c84b);
  const a = new THREE.Vector3(-2.95, -1.6, 2.1);
  const b = new THREE.Vector3(-5.6, 2.4, 2.1);
  const heat = k.swarm('heatS', 24, 0xff9a5c, { r: 0.11, outline: false, op: 0.85 });
  k.part('heatS', { fixed: true });
  return (f) => {
    const s = f.s as ThermoState | null;
    const th = s && 'dil' in s ? s : null;
    const dil = th?.dil ?? 0.45;
    const g = k.parts.get('dermalVessels')!.group;
    // Los vasos cambian de calibre sin moverse de sitio: se engrosan en Z y hacia la superficie.
    g.scale.set(1, 1, 1);
    g.children.forEach((c) => { const m = c as THREE.Mesh; if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh) { m.scale.z = 0.8 + dil * 0.6; m.position.z = 2.5 * (1 - m.scale.z); } });
    k.parts.get('dermalVessels')!.materials[0].userData.u.uSelf.value = dil * 0.35;
    cells(f.t * (0.02 + 0.16 * dil), () => COL.rbc, Math.round(8 + 32 * dil));
    // Con frío, los erectores se contraen y levantan el pelo.
    const cold = th ? clamp01(th.shiver * 1.2 + (0.2 - dil) * 4) : 0;
    rodBetween(arr, 0, a, b, 0.15 + 0.07 * cold);
    hair.rotation.z = 0.12 * cold;
    const sw = th?.sweat ?? 0;
    for (let i = 0; i < drop.n; i++) { const u = mod1(f.t * 0.12 + i / drop.n); if (i / drop.n > sw) { drop.hide(i); continue; } if (u < 0.35) { drop.set(i, 3.3, 4.5 + u, 2.4, 0.12 + u * 0.3); } else { const q = (u - 0.35) / 0.65; const an = i * 2.4; drop.set(i, 3.3 + Math.cos(an) * q * 1.6, 4.86, 1.4 + Math.sin(an) * q * 1, [0.26 * (1 - q * 0.8), 0.13 * (1 - q * 0.8), 0.26 * (1 - q * 0.8)]); } }
    for (let i = 0; i < heat.n; i++) { const u = mod1(f.t * 0.16 + i * 0.618); if (th && i / heat.n < dil) heat.set(i, -7 + 14 * ((i * 0.7549) % 1), 4.9 + u * 2.6, 0.5 + 1.4 * Math.sin(i), 1 - u); else heat.hide(i); }
  };
};

const epidermisColumn: SceneBuilder = (k) => {
  k.view([0.14, 0.2, 1], 1.03);
  const base = (x: number) => -6.2 + 0.5 * Math.sin(x * 0.9);
  slab(k, 'dermisE', [-7, 7], [-1.6, 1.5], () => -8.6, (x) => base(x) - 0.62, 0xf5b8a5, { cell: 0.24 });
  k.tubes('basementMembrane', [{ pts: Array.from({ length: 29 }, (_, i): V3 => [-7 + i * 0.5, base(-7 + i * 0.5) - 0.62, 1.5]), r: 0.08 }], 0x6fb7a8);
  const layer = (id: string, rows: number, y0: number, hy: number, w: number, color: number, op: { nucleus: boolean; wavy: number }) => {
    const n = Math.round((14 / (w * 2)) * rows);
    const per = Math.round(n / rows);
    const s = k.swarm(id, per * rows * 2, color, { geo: tileGeometry(k.q), exact: true });
    const nu = op.nucleus ? k.swarm(id, per * rows, COL.nucleus, { geo: dot(k.q), exact: true, outline: false }) : null;
    const p: V3[] = [];
    for (let r = 0; r < rows; r++) for (let i = 0; i < per; i++) {
      const x = -7 + w + i * w * 2 + (r % 2) * w * 0.8;
      const y = y0 + r * hy * 1.98 + op.wavy * (base(x) + 6.2);
      p.push([x, y, 0]);
      const q = r * per + i;
      for (let z = 0; z < 2; z++) s.set(q * 2 + z, x, y, 0.75 - z * 1.5, [w * 0.95, hy * 0.95, 0.72]);
      nu?.set(q, x, y, 1.45, [Math.min(w * 0.5, 0.34), Math.min(hy * 0.55, 0.34), 0.1]);
    }
    k.part(id).hit.push({ k: 'box', c: [0, y0 + (rows - 1) * hy, 0], h: [7, rows * hy, 1.5] });
    return { s, nu, p };
  };
  const basal = layer('basalLayer', 1, -6.15, 0.62, 0.5, 0xd9665f, { nucleus: true, wavy: 1 });
  layer('spinousLayer', 4, -5, 0.52, 0.62, 0xee9a86, { nucleus: true, wavy: 0.5 });
  layer('granularLayer', 3, -0.75, 0.32, 0.8, 0xf3b89b, { nucleus: true, wavy: 0 });
  layer('lucidLayer', 1, 1.15, 0.2, 1, 0xfbe6d2, { nucleus: false, wavy: 0 });
  layer('cornifiedLayer', 8, 1.65, 0.16, 1.16, 0xf0d3ac, { nucleus: false, wavy: 0 });
  const gr = k.swarm('granularLayer', 70, 0x7a4a78, { r: 0.075, exact: true, outline: false });
  const rnd = decor(2);
  for (let i = 0; i < 70; i++) gr.set(i, -6.8 + rnd() * 13.6, -1 + rnd() * 1.7, 1.52, 1);
  // Desmosomas entre queratinocitos espinosos.
  const des = k.swarm('desmosomes', 60, 0x7a3a34, { geo: tileGeometry(k.q), exact: true, outline: false });
  for (let i = 0; i < 60; i++) { const r = i % 4; const c = Math.floor(i / 4); const x = -7 + 1.24 + c * 1.24 + (r % 2) * 0.5 - 0.62 + 0.6; if (x < 6.8) des.set(i, x, -5 + r * 1.03 + 0.5 * (base(x) + 6.2), 1.47, [0.05, 0.16, 0.05]); }
  k.part('desmosomes').hit.push(ell([-3.9, -3.9, 1.5], 0.25), ell([2.3, -3.9, 1.5], 0.25));
  const mx = [-4.6, 0.4, 5];
  mx.forEach((x, i) => { const y = base(x) + 0.05; k.blob('melanocyte', { add: [ell([x, y, 1.6], [0.42, 0.5, 0.3]), ...[-1, -0.45, 0.45, 1].map((d) => cap([x, y + 0.2, 1.6], [x + d * 1.5, y + 1.7 - Math.abs(d) * 0.4, 1.62], 0.16, 0.06))], blend: 0.2 }, 0x6a5a9a, { cell: 0.09, name: `m${i}` }); });
  k.blob('langerhans', { add: [ell([2.8, -3.2, 1.6], [0.4, 0.42, 0.3]), ...[0, 1, 2, 3, 4].map((i) => cap([2.8, -3.2, 1.6], [2.8 + Math.cos(i * 1.26) * 1.05, -3.2 + Math.sin(i * 1.26) * 0.9, 1.62], 0.14, 0.05))], blend: 0.2 }, 0x67c587, { cell: 0.09 });
  k.ball('merkelE', [-2.4, base(-2.4), 1.62], [0.36, 0.42, 0.24], 0x5aa9e6);
  k.tube('merkelE', [[-2.4, base(-2.4) - 0.4, 1.62], [-2.6, -7.6, 1.6], [-3.4, -8.5, 1.6]], 0.08, 0xf2c84b);
  const mel = k.swarm('melanin', 90, 0x3a2418, { r: 0.085, exact: true, outline: false });
  k.part('melanin').hit.push(ell([-4.6, -4.4, 1.6], [1.2, 0.4, 0.2]));
  // Cohorte marcada: asciende por los seis estratos, se aplana, pierde el núcleo y se descama.
  const co = k.swarm('markedCell', 3, 0x4fd0c0, { geo: tileGeometry(k.q), exact: true, glow: 0.4 });
  const cn = k.swarm('markedCell', 3, COL.nucleus, { geo: dot(k.q), exact: true, outline: false });
  k.part('markedCell').hit.push(ell([-0.6, -5.6, 1.9], 0.6));
  const flake = k.swarm('flakes', 14, 0xf0d3ac, { geo: tileGeometry(k.q), exact: true });
  k.part('flakes', { fixed: true }).hit.push(ell([3, 5.6, 0.6], [1, 0.8, 0.5]));
  const Y = [-6.15, -4.4, -2.4, -0.5, 1.6, 4.3, 5.8];
  return (f) => {
    const s = f.s as EpidermisState | null;
    const u = s?.u ?? 0;
    for (let i = 0; i < 3; i++) {
      const q = Math.min(5.999, u);
      const j = Math.floor(q);
      const y = Y[j] + (Y[j + 1] - Y[j]) * (q - j);
      const x = -0.6 + (i - 1) * 1.1 + 0.3 * Math.sin(q);
      const flat = clamp01((q - 1.5) / 2.6);
      co.set(i, x, y, 1.95, [0.46 + 0.6 * flat, 0.5 - 0.36 * flat, 0.4 - 0.14 * flat], 0, 0, q > 5.4 ? (q - 5.4) * 0.9 : 0);
      if (q < 4) cn.set(i, x, y, 2.32, [0.28, 0.3 - 0.2 * flat, 0.1]); else cn.hide(i);
    }
    // Mitosis en la capa basal: una célula se alarga y se divide.
    const m = mod1(s?.mitoses ?? 0);
    const id = Math.floor(s?.mitoses ?? 0) % basal.p.length;
    basal.p.forEach((p, i) => { const on = s && i === id; const e = on ? Math.sin(Math.PI * m) : 0; for (let z = 0; z < 2; z++) basal.s.set(i * 2 + z, p[0], p[1] + e * 0.22, 0.75 - z * 1.5, [0.475 * (1 - 0.1 * e), 0.6 * (1 + 0.3 * e), 0.72]); basal.nu!.set(i, p[0], p[1] + e * 0.35, 1.45, on && m > 0.5 ? [0.22, 0.16, 0.1] : [0.25, 0.34, 0.1]); });
    const ml = s?.melanin ?? 0.3;
    for (let i = 0; i < 90; i++) { const x0 = mx[i % 3]; const w = mod1(f.t * 0.05 + i * 0.618); if (i / 90 > ml) { mel.hide(i); continue; } const d = ((i * 0.37) % 1) * 2 - 1; mel.set(i, x0 + d * 1.9 * w, base(x0) + 0.3 + 1.7 * w, 1.72, 1); }
    for (let i = 0; i < 14; i++) { const w = mod1((s?.rise ?? 0) * 1.5 + i / 14); flake.set(i, -6 + 12 * ((i * 0.618) % 1) + w, 4.5 + w * 2.4, 0.5 + Math.sin(i) * 0.8, w < 0.02 || !s ? 0 : [0.7 * (1 - w * 0.4), 0.07, 0.45], w * 2, i, w * 3); }
  };
};

const wound: SceneBuilder = (k) => {
  k.view([0.22, 0.36, 1], 1.02);
  const X: [number, number] = [-9, 9];
  const Z: [number, number] = [-3, 2];
  const gap = [ell([0, 5, 2.4], [3.4, 6.2, 6])];
  slab(k, 'epidermisW', X, Z, (x) => 2.8 + 0.22 * Math.sin(x * 2.2), () => 4, 0xe6a583, { cell: 0.22, cap: 0xf4bf9f, minus: gap, hit: [-7, 3.6, 1.6] });
  k.part('epidermisW').hit.push(ell([7, 3.6, 1.6], 0.7));
  slab(k, 'dermisW', X, Z, () => -2.4, (x) => 2.76 + 0.22 * Math.sin(x * 2.2), 0xf4c5b2, { cell: 0.27, minus: gap, hit: [-7, 0.2, 1.8] });
  slab(k, 'hypodermisW', X, Z, () => -5, () => -2.44, 0xf7dc92, { cell: 0.28, hit: [-7, -3.8, 1.8], relief: (x, y) => 0.16 * Math.sin(x * 2) * Math.sin(y * 2.2) });
  // Lecho de la herida: coágulo, granulación y colágeno, dentro del hueco.
  const bed = (id: string, color: number, name: string, relief: (x: number, y: number, z: number) => number, cellSize = 0.2) => {
    const G = fieldOf({ add: gap });
    return k.blob(id, { add: [{ k: 'box', c: [0, 1.6, -0.5], h: [3.6, 3, 2.5] }], relief, shape: (d, x, y, z) => Math.max(d, G(x, y, z) + 0.06, y - 3.9 - 0.12 * Math.sin(x * 2 + z)) }, color, { cell: cellSize, name });
  };
  const clotM = bed('clotW', 0x8e2a2a, 'clot', (x, y, z) => 0.16 * Math.sin(x * 3) * Math.sin(y * 3 + z * 2));
  const gran = bed('granulation', 0xe8877c, 'gran', (x, y, z) => 0.22 * Math.sin(x * 4.2) * Math.sin(z * 4) * Math.sin(y * 2));
  const plug = k.swarm('clotW', 26, 0xf4d9b0, { geo: plateletGeometry(k.q), exact: true });
  const fibr: Array<[THREE.Vector3, THREE.Vector3]> = [];
  const rnd = decor(6);
  for (let i = 0; i < 40; i++) { const p = () => { const a = rnd() * Math.PI; const r = 0.4 + rnd() * 0.6; return new THREE.Vector3(Math.cos(a) * 3.1 * r, 4 - Math.sin(a) * 4.6 * r, 2.05); }; fibr.push([p(), p()]); }
  const fib = k.swarm('fibrinW', 40, 0xffe9c0, { geo: rodGeometry(), exact: true, outline: false });
  k.part('fibrinW').hit.push(ell([0, 2.6, 2.1], [1.6, 0.8, 0.2]));
  const col = k.swarm('collagenW', 60, 0xfff4e2, { geo: rodGeometry(), exact: true });
  k.part('collagenW').hit.push(ell([0, 0.6, 2.1], [1.6, 0.8, 0.2]));
  const cp = Array.from({ length: 60 }, () => { const y = 3.4 - rnd() * 4.2; const w = 3.2 * Math.sqrt(Math.max(0.05, 1 - ((5 - y) / 6.2) ** 2)) * 1.0; return { x: (rnd() * 2 - 1) * w * 0.72, y, a: rnd() * Math.PI, w }; });
  // Yemas capilares que crecen desde los bordes.
  const vess: V3[][] = [];
  for (const s of [-1, 1]) for (let i = 0; i < 4; i++) vess.push([[s * (5.4 - i * 0.2), -1.6 + i * 1.1, 2.05], [s * 3.4, -1 + i * 1.1, 2.1], [s * 1.9, -0.9 + i * 1.05, 2.12], [s * 0.7, -0.5 + i * 1, 2.12]]);
  const vp = vess.map((v) => path(v));
  const nv = k.swarm('newVessels', 8 * 9, COL.artery, { geo: rodGeometry(), exact: true });
  const tip = k.swarm('newVessels', 8, 0xf26d5a, { geo: dot(k.q), exact: true });
  k.part('newVessels').hit.push(cap([-3.4, 0.6, 2.1], [-1.4, 0.8, 2.1], 0.3), cap([3.4, 0.6, 2.1], [1.4, 0.8, 2.1], 0.3));
  for (const s of [-1, 1]) k.tubes('dermalVesselsW', [{ pts: [[s * 9, -1.2, 2.05], [s * 7, -0.6, 2.05], [s * 5.2, -1.7, 2.05], [s * 5, 1.9, 2.05]], r: 0.18 }], COL.artery);
  // Lengua epitelial que migra desde ambos bordes.
  const ep = k.swarm('migratingEpithelium', 26, 0xf0a070, { geo: tileGeometry(k.q), exact: true });
  const en = k.swarm('migratingEpithelium', 26, COL.nucleus, { geo: dot(k.q), exact: true, outline: false });
  k.part('migratingEpithelium').hit.push(ell([-2.6, 3.6, 1], [0.8, 0.5, 1]), ell([2.6, 3.6, 1], [0.8, 0.5, 1]));
  const wb = new THREE.Group();
  k.part('leukocytesW', { hit: [ell([-1.4, 1.6, 2.4], 0.6), ell([1.5, 0.2, 2.4], 0.6)] }).group.add(wb);
  const wbc = Array.from({ length: 7 }, (_, i) => { const g = new THREE.Group(); wb.add(g); leukocyte(k, 'leukocytesW', i % 3 === 2 ? 'monocyte' : 'neutrophil', i % 3 === 2 ? 0.52 : 0.38, g); return g; });
  const fb = Array.from({ length: 6 }, (_, i) => { const g = new THREE.Group(); k.part('fibroblasts').group.add(g); k.blob('fibroblasts', { add: [ell([0, 0, 0], [0.6, 0.26, 0.22]), cap([-0.4, 0, 0], [-1.3, 0.2, 0], 0.15, 0.04), cap([0.4, 0, 0], [1.3, -0.2, 0], 0.15, 0.04)], blend: 0.2 }, 0x67c5a0, { cell: 0.09, name: 'f', into: g }); k.mesh('fibroblasts', sphere(k.q), COL.nucleus, { into: g, at: [0, 0, 0.17], scale: [0.26, 0.14, 0.1], outline: false }); g.userData.i = i; return g; });
  k.part('fibroblasts').hit.push(ell([-0.8, 0.4, 2.3], [0.9, 0.4, 0.2]), ell([1, -0.4, 2.3], [0.9, 0.4, 0.2]));
  const gf = k.swarm('growthFactors', 30, 0xc08af0, { r: 0.1, outline: false });
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const grow = (m: THREE.Mesh, t: number) => { m.visible = t > 0.03; m.scale.set(1, Math.max(0.02, t), 1); m.position.y = -1.3 * (1 - t); };
  return (f) => {
    const s = f.s as WoundState | null;
    const clot = s?.clot ?? 0;
    const M = s?.matrix ?? 0;
    const deep = !s || s.p.woundDepth !== 'superficial';
    // En la herida superficial queda dermis bajo el lecho: el fondo parte más alto.
    const floor = deep ? 0 : 0.55;
    grow(gran, Math.max(floor, M * 0.97));
    grow(clotM, clot > 0.03 ? Math.max(0.05, 0.5 + 0.5 * clot) : 0);
    gran.scale.x = 0.995;
    for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI; if (s && clot > i / 40) plug.set(i, Math.cos(a) * 2.9 * (0.4 + 0.6 * ((i * 0.618) % 1)), 3.9 - Math.sin(a) * 3.6 * ((i * 0.7549) % 1), 2.1, 0.24, i, i * 2, 0); else plug.hide(i); }
    fibr.forEach(([p, q], i) => { if (s && clot > i / 40) rodBetween(fib, i, p, q, 0.035); else fib.hide(i); });
    const mat = s?.mature ?? 0;
    // El colágeno nuevo se deposita desordenado y se alinea al madurar.
    cp.forEach((c, i) => { if (s && M > i / 60) { const an = c.a * (1 - mat) + (Math.PI / 2) * mat; col.set(i, c.x, c.y, 2.02, [0.06, 1.3 + 0.7 * mat, 0.06], 0, 0, an); } else col.hide(i); });
    const V = s?.vessels ?? 0;
    vp.forEach((p, i) => { const L = clamp01(V * 1.3 - (i % 4) * 0.06); for (let j = 0; j < 9; j++) { const u0 = j / 9; const u1 = Math.min(L, (j + 1) / 9); if (u1 > u0) { p(u0, A); p(u1, B); rodBetween(nv, i * 9 + j, A, B, 0.13); } else nv.hide(i * 9 + j); } if (L > 0.02) { p(L, A); tip.set(i, A.x, A.y, A.z, 0.17); } else tip.hide(i); });
    const e = s?.epi ?? 0;
    for (let i = 0; i < 26; i++) { const sd = i % 2 ? 1 : -1; const r = Math.floor(i / 2); const c = r % 7; const z = r < 7 ? 1 : -0.6; const x = 3.35 - c * 0.52; const on = clamp01(e * 7.4 - c); if (s && on > 0.02) { ep.set(i, sd * (x + 0.3 * (1 - on)), 3.95 + (M < 0.5 && deep ? 0 : 0), z, [0.29, 0.26 * on, 0.78]); en.set(i, sd * x, 3.95, z + 0.76, [0.14, 0.12 * on, 0.06]); } else { ep.hide(i); en.hide(i); } }
    const inf = s?.infl ?? 0;
    wbc.forEach((g, i) => { const on = clamp01(inf * 7 - i); g.visible = on > 0.02; const w = wander(i, f.t * 0.6, 0.35); const sd = i % 2 ? 1 : -1; g.position.set(sd * (5.2 - on * (3.2 + (i % 3) * 0.6)) + w[0], -0.6 + (i % 4) * 0.95 + w[1], 2.35); });
    const act = clamp01((s?.matrix ?? 0) * 3) * (1 - 0.7 * mat);
    fb.forEach((g, i) => { g.visible = act * 6 > i; const w = wander(i + 9, f.t * 0.3, 0.25); g.position.set(-2 + (i % 3) * 1.9 + w[0], -0.7 + Math.floor(i / 3) * 1.7 + w[1], 2.35); g.rotation.z = (i % 2 ? 0.3 : -0.25) * (1 - mat); });
    for (let i = 0; i < gf.n; i++) { if (!s || i / gf.n > Math.max(inf, clot * 0.7)) { gf.hide(i); continue; } const u = mod1(f.t * 0.12 + i * 0.618); const a = (i * 2.4) % Math.PI; gf.set(i, Math.cos(a) * (0.5 + 4.4 * u), 3 - Math.sin(a) * (0.5 + 3.6 * u), 2.4, 1 - u * 0.6); }
  };
};

const hairFollicle: SceneBuilder = (k) => {
  k.view([0.1, 0.14, 1], 1.02);
  slab(k, 'epidermisH', [-6, 6], [-2.2, 0.2], (x) => 5.4 + 0.2 * Math.sin(x * 2), () => 6.6, 0xe6a583, { cell: 0.22, cap: 0xf4bf9f, minus: [cap([0, 4, 0.2], [0, 8, 0.2], 1.2, 1.5)], hit: [-5, 6, 0.3] });
  slab(k, 'dermisH', [-6, 6], [-2.2, 0.2], () => -9.4, (x) => 5.36 + 0.2 * Math.sin(x * 2), 0xf6d0be, { cell: 0.3, minus: [cap([0, 8, 0.2], [0, -4, 0.2], 1.2, 1.3), ell([0, -6, 0.2], [2.3, 2.6, 2])], hit: [-5, 0, 0.3] });
  // Lo que se acorta en catágena se mueve en un grupo; la papila lo sigue.
  const low = new THREE.Group();
  k.part('hairBulb', { hit: [ell([0, -6, 0.2], [1.7, 1.9, 0.9])] }).group.add(low);
  k.blob('hairBulb', { add: [ell([0, -6.1, 0], [1.75, 1.8, 1.5]), cap([0, -5, 0], [0, -2.6, 0], 1, 0.85)], cut: [ell([0, -7.3, 0.2], [0.72, 1.15, 1.2])], blend: 0.6, shape: (d, _x, _y, z) => Math.max(d, z - 0.15) }, 0xc98ad2, { cell: 0.15, cap: 0xe3b0ea, into: low });
  const shOut = k.mesh('outerSheath', k.own(openTube([[0, -5, 0], [0, 0, 0], [0, 6.3, 0]], (t) => 1.12 - 0.06 * t, 0.3, { gap: Math.PI, open: [0, 0, 1], seg: 24 })), 0xe59a86);
  k.part('outerSheath').hit.push(cap([-0.95, -4, 0.1], [-0.95, 5, 0.1], 0.2), cap([0.95, -4, 0.1], [0.95, 5, 0.1], 0.2));
  const shIn = k.mesh('innerSheath', k.own(openTube([[0, -5, 0], [0, 0, 0], [0, 2.6, 0]], (t) => 0.78 - 0.06 * t, 0.24, { gap: Math.PI, open: [0, 0, 1], seg: 18 })), 0xffd2a0);
  k.part('innerSheath').hit.push(cap([-0.62, -4, 0.1], [-0.62, 2, 0.1], 0.14), cap([0.62, -4, 0.1], [0.62, 2, 0.1], 0.14));
  const pap = k.ball('dermalPapillaH', [0, -7.2, 0.1], [0.62, 1, 0.6], 0xd2413f);
  k.tubes('dermalPapillaH', [{ pts: [[-2, -9.4, 0.3], [-0.6, -8.4, 0.5], [-0.15, -7, 0.72], [0.15, -7, 0.72], [0.6, -8.4, 0.5], [2, -9.4, 0.3]], r: 0.13 }], COL.artery);
  const NM = 30;
  const mat = k.swarm('hairMatrix', NM, 0x9a78e8, { geo: dot(k.q), exact: true });
  k.part('hairMatrix').hit.push(ell([-1, -6.6, 0.3], [0.4, 0.7, 0.3]), ell([1, -6.6, 0.3], [0.4, 0.7, 0.3]), ell([0, -5.7, 0.3], [0.7, 0.4, 0.3]));
  const melC = k.swarm('melanocytesH', 6, 0x4a3a6a, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 6; i++) { const a = -0.95 + i * 0.38; melC.set(i, Math.sin(a) * 0.78, -7.2 + Math.cos(a) * 1.22, 0.42, 0.17); }
  k.part('melanocytesH').hit.push(ell([0, -5.98, 0.45], [0.5, 0.2, 0.2]));
  // Tallo: columna que asciende; médula, corteza y cutícula.
  const shaft = new THREE.Group();
  k.part('hairShaftH', { hit: [cap([0, -4.4, 0.1], [0, 11.6, 0.1], 0.42)] }).group.add(shaft);
  const sh = k.mesh('hairShaftH', k.own((() => { const g = new THREE.CylinderGeometry(0.44, 0.52, 1, 20); g.translate(0, 0.5, 0); return g; })()), 0x6a4630, { into: shaft });
  const old = new THREE.Group();
  k.part('oldHair', { hit: [cap([0.3, 2, 0.4], [0.3, 9.6, 0.4], 0.35)] }).group.add(old);
  k.tube('oldHair', [[0, -1, 0], [0, 4, 0], [0.4, 8, 0]], 0.4, 0x8a6a50, { into: old });
  k.mesh('oldHair', sphere(k.q), 0xd8c0a8, { into: old, at: [0, -1.1, 0], scale: [0.56, 0.6, 0.5] });
  const sc = k.swarm('hairCuticle', 60, 0xc09070, { geo: cachedGeometry('ringC', () => { const g = new THREE.TorusGeometry(1, 0.07, 6, 22); g.rotateX(Math.PI / 2); return g; }), exact: true, outline: false });
  k.part('hairCuticle').hit.push(cap([0.45, 6, 0.3], [0.45, 8, 0.3], 0.08));
  k.blob('sebaceousH', { add: [ell([-1.9, 3, 0.1], [0.85, 0.55, 0.6]), ell([-2.1, 2.2, 0.1], [0.75, 0.6, 0.6]), ell([-1.5, 3.7, 0.1], [0.6, 0.42, 0.5])], blend: 0.3 }, 0xffe27a, { cell: 0.12 });
  k.blob('arrectorH', { add: [cap([1.2, -0.6, 0.1], [4.6, 4.8, 0.1], 0.28, 0.2)] }, 0xc7544a, { cell: 0.12, stripes: 4 });
  k.ball('bulgeStem', [1.15, -0.4, 0.2], [0.42, 0.7, 0.4], 0x4fd0c0);
  const seeds = decor(4);
  const cells = Array.from({ length: NM }, () => ({ a: -1.2 + seeds() * 2.4, u: seeds() }));
  return (f) => {
    const s = f.s as HairState | null;
    const ph = s?.phase ?? 0;
    // Anágena: el bulbo está profundo; catágena: se retrae; telógena: reposo; exógena: cae el pelo viejo y arranca otro.
    const up = ph === 0 ? 1 - ease(Math.min(1, (s?.inPhase ?? 9) / 0.6)) * 1 : ph === 1 ? ease((s?.inPhase ?? 0) / 0.6) : 1;
    const lift = s && !(s.hairs === 1 && ph === 0) ? up * 4.4 : ph === 1 ? up * 4.4 : 0;
    low.position.y = lift;
    low.scale.setScalar(1 - 0.32 * (lift / 4.4));
    pap.position.y = -7.2 + lift * 0.92;
    for (const m of [shOut, shIn]) { m.scale.y = 1 - (lift / 4.4) * 0.34; m.position.y = (lift / 4.4) * (m === shOut ? 6.3 : 2.6) * 0.34; }
    const make = ph === 0 ? 1 : 0;
    for (let i = 0; i < NM; i++) { const c = cells[i]; const u = mod1(c.u + (make ? (s?.grown ?? 0) * 0.55 : 0)); const y0 = -7 + Math.cos(c.a) * 1.4; const x = Math.sin(c.a) * 1.1; const y = y0 + u * 2.2; const nx = x * (1 - 0.62 * u); mat.set(i, nx, y + lift, 0.36, [0.21 * (1 - 0.25 * u), 0.21 + 0.12 * u, 0.17]); mat.color(i, mix(0xffffff, 0x9a7868, u * (make ? 1 : 0.4))); }
    melC.mesh.visible = ph === 0;
    // Longitud visible proporcional: 1 cm del modelo = 0,42 unidades hasta un máximo dibujado.
    const len = Math.min(6.2, 1.2 + Math.max(0, s?.len ?? 8) * 0.42);
    const bottom = -4.6 + lift + (ph === 2 ? 0.2 : 0);
    const top = 6.6 + len;
    sh.position.set(0, bottom, 0.02);
    sh.scale.set(1, top - bottom, 1);
    const g = s?.grown ?? 0;
    for (let i = 0; i < 60; i++) { const y = bottom + mod1(i / 60 + g * 0.03) * (top - bottom); sc.set(i, 0, y, 0.02, [0.5, 1, 0.5]); }
    old.visible = ph === 3 && !!s;
    if (old.visible) { const e = ease(s!.inPhase / 0.5); old.position.set(1 + e * 1.8, 1.2 + e * 4.6, 0.9); old.rotation.z = -0.5 * e; }
  };
};

const nailUnit: SceneBuilder = (k) => {
  k.view([-0.35, 0.42, 1], 1.02);
  // Corte sagital del dedo: 1 mm = 0,72 unidades; la matriz queda a la izquierda.
  const MM = 0.72;
  const X0 = -7.6;
  k.blob('fingertip', { add: [cap([-13, -1.8, -0.4], [2.6, -2.2, -0.4], 3.2, 2.7), ell([3.8, -2, -0.4], [2.6, 2.3, 2.5])], blend: 0.9, cut: [{ k: 'box', c: [-1.2, 2.55, -0.4], h: [7.4, 1.9, 5] }, cap([-9.6, 0.4, -0.4], [-6.4, 0.4, -0.4], 0.45)], cutBlend: 0.35, shape: (d, x, _y, z) => Math.max(d, z - 0.2, -12.4 - x) }, 0xe9b293, { cell: 0.24, cap: 0xf7cbb2 });
  k.blob('nailFold', { add: [{ k: 'box', c: [-9.6, 1.3, -0.5], h: [2.7, 0.9, 2.6] }], shape: (d, x, y) => Math.max(d, Math.abs(y - 1.28 + (x + 9) * 0.1) - 0.42) + 0.06 }, 0xe0a283, { cell: 0.17 });
  k.blob('cuticle', { add: [cap([-6.95, 0.95, -2.8], [-6.95, 0.95, 0.2], 0.2)] }, 0xf6e6d0, { cell: 0.1 });
  k.blob('nailMatrix', { add: [{ k: 'box', c: [X0 - 0.4, 0.08, -0.5], h: [1.7, 0.4, 2.5] }], blend: 0.2, shape: (d, x) => d + 0.12 + 0.06 * Math.sin(x * 5) }, 0xc98ad2, { cell: 0.13 });
  k.blob('nailBed', { add: [{ k: 'box', c: [-2, 0.02, -0.5], h: [4.2, 0.36, 2.5] }] }, 0xf08a86, { cell: 0.2, stripes: 3, stripeAxis: 2 });
  k.blob('phalanx', { add: [cap([-12, -3, 0], [-2.4, -2.9, 0], 1.1, 0.85), ell([-1.6, -2.8, 0], [1.1, 0.95, 0.9])], blend: 0.4, shape: (d, x, _y, z) => Math.max(d, z - 0.45, -12.6 - x) }, 0xf3e6c8, { cell: 0.18, cap: 0xf6d3a8 });
  k.tubes('nailVessels', [0, 1, 2].map((i) => ({ pts: [[-10.6, -1.2, 0.35], [-7 + i * 2.6, -1, 0.4], [-6 + i * 2.6, -0.42, 0.4]] as V3[], r: 0.14 })), COL.artery);
  const plate = k.swarm('nailPlate', 46, 0xf9dcd2, { geo: tileGeometry(k.q), exact: true });
  k.part('nailPlate').hit.push({ k: 'box', c: [-1.6, 0.68, -0.5], h: [6, 0.24, 2.4] });
  const free = k.swarm('freeEdge', 26, 0xfffaf0, { geo: tileGeometry(k.q), exact: true });
  k.part('freeEdge').hit.push({ k: 'box', c: [3.8, 0.66, -0.5], h: [1.4, 0.24, 2.4] });
  k.ball('lunula', [-5.9, 0.92, -0.5], [0.95, 0.05, 1.8], 0xffffff, { op: 0.85 });
  const cells = k.swarm('nailMatrix', 22, 0x9a78e8, { geo: dot(k.q), exact: true });
  const mark = k.swarm('nailMark', 1, 0x3fb7a8, { geo: tileGeometry(k.q), exact: true, glow: 0.4 });
  k.part('nailMark').hit.push(ell([X0, 0.7, 0], 0.3));
  return (f) => {
    const s = f.s as NailState | null;
    const len = s?.len ?? 14;
    const made = s?.made ?? 0;
    // Lámina: 14 mm de media; el tramo sobre el lecho acaba a 11 mm y después es borde libre.
    const step = 0.4;
    for (let i = 0; i < 46; i++) { const x = (i + mod1(made / step)) * step; if (x > Math.min(len, 11.2)) { plate.hide(i); continue; } plate.set(i, X0 + x * MM, 0.68, -0.5, [step * MM * 0.52, 0.12 + 0.12 * clamp01(x / 3), 2.4]); }
    for (let i = 0; i < 26; i++) { const x = 11.2 + (i + mod1(made / step)) * step; if (x > len) { free.hide(i); continue; } free.set(i, X0 + x * MM, 0.68 - (x - 11.2) * 0.012, -0.5, [step * MM * 0.52, 0.24, 2.35 - (x > len - 0.5 ? 0.25 : 0)]); }
    for (let i = 0; i < 22; i++) { const u = mod1(i * 0.618 + made * 0.6); cells.set(i, X0 - 1.6 + ((i * 0.37) % 1) * 2.6 + u * 0.4, -0.05 + u * 0.55, 0.62 + u * 0.12 * 2, [0.2 + u * 0.1, 0.18 * (1 - 0.6 * u), 0.15]); cells.color(i, mix(0xffffff, 0xffd8c8, u)); }
    mark.set(0, X0 + (s?.mark ?? 0) * MM, 0.72, 0.6, [0.16, 0.25, 1.42]);
  };
};

const collagen: SceneBuilder = (k) => {
  k.view([0.04, 0.12, 1], 1.02);
  // Fibroblasto cortado con retículo y Golgi; fuera, la fibrilla con su bandeo de 67 nm.
  cell(k, 'fibroblastC', [-7.8, 2.2, -0.6], [5.4, 4.6, 2.6], 0x8fd6b4, { nucleus: 'nucleusC', nr: 1.4, nc: [-10, 3.2, -0.4], organelles: false });
  reticulum(k, 'erC', [-7.8, 3.2, 0.2], 1.9);
  golgi(k, 'golgi', [-5.6, 0.3, 0.4], 1.5);
  const N = 40;
  const chain = [0, 1, 2].map((c) => k.swarm('procollagen', N, [0xf0a83c, 0xf7c46a, 0xe8864a][c], { r: 0.13, exact: true }));
  k.part('procollagen').hit.push(ell([-7.6, 1.6, 1.4], [1.6, 0.4, 0.4]));
  const cut = k.swarm('propeptides', 6, 0xd87ac0, { geo: dot(k.q), exact: true });
  k.part('propeptides').hit.push(ell([2.2, 3.4, 1], 0.4));
  // Triple hélice suelta.
  k.part('tripleHelix', { anchor: [6, 4.8, 0.6] });
  const T = (c: number): V3[] => Array.from({ length: 70 }, (_, i): V3 => { const a = i * 0.42 + (c * TAU) / 3; return [1.6 + i * 0.128, 4.8 + Math.sin(a) * 0.3, 0.4 + Math.cos(a) * 0.3]; });
  [0xf0a83c, 0xf7c46a, 0xe8864a].forEach((color, c) => k.tube('tripleHelix', T(c), 0.15, color, { seg: 150, radial: 7 }));
  // Fibrilla: moléculas escalonadas un cuarto de su longitud.
  const fib = k.swarm('collagenFibril', 60, 0xf6ead6, { geo: rodGeometry(), exact: true });
  k.part('collagenFibril').hit.push({ k: 'box', c: [3.4, -1.6, 0], h: [10.6, 1, 0.8] });
  const band = k.swarm('collagenFibril', 14, 0xb98a5a, { geo: cachedGeometry('bandR', () => { const g = new THREE.TorusGeometry(1, 0.05, 6, 30); g.rotateY(Math.PI / 2); return g; }), exact: true, outline: false });
  for (let i = 0; i < 14; i++) band.set(i, -5.9 + i * 1.4, -1.6, 0, [1, 1.12, 1.12]);
  const rows: Array<[number, number, number, number]> = [];
  for (let r = 0; r < 12; r++) { const a = r * 2.4; const q = 0.28 + 0.72 * Math.sqrt(r / 12); for (let i = 0; i < 5; i++) rows.push([-7 + i * 4.3 + (r % 5) * 0.86, Math.sin(a) * q, Math.cos(a) * q, i]); }
  // Queratina: dímero superenrollado y filamento intermedio.
  k.part('keratinFilament', { anchor: [0, -6, 0.6] });
  for (let d = 0; d < 4; d++) for (const st of [0, 1]) k.tube('keratinFilament', Array.from({ length: 90 }, (_, i): V3 => { const x = -9.5 + i * 0.225; const b = i * 0.09 + d * 1.57; const a = i * 0.36 + st * Math.PI; return [x, -6 + Math.sin(b) * 0.62 + Math.sin(a) * 0.2, Math.cos(b) * 0.62 + Math.cos(a) * 0.2]; }), 0.15, st ? 0x8ac5f2 : 0x4f97d8, { seg: 150, radial: 6 });
  k.fuse('keratinFilament', 'tripleHelix');
  const v = new THREE.Vector3();
  const road = path([[-8.4, 4.4, 1.2], [-6.6, 2.6, 1.3], [-5.6, 0.6, 1.4], [-3.6, 1.6, 1.3], [0.6, 3.6, 1], [4.4, 4.8, 0.6]]);
  return (f) => {
    const s = f.s as TourState | null;
    const u = s ? Math.min(4.99, s.u) : 4.9;
    const p = clamp01(u / 2.4);
    road(p, v);
    const wound3 = ease((u - 0.5) / 0.7);
    const L = ease(u / 0.6) * N;
    for (let c = 0; c < 3; c++) for (let i = 0; i < N; i++) {
      if (!s || i > L || u > 3) { chain[c].hide(i); continue; }
      const x = (i - N / 2) * 0.1;
      const a = i * 0.5 + (c * TAU) / 3;
      chain[c].set(i, v.x + x, v.y + (1 - wound3) * (c - 1) * 0.45 + wound3 * Math.sin(a) * 0.17, v.z + wound3 * Math.cos(a) * 0.17, 0.85);
    }
    // Las peptidasas cortan los propéptidos fuera de la célula.
    const off = ease((u - 1.7) / 0.8);
    for (let i = 0; i < 6; i++) { const e = i < 3 ? -1 : 1; if (s && u > 0.6 && u < 3) cut.set(i, v.x + e * (2.2 + off * 0.8), v.y + ((i % 3) - 1) * 0.24 + off * e * 0.9, v.z, 0.24); else cut.hide(i); }
    const as = s ? ease((u - 2.2) / 1.1) : 1;
    rows.forEach(([x, y, z, i], n) => { const on = clamp01(as * 6 - (n % 12) * 0.4 - i * 0.1); if (on < 0.02) { fib.hide(n); return; } fib.set(n, x + 2, -1.6 + y + (1 - on) * 2.6, z, [0.16, 3.7, 0.16], 0, 0, Math.PI / 2 + (1 - on) * 0.7); });
    band.mesh.visible = as > 0.95;
  };
};

const diffusion: SceneBuilder = (k) => {
  k.view([0.2, 0.26, 1], 1.03);
  const W = 7;
  k.box('vessel', [0, -4.4, 0], [W + 0.3, 0.15, 2.6], 0x9fb4c8);
  k.box('vessel', [0, 0, -2.5], [W + 0.3, 4.4, 0.1], 0x9fc4dc, { op: 0.25 });
  for (const s of [-1, 1]) k.box('vessel', [s * (W + 0.2), 0, 0], [0.12, 4.4, 2.6], 0x9fc4dc, { op: 0.35 });
  const liq = [-1, 1].map((s) => k.mesh(s < 0 ? 'compartment1' : 'compartment2', cachedGeometry('box', () => new THREE.BoxGeometry(2, 2, 2)), 0x6fc3e8, { op: 0.3, at: [s * 3.6, -1, 0] }));
  k.part('compartment1', { hit: [{ k: 'box', c: [-3.6, -1.4, 0], h: [3.1, 2.8, 2.3] }], anchor: [-5.6, -3.2, 2] });
  k.part('compartment2', { hit: [{ k: 'box', c: [3.6, -1.4, 0], h: [3.1, 2.8, 2.3] }], anchor: [5.6, -3.2, 2] });
  // Membrana selectiva vertical: poros para el soluto pequeño, no para el grande.
  const mem = k.swarm('membraneD', 13 * 8, COL.membrane, { geo: dot(k.q), exact: true });
  k.part('membraneD', { fixed: true, hit: [{ k: 'box', c: [0, -0.4, 0], h: [0.35, 4, 2.4] }] });
  const A = k.swarm('permeant', 160, 0xffb04a, { r: 0.16 });
  const B = mol(k, 'impermeantS', 60, 'oct', 0x7a6ae0, { exact: false });
  const wtr = k.swarm('waterD', 90, 0xbfeaff, { r: 0.09, outline: false });
  const rnd = decor(12);
  const seeds = Array.from({ length: 160 }, (): V3 => [rnd(), rnd(), rnd()]);
  const imp0 = 200;
  return (f) => {
    const s = f.s as DiffusionState | null;
    const v = s?.v ?? [1, 1];
    const H = [0, 1].map((i) => 5.6 * v[i]);
    liq.forEach((m, i) => { m.scale.set(3.32, H[i] / 2, 2.35); m.position.y = -4.25 + H[i] / 2; });
    const th = Number(s?.p.thickness ?? 10) / 10;
    for (let j = 0; j < 13; j++) for (let i = 0; i < 8; i++) mem.set(j * 8 + i, (j + i) % 2 ? 0.14 * th : -0.14 * th, -4 + j * 0.62, -2.2 + i * 0.63, [0.2 + 0.06 * th, 0.27, 0.27]);
    const n1 = s ? s.n[0] / s.n0 : 1;
    const shown = Math.round(A.n * clamp01(Number(s?.p.soluteLeft ?? 10) / 20));
    const put = (sw: typeof A, i: number, side: number, amp: number, sz: number) => { const q = seeds[i % 160]; const w = wander(i, f.t * 1.3, amp); const h = H[side]; sw.set(i, (side ? 1 : -1) * (0.7 + clamp01(q[0] + w[0] * 0.12) * 5.9), -4.05 + clamp01(q[1] + w[1] * 0.12) * (h - 0.35), -2 + clamp01(q[2] + w[2] * 0.15) * 4, sz, w[0] * 3, w[1] * 3, 0); };
    const flux = s ? clamp01(Math.abs(s.j) * 9e5 / 100) : 0;
    const cross = Math.round(8 * clamp01(0.15 + flux) * (s && Math.abs(s.n[0] / s.v[0] - s.n[1] / s.v[1]) > 2e-4 ? 1 : 0.5));
    for (let i = 0; i < A.n; i++) {
      if (i >= shown) { A.hide(i); continue; }
      if (i < cross) { const u = mod1(f.t * 0.3 + i / 8); const back = !(s && s.j > 1e-9) && i % 2 ? -1 : 1; A.set(i, back * (-2.4 + 4.8 * u), -3.6 + ((i * 0.618) % 1) * (Math.min(H[0], H[1]) - 0.8), 1.4 * Math.sin(i * 2), 1); continue; }
      put(A, i, (i * 0.618) % 1 < n1 ? 0 : 1, 1, 1);
    }
    const im = s?.imp ?? [0.1, 0.2];
    const tot = im[0] + im[1];
    const nB = Math.round(B.n * clamp01((tot * 1000) / (imp0 * 2)));
    for (let i = 0; i < B.n; i++) { if (i >= nB) { B.hide(i); continue; } put(B, i, (i * 0.618) % 1 < im[0] / tot ? 0 : 1, 0.6, 0.34); }
    const jw = s?.jw ?? 0;
    for (let i = 0; i < wtr.n; i++) { const net = i / wtr.n < clamp01(Math.abs(jw) * 26); const d = net ? Math.sign(jw) : i % 2 ? 1 : -1; const u = mod1(f.t * 0.35 + i * 0.618); const y = -3.9 + ((i * 0.7549) % 1) * (Math.min(H[0], H[1]) - 0.4); wtr.set(i, d * (-3 + 6 * u), y, 2.1 * Math.sin(i * 1.9), net ? 1.5 : 0.8); }
  };
};

export const SCENES: Record<string, SceneBuilder> = { tissues, skinBlock, epidermisColumn, wound, hairFollicle, nailUnit, collagen, diffusion };
