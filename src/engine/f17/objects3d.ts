/**
 * Vistas 3D procedurales de F17: generador de carga con perilla y pantalla, varillas de carga y de tierra, riel del
 * banco con el sensor de fuerza (cuerpo, traba, gancho, varilla, pantalla y botones), esfera A, carro con la esfera B y
 * su índice, regla impresa con el cero en el centro de A, pantalla a tierra, pesa patrón, calibre; tablero de campo
 * cuadriculado con las fuentes, la carga de prueba en su sonda, el lápiz del electrómetro, electrómetro e interfaz de la
 * sonda; tabla con el papel conductor, electrodos con sus pinzas y cables, punta del voltímetro; fuente y multímetro.
 * Las esferas se tiñen según el signo de su carga (rojo +, azul −).
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF17`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F17Object, F17World } from '../../simulation/f17-world/types';
import { GEOF17, solidsF17, type Box, type Solid } from '../../simulation/f17-world/geometry';
import {
  chargeObj, electrometerDisplayF17, forceDisplayF17, meterDisplayF17, probeDisplayF17,
} from '../../simulation/f17-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { buttonRing, carriageDecor, dressScreen, kitFit, realizeMaterials, setDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F17Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F17Object): void;
  dispose(): void;
}

const G = GEOF17;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF17(ctx.world);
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

/** Esfera de radio unidad dentro de la caja. */
function fitSph(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.scale.set(Math.max(1e-3, (b[1] - b[0]) / 2), Math.max(1e-3, (b[5] - b[4]) / 2), Math.max(1e-3, (b[3] - b[2]) / 2));
}

type Shape = 'box' | 'cyl' | 'cylX' | 'cylY' | 'sph';
const FIT: Record<Shape, (m: THREE.Object3D, b: Box) => void> = { box: fitBox, cyl: fitCyl, cylX: fitCylX, cylY: fitCylY, sph: fitSph };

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


export function createObjVisualF(o: F17Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const brass = R3.brass;
  const copper = own(new THREE.MeshStandardMaterial({ color: 0xb06a3b, metalness: 0.7, roughness: 0.35 }));
  const alu = own(new THREE.MeshStandardMaterial({ color: 0xb9c2ca, metalness: 0.75, roughness: 0.35 }));
  const greyCase = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
  const posMat = own(new THREE.MeshStandardMaterial({ color: 0xd9553f, metalness: 0.55, roughness: 0.3 }));
  const negMat = own(new THREE.MeshStandardMaterial({ color: 0x3f74d9, metalness: 0.55, roughness: 0.3 }));
  const acrylic = own(new THREE.MeshStandardMaterial({ color: 0xe8eef2, roughness: 0.35, transparent: true, opacity: 0.85 }));
  const earth = own(new THREE.MeshStandardMaterial({ color: 0x3f9d3a, roughness: 0.5 }));
  const sphGeo = own(new THREE.SphereGeometry(1, seg, Math.max(8, seg / 2)));
  /** Color de un conductor según el signo de su carga (C). */
  const chargeMat = (q: number) => (q > 0.3e-9 ? posMat : q < -0.3e-9 ? negMat : mats.chrome);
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
  const fitS = (part: string, mat: THREE.Material, obj = id) => fit(new THREE.Mesh(sphGeo, mat), part, 'sph', obj) as THREE.Mesh;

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

  /** Botón sobre la cara superior (z = `z`): cilindro vertical. */
  const topButton = (mat: THREE.Material, x: number, y: number, z: number, r: number, d = 0.6) => {
    const m = shadowed(new THREE.Mesh(cylGeo, mat));
    m.scale.set(r, d, r);
    m.position.copy(S3(x, y, z + d / 2));
    body.add(m);
    return m;
  };
  /** Cable flexible dibujado como un tramo recto entre dos puntos de la sala. */
  const cable = (mat: THREE.Material, r = 0.18) => {
    const m = new THREE.Mesh(own(new THREE.CylinderGeometry(r, r, 1, 6)), mat);
    m.castShadow = true;
    body.add(m);
    return (a: [number, number, number], b: [number, number, number]) => stretch(m, S3(...a), S3(...b));
  };
  const blackLead = own(new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 0.6 }));
  const redLead = own(new THREE.MeshStandardMaterial({ color: 0xc23a2b, roughness: 0.6 }));
  /** Redibuja una pantalla cada `every` s (las pantallas son texturas de lienzo). */
  const throttled = (every: number, draw: (ctx: FrameCtxF) => void) => {
    let acc = every;
    return (ctx: FrameCtxF) => {
      acc += ctx.dt;
      if (acc < every) return;
      acc = 0;
      draw(ctx);
    };
  };

  let update: (ctx: FrameCtxF, ob: F17Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;
  const mid = (a: number, b: number) => (a + b) / 2;

  switch (o.kind) {
    case 'generator': {
      const Gn = G.gen;
      fitB('body', greyCase);
      const scr = screen(320, 128, Gn.x0 + 2, Gn.x0 + 20, Gn.y0, 12, 18, () => undefined);
      const knob = button(R3.plasticBlack, Gn.x1 - 7, Gn.y0, 15, 2.4, 1.4);
      extraHit('knob', () => [Gn.x1 - 10, Gn.x1 - 4, Gn.y0 - 1.6, Gn.y0, 12, 18]);
      extraHit('display', () => [Gn.x0 + 2, Gn.x0 + 20, Gn.y0 - 0.4, Gn.y0, 12, 18]);
      ringR = 18;
      const draw = throttled(0.15, (ctx) => {
        const v = ctx.world.gen.setNc;
        lcd(scr.g, 320, 128, `${v >= 0 ? '+' : ''}${v.toFixed(1)} nC`, '#13212e', v > 0 ? '#ff9a85' : v < 0 ? '#8fb6ff' : '#dfe8c8');
        scr.redraw();
      });
      update = (ctx) => {
        knob.rotation.y = (ctx.world.gen.setNc / Math.max(1, ctx.world.params.gen.maxNc)) * Math.PI * 0.75;
        draw(ctx);
      };
      break;
    }
    case 'wand': {
      fitC('rod', acrylic, 'cylX');
      const tip = shadowed(new THREE.Mesh(sphGeo, mats.chrome));
      tip.scale.setScalar(1.4);
      tip.position.copy(S3(G.wand.x1 + 1, mid(G.wand.y0, G.wand.y1), G.wand.h / 2));
      body.add(tip);
      ringR = 8;
      break;
    }
    case 'ground': {
      fitC('rod', earth, 'cylX');
      const tip = shadowed(new THREE.Mesh(sphGeo, brass));
      tip.scale.setScalar(1.2);
      tip.position.copy(S3(G.groundW.x1 + 1, mid(G.groundW.y0, G.groundW.y1), G.groundW.h / 2));
      body.add(tip);
      ringR = 8;
      break;
    }
    case 'base': {
      fitB('rail', acrylic);
      ringR = 14;
      break;
    }
    case 'forceSensor': {
      const S = G.sensor;
      fitB('body', greyCase);
      const lock = fitB('lock', red);
      fitB('hook', R3.brushedSteel);
      fitC('rod', acrylic, 'cylX');
      ringR = 10;
      // Pantalla y botones sobre el frente (y = S.y0); corren con el soporte cuando no está trabado.
      const n0 = body.children.length;
      const scr = screen(320, 192, S.x0 + 1, S.x1 - 1, S.y0, 15.5, 22.5, () => undefined);
      const BTN: Array<[string, number]> = [['plug', S.x0 + 1.4], ['zero', S.x0 + 3.6], ['cal', S.x0 + 5.8], ['range', S.x0 + 8], ['rate', S.x0 + 10.2]];
      const btn: Record<string, THREE.Mesh> = {};
      for (const [part, x] of BTN) {
        btn[part] = button(part === 'plug' ? R3.anodBlack : R3.brushedSteel, x + 0.6, S.y0, 12.5, 0.75);
        extraHit(part, (ctx) => [x - 0.4 + ctx.world.coulomb.driftCm, x + 1.6 + ctx.world.coulomb.driftCm, S.y0 - 1.2, S.y0, 11.2, 13.8]);
      }
      extraHit('display', (ctx) => [S.x0 + 1 + ctx.world.coulomb.driftCm, S.x1 - 1 + ctx.world.coulomb.driftCm, S.y0 - 0.4, S.y0, 15.5, 22.5]);
      const front = new THREE.Group();
      for (const c of body.children.slice(n0)) front.add(c);
      body.add(front);
      const draw = throttled(0.12, (ctx) => {
        drawForce(scr.g, 320, 192, ctx.world);
        scr.redraw();
      });
      update = (ctx) => {
        const w = ctx.world;
        lock.material = w.force.secured ? green : red;
        btn.plug.material = w.force.connected ? green : R3.anodBlack;
        btn.zero.material = w.force.zeroed ? (w.force.zeroLoaded ? brass : green) : R3.brushedSteel;
        btn.cal.material = w.force.calibrated ? green : R3.brushedSteel;
        front.position.x = w.coulomb.driftCm;
        draw(ctx);
      };
      break;
    }
    case 'sphere': {
      const ball = fitS('ball', mats.chrome);
      ringR = 3;
      update = (ctx) => {
        ball.material = chargeMat(ctx.world.q.A);
      };
      break;
    }
    case 'carriage': {
      setDecor(fitB('carriage', alu), carriageDecor(q), 0.4);
      fitC('post', acrylic);
      const ball = fitS('ball', mats.chrome);
      fitB('arm', alu);
      fitB('index', red);
      ringR = 5;
      update = (ctx) => {
        ball.material = chargeMat(ctx.world.q.B);
      };
      break;
    }
    case 'ruler': {
      const R = G.ruler;
      fitB('scale', mats.wood);
      // Escala impresa: cero en el centro de la esfera A en reposo, milímetros, números cada centímetro.
      const s = canvasTex(4096, 128, (g) => drawScale(g, 4096, 128, R.x1 - R.x0, G.xA0 - R.x0, -4, R.x1 - G.xA0));
      own(s.tex);
      const strip = new THREE.Mesh(own(new THREE.PlaneGeometry(R.x1 - R.x0, R.y1 - R.y0)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.8 })));
      strip.rotation.x = -Math.PI / 2;
      strip.position.copy(S3(mid(R.x0, R.x1), mid(R.y0, R.y1), R.h + 0.02));
      strip.receiveShadow = true;
      body.add(strip);
      ringR = 12;
      break;
    }
    case 'caliper': {
      fitB('body', R3.brushedSteel);
      ringR = 8;
      break;
    }
    case 'shield': {
      fitB('plate', copper);
      ringR = 7;
      break;
    }
    case 'calMass': {
      fitC('mass', brass);
      ringR = 3;
      break;
    }
    case 'board': {
      const B = G.board;
      fitB('plate', mats.enamel);
      // Grilla impresa del tablero: líneas cada 1 cm, más marcadas cada 5 cm, números cada 10 cm.
      const s = canvasTex(1000, 720, (g) => drawGrid(g, 1000, 720, B.w, B.d, 1, 5, 10, '#ffffff', '#c8d2da', '#7d8c99'));
      own(s.tex);
      const plane = new THREE.Mesh(own(new THREE.PlaneGeometry(B.w, B.d)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.7 })));
      plane.rotation.x = -Math.PI / 2;
      plane.position.copy(S3(mid(B.x0, B.x1), mid(B.y0, B.y1), B.h + 0.02));
      plane.receiveShadow = true;
      body.add(plane);
      ringR = 26;
      break;
    }
    case 'bead': {
      fitC('post', acrylic);
      const ball = fitS('ball', mats.chrome);
      ringR = 3;
      update = (ctx) => {
        ball.material = chargeMat(ctx.world.q[id as 'c1' | 'c2' | 'c3']);
      };
      break;
    }
    case 'probe': {
      fitB('base', R3.anodBlack);
      fitC('mast', acrylic);
      const ball = fitS('ball', mats.chrome);
      ringR = 3;
      update = (ctx) => {
        ball.material = chargeMat(ctx.world.q.probe);
      };
      break;
    }
    case 'vprobe': {
      fitC('pen', mats.plasticYellow);
      ringR = 2;
      break;
    }
    case 'electrometer': {
      const E = G.electrometer;
      fitB('body', greyCase);
      const scr = screen(320, 128, E.x0 + 2, E.x0 + 16, E.y0, 7.5, 12.5, () => undefined);
      const gnd = button(earth, E.x1 - 3, E.y0, 10, 1.2);
      button(R3.brushedSteel, E.x1 - 3, E.y0, 5.5, 1.2);
      extraHit('ground', () => [E.x1 - 4.6, E.x1 - 1.4, E.y0 - 1.2, E.y0, 8.4, 11.6]);
      extraHit('read', () => [E.x1 - 4.6, E.x1 - 1.4, E.y0 - 1.2, E.y0, 3.9, 7.1]);
      ringR = 14;
      const draw = throttled(0.15, (ctx) => {
        const w = ctx.world;
        lcd(scr.g, 320, 128, `${electrometerDisplayF17(w).toFixed(0)} V`, '#13212e', w.electrometer.grounded ? '#dfe8c8' : '#f0d36e');
        scr.redraw();
      });
      update = (ctx) => {
        gnd.material = ctx.world.electrometer.grounded ? green : earth;
        draw(ctx);
      };
      break;
    }
    case 'probeMeter': {
      const P = G.probeMeter;
      fitB('body', greyCase);
      const scr = screen(320, 192, P.x0 + 1, P.x1 - 1, P.y0, 6, 11.5, () => undefined);
      const BTN: Array<[string, number]> = [['plug', P.x0 + 2], ['zero', P.x0 + 6], ['readX', P.x0 + 10], ['readY', P.x0 + 14]];
      const btn: Record<string, THREE.Mesh> = {};
      for (const [part, x] of BTN) {
        btn[part] = button(part === 'plug' ? R3.anodBlack : R3.brushedSteel, x, P.y0, 3.2, 1.1);
        extraHit(part, () => [x - 1.5, x + 1.5, P.y0 - 1.2, P.y0, 1.7, 4.7]);
      }
      ringR = 11;
      const draw = throttled(0.15, (ctx) => {
        drawProbe(scr.g, 320, 192, ctx.world);
        scr.redraw();
      });
      update = (ctx) => {
        const s = ctx.world.probeSensor;
        btn.plug.material = s.connected ? green : R3.anodBlack;
        btn.zero.material = s.zeroed ? (s.zeroLoaded ? brass : green) : R3.brushedSteel;
        draw(ctx);
      };
      break;
    }
    case 'paper': {
      const Pb = G.paperBoard;
      const Pp = G.paper;
      fitB('board', mats.wood);
      // Papel conductor negro con su cuadrícula de coordenadas y las marcas de los puntos medidos.
      const s = canvasTex(1000, 700, () => undefined);
      own(s.tex);
      const sheet = new THREE.Mesh(own(new THREE.PlaneGeometry(Pp.w, Pp.h)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.9 })));
      sheet.rotation.x = -Math.PI / 2;
      sheet.position.copy(S3(Pp.x0 + Pp.w / 2, Pp.y0 + Pp.h / 2, Pb.h + 0.02));
      sheet.receiveShadow = true;
      body.add(sheet);
      ringR = 30;
      let key = '';
      update = (ctx) => {
        const w = ctx.world;
        const marks = w.readingOrder.map((rid) => w.readings[rid]).filter((r) => r.kind === 'voltage' && r.setup?.paperVersion === w.paper.version && Number.isFinite(r.value));
        const k = `${w.paper.version}|${marks.length}`;
        if (k === key) return;
        key = k;
        drawPaper(s.g, 1000, 700, Pp.w, Pp.h, marks.map((r) => ({ px: r.px ?? NaN, py: r.py ?? NaN, v: r.value })));
        s.redraw();
      };
      break;
    }
    case 'electrode': {
      const eid = id as 'elecL' | 'elecR';
      const pin = fitB('pin', copper);
      const clip = shadowed(new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(unitBox, R3.anodBlack));
      body.add(clip);
      const clipBox = (w: F17World): Box => {
        const e = w.paper.elec[eid];
        const x = G.paper.x0 + e.px;
        const y = G.paper.y0 + e.py + (w.paper.kind === 'bar' ? G.electrode.barHalfL - 1.5 : 0);
        const z = G.paperBoard.h + (w.paper.kind === 'bar' ? G.electrode.barH : G.electrode.pinH);
        return [x - 1, x + 1, y - 1, y + 1, z, z + 1.6];
      };
      extraHit('clip', (ctx) => clipBox(ctx.world));
      const lead = cable(blackLead);
      const leadMesh = body.children[body.children.length - 1] as THREE.Mesh;
      const Sp = G.supply;
      ringR = 3;
      update = (ctx) => {
        const w = ctx.world;
        const c = clipBox(w);
        fitBox(clip, c);
        const t = w.supply.wires[eid];
        clip.material = t === '+' ? redLead : t === '-' ? blackLead : R3.brushedSteel;
        pin.material = copper;
        leadMesh.visible = !!t;
        if (t) {
          const x = t === '+' ? Sp.x1 - 9 : Sp.x1 - 4;
          lead([mid(c[0], c[1]), mid(c[2], c[3]), c[5]], [x, Sp.y0 - 0.5, 4]);
          leadMesh.material = t === '+' ? redLead : blackLead;
        }
      };
      break;
    }
    case 'tip': {
      fitC('pen', redLead);
      const lead = cable(redLead, 0.14);
      const M = G.meter;
      ringR = 2;
      update = (_ctx, _ob, at) => {
        const b = at('tip01', 'pen');
        if (b) lead([mid(b[0], b[1]), mid(b[2], b[3]), b[5]], [M.x0 + 4, M.y0 - 0.5, 2.5]);
      };
      break;
    }
    case 'supply': {
      const Sp = G.supply;
      fitB('body', greyCase);
      const scr = screen(320, 128, Sp.x0 + 2, Sp.x0 + 18, Sp.y0, 9, 14, () => undefined);
      const pw = button(red, Sp.x0 + 4, Sp.y0, 4, 1.4);
      const knob = button(R3.plasticBlack, Sp.x1 - 6, Sp.y0, 11.5, 2.2, 1.4);
      button(redLead, Sp.x1 - 9, Sp.y0, 4, 0.9, 1);
      button(blackLead, Sp.x1 - 4, Sp.y0, 4, 0.9, 1);
      extraHit('power', () => [Sp.x0 + 2.2, Sp.x0 + 5.8, Sp.y0 - 1.4, Sp.y0, 2.2, 5.8]);
      extraHit('knob', () => [Sp.x1 - 9, Sp.x1 - 3, Sp.y0 - 1.6, Sp.y0, 8.5, 14.5]);
      extraHit('display', () => [Sp.x0 + 2, Sp.x0 + 18, Sp.y0 - 0.4, Sp.y0, 9, 14]);
      ringR = 18;
      const draw = throttled(0.15, (ctx) => {
        const w = ctx.world;
        lcd(scr.g, 320, 128, `${w.supply.setV.toFixed(2)} V`, '#13212e', w.supply.on ? '#7ef0a0' : '#4d6355');
        scr.redraw();
      });
      update = (ctx) => {
        const w = ctx.world;
        pw.material = w.supply.on ? green : red;
        knob.rotation.y = (w.supply.setV / Math.max(1, w.params.supply.maxV)) * Math.PI * 1.5;
        draw(ctx);
      };
      break;
    }
    case 'meter': {
      const M = G.meter;
      fitB('body', mats.plasticYellow);
      const scr = screen(320, 128, M.x0 + 2, M.x1 - 2, M.y0, 1.5, 6, () => undefined);
      const TOP: Array<[string, number]> = [['mode', M.x0 + 4], ['com', M.x0 + 9], ['zero', M.x0 + 14]];
      const btn: Record<string, THREE.Mesh> = {};
      for (const [part, x] of TOP) {
        btn[part] = topButton(part === 'com' ? blackLead : R3.plasticBlack, x, M.y0 + 4, M.h, 1.4);
        extraHit(part, () => [x - 1.8, x + 1.8, M.y0 + 2.2, M.y0 + 5.8, M.h, M.h + 1.6]);
      }
      extraHit('display', () => [M.x0 + 2, M.x1 - 2, M.y0 - 0.4, M.y0, 1.5, 6]);
      const com = cable(blackLead, 0.14);
      const comMesh = body.children[body.children.length - 1] as THREE.Mesh;
      ringR = 14;
      const draw = throttled(0.12, (ctx) => {
        const w = ctx.world;
        const v = meterDisplayF17(w);
        lcd(scr.g, 320, 128, w.meter.mode === 'A' ? 'A  ----' : Number.isFinite(v) ? `${v.toFixed(2)} V` : '--.-- V', '#c9d3b0', '#1b2410');
        scr.redraw();
      });
      update = (ctx) => {
        const w = ctx.world;
        btn.mode.material = w.meter.mode === 'A' ? red : R3.plasticBlack;
        btn.zero.material = w.meter.zeroed ? green : R3.plasticBlack;
        comMesh.visible = !!w.meter.com;
        if (w.meter.com) {
          const e = w.paper.elec[w.meter.com];
          com([M.x0 + 9, M.y0 + 4, M.h + 0.6], [G.paper.x0 + e.px + 1.2, G.paper.y0 + e.py, G.paperBoard.h + 2]);
        }
        draw(ctx);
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
        const h = homeOf(id);
        return { x: ob.pose.x - h.x, y: ob.pose.y - h.y, z: ob.pose.z };
      })() : null;
      body.position.set(shift?.x ?? 0, shift?.z ?? 0, -(shift?.y ?? 0));
      for (const f of fitted) {
        const b = at(f.obj, f.part);
        f.mesh.visible = !!b;
        if (b && !kitFit(f, b, q, unitBox)) FIT[f.shape](f.mesh, b);
      }
      let n = 0;
      for (const s of all) {
        if (s.obj !== id) continue;
        const b = shift ? ([s.b[0] + shift.x, s.b[1] + shift.x, s.b[2] + shift.y, s.b[3] + shift.y, s.b[4] + shift.z, s.b[5] + shift.z] as Box) : s.b;
        // Piezas finas (varillas, puntas, lápices): el colisionador se agranda un poco para tomarlas con el puntero.
        const thin = Math.min(b[1] - b[0], b[3] - b[2]) < 1.6;
        fitBox(hitFor(n++, s.part), thin ? [b[0] - 0.6, b[1] + 0.6, b[2] - 0.6, b[3] + 0.6, b[4], b[5] + 0.4] : b);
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

/** Pantalla simple: fondo y un valor centrado. */
function lcd(g: CanvasRenderingContext2D, W: number, H: number, text: string, bg: string, fg: string) {
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = fg;
  g.font = `bold ${Math.round(H * 0.45)}px Consolas, ui-monospace, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, H / 2 + 2);
}

/** Escala impresa: `lenCm` de largo total, cero a `zeroCm` del borde izquierdo, marcas de mm de `from` a `to` cm. */
function drawScale(g: CanvasRenderingContext2D, W: number, H: number, lenCm: number, zeroCm: number, from: number, to: number) {
  g.fillStyle = '#f6f1dc';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'bottom';
  g.font = `bold ${Math.round(H * 0.4)}px sans-serif`;
  const px = W / lenCm;
  for (let mm = Math.round(from * 10); mm <= to * 10; mm++) {
    const x = (zeroCm + mm / 10) * px;
    if (x < 0 || x > W) continue;
    const cm = mm % 10 === 0;
    const half = mm % 5 === 0;
    const len = cm ? H * 0.42 : half ? H * 0.28 : H * 0.16;
    g.lineWidth = cm ? 3 : half ? 2 : 1;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, len);
    g.stroke();
    if (cm && (mm / 10) % 5 === 0) g.fillText(String(mm / 10), x, H - 4);
  }
}

/** Cuadrícula impresa (tablero o papel): líneas finas cada `fine` cm, marcadas cada `major` cm, números cada `label` cm. */
function drawGrid(g: CanvasRenderingContext2D, W: number, H: number, wCm: number, hCm: number, fine: number, major: number, label: number, bg: string, fg: string, strong: string) {
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  const sx = W / wCm;
  const sy = H / hCm;
  g.font = `bold ${Math.round(sx * 1.1)}px sans-serif`;
  g.fillStyle = strong;
  g.textBaseline = 'top';
  g.textAlign = 'left';
  for (let x = 0; x <= wCm + 1e-9; x += fine) {
    const isMajor = Math.abs(x / major - Math.round(x / major)) < 1e-6;
    g.strokeStyle = isMajor ? strong : fg;
    g.lineWidth = isMajor ? 2 : 1;
    g.beginPath();
    g.moveTo(x * sx, 0);
    g.lineTo(x * sx, H);
    g.stroke();
    if (Math.abs(x / label - Math.round(x / label)) < 1e-6) g.fillText(String(x), x * sx + 3, H - sx * 1.4);
  }
  for (let y = 0; y <= hCm + 1e-9; y += fine) {
    const isMajor = Math.abs(y / major - Math.round(y / major)) < 1e-6;
    g.strokeStyle = isMajor ? strong : fg;
    g.lineWidth = isMajor ? 2 : 1;
    // El eje y del tablero crece hacia el fondo (hacia arriba en la textura).
    g.beginPath();
    g.moveTo(0, H - y * sy);
    g.lineTo(W, H - y * sy);
    g.stroke();
    if (y > 0 && Math.abs(y / label - Math.round(y / label)) < 1e-6) g.fillText(String(y), 3, H - y * sy + 3);
  }
}

/** Papel conductor: negro con cuadrícula de 2,5 cm y las marcas de los puntos medidos con su tensión. */
function drawPaper(g: CanvasRenderingContext2D, W: number, H: number, wCm: number, hCm: number, marks: Array<{ px: number; py: number; v: number }>) {
  drawGrid(g, W, H, wCm, hCm, 2.5, 5, 10, '#1d1f22', '#3a3f46', '#6d7682');
  const sx = W / wCm;
  const sy = H / hCm;
  g.font = `bold ${Math.round(sx * 1.2)}px Consolas, ui-monospace, monospace`;
  g.textAlign = 'left';
  g.textBaseline = 'bottom';
  for (const m of marks) {
    if (!Number.isFinite(m.px) || !Number.isFinite(m.py)) continue;
    const x = m.px * sx;
    const y = H - m.py * sy;
    g.fillStyle = '#ffe066';
    g.beginPath();
    g.arc(x, y, sx * 0.35, 0, Math.PI * 2);
    g.fill();
    g.fillText(m.v.toFixed(2), x + sx * 0.5, y - sx * 0.2);
  }
}

/** Pantalla del sensor de fuerza: fuerza (mN), rango, tasa y estado de cero, calibración e inclinación. */
function drawForce(g: CanvasRenderingContext2D, W: number, H: number, w: F17World) {
  const f = w.force;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  const d = forceDisplayF17(w);
  const res = w.params.force.res[f.rangeIdx] ?? w.params.force.res[0];
  const dec = Math.max(0, Math.round(-Math.log10(res * 1000)));
  g.font = 'bold 50px Consolas, ui-monospace, monospace';
  g.fillStyle = f.connected ? '#6ef08a' : '#3d5c47';
  g.fillText(f.connected && Number.isFinite(d) ? `${(d * 1000).toFixed(dec)} mN` : '---- mN', 12, 14);
  g.font = 'bold 24px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  const range = w.params.force.ranges[f.rangeIdx] ?? w.params.force.ranges[0];
  g.fillText(`±${(range * 1000).toFixed(1)} mN · ${f.rateHz} Hz · ${f.tiltDeg.toFixed(1)}°`, 12, 86);
  g.fillStyle = f.zeroed && !f.zeroLoaded ? '#6ef08a' : '#f0d36e';
  g.fillText(f.zeroed ? (f.zeroLoaded ? 'CERO CARGADO' : 'CERO OK') : 'SIN CERO', 12, 126);
  g.fillStyle = f.calibrated ? '#6ef08a' : '#f0d36e';
  g.fillText(f.calibrated ? 'CAL OK' : 'SIN CAL', 200, 126);
  if (f.knocked) {
    g.fillStyle = '#ff6a5a';
    g.fillText('GOLPE', 12, 158);
  }
}

/** Pantalla de la interfaz de la sonda: componentes Fx y Fy (mN). */
function drawProbe(g: CanvasRenderingContext2D, W: number, H: number, w: F17World) {
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  const s = w.probeSensor;
  const d = probeDisplayF17(w);
  g.font = 'bold 40px Consolas, ui-monospace, monospace';
  g.fillStyle = s.connected ? '#6ec8f0' : '#3d5c47';
  const f = (v: number) => (Number.isFinite(v) ? `${(v * 1000).toFixed(4)}` : '------');
  g.fillText(`Fx ${f(d.fx)}`, 12, 14);
  g.fillText(`Fy ${f(d.fy)}`, 12, 70);
  g.font = 'bold 22px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  g.fillText(`mN · q ${(w.q.probe * 1e9).toFixed(1)} nC`, 12, 130);
  g.fillStyle = s.zeroed && !s.zeroLoaded ? '#6ef08a' : '#f0d36e';
  g.fillText(s.zeroed ? 'CERO OK' : 'SIN CERO', 12, 160);
}

export { homeOf, chargeObj };
