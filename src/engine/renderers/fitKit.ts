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
import { capScrew, knurledKnob, realMaterials, roundedBox, toTrackProfile, ventSlots } from './realism';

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
    // Asa de transporte arriba, hacia el fondo, en los instrumentos grandes: barra sobre dos patas.
    if (w >= 20 && h >= 8) {
      const z = -d / 2 + 2;
      const bar = new THREE.Mesh(roundedBox(w * 0.46, 0.7, 1.1, 0.3, 2), R3.plasticBlack);
      bar.position.set(0, h / 2 + 1.55, z);
      m.add(bar);
      for (const sx of [-1, 1]) {
        const leg = new THREE.Mesh(roundedBox(1.1, 1.6, 1.1, 0.3, 2), R3.plasticCharcoal);
        leg.position.set(sx * w * 0.23, h / 2 + 0.8, z);
        m.add(leg);
      }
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

// ───────────────────────────── Piezas para el rediseño a mano ─────────────────────────────

/** Tornillo Allen en (x, y, z) local, con la cabeza hacia +y (o girado con `rotX`). */
export function screwAt(m: THREE.Object3D, q: QualityLevel, x: number, y: number, z: number, r = 0.32, rotX = 0) {
  const sc = capScrew(r, realMaterials(q).screw, holeMat);
  sc.position.set(x, y, z);
  sc.rotation.x = rotX;
  m.add(sc);
}

/** Marco de perfil en los cuatro bordes de un panel delgado (el eje más fino es su espesor). */
export function panelFrame(mat: THREE.Material, t = 0.7): Decor {
  return (m, w, h, d) => {
    const dims = [w, h, d];
    const thin = dims.indexOf(Math.min(...dims));
    const ax = [0, 1, 2].filter((i) => i !== thin);
    for (const [along, across] of [[ax[0], ax[1]], [ax[1], ax[0]]]) {
      for (const sgn of [-1, 1]) {
        const size = [0, 0, 0];
        size[along] = dims[along] + t;
        size[across] = t;
        size[thin] = dims[thin] + 0.3;
        const bar = new THREE.Mesh(roundedBox(size[0], size[1], size[2], 0.15, 2), mat);
        const pos = [0, 0, 0];
        pos[across] = (sgn * dims[across]) / 2;
        bar.position.set(pos[0], pos[1], pos[2]);
        m.add(bar);
      }
    }
  };
}

const letterCache = new Map<string, THREE.CanvasTexture>();
/** Letra blanca sobre fondo transparente (N, S, +, −…), cacheada. */
export function letterTexture(ch: string): THREE.CanvasTexture {
  let t = letterCache.get(ch);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d')!;
    g.fillStyle = 'rgba(255,255,255,0.92)';
    g.font = 'bold 96px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(ch, 64, 70);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    letterCache.set(ch, t);
  }
  return t;
}

/**
 * Polo de imán pintado: letra arriba (su material se devuelve para cambiarla si se invierte la polaridad), zapata de
 * acero pulido en la cara interior (`inner` = eje local ±x/±z hacia el entrehierro) y banda oscura abajo.
 */
export function magnetPole(q: QualityLevel, inner: 'x+' | 'x-' | 'z+' | 'z-', letter: { mat?: THREE.MeshBasicMaterial }): Decor {
  const R3 = realMaterials(q);
  return (m, w, h, d) => {
    const lm = new THREE.MeshBasicMaterial({ map: letterTexture('N'), transparent: true, depthWrite: false });
    letter.mat = lm;
    const s = Math.min(w, d) * 0.8;
    const L = new THREE.Mesh(new THREE.PlaneGeometry(s, s), lm);
    L.rotation.x = -Math.PI / 2;
    L.position.y = h / 2 + 0.02;
    m.add(L);
    const alongX = inner[0] === 'x';
    const sign = inner[1] === '+' ? 1 : -1;
    const shoe = new THREE.Mesh(roundedBox(alongX ? 0.35 : w - 0.6, h - 0.6, alongX ? d - 0.6 : 0.35, 0.12, 2), R3.brushedSteel);
    if (alongX) shoe.position.x = sign * (w / 2 + 0.1);
    else shoe.position.z = sign * (d / 2 + 0.1);
    m.add(shoe);
    const band = new THREE.Mesh(roundedBox(w + 0.06, Math.min(0.5, h * 0.15), d + 0.06, 0.1, 1), R3.plasticCharcoal);
    band.position.y = -h / 2 + Math.min(0.9, h * 0.25);
    m.add(band);
  };
}

const windCache = new Map<QualityLevel, THREE.MeshStandardMaterial>();
/** Cobre esmaltado con las vueltas del bobinado marcadas (para cilindros con UV de torno: v a lo largo del eje). */
export function windingMaterial(q: QualityLevel, color = 0xb5652e): THREE.MeshStandardMaterial {
  const key = q;
  let m = windCache.get(key);
  if (!m) {
    const c = document.createElement('canvas');
    c.width = 16;
    c.height = 256;
    const g = c.getContext('2d')!;
    for (let y = 0; y < 256; y += 4) {
      g.fillStyle = '#ffffff';
      g.fillRect(0, y, 16, 3);
      g.fillStyle = '#505050';
      g.fillRect(0, y + 3, 16, 1);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(1, 3);
    m = new THREE.MeshStandardMaterial({ color, metalness: 0.75, roughness: 0.3, bumpMap: t, bumpScale: 0.6, roughnessMap: t });
    windCache.set(key, m);
  }
  return m;
}

/** Perfil de aluminio de banco óptico: ranuras en T a los lados (o arriba) y tapas negras en los extremos. */
export function railDecor(q: QualityLevel, slotsOn: 'top' | 'sides' | 'none' = 'sides'): Decor {
  const R3 = realMaterials(q);
  return (m, w, h, d) => {
    for (const s of [-1, 1]) {
      const cap = new THREE.Mesh(roundedBox(0.6, h + 0.1, d + 0.1, 0.25, 2), R3.plasticBlack);
      cap.position.set(s * (w / 2 + 0.25), 0, 0);
      m.add(cap);
      if (slotsOn === 'none') continue;
      const slot = slotsOn === 'top'
        ? new THREE.Mesh(roundedBox(w - 1.2, 0.3, Math.min(0.7, d * 0.12), 0.1, 1), R3.plasticBlack)
        : new THREE.Mesh(roundedBox(w - 1.2, Math.min(0.6, h * 0.22), 0.3, 0.1, 1), R3.plasticBlack);
      if (slotsOn === 'top') slot.position.set(0, h / 2 - 0.12, s * d * 0.22);
      else slot.position.set(0, 0, s * (d / 2 - 0.12));
      m.add(slot);
    }
  };
}

/** Carro de banco: cuatro tornillos arriba y un tornillo de bloqueo moleteado al frente. */
export function carriageDecor(q: QualityLevel): Decor {
  const R3 = realMaterials(q);
  return (m, w, h, d) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) screwAt(m, q, sx * (w / 2 - 0.6), h / 2, sz * (d / 2 - 0.6), 0.26);
    const knob = new THREE.Mesh(knurledKnob(24), R3.plasticBlack);
    knob.rotation.x = Math.PI / 2;
    knob.scale.set(0.7, 0.6, 0.7);
    knob.position.set(0, 0, d / 2 + 0.3);
    m.add(knob);
  };
}

/** Placa de circuito: tornillos en las esquinas y borde serigrafiado blanco. */
export function pcbDecor(q: QualityLevel): Decor {
  const R3 = realMaterials(q);
  return (m, w, h, d) => {
    const inset = 1.2;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) screwAt(m, q, sx * (w / 2 - inset), h / 2, sz * (d / 2 - inset), 0.38);
    const silk = R3.paintLight;
    const t = 0.18;
    for (const sz of [-1, 1]) {
      const bar = new THREE.Mesh(roundedBox(w - 4.2, 0.04, t, 0.01, 1), silk);
      bar.position.set(0, h / 2 + 0.02, sz * (d / 2 - inset));
      m.add(bar);
    }
    for (const sx of [-1, 1]) {
      const bar = new THREE.Mesh(roundedBox(t, 0.04, d - 4.2, 0.01, 1), silk);
      bar.position.set(sx * (w / 2 - inset), h / 2 + 0.02, 0);
      m.add(bar);
    }
  };
}

/** Módulo enchufable: zócalo oscuro debajo y tornillitos en las esquinas. */
export function moduleDecor(q: QualityLevel): Decor {
  const R3 = realMaterials(q);
  return (m, w, h, d) => {
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) screwAt(m, q, sx * (w / 2 - 0.55), h / 2, sz * (d / 2 - 0.55), 0.2);
    const plinth = new THREE.Mesh(roundedBox(w - 0.4, Math.min(0.3, h * 0.3), d - 0.4, 0.08, 1), R3.plasticCharcoal);
    plinth.position.set(0, -h / 2 + Math.min(0.15, h * 0.15) - 0.02, 0);
    m.add(plinth);
  };
}

/** Caja de resonancia de madera de un diapasón: boca abierta oscura en un extremo. */
export function resonatorDecor(q: QualityLevel, mouth: 1 | -1 = 1): Decor {
  const R3 = realMaterials(q);
  return (m, w, h, d) => {
    const hole = new THREE.Mesh(roundedBox(0.06, Math.max(0.2, h - 1.2), Math.max(0.2, d - 1.2), 0.02, 1), holeMat);
    hole.position.set(mouth * (w / 2 + 0.01), 0, 0);
    m.add(hole);
    for (const sx of [-1, 1]) {
      const foot = new THREE.Mesh(roundedBox(1.2, 0.4, d - 0.6, 0.15, 1), R3.rubber);
      foot.position.set(sx * (w / 2 - 1.2), -h / 2 - 0.15, 0);
      m.add(foot);
    }
  };
}

/** Funda de goma de un multímetro: cantoneras oscuras en las cuatro esquinas verticales y banda trasera. */
export function bumperDecor(q: QualityLevel): Decor {
  const R3 = realMaterials(q);
  return (m, w, h, d) => {
    const t = Math.min(1.1, w * 0.12);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const c = new THREE.Mesh(roundedBox(t, h + 0.2, t, t * 0.45, 2), R3.rubber);
      c.position.set(sx * (w / 2 - t / 2 + 0.12), 0, sz * (d / 2 - t / 2 + 0.12));
      m.add(c);
    }
    for (const sy of [-1, 1]) {
      const band = new THREE.Mesh(roundedBox(w + 0.2, t * 0.7, d + 0.2, t * 0.3, 2), R3.rubber);
      band.position.set(0, sy * (h / 2 - t * 0.35 + 0.1), 0);
      m.add(band);
    }
  };
}

/** Bandeja de piezas: reborde perimetral elevado. */
export function trayDecor(q: QualityLevel, mat?: THREE.Material): Decor {
  const R3 = realMaterials(q);
  return (m, w, h, d) => {
    const mm = mat ?? R3.plasticCharcoal;
    const t = 0.8;
    for (const sz of [-1, 1]) {
      const b = new THREE.Mesh(roundedBox(w, 0.9, t, 0.3, 2), mm);
      b.position.set(0, h / 2 + 0.4, sz * (d / 2 - t / 2));
      m.add(b);
    }
    for (const sx of [-1, 1]) {
      const b = new THREE.Mesh(roundedBox(t, 0.9, d - 2 * t, 0.3, 2), mm);
      b.position.set(sx * (w / 2 - t / 2), h / 2 + 0.4, 0);
      m.add(b);
    }
  };
}

/**
 * Para los labs armados con geometría a medida (Física I): cambia las cajas de medidas reales por cajas con
 * canto redondeado, los materiales genéricos de metal y plástico por los del kit, y da relieve a los demás.
 * Se saltan las cajas unidad (que se escalan cada cuadro), las de caras con textura propia y los colisionadores.
 */
export function realizeGroup(root: THREE.Object3D, q: QualityLevel, mats: { steel: THREE.Material; darkMetal: THREE.Material; blackPlastic: THREE.Material }, extra: Iterable<unknown> = []) {
  const R3 = realMaterials(q);
  const swap = new Map<THREE.Material, THREE.Material>([
    [mats.steel, R3.brushedSteel],
    [mats.darkMetal, R3.anodBlack],
    [mats.blackPlastic, R3.plasticBlack],
  ]);
  root.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const mat = m.material;
    if (Array.isArray(mat) || !mat || mat.visible === false) return;
    const sw = swap.get(mat);
    if (sw) m.material = sw;
    const g = m.geometry as THREE.BoxGeometry;
    if (g.type !== 'BoxGeometry' || !g.parameters) return;
    const { width: w, height: h, depth: d } = g.parameters;
    if ((w === 1 && h === 1 && d === 1) || Math.min(w, h, d) < 0.6) return;
    if (Math.abs(m.scale.x - 1) + Math.abs(m.scale.y - 1) + Math.abs(m.scale.z - 1) > 1e-6) return;
    const mm = m.material as THREE.MeshStandardMaterial;
    if (mm.map || mm.transparent) return;
    const big = w >= 8 && h >= 4 && d >= 4;
    m.geometry = roundedBox(w, h, d, big ? 1 : 0.5);
  });
  // Solo los materiales propios del lab: los compartidos de materials(q) los usan también otros labs.
  realizeMaterials(extra, q);
}

/**
 * Cabezales de una fotopuerta: en cada poste, a la altura del haz, un bloque con lente oscura mirando al otro
 * poste (emisor con anillo rojo, receptor con anillo verde) y un prensacable arriba.
 */
let labelM: THREE.MeshStandardMaterial | null = null;
function labelMat() {
  return (labelM ??= new THREE.MeshStandardMaterial({ color: 0x1f5fae, roughness: 0.45 }));
}

const ringMats = new Map<number, THREE.MeshStandardMaterial>();
function ringMat(color: number) {
  let m = ringMats.get(color);
  if (!m) ringMats.set(color, (m = new THREE.MeshStandardMaterial({ color, roughness: 0.4 })));
  return m;
}

export function photogateHeads(frame: THREE.Object3D, postA: THREE.Mesh, postB: THREE.Mesh, beamY: number, q: QualityLevel, top?: THREE.Mesh) {
  if (q === 'LOW') return;
  const R3 = realMaterials(q);
  const pa = postA.position.clone();
  const pb = postB.position.clone();
  const axis = new THREE.Vector3(pb.x - pa.x, 0, pb.z - pa.z);
  if (axis.lengthSq() < 1e-6) return;
  axis.normalize();
  const gp = postA.geometry as THREE.BoxGeometry;
  const t = gp.parameters ? Math.max(gp.parameters.width, gp.parameters.depth) : 1.4;
  // Carcasa moldeada: postes anchos en la dirección de paso y puente redondeado, como una fotopuerta real.
  const alongX = Math.abs(axis.z) > Math.abs(axis.x);
  const wide = Math.max(2.6, t * 1.9);
  const body = R3.plasticCharcoal;
  if (gp.parameters) {
    const h = gp.parameters.height;
    for (const p of [postA, postB]) {
      p.geometry = alongX ? roundedBox(wide, h, t, t * 0.35, 3) : roundedBox(t, h, wide, t * 0.35, 3);
      p.material = body;
    }
  }
  const tg = top?.geometry as THREE.BoxGeometry | undefined;
  if (top && tg?.type === 'BoxGeometry' && tg.parameters) {
    const { width: tw, height: th, depth: td } = tg.parameters;
    top.geometry = alongX ? roundedBox(wide, th * 1.3, td, th * 0.45, 3) : roundedBox(tw, th * 1.3, wide, th * 0.45, 3);
    top.material = body;
    // Etiqueta azul en el frente del puente.
    const lab = new THREE.Mesh(roundedBox(alongX ? 0.08 : tw * 0.6, th * 0.7, alongX ? td * 0.6 : 0.08, 0.03, 1), labelMat());
    if (alongX) lab.position.x = wide / 2 + 0.03;
    else lab.position.z = wide / 2 + 0.03;
    top.add(lab);
  }
  const s = t * 1.35;
  const lensGeo = new THREE.CylinderGeometry(s * 0.28, s * 0.28, 0.12, 20);
  const ringGeo = new THREE.TorusGeometry(s * 0.32, 0.07, 6, 24);
  const glandGeo = new THREE.CylinderGeometry(0.28, 0.34, 0.6, 12);
  for (const [p, dir, ringColor] of [[pa, axis, 0xd0302a], [pb, axis.clone().negate(), 0x2e9d57]] as const) {
    const head = new THREE.Mesh(roundedBox(s, s, s, s * 0.2, 2), R3.plasticCharcoal);
    head.position.set(p.x + dir.x * (s / 2 - t / 4), beamY, p.z + dir.z * (s / 2 - t / 4));
    head.castShadow = true;
    const lens = new THREE.Mesh(lensGeo, R3.lensGlass);
    const ring = new THREE.Mesh(ringGeo, ringMat(ringColor));
    const face = new THREE.Vector3(dir.x * (s / 2 + 0.04), 0, dir.z * (s / 2 + 0.04));
    lens.position.copy(face);
    lens.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone());
    ring.position.copy(face);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone());
    const gland = new THREE.Mesh(glandGeo, R3.rubber);
    gland.position.y = s / 2 + 0.3;
    head.add(lens, ring, gland);
    frame.add(head);
  }
}

/** Tapa de acero en el centro de una rueda cilíndrica (eje a lo largo de y local de la rueda). */
export function wheelHub(wheel: THREE.Mesh, q: QualityLevel) {
  if (q === 'LOW') return;
  const g = wheel.geometry as THREE.CylinderGeometry;
  const p = g.parameters;
  if (!p) return;
  const R3 = realMaterials(q);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(p.radiusTop * 0.42, p.radiusTop * 0.42, p.height + 0.12, 16), R3.brushedSteel);
  const tyre = new THREE.Mesh(new THREE.TorusGeometry(p.radiusTop * 0.86, p.radiusTop * 0.14, 8, 24), R3.rubber);
  tyre.rotation.x = Math.PI / 2;
  wheel.add(hub, tyre);
}

/** Carril: perfil de aluminio extruido con tapas negras en los extremos. */
export function profileTrack(m: THREE.Mesh, q: QualityLevel) {
  const g = m.geometry as THREE.BoxGeometry;
  if (g.type !== 'BoxGeometry' || !g.parameters) return m;
  const { width: len, height: h, depth: w } = g.parameters;
  toTrackProfile(m);
  if (q === 'LOW') return m;
  const R3 = realMaterials(q);
  for (const s of [-1, 1]) {
    const cap = new THREE.Mesh(roundedBox(0.6, h + 0.12, w + 0.12, Math.min(0.25, h * 0.2), 2), R3.plasticBlack);
    cap.position.set(s * (len / 2 + 0.28), 0, 0);
    cap.castShadow = true;
    m.add(cap);
  }
  return m;
}

/**
 * Plato giratorio mecanizado (cilindro centrado de radio r y alto h): anillos torneados en la cara superior,
 * brida central con seis tornillos y canto biselado de acero.
 */
export function turntableDecor(table: THREE.Mesh, r: number, h: number, q: QualityLevel) {
  if (q === 'LOW') return;
  const R3 = realMaterials(q);
  const top = h / 2;
  for (const rr of [r * 0.35, r * 0.6, r * 0.85]) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(rr, 0.08, 4, 96), R3.brushedSteel);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = top + 0.01;
    table.add(ring);
  }
  const edge = new THREE.Mesh(new THREE.TorusGeometry(r - 0.15, 0.22, 8, 96), R3.brushedSteel);
  edge.rotation.x = Math.PI / 2;
  edge.position.y = top - 0.1;
  table.add(edge);
  const flangeR = Math.min(5, r * 0.18);
  const flange = new THREE.Mesh(new THREE.CylinderGeometry(flangeR, flangeR * 1.08, 0.5, 32), R3.brushedSteel);
  flange.position.y = top + 0.25;
  table.add(flange);
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    screwAt(table, q, Math.cos(a) * flangeR * 0.72, top + 0.5, Math.sin(a) * flangeR * 0.72, 0.28);
  }
}

/**
 * Detalles de un carro dinámico sobre su carcasa (base en y = 0 de `shell`): bandeja superior, paragolpes,
 * émbolo con punta de goma adelante (+x) o imán atrás, franjas laterales y tornillos.
 */
export function dressCart(shell: THREE.Object3D, len: number, h: number, w: number, q: QualityLevel, opts: { plunger?: boolean; magnet?: boolean } = {}) {
  const R3 = realMaterials(q);
  const tray = new THREE.Mesh(roundedBox(len * 0.62, 0.14, w * 0.66, 0.06, 2), R3.plasticCharcoal);
  tray.position.set(-len * 0.04, h + 0.02, 0);
  tray.receiveShadow = true;
  shell.add(tray);
  for (const sx of [-1, 1]) {
    const bump = new THREE.Mesh(roundedBox(0.7, h * 0.72, w * 0.8, 0.25, 2), R3.plasticBlack);
    bump.position.set(sx * (len / 2 + 0.15), h * 0.5, 0);
    bump.castShadow = true;
    shell.add(bump);
  }
  if (opts.plunger !== false) {
    const plunger = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 1.4, 16), R3.brushedSteel);
    plunger.rotation.z = Math.PI / 2;
    plunger.position.set(len / 2 + 0.9, h * 0.5, 0);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 10), R3.rubber);
    tip.position.set(len / 2 + 1.65, h * 0.5, 0);
    shell.add(plunger, tip);
  }
  if (opts.magnet !== false) {
    const magnet = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(0.9, h * 0.25), Math.min(0.9, h * 0.25), 0.2, 20), R3.anodBlack);
    magnet.rotation.z = Math.PI / 2;
    magnet.position.set(-len / 2 - 0.55, h * 0.5, 0);
    shell.add(magnet);
  }
  for (const sz of [-1, 1]) {
    const stripe = new THREE.Mesh(roundedBox(len * 0.55, Math.min(0.45, h * 0.13), 0.06, 0.02, 1), R3.paintLight);
    stripe.position.set(0, h * 0.62, sz * (w / 2 + 0.02));
    shell.add(stripe);
    for (const sx of [-1, 1]) screwAt(shell, q, sx * (len / 2 - len * 0.1), h * 0.3, sz * (w / 2 + 0.02), 0.22, sz * Math.PI / 2);
  }
}

/**
 * Base fundida de una mesa giratoria (w × d, alto h, apoyada en y = 0): placa de esquinas redondeadas con canto
 * biselado y pintura grafito, filete de acero en el borde, cojinete central torneado de alto `hubH`, tornillos de
 * nivel moleteados con contratuerca en las esquinas (`feetInset` desde el borde, sin las de `skip`) y placa de
 * identificación al frente (+z). Devuelve el grupo; quien llama oculta su placa vieja.
 */
export function turntableBase(w: number, d: number, h: number, q: QualityLevel, opts: { hubH?: number; feetInset?: number; skip?: Array<[number, number]> } = {}): THREE.Group {
  const R3 = realMaterials(q);
  const g = new THREE.Group();
  const bev = Math.min(0.45, h * 0.3);
  const cr = Math.min(w, d) * 0.07;
  const shape = new THREE.Shape();
  const hw = w / 2 - bev;
  const hd = d / 2 - bev;
  shape.moveTo(-hw + cr, -hd);
  shape.lineTo(hw - cr, -hd);
  shape.quadraticCurveTo(hw, -hd, hw, -hd + cr);
  shape.lineTo(hw, hd - cr);
  shape.quadraticCurveTo(hw, hd, hw - cr, hd);
  shape.lineTo(-hw + cr, hd);
  shape.quadraticCurveTo(-hw, hd, -hw, hd - cr);
  shape.lineTo(-hw, -hd + cr);
  shape.quadraticCurveTo(-hw, -hd, -hw + cr, -hd);
  const plateGeo = new THREE.ExtrudeGeometry(shape, { depth: h - 2 * bev, bevelEnabled: true, bevelThickness: bev, bevelSize: bev, bevelSegments: q === 'LOW' ? 1 : 3, curveSegments: q === 'LOW' ? 4 : 10 });
  plateGeo.rotateX(-Math.PI / 2);
  plateGeo.translate(0, bev, 0);
  const plate = new THREE.Mesh(plateGeo, R3.paintDark);
  plate.castShadow = true;
  plate.receiveShadow = true;
  g.add(plate);
  if (q === 'LOW') return g;
  // Filete de acero a 1,5 cm del borde, como el mecanizado de la cara superior.
  const inset = 1.5;
  const outline = new THREE.Shape();
  const ow = w / 2 - inset;
  const od = d / 2 - inset;
  const ocr = Math.max(0.5, cr - inset);
  outline.moveTo(-ow + ocr, -od);
  outline.lineTo(ow - ocr, -od);
  outline.quadraticCurveTo(ow, -od, ow, -od + ocr);
  outline.lineTo(ow, od - ocr);
  outline.quadraticCurveTo(ow, od, ow - ocr, od);
  outline.lineTo(-ow + ocr, od);
  outline.quadraticCurveTo(-ow, od, -ow, od - ocr);
  outline.lineTo(-ow, -od + ocr);
  outline.quadraticCurveTo(-ow, -od, -ow + ocr, -od);
  const pts = outline.getSpacedPoints(160).map((p) => new THREE.Vector3(p.x, h + 0.03, -p.y));
  const fillet = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 320, 0.12, 4, true), R3.brushedSteel);
  g.add(fillet);
  // Cojinete central torneado.
  const hubH = opts.hubH ?? 2;
  const lathe = new THREE.LatheGeometry(
    [
      [0.01, 0],
      [6, 0],
      [6, 0.35],
      [5.4, 0.55],
      [3.6, 0.75],
      [3.2, hubH * 0.85],
      [2.6, hubH],
      [1.1, hubH],
    ].map(([r, y]) => new THREE.Vector2(r, y)),
    48,
  );
  const hub = new THREE.Mesh(lathe, R3.brushedSteel);
  hub.position.y = h;
  hub.castShadow = true;
  g.add(hub);
  for (let i = 0; i < 4; i++) {
    const a = Math.PI / 4 + (i * Math.PI) / 2;
    screwAt(g, q, Math.cos(a) * 4.6, h + 0.45, Math.sin(a) * 4.6, 0.32);
  }
  // Tornillos de nivel: perilla moleteada de latón, contratuerca y espárrago que asoma bajo el canto.
  const fi = opts.feetInset ?? 5;
  const knob = knurledKnob(24);
  for (const [sx, sz] of [[1, 1], [1, -1], [-1, 1], [-1, -1]] as Array<[number, number]>) {
    if (opts.skip?.some(([a, b]) => a === sx && b === sz)) continue;
    const x = sx * (w / 2 - fi);
    const z = sz * (d / 2 - fi);
    const nut = new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.25, 0.45, 6), R3.brushedSteel);
    nut.position.set(x, h + 0.22, z);
    const k = new THREE.Mesh(knob, R3.brass);
    k.scale.set(1.5, 1.1, 1.5);
    k.position.set(x, h + 0.45 + 0.55, z);
    const stud = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 12), R3.brushedSteel);
    stud.position.set(x, h + 1.8, z);
    for (const m of [nut, k, stud]) {
      m.castShadow = true;
      g.add(m);
    }
  }
  // Placa de identificación al frente.
  const tag = new THREE.Mesh(roundedBox(9, 0.08, 2.4, 0.3, 2), R3.brushedSteel);
  tag.position.set(0, h + 0.04, d / 2 - 3.2);
  g.add(tag);
  const tagInk = new THREE.Mesh(roundedBox(7.4, 0.04, 1.2, 0.2, 1), labelMat());
  tagInk.position.set(0, h + 0.1, d / 2 - 3.2);
  g.add(tagInk);
  for (const sx of [-1, 1]) screwAt(g, q, sx * 3.9, h + 0.08, d / 2 - 3.2, 0.2);
  return g;
}
