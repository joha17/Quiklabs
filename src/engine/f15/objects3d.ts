/**
 * Vistas 3D procedurales de F15: excitador con palanca y abrazadera, cuerda (un tramo por segmento, sigue el
 * desplazamiento real del dominio), tensor con dinamómetro, perilla, poste, base y traba, regla impresa y riel con los
 * dos sensores (carro, brazo, cabezal, índice), bloque patrón, balanza con la muestra, carrete, generador y registrador
 * con pantallas y botones, tubo transparente con altavoz, micrófono en su varilla, tapa, manga calefactora y
 * termómetro, diapasones sobre sus cajas con el jinete, micrófono de las pulsaciones y mazo.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF15`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F15Object, F15World } from '../../simulation/f15-world/types';
import { GEOF15, solidsF15, type Box, type Solid } from '../../simulation/f15-world/geometry';
import {
  balanceDisplayF15, channelF15, dynDisplayF15, forkAmpF15, recordingF15, sensorDisplayF15, thermoDisplayF15,
} from '../../simulation/f15-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { buttonRing, carriageDecor, dressScreen, kitFit, railDecor, realizeMaterials, resonatorDecor, setDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F15Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F15Object): void;
  dispose(): void;
}

const G = GEOF15;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF15(ctx.world);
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


/** Botones del registrador sobre su frente: [parte, x0, rótulo]. Tomas sobre la tapa: [parte, x]. */
const LOGGER_BTNS: Array<[string, number, string]> = [
  ['rec', 94, 'REC'], ['trig', 98.6, 'TRIG'], ['rate', 103.2, 'Hz'], ['range', 107.8, 'RNG'], ['gain', 112.4, 'GAIN'], ['input', 117, 'IN'], ['zero', 121.6, '0'],
];
const LOGGER_PLUGS: Array<[string, number]> = [['plugS1', 98], ['plugS2', 106], ['plugM1', 114], ['plugM2', 122]];

export function createObjVisualF(o: F15Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const heaterMat = own(new THREE.MeshStandardMaterial({ color: 0x8a4b2a, roughness: 0.6 }));
  const wireMat = own(new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.9, roughness: 0.25 }));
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

  let update: (ctx: FrameCtxF, ob: F15Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;
  const T = G.tube;

  switch (o.kind) {
    case 'exciter': {
      fitB('body', mats.plasticBlue);
      fitB('lever', red);
      fitB('arm', R3.brushedSteel);
      fitB('clamp', R3.anodBlack);
      ringR = 12;
      break;
    }
    case 'string': {
      // Un tramo de alambre por segmento del dominio (radio visual mayor que el real para que se vea).
      const N = _w0.string.y.length - 1;
      const geo = own(new THREE.CylinderGeometry(0.09, 0.09, 1, 6));
      const parts: THREE.Mesh[] = [];
      for (let i = 0; i < N; i++) {
        const m = new THREE.Mesh(geo, wireMat);
        m.castShadow = true;
        body.add(m);
        parts.push(m);
      }
      const coil = fitC('coil', wireMat, 'cyl');
      const dx = G.len / N;
      ringR = 8;
      update = (ctx) => {
        const s = ctx.world.string;
        const on = s.mounted && !s.snapped;
        coil.visible = !on;
        for (let i = 0; i < N; i++) {
          const m = parts[i];
          m.visible = on;
          if (!on) continue;
          // Exageración visual ×1: la cuerda se dibuja en su lugar real (mm de desplazamiento → cm de la sala).
          const a = S3(G.x0 + i * dx, G.axisY, G.axisZ + s.y[i] * 100);
          const b = S3(G.x0 + (i + 1) * dx, G.axisY, G.axisZ + s.y[i + 1] * 100);
          stretch(m, a, b);
        }
      };
      break;
    }
    case 'support': {
      fitB('post', R3.anodBlack);
      fitB('base', R3.anodBlack);
      fitC('knob', R3.plasticBlack, 'cylX');
      fitC('screw', R3.brushedSteel, 'cylX');
      fitB('clamp', R3.brushedSteel);
      fitC('rod', mats.chrome, 'cyl');
      const lock = fitB('lock', red);
      ringR = 12;
      update = (ctx) => {
        lock.material = ctx.world.support.secured ? green : red;
      };
      break;
    }
    case 'dynamometer': {
      fitC('body', mats.plasticYellow, 'cylX');
      const F = G.far;
      const scr = screen(256, 96, F.dyn0 + 2, F.dyn1 - 2, G.axisY - F.dynR, G.axisZ - 1, G.axisZ + 1, () => undefined);
      let acc = 1;
      ringR = 7;
      update = (ctx) => {
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        lcd(scr.g, 256, 96, ctx.world.string.mounted ? `${dynDisplayF15(ctx.world).toFixed(1)} N` : '-.- N', '#13212e', '#dfe8c8');
        scr.redraw();
      };
      break;
    }
    case 'ruler': {
      const R = G.ruler;
      fitB('scale', mats.wood);
      fitB('railBeam', alu);
      fitB('postL', alu);
      fitB('postR', alu);
      // Escala impresa: cero en la abrazadera del excitador, milímetros, números cada 10 cm.
      const s = canvasTex(4096, 128, (g) => drawScale(g, 4096, 128, R.x1 - R.x0, G.x0 - R.x0, 0, 200));
      own(s.tex);
      const strip = new THREE.Mesh(own(new THREE.PlaneGeometry(R.x1 - R.x0, R.y1 - R.y0)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.8 })));
      strip.rotation.x = -Math.PI / 2;
      strip.position.copy(S3((R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2, R.h + 0.02));
      strip.receiveShadow = true;
      body.add(strip);
      ringR = 14;
      break;
    }
    case 'sensor': {
      setDecor(fitB('carriage', alu), carriageDecor(q), 0.4);
      fitB('arm', alu);
      const head = fitB('head', R3.plasticBlack);
      fitB('index', red);
      ringR = 4;
      const sid = id === 'sens1' ? 's1' : 's2';
      update = (ctx) => {
        const s = ctx.world.sensors[sid];
        head.material = s.knocked ? red : R3.plasticBlack;
      };
      break;
    }
    case 'gauge': {
      fitB('block', brass);
      fitB('post', R3.anodBlack);
      ringR = 4;
      break;
    }
    case 'balance': {
      fitB('body', mats.enamel);
      fitC('pan', R3.brushedSteel);
      const B = G.balance;
      const scr = screen(256, 96, B.x0 + 4, B.x1 - 4, B.y0, 1.2, B.h - 1.2, () => undefined);
      let acc = 1;
      ringR = 14;
      update = (ctx) => {
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        lcd(scr.g, 256, 96, `${balanceDisplayF15(ctx.world).toFixed(2)} g`, '#0f2a1a', '#7ef0a0');
        scr.redraw();
      };
      break;
    }
    case 'spool': {
      fitC('reel', mats.wood);
      fitB('sample', copper);
      ringR = 7;
      break;
    }
    case 'generator': {
      const Gn = G.generator;
      fitB('body', greyCase);
      const scr = screen(384, 160, Gn.x0 + 2, Gn.x0 + 20, Gn.y0, 16, 23, () => undefined);
      const pw = button(red, Gn.x0 + 5, Gn.y0, 13.5, 1.2);
      const kf = button(R3.plasticBlack, Gn.x1 - 7, Gn.y0, 21, 2.2, 1.4);
      const ka = button(R3.plasticBlack, Gn.x1 - 7, Gn.y0, 15.5, 2.2, 1.4);
      extraHit('power', () => [Gn.x0 + 3.5, Gn.x0 + 6.5, Gn.y0 - 1, Gn.y0, 12, 15]);
      extraHit('freq', () => [Gn.x1 - 9.5, Gn.x1 - 4.5, Gn.y0 - 1.5, Gn.y0, 18.5, 23.5]);
      extraHit('amp', () => [Gn.x1 - 9.5, Gn.x1 - 4.5, Gn.y0 - 1.5, Gn.y0, 13, 18]);
      extraHit('display', () => [Gn.x0 + 2, Gn.x0 + 20, Gn.y0 - 0.4, Gn.y0, 16, 23]);
      let acc = 1;
      ringR = 18;
      update = (ctx) => {
        const e = ctx.world.exciter;
        pw.material = e.on ? green : red;
        kf.rotation.y = (e.freqHz / Math.max(1, ctx.world.params.freqMax)) * Math.PI * 1.5;
        ka.rotation.y = (e.ampMm / Math.max(0.01, ctx.world.params.ampMaxMm)) * Math.PI * 1.5;
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        drawGenerator(scr.g, ctx.world);
        scr.redraw();
      };
      break;
    }
    case 'logger': {
      const Lg = G.logger;
      fitB('body', R3.plasticBlack);
      const scr = screen(512, 320, Lg.x0 + 2, Lg.x1 - 2, Lg.y0, 17, 26.4, () => undefined);
      const btn: Record<string, THREE.Mesh> = {};
      for (const [part, x] of LOGGER_BTNS) {
        btn[part] = button(part === 'rec' ? red : R3.brushedSteel, x + 1.6, Lg.y0, 14, 1.3);
        extraHit(part, () => [x + 0.2, x + 3, Lg.y0 - 1, Lg.y0, 12.6, 15.4]);
      }
      const plugs: Record<string, THREE.Mesh> = {};
      for (const [part, x] of LOGGER_PLUGS) {
        const m = shadowed(new THREE.Mesh(cylGeo, R3.anodBlack));
        m.scale.set(1.1, 1.2, 1.1);
        m.position.copy(S3(x, Lg.y1 - 4, Lg.h + 0.6));
        body.add(m);
        plugs[part] = m;
        extraHit(part, () => [x - 1.6, x + 1.6, Lg.y1 - 5.6, Lg.y1 - 2.4, Lg.h, Lg.h + 2.4]);
      }
      let acc = 1;
      ringR = 20;
      update = (ctx) => {
        const w = ctx.world;
        const on: Record<string, boolean> = {
          plugS1: w.sensors.s1.connected, plugS2: w.sensors.s2.connected, plugM1: w.mics.mic1.connected, plugM2: w.mics.mic2.connected,
        };
        for (const [part] of LOGGER_PLUGS) plugs[part].material = on[part] ? green : R3.anodBlack;
        btn.trig.material = w.logger.trigger ? green : R3.brushedSteel;
        btn.rec.material = recordingF15(w) ? green : red;
        acc += ctx.dt;
        if (acc < 0.1) return;
        acc = 0;
        drawLogger(scr.g, w);
        scr.redraw();
      };
      break;
    }
    case 'tube': {
      fitC('body', mats.glass, 'cylX');
      for (const cx of T.cradle) fitB(`cradle${cx}`, mats.wood);
      // Escala impresa sobre la mesada, delante del tubo: cero en la boca izquierda.
      const L = T.x1 - T.x0;
      const s = canvasTex(4096, 128, (g) => drawScale(g, 4096, 128, L + 20, 0, 0, L + 20));
      own(s.tex);
      const strip = new THREE.Mesh(own(new THREE.PlaneGeometry(L + 20, 3)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.8 })));
      strip.rotation.x = -Math.PI / 2;
      strip.position.copy(S3(T.x0 + (L + 20) / 2, T.y - T.r - 3, 0.05));
      body.add(strip);
      ringR = 16;
      break;
    }
    case 'speaker': {
      if (id === 'speaker01') {
        setDecor(fitB('rail', alu), railDecor(q), 0.3);
        fitB('box', R3.plasticBlack);
        const cone = shadowed(new THREE.Mesh(own(new THREE.CircleGeometry(4.5, seg)), R3.anodBlack));
        cone.rotation.y = Math.PI / 2;
        // Aro de la rejilla alrededor del cono.
        const rim = new THREE.Mesh(own(new THREE.TorusGeometry(4.6, 0.35, 10, seg * 2)), R3.brushedSteel);
        cone.add(rim);
        body.add(cone);
        ringR = 10;
        update = (_ctx, _ob, at) => {
          const b = at('speaker01', 'box');
          if (b) cone.position.copy(S3(b[1] + 0.05, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2 + 1));
        };
      }
      break;
    }
    case 'mic': {
      if (id === 'mic01') {
        fitC('capsule', R3.brushedSteel, 'cylX');
        fitC('rod', mats.chrome, 'cylX');
        fitB('holder', R3.anodBlack);
        ringR = 5;
      } else {
        fitC('stand', R3.plasticBlack);
        fitC('capsule', R3.brushedSteel);
        ringR = 5;
      }
      break;
    }
    case 'cap': {
      fitC('cap', R3.plasticBlack, 'cylX');
      ringR = 6;
      break;
    }
    case 'heater': {
      fitC('sleeve', heaterMat, 'cylX');
      const box = fitB('box', greyCase);
      const Hb = G.heater.box;
      const led = button(red, Hb.x0 + 3, Hb.y0, 3, 0.8, 0.5);
      ringR = 10;
      update = (ctx) => {
        led.material = ctx.world.tube.heaterOn ? green : red;
        void box;
      };
      break;
    }
    case 'thermometer': {
      fitB('display', mats.enamel);
      const Th = G.thermo;
      const z0 = T.z + T.r + G.heater.t + 0.1;
      const scr = screen(256, 112, Th.x0 + 0.6, Th.x1 - 0.6, Th.y0, z0 + 0.8, z0 + Th.h - 0.8, () => undefined);
      let acc = 1;
      ringR = 6;
      update = (ctx) => {
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        lcd(scr.g, 256, 112, ctx.world.thermo.connected ? `${thermoDisplayF15(ctx.world).toFixed(1)} °C` : '--.- °C', '#13212e', '#dfe8c8');
        scr.redraw();
      };
      break;
    }
    case 'fork': {
      setDecor(fitB('box', mats.wood), resonatorDecor(q), 0.35);
      // Dos ramas dentro de la caja de las ramas del dominio, que vibran con la amplitud del diapasón.
      const pa = shadowed(new THREE.Mesh(unitBox, R3.brushedSteel));
      const pb = shadowed(new THREE.Mesh(unitBox, R3.brushedSteel));
      body.add(pa, pb);
      const rider = id === 'fork2' ? shadowed(new THREE.Mesh(unitBox, brass)) : null;
      if (rider) body.add(rider);
      const riderBox = (w: F15World): Box | null => {
        const b = solidsF15(w).find((s) => s.obj === id && s.part === 'prongs')?.b;
        if (!b) return null;
        const z = b[5] - 2 - (w.forks.riderMm / Math.max(1, w.params.forks.riderMaxMm)) * (G.forks.prongH - 5);
        return [b[0] - 0.4, b[0] + 1.2, b[2] - 0.4, b[3] + 0.4, z - 0.8, z + 0.8];
      };
      if (rider) extraHit('rider', (ctx) => riderBox(ctx.world));
      ringR = 9;
      update = (ctx, _ob, at) => {
        const b = at(id, 'prongs');
        if (!b) return;
        const w = ctx.world;
        const f = w.forks[id as 'fork1' | 'fork2'];
        const amp = ctx.reducedMotion ? 0 : Math.min(1, forkAmpF15(w, f)) * 0.12 * Math.sin(ctx.t * 60);
        const t = 0.6;
        fitBox(pa, [b[0] - amp, b[0] + t - amp, b[2], b[3], b[4], b[5]]);
        fitBox(pb, [b[1] - t + amp, b[1] + amp, b[2], b[3], b[4], b[5]]);
        if (rider) {
          const r = riderBox(w);
          if (r) fitBox(rider, r);
        }
      };
      break;
    }
    case 'mallet': {
      fitB('body', mats.rubberRed);
      ringR = 6;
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

/** Escala impresa: `lenCm` de largo total, cero a `zeroCm` del borde izquierdo, marcas de mm de `from` a `to` cm. */
function drawScale(g: CanvasRenderingContext2D, W: number, H: number, lenCm: number, zeroCm: number, from: number, to: number) {
  g.fillStyle = '#f6f1dc';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'bottom';
  g.font = `bold ${Math.round(H * 0.42)}px sans-serif`;
  const px = W / lenCm;
  for (let mm = from * 10; mm <= to * 10; mm++) {
    const x = (zeroCm + mm / 10) * px;
    if (x < 0 || x > W) continue;
    const major = mm % 100 === 0;
    const cm = mm % 10 === 0;
    const half = mm % 5 === 0;
    const len = major ? H * 0.5 : cm ? H * 0.34 : half ? H * 0.24 : H * 0.14;
    g.lineWidth = major ? 3 : cm ? 2 : 1;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, len);
    g.stroke();
    if (major) g.fillText(String(mm / 10), x, H - 4);
  }
}

/** Pantalla del generador: frecuencia, amplitud y estado. */
function drawGenerator(g: CanvasRenderingContext2D, w: F15World) {
  const W = 384;
  const H = 160;
  const e = w.exciter;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.font = 'bold 44px Consolas, ui-monospace, monospace';
  g.fillStyle = e.on ? '#6ef08a' : '#3d5c47';
  g.fillText(`${e.freqHz.toFixed(1)} Hz`, 14, 12);
  g.font = 'bold 34px Consolas, ui-monospace, monospace';
  g.fillText(`${e.ampMm.toFixed(2)} mm`, 14, 66);
  g.font = '24px Consolas, ui-monospace, monospace';
  g.fillStyle = e.on ? '#f0d36e' : '#59665e';
  g.fillText(e.on ? 'SALIDA ON' : 'SALIDA OFF', 14, 116);
}

const CH_COLOR: Record<string, string> = { s1: '#6ef08a', s2: '#6ec8f0', m1: '#f0d36e', m2: '#f08a6e' };
const CHANNELS: Record<string, string[]> = { string: ['s1', 's2'], tube: ['m1'], forks: ['m2'] };

/** Pantalla del registrador: entrada, frecuencia de muestreo, disparo, rango y ganancia, valores en vivo de los
 *  sensores y la traza del último registro (o del que está en curso). */
function drawLogger(g: CanvasRenderingContext2D, w: F15World) {
  const W = 512;
  const H = 320;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  const L = w.logger;
  g.font = 'bold 22px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  const range = w.params.sensor.ranges[L.rangeIdx] ?? w.params.sensor.ranges[0];
  g.fillText(`${L.input.toUpperCase()} · ${L.rateHz} Hz · ${L.trigger ? 'TRIG' : 'libre'} · ±${(range * 1000).toFixed(0)} mm · ${L.gain === 'high' ? 'G alta' : 'G baja'}`, 10, 8);
  if (L.input === 'string') {
    g.font = 'bold 24px Consolas, ui-monospace, monospace';
    for (const [i, sid] of (['s1', 's2'] as const).entries()) {
      const d = sensorDisplayF15(w, sid);
      g.fillStyle = CH_COLOR[sid];
      g.fillText(Number.isFinite(d.d) ? `${sid} ${(d.d * 1000).toFixed(2)} mm` : `${sid} —`, 10 + i * 250, 38);
    }
  }
  const rec = recordingF15(w);
  if (rec) {
    g.fillStyle = '#ff4a3a';
    g.beginPath();
    g.arc(492, 48, 10, 0, Math.PI * 2);
    g.fill();
  }
  const run = rec ?? (w.runOrder.length ? w.runs[w.runOrder[w.runOrder.length - 1]] : null);
  const x0 = 10;
  const y0 = 70;
  const pw = W - 20;
  const ph = H - 80;
  g.strokeStyle = '#24402e';
  g.lineWidth = 1;
  g.strokeRect(x0, y0, pw, ph);
  g.beginPath();
  g.moveTo(x0, y0 + ph / 2);
  g.lineTo(x0 + pw, y0 + ph / 2);
  g.stroke();
  if (!run) return;
  const chans = CHANNELS[run.input] ?? [];
  for (const c of chans) {
    const d = channelF15(run, c);
    const n = d.x.length;
    if (n < 2) continue;
    let hi = 1e-12;
    for (const v of d.x) if (Number.isFinite(v)) hi = Math.max(hi, Math.abs(v));
    const t0 = d.t[0];
    const span = Math.max(1e-6, d.t[n - 1] - t0);
    const stride = Math.max(1, Math.floor(n / 1200));
    g.strokeStyle = CH_COLOR[c] ?? '#ffffff';
    g.lineWidth = 2;
    g.beginPath();
    let first = true;
    for (let i = 0; i < n; i += stride) {
      const v = d.x[i];
      if (!Number.isFinite(v)) continue;
      const x = x0 + ((d.t[i] - t0) / span) * pw;
      const y = y0 + ph / 2 - (v / hi) * (ph / 2 - 6);
      if (first) g.moveTo(x, y);
      else g.lineTo(x, y);
      first = false;
    }
    g.stroke();
  }
  g.fillStyle = '#9fb5a6';
  g.font = '16px Consolas, ui-monospace, monospace';
  g.fillText(`#${run.id}  ${run.rateHz} Hz`, x0 + 6, y0 + 4);
}

export { homeOf };
