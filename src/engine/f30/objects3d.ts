/**
 * Vistas 3D procedurales de F30: carril óptico, láser con su carro, obturador, llave, torreta y tornillos; haz
 * (color de la λ) hasta el portamuestras y abanico difractado hasta la tarjeta; portamuestras con la rendija simple y su
 * micrómetro o la diapositiva de tres pares; carro de la pantalla con traba, platina, cabezal del fotodiodo y tarjeta
 * blanca donde se dibuja el patrón calculado por el dominio; fotómetro con su pantalla (lectura y perfil del barrido)
 * y botones; estuche, interruptor de las luces y cinta métrica.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF30`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F30Object, F30World } from '../../simulation/f30-world/types';
import { GEOF30, solidsF30, type Box, type Solid } from '../../simulation/f30-world/geometry';
import { centerMmF30, featuresF30, lineIrradianceF30, meterDisplayF30, pairUnderBeamF30, rangeMmF30, scanningF30, stepMmF30 } from '../../simulation/f30-world/world';
import { detX, headY } from '../../simulation/f30-world/geometry';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, capScrew, knurledKnob, realMaterials, roundedBox, ventSlots } from '../renderers/realism';
import type { FrameCtxF } from './F30Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F30Object): void;
  dispose(): void;
}

const G = GEOF30;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF30(ctx.world);
    solidCache.set(ctx, s);
  }
  return s;
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);

/** Caja de la sala (cm) → posición y escala de una malla de tamaño unidad (escena: x, z, −y). */
function fitBox(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.scale.set(Math.max(1e-3, b[1] - b[0]), Math.max(1e-3, b[5] - b[4]), Math.max(1e-3, b[3] - b[2]));
}

/** Cilindro vertical de radio unidad y alto unidad dentro de la caja. */
function fitCyl(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(0, 0, 0);
  m.scale.set(Math.max(1e-3, (b[1] - b[0]) / 2), Math.max(1e-3, b[5] - b[4]), Math.max(1e-3, (b[3] - b[2]) / 2));
}

/** Cilindro con el eje a lo largo de x de la sala (émbolo, vástago). */
function fitCylX(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(0, 0, Math.PI / 2);
  m.scale.set(Math.max(1e-3, (b[5] - b[4]) / 2), Math.max(1e-3, b[1] - b[0]), Math.max(1e-3, (b[3] - b[2]) / 2));
}

/** Cilindro con el eje a lo largo de y de la sala (disco de la excéntrica). */
function fitCylY(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(Math.PI / 2, 0, 0);
  m.scale.set(Math.max(1e-3, (b[1] - b[0]) / 2), Math.max(1e-3, b[3] - b[2]), Math.max(1e-3, (b[5] - b[4]) / 2));
}

type Shape = 'box' | 'cyl' | 'cylX' | 'cylY';

/** Decoración de una pieza redondeada: recibe la malla (escala 1, centro en el de la caja) y su tamaño real en cm. */
type Decor = (m: THREE.Mesh, w: number, h: number, d: number) => void;

/**
 * Caja del dominio dibujada con bordes redondeados: la geometría se hace a medida (cacheada por tamaño) en lugar de
 * estirar un cubo unidad, así el radio del borde no se deforma. Si cambia el tamaño, se rehacen sus detalles.
 */
function fitRound(f: { mesh: THREE.Object3D; round?: number; decor?: Decor; dims?: string }, b: Box) {
  const m = f.mesh as THREE.Mesh;
  const w = Math.max(1e-3, b[1] - b[0]);
  const h = Math.max(1e-3, b[5] - b[4]);
  const d = Math.max(1e-3, b[3] - b[2]);
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.scale.set(1, 1, 1);
  const key = `${w.toFixed(2)}|${h.toFixed(2)}|${d.toFixed(2)}`;
  if (f.dims === key) return;
  f.dims = key;
  m.geometry = roundedBox(w, h, d, f.round ?? 0.5);
  for (const c of [...m.children]) m.remove(c);
  f.decor?.(m, w, h, d);
  m.traverse((c) => {
    (c as THREE.Mesh).castShadow = true;
    (c as THREE.Mesh).receiveShadow = true;
  });
}
const FIT: Record<Shape, (m: THREE.Object3D, b: Box) => void> = { box: fitBox, cyl: fitCyl, cylX: fitCylX, cylY: fitCylY };

function shadowed<O extends THREE.Object3D>(o: O): O {
  o.traverse((c) => {
    (c as THREE.Mesh).castShadow = true;
    (c as THREE.Mesh).receiveShadow = true;
  });
  return o;
}

function canvasTex(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): { tex: THREE.CanvasTexture; g: CanvasRenderingContext2D; redraw: () => void } {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d')!;
  draw(g);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return { tex, g, redraw: () => (tex.needsUpdate = true) };
}

/** Pieza estirada entre dos puntos de la escena (biela, cable). Geometría: cilindro de alto unidad. */
function stretch(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a);
  const len = Math.max(0.01, d.length());
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.position.copy(a).add(b).multiplyScalar(0.5);
}

const S3 = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);



const MODULE_ANGLE: Record<string, number> = { red: 0, green: Math.PI / 2, violet: Math.PI, white: (3 * Math.PI) / 2 };
const BEAM_COLOR: Record<string, number> = { red: 0xff2a1a, green: 0x35ff4a, violet: 0x9a4cff, white: 0xffffff };
const MODULE_LABEL: Record<string, string> = { red: '650 nm', green: '532 nm', violet: '405 nm?', white: 'BLANCA' };

export function createObjVisualF(o: F30Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
  const mats = materials(q);
  const seg = q === 'LOW' ? 14 : q === 'MEDIUM' ? 22 : 32;
  const group = new THREE.Group();
  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];
  const id = o.id;
  const own = <M extends THREE.Material | THREE.Texture | THREE.BufferGeometry>(m: M): M => {
    disposables.push(m);
    return m;
  };
  // Piloto de realismo: cilindros con canto biselado y materiales con textura (metal cepillado, anodizado, pintura).
  const R3 = realMaterials(q);
  const cylGeo = own(bevelCylinder(seg, 0.06));
  const knurl = own(knurledKnob(q === 'LOW' ? 18 : 40));
  const red = own(new THREE.MeshPhysicalMaterial({ color: 0xc62a1f, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
  const green = own(new THREE.MeshPhysicalMaterial({ color: 0x1f9a4e, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2, emissive: 0x0a3a1c, emissiveIntensity: 0.6 }));
  const brass = R3.brass;
  const alu = R3.brushedAlu;
  const anod = R3.anodBlack;
  const greyCase = R3.paintDark;
  const caseMat = R3.caseShell;
  const steel = R3.brushedSteel;
  const blackP = R3.plasticBlack;
  const paint = R3.paintLight;
  const holeMat = own(new THREE.MeshBasicMaterial({ color: 0x07090b }));
  const body = new THREE.Group();
  group.add(body);

  // Piezas que siguen una caja del dominio: [malla, objeto, parte, forma].
  const fitted: Array<{ mesh: THREE.Object3D; obj: string; part: string; shape: Shape; round?: number; decor?: Decor; dims?: string }> = [];
  const fit = (mesh: THREE.Object3D, part: string, shape: Shape = 'box', obj = id) => {
    fitted.push({ mesh, obj, part, shape });
    body.add(shadowed(mesh));
    return mesh;
  };
  const fitB = (part: string, mat: THREE.Material, obj = id) => fit(new THREE.Mesh(unitBox, mat), part, 'box', obj) as THREE.Mesh;
  /** Caja redondeada (radio máx. `r` cm) con detalles opcionales. */
  const fitR = (part: string, mat: THREE.Material, r = 0.5, decor?: Decor, obj = id) => {
    const m = fitB(part, mat, obj);
    const f = fitted[fitted.length - 1];
    f.round = r;
    f.decor = decor;
    return m;
  };
  const fitC = (part: string, mat: THREE.Material, shape: Shape = 'cyl', obj = id, geo: THREE.BufferGeometry = cylGeo) => fit(new THREE.Mesh(geo, mat), part, shape, obj) as THREE.Mesh;

  // ── Detalles reutilizables (coordenadas locales en cm, escena: x, y arriba, z hacia la cámara) ──
  /** Cuatro tornillos Allen sobre la cara superior, cerca de las esquinas. */
  const topScrews: Decor = (m, w, h, d) => {
    const ix = Math.min(1.6, w * 0.18);
    const iz = Math.min(1.6, d * 0.18);
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      const sc = capScrew(0.38, R3.screw, holeMat);
      sc.position.set(sx * (w / 2 - ix), h / 2, sz * (d / 2 - iz));
      m.add(sc);
    }
  };
  /** Perilla de traba moleteada en la cara frontal (hacia la cámara). */
  const frontKnob = (dx: number, r = 0.9, len = 1.2, mat: THREE.Material = blackP): Decor => (m, _w, _h, d) => {
    const k = new THREE.Mesh(knurl, mat);
    k.rotation.x = Math.PI / 2;
    k.scale.set(r, len, r);
    k.position.set(dx, 0, d / 2 + len / 2);
    const stem = new THREE.Mesh(cylGeo, steel);
    stem.rotation.x = Math.PI / 2;
    stem.scale.set(r * 0.35, 0.5, r * 0.35);
    stem.position.set(dx, 0, d / 2 + 0.1);
    m.add(k, stem);
  };
  const both = (...ds: Decor[]): Decor => (m, w, h, d) => ds.forEach((f) => f(m, w, h, d));

  // Colisionadores: uno por caja del dominio de este objeto (más los botones propios).
  const hitMat = mats.hit;
  const hits: THREE.Mesh[] = [];
  const extraHits: Array<{ mesh: THREE.Mesh; place: (ctx: FrameCtxF) => Box | null }> = [];
  const extraHit = (part: string, place: (ctx: FrameCtxF) => Box | null) => {
    const m = new THREE.Mesh(unitBox, hitMat);
    m.userData = { objId: id, part };
    group.add(m);
    extraHits.push({ mesh: m, place });
  };
  const hitFor = (i: number, part: string) => {
    while (hits.length <= i) {
      const m = new THREE.Mesh(unitBox, hitMat);
      m.userData = { objId: id, part };
      group.add(m);
      hits.push(m);
    }
    hits[i].userData.part = part;
    return hits[i];
  };
  /** Pantalla plana sobre la cara frontal (y = `y`) de una caja, entre x0..x1 y z0..z1. */
  const screen = (W: number, H: number, x0: number, x1: number, y: number, z0: number, z1: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const s = canvasTex(W, H, draw);
    own(s.tex);
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(x1 - x0, z1 - z0)), own(new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false })));
    m.position.copy(S3((x0 + x1) / 2, y - 0.05, (z0 + z1) / 2));
    body.add(m);
    return s;
  };
  /** Botón o perilla sobre el frente: cilindro con el eje a lo largo de y. */
  const button = (mat: THREE.Material, x: number, y: number, z: number, r: number, d = 0.8) => {
    const m = shadowed(new THREE.Mesh(cylGeo, mat));
    m.rotation.x = Math.PI / 2;
    m.scale.set(r, d, r);
    m.position.copy(S3(x, y - d / 2, z));
    body.add(m);
    return m;
  };

  let update: (ctx: FrameCtxF, ob: F30Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;


  switch (o.kind) {
    case 'rail': {
      // Perfil de aluminio cepillado con dos ranuras en T arriba y tapas negras en los extremos.
      fitR('beam', alu, 0.35, (m, w, h, d) => {
        for (const z of [-d * 0.22, d * 0.22]) {
          const slot = new THREE.Mesh(roundedBox(w - 1.2, 0.3, 0.7, 0.1, 1), holeMat);
          slot.position.set(0, h / 2 - 0.12, z);
          m.add(slot);
        }
        for (const sx of [-1, 1]) {
          const cap = new THREE.Mesh(roundedBox(0.6, h + 0.1, d + 0.1, 0.25, 2), blackP);
          cap.position.set(sx * (w / 2 + 0.25), 0, 0);
          m.add(cap);
        }
      });
      // Escala del carril impresa en su cara frontal: cero en el plano de las rendijas, cm hasta 300.
      const R = G.rail;
      const s = canvasTex(4096, 96, (g) => drawScale(g, 4096, 96, R.x1 - R.x0, G.slitX - R.x0, 0, 310, 10));
      own(s.tex);
      const strip = new THREE.Mesh(own(new THREE.PlaneGeometry(R.x1 - R.x0, R.h - 0.6)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.8 })));
      strip.position.copy(S3((R.x0 + R.x1) / 2, R.y0 - 0.03, R.h / 2));
      body.add(strip);
      ringR = 20;
      break;
    }
    case 'laser': {
      fitR('carriage', anod, 0.5, both(topScrews, frontKnob(0, 0.9, 1.3)));
      fitR('post', steel, 0.6);
      // Carcasa de chapa pintada (antes: plástico blanco translúcido), con rejilla de ventilación, placa de
      // advertencia láser y pies del módulo.
      fitR('body', paint, 0.9, (m, w, h, d) => {
        const vents = ventSlots(w * 0.45, h * 0.45, 7, holeMat);
        vents.rotation.y = Math.PI;
        vents.position.set(-w * 0.12, h * 0.05, -d / 2 - 0.03);
        m.add(vents);
        const top = ventSlots(w * 0.3, d * 0.5, 5, holeMat);
        top.rotation.x = -Math.PI / 2;
        top.position.set(w * 0.28, h / 2 + 0.03, 0);
        m.add(top);
        const warn = new THREE.Mesh(own(new THREE.PlaneGeometry(3.4, 1.7)), own(new THREE.MeshStandardMaterial({ map: own(laserWarning()), roughness: 0.5 })));
        warn.position.set(w / 2 - 2.6, h / 2 - 1.6, d / 2 + 0.02);
        m.add(warn);
        const seam = new THREE.Mesh(roundedBox(w + 0.04, 0.12, d + 0.04, 0.05, 1), R3.plasticCharcoal);
        seam.position.y = -h / 2 + 1.2;
        m.add(seam);
      });
      const shutter = fitR('shutter', blackP, 0.25);
      const key = fitR('key', red, 0.5);
      const turret = fitC('turret', anod, 'cylY');
      fitC('lateralScrew', brass, 'cylY', id, knurl);
      fitC('tiltScrew', brass, 'cyl', id, knurl);
      // Rótulo de la torreta (módulo elegido) en su cara frontal.
      const L = G.laser;
      // Ventana rectangular inscrita en el disco elíptico de la torreta (antes el rótulo sobresalía del círculo).
      const tcx = (L.turret.x0 + L.turret.x1) / 2;
      const tcz = (L.turret.z0 + L.turret.z1) / 2;
      const lw = (L.turret.x1 - L.turret.x0) * 0.62;
      const lh = (L.turret.z1 - L.turret.z0) * 0.38;
      const lab = screen(256, 128, tcx - lw / 2, tcx + lw / 2, L.turret.y0, tcz - lh / 2, tcz + lh / 2, () => undefined);
      // Haz: del obturador al plano de las rendijas y abanico hasta la pantalla.
      const beamMat = own(new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.85, toneMapped: false, depthWrite: false }));
      const fanMat = own(new THREE.MeshBasicMaterial({ color: 0xff2a1a, transparent: true, opacity: 0.16, toneMapped: false, depthWrite: false, side: THREE.DoubleSide }));
      const beam1 = new THREE.Mesh(cylGeo, beamMat);
      const beam2 = new THREE.Mesh(cylGeo, beamMat);
      group.add(beam1, beam2);
      const fanGeo = own(new THREE.BufferGeometry());
      fanGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(9), 3));
      const fan = new THREE.Mesh(fanGeo, fanMat);
      group.add(fan);
      let acc = 1;
      let lastMod = '';
      ringR = 14;
      update = (ctx) => {
        const w = ctx.world;
        const src = w.source;
        shutter.position.y += src.shutterOpen ? 4 : 0;
        key.material = src.on ? green : red;
        turret.rotation.y = MODULE_ANGLE[src.module] ?? 0;
        const col = BEAM_COLOR[src.module] ?? 0xff2a1a;
        beamMat.color.setHex(col);
        fanMat.color.setHex(col);
        const on = src.on && src.shutterOpen;
        const D = w.screen.dCm;
        const off = src.offsetMm / 10;
        const tilt = src.tiltMrad / 1000;
        const xs = G.slitX;
        const xd = detX(w);
        const yAt = (x: number) => G.axisY + off + tilt * (x - xs);
        beam1.visible = on;
        stretch(beam1, S3(L.shutter.x1, yAt(L.shutter.x1), G.axisZ), S3(xs - 0.6, yAt(xs), G.axisZ));
        beam1.scale.x = beam1.scale.z = 0.06;
        const masked = w.holder.module !== 'none';
        const passes = !masked || (w.holder.module === 'single' ? w.single.widthMm + w.single.zeroErrMm > 0 : pairUnderBeamF30(w) >= 0);
        beam2.visible = on && !masked;
        if (!masked) {
          stretch(beam2, S3(xs, yAt(xs), G.axisZ), S3(xd, yAt(xd), G.axisZ));
          beam2.scale.x = beam2.scale.z = 0.06;
        }
        fan.visible = on && masked && passes;
        if (fan.visible) {
          // Abanico difractado: hasta el segundo mínimo de la envolvente (ilustrativo, el patrón real está en la tarjeta).
          const a = Math.max(0.01, (w.holder.module === 'single' ? w.single.widthMm : (w.double.pairs[Math.max(0, pairUnderBeamF30(w))]?.a ?? 0.04))) / 1000;
          const half = Math.min(4, ((2 * 650e-9) / a) * D);
          const yc = G.axisY + tilt * D;
          const pos = fanGeo.getAttribute('position') as THREE.BufferAttribute;
          const p0 = S3(xs + 0.6, G.axisY, G.axisZ);
          const p1 = S3(xd - 0.1, yc - half, G.axisZ);
          const p2 = S3(xd - 0.1, yc + half, G.axisZ);
          pos.setXYZ(0, p0.x, p0.y, p0.z);
          pos.setXYZ(1, p1.x, p1.y, p1.z);
          pos.setXYZ(2, p2.x, p2.y, p2.z);
          pos.needsUpdate = true;
          fanGeo.computeBoundingSphere();
        }
        acc += ctx.dt;
        if (acc < 0.3 && lastMod === src.module) return;
        acc = 0;
        lastMod = src.module;
        lcd(lab.g, 256, 128, MODULE_LABEL[src.module] ?? '', '#101820', '#' + col.toString(16).padStart(6, '0'));
        lab.redraw();
      };
      break;
    }
    case 'holder': {
      fitR('carriage', anod, 0.5, both(topScrews, frontKnob(0, 0.9, 1.3)));
      fitR('post', steel, 0.6);
      fitR('frame', anod, 0.3, topScrews);
      fitR('sideL', anod, 0.3);
      fitR('sideR', anod, 0.3);
      ringR = 10;
      break;
    }
    case 'single': {
      const plate = fitR('plate', blackP, 0.3);
      const drum = fitC('drum', alu, 'cylY', id, knurl);
      // La rendija: una línea clara sobre la placa (ancho exagerado para verla).
      const slit = new THREE.Mesh(unitBox, own(new THREE.MeshBasicMaterial({ color: 0xdfe8f0 })));
      body.add(slit);
      // Escala del tambor en su cara frontal.
      const D = G.single.drum;
      const scr = screen(192, 96, D.x0 - 1, D.x1 + 1, D.y0, D.z0 - 2, D.z0 - 0.2, () => undefined);
      let acc = 1;
      ringR = 6;
      update = (ctx, ob, at) => {
        const w = ctx.world;
        const b = at('single01', 'plate');
        slit.visible = !!b && w.single.place === 'holder';
        if (b) {
          const half = Math.max(0.02, w.single.widthMm * 0.6);
          fitBox(slit, [b[0] - 0.02, b[1] + 0.02, G.axisY - half, G.axisY + half, b[4] + 1, b[5] - 1]);
        }
        plate.material = w.single.chipped ? red : blackP;
        drum.rotation.y = w.single.widthMm * 20 * Math.PI;
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        lcd(scr.g, 192, 96, `${w.single.widthMm.toFixed(3)} mm`, '#e8ecef', '#13212e');
        scr.redraw();
        void ob;
      };
      break;
    }
    case 'double': {
      const slide = fitR('slide', blackP, 0.3);
      // Tres pares (marcas claras) cada 10 mm a lo largo de la diapositiva.
      const marks: THREE.Mesh[] = [];
      const markMat = own(new THREE.MeshBasicMaterial({ color: 0xdfe8f0 }));
      for (let i = 0; i < 6; i++) {
        const m = new THREE.Mesh(unitBox, markMat);
        body.add(m);
        marks.push(m);
      }
      ringR = 6;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        slide.material = w.double.chipped ? red : blackP;
        const b = at('double01', 'slide');
        const inHolder = w.double.place === 'holder';
        marks.forEach((m, i) => {
          m.visible = !!b && inHolder;
          if (!b || !inHolder) return;
          const pair = Math.floor(i / 2);
          const q = w.double.pairs[pair];
          const yc = G.axisY + (pair * w.params.slide.pitchMm - w.double.posMm) / 10;
          const yy = yc + ((i % 2 ? 1 : -1) * q.d * 2) / 10;
          fitBox(m, [b[0] - 0.02, b[1] + 0.02, yy - 0.03, yy + 0.03, b[4] + 1.5, b[5] - 1.5]);
        });
      };
      break;
    }
    case 'screen': {
      fitR('carriage', anod, 0.5, topScrews);
      const lock = fitR('lock', red, 0.4);
      fitR('stage', alu, 0.4, topScrews);
      fitR('cardPost', anod, 0.4);
      const card = fitR('card', mats.paper, 0.08);
      // Cara de la tarjeta que mira al láser: escala en mm y el patrón calculado por el dominio.
      const tex = canvasTex(1024, 256, () => undefined);
      own(tex.tex);
      const face = new THREE.Mesh(own(new THREE.PlaneGeometry(1, 1)), own(new THREE.MeshBasicMaterial({ map: tex.tex, toneMapped: false })));
      face.rotation.y = -Math.PI / 2;
      group.add(face);
      let acc = 1;
      ringR = 14;
      update = (ctx) => {
        const w = ctx.world;
        lock.material = w.screen.locked ? green : red;
        const x = detX(w) + G.screen.cardDx - 0.03;
        const Sc = G.screen;
        face.position.copy(S3(x, (Sc.cardY0 + Sc.cardY1) / 2, (Sc.cardZ0 + Sc.cardZ1) / 2));
        face.scale.set(Sc.cardY1 - Sc.cardY0, Sc.cardZ1 - Sc.cardZ0, 1);
        void card;
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        drawCard(tex.g, w);
        tex.redraw();
      };
      break;
    }
    case 'detector': {
      const head = fitR('head', blackP, 0.3);
      fitR('mast', steel, 0.4);
      // Cara del fotodiodo (ranura de 0,1 mm, exagerada) hacia el láser.
      const slot = new THREE.Mesh(unitBox, own(new THREE.MeshBasicMaterial({ color: 0x5ad1ff })));
      body.add(slot);
      ringR = 4;
      update = (ctx) => {
        const w = ctx.world;
        const x = detX(w);
        const y = headY(w);
        fitBox(slot, [x - 0.05, x, y - 0.08, y + 0.08, G.screen.headZ0 + 1, G.screen.headZ1 - 1]);
        head.material = w.det.reversed ? red : w.det.connected ? blackP : greyCase;
      };
      break;
    }
    case 'meter': {
      const M = G.meter;
      // Carcasa pintada con bisel frontal oscuro alrededor de la pantalla y patas de goma.
      fitR('body', greyCase, 1.1, (m, w, h, d) => {
        // Bisel apenas detrás del plano de la pantalla (que está 0,05 cm por delante de la cara) y por encima de los rótulos.
        const bezel = new THREE.Mesh(roundedBox(w - 3, 9.8, 0.3, 0.4, 2), R3.plasticCharcoal);
        bezel.position.set(0, 10.7 - h / 2, d / 2 - 0.12);
        m.add(bezel);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
          const foot = new THREE.Mesh(cylGeo, R3.rubber);
          foot.scale.set(1.2, 0.5, 1.2);
          foot.position.set(sx * (w / 2 - 2.5), -h / 2 + 0.2, sz * (d / 2 - 2.5));
          m.add(foot);
        }
      });
      const scr = screen(512, 320, M.x0 + 2, M.x1 - 2, M.y0, 6, M.h - 1, () => undefined);
      const btn: Array<[string, number, number, string]> = [
        ['power', M.x0 + 3.5, 3, 'P'], ['gainDown', M.x0 + 9, 3, '−'], ['gainUp', M.x0 + 13.5, 3, '+'], ['zero', M.x0 + 18, 3, '0'],
        ['step', M.x0 + 22.5, 3, 'Δ'], ['range', M.x0 + 27, 3, '↔'], ['slow', M.x0 + 31.5, 3, 'L'], ['scan', M.x0 + 36.5, 3, '▶'],
      ];
      const pw = button(red, btn[0][1], M.y0, btn[0][2], 1.3);
      for (const [part, x, z] of btn.slice(1)) button(part === 'scan' ? green : blackP, x, M.y0, z, 1.3);
      for (const [part, x, z] of btn) extraHit(part, () => [x - 2, x + 2, M.y0 - 1.2, M.y0, z - 2, z + 2]);
      extraHit('display', () => [M.x0 + 2, M.x1 - 2, M.y0 - 0.4, M.y0, 6, M.h - 1]);
      // Rótulos impresos sobre cada botón, en la franja entre los botones y la pantalla.
      const LABELS: Record<string, string> = { power: 'ENC', gainDown: 'GAN −', gainUp: 'GAN +', zero: 'CERO', step: 'PASO', range: 'RANGO', slow: 'LENTO', scan: 'BARRER' };
      const lx0 = M.x0 + 1;
      const lx1 = M.x1 - 1;
      const LW = 2048;
      const LH = Math.round((LW * 1.3) / (lx1 - lx0));
      const lab = canvasTex(LW, LH, (g) => {
        g.fillStyle = '#3a4046';
        g.fillRect(0, 0, LW, LH);
        g.fillStyle = '#f2f4f5';
        g.font = `bold ${Math.round(LH * 0.62)}px sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        for (const [part, x] of btn) g.fillText(LABELS[part] ?? part, ((x - lx0) / (lx1 - lx0)) * LW, LH * 0.54);
      });
      own(lab.tex);
      const labPlate = new THREE.Mesh(own(new THREE.PlaneGeometry(lx1 - lx0, 1.3)), own(new THREE.MeshStandardMaterial({ map: lab.tex, roughness: 0.7 })));
      labPlate.position.copy(S3((lx0 + lx1) / 2, M.y0 - 0.04, 5.05));
      body.add(labPlate);
      // Toma del fotodiodo sobre la tapa, atrás: el cable corre por detrás del fotómetro y no tapa su pantalla.
      const plug = button(brass, M.x1 - 5, M.y1 - 4, M.h + 0.6, 1.2, 1.2);
      plug.rotation.x = 0;
      plug.position.copy(S3(M.x1 - 5, M.y1 - 4, M.h + 0.6));
      extraHit('plug', () => [M.x1 - 8, M.x1 - 2, M.y1 - 7, M.y1 - 1, M.h, M.h + 2.5]);
      const cableMat = own(new THREE.MeshStandardMaterial({ color: 0x15191d, roughness: 0.7 }));
      const cable = new THREE.Mesh(own(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(), new THREE.Vector3(1, 0, 0)]), 24, 0.25, 6)), cableMat);
      group.add(cable);
      let cableKey = '';
      let acc = 1;
      ringR = 20;
      update = (ctx) => {
        const w = ctx.world;
        pw.material = w.meter.on ? green : red;
        const key = `${w.det.connected}|${Math.round(detX(w))}|${Math.round(headY(w) * 2)}`;
        if (key !== cableKey) {
          cableKey = key;
          cable.visible = w.det.connected;
          if (w.det.connected) {
            const xd = detX(w);
            const pts = [S3(M.x1 - 5, M.y1 - 4, M.h + 1), S3(M.x1 - 5, M.y1 + 2, M.h + 4), S3(M.x0 - 4, M.y1 + 2, 2), S3((xd + M.x0) / 2, 50, 2), S3(xd + 3, headY(w) + 6, 6), S3(xd + 2, headY(w), G.screen.headZ0)];
            cable.geometry.dispose();
            cable.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.25, 6);
          }
        }
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        drawMeter(scr.g, w);
        scr.redraw();
      };
      break;
    }
    case 'case': {
      // Maletín: tapa con junta, dos cierres metálicos y asa.
      fitR('box', caseMat, 1.2, (m, w, h, d) => {
        const seam = new THREE.Mesh(roundedBox(w + 0.06, 0.18, d + 0.06, 0.08, 1), blackP);
        seam.position.y = h * 0.15;
        m.add(seam);
        for (const sx of [-1, 1]) {
          const latch = new THREE.Mesh(roundedBox(2.2, 2.2, 0.5, 0.2, 2), steel);
          latch.position.set(sx * w * 0.3, h * 0.15, d / 2 + 0.2);
          m.add(latch);
        }
        const handle = new THREE.Mesh(own(new THREE.TorusGeometry(3, 0.45, 10, 24, Math.PI)), blackP);
        handle.position.set(0, -h * 0.05, d / 2 + 0.5);
        handle.rotation.x = Math.PI / 2;
        handle.scale.set(1, 0.6, 1);
        m.add(handle);
      });
      ringR = 18;
      break;
    }
    case 'lights': {
      fitR('switch', paint, 0.6);
      const rocker = new THREE.Mesh(unitBox, own(new THREE.MeshStandardMaterial({ color: 0xf0d36e, roughness: 0.4 })));
      body.add(rocker);
      ringR = 8;
      update = (ctx) => {
        const L = G.lights;
        const on = ctx.world.lights.on;
        fitBox(rocker, [L.x0 + 3, L.x1 - 3, L.y0 - 0.8, L.y0, on ? 7 : 3, on ? 10 : 6]);
      };
      break;
    }
    case 'tape': {
      fitR('case', mats.plasticYellow, 1.2, (m, _w, _h, d) => {
        const hub = new THREE.Mesh(cylGeo, blackP);
        hub.rotation.x = Math.PI / 2;
        hub.scale.set(1.6, 0.3, 1.6);
        hub.position.set(0, 0, d / 2 + 0.1);
        m.add(hub);
      });
      // Cinta extendida sobre el carril, del plano de las rendijas al carro de la pantalla.
      const strip = new THREE.Mesh(unitBox, own(new THREE.MeshStandardMaterial({ color: 0xf2d33c, roughness: 0.6 })));
      group.add(strip);
      ringR = 8;
      update = (ctx) => {
        const xd = detX(ctx.world);
        fitBox(strip, [G.slitX, xd, G.rail.y0 - 0.9, G.rail.y0 - 0.1, G.rail.h - 0.05, G.rail.h + 0.05]);
      };
      break;
    }
  }

  // Anillo de selección sobre la mesada o sobre el apoyo del objeto.
  const ring = new THREE.Mesh(own(new THREE.RingGeometry(ringR * 0.9, ringR, 48)), own(new THREE.MeshBasicMaterial({ color: 0xffb000, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })));
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  group.add(ring);

  group.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh && m.geometry && m.geometry !== unitBox && m.geometry !== cylGeo) disposables.push(m.geometry);
  });

  return {
    group,
    update: (ctx, ob) => {
      const all = solidsOf(ctx);
      const at = (obj: string, part: string) => all.find((s) => s.obj === obj && s.part === part)?.b ?? null;
      // Lo que se lleva en la mano sigue la pose (el dominio lo guarda en su lugar lógico).
      const shift = ob.support === 'hand' ? (() => {
        const h = homeOf(id);
        return { x: ob.pose.x - h.x, y: ob.pose.y - h.y, z: ob.pose.z };
      })() : null;
      body.position.set(shift?.x ?? 0, shift?.z ?? 0, -(shift?.y ?? 0));
      for (const f of fitted) {
        const b = at(f.obj, f.part);
        f.mesh.visible = !!b;
        if (b) {
          if (f.round !== undefined) fitRound(f, b);
          else FIT[f.shape](f.mesh, b);
        }
      }
      let n = 0;
      for (const s of all) {
        if (s.obj !== id) continue;
        const b = shift ? ([s.b[0] + shift.x, s.b[1] + shift.x, s.b[2] + shift.y, s.b[3] + shift.y, s.b[4] + shift.z, s.b[5] + shift.z] as Box) : s.b;
        // La cuerda: los tramos se agrandan un poco para poder tomarla con el puntero.
        fitBox(hitFor(n++, s.obj === 'string01' ? 'wire' : s.part), s.obj === 'string01' ? [b[0], b[1], b[2] - 0.8, b[3] + 0.8, b[4] - 0.8, b[5] + 0.8] : b);
      }
      for (let i = n; i < hits.length; i++) {
        hits[i].position.set(FAR, FAR, FAR);
        hits[i].scale.setScalar(1e-3);
      }
      for (const e of extraHits) {
        const b = e.place(ctx);
        if (b) fitBox(e.mesh, b);
        else e.mesh.position.set(FAR, FAR, FAR);
      }
      ring.visible = ctx.selected === id;
      if (ring.visible) {
        const p = objRoom(ctx.world, id);
        ring.position.set(p.x, p.z + 0.06, -p.y);
      }
      update(ctx, ob, at);
    },
    dispose() {
      for (const d of new Set(disposables)) d.dispose();
    },
  };
}

// ─────────────────────────── Pantallas y escalas impresas ───────────────────────────

/** Placa amarilla de advertencia láser (triángulo y texto), pegada en la carcasa. */
function laserWarning(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const g = c.getContext('2d')!;
  g.fillStyle = '#f5c518';
  g.fillRect(0, 0, 256, 128);
  g.strokeStyle = '#111';
  g.lineWidth = 6;
  g.strokeRect(4, 4, 248, 120);
  g.fillStyle = '#111';
  g.beginPath();
  g.moveTo(20, 104);
  g.lineTo(64, 24);
  g.lineTo(108, 104);
  g.closePath();
  g.fill();
  g.fillStyle = '#f5c518';
  g.beginPath();
  g.arc(64, 78, 9, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#111';
  g.font = 'bold 26px sans-serif';
  g.fillText('LÁSER', 122, 56);
  g.font = 'bold 22px sans-serif';
  g.fillText('CLASE 2', 122, 92);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Pantalla de siete segmentos simple: fondo y un valor centrado. */
function lcd(g: CanvasRenderingContext2D, W: number, H: number, text: string, bg: string, fg: string) {
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = fg;
  g.font = `bold ${Math.round(H * 0.55)}px Consolas, ui-monospace, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, H / 2 + 2);
}

/** Escala impresa: `lenCm` de largo total, cero a `zeroCm` del borde izquierdo, marcas de cm de `from` a `to` y números cada `every` cm. */
function drawScale(g: CanvasRenderingContext2D, W: number, H: number, lenCm: number, zeroCm: number, from: number, to: number, every: number) {
  g.fillStyle = '#f6f1dc';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'bottom';
  g.font = `bold ${Math.round(H * 0.4)}px sans-serif`;
  const px = W / lenCm;
  for (let cm = from; cm <= to; cm++) {
    const x = (zeroCm + cm) * px;
    if (x < 0 || x > W) continue;
    const major = cm % every === 0;
    const half = cm % 5 === 0;
    g.lineWidth = major ? 3 : 1.5;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, major ? H * 0.5 : half ? H * 0.32 : H * 0.18);
    g.stroke();
    if (major) g.fillText(String(cm), x, H - 4);
  }
}

/** Color de la luz del módulo para el patrón de la tarjeta. */
const CARD_RGB: Record<string, [number, number, number]> = { red: [255, 40, 26], green: [60, 255, 80], violet: [160, 80, 255], white: [255, 250, 235] };

/**
 * Tarjeta de la pantalla vista desde el láser: escala en mm (±120) y el patrón que calcula el dominio, con una
 * corrección de brillo (raíz) para que se vean los órdenes laterales.
 */
function drawCard(g: CanvasRenderingContext2D, w: F30World) {
  const W = 1024;
  const H = 256;
  g.fillStyle = '#f4f4ef';
  g.fillRect(0, 0, W, H);
  const span = (G.screen.cardY1 - G.screen.cardY0) * 10;
  // La tarjeta se ve desde el láser: el +y de la sala queda a la izquierda.
  const toPx = (mm: number) => W / 2 - (mm / span) * W;
  const N = 400;
  const vals: number[] = [];
  let hi = 0;
  for (let i = 0; i < N; i++) {
    const mm = -span / 2 + ((i + 0.5) / N) * span;
    const v = lineIrradianceF30(w, mm / 1000);
    vals.push(v);
    hi = Math.max(hi, v);
  }
  if (hi > 0) {
    const [r, gg, b] = CARD_RGB[w.source.module] ?? CARD_RGB.red;
    for (let i = 0; i < N; i++) {
      const k = Math.sqrt(vals[i] / hi);
      if (k < 0.01) continue;
      const mm = -span / 2 + ((i + 0.5) / N) * span;
      const x = toPx(mm);
      g.fillStyle = `rgba(${r},${gg},${b},${Math.min(1, k).toFixed(3)})`;
      g.fillRect(x - W / N, H * 0.18, (2 * W) / N, H * 0.5);
    }
  }
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'top';
  g.font = 'bold 22px sans-serif';
  for (let mm = -110; mm <= 110; mm += 5) {
    const x = toPx(mm);
    const major = mm % 20 === 0;
    g.lineWidth = major ? 2 : 1;
    g.beginPath();
    g.moveTo(x, H * 0.74);
    g.lineTo(x, H * (major ? 0.86 : 0.8));
    g.stroke();
    if (major) g.fillText(String(mm), x, H * 0.87);
  }
  // Ventana de la platina: dónde está el fotodiodo.
  g.strokeStyle = '#1565c0';
  g.lineWidth = 3;
  const xd = toPx(w.det.yMm + w.det.bumpMm);
  g.beginPath();
  g.moveTo(xd, H * 0.12);
  g.lineTo(xd, H * 0.72);
  g.stroke();
}

/** Pantalla del fotómetro: lectura, ganancia, paso y alcance; el perfil del último barrido con los rasgos detectados. */
function drawMeter(g: CanvasRenderingContext2D, w: F30World) {
  const W = 512;
  const H = 320;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  if (!w.meter.on) return;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  const v = meterDisplayF30(w);
  const fs = w.params.meter.fsMv;
  g.font = 'bold 44px Consolas, ui-monospace, monospace';
  g.fillStyle = Math.abs(v) >= fs ? '#ff6a5a' : '#6ef08a';
  g.fillText(Math.abs(v) >= fs ? ' OL  mV' : `${v.toFixed(w.params.meter.resMv < 1 ? 1 : 0).padStart(6, ' ')} mV`, 10, 6);
  g.font = 'bold 20px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  const gain = w.params.meter.gains[w.meter.gainIdx];
  g.fillText(`G 1e${Math.round(Math.log10(gain))} V/A · paso ${stepMmF30(w)} mm · ±${rangeMmF30(w)} mm${w.meter.slow ? ' · lento' : ''}`, 10, 56);
  g.fillText(`${w.meter.zeroed ? (w.meter.zeroOk ? 'CERO' : 'CERO*') : 'sin cero'} · y ${w.det.yMm.toFixed(2)} mm${w.det.connected ? '' : ' · sin sonda'}`, 10, 80);
  const scan = scanningF30(w);
  if (scan) {
    g.fillStyle = '#ff4a3a';
    g.beginPath();
    g.arc(492, 20, 9, 0, Math.PI * 2);
    g.fill();
  }
  const run = scan ?? (w.runOrder.length ? w.runs[w.runOrder[w.runOrder.length - 1]] : null);
  const x0 = 10;
  const y0 = 108;
  const pw = W - 20;
  const ph = H - 118;
  g.strokeStyle = '#24402e';
  g.lineWidth = 1;
  g.strokeRect(x0, y0, pw, ph);
  g.beginPath();
  g.moveTo(x0 + pw / 2, y0);
  g.lineTo(x0 + pw / 2, y0 + ph);
  g.stroke();
  if (!run || run.v.length < 2) return;
  let hi = 1;
  for (const x of run.v) hi = Math.max(hi, Math.abs(x));
  const R = run.rangeMm;
  const px = (y: number) => x0 + ((y + R) / (2 * R)) * pw;
  const py = (val: number) => y0 + ph - 4 - (Math.max(0, val) / hi) * (ph - 10);
  g.strokeStyle = '#6ef08a';
  g.lineWidth = 2;
  g.beginPath();
  run.v.forEach((val, i) => (i ? g.lineTo(px(run.y[i]), py(val)) : g.moveTo(px(run.y[i]), py(val))));
  g.stroke();
  if (!scan) {
    for (const f of featuresF30(run)) {
      if (Math.abs(f.order) > 4) continue;
      g.fillStyle = f.kind === 'max' ? '#f0d36e' : '#6ec8f0';
      g.fillRect(px(f.y) - 1, y0 + 2, 2, ph - 4);
    }
  }
  g.fillStyle = '#9fb5a6';
  g.font = '16px Consolas, ui-monospace, monospace';
  g.fillText(`#${run.id}  ${run.v.length}/${run.total}`, x0 + 6, y0 + 4);
  void centerMmF30;
}

export { homeOf };
