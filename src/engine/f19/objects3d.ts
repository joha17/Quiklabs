/**
 * Vistas 3D procedurales de F19: protoboard con sus agujeros, buses y trabas; fuente con dos agujas, perillas, botón
 * de salida, bornes y pata; bandeja con pinzas de prueba; resistores con sus bandas de colores y la lámpara en su
 * zócalo (el cuerpo se pone rojo si se recalienta y el filamento brilla según su temperatura); multímetros con
 * pantalla, selector, botones, fusible y tomas; patrón de 1 V; lector del termopar con su pinza; cables y puentes que
 * van de cada toma a su punta.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF19`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import { DIAL, type CompId, type F19Object, type F19World, type TipId } from '../../simulation/f19-world/types';
import { GEOF19, holeX, solidsF19, tipPlace, type Box, type Solid } from '../../simulation/f19-world/geometry';
import { meterDisplayF19, needleF19, thermoDisplayF19 } from '../../simulation/f19-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { bumperDecor, buttonRing, dressScreen, kitFit, realizeMaterials, setDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F19Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F19Object): void;
  dispose(): void;
}

const G = GEOF19;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF19(ctx.world);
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

/** Cilindro con el eje a lo largo de x de la sala (cuerpo del resistor). */
function fitCylX(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(0, 0, Math.PI / 2);
  m.scale.set(Math.max(1e-3, (b[5] - b[4]) / 2), Math.max(1e-3, b[1] - b[0]), Math.max(1e-3, (b[3] - b[2]) / 2));
}

/** Cilindro con el eje a lo largo de y de la sala (perillas, bornes de la fuente). */
function fitCylY(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(Math.PI / 2, 0, 0);
  m.scale.set(Math.max(1e-3, (b[1] - b[0]) / 2), Math.max(1e-3, b[3] - b[2]), Math.max(1e-3, (b[5] - b[4]) / 2));
}

/** Esfera de radio unidad dentro de la caja (bombillo). */
function fitSphere(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.scale.set(Math.max(1e-3, (b[1] - b[0]) / 2), Math.max(1e-3, (b[5] - b[4]) / 2), Math.max(1e-3, (b[3] - b[2]) / 2));
}

type Shape = 'box' | 'cyl' | 'cylX' | 'cylY' | 'sphere';
const FIT: Record<Shape, (m: THREE.Object3D, b: Box) => void> = { box: fitBox, cyl: fitCyl, cylX: fitCylX, cylY: fitCylY, sphere: fitSphere };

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

/** Pieza estirada entre dos puntos de la escena (cable). Geometría: cilindro de alto unidad. */
function stretch(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a);
  const len = Math.max(0.01, d.length());
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.position.copy(a).add(b).multiplyScalar(0.5);
}

const S3 = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

/** Código de colores (dígito → color) de los resistores. */
const BAND: string[] = ['#111111', '#7a4a1e', '#d0281e', '#ee7a12', '#f2d021', '#2e9d57', '#2f63d1', '#7b3fb5', '#8a8f95', '#f4f4f4'];
const GOLD = '#c8a23a';
const SILVER = '#c4ccd3';
function bandsOf(nominal: number, tolPct: number): string[] {
  const exp = Math.floor(Math.log10(nominal)) - 1;
  const d = Math.round(nominal / 10 ** exp);
  const mult = exp >= 0 ? BAND[exp] : exp === -1 ? GOLD : SILVER;
  return [BAND[Math.floor(d / 10)], BAND[d % 10], mult, tolPct <= 5 ? GOLD : SILVER];
}

/** Lugar de las tomas de cada aparato (cables): bornes de la fuente y tomas de los multímetros. */
function jackOf(t: TipId): { x: number; y: number; z: number } {
  const S = G.supply;
  const M = G.meters;
  if (t === 'psP') return { x: S.postP.x, y: S.y0 - S.postLen, z: S.postP.z };
  if (t === 'psN') return { x: S.postN.x, y: S.y0 - S.postLen, z: S.postN.z };
  const m = t.startsWith('m1') ? M.m1 : M.m2;
  return { x: m.x0 + (t.endsWith('K') ? 3 : 7), y: M.y0 - 0.4, z: M.jackZ };
}

const TIP_COLOR: Record<TipId, 'red' | 'black' | 'jumper'> = {
  psP: 'red', psN: 'black', m1R: 'red', m1K: 'black', m2R: 'red', m2K: 'black', j1a: 'jumper', j1b: 'jumper', j2a: 'jumper', j2b: 'jumper', j3a: 'jumper', j3b: 'jumper',
};

export function createObjVisualF(o: F19Object, w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const sphGeo = own(new THREE.SphereGeometry(1, seg, Math.max(8, seg / 2)));
  const red = own(new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.45 }));
  const green = own(new THREE.MeshStandardMaterial({ color: 0x2e9d57, roughness: 0.45 }));
  const black = R3.plasticBlack;
  const brass = R3.brass;
  const copper = own(new THREE.MeshStandardMaterial({ color: 0xb06a3b, metalness: 0.7, roughness: 0.35 }));
  const legMat = own(new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.9, roughness: 0.25 }));
  const caseGrey = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
  const boardMat = own(new THREE.MeshStandardMaterial({ color: 0xf3f1ea, roughness: 0.6 }));
  const cableRed = own(new THREE.MeshStandardMaterial({ color: 0xc62f28, roughness: 0.5 }));
  const cableBlack = own(new THREE.MeshStandardMaterial({ color: 0x23282e, roughness: 0.5 }));
  const cableJumper = own(new THREE.MeshStandardMaterial({ color: 0x2f7fd1, roughness: 0.5 }));
  const cableMat = { red: cableRed, black: cableBlack, jumper: cableJumper };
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
  const fitC = (part: string, mat: THREE.Material, shape: Shape = 'cyl', obj = id) => fit(new THREE.Mesh(shape === 'sphere' ? sphGeo : cylGeo, mat), part, shape, obj) as THREE.Mesh;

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
  /** Rótulo plano sobre una cara superior (z = `z`), entre x0..x1 e y0..y1 (arriba del lienzo = fondo de la mesada). */
  const topLabel = (W: number, H: number, x0: number, x1: number, y0: number, y1: number, z: number, draw: (g: CanvasRenderingContext2D) => void, transparent = false) => {
    const s = canvasTex(W, H, draw);
    own(s.tex);
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(x1 - x0, y1 - y0)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.7, transparent, depthWrite: !transparent })));
    m.rotation.x = -Math.PI / 2;
    m.position.copy(S3((x0 + x1) / 2, (y0 + y1) / 2, z + 0.02));
    m.receiveShadow = true;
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
  /** Cable flexible de `n` tramos entre dos puntos de la sala, con arco hacia arriba. */
  const cable = (mat: THREE.Material, n = q === 'LOW' ? 6 : 10, r = 0.13) => {
    const geo = own(new THREE.CylinderGeometry(r, r, 1, 6));
    const parts: THREE.Mesh[] = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = true;
      group.add(m);
      parts.push(m);
    }
    return (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, arch = 0.35) => {
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 - d * 0.08, z: Math.max(a.z, b.z) + Math.max(2, d * arch) };
      const pt = (u: number) => {
        const k = 1 - u;
        return S3(k * k * a.x + 2 * k * u * c.x + u * u * b.x, k * k * a.y + 2 * k * u * c.y + u * u * b.y, k * k * a.z + 2 * k * u * c.z + u * u * b.z);
      };
      for (let i = 0; i < n; i++) stretch(parts[i], pt(i / n), pt((i + 1) / n));
    };
  };
  /** Punta de un cable: cuerpo aislado del color del cable y aguja metálica que entra en el agujero. */
  const tipMeshes: Array<{ t: TipId; sleeve: THREE.Mesh; pin: THREE.Mesh }> = [];
  const tips = (ts: TipId[]) => {
    for (const t of ts) {
      const sleeve = new THREE.Mesh(cylGeo, cableMat[TIP_COLOR[t]]);
      const pin = new THREE.Mesh(cylGeo, legMat);
      body.add(shadowed(sleeve));
      body.add(pin);
      tipMeshes.push({ t, sleeve, pin });
    }
  };
  const updateTips = (all: (obj: string, part: string) => Box | null) => {
    for (const m of tipMeshes) {
      const b = all(id, `tip:${m.t}`);
      if (!b) continue;
      // Sobre la protoboard la aguja entra en el agujero y el cuerpo queda arriba; en un borne, la pinza lo abraza.
      fitCyl(m.sleeve, [b[0], b[1], b[2], b[3], b[4] + (b[5] - b[4]) * 0.35, b[5] + 0.9]);
      fitCyl(m.pin, [b[0] + 0.2, b[1] - 0.2, b[2] + 0.2, b[3] - 0.2, b[4] - 0.4, b[4] + (b[5] - b[4]) * 0.35]);
    }
  };
  /** Extremo superior de una punta (donde nace el cable). */
  const tipTop = (w: F19World, t: TipId) => {
    const p = tipPlace(w, t);
    return { x: p.x, y: p.y, z: (p.at ? p.z : 0) + G.tip.h + 0.9 };
  };

  let update: (ctx: FrameCtxF, ob: F19Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;

  switch (o.kind) {
    case 'board': {
      const B = G.board;
      fitB('board', boardMat);
      const lockL = fitB('lockL', red);
      const lockR = fitB('lockR', red);
      // Cara superior impresa: agujeros, filas a–j, buses + y − con sus líneas, números de columna.
      const W = 1024;
      const H = Math.round((W * (B.y1 - B.y0)) / (B.x1 - B.x0));
      const px = (x: number) => ((x - B.x0) / (B.x1 - B.x0)) * W;
      const py = (y: number) => ((B.y1 - y) / (B.y1 - B.y0)) * H;
      const k = W / (B.x1 - B.x0);
      topLabel(W, H, B.x0, B.x1, B.y0, B.y1, B.h, (g) => {
        g.fillStyle = '#f3f1ea';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#d9d5c8';
        g.fillRect(0, py(15.5) - 0.4 * k, W, 0.8 * k);
        for (const [row, col] of [['+', '#c62f28'], ['-', '#2f63d1']] as const) {
          g.strokeStyle = col;
          g.lineWidth = 3;
          const y = py(B.rows[row]) + (row === '+' ? -0.75 : 0.75) * k;
          g.beginPath();
          g.moveTo(px(B.x0 + 1), y);
          g.lineTo(px(B.x1 - 1), y);
          g.stroke();
          g.fillStyle = col;
          g.font = `bold ${Math.round(0.9 * k)}px sans-serif`;
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(row === '+' ? '+' : '−', px(B.x0 + 1), py(B.rows[row]));
        }
        g.fillStyle = '#2b2f33';
        for (const row of Object.keys(B.rows)) {
          for (let c = 1; c <= B.cols; c++) {
            const s = 0.42 * k;
            g.fillRect(px(holeX(c)) - s / 2, py(B.rows[row]) - s / 2, s, s);
          }
          if (row !== '+' && row !== '-') {
            g.fillStyle = '#6b6f73';
            g.font = `${Math.round(0.65 * k)}px sans-serif`;
            g.textAlign = 'center';
            g.textBaseline = 'middle';
            g.fillText(row, px(B.x0 + 1), py(B.rows[row]));
            g.fillStyle = '#2b2f33';
          }
        }
        g.fillStyle = '#6b6f73';
        g.font = `${Math.round(0.6 * k)}px sans-serif`;
        for (let c = 1; c <= B.cols; c += c === 1 ? 4 : 5) {
          g.fillText(String(c), px(holeX(c)), py(B.rows.a) - 0.95 * k);
          g.fillText(String(c), px(holeX(c)), py(B.rows.j) + 0.95 * k);
        }
      });
      ringR = 24;
      update = (ctx) => {
        lockL.material = ctx.world.board.secured ? green : red;
        lockR.material = ctx.world.board.secured ? green : red;
      };
      break;
    }
    case 'supply': {
      const S = G.supply;
      fitB('body', caseGrey);
      fitB('needleV', black);
      fitB('needleA', black);
      fitC('knobV', black, 'cylY');
      fitC('knobI', black, 'cylY');
      const outBtn = fitB('out', red);
      fitC('postP', red, 'cylY');
      fitC('postN', black, 'cylY');
      fitB('foot', R3.anodBlack);
      const face = (x0: number, x1: number, z0: number, z1: number) => screen(256, 128, x0 + 0.4, x1 - 0.4, S.y0 - 0.3, z0 + 0.3, z1 - 0.3, () => undefined);
      const fv = face(S.needleV.x0, S.needleV.x1, S.needleV.z0, S.needleV.z1);
      const fa = face(S.needleA.x0, S.needleA.x1, S.needleA.z0, S.needleA.z1);
      // Rótulos del frente.
      const lab = screen(512, 64, S.x0 + 1, S.x1 - 1, S.y0, 6.8, 8.6, (g) => {
        g.fillStyle = '#5b6670';
        g.fillRect(0, 0, 512, 64);
        g.fillStyle = '#e8edf1';
        g.font = 'bold 26px sans-serif';
        g.textBaseline = 'middle';
        g.textAlign = 'center';
        const X = (x: number) => ((x - S.x0 - 1) / (S.x1 - S.x0 - 2)) * 512;
        g.fillText('V', X(S.knobV.x), 32);
        g.fillText('I lím', X(S.knobI.x), 32);
        g.fillText('SALIDA', X((S.out.x0 + S.out.x1) / 2), 32);
        g.fillText('+', X(S.postP.x), 32);
        g.fillText('−', X(S.postN.x), 32);
      });
      void lab;
      let acc = 1;
      ringR = 22;
      update = (ctx) => {
        const w = ctx.world;
        outBtn.material = w.supply.out ? green : red;
        acc += ctx.dt;
        if (acc < 0.1) return;
        acc = 0;
        drawNeedle(fv.g, needleF19(w, 'V'), w.params.supply.needleV, 'V', w.supply.mode === 'CC' && w.supply.out ? 'CC' : '');
        fv.redraw();
        drawNeedle(fa.g, needleF19(w, 'I'), w.params.supply.needleA, 'A', `lím ${w.supply.iLim.toFixed(2)} A`);
        fa.redraw();
      };
      break;
    }
    case 'tray': {
      const T = G.tray;
      fitB('tray', mats.wood);
      topLabel(512, Math.round((512 * (T.y1 - T.y0)) / (T.x1 - T.x0)), T.x0, T.x1, T.y0, T.y1, T.h, (g) => {
        const W = 512;
        const H = Math.round((512 * (T.y1 - T.y0)) / (T.x1 - T.x0));
        g.fillStyle = '#c8a27a';
        g.fillRect(0, 0, W, H);
        g.fillStyle = '#3b2a1a';
        g.font = 'bold 16px sans-serif';
        g.textAlign = 'center';
        const X = (x: number) => ((x - T.x0) / (T.x1 - T.x0)) * W;
        const Y = (y: number) => ((T.y1 - y) / (T.y1 - T.y0)) * H;
        for (const [c, txt] of [['r10', '10 Ω'], ['r50', '50 Ω'], ['r100', '100 Ω'], ['lamp', '6 V']] as const) {
          g.fillText(txt, X(T.slots[c]), Y(T.y1 - 2));
          for (const s of [-1, 1]) {
            g.fillStyle = '#7a7f85';
            g.fillRect(X(T.slots[c] + (s * G.comp.span) / 2) - 5, Y(T.socketY) - 5, 10, 10);
            g.fillStyle = '#3b2a1a';
          }
        }
      });
      ringR = 18;
      break;
    }
    case 'resistor': {
      fitB('legA', legMat);
      fitB('legB', legMat);
      const glow = own(new THREE.MeshStandardMaterial({ color: 0xd9c9a3, roughness: 0.6, emissive: 0x000000 }));
      const bodyM = fitC('body', glow, 'cylX');
      const c = w0.comps[id as CompId];
      const bandMats = bandsOf(c.nominal, c.tolPct).map((col) => own(new THREE.MeshStandardMaterial({ color: new THREE.Color(col), roughness: 0.5 })));
      const bands = bandMats.map((m) => {
        const b = new THREE.Mesh(cylGeo, m);
        body.add(b);
        return b;
      });
      ringR = 3;
      update = (ctx, _ob, at) => {
        const s = ctx.world.comps[id as CompId];
        const b = at(id, 'body');
        if (b) {
          const len = b[1] - b[0];
          [0.22, 0.36, 0.5, 0.78].forEach((f, i) => {
            const x = b[0] + len * f;
            fitCylX(bands[i], [x - len * 0.05, x + len * 0.05, b[2] - 0.02, b[3] + 0.02, b[4] - 0.02, b[5] + 0.02]);
            bands[i].visible = true;
          });
        }
        // Recalentado: el cuerpo se pone rojo sobre 100 °C; quemado, negro.
        const hot = Math.max(0, Math.min(1, (s.tC - 100) / 120));
        glow.emissive.setRGB(hot * 0.6, hot * 0.08, 0);
        glow.color.set(s.burnt ? 0x2a2420 : 0xd9c9a3);
        bodyM.visible = !!b;
      };
      break;
    }
    case 'lamp': {
      fitB('legA', legMat);
      fitB('legB', legMat);
      fitB('base', brass);
      const bulb = fitC('bulb', mats.glass, 'sphere');
      void bulb;
      const filMat = own(new THREE.MeshStandardMaterial({ color: 0x555555, emissive: 0x000000, roughness: 0.4 }));
      const fil = new THREE.Mesh(cylGeo, filMat);
      body.add(fil);
      const light = new THREE.PointLight(0xffd9a0, 0, 40, 2);
      group.add(light);
      // Halo del filamento: una esfera aditiva dentro de la ampolla, tan brillante como la temperatura del filamento.
      const coreMat = own(new THREE.MeshBasicMaterial({ color: 0xffc070, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false }));
      const core = new THREE.Mesh(sphGeo, coreMat);
      body.add(core);
      ringR = 3;
      update = (ctx, _ob, at) => {
        const b = at(id, 'bulb');
        if (!b) return;
        const cx = (b[0] + b[1]) / 2;
        const cy = (b[2] + b[3]) / 2;
        const cz = (b[4] + b[5]) / 2;
        fitCylX(fil, [cx - 0.5, cx + 0.5, cy - 0.06, cy + 0.06, cz - 0.06, cz + 0.06]);
        const T = ctx.world.comps.lamp.tC;
        const k = Math.max(0, Math.min(1, (T - 700) / 1900));
        filMat.emissive.setRGB(k, k * k * 0.75, k * k * k * 0.35);
        filMat.emissiveIntensity = 1 + 3 * k;
        light.intensity = k * k * 600;
        light.position.copy(S3(cx, cy, cz));
        const rr = Math.max(0.05, ((b[1] - b[0]) / 2) * (0.35 + 0.45 * k));
        fitSphere(core, [cx - rr, cx + rr, cy - rr, cy + rr, cz - rr, cz + rr]);
        coreMat.opacity = Math.min(0.95, k * 1.2);
        coreMat.color.setRGB(1, 0.55 + 0.4 * k, 0.2 + 0.6 * k * k);
        core.visible = k > 0.01;
      };
      break;
    }
    case 'meter': {
      const M = G.meters;
      const m = id === 'mm1' ? M.m1 : M.m2;
      const mid = id === 'mm1' ? 'm1' : 'm2';
      const yellow = own(new THREE.MeshStandardMaterial({ color: id === 'mm1' ? 0xf2c230 : 0xe8a23a, roughness: 0.55 }));
      setDecor(fitB('body', yellow), bumperDecor(q), 0.8);
      const lcdS = screen(256, 112, m.x0 + 1.2, m.x1 - 1.2, M.y0, M.lcd[0], M.lcd[1], () => undefined);
      const dialFace = screen(256, 160, m.x0 + 0.6, m.x1 - 0.6, M.y0 - 0.02, M.dialZ - M.dialR - 1.6, M.dialZ + M.dialR + 1.4, () => undefined);
      const cx = m.x0 + 7;
      const knob = button(black, cx, M.y0, M.dialZ, M.dialR * 0.62, 1.2);
      const pointer = new THREE.Mesh(unitBox, own(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 })));
      body.add(pointer);
      const relB = button(R3.brushedSteel, m.x0 + 3, M.y0, M.btnZ, 0.7);
      const calB = button(R3.brushedSteel, m.x0 + 7, M.y0, M.btnZ, 0.7);
      const rateB = button(R3.brushedSteel, m.x0 + 11, M.y0, M.btnZ, 0.7);
      void relB;
      void calB;
      void rateB;
      const fuse = button(green, m.x1 - 1.6, M.y0, M.dialZ - 2.4, 0.55, 0.5);
      button(black, m.x0 + 3, M.y0, M.jackZ, 0.55, 0.4);
      button(red, m.x0 + 7, M.y0, M.jackZ, 0.55, 0.4);
      screen(256, 48, m.x0 + 1, m.x1 - 1, M.y0 - 0.01, M.btnZ + 0.9, M.btnZ + 1.9, (g) => {
        g.fillStyle = id === 'mm1' ? '#f2c230' : '#e8a23a';
        g.fillRect(0, 0, 256, 48);
        g.fillStyle = '#1f262d';
        g.font = 'bold 22px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        const X = (dx: number) => (dx - 1) / (m.x1 - m.x0 - 2) * 256;
        g.fillText('REL', X(3), 24);
        g.fillText('CAL', X(7), 24);
        g.fillText('LENTO', X(11), 24);
      });
      tips([`${mid}R` as TipId, `${mid}K` as TipId]);
      const wR = cable(cableRed);
      const wK = cable(cableBlack);
      const box = (x: number, z: number, r: number): Box => [x - r, x + r, M.y0 - 1.2, M.y0, z - r, z + r];
      extraHit('dial', () => box(cx, M.dialZ, M.dialR));
      extraHit('rel', () => box(m.x0 + 3, M.btnZ, 0.9));
      extraHit('cal', () => box(m.x0 + 7, M.btnZ, 0.9));
      extraHit('rate', () => box(m.x0 + 11, M.btnZ, 0.9));
      extraHit('fuse', () => box(m.x1 - 1.6, M.dialZ - 2.4, 0.8));
      extraHit('lcd', () => [m.x0 + 1, m.x1 - 1, M.y0 - 0.6, M.y0, M.lcd[0], M.lcd[1]]);
      let acc = 1;
      let lastDial = '';
      ringR = 9;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        const st = w.meters[mid];
        updateTips(at);
        wR(jackOf(`${mid}R` as TipId), tipTop(w, `${mid}R` as TipId));
        wK(jackOf(`${mid}K` as TipId), tipTop(w, `${mid}K` as TipId));
        const i = DIAL.indexOf(st.dial);
        const ang = Math.PI / 2 - (i / (DIAL.length - 1)) * Math.PI * 1.4 + Math.PI * 0.7;
        pointer.position.copy(S3(cx + Math.cos(ang) * M.dialR * 0.38, M.y0 - 1.25, M.dialZ + Math.sin(ang) * M.dialR * 0.38));
        pointer.rotation.set(0, 0, ang - Math.PI / 2);
        pointer.scale.set(0.22, M.dialR * 0.75, 0.1);
        knob.rotation.set(Math.PI / 2, 0, 0);
        fuse.material = st.fuseOk ? green : red;
        if (lastDial !== st.dial) {
          lastDial = st.dial;
          drawDial(dialFace.g, st.dial);
          dialFace.redraw();
        }
        acc += ctx.dt;
        if (acc < 0.12) return;
        acc = 0;
        const d = meterDisplayF19(w, mid);
        drawLcd(lcdS.g, st.dial === 'OFF' ? '' : d.text, d.unit, st.dial === 'OFF' ? '' : `${st.rate === 'slow' ? 'LENTO' : ''}${st.zeroedOhm || st.zeroedA ? '  REL' : ''}${st.calibrated ? '  CAL' : ''}`);
        lcdS.redraw();
      };
      break;
    }
    case 'reference': {
      const R = G.ref;
      fitB('body', mats.plasticBlue);
      fitC('postp', red, 'cyl');
      fitC('postn', black, 'cyl');
      topLabel(256, Math.round(256 * (R.y1 - R.y0) / (R.x1 - R.x0)), R.x0 + 0.5, R.x1 - 0.5, R.y0 + 0.5, R.y0 + 4, R.h, (g) => {
        g.fillStyle = '#2f7fd1';
        g.fillRect(0, 0, 256, 200);
        g.fillStyle = '#ffffff';
        g.font = 'bold 30px sans-serif';
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText('PATRÓN 1,000 V', 128, 28);
      });
      ringR = 10;
      break;
    }
    case 'thermocouple': {
      const T = G.thermo;
      fitB('body', caseGrey);
      fitB('clip', copper);
      const scr = screen(256, 96, T.x0 + 1, T.x1 - 1, T.y0, T.h * 0.35, T.h * 0.85, () => undefined);
      const pw = button(red, T.x0 + 1.6, T.y0, T.h * 0.2, 0.5, 0.5);
      extraHit('power', () => [T.x0 + 0.8, T.x0 + 2.4, T.y0 - 0.8, T.y0, 0.2, T.h * 0.36]);
      extraHit('lcd', () => [T.x0 + 1, T.x1 - 1, T.y0 - 0.6, T.y0, T.h * 0.35, T.h * 0.85]);
      const wire = cable(copper, q === 'LOW' ? 6 : 10, 0.08);
      let acc = 1;
      ringR = 8;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        pw.material = w.thermo.on ? green : red;
        const c = at(id, 'clip');
        if (c) wire({ x: T.x1, y: (T.y0 + T.y1) / 2, z: T.h * 0.5 }, { x: (c[0] + c[1]) / 2, y: (c[2] + c[3]) / 2, z: c[5] }, 0.25);
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        const v = thermoDisplayF19(w);
        drawLcd(scr.g, w.thermo.on ? (Number.isFinite(v) ? v.toFixed(1) : '----') : '', w.thermo.on ? '°C' : '', '');
        scr.redraw();
      };
      break;
    }
    case 'lead': {
      tips(['psP', 'psN']);
      const wP = cable(cableRed);
      const wN = cable(cableBlack);
      ringR = 4;
      update = (ctx, _ob, at) => {
        updateTips(at);
        wP(jackOf('psP'), tipTop(ctx.world, 'psP'), 0.3);
        wN(jackOf('psN'), tipTop(ctx.world, 'psN'), 0.3);
      };
      break;
    }
    case 'jumper': {
      const ts: TipId[] = ['j1a', 'j1b', 'j2a', 'j2b', 'j3a', 'j3b'];
      tips(ts);
      const wires = [cable(cableJumper, 8, 0.1), cable(cableJumper, 8, 0.1), cable(cableJumper, 8, 0.1)];
      ringR = 5;
      update = (ctx, _ob, at) => {
        updateTips(at);
        for (let k = 0; k < 3; k++) wires[k](tipTop(ctx.world, ts[2 * k]), tipTop(ctx.world, ts[2 * k + 1]), 0.2);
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
    if (m.isMesh && m.geometry && m.geometry !== unitBox && m.geometry !== cylGeo && m.geometry !== sphGeo) disposables.push(m.geometry);
  });

  realizeMaterials(disposables, q);

  return {
    group,
    update: (ctx, ob) => {
      const all = solidsOf(ctx);
      const at = (obj: string, part: string) => all.find((s) => s.obj === obj && s.part === part)?.b ?? null;
      for (const f of fitted) {
        const b = at(f.obj, f.part);
        f.mesh.visible = !!b;
        if (b && !kitFit(f, b, q, unitBox)) FIT[f.shape](f.mesh, b);
      }
      let n = 0;
      for (const s of all) {
        if (s.obj !== id) continue;
        // Las puntas: el colisionador se agranda un poco para poder tomarlas con el puntero.
        const b = s.part.startsWith('tip:') ? ([s.b[0] - 0.3, s.b[1] + 0.3, s.b[2] - 0.3, s.b[3] + 0.3, s.b[4], s.b[5] + 1.2] as Box) : s.b;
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

// ─────────────────────────── Pantallas y escalas ───────────────────────────

/** Pantalla de cristal líquido: valor grande, unidad y anunciadores. */
function drawLcd(g: CanvasRenderingContext2D, text: string, unit: string, ann: string) {
  const W = g.canvas.width;
  const H = g.canvas.height;
  g.fillStyle = '#b7c4a5';
  g.fillRect(0, 0, W, H);
  g.fillStyle = '#1b2216';
  g.textBaseline = 'middle';
  g.textAlign = 'right';
  g.font = `bold ${Math.round(H * 0.5)}px Consolas, ui-monospace, monospace`;
  g.fillText(text, W * 0.74, H * 0.55);
  g.textAlign = 'left';
  g.font = `bold ${Math.round(H * 0.26)}px sans-serif`;
  g.fillText(unit, W * 0.77, H * 0.6);
  g.font = `${Math.round(H * 0.17)}px sans-serif`;
  g.fillText(ann, 8, H * 0.14);
}

const DIAL_LABEL: Record<string, string> = { OFF: 'OFF', V20: '20 V', V2: '2 V', A2: '2 A', mA200: '200 mA', 'Ω200': '200 Ω', 'Ω2k': '2 kΩ' };

/** Cara del selector: las siete posiciones en arco, la activa resaltada. */
function drawDial(g: CanvasRenderingContext2D, active: string) {
  const W = g.canvas.width;
  const H = g.canvas.height;
  g.fillStyle = '#2b3036';
  g.fillRect(0, 0, W, H);
  const cx = W / 2;
  const cy = H * 0.55;
  const r = H * 0.42;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  DIAL.forEach((d, i) => {
    const ang = Math.PI / 2 - (i / (DIAL.length - 1)) * Math.PI * 1.4 + Math.PI * 0.7;
    g.font = `bold ${d === active ? 19 : 15}px sans-serif`;
    g.fillStyle = d === active ? '#ffd23a' : '#d8dde2';
    g.fillText(DIAL_LABEL[d], cx + Math.cos(ang) * r * 1.12, cy - Math.sin(ang) * r * 0.95);
  });
}

/** Instrumento de aguja: escala de 0 a `fs` con la aguja en `v`. */
function drawNeedle(g: CanvasRenderingContext2D, v: number, fs: number, unit: string, note: string) {
  const W = g.canvas.width;
  const H = g.canvas.height;
  g.fillStyle = '#f6f1dc';
  g.fillRect(0, 0, W, H);
  const cx = W / 2;
  const cy = H * 0.95;
  const r = H * 0.78;
  const a0 = Math.PI * 0.82;
  const a1 = Math.PI * 0.18;
  const angOf = (x: number) => a0 + (a1 - a0) * Math.max(0, Math.min(1.02, x / fs));
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const major = fs >= 10 ? 5 : 0.2;
  const minor = fs >= 10 ? 0.5 : 0.02;
  for (let x = 0; x <= fs + 1e-9; x += minor) {
    const a = angOf(x);
    const isMajor = Math.abs(x / major - Math.round(x / major)) < 1e-6;
    const len = isMajor ? 14 : 7;
    g.lineWidth = isMajor ? 2 : 1;
    g.beginPath();
    g.moveTo(cx + Math.cos(a) * r, cy - Math.sin(a) * r);
    g.lineTo(cx + Math.cos(a) * (r - len), cy - Math.sin(a) * (r - len));
    g.stroke();
    if (isMajor) {
      g.font = 'bold 14px sans-serif';
      g.fillText(fs >= 10 ? String(Math.round(x)) : x.toFixed(1), cx + Math.cos(a) * (r - 24), cy - Math.sin(a) * (r - 24));
    }
  }
  g.font = 'bold 18px sans-serif';
  g.fillText(unit, cx, cy - r * 0.45);
  if (note) {
    g.font = '13px sans-serif';
    g.fillStyle = '#7a1d17';
    g.fillText(note, cx, cy - r * 0.25);
  }
  const a = angOf(v);
  g.strokeStyle = '#b8221a';
  g.lineWidth = 2.5;
  g.beginPath();
  g.moveTo(cx, cy);
  g.lineTo(cx + Math.cos(a) * (r - 4), cy - Math.sin(a) * (r - 4));
  g.stroke();
}

export { homeOf };
