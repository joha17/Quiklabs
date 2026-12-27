/** Hueso y músculo: articulaciones, hueso largo, osteona, remodelación, fractura, fibra, sarcómero y puente cruzado. */
import * as THREE from 'three';
import { SARCO, type FractureState, type JointState, type RemodelState, type SarcoState } from '../../../../simulation/atlas-models/tissue';
import type { SceneBuilder } from '..';
import { clamp01, COL, ease, mix, mod1, mol, openTube, path, redCells, rodBetween, rodGeometry, wander } from '../bio';
import { bx, cachedGeometry, dot, cap, ell, sphere, type V3 } from '../kit';
import { fieldOf } from '../sdf';
import { slab } from './skin';
import type { ModelPack } from '../../models';

const TAU = Math.PI * 2;
const UPV = new THREE.Vector3(0, 1, 0);
const BONE = 0xf4e8cb;
const CART = 0xa8dbe8;
const trabeculae = (x: number, y: number, z: number, s = 1) => Math.abs(Math.sin(x * 2.3 * s) * Math.cos(y * 2.1 * s) + Math.sin(y * 2.3 * s) * Math.cos(z * 2.2 * s) + Math.sin(z * 2.4 * s) * Math.cos(x * 2 * s)) - 0.34;

/** Seis tipos de articulación sinovial, cada una con su pieza móvil. */
const jointTypes: SceneBuilder = (k, o) => {
  const t = String(o?.params?.jointType ?? 'hinge');
  k.view([0.42, 0.22, 1], 1.03);
  const mov = new THREE.Group();
  k.part('movingBone').group.add(mov);
  const cm = new THREE.Group();
  k.part('jointCartilage').group.add(cm);
  const B = (add: Parameters<typeof fieldOf>[0]['add'], name: string, x: { cut?: typeof add; into?: THREE.Object3D; blend?: number } = {}) => k.blob(x.into ? 'movingBone' : 'fixedBone', { add, cut: x.cut, blend: x.blend ?? 0.7 }, BONE, { cell: 0.2, name: `${t}${name}`, into: x.into });
  const C = (add: Parameters<typeof fieldOf>[0]['add'], name: string, x: { cut?: typeof add; into?: THREE.Object3D } = {}) => k.blob('jointCartilage', { add, cut: x.cut, blend: 0.2 }, CART, { cell: 0.14, name: `${t}${name}`, into: x.into });
  let pose: (a: number) => void = () => {};
  const deg = Math.PI / 180;
  if (k.real) {
    // Huesos reales con su cartílago; cada tipo se mueve sobre el mismo eje que muestra la guía.
    const look = { look: 'bone' as const };
    k.model('fixedBone', `${t}.fixed`, BONE, look);
    k.model('movingBone', `${t}.moving`, BONE, { ...look, into: mov });
    k.model('jointCartilage', `${t}.fixedC`, CART, { hit: false });
    k.model('jointCartilage', `${t}.movingC`, CART, { into: cm });
    if (t === 'pivot') k.blob('jointLigament', { add: [cap([0.7, 2.9, 0], [0.7, 3.9, 0], 1.72)], cut: [cap([0.7, 0, 0], [0.7, 7, 0], 1.5)], shape: (d, _x, y) => Math.max(d, 2.75 - y, y - 4) }, 0xe8d6b4, { cell: 0.11 });
    const spin = new THREE.Vector3();
    pose = (a) => {
      for (const g of [mov, cm]) {
        if (t === 'hinge') g.rotation.x = -a * deg;
        else if (t === 'ball') g.rotation.set(-a * deg, 0, a * 0.22 * deg);
        else if (t === 'pivot') { g.rotation.y = a * deg; g.position.copy(spin.set(-0.7, 0, 0).applyAxisAngle(UPV, a * deg)); g.position.x += 0.7; }
        else if (t === 'saddle') g.rotation.set(a * 0.45 * deg, 0, -a * deg * 0.8);
        else if (t === 'plane') g.position.x = a * 0.1;
        else g.rotation.set(-a * deg * 0.8, 0, a * 0.3 * deg);
      }
    };
  } else if (t === 'hinge') {
    // Codo: tróclea del húmero y cúbito; gira sobre un solo eje.
    B([cap([0, 9, 0], [0, 1.6, 0], 1, 1.15), cap([-1.7, 0, 0], [1.7, 0, 0], 1.35), ell([0, 1, 0], [2, 1.4, 1.1])], 'h');
    C([cap([-1.6, 0, 0], [1.6, 0, 0], 1.48)], 'hc', { cut: [ell([0, 2.2, 0], [4, 1.8, 3])] });
    B([cap([0, -1.9, 0], [0, -10, 0], 1.15, 0.85), ell([0, -1.2, -1.2], [1.2, 1.6, 1]), ell([0, -1.7, 1], [1.1, 0.8, 0.9])], 'u', { into: mov, cut: [cap([-3, 0, 0], [3, 0, 0], 1.62)] });
    C([cap([-1.05, 0, 0], [1.05, 0, 0], 1.75)], 'uc', { into: cm, cut: [cap([-3, 0, 0], [3, 0, 0], 1.55), ell([0, 2.3, 0.6], [4, 2.6, 4])] });
    pose = (a) => { for (const g of [mov, cm]) g.rotation.x = -a * deg; };
  } else if (t === 'ball') {
    // Cadera: cabeza esférica en el acetábulo; tres ejes.
    B([ell([-2.6, 1.8, 0], [2.7, 3.4, 2.4]), ell([-3, 5, 0], [2.2, 3.4, 1.5])], 'p', { cut: [ell([0, 0, 0], 2.05)], blend: 1 });
    C([ell([0, 0, 0], 2.06)], 'pc', { cut: [ell([0, 0, 0], 1.86), ell([3.2, -1.8, 0], [4, 3.2, 4])] });
    B([ell([0, 0, 0], 1.62), cap([0.5, -0.5, 0], [3, -2.3, 0], 0.85, 0.95), ell([3.5, -1.8, 0], [1.1, 1.4, 1]), cap([3.3, -3, 0], [2.8, -11, 0], 1.05, 0.85)], 'f', { into: mov, blend: 0.5 });
    C([ell([0, 0, 0], 1.75)], 'fc', { into: cm, cut: [cap([0.6, -0.6, 0], [3, -2.4, 0], 1.3, 1.6)] });
    pose = (a) => { for (const g of [mov, cm]) g.rotation.set(-a * deg, 0, a * 0.22 * deg); };
  } else if (t === 'pivot') {
    // Radio y cúbito proximal: la cabeza gira dentro del ligamento anular.
    B([cap([-2.4, 5, 0], [-2.4, -9, 0], 1.3, 0.8), ell([-1.6, 3.4, 0], [1.6, 1.6, 1.3])], 'u', { cut: [cap([0.7, 1.6, 0], [0.7, 5.4, 0], 1.65)] });
    k.blob('jointLigament', { add: [cap([0.7, 2.9, 0], [0.7, 4, 0], 1.95)], cut: [cap([0.7, 0, 0], [0.7, 7, 0], 1.62)], shape: (d, _x, y) => Math.max(d, 2.7 - y, y - 4.2) }, 0xe8d6b4, { cell: 0.14 });
    B([cap([0.7, 4.4, 0], [0.7, 3, 0], 1.4, 1.35), cap([0.7, 2.4, 0], [0.9, -8.4, 0], 0.8, 1), ell([1.4, 0.2, 0.6], [0.6, 0.9, 0.6])], 'r', { into: mov, blend: 0.4 });
    C([cap([0.7, 4.9, 0], [0.7, 5.1, 0], 1.3)], 'rc', { into: cm });
    pose = (a) => { for (const g of [mov, cm]) { g.position.set(0.7, 0, 0); g.rotation.y = a * deg; g.children.forEach((c) => { c.position.x = -0.7; }); } };
  } else if (t === 'saddle') {
    // Pulgar: dos superficies en silla de montar encajadas.
    const sad = (x: number, z: number) => 0.24 * x * x - 0.24 * z * z;
    k.blob('fixedBone', { add: [bx([0, -2.2, 0], [2.3, 2.7, 2.2])], shape: (d, x, y, z) => Math.max(d + 0.25, y + 0.5 - sad(x, z)) }, BONE, { cell: 0.18, name: 'sadF' });
    k.blob('jointCartilage', { add: [bx([0, -0.2, 0], [2.05, 1.6, 1.95])], shape: (d, x, y, z) => Math.max(d, Math.abs(y + 0.38 - sad(x, z)) - 0.16) }, CART, { cell: 0.12, name: 'sadFc' });
    k.blob('movingBone', { add: [bx([0, 2.2, 0], [2, 2.2, 1.9]), cap([0, 2.6, 0], [0, 9, 0], 1.3, 1.1)], blend: 1, shape: (d, x, y, z) => Math.max(d, 0.38 + sad(x, z) - y) }, BONE, { cell: 0.18, name: 'sadM', into: mov });
    k.blob('jointCartilage', { add: [bx([0, 0.4, 0], [1.9, 1.5, 1.8])], shape: (d, x, y, z) => Math.max(d, Math.abs(y - 0.28 - sad(x, z)) - 0.14) }, CART, { cell: 0.12, name: 'sadMc', into: cm });
    pose = (a) => { for (const g of [mov, cm]) g.rotation.set(a * 0.45 * deg, 0, -a * deg * 0.8); };
  } else if (t === 'plane') {
    // Intercarpiana: dos caras casi planas que se deslizan.
    B([ell([0, -2.6, 0], [3.6, 2.6, 2.6])], 'a', { cut: [bx([0, 1, 0], [6, 1.25, 6])] });
    C([bx([0, -0.18, 0], [2.7, 0.14, 2])], 'ac');
    B([ell([0, 2.8, 0], [3.4, 2.6, 2.5])], 'b', { into: mov, cut: [bx([0, -0.8, 0], [6, 1.25, 6])] });
    C([bx([0, 0.32, 0], [2.6, 0.14, 1.9])], 'bc', { into: cm });
    pose = (a) => { for (const g of [mov, cm]) g.position.x = a * 0.1; };
  } else {
    // Muñeca: superficie ovoidea en una cavidad elíptica; dos ejes.
    B([cap([0, -2.4, 0], [0, -10, 0], 1.9, 1.2), ell([0, -2, 0], [3.2, 1.5, 1.9])], 'r', { cut: [ell([0, 0.6, 0], [3, 2, 2])] });
    C([ell([0, 0.6, 0], [3, 2, 2])], 'rc', { cut: [ell([0, 0.75, 0], [2.95, 1.98, 1.95]), bx([0, 2, 0], [5, 2.3, 4])] });
    B([ell([-1.1, 0.8, 0], [1.6, 1.5, 1.4]), ell([1.2, 0.8, 0], [1.5, 1.5, 1.4]), ...[-2, -0.7, 0.7, 2].map((x) => cap([x * 0.8, 2.4, 0], [x * 1.4, 7.4, 0], 0.65, 0.55))], 'c', { into: mov, blend: 0.6 });
    C([ell([0, 0.55, 0], [2.6, 1.5, 1.6])], 'cc', { into: cm, cut: [ell([0, 1, 0], [2.62, 1.55, 1.7])] });
    pose = (a) => { for (const g of [mov, cm]) g.rotation.set(-a * deg * 0.8, 0, a * 0.3 * deg); };
  }
  k.part('movingBone').hit.push(...({ hinge: [cap([0, -2, 0], [0, -9.6, 0], 1)], ball: [cap([3, -3, 0], [2.8, -10.6, 0], 1)], pivot: [cap([0.7, 4, 0], [0.9, -8, 0], 1)], saddle: [cap([0, 1.6, 0], [0, 8.6, 0], 1.3)], plane: [ell([0, 2.6, 0], [3, 2.2, 2.2])], condyloid: [cap([0, 1, 0], [0, 7, 0], 1.6)] } as Record<string, ReturnType<typeof cap>[]>)[t] ?? []);
  k.part('jointCartilage', { anchor: [1.2, 0.2, 1.4] }).hit.push(ell([1.2, 0.2, 1.2], [1.2, 0.8, 0.8]));
  // Cápsula y líquido sinovial, translúcidos para no tapar el contacto.
  const cy = t === 'pivot' ? 3.4 : 0;
  const cx = t === 'pivot' ? 0.4 : 0;
  const caps = k.ball('jointCapsule', [cx, cy, 0], t === 'plane' ? [4.2, 1.5, 3.2] : [3.4, 3, 2.9], 0xf0a898, { ghost: true, op: 0.6, hit: false });
  k.part('jointCapsule').hit.push(ell([cx - 2.7, cy + 1, 1.2], 0.5));
  const syn = k.swarm('synovialFluid', 40, 0xffe9a0, { r: 0.12, glow: 0.3 });
  k.part('synovialFluid').hit.push(ell([cx - 1.4, cy - 0.2, 1.9], 0.4));
  // Eje de giro.
  const ax: Record<string, V3[]> = { hinge: [[-4.4, 0, 0], [4.4, 0, 0]], ball: [[-4, 0, 0], [4, 0, 0]], pivot: [[0.7, -10.5, 0], [0.7, 8, 0]], saddle: [[0, 0, -4], [0, 0, 4]], plane: [[-5, 0.05, 0], [5, 0.05, 0]], condyloid: [[-4.6, 0.6, 0], [4.6, 0.6, 0]] };
  k.tube('jointAxis', ax[t] ?? ax.hinge, 0.06, 0x7ee0c8, { hit: false });
  if (t === 'ball' || t === 'condyloid' || t === 'saddle') k.tube('jointAxis', t === 'saddle' ? [[-4, 0, 0], [4, 0, 0]] : [[0, 0, -4], [0, 0, 4]], 0.06, 0x7ee0c8, { hit: false });
  if (t === 'ball') k.tube('jointAxis', [[0, -4, 0], [0, 4, 0]], 0.06, 0x7ee0c8, { hit: false });
  k.part('jointAxis', { fixed: true }).hit.push(ell(ax[t]?.[1] ?? [4, 0, 0], 0.3));
  return (f) => {
    const s = f.s as JointState | null;
    pose(s?.ang ?? 10);
    const w = s?.w ?? 0;
    caps.scale.setScalar(1);
    caps.scale.set(...(t === 'plane' ? [4.2, 1.5, 3.2] : [3.4, 3 + clamp01(Math.abs(w) / 300) * 0.2, 2.9]) as V3);
    for (let i = 0; i < syn.n; i++) { const a = i * 2.4 + (s?.ang ?? 0) * 0.05; const b = Math.acos(1 - 2 * ((i + 0.5) / syn.n)); const r = 1.05; const R = t === 'plane' ? [2.8, 0.1, 2.2] : [2.05, 2.05, 2.05]; syn.set(i, cx + Math.sin(b) * Math.cos(a) * R[0] * r, cy + Math.cos(b) * R[1] * r, Math.sin(b) * Math.sin(a) * R[2] * r, 1); }
  };
};

const longBone: SceneBuilder = (k) => {
  k.view([0.3, 0.14, 1], 1.03);
  if (k.real) {
    // Fémur real cortado por delante; la diáfisis está acortada para ver las dos epífisis.
    k.model('compactBone', 'femur.compact', BONE, { look: 'bone', tones: [0xfff4dc] });
    k.model('spongyBone', 'femur.spongy', 0xd9a896, { look: 'bone', tones: [0xe9c3b2] });
    k.model('yellowMarrow', 'femur.marrow', 0xf0cc70);
    k.model('articularCartilage', 'femur.cartilage', CART);
    k.model('periosteum', 'femur.periosteum', 0xd98a80);
    k.tubes('epiphysealLine', [{ pts: [[-2, 9.5, 0.14], [-1.75, 9.9, 0.14], [-1.85, 10.6, 0.14]], r: 0.06 }, { pts: [[-2, -8.2, 0.14], [0, -7.9, 0.14], [1.9, -8.2, 0.14]], r: 0.06 }], 0x8fb7c8);
    k.tubes('nutrientArtery', [{ pts: [[2.8, 1.6, -0.3], [1.2, 1, 0.1], [0.15, 0.6, 0.2], [0, 3.6, 0.2]], r: 0.1 }, { pts: [[0.15, 0.6, 0.2], [0, -3.8, 0.2]], r: 0.085 }], COL.artery);
    k.tube('endosteum', [[-0.55, 4, 0.12], [-0.56, 0, 0.12], [-0.55, -4.2, 0.12]], 0.045, 0xd98ac0);
    return () => {};
  }
  // Fémur abierto por delante: compacto, esponjoso, médula, cartílago y periostio.
  const out = [cap([0, 6, 0], [0, -6, 0], 1.3, 1.35), ell([-0.4, 8, 0], [1.7, 1.6, 1.5]), ell([-2, 9.6, 0], 1.55), cap([-0.4, 8, 0], [-1.9, 9.4, 0], 1.2), ell([1.3, 8.7, 0], [1, 1.3, 1]), ell([-1.3, -8.4, 0], [1.7, 1.8, 1.8]), ell([1.3, -8.4, 0], [1.7, 1.8, 1.8])];
  const F = fieldOf({ add: out, blend: 0.9 });
  const open = (z: number, y: number) => (y > -11 ? z - 0.15 : -1);
  k.blob('compactBone', { add: out, blend: 0.9, shape: (d, _x, y, z) => Math.max(d, -(d + (Math.abs(y) < 5.5 ? 0.42 : 0.2)), open(z, y)) }, BONE, { cell: 0.15, cap: 0xfff4dc });
  k.blob('spongyBone', { add: [ell([-0.6, 8.4, 0], [3, 2.8, 1.6]), ell([0, -8.2, 0], [3.1, 2.3, 1.9])], shape: (_d, x, y, z) => Math.max(F(x, y, z) + 0.2, trabeculae(x, y, z, 1.35) * 0.4, 5.4 - Math.abs(y), z - 0.12) }, 0xe9b3a0, { cell: 0.15 });
  k.blob('yellowMarrow', { add: [cap([0, 5.6, 0], [0, -5.8, 0], 0.86)], shape: (d, _x, _y, z) => Math.max(d, z - 0.08) }, 0xf7d56e, { cell: 0.15 });
  k.blob('articularCartilage', { add: [ell([-2, 9.6, 0], 1.72)], shape: (d, x, y, z) => Math.max(d, -F(x, y, z), z - 0.15, 9.3 - y + (x + 2) * 0.6) }, CART, { cell: 0.11, name: 'top' });
  k.blob('articularCartilage', { add: [ell([-1.3, -8.4, 0], [1.88, 1.98, 1.98]), ell([1.3, -8.4, 0], [1.88, 1.98, 1.98])], blend: 0.9, shape: (d, x, y, z) => Math.max(d, -F(x, y, z), z - 0.15, y + 8.6) }, CART, { cell: 0.11, name: 'bot' });
  k.blob('periosteum', { add: [cap([0, 5.4, 0], [0, -5.4, 0], 1.5)], shape: (d, x, y, z) => Math.max(d, -F(x, y, z) + 0.02, z - 0.05, Math.abs(y) - 5.2, y > 0 ? -x : -1) }, 0xe58a80, { cell: 0.11 });
  k.tubes('epiphysealLine', [{ pts: [[-1.9, 7.6, 0.18], [-0.4, 7, 0.18], [1.3, 7.3, 0.18]], r: 0.07 }, { pts: [[-2.4, -7.2, 0.18], [0, -6.9, 0.18], [2.4, -7.2, 0.18]], r: 0.07 }], 0x8fb7c8);
  k.tubes('nutrientArtery', [{ pts: [[3, 1.6, 0.4], [1.4, 1, 0.35], [0.2, 0.6, 0.3], [0, 3.6, 0.3]], r: 0.12 }, { pts: [[0.2, 0.6, 0.3], [0, -3.8, 0.3]], r: 0.1 }], COL.artery);
  k.tube('endosteum', [[-0.9, 5.2, 0.14], [-0.92, 0, 0.14], [-0.9, -5.2, 0.14]], 0.05, 0xd98ac0);
  return () => {};
};

const osteon: SceneBuilder = (k) => {
  k.view([0.35, 0.75, 1], 1.03);
  // Osteonas con sus laminillas; la central se alarga para ver el conducto.
  const cs: Array<[number, number, number, number]> = [[0, 0, 2.6, 5], [-4.8, -0.6, 2.2, 2.6], [4.7, -0.8, 2.3, 2.4], [-2.4, -4.2, 2.1, 1.8], [2.5, -4.3, 2.2, 1.6]];
  cs.forEach(([x, z, R, h], c) => {
    for (let l = 0; l < 4; l++) {
      const ro = R * (1 - l * 0.2);
      const ri = R * (0.8 - l * 0.2) + 0.03;
      const H = h - l * (c ? 0.12 : 0.55) + (c ? 0 : 0);
      const sh = new THREE.Shape();
      sh.absarc(0, 0, ro, 0, TAU);
      const hole = new THREE.Path();
      hole.absarc(0, 0, Math.max(0.42, ri), 0, TAU, true);
      sh.holes.push(hole);
      const g = new THREE.ExtrudeGeometry(sh, { depth: 4 + H - (c ? 0 : l === 3 ? -2 : 0), bevelEnabled: false, curveSegments: 26 });
      g.rotateX(-Math.PI / 2);
      g.translate(x, -4, z);
      k.mesh('lamellae', k.own(g), l % 2 ? 0xf7edd2 : 0xe9d6ae);
    }
  });
  k.part('lamellae').hit.push(cap([0, -4, 0], [0, 4, 0], 2.6), cap([-4.8, -4, -0.6], [-4.8, 2, -0.6], 2.2), cap([4.7, -4, -0.8], [4.7, 2, -0.8], 2.3));
  k.fuse('lamellae');
  k.blob('interstitialBone', { add: [bx([0, -2.6, -2.2], [7.2, 1.6, 4.4])], shape: (d, x, _y, z) => { let v = d + 0.1; for (const [cx, cz, R] of cs) v = Math.max(v, R - Math.hypot(x - cx, z - cz)); return v; } }, 0xd9c69c, { cell: 0.24 });
  for (const [x, z, , h] of cs) { k.tubes('haversianCanal', [{ pts: [[x - 0.14, -4.4, z], [x - 0.14, h + 0.8, z]], r: 0.14 }], COL.artery); k.tubes('haversianCanal', [{ pts: [[x + 0.17, -4.4, z], [x + 0.17, h + 0.8, z]], r: 0.15 }], COL.vein); k.tube('haversianCanal', [[x, -4.4, z + 0.24], [x, h + 0.8, z + 0.24]], 0.07, 0xf2c84b, { hit: false }); }
  k.tubes('volkmannCanal', [{ pts: [[-4.8, 0.4, -0.6], [-2.4, 0.6, 0.6], [0, 0.4, 0]], r: 0.2 }, { pts: [[4.7, -0.6, -0.8], [2.4, -0.2, 0.6], [0, -0.6, 0]], r: 0.2 }], COL.artery);
  const oc = k.swarm('osteocytes', 64, 0x8a5ad0, { geo: dot(k.q), exact: true });
  const cn: Array<{ pts: V3[]; r: number }> = [];
  for (let i = 0; i < 64; i++) { const c = cs[i < 26 ? 0 : 1 + (i % 4)]; const l = i % 3; const a = i * 2.4; const r = c[2] * (0.8 - l * 0.2); const y = c === cs[0] ? c[3] - l * 0.55 - 0.5 : c[3] - l * 0.12 + 0.02; oc.set(i, c[0] + Math.cos(a) * r, y, c[1] + Math.sin(a) * r, [0.17, 0.1, 0.17]); for (const d of [-0.5, 0, 0.5]) cn.push({ pts: [[c[0] + Math.cos(a) * r, y + 0.03, c[1] + Math.sin(a) * r], [c[0] + Math.cos(a + d * 0.4) * (r - c[2] * 0.2), y + 0.05, c[1] + Math.sin(a + d * 0.4) * (r - c[2] * 0.2)]], r: 0.022 }); }
  k.tubes('canaliculi', cn, 0x6a4a9a, { radial: 4, hit: false });
  k.part('canaliculi').hit.push(ell([1.2, 4.5, 1.2], 0.3));
  k.part('osteocytes').hit.push(ell([-1.4, 4.4, 1.2], 0.4));
  return () => {};
};

const boneRemodel: SceneBuilder = (k) => {
  k.view([0.12, 0.3, 1], 1.03);
  const X: [number, number] = [-9.5, 9.5];
  const Z: [number, number] = [-2.4, 1.6];
  // Laguna de resorción que avanza: fondo fijo tallado y relleno con osteoide que sube.
  const pit = (x: number) => 2.7 * Math.exp(-Math.pow(x / 3.6, 4));
  slab(k, 'oldBone', X, Z, () => -5.4, (x) => -pit(x), 0xf0e0b8, { cell: 0.26, cap: 0xfaf0d2, hit: [-7, -3, 1.2] });
  k.part('oldBone').hit.push(ell([7, -3, 1.2], 0.7));
  for (let i = 0; i < 6; i++) k.tube('lamellaLines', Array.from({ length: 20 }, (_, j): V3 => [-9.3 + j * 0.98, -Math.max(0.5 + i * 0.75, pit(-9.3 + j * 0.98) + 0.15 + i * 0.4) , 1.62]), 0.03, 0xcdb27e, { hit: false });
  const rim = k.blob('oldBone', { add: [bx([0, -1.4, -0.4], [4.6, 1.5, 2])], shape: (d, x, y) => Math.max(d, y, -pit(x) - y) }, 0xf0e0b8, { cell: 0.22, name: 'fill0', hit: false });
  const ost = k.blob('osteoid', { add: [bx([0, -1.4, -0.4], [4.6, 1.5, 2])], shape: (d, x, y) => Math.max(d, y, -pit(x) - y) }, 0xf2a3b4, { cell: 0.22, name: 'fill1' });
  const cyte: V3[] = [[-7, -1.8, 1.55], [-5, -3.4, 1.55], [-1.6, -4.2, 1.55], [2, -4, 1.55], [5.4, -3, 1.55], [7.6, -1.6, 1.55]];
  cyte.forEach((c, i) => { k.blob('osteocyte', { add: [ell(c, [0.42, 0.24, 0.2]), ...[0, 1, 2, 3, 4, 5].map((j) => { const a = j * 1.05 + 0.3; return cap(c, [c[0] + Math.cos(a) * 1.3, c[1] + Math.sin(a) * 0.9, c[2]], 0.07, 0.03); })], blend: 0.12 }, 0x8a5ad0, { cell: 0.08, name: `o${i}` }); });
  k.fuse('osteocyte');
  const lin = k.swarm('liningCells', 20, 0xe9b48a, { geo: dot(k.q), exact: true });
  k.part('liningCells').hit.push(cap([-8.6, 0.2, 0.6], [-5, 0.2, 0.6], 0.3), cap([8.6, 0.2, 0.6], [5, 0.2, 0.6], 0.3));
  // Osteoclasto multinucleado con borde en cepillo.
  const oc = new THREE.Group();
  k.part('osteoclast', { hit: [ell([-1.4, 0.2, 0.2], [1.7, 1.2, 1])], anchor: [-1.4, 0.8, 1] }).group.add(oc);
  k.blob('osteoclast', { add: [ell([0, 0.6, 0], [1.7, 1.05, 1.1]), ell([-0.9, 0.9, 0], [0.9, 0.8, 0.8]), ell([0.9, 1, 0.1], [0.9, 0.75, 0.8])], blend: 0.5, relief: (x, y, z) => (y < 0.1 ? 0.13 * Math.sin(x * 9) * Math.cos(z * 7) : 0) }, 0xe06a5a, { cell: 0.12, into: oc });
  for (const [x, y] of [[-0.9, 1], [-0.2, 1.2], [0.6, 1.1], [1, 0.6], [0, 0.5]]) k.mesh('osteoclast', sphere(k.q), COL.nucleus, { into: oc, at: [x, y, 0.92], scale: 0.27 });
  const oc2 = oc.clone();
  k.part('osteoclast').group.add(oc2);
  const acid = mol(k, 'protonB', 26, 'ion', COL.h);
  const caI = mol(k, 'calciumIon', 34, 'cube', COL.ca);
  const rev = k.swarm('reversalCell', 6, 0x7fc4d8, { geo: dot(k.q), exact: true });
  k.part('reversalCell').hit.push(ell([0, -2.2, 0.4], [1, 0.3, 0.4]));
  const ob = k.swarm('osteoblast', 9, 0x5fb0e0, { geo: cachedGeometry('ob', () => { const g = new THREE.SphereGeometry(1, 14, 10); g.scale(1, 1.15, 1); return g; }), exact: true });
  const obn = k.swarm('osteoblast', 9, COL.nucleus, { geo: dot(k.q), exact: true });
  k.part('osteoblast').hit.push(ell([0, 0.4, 0.4], [3, 0.6, 0.6]));
  const vess = path([[-9.4, 3.4, 0], [-4, 3.8, 0.1], [2, 3.4, 0], [9.4, 3.8, 0]]);
  k.mesh('capillaryR', k.own(openTube([[-9.4, 3.4, 0], [-4, 3.8, 0.1], [2, 3.4, 0], [9.4, 3.8, 0]], 0.85, 0.15, { gap: 2.5, seg: 50 })), 0xe0605a);
  k.part('capillaryR').hit.push(cap([-9, 3.4, 0], [9, 3.8, 0], 0.8));
  const rc = redCells(k, 'redCellsR', 18, vess, 0.42, 0.2);
  return (f) => {
    const s = f.s as RemodelState | null;
    const st = s?.stage ?? 0;
    const dep = clamp01(s?.depth ?? 0);
    const fill = clamp01(s?.fill ?? 0) / Math.max(0.05, dep || 1);
    // En resorción, el hueso viejo desciende; en formación, el osteoide sube y se mineraliza.
    const lvl = st === 0 ? 1 : st === 1 ? 1 - dep : st === 2 ? 1 - dep : 0;
    rim.visible = lvl > 0.03;
    rim.scale.y = Math.max(0.02, lvl);
    rim.position.y = -2.75 * (1 - lvl);
    const up = st >= 3 ? (st === 3 ? clamp01(fill * dep + (1 - dep)) : 1) : 0;
    ost.visible = up > 0.03;
    ost.scale.y = Math.max(0.02, up);
    ost.position.y = -2.75 * (1 - up);
    (ost.material as THREE.MeshPhysicalMaterial).color.setHex(mix(0xf2a3b4, 0xf0e0b8, st === 4 ? s!.mineral : (s?.mineral ?? 0) * 0.7));
    const surf = (x: number) => (st <= 2 ? -pit(x) * (1 - lvl) : -pit(x) * (1 - up));
    for (let i = 0; i < 20; i++) { const x = -9 + i * 0.95; const away = Math.abs(x) < 4.6 && st > 0 && st < 4; lin.set(i, x, 0.14, 0.4, away ? 0 : [0.55, 0.13, 0.6]); }
    const on = st === 1 ? 1 : 0;
    oc.visible = oc2.visible = !!on;
    const x1 = -1.7 + 0.5 * Math.sin(f.t * 0.6);
    const x2 = 1.8 + 0.5 * Math.sin(f.t * 0.5 + 2);
    oc.position.set(x1, surf(x1) + 0.35, 0.2);
    oc2.position.set(x2, surf(x2) + 0.35, 0.1);
    for (let i = 0; i < acid.n; i++) { const u = mod1(f.t * 0.7 + i * 0.618); const x = i % 2 ? x1 : x2; if (on) acid.set(i, x + (((i * 0.37) % 1) - 0.5) * 2.6, surf(x) + 0.5 - u * 0.6, 1.25, 0.12); else acid.hide(i); }
    for (let i = 0; i < caI.n; i++) { const u = mod1(f.t * 0.22 + i * 0.618); const x = -3 + 6 * ((i * 0.37) % 1); if (st === 1) caI.set(i, x * (1 + u * 0.3), surf(x) + 0.3 + u * 3.4, 1.4 - u, 0.14, u * 5, i, 0); else if (st >= 3 && i / 34 < (s?.mineral ?? 0)) caI.set(i, x, 3 - u * (3 - surf(x)), 1.4, 0.14 * (1 - u * 0.4), u * 5, i, 0); else caI.hide(i); }
    for (let i = 0; i < 6; i++) { const x = -2.4 + i * 0.96 + 0.2 * Math.sin(f.t * 0.5 + i); if (st === 2) rev.set(i, x, surf(x) + 0.28, 0.4 + 0.5 * Math.sin(i * 2), [0.44, 0.26, 0.36]); else rev.hide(i); }
    for (let i = 0; i < 9; i++) { const x = -3.2 + i * 0.8; if (st === 3) { ob.set(i, x, surf(x) + 0.5, 0.7, [0.42, 0.42, 0.42]); obn.set(i, x, surf(x) + 0.62, 1.08, [0.2, 0.22, 0.1]); } else if (st === 4 && i % 3 === 1) { ob.set(i, x, -1.1 - (i % 2) * 0.4, 1.62, [0.3, 0.17, 0.1]); obn.hide(i); } else { ob.hide(i); obn.hide(i); } }
    rc(f.t * 0.05, () => COL.rbc);
  };
};

const fracture: SceneBuilder = (k) => {
  k.view([0.3, 0.16, 1], 1.04);
  const L = 9.5;
  // Hueso largo tumbado y abierto por delante; la línea de fractura es irregular.
  const jag = (y: number, z: number) => 0.32 * Math.sin(y * 3.1 + z) + 0.18 * Math.sin(y * 7 + 1);
  const half = (sd: number) => {
    const g = new THREE.Group();
    k.part(sd < 0 ? 'fragmentA' : 'fragmentB').group.add(g);
    const id = sd < 0 ? 'fragmentA' : 'fragmentB';
    k.blob(id, { add: [cap([sd * 0.2, 0, 0], [sd * L, 0, 0], 2, 2.2)], shape: (d, x, y, z) => Math.max(d, -(d + 0.62), z - 0.25, Math.abs(x) - L, 0.28 - sd * x + jag(y, z)) }, BONE, { cell: 0.2, cap: 0xfff4dc, into: g });
    k.blob(id, { add: [cap([sd * 0.4, 0, 0], [sd * L, 0, 0], 1.4)], shape: (d, x, y, z) => Math.max(d, z - 0.05, Math.abs(x) - L + 0.1, 0.5 - sd * x + jag(y, z)) }, 0xe88a6c, { cell: 0.26, into: g, name: 'mar' });
    k.part(id).hit.push(cap([sd * 1.4, 0, 0], [sd * 9, 0, 0], 2));
    return g;
  };
  const A = half(-1);
  const B = half(1);
  k.blob('periosteumF', { add: [cap([-L, 0, 0], [L, 0, 0], 2.36)], shape: (d, x, _y, z) => Math.max(d, -(d + 0.16), z + 0.4, 1.4 - Math.abs(x), Math.abs(x) - L) }, 0xe58a80, { cell: 0.15 });
  const mk = (id: string, color: number, r: number, w: number, cellSize: number, inner = 0.1, relief = 0.22) => k.blob(id, { add: [ell([0, 0, 0], [w, r, r])], relief: (x, y, z) => relief * Math.sin(x * 2.1) * Math.sin(y * 2.3 + 1) * Math.sin(z * 2 + 2), shape: (d, _x, _y, z) => Math.max(d, z - 0.32 + inner) }, color, { cell: cellSize, name: id });
  const hema = mk('hematoma', 0x9a2a2a, 2.7, 2.6, 0.22, 0);
  const soft = mk('softCallus', 0xa6d3e2, 3.2, 4.1, 0.25, 0.02);
  const hard = k.blob('hardCallus', { add: [ell([0, 0, 0], [4.4, 3.2, 3.2])], shape: (d, x, y, z) => Math.max(d, Math.min(trabeculae(x, y, z, 1.25) * 0.45, Math.abs(d + 0.12) - 0.14), z - 0.36) }, 0xeed9a8, { cell: 0.2 });
  const vess: V3[][] = [];
  for (const sd of [-1, 1]) for (let i = 0; i < 3; i++) vess.push([[sd * 8, 2.9 - i * 0.3, -0.2], [sd * 4.6, 2.9 - i * 0.6, 0.35], [sd * 2, 1.9 - i * 1.5, 0.5], [sd * 0.4, 1.2 - i * 1.2, 0.5]]);
  const vp = vess.map((v) => path(v));
  const nv = k.swarm('callusVessels', 54, COL.artery, { geo: rodGeometry(), exact: true });
  k.part('callusVessels').hit.push(cap([-4.6, 2.8, 0.3], [-2.4, 2, 0.45], 0.25), cap([4.6, 2.8, 0.3], [2.4, 2, 0.45], 0.25));
  const cho = k.swarm('chondrocytes', 24, 0x5fa8c8, { geo: dot(k.q), exact: true });
  const obl = k.swarm('osteoblastF', 24, 0x5a86e0, { geo: dot(k.q), exact: true });
  const mac = k.swarm('inflammatoryF', 14, 0xb48cf0, { geo: dot(k.q), exact: true });
  const clast = k.swarm('osteoclastF', 6, 0xe06a5a, { geo: dot(k.q), exact: true });
  k.part('chondrocytes').hit.push(ell([-1, -1.4, 0.4], [0.8, 0.5, 0.2]));
  k.part('osteoblastF').hit.push(ell([1.4, -1.2, 0.5], [0.8, 0.5, 0.2]));
  k.part('inflammatoryF').hit.push(ell([0, 1.4, 0.5], [0.8, 0.5, 0.2]));
  k.part('osteoclastF').hit.push(ell([2.8, 2.6, 0.5], 0.4));
  const P = new THREE.Vector3();
  const Q = new THREE.Vector3();
  const size = (m: THREE.Mesh, t: number, sx = t, sy = t) => { m.visible = t > 0.03; m.scale.set(Math.max(0.05, sx), Math.max(0.05, sy), Math.max(0.05, sy)); };
  return (f) => {
    const s = f.s as FractureState | null;
    const h = s?.hema ?? 0;
    const so = s?.soft ?? 0;
    const ha = s?.hard ?? 0;
    const re = s?.remod ?? 0;
    size(hema, h, 0.7 + 0.3 * h, 0.8 + 0.2 * h);
    size(soft, so, 0.55 + 0.45 * so, 0.72 + 0.28 * so);
    // La remodelación retira el exceso del callo y le devuelve la forma al hueso.
    size(hard, ha, (0.5 + 0.5 * ha) * (1 - 0.15 * re), (0.68 + 0.32 * ha) * (1 - 0.3 * re));
    const mv = (s?.motion ?? 0) * Math.sin(f.t * 3);
    const gap = 0.28 * (1 - ha);
    A.position.set(-gap, 0, 0); B.position.set(gap, 0, 0);
    A.rotation.z = mv * 0.16; B.rotation.z = -mv * 0.16;
    const V = clamp01((s?.bt ?? 0) / 5) * (s ? hillish(Number(s.p.tissuePerfusion ?? 1)) : 0) * (1 - 0.6 * re);
    vp.forEach((p, i) => { for (let j = 0; j < 9; j++) { const u1 = Math.min(V, (j + 1) / 9); if (u1 > j / 9) { p(j / 9, P); p(u1, Q); rodBetween(nv, i * 9 + j, P, Q, 0.12); } else nv.hide(i * 9 + j); } });
    const put = (sw: typeof cho, amt: number, r0: V3, sp: number, rx: number, ry: number) => { for (let i = 0; i < sw.n; i++) { if (i / sw.n >= amt) { sw.hide(i); continue; } const a = i * 2.4 + sp; const q = Math.sqrt((i + 0.5) / sw.n); const w = wander(i + sp * 7, f.t * 0.4, 0.12); sw.set(i, Math.cos(a) * q * rx + w[0], Math.sin(a) * q * ry + w[1], 0.5, r0); } };
    put(cho, so * (1 - ha * 0.8), [0.24, 0.19, 0.16], 0, 3, 2.5);
    put(obl, clamp01(ha * 1.6) * (1 - 0.7 * re), [0.22, 0.18, 0.16], 1, 3.6, 2.8);
    put(mac, h, [0.25, 0.23, 0.18], 2, 2, 2.2);
    put(clast, re * 1.4, [0.42, 0.3, 0.25], 3, 3.8, 2.6);
  };
};
const hillish = (x: number) => x / (0.25 + x) * 1.25;

// ── Músculo ──────────────────────────────────────────────────────────────────────────────────────────────────────────
const muscleBelly: SceneBuilder = (k) => {
  k.view([0.34, 0.24, 1], 1.03);
  k.blob('tendonM', { add: [cap([-11.4, 0, 0], [-7.6, 0, 0], 0.5, 1)] }, 0xf6ead6, { cell: 0.16, stripes: 4, stripeAxis: 1 });
  k.blob('epimysium', { add: [ell([-3, 0, 0], [6, 2.8, 2.6]), cap([-8, 0, 0], [-5, 0, 0], 0.9, 1.8)], blend: 0.8, shape: (d, x) => Math.max(d, -(d + 0.4), x - 1) }, 0xf3cdb8, { cell: 0.2 });
  const fs: V3[] = [[0, 0, 0], [0, 1.45, 0.3], [0, -1.45, 0.3], [0, 0.6, 1.4], [0, -0.75, 1.4], [0, 0.6, -1.4], [0, -0.75, -1.4]];
  fs.forEach(([, y, z], i) => {
    const e = i === 0 ? 5.8 : i === 3 ? 4 : 2.2;
    k.blob('perimysium', { add: [cap([-5, y * 0.7, z * 0.7], [e, y, z], 0.6, 0.72)], shape: (d, x) => Math.max(d, -(d + 0.2), x - e + 0.6) }, 0xffe3d2, { cell: 0.11, name: `p${i}` });
    k.blob('fascicle', { add: [cap([-5, y * 0.7, z * 0.7], [e + 0.2, y, z], 0.45, 0.58)], shape: (d, x) => Math.max(d, x - e - 0.1) }, 0xd2675c, { cell: 0.12, stripes: 2, stripeAxis: 1, name: `f${i}` });
  });
  for (let i = 0; i < 7; i++) { const a = (i / 6) * TAU; const r = i === 6 ? 0 : 0.34; k.blob('muscleFiberB', { add: [cap([4.6, Math.cos(a) * r, Math.sin(a) * r], [8 + (i === 6 ? 2.4 : (i % 3) * 0.5), Math.cos(a) * r, Math.sin(a) * r], 0.155)] }, 0xc2413f, { cell: 0.07, stripes: 14, name: `mf${i}` }); }
  k.tubes('muscleVessels', [{ pts: [[-6, 3.2, 1.4], [-2, 2.2, 2.2], [1, 0.9, 1.5], [3.4, 1.2, 1.1]], r: 0.16 }], COL.artery);
  k.tubes('muscleVessels', [{ pts: [[-6, 3.6, 1.1], [-2, 2.7, 2], [1, 1.5, 1.4], [3.2, 1.7, 0.7]], r: 0.18 }], COL.vein);
  k.tubes('motorNerveB', [{ pts: [[-6, 4.1, 1], [-1.6, 3.2, 1.9], [1.6, 1.3, 1.3], [4.8, 0.5, 0.5]], r: 0.13 }, { pts: [[1.6, 1.3, 1.3], [4.4, 1.3, 0.7]], r: 0.09 }], 0xf2c84b);
  k.fuse('perimysium', 'epimysium');
  return () => {};
};

const sarcoLen = (s: SarcoState | null) => s?.L ?? 2.4;
const muscleFiber: SceneBuilder = (k) => {
  k.view([0.4, 0.26, 1], 1.03);
  const R = 3.1;
  k.mesh('sarcolemma', k.own(openTube([[-9.5, 0, 0], [0, 0, 0], [9.5, 0, 0]], R, 0.22, { gap: 2.7, seg: 40, open: [0, 0.6, 1], radial: 30 })), 0xf0b09c);
  k.part('sarcolemma').hit.push(cap([-9, -2.2, -1], [9, -2.2, -1], 0.9));
  // Cuatro sarcómeros por miofibrilla: bandas A de longitud constante, bandas I que se acortan.
  const N = 4;
  const my: V3[] = [[0, 0, 0], [0, 1.35, 0.2], [0, -1.35, 0.2], [0, 0.65, 1.25], [0, -0.7, 1.25], [0, 0.65, -1.2], [0, -0.7, -1.2]];
  const cyl = (r = 1) => cachedGeometry(`cylx${r}`, () => { const g = new THREE.CylinderGeometry(r, r, 1, 18); g.rotateZ(Math.PI / 2); return g; });
  const aB = k.swarm('myofibril', my.length * N, 0xa8383a, { geo: cyl(), exact: true });
  const iB = k.swarm('myofibril', my.length * (N + 1), 0xf3a596, { geo: cyl(), exact: true });
  const zB = k.swarm('zLines', my.length * (N + 1), 0x4a2030, { geo: cyl(), exact: true });
  k.part('myofibril').hit.push(...my.slice(0, 5).map((m) => cap([-8.6, m[1], m[2]], [8.6, m[1], m[2]], 0.56)));
  k.part('zLines').hit.push(ell([4.2, 0.65, 1.8], [0.2, 0.5, 0.2]));
  const sr = k.swarm('sarcoplasmicReticulum', my.length * N * 7, 0x6fb0e8, { geo: cachedGeometry('srx', () => { const g = new THREE.TorusGeometry(1, 0.07, 6, 20, 4.4); g.rotateY(Math.PI / 2); return g; }), exact: true });
  k.part('sarcoplasmicReticulum').hit.push(cap([-1, 0.65, 1.95], [1, 0.65, 1.95], 0.25), cap([-1, -0.7, 1.95], [1, -0.7, 1.95], 0.25));
  const tt = k.swarm('tTubule', N + 1, 0xf2c84b, { geo: cachedGeometry('ttx', () => { const g = new THREE.TorusGeometry(2.35, 0.13, 8, 44, 4.2); g.rotateY(Math.PI / 2); g.rotateX(0.75); return g; }), exact: true });
  k.part('tTubule').hit.push(ell([0, 2.2, 0.8], 0.3));
  for (const x of [-7, -1.6, 4.6]) { k.ball('nucleiM', [x, -2.75, 1.1], [0.8, 0.26, 0.42], COL.nucleus); }
  for (const [x, y, z] of [[-3.4, -2.1, 1.7], [2, -2.1, 1.6], [6.8, -2.1, 1.7]]) k.ball('mitochondriaM', [x, y, z], [0.8, 0.3, 0.3], COL.mito);
  const ca = mol(k, 'calciumIon', 110, 'cube', COL.ca);
  const ap = k.swarm('impulse', 44, 0xfff07a, { r: 0.17, glow: 0.9 });
  return (f) => {
    const s = f.s as SarcoState | null;
    const L = sarcoLen(s);
    const W = L * 1.72;
    const A = SARCO.myosin * 1.72;
    const x0 = (-N * W) / 2;
    my.forEach(([, y, z], m) => {
      for (let i = 0; i < N; i++) aB.set(m * N + i, x0 + (i + 0.5) * W, y, z, [A, 0.55, 0.55]);
      const wI = W - A;
      for (let i = 0; i <= N; i++) { const end = i === 0 || i === N; iB.set(m * (N + 1) + i, x0 + i * W + (i === 0 ? wI / 4 : i === N ? -wI / 4 : 0), y, z, [end ? wI / 2 : wI, 0.5, 0.5]); zB.set(m * (N + 1) + i, x0 + i * W, y, z, [0.09, 0.57, 0.57]); }
      for (let i = 0; i < N; i++) for (let j = 0; j < 7; j++) sr.set((m * N + i) * 7 + j, x0 + (i + 0.5) * W + (j - 3) * A * 0.15, y, z, [j === 0 || j === 6 ? 2.2 : 1, 0.68, 0.68], -0.9);
    });
    for (let i = 0; i <= N; i++) tt.set(i, x0 + i * W, 0, 0, 1);
    const c = clamp01((s?.ca ?? 0.1) / 3.5);
    for (let i = 0; i < ca.n; i++) { const m = my[[0, 1, 2, 3, 4][i % 5]]; const q = (i * 0.618) % 1; const out = i / ca.n < c; const w = wander(i, f.t * 1.4, 0.12); const a = 0.3 + ((i * 0.37) % 1) * 1.6; const r = out ? 0.62 : 0.75; ca.set(i, x0 + q * N * W + w[0], m[1] + Math.cos(a) * r + w[1] * (out ? 1 : 0.2), m[2] + Math.sin(a) * r + 0.06, out ? 0.12 : 0.075, i, f.t, 0); }
    const u = s ? s.pulse : 1;
    for (let i = 0; i < ap.n; i++) { const a = 0.75 + (i / ap.n) * 4.2; const x = -9 + mod1(u) * 18; const on = s && u < 1 && Number(s.p.stimHz ?? 1) > 0; if (on) ap.set(i, x + 0.1 * Math.sin(i), Math.cos(a - 1.57 + 0.8) * 3.2, Math.sin(a - 1.57 + 0.8) * 3.2, 1); else ap.hide(i); }
  };
};

/** Cabeza de miosina con brazo: `lean` −1…1 es el ángulo del golpe. */
const sarcomere: SceneBuilder = (k) => {
  k.view([0.24, 0.22, 1], 1.04);
  const U = 7.2; // unidades por µm
  const Mx = (SARCO.myosin / 2) * U;
  const An = SARCO.actin * U;
  const ty = [-1.9, 0, 1.9];
  const thinY: V3[] = [-2.85, -0.95, 0.95, 2.85].map((y) => [0, y, 0]);
  const mb = k.swarm('thickFilament', 3, 0xb0302e, { geo: cachedGeometry('cylx1', () => { const g = new THREE.CylinderGeometry(1, 1, 1, 18); g.rotateZ(Math.PI / 2); return g; }), exact: true });
  ty.forEach((y, i) => mb.set(i, 0, y, 0, [Mx * 2, 0.24, 0.24]));
  k.part('thickFilament').hit.push(...ty.map((y) => cap([-Mx, y, 0], [Mx, y, 0], 0.4)));
  const HN = 3 * 2 * 2 * 9;
  const heads = k.swarm('myosinHead', HN, 0xf26d5a, { geo: cachedGeometry('head', () => { const g = new THREE.SphereGeometry(1, 10, 8); g.scale(1.5, 1, 1); return g; }), exact: true });
  const necks = k.swarm('myosinHead', HN, 0xd8504a, { geo: rodGeometry(), exact: true });
  k.part('myosinHead').hit.push(cap([-Mx, 0.45, 0], [-1, 0.45, 0], 0.22), cap([1, 0.45, 0], [Mx, 0.45, 0], 0.22));
  k.ball('mLine', [0, 0, 0], [0.09, 2.7, 0.34], 0x7a4a9a);
  // Actina: dos cadenas de monómeros enrolladas, con tropomiosina y troponina; se mueven con el disco Z.
  const B = 26;
  const side = [-1, 1].map((d) => {
    const g = new THREE.Group();
    k.part('thinFilament').group.add(g);
    const ac = k.swarm('thinFilament', thinY.length * B * 2, 0x5aa9e6, { r: 0.19, exact: true, into: g });
    thinY.forEach(([, y], r) => { for (let i = 0; i < B; i++) for (const c of [0, 1]) { const a = i * 0.55 + c * Math.PI; ac.set((r * B + i) * 2 + c, d * (-(i + 0.5) * (An / B)), y + Math.sin(a) * 0.14, Math.cos(a) * 0.14, 1); } });
    const tg = new THREE.Group();
    k.part('tropomyosin').group.add(tg);
    for (const [, y] of thinY) k.tube('tropomyosin', Array.from({ length: 40 }, (_, i): V3 => { const a = i * (B * 0.55 / 39) + 0.9; return [d * (-(i / 39) * An), y + Math.sin(a) * 0.29, Math.cos(a) * 0.29]; }), 0.05, 0xf2dc55, { into: tg, seg: 60, radial: 5 });
    const tn = k.swarm('troponin', thinY.length * 6, 0x67c587, { geo: dot(k.q), exact: true, into: tg });
    thinY.forEach(([, y], r) => { for (let i = 0; i < 6; i++) tn.set(r * 6 + i, d * (-(i + 0.6) * (An / 6.2)), y + 0.1, 0.36, [0.17, 0.13, 0.12]); });
    const zg = new THREE.Group();
    k.part('zDisc').group.add(zg);
    k.tube('zDisc', Array.from({ length: 13 }, (_, i): V3 => [(i % 2 ? 0.18 : -0.18), -3.4 + i * 0.567, 0]), 0.17, 0x4a2a5a, { into: zg, seg: 40 });
    return { d, g, tg, zg };
  });
  k.part('zDisc').hit.push(cap([-8.6, -3.4, 0], [-8.6, 3.4, 0], 0.3), cap([8.6, -3.4, 0], [8.6, 3.4, 0], 0.3));
  k.part('thinFilament').hit.push(...thinY.flatMap(([, y]) => [cap([-8.4, y, 0], [-2, y, 0], 0.32), cap([8.4, y, 0], [2, y, 0], 0.32)]));
  k.part('tropomyosin').hit.push(cap([-6, 0.95, 0.3], [-4, 0.95, 0.3], 0.12));
  k.part('troponin').hit.push(ell([-3, 1.05, 0.4], 0.2), ell([3, 1.05, 0.4], 0.2));
  const ti = k.swarm('titin', 6 * 10, 0x7fd0b8, { geo: dot(k.q), exact: true });
  k.part('titin').hit.push(cap([-8, 0, 0], [-6.4, 0, 0], 0.2), cap([8, 0, 0], [6.4, 0, 0], 0.2));
  const ca = mol(k, 'calciumIon', 40, 'cube', COL.ca);
  const A = new THREE.Vector3();
  const C = new THREE.Vector3();
  return (f) => {
    const s = f.s as SarcoState | null;
    const h = (sarcoLen(s) / 2) * U;
    const act = clamp01(s?.act ?? 0);
    for (const { d, g, tg, zg } of side) { g.position.x = d * h; zg.position.x = d * h; tg.position.set(d * h, 0.09 * act, -0.05 * act); }
    let n = 0;
    ty.forEach((y) => { for (const d of [-1, 1]) for (const up of [-1, 1]) for (let i = 0; i < 9; i++) {
      const bx0 = d * (0.95 + i * ((Mx - 1.1) / 8));
      const tip = h - An; // extremo libre de la actina
      const over = Math.abs(bx0) > tip && Math.abs(bx0) < h;
      const ph = mod1(f.t * (0.5 + (i % 3) * 0.07) + i * 0.37 + (up > 0 ? 0.5 : 0) + y);
      const bound = over && act * (s?.xb ?? 0) > 0.05 && ph < 0.6;
      const lean = bound ? 0.32 - 0.64 * ease(ph / 0.6) : 0.32 * (ph - 0.6) / 0.4;
      const hy = y + up * (bound ? 0.66 : 0.52);
      A.set(bx0, y + up * 0.22, 0.04);
      C.set(bx0 + d * lean, hy, 0.06);
      rodBetween(necks, n, A, C, 0.05);
      heads.set(n, C.x, C.y, C.z, 0.13, 0, 0, up * d * (0.5 - lean));
      n++;
    } });
    let q = 0;
    for (const y of ty) for (const d of [-1, 1]) for (let i = 0; i < 10; i++) { const u = i / 9; const x = Mx + (h - Mx) * u; ti.set(q++, d * x, y + 0.16 * Math.sin(i * Math.PI) + 0.14 * (i % 2 ? 1 : -1) * clamp01((3 - sarcoLen(s)) / 1.4), 0, [0.11, 0.07, 0.07]); }
    const c = clamp01((s?.ca ?? 0.1) / 3.5);
    for (let i = 0; i < ca.n; i++) { if (i / ca.n > c) { ca.hide(i); continue; } const r = i % 4; const d = i % 2 ? 1 : -1; const j = Math.floor(i / 8) % 6; if (i % 3 === 0) ca.set(i, d * (h - (j + 0.6) * (An / 6.2)), thinY[r][1] + 0.12, 0.56, 0.11, f.t, i, 0); else { const w = wander(i, f.t * 1.2, 0.4); ca.set(i, -7 + 14 * ((i * 0.618) % 1) + w[0], -3.4 + 6.8 * ((i * 0.37) % 1) + w[1], 0.9, 0.11, f.t, i, 0); } }
  };
};

const crossBridge: SceneBuilder = (k) => {
  k.view([0.08, 0.16, 1], 1.03);
  // Actina arriba, miosina abajo, cinco cabezas visibles del modelo a cada lado del filamento.
  const act = new THREE.Group();
  k.part('actinFilament', { hit: [cap([-9.4, 2.6, 0], [9.4, 2.6, 0], 0.95)] }).group.add(act);
  const N = 30;
  const ac = k.swarm('actinFilament', N * 2, 0x5aa9e6, { geo: dot(k.q), exact: true, into: act });
  const sites = k.swarm('bindingSites', N, 0x1f5f9a, { geo: dot(k.q), exact: true, into: act });
  k.part('bindingSites', { hit: [ell([2.2, 1.95, 0.5], 0.3)] });
  const tm = new THREE.Group();
  k.part('tropomyosin', { hit: [cap([-9, 2.2, 0.8], [-7, 2.6, 0.8], 0.2)] }).group.add(tm);
  k.tube('tropomyosin', Array.from({ length: 80 }, (_, i): V3 => { const a = i * 0.21; return [-11 + i * 0.28, 2.6 + Math.sin(a) * 0.86, 0.35 + Math.cos(a) * 0.62]; }), 0.13, 0xf2dc55, { into: tm, seg: 150, radial: 7 });
  const tn = k.swarm('troponin', 5, 0x67c587, { geo: dot(k.q), exact: true, into: tm });
  for (let i = 0; i < 5; i++) tn.set(i, -8.6 + i * 4.3, 3.3, 0.7, [0.62, 0.42, 0.36]);
  k.part('troponin').hit.push(ell([-4.3, 3.3, 0.7], [0.6, 0.42, 0.36]), ell([4.3, 3.3, 0.7], [0.6, 0.42, 0.36]));
  k.tubes('thickFilamentC', Array.from({ length: 7 }, (_, j) => ({ pts: Array.from({ length: 14 }, (_x, i): V3 => { const a = i * 0.3 + (j / 7) * TAU; return [-10.4 + i * 1.6, -3.6 + Math.sin(a) * 0.55, Math.cos(a) * 0.55]; }), r: 0.3 })), 0xb0302e);
  const hx = [-7.6, -3.8, 0, 3.8, 7.6];
  const hg = hx.map((x, i) => {
    const g = new THREE.Group();
    k.part('myosinHead').group.add(g);
    k.blob('myosinHead', { add: [ell([0, 0, 0], [0.92, 0.72, 0.66]), ell([0.55, 0.34, 0.1], [0.52, 0.46, 0.46]), ell([-0.55, 0.3, 0], [0.5, 0.42, 0.42])], cut: [cap([0, 0.72, 0.5], [0, 0.4, 0.7], 0.2)], blend: 0.25 }, i === 2 ? 0xff7a62 : 0xe8604f, { cell: 0.09, name: 'mh', into: g });
    k.part('myosinHead').hit.push(ell([x, 0.7, 0], [0.9, 0.8, 0.7]));
    return g;
  });
  const arm = k.swarm('leverArm', 5, 0xf7a08a, { geo: rodGeometry(), exact: true });
  const tail = k.swarm('leverArm', 5, 0xb0302e, { geo: rodGeometry(), exact: true });
  k.part('leverArm').hit.push(...hx.map((x) => cap([x - 0.4, -2.6, 0], [x, -0.2, 0], 0.22)));
  const atp = mol(k, 'atpMol', 8, 'atp', COL.atp, { exact: true });
  const adp = mol(k, 'adpMol', 8, 'adp', COL.adp, { exact: true });
  const pi = mol(k, 'phosphateI', 10, 'pi', COL.pi, { exact: true });
  const pool = mol(k, 'atpMol', 24, 'atp', COL.atp, { exact: true });
  const pip = mol(k, 'phosphateI', 24, 'pi', COL.pi, { exact: true });
  const ca = mol(k, 'calciumIon', 20, 'cube', COL.ca, { exact: true });
  const A = new THREE.Vector3();
  const B = new THREE.Vector3();
  const C = new THREE.Vector3();
  return (f) => {
    const s = f.s as SarcoState | null;
    // Las primeras cinco cabezas del modelo; el desplazamiento de la actina sigue al acortamiento o a los golpes completados.
    const heads = s?.heads ?? [4, 4, 4, 4, 4];
    const L = s ? (2.6 - s.L) * 9 : 0;
    const dx = mod1(L / 0.72) * 0.72;
    for (let i = 0; i < N; i++) for (const c of [0, 1]) { const a = i * 0.62 - Math.floor(L / 0.72) * 0.62 + c * Math.PI; ac.set(i * 2 + c, -10.6 + i * 0.72 + dx, 2.6 + Math.sin(a) * 0.4, Math.cos(a) * 0.4, 0.47); if (!c) sites.set(i, -10.6 + i * 0.72 + dx, 2.6 + Math.sin(a) * 0.4 - 0.36, Math.cos(a) * 0.4 + 0.3, 0.13); }
    const on = clamp01(s?.act ?? 0);
    // El Ca2+ mueve troponina y tropomiosina y destapa los sitios de unión.
    tm.rotation.x = -0.24 * on;
    tm.position.set(0, 0.5 * on, 0.05);
    hg.forEach((g, i) => {
      const u = heads[i];
      const st = Math.floor(u);
      const q = u - st;
      // 0 unida con ADP+Pi · 1 golpe de fuerza · 2 rigor · 3 separada por ATP · 4 rearmada por hidrólisis.
      const bound = st <= 2 && on > 0.05 ? (st === 0 ? ease(q * 3) : 1) : st === 3 ? 1 - ease(q * 3) : 0;
      const lean = st === 0 ? 0.62 : st === 1 ? 0.62 - 1.24 * ease(q) : st === 2 ? -0.62 : st === 3 ? -0.62 : -0.62 + 1.24 * ease(q);
      const px = hx[i] - lean * 1.1;
      const py = 0.35 + bound * 0.72;
      g.position.set(px, py, 0.1);
      g.rotation.z = lean * 0.5;
      A.set(hx[i] - 0.3, -2.9, 0.3); B.set(hx[i] + 0.1, -1.9, 0.35); C.set(px, py - 0.5, 0.15);
      rodBetween(tail, i, A, B, 0.2);
      rodBetween(arm, i, B, C, 0.19);
      const site = (sw: typeof atp, show: boolean, ox = 0, oy = 0, z = 0.9) => { if (show && s) sw.set(i, px + ox, py + oy, z, 0.36); else sw.hide(i); };
      site(atp, st === 3 || (st === 2 && q > 0.45), 0, st === 2 ? -1.6 * (1 - ease((q - 0.45) / 0.5)) : 0);
      site(adp, st === 4 || st === 0 || st === 1, st === 1 ? 1.6 * ease((q - 0.5) / 0.5) : 0, st === 1 ? -1.4 * ease((q - 0.5) / 0.5) : 0);
      site(pi, st === 4 ? q > 0.2 : st === 0, 0.55 + (st === 0 ? 1.4 * ease((q - 0.6) / 0.4) : 0), 0.1 - (st === 0 ? 1.6 * ease((q - 0.6) / 0.4) : 0));
    });
    const at = clamp01((s?.atp ?? 5) / 6);
    for (let i = 0; i < 24; i++) { const w = wander(i, f.t * 0.7, 0.4); const x = -9.6 + (i * 0.618 % 1) * 19; if (i / 24 < at * 0.5) pool.set(i, x + w[0], -1.4 + ((i * 0.37) % 1) * 1.2 + w[1], 1.4, 0.26, w[2], 0, w[0]); else pool.hide(i); if (i / 24 < clamp01((s?.pi ?? 3) / 40)) pip.set(i, -x + w[1], -1.6 + ((i * 0.29) % 1) * 1.6 + w[0], 1.5, 0.2); else pip.hide(i); }
    const c = clamp01((s?.ca ?? 0.1) / 3.5);
    for (let i = 0; i < 20; i++) { if (i / 20 > c) { ca.hide(i); continue; } if (i < 10) { const b = i % 5; ca.set(i, -8.6 + b * 4.3 + (i > 4 ? 0.3 : -0.3), 3.55 + 0.5 * on, 1.05, 0.18, f.t, i, 0); } else { const w = wander(i, f.t, 0.6); ca.set(i, -9 + (i - 10) * 2 + w[0], 4.7 + w[1], 0.6, 0.18, f.t, i, 0); } }
  };
};

export const SCENES: Record<string, SceneBuilder> = { jointTypes, longBone, osteon, boneRemodel, fracture, muscleBelly, muscleFiber, sarcomere, crossBridge };
export const MODELS: Record<string, readonly ModelPack[]> = { jointTypes: ['organs'], longBone: ['organs'] };
