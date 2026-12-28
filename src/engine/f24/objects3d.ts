/**
 * Vistas 3D procedurales de F24: placa base con rodamientos, manivela con su engranaje, eje del rotor con piñón,
 * torquímetro, cartucho de la espira (gira con θ), imanes con su yugo (colores de polaridad), anillos rozantes,
 * escobillas con su palanca, freno con disco, pinza y perilla, pasador de bloqueo, cárter transparente con tapa,
 * tacómetro óptico, bornera, pinza de corriente, caja de carga con selector, interruptor, lámpara y prensas, voltímetro,
 * analizador de cuatro canales y soporte de cartuchos de repuesto.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF24`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F24Object, F24World } from '../../simulation/f24-world/types';
import { GEOF24, crankTip, solidsF24, type Box, type Solid } from '../../simulation/f24-world/geometry';
import {
  channelF24, circuitClosedF24, loadOhmF24, recordingF24, tachoDisplayF24, torqueDisplayF24, voltmeterDisplayF24,
} from '../../simulation/f24-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { buttonRing, dressScreen, kitFit, realizeMaterials, setDecor, type Decor } from '../renderers/fitKit';
import { capScrew, roundedBox, spurGear } from '../renderers/realism';
import type { FrameCtxF } from './F24Lab3D';
import { homeOf, objRoom, restRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F24Object): void;
  dispose(): void;
}

const G = GEOF24;
const FAR = -5000;
const mid = (a: number, b: number) => (a + b) / 2;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF24(ctx.world);
    solidCache.set(ctx, s);
  }
  return s;
}

const unitBox = new THREE.BoxGeometry(1, 1, 1);

/** Caja de la sala (cm) → posición y escala de una malla de tamaño unidad (escena: x, z, −y). */
function fitBox(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(0, 0, 0);
  m.scale.set(Math.max(1e-3, b[1] - b[0]), Math.max(1e-3, b[5] - b[4]), Math.max(1e-3, b[3] - b[2]));
}

/** Cilindro vertical de radio unidad y alto unidad dentro de la caja. */
function fitCyl(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(0, 0, 0);
  m.scale.set(Math.max(1e-3, (b[1] - b[0]) / 2), Math.max(1e-3, b[5] - b[4]), Math.max(1e-3, (b[3] - b[2]) / 2));
}

/** Cilindro con el eje a lo largo de x de la sala (ejes, discos, cartuchos). */
function fitCylX(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(0, 0, Math.PI / 2);
  m.scale.set(Math.max(1e-3, (b[5] - b[4]) / 2), Math.max(1e-3, b[1] - b[0]), Math.max(1e-3, (b[3] - b[2]) / 2));
}

/** Cilindro con el eje a lo largo de y de la sala (pasador). */
function fitCylY(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(Math.PI / 2, 0, 0);
  m.scale.set(Math.max(1e-3, (b[1] - b[0]) / 2), Math.max(1e-3, b[3] - b[2]), Math.max(1e-3, (b[5] - b[4]) / 2));
}

type Shape = 'box' | 'cyl' | 'cylX' | 'cylY';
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

/** Pieza estirada entre dos puntos de la escena (brazo, cable). Geometría: cilindro de alto unidad. */
function stretch(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a);
  const len = Math.max(0.01, d.length());
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.position.copy(a).add(b).multiplyScalar(0.5);
}

const S3 = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

/** Cable como polilínea de tramos estirados. */
function cable(parent: THREE.Object3D, mat: THREE.Material, r: number, pts: Array<[number, number, number]>, geo: THREE.BufferGeometry): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < pts.length - 1; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    stretch(m, S3(...pts[i]), S3(...pts[i + 1]));
    m.scale.x = r;
    m.scale.z = r;
    g.add(m);
  }
  parent.add(g);
  return g;
}

export function createObjVisualF(o: F24Object, _w0: F24World, q: QualityLevel): ObjHandleF {
  const mats = materials(q);
  // Kit de realismo: metal cepillado, anodizado, plástico y pintura con textura en lugar de colores lisos.
  const R3 = realMaterials(q);
  const seg = q === 'LOW' ? 14 : q === 'MEDIUM' ? 22 : 32;
  const group = new THREE.Group();
  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];
  const id = o.id;
  const own = <M extends THREE.Material | THREE.Texture | THREE.BufferGeometry>(m: M): M => {
    disposables.push(m);
    return m;
  };
  const cylGeo = own(bevelCylinder(seg, 0.06));
  const red = own(new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.45 }));
  const blue = own(new THREE.MeshStandardMaterial({ color: 0x2c5fb8, roughness: 0.45 }));
  const green = own(new THREE.MeshStandardMaterial({ color: 0x2e9d57, roughness: 0.45 }));
  const brass = own(new THREE.MeshStandardMaterial({ color: 0xb8913a, metalness: 0.8, roughness: 0.3 }));
  const copper = own(new THREE.MeshStandardMaterial({ color: 0xc0743f, metalness: 0.75, roughness: 0.3 }));
  const alu = own(new THREE.MeshStandardMaterial({ color: 0xb9c2ca, metalness: 0.75, roughness: 0.35 }));
  const graphite = own(new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.8 }));
  const greyCase = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
  const acrylic = own(new THREE.MeshStandardMaterial({ color: 0xbcd6e4, roughness: 0.05, transparent: true, opacity: 0.1, envMapIntensity: 0.5, depthWrite: false, side: THREE.DoubleSide }));
  const acrylicEdge = own(new THREE.MeshStandardMaterial({ color: 0x8fb7c9, roughness: 0.3 }));
  const wireRed = own(new THREE.MeshStandardMaterial({ color: 0xd0342c, roughness: 0.5 }));
  const wireBlack = own(new THREE.MeshStandardMaterial({ color: 0x15191d, roughness: 0.5 }));
  const lampMat = own(new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffc04a, emissiveIntensity: 0, roughness: 0.2, transparent: true, opacity: 0.9 }));
  const body = new THREE.Group();
  group.add(body);

  // Piezas que siguen una caja del dominio: [malla, objeto, parte, forma].
  const fitted: Array<{ mesh: THREE.Object3D; obj: string; part: string; shape: Shape }> = [];
  const fit = (mesh: THREE.Object3D, part: string, shape: Shape = 'box', obj = id) => {
    fitted.push({ mesh, obj, part, shape });
    body.add(shadowed(mesh));
    return mesh;
  };
  const fitB = (part: string, mat: THREE.Material, obj = id) => fit(new THREE.Mesh(unitBox, mat), part, 'box', obj) as THREE.Mesh;
  const fitC = (part: string, mat: THREE.Material, shape: Shape = 'cyl', obj = id) => fit(new THREE.Mesh(cylGeo, mat), part, shape, obj) as THREE.Mesh;

  // ── Rediseño a mano (coordenadas locales de la pieza en cm: x, y arriba, z hacia la cámara) ──
  const holeM = own(new THREE.MeshBasicMaterial({ color: 0x07090b }));
  const screwAt = (m: THREE.Object3D, x: number, y: number, z: number, r = 0.32, rotX = 0) => {
    const sc = capScrew(r, R3.screw, holeM);
    sc.position.set(x, y, z);
    sc.rotation.x = rotX;
    m.add(sc);
  };
  /** Marco de perfil de aluminio en los cuatro bordes de un panel delgado (el eje más fino es su espesor). */
  const panelFrame = (mat: THREE.Material, t = 0.7): Decor => (m, w, h, d) => {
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
  const letterTex = (ch: string) => {
    const c = canvasTex(128, 128, (g) => {
      g.clearRect(0, 0, 128, 128);
      g.fillStyle = 'rgba(255,255,255,0.92)';
      g.font = 'bold 96px sans-serif';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(ch, 64, 70);
    });
    return own(c.tex);
  };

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
  const screen = (W: number, H: number, x0: number, x1: number, y: number, z0: number, z1: number) => {
    const s = canvasTex(W, H, () => undefined);
    own(s.tex);
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(x1 - x0, z1 - z0)), own(new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false })));
    m.position.copy(S3((x0 + x1) / 2, y - 0.05, (z0 + z1) / 2));
    body.add(m);
    dressScreen(m, q);
    return s;
  };
  /** Pantalla horizontal sobre una cara superior (z = `z`). */
  const topScreen = (W: number, H: number, x0: number, x1: number, y0: number, y1: number, z: number) => {
    const s = canvasTex(W, H, () => undefined);
    own(s.tex);
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(x1 - x0, y1 - y0)), own(new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false })));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(S3((x0 + x1) / 2, (y0 + y1) / 2, z + 0.03));
    body.add(m);
    dressScreen(m, q);
    return s;
  };
  /** Botón o perilla sobre el frente: cilindro con el eje a lo largo de y. */
  const button = (mat: THREE.Material, x: number, y: number, z: number, r: number, d = 0.8) => {
    const m = shadowed(new THREE.Mesh(cylGeo, mat));
    m.rotation.x = Math.PI / 2;
    m.scale.set(r, d, r);
    m.position.copy(S3(x, y - d / 2, z));
    body.add(m);
    buttonRing(m, q);
    return m;
  };
  const every = (s: number) => {
    let acc = s;
    return (dt: number) => {
      acc += dt;
      if (acc < s) return false;
      acc = 0;
      return true;
    };
  };

  let update: (ctx: FrameCtxF, ob: F24Object) => void = () => undefined;
  let ringR = 6;

  switch (o.kind) {
    case 'base': {
      // Placa tipo «breadboard»: aluminio anodizado con una grilla de agujeros roscados cada 2,5 cm.
      setDecor(fitB('plate', R3.anodBlack), (m, w, h, d) => {
        const step = 2.5;
        const nx = Math.floor((w - 2) / step);
        const nz = Math.floor((d - 2) / step);
        const holes = new THREE.InstancedMesh(own(new THREE.CircleGeometry(0.28, 12).rotateX(-Math.PI / 2)), holeM, nx * nz);
        const mtx = new THREE.Matrix4();
        let k = 0;
        for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
          mtx.makeTranslation(-((nx - 1) * step) / 2 + i * step, h / 2 + 0.012, -((nz - 1) * step) / 2 + j * step);
          holes.setMatrixAt(k++, mtx);
        }
        m.add(holes);
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) screwAt(m, sx * (w / 2 - 1), h / 2, sz * (d / 2 - 1), 0.45);
      }, 0.3);
      // Soportes de rodamiento: bloque con el anillo del rodamiento alrededor del eje y dos tornillos de fijación.
      const pillow: Decor = (m, w, h, d) => {
        const axis = S3(0, G.axisY, G.axisZ);
        const ly = axis.y - m.position.y;
        const lz = axis.z - m.position.z;
        for (const sx of [-1, 1]) {
          const ring = new THREE.Mesh(own(new THREE.TorusGeometry(0.95, 0.28, 10, 28)), R3.brushedSteel);
          ring.rotation.y = Math.PI / 2;
          ring.position.set((sx * w) / 2 + sx * 0.05, ly, lz);
          m.add(ring);
          const race = new THREE.Mesh(own(new THREE.CircleGeometry(0.75, 24)), R3.plasticBlack);
          race.rotation.y = (sx * Math.PI) / 2;
          race.position.set((sx * w) / 2 + sx * 0.02, ly, lz);
          m.add(race);
        }
        for (const sz of [-1, 1]) screwAt(m, 0, h / 2, sz * (d / 2 - 1.1), 0.4);
      };
      setDecor(fitB('bearing0', alu), pillow, 0.6);
      setDecor(fitB('bearing1', alu), pillow, 0.6);
      ringR = 40;
      break;
    }
    case 'crank': {
      fitC('shaft', R3.brushedSteel, 'cylX');
      setDecor(fitB('pillar', R3.anodBlack), (m, w, h, d) => {
        screwAt(m, 0, h / 2, 0, 0.35);
        void w;
        void d;
      }, 0.4);
      // Engranaje y piñón con dientes reales (antes, discos lisos).
      fit(new THREE.Mesh(own(spurGear(32, 0.12)), brass), 'gear', 'cylX');
      // Brazo y empuñadura siguen el ángulo real de la manivela.
      const arm = shadowed(new THREE.Mesh(unitBox, R3.brushedSteel));
      body.add(arm);
      const handle = fitC('handle', red, 'cylX');
      ringR = 9;
      update = (ctx) => {
        const C = G.crank;
        const tip = crankTip(ctx.world);
        const x = mid(C.armX0, C.armX1);
        const a = S3(x, C.axisY, G.axisZ);
        const b = S3(x, tip[0], tip[1]);
        const d = b.clone().sub(a);
        arm.position.copy(a).add(b).multiplyScalar(0.5);
        arm.scale.set(C.armX1 - C.armX0, d.length() + 1.2, 1.2);
        arm.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
        handle.material = ctx.world.hand.grip ? green : red;
      };
      break;
    }
    case 'torque': {
      fitC('body', mats.plasticYellow, 'cylX');
      const T = G.torque;
      const scr = topScreen(192, 96, T.x0, T.x1, G.axisY - 1.4, G.axisY + 1.4, G.axisZ + T.r);
      const tick = every(0.2);
      ringR = 4;
      update = (ctx) => {
        if (!tick(ctx.dt)) return;
        const v = torqueDisplayF24(ctx.world);
        lcd(scr.g, 192, 96, `${(v * 1000).toFixed(1)}`, '#1d2418', '#e8f0b0', 'mN·m');
        scr.redraw();
      };
      break;
    }
    case 'rotor': {
      fitC('shaft', mats.chrome, 'cylX');
      fit(new THREE.Mesh(own(spurGear(10, 0.22)), brass), 'pinion', 'cylX');
      fitC('rings', copper, 'cylX');
      // Cartucho: dos tapas y la espira rectangular (5 × 4 cm) que gira con θ alrededor del eje.
      const Cl = G.coil;
      const spin = new THREE.Group();
      spin.position.copy(S3(0, G.axisY, G.axisZ));
      body.add(spin);
      const cap = (x0: number, x1: number) => {
        const m = shadowed(new THREE.Mesh(cylGeo, R3.plasticBlack));
        m.rotation.z = Math.PI / 2;
        m.scale.set(Cl.r, x1 - x0, Cl.r);
        m.position.set(mid(x0, x1), 0, 0);
        spin.add(m);
        return m;
      };
      cap(Cl.x0, Cl.x0 + 1);
      cap(Cl.x1 - 1, Cl.x1);
      const core = shadowed(new THREE.Mesh(cylGeo, greyCase));
      core.rotation.z = Math.PI / 2;
      core.scale.set(0.7, Cl.x1 - Cl.x0 - 2, 0.7);
      core.position.set(mid(Cl.x0, Cl.x1), 0, 0);
      spin.add(core);
      const xc = mid(Cl.x0, Cl.x1);
      const t = 0.35;
      const hw = Cl.w / 2;
      const hl = Cl.len / 2;
      const loopParts: Array<[number, number, number, number, number, number]> = [
        [xc, hw, 0, Cl.len + t, t, t], [xc, -hw, 0, Cl.len + t, t, t], [xc - hl, 0, 0, t, Cl.w, t], [xc + hl, 0, 0, t, Cl.w, t],
      ];
      const loop = new THREE.Group();
      for (const [x, y, z, sx, sy, sz] of loopParts) {
        const m = shadowed(new THREE.Mesh(unitBox, copper));
        m.position.set(x, y, z);
        m.scale.set(sx, sy, sz);
        loop.add(m);
      }
      // Leads de la espira a los extremos (tapas) y marca del índice en la tapa derecha.
      for (const [x, z] of [[xc + hl, hw], [xc + hl, -hw]] as Array<[number, number]>) {
        const m = shadowed(new THREE.Mesh(unitBox, copper));
        m.position.set(mid(x, Cl.x1 - 1), z * 0.6, 0);
        m.scale.set(Cl.x1 - 1 - x, 0.2, 0.2);
        loop.add(m);
      }
      spin.add(loop);
      const index = new THREE.Mesh(unitBox, R3.paintLight);
      index.position.set(Cl.x1 + 0.02, Cl.r * 0.7, 0);
      index.scale.set(0.05, 0.9, 0.5);
      spin.add(index);
      ringR = 5;
      update = (ctx) => {
        // θ = 0: el plano de la espira es vertical y su normal apunta de un imán al otro (flujo máximo).
        spin.rotation.x = ctx.world.rotor.theta;
        const sc = ctx.world.rotor.n === 200 ? 1.5 : ctx.world.rotor.n === 50 ? 0.65 : 1;
        for (const m of loop.children) m.scale.z = t * sc;
      };
      break;
    }
    case 'magnets': {
      // Imanes permanentes pintados (rojo N, azul S) con la letra del polo arriba y una zapata polar de acero
      // pulido en la cara que mira a la espira; yugo de hierro con tornillos.
      const texN = letterTex('N');
      const texS = letterTex('S');
      const letters: THREE.MeshBasicMaterial[] = [];
      const magnetDecor = (inner: 1 | -1): Decor => (m, w, h, d) => {
        const lm = own(new THREE.MeshBasicMaterial({ map: texN, transparent: true, depthWrite: false }));
        letters.push(lm);
        const L = new THREE.Mesh(own(new THREE.PlaneGeometry(Math.min(w, d) * 0.8, Math.min(w, d) * 0.8)), lm);
        L.rotation.x = -Math.PI / 2;
        L.position.y = h / 2 + 0.02;
        m.add(L);
        const shoe = new THREE.Mesh(roundedBox(w - 0.6, h - 0.6, 0.35, 0.12, 2), R3.brushedSteel);
        shoe.position.z = (inner * d) / 2 + inner * 0.1;
        m.add(shoe);
        const band = new THREE.Mesh(roundedBox(w + 0.06, 0.5, d + 0.06, 0.1, 1), R3.plasticCharcoal);
        band.position.y = -h / 2 + 0.9;
        m.add(band);
      };
      const front = setDecor(fitB('front', red), magnetDecor(-1), 0.6);
      const back = setDecor(fitB('back', blue), magnetDecor(1), 0.6);
      setDecor(fitB('yoke', R3.anodBlack), (m, w, h, d) => {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) screwAt(m, sx * (w / 2 - 1.2), h / 2, sz * (d / 2 - 1.2), 0.42);
      }, 0.5);
      ringR = 12;
      update = (ctx) => {
        const f = ctx.world.magnets.flipped;
        front.material = f ? blue : red;
        back.material = f ? red : blue;
        if (letters.length >= 2) {
          letters[letters.length - 2].map = f ? texS : texN;
          letters[letters.length - 1].map = f ? texN : texS;
        }
      };
      break;
    }
    case 'brushes': {
      fitB('holder', graphite);
      fitB('post', alu);
      const lever = fitB('lever', red);
      ringR = 4;
      update = (ctx) => {
        lever.material = ctx.world.circuit.tripped ? mats.plasticYellow : ctx.world.circuit.brushes === 'down' ? green : red;
      };
      break;
    }
    case 'brake': {
      fitC('disc', R3.brushedSteel, 'cylX');
      setDecor(fitB('caliper', red), (m, w, h, d) => {
        for (const sz of [-1, 1]) screwAt(m, 0, h / 2, sz * (d / 2 - 0.7), 0.3);
        void w;
      }, 0.4);
      const knob = fitB('knob', R3.plasticBlack);
      ringR = 6;
      update = (ctx) => {
        knob.material = ctx.world.brake > 0 ? mats.plasticYellow : R3.plasticBlack;
      };
      break;
    }
    case 'pin': {
      const rodIn = fit(new THREE.Mesh(cylGeo, mats.plasticYellow), 'rod', 'cylY');
      const rodOut = shadowed(new THREE.Mesh(cylGeo, mats.plasticYellow));
      body.add(rodOut);
      ringR = 3;
      update = (ctx) => {
        const P = G.pin;
        rodIn.visible = ctx.world.pinIn;
        rodOut.visible = !ctx.world.pinIn;
        if (!ctx.world.pinIn) fitCylX(rodOut, [P.aside.x0, P.aside.x1, P.aside.y0, P.aside.y1, 0, 2 * P.r]);
      };
      break;
    }
    case 'guard': {
      // Cárter de acrílico con perfil de aluminio en los bordes de cada panel (como un cárter de máquina real).
      for (const p of ['front', 'back', 'left', 'right']) setDecor(fitB(p, acrylic), panelFrame(alu), 0.05);
      const lid = setDecor(fitB('lid', acrylic), panelFrame(alu), 0.05);
      fitB('pinHolder', acrylicEdge);
      // Traba del cárter: pestillo sobre el frente.
      const latch = shadowed(new THREE.Mesh(unitBox, red));
      latch.scale.set(3, 2, 1);
      body.add(latch);
      extraHit('latch', (ctx) => (ctx.world.guard.closed ? [G.guard.x1 - 9, G.guard.x1 - 5, G.guard.y0 - 1.2, G.guard.y0, G.guard.z1 - 2.5, G.guard.z1 + 0.5] : null));
      ringR = 30;
      update = (ctx) => {
        const g = ctx.world.guard;
        lid.visible = true;
        latch.visible = g.closed;
        latch.material = g.latched ? green : red;
        latch.position.copy(S3(G.guard.x1 - 7, G.guard.y0 - 0.5, G.guard.z1 - 1));
      };
      break;
    }
    case 'tacho': {
      fitB('stand', greyCase);
      fitB('head', R3.plasticBlack);
      const T = G.tacho;
      const scr = screen(192, 96, T.x0 + 0.5, T.x1 - 0.5, T.y0, 5, 10);
      const tick = every(0.2);
      ringR = 6;
      update = (ctx) => {
        if (!tick(ctx.dt)) return;
        const v = tachoDisplayF24(ctx.world);
        lcd(scr.g, 192, 96, Number.isFinite(v) ? v.toFixed(1) : '', ctx.world.tacho.on ? '#0f2a1a' : '#111', '#7ef0a0', ctx.world.tacho.on ? 'rpm' : '');
        scr.redraw();
      };
      break;
    }
    case 'terminals': {
      fitB('block', R3.plasticBlack);
      fitC('postRed', wireRed, 'cyl');
      fitC('postBlack', wireBlack, 'cyl');
      // Cables a la carga (pasan por la pinza de corriente) y puntas del voltímetro.
      const geo = own(new THREE.CylinderGeometry(1, 1, 1, 8));
      const Tb = G.terminals;
      const top = G.plate.h + Tb.h + Tb.postH - 0.6;
      const yc = mid(Tb.y0, Tb.y1);
      const L = G.load;
      const Pr = G.probe;
      const pz = G.plate.h + Pr.h + 0.4;
      const toLoad = [
        cable(body, wireRed, 0.25, [[Tb.posts[0], yc, top], [Tb.posts[0], yc - 2.5, top + 2], [Pr.x0 - 1, mid(Pr.y0, Pr.y1), pz], [Pr.x1 + 1, mid(Pr.y0, Pr.y1), pz], [L.x0 - 2, L.clampY1 + 2, 4], [L.x0 + 1, L.clampY1 - 1, L.h + 0.3]], geo),
        cable(body, wireBlack, 0.25, [[Tb.posts[1], yc, top], [Tb.posts[1] + 3, yc - 4, top + 1], [L.x0 - 3, L.clampY0 - 2, 4], [L.x0 + 1, L.clampY0 + 1, L.h + 0.3]], geo),
      ];
      const V = G.voltmeter;
      const leads = [
        cable(body, wireRed, 0.2, [[Tb.posts[0], yc, top + 0.4], [Tb.posts[0] + 2, Tb.y1 + 3, top + 3], [300, 41, 3], [V.x0 + 4, 41, 2], [V.x0 + 4, V.y0 + 0.3, 3]], geo),
        cable(body, wireBlack, 0.2, [[Tb.posts[1], yc, top + 0.4], [Tb.posts[1] + 2, Tb.y1 + 2, top + 3], [302, 43, 3], [V.x0 + 7, 43, 2], [V.x0 + 7, V.y0 + 0.3, 3]], geo),
      ];
      ringR = 7;
      update = (ctx) => {
        const c = ctx.world.circuit;
        for (const g of toLoad) g.visible = c.loadWired;
        for (const g of leads) g.visible = ctx.world.voltmeter.leads;
      };
      break;
    }
    case 'probe': {
      const bodyM = fitB('body', mats.plasticYellow);
      const Pr = G.probe;
      const scr = topScreen(128, 64, Pr.x0 + 1, Pr.x1 - 1, Pr.y0 + 0.8, Pr.y1 - 0.8, G.plate.h + Pr.h);
      let last = '';
      ringR = 5;
      update = (ctx) => {
        const p = ctx.world.probe;
        bodyM.material = p.clamped ? mats.plasticYellow : greyCase;
        const key = `${p.clamped}|${p.dir}`;
        if (key === last) return;
        last = key;
        const g = scr.g;
        g.fillStyle = '#222';
        g.fillRect(0, 0, 128, 64);
        g.fillStyle = p.clamped ? '#ffd23a' : '#888';
        g.font = 'bold 44px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(p.dir === 1 ? '→' : '←', 64, 34);
        scr.redraw();
      };
      break;
    }
    case 'load': {
      const L = G.load;
      fitB('box', greyCase);
      const knob = fitC('knob', R3.plasticBlack, 'cyl');
      const sw = fitB('switch', red);
      fitC('lamp', lampMat, 'cyl');
      const cl = fitB('clampL', red);
      const cr = fitB('clampR', red);
      const scr = topScreen(256, 96, L.x0 + 2, L.x0 + 13, L.y0 + 1.5, L.y0 + 6, L.h);
      let last = '';
      ringR = 18;
      update = (ctx) => {
        const w = ctx.world;
        const c = w.circuit;
        sw.material = c.loadOn ? green : red;
        cl.material = c.clamped ? green : red;
        cr.material = c.clamped ? green : red;
        knob.rotation.y = -(c.loadIdx / Math.max(1, w.params.loads.length - 1)) * Math.PI * 1.5;
        // La lámpara indica la potencia disipada (no forma parte del circuito resistivo).
        const R = loadOhmF24(w);
        const on = circuitClosedF24(w) && R !== null;
        const pw = on ? (c.i * c.i * (R as number)) : 0;
        lampMat.emissiveIntensity = Math.min(2.5, pw * 60);
        const key = `${c.loadIdx}|${c.loadOn}`;
        if (key === last) return;
        last = key;
        lcd(scr.g, 256, 96, R === null ? 'ABIERTO' : `${R} Ω`, '#1a1f24', c.loadOn ? '#ffd27a' : '#8a96a0');
        scr.redraw();
      };
      break;
    }
    case 'voltmeter': {
      const V = G.voltmeter;
      fitB('body', mats.plasticYellow);
      const scr = screen(320, 140, V.x0 + 2, V.x1 - 2, V.y0, V.h * 0.55, V.h * 0.9);
      const pw = button(red, V.x0 + 4, V.y0, V.h * 0.3, 1.1);
      button(R3.plasticBlack, mid(V.x0, V.x1) + 3, V.y0, V.h * 0.3, 2.4, 1.2);
      extraHit('power', () => [V.x0 + 2.5, V.x0 + 5.5, V.y0 - 1, V.y0, V.h * 0.3 - 1.5, V.h * 0.3 + 1.5]);
      extraHit('display', () => [V.x0 + 2, V.x1 - 2, V.y0 - 0.4, V.y0, V.h * 0.55, V.h * 0.9]);
      const tick = every(0.2);
      ringR = 14;
      update = (ctx) => {
        const vm = ctx.world.voltmeter;
        pw.material = vm.on ? green : red;
        if (!tick(ctx.dt)) return;
        const v = voltmeterDisplayF24(ctx.world);
        const R = ctx.world.params.voltmeter.ranges[vm.rangeIdx];
        const dec = R <= 0.2 ? 4 : R <= 2 ? 3 : 2;
        const txt = !vm.on ? '' : v === Infinity ? 'OL' : v.toFixed(dec);
        lcd(scr.g, 320, 140, txt, vm.on ? '#13212e' : '#0b0f13', '#dfe8c8', vm.on ? `V ${vm.mode === 'AC' ? '~' : '⎓'} ${R} V` : '');
        scr.redraw();
      };
      break;
    }
    case 'scope': {
      const Sc = G.scope;
      fitB('body', greyCase);
      const scr = screen(512, 320, Sc.x0 + 3, Sc.x1 - 3, Sc.y0, Sc.h * 0.3, Sc.h * 0.92);
      const pw = button(red, Sc.x0 + 5, Sc.y0, Sc.h * 0.15, 1.3);
      extraHit('power', () => [Sc.x0 + 3.5, Sc.x0 + 6.5, Sc.y0 - 1, Sc.y0, Sc.h * 0.15 - 1.5, Sc.h * 0.15 + 1.5]);
      extraHit('display', () => [Sc.x0 + 3, Sc.x1 - 3, Sc.y0 - 0.4, Sc.y0, Sc.h * 0.3, Sc.h * 0.92]);
      const tick = every(0.25);
      ringR = 32;
      update = (ctx) => {
        pw.material = ctx.world.scope.on ? green : red;
        if (!tick(ctx.dt)) return;
        drawScope(scr.g, ctx.world);
        scr.redraw();
      };
      break;
    }
    case 'rack': {
      fitB('base', mats.wood);
      ringR = 18;
      break;
    }
    case 'cartridge': {
      fitC('body', copper, 'cylX');
      ringR = 7;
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

  realizeMaterials(disposables, q);

  return {
    group,
    update: (ctx, ob) => {
      const all = solidsOf(ctx);
      const at = (obj: string, part: string) => all.find((s) => s.obj === obj && s.part === part)?.b ?? null;
      // Lo que se lleva en la mano sigue la pose (el dominio lo guarda en su lugar lógico).
      const shift = ob.support === 'hand' ? (() => {
        const h = restRoom(ctx.world, id);
        return { x: ob.pose.x - h.x, y: ob.pose.y - h.y, z: ob.pose.z - h.z };
      })() : null;
      body.position.set(shift?.x ?? 0, shift?.z ?? 0, -(shift?.y ?? 0));
      for (const f of fitted) {
        const b = at(f.obj, f.part);
        f.mesh.visible = !!b;
        // Cajas redondeadas a medida, con tornillos o patas según la pieza (ver fitKit).
        if (b && !kitFit(f, b, q, unitBox)) FIT[f.shape](f.mesh, b);
      }
      let n = 0;
      for (const s of all) {
        if (s.obj !== id) continue;
        const b = shift ? ([s.b[0] + shift.x, s.b[1] + shift.x, s.b[2] + shift.y, s.b[3] + shift.y, s.b[4] + shift.z, s.b[5] + shift.z] as Box) : s.b;
        // El brazo de la manivela y el eje: un poco más gruesos para tomarlos con el puntero.
        fitBox(hitFor(n++, s.part), s.part === 'handle' || s.part === 'shaft' ? [b[0], b[1], b[2] - 0.6, b[3] + 0.6, b[4] - 0.6, b[5] + 0.6] : b);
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
      update(ctx, ob);
    },
    dispose() {
      for (const d of new Set(disposables)) d.dispose();
    },
  };
}

// ─────────────────────────── Pantallas ───────────────────────────

/** Pantalla digital: fondo, valor centrado y unidad abajo a la derecha. */
function lcd(g: CanvasRenderingContext2D, W: number, H: number, text: string, bg: string, fg: string, unit = '') {
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = fg;
  g.font = `bold ${Math.round(H * (unit ? 0.48 : 0.55))}px Consolas, ui-monospace, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, unit ? H * 0.42 : H / 2 + 2);
  if (unit) {
    g.font = `bold ${Math.round(H * 0.2)}px Consolas, ui-monospace, monospace`;
    g.textAlign = 'right';
    g.fillText(unit, W - 8, H * 0.84);
  }
}

const CH: Array<{ c: 'v' | 'i' | 'tau' | 'w'; color: string; label: string }> = [
  { c: 'v', color: '#f0d36e', label: 'v' },
  { c: 'i', color: '#6ec8f0', label: 'i' },
  { c: 'tau', color: '#f08a6e', label: 'τ' },
  { c: 'w', color: '#6ef08a', label: 'ω' },
];

/** Pantalla del analizador: configuración, captura en curso y las cuatro trazas de la última captura (cada una en su franja). */
function drawScope(g: CanvasRenderingContext2D, w: F24World) {
  const W = 512;
  const H = 320;
  const S = w.scope;
  g.fillStyle = S.on ? '#0d1a12' : '#080a09';
  g.fillRect(0, 0, W, H);
  if (!S.on) return;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.font = 'bold 15px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  const vR = w.params.scope.vRanges[S.vRangeIdx];
  g.fillText(`${S.rateHz} Hz · v ±${String(vR).replace('.', ',')} V · rotor N=${S.rotorN} · disparo: índice`, 16, 12);
  const rec = recordingF24(w);
  if (rec) {
    g.fillStyle = '#ff4a3a';
    g.beginPath();
    g.arc(492, 18, 9, 0, Math.PI * 2);
    g.fill();
  }
  const run = rec ?? (w.runOrder.length ? w.runs[w.runOrder[w.runOrder.length - 1]] : null);
  const x0 = 34;
  const pw = W - 44;
  const top = 38;
  const band = (H - top - 6) / 4;
  CH.forEach((ch, k) => {
    const y0 = top + k * band;
    g.strokeStyle = '#24402e';
    g.lineWidth = 1;
    g.strokeRect(x0, y0, pw, band - 4);
    g.fillStyle = ch.color;
    g.font = 'bold 20px Consolas, ui-monospace, monospace';
    g.fillText(ch.label, 8, y0 + band / 2 - 12);
    if (!run) return;
    const d = channelF24(run, ch.c);
    const n = d.x.length;
    if (n < 2) return;
    let lo = Infinity;
    let hi = -Infinity;
    for (const v of d.x) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    if (ch.c === 'v' || ch.c === 'i') {
      const m = Math.max(Math.abs(lo), Math.abs(hi), 1e-9);
      lo = -m;
      hi = m;
    } else {
      const pad = Math.max((hi - lo) * 0.2, Math.abs(hi) * 0.05, 1e-9);
      lo -= pad;
      hi += pad;
    }
    const span = Math.max(1e-6, d.t[n - 1] - d.t[0]);
    const stride = Math.max(1, Math.floor(n / 900));
    g.strokeStyle = ch.color;
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < n; i += stride) {
      const x = x0 + ((d.t[i] - d.t[0]) / span) * pw;
      const y = y0 + (band - 4) * (1 - (d.x[i] - lo) / (hi - lo));
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  });
  if (run) {
    g.fillStyle = '#9fb5a6';
    g.font = '16px Consolas, ui-monospace, monospace';
    g.textAlign = 'right';
    g.fillText(`#${run.id}${run.done ? '' : ' …'}`, W - 10, top + 4);
  }
}

export { homeOf };
