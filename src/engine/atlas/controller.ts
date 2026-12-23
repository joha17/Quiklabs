/** Puntero sobre el visor: seleccionar, entrar con doble clic y mover piezas desmontadas. El giro es de la cámara. */
import * as THREE from 'three';
import type { Atlas3D, Hit } from './Atlas3D';
import type { CameraRig } from './CameraRig';
import type { AtlasHost } from './host';
import type { Vec3 } from '../../simulation/atlas-world/types';
import type { PieceVolumes } from '../../simulation/atlas-world/geometry';

interface Drag { id: string; plane: THREE.Plane; from: THREE.Vector3; start: Vec3; volumes: PieceVolumes }
const CLICK_PX = 5;

export class AtlasController {
  hovered: string | null = null;
  private atlas: Atlas3D;
  private rig: CameraRig;
  private host: AtlasHost;
  private caster = new THREE.Raycaster();
  private down: { x: number; y: number; id: number } | null = null;
  private drag: Drag | null = null;
  private hoverAt = 0;
  onHover: (id: string | null) => void = () => {};

  constructor(atlas: Atlas3D, rig: CameraRig, host: AtlasHost) {
    this.atlas = atlas;
    this.rig = rig;
    this.host = host;
  }

  hits(el: HTMLElement, clientX: number, clientY: number): Hit[] {
    const b = el.getBoundingClientRect();
    if (!b.width || !b.height) return [];
    this.caster.setFromCamera(new THREE.Vector2(((clientX - b.left) / b.width) * 2 - 1, 1 - ((clientY - b.top) / b.height) * 2), this.rig.camera);
    return this.atlas.pick(this.caster.ray);
  }

  /**
   * Lo translúcido y los fondos (membranas, tejido que rodea) no ganan si detrás hay algo concreto: se elige primero lo
   * opaco. El resto queda en la lista de objetos superpuestos.
   */
  order(hits: Hit[]): string[] {
    const solid: string[] = [];
    const veil: string[] = [];
    for (const h of hits) {
      const p = this.atlas.kit?.parts.get(h.id);
      const ghost = !!p && (this.atlas.view.ghosted.has(h.id) || (p.materials.length > 0 && p.materials.every((m) => m.userData.ghost)));
      (ghost ? veil : solid).push(h.id);
    }
    return [...solid, ...veil];
  }

  attach(el: HTMLElement): () => void {
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (this.down) { this.down = null; return; }
      this.down = { x: e.clientX, y: e.clientY, id: e.pointerId };
      if (!this.host.dragPieces()) return;
      const hit = this.order(this.hits(el, e.clientX, e.clientY))[0];
      const p = hit ? this.atlas.kit?.parts.get(hit) : undefined;
      if (!p) return;
      if (p.fixed) return this.host.pieceFixed(hit);
      this.rig.enabled = false;
      const at = this.atlas.anchor(p);
      const plane = new THREE.Plane().setFromNormalAndCoplanarPoint(this.rig.camera.getWorldDirection(new THREE.Vector3()), at);
      const from = this.caster.ray.intersectPlane(plane, new THREE.Vector3()) ?? at;
      this.drag = { id: hit, plane, from, start: this.atlas.view.offsets[hit] ?? [0, 0, 0], volumes: this.atlas.pieceVolumes() };
      el.setPointerCapture(e.pointerId);
      this.host.select(hit, [hit]);
      this.host.gesture();
    };
    const onMove = (e: PointerEvent) => {
      if (this.drag) {
        const b = el.getBoundingClientRect();
        this.caster.setFromCamera(new THREE.Vector2(((e.clientX - b.left) / b.width) * 2 - 1, 1 - ((e.clientY - b.top) / b.height) * 2), this.rig.camera);
        const q = this.caster.ray.intersectPlane(this.drag.plane, new THREE.Vector3());
        if (!q) return;
        q.sub(this.drag.from);
        this.host.movePiece(this.drag.id, [this.drag.start[0] + q.x, this.drag.start[1] + q.y, this.drag.start[2] + q.z], this.drag.volumes);
        return;
      }
      if (this.down || e.pointerType !== 'mouse') return;
      const now = performance.now();
      if (now - this.hoverAt < 45) return;
      this.hoverAt = now;
      this.setHover(this.order(this.hits(el, e.clientX, e.clientY))[0] ?? null, el);
    };
    const onUp = (e: PointerEvent) => {
      const d = this.down;
      this.down = null;
      if (this.drag) {
        this.drag = null;
        this.rig.enabled = true;
        return;
      }
      if (!d || d.id !== e.pointerId || Math.hypot(e.clientX - d.x, e.clientY - d.y) > CLICK_PX) return;
      const stack = this.order(this.hits(el, e.clientX, e.clientY));
      this.host.gesture();
      this.host.select(stack[0] ?? null, stack);
    };
    const onDbl = (e: MouseEvent) => {
      const id = this.order(this.hits(el, e.clientX, e.clientY)).find((i) => this.host.canEnter(i));
      if (id) this.host.enter(id);
    };
    const onLeave = () => this.setHover(null, el);
    const onCancel = () => { this.down = null; this.drag = null; this.rig.enabled = true; };
    el.addEventListener('pointerdown', onDown);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointercancel', onCancel);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('dblclick', onDbl);
    return () => {
      el.removeEventListener('pointerdown', onDown);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointercancel', onCancel);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('dblclick', onDbl);
    };
  }

  private setHover(id: string | null, el: HTMLElement): void {
    if (id === this.hovered) return;
    this.hovered = id;
    el.style.cursor = id ? (this.host.dragPieces() ? 'grab' : 'pointer') : '';
    this.onHover(id);
  }

  /** Teclado con el foco en el visor. `true` si la tecla era de la cámara. */
  key(k: string): boolean {
    const s = 0.18;
    switch (k.toLowerCase()) {
      case 'j': this.rig.orbit(s, 0); return true;
      case 'l': this.rig.orbit(-s, 0); return true;
      case 'i': this.rig.orbit(0, -s * 0.7); return true;
      case 'k': this.rig.orbit(0, s * 0.7); return true;
      case '+': case '=': this.rig.zoom(1.2); return true;
      case '-': this.rig.zoom(1 / 1.2); return true;
      default: return false;
    }
  }
}
