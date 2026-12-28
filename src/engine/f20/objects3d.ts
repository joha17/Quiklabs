/**
 * Vistas 3D procedurales de F20: protoboard de 840 puntos (agujeros, buses rotulados + y −, canal central, pinza),
 * resistores con sus bandas de color y patas hasta el agujero, puentes en arco, interruptor, bombillo (brilla con su
 * filamento), fuente con dos medidores de aguja, perillas, botón de salida y bornes con sus cables, multímetro de pie
 * con pantalla, selector, botones, tomas y puntas, sensores de corriente con pantalla, botones y puntas, bandeja y
 * lámina con los tres esquemas.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF20`) y cada pata en el centro
 * de su agujero (`holeXY`), así lo que se ve es lo que conecta y choca. Las vistas SOLO leen el estado; cada pieza
 * funcional tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F20Object, F20World, SensorId } from '../../simulation/f20-world/types';
import { GEOF20, holeXY, holsterOf, probePos, solidsF20, supplyLeadPos, terminalPos, type Box, type Solid } from '../../simulation/f20-world/geometry';
import { meterDisplayF20, sensorDisplayF20, supplyNeedleF20 } from '../../simulation/f20-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { type KitFitted, bumperDecor, buttonRing, dressScreen, kitFit, realizeMaterials, setDecor, trayDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F20Lab3D';
import type { F20Controller } from './controller';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F20Object): void;
  dispose(): void;
}

const G = GEOF20;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF20(ctx.world);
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

/** Pieza estirada entre dos puntos de la escena (cable, pata). Geometría: cilindro de alto unidad. */
function stretch(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, r: number) {
  const d = b.clone().sub(a);
  const len = Math.max(0.01, d.length());
  m.scale.set(r, len, r);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.position.copy(a).add(b).multiplyScalar(0.5);
}

const S3 = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);
type P = { x: number; y: number; z: number };

/** Colores de las bandas (código de colores de resistores). */
const BAND = ['#111111', '#7a4a21', '#d42a1e', '#f08a1a', '#f2d21c', '#2e9d57', '#2f63d1', '#7d3fb5', '#8a8a8a', '#f4f4f4'];
function bandsOf(ohm: number): string[] {
  if (!(ohm > 0)) return [BAND[0], BAND[0], BAND[0]];
  const exp = Math.floor(Math.log10(ohm)) - 1;
  const two = Math.round(ohm / 10 ** exp);
  return [BAND[Math.floor(two / 10) % 10], BAND[two % 10], BAND[Math.max(0, exp)]];
}

/** Cable flexible: `n` tramos entre dos puntos con una comba hacia abajo (o un arco hacia arriba). */
function makeCable(parent: THREE.Object3D, geo: THREE.BufferGeometry, mat: THREE.Material, n = 10) {
  const segs: THREE.Mesh[] = [];
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    parent.add(m);
    segs.push(m);
  }
  return {
    set(a: P, b: P, lift: number, r = 0.12) {
      const pts: THREE.Vector3[] = [];
      for (let i = 0; i <= n; i++) {
        const t = i / n;
        const x = a.x + (b.x - a.x) * t;
        const y = a.y + (b.y - a.y) * t;
        const z = Math.max(0.15, a.z + (b.z - a.z) * t + lift * 4 * t * (1 - t));
        pts.push(S3(x, y, z));
      }
      for (let i = 0; i < n; i++) stretch(segs[i], pts[i], pts[i + 1], r);
    },
    visible(v: boolean) {
      for (const s of segs) s.visible = v;
    },
  };
}

export function createObjVisualF(o: F20Object, w0: FrameCtxF['world'], q: QualityLevel, ctl?: () => F20Controller | null): ObjHandleF {
  const mats = materials(q);
  // Kit de realismo: metal cepillado, anodizado, plástico y pintura con textura en lugar de colores lisos.
  const R3 = realMaterials(q);
  const seg = q === 'LOW' ? 10 : q === 'MEDIUM' ? 16 : 24;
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
  const blueMat = own(new THREE.MeshStandardMaterial({ color: 0x2457b8, roughness: 0.45 }));
  const wireMat = own(new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.9, roughness: 0.25 }));
  const greyCase = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
  const body = new THREE.Group();
  group.add(body);

  const fitted: Array<{ mesh: THREE.Object3D; obj: string; part: string; shape?: string; kit?: KitFitted['kit'] }> = [];
  const fitB = (part: string, mat: THREE.Material, obj = id) => {
    const m = shadowed(new THREE.Mesh(unitBox, mat));
    fitted.push({ mesh: m, obj, part, shape: 'box' });
    body.add(m);
    return m;
  };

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
  /** Pantalla horizontal sobre la cara superior de una caja (mirada desde arriba, texto hacia el frente). */
  const topScreen = (W: number, H: number, x0: number, x1: number, y0: number, y1: number, z: number) => {
    const s = canvasTex(W, H, () => undefined);
    own(s.tex);
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(x1 - x0, y1 - y0)), own(new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false })));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(S3((x0 + x1) / 2, (y0 + y1) / 2, z + 0.03));
    body.add(m);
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
  /** Botón sobre la cara superior. */
  const topButton = (mat: THREE.Material, x: number, y: number, z: number, r: number, h = 0.35) => {
    const m = shadowed(new THREE.Mesh(cylGeo, mat));
    m.scale.set(r, h, r);
    m.position.copy(S3(x, y, z + h / 2));
    body.add(m);
    return m;
  };
  const cableGeo = own(new THREE.CylinderGeometry(1, 1, 1, 6));

  let update: (ctx: FrameCtxF, ob: F20Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 3;
  const part = w0.parts[id];

  switch (o.kind) {
    case 'board': {
      const B = G.board;
      // Cara superior impresa: agujeros, buses con sus líneas roja (+) y azul (−), canal central, números y letras.
      const s = canvasTex(2752, 848, (g) => drawBoard(g, 2752, 848, w0.board.splitRails));
      own(s.tex);
      fitB('body', own(new THREE.MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.6 })));
      const top = new THREE.Mesh(own(new THREE.PlaneGeometry(B.x1 - B.x0, B.y1 - B.y0)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.6 })));
      top.rotation.x = -Math.PI / 2;
      top.position.copy(S3((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, B.h + 0.01));
      top.receiveShadow = true;
      body.add(top);
      const clamp = fitB('clamp', red);
      // Agujero bajo el puntero y cable que sigue al puntero (puente, punta o borne en la mano).
      const mark = new THREE.Mesh(own(new THREE.RingGeometry(0.07, 0.13, 16)), own(new THREE.MeshBasicMaterial({ color: 0xffb000, depthWrite: false })));
      mark.rotation.x = -Math.PI / 2;
      body.add(mark);
      const pending = makeCable(body, cableGeo, own(new THREE.MeshStandardMaterial({ color: 0xffb000, roughness: 0.5 })), 8);
      ringR = 10;
      update = (ctx) => {
        clamp.material = ctx.world.board.secured ? green : red;
        const c = ctl?.();
        const h = c?.hoverHole ?? null;
        mark.visible = !!h && (!!c?.wiring || !!c?.held);
        if (h) {
          const p = holeXY(h);
          mark.position.copy(S3(p.x, p.y, B.h + 0.03));
        }
        const wr = c?.wiring;
        pending.visible(!!wr);
        if (wr) {
          const w = ctx.world;
          const from: P = wr.kind === 'probe' ? holsterOf(wr.id as 'red' | 'black') : wr.kind === 'lead' ? holsterOf(wr.id as 'pos' | 'neg')
            : wr.first ? { ...holeXY(wr.first), z: B.h } : (w.parts[wr.id]?.kind === 'sensor' ? holsterOf(`${wr.id as SensorId}:a`) : objRoom(w, wr.id));
          pending.set(from, { x: wr.x, y: wr.y, z: B.h + 0.2 }, 1.5, 0.05);
        }
      };
      break;
    }
    case 'tray': {
      setDecor(fitB('body', own(new THREE.MeshStandardMaterial({ color: 0x3d6f95, roughness: 0.6 }))), trayDecor(q), 0.4);
      ringR = 12;
      break;
    }
    case 'sheet': {
      const Sh = G.sheet;
      const s = canvasTex(1760, 960, (g) => drawSheet(g, 1760, 960));
      own(s.tex);
      const m = new THREE.Mesh(own(new THREE.PlaneGeometry(Sh.x1 - Sh.x0, Sh.y1 - Sh.y0)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.9 })));
      m.rotation.x = -Math.PI / 2;
      m.position.copy(S3((Sh.x0 + Sh.x1) / 2, (Sh.y0 + Sh.y1) / 2, Sh.t + 0.01));
      m.receiveShadow = true;
      body.add(m);
      fitted.push({ mesh: new THREE.Object3D(), obj: id, part: 'body' });
      ringR = 14;
      break;
    }
    case 'supply': {
      const S = G.supply;
      fitB('body', greyCase);
      // Dos medidores de aguja (V y A) en el frente, perillas, botón de salida y bornes.
      const mv = screen(320, 220, S.x0 + 2, S.x0 + 14, S.y0, 7, 15);
      const ma = screen(320, 220, S.x0 + 16, S.x0 + 28, S.y0, 7, 15);
      const kv = button(R3.plasticBlack, S.x0 + 6, S.y0, 3.5, 1.6, 1.2);
      const ka = button(R3.plasticBlack, S.x0 + 14, S.y0, 3.5, 1.6, 1.2);
      const pw = button(red, S.x0 + 22, S.y0, 3.5, 1.2);
      const ccLamp = button(red, S.x0 + 26, S.y0, 3.5, 0.5, 0.3);
      const postP = button(red, S.posX, S.y0, S.postZ, S.postR, 1.6);
      const postN = button(R3.plasticBlack, S.negX, S.y0, S.postZ, S.postR, 1.6);
      void postP;
      void postN;
      const leadP = makeCable(body, cableGeo, red, 12);
      const leadN = makeCable(body, cableGeo, R3.plasticBlack, 12);
      const tipP = shadowed(new THREE.Mesh(cylGeo, red));
      const tipN = shadowed(new THREE.Mesh(cylGeo, R3.plasticBlack));
      body.add(tipP, tipN);
      extraHit('meterV', () => [S.x0 + 2, S.x0 + 14, S.y0 - 0.4, S.y0, 7, 15]);
      extraHit('meterA', () => [S.x0 + 16, S.x0 + 28, S.y0 - 0.4, S.y0, 7, 15]);
      extraHit('vKnob', () => [S.x0 + 4, S.x0 + 8, S.y0 - 1.5, S.y0, 1.5, 5.5]);
      extraHit('aKnob', () => [S.x0 + 12, S.x0 + 16, S.y0 - 1.5, S.y0, 1.5, 5.5]);
      extraHit('power', () => [S.x0 + 20.5, S.x0 + 23.5, S.y0 - 1, S.y0, 2, 5]);
      extraHit('posLead', (ctx) => leadHit(ctx.world, 'pos'));
      extraHit('negLead', (ctx) => leadHit(ctx.world, 'neg'));
      let acc = 1;
      ringR = 24;
      update = (ctx) => {
        const w = ctx.world;
        const s = w.supply;
        const P = w.params.supply;
        pw.material = s.on && !s.tripped ? green : red;
        ccLamp.material = s.on && s.cc ? red : greyCase;
        kv.rotation.y = (s.setV / P.vMax) * Math.PI * 1.5;
        ka.rotation.y = (s.limitA / P.limitMax) * Math.PI * 1.5;
        for (const [which, cable, tip] of [['pos', leadP, tipP], ['neg', leadN, tipN]] as const) {
          const post = { x: which === 'pos' ? G.supply.posX : G.supply.negX, y: G.supply.y0 - 0.8, z: G.supply.postZ };
          const end = supplyLeadPos(w, which);
          cable.set(post, end, s[which] ? 5 : -1, 0.12);
          tip.position.copy(S3(end.x, end.y, end.z + 0.6));
          tip.scale.set(0.12, 1.2, 0.12);
        }
        acc += ctx.dt;
        if (acc < 0.1) return;
        acc = 0;
        const n = supplyNeedleF20(w);
        drawNeedle(mv.g, 320, 220, n.V / P.meterVFull, 'V', [0, 5, 10, 15]);
        drawNeedle(ma.g, 320, 220, n.A / P.meterAFull, 'A', [0, 0.5, 1]);
        mv.redraw();
        ma.redraw();
      };
      break;
    }
    case 'meter': {
      const M = G.meter;
      setDecor(fitB('body', own(new THREE.MeshStandardMaterial({ color: 0xe8b632, roughness: 0.55 }))), bumperDecor(q), 0.8);
      fitB('stand', R3.plasticBlack);
      const scr = screen(384, 160, M.x0 + 2, M.x1 - 2, M.y0, M.h * 0.62, M.h * 0.84);
      const dial = button(R3.plasticBlack, (M.x0 + M.x1) / 2, M.y0, M.h * 0.42, 3.2, 1.2);
      const pointer = shadowed(new THREE.Mesh(unitBox, own(new THREE.MeshStandardMaterial({ color: 0xffffff }))));
      body.add(pointer);
      button(R3.brushedSteel, M.x0 + 3.5, M.y0, M.h * 0.56, 0.9);
      button(R3.brushedSteel, M.x1 - 3.5, M.y0, M.h * 0.56, 0.9);
      const fuse = button(R3.anodBlack, (M.x0 + M.x1) / 2, M.y0, M.h * 0.12, 0.8, 0.6);
      button(red, M.redX, M.y0, M.jackZ, 0.6, 0.6);
      button(R3.plasticBlack, M.blackX, M.y0, M.jackZ, 0.6, 0.6);
      const cR = makeCable(body, cableGeo, red, 14);
      const cB = makeCable(body, cableGeo, R3.plasticBlack, 14);
      const tR = shadowed(new THREE.Mesh(cylGeo, red));
      const tB = shadowed(new THREE.Mesh(cylGeo, R3.plasticBlack));
      body.add(tR, tB);
      extraHit('display', () => [M.x0 + 2, M.x1 - 2, M.y0 - 0.4, M.y0, M.h * 0.62, M.h * 0.84]);
      extraHit('dial', () => [(M.x0 + M.x1) / 2 - 3.4, (M.x0 + M.x1) / 2 + 3.4, M.y0 - 1.4, M.y0, M.h * 0.42 - 3.4, M.h * 0.42 + 3.4]);
      extraHit('range', () => [M.x0 + 2.4, M.x0 + 4.6, M.y0 - 1, M.y0, M.h * 0.56 - 1.1, M.h * 0.56 + 1.1]);
      extraHit('rel', () => [M.x1 - 4.6, M.x1 - 2.4, M.y0 - 1, M.y0, M.h * 0.56 - 1.1, M.h * 0.56 + 1.1]);
      extraHit('fuse', () => [(M.x0 + M.x1) / 2 - 1, (M.x0 + M.x1) / 2 + 1, M.y0 - 0.8, M.y0, M.h * 0.12 - 1, M.h * 0.12 + 1]);
      extraHit('red', (ctx) => probeHit(ctx.world, 'red'));
      extraHit('black', (ctx) => probeHit(ctx.world, 'black'));
      let acc = 1;
      ringR = 14;
      update = (ctx) => {
        const w = ctx.world;
        const m = w.meter;
        const ang = ({ OFF: 0, V: 1, A: 2, OHM: 3 } as const)[m.mode] * (Math.PI / 4) - Math.PI / 2;
        dial.rotation.y = ang;
        const cx = (M.x0 + M.x1) / 2;
        const cz = M.h * 0.42;
        pointer.position.copy(S3(cx + Math.sin(-ang) * 2, M.y0 - 1.25, cz + Math.cos(ang) * 2));
        pointer.scale.set(0.4, 0.4, 0.1);
        fuse.material = m.fuseOk ? R3.anodBlack : red;
        for (const [which, cable, tip] of [['red', cR, tR], ['black', cB, tB]] as const) {
          const jack = { x: which === 'red' ? M.redX : M.blackX, y: M.y0 - 0.6, z: M.jackZ };
          const end = probePos(w, which);
          const placed = !!m[which];
          cable.set(jack, end, placed ? 8 : -1, 0.1);
          tip.position.copy(S3(end.x, end.y, end.z + (placed ? 1.2 : 0.3)));
          tip.scale.set(placed ? 0.1 : 0.25, 2.4, placed ? 0.1 : 0.25);
          tip.rotation.set(placed ? 0 : Math.PI / 2, 0, 0);
        }
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        const d = meterDisplayF20(w);
        const P = w.params.meter;
        const rng = m.mode === 'V' ? `${P.vRanges[m.rangeIdx]} V` : m.mode === 'A' ? `${P.aRanges[m.rangeIdx] * 1000} mA` : m.mode === 'OHM' ? `${P.ohmRanges[m.rangeIdx]} Ω` : '';
        lcd(scr.g, 384, 160, m.mode === 'OFF' ? '' : `${d.text} ${d.unit}`, '#c7d3b4', '#1b2418', `${rng}${m.relDone && m.mode === 'OHM' ? ' · REL' : ''}${m.fuseOk ? '' : ' · FUSIBLE'}`);
        scr.redraw();
      };
      break;
    }
    case 'sensor': {
      const sid = id as SensorId;
      const C = G.sensors[sid];
      fitB('body', own(new THREE.MeshStandardMaterial({ color: sid === 'cs1' ? 0x2f7fd1 : 0x7d3fb5, roughness: 0.5 })));
      const scr = topScreen(320, 128, C.x0 + 1, C.x1 - 1, C.y0 + 3.6, C.y1 - 0.6, C.h);
      const bZero = topButton(R3.brushedSteel, C.x0 + 2, C.y0 + 1.6, C.h, 0.7);
      const bRate = topButton(R3.brushedSteel, (C.x0 + C.x1) / 2, C.y0 + 1.6, C.h, 0.7);
      const bCal = topButton(R3.brushedSteel, C.x1 - 2, C.y0 + 1.6, C.h, 0.7);
      void bZero;
      void bRate;
      const la = makeCable(body, cableGeo, red, 14);
      const lb = makeCable(body, cableGeo, R3.plasticBlack, 14);
      const ta = shadowed(new THREE.Mesh(cylGeo, red));
      const tb = shadowed(new THREE.Mesh(cylGeo, R3.plasticBlack));
      body.add(ta, tb);
      extraHit('zero', () => [C.x0 + 1, C.x0 + 3, C.y0 + 0.6, C.y0 + 2.6, C.h, C.h + 0.8]);
      extraHit('rate', () => [(C.x0 + C.x1) / 2 - 1, (C.x0 + C.x1) / 2 + 1, C.y0 + 0.6, C.y0 + 2.6, C.h, C.h + 0.8]);
      extraHit('cal', () => [C.x1 - 3, C.x1 - 1, C.y0 + 0.6, C.y0 + 2.6, C.h, C.h + 0.8]);
      extraHit('display', () => [C.x0 + 1, C.x1 - 1, C.y0 + 3.6, C.y1 - 0.6, C.h, C.h + 0.4]);
      extraHit('legA', (ctx) => tipHit(terminalPos(ctx.world, sid, 'a')));
      extraHit('legB', (ctx) => tipHit(terminalPos(ctx.world, sid, 'b')));
      let acc = 1;
      ringR = 8;
      update = (ctx) => {
        const w = ctx.world;
        const s = w.sensors[sid];
        bCal.material = s.calibrated ? green : R3.brushedSteel;
        const p = w.parts[sid];
        for (const [end, cable, tip] of [['a', la, ta], ['b', lb, tb]] as const) {
          const jack = { x: (C.x0 + C.x1) / 2 + (end === 'a' ? -2 : 2), y: C.y1, z: C.h * 0.5 };
          const e = terminalPos(w, sid, end);
          const on = !!p[end].hole;
          cable.set(jack, e, on ? 4 : -0.5, 0.06);
          tip.position.copy(S3(e.x, e.y, e.z + (on ? 0.5 : 0.2)));
          tip.scale.set(0.06, 1, 0.06);
        }
        acc += ctx.dt;
        if (acc < 0.1) return;
        acc = 0;
        const d = sensorDisplayF20(w, sid);
        const on = !!p.a.hole && !!p.b.hole;
        lcd(scr.g, 320, 128, on && Number.isFinite(d.value) ? `${d.value.toFixed(2)} mA` : '--.-- mA', '#0f1d2a', '#7ec8f0', `${sid.toUpperCase()} · ${s.rateHz} Hz${s.zeroed ? ' · 0' : ''}${s.calibrated ? ' · CAL' : ''}`);
        scr.redraw();
      };
      break;
    }
    case 'resistor':
    case 'switch':
    case 'bulb': {
      // Cuerpo en la caja del dominio y dos patas del cuerpo al agujero (o a la bandeja).
      const isR = o.kind === 'resistor';
      const bodyMat = isR ? own(new THREE.MeshStandardMaterial({ color: 0xd9c08f, roughness: 0.6 }))
        : o.kind === 'switch' ? R3.plasticBlack : own(new THREE.MeshStandardMaterial({ color: 0xfff3c4, emissive: 0xffc040, emissiveIntensity: 0, roughness: 0.2, transparent: true, opacity: 0.85 }));
      const core = shadowed(new THREE.Mesh(isR ? cylGeo : unitBox, bodyMat));
      body.add(core);
      fitted.push({ mesh: new THREE.Object3D(), obj: id, part: 'body' });
      const bands: THREE.Mesh[] = [];
      if (isR) {
        for (const c of bandsOf(part?.nominal ?? 0)) {
          const b = new THREE.Mesh(cylGeo, own(new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 })));
          body.add(b);
          bands.push(b);
        }
      }
      const lever = o.kind === 'switch' ? shadowed(new THREE.Mesh(unitBox, R3.brushedSteel)) : null;
      if (lever) body.add(lever);
      const legs = [new THREE.Mesh(cylGeo, wireMat), new THREE.Mesh(cylGeo, wireMat)];
      body.add(...legs);
      extraHit('legA', (ctx) => (ctx.world.parts[id]?.a.hole ? tipHit(terminalPos(ctx.world, id, 'a')) : null));
      extraHit('legB', (ctx) => (ctx.world.parts[id]?.b.hole ? tipHit(terminalPos(ctx.world, id, 'b')) : null));
      if (lever) {
        extraHit('lever', (ctx) => {
          const b = at0(ctx, id);
          return b ? [b[0], b[1], b[2], b[3], b[5], b[5] + 0.6] : null;
        });
      }
      ringR = 1.2;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        const p = w.parts[id];
        const b = at(id, 'body');
        if (!b || !p) return;
        const alongX = b[1] - b[0] >= b[3] - b[2];
        const cx = (b[0] + b[1]) / 2;
        const cy = (b[2] + b[3]) / 2;
        const cz = (b[4] + b[5]) / 2;
        if (isR) {
          const L = alongX ? b[1] - b[0] : b[3] - b[2];
          const r = (b[5] - b[4]) / 2;
          core.position.copy(S3(cx, cy, cz));
          core.rotation.set(alongX ? 0 : Math.PI / 2, 0, alongX ? Math.PI / 2 : 0);
          core.scale.set(r, L, r);
          bands.forEach((m, i) => {
            const off = -L * 0.3 + i * L * 0.16;
            m.position.copy(S3(cx + (alongX ? off : 0), cy + (alongX ? 0 : off), cz));
            m.rotation.copy(core.rotation);
            m.scale.set(r * 1.06, L * 0.08, r * 1.06);
          });
          (core.material as THREE.MeshStandardMaterial).color.set(p.burnt ? 0x2a2420 : p.tempC > w.params.resistor.hotC ? 0xb86a3a : 0xd9c08f);
        } else {
          fitBox(core, b);
          if (o.kind === 'bulb') (core.material as THREE.MeshStandardMaterial).emissiveIntensity = Math.min(2.5, Math.max(0, p.filament) * 2.2);
          if (lever) {
            lever.position.copy(S3(cx + (p.closed ? 0.15 : -0.15), cy, b[5] + 0.25));
            lever.scale.set(0.12, 0.5, 0.12);
            lever.rotation.set(0, 0, p.closed ? -0.5 : 0.5);
          }
        }
        // Patas: del extremo del cuerpo al agujero.
        for (const [i, end] of (['a', 'b'] as const).entries()) {
          const t = terminalPos(w, id, end);
          const tip = t;
          const half = (alongX ? b[1] - b[0] : b[3] - b[2]) / 2;
          const sgn = alongX ? Math.sign(tip.x - cx) || (i ? 1 : -1) : Math.sign(tip.y - cy) || (i ? 1 : -1);
          const from = S3(cx + (alongX ? sgn * half : 0), cy + (alongX ? 0 : sgn * half), cz);
          const knee = S3(tip.x, tip.y, cz);
          const end3 = S3(tip.x, tip.y, p[end].hole ? t.z - 0.25 : t.z);
          stretch(legs[i], from, knee.distanceTo(from) > 0.05 ? knee : from.clone().add(new THREE.Vector3(0, -0.01, 0)), 0.025);
          if (!legs[i].userData.down) {
            legs[i].userData.down = new THREE.Mesh(cylGeo, wireMat);
            body.add(legs[i].userData.down as THREE.Mesh);
          }
          stretch(legs[i].userData.down as THREE.Mesh, knee, end3, 0.025);
        }
      };
      break;
    }
    case 'jumper': {
      const colors: Record<string, number> = { j1: 0xc0392b, j2: 0x1f262d, j3: 0x2e9d57, j4: 0xf2c230, j5: 0x2457b8, j6: 0xe67e22 };
      const mat = own(new THREE.MeshStandardMaterial({ color: colors[id] ?? 0x888888, roughness: 0.5 }));
      fitB('legA', mat);
      fitB('legB', mat);
      fitB('span', mat);
      fitB('wire', mat);
      ringR = 1.2;
      break;
    }
  }

  function at0(ctx: FrameCtxF, obj: string) {
    return solidsOf(ctx).find((s) => s.obj === obj && s.part === 'body')?.b ?? null;
  }

  // Anillo de selección sobre la mesada o sobre el apoyo del objeto.
  const ring = new THREE.Mesh(own(new THREE.RingGeometry(ringR * 0.85, ringR, 48)), own(new THREE.MeshBasicMaterial({ color: 0xffb000, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })));
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  group.add(ring);
  void blueMat;

  group.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh && m.geometry && m.geometry !== unitBox && m.geometry !== cylGeo && m.geometry !== cableGeo) disposables.push(m.geometry);
  });

  realizeMaterials(disposables, q);

  return {
    group,
    update: (ctx, ob) => {
      const all = solidsOf(ctx);
      const at = (obj: string, prt: string) => all.find((s) => s.obj === obj && s.part === prt)?.b ?? null;
      // Lo que se lleva en la mano sigue la pose (el dominio lo guarda en su lugar lógico).
      const shift = ob.support === 'hand' ? (() => {
        const h = homeOf(id);
        return { x: ob.pose.x - h.x, y: ob.pose.y - h.y, z: ob.pose.z };
      })() : null;
      body.position.set(shift?.x ?? 0, shift?.z ?? 0, -(shift?.y ?? 0));
      for (const f of fitted) {
        const b = at(f.obj, f.part);
        f.mesh.visible = !!b;
        if (b && (f.mesh as THREE.Mesh).isMesh && !kitFit(f as KitFitted, b, q, unitBox)) fitBox(f.mesh, b);
      }
      let n = 0;
      for (const s of all) {
        if (s.obj !== id) continue;
        const b = shift ? ([s.b[0] + shift.x, s.b[1] + shift.x, s.b[2] + shift.y, s.b[3] + shift.y, s.b[4] + shift.z, s.b[5] + shift.z] as Box) : s.b;
        // Las piezas de la placa son chicas: el colisionador se agranda un poco para poder tomarlas.
        const grow = o.kind === 'resistor' || o.kind === 'jumper' || o.kind === 'switch' || o.kind === 'bulb' ? 0.12 : 0;
        fitBox(hitFor(n++, s.part), [b[0] - grow, b[1] + grow, b[2] - grow, b[3] + grow, b[4], b[5] + grow]);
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

/** Caja para tomar una punta o un borne (en la placa o en su funda). */
function probeHit(w: F20World, which: 'red' | 'black'): Box {
  const p = probePos(w, which);
  return [p.x - 0.5, p.x + 0.5, p.y - 0.5, p.y + 0.5, p.z, p.z + 3];
}
function leadHit(w: F20World, which: 'pos' | 'neg'): Box {
  const p = supplyLeadPos(w, which);
  return [p.x - 0.6, p.x + 0.6, p.y - 0.6, p.y + 0.6, p.z, p.z + 2.5];
}
function tipHit(p: P): Box {
  return [p.x - 0.12, p.x + 0.12, p.y - 0.12, p.y + 0.12, p.z, p.z + 0.6];
}

// ─────────────────────────── Pantallas e impresos ───────────────────────────

/** Pantalla de cristal líquido: fondo, un valor centrado y una línea chica arriba. */
function lcd(g: CanvasRenderingContext2D, W: number, H: number, text: string, bg: string, fg: string, small = '') {
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${Math.round(H * 0.46)}px Consolas, ui-monospace, monospace`;
  g.fillText(text, W / 2, H * 0.6);
  if (small) {
    g.font = `${Math.round(H * 0.17)}px Consolas, ui-monospace, monospace`;
    g.fillText(small, W / 2, H * 0.16);
  }
}

/** Medidor de aguja: arco graduado y aguja en la fracción `f` de la escala. */
function drawNeedle(g: CanvasRenderingContext2D, W: number, H: number, f: number, unit: string, labels: number[]) {
  g.fillStyle = '#f7f3e6';
  g.fillRect(0, 0, W, H);
  const cx = W / 2;
  const cy = H * 0.92;
  const R = H * 0.72;
  g.strokeStyle = '#222';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(cx, cy, R, Math.PI * 1.2, Math.PI * 1.8);
  g.stroke();
  const ang = (t: number) => Math.PI * 1.2 + t * Math.PI * 0.6;
  for (let i = 0; i <= 30; i++) {
    const a = ang(i / 30);
    const L = i % 5 === 0 ? 18 : 9;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R);
    g.lineTo(cx + Math.cos(a) * (R - L), cy + Math.sin(a) * (R - L));
    g.stroke();
  }
  g.fillStyle = '#222';
  g.font = 'bold 22px Arial, sans-serif';
  g.textAlign = 'center';
  for (const [i, v] of labels.entries()) {
    const a = ang(i / (labels.length - 1));
    g.fillText(String(v).replace('.', ','), cx + Math.cos(a) * (R - 34), cy + Math.sin(a) * (R - 34));
  }
  g.font = 'bold 30px Arial, sans-serif';
  g.fillText(unit, cx, cy - R * 0.35);
  const a = ang(Math.max(0, Math.min(1.02, f)));
  g.strokeStyle = '#c0392b';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + Math.cos(a) * (R - 6), cy + Math.sin(a) * (R - 6));
  g.stroke();
}

/** Cara de la protoboard: los 840 agujeros donde el dominio los ubica, buses con líneas roja y azul, canal y rótulos. */
function drawBoard(g: CanvasRenderingContext2D, W: number, H: number, split: boolean) {
  const B = G.board;
  const sx = W / (B.x1 - B.x0);
  const sy = H / (B.y1 - B.y0);
  const X = (x: number) => (x - B.x0) * sx;
  const Y = (y: number) => H - (y - B.y0) * sy;
  g.fillStyle = '#f3f1ea';
  g.fillRect(0, 0, W, H);
  // Canal central.
  g.fillStyle = '#d9d5c8';
  const yc = B.y0 + (G.rowY.e + G.rowY.f) / 2;
  g.fillRect(0, Y(yc + 0.18), W, 0.36 * sy);
  // Líneas de los buses: + rojo, − azul (arriba P/N, abajo p/n).
  const line = (row: string, color: string, off: number) => {
    g.strokeStyle = color;
    g.lineWidth = 4;
    const y = Y(B.y0 + G.rowY[row] + off);
    const x0 = X(G.board.col1) - 10;
    const x1 = X(G.board.col1 + (G.cols - 1) * G.pitch) + 10;
    if (split) {
      const mid = X(G.board.col1 + 29.5 * G.pitch);
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(mid - 14, y);
      g.moveTo(mid + 14, y);
      g.lineTo(x1, y);
      g.stroke();
    } else {
      g.beginPath();
      g.moveTo(x0, y);
      g.lineTo(x1, y);
      g.stroke();
    }
  };
  line('P', '#d42a1e', -0.13);
  line('N', '#2457b8', 0.13);
  line('p', '#d42a1e', 0.13);
  line('n', '#2457b8', -0.13);
  g.fillStyle = '#d42a1e';
  g.font = 'bold 26px Arial, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('+', X(B.x0 + 0.45), Y(B.y0 + G.rowY.P));
  g.fillText('+', X(B.x0 + 0.45), Y(B.y0 + G.rowY.p));
  g.fillStyle = '#2457b8';
  g.fillText('−', X(B.x0 + 0.45), Y(B.y0 + G.rowY.N));
  g.fillText('−', X(B.x0 + 0.45), Y(B.y0 + G.rowY.n));
  // Agujeros.
  g.fillStyle = '#2b2b2b';
  const r = 0.055 * sx;
  for (const row of Object.keys(G.rowY)) {
    const rail = /[PNpn]/.test(row);
    for (let c = 1; c <= G.cols; c++) {
      // En los buses, grupos de 5 con un espacio cada 5 columnas (como en las placas reales, solo visual).
      if (rail && c % 6 === 0) continue;
      const x = X(G.board.col1 + (c - 1) * G.pitch);
      const y = Y(B.y0 + G.rowY[row]);
      g.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
  }
  // Números de columna (cada 5) y letras de fila.
  g.fillStyle = '#555';
  g.font = '20px Arial, sans-serif';
  for (let c = 1; c <= G.cols; c += c === 1 ? 4 : 5) {
    const x = X(G.board.col1 + (c - 1) * G.pitch);
    g.fillText(String(c), x, Y(B.y0 + G.rowY.a + 0.2));
    g.fillText(String(c), x, Y(B.y0 + G.rowY.j - 0.2));
  }
  for (const row of ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']) {
    g.fillText(row, X(G.board.col1 - 0.45), Y(B.y0 + G.rowY[row]));
    g.fillText(row, X(G.board.col1 + (G.cols - 1) * G.pitch + 0.45), Y(B.y0 + G.rowY[row]));
  }
}

/** Lámina con los tres esquemas: serie, paralelo y la red mixta R1…R8. */
function drawSheet(g: CanvasRenderingContext2D, W: number, H: number) {
  g.fillStyle = '#fbfbf6';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#123a63';
  g.fillStyle = '#123a63';
  g.lineWidth = 5;
  g.font = 'bold 40px Arial, sans-serif';
  g.textAlign = 'left';
  g.fillText('Circuitos de corriente directa', 40, 60);
  g.font = '30px Arial, sans-serif';
  const res = (x: number, y: number, horiz: boolean, label: string) => {
    g.beginPath();
    const L = 90;
    const n = 6;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      const z = i === 0 || i === n ? 0 : (i % 2 ? 14 : -14);
      if (horiz) g.lineTo(x + t * L, y + z);
      else g.lineTo(x + z, y + t * L);
    }
    g.stroke();
    g.fillText(label, horiz ? x + 20 : x + 22, horiz ? y - 22 : y + 55);
  };
  const ln = (pts: number[]) => {
    g.beginPath();
    for (let i = 0; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
    g.stroke();
  };
  const src = (x: number, y: number, label: string) => {
    ln([x - 30, y - 12, x + 30, y - 12]);
    ln([x - 16, y + 12, x + 16, y + 12]);
    g.fillText(label, x + 40, y + 10);
  };
  // Serie.
  g.fillText('Serie (5,00 V)', 60, 130);
  src(100, 300, 'V');
  ln([100, 288, 100, 180, 160, 180]);
  res(160, 180, true, 'Ra 100 Ω');
  ln([250, 180, 300, 180]);
  res(300, 180, true, 'Rb 200 Ω');
  ln([390, 180, 440, 180, 440, 420, 100, 420, 100, 312]);
  // Paralelo.
  g.fillText('Paralelo (5,00 V)', 560, 130);
  src(600, 300, 'V');
  ln([600, 288, 600, 180, 800, 180]);
  res(700, 200, false, 'Ra');
  res(860, 200, false, 'Rb');
  ln([700, 180, 860, 180]);
  ln([700, 180, 700, 200]);
  ln([860, 180, 860, 200]);
  ln([700, 290, 700, 420]);
  ln([860, 290, 860, 420, 600, 420, 600, 312]);
  // Mixto.
  g.fillText('Red mixta (10,0 V)', 1080, 130);
  src(1100, 560, 'V');
  ln([1100, 548, 1100, 180, 1140, 180]);
  res(1140, 180, true, 'R1');
  ln([1230, 180, 1260, 180, 1260, 150, 1290, 150]);
  ln([1260, 180, 1290, 180]);
  ln([1260, 180, 1260, 210, 1290, 210]);
  res(1290, 150, true, '');
  res(1290, 180, true, '');
  res(1290, 210, true, '');
  g.fillText('R2 R3 R4', 1290, 260);
  ln([1380, 150, 1410, 150, 1410, 210, 1380, 210]);
  ln([1380, 180, 1440, 180]);
  res(1440, 180, true, 'R5');
  ln([1530, 180, 1600, 180, 1600, 220]);
  res(1600, 220, false, 'R6');
  ln([1600, 200, 1700, 200, 1700, 220]);
  res(1700, 220, false, 'R7');
  ln([1700, 310, 1700, 330]);
  res(1700, 330, false, 'R8');
  ln([1600, 310, 1600, 640, 1100, 640, 1100, 572]);
  ln([1700, 420, 1700, 640, 1600, 640]);
  g.font = '26px Arial, sans-serif';
  g.fillText('R1 = R5 = 100 Ω · R2 = 1 kΩ · R3 = 2 kΩ · R4 = 3 kΩ', 1080, 720);
  g.fillText('R6 = 330 Ω · R7 = 2 kΩ · R8 = 1 kΩ', 1080, 760);
  g.font = '28px Arial, sans-serif';
  g.fillText('El amperímetro va en serie; el voltímetro, en paralelo. Con la fuente apagada se cambia el circuito.', 60, 880);
}
