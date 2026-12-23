/** Planos de corte: los tres anatómicos y uno libre. La posición va de −1 a 1 dentro de los límites de la vista. */
import * as THREE from 'three';

export type CutAxis = 'x' | 'y' | 'z' | 'free';
export interface CutState {
  axis: CutAxis;
  at: number;
  flip: boolean;
  /** Orientación del corte libre, en grados. */
  az: number;
  el: number;
}
export const CUT_DEFAULT: CutState = { axis: 'x', at: 0, flip: false, az: 45, el: 20 };

const rad = Math.PI / 180;
export function cutNormal(c: CutState, out = new THREE.Vector3()): THREE.Vector3 {
  if (c.axis === 'free') out.set(Math.cos(c.el * rad) * Math.sin(c.az * rad), Math.sin(c.el * rad), Math.cos(c.el * rad) * Math.cos(c.az * rad));
  else out.set(c.axis === 'x' ? 1 : 0, c.axis === 'y' ? 1 : 0, c.axis === 'z' ? 1 : 0);
  return out;
}

/** Plano del corte. Se quita el lado de la normal; con `flip`, el opuesto. */
export function cutPlane(c: CutState, bounds: THREE.Sphere, out = new THREE.Plane()): THREE.Plane {
  const n = cutNormal(c, out.normal);
  const d = n.dot(bounds.center) + c.at * bounds.radius;
  if (c.flip) out.constant = -d;
  else {
    n.negate();
    out.constant = d;
  }
  return out;
}

/** El corte con que se presenta una vista, en la misma escala −1…1. */
export function defaultCut(cut: { axis: 'x' | 'y' | 'z'; at: number; flip?: boolean } | null, bounds: THREE.Sphere): CutState | null {
  if (!cut) return null;
  return { ...CUT_DEFAULT, axis: cut.axis, at: THREE.MathUtils.clamp((cut.at - bounds.center[cut.axis]) / bounds.radius, -1, 1), flip: !!cut.flip };
}
