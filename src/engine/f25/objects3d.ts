/**
 * Vistas 3D procedurales de F25: fuente de continua con pantalla, botones y perillas; osciloscopio con la pantalla de
 * dos canales (tensión de la sonda diferencial y corriente de la sonda), botones y perillas; tablero con las pistas
 * impresas, bornes, zócalos y el conmutador de carga y descarga; módulos enchufables rotulados (resistores de potencia,
 * puente, bobinas con su núcleo, diodo de supresión y sensor de corriente con su ficha); multímetro con selector y
 * pantalla, sus puntas y los cables de las sondas.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF25`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F25Object, F25World } from '../../simulation/f25-world/types';
import { GEOF25, solidsF25, type Box, type Solid } from '../../simulation/f25-world/geometry';
import { channelF25, meterDisplayF25, recordingF25 } from '../../simulation/f25-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, bindingPost, realMaterials } from '../renderers/realism';
import { buttonRing, dressScreen, kitFit, moduleDecor, pcbDecor, realizeMaterials, setDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F25Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F25Object): void;
  dispose(): void;
}

const G = GEOF25;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF25(ctx.world);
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


export function createObjVisualF(o: F25Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const copper = own(new THREE.MeshStandardMaterial({ color: 0xb8692e, metalness: 0.6, roughness: 0.35 }));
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

  let update: (ctx: FrameCtxF, ob: F25Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;
  /** Cable entre la toma de un instrumento y lo que se lleva (punta, pinza). */
  const cable = (mat: THREE.Material) => {
    const m = new THREE.Mesh(own(new THREE.CylinderGeometry(0.18, 0.18, 1, 6)), mat);
    m.castShadow = true;
    group.add(m);
    return m;
  };

  switch (o.kind) {
    case 'supply': {
      const S = G.supply;
      fitB('body', greyCase);
      const scr = screen(384, 160, S.x0 + 2, S.x0 + 24, S.y0, 10, 18, () => undefined);
      const pw = button(red, S.x0 + 5, S.y0, 4.5, 1.3);
      const md = button(R3.brushedSteel, S.x0 + 11, S.y0, 4.5, 1.3);
      const kv = button(R3.plasticBlack, S.x1 - 8, S.y0, 14, 2.4, 1.4);
      const kf = button(R3.plasticBlack, S.x1 - 8, S.y0, 6, 2.4, 1.4);
      extraHit('power', () => [S.x0 + 3.5, S.x0 + 6.5, S.y0 - 1.2, S.y0, 3, 6]);
      extraHit('mode', () => [S.x0 + 9.5, S.x0 + 12.5, S.y0 - 1.2, S.y0, 3, 6]);
      extraHit('volt', () => [S.x1 - 11, S.x1 - 5, S.y0 - 1.8, S.y0, 11, 17]);
      extraHit('freq', () => [S.x1 - 11, S.x1 - 5, S.y0 - 1.8, S.y0, 3, 9]);
      extraHit('display', () => [S.x0 + 2, S.x0 + 24, S.y0 - 0.4, S.y0, 10, 18]);
      let acc = 1;
      ringR = 18;
      update = (ctx) => {
        const u = ctx.world.supply;
        pw.material = u.on ? green : red;
        md.material = u.mode === 'square' ? yellow : R3.brushedSteel;
        kv.rotation.y = (u.setV / Math.max(1, ctx.world.params.supply.vMax)) * Math.PI * 1.5;
        kf.rotation.y = (Math.log(Math.max(0.5, u.freqHz) / 0.5) / Math.log(100)) * Math.PI * 1.5;
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        drawSupply(scr.g, ctx.world);
        scr.redraw();
      };
      break;
    }
    case 'scope': {
      const Sc = G.scope;
      fitB('body', greyCase);
      const scr = screen(640, 400, Sc.x0 + 2, Sc.x0 + 48, Sc.y0, 5, 24, () => undefined);
      const pw = button(red, 123.5, Sc.y0, 22, 1.1);
      const run = button(red, 112, Sc.y0, 21, 1.4);
      const trig = button(R3.brushedSteel, 117, Sc.y0, 21, 1.4);
      button(R3.plasticBlack, 116, Sc.y0, 14, 2.4, 1.4);
      button(yellow, 112, Sc.y0, 7, 1.7, 1.2);
      button(cyan, 119, Sc.y0, 7, 1.7, 1.2);
      const zero = button(R3.brushedSteel, 123.5, Sc.y0, 15, 1.1);
      const cal = button(R3.brushedSteel, 123.5, Sc.y0, 11, 1.1);
      button(brass, 112, Sc.y0, 2.6, 0.9, 1.2);
      button(brass, 119, Sc.y0, 2.6, 0.9, 1.2);
      extraHit('power', () => [122, 125, Sc.y0 - 1.2, Sc.y0, 20.5, 23.5]);
      extraHit('run', () => [110.4, 113.6, Sc.y0 - 1.2, Sc.y0, 19.4, 22.6]);
      extraHit('trig', () => [115.4, 118.6, Sc.y0 - 1.2, Sc.y0, 19.4, 22.6]);
      extraHit('tdiv', () => [113.2, 118.8, Sc.y0 - 1.8, Sc.y0, 11.4, 16.6]);
      extraHit('vdiv', () => [110, 114, Sc.y0 - 1.6, Sc.y0, 5, 9]);
      extraHit('adiv', () => [117, 121, Sc.y0 - 1.6, Sc.y0, 5, 9]);
      extraHit('zero', () => [122, 125, Sc.y0 - 1.2, Sc.y0, 13.5, 16.5]);
      extraHit('cal', () => [122, 125, Sc.y0 - 1.2, Sc.y0, 9.5, 12.5]);
      extraHit('screen', () => [Sc.x0 + 2, Sc.x0 + 48, Sc.y0 - 0.4, Sc.y0, 5, 24]);
      let acc = 1;
      ringR = 24;
      update = (ctx) => {
        const w = ctx.world;
        pw.material = w.scope.on ? green : red;
        run.material = recordingF25(w) ? green : w.scope.armed ? yellow : red;
        trig.material = w.scope.trigger === 'off' ? R3.brushedSteel : green;
        zero.material = w.probeZeroed ? green : R3.brushedSteel;
        cal.material = w.probeCalibrated ? green : R3.brushedSteel;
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
      for (const n of ['S', 'GND']) fitC(`post${n}`, brass).geometry = bindingPost();
      fitB('link', R3.brushedSteel);
      const s = canvasTex(1584, 246, (g) => drawBoard(g, 1584, 246));
      own(s.tex);
      const top = new THREE.Mesh(own(new THREE.PlaneGeometry(B.x1 - B.x0, B.y1 - B.y0)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.75 })));
      top.rotation.x = -Math.PI / 2;
      top.position.copy(S3((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, B.h + 0.02));
      top.receiveShadow = true;
      body.add(top);
      ringR = 40;
      break;
    }
    case 'switch': {
      const Sw = G.sw;
      fitB('base', R3.plasticBlack);
      fitB('lever', red);
      const cy = (Sw.y0 + Sw.y1) / 2;
      const cx = (Sw.x0 + Sw.x1) / 2;
      const zt = G.board.h + Sw.h;
      for (const [part, dx] of [['contactC', -6], ['contactD', 6]] as const) {
        const m = shadowed(new THREE.Mesh(unitBox, brass));
        fitBox(m, [cx + dx - 1.4, cx + dx + 1.4, cy - 2.6, cy + 2.6, zt, zt + 0.5]);
        body.add(m);
        extraHit(part, () => [cx + dx - 1.6, cx + dx + 1.6, cy - 2.8, cy + 2.8, zt, zt + 1.2]);
      }
      ringR = 10;
      break;
    }
    case 'resistor':
    case 'jumper':
    case 'diode':
    case 'sensor':
    case 'inductor': {
      setDecor(fitB('base', moduleMat), moduleDecor(q), 0.35);
      if (o.kind === 'inductor') {
        fitC('body', copper);
        fitB('core', R3.anodBlack);
      } else if (o.kind === 'jumper') fitC('body', mats.chrome, 'cylX');
      else if (o.kind === 'diode') fitC('body', R3.plasticBlack, 'cylX');
      else if (o.kind === 'sensor') {
        fitB('body', R3.plasticBlack);
        fitC('jack', brass);
      } else fitC('body', resistorMat, 'cylX');
      // Rótulo impreso sobre la base (con la flecha del sentido del diodo y del sensor).
      const B = o.kind === 'inductor' ? G.coilBase : G.module;
      const s = canvasTex(448, 96, (g) => drawModuleLabel(g, 448, 96, id, _w0));
      own(s.tex);
      const label = new THREE.Mesh(own(new THREE.PlaneGeometry(B.w - 1, 2.6)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.7 })));
      label.rotation.x = -Math.PI / 2;
      body.add(label);
      ringR = o.kind === 'inductor' ? 11 : 8;
      update = (ctx, _ob, at) => {
        const b = at(id, 'base');
        if (!b) return void (label.visible = false);
        label.visible = true;
        const w = ctx.world;
        const rev = (w.slots.d === id && w.diodeReversed) || (w.slots.sense === id && w.senseReversed);
        label.rotation.z = rev ? Math.PI : 0;
        label.position.copy(S3((b[0] + b[1]) / 2, b[2] + 1.6, b[5] + 0.02));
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
      const fuse = shadowed(new THREE.Mesh(unitBox, red));
      fitBox(fuse, [D.x1 - 4, D.x1 - 1, D.y0 - 0.4, D.y0, 1, 3]);
      body.add(fuse);
      extraHit('dial', () => [D.x0 + 9, D.x1 - 9, D.y0 + 7, D.y1 - 5, D.h, D.h + 1.4]);
      extraHit('fuse', () => [D.x1 - 4.2, D.x1 - 0.8, D.y0 - 0.8, D.y0, 0.8, 3.2]);
      extraHit('display', () => [D.x0 + 3, D.x1 - 3, D.y0 - 0.4, D.y0, 4.5, 8.2]);
      let acc = 1;
      ringR = 16;
      update = (ctx) => {
        const m = ctx.world.meter;
        const ang = { off: 0, V: 1, A: 2, ohm: 3 }[m.mode] * (Math.PI / 4) - Math.PI / 2;
        const cx = (D.x0 + D.x1) / 2;
        const cy = (D.y0 + D.y1) / 2 + 2;
        ptr.position.copy(S3(cx + Math.cos(ang) * 1.6, cy + Math.sin(ang) * 1.6, D.h + 1.05));
        ptr.rotation.y = -ang;
        ptr.scale.set(3, 0.3, 0.5);
        fuse.material = m.fuseOk ? green : red;
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        const d = meterDisplayF25(ctx.world);
        const txt = m.mode === 'off' ? '' : !Number.isFinite(d.v) ? (d.flags.includes('OL') ? 'O.L' : '----') : `${fmtC(d.v, d.unit === 'Ω' ? 2 : 3)} ${d.unit}`;
        lcd(scr.g, 320, 128, txt, '#13212e', '#dfe8c8');
        scr.redraw();
      };
      break;
    }
    case 'probes': {
      fitB('tips', R3.plasticBlack);
      const c1 = cable(red);
      const c2 = cable(cableMat);
      ringR = 4;
      update = (ctx, ob) => {
        const p = ob.support === 'hand' ? ob.pose : objRoom(ctx.world, id);
        const D = G.dmm;
        stretch(c1, S3(D.x0 + 6, D.y0, 2), S3(p.x + 0.8, p.y, p.z + 1));
        stretch(c2, S3(D.x0 + 3, D.y0, 2), S3(p.x - 0.8, p.y, p.z + 1));
      };
      break;
    }
    case 'diffProbe':
    case 'currentLead': {
      const mat = id === 'ch1p' ? yellow : cyan;
      fitB(id === 'ch1p' ? 'body' : 'plug', mat);
      const c = cable(mat);
      const jack = id === 'ch1p' ? 112 : 119;
      ringR = 3;
      update = (ctx, ob) => {
        const p = ob.support === 'hand' ? ob.pose : objRoom(ctx.world, id);
        stretch(c, S3(jack, G.scope.y0, 2.6), S3(p.x, p.y, p.z + 1.5));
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
        // Las piezas finas (puente, diodo) se agrandan un poco para poder tomarlas con el puntero.
        const thin = s.obj === 'jumper01' || s.obj === 'd01' ? 0.6 : 0;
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


// ─────────────────────────── Pantallas y rótulos impresos ───────────────────────────

/** Pantalla de siete segmentos simple: fondo y un valor centrado. */
function lcd(g: CanvasRenderingContext2D, W: number, H: number, text: string, bg: string, fg: string) {
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = fg;
  g.font = `bold ${Math.round(H * 0.5)}px Consolas, ui-monospace, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, H / 2 + 2);
}

function fmtC(v: number, d: number) {
  return Number.isFinite(v) ? v.toFixed(d).replace('.', ',') : '—';
}

/** Pantalla de la fuente: tensión (o tensión alta de la cuadrada y frecuencia), modo y límite de corriente. */
function drawSupply(g: CanvasRenderingContext2D, w: F25World) {
  const W = 384;
  const H = 160;
  const u = w.supply;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = u.on ? '#6ef08a' : '#3d5c47';
  g.font = 'bold 46px Consolas, ui-monospace, monospace';
  g.fillText(`${fmtC(u.setV, 2)} V`, 14, 10);
  g.font = 'bold 30px Consolas, ui-monospace, monospace';
  g.fillText(u.mode === 'dc' ? 'CONTINUA' : `${fmtC(u.freqHz, u.freqHz < 10 ? 1 : 0)} Hz  ⊓⊔`, 14, 66);
  g.font = '24px Consolas, ui-monospace, monospace';
  g.fillStyle = u.limited ? '#ff6a5a' : u.on ? '#f0d36e' : '#59665e';
  g.fillText(u.limited ? `LÍMITE ${fmtC(w.params.supply.iLim, 0)} A (CC)` : u.on ? 'SALIDA ON' : 'SALIDA OFF', 14, 116);
}

const CH_COLOR: Record<string, string> = { ch1: '#f0d36e', ch2: '#6ec8f0' };

const fmtT = (s: number) => (s >= 1 ? `${fmtC(s, 0)} s` : `${fmtC(s * 1000, s >= 1e-3 ? 0 : 1)} ms`);

/** Pantalla del osciloscopio: retícula de 10 × 8 divisiones, tensión de la sonda diferencial (CH1, V) y corriente de
 *  la sonda (CH2, A) del último registro con sus escalas, disparo y estado. */
function drawScope(g: CanvasRenderingContext2D, w: F25World) {
  const W = 640;
  const H = 400;
  const s = w.scope;
  const P = w.params.scope;
  g.fillStyle = '#071018';
  g.fillRect(0, 0, W, H);
  if (!s.on) return;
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
  // Centro de la pantalla con más peso.
  g.strokeStyle = '#2e5068';
  g.beginPath();
  g.moveTo(x0, y0 + ph / 2);
  g.lineTo(x0 + pw, y0 + ph / 2);
  g.stroke();
  const rec = recordingF25(w);
  const run = rec ?? (w.runOrder.length ? w.runs[w.runOrder[w.runOrder.length - 1]] : null);
  const tdiv = run?.tdiv ?? s.tdiv;
  g.font = 'bold 20px Consolas, ui-monospace, monospace';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = '#9fb5c6';
  const lvl = fmtC(P.trigLevel, 0);
  g.fillText(`${fmtT(tdiv)}/div · disp ${s.trigger === 'off' ? 'libre' : s.trigger === 'rise' ? `↑ CH1 +${lvl} V` : `↓ CH1 −${lvl} V`}`, 12, 10);
  g.textAlign = 'right';
  g.fillStyle = rec ? '#6ef08a' : s.armed ? '#f0d36e' : '#9fb5c6';
  g.fillText(rec ? 'ADQUIRIENDO' : s.armed ? 'ARMADO' : run ? `#${run.id} DETENIDO` : 'DETENIDO', W - 12, 10);
  g.textAlign = 'left';
  const labels = {
    ch1: `CH1 ${fmtC(run?.div.ch1 ?? s.ch1.vdiv, 1)} V/div ${s.ch1.at === 'none' ? '—' : s.ch1.at}${s.ch1.reversed ? ' ⇄' : ''}`,
    ch2: `CH2 ${fmtC(run?.div.ch2 ?? s.ch2.adiv, 1)} A/div ${s.ch2.plugged ? 'I' : '—'}`,
  };
  for (const [i, ch] of (['ch1', 'ch2'] as const).entries()) {
    g.fillStyle = CH_COLOR[ch];
    g.fillText(labels[ch], 12 + i * 310, H - 32);
    if (!run) continue;
    const d = channelF25(run, ch);
    const n = d.x.length;
    if (n < 2) continue;
    const span = P.divsT * run.tdiv;
    const div = run.div[ch];
    g.strokeStyle = CH_COLOR[ch];
    g.lineWidth = 2;
    g.beginPath();
    for (let k = 0; k < n; k++) {
      const x = x0 + (d.t[k] / span) * pw;
      const y = y0 + ph / 2 - (d.x[k] / (div * P.divsV)) * ph;
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, Math.max(y0 - 4, Math.min(y0 + ph + 4, y)));
    }
    g.stroke();
  }
}

/** Tablero: pistas impresas del lazo, rótulos de los bornes, de los zócalos y del conmutador. */
function drawBoard(g: CanvasRenderingContext2D, W: number, H: number) {
  const B = G.board;
  const X = (x: number) => ((x - B.x0) / (B.x1 - B.x0)) * W;
  const Y = (y: number) => ((B.y1 - y) / (B.y1 - B.y0)) * H;
  g.fillStyle = '#2f6b4a';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#d9a95a';
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.lineWidth = 9;
  const path = (pts: Array<[number, number]>) => {
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
    g.stroke();
  };
  // S → contacto de carga; común del conmutador → puente del lazo → sensor → resistor → bobina → GND.
  path([[32, 24], [32, 14], [41, 14]]);
  path([[47, 14], [47, 11], [60, 11]]);
  path([[68, 11], [73, 11]]);
  path([[87, 11], [97, 11]]);
  path([[111, 11], [123, 11]]);
  path([[141, 11], [150, 11], [150, 5.5], [188, 5.5], [188, 24]]);
  // Contacto de descarga y diodo (cátodo al común, ánodo a GND).
  path([[53, 14], [53, 5.5], [70, 5.5], [70, 2]]);
  path([[47, 11], [47, 8], [56, 8]]);
  path([[159, 11], [159, 8], [64, 8]]);
  path([[173, 11], [173, 5.5]]);
  g.strokeStyle = '#e8efe9';
  g.lineWidth = 3;
  g.setLineDash([10, 8]);
  for (const [k, [cx, cy]] of Object.entries(G.slots)) {
    const b = k === 'l' ? G.coilBase : G.module;
    g.strokeRect(X(cx - b.w / 2 - 0.5), Y(cy + b.d / 2 + 0.5), X(cx + b.w / 2 + 0.5) - X(cx - b.w / 2 - 0.5), Y(cy - b.d / 2 - 0.5) - Y(cy + b.d / 2 + 0.5));
  }
  g.setLineDash([]);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Rótulos delante de los bornes y de los zócalos, donde las piezas no los tapan.
  g.font = 'bold 26px sans-serif';
  g.fillText('S +', X(G.posts.S), Y(22.3));
  g.fillText('GND', X(G.posts.GND), Y(22.3));
  g.font = 'bold 22px sans-serif';
  g.fillText('SONDA I →', X(G.slots.sense[0]), Y(6.4));
  g.fillText('R SERIE', X(G.slots.rs[0]), Y(6.4));
  g.fillText('BOBINA L', X(G.slots.l[0]), Y(6.4));
  g.fillText('DIODO (cátodo ←)', X(G.slots.d[0]), Y(6.4));
  // Delante del conmutador: detrás, la palanca abierta tapa «CARGA» desde la estación C.
  g.font = 'bold 18px sans-serif';
  g.fillText('CARGA', X(41), Y(5.4));
  g.fillText('DESCARGA', X(54), Y(5.4));
  g.font = 'bold 22px sans-serif';
  g.fillText('PUENTE A', X(64), Y(15.5));
}

/** Rótulo de un módulo: valor nominal impreso y sentido (diodo y sensor). */
function drawModuleLabel(g: CanvasRenderingContext2D, W: number, H: number, id: string, w: F25World) {
  g.fillStyle = '#f4f0e2';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#13212e';
  g.font = 'bold 40px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const r = w.resistors[id];
  const c = w.coils[id];
  let text = id;
  if (id === 'jumper01') text = 'PUENTE 0 Ω';
  else if (r) text = `${fmtC(r.nominal, 0)} Ω · 25 W`;
  else if (c) text = `${fmtC(c.nominal * 1000, 0)} mH · ${fmtC(c.rNominal, 1)} Ω${Number.isFinite(c.iSat) ? ' · 0,8 A' : ''}`;
  else if (id === 'd01') text = 'DIODO 6 A  ▶|';
  else if (id === 'cs01') text = 'SONDA I  0,1 Ω  →';
  g.fillText(text, W / 2, H / 2 + 2);
}

export { homeOf };
