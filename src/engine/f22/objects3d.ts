/**
 * Vistas 3D procedurales de F22: fuente con pantalla, perilla, polaridad, salida y paro de emergencia; amperímetro con
 * selector y bornes; cables rojo, negro y azul (curvas que siguen sus bornes reales); balanza con el portaimanes y sus
 * polos; soporte en T con brazo, portaplacas, traba y borne; placa de circuito con su conductor de cobre; gradilla,
 * caja de imanes y regla; teslámetro con la sonda Hall; termómetro IR; electroimán con bobinas y caras polares;
 * goniómetro con dial, traba y bornes; sensor de fuerza y torque con pantalla; varilla y espira que giran con el eje;
 * control del campo y soporte de piezas.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF22`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F22Object, F22World, LeadId } from '../../simulation/f22-world/types';
import { GEOF22, PLATE_IDS, plateBottom, plateDy, solidsF22, type Box, type Solid } from '../../simulation/f22-world/geometry';
import { ammeterDisplayF22, balanceDisplayF22, sensorDisplayF22, sourceDisplayF22, teslaDisplayF22 } from '../../simulation/f22-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { buttonRing, caseDetails, dressScreen, kitFit, letterTexture, magnetPole, realizeMaterials, screwAt, setDecor, windingMaterial } from '../renderers/fitKit';

import type { FrameCtxF } from './F22Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F22Object): void;
  dispose(): void;
}

const G = GEOF22;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF22(ctx.world);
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

/** Cilindro con el eje a lo largo de x de la sala (bobinas del electroimán). */
function fitCylX(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(0, 0, Math.PI / 2);
  m.scale.set(Math.max(1e-3, (b[5] - b[4]) / 2), Math.max(1e-3, b[1] - b[0]), Math.max(1e-3, (b[3] - b[2]) / 2));
}

type Shape = 'box' | 'cyl' | 'cylX';
const FIT: Record<Shape, (m: THREE.Object3D, b: Box) => void> = { box: fitBox, cyl: fitCyl, cylX: fitCylX };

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

const S3 = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);
const mid = (a: number, b: number) => (a + b) / 2;

/** Bornes de los cables (cm de la sala): fuente +/−, amperímetro A/COM, portaplacas, goniómetro y reposo. */
export function jackF22(w: F22World, j: 'plus' | 'minus' | 'ammA' | 'ammCom' | 'holder' | 'stage' | `rest:${LeadId}`): THREE.Vector3 {
  switch (j) {
    case 'plus':
      return S3(G.source.x0 + 6, G.source.y0 - 0.6, 4);
    case 'minus':
      return S3(G.source.x0 + 12, G.source.y0 - 0.6, 4);
    case 'ammA':
      return S3(G.ammeter.x0 + 4, G.ammeter.y0 - 0.6, 2.6);
    case 'ammCom':
      return S3(G.ammeter.x0 + 9, G.ammeter.y0 - 0.6, 2.6);
    case 'holder':
      return S3(G.gap.x, G.stand.rodY + w.stand.dy - 2.2, w.stand.armZ + G.stand.armH + 0.4);
    case 'stage':
      return S3(mid(G.stage.jacks[0], G.stage.jacks[1]), G.stage.jacks[2] - 0.3, G.stage.jacks[5] - 0.6);
    default: {
      const k = ['red', 'black', 'blue'].indexOf(j.slice(5));
      return S3(86 + k * 4, 56, 0.4);
    }
  }
}

export function createObjVisualF(o: F22Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const blueM = own(new THREE.MeshStandardMaterial({ color: 0x2c6fd1, roughness: 0.45 }));
  const copper = own(new THREE.MeshStandardMaterial({ color: 0xc27a43, metalness: 0.75, roughness: 0.3 }));
  const coilMat = own(new THREE.MeshStandardMaterial({ color: 0xa8582a, metalness: 0.6, roughness: 0.4 }));
  const pcb = own(new THREE.MeshStandardMaterial({ color: 0x1f7a45, roughness: 0.55 }));
  const greyCase = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
  const magN = own(new THREE.MeshStandardMaterial({ color: 0xb03a2e, roughness: 0.4, metalness: 0.3 }));
  const magS = own(new THREE.MeshStandardMaterial({ color: 0x2e5fb0, roughness: 0.4, metalness: 0.3 }));
  const amber = own(new THREE.MeshStandardMaterial({ color: 0xf0b030, emissive: 0x000000, roughness: 0.4 }));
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

  // Colisionadores: uno por caja del dominio de este objeto (más los mandos propios).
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
  /** Pantalla que se repinta a ≤ 7 Hz. */
  const throttled = (draw: (ctx: FrameCtxF) => void) => {
    let acc = 1;
    return (ctx: FrameCtxF) => {
      acc += ctx.dt;
      if (acc < 0.15) return;
      acc = 0;
      draw(ctx);
    };
  };

  let update: (ctx: FrameCtxF, ob: F22Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;

  switch (o.kind) {
    case 'source': {
      const S = G.source;
      fitB('body', greyCase);
      fitC('estop', red);
      const scr = screen(384, 160, S.x0 + 2, S.x0 + 22, S.y0, 8.5, 14.5);
      const knob = button(R3.plasticBlack, S.knob.x, S.y0, S.knob.z, S.knob.r, 1.4);
      const pw = button(red, S.x0 + 28, S.y0, 4, 1.2);
      const pol = button(R3.brushedSteel, S.x0 + 20, S.y0, 4, 1);
      button(red, S.x0 + 6, S.y0, 4, 0.7, 1.2);
      button(R3.plasticBlack, S.x0 + 12, S.y0, 4, 0.7, 1.2);
      extraHit('display', () => [S.x0 + 2, S.x0 + 22, S.y0 - 0.4, S.y0, 8.5, 14.5]);
      extraHit('knob', () => [S.knob.x - 2.6, S.knob.x + 2.6, S.y0 - 1.8, S.y0, S.knob.z - 2.6, S.knob.z + 2.6]);
      extraHit('power', () => [S.x0 + 26.4, S.x0 + 29.6, S.y0 - 1.2, S.y0, 2.4, 5.6]);
      extraHit('polarity', () => [S.x0 + 18.6, S.x0 + 21.4, S.y0 - 1.2, S.y0, 2.6, 5.4]);
      extraHit('plus', () => [S.x0 + 4.8, S.x0 + 7.2, S.y0 - 1.6, S.y0, 2.8, 5.2]);
      extraHit('minus', () => [S.x0 + 10.8, S.x0 + 13.2, S.y0 - 1.6, S.y0, 2.8, 5.2]);
      ringR = 22;
      const draw = throttled((ctx) => {
        const w = ctx.world;
        const d = sourceDisplayF22(w);
        const g = scr.g;
        g.fillStyle = '#0d1a12';
        g.fillRect(0, 0, 384, 160);
        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = 'bold 46px Consolas, ui-monospace, monospace';
        g.fillStyle = w.source.output ? '#6ef08a' : '#3d5c47';
        g.fillText(`${d.v.toFixed(2)} V`, 14, 10);
        g.fillText(`${d.a.toFixed(2)} A`, 200, 10);
        g.font = 'bold 30px Consolas, ui-monospace, monospace';
        g.fillStyle = '#f0d36e';
        g.fillText(`SET ${w.source.iSet.toFixed(2)} A`, 14, 70);
        g.fillStyle = w.source.polarity > 0 ? '#9fb5a6' : '#ff8a6e';
        g.fillText(w.source.polarity > 0 ? 'POL +' : 'POL −', 260, 70);
        g.font = '26px Consolas, ui-monospace, monospace';
        g.fillStyle = w.source.tripped ? '#ff4a3a' : w.source.output ? (d.cv ? '#ff8a6e' : '#6ef08a') : '#59665e';
        g.fillText(w.source.tripped ? 'PROTECCIÓN' : w.source.output ? (d.cv ? 'CV · LÍMITE V' : 'CC · SALIDA ON') : 'SALIDA OFF', 14, 116);
        scr.redraw();
      });
      update = (ctx) => {
        const w = ctx.world;
        pw.material = w.source.output ? green : red;
        knob.rotation.y = (w.source.iSet / Math.max(1, w.params.source.iMax)) * Math.PI * 1.5;
        pol.rotation.y = w.source.polarity > 0 ? 0 : Math.PI / 2;
        draw(ctx);
      };
      break;
    }
    case 'ammeter': {
      const A = G.ammeter;
      fitB('body', mats.plasticYellow);
      const scr = screen(256, 96, A.x0 + 2, A.x1 - 2, A.y0, 4.6, 8.2);
      const sel = button(R3.plasticBlack, A.x1 - 5, A.y0, 2.6, 1.3);
      button(red, A.x0 + 4, A.y0, 2.6, 0.6, 1.2);
      button(R3.plasticBlack, A.x0 + 9, A.y0, 2.6, 0.6, 1.2);
      extraHit('display', () => [A.x0 + 2, A.x1 - 2, A.y0 - 0.4, A.y0, 4.6, 8.2]);
      extraHit('range', () => [A.x1 - 6.6, A.x1 - 3.4, A.y0 - 1.2, A.y0, 1, 4.2]);
      extraHit('jackA', () => [A.x0 + 2.8, A.x0 + 5.2, A.y0 - 1.6, A.y0, 1.4, 3.8]);
      extraHit('jackCom', () => [A.x0 + 7.8, A.x0 + 10.2, A.y0 - 1.6, A.y0, 1.4, 3.8]);
      ringR = 12;
      const draw = throttled((ctx) => {
        const w = ctx.world;
        const d = ammeterDisplayF22(w);
        const R = w.params.ammeter.ranges[w.ammeter.rangeIdx];
        lcd(scr.g, 256, 96, d.over ? '1  .  ' : `${d.a.toFixed(w.ammeter.rangeIdx === 0 ? 3 : 2)} A`, '#13212e', '#dfe8c8', `${R} A`);
        scr.redraw();
      });
      update = (ctx) => {
        sel.rotation.y = ctx.world.ammeter.rangeIdx * 0.9;
        draw(ctx);
      };
      break;
    }
    case 'leads': {
      // Cables: curvas entre sus bornes reales; sin enchufar, la clavija queda sobre la mesada.
      const colors: Record<LeadId, THREE.Material> = { red, black: R3.plasticBlack, blue: blueM };
      const tubes: Record<LeadId, THREE.Mesh> = {} as never;
      const plugs: Record<LeadId, THREE.Mesh> = {} as never;
      const keys: Record<LeadId, string> = { red: '', black: '', blue: '' };
      for (const l of ['red', 'black', 'blue'] as LeadId[]) {
        tubes[l] = new THREE.Mesh(new THREE.BufferGeometry(), colors[l]);
        tubes[l].castShadow = true;
        body.add(tubes[l]);
        plugs[l] = shadowed(new THREE.Mesh(unitBox, colors[l]));
        plugs[l].scale.set(1.2, 0.8, 2.6);
        body.add(plugs[l]);
        const k = ['red', 'black', 'blue'].indexOf(l);
        extraHit(l, () => [84.8 + k * 4, 87.2 + k * 4, 54.4, 57.6, 0, 1.4]);
      }
      ringR = 8;
      update = (ctx) => {
        const w = ctx.world;
        const L = w.leads;
        const ends: Record<LeadId, [THREE.Vector3, THREE.Vector3] | null> = {
          red: L.red.to === 'ammeter' ? [jackF22(w, 'plus'), jackF22(w, 'ammA')] : null,
          black: L.black.to ? [jackF22(w, 'ammCom'), L.black.to === 'srcMinus' ? jackF22(w, 'minus') : jackF22(w, L.black.to === 'holder' ? 'holder' : 'stage')] : null,
          blue: L.blue.to ? [jackF22(w, L.blue.to === 'holder' ? 'holder' : 'stage'), jackF22(w, 'minus')] : null,
        };
        for (const l of ['red', 'black', 'blue'] as LeadId[]) {
          const e = ends[l];
          const rest = jackF22(w, `rest:${l}`);
          plugs[l].position.copy(e ? e[1] : rest);
          plugs[l].material = L[l].tight ? colors[l] : amber;
          const key = e ? `${e[0].toArray().map((v) => v.toFixed(1))}|${e[1].toArray().map((v) => v.toFixed(1))}` : 'rest';
          if (key === keys[l]) continue;
          keys[l] = key;
          tubes[l].geometry.dispose();
          if (!e) {
            tubes[l].geometry = new THREE.BufferGeometry();
            continue;
          }
          const [a, b] = e;
          // El cable cae hasta la mesada por detrás de los aparatos y sube al otro borne.
          const sag = (p: THREE.Vector3, k: number) => new THREE.Vector3(p.x + (b.x - a.x) * k, 0.4, Math.min(p.z, -58) - 0.5 * ['red', 'black', 'blue'].indexOf(l));
          const pts = [a, new THREE.Vector3(a.x, Math.max(0.6, a.y * 0.5), a.z + 1.5), sag(a, 0.15), sag(a, 0.85), new THREE.Vector3(b.x, Math.max(0.6, b.y * 0.5), b.z + 1.5), b];
          tubes[l].geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 48, 0.22, 6, false);
        }
      };
      break;
    }
    case 'balance': {
      const B = G.balance;
      // Balanza de laboratorio: carcasa esmaltada con patas, nivel de burbuja y aro del platillo.
      const feet = caseDetails(q);
      setDecor(fitB('body', mats.enamel), (m, w, h, d) => {
        feet(m, w, h, d);
        const lvl = new THREE.Mesh(cylGeo, R3.brushedSteel);
        lvl.scale.set(0.9, 0.3, 0.9);
        lvl.position.set(w / 2 - 2, h / 2 + 0.15, -d / 2 + 2);
        m.add(lvl);
        const bub = new THREE.Mesh(cylGeo, R3.lensGlass);
        bub.scale.set(0.65, 0.32, 0.65);
        bub.position.copy(lvl.position);
        m.add(bub);
      }, 1.2);
      const pan = fitC('pan', R3.brushedSteel);
      const rim = new THREE.Mesh(own(new THREE.TorusGeometry(1, 0.035, 8, 48).rotateX(Math.PI / 2)), R3.brushedSteel);
      rim.position.y = 0.5;
      pan.add(rim);
      const scr = screen(256, 96, B.x0 + 3, B.x1 - 9, B.y0, 1.6, B.h - 1.6);
      const tare = button(R3.plasticBlack, B.x1 - 5, B.y0, B.h / 2, 1.4);
      extraHit('tare', () => [B.x1 - 6.8, B.x1 - 3.2, B.y0 - 1.2, B.y0, B.h / 2 - 1.8, B.h / 2 + 1.8]);
      extraHit('display', () => [B.x0 + 3, B.x1 - 9, B.y0 - 0.4, B.y0, 1.6, B.h - 1.6]);
      void tare;
      ringR = 16;
      update = throttled((ctx) => {
        const d = balanceDisplayF22(ctx.world);
        lcd(scr.g, 256, 96, d.over ? '- OL -' : `${d.g.toFixed(2)} g`, '#0f2a1a', '#7ef0a0', ctx.world.balance.tared ? 'NET' : '');
        scr.redraw();
      });
      break;
    }
    case 'magnets': {
      setDecor(fitB('base', R3.anodBlack), (m, w, h, d) => {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) screwAt(m, q, sx * (w / 2 - 1), h / 2, sz * (d / 2 - 1), 0.35);
      }, 0.4);
      // Polos pintados con su letra y zapata de acero hacia el entrehierro; la letra sigue la polaridad.
      const lf: { mat?: THREE.MeshBasicMaterial } = {};
      const lb: { mat?: THREE.MeshBasicMaterial } = {};
      const pf = setDecor(fitB('poleF', magN), magnetPole(q, 'z-', lf), 0.5);
      const pb = setDecor(fitB('poleB', magS), magnetPole(q, 'z+', lb), 0.5);
      // Pares de imanes pegados a las caras exteriores de los polos (uno por par).
      const tiles: THREE.Mesh[] = [];
      for (let k = 0; k < 6; k++) {
        const m = shadowed(new THREE.Mesh(unitBox, R3.brushedSteel));
        body.add(m);
        tiles.push(m);
      }
      extraHit('flip', () => [G.yoke.x1 - 1.5, G.yoke.x1, G.yoke.y0, G.yoke.y1, G.yoke.z0, G.yoke.z1]);
      ringR = 9;
      update = (ctx) => {
        const w = ctx.world;
        pf.material = w.magnets.flipped ? magS : magN;
        pb.material = w.magnets.flipped ? magN : magS;
        if (lf.mat) lf.mat.map = letterTexture(w.magnets.flipped ? 'S' : 'N');
        if (lb.mat) lb.mat.map = letterTexture(w.magnets.flipped ? 'N' : 'S');
        const Y = G.yoke;
        const step = (Y.poleX1 - Y.poleX0) / 6;
        tiles.forEach((m, k) => {
          m.visible = k < w.magnets.n;
          fitBox(m, [Y.poleX0 + k * step + 0.1, Y.poleX0 + (k + 1) * step - 0.1, Y.y0 - 0.25, Y.y0, Y.z1 + 0.4, Y.poleZ1 - 0.4]);
        });
      };
      break;
    }
    case 'stand': {
      fitB('base', R3.anodBlack);
      fitC('rod', mats.chrome);
      fitB('arm', R3.brushedSteel);
      fitB('holder', R3.plasticBlack);
      const clamp = shadowed(new THREE.Mesh(cylGeo, red));
      body.add(clamp);
      const jack = shadowed(new THREE.Mesh(cylGeo, R3.plasticBlack));
      body.add(jack);
      extraHit('clamp', (ctx) => {
        const s = ctx.world.stand;
        const y = G.gap.y + plateDy(ctx.world) - 0.6;
        return [G.gap.x + G.stand.holderHalf - 1.5, G.gap.x + G.stand.holderHalf + 0.5, y - 1.4, y, s.armZ - G.stand.holderH, s.armZ];
      });
      extraHit('jack', (ctx) => {
        const s = ctx.world.stand;
        const y = G.stand.rodY + s.dy - 2.2;
        return [G.gap.x - 1, G.gap.x + 1, y - 1, y + 1, s.armZ + G.stand.armH, s.armZ + G.stand.armH + 1.4];
      });
      ringR = 12;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        clamp.material = w.stand.clamped ? green : red;
        const y = G.gap.y + plateDy(w) - 0.6;
        const z = w.stand.armZ - G.stand.holderH / 2;
        clamp.rotation.set(Math.PI / 2, 0, 0);
        clamp.scale.set(0.5, 1, 0.5);
        clamp.position.copy(S3(G.gap.x + G.stand.holderHalf - 0.5, y - 0.5, z));
        const jy = G.stand.rodY + w.stand.dy - 2.2;
        jack.scale.set(0.45, 1.2, 0.45);
        jack.position.copy(S3(G.gap.x, jy, w.stand.armZ + G.stand.armH + 0.6));
        void at;
      };
      break;
    }
    case 'plate': {
      const board = fitB('plate', pcb);
      const trace = shadowed(new THREE.Mesh(unitBox, copper));
      const legL = shadowed(new THREE.Mesh(unitBox, copper));
      const legR = shadowed(new THREE.Mesh(unitBox, copper));
      body.add(trace, legL, legR);
      ringR = 6;
      update = (ctx) => {
        const w = ctx.world;
        const on = !!w.stand.plate;
        board.visible = on;
        trace.visible = legL.visible = legR.visible = on;
        if (!on) return;
        const L = w.plates[w.stand.plate!];
        const y = G.gap.y + plateDy(w);
        const z0 = plateBottom(w);
        const zw = z0 + G.plate.wire;
        const yy: [number, number] = [y - G.plate.t / 2 - 0.02, y + G.plate.t / 2 + 0.02];
        fitBox(trace, [G.gap.x - L / 2, G.gap.x + L / 2, yy[0], yy[1], zw - 0.12, zw + 0.12]);
        fitBox(legL, [G.gap.x - L / 2 - 0.12, G.gap.x - L / 2 + 0.12, yy[0], yy[1], zw - 0.12, z0 + G.plate.h]);
        fitBox(legR, [G.gap.x + L / 2 - 0.12, G.gap.x + L / 2 + 0.12, yy[0], yy[1], zw - 0.12, z0 + G.plate.h]);
      };
      break;
    }
    case 'rack': {
      fitB('body', mats.wood);
      for (const p of PLATE_IDS) fitB(`slot${p}`, pcb);
      ringR = 14;
      break;
    }
    case 'magbox': {
      fitB('body', mats.wood);
      const spare: THREE.Mesh[] = [];
      for (let k = 0; k < 6; k++) {
        const m = shadowed(new THREE.Mesh(unitBox, k % 2 ? magS : magN));
        body.add(m);
        spare.push(m);
      }
      ringR = 9;
      update = (ctx) => {
        const free = ctx.world.params.magnets.nMax - ctx.world.magnets.n;
        const M = G.magbox;
        spare.forEach((m, k) => {
          m.visible = k < free;
          fitBox(m, [M.x0 + 1 + k * 2.4, M.x0 + 3 + k * 2.4, M.y0 + 2, M.y1 - 2, M.h, M.h + 0.6]);
        });
      };
      break;
    }
    case 'ruler': {
      const R = G.ruler;
      fitB('scale', mats.wood);
      // Escala impresa de 0 a 40 cm con el cero en el borde izquierdo; milímetros y números cada centímetro.
      const s = canvasTex(4096, 128, (g) => drawScale(g, 4096, 128, R.x1 - R.x0, 0, 0, R.x1 - R.x0));
      own(s.tex);
      const strip = new THREE.Mesh(own(new THREE.PlaneGeometry(R.x1 - R.x0, R.y1 - R.y0)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.8 })));
      strip.rotation.x = -Math.PI / 2;
      strip.position.copy(S3((R.x0 + R.x1) / 2, (R.y0 + R.y1) / 2, R.h + 0.02));
      strip.receiveShadow = true;
      body.add(strip);
      ringR = 14;
      break;
    }
    case 'teslameter': {
      const T = G.tesla;
      fitB('body', greyCase);
      const scr = screen(256, 96, T.x0 + 2, T.x1 - 2, T.y0, 4, 7.4);
      const plug = button(R3.plasticBlack, T.x0 + 4, T.y0, 2, 0.8);
      button(R3.brushedSteel, T.x0 + 10, T.y0, 2, 0.9);
      button(R3.plasticBlack, T.x0 + 15, T.y0, 2, 0.9);
      extraHit('display', () => [T.x0 + 2, T.x1 - 2, T.y0 - 0.4, T.y0, 4, 7.4]);
      extraHit('plug', () => [T.x0 + 2.6, T.x0 + 5.4, T.y0 - 1.2, T.y0, 0.8, 3.2]);
      extraHit('zero', () => [T.x0 + 8.6, T.x0 + 11.4, T.y0 - 1.2, T.y0, 0.8, 3.2]);
      extraHit('range', () => [T.x0 + 13.6, T.x0 + 16.4, T.y0 - 1.2, T.y0, 0.8, 3.2]);
      ringR = 12;
      const draw = throttled((ctx) => {
        const w = ctx.world;
        const d = teslaDisplayF22(w);
        const R = w.params.probe.ranges[w.probe.rangeIdx];
        lcd(scr.g, 256, 96, !w.probe.connected ? '----' : d.over ? '- OL -' : `${(d.t * 1000).toFixed(w.probe.rangeIdx === 0 ? 1 : 0)} mT`, '#13212e', '#dfe8c8', `${R} T`);
        scr.redraw();
      });
      update = (ctx) => {
        plug.material = ctx.world.probe.connected ? green : R3.plasticBlack;
        draw(ctx);
      };
      break;
    }
    case 'probe': {
      fitB('wand', R3.plasticBlack);
      const tip = fitB('tip', R3.brushedSteel);
      ringR = 5;
      update = (ctx) => {
        tip.material = ctx.world.probe.flipped ? red : R3.brushedSteel;
      };
      break;
    }
    case 'thermometer': {
      fitB('body', mats.plasticYellow);
      ringR = 6;
      break;
    }
    case 'electromagnet': {
      setDecor(fitB('base', R3.anodBlack), (m, w, h, d) => {
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) screwAt(m, q, sx * (w / 2 - 1.5), h / 2, sz * (d / 2 - 1.5), 0.45);
      }, 0.5);
      // Bobinas: cobre esmaltado con las vueltas marcadas y carretes negros en los extremos.
      const wind = windingMaterial(q);
      for (const part of ['coilL', 'coilR']) {
        const c = fitC(part, wind, 'cylX');
        for (const y of [-0.5, 0.5]) {
          const flange = new THREE.Mesh(cylGeo, R3.plasticBlack);
          flange.scale.set(1.12, 0.06, 1.12);
          flange.position.y = y;
          c.add(flange);
        }
      }
      const pl = fitB('poleL', R3.anodBlack);
      const pr = fitB('poleR', R3.anodBlack);
      ringR = 40;
      update = (ctx) => {
        const on = Math.abs(ctx.world.em.b) > 0.01;
        (pl as THREE.Mesh).material = on ? (ctx.world.em.b > 0 ? magN : magS) : R3.anodBlack;
        (pr as THREE.Mesh).material = on ? (ctx.world.em.b > 0 ? magS : magN) : R3.anodBlack;
      };
      break;
    }
    case 'fieldctl': {
      const F = G.fieldctl;
      fitB('body', greyCase);
      const scr = screen(256, 128, F.x0 + 2, F.x1 - 2, F.y0, 6.5, 11);
      const pw = button(red, F.x0 + 3.5, F.y0, 3.2, 1.1);
      const knob = button(R3.plasticBlack, F.x1 - 5, F.y0, 3.6, 2.2, 1.4);
      const pol = button(R3.brushedSteel, F.x0 + 8.5, F.y0, 3.2, 0.9);
      extraHit('display', () => [F.x0 + 2, F.x1 - 2, F.y0 - 0.4, F.y0, 6.5, 11]);
      extraHit('power', () => [F.x0 + 2.2, F.x0 + 4.8, F.y0 - 1.2, F.y0, 1.9, 4.5]);
      extraHit('polarity', () => [F.x0 + 7.3, F.x0 + 9.7, F.y0 - 1.2, F.y0, 2, 4.4]);
      extraHit('knob', () => [F.x1 - 7.4, F.x1 - 2.6, F.y0 - 1.8, F.y0, 1.2, 6]);
      ringR = 12;
      const draw = throttled((ctx) => {
        const e = ctx.world.em;
        const g = scr.g;
        g.fillStyle = '#0d1a12';
        g.fillRect(0, 0, 256, 128);
        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = 'bold 40px Consolas, ui-monospace, monospace';
        g.fillStyle = e.on ? '#6ef08a' : '#3d5c47';
        g.fillText(`${e.bSet.toFixed(3)} T`, 12, 12);
        g.font = '24px Consolas, ui-monospace, monospace';
        g.fillStyle = e.on ? '#f0d36e' : '#59665e';
        g.fillText(`${e.on ? 'ON' : 'OFF'} · ${e.polarity > 0 ? '+x' : '−x'}`, 12, 76);
        scr.redraw();
      });
      update = (ctx) => {
        const e = ctx.world.em;
        pw.material = e.on ? green : red;
        knob.rotation.y = (e.bSet / Math.max(0.01, ctx.world.params.em.bMax)) * Math.PI * 1.5;
        pol.rotation.y = e.polarity > 0 ? 0 : Math.PI / 2;
        draw(ctx);
      };
      break;
    }
    case 'goniometer': {
      const dial = fitC('dial', mats.enamel);
      const lock = fitB('lock', red);
      fitB('jacks', R3.plasticBlack);
      fitC('shaft', mats.chrome);
      // Escala angular impresa sobre el dial e índice que gira con el eje.
      const D = G.stage.dial;
      const s = canvasTex(512, 512, (g) => drawDial(g, 512));
      own(s.tex);
      const face = new THREE.Mesh(own(new THREE.CircleGeometry((D[1] - D[0]) / 2 - 0.1, 64)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.7 })));
      face.rotation.x = -Math.PI / 2;
      face.position.copy(S3(G.emGap.x, G.emGap.y, D[5] + 0.03));
      body.add(face);
      const pointer = shadowed(new THREE.Mesh(unitBox, red));
      body.add(pointer);
      void dial;
      ringR = 7;
      update = (ctx) => {
        const st = ctx.world.stage;
        lock.material = st.locked ? green : red;
        pointer.scale.set(4.6, 0.12, 0.25);
        pointer.rotation.set(0, (st.theta * Math.PI) / 180, 0);
        const th = (st.theta * Math.PI) / 180;
        pointer.position.copy(S3(G.emGap.x + 2.3 * Math.cos(th), G.emGap.y + 2.3 * Math.sin(th), D[5] + 0.1));
      };
      break;
    }
    case 'fsensor': {
      fitB('cell', R3.brushedSteel);
      fitB('display', greyCase);
      const F = G.fdisp;
      const scr = screen(256, 128, F.x0 + 2, F.x1 - 2, F.y0, 5, 9);
      const plug = button(R3.plasticBlack, F.x0 + 3.5, F.y0, 2.2, 0.8);
      button(R3.brushedSteel, F.x0 + 8.5, F.y0, 2.2, 0.9);
      button(blueM, F.x0 + 13, F.y0, 2.2, 0.9);
      extraHit('display', () => [F.x0 + 2, F.x1 - 2, F.y0 - 0.4, F.y0, 5, 9]);
      extraHit('plug', () => [F.x0 + 2.2, F.x0 + 4.8, F.y0 - 1.2, F.y0, 1, 3.4]);
      extraHit('zero', () => [F.x0 + 7.2, F.x0 + 9.8, F.y0 - 1.2, F.y0, 1, 3.4]);
      extraHit('torque', () => [F.x0 + 11.7, F.x0 + 14.3, F.y0 - 1.2, F.y0, 1, 3.4]);
      ringR = 12;
      const draw = throttled((ctx) => {
        const w = ctx.world;
        const d = sensorDisplayF22(w);
        const g = scr.g;
        g.fillStyle = '#13212e';
        g.fillRect(0, 0, 256, 128);
        g.textAlign = 'left';
        g.textBaseline = 'top';
        g.font = 'bold 34px Consolas, ui-monospace, monospace';
        g.fillStyle = '#dfe8c8';
        if (!w.fsensor.connected) g.fillText('----', 12, 40);
        else {
          g.fillText(d.overN ? 'F  OL' : `F ${(d.n * 1000).toFixed(1)} mN`, 12, 14);
          g.fillText(d.overNm ? 'τ  OL' : `τ ${(d.nm * 1000).toFixed(2)} mN·m`, 12, 70);
        }
        scr.redraw();
      });
      update = (ctx) => {
        plug.material = ctx.world.fsensor.connected ? green : R3.plasticBlack;
        draw(ctx);
      };
      break;
    }
    case 'rod': {
      // Montada, la varilla gira con el eje (θ respecto de B, a lo largo de x); en el soporte queda acostada.
      const lying = fitB('rod', copper);
      const bar = shadowed(new THREE.Mesh(cylGeo, copper));
      body.add(bar);
      ringR = 6;
      update = (ctx) => {
        const st = ctx.world.stage;
        const on = st.mount === 'rod';
        lying.visible = !on;
        bar.visible = on;
        if (!on) return;
        bar.scale.set(G.rod.r, G.rod.half * 2, G.rod.r);
        bar.rotation.set(0, (st.theta * Math.PI) / 180, Math.PI / 2, 'YXZ');
        bar.position.copy(S3(G.emGap.x, G.emGap.y, G.emGap.z));
      };
      break;
    }
    case 'loop': {
      const lying = fitB('loop', coilMat);
      const frame = new THREE.Group();
      const h = G.loop.half;
      const t = G.loop.t;
      const bars: Array<[number, number, number, number, number, number]> = [
        [0, h - t / 2, 0, t, t, 2 * h], [0, -h + t / 2, 0, t, t, 2 * h], [0, 0, h - t / 2, t, 2 * h, t], [0, 0, -h + t / 2, t, 2 * h, t],
      ];
      for (const [x, y, z, sx, sy, sz] of bars) {
        const m = shadowed(new THREE.Mesh(unitBox, coilMat));
        m.position.set(x, y, z);
        m.scale.set(sx, sy, sz);
        frame.add(m);
      }
      body.add(frame);
      ringR = 8;
      update = (ctx) => {
        const st = ctx.world.stage;
        const on = st.mount === 'loop';
        lying.visible = !on;
        frame.visible = on;
        if (!on) return;
        // Local: normal a lo largo de x; el giro θ alrededor de la vertical lleva la normal a (cos θ, sen θ).
        frame.rotation.set(0, (st.theta * Math.PI) / 180, 0);
        frame.position.copy(S3(G.emGap.x, G.emGap.y, G.emGap.z));
      };
      break;
    }
    case 'mountrack': {
      fitB('body', mats.wood);
      extraHit('rod', () => [G.mountrack.x0 + 1, G.mountrack.x0 + 13, G.mountrack.y0 + 1, G.mountrack.y0 + 6, G.mountrack.h, G.mountrack.h + 1.5]);
      extraHit('loop', () => [G.mountrack.x0 + 14, G.mountrack.x1 - 1, G.mountrack.y0 + 1, G.mountrack.y1 - 1, G.mountrack.h, G.mountrack.h + 1.5]);
      ringR = 15;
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
        // La placa y la sonda son finas: el colisionador se agranda un poco para poder tomarlas con el puntero.
        const thin = s.obj === 'plate01' || s.obj === 'probe01';
        fitBox(hitFor(n++, s.part), thin ? [b[0], b[1], b[2] - 0.5, b[3] + 0.5, b[4] - 0.3, b[5] + 0.3] : b);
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

/** Pantalla simple: fondo, un valor centrado y un rótulo chico (rango o modo) arriba a la derecha. */
function lcd(g: CanvasRenderingContext2D, W: number, H: number, text: string, bg: string, fg: string, tag = '') {
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = fg;
  g.font = `bold ${Math.round(H * 0.5)}px Consolas, ui-monospace, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, H / 2 + 6);
  if (tag) {
    g.font = `${Math.round(H * 0.2)}px Consolas, ui-monospace, monospace`;
    g.textAlign = 'right';
    g.textBaseline = 'top';
    g.fillText(tag, W - 6, 4);
  }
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
  for (let mm = from * 10; mm <= to * 10; mm++) {
    const x = (zeroCm + mm / 10) * px;
    if (x < 0 || x > W) continue;
    const cm = mm % 10 === 0;
    const half = mm % 5 === 0;
    const len = cm ? H * 0.42 : half ? H * 0.28 : H * 0.16;
    g.lineWidth = cm ? 3 : 1.5;
    g.beginPath();
    g.moveTo(x, 0);
    g.lineTo(x, len);
    g.stroke();
    if (cm && mm % 50 === 0) g.fillText(String(mm / 10), x, H - 4);
  }
}

/** Dial del goniómetro: marcas cada 5° y números cada 30°, 0° a lo largo de B (+x). */
function drawDial(g: CanvasRenderingContext2D, S: number) {
  const c = S / 2;
  g.fillStyle = '#f6f6f0';
  g.fillRect(0, 0, S, S);
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 30px sans-serif';
  for (let d = 0; d < 360; d += 5) {
    // La textura se ve desde arriba: +x de la sala a la derecha, +y de la sala hacia arriba de la imagen.
    const a = (-d * Math.PI) / 180;
    const major = d % 30 === 0;
    const r0 = c * (major ? 0.78 : 0.86);
    g.lineWidth = major ? 4 : 2;
    g.beginPath();
    g.moveTo(c + r0 * Math.cos(a), c + r0 * Math.sin(a));
    g.lineTo(c + c * 0.96 * Math.cos(a), c + c * 0.96 * Math.sin(a));
    g.stroke();
    if (major) {
      const v = d > 180 ? d - 360 : d;
      g.fillText(String(v), c + c * 0.62 * Math.cos(a), c + c * 0.62 * Math.sin(a));
    }
  }
}

export { homeOf };
