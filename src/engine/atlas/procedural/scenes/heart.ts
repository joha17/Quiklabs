/** Corazón cortado, circuito, vaso con sangre, coágulo, pared vascular y eritrocito. */
import * as THREE from 'three';
import { heartPressures, type BloodState, type CoagState, type HeartState } from '../../../../simulation/atlas-models/circulation';
import type { SceneBuilder } from '..';
import { bloodColor, chamber, clamp01, COL, decor, ease, mix, mod1, openTube, path, rbcGeometry, redCells, reticulum, rodBetween, rodGeometry, tileGeometry } from '../bio';
import { cachedGeometry, dot, cap, ell, sphere, type Kit, type V3 } from '../kit';
import { hemoglobinShape } from './resp';
import type { ModelPack } from '../../models';
import { warpTo } from '../../models/fit';

const TAU = Math.PI * 2;

/** Del corazón esquemático al corte real de cuatro cámaras: válvulas, cavidades, tabique, nodos y grandes vasos. */
const HEART_FIT: Array<[V3, V3]> = [
  [[2.95, 1.75, 0], [3.7, 0.5, 0.9]], [[2, 1.75, 0], [2.2, 0.6, 0.9]], [[3.9, 1.75, 0], [5.2, 0.5, 0.9]],
  [[-3.25, 1.75, 0], [-2.1, 0.85, 0.9]], [[-4.2, 1.75, 0], [-3.9, 1.15, 0.9]], [[-2.3, 1.75, 0], [-0.4, 0.55, 0.9]],
  [[1, 2.35, -0.1], [1.75, 1.5, 1.9]], [[-0.6, 2.35, 0.2], [-0.4, 1.4, 2.5]],
  [[3.3, -6.6, 0], [1.3, -11.2, 0.9]], [[1, -5.85, 0], [-2.6, -8.9, 0.9]], [[3, -4.6, 0], [1.2, -9.2, 0.9]], [[2.7, -1.6, 0], [3, -4, 0.7]], [[5, 0, 0.4], [5.2, -1.5, 1.2]],
  [[0.75, -1, 0.5], [-0.45, -3.7, 1.25]], [[0.35, 0.4, 0.5], [0.6, -1, 1.25]], [[-1.6, -1.4, 0], [-3.3, -3.3, 0.6]], [[-4.3, -0.2, 0.4], [-4.9, -1.4, 1.2]], [[-0.4, -2.6, 0], [-2.9, -6, 0.6]], [[0.9, -4.7, 0.4], [-2.2, -7.9, 1.2]], [[2.6, -5.2, 0.5], [1.2, -9.6, 1.2]],
  [[-4.3, 4.3, 0], [-1.5, 3.8, 0.4]], [[-5.1, 6.1, 0.5], [-4.3, 5.4, 1.25]], [[-1.95, 2.75, 0.4], [0.7, 1.1, 1.3]], [[4.5, 4.5, -0.3], [4.6, 3.6, 0.4]], [[4.6, 5.6, 0.3], [4.4, 6.8, 1.25]],
  [[-4.65, 9, 0], [-3, 9.8, -0.5]], [[-4.6, 6.2, 0], [-2.7, 6.2, -0.4]], [[-4.65, 12, 0], [-3.2, 13, -0.5]], [[-5.3, -5, -0.8], [-7, -5.4, -2]], [[-4.75, 2.3, -0.4], [-3.4, 2.7, -2]],
  [[0.5, 8.2, -0.2], [1.6, 8.8, 1.6]], [[2.1, 9.5, -0.9], [3.4, 10.4, 0.2]], [[4.2, 5.6, -3], [5.6, 6.2, -4]], [[4.2, -5.6, -3.4], [5, -7, -6]],
  [[1.8, 6.9, 0.7], [1.6, 6.6, 3.4]], [[7.4, 7.7, -1], [9.4, 8.6, 0]], [[-7.2, 7.4, -1.4], [-8.4, 7.8, -1.8]],
  [[9.6, 5.6, 0], [11.4, 5.6, 0]], [[9.6, 3.4, 0], [11.4, 3.2, 0]], [[6.4, 5, 0], [6.2, 4.7, 0.2]], [[6.4, 3.9, 0], [6.1, 3.2, 0.2]],
];
const heartFit = warpTo(HEART_FIT);

const heart: SceneBuilder = (k) => {
  k.view([0.05, 0.1, 1], 1.02);
  // Con el corazón real, conductos, vasos y recorridos pasan por la misma deformación y siguen sus cavidades.
  const real = k.real;
  const P = (p: V3): V3 => (real ? heartFit(p) : p);
  const R = real ? 1.28 : 1;
  const LV = [cap([2.3, 0.9, 0], [3.3, -5.4, 0], 2.85, 1.25)];
  const RV = [cap([-2.4, 0.5, 0], [1, -4.9, 0], 2.5, 0.95), ell([-0.5, 1, 0.1], [1.4, 1.5, 1.6])];
  const RA = [ell([-4.3, 4.3, 0], [2.3, 2.6, 2.2])];
  const LA = [ell([4.5, 4.5, -0.3], [2.5, 1.9, 2.1])];
  const mitral = cap([3.1, 3.6, 0], [2.7, 1.2, 0], 0.98);
  const tricuspid = cap([-3.5, 3.4, 0], [-3, 1, 0], 1.05);
  const aortic = cap([1.1, 0.8, 0], [0.75, 4, 0], 0.78);
  const pulmonic = cap([-0.7, 0.6, 0.1], [-0.55, 3.8, 0.2], 0.78);
  if (real) {
    const cut = (c: number): [number, number] => [c, c];
    k.model('leftVentricle', 'heart.leftVentricle', 0xa8403a, { tones: cut(0xc4685c) });
    k.model('rightVentricle', 'heart.rightVentricle', 0xb8544c, { tones: cut(0xcf7a6c) });
    k.model('rightAtrium', 'heart.rightAtrium', 0xc87a70, { tones: cut(0xdda094) });
    k.model('leftAtrium', 'heart.leftAtrium', 0xc87a70, { tones: cut(0xdda094) });
    k.model('papillary', 'heart.papillary', 0xc06056);
    k.model('coronaries', 'heart.coronaries', 0xd8922f);
    // Cuerdas tendinosas: de la punta de cada papilar al borde de la valva.
    const cords: V3[][] = [];
    for (const [tip, l] of [[[2.9, -3, 1.1], [[2.5, 0, 1], [3.2, -0.1, 1], [4, -0.1, 1], [4.7, 0, 1]]], [[1.6, -3.7, 0.7], [[2.4, 0, 0.7], [3, -0.1, 0.7], [3.9, -0.1, 0.7]]], [[-3.55, -2.7, 1.2], [[-3.4, 0.5, 1], [-2.6, 0.3, 1], [-1.8, 0.2, 1], [-1.1, 0.1, 1]]]] as Array<[V3, V3[]]>) for (const e of l) cords.push([tip, [(tip[0] + e[0]) / 2, (tip[1] + e[1]) / 2 - 0.05, (tip[2] + e[2]) / 2], e]);
    k.tubes('chordae', cords.map((pts) => ({ pts, r: 0.05 })), 0xf5ead8, { hit: false, radial: 5 });
    k.part('chordae').hit.push(cap([2.9, -2.9, 1.1], [3.1, -1, 1], 0.2), cap([-3.5, -2.6, 1.1], [-2.6, -0.8, 1], 0.2));
  } else {
    chamber(k, 'leftVentricle', LV, 0.95, 0xb6413f, { z: 0.25, holes: [mitral, aortic], cell: 0.2, stripes: 5, stripeAxis: 1 });
    chamber(k, 'rightVentricle', RV, 0.42, 0xc85a55, { z: 0.25, holes: [tricuspid, pulmonic], minus: LV, cell: 0.17, stripes: 5, stripeAxis: 1 });
    chamber(k, 'rightAtrium', RA, 0.3, 0xd9837b, { z: 0.35, holes: [tricuspid, cap([-4.6, 6, 0], [-4.7, 9, 0], 0.85), cap([-4.7, 2.6, -0.4], [-5.2, 0, -0.6], 0.85)], minus: RV, cell: 0.16 });
    chamber(k, 'leftAtrium', LA, 0.32, 0xd9837b, { z: 0.35, holes: [mitral, cap([6, 5, 0], [9, 5.6, 0], 0.55), cap([6, 3.9, 0], [9, 3.4, 0], 0.55)], minus: LV, cell: 0.16 });
    for (const [x, y, a] of [[2.2, -2.6, 0.25], [3.9, -2.7, -0.25], [-1.6, -1.6, 0.3], [-0.3, -2.9, 0.1]]) k.blob('papillary', { add: [cap([x, y - 1, -0.4], [x + a, y + 0.35, -0.2], 0.42, 0.24)] }, 0xc8625a, { cell: 0.1 });
    k.tubes('chordae', [[2.45, -2.2, 2.2, 0.9], [2.45, -2.2, 2.6, 0.7], [3.65, -2.3, 3.7, 0.9], [3.65, -2.3, 3.2, 0.7], [-1.3, -1.2, -2.3, 0.7], [-1.3, -1.2, -2.9, 0.6], [-0.2, -2.5, -2.1, 0.5]].map(([a, b, c, d]) => ({ pts: [[a, b, -0.2], [c, d, 0]] as V3[], r: 0.045 })), 0xf5ead8, { hit: false, radial: 5 });
    k.part('chordae').hit.push(cap([2.4, -2, -0.1], [2.5, 0.7, 0], 0.15));
  }
  // Grandes vasos abiertos por delante.
  const aortaP: V3[] = [[1.05, 1.5, -0.1], [0.75, 3.6, -0.1], [0.3, 6, 0], [0.5, 8.2, -0.2], [2.1, 9.5, -0.9], [3.9, 8.6, -2], [4.2, 5.6, -3], [4.2, 0, -3.4], [4.2, -5.6, -3.4]].map((p) => P(p as V3));
  k.mesh('aorta', k.own(openTube(aortaP, (t) => R * (1.05 - 0.15 * t), 0.2, { gap: 2.2, open: [0, 0.1, 1], seg: 80 })), 0xd8423c);
  k.part('aorta').hit.push(cap(P([0.4, 5, 0]), P([0.5, 8.2, -0.2]), R), cap(P([2, 9.4, -0.9]), P([3.6, 8.8, -1.7]), R));
  k.tubes('aorta', [[0.6, 9.2, 0.2, 11.6], [1.7, 10, 1.5, 12], [2.8, 9.9, 3.2, 12]].map(([a, b, c, d]) => ({ pts: ([[a, b, -0.7], [c, d, -0.7]] as V3[]).map(P), r: 0.4 * R })), 0xd8423c, { hit: false });
  const pulP: V3[] = [[-0.65, 1.4, 0.3], [-0.5, 3.6, 0.7], [0.4, 5.6, 1.1], [1.8, 6.9, 0.7], [4.4, 7.4, -0.6], [7.4, 7.7, -1]].map((p) => P(p as V3));
  k.mesh('pulmonaryTrunk', k.own(openTube(pulP, (t) => (real ? 1.1 : 0.98) - 0.3 * t, 0.17, { gap: 2.2, open: [0, 0.1, 1], seg: 60 })), 0x9d4760);
  k.tube('pulmonaryTrunk', ([[1.2, 6.7, -0.5], [-1, 7, -1.4], [-4, 7.2, -1.6], [-7.2, 7.4, -1.4]] as V3[]).map(P), 0.62 * R, 0x9d4760, { hit: true });
  k.part('pulmonaryTrunk').hit.push(cap(P([-0.5, 3.6, 0.7]), P([1.8, 6.9, 0.7]), 0.9));
  k.mesh('venaCavaH', k.own(openTube(([[-4.65, 12, 0], [-4.65, 9, 0], [-4.6, 6.2, 0]] as V3[]).map(P), R, 0.16, { gap: 2.1, seg: 18 })), 0x87394f);
  k.mesh('venaCavaH', k.own(openTube(([[-5.3, -5, -0.8], [-5.2, -1.5, -0.7], [-4.75, 2.3, -0.4]] as V3[]).map(P), R, 0.16, { gap: 2.1, seg: 18 })), 0x87394f);
  k.part('venaCavaH').hit.push(cap(P([-4.65, 12, 0]), P([-4.6, 7, 0]), R), cap(P([-5.3, -5, -0.8]), P([-5, 1, -0.6]), R));
  for (const [y0, y1] of [[5, 5.6], [3.9, 3.4]]) k.mesh('pulmonaryVeinsH', k.own(openTube(([[9.6, y1, 0], [8, y1 - (y1 - y0) * 0.3, 0], [6.4, y0, 0]] as V3[]).map(P), 0.62 * R, 0.12, { gap: 2, seg: 14 })), 0xe06a5c);
  k.part('pulmonaryVeinsH').hit.push(cap(P([9.4, 5.5, 0]), P([7, 5.1, 0]), 0.6), cap(P([9.4, 3.5, 0]), P([7, 3.8, 0]), 0.6));
  if (!real) k.tubes('coronaries', [
    { pts: [[1.5, 3, -2.5], [2.6, 0.4, -3], [3, -3, -2.4], [3.4, -5.6, -1.4]], r: 0.16 }, { pts: [[5, 2.4, -1.6], [5.6, 0, -1.2], [5, -3, -1]], r: 0.14 }, { pts: [[-1.2, 2.6, -2.2], [-4.6, 1.8, -1.4], [-4.4, -0.6, -1.4], [-1.6, -4, -1.3]], r: 0.15 },
  ], 0xf2a33c);
  // Válvulas: dos valvas visibles en el corte, articuladas en el anillo.
  const valve = (id: string, c0: V3, w0: number, L0: number, dir: number, wr: number, color = 0xf3dcc8) => {
    const c = P(c0);
    const [w, L] = real ? [wr, (L0 / w0) * wr] : [w0, L0];
    const m = [-1, 1].map((s) => {
      const g = new THREE.Group();
      g.position.set(c[0] + s * w, c[1], c[2]);
      k.part(id).group.add(g);
      k.mesh(id, sphere(k.q), color, { into: g, at: [-s * L * 0.5, 0, 0], scale: [L * 0.54, 0.085, 0.75] });
      return { g, s };
    });
    k.part(id).hit.push(ell(c, [w, 0.35, 0.8]));
    return (open: number) => { for (const { g, s } of m) g.rotation.z = -s * dir * (0.28 + 1.12 * open); };
  };
  const vm = valve('mitralValve', [2.95, 1.75, -0.2], 0.95, 1.02, -1, 1.5);
  const vt = valve('tricuspidValve', [-3.25, 1.75, -0.2], 1, 1.08, -1, 1.7);
  const va = valve('aorticValve', [1, 2.35, -0.1], 0.82, 0.86, 1, 1.05);
  const vp = valve('pulmonaryValve', [-0.6, 2.35, 0.2], 0.78, 0.82, 1, 0.9);
  // Sistema de conducción.
  k.ball('sinusNode', P([-5.1, 6.1, 0.5]), [0.36, 0.5, 0.25], 0xffdf5a);
  k.ball('avNode', P([-1.95, 2.75, 0.4]), [0.32, 0.3, 0.25], 0xffdf5a);
  const inter: V3[][] = [[[-5.1, 6.1, 0.5], [-3.6, 6, 0.4], [-2.2, 4.4, 0.4], [-1.95, 2.75, 0.4]], [[-5.1, 6.1, 0.5], [-5.7, 4, 0.4], [-4, 2.6, 0.4], [-1.95, 2.75, 0.4]]].map((l) => l.map((p) => P(p as V3)));
  const bach: V3[] = [[-5.1, 6.1, 0.5], [-1.5, 6.6, 0.1], [2.4, 5.8, 0.2], [4.6, 5.6, 0.3]].map((p) => P(p as V3));
  k.tubes('internodal', [...inter, bach].map((pts) => ({ pts, r: 0.075 })), 0xf5cf4e);
  const his: V3[] = [[-1.95, 2.75, 0.4], [-0.6, 1.6, 0.45], [0.35, 0.4, 0.5], [0.75, -1, 0.5]].map((p) => P(p as V3));
  k.tube('hisBundle', his, 0.12, 0xffdf5a);
  const lb: V3[][] = [[[0.35, 0.4, 0.5], [0.9, -1.8, 0.5], [1.7, -4.2, 0.5], [2.6, -5.2, 0.5]], [[0.35, 0.4, 0.5], [0.3, -1.6, 0.5], [0.8, -3.6, 0.5], [0.9, -4.7, 0.4]]].map((l) => l.map((p) => P(p as V3)));
  const pk: V3[][] = [[[2.6, -5.2, 0.5], [4, -5, 0.45], [4.9, -2.6, 0.45], [5, 0, 0.4]], [[2.6, -5.2, 0.5], [3.3, -5.9, 0.4], [4.3, -4.4, 0.4]], [[0.9, -4.7, 0.4], [-0.6, -3.9, 0.45], [-2.6, -1.9, 0.4], [-4.3, -0.2, 0.4]], [[0.9, -4.7, 0.4], [0, -4.4, 0.4], [-1.4, -3, 0.4]]].map((l) => l.map((p) => P(p as V3)));
  k.tubes('purkinje', [...lb, ...pk].map((pts, i) => ({ pts, r: i < 2 ? 0.095 : 0.06 })), 0xf5cf4e);
  const roads = [{ p: path(inter[0]), a: 0.0, b: 0.075 }, { p: path(inter[1]), a: 0.0, b: 0.08 }, { p: path(bach), a: 0.0, b: 0.08 }, { p: path(his), a: 0.15, b: 0.18 }, ...lb.map((q) => ({ p: path(q), a: 0.17, b: 0.21 })), ...pk.map((q) => ({ p: path(q), a: 0.21, b: 0.27 }))];
  const pulse = k.swarm('impulse', roads.length * 4, 0xffffff, { r: 0.17, exact: true, glow: 0.9 });
  k.part('impulse', { fixed: true, hit: [ell(P([-5.1, 6.1, 0.6]), 0.05)] });
  const rp = path(([[-4.65, 13, 0], [-4.6, 8, 0], [-4.4, 4.6, 0], [-3.2, 2, 0], [-1.6, -1.4, 0], [-0.4, -2.6, 0], [-0.6, 1, 0.2], [-0.5, 3.6, 0.5], [0.8, 6, 0.7], [4.4, 7.4, -0.6], [8, 7.8, -1]] as V3[]).map(P));
  const rp2 = path(([[-5.3, -6, -0.8], [-5.2, -1.5, -0.7], [-4.5, 3.6, 0], [-3.2, 2, 0], [-1.8, -1.2, 0], [-0.4, -2.6, 0], [-0.7, 1, 0.2], [-0.5, 3.6, 0.5], [0.8, 6, 0.7], [-1, 7, -1.2], [-7.6, 7.4, -1.4]] as V3[]).map(P));
  const lp = path(([[10, 5.6, 0], [7, 5.1, 0], [4.6, 4.6, 0], [2.9, 1.8, 0], [2.7, -1.6, 0], [3, -3.2, 0], [1.4, -0.4, 0], [0.8, 3.4, 0], [0.4, 7.6, 0], [2.6, 9.3, -1], [4.2, 6, -2.8]] as V3[]).map(P));
  const lp2 = path(([[10, 3.3, 0], [7, 3.8, 0], [4.6, 4.2, 0], [3, 1.8, 0], [3.2, -1.8, 0], [2.8, -3, 0], [1.2, -0.2, 0], [0.75, 3.6, 0], [0.4, 7.4, 0], [1.6, 10, -0.7], [1.5, 12.2, -0.7]] as V3[]).map(P));
  const cells = k.swarm('bloodH', 120, 0xffffff, { geo: rbcGeometry(k.q) });
  k.part('bloodH', { fixed: true, hit: [ell(P([2.8, -1.4, 0]), [0.7, 1, 0.4])] });
  // En la sístole la sangre pasa de venas a aurículas y de ventrículos a arterias; en la diástole, de aurícula a ventrículo y de arteria a los órganos.
  const U = [0, 0.2, 0.46, 0.76, 1];
  const v = new THREE.Vector3();
  const wall = (id: string, b0: V3, vol: number, ref: number, amt: number) => {
    const base = P(b0);
    const q = Math.cbrt(clamp01(vol / ref) * 0.999 + 0.001);
    const g = k.parts.get(id)!.group;
    const s = 1 - (1 - q) * amt;
    g.scale.set(s, 1 - (1 - q) * amt * 0.55, 1);
    g.position.set(base[0] * (1 - g.scale.x), base[1] * (1 - g.scale.y), 0);
  };
  return (f) => {
    const s = f.s as HeartState | null;
    const V = s?.v ?? [38, 118, 62, 120, 42, 120, 132, 590];
    const q = s?.q ?? [40, 0, 0, 0, 40, 0, 0, 0];
    wall('rightAtrium', [-3.4, 2.2, 0], V[0], 60, 0.7);
    wall('leftAtrium', [3.2, 2.2, 0], V[4], 66, 0.7);
    wall('leftVentricle', [1.8, 1.9, 0], V[5], 122, 0.72);
    wall('rightVentricle', [0.2, 1.9, 0], V[1], 122, 0.72);
    k.parts.get('papillary')!.group.scale.y = 0.86 + 0.14 * clamp01(V[5] / 122);
    vt(ease(q[0] / 70)); vp(ease(q[1] / 60)); vm(ease(q[4] / 70)); va(ease(q[5] / 60));
    const hr = Number(s?.p.heartRate ?? 70);
    const time = mod1(s?.ph ?? 0.6) * (60 / hr);
    let n = 0;
    for (const r of roads) for (let j = 0; j < 4; j++) { const u = (time - r.a) / (r.b - r.a) - j * 0.12; if (s && u > 0 && u < 1) { r.p(u, v); pulse.set(n++, v.x, v.y, v.z + 0.12, 1 - j * 0.2); } else pulse.hide(n++); }
    if (s && time > 0.075 && time < 0.16) { const n0 = P([-1.95, 2.75, 0.75]); pulse.set(0, n0[0], n0[1], n0[2], 1.5); };
    const g = mod1((s?.ph ?? 0.6) - 0.24);
    const W = Math.floor((s?.ph ?? 0.6) - 0.24) * 2 + ease(g / 0.34) + ease((g - 0.38) / 0.55);
    for (let i = 0; i < cells.n; i++) {
      const right = i % 2 === 0;
      const lag = ((i * 0.618) % 1) * 0.9;
      const w = (((W + 2 * (Math.floor(i / 2) % 2) + lag) % 4) + 4) % 4;
      const sg = Math.floor(w);
      const u = U[sg] + (U[sg + 1] - U[sg]) * (w - sg);
      (right ? (i % 4 ? rp : rp2) : i % 4 === 1 ? lp : lp2)(u, v);
      const wide = u > 0.28 && u < 0.62 ? 0.75 * R : 0.42 * R;
      cells.set(i, v.x + Math.sin(i * 2.4) * wide, v.y + Math.cos(i * 1.9) * wide * 0.7, v.z + 0.15 * Math.sin(i), 0.24 * R * Math.min(1, u * 9, (1 - u) * 9), i, i * 2, 0.5);
      cells.color(i, right ? bloodColor(0.7) : bloodColor(0.98));
    }
  };
};

const circuit: SceneBuilder = (k) => {
  k.view([0, 0.12, 1], 1.02);
  chamber(k, 'leftHeart', [cap([1.7, 0.9, 0], [1.3, -2.1, 0], 1.75, 0.9), ell([1.9, 2.1, 0], [1.5, 1, 1.1])], 0.4, 0xc2413f, { z: 0.35, cell: 0.14 });
  chamber(k, 'rightHeart', [cap([-1.7, 0.7, 0], [-0.7, -2, 0], 1.6, 0.8), ell([-1.9, 2, 0], [1.5, 1, 1.1])], 0.22, 0xa34a60, { z: 0.35, cell: 0.13, minus: [cap([1.7, 0.9, 0], [1.3, -2.1, 0], 1.75, 0.9)] });
  const RED = 0xe0504a;
  const DARK = 0x93405a;
  // Red capilar: ramas paralelas entre arteriola y vénula.
  const net = (id: string, y: number, w: number, h: number, up: boolean) => {
    const list: Array<{ pts: V3[]; r: number }> = [];
    for (let i = 0; i < 7; i++) list.push({ pts: Array.from({ length: 9 }, (_, j): V3 => { const t = j / 8; const b = Math.sin(t * Math.PI); return [w * (up ? -1 : 1) * (1 - 2 * t), y + (i - 3) * h * b * 0.33 + 0.12 * Math.sin(j * 2 + i * 1.4) * b, 0.3 * Math.sin(i * 2.2 + j) * b]; }), r: 0.13 });
    k.tubes(id, list, 0xc7505a, { op: 0.8 });
    return list.map((l) => path(l.pts));
  };
  const lung = net('pulmonaryCapillaries', 8, 2.7, 1.5, true);
  const body = net('systemicCapillaries', -8.4, 3.4, 1.7, false);
  for (const s of [-1, 1]) k.blob('lungsC', { add: [ell([s * 2.4, 8.1, -0.6], [2.1, 2.9, 1.7]), ell([s * 2, 10, -0.8], [1.3, 1.6, 1.1])], blend: 0.6 }, 0xf0b0a8, { ghost: true, op: 0.7, cell: 0.22 });
  k.blob('organsC', { add: [ell([0, -8.4, -0.4], [5, 2.6, 1.8])] }, 0xf2c79a, { ghost: true, op: 0.6, cell: 0.3 });
  const T = (id: string, pts: V3[], r: number, color: number) => { k.part(id, { fixed: false }); k.mesh(id, k.own(openTube(pts, r, 0.13, { gap: 2.3, seg: pts.length * 9, open: [0, 0, 1] })), color); for (let i = 0; i < pts.length - 1; i++) k.part(id).hit.push(cap(pts[i], pts[i + 1], r)); return pts; };
  const ao = T('aortaC', [[1.4, 1.8, 0.4], [1, 4.2, 0.4], [3, 5.6, 0.2], [5.6, 4.6, 0], [6.2, 2, 0]], 0.72, RED);
  const sa = T('systemicArteries', [[6.2, 2, 0], [6.4, -2, 0], [6, -6, 0], [3.4, -8.4, 0]], 0.62, RED);
  const sv = T('systemicVeins', [[-3.4, -8.4, 0], [-6, -6, 0], [-6.4, -1, 0], [-5, 2.4, 0], [-2.4, 2.2, 0.3]], 0.72, DARK);
  const pa = T('pulmonaryArteries', [[-0.9, 1.6, 0.5], [-1, 3.6, 0.9], [0.1, 5.2, 0.9], [2.6, 6.3, 0.4], [2.9, 8, 0]], 0.56, DARK);
  const pv = T('pulmonaryVeins', [[-2.9, 8, 0], [-4.4, 6.6, -1], [-1, 5, -1.6], [3.4, 3.8, -1], [2.7, 2.4, 0]], 0.56, RED);
  const legs = [path(ao), path(sa), body, path(sv), path([[-2.4, 2.2, 0.3], [-1.8, 0, 0.3], [-1, -1.4, 0.3], [-1.1, 0.4, 0.4], [-0.9, 1.6, 0.5]]), path(pa), lung, path([...pv, [1.9, 0.2, 0.3], [1.5, -1.6, 0.3], [1.4, 0.2, 0.4], [1.4, 1.8, 0.4]])];
  const cells = k.swarm('bloodC', 170, 0xffffff, { geo: rbcGeometry(k.q) });
  k.part('bloodC', { fixed: true, hit: [ell([6.3, 0, 0.3], [0.4, 0.6, 0.3])] });
  const tag = k.swarm('tracer', 1, 0xffffff, { r: 0.42, exact: true, glow: 0.6 });
  k.part('tracer', { fixed: true });
  const v = new THREE.Vector3();
  const at = (w: number, i: number) => { const s = Math.floor(w) % 8; const l = legs[s]; (Array.isArray(l) ? l[i % l.length] : l)(w - Math.floor(w), v); return s; };
  return (f) => {
    const s = f.s as HeartState | null;
    const c = (s?.circ ?? 0) * 8;
    const P = s ? heartPressures(s) : null;
    for (let i = 0; i < cells.n; i++) {
      const w = (((c + (i / cells.n) * 8) % 8) + 8) % 8;
      const g = at(w, i);
      const sp = g === 2 || g === 6 ? 0.02 : 0.34;
      cells.set(i, v.x + Math.sin(i * 2.4) * sp, v.y + Math.cos(i * 1.7) * sp, v.z + Math.sin(i * 3.3) * sp * 0.6, g === 2 || g === 6 ? 0.17 : 0.24, i, i * 2, 0.4);
      const x = w - g;
      cells.color(i, bloodColor(g < 2 ? 0.98 : g === 2 ? 0.98 - 0.25 * x : g < 6 ? 0.73 : g === 6 ? 0.73 + 0.25 * x : 0.98));
    }
    at(((c % 8) + 8) % 8, 0);
    tag.set(0, v.x, v.y, v.z + 0.6, 1);
    const beat = P ? clamp01((P[5] - 5) / 110) : 0;
    k.parts.get('leftHeart')!.group.scale.set(1 - 0.09 * beat, 1 - 0.06 * beat, 1);
    k.parts.get('rightHeart')!.group.scale.set(1 - 0.08 * beat, 1 - 0.06 * beat, 1);
  };
};

// ── Sangre ───────────────────────────────────────────────────────────────────────────────────────────────────────────
/** Leucocito: citoplasma translúcido y núcleo según el tipo. */
export function leukocyte(k: Kit, part: string, kind: 'neutrophil' | 'lymphocyte' | 'monocyte' | 'eosinophil', r: number, into: THREE.Object3D): void {
  k.mesh(part, sphere(k.q), COL.wbc, { ghost: true, op: 0.85, scale: r, into });
  const nu = 0x6f5fc4;
  if (kind === 'lymphocyte') k.mesh(part, sphere(k.q), nu, { scale: r * 0.76, into });
  else if (kind === 'monocyte') k.blob(part, { add: [ell([-0.25 * r, 0.1 * r, 0], 0.42 * r), ell([0.25 * r, 0.12 * r, 0], 0.42 * r)], cut: [ell([0, -0.35 * r, 0.1 * r], 0.32 * r)], blend: 0.1 * r }, nu, { cell: r / 11, into, name: 'mono' });
  else for (const [x, y, z] of kind === 'eosinophil' ? [[-0.32, 0.1, 0.1], [0.32, 0.05, 0.1]] : [[-0.42, 0.15, 0.1], [0, 0.38, 0.2], [0.4, 0.1, 0.1], [0.12, -0.32, 0.2]]) k.mesh(part, sphere(k.q), nu, { at: [x * r, y * r, z * r], scale: r * (kind === 'eosinophil' ? 0.33 : 0.27), into });
  const g = k.swarm(part, 26, kind === 'eosinophil' ? 0xff8a6a : 0xc7b3f0, { r: r * 0.06, exact: true, into });
  for (let i = 0; i < 26; i++) { const a = i * 2.4; const y = 1 - (2 * (i + 0.5)) / 26; const q = Math.sqrt(1 - y * y); g.set(i, Math.cos(a) * q * r * 0.78, y * r * 0.78, Math.sin(a) * q * r * 0.78); }
}
/** Plaqueta: disco pequeño con gránulos. */
export const plateletGeometry = (q: Kit['q']) => cachedGeometry(`plt:${q}`, () => { const g = new THREE.SphereGeometry(1, 10, 8); g.scale(1, 0.42, 1); return g; });

const bloodFlow: SceneBuilder = (k) => {
  k.view([0.04, 0.2, 1], 1.06);
  const way: V3[] = [[-13, 0.4, 0], [-5, -0.2, 0], [4, 0.3, 0], [13, -0.2, 0]];
  k.part('vesselB', { fixed: true });
  k.mesh('vesselB', k.own(openTube(way, 4.3, 0.5, { gap: 2.8, open: [0, 0.2, 1], seg: 44, radial: 34 })), 0xe2706c);
  k.part('vesselB').hit.push(cap([-9, 4, -1], [-3, 4, -1], 0.5));
  const at = path(way);
  k.part('plasma', { fixed: true, hit: [ell([7.5, -2.6, 1], [1, 0.7, 0.8])], anchor: [7.5, -2.6, 1.6] });
  const pl = k.swarm('plasma', 110, 0xffe6a8, { r: 0.09 });
  const rnd = decor(12);
  const lane = Array.from({ length: 130 }, (): V3 => { const a = rnd() * TAU; const r = Math.sqrt(rnd()); return [Math.cos(a) * r, -Math.abs(Math.sin(a)) * r + 0.25, rnd() * TAU]; });
  const red = k.swarm('erythrocytes', 96, 0xffffff, { geo: rbcGeometry(k.q) });
  k.part('erythrocytes').hit.push(ell([-1.4, 0.4, 0.8], [1, 0.7, 0.5]));
  const wb = (['neutrophil', 'lymphocyte', 'monocyte', 'eosinophil'] as const).map((t, i) => { const g = new THREE.Group(); k.part('leukocytes').group.add(g); leukocyte(k, 'leukocytes', t, [1.2, 0.85, 1.4, 1.2][i], g); return g; });
  k.part('leukocytes').hit.push(ell([3, 1.7, 1.2], 1.2));
  const pt = k.swarm('plateletsB', 26, 0xf3cfa9, { geo: plateletGeometry(k.q) });
  k.part('plateletsB').hit.push(ell([-6.5, -2, 1.2], 0.5));
  // Médula ósea: eritroblastos que pierden el núcleo y salen como reticulocitos.
  k.part('marrowCell', { fixed: true, hit: [ell([-10, -7, 0.5], [2.4, 1.6, 1.2])] });
  k.blob('boneMarrow', { add: [ell([0, -7.4, -0.8], [12.5, 2.5, 2])], relief: (x, y) => 0.2 * Math.sin(x * 1.4) * Math.cos(y * 2) }, 0xf2dfb0, { cell: 0.35, ghost: true, op: 0.9 });
  const stages = [0x8d7fd6, 0xa06fb0, 0xb45f80, 0xc94f55, 0xd9413d];
  const cr = k.swarm('marrowCell', 15, 0xffffff, { geo: dot(k.q), exact: true });
  const nu = k.swarm('marrowCell', 15, 0x5846a8, { geo: dot(k.q), exact: true });
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as BloodState | null;
    const ht = s?.ht ?? 45;
    const r = Number(s?.p.vesselRadius ?? 1);
    for (const id of ['vesselB']) k.parts.get(id)!.group.scale.set(1, r, r);
    const flow = (s?.flow ?? 0) * 0.16;
    const n = Math.round(red.n * clamp01(ht / 65));
    const put = (u0: number, q: V3, w: number) => { at(mod1(u0 + flow * (1.25 - 0.9 * w * w)), v); return [v.x, v.y + q[0] * 3.3 * r, v.z + q[1] * 3.3 * r] as V3; };
    for (let i = 0; i < red.n; i++) { if (i >= n) { red.hide(i); continue; } const q = lane[i]; const p = put((i * 0.618) % 1, q, Math.hypot(q[0], q[1])); red.set(i, ...p, 0.86, q[2] + flow * 9, q[2] * 2 + flow * 5, 0.4); red.color(i, bloodColor(0.95)); }
    for (let i = 0; i < pt.n; i++) { const q = lane[i + 20]; const m = 0.92 / Math.max(0.3, Math.hypot(q[0], q[1])); const p = put(i / pt.n, [q[0] * m, q[1] * m, 0], 0.9); pt.set(i, ...p, 0.36, q[2] + flow * 6, 0, q[2]); }
    for (let i = 0; i < pl.n; i++) { const q = lane[i]; const p = put((i * 0.7549 + 0.2) % 1, q, Math.hypot(q[0], q[1])); pl.set(i, ...p, 1); }
    wb.forEach((g, i) => { const p = put(0.12 + i * 0.25, [[0.35, 0.3, 0], [-0.45, 0.35, 0], [0.1, 0.35, 0], [-0.4, 0.2, 0]][i] as V3, 0.75); g.position.set(...p); g.rotation.set(flow * 4 + i, flow * 3, i); });
    const e = Math.min(1.6, s?.epo ?? 1);
    for (let i = 0; i < 15; i++) {
      if (i / 15 > e / 1.3) { cr.hide(i); nu.hide(i); continue; }
      const u = mod1((s?.made ?? 0) * 0.07 + i / 15);
      const c = Math.min(4, Math.floor(u * 5));
      const x = -11 + u * 21;
      const y = -7.4 + Math.sin(i * 2.1) * 0.7 + (u > 0.9 ? (u - 0.9) * 34 : 0);
      const R = 1.05 - 0.28 * u;
      cr.set(i, x, y, 0.9, [R, R * (u > 0.8 ? 0.62 : 1), R]);
      cr.color(i, mix(stages[c], stages[Math.min(4, c + 1)], u * 5 - c));
      // El núcleo se condensa y se expulsa antes de salir a la sangre.
      if (u < 0.8) nu.set(i, x + (u > 0.66 ? (u - 0.66) * 9 : 0), y + 0.1, 1.5 + (u > 0.66 ? 0.5 : 0), 0.62 * (1 - 0.62 * u)); else nu.hide(i);
    }
  };
};

const clot: SceneBuilder = (k) => {
  k.view([0.05, 0.36, 1], 1.02);
  const LONG: V3[] = [[-12, 0, 0], [-4, 0, 0], [4, 0, 0], [12, 0, 0]];
  k.part('smoothMuscleV', { fixed: true });
  const tear = [ell([0.2, 3.9, 1.4], [1.9, 1.6, 2])];
  const tube = (r: number, w: number, id: string, color: number, cellS: number) => {
    const inner = r - w;
    k.part(id, { fixed: true });
    k.blob(id, { add: [cap([-12.5, 0, 0], [12.5, 0, 0], r)], cut: tear, cutBlend: 0.2, shape: (d, x, y, z) => { const q = Math.hypot(y, z); return Math.max(d, inner - q, Math.abs(x) - 11.5, z - 1.4 + y * 0.35); } }, color, { cell: cellS, hit: false, stripes: id === 'smoothMuscleV' ? 5 : undefined, stripeAxis: 0 });
  };
  tube(4.2, 0.62, 'smoothMuscleV', 0xd7736c, 0.24);
  tube(3.58, 0.34, 'collagenC', 0xf5e6c4, 0.18);
  tube(3.24, 0.3, 'endotheliumC', 0xf0a59c, 0.17);
  k.part('smoothMuscleV').hit.push(cap([-9, 3.9, -0.6], [-4, 3.9, -0.6], 0.35));
  k.part('collagenC').hit.push(cap([4, 3.3, -0.6], [9, 3.3, -0.6], 0.2));
  k.part('endotheliumC').hit.push(cap([-9, -3.1, 0], [-3, -3.1, 0], 0.2));
  k.part('vesselTear', { fixed: true, hit: [ell([0.2, 3.6, 0.6], [1.6, 0.7, 0.9])], anchor: [0.2, 3.9, 1] });
  const at = path(LONG);
  const rbc = redCells(k, 'redCellsC', 40, at, 0.8, 2.1);
  k.part('redCellsC').hit.push(ell([6, -0.6, 1], [1.2, 0.7, 0.6]));
  const leak = k.swarm('redCellsC', 16, COL.rbc, { geo: rbcGeometry(k.q) });
  const plug = k.swarm('plateletsC', 90, 0xf6c98e, { geo: cachedGeometry(`star:${k.q}`, () => { const g = new THREE.IcosahedronGeometry(1, 1); const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const m = 1 + 0.45 * Math.sin(p.getX(i) * 9) * Math.sin(p.getY(i) * 8 + p.getZ(i) * 7); p.setXYZ(i, p.getX(i) * m, p.getY(i) * m, p.getZ(i) * m); } g.computeVertexNormals(); return g; }), exact: true });
  const free = k.swarm('plateletsC', 16, 0xf3cfa9, { geo: plateletGeometry(k.q), exact: true });
  k.part('plateletsC').hit.push(ell([0.2, 3.2, 0.7], [1.5, 0.8, 0.8]));
  const F = 80;
  const fib = k.swarm('fibrin', F, 0xfff3cf, { geo: rodGeometry(), exact: true });
  k.part('fibrin').hit.push(ell([0.2, 2.5, 1.2], [1.8, 0.5, 0.7]));
  const rnd = decor(31);
  const spot = Array.from({ length: 90 }, (): V3 => { const a = rnd() * TAU; const r = Math.sqrt(rnd()); return [0.2 + Math.cos(a) * r * 1.8, 2.5 + rnd() * 1.6, 0.5 + Math.sin(a) * r * 1.1]; });
  const seg = Array.from({ length: F }, () => { const a = rnd() * TAU; const c = new THREE.Vector3(0.2 + (rnd() - 0.5) * 3.8, 2.1 + rnd() * 1.9, 0.6 + (rnd() - 0.5) * 2.2); const d = new THREE.Vector3(Math.cos(a), Math.sin(a) * 0.6, rnd() - 0.5).normalize().multiplyScalar(0.8 + rnd() * 1.1); return [c.clone().sub(d), c.clone().add(d)]; });
  return (f) => {
    const s = f.s as CoagState | null;
    const c = s?.constrict ?? 0;
    const q = 1 - 0.24 * c;
    for (const id of ['smoothMuscleV', 'collagenC', 'endotheliumC', 'vesselTear', 'plateletsC', 'fibrin']) k.parts.get(id)!.group.scale.set(1, q, q);
    rbc(f.t * 0.05, () => bloodColor(0.95));
    const keep = 1 - (s?.lysis ?? 0);
    const n = Math.round((s?.plug ?? 0) * 90 * keep);
    for (let i = 0; i < 90; i++) { const p = spot[i]; if (i < n) plug.set(i, p[0], p[1], p[2], 0.34, i, i * 2, 0); else plug.hide(i); }
    for (let i = 0; i < 16; i++) { const u = mod1(f.t * 0.05 + i / 16); at(u, V); const near = Math.max(0, 1 - Math.abs(V.x) / 5) * (s && s.plug < 0.9 ? 1 : 0.2); free.set(i, V.x, 1.7 + Math.sin(i * 2) * 0.7 + near * 0.9, 1 + Math.cos(i * 3) * 0.6, 0.34, u * 9, 0, i); }
    const m = Math.round((s?.fibrin ?? 0) * F * keep);
    for (let i = 0; i < F; i++) if (i < m) rodBetween(fib, i, seg[i][0], seg[i][1], 0.055); else fib.hide(i);
    const b = s?.bleed ?? 0;
    for (let i = 0; i < leak.n; i++) { const u = mod1(f.t * 0.3 + i / leak.n); if (s && i / leak.n < b * 1.4) leak.set(i, 0.2 + Math.sin(i * 2.4) * (0.7 + u), 2.4 * q + u * 5.5, 1 + Math.cos(i * 1.7) * 0.6, 0.62 * Math.min(1, u * 6, (1 - u) * 5), u * 5, i, 0); else leak.hide(i); }
  };
};
const V = new THREE.Vector3();

const vesselWall: SceneBuilder = (k) => {
  k.view([0.62, 0.3, 1]);
  // Arteria, capilar y vena en corte escalonado.
  const layer = (id: string, x: number, r: number, w: number, L: number, color: number, st = 0) => k.mesh(id, k.own(openTube([[x, 0, -L], [x, 0, L]], r, w, { gap: 1.2, open: [0.4, 1, 0.2], seg: 2, radial: 40 })), color, { stripes: st || undefined, stripeAxis: 2 });
  layer('tunicaExterna', -5, 3.2, 0.7, 3, 0xe9c7a6); layer('tunicaMedia', -5, 2.5, 1, 3.6, 0xd0615a, 9); layer('tunicaIntima', -5, 1.5, 0.22, 4.2, 0xf6b5aa);
  layer('tunicaExterna', 5, 3.2, 0.62, 3, 0xe9c7a6); layer('tunicaMedia', 5, 2.58, 0.34, 3.6, 0xc06a72, 9); layer('tunicaIntima', 5, 2.24, 0.18, 4.2, 0xe0a3a4);
  k.mesh('capillaryV', k.own(openTube([[0, -1, -4], [0.2, -1, 0], [0, -1, 4]], 0.7, 0.13, { gap: 1.6, open: [0.2, 1, 0.2], seg: 20 })), 0xe98a86);
  for (const s of [-1, 1]) k.blob('venousValve', { add: [ell([5 + s * 1.05, -0.3, 1.4], [1.05, 1.6, 0.12])], cut: [ell([5 + s * 0.9, -0.2, 0.9], [0.9, 1.4, 0.45])] }, 0xf7e3cf, { cell: 0.08, name: `v${s}` });
  k.part('arteryV', { fixed: true, hit: [ell([-5, 0, 4.2], [1.2, 1.2, 0.4])], anchor: [-5, -0.6, 4.2] });
  k.part('veinV', { fixed: true, hit: [ell([5, 0, 4.2], [2, 2, 0.4])], anchor: [5, -0.8, 4.2] });
  return () => {};
};

const erythrocyte: SceneBuilder = (k) => {
  k.view([0.3, 0.75, 1]);
  k.mesh('redMembrane', rbcGeometry(k.q), COL.rbc, { scale: 5, ghost: true, op: 0.95 });
  k.part('redMembrane').hit.push(ell([0, 0, 0], [5, 1.6, 5]));
  const g0 = new THREE.Group();
  k.part('hemoglobinG').group.add(g0);
  const n = 54;
  const a = k.swarm('hemoglobinG', n * 4, 0xd45a50, { r: 0.2, exact: true });
  let m = 0;
  for (let i = 0; i < n; i++) { const r = 4.4 * Math.sqrt((i + 0.5) / n); const t = i * 2.4; const h = 0.35 + 0.045 * r * r; const y = Math.sin(i * 5) * h * 0.8; for (const [x, z] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) { a.color(m, x ? 0xe0705f : 0xb84a58); a.set(m++, Math.cos(t) * r + x * 0.15, y, Math.sin(t) * r + z * 0.15); } }
  k.part('hemoglobinG').hit.push(ell([2, 0.3, 2], [1, 0.5, 1]));
  k.tubes('spectrin', Array.from({ length: 20 }, (_, i) => { const t = (i / 20) * TAU; return { pts: [[Math.cos(t) * 1.2, 0.5, Math.sin(t) * 1.2], [Math.cos(t + 0.3) * 3, 1.15, Math.sin(t + 0.3) * 3], [Math.cos(t) * 4.4, 1.25, Math.sin(t) * 4.4]] as V3[], r: 0.03 }; }), 0xf6d7a0, { radial: 5 });
  k.ball('carbonicAnhydrase', [-2.2, 0.4, 2.4], 0.32, 0x7fc86d);
  return () => {};
};

export const SCENES: Record<string, SceneBuilder> = { heart, circuit, bloodFlow, clot, vesselWall, erythrocyte };
export { hemoglobinShape, reticulum, tileGeometry };
export const MODELS: Record<string, readonly ModelPack[]> = { heart: ['organs'] };
