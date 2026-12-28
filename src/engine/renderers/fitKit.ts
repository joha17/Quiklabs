/**
 * Aplica el kit de realismo (`realism.ts`) a los labs que dibujan sus equipos estirando un cubo unidad sobre las
 * cajas del dominio (patrón `fitB`/`fitC` de F13–F30):
 *  - `kitFit`: la caja se dibuja redondeada y a medida, con detalles según el nombre de la pieza (tornillos en
 *    carros y bases, patas de goma en carcasas). Las piezas con textura impresa (`map`) quedan como antes.
 *  - `realizeMaterials`: los materiales propios del lab ganan relieve y rugosidad variable en el mismo objeto,
 *    así los cambios de material por estado (rojo/verde, conectado/desconectado) siguen funcionando.
 * Lo que se ve sigue siendo lo que choca: solo cambia la forma de dibujar cada caja.
 */
import * as THREE from 'three';
import type { QualityLevel } from '../quality';
import { capScrew, realMaterials, roundedBox, ventSlots } from './realism';

type Box = readonly [number, number, number, number, number, number] | number[];
export type Decor = (m: THREE.Mesh, w: number, h: number, d: number) => void;

export interface KitFitted {
  mesh: THREE.Object3D;
  part: string;
  shape: string;
  kit?: { dims: string; decor: Decor | null } | false;
}

const holeMat = new THREE.MeshBasicMaterial({ color: 0x07090b });

/** Cuatro tornillos Allen en la cara superior, cerca de las esquinas. */
export function topScrews(q: QualityLevel): Decor {
  const R3 = realMaterials(q);
  return (m, w, h, d) => {
    const r = Math.min(0.38, Math.min(w, d) * 0.06);
    const ix = Math.min(1.6, w * 0.16);
    const iz = Math.min(1.6, d * 0.16);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const sc = capScrew(r, R3.screw, holeMat);
      sc.position.set(sx * (w / 2 - ix), h / 2, sz * (d / 2 - iz));
      m.add(sc);
    }
  };
}

/** Patas de goma bajo una carcasa y una junta fina a media altura. */
export function caseDetails(q: QualityLevel): Decor {
  const R3 = realMaterials(q);
  const foot = new THREE.CylinderGeometry(1, 1, 1, 16);
  return (m, w, h, d) => {
    const fr = Math.min(1.1, Math.min(w, d) * 0.08);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const f = new THREE.Mesh(foot, R3.rubber);
      f.scale.set(fr, 0.5, fr);
      f.position.set(sx * (w / 2 - fr * 2), -h / 2 + 0.2, sz * (d / 2 - fr * 2));
      m.add(f);
    }
    // Rejilla de ventilación en el costado derecho.
    if (h >= 6 && d >= 6) {
      const v = ventSlots(d * 0.5, h * 0.4, Math.max(4, Math.round(d / 2)), holeMat);
      v.rotation.y = Math.PI / 2;
      v.position.set(w / 2 + 0.03, h * 0.05, 0);
      m.add(v);
    }
    if (h > 4) {
      const seam = new THREE.Mesh(roundedBox(w + 0.04, 0.1, d + 0.04, 0.04, 1), R3.plasticCharcoal);
      seam.position.y = -h / 2 + Math.min(1.4, h * 0.2);
      m.add(seam);
    }
  };
}

const SCREW_PARTS = /(carriage|^car$|cart|base|stand|foot|mount|block|clamp|holder|sled|slider|stage|plate)/i;
const CASE_PARTS = /(case|body|housing|box|meter|supply|source|gen|scope|unit|console|panel|chassis)/i;

/** Detalles automáticos según el nombre y el tamaño de la pieza. */
export function autoDecor(part: string, q: QualityLevel, w: number, h: number, d: number): Decor | null {
  if (SCREW_PARTS.test(part) && w >= 5 && d >= 5 && h <= 6) return topScrews(q);
  if (CASE_PARTS.test(part) && w >= 8 && d >= 6 && h >= 4) return caseDetails(q);
  return null;
}

/**
 * Dibuja una caja del dominio con el kit. Devuelve false si la pieza no aplica (cilindros, mallas con textura
 * impresa, geometría que no es el cubo unidad), y entonces el lab usa su ajuste de siempre.
 */
/** Detalles y radio propios de una pieza (rediseño a mano); tienen prioridad sobre los automáticos. */
const custom = new WeakMap<THREE.Object3D, { decor: Decor | null; round?: number }>();
export function setDecor<M extends THREE.Object3D>(mesh: M, decor: Decor | null, round?: number): M {
  custom.set(mesh, { decor, round });
  return mesh;
}

export function kitFit(f: KitFitted, b: Box, q: QualityLevel, unitBox: THREE.BufferGeometry): boolean {
  if (f.kit === false) return false;
  const m = f.mesh as THREE.Mesh;
  if (!f.kit) {
    const mat = m.material as THREE.MeshStandardMaterial | undefined;
    if (f.shape !== 'box' || !m.isMesh || m.geometry !== unitBox || !mat || Array.isArray(mat) || mat.map) {
      f.kit = false;
      return false;
    }
    f.kit = { dims: '', decor: null };
  }
  const w = Math.max(1e-3, b[1] - b[0]);
  const h = Math.max(1e-3, b[5] - b[4]);
  const d = Math.max(1e-3, b[3] - b[2]);
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.scale.set(1, 1, 1);
  const key = `${w.toFixed(2)}|${h.toFixed(2)}|${d.toFixed(2)}`;
  if (f.kit.dims === key) return true;
  f.kit.dims = key;
  const isCase = CASE_PARTS.test(f.part) && w >= 8 && h >= 4;
  const own = custom.get(m);
  m.geometry = roundedBox(w, h, d, own?.round ?? (isCase ? 1.1 : 0.5));
  for (const c of [...m.children]) m.remove(c);
  const decor = own ? own.decor : autoDecor(f.part, q, w, h, d);
  decor?.(m, w, h, d);
  m.traverse((c) => {
    (c as THREE.Mesh).castShadow = true;
    (c as THREE.Mesh).receiveShadow = true;
  });
  return true;
}

// ───────────────────────────── Materiales ─────────────────────────────

const done = new WeakSet<THREE.Material>();
const texCache = new Map<QualityLevel, { brushed: THREE.Texture; grain: THREE.Texture; smudge: THREE.Texture }>();

function textures(q: QualityLevel) {
  let t = texCache.get(q);
  if (!t) {
    const R3 = realMaterials(q);
    t = {
      brushed: R3.brushedAlu.roughnessMap!,
      grain: R3.paintLight.bumpMap ?? R3.paintLight.roughnessMap!,
      smudge: R3.paintLight.roughnessMap!,
    };
    texCache.set(q, t);
  }
  return t;
}

/**
 * Da relieve fino y rugosidad variable a los materiales propios de un lab, en el mismo objeto. Se saltan los
 * transparentes, los que ya tienen textura y los que brillan (lámparas, pantallas).
 */
export function realizeMaterials(list: Iterable<unknown>, q: QualityLevel) {
  if (q === 'LOW') return;
  const t = textures(q);
  for (const x of list) {
    const m = x as THREE.MeshStandardMaterial;
    if (!m || !m.isMeshStandardMaterial || done.has(m)) continue;
    if (m.transparent || m.map || (m.emissive && m.emissive.getHex() !== 0 && m.emissiveIntensity > 0)) continue;
    done.add(m);
    if (m.metalness >= 0.5) {
      m.roughnessMap = t.brushed;
      m.bumpMap = t.brushed;
      m.bumpScale = 0.2;
      m.roughness = Math.min(1, m.roughness + 0.05);
    } else {
      m.roughnessMap = t.smudge;
      m.bumpMap = t.grain;
      m.bumpScale = 0.1;
    }
    m.needsUpdate = true;
  }
}

// ───────────────────────────── Pantallas y botones ─────────────────────────────

const ringGeo = new THREE.TorusGeometry(1.18, 0.14, 8, 32).rotateX(Math.PI / 2);

/**
 * Aro metálico alrededor de un botón hecho con un cilindro unidad (eje y, escala r·d·r). Va como hijo del botón,
 * en su base, así sigue cualquier cambio de posición o giro.
 */
export function buttonRing(btn: THREE.Mesh, q: QualityLevel) {
  if (q === 'LOW') return;
  const ring = new THREE.Mesh(ringGeo, realMaterials(q).brushedSteel);
  ring.position.y = -0.42;
  ring.castShadow = true;
  btn.add(ring);
}

/**
 * Marco oscuro con algo de profundidad y un vidrio con reflejos sobre una pantalla plana (PlaneGeometry que mira a
 * +z, puesta 0,05 cm delante de la cara). El marco rodea la pantalla sin taparla.
 */
export function dressScreen(scr: THREE.Mesh, q: QualityLevel) {
  if (q === 'LOW') return;
  const g = scr.geometry as THREE.PlaneGeometry;
  const w = g.parameters?.width;
  const h = g.parameters?.height;
  if (!w || !h) return;
  const R3 = realMaterials(q);
  const t = Math.min(0.5, Math.min(w, h) * 0.12);
  const depth = 0.35;
  const z = depth / 2 - 0.05;
  const bars: Array<[number, number, number, number]> = [
    [0, h / 2 + t / 2, w + 2 * t, t],
    [0, -h / 2 - t / 2, w + 2 * t, t],
    [-w / 2 - t / 2, 0, t, h],
    [w / 2 + t / 2, 0, t, h],
  ];
  for (const [x, y, bw, bh] of bars) {
    const b = new THREE.Mesh(roundedBox(bw, bh, depth, 0.12, 2), R3.plasticCharcoal);
    b.position.set(x, y, z);
    b.castShadow = true;
    scr.add(b);
  }
  const glass = new THREE.Mesh(scr.geometry, glassMat(q));
  glass.position.z = 0.04;
  scr.add(glass);
}

const glassCache = new Map<QualityLevel, THREE.MeshPhysicalMaterial>();
function glassMat(q: QualityLevel) {
  let m = glassCache.get(q);
  if (!m) {
    m = new THREE.MeshPhysicalMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, roughness: 0.04, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 2.2, depthWrite: false });
    glassCache.set(q, m);
  }
  return m;
}
