/**
 * Vistas 3D procedurales de F23: carril con postes, topes y cinta del codificador; carro con cuna, clip y cabezal;
 * imán cilíndrico (norte rojo, sur azul) con su guarda; asientos con placa y perilla; bobinas de cobre (hueca o maciza)
 * con pie, bornes y la flecha de su normal; portabobinas con el estuche del imán; registrador con pantalla (V y x
 * contra t) y botones; caja de carga con selector y toma; óhmetro con pantalla; puntas roja y negra con sus cables.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF23`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F23Object, F23World } from '../../simulation/f23-world/types';
import type { CoilId } from '../../simulation/f23-world/types';
import { GEOF23, coilCenter, solidsF23, terminalPoint, type Box, type Solid } from '../../simulation/f23-world/geometry';
import { channelsF23, recordingF23, voltDisplayF23 } from '../../simulation/f23-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials, roundedBox } from '../renderers/realism';
import { buttonRing, dressScreen, kitFit, realizeMaterials, screwAt, setDecor, windingMaterial } from '../renderers/fitKit';
import type { FrameCtxF } from './F23Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F23Object): void;
  dispose(): void;
}

const G = GEOF23;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF23(ctx.world);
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


/** Botones del registrador sobre su frente: [parte, x central, rótulo]. */
const LOGGER_BTNS: Array<[string, number, string]> = [
  ['power', 63.5, 'ON'], ['rec', 68.5, 'REC'], ['zero', 73.5, '0'], ['range', 78.5, 'RNG'], ['rate', 83.5, 'Hz'], ['enc', 88.5, 'ENC'], ['dir', 93.5, '±x'],
];

export function createObjVisualF(o: F23Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const wood = mats.wood;
  const alu = own(new THREE.MeshStandardMaterial({ color: 0xb9c2ca, metalness: 0.75, roughness: 0.35 }));
  const greyCase = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
  const blue = own(new THREE.MeshStandardMaterial({ color: 0x2f5fd1, roughness: 0.4, metalness: 0.3 }));
  const blackCable = own(new THREE.MeshStandardMaterial({ color: 0x1b1f24, roughness: 0.6 }));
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

  let update: (ctx: FrameCtxF, ob: F23Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;

  switch (o.kind) {
    case 'rail': {
      // Perfil de aluminio con dos ranuras en T arriba y tapas en los extremos.
      setDecor(fitB('beam', alu), (m, w, h, d) => {
        for (const z of [-d * 0.22, d * 0.22]) {
          const slot = new THREE.Mesh(roundedBox(w - 1.2, 0.3, Math.min(0.7, d * 0.12), 0.1, 1), R3.plasticBlack);
          slot.position.set(0, h / 2 - 0.12, z);
          m.add(slot);
        }
        for (const sx of [-1, 1]) {
          const cap = new THREE.Mesh(roundedBox(0.6, h + 0.1, d + 0.1, 0.25, 2), R3.plasticBlack);
          cap.position.set(sx * (w / 2 + 0.25), 0, 0);
          m.add(cap);
        }
      }, 0.35);
      for (const px of G.rail.posts) fitB(`post${px}`, R3.anodBlack);
      fitB('blockL', R3.anodBlack);
      fitB('blockR', R3.anodBlack);
      // Amortiguadores de goma en las caras internas de los topes.
      for (const [x0, x1] of [[G.rail.x0 - 0.01, G.rail.x0 + G.bumper], [G.rail.x1 - G.bumper, G.rail.x1 + 0.01]]) {
        const m = shadowed(new THREE.Mesh(unitBox, mats.rubberRed));
        fitBox(m, [x0, x1, G.axisY - 1.5, G.axisY + 1.5, G.rail.z1, G.rail.z1 + 2.2]);
        body.add(m);
      }
      ringR = 14;
      break;
    }
    case 'encoder': {
      const strip = canvasTex(2048, 32, (g) => {
        g.fillStyle = '#f4f4f0';
        g.fillRect(0, 0, 2048, 32);
        g.fillStyle = '#1b1f24';
        for (let i = 0; i < 2048; i += 8) g.fillRect(i, 0, 4, 32);
      });
      own(strip.tex);
      const m = fitB('strip', own(new THREE.MeshStandardMaterial({ map: strip.tex, roughness: 0.6 })));
      const led = button(red, G.rail.x0 + 3, G.rail.stripY1 + 0.6, G.rail.z1 + 0.6, 0.35, 0.3);
      led.rotation.x = 0;
      led.position.copy(S3(G.rail.x0 + 3, G.rail.y1 + 0.2, G.rail.z1 + 0.25));
      update = (ctx) => {
        led.material = ctx.world.encoder.connected ? green : red;
        m.visible = true;
      };
      ringR = 6;
      break;
    }
    case 'cart': {
      setDecor(fitB('sled', mats.plasticBlue), (m, w, h, d) => {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) screwAt(m, q, sx * (w / 2 - 0.8), h / 2, sz * (d / 2 - 0.8), 0.28);
      }, 0.5);
      fitB('head', R3.plasticBlack);
      const clip = fitB('clip', red);
      // Ruedas (decorativas) bajo el trineo y cuna a los lados del imán.
      const wheels: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const m = shadowed(new THREE.Mesh(cylGeo, R3.plasticBlack));
        body.add(m);
        wheels.push(m);
      }
      const cradle: THREE.Mesh[] = [];
      for (let i = 0; i < 2; i++) {
        const m = shadowed(new THREE.Mesh(unitBox, mats.plasticBlue));
        body.add(m);
        cradle.push(m);
      }
      update = (ctx) => {
        const x = ctx.world.cart.xCm;
        const C = G.cart;
        wheels.forEach((m, i) => {
          const wx = x + (i < 2 ? -C.half + 2 : C.half - 2);
          const wy = G.axisY + (i % 2 ? 1.6 : -1.6);
          fitCylY(m, [wx - 0.7, wx + 0.7, wy - 0.25, wy + 0.25, C.z0 - 1.4, C.z0]);
        });
        cradle.forEach((m, i) => {
          const y = G.axisY + (i ? 1 : -1) * (G.magnet.r + 0.15);
          fitBox(m, [x - 2.2, x + 2.2, y - 0.15, y + 0.15, C.z1, G.axisZ]);
        });
        clip.visible = ctx.world.cart.clip && ctx.world.magnet.on === 'cart';
      };
      ringR = 8;
      break;
    }
    case 'magnet': {
      // Dos mitades: norte (rojo) y sur (azul); el norte mira a +x salvo que el imán esté invertido.
      const north = shadowed(new THREE.Mesh(cylGeo, red));
      const south = shadowed(new THREE.Mesh(cylGeo, blue));
      const keeper = shadowed(new THREE.Mesh(unitBox, R3.brushedSteel));
      body.add(north, south, keeper);
      update = (_ctx, _ob, at) => {
        const b = at('magnet01', 'body');
        north.visible = south.visible = !!b;
        if (!b) return;
        const xm = (b[0] + b[1]) / 2;
        const flip = _ctx.world.magnet.flipped;
        fitCylX(flip ? south : north, [xm, b[1], b[2], b[3], b[4], b[5]]);
        fitCylX(flip ? north : south, [b[0], xm, b[2], b[3], b[4], b[5]]);
        keeper.visible = _ctx.world.magnet.keeper;
        fitBox(keeper, [b[0] - 0.3, b[1] + 0.3, b[2] + 0.4, b[3] - 0.4, b[5], b[5] + 0.4]);
      };
      ringR = 5;
      break;
    }
    case 'stand': {
      const seat = id === 'stand_mid' ? 'mid' : 'end';
      fitB('plate', greyCase);
      const knob = fitC('knob', red);
      // Ranura de la placa (decorativa).
      const P = G.seats[seat].plate;
      const slot = new THREE.Mesh(unitBox, R3.anodBlack);
      fitBox(slot, [P.x0 + 2, P.x1 - 2, (P.y0 + P.y1) / 2 - 0.4, (P.y0 + P.y1) / 2 + 0.4, P.h, P.h + 0.05]);
      body.add(slot);
      update = (ctx) => {
        knob.material = ctx.world.seats[seat].screwed ? green : red;
      };
      ringR = 12;
      break;
    }
    case 'coil': {
      const cid = id as CoilId;
      const C = G.coil;
      // Devanado: tubo hueco (perfil r1–r2 girado) con el eje a lo largo de x; la maciza lleva núcleo de hierro.
      const prof = [new THREE.Vector2(C.r1, -C.len / 2), new THREE.Vector2(C.r2, -C.len / 2), new THREE.Vector2(C.r2, C.len / 2), new THREE.Vector2(C.r1, C.len / 2), new THREE.Vector2(C.r1, -C.len / 2)];
      // Cobre esmaltado con las vueltas marcadas.
      const wind = shadowed(new THREE.Mesh(own(new THREE.LatheGeometry(prof, seg * 2)), windingMaterial(q)));
      wind.rotation.z = Math.PI / 2;
      const flange = own(new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.5 }));
      const fl: THREE.Mesh[] = [];
      for (let i = 0; i < 2; i++) {
        const m = shadowed(new THREE.Mesh(own(new THREE.RingGeometry(C.r1 - 0.2, C.r2 + 0.3, seg * 2)), flange));
        m.rotation.y = Math.PI / 2;
        (m.material as THREE.Material).side = THREE.DoubleSide;
        fl.push(m);
      }
      const core = shadowed(new THREE.Mesh(cylGeo, R3.anodBlack));
      core.rotation.z = Math.PI / 2;
      const turnsTex = canvasTex(256, 96, (g) => {
        g.fillStyle = '#f4efe0';
        g.fillRect(0, 0, 256, 96);
        g.fillStyle = '#13212e';
        g.font = 'bold 40px sans-serif';
        g.textAlign = 'center';
        g.fillText(`${cid.slice(-1)} · ${_w0.params.coils[cid].N}`, 128, 44);
        g.font = '26px sans-serif';
        g.fillText(_w0.params.coils[cid].solid ? 'maciza' : 'vueltas', 128, 82);
      });
      own(turnsTex.tex);
      const label = new THREE.Mesh(own(new THREE.PlaneGeometry(4, 1.5)), own(new THREE.MeshBasicMaterial({ map: turnsTex.tex, toneMapped: false })));
      const arrow = shadowed(new THREE.Mesh(own(new THREE.ConeGeometry(0.5, 1.4, 12)), mats.plasticYellow));
      const rod = shadowed(new THREE.Mesh(cylGeo, mats.plasticYellow));
      body.add(wind, ...fl, core, label, arrow, rod);
      fitB('foot', greyCase);
      fitB('termP', red);
      fitB('termN', R3.plasticBlack);
      update = (ctx) => {
        const w = ctx.world;
        const c = coilCenter(w, cid);
        wind.position.copy(S3(c.x, c.y, c.z));
        fl[0].position.copy(S3(c.x - C.len / 2 - 0.01, c.y, c.z));
        fl[1].position.copy(S3(c.x + C.len / 2 + 0.01, c.y, c.z));
        core.visible = w.params.coils[cid].solid;
        core.scale.set(C.r1, C.len, C.r1);
        core.position.copy(S3(c.x, c.y, c.z));
        label.position.copy(S3(c.x, c.y - C.r2 - 0.05, c.z));
        // Flecha de la normal (regla de la mano derecha con los bornes p → n): +x salvo montada invertida.
        const dir = w.coils[cid].reversed ? -1 : 1;
        rod.scale.set(0.15, 2.2, 0.15);
        rod.rotation.set(0, 0, Math.PI / 2);
        rod.position.copy(S3(c.x - dir * 0.4, c.y + 2.2, c.z + C.r2 + 0.5));
        arrow.rotation.set(0, 0, -dir * Math.PI / 2);
        arrow.position.copy(S3(c.x + dir * 1.3, c.y + 2.2, c.z + C.r2 + 0.5));
      };
      ringR = 9;
      break;
    }
    case 'rack': {
      fitB('base', wood);
      fitB('case', greyCase);
      // Cunas del portabobinas (decorativas, debajo de cada bobina).
      for (const x of Object.values(G.rack.slots)) {
        const m = shadowed(new THREE.Mesh(unitBox, wood));
        fitBox(m, [x - 4, x + 4, G.rack.y - 6, G.rack.y - 5, G.rack.h, G.rack.h + 2]);
        body.add(m);
      }
      ringR = 14;
      break;
    }
    case 'logger': {
      const L = G.logger;
      fitB('body', R3.plasticBlack);
      const scr = screen(512, 320, L.x0 + 2, L.x1 - 2, L.y0, 10, L.h - 1.5, (g) => drawLogger(g, _w0));
      for (const [part, x, text] of LOGGER_BTNS) {
        const b = button(part === 'rec' ? red : part === 'power' ? green : greyCase, x, L.y0, 6, 1.4);
        b.userData = {};
        const lab = canvasTex(96, 40, (g) => lcd(g, 96, 40, text, '#1f262d', '#e8edf1'));
        own(lab.tex);
        const t = new THREE.Mesh(own(new THREE.PlaneGeometry(3.4, 1.4)), own(new THREE.MeshBasicMaterial({ map: lab.tex, toneMapped: false })));
        t.position.copy(S3(x, L.y0 - 0.06, 3));
        body.add(t);
        extraHit(part, () => [x - 2, x + 2, L.y0 - 1.2, L.y0 + 0.2, 1.8, 8.4]);
      }
      let last = -1;
      update = (ctx) => {
        const w = ctx.world;
        // Se redibuja a 10 Hz como mucho (cada 0,1 s del dominio).
        const k = Math.floor(w.timeS * 10) + w.runOrder.length * 1e6 + (w.logger.on ? 0.5 : 0) + w.logger.rangeIdx * 0.01 + w.logger.rateHz * 1e-7;
        if (k === last) return;
        last = k;
        drawLogger(scr.g, w);
        scr.redraw();
      };
      ringR = 18;
      break;
    }
    case 'probes': {
      const tips: Record<'red' | 'black', THREE.Mesh> = { red: fitB('red', red), black: fitB('black', R3.plasticBlack) };
      const clips: Record<'red' | 'black', THREE.Mesh> = { red: shadowed(new THREE.Mesh(unitBox, red)), black: shadowed(new THREE.Mesh(unitBox, R3.plasticBlack)) };
      const cables: Record<'red' | 'black', THREE.Mesh> = {
        red: shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.18, 0.18, 1, 6)), red)),
        black: shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.18, 0.18, 1, 6)), blackCable)),
      };
      body.add(clips.red, clips.black, cables.red, cables.black);
      update = (ctx) => {
        const w = ctx.world;
        for (const p of ['red', 'black'] as const) {
          const pr = w.probes[p];
          const from = S3(G.logger.x1 - (p === 'red' ? 4 : 2), G.logger.y0, 1.5);
          let to: THREE.Vector3;
          if (pr.coil) {
            const tp = terminalPoint(w, pr.coil, pr.term);
            to = S3(tp.x, tp.y, tp.z);
            clips[p].visible = true;
            fitBox(clips[p], [tp.x - 0.4, tp.x + 0.4, tp.y - 0.6, tp.y + 0.6, tp.z - 0.4, tp.z + 0.6]);
            tips[p].visible = false;
          } else {
            const b = G.probes[p];
            to = S3((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2, G.probes.h);
            clips[p].visible = false;
          }
          stretch(cables[p], from, to);
        }
      };
      ringR = 5;
      break;
    }
    case 'load': {
      const Ld = G.load;
      fitB('body', greyCase);
      const scr = screen(256, 96, Ld.x0 + 3, Ld.x1 - 3, Ld.y0, 5.5, 9, (g) => lcd(g, 256, 96, 'ABIERTO', '#0d1a12', '#6ef08a'));
      const dial = button(R3.plasticBlack, Ld.x0 + 8, Ld.y0, 3, 1.8, 1);
      dial.userData = {};
      const plug = button(red, Ld.x1 - 6, Ld.y0, 3, 0.9, 0.6);
      plug.userData = {};
      extraHit('plug', () => [Ld.x1 - 8, Ld.x1 - 4, Ld.y0 - 1.2, Ld.y0 + 0.2, 1.5, 4.5]);
      const cable = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.18, 0.18, 1, 6)), mats.plasticYellow));
      body.add(cable);
      let last = '';
      update = (ctx) => {
        const w = ctx.world;
        const s = w.load.setting;
        const text = s === 'open' ? 'ABIERTO' : s === 0 ? 'CORTO' : `${s} Ω`;
        const key = `${text}|${w.load.coil}`;
        if (key !== last) {
          last = key;
          lcd(scr.g, 256, 96, text, '#0d1a12', w.load.coil ? '#6ef08a' : '#3d5c47');
          scr.redraw();
        }
        cable.visible = !!w.load.coil;
        if (w.load.coil) {
          const tp = terminalPoint(w, w.load.coil, 'n');
          stretch(cable, S3(Ld.x1 - 6, Ld.y0 - 0.6, 3), S3(tp.x, tp.y + 0.6, tp.z + 0.3));
        }
        dial.rotation.y = s === 'open' ? 0 : s === 10 ? 0.8 : s === 1 ? 1.6 : 2.4;
      };
      ringR = 10;
      break;
    }
    case 'ohmmeter': {
      const Om = G.ohmmeter;
      fitB('body', mats.plasticYellow);
      const scr = screen(256, 96, Om.x0 + 2, Om.x1 - 2, Om.y0, 2.5, Om.h - 0.6, (g) => lcd(g, 256, 96, '—', '#c9d3b8', '#13212e'));
      const nul = button(greyCase, Om.x1 - 2.5, Om.y0, 1.3, 0.8, 0.5);
      nul.userData = {};
      extraHit('null', () => [Om.x1 - 4, Om.x1 - 1, Om.y0 - 1, Om.y0 + 0.2, 0.2, 2.4]);
      let last = '';
      update = (ctx) => {
        const w = ctx.world;
        let text = w.ohm.nulled ? '0.000' : '—';
        for (let i = w.readingOrder.length - 1; i >= 0; i--) {
          const r = w.readings[w.readingOrder[i]];
          if (r?.kind === 'resistance') {
            text = `${r.value.toFixed(3)} Ω`;
            break;
          }
        }
        if (text !== last) {
          last = text;
          lcd(scr.g, 256, 96, text, '#c9d3b8', '#13212e');
          scr.redraw();
        }
      };
      ringR = 8;
      break;
    }
  }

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
      // Lo que se lleva en la mano ya está en las cajas del dominio (siguen la pose de la mano).
      for (const f of fitted) {
        const b = at(f.obj, f.part);
        f.mesh.visible = !!b;
        // Cajas redondeadas a medida, con tornillos o patas según la pieza (ver fitKit).
        if (b && !kitFit(f, b, q, unitBox)) FIT[f.shape](f.mesh, b);
      }
      let n = 0;
      for (const s of all) {
        if (s.obj !== id) continue;
        fitBox(hitFor(n++, s.part), s.b);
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

// ─────────────────────────── Pantallas ───────────────────────────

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

/** Pantalla del registrador: estado, rango y muestreo, tensión en vivo y la traza del último registro (o del que está
 *  en curso): V(t) en verde y la posición x(t) del codificador en ámbar. */
export function drawLogger(g: CanvasRenderingContext2D, w: F23World) {
  const W = 512;
  const H = 320;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  const L = w.logger;
  g.textAlign = 'left';
  g.textBaseline = 'top';
  if (!L.on) {
    g.fillStyle = '#24402e';
    g.font = 'bold 28px Consolas, ui-monospace, monospace';
    g.fillText('APAGADO', 190, 140);
    return;
  }
  const range = w.params.volt.ranges[L.rangeIdx] ?? w.params.volt.ranges[0];
  g.font = 'bold 22px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  g.fillText(`±${range} V · ${L.rateHz} Hz · ${w.encoder.connected ? `x ${w.encoder.dir > 0 ? '+' : '−'}` : 'sin x'}${L.zeroed ? ' · cero' : ''}`, 10, 8);
  const v = voltDisplayF23(w);
  g.font = 'bold 30px Consolas, ui-monospace, monospace';
  g.fillStyle = '#6ef08a';
  g.fillText(Number.isFinite(v) ? `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(4)} V` : 'OVER', 10, 36);
  const rec = recordingF23(w);
  if (rec) {
    g.fillStyle = '#ff4a3a';
    g.beginPath();
    g.arc(492, 52, 10, 0, Math.PI * 2);
    g.fill();
  }
  const run = rec ?? (w.runOrder.length ? w.runs[w.runOrder[w.runOrder.length - 1]] : null);
  const x0 = 10;
  const y0 = 76;
  const pw = W - 20;
  const ph = H - 86;
  g.strokeStyle = '#24402e';
  g.lineWidth = 1;
  g.strokeRect(x0, y0, pw, ph);
  g.beginPath();
  g.moveTo(x0, y0 + ph / 2);
  g.lineTo(x0 + pw, y0 + ph / 2);
  g.stroke();
  if (!run) return;
  const d = channelsF23(run);
  const n = d.t.length;
  if (n < 2) return;
  const t0 = d.t[0];
  const span = Math.max(1e-6, d.t[n - 1] - t0);
  const stride = Math.max(1, Math.floor(n / 1200));
  let hiV = 1e-6;
  let xMin = Infinity;
  let xMax = -Infinity;
  for (let i = 0; i < n; i++) {
    if (Number.isFinite(d.V[i])) hiV = Math.max(hiV, Math.abs(d.V[i]));
    if (Number.isFinite(d.x[i])) {
      xMin = Math.min(xMin, d.x[i]);
      xMax = Math.max(xMax, d.x[i]);
    }
  }
  const trace = (vals: number[], color: string, map: (v: number) => number) => {
    g.strokeStyle = color;
    g.lineWidth = 2;
    g.beginPath();
    let first = true;
    for (let i = 0; i < n; i += stride) {
      const v = vals[i];
      if (!Number.isFinite(v)) continue;
      const x = x0 + ((d.t[i] - t0) / span) * pw;
      const y = map(v);
      if (first) g.moveTo(x, y);
      else g.lineTo(x, y);
      first = false;
    }
    g.stroke();
  };
  if (Number.isFinite(xMin) && xMax > xMin) trace(d.x, '#f0d36e', (v) => y0 + ph - 6 - ((v - xMin) / (xMax - xMin)) * (ph - 12));
  trace(d.V, '#6ef08a', (v) => y0 + ph / 2 - (v / hiV) * (ph / 2 - 6));
  g.fillStyle = '#9fb5a6';
  g.font = '16px Consolas, ui-monospace, monospace';
  g.fillText(`#${run.id}  ${run.rateHz} Hz  ${span.toFixed(2)} s  |V|máx ${hiV.toFixed(3)} V`, x0 + 6, y0 + 4);
}

export { homeOf };
