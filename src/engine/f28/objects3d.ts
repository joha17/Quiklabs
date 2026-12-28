/**
 * Vistas 3D procedurales de F28: lámpara de Hg con su ventana, rendija con perilla, colimador sobre postes, mesa de la
 * red con la red, perilla y traba, brazo del detector que gira alrededor de la mesa, lector con pantalla y botones,
 * simulador solar con abertura, rueda de perfiles y etiqueta, fibra con su cable, riel con la regla impresa, lámpara
 * de filamento o panel difusor, carro del sensor con el cabezal y la tapa, polarizadores con su aro, filtro de color,
 * bandeja, fuente de alimentación, unidad del luxómetro y el interruptor de las luces de la sala.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF28`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo (el brazo se dibuja girado sobre las mismas medidas).
 * Las vistas SOLO leen el estado; cada pieza funcional tiene colisionadores invisibles (`userData {objId, part}`).
 */
import * as THREE from 'three';
import type { F28Object, F28World } from '../../simulation/f28-world/types';
import { GEOF28, armPoint, opticBoxes, railX, sensorX, solidsF28, type Box, type Solid } from '../../simulation/f28-world/geometry';
import { countsDisplayF28, encoderDisplayF28, luxDisplayF28, luxRangeF28, railLampOnF28, supplyPowerF28 } from '../../simulation/f28-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { buttonRing, dressScreen, kitFit, railDecor, realizeMaterials, setDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F28Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F28Object): void;
  dispose(): void;
}

const G = GEOF28;
const DEGR = Math.PI / 180;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF28(ctx.world);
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


export function createObjVisualF(o: F28Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const alu = own(new THREE.MeshStandardMaterial({ color: 0xb9c2ca, metalness: 0.75, roughness: 0.35 }));
  const greyCase = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
  const glow = (hex: number) => own(new THREE.MeshStandardMaterial({ color: 0x222222, emissive: hex, emissiveIntensity: 0, roughness: 0.4 }));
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

  let update: (ctx: FrameCtxF, ob: F28Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;
  switch (o.kind) {
    case 'hglamp': {
      fitB('base', R3.anodBlack);
      const housing = fitB('housing', greyCase);
      // Ventana de cuarzo hacia la rendija (+x): violeta cuando la lámpara está caliente.
      const win = new THREE.Mesh(own(new THREE.PlaneGeometry(1, 1)), glow(0xb9a6ff));
      win.rotation.y = Math.PI / 2;
      body.add(win);
      ringR = 7;
      update = (ctx, _ob, at) => {
        const b = at(id, 'housing');
        if (!b) return;
        win.scale.set(3, 3, 1);
        win.position.copy(S3(b[1] + 0.03, (b[2] + b[3]) / 2, G.hg.window));
        (win.material as THREE.MeshStandardMaterial).emissiveIntensity = ctx.world.hg.on ? 0.4 + 2 * ctx.world.hg.warm : 0;
        housing.material = greyCase;
      };
      break;
    }
    case 'slit': {
      fitB('stand', R3.anodBlack);
      const plate = fitB('plate', R3.anodBlack);
      fitC('knob', R3.plasticBlack);
      ringR = 6;
      update = (ctx) => {
        plate.material = ctx.world.spectro.shutter ? red : R3.anodBlack;
      };
      break;
    }
    case 'collimator': {
      fitC('tube', R3.plasticBlack, 'cylX');
      for (const px of G.collimator.posts) fitB(`post${px}`, R3.anodBlack);
      ringR = 10;
      break;
    }
    case 'grating': {
      fitC('table', R3.anodBlack);
      fitB('grating', own(new THREE.MeshStandardMaterial({ color: 0x9fb4d8, metalness: 0.95, roughness: 0.12, emissive: 0x30204a, emissiveIntensity: 0.25 })));
      fitC('knob', R3.plasticBlack, 'cylY');
      const lock = fitB('lock', green);
      ringR = 10;
      update = (ctx) => {
        lock.material = ctx.world.spectro.tableLocked ? green : red;
      };
      break;
    }
    case 'arm': {
      // El brazo se dibuja girado (las cajas del dominio son las envolventes de cada tramo).
      const A = G.arm;
      const tube = shadowed(new THREE.Mesh(unitBox, alu));
      const head = shadowed(new THREE.Mesh(unitBox, R3.plasticBlack));
      const foot = shadowed(new THREE.Mesh(cylGeo, R3.anodBlack));
      const slitMark = new THREE.Mesh(unitBox, own(new THREE.MeshBasicMaterial({ color: 0xf0f0f0 })));
      body.add(tube, head, foot, slitMark);
      ringR = 6;
      update = (ctx) => {
        const w = ctx.world;
        const a = w.spectro.armDeg * DEGR;
        const place = (m: THREE.Object3D, r0: number, r1: number, hw: number, z0: number, z1: number) => {
          const p = armPoint(w, (r0 + r1) / 2);
          m.position.copy(S3(p.x, p.y, (z0 + z1) / 2));
          m.rotation.set(0, a, 0);
          m.scale.set(r1 - r0, z1 - z0, hw * 2);
        };
        place(tube, A.r0, A.r1, A.hw, A.z0, A.z1);
        place(head, A.head.r0, A.head.r1, A.head.hw, A.head.z0, A.head.z1);
        place(slitMark, A.head.r0 - 0.06, A.head.r0 - 0.02, 0.6, G.axisZ - 1.5, G.axisZ + 1.5);
        const f = armPoint(w, A.foot.r);
        foot.position.copy(S3(f.x, f.y, A.foot.z1 / 2));
        foot.scale.set(A.foot.hw, A.foot.z1, A.foot.hw);
      };
      break;
    }
    case 'readout': {
      const R = G.readout;
      fitB('body', greyCase);
      const scr = screen(512, 288, R.x0 + 1, R.x0 + 17, R.y0, 3, 11, () => undefined);
      const pw = button(red, 170, R.y0, 10, 1.2);
      button(R3.plasticBlack, 174, R.y0, 10, 1.2);
      button(mats.plasticBlue, 170, R.y0, 6.5, 1.2);
      button(mats.plasticBlue, 174, R.y0, 6.5, 1.2);
      button(mats.plasticYellow, 172, R.y0, 3, 1.3);
      extraHit('power', () => [168.5, 171.5, R.y0 - 1, R.y0, 8.5, 11.5]);
      extraHit('gain', () => [172.5, 175.5, R.y0 - 1, R.y0, 8.5, 11.5]);
      extraHit('zeroDark', () => [168.5, 171.5, R.y0 - 1, R.y0, 5, 8]);
      extraHit('zeroAngle', () => [172.5, 175.5, R.y0 - 1, R.y0, 5, 8]);
      extraHit('read', () => [170.5, 173.5, R.y0 - 1, R.y0, 1.5, 4.5]);
      extraHit('display', () => [R.x0 + 1, R.x0 + 17, R.y0 - 0.4, R.y0, 3, 11]);
      let acc = 1;
      ringR = 14;
      update = (ctx) => {
        pw.material = ctx.world.spectro.power ? green : red;
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        drawReadout(scr.g, ctx.world);
        scr.redraw();
      };
      break;
    }
    case 'solar': {
      const S = G.solar;
      fitB('body', mats.enamel);
      // Abertura (cilindro con el eje en y) y su obturador; rueda de perfiles; etiqueta de procedencia.
      const ap = shadowed(new THREE.Mesh(cylGeo, glow(0xfff2c8)));
      ap.rotation.x = Math.PI / 2;
      ap.scale.set(S.aperture.r, 0.6, S.aperture.r);
      ap.position.copy(S3(S.aperture.x, S.y0 - 0.3, S.aperture.z));
      body.add(ap);
      // Bisel negro alrededor de la abertura.
      const bezel = shadowed(new THREE.Mesh(own(new THREE.TorusGeometry(S.aperture.r + 0.35, 0.35, 12, 48)), R3.anodBlack));
      bezel.position.copy(S3(S.aperture.x, S.y0 - 0.2, S.aperture.z));
      body.add(bezel);
      const lamp = button(red, S.x0 + 4, S.y0, 22, 1.3);
      const shut = button(R3.plasticBlack, S.x0 + 4, S.y0, 17, 1.3);
      const wheel = button(mats.plasticBlue, S.x0 + 12, S.y0, 21, 2.6, 1);
      const label = screen(512, 256, S.aperture.x + 7, S.x1 - 2, S.y0, 15, 24, () => undefined);
      const port = button(R3.anodBlack, S.port.x, S.y0, S.port.z, 1.4, 1.2);
      void port;
      extraHit('lamp', () => [S.x0 + 2.5, S.x0 + 5.5, S.y0 - 1, S.y0, 20.5, 23.5]);
      extraHit('shutter', () => [S.x0 + 2.5, S.x0 + 5.5, S.y0 - 1, S.y0, 15.5, 18.5]);
      extraHit('profile', () => [S.x0 + 9.4, S.x0 + 14.6, S.y0 - 1.2, S.y0, 18.4, 23.6]);
      extraHit('label', () => [S.aperture.x + 7, S.x1 - 2, S.y0 - 0.4, S.y0, 15, 24]);
      let last = '';
      ringR = 20;
      update = (ctx) => {
        const s = ctx.world.solar;
        lamp.material = s.lampOn ? green : red;
        shut.material = s.shutter ? mats.plasticYellow : R3.plasticBlack;
        (ap.material as THREE.MeshStandardMaterial).emissiveIntensity = s.lampOn && s.shutter ? 2.2 : s.lampOn ? 0.15 : 0;
        wheel.rotation.y = s.profile === 'AM0' ? 0 : s.profile === 'AM15' ? 2.1 : 4.2;
        const key = `${s.profile}|${s.lampOn}|${s.shutter}`;
        if (key !== last) {
          last = key;
          drawSolarLabel(label.g, ctx.world);
          label.redraw();
        }
      };
      break;
    }
    case 'fiber': {
      fitB('stand', R3.anodBlack);
      fitB('tip', R3.brushedSteel);
      const cable = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.35, 0.35, 1, 8)), own(new THREE.MeshStandardMaterial({ color: 0xe07a1f, roughness: 0.5 }))));
      body.add(cable);
      ringR = 5;
      update = (_ctx, _ob, at) => {
        const tip = at(id, 'tip');
        if (!tip) return;
        const a = S3(G.solar.port.x, G.solar.y0 - 0.6, G.solar.port.z);
        const b = S3((tip[0] + tip[1]) / 2, tip[3], (tip[4] + tip[5]) / 2);
        stretch(cable, a, b);
      };
      break;
    }
    case 'rail': {
      const Rl = G.rail;
      setDecor(fitB('beam', alu), railDecor(q), 0.35);
      // Regla impresa en la cara superior: cero en el filamento, 160 cm.
      const s = canvasTex(4096, 96, (g) => drawScale(g, 4096, 96, Rl.x1 - Rl.x0, Rl.zero - Rl.x0, 0, 160));
      own(s.tex);
      const strip = new THREE.Mesh(own(new THREE.PlaneGeometry(Rl.x1 - Rl.x0, Rl.y1 - Rl.y0)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.8 })));
      strip.rotation.x = -Math.PI / 2;
      strip.position.copy(S3((Rl.x0 + Rl.x1) / 2, (Rl.y0 + Rl.y1) / 2, Rl.h + 0.02));
      strip.receiveShadow = true;
      body.add(strip);
      ringR = 16;
      break;
    }
    case 'bulb': {
      fitB('post', R3.anodBlack);
      fitB('housing', R3.anodBlack);
      const face = new THREE.Mesh(own(new THREE.CircleGeometry(2.2, 32)), glow(0xffc27a));
      face.rotation.y = Math.PI / 2;
      body.add(face);
      ringR = 7;
      update = (ctx, _ob, at) => {
        const b = at(id, 'housing');
        const on = ctx.world.rail.source === 'bulb';
        face.visible = on && !!b;
        if (!b) return;
        face.position.copy(S3(b[1] + 0.03, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2));
        const T = ctx.world.rail.filamentK;
        (face.material as THREE.MeshStandardMaterial).emissiveIntensity = T > 900 ? Math.min(3, ((T - 900) / 1950) ** 2 * 3) : 0;
      };
      break;
    }
    case 'panel': {
      fitB('post', R3.anodBlack);
      fitB('housing', mats.enamel);
      const face = new THREE.Mesh(own(new THREE.PlaneGeometry(1, 1)), glow(0xf4f8ff));
      face.rotation.y = Math.PI / 2;
      body.add(face);
      ringR = 9;
      update = (ctx, _ob, at) => {
        const b = at(id, 'housing');
        const on = ctx.world.rail.source === 'panel';
        face.visible = on && !!b;
        if (!b) return;
        face.scale.set(b[3] - b[2] - 1, b[5] - b[4] - 1, 1);
        face.position.copy(S3(b[1] + 0.03, (b[2] + b[3]) / 2, (b[4] + b[5]) / 2));
        (face.material as THREE.MeshStandardMaterial).emissiveIntensity = 2 * ctx.world.rail.panelOut;
      };
      break;
    }
    case 'supply': {
      const Su = G.supply;
      fitB('body', greyCase);
      const scr = screen(384, 160, Su.x0 + 2, Su.x0 + 17, Su.y0, 6, 12, () => undefined);
      const pw = button(red, Su.x0 + 21, Su.y0, 9, 1.3);
      button(R3.plasticBlack, Su.x0 + 26, Su.y0, 11, 1.2);
      button(R3.plasticBlack, Su.x0 + 26, Su.y0, 7, 1.2);
      extraHit('power', () => [Su.x0 + 19.5, Su.x0 + 22.5, Su.y0 - 1, Su.y0, 7.5, 10.5]);
      extraHit('vUp', () => [Su.x0 + 24.5, Su.x0 + 27.5, Su.y0 - 1, Su.y0, 9.5, 12.5]);
      extraHit('vDown', () => [Su.x0 + 24.5, Su.x0 + 27.5, Su.y0 - 1, Su.y0, 5.5, 8.5]);
      extraHit('display', () => [Su.x0 + 2, Su.x0 + 17, Su.y0 - 0.4, Su.y0, 6, 12]);
      let acc = 1;
      ringR = 14;
      update = (ctx) => {
        const r = ctx.world.rail;
        pw.material = r.supplyOn ? green : red;
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        const on = railLampOnF28(ctx.world);
        const P = supplyPowerF28(ctx.world);
        lcd2(scr.g, 384, 160, r.supplyOn ? `${r.volts.toFixed(1)} V` : '-.- V', r.supplyOn ? `${on ? (P / Math.max(0.1, r.volts)).toFixed(2) : '0.00'} A` : '', '#0d1a12', '#6ef08a');
        scr.redraw();
      };
      break;
    }
    case 'luxhead': {
      fitB('carriage', alu);
      fitB('post', R3.anodBlack);
      fitB('head', R3.plasticBlack);
      const disc = shadowed(new THREE.Mesh(cylGeo, mats.enamel));
      const idx = new THREE.Mesh(unitBox, own(new THREE.MeshBasicMaterial({ color: 0xd0302a })));
      body.add(disc, idx);
      ringR = 5;
      update = (ctx) => {
        const w = ctx.world;
        const sx = sensorX(w);
        const Sn = G.sensor;
        const h = w.rail.headDeg * DEGR;
        const cx = sx + Sn.headD / 2;
        const zc = (Sn.z0 + Sn.z1) / 2;
        // Difusor coseno en la cara del cabezal que mira a la fuente (−x), girado con el cabezal.
        disc.position.copy(S3(cx - (Sn.headD / 2 + 0.1) * Math.cos(h), G.rail.y - (Sn.headD / 2 + 0.1) * Math.sin(h), zc));
        disc.rotation.set(0, -h, Math.PI / 2);
        disc.scale.set(2.4, 0.3, 2.4);
        disc.visible = !w.lux.capOn;
        // Índice rojo sobre la regla (frente del carro, en x del índice).
        idx.position.copy(S3(sx, G.rail.y0 - 0.6, G.rail.h + 0.8));
        idx.scale.set(0.15, 1.6, 0.4);
      };
      break;
    }
    case 'cap': {
      fitB('cap', R3.plasticBlack);
      ringR = 4;
      break;
    }
    case 'polarizer':
    case 'filter': {
      fitB('base', R3.anodBlack);
      const isPol = o.kind === 'polarizer';
      const glassMat = own(new THREE.MeshStandardMaterial({ color: isPol ? 0x4a4f5a : 0x2e9d57, roughness: 0.2, transparent: true, opacity: 0.75, side: THREE.DoubleSide }));
      fitC('frame', glassMat, 'cylX');
      const tick = new THREE.Mesh(unitBox, own(new THREE.MeshBasicMaterial({ color: 0xffd34a })));
      body.add(tick);
      if (!isPol) fitB('tray', mats.wood, 'tray01');
      ringR = 5;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        const b = at(id, 'frame');
        if (!b) return;
        if (!isPol) {
          const c = w.filter.color;
          glassMat.color.setHex(c === 'red' ? 0xd23a2a : c === 'blue' ? 0x2f5fd1 : 0x2e9d57);
          tick.visible = false;
          return;
        }
        const deg = w.pols[id as 'pol1' | 'pol2'].deg * DEGR;
        const cy = (b[2] + b[3]) / 2;
        const cz = (b[4] + b[5]) / 2;
        const r = Math.min(b[3] - b[2], b[5] - b[4]) / 2 - 0.8;
        // Marca del eje de transmisión en el aro (0° = vertical).
        tick.position.copy(S3(b[0] - 0.08, cy + r * Math.sin(deg), cz + r * Math.cos(deg)));
        tick.rotation.set(-deg, 0, 0);
        tick.scale.set(0.12, 1.6, 0.4);
        tick.visible = true;
      };
      break;
    }
    case 'luxmeter': {
      const Lx = G.luxmeter;
      fitB('body', mats.plasticYellow);
      const scr = screen(384, 160, Lx.x0 + 2, Lx.x0 + 16, Lx.y0, 3.5, 9, () => undefined);
      const pw = button(red, 325, Lx.y0, 7.8, 1);
      button(R3.plasticBlack, 329, Lx.y0, 7.8, 1);
      button(R3.plasticBlack, 333, Lx.y0, 7.8, 1);
      button(mats.plasticBlue, 325, Lx.y0, 4, 1);
      button(mats.plasticBlue, 329, Lx.y0, 4, 1);
      extraHit('power', () => [323.8, 326.2, Lx.y0 - 1, Lx.y0, 6.6, 9]);
      extraHit('mode', () => [327.8, 330.2, Lx.y0 - 1, Lx.y0, 6.6, 9]);
      extraHit('range', () => [331.8, 334.2, Lx.y0 - 1, Lx.y0, 6.6, 9]);
      extraHit('zero', () => [323.8, 326.2, Lx.y0 - 1, Lx.y0, 2.8, 5.2]);
      extraHit('read', () => [327.8, 330.2, Lx.y0 - 1, Lx.y0, 2.8, 5.2]);
      extraHit('display', () => [Lx.x0 + 2, Lx.x0 + 16, Lx.y0 - 0.4, Lx.y0, 3.5, 9]);
      let acc = 1;
      ringR = 14;
      update = (ctx) => {
        const l = ctx.world.lux;
        pw.material = l.power ? green : red;
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        const d = luxDisplayF28(ctx.world);
        const { range, res, unit } = luxRangeF28(ctx.world);
        const dec = Math.max(0, -Math.floor(Math.log10(res) + 1e-9));
        const main = !l.power ? '' : !l.plugged ? '- - -' : d.over ? '1 . . .' : Number.isFinite(d.v) ? d.v.toFixed(dec) : '- - -';
        lcd2(scr.g, 384, 160, main, l.power ? `${unit} · ${range} ${unit === 'lx' ? 'lx' : ''}${l.capOn ? ' · tapa' : ''}` : '', '#c9d6b0', '#13212e');
        scr.redraw();
      };
      break;
    }
    case 'lights': {
      const Li = G.lights;
      fitB('body', mats.enamel);
      const tg = button(R3.plasticBlack, (Li.x0 + Li.x1) / 2, Li.y0, 10, 1.4, 1.2);
      extraHit('toggle', () => [Li.x0 + 3, Li.x1 - 3, Li.y0 - 1.2, Li.y0, 8, 12]);
      ringR = 8;
      update = (ctx) => {
        tg.rotation.z = ctx.world.rail.roomLights ? 0.5 : -0.5;
        tg.material = ctx.world.rail.roomLights ? mats.plasticYellow : R3.plasticBlack;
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
/** Pantalla de dos renglones: valor principal y detalle. */
function lcd2(g: CanvasRenderingContext2D, W: number, H: number, main: string, sub: string, bg: string, fg: string) {
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${Math.round(H * 0.46)}px Consolas, ui-monospace, monospace`;
  g.fillText(main, W / 2, H * 0.4);
  g.font = `${Math.round(H * 0.2)}px Consolas, ui-monospace, monospace`;
  g.fillText(sub, W / 2, H * 0.82);
}

/** Pantalla del lector: ángulo del codificador, cuentas, ganancia y el barrido registrado (cuentas vs ángulo). */
function drawReadout(g: CanvasRenderingContext2D, w: F28World) {
  const W = 512;
  const H = 288;
  const sp = w.spectro;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  if (!sp.power) return;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.font = 'bold 40px Consolas, ui-monospace, monospace';
  g.fillStyle = '#6ef08a';
  g.fillText(`${encoderDisplayF28(w).toFixed(2)}°`, 12, 8);
  const c = countsDisplayF28(w);
  g.fillStyle = Number.isFinite(c) && c >= w.params.det.maxCounts ? '#ff6a4a' : '#6ec8f0';
  g.fillText(Number.isFinite(c) ? `${c}` : '----', 260, 8);
  g.font = '20px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  g.fillText(`G×${sp.gain} · ${sp.encZeroed ? 'cero θ' : 'sin cero θ'} · ${sp.darkZeroed ? 'oscuridad restada' : 'sin cero oscuro'}`, 12, 56);
  const x0 = 10;
  const y0 = 86;
  const pw = W - 20;
  const ph = H - 96;
  g.strokeStyle = '#24402e';
  g.lineWidth = 1;
  g.strokeRect(x0, y0, pw, ph);
  const s = sp.scan;
  if (s.length < 2) return;
  let lo = Infinity;
  let hi = -Infinity;
  let cmax = 1;
  for (const [a, n] of s) {
    lo = Math.min(lo, a);
    hi = Math.max(hi, a);
    cmax = Math.max(cmax, n);
  }
  const span = Math.max(0.05, hi - lo);
  const pts = [...s].sort((p, q) => p[0] - q[0]);
  g.strokeStyle = '#6ec8f0';
  g.lineWidth = 2;
  g.beginPath();
  pts.forEach(([a, n], i) => {
    const x = x0 + ((a - lo) / span) * pw;
    const y = y0 + ph - (n / cmax) * (ph - 8);
    if (i === 0) g.moveTo(x, y);
    else g.lineTo(x, y);
  });
  g.stroke();
  g.fillStyle = '#9fb5a6';
  g.font = '16px Consolas, ui-monospace, monospace';
  g.fillText(`${lo.toFixed(2)}° … ${hi.toFixed(2)}°`, x0 + 6, y0 + 4);
}

/** Etiqueta de procedencia del simulador solar: modelo sintético, versión, perfil y estado de calibración. */
function drawSolarLabel(g: CanvasRenderingContext2D, w: F28World) {
  const W = 512;
  const H = 256;
  g.fillStyle = '#f6f1dc';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#13212e';
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.font = 'bold 36px sans-serif';
  g.fillText('QL-SOL-SINT v1.0', 14, 10);
  g.font = '26px sans-serif';
  g.fillText('Espectro sintético (no medido)', 14, 58);
  const pr = w.solar.profile;
  g.fillText(`Perfil: ${pr === 'AM0' ? 'AM0 (fuera de la atmósfera)' : pr === 'AM15' ? 'AM1.5 (superficie)' : 'X (sin etiqueta)'}`, 14, 100);
  g.fillText('Estado: hipotético', 14, 140);
  g.fillStyle = w.solar.lampOn ? (w.solar.shutter ? '#c0392b' : '#b8913a') : '#5b6670';
  g.fillText(w.solar.lampOn ? (w.solar.shutter ? '● ABIERTO — no mirar' : '● lámpara encendida') : '○ apagado', 14, 190);
}

export { homeOf, railX, opticBoxes };
