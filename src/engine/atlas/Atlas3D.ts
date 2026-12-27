/**
 * Motor del visor: construye la escena procedural activa, la mueve con el estado del modelo, elige piezas con volúmenes
 * simples y aplica visibilidad, desmontaje y resaltado. No decide nada científico y no conoce React.
 */
import * as THREE from 'three';
import type { QualityLevel } from '../quality';
import type { ModelState, Params, Vec3 } from '../../simulation/atlas-world/types';
import { rayVolume, type PieceVolumes, type Volume } from '../../simulation/atlas-world/geometry';
import type { Sex } from '../../atlas/anatomy';
import { Kit, type Part, type Update } from './procedural/kit';
import { PACKS, type SceneBuilder } from './procedural';
import { loadModels } from './models';
import { SCENE_PACK } from '../../atlas/structures';
import { blend } from './interpolate';

export interface Hit { id: string; distance: number; point: THREE.Vector3 }
export interface ViewState {
  hidden: ReadonlySet<string>;
  ghosted: ReadonlySet<string>;
  isolated: string | null;
  selected: string | null;
  hovered: string | null;
  focus: readonly string[];
  /** 0–1: separación radial de la vista desmontada. */
  explode: number;
  offsets: Readonly<Record<string, Vec3>>;
}
export const EMPTY_VIEW: ViewState = { hidden: new Set(), ghosted: new Set(), isolated: null, selected: null, hovered: null, focus: [], explode: 0, offsets: {} };

const SELECT = new THREE.Color(0x4fd8ff);
const FOCUS = new THREE.Color(0xffd27a);

export async function loadBuilder(sceneId: string, sex: Sex): Promise<{ build: SceneBuilder; real: boolean }> {
  const pack = await PACKS[SCENE_PACK[sceneId]]();
  const models = ((sex === 'f' && pack.MODELS_F) || pack.MODELS)?.[sceneId];
  return { build: pack.SCENES[sceneId], real: !!models && (await loadModels(models)) };
}

export class Atlas3D {
  readonly root = new THREE.Group();
  kit: Kit | null = null;
  sceneId = '';
  quality: QualityLevel;
  /** Centro y radio de lo dibujado: límites de la cámara y desmontaje. */
  readonly bounds = new THREE.Sphere(new THREE.Vector3(), 10);
  view: ViewState = EMPTY_VIEW;
  clip: THREE.Plane | null = null;
  private update: Update = () => {};
  private bases = new Map<THREE.Material, { transparent: boolean; opacity: number; depthWrite: boolean }>();
  private opening = 0;
  private lastT = 0;

  constructor(quality: QualityLevel) {
    this.quality = quality;
  }

  /** Construye una escena; `false` si otra apertura la adelantó. */
  async open(sceneId: string, ctx: { params: Params; sex: Sex }): Promise<boolean> {
    const n = ++this.opening;
    const { build, real } = await loadBuilder(sceneId, ctx.sex);
    if (n !== this.opening) return false;
    this.clear();
    const k = new Kit(this.quality, `${sceneId}:${ctx.sex}:${JSON.stringify(ctx.params)}`);
    k.real = real;
    this.update = build(k, ctx);
    k.finish();
    this.kit = k;
    this.sceneId = sceneId;
    this.root.add(k.root);
    this.update({ s: null, t: 0, dt: 0, stage: 0 });
    for (const p of k.parts.values()) for (const m of p.materials) this.bases.set(m, { transparent: m.transparent, opacity: m.opacity, depthWrite: m.depthWrite });
    const box = new THREE.Box3();
    for (const p of k.parts.values()) if (p.hit.length) for (const v of p.hit) expand(box, v, p.group);
    if (box.isEmpty()) box.setFromObject(k.root);
    box.getBoundingSphere(this.bounds);
    this.applyView();
    return true;
  }

  /** Vacía y descarta también una construcción en curso. */
  dispose(): void {
    this.opening++;
    this.clear();
  }

  clear(): void {
    if (this.kit) {
      this.root.remove(this.kit.root);
      this.follow.clear();
      this.kit.dispose();
    }
    this.kit = null;
    this.bases.clear();
    this.update = () => {};
  }

  /** Dibuja el estado entre dos pasos (`alpha` de 0 a 1). Sin proceso, la vista queda en reposo. */
  frame(prev: ModelState | null, cur: ModelState | null, alpha: number): void {
    if (!this.kit) return;
    const s = blend(prev, cur, alpha);
    const t = s?.t ?? 0;
    this.update({ s, t, dt: Math.min(0.1, Math.max(0, t - this.lastT)), stage: cur?.stage ?? 0 });
    this.lastT = t;
  }

  setView(v: ViewState): void {
    this.view = v;
    this.applyView();
  }

  isVisible(p: Part): boolean {
    return this.view.isolated ? p.id === this.view.isolated : !this.view.hidden.has(p.id);
  }

  /** ¿La fase actual dibuja esta pieza? Las vistas ocultan o encogen lo que todavía no existe. */
  present(p: Part): boolean {
    if (!p.group.visible || p.group.scale.x * p.group.scale.y * p.group.scale.z < 1e-4) return false;
    if (p.materials.length && p.materials.every((m) => m.opacity < 0.04 || !m.visible)) return false;
    let seen = false;
    for (const o of p.group.children) {
      if (!o.visible || o.scale.x < 0.02) continue;
      const m = o as THREE.InstancedMesh;
      if (!m.isInstancedMesh) { seen = true; break; }
      const e = m.instanceMatrix.array;
      for (let i = 0; i < m.count && !seen; i++) if (Math.abs(e[i * 16]) + Math.abs(e[i * 16 + 1]) + Math.abs(e[i * 16 + 2]) > 1e-4) seen = true;
      if (seen) break;
    }
    return seen;
  }

  explodeOffset(p: Part, k: number, out = new THREE.Vector3()): THREE.Vector3 {
    if (p.fixed || k <= 0) return out.set(0, 0, 0);
    out.copy(p.center).add(p.group.position).sub(this.bounds.center);
    const r = out.length();
    // Las piezas centradas también se separan: hacia delante, en vez de quedarse tapadas.
    if (r < this.bounds.radius * 0.06) out.set(0, 0, this.bounds.radius * 0.35);
    return out.multiplyScalar(k * 0.85);
  }

  private applyView(): void {
    if (!this.kit) return;
    const v = this.view;
    const off = new THREE.Vector3();
    for (const p of this.kit.parts.values()) {
      p.outer.visible = this.isVisible(p);
      this.explodeOffset(p, v.explode, off);
      const o = v.offsets[p.id];
      p.outer.position.set(off.x + (o?.[0] ?? 0), off.y + (o?.[1] ?? 0), off.z + (o?.[2] ?? 0));
      const ghost = v.ghosted.has(p.id);
      const sel = v.selected === p.id;
      const foc = v.focus.includes(p.id);
      const glow = sel ? 0.62 : v.hovered === p.id ? 0.3 : foc ? 0.4 : 0;
      for (const m of p.materials) {
        const b = this.bases.get(m);
        if (b) {
          const t = b.transparent || ghost;
          if (m.transparent !== t) m.needsUpdate = true;
          m.transparent = t;
          m.opacity = ghost ? Math.min(b.opacity, 0.22) : b.opacity;
          m.depthWrite = ghost ? false : b.depthWrite;
        }
        m.userData.u.uGlow.value = glow;
        m.userData.u.uGlowC.value = sel || v.hovered === p.id ? SELECT : FOCUS;
      }
    }
  }

  /** Piezas que atraviesa el rayo, de la más cercana a la más lejana; ignora lo oculto y lo que quitó el corte. */
  pick(ray: THREE.Ray): Hit[] {
    if (!this.kit) return [];
    const hits: Hit[] = [];
    const inv = new THREE.Matrix4();
    const local = new THREE.Ray();
    const m = new THREE.Matrix4();
    const c = new THREE.Vector3();
    this.root.updateMatrixWorld(true);
    for (const p of this.kit.parts.values()) {
      if (!this.isVisible(p)) continue;
      let best = Infinity;
      const at = new THREE.Vector3();
      const test = (r: THREE.Ray, v: Volume, world: THREE.Matrix4) => {
        const L = r.direction.length();
        const d: Vec3 = [r.direction.x / L, r.direction.y / L, r.direction.z / L];
        const t = rayVolume([r.origin.x, r.origin.y, r.origin.z], d, v);
        if (t === null) return;
        c.set(r.origin.x + d[0] * t, r.origin.y + d[1] * t, r.origin.z + d[2] * t).applyMatrix4(world);
        if (this.clip && this.clip.distanceToPoint(c) < 0) {
          // La cara que mira al usuario está cortada: vale lo que queda detrás del plano, si la pieza llega hasta ahí.
          const den = this.clip.normal.dot(ray.direction);
          if (den <= 1e-6) return;
          const tp = -this.clip.distanceToPoint(ray.origin) / den;
          const q = ray.at(tp, new THREE.Vector3());
          const lq = q.clone().applyMatrix4(inv);
          if (rayVolume([lq.x, lq.y, lq.z], d, v) === null) return;
          c.copy(q);
        }
        const dist = c.distanceTo(ray.origin);
        if (dist < best) { best = dist; at.copy(c); }
      };
      inv.copy(p.group.matrixWorld).invert();
      local.copy(ray).applyMatrix4(inv);
      const f = this.follow.get(p.id);
      if (!f) for (const v of p.hit) test(local, v, p.group.matrixWorld);
      else if ('mesh' in f) {
        const b = f.mesh.geometry.boundingBox!;
        const size = b.getSize(new THREE.Vector3()).multiplyScalar(0.5);
        const mid = b.getCenter(new THREE.Vector3());
        inv.copy(f.mesh.matrixWorld).invert();
        test(local.copy(ray).applyMatrix4(inv), { k: 'ell', c: [mid.x, mid.y, mid.z], r: [size.x || 0.01, size.y || 0.01, size.z || 0.01] }, f.mesh.matrixWorld);
      }
      for (const { swarm, r } of p.swarms) {
        inv.copy(swarm.mesh.matrixWorld).invert();
        local.copy(ray).applyMatrix4(inv);
        for (let i = 0; i < swarm.n; i++) {
          swarm.mesh.getMatrixAt(i, m);
          const s = Math.max(m.elements[0] ** 2 + m.elements[1] ** 2 + m.elements[2] ** 2, m.elements[4] ** 2 + m.elements[5] ** 2 + m.elements[6] ** 2);
          if (s < 1e-10) continue;
          const k = Math.sqrt(s) * r;
          test(local, { k: 'ell', c: [m.elements[12], m.elements[13], m.elements[14]], r: [k, k, k] }, swarm.mesh.matrixWorld);
        }
      }
      if (best < Infinity) hits.push({ id: p.id, distance: best, point: at.clone() });
    }
    // Un fondo grande (membrana, tejido) no tapa lo que está dentro de él a la misma profundidad.
    return hits.sort((a, b) => a.distance - b.distance);
  }

  /** Volúmenes de contacto de cada pieza visible en su sitio de la vista (con el desmontaje, sin lo que movió la persona). */
  pieceVolumes(): PieceVolumes {
    const out: PieceVolumes = {};
    const m = new THREE.Matrix4();
    const at = new THREE.Vector3();
    const off = new THREE.Vector3();
    this.root.updateMatrixWorld(true);
    for (const p of this.kit?.parts.values() ?? []) {
      if (!this.isVisible(p) || !p.hit.length) continue;
      m.copy(p.outer.matrixWorld).invert().multiply(p.group.matrixWorld);
      this.explodeOffset(p, this.view.explode, off);
      const k = m.getMaxScaleOnAxis();
      const to = (c: Vec3): Vec3 => { at.set(...c).applyMatrix4(m).add(off); return [at.x, at.y, at.z]; };
      const by = (r: Vec3): Vec3 => [r[0] * k, r[1] * k, r[2] * k];
      out[p.id] = p.hit.map((v) => (v.k === 'cap' ? { k: 'cap', a: to(v.a), b: to(v.b), ra: v.ra * k, rb: v.rb * k } : v.k === 'ell' ? { k: 'ell', c: to(v.c), r: by(v.r) } : { k: 'box', c: to(v.c), h: by(v.h) }));
    }
    return out;
  }

  /** Ancla de la etiqueta en el mundo. */
  anchor(p: Part, out = new THREE.Vector3()): THREE.Vector3 {
    const f = this.follow.get(p.id);
    if (f && 'swarm' in f && instanceAt(f.swarm, f.i, out)) return out;
    if (f && 'mesh' in f) return out.copy(f.mesh.geometry.boundingSphere!.center).applyMatrix4(f.mesh.matrixWorld);
    return out.copy(p.anchor).applyMatrix4(p.group.matrixWorld);
  }

  /** Lo que sigue la etiqueta cuando la pieza ya no está en su sitio inicial: una partícula o una malla que se movió. */
  private follow = new Map<string, { swarm: THREE.InstancedMesh; i: number } | { mesh: THREE.Mesh }>();

  /** Revisa si cada pieza sigue donde nació; si no, su etiqueta (y su selección) pasan a lo que se ve más cerca. */
  retarget(): void {
    const near = this.bounds.radius * 0.03;
    const home = new THREE.Vector3();
    const at = new THREE.Vector3();
    const box = new THREE.Box3();
    const m = new THREE.Matrix4();
    for (const p of this.kit?.parts.values() ?? []) {
      home.copy(p.anchor).applyMatrix4(p.group.matrixWorld);
      let best = Infinity;
      let to: { swarm: THREE.InstancedMesh; i: number } | { mesh: THREE.Mesh } | null = null;
      const old = this.follow.get(p.id);
      let kept = Infinity;
      p.group.traverseVisible((o) => {
        const mesh = o as THREE.InstancedMesh;
        if (!mesh.isMesh || best <= near || Math.abs(mesh.matrixWorld.determinant()) < 1e-12) return;
        const g = mesh.geometry;
        if (!g.boundingBox) g.computeBoundingBox();
        if (!g.boundingSphere) g.computeBoundingSphere();
        if (mesh.isInstancedMesh) {
          // Radio interior: en una pieza alargada la esfera que la rodea incluye mucho vacío.
          const h = g.boundingBox!.getSize(at);
          const r = Math.min(h.x, h.y, h.z) / 2;
          for (let i = 0; i < mesh.count; i++) {
            if (!instanceAt(mesh, i, at)) continue;
            const e = mesh.instanceMatrix.array;
            const d = Math.max(0, at.distanceTo(home) - r * Math.min(Math.hypot(e[i * 16], e[i * 16 + 1], e[i * 16 + 2]), Math.hypot(e[i * 16 + 4], e[i * 16 + 5], e[i * 16 + 6]), Math.hypot(e[i * 16 + 8], e[i * 16 + 9], e[i * 16 + 10])));
            if (d < best) { best = d; to = { swarm: mesh, i }; }
            if (old && 'swarm' in old && old.swarm === mesh && old.i === i) kept = d;
          }
        } else {
          const d = box.copy(g.boundingBox!).applyMatrix4(m.copy(mesh.matrixWorld)).distanceToPoint(home);
          if (d < best) { best = d; to = { mesh }; }
        }
      });
      if (best <= near || !to) this.follow.delete(p.id);
      // No salta entre partículas parecidas: conserva la que seguía mientras no se aleje mucho más que la mejor.
      else if (kept > best * 1.5 + near * 4) this.follow.set(p.id, to);
    }
  }

  /** Cámara que encuadra toda la escena desde la dirección que propone la vista. */
  fit(fovDeg: number, aspect: number, margin = 0.86): { pos: THREE.Vector3; target: THREE.Vector3 } {
    const k = this.kit;
    const dir = new THREE.Vector3(...(k?.camera.dir ?? [0, 0, 1])).normalize();
    const right = new THREE.Vector3(0, 1, 0).cross(dir).normalize();
    const up = dir.clone().cross(right);
    const pts: THREE.Vector3[] = [];
    const box = new THREE.Box3();
    for (const p of k?.parts.values() ?? []) {
      if (k!.camera.ignore.includes(p.id)) continue;
      for (const v of p.hit) {
        box.makeEmpty();
        expand(box, v, p.group);
        for (let i = 0; i < 8; i++) pts.push(new THREE.Vector3(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z));
      }
    }
    if (!pts.length) pts.push(this.bounds.center.clone().addScalar(this.bounds.radius), this.bounds.center.clone().addScalar(-this.bounds.radius));
    const q = pts.map((p) => [p.dot(right), p.dot(up), p.dot(dir)]);
    const mid = (i: number) => (Math.min(...q.map((p) => p[i])) + Math.max(...q.map((p) => p[i]))) / 2;
    const c = [mid(0), mid(1), mid(2)];
    const ty = Math.tan((fovDeg * Math.PI) / 360) * margin;
    const tx = ty * aspect;
    const d = Math.max(...q.map((p) => p[2] - c[2] + Math.max(Math.abs(p[0] - c[0]) / tx, Math.abs(p[1] - c[1]) / ty))) / (k?.camera.zoom ?? 1);
    const target = right.clone().multiplyScalar(c[0]).addScaledVector(up, c[1]).addScaledVector(dir, c[2]);
    return { pos: target.clone().addScaledVector(dir, d), target };
  }

  /** La sombra dibuja cada pieza otra vez: se reparte entre las piezas más ligeras hasta donde alcance el presupuesto. */
  limitShadows(max = { calls: 195, triangles: 490_000 }): void {
    const c = this.budget();
    const cast: Array<{ m: THREE.Mesh; n: number }> = [];
    this.root.traverse((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isMesh || !m.castShadow) return;
      const g = m.geometry;
      cast.push({ m, n: ((g.index ? g.index.count : g.getAttribute('position').count) / 3) * (m.isInstancedMesh ? m.count : 1) });
    });
    cast.sort((a, b) => a.n - b.n);
    for (const { m, n } of cast) {
      m.castShadow = c.calls + 1 <= max.calls && c.triangles + n <= max.triangles;
      if (m.castShadow) { c.calls++; c.triangles += n; }
    }
  }

  /** Coste de la vista: mallas y triángulos, partículas incluidas. */
  budget(): { calls: number; triangles: number } {
    let calls = 0;
    let triangles = 0;
    this.root.traverseVisible((o) => {
      const m = o as THREE.InstancedMesh;
      if (!m.isMesh) return;
      calls++;
      const g = m.geometry;
      triangles += ((g.index ? g.index.count : g.getAttribute('position').count) / 3) * (m.isInstancedMesh ? m.count : 1);
    });
    return { calls, triangles };
  }
}

/** Posición en el mundo de una instancia, o falso si está oculta. */
function instanceAt(mesh: THREE.InstancedMesh, i: number, out: THREE.Vector3): boolean {
  const e = mesh.instanceMatrix.array;
  const k = i * 16;
  if (Math.abs(e[k]) + Math.abs(e[k + 1]) + Math.abs(e[k + 2]) < 1e-5) return false;
  out.set(e[k + 12], e[k + 13], e[k + 14]).applyMatrix4(mesh.matrixWorld);
  return true;
}

const P = new THREE.Vector3();
function expand(b: THREE.Box3, v: Volume, g: THREE.Object3D): void {
  const ends: Array<[Vec3, Vec3]> = v.k === 'cap' ? [[v.a, [v.ra, v.ra, v.ra]], [v.b, [v.rb, v.rb, v.rb]]] : [[v.c, v.k === 'ell' ? v.r : v.h]];
  g.updateWorldMatrix(true, false);
  for (const [c, r] of ends) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
    P.set(...c);
    P.setComponent(i, c[i] + s * r[i]);
    b.expandByPoint(P.applyMatrix4(g.matrixWorld));
  }
}
