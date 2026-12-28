/**
 * Vistas 3D procedurales de F26: fuente con pantalla, botón y perilla; osciloscopio con la pantalla de dos canales,
 * botones y perillas (tiempo, tensión de cada canal y nivel de disparo); tablero LC con las pistas impresas, bornes,
 * bucles de cable para la pinza, presillas y tornillos; palancas S1 y S2 y barrera de descarga; módulos enchufables
 * rotulados (capacitores bipolares, electrolítico con su franja de polaridad, bobinas con su carrete); multímetro LCR
 * con selector, REL y pantalla, sus puntas; punta del CH1, pinza de masa y pinza de corriente con sus cables.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF26`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F26Object, F26World } from '../../simulation/f26-world/types';
import { GEOF26, solidsF26, type Box, type Solid } from '../../simulation/f26-world/geometry';
import { channelF26, meterDisplayF26, recordingF26 } from '../../simulation/f26-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, bindingPost, realMaterials } from '../renderers/realism';
import { buttonRing, dressScreen, kitFit, moduleDecor, pcbDecor, realizeMaterials, setDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F26Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F26Object): void;
  dispose(): void;
}

const G = GEOF26;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF26(ctx.world);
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


export function createObjVisualF(o: F26Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const elecMat = own(new THREE.MeshStandardMaterial({ color: 0x2c4f8f, roughness: 0.4 }));
  const filmMat = own(new THREE.MeshStandardMaterial({ color: 0x3f8f5a, roughness: 0.45 }));
  const copper = own(new THREE.MeshStandardMaterial({ color: 0xb8692e, metalness: 0.7, roughness: 0.35 }));
  const ferrite = own(new THREE.MeshStandardMaterial({ color: 0x2b2b2e, roughness: 0.6 }));
  const orange = own(new THREE.MeshStandardMaterial({ color: 0xe07a1f, roughness: 0.5 }));
  const blue = own(new THREE.MeshStandardMaterial({ color: 0x2f6fbf, roughness: 0.45 }));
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

  let update: (ctx: FrameCtxF, ob: F26Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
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
      const scr = screen(384, 160, S.x0 + 2, S.x0 + 26, S.y0, 10, 18, () => undefined);
      const pw = button(red, S.x0 + 5, S.y0, 4.5, 1.3);
      const kv = button(R3.plasticBlack, S.x1 - 8, S.y0, 12, 2.6, 1.4);
      button(red, S.x1 - 12, S.y0, 4.5, 0.9, 1.2);
      button(R3.plasticBlack, S.x1 - 5, S.y0, 4.5, 0.9, 1.2);
      extraHit('power', () => [S.x0 + 3.5, S.x0 + 6.5, S.y0 - 1.2, S.y0, 3, 6]);
      extraHit('volt', () => [S.x1 - 11, S.x1 - 5, S.y0 - 1.8, S.y0, 9, 15]);
      extraHit('display', () => [S.x0 + 2, S.x0 + 26, S.y0 - 0.4, S.y0, 10, 18]);
      // Cables de la fuente al borne S y a GND del tablero.
      const cS = cable(red);
      const cG = cable(cableMat);
      stretch(cS, S3(S.x1 - 12, S.y0, 4.5), S3(G.posts.S, G.postY[1], G.board.h + 3));
      stretch(cG, S3(S.x1 - 5, S.y0, 4.5), S3(G.posts.GND, G.postY[1] + 0.2, G.board.h + 1));
      let acc = 1;
      ringR = 18;
      update = (ctx) => {
        const u = ctx.world.supply;
        pw.material = u.on ? green : red;
        kv.rotation.y = (u.setV / Math.max(1, ctx.world.params.supply.vMax)) * Math.PI * 1.5;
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
      const scr = screen(640, 400, Sc.x0 + 2, Sc.x0 + 46, Sc.y0, 5, 24, () => undefined);
      const pw = button(red, 123.5, Sc.y0, 3.5, 1.1);
      const run = button(red, 112, Sc.y0, 21, 1.4);
      const trig = button(R3.brushedSteel, 119, Sc.y0, 21, 1.4);
      button(R3.plasticBlack, 115.5, Sc.y0, 14, 2.4, 1.4);
      button(R3.brushedSteel, 123, Sc.y0, 14, 1.7, 1.2);
      button(yellow, 111, Sc.y0, 7, 1.7, 1.2);
      button(cyan, 118, Sc.y0, 7, 1.7, 1.2);
      // Entradas BNC: CH1 (amarilla) y CH2 (celeste) bajo sus perillas.
      button(brass, 111, Sc.y0, 2.6, 0.8, 1);
      button(brass, 118, Sc.y0, 2.6, 0.8, 1);
      extraHit('power', () => [122, 125, Sc.y0 - 1.2, Sc.y0, 2, 5]);
      extraHit('run', () => [110.4, 113.6, Sc.y0 - 1.2, Sc.y0, 19.4, 22.6]);
      extraHit('trig', () => [117.4, 120.6, Sc.y0 - 1.2, Sc.y0, 19.4, 22.6]);
      extraHit('tdiv', () => [112.6, 118.4, Sc.y0 - 1.8, Sc.y0, 11.2, 16.8]);
      extraHit('level', () => [121, 125, Sc.y0 - 1.6, Sc.y0, 12, 16]);
      extraHit('vdiv1', () => [109, 113, Sc.y0 - 1.6, Sc.y0, 5, 9]);
      extraHit('vdiv2', () => [116, 120, Sc.y0 - 1.6, Sc.y0, 5, 9]);
      extraHit('screen', () => [Sc.x0 + 2, Sc.x0 + 46, Sc.y0 - 0.4, Sc.y0, 5, 24]);
      let acc = 1;
      ringR = 24;
      update = (ctx) => {
        const w = ctx.world;
        pw.material = w.scope.on ? green : red;
        run.material = recordingF26(w) ? green : w.scope.armed ? yellow : red;
        trig.material = w.scope.trigger === 'off' ? R3.brushedSteel : green;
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
      for (const n of ['S', 'C', 'K', 'AUX', 'GND']) fitC(`post${n}`, n === 'GND' ? R3.plasticBlack : brass).geometry = bindingPost();
      fitB('loopS', red);
      fitB('loopL', red);
      for (const side of ['L', 'R']) {
        fitB(`clipPost${side}`, R3.brushedSteel);
        fitB(`clip${side}`, mats.chrome);
      }
      fitC('screw1', brass);
      fitC('screw2', brass);
      const s = canvasTex(1584, 312, (g) => drawBoard(g, 1584, 312));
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
      fitB('base', R3.plasticBlack);
      fitB('lever1', red);
      fitB('lever2', blue);
      const key = fitB('key', R3.brushedSteel);
      // Cara superior impresa: ranura de cada palanca con «cerrado» adelante y «abierto» atrás.
      const SW = G.sw;
      const st = canvasTex(704, 384, (g) => drawSwitchTop(g, 704, 384));
      own(st.tex);
      const plate = new THREE.Mesh(own(new THREE.PlaneGeometry(SW.x1 - SW.x0, SW.y1 - SW.y0)), own(new THREE.MeshStandardMaterial({ map: st.tex, roughness: 0.6 })));
      plate.rotation.x = -Math.PI / 2;
      plate.position.copy(S3((SW.x0 + SW.x1) / 2, (SW.y0 + SW.y1) / 2, G.board.h + SW.h + 0.02));
      body.add(plate);
      ringR = 10;
      update = (ctx) => {
        key.material = ctx.world.sw.key ? red : R3.brushedSteel;
      };
      break;
    }
    case 'capacitor':
    case 'inductor': {
      setDecor(fitB('base', moduleMat), moduleDecor(q), 0.35);
      const pol = o.kind === 'capacitor' && _w0.caps[id]?.polarized;
      if (o.kind === 'capacitor') fitC('body', pol ? elecMat : filmMat);
      else fitC('body', id === 'lhr' ? ferrite : copper);
      // Rótulo impreso sobre la base (con la marca + del electrolítico del lado que corresponde).
      const M = o.kind === 'capacitor' ? G.capModule : G.indModule;
      const s = canvasTex(448, 96, (g) => drawModuleLabel(g, 448, 96, id, _w0));
      own(s.tex);
      const label = new THREE.Mesh(own(new THREE.PlaneGeometry(M.w - 1, 2.4)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.7 })));
      label.rotation.x = -Math.PI / 2;
      body.add(label);
      ringR = o.kind === 'capacitor' ? 8 : 9;
      update = (ctx, _ob, at) => {
        const b = at(id, 'base');
        if (!b) return void (label.visible = false);
        label.visible = true;
        const rev = ctx.world.slots.c === id && ctx.world.capReversed;
        label.rotation.z = rev ? Math.PI : 0;
        label.position.copy(S3((b[0] + b[1]) / 2, b[2] + 1.4, b[5] + 0.02));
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
      const rel = button(R3.brushedSteel, D.x0 + 4, D.y0, 2.4, 1.1);
      const s = canvasTex(256, 96, (g) => lcd(g, 256, 96, 'OFF V Ω C L', '#f2c230', '#13212e'));
      own(s.tex);
      const dialLbl = new THREE.Mesh(own(new THREE.PlaneGeometry(14, 2.4)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.7 })));
      dialLbl.rotation.x = -Math.PI / 2;
      dialLbl.position.copy(S3((D.x0 + D.x1) / 2, D.y0 + 2.6, D.h + 0.02));
      body.add(dialLbl);
      extraHit('dial', () => [D.x0 + 9, D.x1 - 9, D.y0 + 7, D.y1 - 5, D.h, D.h + 1.4]);
      extraHit('rel', () => [D.x0 + 2.6, D.x0 + 5.4, D.y0 - 1.2, D.y0, 1, 3.8]);
      extraHit('display', () => [D.x0 + 3, D.x1 - 3, D.y0 - 0.4, D.y0, 4.5, 8.2]);
      let acc = 1;
      ringR = 16;
      update = (ctx) => {
        const m = ctx.world.meter;
        const ang = { off: 0, V: 1, ohm: 2, C: 3, L: 4 }[m.mode] * (Math.PI / 5) - Math.PI / 2;
        const cx = (D.x0 + D.x1) / 2;
        const cy = (D.y0 + D.y1) / 2 + 2;
        ptr.position.copy(S3(cx + Math.cos(ang) * 1.6, cy + Math.sin(ang) * 1.6, D.h + 1.05));
        ptr.rotation.y = -ang;
        ptr.scale.set(3, 0.3, 0.5);
        rel.material = m.nulled ? green : R3.brushedSteel;
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        const d = meterDisplayF26(ctx.world);
        const dec = d.unit === 'Ω' ? 2 : d.unit === 'µF' ? 1 : d.unit === 'mH' ? 1 : 3;
        const txt = m.mode === 'off' ? '' : !Number.isFinite(d.v) ? (d.flags.includes('OL') ? 'O.L' : '----') : `${d.v.toFixed(dec)} ${d.unit}`;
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
        stretch(c1, S3(D.x0 + 8, D.y0, 2), S3(p.x + 0.8, p.y, p.z + 1));
        stretch(c2, S3(D.x0 + 6.5, D.y0, 2), S3(p.x - 0.8, p.y, p.z + 1));
      };
      break;
    }
    case 'scopeProbe':
    case 'groundClip': {
      const mat = id === 'ch1p' ? yellow : R3.plasticBlack;
      fitB('body', mat);
      const c = cable(id === 'gnd01' ? cableMat : mat);
      ringR = 3;
      update = (ctx, ob) => {
        const p = ob.support === 'hand' ? ob.pose : objRoom(ctx.world, id);
        stretch(c, S3(id === 'gnd01' ? 112 : 111, G.scope.y0, 2.6), S3(p.x, p.y, p.z + 1.5));
      };
      break;
    }
    case 'clamp': {
      fitB('jaw', orange);
      const c = cable(cyan);
      // Flecha de sentido y botón ZERO sobre la mordaza.
      const s = canvasTex(256, 128, () => undefined);
      own(s.tex);
      const top = new THREE.Mesh(own(new THREE.PlaneGeometry(4, 2)), own(new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false })));
      top.rotation.x = -Math.PI / 2;
      body.add(top);
      const zero = shadowed(new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(cylGeo, R3.brushedSteel));
      body.add(zero);
      const jawTop = (ctx: FrameCtxF) => solidsOf(ctx).find((x) => x.obj === id && x.part === 'jaw')?.b ?? null;
      extraHit('arrow', (ctx) => {
        const b = jawTop(ctx);
        return b && ctx.world.objects[id]?.support !== 'hand' ? [b[0], b[0] + (b[1] - b[0]) * 0.6, b[2], b[3], b[5], b[5] + 0.6] : null;
      });
      extraHit('zero', (ctx) => {
        const b = jawTop(ctx);
        return b && ctx.world.objects[id]?.support !== 'hand' ? [b[1] - 1.6, b[1], (b[2] + b[3]) / 2 - 0.8, (b[2] + b[3]) / 2 + 0.8, b[5], b[5] + 0.8] : null;
      });
      let lastDir = 0;
      ringR = 5;
      update = (ctx, ob, at) => {
        const p = ob.support === 'hand' ? ob.pose : objRoom(ctx.world, id);
        stretch(c, S3(118, G.scope.y0, 2.6), S3(p.x, p.y, p.z + 1.2));
        const b = at(id, 'jaw');
        if (!b) return;
        top.position.copy(S3(b[0] + (b[1] - b[0]) * 0.35, (b[2] + b[3]) / 2, b[5] + 0.03));
        zero.position.copy(S3(b[1] - 0.8, (b[2] + b[3]) / 2, b[5] + 0.25));
        zero.scale.set(0.6, 0.5, 0.6);
        zero.material = ctx.world.clamp.zeroed ? green : R3.brushedSteel;
        if (ctx.world.clamp.dir !== lastDir) {
          lastDir = ctx.world.clamp.dir;
          drawClampArrow(s.g, 256, 128, lastDir);
          s.redraw();
        }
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
        // Las piezas finas (puntas, pinza de masa) se agrandan un poco para poder tomarlas con el puntero.
        const thin = s.obj === 'ch1p' || s.obj === 'gnd01' ? 0.6 : 0;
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

/** Pantalla de la fuente: tensión fijada, salida y protección contra sobretensión. */
function drawSupply(g: CanvasRenderingContext2D, w: F26World) {
  const W = 384;
  const H = 160;
  const u = w.supply;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = u.on ? '#6ef08a' : '#3d5c47';
  g.font = 'bold 52px Consolas, ui-monospace, monospace';
  g.fillText(`${fmtC(u.setV, 2)} V`, 14, 12);
  g.font = 'bold 28px Consolas, ui-monospace, monospace';
  g.fillStyle = u.ovp ? '#ff6a5a' : u.on ? '#f0d36e' : '#59665e';
  g.fillText(u.ovp ? 'OVP · SALIDA CORTADA' : u.on ? 'SALIDA ON' : 'SALIDA OFF', 14, 86);
  g.font = '22px Consolas, ui-monospace, monospace';
  g.fillStyle = '#59665e';
  g.fillText(`máx ${w.params.supply.vMax} V`, 14, 124);
}

const CH_COLOR: Record<string, string> = { ch1: '#f0d36e', ch2: '#6ec8f0' };
const fmtT = (s: number) => (s >= 1 ? `${fmtC(s, 0)} s` : s >= 1e-3 ? `${fmtC(s * 1000, s < 1e-2 ? 1 : 0)} ms` : `${fmtC(s * 1e6, 0)} µs`);

/** Pantalla del osciloscopio: retícula de 10 × 8 divisiones, trazas del último registro con sus escalas, nivel de
 *  disparo y estado (armado, adquiriendo, detenido). Apagado no muestra nada. */
function drawScope(g: CanvasRenderingContext2D, w: F26World) {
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
  const rec = recordingF26(w);
  const run = rec ?? (w.runOrder.length ? w.runs[w.runOrder[w.runOrder.length - 1]] : null);
  const tdiv = run?.tdiv ?? s.tdiv;
  g.font = 'bold 20px Consolas, ui-monospace, monospace';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.fillStyle = '#9fb5c6';
  const trig = s.trigger === 'off' ? 'libre' : `${s.trigger === 'rise' ? '↑' : '↓'} ${fmtC(s.trigLevel, 1)} V`;
  g.fillText(`${fmtT(tdiv)}/div · disp ${trig}`, 12, 10);
  g.textAlign = 'right';
  g.fillStyle = rec ? '#6ef08a' : s.armed ? '#f0d36e' : '#9fb5c6';
  g.fillText(rec ? 'ADQUIRIENDO' : s.armed ? 'ARMADO' : run ? `#${run.id} DETENIDO` : 'DETENIDO', W - 12, 10);
  g.textAlign = 'left';
  // Nivel de disparo (marca a la izquierda, en la escala del CH1).
  if (s.trigger !== 'off') {
    const ly = y0 + ph / 2 - (s.trigLevel / (s.ch1.vdiv * P.divsV)) * ph;
    g.fillStyle = CH_COLOR.ch1;
    g.beginPath();
    g.moveTo(x0 - 14, ly - 7);
    g.lineTo(x0, ly);
    g.lineTo(x0 - 14, ly + 7);
    g.fill();
  }
  for (const [i, ch] of (['ch1', 'ch2'] as const).entries()) {
    g.fillStyle = CH_COLOR[ch];
    const vdiv = run?.vdiv[ch] ?? (ch === 'ch1' ? s.ch1.vdiv : s.ch2.vdiv);
    const where = ch === 'ch1' ? (s.ch1.tip === 'none' ? '—' : s.ch1.tip) : `pinza ${w.clamp.at === 'none' ? '—' : w.clamp.at}`;
    g.fillText(`${ch.toUpperCase()} ${fmtC(vdiv, vdiv < 0.1 ? 2 : vdiv < 1 ? 1 : 0)} V/div ${where}`, 12 + i * 310, H - 32);
    if (!run) continue;
    const d = channelF26(run, ch);
    const n = d.x.length;
    if (n < 2) continue;
    const span = P.divsT * run.tdiv;
    g.strokeStyle = CH_COLOR[ch];
    g.lineWidth = 2;
    g.beginPath();
    for (let k = 0; k < n; k++) {
      const x = x0 + (d.t[k] / span) * pw;
      const y = y0 + ph / 2 - (d.x[k] / (run.vdiv[ch] * P.divsV)) * ph;
      if (k === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
}

/** Tablero: pistas impresas del circuito y rótulos de bornes, zócalos, palancas, barrera y bucles. */
/** Cara superior de la base de las palancas: ranuras y posiciones. */
function drawSwitchTop(g: CanvasRenderingContext2D, W: number, H: number) {
  const S = G.sw;
  const X = (x: number) => ((x - S.x0) / (S.x1 - S.x0)) * W;
  const Y = (y: number) => ((S.y1 - y) / (S.y1 - S.y0)) * H;
  g.fillStyle = '#1d2228';
  g.fillRect(0, 0, W, H);
  const cy = (S.y0 + S.y1) / 2;
  for (const x of [S.s1x, S.s2x]) {
    g.fillStyle = '#0b0d10';
    g.fillRect(X(x - 0.6), Y(cy + 3.6), X(x + 0.6) - X(x - 0.6), Y(cy - 3.6) - Y(cy + 3.6));
  }
  g.fillStyle = '#e8e8e8';
  g.font = 'bold 34px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const mid = X((S.s1x + S.s2x) / 2);
  g.fillText('ABIERTO', mid, Y(cy + 4.4));
  g.fillStyle = '#7fe08a';
  g.fillText('CERRADO', mid, Y(cy - 4.4));
}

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
  // S → S1 → 220 Ω → nodo C (zócalos c y cp) → S2 → bobina → GND; barrera K: C → 100 Ω → GND.
  path([[40, 24], [40, 21], [44, 21], [44, 18]]);
  path([[44, 9], [44, 5.5], [66, 5.5]]);
  path([[66, 5.5], [70, 5.5], [70, 12], [77, 12]]);
  path([[76, 24], [76, 21], [91, 21], [91, 12]]);
  path([[91, 21], [111, 21], [111, 12]]);
  path([[54, 18], [54, 21], [76, 21]]);
  path([[54, 9], [54, 3.8], [124, 3.8], [124, 13]]);
  path([[140, 13], [150, 13], [150, 21], [158, 21], [158, 24]]);
  path([[65, 15], [65, 13.5], [72, 13.5]]);
  path([[65, 21], [65, 22.5], [118, 22.5], [118, 24]]);
  path([[146, 24], [146, 22], [111, 22]]);
  g.strokeStyle = '#e8efe9';
  g.lineWidth = 3;
  g.setLineDash([10, 8]);
  for (const [k, [cx, cy]] of Object.entries(G.slots)) {
    const M = k === 'l' ? G.indModule : G.capModule;
    g.strokeRect(X(cx - M.w / 2 - 0.5), Y(cy + M.d / 2 + 0.5), X(cx + M.w / 2 + 0.5) - X(cx - M.w / 2 - 0.5), Y(cy - M.d / 2 - 0.5) - Y(cy + M.d / 2 + 0.5));
  }
  g.setLineDash([]);
  g.fillStyle = '#ffffff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  // Bornes: el rótulo va delante de cada borne, donde no lo tapan las sondas apoyadas encima.
  g.font = 'bold 26px sans-serif';
  for (const [n, x] of Object.entries(G.posts)) g.fillText(n, X(x), Y(22.3));
  // Zócalos y elementos: rótulos delante, donde el módulo no los tapa.
  g.font = 'bold 22px sans-serif';
  g.fillText('C', X(G.slots.c[0]), Y(6.6));
  g.fillText('C AUX (paralelo)', X(G.slots.cp[0]), Y(6.6));
  g.fillText('L', X(G.slots.l[0]), Y(6.6));
  g.fillText('S1', X(G.sw.s1x), Y(5.9));
  g.fillText('S2', X(G.sw.s2x), Y(5.9));
  g.fillText('220 Ω', X(70), Y(8.2));
  g.fillText('100 Ω', X(65), Y(14.4) - 22);
  g.font = 'bold 18px sans-serif';
  g.fillText('I fuente', X(G.loops.S[0]), Y(G.loops.S[1] - 3.2));
  g.fillText('I bobina', X(G.loops.L[0]), Y(G.loops.L[1] - 3.2));
}

/** Rótulo de un módulo: valor y tolerancia; polaridad del electrolítico. */
function drawModuleLabel(g: CanvasRenderingContext2D, W: number, H: number, id: string, w: F26World) {
  g.fillStyle = '#f4f0e2';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#13212e';
  g.font = 'bold 42px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const c = w.caps[id];
  const l = w.inds[id];
  let text = id;
  if (c) text = `${fmtC(c.nominal * 1e6, 0)} µF ${c.vMax} V${c.polarized ? '' : ' NP'}`;
  else if (l) text = `${fmtC(l.nominal * 1000, 0)} mH${id === 'lhr' ? ' · hilo fino' : ''}`;
  g.fillText(text, W / 2, H / 2 + 2);
  if (c?.polarized) {
    g.fillStyle = '#c0392b';
    g.font = 'bold 64px sans-serif';
    g.fillText('+', W - 30, H / 2);
    g.fillStyle = '#13212e';
    g.fillText('−', 30, H / 2);
  }
}

/** Flecha de sentido de la pinza de corriente (hacia +x o −x de la mesada). */
function drawClampArrow(g: CanvasRenderingContext2D, W: number, H: number, dir: number) {
  g.fillStyle = '#1e2226';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#ffffff';
  g.font = 'bold 96px sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(dir === 1 ? '→' : '←', W / 2, H / 2 + 4);
}

export { homeOf };
