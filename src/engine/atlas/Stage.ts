/**
 * Escenario del atlas: reúne la vista procedural, la cámara, el puntero, los cortes y las etiquetas. Lo pinta WebGL
 * (`AtlasScene`) o, sin WebGL 2, el esquema 2D (`AtlasSchematic`): los dos usan el mismo escenario.
 */
import * as THREE from 'three';
import { QUALITY, type QualityLevel } from '../quality';
import { tissueUniforms } from './procedural/tissue';
import { metersPerUnit, scaleBar } from './scaleBar';
import { Atlas3D, EMPTY_VIEW, type ViewState } from './Atlas3D';
import { CameraRig, FOV } from './CameraRig';
import { cutPlane, type CutState } from './clipping';
import { AtlasController } from './controller';
import type { AtlasHost, CameraSnap } from './host';
import { COLUMN, LabelLayer, layoutLabels, type LabelBox, type LabelInput } from './labels';
import { ScaleNavigator, type SceneRequest } from './ScaleNavigator';

const LABEL_MS = 180;

export class Stage {
  readonly atlas: Atlas3D;
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 4000);
  readonly rig = new CameraRig(this.camera);
  readonly controller: AtlasController;
  readonly host: AtlasHost;
  readonly plane = new THREE.Plane();
  readonly ambient = new THREE.HemisphereLight(0xfff6ee, 0x3b2a2a, 0.55);
  private readonly key = new THREE.DirectionalLight(0xfff1e0, 3.1);
  private readonly rim = new THREE.DirectionalLight(0xbfd8ff, 1.5);
  cut: CutState | null = null;
  sizeM = 0;
  width = 1;
  height = 1;
  /** Peticiones de dibujo del pintor activo. */
  private invalidators = new Set<() => void>();
  private nav: ScaleNavigator;
  private layer: LabelLayer | null = null;
  private boxes: LabelBox[] = [];
  private labelAt = 0;
  private warm = 0;
  private settle: ReturnType<typeof setTimeout>[] = [];
  private barKey = '';
  /** La primera vista espera a que el lienzo tenga tamaño: el encuadre depende de él. */
  private sized!: () => void;
  private size = new Promise<void>((r) => { this.sized = r; });

  constructor(host: AtlasHost, quality: QualityLevel) {
    this.host = host;
    this.atlas = new Atlas3D(quality);
    this.controller = new AtlasController(this.atlas, this.rig, host);
    this.nav = new ScaleNavigator(this.atlas, this.rig, host);
    // Luz principal unida a la cámara: las piezas conservan el mismo sombreado al girar.
    this.camera.add(this.key, this.key.target, this.rim, this.rim.target);
    this.key.castShadow = QUALITY[quality].shadows;
    this.key.shadow.mapSize.setScalar(QUALITY[quality].shadowMapSize);
    this.key.shadow.radius = 5;
    tissueUniforms.uFine.value = quality === 'LOW' ? 0 : 1;
    this.rig.invalidate = () => this.invalidate();
    this.rig.onGesture = () => host.gesture();
    this.controller.onHover = (id) => this.setView({ ...this.atlas.view, hovered: id });
  }

  invalidate = (): void => { for (const f of this.invalidators) f(); };
  onInvalidate(f: () => void): () => void {
    this.invalidators.add(f);
    return () => this.invalidators.delete(f);
  }

  attach(el: HTMLElement, labels: HTMLElement): () => void {
    const off = [this.rig.attach(el), this.controller.attach(el)];
    this.layer = new LabelLayer(labels, (id) => { this.host.gesture(); this.host.select(id, [id]); });
    return () => {
      off.forEach((f) => f());
      this.layer?.dispose();
      this.layer = null;
    };
  }

  resize(w: number, h: number): void {
    if (w === this.width && h === this.height) return;
    this.width = Math.max(1, w);
    this.height = Math.max(1, h);
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    const atHome = this.atHome;
    if (this.atlas.kit) {
      this.rig.home = this.fit();
      if (atHome) this.rig.apply(this.rig.home);
    }
    this.labelAt = 0;
    this.sized();
    this.invalidate();
  }

  /** La cámara sigue en el encuadre inicial de la vista. */
  get atHome(): boolean {
    return !!this.atlas.kit && near(this.rig.snapshot(), this.rig.home);
  }

  /** Ancho libre para el modelo: las etiquetas de los lados no se le montan encima. */
  private get column(): number {
    return this.host.labelMode() === 'all' && this.width >= 640 ? COLUMN : 0;
  }

  private get pad(): { top: number; bottom: number } {
    return this.width < 640 ? { top: 62, bottom: 46 } : { top: 70, bottom: 50 };
  }

  fit(): CameraSnap {
    // Arriba van las herramientas de la vista y abajo la escala: el modelo se encuadra en lo que queda libre.
    const pad = this.pad;
    const free = Math.max(0.4, (this.height - pad.top - pad.bottom) / this.height);
    const wide = Math.max(this.width * 0.35, this.width - 2 * this.column);
    const f = this.atlas.fit(FOV, wide / (this.height * free), 0.95 * free);
    const upp = (2 * f.pos.distanceTo(f.target) * Math.tan((FOV * Math.PI) / 360)) / this.height;
    const up = new THREE.Vector3(0, 1, 0).addScaledVector(f.pos.clone().sub(f.target).normalize(), -f.pos.clone().sub(f.target).normalize().y).normalize();
    up.multiplyScalar(((pad.top - pad.bottom) / 2) * upp);
    f.pos.add(up);
    f.target.add(up);
    return { pos: [f.pos.x, f.pos.y, f.pos.z], target: [f.target.x, f.target.y, f.target.z] };
  }

  async open(r: SceneRequest, opened: () => void): Promise<boolean> {
    await this.size;
    if (this.disposed) return false;
    return this.nav.go(r, () => this.fit(), () => {
      this.boxes = [];
      this.labelAt = 0;
      this.warm = 4;
      // En un arranque en frío la tarjeta gráfica puede dejar piezas sin pintar aunque se le pidan todas,
      // y como solo se dibuja cuando algo cambia, el hueco se quedaba. Se repite el dibujo poco después.
      this.settle.forEach(clearTimeout);
      this.settle = [200, 700, 1500].map((ms) => setTimeout(() => this.invalidate(), ms));
      this.light();
      opened();
      this.setCut(this.cut);
    });
  }

  /** Coloca las luces y ajusta la sombra al tamaño de la vista. */
  private light(): void {
    const r = this.atlas.bounds.radius;
    tissueUniforms.uFreq.value = 11 / r;
    if (this.key.castShadow) this.atlas.limitShadows();
    const s = this.key.shadow;
    s.camera.left = s.camera.bottom = -r * 1.15;
    s.camera.right = s.camera.top = r * 1.15;
    s.camera.near = r * 0.1;
    s.camera.far = r * 7;
    s.normalBias = r * 0.006;
    s.bias = -0.0004;
    s.camera.updateProjectionMatrix();
  }

  /** La luz acompaña a la cámara, pero apunta al centro de lo dibujado: las piezas se leen igual al girar. */
  private aim(): void {
    const r = this.atlas.bounds.radius;
    const c = this.camera.worldToLocal(this.atlas.bounds.center.clone());
    this.key.target.position.copy(c);
    this.key.position.set(c.x - 1.5 * r, c.y + 2 * r, c.z + 2.2 * r);
    this.rim.target.position.copy(c);
    this.rim.position.set(c.x + 2 * r, c.y + 0.9 * r, c.z - 2 * r);
  }

  setView(v: ViewState): void {
    this.atlas.setView({ ...v, hovered: this.controller.hovered });
    this.labelAt = 0;
    this.invalidate();
  }

  setCut(c: CutState | null): void {
    this.cut = c;
    this.atlas.clip = c ? cutPlane(c, this.atlas.bounds, this.plane) : null;
    this.labelAt = 0;
    this.invalidate();
  }

  home(seconds = 0.6): void {
    this.rig.home = this.fit();
    void this.rig.fly(this.rig.home, this.host.reducedMotion() ? 0 : seconds);
  }

  /** Acerca la cámara a una pieza. */
  frameSelection(id: string): void {
    const p = this.atlas.kit?.parts.get(id);
    if (!p) return;
    const box = new THREE.Box3().setFromObject(p.group);
    const s = box.isEmpty() ? null : box.getBoundingSphere(new THREE.Sphere());
    const c = s && s.radius < this.atlas.bounds.radius ? s.center : this.atlas.anchor(p);
    const r = Math.max(s?.radius ?? 0, this.atlas.bounds.radius * 0.12);
    const d = Math.min(this.atlas.bounds.radius * 5, (r * 1.7) / Math.tan((FOV * Math.PI) / 360));
    void this.rig.fly(this.rig.lookAt(c, d), this.host.reducedMotion() ? 0 : 0.6);
  }

  /** Prepara un fotograma; `true` si hay que pedir otro. */
  tick(dt: number, now: number): boolean {
    const flying = this.rig.update(dt);
    this.camera.updateMatrixWorld();
    this.aim();
    const f = this.host.frame();
    this.atlas.frame(f.prev, f.cur, f.alpha);
    const sliding = this.drawLabels(now);
    this.drawScale();
    if (this.warm > 0) this.warm--;
    return flying || sliding || this.warm > 0;
  }

  private drawScale(): void {
    const upp = (2 * this.rig.distance * Math.tan((FOV * Math.PI) / 360)) / this.height;
    const bar = scaleBar(metersPerUnit(this.sizeM, this.extent), upp);
    const key = bar ? `${bar.value}${bar.unit}${Math.round(bar.px)}` : '-';
    if (key === this.barKey) return;
    this.barKey = key;
    this.host.scale(bar);
  }
  /** Ancho de lo dibujado en unidades de la escena. */
  extent = 1;

  private drawLabels(now: number): boolean {
    const l = this.layer;
    const kit = this.atlas.kit;
    if (!l || !kit) return false;
    const mode = this.host.labelMode();
    const v = this.atlas.view;
    const at = new THREE.Vector3();
    const project = (id: string): { x: number; y: number; z: number } | null => {
      const p = kit.parts.get(id);
      if (!p) return null;
      this.atlas.anchor(p, at);
      if (this.atlas.clip && this.atlas.clip.distanceToPoint(at) < -this.atlas.bounds.radius * 0.02) return null;
      at.project(this.camera);
      return at.z > 1 ? null : { x: ((at.x + 1) / 2) * this.width, y: ((1 - at.y) / 2) * this.height, z: at.z };
    };
    if (now - this.labelAt > LABEL_MS) {
      this.labelAt = now;
      this.atlas.retarget();
      const items: LabelInput[] = [];
      if (mode !== 'none') {
        for (const p of kit.parts.values()) {
          if (!this.atlas.isVisible(p) || !this.atlas.present(p)) continue;
          const sel = v.selected === p.id;
          if (mode === 'selected' && !sel && !v.focus.includes(p.id)) continue;
          const q = project(p.id);
          if (!q) continue;
          const rank = (sel ? 1000 : 0) + (v.hovered === p.id ? 500 : 0) + (v.focus.includes(p.id) ? 300 : 0) + (v.ghosted.has(p.id) ? -60 : 0) + (this.boxes.some((b) => b.id === p.id) ? 12 : 0) + this.clear(p.id, q);
          items.push({ id: p.id, text: '', x: q.x, y: q.y, rank });
        }
      }
      const small = this.width < 640;
      this.boxes = layoutLabels(items, this.width, this.height, small ? 5 : Math.min(18, Math.floor(this.height / 40)), { top: small ? 60 : 14, bottom: this.pad.bottom });
    } else {
      this.boxes = this.boxes.filter((b) => {
        const q = project(b.id);
        if (q) { b.ax = q.x; b.ay = q.y; }
        return !!q;
      });
    }
    return l.update(this.boxes, (id) => this.host.t(`atlas.part.${id}.n`), this.width, { selected: v.selected, focus: v.focus }, this.host.reducedMotion());
  }

  /** Más puntos si nada tapa el ancla y si la pieza se ve grande. */
  private clear(id: string, q: { x: number; y: number }): number {
    const c = new THREE.Raycaster();
    c.setFromCamera(new THREE.Vector2((q.x / this.width) * 2 - 1, 1 - (q.y / this.height) * 2), this.camera);
    const order = this.controller.order(this.atlas.pick(c.ray));
    const i = order.indexOf(id);
    const p = this.atlas.kit!.parts.get(id)!;
    const size = p.hit.reduce((m, h) => Math.max(m, h.k === 'cap' ? h.ra + Math.hypot(h.a[0] - h.b[0], h.a[1] - h.b[1], h.a[2] - h.b[2]) / 2 : h.k === 'ell' ? Math.max(...h.r) : Math.max(...h.h)), 0);
    return (i === 0 ? 100 : i > 0 ? 60 - i * 12 : 40) + Math.min(30, (size / this.atlas.bounds.radius) * 40);
  }

  static get emptyView(): ViewState { return EMPTY_VIEW; }

  private disposed = false;
  start(): void { this.disposed = false; }
  /** Cambiar de calidad estrena escenario: lo que el anterior tenía a medio abrir se descarta. */
  dispose(): void {
    this.settle.forEach(clearTimeout);
    this.disposed = true;
    this.nav.cancel();
    this.rig.finish();
    this.atlas.dispose();
  }
}

const near = (a: CameraSnap, b: CameraSnap) => {
  const d = Math.hypot(a.pos[0] - a.target[0], a.pos[1] - a.target[1], a.pos[2] - a.target[2]) || 1;
  return [0, 1, 2].every((i) => Math.abs(a.pos[i] - b.pos[i]) < d * 0.01 && Math.abs(a.target[i] - b.target[i]) < d * 0.01);
};
