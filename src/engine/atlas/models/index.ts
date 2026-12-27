/**
 * Modelos anatómicos reales del atlas (BodyParts3D y Human Reference Atlas, CC BY 4.0), reducidos por
 * `scripts/atlas-models/build.mjs`. Cada paquete se descarga al abrir la primera vista que lo usa. Si no llega,
 * la vista se dibuja con las formas propias del atlas: nunca queda vacía.
 */
import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { QualityLevel } from '../../quality';
import type { Volume } from '../../../simulation/atlas-world/geometry';
import type { Vec3 } from '../../../simulation/atlas-world/types';
import { femaleSurface, pathToFemale, volumeToFemale } from './female';

export type ModelPack = 'bones' | 'muscles' | 'vessels' | 'brain' | 'viscera' | 'skin' | 'skinF' | 'organs';
const URLS: Record<ModelPack, () => Promise<{ default: string }>> = {
  bones: () => import('./bones.bin?url'),
  muscles: () => import('./muscles.bin?url'),
  vessels: () => import('./vessels.bin?url'),
  brain: () => import('./brain.bin?url'),
  viscera: () => import('./viscera.bin?url'),
  skin: () => import('./skin.bin?url'),
  skinF: () => import('./skinF.bin?url'),
  organs: () => import('./organs.bin?url'),
};

interface Head { n: number; lo: Vec3; step: number; v: [number, number]; i: Array<[number, number, number]>; hit: number[]; paths?: FlowPath[] }
/** Recorrido por el centro de un vaso, desde el corazón hacia fuera. */
export interface FlowPath { r: number; back?: boolean; pts: number[] }
export interface Model {
  id: string;
  hit: Volume[];
  paths: FlowPath[];
  /** Posición, normal, sombra propia (`aAo`), mezcla de tono (`aMix`) y dirección de las fibras (`aFib3`). */
  geometry(q: QualityLevel): THREE.BufferGeometry;
}

const models = new Map<string, Model>();
const loading = new Map<ModelPack, Promise<boolean>>();
let source = async (pack: ModelPack): Promise<ArrayBuffer> => {
  const r = await fetch((await URLS[pack]()).default);
  if (!r.ok) throw new Error(`${pack}: ${r.status}`);
  return r.arrayBuffer();
};
/** Las pruebas leen los paquetes del disco. */
export function setModelSource(f: (pack: ModelPack) => Promise<ArrayBuffer>): void {
  source = f;
  loading.clear();
}

const LOD: Record<QualityLevel, number> = { HIGH: 0, MEDIUM: 1, LOW: 2 };

function parse(id: string, h: Head, buf: Uint8Array): Model {
  let shared: Record<string, THREE.BufferAttribute> | null = null;
  const made = new Map<QualityLevel, THREE.BufferGeometry>();
  const attributes = () => {
    if (shared) return shared;
    const raw = new Uint8Array(h.n * 12);
    MeshoptDecoder.decodeVertexBuffer(raw, h.n, 12, buf.subarray(h.v[0], h.v[0] + h.v[1]));
    const dv = new DataView(raw.buffer);
    const pos = new Float32Array(h.n * 3);
    const tone = new Uint8Array(h.n * 2);
    const fib = new Int8Array(h.n * 3);
    for (let i = 0; i < h.n; i++) for (let a = 0; a < 3; a++) {
      pos[i * 3 + a] = h.lo[a] + dv.getUint16(i * 12 + a * 2, true) * h.step;
      fib[i * 3 + a] = dv.getInt8(i * 12 + 8 + a);
      if (a < 2) tone[i * 2 + a] = raw[i * 12 + 6 + a];
    }
    return (shared = { position: new THREE.BufferAttribute(pos, 3), aTone: new THREE.BufferAttribute(tone, 2, true), aFib3: new THREE.BufferAttribute(fib, 3, true) });
  };
  return {
    id,
    hit: Array.from({ length: h.hit.length / 6 }, (_, i): Volume => { const v = h.hit.slice(i * 6, i * 6 + 6); return { k: 'ell', c: [v[0], v[1], v[2]], r: [v[3], v[4], v[5]] }; }),
    paths: h.paths ?? [],
    geometry(q) {
      const had = made.get(q);
      if (had) return had;
      const [at, len, count] = h.i[LOD[q]];
      const idx = new Uint8Array(count * 4);
      MeshoptDecoder.decodeIndexBuffer(idx, count, 4, buf.subarray(at, at + len));
      const g = new THREE.BufferGeometry();
      const a = attributes();
      for (const k of Object.keys(a)) g.setAttribute(k, a[k]);
      g.setIndex(new THREE.BufferAttribute(new Uint32Array(idx.buffer), 1));
      // Las normales salen siempre de la malla completa: el nivel bajo conserva el modelado de la superficie.
      if (!a.normal) {
        const full = q === 'HIGH' ? g : new THREE.BufferGeometry();
        if (full !== g) {
          const [fa, fl, fc] = h.i[0];
          const fi = new Uint8Array(fc * 4);
          MeshoptDecoder.decodeIndexBuffer(fi, fc, 4, buf.subarray(fa, fa + fl));
          full.setAttribute('position', a.position);
          full.setIndex(new THREE.BufferAttribute(new Uint32Array(fi.buffer), 1));
        }
        full.computeVertexNormals();
        a.normal = full.getAttribute('normal') as THREE.BufferAttribute;
      }
      g.setAttribute('normal', a.normal);
      made.set(q, g);
      return g;
    },
  };
}

/** Descarga los paquetes de una vista; `false` si alguno no llegó. */
export async function loadModels(packs: readonly ModelPack[]): Promise<boolean> {
  const all = await Promise.all(packs.map((p) => {
    let l = loading.get(p);
    if (!l) {
      l = (async () => {
        const [buf] = await Promise.all([source(p), MeshoptDecoder.ready]);
        const n = new DataView(buf).getUint32(0, true);
        const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))) as Record<string, Head>;
        const body = new Uint8Array(buf, 4 + n);
        for (const [id, h] of Object.entries(head)) models.set(id, parse(id, h, body));
        return true;
      })().catch(() => { loading.delete(p); return false; });
      loading.set(p, l);
    }
    return l;
  }));
  return all.every(Boolean);
}
export const model = (id: string): Model | undefined => models.get(id);

const women = new Map<string, Model>();
/** El mismo modelo con las proporciones del cuerpo femenino; se calcula una vez y se comparte entre calidades. */
export function femaleModel(id: string): Model | undefined {
  const m = models.get(id);
  const had = women.get(id);
  if (!m || had) return had;
  const made = new Map<QualityLevel, THREE.BufferGeometry>();
  let surface: ReturnType<typeof femaleSurface> | null = null;
  const w: Model = {
    id,
    hit: m.hit.map(volumeToFemale),
    paths: m.paths.map(pathToFemale),
    geometry(q) {
      let g = made.get(q);
      if (g) return g;
      const src = m.geometry(q);
      surface ??= femaleSurface(src.getAttribute('position') as THREE.BufferAttribute, src.getAttribute('normal') as THREE.BufferAttribute);
      g = new THREE.BufferGeometry();
      for (const k of ['aTone', 'aFib3']) g.setAttribute(k, src.getAttribute(k));
      g.setAttribute('position', surface.position);
      g.setAttribute('normal', surface.normal);
      g.setIndex(src.index);
      made.set(q, g);
      return g;
    },
  };
  women.set(id, w);
  return w;
}
