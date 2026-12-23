/**
 * Paso entre escalas: la cámara se acerca a la pieza de origen (o se aleja, al volver), se cambia la vista a mitad del
 * camino y la nueva termina de encuadrarse. Con movimiento reducido el cambio es directo.
 */
import * as THREE from 'three';
import type { Atlas3D } from './Atlas3D';
import type { CameraRig } from './CameraRig';
import type { AtlasHost, CameraSnap } from './host';

export type Direction = 'in' | 'out' | 'jump' | 'none';
export interface SceneRequest {
  sceneId: string;
  /** Cambia si hay que reconstruir la geometría de la misma vista. */
  key: string;
  params: Record<string, number | string | boolean>;
  sex: 'f' | 'm';
  direction: Direction;
  /** Pieza por la que se entra. */
  via: string | null;
  /** Cámara guardada; sin ella se encuadra la vista completa. */
  camera: CameraSnap | null;
}

const paint = () => new Promise<void>((r) => {
  // Si la pestaña está oculta no hay fotogramas: un respaldo evita quedarse esperando.
  const id = setTimeout(r, 120);
  requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(id); r(); }));
});

export class ScaleNavigator {
  private seq = 0;
  private atlas: Atlas3D;
  private rig: CameraRig;
  private host: AtlasHost;
  constructor(atlas: Atlas3D, rig: CameraRig, host: AtlasHost) {
    this.atlas = atlas;
    this.rig = rig;
    this.host = host;
  }

  /** Descarta la apertura en curso: no vuelve a tocar ni la vista ni el indicador de carga. */
  cancel(): void {
    this.seq++;
  }

  /** `false` si otra petición la adelantó. `fit` calcula el encuadre de la vista recién construida. */
  async go(r: SceneRequest, fit: () => CameraSnap, opened: () => void): Promise<boolean> {
    const n = ++this.seq;
    const soft = !this.host.reducedMotion() && r.direction !== 'none' && !!this.atlas.kit && !document.hidden;
    if (soft && r.direction !== 'jump') {
      const part = r.via ? this.atlas.kit!.parts.get(r.via) : undefined;
      const to = r.direction === 'in'
        ? part ? this.rig.lookAt(this.atlas.anchor(part), Math.max(this.rig.distance * 0.22, this.atlas.bounds.radius * 0.3)) : this.rig.lookAt(this.rig.target.clone(), this.rig.distance * 0.45)
        : this.rig.lookAt(this.rig.target.clone(), this.rig.distance * 1.9);
      const flight = this.rig.fly(to, 0.55);
      await new Promise((d) => setTimeout(d, 330));
      if (n !== this.seq) return false;
      this.host.busy(true);
      // El vuelo avanza con los fotogramas; si dejan de llegar (pestaña oculta, lienzo desmontado) no se queda esperando.
      await Promise.race([flight, new Promise((d) => setTimeout(d, 500))]);
    } else this.host.busy(true);
    await paint();
    if (n !== this.seq) return false;
    try {
      const ok = await this.atlas.open(r.sceneId, { params: r.params, sex: r.sex });
      if (!ok || n !== this.seq) return false;
    } catch (e) {
      if (n === this.seq) this.host.busy(false);
      throw e;
    }
    this.rig.setBounds(this.atlas.bounds);
    this.rig.home = fit();
    opened();
    const end = r.camera ?? this.rig.home;
    if (soft) {
      const t = new THREE.Vector3(...end.target);
      const p = new THREE.Vector3(...end.pos).sub(t).multiplyScalar(r.direction === 'in' ? 1.7 : r.direction === 'out' ? 0.6 : 1.15).add(t);
      this.rig.apply({ pos: [p.x, p.y, p.z], target: end.target });
    } else this.rig.apply(end);
    await paint();
    if (n !== this.seq) return false;
    this.host.busy(false);
    if (soft) void this.rig.fly(end, 0.6);
    return true;
  }
}
