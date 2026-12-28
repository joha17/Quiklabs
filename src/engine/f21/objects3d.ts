/**
 * Vistas 3D procedurales de F21: brújula con limbo y aguja, bandeja con armaduras e imán de barra (N rojo), bloque de
 * acero, tablero con la hoja cuadriculada, patas niveladoras y pórtico X/Y con el carro y la sonda Hall 1 (flecha del
 * eje sensible y funda de mu-metal), inclinómetro con su anillo, aguja y selector de sitio, teslámetro con pantalla,
 * botones y tomas, marco de la bobina con el alambre enrollado lado por lado, bornes y contador de vueltas, sonda 2 en
 * su riel, carrete, termopar, amperímetro, inversor de doble polo y fuente con sus perillas.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF21`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F21Object, F21World } from '../../simulation/f21-world/types';
import { GEOF21, solidsF21, type Box, type Solid } from '../../simulation/f21-world/geometry';
import type { ProbeId } from '../../simulation/f21-world/types';
import { coilSegments, gridTop, magnetPose, probePoint } from '../../simulation/f21-world/geometry';
import { supplyVoltageF21, teslaDisplayF21 } from '../../simulation/f21-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials, roundedBox } from '../renderers/realism';
import { buttonRing, dressScreen, kitFit, realizeMaterials } from '../renderers/fitKit';
import type { FrameCtxF } from './F21Lab3D';
import { DEG, homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F21Object): void;
  dispose(): void;
}

const G = GEOF21;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF21(ctx.world);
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

/** Lugar lógico (en el dominio) de una pieza que se lleva en la mano: sus cajas siguen allí mientras se lleva. */
function baseOf(w: F21World, id: string) {
  if (id === 'iron01') return { x: w.iron.x, y: w.iron.y, z: 0 };
  if (id === 'magnet01') return { x: G.tray.slotX, y: G.tray.slotY, z: G.tray.h };
  return homeOf(id);
}


export function createObjVisualF(o: F21Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const green = own(new THREE.MeshStandardMaterial({ color: 0x2e9d57, roughness: 0.45 }));
  const brass = own(new THREE.MeshStandardMaterial({ color: 0xb8913a, metalness: 0.8, roughness: 0.3 }));
  const copper = own(new THREE.MeshStandardMaterial({ color: 0xb06a3b, metalness: 0.7, roughness: 0.35 }));
  const alu = own(new THREE.MeshStandardMaterial({ color: 0xb9c2ca, metalness: 0.75, roughness: 0.35 }));
  const greyCase = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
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
  /** Pieza decorativa fija (no es caja del dominio ni se toma). */
  const fitStatic = (mesh: THREE.Mesh, b: Box) => {
    fitBox(mesh, b);
    body.add(shadowed(mesh));
    return mesh;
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
  const screen = (W: number, H: number, x0: number, x1: number, y: number, z0: number, z1: number, draw: (g: CanvasRenderingContext2D) => void) => {
    const s = canvasTex(W, H, draw);
    own(s.tex);
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(x1 - x0, z1 - z0)), own(new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false })));
    m.position.copy(S3((x0 + x1) / 2, y - 0.05, (z0 + z1) / 2));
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

  let update: (ctx: FrameCtxF, ob: F21Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;
  const frameMat = own(new THREE.MeshStandardMaterial({ color: 0xe9e4d4, roughness: 0.7 }));
  const leadRed = own(new THREE.MeshStandardMaterial({ color: 0xd0342c, roughness: 0.5 }));
  const leadBlack = own(new THREE.MeshStandardMaterial({ color: 0x1d1f22, roughness: 0.5 }));
  const thinCyl = own(new THREE.CylinderGeometry(1, 1, 1, 8));
  /** Flecha del eje sensible de una sonda (de la punta hacia donde mide positivo). */
  const axisArrow = () => {
    const shaft = new THREE.Mesh(thinCyl, red);
    shaft.scale.set(0.12, 1, 0.12);
    const tip = new THREE.Mesh(own(new THREE.ConeGeometry(0.35, 0.9, 10)), red);
    body.add(shaft, tip);
    return (p: { x: number; y: number; z: number }, u: [number, number, number], len: number) => {
      const a = S3(p.x, p.y, p.z);
      const b = S3(p.x + u[0] * len, p.y + u[1] * len, p.z + u[2] * len);
      stretch(shaft, a, b);
      shaft.scale.x = 0.12;
      shaft.scale.z = 0.12;
      tip.position.copy(b);
      tip.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize());
    };
  };
  const axisOf = (w: F21World, pid: ProbeId): [number, number, number] => {
    const pr = w.probes[pid];
    const c = Math.cos(pr.pitchDeg * DEG);
    return [c * Math.cos(pr.yawDeg * DEG), c * Math.sin(pr.yawDeg * DEG), Math.sin(pr.pitchDeg * DEG)];
  };
  /** Cable estirado entre dos puntos de la sala (cm). */
  const wire = (mat: THREE.Material, r = 0.25) => {
    const m = new THREE.Mesh(thinCyl, mat);
    m.castShadow = true;
    body.add(m);
    return (a: { x: number; y: number; z: number } | null, b?: { x: number; y: number; z: number }) => {
      m.visible = !!a && !!b;
      if (!a || !b) return;
      stretch(m, S3(a.x, a.y, a.z), S3(b.x, b.y, b.z));
      m.scale.x = r;
      m.scale.z = r;
    };
  };

  /** Cable por varios tramos rectos (apoyado en la mesada para no cruzar otras piezas). */
  const polyWire = (mat: THREE.Material, r: number, n: number) => {
    const parts = Array.from({ length: n }, () => wire(mat, r));
    return (pts: Array<{ x: number; y: number; z: number }> | null) => {
      parts.forEach((f, i) => (pts && i < pts.length - 1 ? f(pts[i], pts[i + 1]) : f(null)));
    };
  };

  switch (o.kind) {
    case 'compass': {
      // Caja cilíndrica, limbo graduado (0° hacia el fondo de la mesada, crece hacia la derecha) y aguja.
      // Caja con aro de latón alrededor del vidrio.
      const cbody = fitC('body', mats.enamel);
      const crim = new THREE.Mesh(own(new THREE.TorusGeometry(1, 0.06, 8, 48).rotateX(Math.PI / 2)), brass);
      crim.position.y = 0.5;
      cbody.add(crim);
      const C = G.compass;
      const dial = canvasTex(512, 512, (g) => drawDial(g, 512, 'compass'));
      own(dial.tex);
      const face = new THREE.Mesh(own(new THREE.CircleGeometry(C.w / 2 - 0.4, seg * 2)), own(new THREE.MeshStandardMaterial({ map: dial.tex, roughness: 0.6 })));
      face.rotation.x = -Math.PI / 2;
      const needle = new THREE.Group();
      const north = new THREE.Mesh(unitBox, red);
      north.scale.set(0.35, 0.18, C.w / 2 - 0.9);
      north.position.set(0, 0, -(C.w / 2 - 0.9) / 2);
      const south = new THREE.Mesh(unitBox, R3.paintLight);
      south.scale.copy(north.scale);
      south.position.set(0, 0, (C.w / 2 - 0.9) / 2);
      const pivot = new THREE.Mesh(cylGeo, brass);
      pivot.scale.set(0.35, 0.4, 0.35);
      needle.add(north, south, pivot);
      const glass = new THREE.Mesh(cylGeo, own(new THREE.MeshStandardMaterial({ color: 0xdfefff, transparent: true, opacity: 0.12, roughness: 0.05, depthWrite: false })));
      glass.scale.set(C.w / 2 - 0.3, 0.1, C.w / 2 - 0.3);
      group.add(face, needle, glass);
      ringR = 6;
      update = (ctx, ob) => {
        const w = ctx.world;
        const base = ob.support === 'hand' ? ob.pose : objRoom(w, id);
        // El limbo va sobre la cara superior de la caja (opaca) y la aguja y el vidrio, apenas encima.
        face.position.copy(S3(base.x, base.y, base.z + C.h + 0.02));
        needle.position.copy(S3(base.x, base.y, base.z + C.h + 0.25));
        glass.position.copy(S3(base.x, base.y, base.z + C.h + 0.45));
        needle.rotation.y = -w.compass.needle.angle * DEG;
      };
      break;
    }
    case 'tray': {
      fitB('body', mats.wood);
      // Armaduras (keepers) de hierro dulce a los lados del alojamiento del imán.
      const T = G.tray;
      const kA = fitStatic(new THREE.Mesh(unitBox, R3.anodBlack), [T.slotX - 2.6, T.slotX + 2.6, T.slotY - 1.75, T.slotY - 1.05, T.h, T.h + 1.5]);
      const kB = fitStatic(new THREE.Mesh(unitBox, R3.anodBlack), [T.slotX - 2.6, T.slotX + 2.6, T.slotY + 1.05, T.slotY + 1.75, T.h, T.h + 1.5]);
      ringR = 14;
      update = (ctx) => {
        kA.visible = true;
        kB.visible = true;
        void ctx;
      };
      break;
    }
    case 'magnet': {
      // Barra de dos colores: N rojo, S gris. Sigue la pose de la mano o la del dominio (tablero o bandeja).
      const M = G.magnet;
      const bar = new THREE.Group();
      // Mitades con cantos redondeados (a medida, sin estirar un cubo) y una junta oscura entre ambas.
      const half = roundedBox(M.len / 2 - 0.05, M.h, M.w, 0.25);
      const n = new THREE.Mesh(half, red);
      n.position.set(M.len / 4 + 0.025, 0, 0);
      const s = new THREE.Mesh(half, R3.brushedSteel);
      s.position.set(-M.len / 4 - 0.025, 0, 0);
      const joint = new THREE.Mesh(roundedBox(0.1, M.h - 0.05, M.w - 0.05, 0.03, 1), R3.plasticCharcoal);
      bar.add(joint);
      const label = canvasTex(128, 64, (g) => {
        g.fillStyle = '#ffffff';
        g.font = 'bold 48px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('N', 96, 34);
        g.fillText('S', 32, 34);
      });
      own(label.tex);
      const top = new THREE.Mesh(own(new THREE.PlaneGeometry(M.len, M.w)), own(new THREE.MeshBasicMaterial({ map: label.tex, transparent: true, depthWrite: false })));
      top.rotation.x = -Math.PI / 2;
      top.position.set(0, M.h / 2 + 0.02, 0);
      bar.add(shadowed(n), shadowed(s), top);
      group.add(bar);
      ringR = 4;
      update = (ctx, ob) => {
        const w = ctx.world;
        if (ob.support === 'hand') {
          bar.position.copy(S3(ob.pose.x, ob.pose.y, ob.pose.z + M.h / 2));
          bar.rotation.y = ob.pose.rotationRad;
          return;
        }
        const p = magnetPose(w);
        bar.position.copy(S3(p.x, p.y, p.z));
        // deg mide desde +x hacia +y de la sala; en la escena (z = −y) es un giro positivo alrededor de Y.
        bar.rotation.y = p.deg * DEG;
      };
      break;
    }
    case 'iron': {
      fitB('block', R3.anodBlack);
      ringR = 7;
      break;
    }
    case 'grid': {
      const board = fitB('board', R3.paintLight);
      const Gr = G.grid;
      const sheet = canvasTex(1024, 1024, (g) => drawGridSheet(g, 1024, Gr.half * 2, Gr.lim));
      own(sheet.tex);
      const paper = new THREE.Mesh(own(new THREE.PlaneGeometry(Gr.half * 2, Gr.half * 2)), own(new THREE.MeshStandardMaterial({ map: sheet.tex, roughness: 0.85 })));
      paper.rotation.x = -Math.PI / 2;
      paper.position.copy(S3(Gr.cx, Gr.cy, gridTop + 0.03));
      paper.receiveShadow = true;
      body.add(paper);
      void board;
      const feet = [0, 1, 2, 3].map((i) => fitC(`foot${i}`, brass));
      for (const r of ['railF', 'railB']) {
        fitB(r, alu);
        fitB(`${r}postL`, alu);
        fitB(`${r}postR`, alu);
      }
      // Nivel de burbuja en la esquina del tablero: verde si está nivelado.
      const bubble = new THREE.Mesh(cylGeo, red);
      bubble.scale.set(1.2, 0.5, 1.2);
      bubble.position.copy(S3(Gr.cx + Gr.half - 2.5, Gr.cy - Gr.half + 2.5, gridTop + 0.25));
      body.add(bubble);
      ringR = 34;
      update = (ctx) => {
        const lv = ctx.world.gridLevel;
        bubble.material = lv ? green : red;
        for (const f of feet) f.material = lv ? brass : copper;
      };
      break;
    }
    case 'probe': {
      const pid: ProbeId = id === 'probe1' ? 'p1' : 'p2';
      const sleeveMat = own(new THREE.MeshStandardMaterial({ color: 0x8c9aa6, metalness: 0.6, roughness: 0.4 }));
      if (pid === 'p1') {
        fitB('bridge', alu);
        fitB('carriage', R3.plasticBlack);
        fitC('stem', R3.plasticBlack, 'cyl');
        fitC('sleeve', sleeveMat, 'cyl');
      } else {
        fitB('rail', alu);
        fitB('holder', R3.plasticBlack);
        fitC('stick', R3.plasticBlack, 'cylY');
        fitC('sleeve', sleeveMat, 'cylY');
      }
      const arrow = axisArrow();
      const cable = polyWire(leadBlack, 0.18, 6);
      ringR = 4;
      update = (ctx) => {
        const w = ctx.world;
        const p = probePoint(w, pid);
        const tip = pid === 'p1' ? { x: p.x, y: p.y, z: G.gantry.carZ1 + 0.5 } : { x: p.x, y: p.y + 0.6, z: p.z };
        arrow(pid === 'p1' ? tip : tip, axisOf(w, pid), 3);
        const T = G.tesla;
        const plug = { x: T.x0 + (pid === 'p1' ? 6 : 12), y: T.y1 - 3, z: T.h + 0.5 };
        if (!w.probes[pid].connected) return cable(null);
        if (pid === 'p1') return cable([{ x: p.x, y: p.y, z: G.gantry.carZ1 }, plug]);
        // La sonda 2 queda lejos: el cable baja detrás del teslámetro, corre por el fondo de la mesada y llega por delante.
        const h = { x: p.x, y: p.y - G.probe2.stick, z: G.probe2.holderZ1 };
        const lay = 0.3;
        cable([plug, { x: plug.x, y: T.y1 + 3, z: lay }, { x: 411, y: T.y1 + 3, z: lay }, { x: 411, y: h.y, z: lay }, { x: h.x + G.probe2.holderHalf + 0.5, y: h.y, z: lay }, h]);
      };
      break;
    }
    case 'dip': {
      fitC('base', R3.anodBlack, 'cyl');
      fitB('site', R3.plasticBlack);
      const D = G.dip;
      const ringG = new THREE.Group();
      const torus = new THREE.Mesh(own(new THREE.TorusGeometry(D.ringR - 0.6, 0.35, 10, seg * 2)), brass);
      const dial = canvasTex(512, 512, (g) => drawDial(g, 512, 'dip'));
      own(dial.tex);
      const face = new THREE.Mesh(own(new THREE.CircleGeometry(D.ringR - 0.9, seg * 2)), own(new THREE.MeshStandardMaterial({ map: dial.tex, roughness: 0.6, side: THREE.DoubleSide })));
      face.position.z = -0.25;
      const needle = new THREE.Group();
      const nN = new THREE.Mesh(unitBox, red);
      nN.scale.set(D.ringR - 1.4, 0.35, 0.18);
      nN.position.set((D.ringR - 1.4) / 2, 0, 0.1);
      const nS = new THREE.Mesh(unitBox, R3.paintLight);
      nS.scale.copy(nN.scale);
      nS.position.set(-(D.ringR - 1.4) / 2, 0, 0.1);
      needle.add(nN, nS);
      const stand = new THREE.Mesh(cylGeo, R3.anodBlack);
      stand.scale.set(0.4, D.needleZ - D.ringR - D.baseH + 0.6, 0.4);
      stand.position.set(0, -(D.ringR - 0.3) - stand.scale.y / 2 + 0.3, 0);
      ringG.add(shadowed(torus), face, needle, stand);
      ringG.position.copy(S3(D.x, D.y, D.needleZ));
      group.add(ringG);
      const siteTex = canvasTex(256, 96, () => undefined);
      own(siteTex.tex);
      const siteFace = new THREE.Mesh(own(new THREE.PlaneGeometry(D.site.x1 - D.site.x0 - 0.4, D.site.h - 0.4)), own(new THREE.MeshBasicMaterial({ map: siteTex.tex, toneMapped: false })));
      siteFace.position.copy(S3((D.site.x0 + D.site.x1) / 2, D.site.y0 - 0.03, D.site.h / 2));
      body.add(siteFace);
      let lastSite = '';
      ringR = 9;
      update = (ctx) => {
        const w = ctx.world;
        // El plano del anillo contiene u = (sin β, cos β) y la vertical.
        ringG.rotation.y = Math.PI / 2 - w.dip.betaDeg * DEG;
        needle.rotation.z = -w.dip.needle.angle * DEG;
        if (lastSite !== w.params.site) {
          lastSite = w.params.site;
          lcd(siteTex.g, 256, 96, SITE_LABEL[w.params.site] ?? w.params.site, '#13212e', '#f0d36e');
          siteTex.redraw();
        }
      };
      break;
    }
    case 'teslameter': {
      const T = G.tesla;
      fitB('body', mats.plasticBlue);
      const scr = screen(512, 256, T.x0 + 2, T.x1 - 2, T.y0, 6.2, 11.2, () => undefined);
      const btns: Array<[string, number, number, string]> = [
        ['power', T.x0 + 3, 3.2, 'ON'], ['range', T.x0 + 8, 3.2, 'R'], ['zero1', T.x0 + 13, 3.2, '0₁'], ['zero2', T.x0 + 18, 3.2, '0₂'], ['read1', T.x0 + 23, 3.2, '▶₁'], ['read2', T.x0 + 28, 3.2, '▶₂'],
      ];
      const bm: Record<string, THREE.Mesh> = {};
      for (const [part, x, z] of btns) {
        bm[part] = button(part === 'power' ? red : R3.brushedSteel, x, T.y0, z, 1.2);
        extraHit(part, () => [x - 2, x + 2, T.y0 - 1.2, T.y0, z - 2, z + 2]);
      }
      const plugs: Record<string, THREE.Mesh> = {};
      for (const [part, x] of [['plug1', T.x0 + 6], ['plug2', T.x0 + 12]] as Array<[string, number]>) {
        const m = shadowed(new THREE.Mesh(cylGeo, R3.anodBlack));
        m.scale.set(1.1, 1.2, 1.1);
        m.position.copy(S3(x, T.y1 - 3, T.h + 0.6));
        body.add(m);
        plugs[part] = m;
        extraHit(part, () => [x - 1.8, x + 1.8, T.y1 - 4.8, T.y1 - 1.2, T.h, T.h + 2.4]);
      }
      let acc = 1;
      ringR = 20;
      update = (ctx) => {
        const w = ctx.world;
        bm.power.material = w.tesla.on ? green : red;
        plugs.plug1.material = w.probes.p1.connected ? green : R3.anodBlack;
        plugs.plug2.material = w.probes.p2.connected ? green : R3.anodBlack;
        acc += ctx.dt;
        if (acc < 0.12) return;
        acc = 0;
        drawTesla(scr.g, w);
        scr.redraw();
      };
      break;
    }
    case 'frame': {
      for (const p of ['barBottom', 'barTop', 'barLeft', 'barRight']) fitB(p, frameMat);
      for (const px of G.frame.posts) fitB(`post${px}`, frameMat);
      fitB('base', mats.wood);
      const tA = fitB('termA', brass);
      const tB = fitB('termB', brass);
      const F = G.frame;
      const counter = screen(256, 96, F.base.x0 + 8, F.base.x0 + 16, F.base.y0, 0.6, 2.6, () => undefined);
      // Vueltas: un tramo de alambre por lado enrollado (los mismos tramos que integra Biot–Savart).
      const segs: THREE.Mesh[] = [];
      for (let i = 0; i < _w0.params.coil.maxSides; i++) {
        const m = new THREE.Mesh(thinCyl, copper);
        m.visible = false;
        body.add(m);
        segs.push(m);
      }
      const leadA = wire(leadRed);
      const leadB = wire(leadBlack);
      let lastSides = -1;
      let acc = 1;
      ringR = 22;
      update = (ctx) => {
        const w = ctx.world;
        tA.material = w.coil.leadA ? green : brass;
        tB.material = w.coil.leadB ? green : brass;
        if (w.coil.sides !== lastSides) {
          lastSides = w.coil.sides;
          // Exageración del paso entre vueltas para que se distingan (×4); el campo usa el paso real.
          const list = coilSegments(w.coil.sides, w.params.coil.a, (w.params.coil.pitchMm * 4) / 1000);
          for (let i = 0; i < segs.length; i++) {
            const s = list[i];
            segs[i].visible = !!s;
            if (!s) continue;
            // Los tramos van por el canal del marco: un poco por fuera del perfil para que se vean.
            const out = (v: number, c: number) => c + (v - c) * (1 + (F.bar * 0.6) / F.a);
            stretch(segs[i], S3(out(s[0][0] * 100, F.cx), s[0][1] * 100 - 0.75, out(s[0][2] * 100, F.cz)), S3(out(s[1][0] * 100, F.cx), s[1][1] * 100 - 0.75, out(s[1][2] * 100, F.cz)));
            segs[i].scale.x = 0.14;
            segs[i].scale.z = 0.14;
          }
        }
        const R = G.reverser;
        leadA(w.coil.leadA ? { x: F.terms[0], y: F.base.y0 + 1.5, z: F.base.h + 1.6 } : null, { x: R.x0 + 2, y: (R.y0 + R.y1) / 2, z: R.h });
        leadB(w.coil.leadB ? { x: F.terms[1], y: F.base.y0 + 1.5, z: F.base.h + 1.6 } : null, { x: R.x0 + 2, y: R.y0 + 2, z: R.h });
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        lcd(counter.g, 256, 96, `N ${String(Math.floor(w.coil.sides / 4)).padStart(2, ' ')}${w.coil.sides % 4 ? '+' : ' '}`, '#13212e', '#dfe8c8');
        counter.redraw();
      };
      extraHit('counter', () => [F.base.x0 + 8, F.base.x0 + 16, F.base.y0 - 0.6, F.base.y0, 0.4, 2.8]);
      break;
    }
    case 'spool': {
      fitC('reel', copper);
      ringR = 7;
      break;
    }
    case 'thermo': {
      const Th = G.thermo;
      fitB('body', R3.plasticBlack);
      const scr = screen(256, 96, Th.x0 + 1.5, Th.x1 - 1.5, Th.y0, 2, 5, () => undefined);
      const probe = wire(own(new THREE.MeshStandardMaterial({ color: 0xc9a227 })), 0.15);
      let acc = 1;
      ringR = 9;
      update = (ctx) => {
        const w = ctx.world;
        probe({ x: Th.x1, y: (Th.y0 + Th.y1) / 2, z: Th.h - 1 }, { x: G.frame.cx - G.frame.a / 2 - 0.6, y: G.frame.cy, z: G.frame.cz - G.frame.a / 2 });
        acc += ctx.dt;
        if (acc < 0.25) return;
        acc = 0;
        lcd(scr.g, 256, 96, `${(Math.round(w.coil.tempC / w.params.thermoRes) * w.params.thermoRes).toFixed(1)} °C`, '#13212e', '#dfe8c8');
        scr.redraw();
      };
      break;
    }
    case 'ammeter': {
      const A = G.ammeter;
      fitB('body', mats.plasticYellow);
      const scr = screen(256, 96, A.x0 + 1.5, A.x1 - 1.5, A.y0, 4, 7.6, () => undefined);
      let acc = 1;
      ringR = 11;
      update = (ctx) => {
        const w = ctx.world;
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        const r = w.params.ammeterRes;
        lcd(scr.g, 256, 96, `${(Math.round(w.supply.iOut / r) * r).toFixed(3)} A`, '#13212e', '#dfe8c8');
        scr.redraw();
      };
      break;
    }
    case 'reverser': {
      const R = G.reverser;
      fitB('base', mats.wood);
      const lever = new THREE.Group();
      const arm = new THREE.Mesh(unitBox, mats.chrome);
      arm.scale.set(R.x1 - R.x0 - 4, 0.3, 0.6);
      arm.position.set(0, 3, 0);
      const handle = new THREE.Mesh(unitBox, R3.plasticBlack);
      handle.scale.set(1.2, 1.2, 1.6);
      handle.position.set(0, 6, 0);
      const knife = new THREE.Mesh(unitBox, mats.chrome);
      knife.scale.set(0.4, 6, 0.4);
      knife.position.set(0, 3, 0);
      lever.add(shadowed(arm), shadowed(knife), shadowed(handle));
      lever.position.copy(S3((R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2, R.h));
      group.add(lever);
      extraHit('lever', (ctx) => {
        const s = ctx.world.coil.polarity;
        const cy = (R.y0 + R.y1) / 2 - s * 3;
        return [R.x0 + 1, R.x1 - 1, cy - 2, cy + 2, R.h, R.h + 7];
      });
      ringR = 9;
      update = (ctx) => {
        lever.rotation.x = ctx.world.coil.polarity * 0.55;
      };
      break;
    }
    case 'supply': {
      const S = G.supply;
      fitB('body', greyCase);
      const scr = screen(512, 192, S.x0 + 2, S.x1 - 2, S.y0, 9, 14.6, () => undefined);
      const pw = button(red, S.x0 + 4, S.y0, 4, 1.4);
      const kI = button(R3.plasticBlack, S.x1 - 14, S.y0, 4.5, 2.2, 1.4);
      const kV = button(R3.plasticBlack, S.x1 - 6, S.y0, 4.5, 2.2, 1.4);
      extraHit('power', () => [S.x0 + 2, S.x0 + 6, S.y0 - 1.2, S.y0, 2, 6]);
      extraHit('iKnob', () => [S.x1 - 17, S.x1 - 11, S.y0 - 1.6, S.y0, 1.5, 7.5]);
      extraHit('vKnob', () => [S.x1 - 9, S.x1 - 3, S.y0 - 1.6, S.y0, 1.5, 7.5]);
      const out = wire(leadRed);
      const ret = wire(leadBlack);
      const am = wire(leadRed);
      let acc = 1;
      ringR = 22;
      update = (ctx) => {
        const w = ctx.world;
        pw.material = w.supply.on ? green : red;
        kI.rotation.y = (w.supply.iSet / Math.max(0.01, w.params.supply.iMax)) * Math.PI * 1.5;
        kV.rotation.y = (w.supply.vSet / Math.max(0.1, w.params.supply.vMax)) * Math.PI * 1.5;
        const R = G.reverser;
        const A = G.ammeter;
        out({ x: S.x0 + 1, y: S.y0 + 4, z: 3 }, { x: A.x1 - 1, y: A.y0 + 3, z: A.h - 1 });
        am({ x: A.x0 + 1, y: A.y0 + 3, z: A.h - 1 }, { x: R.x1 - 2, y: (R.y0 + R.y1) / 2, z: R.h });
        ret({ x: S.x0 + 1, y: S.y0 + 8, z: 3 }, { x: R.x1 - 2, y: R.y1 - 2, z: R.h });
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        drawSupply(scr.g, w);
        scr.redraw();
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

  realizeMaterials(disposables, q);

  return {
    group,
    update: (ctx, ob) => {
      const all = solidsOf(ctx);
      const at = (obj: string, part: string) => all.find((s) => s.obj === obj && s.part === part)?.b ?? null;
      // Lo que se lleva en la mano sigue la pose (el dominio lo guarda en su lugar lógico).
      const shift = ob.support === 'hand' ? (() => {
        const h = baseOf(ctx.world, id);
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
        fitBox(hitFor(n++, s.part), b);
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


const SITE_LABEL: Record<string, string> = { sanjose: 'SJO', quito: 'UIO', madrid: 'MAD', buenosaires: 'BUE' };

/** Limbo graduado: brújula (0° arriba = fondo de la mesada, crece en sentido horario) o inclinómetro (0° horizontal,
 *  90° abajo y arriba, marcas cada grado y números cada 10°). */
function drawDial(g: CanvasRenderingContext2D, W: number, kind: 'compass' | 'dip') {
  const c = W / 2;
  g.fillStyle = '#f6f1dc';
  g.beginPath();
  g.arc(c, c, c, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let d = 0; d < 360; d++) {
    // Brújula: ángulo desde arriba en sentido horario. Inclinómetro: desde la derecha (horizontal) hacia abajo.
    const a = kind === 'compass' ? (d * Math.PI) / 180 - Math.PI / 2 : (d * Math.PI) / 180;
    const major = d % 10 === 0;
    const mid = d % 5 === 0;
    const r0 = c * (major ? 0.8 : mid ? 0.86 : 0.9);
    g.lineWidth = major ? 3 : mid ? 2 : 1;
    g.beginPath();
    g.moveTo(c + Math.cos(a) * r0, c + Math.sin(a) * r0);
    g.lineTo(c + Math.cos(a) * c * 0.97, c + Math.sin(a) * c * 0.97);
    g.stroke();
    if (d % 30 === 0) {
      g.font = `bold ${Math.round(W * 0.055)}px sans-serif`;
      const label = kind === 'compass' ? ({ 0: 'N', 90: 'E', 180: 'S', 270: 'O' } as Record<number, string>)[d] ?? String(d) : String(d <= 90 ? d : d <= 270 ? Math.abs(180 - d) : 360 - d);
      g.fillText(label, c + Math.cos(a) * c * 0.68, c + Math.sin(a) * c * 0.68);
    }
  }
}

/** Hoja del tablero: cuadrícula de 1 cm con líneas cada 5 y 10 cm, ejes marcados y números en cm (±lim). */
function drawGridSheet(g: CanvasRenderingContext2D, W: number, sideCm: number, lim: number) {
  const px = W / sideCm;
  const c = W / 2;
  g.fillStyle = '#fbfaf4';
  g.fillRect(0, 0, W, W);
  for (let k = -lim; k <= lim; k++) {
    const major = k % 10 === 0;
    const mid = k % 5 === 0;
    g.strokeStyle = k === 0 ? '#c0392b' : major ? '#5b7fa6' : mid ? '#9db5cf' : '#d6e1ec';
    g.lineWidth = k === 0 ? 3 : major ? 2 : 1;
    const p = c + k * px;
    g.beginPath();
    g.moveTo(p, c - lim * px);
    g.lineTo(p, c + lim * px);
    g.stroke();
    g.beginPath();
    g.moveTo(c - lim * px, p);
    g.lineTo(c + lim * px, p);
    g.stroke();
  }
  g.fillStyle = '#2c3e50';
  g.font = `bold ${Math.round(px * 1.2)}px sans-serif`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (let k = -lim; k <= lim; k += 10) {
    if (k === 0) continue;
    g.fillText(String(k), c + k * px, c + (lim + 1.6) * px);
    // y de la cuadrícula crece hacia el fondo (arriba de la hoja).
    g.fillText(String(k), c - (lim + 1.8) * px, c - k * px);
  }
  g.fillText('x (cm)', c + (lim - 4) * px, c + (lim + 3) * px);
  g.fillText('y', c - (lim + 1.8) * px, c - (lim + 0.5) * px);
}

const FLAG_SHORT: Record<string, string> = {
  UNPLUGGED: 'SIN SONDA', SHIELDED: 'FUNDA', NO_ZERO: 'SIN CERO', RANGE_CHANGED: 'RANGO', REL_ZERO: 'REL', BAD_ZERO: 'CERO?', UNSETTLED: '…', CLIPPED: 'OVER',
};

/** Pantalla del teslámetro: rango y las dos lecturas en vivo con sus avisos. */
function drawTesla(g: CanvasRenderingContext2D, w: F21World) {
  const W = 512;
  const H = 256;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  if (!w.tesla.on) {
    g.fillStyle = '#263a2d';
    g.font = 'bold 40px Consolas, ui-monospace, monospace';
    g.fillText('— apagado —', 120, 110);
    return;
  }
  const R = w.params.tesla.ranges[w.tesla.rangeIdx] ?? w.params.tesla.ranges[0];
  g.font = 'bold 24px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  g.fillText(`RANGO ±${R} µT`, 14, 10);
  for (const [i, pid] of (['p1', 'p2'] as const).entries()) {
    const d = teslaDisplayF21(w, pid);
    const y = 54 + i * 96;
    g.font = 'bold 26px Consolas, ui-monospace, monospace';
    g.fillStyle = i === 0 ? '#6ef08a' : '#6ec8f0';
    g.fillText(`S${i + 1}`, 14, y + 12);
    g.font = 'bold 52px Consolas, ui-monospace, monospace';
    const res = w.params.tesla.res[w.tesla.rangeIdx] ?? 1;
    const dec = res >= 1 ? 0 : 1;
    g.fillText(Number.isFinite(d.v) ? `${d.v.toFixed(dec).padStart(7, ' ')} µT` : '   ----', 70, y);
    const tags = d.flags.map((f) => FLAG_SHORT[f]).filter(Boolean).join(' ');
    g.font = '20px Consolas, ui-monospace, monospace';
    g.fillStyle = '#f0d36e';
    g.fillText(tags, 74, y + 58);
  }
}

/** Pantalla de la fuente: tensión y corriente de salida, consignas y modo CC/CV. */
function drawSupply(g: CanvasRenderingContext2D, w: F21World) {
  const W = 512;
  const H = 192;
  const s = w.supply;
  g.fillStyle = '#1a0d0d';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  const v = supplyVoltageF21(w);
  const cc = s.on && Math.abs(s.iOut) > 0.005 && v < s.vSet - 0.05;
  g.font = 'bold 54px Consolas, ui-monospace, monospace';
  g.fillStyle = s.on ? '#f06e6e' : '#5a3434';
  g.fillText(`${(s.on ? v : 0).toFixed(2).padStart(5, ' ')} V`, 12, 14);
  g.fillText(`${(s.on ? Math.abs(s.iOut) : 0).toFixed(2)} A`, 270, 14);
  g.font = '24px Consolas, ui-monospace, monospace';
  g.fillStyle = '#c99';
  g.fillText(`lím ${s.vSet.toFixed(1)} V`, 12, 92);
  g.fillText(`lím ${s.iSet.toFixed(2)} A`, 270, 92);
  g.font = 'bold 28px Consolas, ui-monospace, monospace';
  g.fillStyle = s.on ? (cc ? '#f0d36e' : '#6ef08a') : '#5a3434';
  g.fillText(s.on ? (cc ? 'CC' : 'CV') : 'OFF', 12, 136);
}

export { homeOf };
