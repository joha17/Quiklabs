/**
 * Volúmenes simples de selección y de contacto. Cada estructura se aproxima con cápsulas troncocónicas (dos esferas
 * unidas), elipsoides o cajas: los mismos parámetros con que el motor modela la pieza. No son la malla detallada.
 *
 * - Selección: rayo contra volumen, con la profundidad de cada acierto (lista de objetos superpuestos).
 * - Contacto: al desmontar una pieza se barre su desplazamiento y se detiene donde penetraría más de lo que ya se
 *   solapan las envolventes en posición anatómica. Los solapamientos de reposo son declarados, no una colisión.
 */
import type { Vec3 } from './types';

export type Volume =
  | { k: 'cap'; a: Vec3; b: Vec3; ra: number; rb: number }
  | { k: 'ell'; c: Vec3; r: Vec3 }
  | { k: 'box'; c: Vec3; h: Vec3 };

export type PieceVolumes = Record<string, Volume[]>;

export const add = (a: Vec3, b: Vec3): Vec3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: Vec3, b: Vec3): Vec3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: Vec3, k: number): Vec3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const len = (a: Vec3) => Math.sqrt(dot(a, a));

/** Distancia a la que un rayo (origen, dirección unitaria) entra en el volumen; `null` si no lo toca. */
export function rayVolume(o: Vec3, d: Vec3, v: Volume): number | null {
  if (v.k === 'ell') {
    const oc: Vec3 = [(o[0] - v.c[0]) / v.r[0], (o[1] - v.c[1]) / v.r[1], (o[2] - v.c[2]) / v.r[2]];
    const dd: Vec3 = [d[0] / v.r[0], d[1] / v.r[1], d[2] / v.r[2]];
    return firstRoot(dot(dd, dd), dot(oc, dd), dot(oc, oc) - 1);
  }
  if (v.k === 'box') {
    let near = -Infinity;
    let far = Infinity;
    for (let i = 0; i < 3; i++) {
      const lo = v.c[i] - v.h[i] - o[i];
      const hi = v.c[i] + v.h[i] - o[i];
      if (Math.abs(d[i]) < 1e-12) {
        if (lo > 0 || hi < 0) return null;
        continue;
      }
      const a = lo / d[i];
      const b = hi / d[i];
      near = Math.max(near, Math.min(a, b));
      far = Math.min(far, Math.max(a, b));
    }
    if (near > far || far < 0) return null;
    return Math.max(0, near);
  }
  // Cápsula troncocónica: esferas intermedias muy juntas (error menor que el 7 % del radio); basta para elegir una pieza.
  const n = Math.max(1, Math.ceil(len(sub(v.b, v.a)) / Math.max(1e-6, Math.min(v.ra, v.rb) * 0.7)));
  const steps = Math.min(n, 24);
  let best: number | null = null;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const c = add(v.a, mul(sub(v.b, v.a), t));
    const r = v.ra + (v.rb - v.ra) * t;
    const oc = sub(o, c);
    const hit = firstRoot(1, dot(oc, d), dot(oc, oc) - r * r);
    if (hit !== null && (best === null || hit < best)) best = hit;
  }
  return best;
}

function firstRoot(a: number, halfB: number, c: number): number | null {
  const disc = halfB * halfB - a * c;
  if (disc < 0) return null;
  const s = Math.sqrt(disc);
  const near = (-halfB - s) / a;
  if (near >= 0) return near;
  const far = (-halfB + s) / a;
  return far >= 0 ? 0 : null;
}

/** Esferas que representan el volumen para medir contactos (conservadoras en elipsoides y cajas: el semieje menor). */
export function spheresOf(v: Volume): Array<{ c: Vec3; r: number }> {
  if (v.k === 'cap') {
    const n = Math.min(8, Math.max(1, Math.ceil(len(sub(v.b, v.a)) / Math.max(0.5, v.ra + v.rb))));
    return Array.from({ length: n + 1 }, (_, i) => ({ c: add(v.a, mul(sub(v.b, v.a), i / n)), r: v.ra + ((v.rb - v.ra) * i) / n }));
  }
  const r = v.k === 'ell' ? v.r : v.h;
  const m = Math.min(...r);
  const axis = r.indexOf(Math.max(...r)) as 0 | 1 | 2;
  const span = r[axis] - m;
  if (span < m * 0.2) return [{ c: v.c, r: m }];
  const n = Math.min(6, Math.ceil((2 * span) / m));
  return Array.from({ length: n + 1 }, (_, i) => {
    const c: Vec3 = [...v.c];
    c[axis] += -span + (2 * span * i) / n;
    return { c, r: m };
  });
}

/** Penetración máxima entre dos piezas con sus desplazamientos. */
export function penetration(a: Volume[], oa: Vec3, b: Volume[], ob: Vec3): number {
  let worst = 0;
  for (const va of a) for (const sa of spheresOf(va)) {
    for (const vb of b) for (const sb of spheresOf(vb)) {
      const d = len(sub(add(sa.c, oa), add(sb.c, ob)));
      worst = Math.max(worst, sa.r + sb.r - d);
    }
  }
  return worst;
}

export const MAX_OFFSET = 140;

/** Barre el movimiento de una pieza y devuelve hasta dónde llega sin atravesar a otra. */
export function sweepPiece(id: string, from: Vec3, to: Vec3, vols: PieceVolumes, offsets: Record<string, Vec3>): { offset: Vec3; contact: string | null } {
  const size = len(to);
  const goal = size > MAX_OFFSET ? mul(to, MAX_OFFSET / size) : to;
  const me = vols[id] ?? [];
  const path = sub(goal, from);
  const L = len(path);
  if (L < 1e-9) return { offset: from, contact: null };
  const rMin = Math.max(0.05, Math.min(...me.flatMap((v) => spheresOf(v).map((s) => s.r)), 4));
  const n = Math.min(200, Math.max(1, Math.ceil(L / (rMin * 0.5))));
  const others = Object.keys(vols).filter((o) => o !== id);
  const allowed = new Map(others.map((o) => [o, Math.max(penetration(me, [0, 0, 0], vols[o], [0, 0, 0]), penetration(me, from, vols[o], offsets[o] ?? [0, 0, 0])) + 0.02 * rMin]));
  let last = from;
  for (let i = 1; i <= n; i++) {
    const at = add(from, mul(path, i / n));
    for (const o of others) {
      if (penetration(me, at, vols[o], offsets[o] ?? [0, 0, 0]) > allowed.get(o)!) return { offset: last, contact: o };
    }
    last = at;
  }
  return { offset: goal, contact: null };
}

// Constructores breves y simetría izquierda/derecha (X = 0 es el plano sagital medio).
export const cap = (a: Vec3, b: Vec3, ra: number, rb = ra): Volume => ({ k: 'cap', a, b, ra, rb });
export const ell = (c: Vec3, r: Vec3 | number): Volume => ({ k: 'ell', c, r: typeof r === 'number' ? [r, r, r] : r });
export const bx = (c: Vec3, h: Vec3): Volume => ({ k: 'box', c, h });
export const mirrorX = (v: Volume[]): Volume[] =>
  v.map((o) => (o.k === 'cap' ? { ...o, a: [-o.a[0], o.a[1], o.a[2]], b: [-o.b[0], o.b[1], o.b[2]] } : { ...o, c: [-o.c[0], o.c[1], o.c[2]] }));
export const both = (v: Volume[]): Volume[] => [...v, ...mirrorX(v)];
