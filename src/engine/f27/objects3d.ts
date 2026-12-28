/**
 * Vistas 3D procedurales de F27: generador de funciones con pantalla, botones, perillas y cables de salida;
 * osciloscopio con la pantalla de dos canales, botones, perillas y llaves ×10; protoboard con las tiras de las filas,
 * jacks, bornes, zócalos y llave de descarga; módulos enchufables rotulados (resistores, bobina, capacitores y
 * puentes); medidor LCR con su zócalo de prueba; multímetro con selector, pantalla y puntas; puntas del osciloscopio.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF27`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F27Object, F27World } from '../../simulation/f27-world/types';
import { GEOF27, solidsF27, type Box, type Solid } from '../../simulation/f27-world/geometry';
import { channelF27, lcrDisplayF27, meterDisplayF27, nominalTextF27, recordingF27 } from '../../simulation/f27-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, bindingPost, realMaterials } from '../renderers/realism';
import { buttonRing, dressScreen, kitFit, moduleDecor, pcbDecor, realizeMaterials, setDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F27Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F27Object): void;
  dispose(): void;
}

const G = GEOF27;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF27(ctx.world);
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


export function createObjVisualF(o: F27Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const greyCase = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
  const pcb = own(new THREE.MeshStandardMaterial({ color: 0x2f6b4a, roughness: 0.7 }));
  const moduleMat = own(new THREE.MeshStandardMaterial({ color: 0xe9e4d4, roughness: 0.6 }));
  const resistorMat = own(new THREE.MeshStandardMaterial({ color: 0xd9c08a, roughness: 0.5 }));
  const elecMat = own(new THREE.MeshStandardMaterial({ color: 0x2c4f8f, roughness: 0.4 }));
  const ceramicMat = own(new THREE.MeshStandardMaterial({ color: 0xe0b83a, roughness: 0.5 }));
  const copper = own(new THREE.MeshStandardMaterial({ color: 0xb87333, metalness: 0.7, roughness: 0.35 }));
  const yellow = own(new THREE.MeshStandardMaterial({ color: 0xf0d36e, roughness: 0.5 }));
  const cyan = own(new THREE.MeshStandardMaterial({ color: 0x6ec8f0, roughness: 0.5 }));
  const cableMat = own(new THREE.MeshStandardMaterial({ color: 0x1e2226, roughness: 0.7 }));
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

  let update: (ctx: FrameCtxF, ob: F27Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;
  /** Cable entre la toma de un instrumento y lo que se lleva (punta, pinza). */
  const cable = (mat: THREE.Material) => {
    const m = new THREE.Mesh(own(new THREE.CylinderGeometry(0.18, 0.18, 1, 6)), mat);
    m.castShadow = true;
    group.add(m);
    return m;
  };
  /** Cable tendido por varios puntos (apoyado en la mesada en lugar de cruzar el tablero en el aire). */
  const cablePath = (mat: THREE.Material, n: number) => {
    const ms = Array.from({ length: n }, () => cable(mat));
    return (pts: THREE.Vector3[]) =>
      ms.forEach((m, i) => {
        m.visible = i < pts.length - 1;
        if (m.visible) stretch(m, pts[i], pts[i + 1]);
      });
  };

  switch (o.kind) {
    case 'generator': {
      const Gn = G.gen;
      fitB('body', greyCase);
      const scr = screen(448, 192, Gn.x0 + 2, Gn.x0 + 24, Gn.y0, 7.5, 14.5, () => undefined);
      const pw = button(red, Gn.x0 + 4, Gn.y0, 3.5, 1.3);
      const md = button(R3.brushedSteel, Gn.x0 + 9, Gn.y0, 3.5, 1.3);
      const oz = button(R3.brushedSteel, Gn.x0 + 14, Gn.y0, 3.5, 1.3);
      const kf = button(R3.plasticBlack, Gn.x1 - 13, Gn.y0, 11, 2.6, 1.4);
      const ka = button(R3.plasticBlack, Gn.x1 - 5, Gn.y0, 11, 2.2, 1.4);
      button(brass, Gn.x1 - 9, Gn.y0, 3.5, 1.1, 1.6);
      button(R3.plasticBlack, Gn.x1 - 5, Gn.y0, 3.5, 1.1, 1.6);
      extraHit('power', () => [Gn.x0 + 2.4, Gn.x0 + 5.6, Gn.y0 - 1.2, Gn.y0, 1.9, 5.1]);
      extraHit('mode', () => [Gn.x0 + 7.4, Gn.x0 + 10.6, Gn.y0 - 1.2, Gn.y0, 1.9, 5.1]);
      extraHit('outz', () => [Gn.x0 + 12.4, Gn.x0 + 15.6, Gn.y0 - 1.2, Gn.y0, 1.9, 5.1]);
      extraHit('freq', () => [Gn.x1 - 16, Gn.x1 - 10, Gn.y0 - 1.8, Gn.y0, 8, 14]);
      extraHit('amp', () => [Gn.x1 - 7.6, Gn.x1 - 2.4, Gn.y0 - 1.8, Gn.y0, 8.4, 13.6]);
      extraHit('display', () => [Gn.x0 + 2, Gn.x0 + 24, Gn.y0 - 0.4, Gn.y0, 7.5, 14.5]);
      // Cables de salida: el vivo (rojo) va a la ficha clavada en su fila; la malla (negro) al jack de GND.
      const hot = cable(red);
      // La malla baja a la mesada, corre por detrás del tablero y sube al borne de GND (la tira es un solo conductor).
      const gnd = cablePath(cableMat, 4);
      const gx = G.rows.GND;
      const backY = (G.board.y1 + Gn.y0) / 2;
      gnd([S3(Gn.x1 - 5, Gn.y0 - 0.8, 3.5), S3(Gn.x1 - 5, backY, 0.3), S3(gx + 1.6, backY, 0.3), S3(gx + 1.6, G.board.y1 + 0.6, G.board.h + 0.3), S3(gx + 0.7, G.postY[1] - 0.4, G.board.h + 0.6)]);
      let acc = 1;
      ringR = 18;
      update = (ctx) => {
        const w = ctx.world;
        const u = w.gen;
        pw.material = u.tripped ? yellow : u.on ? green : red;
        md.material = u.mode === 'square' ? yellow : R3.brushedSteel;
        oz.material = u.outZ === 'low' ? red : R3.brushedSteel;
        kf.rotation.y = (Math.log(u.freq / w.params.gen.freqMin) / Math.log(w.params.gen.freqMax / w.params.gen.freqMin)) * Math.PI * 1.5;
        ka.rotation.y = (u.vpp / Math.max(1, w.params.gen.vppMax)) * Math.PI * 1.5;
        const lead = w.objects.lead01;
        const lp = lead?.support === 'hand' ? lead.pose : objRoom(w, 'lead01');
        stretch(hot, S3(Gn.x1 - 9, Gn.y0 - 0.8, 3.5), S3(lp.x, lp.y + 1.2, lp.z + 1.2));
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        drawGen(scr.g, w);
        scr.redraw();
      };
      break;
    }
    case 'scope': {
      const Sc = G.scope;
      fitB('body', greyCase);
      const scr = screen(640, 400, Sc.x0 + 2, Sc.x0 + 46, Sc.y0, 4, 23, () => undefined);
      const run = button(red, 113, Sc.y0, 20.5, 1.4);
      const trig = button(R3.brushedSteel, 118.5, Sc.y0, 20.5, 1.4);
      const inv = button(R3.brushedSteel, 124, Sc.y0, 20.5, 1.4);
      button(R3.plasticBlack, 118.5, Sc.y0, 14.5, 2.4, 1.4);
      button(yellow, 113, Sc.y0, 9, 1.8, 1.2);
      button(cyan, 124, Sc.y0, 9, 1.8, 1.2);
      const x1 = button(R3.brushedSteel, 116, Sc.y0, 4.6, 0.9);
      const x2 = button(R3.brushedSteel, 127, Sc.y0, 4.6, 0.6);
      button(brass, 113, Sc.y0, 2.5, 0.9, 1.4);
      button(brass, 124, Sc.y0, 2.5, 0.9, 1.4);
      extraHit('run', () => [111.4, 114.6, Sc.y0 - 1.2, Sc.y0, 18.9, 22.1]);
      extraHit('trig', () => [116.9, 120.1, Sc.y0 - 1.2, Sc.y0, 18.9, 22.1]);
      extraHit('inv', () => [122.4, 125.6, Sc.y0 - 1.2, Sc.y0, 18.9, 22.1]);
      extraHit('tdiv', () => [115.6, 121.4, Sc.y0 - 1.8, Sc.y0, 11.7, 17.3]);
      extraHit('vdiv1', () => [110.8, 115.2, Sc.y0 - 1.6, Sc.y0, 6.8, 11.2]);
      extraHit('vdiv2', () => [121.8, 126.2, Sc.y0 - 1.6, Sc.y0, 6.8, 11.2]);
      extraHit('x10a', () => [114.8, 117.2, Sc.y0 - 1.2, Sc.y0, 3.4, 5.8]);
      extraHit('x10b', () => [125.8, 127.8, Sc.y0 - 1.2, Sc.y0, 3.4, 5.8]);
      extraHit('screen', () => [Sc.x0 + 2, Sc.x0 + 46, Sc.y0 - 0.4, Sc.y0, 4, 23]);
      let acc = 1;
      ringR = 24;
      update = (ctx) => {
        const w = ctx.world;
        run.material = recordingF27(w) ? green : w.scope.armed ? yellow : red;
        trig.material = w.scope.trigger === 'off' ? R3.brushedSteel : green;
        inv.material = w.scope.inv ? red : R3.brushedSteel;
        x1.material = w.scope.ch1.x10 ? red : R3.brushedSteel;
        x2.material = w.scope.ch2.x10 ? red : R3.brushedSteel;
        acc += ctx.dt;
        if (acc < 0.1) return;
        acc = 0;
        drawScope(scr.g, w);
        scr.redraw();
      };
      break;
    }
    case 'board': {
      const B = G.board;
      setDecor(fitB('base', pcb), pcbDecor(q), 0.25);
      for (const n of Object.keys(G.rows)) fitC(`post${n}`, brass).geometry = bindingPost();
      const s = canvasTex(1952, 448, (g) => drawBoard(g, 1952, 448));
      own(s.tex);
      const top = new THREE.Mesh(own(new THREE.PlaneGeometry(B.x1 - B.x0, B.y1 - B.y0)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.75 })));
      top.rotation.x = -Math.PI / 2;
      top.position.copy(S3((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, B.h + 0.02));
      top.receiveShadow = true;
      body.add(top);
      // Jacks del cable del generador en el canto frontal (uno por fila).
      for (const x of Object.values(G.rows)) {
        const j = shadowed(new THREE.Mesh(cylGeo, R3.plasticBlack));
        j.scale.set(0.9, 0.3, 0.9);
        j.position.copy(S3(x, (G.jackY[0] + G.jackY[1]) / 2, B.h + 0.15));
        body.add(j);
      }
      ringR = 40;
      break;
    }
    case 'lead': {
      fitB('plug', red);
      ringR = 3;
      break;
    }
    case 'key': {
      const btn = fitB('button', red);
      const K = G.key;
      const base = shadowed(new THREE.Mesh(unitBox, R3.plasticBlack));
      fitBox(base, [K.x0 - 0.6, K.x1 + 0.6, K.y0 - 0.6, K.y1 + 0.6, G.board.h, G.board.h + 0.6]);
      body.add(base);
      ringR = 6;
      update = (ctx) => {
        btn.material = ctx.world.key ? green : red;
      };
      break;
    }
    case 'resistor':
    case 'inductor':
    case 'jumper':
    case 'capacitor': {
      setDecor(fitB('base', moduleMat), moduleDecor(q), 0.35);
      const big = o.kind === 'capacitor' && _w0.parts[id]?.polarized;
      if (o.kind === 'capacitor') fitC('body', big ? elecMat : ceramicMat, big ? 'cyl' : 'box');
      else if (o.kind === 'inductor') fitC('body', copper, 'cylY');
      else if (o.kind === 'jumper') fitC('body', mats.chrome, 'cylX');
      else fitC('body', resistorMat, 'cylX');
      // Rótulo impreso sobre la base, delante del cuerpo.
      const M = G.module;
      const s = canvasTex(448, 96, (g) => drawModuleLabel(g, 448, 96, id, _w0));
      own(s.tex);
      const label = new THREE.Mesh(own(new THREE.PlaneGeometry(M.w - 1, 2.6)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.7 })));
      label.rotation.x = -Math.PI / 2;
      body.add(label);
      const burnt = own(new THREE.MeshStandardMaterial({ color: 0x3a2a1c, roughness: 0.9 }));
      ringR = 8;
      update = (ctx, _ob, at) => {
        const b = at(id, 'base');
        if (!b) return void (label.visible = false);
        label.visible = true;
        label.position.copy(S3((b[0] + b[1]) / 2, b[2] + 1.6, b[5] + 0.02));
        const p = ctx.world.parts[id];
        const bodyMesh = fitted.find((f) => f.part === 'body')?.mesh as THREE.Mesh | undefined;
        if (bodyMesh && o.kind === 'resistor') bodyMesh.material = p?.burned ? burnt : resistorMat;
      };
      break;
    }
    case 'lcr': {
      const L = G.lcr;
      fitB('body', mats.enamel);
      fitB('socket', R3.plasticBlack);
      const scr = screen(384, 160, L.x0 + 2, L.x0 + 22, L.y0, 4.5, 9, () => undefined);
      const zb = button(R3.brushedSteel, L.x1 - 6.5, L.y0, 7, 1.2);
      button(green, L.x1 - 6.5, L.y0, 3, 1.2);
      // Pinzas Kelvin del zócalo de prueba.
      for (const dx of [-8, 8]) {
        const c = shadowed(new THREE.Mesh(unitBox, brass));
        fitBox(c, [(G.lcrSocket.x0 + G.lcrSocket.x1) / 2 + dx - 0.8, (G.lcrSocket.x0 + G.lcrSocket.x1) / 2 + dx + 0.8, G.lcrSocket.y0 + 4, G.lcrSocket.y1 - 4, G.lcrSocket.h, G.lcrSocket.h + 0.4]);
        body.add(c);
      }
      extraHit('zero', () => [L.x1 - 8, L.x1 - 5, L.y0 - 1.2, L.y0, 5.6, 8.4]);
      extraHit('read', () => [L.x1 - 8, L.x1 - 5, L.y0 - 1.2, L.y0, 1.6, 4.4]);
      extraHit('display', () => [L.x0 + 2, L.x0 + 22, L.y0 - 0.4, L.y0, 4.5, 9]);
      let acc = 1;
      ringR = 16;
      update = (ctx) => {
        zb.material = ctx.world.lcr.zeroed ? green : R3.brushedSteel;
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        drawLcr(scr.g, ctx.world);
        scr.redraw();
      };
      break;
    }
    case 'multimeter': {
      const D = G.dmm;
      fitB('body', mats.plasticYellow);
      const scr = screen(320, 128, D.x0 + 3, D.x1 - 3, D.y0, 4.5, 8.2, () => undefined);
      const dial = shadowed(new THREE.Mesh(cylGeo, R3.plasticBlack));
      dial.scale.set(3.2, 1, 3.2);
      dial.position.copy(S3((D.x0 + D.x1) / 2, (D.y0 + D.y1) / 2 + 2, D.h + 0.5));
      body.add(dial);
      const ptr = shadowed(new THREE.Mesh(unitBox, R3.brushedSteel));
      body.add(ptr);
      extraHit('dial', () => [D.x0 + 7, D.x1 - 7, D.y0 + 5, D.y1 - 3, D.h, D.h + 1.4]);
      extraHit('display', () => [D.x0 + 3, D.x1 - 3, D.y0 - 0.4, D.y0, 4.5, 8.2]);
      let acc = 1;
      ringR = 16;
      update = (ctx) => {
        const m = ctx.world.meter;
        const ang = { off: 0, VAC: 1, AAC: 2 }[m.mode] * (Math.PI / 4) - Math.PI / 2;
        const cx = (D.x0 + D.x1) / 2;
        const cy = (D.y0 + D.y1) / 2 + 2;
        ptr.position.copy(S3(cx + Math.cos(ang) * 1.6, cy + Math.sin(ang) * 1.6, D.h + 1.05));
        ptr.rotation.y = -ang;
        ptr.scale.set(3, 0.3, 0.5);
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        const d = meterDisplayF27(ctx.world);
        const txt = m.mode === 'off' ? '' : !Number.isFinite(d.v) ? `---- ${d.unit}~` : `${fmtC(d.v, d.unit === 'mA' ? 2 : 3)} ${d.unit}~`;
        lcd(scr.g, 320, 128, txt, '#13212e', '#dfe8c8');
        scr.redraw();
      };
      break;
    }
    case 'leads': {
      fitB('tips', R3.plasticBlack);
      const c1 = cablePath(red, 6);
      const c2 = cablePath(cableMat, 6);
      ringR = 4;
      const D = G.dmm;
      /** Recorrido de una punta: lejos de su lugar, el cable baja a la mesada y va por el canto frontal. */
      const route = (jx: number, dx: number, dy: number, p: { x: number; y: number; z: number }) => {
        const jack = S3(jx, D.y0, 2);
        const tip = S3(p.x + dx, p.y + dy, p.z + 1);
        if (Math.abs(p.x - jx) < 16) return [jack, tip];
        const fy = 0.8 + dy * 0.3;
        return [jack, S3(jx, D.y0 - 1.2, 0.3), S3(jx - 4, fy, 0.3), S3(p.x + dx, fy, 0.3), S3(p.x + dx, G.board.y0 - 0.4, G.board.h + 0.5), S3(p.x + dx, Math.max(G.board.y0, p.y + dy - 2), Math.max(G.board.h + 0.5, p.z - 0.5)), tip];
      };
      update = (ctx, ob) => {
        const p = ob.support === 'hand' ? ob.pose : objRoom(ctx.world, id);
        c1(route(D.x0 + 6, 0.8, 0.5, p));
        c2(route(D.x0 + 3, -0.8, -0.5, p));
      };
      break;
    }
    case 'scopeProbe':
    case 'groundClip': {
      const mat = id === 'ch1p' ? yellow : id === 'ch2p' ? cyan : R3.plasticBlack;
      fitB('body', mat);
      const c = cable(id === 'gnd01' ? cableMat : mat);
      const jack = id === 'ch1p' ? 113 : id === 'ch2p' ? 124 : 118.5;
      ringR = 3;
      update = (ctx, ob) => {
        const p = ob.support === 'hand' ? ob.pose : objRoom(ctx.world, id);
        stretch(c, S3(jack, G.scope.y0, 2.5), S3(p.x, p.y, p.z + 1.5));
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
        // Cajas redondeadas a medida, con tornillos o patas según la pieza (ver fitKit).
        if (b && !kitFit(f, b, q, unitBox)) FIT[f.shape](f.mesh, b);
      }
      let n = 0;
      for (const s of all) {
        if (s.obj !== id) continue;
        const b = shift ? ([s.b[0] + shift.x, s.b[1] + shift.x, s.b[2] + shift.y, s.b[3] + shift.y, s.b[4] + shift.z, s.b[5] + shift.z] as Box) : s.b;
        // Las piezas finas (puentes, ficha) se agrandan un poco para poder tomarlas con el puntero.
        const thin = s.obj === 'jw1' || s.obj === 'jw2' || s.obj === 'lead01' ? 0.6 : 0;
        fitBox(hitFor(n++, s.part), [b[0] - thin, b[1] + thin, b[2], b[3], b[4], b[5] + thin]);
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


const fmtC = (v: number, d: number) => (Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—');

const fmtHz = (f: number) => (f >= 1000 ? `${fmtC(f / 1000, f >= 10000 ? 2 : 3)} kHz` : `${fmtC(f, f >= 100 ? 1 : 2)} Hz`);

/** Pantalla del generador: frecuencia (4 cifras), amplitud en vacío, forma de onda, salida y estado. */
function drawGen(g: CanvasRenderingContext2D, w: F27World) {
  const W = 448;
  const H = 192;
  const u = w.gen;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = u.on ? '#6ef08a' : '#3d5c47';
  g.font = 'bold 50px Consolas, ui-monospace, monospace';
  g.fillText(fmtHz(u.freq), 14, 10);
  g.font = 'bold 34px Consolas, ui-monospace, monospace';
  g.fillText(`${fmtC(u.vpp, 2)} Vpp  ${u.mode === 'sine' ? '∿' : '⊓⊔'}`, 14, 74);
  g.font = '26px Consolas, ui-monospace, monospace';
  g.fillStyle = u.tripped ? '#ff6a5a' : u.on ? '#f0d36e' : '#59665e';
  g.fillText(`${u.tripped ? 'PROTECCIÓN' : u.on ? 'SALIDA ON' : 'SALIDA OFF'} · ${u.outZ === '50' ? '50 Ω' : 'BAJA Z'}`, 14, 138);
}

const CH_COLOR: Record<string, string> = { ch1: '#f0d36e', ch2: '#6ec8f0' };

/** Pantalla del osciloscopio: retícula de 10 × 8 divisiones, trazas del último registro con sus escalas, disparo y
 *  estado (armado, adquiriendo, detenido). */
function drawScope(g: CanvasRenderingContext2D, w: F27World) {
  const W = 640;
  const H = 400;
  const s = w.scope;
  const P = w.params.scope;
  g.fillStyle = '#071018';
  g.fillRect(0, 0, W, H);
  const x0 = 20;
  const y0 = 40;
  const pw = W - 40;
  const ph = H - 80;
  g.strokeStyle = '#1d3444';
  g.lineWidth = 1;
  for (let i = 0; i <= P.divsT; i++) {
    g.beginPath();
    g.moveTo(x0 + (i * pw) / P.divsT, y0);
    g.lineTo(x0 + (i * pw) / P.divsT, y0 + ph);
    g.stroke();
  }
  for (let j = 0; j <= P.divsV; j++) {
    g.beginPath();
    g.moveTo(x0, y0 + (j * ph) / P.divsV);
    g.lineTo(x0 + pw, y0 + (j * ph) / P.divsV);
    g.stroke();
  }
  const rec = recordingF27(w);
  const run = rec ?? (w.runOrder.length ? w.runs[w.runOrder[w.runOrder.length - 1]] : null);
  const tdiv = run?.tdiv ?? s.tdiv;
  g.font = 'bold 20px Consolas, ui-monospace, monospace';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = '#9fb5c6';
  const tTxt = tdiv >= 1e-3 ? `${fmtC(tdiv * 1000, tdiv < 1e-2 ? 1 : 0)} ms` : `${fmtC(tdiv * 1e6, 0)} µs`;
  g.fillText(`${tTxt}/div · disp ${s.trigger === 'off' ? 'libre' : '↑ CH1 0 V'}${s.inv ? ' · CH2 INV' : ''}`, 12, 10);
  g.textAlign = 'right';
  g.fillStyle = rec ? '#6ef08a' : s.armed ? '#f0d36e' : '#9fb5c6';
  g.fillText(rec ? 'ADQUIRIENDO' : s.armed ? 'ARMADO' : run ? `#${run.id} DETENIDO` : 'DETENIDO', W - 12, 10);
  g.textAlign = 'left';
  for (const [i, ch] of (['ch1', 'ch2'] as const).entries()) {
    g.fillStyle = CH_COLOR[ch];
    const vdiv = run?.vdiv[ch] ?? s[ch].vdiv;
    const tip = run?.tips[ch] ?? s[ch].tip;
    g.fillText(`${ch.toUpperCase()} ${fmtC(vdiv, vdiv < 1 ? 2 : 0)} V/div ${tip === 'none' ? '—' : tip}${s[ch].x10 ? ' ×10' : ''}`, 12 + i * 300, H - 32);
    if (!run || tip === 'none') continue;
    const d = channelF27(run, ch);
    const n = d.x.length;
    if (n < 2) continue;
    const span = P.divsT * run.tdiv;
    g.strokeStyle = CH_COLOR[ch];
    g.lineWidth = 2;
    g.beginPath();
    for (let k = 0; k < n; k++) {
      const x = x0 + (d.t[k] / span) * pw;
      const y = y0 + ph / 2 - (d.x[k] / (run.vdiv[ch] * P.divsV)) * ph;
      const yc = Math.max(y0, Math.min(y0 + ph, y));
      if (k === 0) g.moveTo(x, yc);
      else g.lineTo(x, yc);
    }
    g.stroke();
  }
}

/** Pantalla del medidor LCR: valor principal (R, L o C) y resistencia serie, con el estado de la compensación. */
function drawLcr(g: CanvasRenderingContext2D, w: F27World) {
  const W = 384;
  const H = 160;
  g.fillStyle = '#10161f';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  const d = lcrDisplayF27(w);
  g.fillStyle = '#8fe3ff';
  g.font = 'bold 44px Consolas, ui-monospace, monospace';
  const big = d ? (Number.isFinite(d.value) ? `${fmtC(d.value, d.value >= 100 ? 1 : 2)} ${d.unit}` : 'O.L') : '---- ';
  g.fillText(big, 14, 12);
  g.font = 'bold 28px Consolas, ui-monospace, monospace';
  g.fillStyle = '#d6e6f2';
  if (d && d.kind !== 'lcrR') g.fillText(`Rs ${fmtC(d.aux, 2)} Ω`, 14, 70);
  g.font = '22px Consolas, ui-monospace, monospace';
  g.fillStyle = w.lcr.zeroed ? '#6ef08a' : '#f0d36e';
  g.fillText(`1 kHz · ${w.lcr.zeroed ? 'CORTO ✓' : 'SIN CERO'}`, 14, 118);
}

/** Protoboard: tiras conductoras de las filas, rótulos de las filas, zócalos y llave de descarga. */
function drawBoard(g: CanvasRenderingContext2D, W: number, H: number) {
  const B = G.board;
  const X = (x: number) => ((x - B.x0) / (B.x1 - B.x0)) * W;
  const Y = (y: number) => ((B.y1 - y) / (B.y1 - B.y0)) * H;
  g.fillStyle = '#ece8dc';
  g.fillRect(0, 0, W, H);
  // Tiras conductoras: una por fila, a lo largo de y, del jack frontal al borne trasero.
  const ROWC: Record<string, string> = { IN: '#c0392b', S: '#d9a95a', N1: '#d9a95a', N2: '#d9a95a', GND: '#1e2226' };
  for (const [n, x] of Object.entries(G.rows)) {
    g.fillStyle = ROWC[n];
    g.fillRect(X(x - 0.7), Y(26), X(x + 0.7) - X(x - 0.7), Y(2.5) - Y(26));
  }
  // Zócalos: cada uno une dos filas vecinas (patas sobre las tiras).
  g.strokeStyle = '#2f6b4a';
  g.lineWidth = 4;
  g.setLineDash([12, 8]);
  for (const [cx, cy] of Object.values(G.slots)) g.strokeRect(X(cx - 7.5), Y(cy + 4.5), X(cx + 7.5) - X(cx - 7.5), Y(cy - 4.5) - Y(cy + 4.5));
  g.setLineDash([]);
  // El zócalo p conecta IN con GND por dos pistas.
  g.strokeStyle = '#d9a95a';
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(X(G.rows.IN), Y(G.slots.p[1]));
  g.lineTo(X(G.slots.p[0] - 7), Y(G.slots.p[1]));
  g.moveTo(X(G.slots.p[0] + 7), Y(G.slots.p[1]));
  g.lineTo(X(G.rows.GND), Y(G.slots.p[1]));
  g.stroke();
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Filas: el rótulo va delante del borne, donde no lo tapan las puntas apoyadas encima.
  g.font = 'bold 30px sans-serif';
  for (const [n, x] of Object.entries(G.rows)) g.fillText(n, X(x) + 34, Y(22.5));
  // Zócalos: el rótulo va delante de cada zócalo, donde el módulo no lo tapa.
  g.font = 'bold 24px sans-serif';
  for (const [n, [cx, cy]] of Object.entries(G.slots)) g.fillText(n === 'p' ? 'p (IN–GND)' : n, X(cx), Y(cy - 5.4));
  g.fillText('DESCARGA', X((G.key.x0 + G.key.x1) / 2), Y(G.key.y0 - 1.6));
}

/** Rótulo de un módulo: valor impreso y polaridad (electrolítico). */
function drawModuleLabel(g: CanvasRenderingContext2D, W: number, H: number, id: string, w: F27World) {
  g.fillStyle = '#f4f0e2';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#13212e';
  g.font = 'bold 46px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const p = w.parts[id];
  const text = !p ? id : p.kind === 'J' ? 'PUENTE 0 Ω' : p.kind === 'C' && p.polarized ? `${nominalTextF27(p)} 16 V` : nominalTextF27(p);
  g.fillText(text.replace('.', ','), W / 2, H / 2 + 2);
  if (p?.polarized) {
    g.fillStyle = '#c0392b';
    g.font = 'bold 64px sans-serif';
    g.fillText('+', W - 30, H / 2);
    g.fillStyle = '#13212e';
    g.fillText('−', 30, H / 2);
  }
}

export { homeOf };
