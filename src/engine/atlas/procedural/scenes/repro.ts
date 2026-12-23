/** Reproductor: órganos, túbulo seminífero, gametogénesis, mitosis y meiosis, ciclo ovárico y fecundación. */
import * as THREE from 'three';
import { sistersJoined, type Chromatid, type CycleState, type DivisionState, type FertState, type GametoState } from '../../../../simulation/atlas-models/cell';
import type { SceneBuilder } from '..';
import { arrow, chamber, clamp01, COL, ease, lin, mod1, openTube, path, rodBetween, rodGeometry, wander } from '../bio';
import { bx, cachedGeometry, cap, dot, ell, mergeGeometries, type Kit, type V3 } from '../kit';
import { lane } from './endocrine';

const TAU = Math.PI * 2;
const PA = [0x4f9ae8, 0xf07a5a];

/** Espermatozoide orientado hacia +X: cabeza con acrosoma, pieza intermedia y flagelo. */
const spermHead = () => cachedGeometry('spermHead', () => { const g = new THREE.SphereGeometry(1, 14, 10); g.scale(1, 0.62, 0.42); const m = new THREE.CylinderGeometry(0.2, 0.14, 1.5, 8); m.rotateZ(Math.PI / 2); m.translate(-1.6, 0, 0); return mergeGeometries([g, m])!; });
function swimmers(k: Kit, part: string, n: number, size: number) {
  const N = 9;
  const h = k.swarm(part, n, 0xf4f0ff, { geo: spermHead(), exact: true });
  const ac = k.swarm('acrosome', n, 0xf0c84a, { geo: dot(k.q), exact: true, outline: false });
  const t = k.swarm(part, n * N, 0xd8d0f4, { geo: rodGeometry(), exact: true, outline: false });
  const A = new THREE.Vector3(); const B = new THREE.Vector3();
  return (i: number, x: number, y: number, z: number, a: number, ph: number, s = 1, acro = true, tail = 1) => {
    const S = size * s;
    if (s < 0.02) { h.hide(i); ac.hide(i); for (let j = 0; j < N; j++) t.hide(i * N + j); return; }
    h.set(i, x, y, z, S, 0, 0, a);
    const c = Math.cos(a); const d = Math.sin(a);
    if (acro) ac.set(i, x + c * 0.5 * S, y + d * 0.5 * S, z, [0.62 * S, 0.5 * S, 0.44 * S], 0, 0, a); else ac.hide(i);
    const pt = (j: number, o: THREE.Vector3) => { const q = (2.2 + j * 1.05) * S; const w = Math.sin(ph * 7 - j * 0.85) * 0.09 * (j + 0.5) * S * tail; return o.set(x - c * q - d * w, y - d * q + c * w, z); };
    for (let j = 0; j < N; j++) { pt(j, A); pt(j + 1, B); rodBetween(t, i * N + j, A, B, S * (0.14 - j * 0.011)); }
  };
}

const reproOrgans: SceneBuilder = (k, o) => {
  k.view([0.06, 0.12, 1], 1.03);
  if ((o?.params?.sex ?? o?.sex) !== 'm') {
    // Corte frontal: cuerpo uterino, trompas con fimbrias, ovarios y vagina.
    const cav = [cap([-1.9, 4, 0.2], [1.9, 4, 0.2], 0.34), cap([0, 3.8, 0.2], [0, -1.2, 0.2], 0.62, 0.26), cap([0, -1.2, 0.2], [0, -4, 0.2], 0.26, 0.3)];
    k.blob('uterusR', { add: [ell([0, 3.2, 0], [3.7, 3, 2.2]), cap([0, 3, 0], [0, -1, 0], 2.6, 1.35)], cut: cav, blend: 0.8, cutBlend: 0.2, shape: (d, _x, _y, z) => Math.max(d, z - 0.25) }, 0xe58a8a, { cell: 0.17, cap: 0xf0a8a0 });
    k.blob('endometriumP', { add: [ell([0, 3.5, 0], [2.2, 1.4, 1.2]), cap([0, 3, 0], [0, -0.4, 0], 1.1, 0.5)], cut: cav, blend: 0.6, shape: (d, _x, _y, z) => Math.max(d, z - 0.34) }, 0xc84a5a, { cell: 0.13 });
    k.blob('cervix', { add: [cap([0, -1.6, 0], [0, -3.8, 0], 1.35, 1.5)], cut: cav, shape: (d, _x, _y, z) => Math.max(d, z - 0.3) }, 0xf0b8b0, { cell: 0.14 });
    k.mesh('vaginaR', k.own(openTube([[0, -3.2, 0], [0, -6, 0], [0, -9.4, 0]], (t) => 1.9 - 0.45 * t + 0.07 * Math.sin(t * 60), 0.4, { gap: 2.5, seg: 60 })), 0xe89a9a);
    k.part('vaginaR').hit.push(cap([0, -4.4, -0.5], [0, -9, -0.5], 1.6));
    for (const s of [-1, 1]) {
      const T: V3[] = [[s * 2.6, 4.7, 0], [s * 5, 5.9, 0.1], [s * 7.6, 6, 0.2], [s * 9.4, 4.9, 0.4], [s * 9.7, 3.4, 0.6]];
      k.mesh('uterineTube', k.own(openTube(T, (t) => 0.42 + 0.34 * t, 0.16, { gap: s < 0 ? 2.3 : 0, seg: 50, radial: 16 })), 0xf0a890);
      k.part('uterineTube').hit.push(...T.slice(0, 4).map((p, i) => cap(p, T[i + 1], 0.55)));
      k.tubes('fimbriae', Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * TAU; return { pts: [[s * 9.7 + Math.cos(a) * 0.5, 3.5, 0.6 + Math.sin(a) * 0.5], [s * 9.6 + Math.cos(a) * 1.1, 2.7, 0.7 + Math.sin(a) * 0.8], [s * 9.3 + Math.cos(a) * 1.3, 2 + 0.2 * (i % 2), 0.8 + Math.sin(a) * 0.9]] as V3[], r: (t: number) => 0.18 * (1 - 0.4 * t) }; }), 0xe57a80, { radial: 6 });
      k.blob('ovary', { add: [ell([s * 6.9, 1.6, 0.2], [1.75, 1.15, 1.1])], shape: s < 0 ? (d, _x, _y, z) => Math.max(d, z - 0.4) : undefined, relief: (x, y, z) => 0.05 * Math.sin(x * 5) * Math.sin(y * 6) * Math.sin(z * 5) }, 0xf3d0b8, { cell: 0.13, name: `ov${s}`, cap: 0xf7e0cc });
      k.tubes('ovarianLigament', [{ pts: [[s * 2.9, 3.6, 0], [s * 4.2, 2.6, 0.1], [s * 5.4, 1.9, 0.2]], r: 0.24 }], 0xe8c8a8);
    }
    for (const [x, y, r] of [[-6, 1.7, 0.2], [-6.5, 2.1, 0.26], [-7.2, 1.8, 0.42], [-7.9, 1.4, 0.3], [-6.8, 1, 0.24]]) { k.ball('follicles', [x, y, 0.42], r, 0xf0b0c0); k.ball('follicles', [x, y, 0.42 + r * 0.75], r * 0.42, 0xfff0d8, { hit: false }); }
    k.fuse('follicles');
    k.tube('urethraR', [[4.2, -5.4, 1], [3.9, -7.6, 1], [3.7, -9.4, 1]], 0.34, 0xf0c08a);
    k.ball('bladderRef', [4.6, -4, 0.8], [1.6, 1.3, 1.2], 0xf0c8a0, { op: 0.8 });
    return () => {};
  }
  // Corte sagital esquemático: testículo, vías espermáticas y glándulas.
  k.ball('bladderRef', [-1, 7.2, 0], [3.2, 2.5, 2.2], 0xf0c8a0);
  k.blob('prostateR', { add: [ell([-0.6, 3.6, 0], [1.8, 1.4, 1.5])], shape: (d, x, y, z) => Math.max(d, z - 0.3, 0.42 - Math.hypot(x + 0.6 - (y - 3.6) * 0.1, z - 0.3)) }, 0xd890b0, { cell: 0.12 });
  k.blob('seminalVesicle', { add: [cap([-3.4, 6.6, 0.8], [-2, 4.4, 0.8], 0.7, 0.45)], relief: (x, y, z) => 0.17 * Math.sin(x * 5) * Math.sin(y * 5 + z * 3) }, 0xf0c46a, { cell: 0.1 });
  k.ball('bulbourethral', [-1.6, 1.2, 0.5], [0.42, 0.42, 0.42], 0xe0a0c8);
  const U: V3[] = [[-0.7, 5, 0.2], [-0.6, 3.6, 0.2], [-0.4, 1.4, 0.2], [0.8, 0.2, 0.3], [3.4, 0.6, 0.3], [6.2, 0, 0.3], [8.2, -2.6, 0.3], [8.8, -6, 0.3]];
  k.blob('penisR', { add: [cap([1.2, 0.6, 0], [6, 0.9, 0], 1.25), cap([6, 0.7, 0], [8.4, -2, 0], 1.3), cap([8.4, -2, 0], [8.8, -5, 0], 1.3, 1.25), ell([8.85, -5.6, 0], [1.45, 1.2, 1.3])], blend: 0.4, shape: (d, _x, _y, z) => Math.max(d, z - 0.1) }, 0xe8a890, { cell: 0.17, cap: 0xf3c0a8 });
  k.tube('erectileTissue', [[1.6, 1.2, 0.05], [5.8, 1.5, 0.05], [8.7, -1.2, 0.05], [9.3, -4.6, 0.05]], 0.44, 0xc8505a);
  k.mesh('urethraR', k.own(openTube(U, 0.36, 0.12, { gap: 2.4, seg: 80, radial: 14 })), 0xf7dca0);
  k.part('urethraR').hit.push(...U.slice(0, -1).map((p, i) => cap(p, U[i + 1], 0.36)));
  const T: V3 = [2.6, -8, 0];
  chamber(k, 'testis', [ell(T, [2.9, 2.2, 1.9])], 0.3, 0xf3e0c8, { z: 0.1, cell: 0.13 });
  k.tubes('seminiferousT', Array.from({ length: 6 }, (_, j) => { const a = 0.4 + j * 0.62; return { pts: Array.from({ length: 13 }, (_, i): V3 => { const u = i / 12; const r = 2.3 * (1 - u) + 0.4; return [T[0] - 0.9 + Math.cos(a - 0.6) * r * 0.95 + 0.2 * Math.sin(i * 1.9), T[1] - 0.9 + Math.sin(a - 0.1) * r * 0.72 + 0.22 * Math.cos(i * 2.2), 0]; }), r: 0.17 }; }), 0xe0a060, { radial: 7 });
  k.blob('epididymis', { add: [cap([0.6, -5.9, 0.3], [-0.6, -7.6, 0.3], 0.72, 0.5), cap([-0.6, -7.6, 0.3], [0.2, -9.9, 0.3], 0.5, 0.42)], blend: 0.3, relief: (x, y) => 0.11 * Math.sin(x * 7) * Math.sin(y * 7) }, 0xd9b0e0, { cell: 0.1 });
  k.tube('vasDef', [[0.2, -9.9, 0.4], [-1.2, -8.6, 0.6], [-1.9, -4, 0.8], [-3.4, 1.6, 1], [-4.2, 7.4, 1.2], [-3.4, 9.4, 1.4], [-2.2, 8, 1.8], [-2.4, 5.6, 1.4], [-1.2, 4, 0.7]], 0.26, 0x8fc4e8);
  k.blob('scrotum', { add: [ell([1.6, -7.8, -0.6], [4.4, 3.4, 2.2])], shape: (d, _x, _y, z) => Math.max(d, -(d + 0.26), z + 0.3) }, 0xd99a80, { cell: 0.2 });
  const sp = k.swarm('spermatozoa', 40, 0xffffff, { r: 0.13, exact: true, outline: false });
  k.part('spermatozoa').hit.push(ell([-3, 0.4, 1.3], 0.3));
  const R = path([[2, -8, 0.4], [0.6, -6.2, 0.9], [-0.6, -7.6, 0.9], [0.2, -9.9, 0.8], [-1.2, -8.6, 0.9], [-1.9, -4, 1.1], [-3.4, 1.6, 1.3], [-4.2, 7.4, 1.5], [-3.4, 9.4, 1.7], [-2.2, 8, 2.1], [-2.4, 5.6, 1.7], [-1.2, 4, 1], [-0.5, 3, 0.5], ...U.slice(2)]);
  const v = new THREE.Vector3();
  return (f) => { for (let i = 0; i < 40; i++) { R(mod1(f.t * 0.04 + i / 40), v); sp.set(i, v.x + 0.06 * Math.sin(i * 3), v.y, v.z + 0.12, 1); } };
};

const seminiferous: SceneBuilder = (k) => {
  k.view([0.14, 0.2, 1], 1.03);
  // Corte transversal: de la membrana basal a la luz, del 2n al espermatozoide.
  k.mesh('basementMembrane', k.own(new THREE.TorusGeometry(8.6, 0.24, 10, 90)), 0xf3dcb0); k.part('basementMembrane').hit.push(ell([-6.1, 6.1, 0], 0.5), ell([6.1, 6.1, 0], 0.5));
  const ring = (id: string, n: number, r: number, s: V3, c: number, nuc: number, off = 0) => { const a0 = k.swarm(id, n, c, { geo: dot(k.q), exact: true }); const b = k.swarm(id, n, COL.nucleus, { geo: dot(k.q), exact: true, outline: false }); for (let i = 0; i < n; i++) { const a = ((i + off) / n) * TAU; a0.set(i, Math.cos(a) * r, Math.sin(a) * r, 0, s, 0, 0, a); b.set(i, Math.cos(a) * r, Math.sin(a) * r, s[2] * 0.72, nuc); } k.part(id).hit.push(...[0.12, 0.38, 0.63, 0.88].map((q) => ell([Math.cos(q * TAU) * r, Math.sin(q * TAU) * r, 0], [s[0] * 1.6, s[0] * 1.6, 0.6]))); };
  ring('spermatogonia', 26, 7.6, [0.72, 0.84, 0.7], 0xf0b070, 0.42);
  ring('spermatocytes', 20, 5.9, [0.86, 0.84, 0.8], 0xe58a92, 0.5, 0.5);
  ring('spermatids', 30, 4.35, [0.48, 0.42, 0.42], 0x9fc8f0, 0.25);
  k.blob('sertoliCells', { add: Array.from({ length: 6 }, (_, i) => { const a = (i / 6) * TAU + 0.26; return cap([Math.cos(a) * 8, Math.sin(a) * 8, -0.7], [Math.cos(a) * 4, Math.sin(a) * 4, -0.7], 1.15, 0.5); }) }, 0x9fd8b8, { cell: 0.24 });
  for (const [x, y] of [[-9.6, -7.6], [9.8, -7.4], [9.6, 7.8], [-10, 7.4]]) { k.ball('leydigCells', [x, y, -0.2], [1.1, 0.9, 0.8], 0xf7d060); k.ball('leydigCells', [x, y, 0.45], 0.4, COL.nucleus, { hit: false, outline: false }); }
  const sw = swimmers(k, 'spermatozoa', 22, 0.36);
  k.part('spermatozoa').hit.push(ell([0, 0, 0.3], 1.6)); k.part('acrosome').hit.push(ell([2.6, 0.8, 0.3], 0.3));
  return (f) => { for (let i = 0; i < 22; i++) { const a = (i / 22) * TAU + 0.1; const r = 3.4 + 0.2 * Math.sin(i * 3); sw(i, Math.cos(a) * r, Math.sin(a) * r, 0.2, a, f.t * 0.4 + i, 1, true, 0.6); } };
};

const gametogenesis: SceneBuilder = (k, o) => {
  k.view([0.02, 0.08, 1], 1.03);
  const egg = o?.params?.line === 'egg';
  // Genealogía: cada columna es una etapa; el contenido cromosómico va dibujado dentro de cada célula.
  const X = egg ? [-11.4, -6.6, -1, 4.4, 11.4] : [-10.6, -5.6, -0.6, 4.4, 9.8];
  const Y = egg ? [[0], [0], [0, 4.6], [0, 4.2, 5.8], [0, 4.6]] : [[0], [0], [3.2, -3.2], [4.9, 1.7, -1.7, -4.9], [4.9, 1.7, -1.7, -4.9]];
  const Rr = egg ? [[1.5], [2.1], [2.3, 0.7], [2.4, 0.6, 0.6], [0, 0]] : [[1.5], [1.95], [1.55, 1.55], [1.1, 1.1, 1.1, 1.1], [0, 0, 0, 0]];
  const ids = egg ? ['oogonium', 'primaryOocyte', 'secondaryOocyte', 'maturOocyte'] : ['spermatogonium', 'primarySpermatocyte', 'secondarySpermatocyte', 'spermatidP'];
  const cc = egg ? [0xf3c8a0, 0xf3b8a0, 0xf0a8a8, 0xf0a0b8] : [0xf0b070, 0xe58a92, 0xc890d8, 0x9fc8f0];
  const G: Array<{ g: THREE.Group; col: number; row: number }> = [];
  const chr = (g: THREE.Group, col: number, R: number, row: number) => {
    // 2n = 4 en el modelo: dos pares de homólogos. Doble (X) tras la duplicación; sencillo tras la meiosis II.
    const one = (x: number, y: number, len: number, c: number, dbl: boolean) => { for (const d of dbl ? [-1, 1] : [0]) k.tube('chromosomesG', [[x + d * 0.17 * R * 0.6, y + len, R * 0.55], [x, y, R * 0.6], [x + d * 0.17 * R * 0.6, y - len * 0.8, R * 0.55]], 0.085 * R, c, { into: g, hit: false, seg: 8, radial: 6 }); };
    if (col === 0) { one(-0.5 * R, 0.25 * R, 0.24 * R, PA[0], false); one(-0.15 * R, -0.3 * R, 0.24 * R, PA[1], false); one(0.25 * R, 0.3 * R, 0.15 * R, PA[0], false); one(0.5 * R, -0.15 * R, 0.15 * R, PA[1], false); }
    if (col === 1) { one(-0.42 * R, 0, 0.32 * R, PA[0], true); one(-0.12 * R, 0, 0.32 * R, PA[1], true); one(0.24 * R, 0, 0.2 * R, PA[0], true); one(0.52 * R, 0, 0.2 * R, PA[1], true); }
    if (col === 2) { one(-0.25 * R, 0, 0.32 * R, PA[row % 2], true); one(0.28 * R, 0, 0.2 * R, PA[(row + 1) % 2], true); }
    if (col === 3) { one(-0.22 * R, 0, 0.34 * R, PA[egg ? row % 2 : row < 2 ? 0 : 1], false); one(0.25 * R, 0, 0.22 * R, PA[egg ? (row + 1) % 2 : row < 2 ? 1 : 0], false); }
  };
  for (let c = 0; c < 4; c++) Y[c].forEach((y, r) => {
    const R = Rr[c][r];
    const g = new THREE.Group(); g.position.set(X[c], y, 0);
    const id = egg && r > 0 ? 'polarBody' : ids[c];
    k.part(id).group.add(g); k.part(id).hit.push(ell([X[c], y, 0], R));
    k.mesh(id, dot(k.q), egg && r > 0 ? 0xd8c8b8 : cc[c], { into: g, scale: [R, R, R * 0.55], op: 0.5 });
    k.mesh(id, dot(k.q), COL.nucleus, { into: g, scale: [R * 0.72, R * 0.72, R * 0.4], op: 0.3, outline: false });
    const h = new THREE.Group(); k.part('chromosomesG').group.add(h); h.position.copy(g.position);
    chr(h, c, R, r);
    G.push({ g, col: c, row: r }, { g: h, col: c, row: r });
  });
  k.part('chromosomesG').hit.push(ell([X[1], 0, 1.2], [1.1, 0.7, 0.2]));
  const AR = (a: V3, b: V3, col: number) => { const n = k.part('lineage').group.children.length; arrow(k, 'lineage', a, b, 0.06, 0x9fb4cc, { outline: false }); const g = new THREE.Group(); const p = k.part('lineage').group; while (p.children.length > n) g.add(p.children[n]); p.add(g); G.push({ g, col, row: 0 }); };
  const link = (c: number, r0: number, r1: number) => { const a: V3 = [X[c] + Rr[c][r0] + 0.15, Y[c][r0], 0]; const b: V3 = [X[c + 1] - (Rr[c + 1][r1] || 1.5) - 0.35, Y[c + 1][r1], 0]; AR(a, b, c + 1); };
  if (egg) { link(0, 0, 0); link(1, 0, 0); link(1, 0, 1); link(2, 0, 0); link(2, 0, 1); } else { link(0, 0, 0); link(1, 0, 0); link(1, 0, 1); link(2, 0, 0); link(2, 0, 1); link(2, 1, 2); link(2, 1, 3); for (let i = 0; i < 4; i++) link(3, i, i); }
  let sw: ReturnType<typeof swimmers> | null = null;
  let fin: THREE.Group | null = null;
  if (!egg) { sw = swimmers(k, 'spermatozoa', 4, 0.44); k.part('spermatozoa').hit.push(...Y[4].map((y) => ell([X[4] + 1, y, 0], [2.6, 0.6, 0.4]))); k.part('acrosome').hit.push(ell([X[4] + 3.2, 4.9, 0.3], 0.35)); } else {
    // Folículo maduro: el ovocito queda rodeado de la zona pelúcida y la corona.
    fin = new THREE.Group(); k.part('maturOocyte').group.add(fin); fin.position.set(X[4], 0, 0);
    k.mesh('zonaPellucida', k.own(new THREE.TorusGeometry(2.2, 0.17, 8, 60)), 0xbfe6f0, { into: fin });
    k.part('zonaPellucida').hit.push(ell([X[4], 2.2, 0], [0.8, 0.3, 0.3]));
    k.mesh('maturOocyte', dot(k.q), 0xf3a8b8, { into: fin, scale: [1.9, 1.9, 1.1], op: 0.6 });
    k.mesh('maturOocyte', dot(k.q), 0xd8c8b8, { into: fin, at: [0.6, 2.3, 0.4], scale: 0.4 });
    const cr = k.swarm('coronaRadiata', 26, 0xf0c890, { geo: dot(k.q), exact: true, into: fin }); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; cr.set(i, Math.cos(a) * (2.85 + 0.2 * (i % 2)), Math.sin(a) * (2.85 + 0.2 * (i % 2)), 0, 0.38); }
    k.part('coronaRadiata').hit.push(ell([X[4], -2.9, 0], [1, 0.4, 0.4])); k.part('maturOocyte').hit.push(ell([X[4], 0, 0], 1.8));
  }
  return (f) => {
    const s = f.s as GametoState | null;
    const u = s ? s.u : 5;
    for (const { g, col } of G) { const a = ease((u - col + (col ? 0.25 : 1)) * 2); g.visible = a > 0.02; g.scale.setScalar(Math.max(0.02, a)); }
    const a = ease((u - 3.75) * 1.4);
    if (sw) Y[4].forEach((y, i) => sw!(i, X[4] + 3, y, 0, 0, f.t * 0.5 + i, a));
    if (fin) { fin.visible = a > 0.02; fin.scale.setScalar(Math.max(0.02, a)); }
  };
};

/** Óvalo de Cassini de revolución: una célula que se estrangula y acaba en dos. */
function pinchGeometry(): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(1, 1, 56, 26); return g; }
function pinch(g: THREE.BufferGeometry, R: number, c: number, axis: 0 | 1, flat = 0.62) {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const a2 = c < 0.01 ? R * R : Math.max(R * R * 0.86, c * c * (c < R * 0.98 ? 1 : 1 - 0.14 * clamp01((c / R - 0.98) / 0.3)) + (R * R * 1.12 - c * c) * Math.max(0, 1 - c / (R * 1.06)));
  const xm = Math.sqrt(a2 + c * c);
  for (let j = 0, n = 0; j <= 26; j++) for (let i = 0; i <= 56; i++, n++) {
    // Separadas: cada mitad de la malla cubre un solo lóbulo.
    const x = c * c > a2 ? (i <= 28 ? -1 : 1) * (xm + Math.sqrt(c * c - a2)) / 2 - ((xm - Math.sqrt(c * c - a2)) / 2) * Math.cos((i <= 28 ? i / 28 : (i - 29) / 27) * Math.PI) : -xm * Math.cos((i / 56) * Math.PI);
    let r = Math.sqrt(Math.max(0, Math.sqrt(4 * c * c * x * x + a2 * a2) - x * x - c * c));
    // Ya separadas, cada lóbulo recupera la forma redondeada.
    if (c * c > a2) { const lo = Math.sqrt(c * c - a2); const m = (xm + lo) / 2; const w = (xm - lo) / 2; const b = clamp01((c * c - a2) / (c * c * 0.05)); r += (w * Math.sqrt(Math.max(0, 1 - ((Math.abs(x) - m) / w) ** 2)) * 1.12 * (Math.abs(x) >= lo ? 1 : 0) - r) * b; }
    const t = (j / 26) * TAU;
    const y = r * Math.cos(t); const z = -r * Math.sin(t) * flat;
    if (axis) p.setXYZ(n, -y, x, z); else p.setXYZ(n, x, y, z);
  }
  p.needsUpdate = true; g.computeVertexNormals(); g.computeBoundingSphere();
}

const division: SceneBuilder = (k, o) => {
  k.view([0.03, 0.1, 1], 1.03);
  const mei = o?.params?.division === 'meiosis';
  const mk = () => { const g = k.own(pinchGeometry()); return { g, m: k.mesh('cellMembraneD', g, 0x8fc4e8, { op: 0.3, ghost: true }) }; };
  const M = [mk(), mk(), mk()];
  k.part('cellMembraneD', { hit: [{ k: 'box', c: [0, 0, -1], h: [mei ? 9 : 9.2, 6.4, 1] }], anchor: [-4.3, 4.3, 0] });
  const nuc = [0, 1, 2, 3].map(() => k.mesh('nuclearEnvelope', dot(k.q), COL.nucleus, { op: 0.32, ghost: true }));
  k.part('nuclearEnvelope').hit.push(ell([0, 0, -0.3], [2.8, 2.8, 0.6]));
  const nn = k.swarm('nucleolusD', 4, COL.nucleolus, { geo: dot(k.q), exact: true });
  k.part('nucleolusD').hit.push(ell([1.4, -1.2, 0.2], 0.4));
  const arm = (id: string) => k.swarm(id, 16, 0xffffff, { geo: cachedGeometry('arm', () => { const g = new THREE.CapsuleGeometry(0.5, 1, 5, 9); g.translate(0, 0.5, 0); return g; }), exact: true });
  const ch = arm('chromosomes');
  const cm = k.swarm('centromere', 8, 0xf7e06a, { geo: dot(k.q), exact: true });
  k.part('chromosomes').hit.push(ell([-1.2, 1, 0.5], [0.8, 1, 0.4])); k.part('centromere').hit.push(ell([1.2, 1, 0.8], 0.3));
  const cs = k.swarm('centrosome', 6, 0xf0a04a, { geo: dot(k.q), exact: true });
  k.part('centrosome').hit.push(ell([-4.8, 0, 0.3], 0.5), ell([4.8, 0, 0.3], 0.5));
  const fb = k.swarm('spindle', 72, 0xbfe0a8, { geo: rodGeometry(), exact: true, outline: false });
  k.part('spindle').hit.push(ell([-2.6, 0, 0.1], [1, 0.8, 0.3]), ell([2.6, 0, 0.1], [1, 0.8, 0.3]));
  const xo = k.swarm('chiasma', 2, 0xffffff, { geo: cachedGeometry('chi', () => new THREE.TorusGeometry(0.42, 0.07, 6, 20)), exact: true, glow: 0.6, outline: false });
  k.part('chiasma').hit.push(ell([0, 1.2, 0.8], 0.4));
  type T = [number, number, number, number];
  const home = (c: Chromatid, R: number, cx = 0, cy = 0): T => { const a = (c.type * 2 + c.par) * 1.57 + 0.6; return [cx + Math.cos(a) * R, cy + Math.sin(a) * R, 0, a * 0.9 + 0.4]; };
  const LEN = (c: Chromatid) => (c.type ? 0.62 : 1);
  const target = (st: number, c: Chromatid): T => {
    const s = c.sis ? 1 : -1;
    if (!mei) {
      const i = c.type * 2 + c.par - 1.5;
      const sd = c.pole1 ? 1 : -1;
      if (st <= 2) { const h = home(c, 1.6); return [h[0] + s * 0.2 * Math.cos(h[3]), h[1] + s * 0.2 * Math.sin(h[3]), 0, h[3]]; }
      if (st === 3) { const h = home(c, 1.6); return [h[0] * 0.55 + s * 0.2, h[1] * 0.4 + i * 1.1, 0, h[3] * 0.3]; }
      if (st === 4) return [s * 0.2, i * 1.75, 0, 0];
      if (st === 5) return [sd * 3.1, i * 1.25, 0, sd * 0.25 * i];
      if (st === 6) return [sd * 4.1, i * 0.62, 0, sd * 0.34 * i];
      return home(c, 1.1, sd * 4.7);
    }
    const y = c.type ? -1.9 : 1.5; const sd = c.pole1 ? 1 : -1; const s2 = c.pole2 ? 1 : -1; const cx = sd * 5.1;
    if (st <= 1) { const h = home(c, 1.6); return [h[0] + s * 0.2 * Math.cos(h[3]), h[1] + s * 0.2 * Math.sin(h[3]), 0, h[3]]; }
    const p = c.par ? 1 : -1;
    if (st === 2) return [p * 0.42 + s * 0.17, y, 0, 0];
    if (st === 3) return [sd * 0.5 + s * 0.17, y, 0, 0];
    if (st === 4) return [sd * 3.2 + s * 0.17, y * 0.8, 0, 0];
    if (st === 5) return [cx + s * 0.17, y * 0.6, 0, 0];
    if (st === 6) return [cx + (c.type ? 1 : -1) * 0.9 + s * 0.17, (c.type ? -1 : 1) * 0.35, 0, 0.4 * (c.type ? 1 : -1)];
    if (st === 7) return [cx + (c.type ? 1.05 : -1.05), s * 0.2, 0, Math.PI / 2];
    if (st === 8) return [cx + (c.type ? 0.85 : -0.85), s2 * 2.1, 0, Math.PI / 2];
    return [cx + (c.type ? 0.6 : -0.6), s2 * 3.5, 0, 0.3];
  };
  const A = new THREE.Vector3(); const B = new THREE.Vector3();
  return (f) => {
    const s = f.s as DivisionState | null;
    const st = s?.stage ?? 0;
    const x = s?.x ?? 0;
    const e = ease(x * 1.25);
    const joined = s ? sistersJoined(s) : false;
    const last = mei ? 9 : 7;
    // Condensación: hilos finos en interfase, cromosomas gruesos en división.
    const cond = st <= 1 ? 0.1 : st === 2 ? 0.1 + 0.9 * ease(x * 2) : st === last ? 1 - 0.75 * ease(x * 1.4 - 0.3) : 1;
    // Membranas.
    const stage1 = mei ? 5 : 7; const ana = mei ? 4 : 5;
    const sep = st < ana ? 0 : st === ana ? 2.6 * e : st < stage1 ? 2.6 + 1.4 * e : st === stage1 ? 4 + 1.1 * e : 5.1;
    const two = sep > 5.05 && mei;
    const R0 = 5.6; const c1 = Math.min(5.1, sep);
    M[0].m.visible = !two;
    if (!two) pinch(M[0].g, R0 - 0.36 * c1, c1, 0);
    const sep2 = !mei || st < 8 ? 0 : st === 8 ? 2.1 * e : 2.1 + 1.45 * e;
    [M[1], M[2]].forEach((m, i) => { m.m.visible = two; if (two) { pinch(m.g, 3.75 - 0.3 * sep2, sep2, 1); m.m.position.set(i ? 5.1 : -5.1, 0, 0); } });
    // Envoltura nuclear: presente en interfase, se desmonta y vuelve a formarse.
    const NE = nuc.map((): [number, number, number] => [0, 0, 0]);
    if (st <= 1) NE[0] = [0, 0, 2.9]; else if (st === 2) NE[0] = [0, 0, x < 0.75 ? 2.9 : 2.9 * (1 + (x - 0.75) * 0.3) * (x > 0.93 ? 0 : 1)];
    if (!mei && st >= 6) { const r = 2 * ease(st === 6 ? x * 1.4 - 0.3 : 1); NE[0] = [-(st === 6 ? 4.1 : lin([4.1, 0, 0], [4.7, 0, 0], e)[0]), 0, r]; NE[1] = [-NE[0][0], 0, r]; }
    if (mei && st === 5) { const r = 1.9 * ease(x * 2); NE[0] = [-5.1, 0, r]; NE[1] = [5.1, 0, r]; }
    if (mei && st === 9) { const r = 1.35 * ease(x * 1.6 - 0.3); [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([a, b], i) => { NE[i] = [a * 5.1, b * 3.5, r]; }); }
    nuc.forEach((m, i) => { const [a, b, r] = NE[i]; m.visible = r > 0.05; m.position.set(a, b, -0.2); m.scale.set(r || 0.01, r || 0.01, (r || 0.01) * 0.6); if (r > 0.6 && (st <= 1 || st === last)) nn.set(i, a + r * 0.5, b - r * 0.45, 0.3, r * 0.16); else nn.hide(i); });
    // Cromátidas.
    const list = s?.ch ?? [];
    const P: Array<{ x: number; y: number; c: Chromatid }> = [];
    for (let i = 0; i < 8; i++) {
      const c = list[i];
      if (!c) { ch.hide(i * 2); ch.hide(i * 2 + 1); cm.hide(i); continue; }
      const t0 = st > 0 ? target(st - 1, c) : target(0, c);
      const t1 = target(st, c);
      let px = t0[0] + (t1[0] - t0[0]) * e; let py = t0[1] + (t1[1] - t0[1]) * e; const an = t0[3] + (t1[3] - t0[3]) * e;
      if (st === 1) { const h = home(c, 1.6); const q = ease(x * 1.1); px = h[0] + (t1[0] - h[0]) * q; py = h[1] + (t1[1] - h[1]) * q; }
      const w = st <= 1 ? wander(i, f.t * 0.6, 0.18) : ([0, 0, 0] as V3); px += w[0] * (c.sis ? 0.4 : 1); py += w[1];
      const L = LEN(c) * (1.15 - 0.15 * cond) * (st === last ? 1 - 0.45 * e : 1); const th = 0.15 + 0.32 * cond;
      const anaphase = (!mei && st === 5) || (mei && (st === 4 || st === 8));
      // En anafase los brazos se retrasan respecto al centrómero.
      const bend = anaphase ? 0.75 * Math.sin(Math.PI * clamp01(x)) : 0;
      const dir = mei && st === 8 ? (c.pole2 ? 1 : -1) : c.pole1 ? 1 : -1;
      const spread = joined && cond > 0.5 && !(mei && st === 2) ? 0.17 * (c.sis ? 1 : -1) : 0;
      const tint = (g: number) => PA[g];
      const vertical = mei && st >= 7;
      const lagU = vertical ? (Math.cos(an) > 0.5 ? 0 : bend * -dir) : bend * dir;
      ch.set(i * 2, px, py, 0.3, [th, L * 0.78, th], 0, 0, an - spread + lagU); ch.color(i * 2, tint(c.seg[0]));
      ch.set(i * 2 + 1, px, py, 0.3, [th, L, th], 0, 0, an + Math.PI + spread - lagU); ch.color(i * 2 + 1, tint(c.seg[1]));
      if (cond > 0.3) cm.set(i, px, py, 0.46, 0.2 * (0.5 + 0.5 * cond)); else cm.hide(i);
      P.push({ x: px, y: py, c });
    }
    // Entrecruzamiento visible entre homólogos.
    for (let t = 0; t < 2; t++) { if (mei && s && st === 2 && s.crossed && x > 0.55) xo.set(t, 0, (t ? -1.9 : 1.5) - 0.75 * (t ? 0.62 : 1), 0.8, 1.2 * (1 + 0.12 * Math.sin(f.t * 4))); else xo.hide(t); }
    // Huso: polos y fibras a cada centrómero.
    const act1 = mei ? st >= 2 && st <= 4 : st >= 2 && st <= 6; const pq = st === 2 ? ease(x * 1.2) : 1;
    const poleX = 4.9 * pq + (st === ana ? 0.7 * e : st > ana ? 0.7 : 0);
    const act2 = mei && st >= 6 && st <= 8; const pq2 = st === 6 ? ease(x * 1.2) : 1; const poleY = 3 * pq2 + (st === 8 ? 0.6 * e : 0);
    for (let i = 0; i < 6; i++) cs.hide(i);
    if (st < 2) { cs.set(0, -3.3, 0.4, 0.2, 0.28); if (st === 1) cs.set(1, -3.3, 0.4 - 0.6 * e, 0.2, 0.28); }
    if (act1) { const y0 = st === 2 ? 0.2 * (1 - pq) : 0; const lx = st === 2 ? -3.3 + (-poleX + 3.3) * pq : -poleX; const rx = st === 2 ? -3.3 + (poleX + 3.3) * pq : poleX; cs.set(0, lx, y0, 0.1, 0.36); cs.set(1, rx, y0 + (st === 2 ? 3.4 * Math.sin(pq * Math.PI) : 0), 0.1, 0.36); }
    if (act2) for (const [i, a] of [[0, -1], [1, 1]] as const) { cs.set(i * 2, a * 5.1, poleY, 0.1, 0.3); cs.set(i * 2 + 1, a * 5.1, -poleY, 0.1, 0.3); }
    if ((!mei && st === 7) || (mei && st === 5)) { cs.set(0, -5.6 - 1.6 * e, 0.4, 0.2, 0.28); cs.set(1, 5.6 + 1.6 * e, 0.4, 0.2, 0.28); }
    let n = 0;
    const fib = (ax: number, ay: number, qx: number, qy: number, r = 0.035) => { if (n < 72) rodBetween(fb, n++, A.set(ax, ay, 0.1), B.set(qx, qy, 0.25), r); };
    if (act1 && (st > 2 || x > 0.6)) { for (const p of P) { const attach = st >= 3; if (attach) { const sd = mei ? (p.c.pole1 ? 1 : -1) : st >= 5 ? (p.c.pole1 ? 1 : -1) : p.c.sis ? 1 : -1; if (st < 6) fib(sd * poleX, 0, p.x, p.y, 0.05); } } for (let i = -4; i <= 4; i++) { fib(-poleX, 0, 0.6, i * 0.95 * (st > ana ? 0.3 : 1)); fib(poleX, 0, -0.6, i * 0.95 * (st > ana ? 0.3 : 1)); } for (let i = 0; i < 5; i++) for (const d of [-1, 1]) { const a = (i - 2) * 0.5; fib(d * poleX, 0, d * (poleX + 0.9 * Math.cos(a)), 1.2 * Math.sin(a)); } }
    if (act2 && (st > 6 || x > 0.5)) { if (st >= 7) for (const p of P) { const d = st === 8 ? (p.c.pole2 ? 1 : -1) : p.c.sis ? 1 : -1; fib((p.c.pole1 ? 1 : -1) * 5.1, d * poleY, p.x, p.y, 0.05); } for (const a of [-5.1, 5.1]) for (let i = -2; i <= 2; i++) { fib(a, poleY, a + i * 0.8, -0.4); fib(a, -poleY, a + i * 0.8, 0.4); } }
    while (n < 72) fb.hide(n++);
  };
};

const ovaryCycle: SceneBuilder = (k) => {
  k.view([0.04, 0.1, 1], 1.03);
  // Eje: hipófisis arriba, ovario cortado a la izquierda y endometrio a la derecha.
  k.blob('pituitaryN', { add: [ell([-1, 9, 0], [1.1, 0.95, 0.9]), ell([0.5, 9, 0], [0.8, 0.85, 0.8]), cap([-0.2, 9.8, 0], [-0.1, 11.4, 0], 0.32, 0.5)], blend: 0.3 }, 0xe89ab0, { cell: 0.11 });
  k.blob('ovary', { add: [ell([-6.6, -1.4, 0], [5.2, 4.4, 2.6])], shape: (d, _x, _y, z) => Math.max(d, z - 0.1), relief: (x, y, z) => 0.08 * Math.sin(x * 2.4) * Math.sin(y * 2.6) * Math.sin(z * 3) }, 0xf0c0a8, { cell: 0.24, cap: 0xf7dcc8 });
  k.tubes('ovaryVessels', [{ pts: [[-6.6, -5.8, 0.2], [-6.6, -3.6, 0.3], [-7.4, -2, 0.3]], r: 0.24 }, { pts: [[-6.6, -3.6, 0.3], [-5.6, -2, 0.3]], r: 0.18 }], COL.artery);
  for (const a of [2.2, 2.6, 3, 3.4, 3.8]) { const p: V3 = [-6.6 + Math.cos(a) * 4.3, -1.4 + Math.sin(a) * 3.5, 0.1]; k.ball('primordialFollicles', p, 0.42, 0xf0a8b8); k.ball('primordialFollicles', [p[0], p[1], 0.38], 0.22, 0xfff0d8, { hit: false }); }
  k.fuse('primordialFollicles');
  const fol = new THREE.Group(); k.part('growingFollicle', { hit: [ell([-4.6, 0.6, 0.2], [1.7, 1.7, 0.8])], anchor: [-4.6, 1, 0.4] }).group.add(fol);
  k.blob('growingFollicle', { add: [ell([0, 0, 0], [1, 1, 0.8])], shape: (d, _x, _y, z) => Math.max(d, -(d + 0.2), z - 0.12) }, 0xe88aa0, { cell: 0.07, into: fol });
  k.mesh('growingFollicle', dot(k.q), 0x9fd8f0, { into: fol, scale: [0.8, 0.8, 0.3], at: [0, 0, -0.25], op: 0.75, outline: false });
  const cum = k.swarm('growingFollicle', 12, 0xf0a8b8, { geo: dot(k.q), exact: true, into: fol, outline: false });
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; cum.set(i, 0.42 + Math.cos(a) * 0.31, -0.3 + Math.sin(a) * 0.31, 0.05, 0.12); }
  const ooc = k.ball('oocyteP', [0, 0, 0], 0.42, 0xfff0d0, { hit: false }); k.part('oocyteP', { hit: [ell([-4.3, 0.3, 0.7], 0.42)], anchor: [-4.3, 0.3, 0.7] });
  const cl = new THREE.Group(); k.part('corpusLuteum', { hit: [ell([-4.6, 0.6, 0.3], [1.5, 1.4, 0.7])], anchor: [-4.6, 0.6, 0.6] }).group.add(cl); cl.position.set(-4.6, 0.6, 0.1);
  k.blob('corpusLuteum', { add: [ell([0, 0, 0], [1.6, 1.5, 0.9])], relief: (x, y, z) => 0.18 * Math.sin(x * 4 + 1) * Math.sin(y * 4) + 0.06 * Math.sin(z * 6), shape: (d, x, y) => Math.max(d, -(Math.hypot(x, y) - 0.4)) }, 0xf5c84a, { cell: 0.1, into: cl });
  // Endometrio: capa basal fija y capa funcional cuyo grosor depende del estado.
  k.blob('myometriumP', { add: [bx([7, -6.2, -0.6], [5.4, 1.3, 2])] }, 0xb84a4a, { cell: 0.26, stripes: 3, stripeAxis: 1 });
  k.blob('endoBasal', { add: [bx([7, -4.5, -0.6], [5.4, 0.42, 2])] }, 0xe58a92, { cell: 0.22 });
  const en = new THREE.Group(); en.position.set(7, -4.1, -0.6); k.part('endometriumP', { hit: [{ k: 'box', c: [7, -2.4, -0.4], h: [5.4, 1.6, 2] }], anchor: [10, -2, 1.4] }).group.add(en);
  k.blob('endometriumP', { add: [bx([0, 1, 0], [5.4, 1, 2])], cut: Array.from({ length: 6 }, (_, i) => cap([-4.5 + i * 1.8, -0.4, 1.9], [-4.5 + i * 1.8, 2.4, 1.9], 0.3)), relief: (x) => 0.05 * Math.sin(x * 5) }, 0xf0a0a8, { cell: 0.17, into: en });
  k.tubes('spiralArteries', Array.from({ length: 5 }, (_, i) => ({ pts: Array.from({ length: 12 }, (_, j): V3 => [-3.6 + i * 1.8 + 0.2 * Math.sin(j * 1.8), 0.05 + j * 0.16, 1.98 + 0.12 * Math.cos(j * 1.8)]), r: 0.085 })), COL.artery, { into: en, hit: false, radial: 6 });
  k.part('spiralArteries').hit.push(ell([5.2, -2.8, 1.5], [0.4, 1, 0.3]));
  const bl = k.swarm('menstrualFlow', 40, 0xc0283a, { r: 0.2, exact: true, outline: false });
  k.part('menstrualFlow').hit.push(ell([9, 0.6, 1], 0.4));
  const L = { fsh: lane(k, 'fshP', [[-1.6, 8.2, 0.4], [-5, 6.6, 0.6], [-6.4, 3.4, 0.5]], 0x7fd06a, 'tetra', { n: 14 }), lh: lane(k, 'lhP', [[-0.4, 8, 0.4], [-2.6, 5.4, 0.8], [-3.6, 2.6, 0.6]], 0xf5a84a, 'dimer', { n: 16 }), e2: lane(k, 'estradiolP', [[-2.6, 1.6, 0.8], [2, 3, 1], [5.4, 0.6, 1]], 0xf07ac0, 'hex', { n: 16 }), p4: lane(k, 'progesteroneP', [[-2.6, -0.2, 0.8], [1.6, -0.6, 1], [4, -0.8, 1]], 0x8fa0f5, 'cube', { n: 16 }) };
  const end = new THREE.Vector3();
  const tr = path([[-3.6, 1.8, 0.8], [-1.6, 4, 1.2], [1.4, 5.6, 1.2], [5, 5.4, 1], [9, 4, 0.8]]);
  k.tube('uterineTube', [[-2.4, 3.1, -0.4], [-0.6, 5, -0.2], [2.4, 6.1, -0.2], [6, 5.4, -0.2], [9.6, 3.6, -0.2]], 0.55, 0xf0a890, { op: 0.8 });
  return (f) => {
    const s = f.s as CycleState | null;
    const d = s?.day ?? 10; const Lc = Number(s?.p.cycleLength ?? 28); const ov = Lc - 14;
    const ph = (s?.ph ?? 0) * 0.16;
    L.fsh(clamp01(s?.fsh ?? 0.4), ph); L.lh(clamp01(s?.lh ?? 0.3), ph + 0.2); L.e2(clamp01(s?.e2 ?? 0.5), ph + 0.4); L.p4(clamp01(s?.p4 ?? 0.3), ph + 0.1);
    const pre = d < ov; const r = pre ? 0.35 + 1.5 * Math.pow(clamp01((s?.fol ?? 14) / 21), 0.8) : 0;
    fol.visible = pre; fol.scale.setScalar(Math.max(0.05, r)); const fx: V3 = [-4.8 + 0.6 * clamp01(d / ov), 0.2 + 0.9 * clamp01(d / ov), 0.15]; fol.position.set(...fx);
    ooc.visible = d < ov + 6;
    if (pre) { ooc.position.set(fx[0] + 0.42 * r, fx[1] - 0.3 * r, 0.32); ooc.scale.setScalar(0.12 + 0.13 * r); } else { tr(clamp01((d - ov) / 6), end); ooc.position.copy(end); ooc.scale.setScalar(0.36); }
    const lu = clamp01((d - ov) / 3) * (1 - 0.75 * clamp01((d - ov - 10) / 4)); cl.visible = !pre && lu > 0.03; cl.scale.setScalar(Math.max(0.05, lu)); if (!pre) { cl.position.set(-4.4, 0.6, 0.1); }
    en.scale.y = 0.22 + (s?.endo ?? 8) * 0.17;
    const men = d < 5 ? 1 - d / 6 : 0;
    for (let i = 0; i < 40; i++) { const u = mod1(f.t * 0.12 + i * 0.618); if (i / 40 < men) bl.set(i, 2.2 + 9.6 * ((i * 0.7549) % 1), -4 + en.scale.y * 2 + u * 2.2, 1.2, 1 - 0.5 * u); else bl.hide(i); }
  };
};

const fertilization: SceneBuilder = (k) => {
  k.view([0.02, 0.08, 1], 1.04);
  const R = 5.6;
  // Zona pelúcida y corona abiertas en el plano; dentro, ovocito y luego blastómeros.
  k.mesh('zonaPellucida', k.own(new THREE.TorusGeometry(R + 0.75, 0.52, 14, 100)), 0x9fd8e8, { op: 0.75 }); k.part('zonaPellucida').hit.push(...[0.7, 2.4, 3.9, 5.5].map((a) => ell([Math.cos(a) * (R + 0.75), Math.sin(a) * (R + 0.75), 0], 0.9)));
  const cr = k.swarm('coronaRadiata', 58, 0xf0c890, { geo: dot(k.q), exact: true });
  for (let i = 0; i < 58; i++) { const a = (i / 58) * TAU; const g = Math.abs(a - Math.PI) < 0.24; if (g) cr.hide(i); else cr.set(i, Math.cos(a) * (R + 1.95 + 0.42 * (i % 2)), Math.sin(a) * (R + 1.95 + 0.42 * (i % 2)), -0.3, 0.52); }
  k.part('coronaRadiata').hit.push(ell([2.4, 8, 0], [1.6, 0.6, 0.5]), ell([2.4, -8, 0], [1.6, 0.6, 0.5]), ell([8, 0, 0], [0.6, 1.6, 0.5]));
  const oo = k.mesh('oocyteP', dot(k.q), 0xf3b0b0, { scale: [R, R, 1.6], op: 0.55, at: [0, 0, -1.7] }); k.part('oocyteP').hit.push(ell([1.4, -3, -0.8], [3.4, 1.8, 1]));
  const bl = Array.from({ length: 8 }, () => { const g = new THREE.Group(); k.part('blastomeres').group.add(g); k.mesh('blastomeres', dot(k.q), 0xf3b0b0, { into: g, op: 0.62 }); k.mesh('blastomeres', dot(k.q), COL.nucleus, { into: g, scale: 0.36, at: [0, 0, 0.35], outline: false }); return g; });
  k.part('blastomeres').hit.push(ell([0, 0, 0], [3.8, 3.8, 1.6]));
  k.ball('polarBody', [1.2, R + 0.05, 0.4], [0.62, 0.42, 0.4], 0xd8c8b8); const pb2 = k.ball('polarBody', [2.6, R - 0.55, 0.4], [0.55, 0.4, 0.4], 0xd8c8b8, { hit: false });
  const gr = k.swarm('corticalGranules', 60, 0xf0a04a, { r: 0.19, exact: true }); k.part('corticalGranules').hit.push(ell([-4, 3.6, 0.2], 0.5));
  const pn = [0xf07a5a, 0x4f9ae8].map((c, i) => { const g = new THREE.Group(); k.part('pronuclei').group.add(g); k.mesh('pronuclei', dot(k.q), c, { into: g, op: 0.42, ghost: true }); for (const [x, L] of [[-0.35, 0.5], [0.3, 0.32]]) k.tube('pronuclei', [[x, L, 0.35], [x + 0.08, 0, 0.45], [x, -L * 0.9, 0.35]], 0.12, PA[1 - i], { into: g, hit: false, seg: 8, radial: 7 }); return g; });
  k.part('pronuclei').hit.push(ell([0, 0, 0.6], [2, 1.1, 0.5]));
  const sw = swimmers(k, 'spermatozoa', 15, 0.5); k.part('spermatozoa').hit.push(ell([-11, 2, 0.3], [2.4, 0.7, 0.4])); k.part('acrosome').hit.push(ell([-8.4, -0.4, 0.4], 0.35));
  const POS: Record<number, V3[]> = { 1: [[0, 0, 0]], 2: [[-2.35, 0, 0], [2.35, 0, 0]], 4: [[-2.2, 2.1, 0], [2.2, 2.1, 0], [-2.2, -2.1, 0.3], [2.2, -2.1, 0.3]], 8: [[-2.9, 2, -0.6], [0, 3.1, 0.6], [2.9, 2, -0.6], [-1.7, 0, 1], [1.7, 0, 1], [-2.9, -2, -0.6], [0, -3.1, 0.6], [2.9, -2, -0.6]] };
  const RD: Record<number, number> = { 1: 5.2, 2: 3, 4: 2.5, 8: 1.95 };
  return (f) => {
    const s = f.s as FertState | null;
    const u = s?.u ?? 0.2; const st = Math.min(7, Math.floor(u)); const q = u - st;
    // Un solo espermatozoide entra; los demás quedan fuera por el bloqueo de la zona.
    for (let i = 0; i < 15; i++) {
      const a = i === 0 ? Math.PI : Math.PI + (i % 2 ? 1 : -1) * (0.32 + 0.2 * Math.floor((i + 1) / 2));
      const far = 13 + (i % 3) * 1.3; const near = i === 0 ? R + 2.2 : R + 2.5 + (i % 3) * 0.7;
      const ap = ease(Math.min(1, u * (i === 0 ? 1 : 0.8 + 0.05 * (i % 4))));
      let r = far + (near - far) * ap; let sc = 1; let acro = true;
      if (i === 0) { if (st === 1) { r = R + 2.2 - 1.9 * ease(q); acro = q < 0.45; } if (st === 2) { r = R + 0.3 - 1.6 * ease(q * 1.4); acro = false; sc = 1 - ease(q * 1.5 - 0.5); } if (st > 2) sc = 0; }
      if (u > 5 && i) sc = 1 - ease(u - 5);
      sw(i, Math.cos(a) * r, Math.sin(a) * r, 0.5, a + Math.PI, f.t * 0.6 + i, sc, acro, i === 0 && st === 2 ? 0.2 : 1);
    }
    const ex = st < 2 ? 0 : st === 2 ? ease(q * 1.3) : 1;
    for (let i = 0; i < 60; i++) { const a = Math.PI + (i % 2 ? 1 : -1) * ((i / 60) * Math.PI); const w = clamp01(ex * 2.4 - (i / 60) * 1.3); const r = R - 0.42 + w * 1.05; if (w >= 0.99) gr.hide(i); else gr.set(i, Math.cos(a) * r, Math.sin(a) * r, 0.3, 1 - 0.6 * w); }
    pn.forEach((g, i) => { const on = u >= 2.4 && u < 5; g.visible = on || (i === 0 && u < 2.4); const m = ease((u - 3) / 1.6); const a0: V3 = i === 0 ? [3.2, 2.2, 0.8] : [-3.6, 0, 0.8]; const p = lin(a0, [i === 0 ? 0.75 : -0.75, 0, 0.8], m); g.position.set(...p); g.scale.setScalar((i === 0 ? 1.2 : 1.35) * (i === 0 ? 1 : 0.4 + 0.6 * ease((u - 2.4) / 0.8)) * (u > 4.6 ? 1 - 0.6 * ease((u - 4.6) / 0.4) : 1)); });
    pb2.visible = u >= 2.7;
    oo.visible = u < 5;
    const n = st < 5 ? 0 : st === 5 ? 2 : st === 6 ? 4 : 8;
    bl.forEach((g, i) => { if (i >= n) { g.visible = false; return; } g.visible = true; const par = POS[n / 2][Math.floor(i / 2) % (n / 2)]; const e = ease(q * 1.6); const p = lin(par, POS[n][i], e); g.position.set(p[0], p[1], p[2] - 0.4); const r0 = RD[n / 2]; g.scale.setScalar((r0 * 0.8 + (RD[n] - r0 * 0.8) * e)); g.scale.z *= 0.7; });
  };
};

export const SCENES: Record<string, SceneBuilder> = { reproOrgans, seminiferous, gametogenesis, division, ovaryCycle, fertilization };
