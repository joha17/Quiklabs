/** Reutiliza las formas del cuerpo de referencia en las vistas de órgano: misma anatomía en las dos escalas. */
import { ORGANS, TUBES } from '../../../atlas/anatomy';
import { REAL, RELIEF } from './bodyModel';
import * as THREE from 'three';
import { model } from '../models';
import { ell, type Kit, type MeshOpts, type V3 } from './kit';

export function organ(k: Kit, id: string, part: string, o: MeshOpts & { color?: number; cell?: number } = {}): void {
  const g = ORGANS.find((x) => x.id === id)!;
  if (k.model(part, id, o.color ?? REAL[id]?.color ?? g.color, { ...REAL[id], ...o })) return;
  k.blob(part, { add: g.add, cut: g.cut, blend: g.blend, cutBlend: 0.5, relief: g.relief && g.relief !== 'dome' ? RELIEF[g.relief] : undefined }, o.color ?? g.color, { stripes: g.stripes?.f, stripeAxis: g.stripes?.axis, ...o, cell: o.cell ?? (g.cell ?? 0.4) * 0.75 });
}
export function tubesOf(k: Kit, id: string, part: string, o: MeshOpts & { color?: number; pick?: (i: number) => boolean; radial?: number; hit?: boolean } = {}): void {
  const t = TUBES.find((x) => x.id === id)!;
  if (k.model(part, id, o.color ?? REAL[id]?.color ?? t.color, { ...REAL[id], ...o })) return;
  k.tubes(part, t.list.filter((_, i) => o.pick?.(i) ?? true).map((l) => ({ pts: l.pts, r: l.haustra ? (u: number) => l.r * (0.86 + 0.16 * Math.abs(Math.sin(u * l.haustra! * Math.PI))) : (u: number) => l.r + ((l.r2 ?? l.r) - l.r) * u })), o.color ?? t.color, o);
}

/** Nodo con modelos reales: se centran, se giran `turn` radianes sobre la vertical y se llevan al tamaño pedido. */
export function realNode(k: Kit, part: string, list: Array<{ id: string; part?: string } & MeshOpts & { color?: number }>, at: V3, size: number, o: MeshOpts & { color?: number; turn?: number } = {}): THREE.Group {
  const box = new THREE.Box3();
  for (const m of list) { const g = model(m.id)!.geometry(k.q); if (!g.boundingBox) g.computeBoundingBox(); box.union(g.boundingBox!); }
  const c = box.getCenter(new THREE.Vector3());
  const d = box.getSize(new THREE.Vector3());
  const s = size / Math.max(d.x, d.y, d.z);
  let first: THREE.Group | null = null;
  for (const id of new Set(list.map((m) => m.part ?? part))) {
    const g = new THREE.Group();
    const inner = new THREE.Group();
    g.position.set(...at);
    g.rotation.y = o.turn ?? 0;
    g.scale.setScalar(s);
    inner.position.copy(c).negate();
    g.add(inner);
    k.part(id, { anchor: at }).group.add(g);
    for (const m of list) if ((m.part ?? part) === id) k.model(id, m.id, m.color ?? o.color ?? REAL[m.id]?.color ?? ORGANS.find((x) => x.id === m.id)?.color ?? 0xd98a80, { ...REAL[m.id], ...o, ...m, into: inner });
    const w = Math.abs(Math.cos(o.turn ?? 0)) * d.x + Math.abs(Math.sin(o.turn ?? 0)) * d.z;
    const q = Math.abs(Math.cos(o.turn ?? 0)) * d.z + Math.abs(Math.sin(o.turn ?? 0)) * d.x;
    k.part(id).hit.push(ell(at, [(w * s) / 2, (d.y * s) / 2, (q * s) / 2]));
    first ??= g;
  }
  return first!;
}
/** Riñón cortado real, con sus pirámides en otra pieza si hace falta. */
export function kidneyNode(k: Kit, at: V3, size: number, pyramids?: string): boolean {
  if (!k.real || !model('kidney.cortex')) return false;
  realNode(k, 'kidneyN', [{ id: 'kidney.cortex', color: 0x8e3a30, tones: [0xb86a5a, 0xb86a5a] }, { id: 'kidney.medulla', part: pyramids, color: 0x7a2630, tones: [0x8f3540, 0x8f3540], look: 'muscle' }, { id: 'kidney.pelvis', color: 0xe8c988 }], at, size);
  return true;
}
