/**
 * Kit de realismo para los equipos de laboratorio: piezas con bordes redondeados, materiales con textura procedural
 * (metal cepillado, aluminio anodizado, pintura en polvo, plástico mate, goma) y detalles pequeños (tornillos,
 * perillas moleteadas, rejillas). Todo se genera en el navegador, sin descargar texturas.
 *
 * Se usa por ahora en F30 (prueba piloto). Está pensado para que otros labs lo reutilicen: las cajas del dominio
 * siguen siendo la referencia (lo que se ve es lo que choca), solo cambia cómo se dibujan.
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { QualityLevel } from '../quality';

// ───────────────────────────── Texturas procedurales ─────────────────────────────

/** Ruido determinista (no cambia entre sesiones ni entre capturas). */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function canvas(size: number, draw: (g: CanvasRenderingContext2D, n: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}

/** Vetas finas en una dirección: metal cepillado (rugosidad y relieve). */
function brushedTex(size: number, seed: number): THREE.CanvasTexture {
  return canvas(size, (g, n) => {
    const r = rng(seed);
    g.fillStyle = '#808080';
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < n * 3; i++) {
      const y = r() * n;
      const v = 100 + Math.floor(r() * 70);
      g.strokeStyle = `rgba(${v},${v},${v},${0.25 + r() * 0.35})`;
      g.lineWidth = 0.5 + r();
      g.beginPath();
      const x = r() * n;
      g.moveTo(x - n, y);
      g.lineTo(x + n, y + (r() - 0.5) * 1.5);
      g.stroke();
    }
  });
}

/** Grano fino uniforme: pintura en polvo, plástico texturizado, goma. */
function grainTex(size: number, seed: number, contrast: number): THREE.CanvasTexture {
  return canvas(size, (g, n) => {
    const r = rng(seed);
    const img = g.createImageData(n, n);
    for (let i = 0; i < n * n; i++) {
      const v = 128 + (r() + r() + r() - 1.5) * contrast;
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}

/** Desgaste suave: manchas grandes y tenues en la rugosidad, para que la luz no se refleje perfectamente pareja. */
function smudgeTex(size: number, seed: number): THREE.CanvasTexture {
  return canvas(size, (g, n) => {
    const r = rng(seed);
    g.fillStyle = '#9a9a9a';
    g.fillRect(0, 0, n, n);
    for (let i = 0; i < 40; i++) {
      const x = r() * n;
      const y = r() * n;
      const rad = n * (0.05 + r() * 0.15);
      const v = r() < 0.5 ? 70 : 200;
      const grd = g.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, `rgba(${v},${v},${v},0.25)`);
      grd.addColorStop(1, `rgba(${v},${v},${v},0)`);
      g.fillStyle = grd;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  });
}

// ───────────────────────────── Materiales ─────────────────────────────

export interface RealMaterials {
  /** Aluminio cepillado natural (carril, platinas). */
  brushedAlu: THREE.MeshPhysicalMaterial;
  /** Acero inoxidable cepillado (postes, vástagos). */
  brushedSteel: THREE.MeshPhysicalMaterial;
  /** Aluminio anodizado negro mate (carros, soportes ópticos). */
  anodBlack: THREE.MeshPhysicalMaterial;
  /** Pintura en polvo gris claro (carcasas de instrumentos). */
  paintLight: THREE.MeshPhysicalMaterial;
  /** Pintura en polvo gris grafito. */
  paintDark: THREE.MeshPhysicalMaterial;
  /** Plástico negro texturizado (perillas, tapas). */
  plasticBlack: THREE.MeshPhysicalMaterial;
  /** Plástico gris carbón (frentes de instrumentos). */
  plasticCharcoal: THREE.MeshPhysicalMaterial;
  /** Goma negra (patas, cables). */
  rubber: THREE.MeshStandardMaterial;
  /** Latón torneado (tornillos de ajuste). */
  brass: THREE.MeshPhysicalMaterial;
  /** Tornillería pavonada. */
  screw: THREE.MeshStandardMaterial;
  /** Vidrio de lente / ventana de pantalla (oscuro y brillante). */
  lensGlass: THREE.MeshPhysicalMaterial;
  /** Maletín plástico (estuche). */
  caseShell: THREE.MeshPhysicalMaterial;
}

const realCache = new Map<QualityLevel, RealMaterials>();

/** Repite la textura según el tamaño real (cm) para que el grano no se estire con la pieza. */
function rep(t: THREE.Texture, cmPerTile: number): THREE.Texture {
  t.repeat.set(1 / cmPerTile, 1 / cmPerTile);
  return t;
}

export function realMaterials(q: QualityLevel): RealMaterials {
  const c = realCache.get(q);
  if (c) return c;
  const hi = q !== 'LOW';
  const S = q === 'HIGH' ? 512 : 256;
  const brushed = brushedTex(S, 11);
  const grain = grainTex(S, 23, 60);
  const fine = grainTex(S, 37, 34);
  const smudge = smudgeTex(256, 51);
  const T = (t: THREE.Texture, cm: number) => rep(t.clone(), cm);
  const set: RealMaterials = {
    brushedAlu: new THREE.MeshPhysicalMaterial({
      color: 0xc9ced3, metalness: 1, roughness: 0.38, roughnessMap: T(brushed, 6), bumpMap: hi ? T(brushed, 6) : null, bumpScale: 0.25,
      anisotropy: hi ? 0.7 : 0, envMapIntensity: 1.1,
    }),
    brushedSteel: new THREE.MeshPhysicalMaterial({
      color: 0xd8dde1, metalness: 1, roughness: 0.4, roughnessMap: T(brushed, 3), bumpMap: hi ? T(brushed, 3) : null, bumpScale: 0.15,
      anisotropy: hi ? 0.8 : 0,
    }),
    anodBlack: new THREE.MeshPhysicalMaterial({
      color: 0x24282d, metalness: 0.55, roughness: 0.55, roughnessMap: T(smudge, 14), bumpMap: hi ? T(fine, 2) : null, bumpScale: 0.08,
      clearcoat: hi ? 0.15 : 0, clearcoatRoughness: 0.5,
    }),
    paintLight: new THREE.MeshPhysicalMaterial({
      color: 0xd9dcd8, metalness: 0, roughness: 0.62, roughnessMap: T(smudge, 20), bumpMap: hi ? T(grain, 3) : null, bumpScale: 0.12,
      clearcoat: hi ? 0.2 : 0, clearcoatRoughness: 0.6,
    }),
    paintDark: new THREE.MeshPhysicalMaterial({
      color: 0x4a5057, metalness: 0.1, roughness: 0.6, roughnessMap: T(smudge, 20), bumpMap: hi ? T(grain, 3) : null, bumpScale: 0.12,
      clearcoat: hi ? 0.2 : 0, clearcoatRoughness: 0.5,
    }),
    plasticBlack: new THREE.MeshPhysicalMaterial({
      color: 0x1b1e22, roughness: 0.6, roughnessMap: T(smudge, 10), bumpMap: hi ? T(fine, 1.5) : null, bumpScale: 0.1,
      clearcoat: hi ? 0.3 : 0, clearcoatRoughness: 0.4,
    }),
    plasticCharcoal: new THREE.MeshPhysicalMaterial({
      color: 0x33383e, roughness: 0.55, roughnessMap: T(smudge, 12), bumpMap: hi ? T(fine, 2) : null, bumpScale: 0.1,
      clearcoat: hi ? 0.25 : 0, clearcoatRoughness: 0.45,
    }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x141618, roughness: 0.9, bumpMap: hi ? T(grain, 1) : null, bumpScale: 0.05 }),
    brass: new THREE.MeshPhysicalMaterial({ color: 0xb08d45, metalness: 1, roughness: 0.42, roughnessMap: T(brushed, 2), anisotropy: hi ? 0.6 : 0 }),
    screw: new THREE.MeshStandardMaterial({ color: 0x5c6167, metalness: 0.9, roughness: 0.35 }),
    lensGlass: new THREE.MeshPhysicalMaterial({ color: 0x0b1118, metalness: 0, roughness: 0.05, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1.8 }),
    caseShell: new THREE.MeshPhysicalMaterial({
      color: 0x2a3440, roughness: 0.5, roughnessMap: T(smudge, 25), bumpMap: hi ? T(grain, 2) : null, bumpScale: 0.2,
      clearcoat: hi ? 0.35 : 0, clearcoatRoughness: 0.35,
    }),
  };
  realCache.set(q, set);
  return set;
}

// ───────────────────────────── Geometrías ─────────────────────────────

const boxCache = new Map<string, THREE.BufferGeometry>();

/**
 * Caja de tamaño real (cm) con bordes redondeados. El radio sale del lado más corto (máx. `maxR`), así una placa
 * delgada no queda como una almohada. Las UV quedan en cm (proyección por cara) para que la textura no se estire.
 */
export function roundedBox(w: number, h: number, d: number, maxR = 0.5, segs = 3): THREE.BufferGeometry {
  const k = (v: number) => Math.round(v * 20) / 20;
  const key = `${k(w)}|${k(h)}|${k(d)}|${maxR}|${segs}`;
  let g = boxCache.get(key);
  if (!g) {
    const r = Math.max(0.02, Math.min(maxR, Math.min(w, h, d) * 0.22));
    g = new RoundedBoxGeometry(Math.max(0.01, w), Math.max(0.01, h), Math.max(0.01, d), segs, r);
    cmUV(g);
    boxCache.set(key, g);
  }
  return g;
}

/** UV planas en cm según la normal dominante de cada vértice (triplanar sencillo). */
function cmUV(g: THREE.BufferGeometry) {
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  const n = g.getAttribute('normal') as THREE.BufferAttribute;
  const uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) {
    const ax = Math.abs(n.getX(i));
    const ay = Math.abs(n.getY(i));
    const az = Math.abs(n.getZ(i));
    let u: number;
    let v: number;
    if (ax >= ay && ax >= az) {
      u = p.getZ(i);
      v = p.getY(i);
    } else if (ay >= az) {
      u = p.getX(i);
      v = p.getZ(i);
    } else {
      u = p.getX(i);
      v = p.getY(i);
    }
    uv[i * 2] = u;
    uv[i * 2 + 1] = v;
  }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Cilindro unidad con canto biselado (perillas, tambores, torreta): radio 1, alto 1, eje y. */
export function bevelCylinder(seg: number, bevel = 0.08): THREE.BufferGeometry {
  const pts = [
    new THREE.Vector2(0, -0.5),
    new THREE.Vector2(1 - bevel, -0.5),
    new THREE.Vector2(1, -0.5 + bevel),
    new THREE.Vector2(1, 0.5 - bevel),
    new THREE.Vector2(1 - bevel, 0.5),
    new THREE.Vector2(0, 0.5),
  ];
  const g = new THREE.LatheGeometry(pts, seg);
  g.computeVertexNormals();
  return g;
}

/** Perilla moleteada: radio 1, alto 1, eje y, con estrías verticales y canto biselado. */
export function knurledKnob(ribs = 28): THREE.BufferGeometry {
  const seg = ribs * 4;
  const g = new THREE.CylinderGeometry(1, 1, 1, seg, 1, false);
  const p = g.getAttribute('position') as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i);
    const z = p.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.99) continue;
    const a = Math.atan2(z, x);
    const k = 0.965 + 0.035 * (Math.cos(a * ribs) > 0 ? 1 : 0);
    p.setXYZ(i, x * k, p.getY(i), z * k);
  }
  g.computeVertexNormals();
  return g;
}

/** Tornillo Allen de cabeza cilíndrica (radio `r` cm), con la cabeza hacia +y y su hexágono marcado. */
export function capScrew(r: number, mat: THREE.Material, hole: THREE.Material): THREE.Group {
  const grp = new THREE.Group();
  const head = new THREE.Mesh(sharedHead, mat);
  head.scale.set(r, r * 0.9, r);
  head.position.y = r * 0.45;
  const hex = new THREE.Mesh(sharedHex, hole);
  hex.scale.set(r * 0.5, 1, r * 0.5);
  hex.position.y = r * 0.9 + 0.005;
  grp.add(head, hex);
  return grp;
}
const sharedHead = bevelCylinder(16, 0.18);
const sharedHex = new THREE.CircleGeometry(1, 6).rotateX(-Math.PI / 2);

/** Rejilla de ventilación: ranuras oscuras en una placa, para pegar sobre una cara (plano XY, normal +z). */
export function ventSlots(w: number, h: number, n: number, mat: THREE.Material): THREE.Group {
  const grp = new THREE.Group();
  const sw = (w / n) * 0.45;
  for (let i = 0; i < n; i++) {
    const s = new THREE.Mesh(roundedBox(sw, h, 0.1, sw / 2, 2), mat);
    s.position.x = -w / 2 + (i + 0.5) * (w / n);
    grp.add(s);
  }
  return grp;
}

/** Engranaje recto: radio 1, alto 1, eje y, con `teeth` dientes trapezoidales (profundidad relativa `depth`). */
export function spurGear(teeth = 24, depth = 0.14): THREE.BufferGeometry {
  const pts: THREE.Vector2[] = [];
  const n = teeth * 4;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const phase = i % 4;
    const r = phase === 0 || phase === 1 ? 1 : 1 - depth;
    pts.push(new THREE.Vector2(Math.cos(a) * r, Math.sin(a) * r));
  }
  const shape = new THREE.Shape(pts);
  const hole = new THREE.Path();
  hole.absarc(0, 0, 0.18, 0, Math.PI * 2, true);
  shape.holes.push(hole);
  const g = new THREE.ExtrudeGeometry(shape, { depth: 1, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.02, bevelSegments: 1, curveSegments: 4 });
  g.translate(0, 0, -0.5);
  g.rotateX(-Math.PI / 2);
  g.computeVertexNormals();
  return g;
}

const postCache = new Map<string, THREE.LatheGeometry>();
/**
 * Borne de conexión (binding post) dentro del cilindro unidad (radio 1, alto 1, centrado):
 * tuerca ancha abajo, vástago fino y capuchón moleteado con la punta redondeada.
 */
export function bindingPost(segs = 24): THREE.LatheGeometry {
  const key = String(segs);
  const hit = postCache.get(key);
  if (hit) return hit;
  const P: Array<[number, number]> = [
    [0, 0], [1, 0], [1, 0.16], [0.82, 0.2], [0.48, 0.22], [0.48, 0.52], [0.9, 0.56], [0.95, 0.6],
    [0.95, 0.86], [0.88, 0.92], [0.6, 0.97], [0.3, 1], [0, 1],
  ];
  const g = new THREE.LatheGeometry(P.map(([r, y]) => new THREE.Vector2(r, y - 0.5)), segs);
  postCache.set(key, g);
  return g;
}

/**
 * Perfil de aluminio extruido de un carril dinámico: canales para las ruedas arriba, ranura en T a los lados y
 * cantos achaflanados. Ocupa la misma caja que BoxGeometry(len, h, w), con el largo en x y centrado.
 */
export function trackProfile(len: number, h: number, w: number, curve = 2): THREE.ExtrudeGeometry {
  const a = w / 2;
  const t = h / 2;
  const c = Math.min(0.3, h * 0.15, w * 0.1);
  const sd = Math.min(0.5, w * 0.06);
  const s = h * 0.16;
  const g = w * 0.28;
  const cw = Math.min(1.2, w * 0.12);
  const cd = Math.min(0.35, h * 0.15);
  const P: Array<[number, number]> = [
    [-a + c, -t], [a - c, -t], [a, -t + c], [a, -s], [a - sd, -s], [a - sd, s], [a, s], [a, t - c], [a - c, t],
    [g + cw / 2, t], [g + cw / 2, t - cd], [g - cw / 2, t - cd], [g - cw / 2, t],
    [-g + cw / 2, t], [-g + cw / 2, t - cd], [-g - cw / 2, t - cd], [-g - cw / 2, t],
    [-a + c, t], [-a, t - c], [-a, s], [-a + sd, s], [-a + sd, -s], [-a, -s], [-a, -t + c],
  ];
  const shape = new THREE.Shape(P.map(([x, y]) => new THREE.Vector2(x, y)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: len, bevelEnabled: false, curveSegments: curve });
  geo.rotateY(Math.PI / 2);
  geo.translate(-len / 2, 0, 0);
  geo.computeVertexNormals();
  return geo;
}

/** Cambia una caja de carril (BoxGeometry largo en x) por el perfil extruido de las mismas medidas. */
export function toTrackProfile(m: THREE.Mesh) {
  const g = m.geometry as THREE.BoxGeometry;
  if (g.type !== 'BoxGeometry' || !g.parameters) return m;
  const { width, height, depth } = g.parameters;
  m.geometry = trackProfile(width, height, depth);
  return m;
}

/**
 * Carcasa moldeada de un carro dinámico: perfil lateral con extremos redondeados y pasos de rueda, extruido
 * a lo ancho con canto biselado. Base en y = 0, centrada en x y z; `wheelX` son los centros de las ruedas.
 */
export function cartShell(len: number, h: number, w: number, wheelX: number[], archCy: number, archR: number): THREE.ExtrudeGeometry {
  const b = Math.min(0.35, h * 0.1);
  const L = len / 2 - b;
  const H = h - 2 * b;
  const r = Math.min(H * 0.45, 1.6);
  const s = new THREE.Shape();
  s.moveTo(-L + r * 0.4, 0);
  const da = Math.asin(Math.min(0.99, archCy / archR));
  for (const wx of [...wheelX].sort((p, q) => p - q)) {
    const half = Math.sqrt(Math.max(0, archR * archR - archCy * archCy));
    s.lineTo(wx - half, 0);
    s.absarc(wx, archCy, archR, Math.PI + da, -da, true);
  }
  s.lineTo(L - r * 0.4, 0);
  s.quadraticCurveTo(L, 0, L, r * 0.4);
  s.lineTo(L, H - r);
  s.quadraticCurveTo(L, H, L - r, H);
  s.lineTo(-L + r, H);
  s.quadraticCurveTo(-L, H, -L, H - r);
  s.lineTo(-L, r * 0.4);
  s.quadraticCurveTo(-L, 0, -L + r * 0.4, 0);
  const depth = w - 2 * b;
  const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: b, bevelSize: b, bevelSegments: 3, curveSegments: 14 });
  geo.translate(0, b, -depth / 2);
  return geo;
}
