/**
 * Vistas 3D procedurales de F16: mampara y plancha con perilla y botón, vaso del baño con el agua (color según su
 * temperatura), termómetro de vidrio con su columna y escala, termo de hielo, pinza, soporte de sondas y las dos
 * sondas, soporte de bloques y bloques de aluminio y cobre, calorímetro (camisa, vaso interior abierto con el agua a su
 * nivel real, tapa, agitador), medidor de las sondas, balanza, probeta con el agua a su nivel y escala, jarra y
 * desecho; barras con soportes, mango y traba, fuente caliente en su riel, termopares con su cable, regla y
 * registrador con las tres trazas.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF16`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F16Object, F16World, ProbeId, TcId } from '../../simulation/f16-world/types';
import { GEOF16, barX, cupBase, solidsF16, waterHeightCm, type Box, type Solid } from '../../simulation/f16-world/geometry';
import { balanceDisplayF16, channelF16, probeDisplayF16, recordingF16, tcDisplayF16 } from '../../simulation/f16-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { buttonRing, dressScreen, kitFit, railDecor, realizeMaterials, setDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F16Lab3D';
import { cylZ, objRoom, thermoZ } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F16Object): void;
  dispose(): void;
}

const G = GEOF16;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF16(ctx.world);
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

/** Cilindro con el eje a lo largo de x de la sala (barra). */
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

/** Pieza estirada entre dos puntos de la escena (cable). Geometría: cilindro de alto unidad. */
function stretch(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a);
  const len = Math.max(0.01, d.length());
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.position.copy(a).add(b).multiplyScalar(0.5);
}

const S3 = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

/** Color del agua según su temperatura (azul frío → ámbar caliente, solo como pista visual). */
const waterColor = (c: number, out: THREE.Color) => out.setHSL(0.58 - Math.max(0, Math.min(1, (c - 10) / 80)) * 0.5, 0.55, 0.55);

/** Objetos cuyas cajas ya siguen la pose de la mano en el dominio (no se corren al llevarlos). */
const SELF_POSED = new Set(['blockAl', 'blockCu', 'tongs01']);

/** Botones del registrador y del medidor sobre su frente: [parte, x, rótulo]. */
const LOGGER_BTNS: Array<[string, number, string]> = [['rec', 459, 'REC'], ['rate', 464, 's'], ['zero', 469, '0']];
const LOGGER_PLUGS: Array<[TcId, number]> = [['tc1', 480], ['tc2', 486], ['tc3', 492]];
const METER_PLUGS: Array<[ProbeId, number]> = [['probe1', 205], ['probe2', 219]];
const TC_COLOR: Record<TcId, string> = { tc1: '#ff6b5a', tc2: '#f0d36e', tc3: '#6ec8f0' };

export function createObjVisualF(o: F16Object, _w0: FrameCtxF['world'], q: QualityLevel): ObjHandleF {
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
  const openCyl = own(new THREE.CylinderGeometry(1, 1, 1, seg, 1, true));
  const red = own(new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.45 }));
  const green = own(new THREE.MeshStandardMaterial({ color: 0x2e9d57, roughness: 0.45 }));
  const orange = own(new THREE.MeshStandardMaterial({ color: 0xd9822b, roughness: 0.5 }));
  const copper = own(new THREE.MeshStandardMaterial({ color: 0xb06a3b, metalness: 0.7, roughness: 0.35 }));
  const alu = own(new THREE.MeshStandardMaterial({ color: 0xb9c2ca, metalness: 0.75, roughness: 0.35 }));
  const aluIn = own(new THREE.MeshStandardMaterial({ color: 0xc9d0d6, metalness: 0.6, roughness: 0.4, side: THREE.DoubleSide }));
  const greyCase = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
  const yellow = own(new THREE.MeshStandardMaterial({ color: 0xe5b822, roughness: 0.5 }));
  const acrylic = own(new THREE.MeshStandardMaterial({ color: 0xbfd6e6, roughness: 0.2, transparent: true, opacity: 0.28, depthWrite: false }));
  const water = own(new THREE.MeshStandardMaterial({ color: 0x5aa0d8, roughness: 0.15, transparent: true, opacity: 0.75 }));
  const column = own(new THREE.MeshStandardMaterial({ color: 0xd0302a, roughness: 0.3, emissive: 0x400000 }));
  const cable = own(new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 0.7 }));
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
  const fitOpen = (part: string, mat: THREE.Material) => fit(new THREE.Mesh(openCyl, mat), part, 'cyl') as THREE.Mesh;
  /** Cilindro libre (no colisionador) dentro de una caja calculada. */
  const freeCyl = (mat: THREE.Material) => {
    const m = new THREE.Mesh(cylGeo, mat);
    body.add(m);
    return m;
  };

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
  const screen = (W: number, H: number, x0: number, x1: number, y: number, z0: number, z1: number) => {
    const s = canvasTex(W, H, () => undefined);
    own(s.tex);
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(x1 - x0, z1 - z0)), own(new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false })));
    m.position.copy(S3((x0 + x1) / 2, y - 0.05, (z0 + z1) / 2));
    body.add(m);
    dressScreen(m, q);
    return s;
  };
  /** Botón o toma sobre el frente: cilindro con el eje a lo largo de y. */
  const button = (mat: THREE.Material, x: number, y: number, z: number, r: number, d = 0.8) => {
    const m = shadowed(new THREE.Mesh(cylGeo, mat));
    m.rotation.x = Math.PI / 2;
    m.scale.set(r, d, r);
    m.position.copy(S3(x, y - d / 2, z));
    body.add(m);
    buttonRing(m, q);
    return m;
  };
  /** Escala impresa vertical (plano mirando a −y). */
  const vScale = (x: number, y: number, z0: number, z1: number, w: number, draw: (g: CanvasRenderingContext2D, W: number, H: number) => void) => {
    const H = 1024;
    const W = 128;
    const s = canvasTex(W, H, (g) => draw(g, W, H));
    own(s.tex);
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(w, z1 - z0)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.8, transparent: true })));
    m.position.copy(S3(x, y, (z0 + z1) / 2));
    body.add(m);
    return m;
  };

  let update: (ctx: FrameCtxF, ob: F16Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;
  const tmpColor = new THREE.Color();

  switch (o.kind) {
    case 'hotplate': {
      fitB('guardBack', acrylic);
      fitB('guardLeft', acrylic);
      fitB('guardRight', acrylic);
      fitB('body', mats.enamel);
      const knob = fitB('knob', R3.plasticBlack);
      const pw = fitB('power', red);
      const top = shadowed(new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(cylGeo, R3.anodBlack));
      fitCyl(top, [45 - 10, 45 + 10, 34 - 10, 34 + 10, 7.6, 8.02]);
      body.add(top);
      ringR = 20;
      const glow = own(new THREE.MeshStandardMaterial({ color: 0x5a1a10, emissive: 0x000000, roughness: 0.6 }));
      top.material = glow;
      update = (ctx) => {
        const b = ctx.world.bath;
        pw.material = b.on ? green : red;
        glow.emissive.setRGB(b.on ? 0.35 : 0, b.on ? 0.06 : 0, 0);
        knob.rotation.y = 0;
      };
      break;
    }
    case 'bath': {
      fitOpen('beaker', mats.glass);
      const wat = freeCyl(water.clone());
      own(wat.material as THREE.Material);
      const B = G.bath;
      ringR = 11;
      update = (ctx) => {
        fitCyl(wat, [B.x - B.r + 0.3, B.x + B.r - 0.3, B.y - B.r + 0.3, B.y + B.r - 0.3, B.z0 + 0.2, B.z0 + B.water]);
        waterColor(ctx.world.bath.T, (wat.material as THREE.MeshStandardMaterial).color);
      };
      break;
    }
    case 'thermometer': {
      fitC('stem', mats.glass);
      fitB('post', R3.anodBlack);
      fitB('arm', R3.anodBlack);
      const col = freeCyl(column);
      const T = G.thermo;
      // Escala de 0 a 100 °C detrás del tallo (divisiones de 1 °C, números cada 10 °C).
      vScale(T.x, T.y + 0.45, T.z0 + 1, T.z1 - 1, 2.4, (g, W, H) => {
        g.fillStyle = '#f6f1dc';
        g.fillRect(0, 0, W, H);
        g.strokeStyle = '#13212e';
        g.fillStyle = '#13212e';
        g.font = 'bold 26px sans-serif';
        g.textAlign = 'left';
        g.textBaseline = 'middle';
        for (let c = 0; c <= 100; c++) {
          const y = H - (c / 100) * H;
          const len = c % 10 === 0 ? W * 0.45 : c % 5 === 0 ? W * 0.3 : W * 0.18;
          g.lineWidth = c % 10 === 0 ? 3 : 1.5;
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(len, y);
          g.stroke();
          if (c % 10 === 0 && c > 0 && c < 100) g.fillText(String(c), W * 0.5, y);
        }
      });
      ringR = 4;
      update = (ctx) => {
        const z = thermoZ(ctx.world.bath.T);
        fitCyl(col, [T.x - 0.13, T.x + 0.13, T.y - 0.13, T.y + 0.13, T.z0 + 0.3, Math.max(T.z0 + 0.4, z)]);
      };
      break;
    }
    case 'icebath': {
      fitC('dewar', R3.brushedSteel);
      const top = freeCyl(mats.ice);
      fitCyl(top, [G.ice.x - G.ice.r + 0.6, G.ice.x + G.ice.r - 0.6, G.ice.y - G.ice.r + 0.6, G.ice.y + G.ice.r - 0.6, G.ice.h - 0.6, G.ice.h + 0.05]);
      ringR = 9;
      break;
    }
    case 'tongs': {
      fitB('body', R3.brushedSteel);
      fitB('jaws', R3.brushedSteel);
      fitB('grip', mats.rubberRed);
      ringR = 12;
      break;
    }
    case 'rack': {
      fitB('base', R3.anodBlack);
      fitB('post', R3.anodBlack);
      fitB('arm', R3.anodBlack);
      ringR = 14;
      break;
    }
    case 'probe': {
      fitC('rod', R3.brushedSteel);
      fitC('handle', id === 'probe1' ? mats.plasticBlue : mats.plasticYellow);
      ringR = 3;
      break;
    }
    case 'blockRack': {
      fitB('base', mats.wood);
      ringR = 16;
      break;
    }
    case 'block': {
      fitB('block', id === 'blockCu' ? copper : alu);
      ringR = 4;
      break;
    }
    case 'calorimeter': {
      fitC('jacket', R3.paintLight);
      ringR = 10;
      break;
    }
    case 'cup': {
      fitOpen('cup', aluIn);
      const wat = freeCyl(water.clone());
      own(wat.material as THREE.Material);
      ringR = 6;
      update = (ctx) => {
        const w = ctx.world;
        const h = waterHeightCm(w);
        wat.visible = h > 0.05;
        if (!wat.visible) return;
        const c = cupBase(w);
        const r = G.cal.cupR - 0.15;
        // El agua se lleva con el vaso cuando se arrastra (la caja del dominio queda en su asiento).
        fitCyl(wat, [c.x - r, c.x + r, c.y - r, c.y + r, c.z, c.z + Math.min(G.cal.cupH - 0.3, h)]);
        waterColor((w.cup.Tlow + w.cup.Tup) / 2, (wat.material as THREE.MeshStandardMaterial).color);
      };
      break;
    }
    case 'lid': {
      fitC('lid', R3.paintLight);
      ringR = 9;
      break;
    }
    case 'stirrer': {
      fitC('rod', R3.brushedSteel);
      fitC('knob', R3.plasticBlack);
      ringR = 3;
      break;
    }
    case 'meter': {
      fitB('body', greyCase);
      const M = G.meter;
      const scr = screen(384, 160, M[0] + 1.5, M[1] - 1.5, M[2], 4.5, 8.4);
      const plugs: Record<string, THREE.Mesh> = {};
      for (const [pid, x] of METER_PLUGS) {
        plugs[pid] = button(R3.anodBlack, x, M[2], 2.2, 0.9);
        extraHit(`plug:${pid}`, () => [x - 1.4, x + 1.4, M[2] - 1, M[2], 1, 3.6]);
      }
      extraHit('display', () => [M[0] + 1.5, M[1] - 1.5, M[2] - 0.4, M[2], 4.5, 8.4]);
      let acc = 1;
      ringR = 14;
      update = (ctx) => {
        const w = ctx.world;
        for (const [pid] of METER_PLUGS) plugs[pid].material = w.probes[pid].connected ? green : R3.anodBlack;
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        drawMeter(scr.g, w);
        scr.redraw();
      };
      break;
    }
    case 'balance': {
      fitB('body', mats.enamel);
      fitC('pan', R3.brushedSteel);
      const B = G.balance.body;
      const scr = screen(256, 96, B[0] + 3, B[0] + 17, B[2], 1.2, 4.8);
      const tare = button(R3.plasticBlack, B[1] - 5, B[2], 3, 1.4);
      extraHit('tare', () => [B[1] - 7, B[1] - 3, B[2] - 1, B[2], 1, 5]);
      let acc = 1;
      ringR = 16;
      update = (ctx) => {
        tare.material = ctx.world.balance.tared ? green : R3.plasticBlack;
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        lcd(scr.g, 256, 96, `${balanceDisplayF16(ctx.world).toFixed(2)} g`, '#0f2a1a', '#7ef0a0');
        scr.redraw();
      };
      break;
    }
    case 'cylinder': {
      fitC('base', mats.glass);
      fitOpen('tube', mats.glass);
      const wat = freeCyl(water);
      const C = G.cylinder;
      // Escala de la probeta: divisiones de 2 mL, números cada 50 mL (0 en la base).
      vScale(C.x, C.y - C.r - 0.05, C.base, cylZ(250), 1.6, (g, W, H) => {
        g.clearRect(0, 0, W, H);
        g.strokeStyle = '#ffffff';
        g.fillStyle = '#ffffff';
        g.font = 'bold 30px sans-serif';
        g.textBaseline = 'middle';
        for (let ml = 0; ml <= 250; ml += 2) {
          const y = H - (ml / 250) * H;
          const len = ml % 50 === 0 ? W * 0.5 : ml % 10 === 0 ? W * 0.34 : W * 0.18;
          g.lineWidth = ml % 10 === 0 ? 3 : 1.5;
          g.beginPath();
          g.moveTo(0, y);
          g.lineTo(len, y);
          g.stroke();
          if (ml % 50 === 0 && ml > 0 && ml < 250) g.fillText(String(ml), W * 0.52, y);
        }
      });
      ringR = 5;
      update = (ctx) => {
        const ml = ctx.world.cylinder.ml;
        wat.visible = ml > 0;
        if (ml > 0) fitCyl(wat, [C.x - C.r + 0.15, C.x + C.r - 0.15, C.y - C.r + 0.15, C.y + C.r - 0.15, C.base, cylZ(ml)]);
      };
      break;
    }
    case 'jug': {
      fitOpen('jug', mats.glass);
      const wat = freeCyl(water);
      fitCyl(wat, [G.jug.x - G.jug.r + 0.3, G.jug.x + G.jug.r - 0.3, G.jug.y - G.jug.r + 0.3, G.jug.y + G.jug.r - 0.3, 0.3, G.jug.h * 0.7]);
      ringR = 7;
      break;
    }
    case 'waste': {
      fitOpen('beaker', mats.glass);
      ringR = 7;
      break;
    }
    case 'bar': {
      fitC('rod', id === 'barCu' ? copper : alu, 'cylX');
      fitB('handle', R3.plasticBlack);
      fitB('base', R3.anodBlack);
      for (const px of G.bars.posts) fitB(`post${px}`, R3.anodBlack);
      const lock = fitB('lock', red);
      ringR = 18;
      update = (ctx) => {
        lock.material = ctx.world.bars[id as 'barAl' | 'barCu'].locked ? green : red;
      };
      break;
    }
    case 'source': {
      setDecor(fitB('rail', R3.anodBlack), railDecor(q), 0.3);
      const box = fitB('body', orange);
      fitB('jaw', copper);
      const led = new THREE.Mesh(cylGeo, red);
      body.add(led);
      extraHit('power', (ctx) => {
        const b = solidsOf(ctx).find((s) => s.obj === 'source01' && s.part === 'body')?.b;
        return b ? [b[0] + 2, b[0] + 6, b[2] - 1, b[2], b[4] + 2, b[4] + 6] : null;
      });
      ringR = 10;
      update = (ctx, _ob, at) => {
        const s = ctx.world.source;
        led.material = s.tripped ? orange : s.on ? green : red;
        const b = at('source01', 'body');
        if (b) {
          led.rotation.x = Math.PI / 2;
          led.scale.set(1.2, 0.6, 1.2);
          led.position.copy(S3(b[0] + 4, b[2] - 0.3, b[4] + 4));
        }
        void box;
      };
      break;
    }
    case 'tc': {
      fitB('clip', yellow);
      const wire = new THREE.Mesh(own(new THREE.CylinderGeometry(0.12, 0.12, 1, 6)), cable);
      body.add(wire);
      const plugX = LOGGER_PLUGS.find(([t]) => t === id)?.[1] ?? 480;
      ringR = 2.5;
      update = (ctx, ob, at) => {
        const b = at(id, 'clip');
        if (!b) return;
        const sh = ob.support === 'hand' ? ob.pose : null;
        const lg = objRoom(ctx.world, id, true);
        const dx = sh ? sh.x - lg.x : 0;
        const dy = sh ? sh.y - lg.y : 0;
        const dz = sh ? sh.z - lg.z : 0;
        stretch(wire, S3((b[0] + b[1]) / 2 + dx, (b[2] + b[3]) / 2 + dy, b[5] + dz), S3(plugX, G.logger[3] - 4, G.logger[5] + 0.5));
      };
      break;
    }
    case 'ruler': {
      const R = G.ruler;
      fitB('scale', mats.wood);
      // Escala impresa: cero en el extremo metálico de las barras (x = 400), milímetros, números cada 5 cm.
      const s = canvasTex(2048, 128, (g) => drawScale(g, 2048, 128, R[1] - R[0], G.bars.x0 - R[0], 0, 31));
      own(s.tex);
      const strip = new THREE.Mesh(own(new THREE.PlaneGeometry(R[1] - R[0], R[3] - R[2])), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.8 })));
      strip.rotation.x = -Math.PI / 2;
      strip.position.copy(S3((R[0] + R[1]) / 2, (R[2] + R[3]) / 2, R[5] + 0.02));
      strip.receiveShadow = true;
      body.add(strip);
      ringR = 16;
      break;
    }
    case 'logger': {
      const Lg = G.logger;
      fitB('body', R3.plasticBlack);
      const scr = screen(512, 320, Lg[0] + 1.5, Lg[1] - 1.5, Lg[2], 7, Lg[5] - 1);
      const btn: Record<string, THREE.Mesh> = {};
      for (const [part, x] of LOGGER_BTNS) {
        btn[part] = button(part === 'rec' ? red : R3.brushedSteel, x, Lg[2], 3.5, 1.4);
        extraHit(part, () => [x - 2, x + 2, Lg[2] - 1, Lg[2], 1.5, 5.5]);
      }
      const plugs: Record<string, THREE.Mesh> = {};
      for (const [tc, x] of LOGGER_PLUGS) {
        const m = shadowed(new THREE.Mesh(cylGeo, R3.anodBlack));
        m.scale.set(1.1, 1.2, 1.1);
        m.position.copy(S3(x, Lg[3] - 4, Lg[5] + 0.6));
        body.add(m);
        plugs[tc] = m;
        extraHit(`plug:${tc}`, () => [x - 1.6, x + 1.6, Lg[3] - 5.6, Lg[3] - 2.4, Lg[5], Lg[5] + 2.4]);
      }
      extraHit('display', () => [Lg[0] + 1.5, Lg[1] - 1.5, Lg[2] - 0.4, Lg[2], 7, Lg[5] - 1]);
      let acc = 1;
      ringR = 22;
      update = (ctx) => {
        const w = ctx.world;
        for (const [tc] of LOGGER_PLUGS) plugs[tc].material = w.tcs[tc].connected ? green : R3.anodBlack;
        btn.rec.material = recordingF16(w) ? green : red;
        btn.zero.material = w.evidence.__tcZero ? green : R3.brushedSteel;
        acc += ctx.dt;
        if (acc < 0.2) return;
        acc = 0;
        drawLogger(scr.g, w);
        scr.redraw();
      };
      break;
    }
  }

  // Anillo de selección sobre la mesada o sobre el apoyo del objeto.
  const ring = new THREE.Mesh(own(new THREE.RingGeometry(ringR * 0.9, ringR, 48)), own(new THREE.MeshBasicMaterial({ color: 0xffb000, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })));
  ring.rotation.x = -Math.PI / 2;
  ring.visible = false;
  group.add(ring);
  void tmpColor;

  group.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh && m.geometry && m.geometry !== unitBox && m.geometry !== cylGeo && m.geometry !== openCyl) disposables.push(m.geometry);
  });

  realizeMaterials(disposables, q);

  return {
    group,
    update: (ctx, ob) => {
      const all = solidsOf(ctx);
      const at = (obj: string, part: string) => all.find((s) => s.obj === obj && s.part === part)?.b ?? null;
      // Lo que se lleva en la mano sigue la pose (el dominio guarda su lugar lógico); los bloques ya la siguen.
      const shift = ob.support === 'hand' && !SELF_POSED.has(id) ? (() => {
        const h = objRoom(ctx.world, id, true);
        return { x: ob.pose.x - h.x, y: ob.pose.y - h.y, z: ob.pose.z - h.z };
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
        // Varillas finas: el colisionador es más grueso para poder tomarlas con el puntero.
        const thin = (s.obj === 'probe1' || s.obj === 'probe2') && s.part === 'rod' ? 0.6 : s.obj.startsWith('tc') ? 0.5 : 0;
        fitBox(hitFor(n++, s.part), thin ? [b[0] - thin, b[1] + thin, b[2] - thin, b[3] + thin, b[4], b[5] + thin] : b);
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
    const major = mm % 50 === 0;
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

/** Medidor de dos canales: temperatura de cada sonda, rango y estado de su calibración. */
function drawMeter(g: CanvasRenderingContext2D, w: F16World) {
  const W = 384;
  const H = 160;
  g.fillStyle = '#13212e';
  g.fillRect(0, 0, W, H);
  g.textBaseline = 'top';
  g.textAlign = 'left';
  for (const [i, pid] of (['probe1', 'probe2'] as const).entries()) {
    const pr = w.probes[pid];
    const x = 10 + i * 190;
    g.font = 'bold 20px Consolas, ui-monospace, monospace';
    g.fillStyle = '#9fb5a6';
    g.fillText(`S${i + 1} ${pr.range === 'low' ? '−10…50' : '−10…120'}`, x, 8);
    g.font = 'bold 40px Consolas, ui-monospace, monospace';
    g.fillStyle = '#dfe8c8';
    const d = probeDisplayF16(w, pid);
    const res = pr.range === 'low' ? w.params.probe.low[2] : w.params.probe.high[2];
    g.fillText(pr.connected ? `${d.v.toFixed(res < 0.05 ? 2 : 1)}` : '--.-', x, 44);
    g.font = '18px Consolas, ui-monospace, monospace';
    g.fillStyle = pr.zeroed && pr.spanned ? '#6ef08a' : '#f0d36e';
    g.fillText(pr.zeroed ? 'cero ✓' : 'sin cero', x, 104);
    g.fillText(pr.spanned ? 'pend. ✓' : 'sin pend.', x, 130);
  }
}

/** Pantalla del registrador: intervalo, estado, valores en vivo de los tres termopares y las trazas del último registro. */
function drawLogger(g: CanvasRenderingContext2D, w: F16World) {
  const W = 512;
  const H = 320;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.textAlign = 'left';
  g.textBaseline = 'top';
  g.font = 'bold 22px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  g.fillText(`cada ${w.logger.intervalS} s · ${w.evidence.__tcZero ? 'cero ✓' : 'sin cero'}`, 10, 8);
  g.font = 'bold 22px Consolas, ui-monospace, monospace';
  for (const [i, tc] of (['tc1', 'tc2', 'tc3'] as const).entries()) {
    const v = tcDisplayF16(w, tc);
    g.fillStyle = TC_COLOR[tc];
    g.fillText(w.tcs[tc].connected && Number.isFinite(v) ? `T${i + 1} ${v.toFixed(1)}` : `T${i + 1} —`, 10 + i * 165, 38);
  }
  const rec = recordingF16(w);
  if (rec) {
    g.fillStyle = '#ff4a3a';
    g.beginPath();
    g.arc(492, 20, 10, 0, Math.PI * 2);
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
  if (!run) return;
  let lo = Infinity;
  let hi = -Infinity;
  let tMax = 1;
  const data = (['tc1', 'tc2', 'tc3'] as const).map((c) => {
    const d = channelF16(run, c, w.params.tc.resC);
    for (const v of d.x) {
      lo = Math.min(lo, v);
      hi = Math.max(hi, v);
    }
    if (d.t.length) tMax = Math.max(tMax, d.t[d.t.length - 1]);
    return [c, d] as const;
  });
  if (!Number.isFinite(lo)) return;
  lo = Math.floor(lo - 1);
  hi = Math.ceil(Math.max(hi, lo + 10) + 1);
  for (const [c, d] of data) {
    if (d.x.length < 2) continue;
    g.strokeStyle = TC_COLOR[c];
    g.lineWidth = 2;
    g.beginPath();
    for (let i = 0; i < d.x.length; i++) {
      const x = x0 + (d.t[i] / tMax) * pw;
      const y = y0 + ph - ((d.x[i] - lo) / (hi - lo)) * ph;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    }
    g.stroke();
  }
  if (run.tCouple !== null) {
    const x = x0 + (run.tCouple / tMax) * pw;
    g.strokeStyle = '#f0d36e';
    g.setLineDash([6, 6]);
    g.beginPath();
    g.moveTo(x, y0);
    g.lineTo(x, y0 + ph);
    g.stroke();
    g.setLineDash([]);
  }
  g.fillStyle = '#9fb5a6';
  g.font = '16px Consolas, ui-monospace, monospace';
  g.fillText(`#${run.id} ${run.bar ?? '—'}  ${lo}–${hi} °C  ${Math.round(tMax)} s`, x0 + 6, y0 + 4);
}

export const barXF16 = barX;
