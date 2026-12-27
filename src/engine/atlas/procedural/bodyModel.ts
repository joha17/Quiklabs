/** Cuerpo desmontable: capas por sistema a partir de los parámetros anatómicos comunes. */
import * as THREE from 'three';
import { CAVITIES, FACE, LIPS, NODES, NODES_ORGAN, ORGANS, PAL, SKIN, SKIN_FINE, TUBES, type Organ, type Sex, type SystemId } from '../../../atlas/anatomy';
import { ell, Kit, mergeGeometries, sphere, tubeGeometry, type MeshOpts, type Update, type V3 } from './kit';
import { toFemale } from '../models/female';
import { femaleModel, model } from '../models';
import { rodBetween, rodGeometry } from './bio';
import { fieldOf, type Field, lip } from './sdf';
import type { ThermoState } from '../../../simulation/atlas-models/endocrine';
import type { HeartState } from '../../../simulation/atlas-models/circulation';
import type { AutoState } from '../../../simulation/atlas-models/neuro';

export interface BodyOptions {
  systems: SystemId[];
  sex: Sex;
  /** Piel opaca (sesión tegumentaria) o silueta translúcida. */
  skin?: 'solid' | 'ghost' | 'none';
  variant?: 'cavities' | 'planes';
  /** Factor de celda para vistas con muchas capas. */
  coarse?: number;
  /** Órganos sueltos que se ven a través de la piel, además de los sistemas. */
  through?: string[];
}

export const RELIEF: Record<string, Field> = {
  // Surcos: ondas deformadas por otras ondas dan circunvoluciones irregulares.
  gyri: (x, y, z) => {
    const a = x * 1.5 + 1.1 * Math.sin(y * 1.3 + z * 0.5);
    const b = y * 1.6 + 1.2 * Math.sin(z * 1.25 + x * 0.9);
    const c = z * 1.5 + 1.1 * Math.sin(x * 1.4 + y * 0.6);
    const g = Math.sin(a) * Math.cos(b) + Math.sin(b) * Math.cos(c) + Math.sin(c) * Math.cos(a);
    return 0.3 * Math.exp(-g * g * 3.6);
  },
  folia: (_x, y, z) => 0.12 * Math.sin(y * 7 + z * 1.2),
  lobes: (x, y, z) => 0.1 * Math.sin(x * 2.2) * Math.sin(y * 2) * Math.sin(z * 2.1),
  // Cisuras: oblicua en ambos pulmones y horizontal solo en el derecho.
  lung: (x, y, z) => {
    const o = (y - 125 - 1.05 * z) * 0.69;
    const h = x < 0 && z > 0.5 ? y - 128.4 : 9;
    return 0.42 * Math.exp(-(o * o) / 0.09) + 0.42 * Math.exp(-(h * h) / 0.06);
  },
  rings: (_x, y) => 0.06 * Math.sin(y * 7),
};

function organ(k: Kit, o: Organ, coarse: number, sex: Sex, tone?: number): void {
  // Con músculos encima, huesos y vasos apenas asoman: van un nivel por debajo para no pasar del presupuesto.
  const q = coarse > 2 && k.q === 'HIGH' && o.sys.includes('skeletal') ? 'MEDIUM' : k.q;
  if (k.model(o.id, o.id === 'bladder' && sex === 'f' ? 'bladderF' : o.id, REAL[o.id]?.color ?? tone ?? o.color, { ...realOpts(o.id, o.sys.includes('muscular')), q })) return;
  const cell = (o.cell ?? 0.4) * coarse;
  if (o.relief === 'dome') {
    k.blob(o.id, { add: o.add, blend: o.blend, shape: (d, _x, y) => lip(0.55, Math.abs(d) - 0.55, 104 - y) }, tone ?? o.color, { cell, stripes: 3, stripeAxis: 0 });
    return;
  }
  k.blob(o.id, { add: o.add, cut: o.cut, blend: o.blend, cutBlend: 0.5, relief: o.relief ? RELIEF[o.relief] : undefined }, tone ?? o.color, { cell, stripes: o.stripes?.f, stripeAxis: o.stripes?.axis });
}

/** Aspecto de los modelos reales: superficie, color y tonos secundarios (dientes, discos, tendón, venas). */
const TENDON = 0xe8dcc6;
export const REAL: Record<string, MeshOpts & { color?: number }> = {
  skull: { look: 'bone', tones: [0xf6f0e2] }, mandible: { look: 'bone', color: PAL.bone, tones: [0xf6f0e2] },
  cervical: { look: 'bone', tones: [0xb9c6c6] }, thoracicV: { look: 'bone', color: PAL.bone, tones: [0xb9c6c6] }, lumbar: { look: 'bone', tones: [0xb9c6c6] }, sacrum: { look: 'bone', color: PAL.bone, tones: [0xb9c6c6] },
  costalCartilage: { look: 'bone', color: 0xc3d0d0 },
  heart: { tones: [0x8f1f22] }, pulmonaryVessels: { tones: [0x5d78b8, 0xb8433c], color: 0x5d78b8 },
  eyes: { look: 'plain', tones: [0x4b7590, 0x08080a] },
  mouth: { tones: [0xf6f0e2] }, larynx: { look: 'bone', color: 0xc3d0d0, tones: [PAL.bone, 0xd9b9a8] }, colon: { tones: [0xe6c9b4] }, trachea: { look: 'bone', color: 0xd6cfc8 },
};
const realOpts = (id: string, muscle: boolean): MeshOpts => (muscle ? { look: 'muscle', tones: [TENDON], flow: id === 'facialM' || id === 'lats' } : REAL[id] ?? {});

/** Media melena del modelo femenino: sale por debajo del cabello corto de la colección, detrás de las orejas, y cae hasta los hombros. */
function longHair(k: Kit): THREE.BufferGeometry {
  const [U, V] = [Math.round(240 * k.d.geo), Math.round(30 * k.d.geo)];
  const pos: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= V; j++) for (let i = 0; i <= U; i++) {
    const u = (i / U) * 2 - 1;
    const v = j / V;
    // El ángulo se mide desde la nuca; más abajo la melena se abre hacia delante.
    const a = u * (1.38 + 0.34 * v * v);
    const wave = 0.5 * Math.sin(v * 4 + u * 3);
    const lock = 0.16 * Math.sin(a * 23 + wave * 2) + 0.09 * Math.sin(a * 51 + wave * 5 + 1) + 0.05 * Math.sin(a * 83 - wave * 4);
    const tuck = 1.3 * Math.max(0, (Math.abs(u) - 0.88) / 0.12) ** 2 + 1.1 * Math.max(0, (v - 0.72) / 0.28) ** 2;
    const full = Math.sin(Math.min(1, v * 2.2) * Math.PI * 0.5);
    const out = lock * full - tuck;
    const end = 19 + 0.35 * Math.sin(a * 23) + 0.25 * Math.sin(a * 41 + 2);
    pos.push(...k.place([Math.sin(a) * (7 + 1.9 * full + out), 162 - v * end, -2.2 - Math.cos(a) * (8.6 + 1.1 * full - 0.5 * v + out)]));
  }
  for (let j = 0; j < V; j++) for (let i = 0; i < U; i++) { const p = j * (U + 1) + i; idx.push(p, p + 1, p + U + 1, p + 1, p + U + 2, p + U + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export function buildBody(k: Kit, o: BodyOptions): Update {
  k.view([0.12, 0.05, 1]);
  // El cuerpo entero reúne muchas piezas y además proyecta sombra: malla más abierta para no pasar del presupuesto.
  if (k.d.geo > 1) k.d = { ...k.d, geo: 1 };
  const has = (s: { sys: SystemId[]; sex?: Sex }) => s.sys.some((x) => o.systems.includes(x)) && (!s.sex || s.sex === o.sex);
  const skin = o.skin ?? 'ghost';
  // Piel, huesos y órganos reales; lo que la colección no trae se deforma para encajar en ese mismo cuerpo.
  k.fit = k.real;
  // La colección solo trae un cuerpo masculino completo: el femenino toma sus propias proporciones en todas las capas.
  k.female = k.real && o.sex === 'f';
  if (k.real && skin !== 'none') {
    const ghost = skin === 'ghost';
    k.part('skin', { fixed: ghost, anchor: k.female ? toFemale([13, 116, 6]) : [13, 122, 6] });
    k.model('skin', k.female ? 'skinF' : 'skin', ghost ? 0x9fc3e6 : PAL.skin, ghost ? { ghost: true, op: 0.62, hit: false, tones: [0x9fc3e6] } : { look: 'skin', tones: [0xc47a70] });
    if (!ghost) {
      k.model('skin', 'eyebrows', 0x4a3225, { look: 'plain', hit: false });
      k.model('skin', 'faceEyes', 0xf1ede6, { look: 'cell', hit: false, tones: [0x5b4632, 0x08080a] });
    }
  } else if (skin !== 'none') {
    k.part('skin', { fixed: skin === 'ghost', anchor: [13, 118, 6] });
    const ghost = skin === 'ghost';
    const look = ghost ? { ghost: true, op: 0.62, hit: false } : { look: 'skin' as const };
    const main = fieldOf({ add: SKIN[o.sex], blend: 3.4 });
    // Cuello: cada malla se hunde poco a poco bajo la otra, así la unión no deja marca.
    const NECK = 146;
    const dive = (h: number) => (h > 0 ? 0.07 * h * h : 0);
    k.blob('skin', { add: SKIN[o.sex], blend: 3.4, shape: ghost ? undefined : (d, _x, y) => Math.max(d + dive(y - NECK), y - NECK - 3) }, ghost ? 0x9fc3e6 : PAL.skin, { cell: ghost ? 1.15 : 0.95, ...look });
    // En la silueta translúcida, las partes finas se recortan contra el cuerpo para no ver uniones internas.
    const face = (v: (typeof SKIN_FINE)[number]) => { const c = v.k === 'cap' ? v.a : v.c; return Math.abs(c[0]) < 5 && c[1] > 150; };
    k.blob('skin', { add: ghost ? SKIN_FINE : SKIN_FINE.filter((v) => !face(v)), blend: 0.55, shape: ghost ? (d, x, y, z) => Math.max(d, -main(x, y, z)) : undefined }, ghost ? 0x9fc3e6 : PAL.skin, { cell: ghost ? 0.62 : 0.42, ...look });
    if (!ghost) {
      // Cabeza aparte, con malla más fina: mismo volumen que la silueta más las facciones.
      const smin = (p: number, q: number, w: number) => { const h = Math.max(w - Math.abs(p - q), 0) / w; return Math.min(p, q) - h * h * w * 0.25; };
      const smax = (p: number, q: number, w: number) => -smin(-p, -q, w);
      const socket = fieldOf({ add: FACE.sockets });
      const bones = fieldOf({ add: FACE.bones, blend: 1 });
      const lids = fieldOf({ add: FACE.lids });
      const lips = fieldOf({ add: LIPS, blend: 0.18 });
      const head: Field = (x, y, z) => {
        let d = smax(main(x, y, z), -socket(x, y, z), 1.8);
        d = smin(d, bones(x, y, z), 1.5);
        d = smin(d, lids(x, y, z), 0.45);
        return smin(d, lips(x, y, z), 0.3);
      };
      const A = new THREE.Color(PAL.skin);
      const B = new THREE.Color(0xc47a70);
      const C = new THREE.Color();
      k.blob('skin', { add: [ell([0, 159, 2], [8.6, 14, 10.4])], shape: (_d, x, y, z) => Math.max(head(x, y, z) + dive(NECK - y), NECK - 3 - y) }, PAL.skin, {
        cell: 0.27, look: 'skin', hit: false,
        tint: (x, y, z) => C.copy(A).lerp(B, Math.max(0.85 * Math.min(1, Math.max(0, 1 - lips(x, y, z) * 5)), 0.16 * Math.exp(-((Math.abs(x) - 4.2) ** 2 + (y - 155.8) ** 2) / 5) * (z > 3 ? 1 : 0))).getHex(),
      });
      const surface = (x: number, y: number) => { let z = 13; while (z > 4 && head(x, y, z) > 0) z -= 0.03; return z; };
      // Ojos cerrados: línea de pestañas y cejas de pelo corto. Un maniquí en reposo.
      for (const sx of [1, -1]) {
        const lash: V3[] = [];
        for (let i = 0; i <= 8; i++) { const u = i / 8; const x = (1.75 + u * 2.5) * sx; const y = 158.75 - 0.42 * Math.sin(u * Math.PI) + u * 0.1; lash.push([x, y, surface(x, y)]); }
        k.tube('skin', lash, (t) => 0.02 + 0.045 * Math.sin(t * Math.PI), 0x3a251b, { hit: false, look: 'plain' });
        const n = 70;
        const brow = k.swarm('skin', n, 0x5a4030, { geo: rodGeometry(), exact: true, look: 'plain' });
        for (let i = 0; i < n; i++) {
          const u = i / (n - 1);
          const y = 160.95 + Math.sin(u * 2.3) * 0.4 + ((i * 0.618) % 1) * 0.36 * (1 - u * 0.7);
          const at = (dx: number, dy: number) => { const X = (1.5 + u * 3 + dx) * sx; return new THREE.Vector3(X, y + dy, surface(X, y + dy)); };
          rodBetween(brow, i, at(-0.16, -0.1), at(0.2, 0.09), 0.022);
        }
      }
    }
  }
  if (k.real && o.systems.includes('integumentary')) {
    k.model('scalpHair', 'scalpHair', 0x3d271c, { look: 'plain' });
    if (k.female && skin === 'solid') k.mesh('scalpHair', k.own(longHair(k)), 0x3d271c, { look: 'plain' });
    k.model('nails', 'nails', 0xf0cfc4, { look: 'cell' });
  } else if (o.systems.includes('integumentary')) {
    // Cabello: mechones que siguen el cráneo. Uñas: láminas en la cara dorsal de los dedos.
    const locks: THREE.BufferGeometry[] = [];
    // Una base de mechones gruesos cubre el cuero cabelludo; encima, hebras finas dan la textura del pelo.
    const fineN = Math.round(420 * k.d.geo);
    for (let i = 0; i < 46 + fineN; i++) {
      const hair = i >= 46;
      const a = (hair ? i * 2.399963 : (i / 46) * Math.PI * 2) % (Math.PI * 2);
      const lift = hair ? 0.55 + 0.45 * ((i * 0.618) % 1) : 0;
      const back = Math.sin(a) < 0.35;
      const pts: V3[] = [];
      for (let j = 0; j <= 5; j++) {
        const t = 0.06 + (j / 5) * (hair ? 0.97 + 0.14 * ((i * 0.37) % 1) : 0.97) * (back ? 1.32 : 0.62 - 0.09 * Math.cos((a - Math.PI / 2) * 2));
        pts.push([Math.sin(t) * Math.cos(a) * (7.9 + lift), 162.4 + Math.cos(t) * (9.9 + lift), 0.4 + Math.sin(t) * Math.sin(a) * (9.6 + lift)]);
      }
      // Melena hasta los hombros o pelo corto: solo es una diferencia de estilo entre los dos modelos.
      const long = o.sex === 'f' && back && Math.sin(a) < 0.2;
      if (long) {
        const x = Math.cos(a);
        const z = Math.sin(a) * 9 - 0.6;
        pts.push([x * (7.8 + lift), 153, Math.min(z, 1.4)], [x * (7.6 + lift), 147, Math.min(z * 0.86, 0.4)], [x * 7, 141 - 2.4 * ((i * 0.734) % 1), Math.min(z * 0.8, -1)]);
      }
      locks.push(tubeGeometry(pts, (t) => (hair ? 0.17 * (1 - 0.6 * t) : (long ? 1.1 : 1) * (1 - 0.8 * t ** 4)), long ? 14 : 8, hair ? 4 : 6, false));
    }
    k.part('scalpHair', { hit: [ell([0, 166, -1.6], [8.4, 7.4, 9.6])] });
    k.mesh('scalpHair', k.own(mergeGeometries(locks)!), 0x3d271c, { look: 'plain' });
    const nails = k.swarm('nails', 10, 0xf7d9cf, { geo: sphere(k.q), exact: true });
    const tips: V3[] = [[33.4, 69.9, 3.9], [31.1, 68.1, 3.7], [29, 69.2, 3.4], [26.8, 71.7, 3], [37.9, 77.8, 5.4]];
    tips.forEach(([x, y, z], i) => { nails.set(i, x, y, z, [0.5, 0.75, 0.14]); nails.set(i + 5, -x, y, z, [0.5, 0.75, 0.14]); });
    k.part('nails').hit.push(...tips.flatMap(([x, y, z]) => [ell([x, y, z], 1.1), ell([-x, y, z], 1.1)]));
  }
  // Con muchas capas a la vez, la malla se afloja para seguir dentro del presupuesto de triángulos.
  const shown = ORGANS.filter((g) => has(g) || o.through?.includes(g.id));
  const coarse = o.coarse ?? (shown.length > 24 ? 1.62 : shown.length > 15 ? 1.12 : 1);
  for (const g of shown) organ(k, g, coarse, o.sex);
  if (k.parts.has('facialM')) k.model('facialM', 'muscleEyes', 0xf1ede6, { look: 'cell', hit: false, tones: [0x4b7590, 0x08080a] });
  for (const id of o.through ?? []) {
    const p = k.parts.get(id)!;
    for (const m of p.materials) m.depthTest = false;
    p.group.traverse((x) => { x.renderOrder = 5; });
  }
  if (!k.real && o.systems.includes('skeletal')) {
    const teeth = k.swarm('skull', 26, 0xfdfbf2, { geo: sphere(k.q), exact: true });
    for (let i = 0; i < 26; i++) {
      const up = i < 13;
      const a = ((i % 13) / 12 - 0.5) * 2.1;
      teeth.set(i, Math.sin(a) * 2.7, up ? 151.1 : 150, 5.6 + Math.cos(a) * 3, [0.28, 0.5, 0.26]);
    }
  }
  if (!k.real && o.systems.includes('nervous')) {
    const iris = k.swarm('eyes', 4, 0x3f6f8f, { geo: sphere(k.q), exact: true });
    [1, -1].forEach((s, i) => { iris.set(i, s * 2.9, 159, 8.75, [0.52, 0.52, 0.2]); iris.set(i + 2, s * 2.9, 159, 8.9, [0.24, 0.24, 0.12]); iris.color(i + 2, 0x101418); iris.color(i, 0x4b86a8); });
  }
  for (const t of TUBES) {
    if (!has(t) || k.model(t.id, t.id, REAL[t.id]?.color ?? t.color, { ...realOpts(t.id, false), q: coarse > 2 && k.q === 'HIGH' ? 'MEDIUM' : k.q })) continue;
    k.tubes(t.id, t.list.map((l) => ({ pts: l.pts, r: l.haustra ? (u: number) => l.r * (0.86 + 0.16 * Math.abs(Math.sin(u * l.haustra! * Math.PI))) : (u: number) => l.r + ((l.r2 ?? l.r) - l.r) * u })), t.color, { radial: t.id === 'ribs' ? 7 : 9 });
  }
  if (o.systems.includes('lymphatic')) {
    const n = k.swarm('lymphNodes', NODES.length, NODES_ORGAN.color, { geo: sphere(k.q), exact: true });
    const at = NODES.map((p) => k.place(p));
    at.forEach((p, i) => n.set(i, p[0], p[1], p[2], [0.62, 0.95, 0.62]));
    k.part('lymphNodes').hit.push(...at.map((p) => ell(p, 1.2)));
  }
  if (o.variant === 'cavities') for (const c of CAVITIES) k.blob(c.id, { add: c.add, blend: c.blend }, c.color, { op: 0.62, cell: 0.7 });
  k.fit = false;
  k.female = false;
  if (o.variant === 'planes') {
    const plane = (id: string, rot: V3, at: V3, sx: number, sy: number, color: number) => {
      const p = k.part(id, { hit: [ell([at[0] + (id === 'sagittalPlane' ? 0 : sx * 0.4), at[1] + (id === 'transversePlane' ? 0 : sy * 0.42), at[2] + (id === 'coronalPlane' ? 0 : 20)], 5)] });
      p.anchor.set(...(p.hit[0] as { c: V3 }).c);
      k.mesh(id, k.own(new THREE.BoxGeometry(sx, sy, 0.5)), color, { at, rot, op: 0.34, look: 'plain' });
    };
    plane('sagittalPlane', [0, Math.PI / 2, 0], [0, 86, 0], 58, 184, 0x4aa3ff);
    plane('coronalPlane', [0, 0, 0], [0, 86, 0], 84, 184, 0x6fd08c);
    plane('transversePlane', [Math.PI / 2, 0, 0], [0, 101, 0], 84, 58, 0xffa64a);
    const arrow = (id: string, a: V3, b: V3, color: number) => {
      const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      k.rod(id, a, b, 0.7, color, { hit: true });
      const c = k.mesh(id, k.own(new THREE.ConeGeometry(2, 5, 14)), color, { at: b });
      c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    };
    arrow('superiorDir', [44, 100, 0], [44, 160, 0], 0xffd166);
    arrow('inferiorDir', [44, 90, 0], [44, 30, 0], 0xffd166);
    arrow('anteriorDir', [0, 126, 14], [0, 126, 44], 0x7ee0c8);
    arrow('posteriorDir', [0, 126, -14], [0, 126, -44], 0x7ee0c8);
    arrow('medialDir', [-38, 122, 0], [-20, 122, 0], 0xff9db0);
    arrow('lateralDir', [-42, 122, 0], [-60, 122, 0], 0xff9db0);
    arrow('proximalDir', [38, 96, 4], [30, 128, 4], 0xc3a6ff);
    arrow('distalDir', [39, 92, 4], [42, 66, 4], 0xc3a6ff);
  }

  const drops = o.systems.includes('integumentary') ? k.swarm('skin', 90, 0xbfe6ff, { r: 0.55, op: 0.9 }) : null;
  const flow = o.systems.includes('cardiovascular') ? k.swarm('arteries', k.real ? 170 : 110, 0xffb3a8, { r: 0.42, glow: 0.35 }) : null;
  const paths = flow ? TUBES.filter((t) => t.id === 'arteries' || t.id === 'aorta' || t.id === 'veins').flatMap((t) => t.list.filter((l) => l.r > 0.33).map((l) => ({ c: new THREE.CatmullRomCurve3(l.pts.map((p) => new THREE.Vector3(...p))), back: t.id === 'veins', r: l.r }))) : [];
  if (flow && k.real) {
    // Recorridos medidos por el centro de los vasos reales; los más gruesos llevan más glóbulos.
    const list = (['arteries', 'veins'] as const).flatMap((id) => ((o.sex === 'f' ? femaleModel : model)(id)?.paths ?? []).map((q) => ({ c: new THREE.CatmullRomCurve3(Array.from({ length: q.pts.length / 3 }, (_, i) => new THREE.Vector3(q.pts[i * 3], q.pts[i * 3 + 1], q.pts[i * 3 + 2]))), back: id === 'veins', r: Math.min(0.45, Math.max(0.13, q.r * 0.9)) })));
    if (list.length) paths.splice(0, paths.length, ...list);
  }
  const heart = k.parts.get('heart');
  const skinMats = (k.parts.get('skin')?.materials ?? []).filter((m) => m.userData.base === PAL.skin);
  const warm = new THREE.Color(0xf0705c);
  const cold = new THREE.Color(0xa9b6d8);
  const base = new THREE.Color(PAL.skin);
  const v = new THREE.Vector3();
  return (f) => {
    const s = f.s as unknown as (Partial<ThermoState> & Partial<HeartState> & Partial<AutoState> & { hr?: number; i?: number }) | null;
    if (drops) {
      const th = s && 'tsk' in s ? (s as ThermoState) : null;
      for (let i = 0; i < drops.n; i++) {
        const on = th ? i / drops.n < th.sweat * 1.1 : false;
        if (!on) { drops.hide(i); continue; }
        const a = i * 2.399;
        const y = 92 + ((i * 37) % 76);
        const fall = (f.t * 0.6 + i * 0.37) % 1;
        const r = y > 150 ? 8.6 : y > 136 ? 12 : 13;
        const h = k.real && o.sex === 'f' ? 0.93 : 1;
        drops.set(i, h * Math.cos(a) * r * (y > 150 ? 0.95 : 1.12), h * (y - fall * 5), h * (Math.abs(Math.sin(a)) * (r * 0.72) + 1), 0.8 * (1 - fall * 0.7));
      }
      if (skin === 'solid') {
        const d = th ? th.dil : 0.4;
        for (const m of skinMats) m.color.copy(base).lerp(d > 0.4 ? warm : cold, Math.abs(d - 0.4) * 0.9);
      }
      if (th && th.shiver > 0.1) k.root.position.x = Math.sin(f.t * 60) * 0.35 * th.shiver;
      else k.root.position.x = 0;
    }
    if (flow) {
      const ph = s && 'circ' in s ? (s.circ as number) * 9 : s && 'ph' in s ? (s.ph as number) * 0.35 : 0;
      for (let i = 0; i < flow.n; i++) {
        const p = paths[i % paths.length];
        let u = (i * 0.618 + ph * 0.6) % 1;
        if (p.back) u = 1 - u;
        p.c.getPoint(u, v);
        flow.set(i, v.x, v.y, v.z, p.r * 2.2);
        flow.color(i, p.back ? 0xb0526c : 0xffb09c);
      }
    }
    if (heart) {
      const ph = s && 'ph' in s ? ((s.ph as number) % 1 + 1) % 1 : 0;
      const b = s ? 1 - 0.09 * Math.exp(-Math.pow((ph - 0.32) / 0.12, 2)) : 1;
      const c = heart.center;
      heart.group.scale.setScalar(b);
      heart.group.position.set(c.x * (1 - b), c.y * (1 - b), c.z * (1 - b));
    }
  };
}
