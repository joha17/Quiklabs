/** Cámara orbital del visor: giro, acercamiento y vuelos cortos. Con movimiento reducido, los vuelos son instantáneos. */
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import type { CameraSnap } from './host';

export const FOV = 34;
interface Flight { from: CameraSnapV; to: CameraSnapV; t: number; dur: number; done: () => void }
interface CameraSnapV { offset: THREE.Spherical; target: THREE.Vector3 }

const v = new THREE.Vector3();
const s = new THREE.Spherical();

export class CameraRig {
  readonly camera: THREE.PerspectiveCamera;
  private controls: OrbitControls | null = null;
  private flight: Flight | null = null;
  private radius = 10;
  private center = new THREE.Vector3();
  /** Punto de mira; con controles es el mismo vector, y sobrevive a que se monten y desmonten. */
  private aim = new THREE.Vector3();
  home: CameraSnap = { pos: [0, 0, 30], target: [0, 0, 0] };
  /** Pide un fotograma nuevo. */
  invalidate: () => void = () => {};
  onGesture: () => void = () => {};

  constructor(camera: THREE.PerspectiveCamera) {
    this.camera = camera;
  }

  attach(el: HTMLElement): () => void {
    const c = new OrbitControls(this.camera, el);
    c.enableDamping = true;
    c.dampingFactor = 0.12;
    c.rotateSpeed = 0.85;
    c.zoomSpeed = 0.9;
    c.zoomToCursor = true;
    c.minPolarAngle = 0.05;
    c.maxPolarAngle = Math.PI - 0.05;
    const change = () => this.invalidate();
    const start = () => { this.finish(); this.onGesture(); };
    c.addEventListener('change', change);
    c.addEventListener('start', start);
    c.target = this.aim;
    this.controls = c;
    if (this.camera.position.equals(this.aim)) this.camera.position.z += 30;
    this.setBounds(new THREE.Sphere(this.center.clone(), this.radius));
    c.update();
    return () => { c.dispose(); if (this.controls === c) this.controls = null; };
  }

  set enabled(on: boolean) { if (this.controls) this.controls.enabled = on; }
  get moving(): boolean { return !!this.flight; }
  get target(): THREE.Vector3 { return this.aim; }
  get distance(): number { return this.camera.position.distanceTo(this.target); }

  /** Límites de la vista abierta. */
  setBounds(b: THREE.Sphere): void {
    this.radius = b.radius;
    this.center.copy(b.center);
    const c = this.controls;
    if (c) {
      c.minDistance = b.radius * 0.12;
      c.maxDistance = b.radius * 9;
      c.cursor.copy(b.center);
      c.maxTargetRadius = b.radius * 1.4;
    }
  }

  snapshot(): CameraSnap {
    const p = this.camera.position;
    const t = this.aim;
    return { pos: [p.x, p.y, p.z], target: [t.x, t.y, t.z] };
  }

  apply(c: CameraSnap): void {
    this.camera.position.set(...c.pos);
    this.aim.set(...c.target);
    this.camera.lookAt(...c.target);
    this.controls?.update();
    this.invalidate();
  }

  private toV(c: CameraSnap): CameraSnapV {
    const target = new THREE.Vector3(...c.target);
    return { target, offset: new THREE.Spherical().setFromVector3(new THREE.Vector3(...c.pos).sub(target)) };
  }

  fly(to: CameraSnap, seconds: number): Promise<void> {
    this.finish();
    if (seconds <= 0) {
      this.apply(to);
      return Promise.resolve();
    }
    return new Promise((done) => {
      const from = this.toV(this.snapshot());
      const end = this.toV(to);
      // El giro va por el lado corto.
      const d = end.offset.theta - from.offset.theta;
      if (d > Math.PI) end.offset.theta -= 2 * Math.PI;
      else if (d < -Math.PI) end.offset.theta += 2 * Math.PI;
      this.flight = { from, to: end, t: 0, dur: seconds, done };
      this.invalidate();
    });
  }

  /** Termina el vuelo en curso donde esté. */
  finish(): void {
    const f = this.flight;
    this.flight = null;
    f?.done();
  }

  orbit(dTheta: number, dPhi: number): void {
    const c = this.toV(this.snapshot());
    c.offset.theta += dTheta;
    c.offset.phi = THREE.MathUtils.clamp(c.offset.phi + dPhi, 0.06, Math.PI - 0.06);
    v.setFromSpherical(c.offset).add(c.target);
    this.onGesture();
    this.apply({ pos: [v.x, v.y, v.z], target: [c.target.x, c.target.y, c.target.z] });
  }

  zoom(k: number): void {
    const t = this.target.clone();
    const d = THREE.MathUtils.clamp(this.distance / k, this.radius * 0.12, this.radius * 9);
    v.copy(this.camera.position).sub(t).setLength(d).add(t);
    this.onGesture();
    this.apply({ pos: [v.x, v.y, v.z], target: [t.x, t.y, t.z] });
  }

  /** Encuadra un punto sin cambiar el ángulo. */
  lookAt(p: THREE.Vector3, distance: number): CameraSnap {
    v.copy(this.camera.position).sub(this.target).setLength(distance).add(p);
    return { pos: [v.x, v.y, v.z], target: [p.x, p.y, p.z] };
  }

  /** Avanza el vuelo y el amortiguado; `true` si hay que seguir dibujando. */
  update(dt: number): boolean {
    const f = this.flight;
    if (f) {
      f.t = Math.min(1, f.t + dt / f.dur);
      const e = f.t < 0.5 ? 4 * f.t ** 3 : 1 - (-2 * f.t + 2) ** 3 / 2;
      const k = (a: number, b: number) => a + (b - a) * e;
      s.set(f.from.offset.radius * (f.to.offset.radius / f.from.offset.radius) ** e, k(f.from.offset.phi, f.to.offset.phi), k(f.from.offset.theta, f.to.offset.theta));
      const t = f.from.target.clone().lerp(f.to.target, e);
      v.setFromSpherical(s).add(t);
      this.camera.position.copy(v);
      this.aim.copy(t);
      this.camera.lookAt(t);
      if (f.t >= 1) this.finish();
    } else this.controls?.update();
    const r = Math.max(this.radius, 1e-3);
    const d = this.camera.position.distanceTo(this.center);
    const near = Math.max(r / 150, d - r * 4);
    const far = d + r * 6;
    if (Math.abs(near - this.camera.near) > near * 0.1 || Math.abs(far - this.camera.far) > far * 0.1) {
      this.camera.near = near;
      this.camera.far = far;
      this.camera.updateProjectionMatrix();
    }
    return !!this.flight;
  }
}
