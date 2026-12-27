/** Caja de herramientas de las vistas: piezas con identidad, superficies orgánicas, tubos, enjambres instanciados y presupuesto. */
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type { Volume } from '../../../simulation/atlas-world/geometry';
import type { Vec3 } from '../../../simulation/atlas-world/types';
import type { QualityLevel } from '../../quality';
import { boundsOf, fieldOf, meshField, type BlobSpec } from './sdf';
import { tissue, type TissueMaterial, type TissueOptions } from './tissue';
import { femaleModel, model } from '../models';
import { fitGeometry, toReal, volumeToReal } from '../models/fit';
import { toFemale, volumeToFemale } from '../models/female';

export type V3 = Vec3;
export const DETAIL: Record<QualityLevel, { geo: number; particles: number }> = {
  HIGH: { geo: 1.35, particles: 1 },
  MEDIUM: { geo: 1, particles: 0.65 },
  LOW: { geo: 0.74, particles: 0.35 },
};

export interface Part {
  id: string;
  /** Marco del desmontaje: recibe el desplazamiento de la pieza. Las vistas animan `group`, dentro de él. */
  outer: THREE.Group;
  group: THREE.Group;
  /** Volúmenes de selección en el marco local del grupo. */
  hit: Volume[];
  /** Centro local: ancla de la etiqueta y dirección de la vista desmontada. */
  center: THREE.Vector3;
  anchor: THREE.Vector3;
  materials: TissueMaterial[];
  /** Pieza inamovible (membranas, fondos): no participa en el desmontaje. */
  fixed: boolean;
  /** Enjambres de la pieza: cada instancia visible también se puede tocar. */
  swarms: Array<{ swarm: Swarm; r: number }>;
}

/** Lo que recibe una vista en cada fotograma. */
export interface Frame<S = Record<string, never>> {
  s: S | null;
  /** Segundos del proceso, continuos entre pasos; quieto en pausa. */
  t: number;
  dt: number;
  stage: number;
}
// La vista recibe el estado de su propio modelo; el registro de escenas garantiza la correspondencia.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Update = (f: Frame<any>) => void;

export interface MeshOpts extends TissueOptions {
  at?: V3;
  rot?: V3;
  scale?: V3 | number;
  /** Dónde agregar la malla dentro de la pieza (por defecto, su grupo). */
  into?: THREE.Object3D;
}

const cache = new Map<string, THREE.BufferGeometry>();
/** Geometría costosa memorizada en CPU; `dispose` solo libera la copia de la GPU. */
export function cachedGeometry(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = cache.get(key);
  if (!g) {
    g = make();
    if (cache.size > 260) cache.delete(cache.keys().next().value!);
    cache.set(key, g);
  }
  return g;
}

export class Swarm {
  readonly mesh: THREE.InstancedMesh;
  readonly n: number;
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private e = new THREE.Euler();
  private p = new THREE.Vector3();
  private sc = new THREE.Vector3();
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, into: THREE.Object3D) {
    this.n = n;
    this.mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, n));
    this.mesh.frustumCulled = false;
    for (let i = 0; i < n; i++) this.hide(i);
    into.add(this.mesh);
  }
  set(i: number, x: number, y: number, z: number, s: number | V3 = 1, rx = 0, ry = 0, rz = 0): void {
    if (i >= this.n) return;
    this.p.set(x, y, z);
    this.q.setFromEuler(this.e.set(rx, ry, rz));
    if (typeof s === 'number') this.sc.setScalar(s);
    else this.sc.set(...s);
    this.m.compose(this.p, this.q, this.sc);
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  /** Orienta el eje Y de la instancia hacia una dirección. */
  aim(i: number, x: number, y: number, z: number, dir: THREE.Vector3, s: number | V3 = 1): void {
    if (i >= this.n) return;
    this.q.setFromUnitVectors(UP, dir);
    this.p.set(x, y, z);
    if (typeof s === 'number') this.sc.setScalar(s);
    else this.sc.set(...s);
    this.m.compose(this.p, this.q, this.sc);
    this.mesh.setMatrixAt(i, this.m);
    this.mesh.instanceMatrix.needsUpdate = true;
  }
  hide(i: number): void {
    if (i < this.n) this.set(i, 0, 0, 0, 0);
  }
  color(i: number, hex: number): void {
    if (i >= this.n) return;
    this.mesh.setColorAt(i, TINT.setHex(hex));
    this.mesh.instanceColor!.needsUpdate = true;
  }
}
const UP = new THREE.Vector3(0, 1, 0);
const TINT = new THREE.Color();

export class Kit {
  readonly root = new THREE.Group();
  readonly parts = new Map<string, Part>();
  readonly q: QualityLevel;
  /** Densidad de malla; una vista muy cargada puede bajarla antes de construir. */
  d: (typeof DETAIL)[QualityLevel];
  /** Dirección desde la que se mira al abrir; la distancia se calcula para que quepa todo. `zoom` > 1 acerca. */
  camera: { dir: V3; zoom: number; ignore: string[] } = { dir: [0, 0.2, 1], zoom: 1, ignore: [] };
  /** Corte abierto por defecto: eje y posición. */
  cut: { axis: 'x' | 'y' | 'z'; at: number; flip?: boolean } | null = null;
  readonly key: string;
  /** Los modelos reales de la vista están cargados. */
  real = false;
  /** Mientras es verdadero, lo que se construye con coordenadas esquemáticas se deforma al cuerpo real. */
  fit = false;
  /** Cuerpo femenino: los modelos y lo que se ajusta a ellos toman sus proporciones. Solo en las vistas de cuerpo entero. */
  female = false;
  private owned: Array<{ dispose(): void }> = [];

  constructor(q: QualityLevel, key: string) {
    this.q = q;
    this.d = DETAIL[q];
    this.key = key;
  }

  view(dir: V3, zoom = 1, ignore: string[] = []): void {
    this.camera = { dir, zoom, ignore };
  }

  /** Coordenada esquemática → lugar que ocupa en el cuerpo de la vista. */
  place(p: V3): V3 {
    const q = this.fit ? toReal(p) : p;
    return this.female ? toFemale(q) : q;
  }
  private placeVolume(v: Volume): Volume {
    const q = this.fit ? volumeToReal(v) : v;
    return this.female ? volumeToFemale(q) : q;
  }

  part(id: string, o: { at?: V3; hit?: Volume[]; anchor?: V3; fixed?: boolean } = {}): Part {
    const had = this.parts.get(id);
    if (had) {
      if (o.hit) had.hit.push(...o.hit);
      if (o.anchor) had.anchor.set(...o.anchor);
      if (o.fixed) had.fixed = true;
      return had;
    }
    const outer = new THREE.Group();
    const group = new THREE.Group();
    outer.add(group);
    if (o.at) group.position.set(...o.at);
    const p: Part = { id, outer, group, hit: o.hit ?? [], center: new THREE.Vector3(), anchor: o.anchor ? new THREE.Vector3(...o.anchor) : new THREE.Vector3(NaN, 0, 0), materials: [], fixed: !!o.fixed, swarms: [] };
    this.parts.set(id, p);
    this.root.add(outer);
    return p;
  }

  mesh(part: string, geo: THREE.BufferGeometry, color: number, o: MeshOpts = {}): THREE.Mesh {
    const p = this.part(part);
    const m = tissue(color, { ...o, vertexColors: o.vertexColors ?? !!geo.getAttribute('color') });
    p.materials.push(m);
    const mesh = new THREE.Mesh(geo, m);
    if (m.transparent) mesh.renderOrder = o.ghost ? 5 : 3;
    if (o.at) mesh.position.set(...o.at);
    if (o.rot) mesh.rotation.set(...o.rot);
    if (typeof o.scale === 'number') mesh.scale.setScalar(o.scale);
    else if (o.scale) mesh.scale.set(...o.scale);
    (o.into ?? p.group).add(mesh);
    mesh.castShadow = !m.transparent;
    mesh.receiveShadow = !o.ghost;
    return mesh;
  }

  /** Superficie orgánica: volúmenes fundidos. `cell` es el lado de celda en calidad Alta. */
  blob(part: string, spec: BlobSpec, color: number, o: MeshOpts & { cell?: number; tint?: (x: number, y: number, z: number, nx: number, ny: number, nz: number) => number; name?: string; hit?: boolean } = {}): THREE.Mesh {
    const box = boundsOf(spec.add, (spec.blend ?? 0) * 0.35 + (spec.relief ? 0.6 : 0.05) * (o.cell ?? 0.2) * 3);
    const size = box.getSize(new THREE.Vector3());
    const cell = (o.cell ?? Math.max(size.x, size.y, size.z) / 44) / this.d.geo;
    const fit = this.fit || this.female;
    const g = cachedGeometry(`${this.key}|${part}|${o.name ?? this.parts.get(part)?.materials.length ?? 0}|${this.q}|${fit ? 1 : 0}`, () => { const m = meshField(fieldOf(spec), box, cell, o.tint); return fit ? fitGeometry(m, (p) => this.place(p)) : m; });
    const p = this.part(part);
    if (o.hit !== false && !o.at && !o.rot && !o.scale && !o.into) p.hit.push(...spec.add.map((v) => this.placeVolume(v)));
    const mesh = this.mesh(part, g, o.tint ? 0xffffff : color, o);
    // El color de vértice lleva la oclusión de surcos y pliegues; con `tint`, también el color.
    mesh.userData.shaded = !o.tint;
    return mesh;
  }

  /** Modelo anatómico real, si su paquete ya está cargado. Devuelve `null` si falta y la vista usa su propia forma. */
  model(part: string, id: string, color: number, o: MeshOpts & { hit?: boolean; q?: QualityLevel } = {}): THREE.Mesh | null {
    const m = this.real ? (this.female ? femaleModel : model)(id) : undefined;
    if (!m) return null;
    const p = this.part(part);
    if (o.hit !== false && !o.at && !o.rot && !o.scale && !o.into) p.hit.push(...m.hit);
    return this.mesh(part, m.geometry(o.q ?? this.q), color, { ...o, model: true });
  }

  /** Tubo por una curva suave con radio constante o variable (t de 0 a 1), con extremos redondeados. */
  tube(part: string, pts: V3[], r: number | ((t: number) => number), color: number, o: MeshOpts & { seg?: number; radial?: number; closed?: boolean; hit?: boolean } = {}): THREE.Mesh {
    pts = pts.map((p) => this.place(p));
    const g = tubeGeometry(pts, r, Math.max(6, Math.round((o.seg ?? Math.min(160, pts.length * 7)) * (0.5 + 0.5 * this.d.geo))), Math.max(5, Math.round((o.radial ?? 10) * this.d.geo)), !!o.closed);
    this.owned.push(g);
    if (o.hit !== false && !o.at && !o.into) this.part(part).hit.push(...tubeVolumes(pts, r));
    return this.mesh(part, g, color, o);
  }

  /** Varios tubos en una sola malla (árboles vasculares y nervios). */
  tubes(part: string, list: Array<{ pts: V3[]; r: number | ((t: number) => number) }>, color: number, o: MeshOpts & { radial?: number; hit?: boolean } = {}): THREE.Mesh {
    list = list.map((l) => ({ ...l, pts: l.pts.map((p) => this.place(p)) }));
    const g = mergeGeometries(list.map((l) => tubeGeometry(l.pts, l.r, Math.max(5, Math.round(l.pts.length * 6 * this.d.geo)), Math.max(5, Math.round((o.radial ?? 8) * this.d.geo)), false)))!;
    this.owned.push(g);
    if (o.hit !== false) for (const l of list) this.part(part).hit.push(...tubeVolumes(l.pts, l.r));
    return this.mesh(part, g, color, o);
  }

  own<T extends { dispose(): void }>(x: T): T {
    this.owned.push(x);
    return x;
  }

  ball(part: string, at: V3, r: number | V3, color: number, o: MeshOpts & { hit?: boolean } = {}): THREE.Mesh {
    const s: V3 = typeof r === 'number' ? [r, r, r] : r;
    if (o.hit !== false && !o.into) this.part(part).hit.push({ k: 'ell', c: at, r: s });
    return this.mesh(part, sphere(this.q), color, { ...o, at, scale: s });
  }

  box(part: string, at: V3, half: V3, color: number, o: MeshOpts & { hit?: boolean } = {}): THREE.Mesh {
    if (o.hit !== false && !o.into && !o.rot) this.part(part).hit.push({ k: 'box', c: at, h: half });
    return this.mesh(part, cachedGeometry('box', () => new THREE.BoxGeometry(2, 2, 2)), color, { ...o, at, scale: half });
  }

  rod(part: string, a: V3, b: V3, r: number, color: number, o: MeshOpts & { hit?: boolean; r2?: number } = {}): THREE.Mesh {
    return this.tube(part, [a, b], (t) => r + ((o.r2 ?? r) - r) * t, color, { seg: 2, ...o });
  }

  /**
   * Enjambre instanciado. `exact`: entidades del modelo (cromosomas, residuos): su número no depende de la calidad.
   * Sin `exact` son partículas representativas y la calidad reduce cuántas se dibujan.
   */
  swarm(part: string, n: number, color: number, o: MeshOpts & { geo?: THREE.BufferGeometry; r?: number; exact?: boolean } = {}): Swarm {
    const p = this.part(part);
    const count = o.exact ? n : Math.max(1, Math.round(n * this.d.particles));
    const g = o.geo ?? cachedGeometry(`ball:${o.r ?? 0.1}:${this.q}`, () => new THREE.SphereGeometry(o.r ?? 0.1, this.q === 'HIGH' ? 12 : 9, this.q === 'HIGH' ? 9 : 7));
    const m = tissue(color, { single: true, ...o });
    p.materials.push(m);
    const s = new Swarm(g, m, count, o.into ?? p.group);
    s.mesh.castShadow = !m.transparent && count <= 260;
    s.mesh.receiveShadow = !m.transparent;
    if (!g.boundingSphere) g.computeBoundingSphere();
    p.swarms.push({ swarm: s, r: g.boundingSphere!.radius });
    return s;
  }

  /**
   * Funde en una sola malla las piezas rígidas y opacas de cada parte, con el color de cada una en sus vértices: menos llamadas de dibujo.
   * Solo para partes cuyas mallas sueltas no se animan (los grupos y enjambres hijos quedan aparte).
   */
  fuse(...ids: string[]): void {
    for (const id of ids) {
      const p = this.part(id);
      const list = p.group.children.filter((o): o is THREE.Mesh => {
        const m = o as THREE.Mesh;
        const t = m.material as TissueMaterial | undefined;
        return !!m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && !!t?.userData.u && !t.transparent && (!t.vertexColors || !!m.userData.shaded) && t.userData.u.uStripe.value === 0 && t.userData.u.uSelf.value === 0;
      });
      if (list.length < 2) continue;
      const geos = list.map((m) => {
        m.updateMatrix();
        const g = new THREE.BufferGeometry();
        const src = m.geometry;
        g.setAttribute('position', src.getAttribute('position').clone());
        g.setAttribute('normal', src.getAttribute('normal').clone());
        g.setIndex(src.index ? src.index.clone() : [...Array(src.getAttribute('position').count).keys()]);
        g.applyMatrix4(m.matrix);
        const c = (m.material as TissueMaterial).color;
        const n = g.getAttribute('position').count;
        const a = new Float32Array(n * 3);
        const v = src.getAttribute('color');
        for (let i = 0; i < n; i++) { a[i * 3] = c.r * (v?.getX(i) ?? 1); a[i * 3 + 1] = c.g * (v?.getY(i) ?? 1); a[i * 3 + 2] = c.b * (v?.getZ(i) ?? 1); }
        g.setAttribute('color', new THREE.BufferAttribute(a, 3));
        return g;
      });
      const cap = (list[0].material as TissueMaterial).userData.u.uCap.value.getHex();
      const look = (list[0].material as TissueMaterial).userData.look;
      for (const m of list) {
        p.group.remove(m);
        p.materials.splice(p.materials.indexOf(m.material as TissueMaterial), 1);
        (m.material as THREE.Material).dispose();
      }
      this.mesh(id, this.own(mergeGeometries(geos)!), 0xffffff, { vertexColors: true, cap, look });
      for (const g of geos) g.dispose();
    }
  }

  /** Completa centros, anclas y volúmenes de las piezas que no los declararon. */
  finish(): void {
    this.root.updateMatrixWorld(true);
    const box = new THREE.Box3();
    const inv = new THREE.Matrix4();
    for (const p of this.parts.values()) {
      if (!p.hit.length) {
        box.makeEmpty();
        p.group.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh || (m as unknown as THREE.InstancedMesh).isInstancedMesh) return;
          if (!m.geometry.boundingBox) m.geometry.computeBoundingBox();
          box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld));
        });
        if (!box.isEmpty()) {
          box.applyMatrix4(inv.copy(p.group.matrixWorld).invert());
          const c = box.getCenter(new THREE.Vector3());
          const h = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
          p.hit.push({ k: 'ell', c: [c.x, c.y, c.z], r: [Math.max(0.02, h.x), Math.max(0.02, h.y), Math.max(0.02, h.z)] });
        }
      }
      if (p.hit.length) boundsOf(p.hit, 0).getCenter(p.center);
      if (Number.isNaN(p.anchor.x)) {
        // Ancla sobre el volumen más cercano al centro: la etiqueta nunca señala al vacío entre dos piezas pares.
        let best = Infinity;
        const c = new THREE.Vector3();
        p.anchor.copy(p.center);
        for (const v of p.hit) {
          if (v.k === 'cap') c.set((v.a[0] + v.b[0]) / 2, (v.a[1] + v.b[1]) / 2, (v.a[2] + v.b[2]) / 2);
          else c.set(...v.c);
          const d = c.distanceToSquared(p.center) - (c.x > p.center.x ? 1e-3 : 0);
          if (d < best) { best = d; p.anchor.copy(c); }
        }
      }
    }
  }

  dispose(): void {
    const seen = new Set<THREE.BufferGeometry>();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh && !seen.has(m.geometry)) { seen.add(m.geometry); m.geometry.dispose(); }
      if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) (m as unknown as THREE.InstancedMesh).dispose();
    });
    for (const p of this.parts.values()) for (const m of p.materials) m.dispose();
    for (const o of this.owned) o.dispose();
  }
}

export const sphere = (q: QualityLevel) => cachedGeometry(`sphere:${q}`, () => new THREE.SphereGeometry(1, { HIGH: 28, MEDIUM: 20, LOW: 14 }[q], { HIGH: 20, MEDIUM: 14, LOW: 10 }[q]));

/** Esfera ligera para enjambres: se dibuja muchas veces y a poco tamaño. */
export const dot = (q: QualityLevel) => cachedGeometry(`dot:${q}`, () => new THREE.SphereGeometry(1, { HIGH: 16, MEDIUM: 12, LOW: 9 }[q], { HIGH: 11, MEDIUM: 8, LOW: 6 }[q]));

const curveOf = (pts: V3[], closed: boolean): THREE.Curve<THREE.Vector3> => {
  const v = pts.map((p) => new THREE.Vector3(...p));
  return v.length === 2 ? new THREE.LineCurve3(v[0], v[1]) : new THREE.CatmullRomCurve3(v, closed, 'centripetal');
};
export { curveOf };

export function tubeGeometry(pts: V3[], r: number | ((t: number) => number), seg: number, radial: number, closed: boolean): THREE.BufferGeometry {
  const curve = curveOf(pts, closed);
  const fr = (curve as THREE.CatmullRomCurve3).computeFrenetFrames(seg, closed);
  const pos: number[] = [];
  const nor: number[] = [];
  const idx: number[] = [];
  const P = new THREE.Vector3();
  const N = new THREE.Vector3();
  const R = (t: number) => (typeof r === 'number' ? r : r(t));
  const ring = (t: number, i: number, k: number, off: number) => {
    curve.getPointAt(Math.min(1, Math.max(0, t)), P);
    const T = fr.tangents[i];
    P.addScaledVector(T, off);
    const rad = R(t) * k;
    for (let j = 0; j < radial; j++) {
      const a = (j / radial) * Math.PI * 2;
      N.copy(fr.normals[i]).multiplyScalar(Math.cos(a)).addScaledVector(fr.binormals[i], Math.sin(a));
      pos.push(P.x + N.x * rad, P.y + N.y * rad, P.z + N.z * rad);
      if (off !== 0) N.multiplyScalar(k).addScaledVector(T, Math.sign(off) * Math.sqrt(1 - k * k));
      nor.push(N.x, N.y, N.z);
    }
  };
  // Casquetes semiesféricos en los extremos abiertos.
  const caps = closed ? [] : [0.05, 0.6];
  for (const k of caps) ring(0, 0, k, -R(0) * Math.sqrt(1 - k * k));
  for (let i = 0; i <= seg; i++) ring(i / seg, i, 1, 0);
  for (const k of [...caps].reverse()) ring(1, seg, k, R(1) * Math.sqrt(1 - k * k));
  const rows = pos.length / 3 / radial;
  for (let i = 0; i < rows - 1; i++) for (let j = 0; j < radial; j++) {
    const a = i * radial + j;
    const b = i * radial + ((j + 1) % radial);
    idx.push(a, b, a + radial, b, b + radial, a + radial);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setIndex(idx);
  return g;
}

/** Cápsulas de selección a lo largo de un tubo. */
export function tubeVolumes(pts: V3[], r: number | ((t: number) => number)): Volume[] {
  const n = pts.length - 1;
  const step = Math.max(1, Math.floor(n / 14));
  const R = (t: number) => (typeof r === 'number' ? r : r(t));
  const out: Volume[] = [];
  for (let i = 0; i < n; i += step) {
    const j = Math.min(n, i + step);
    out.push({ k: 'cap', a: pts[i], b: pts[j], ra: R(i / n), rb: R(j / n) });
  }
  return out;
}

/** Pseudoaleatorio fijo para adornos (no es ciencia: posiciones de células, granos). */
export function decor(seed: number): () => number {
  let a = seed * 7919 + 13;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export { mirrorX, both, cap, ell, bx } from '../../../simulation/atlas-world/geometry';
export { mergeGeometries };
