/**
 * Vistas 3D procedurales de F14: base pesada con sus trabas, guía lineal con regla impresa y marca de equilibrio, carro
 * con aleta y acelerómetro, resorte helicoidal horizontal (se estira con la posición real del carro y del anclaje),
 * émbolo viscoso con dial graduado y vástago, motor con excéntrica giratoria, biela y anclaje deslizante, botonera del
 * motor, topes de goma, cubierta transparente, cámara de posición en trípode, tarjeta de calibración, sensor de fuerza y
 * registrador con pantalla (posición y fuerza en vivo, traza del registro y estado del motor) y botones.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF14`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F14Object } from '../../simulation/f14-world/types';
import { GEOF14, anchorXdCm, solidsF14, type Box, type Solid } from '../../simulation/f14-world/geometry';
import { cameraDisplayF14, drivingF14, forceDisplayF14, rangeMF14, recordingF14 } from '../../simulation/f14-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { dressScreen, kitFit, railDecor, realizeMaterials, setDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F14Lab3D';
import { dialFace, homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F14Object): void;
  dispose(): void;
}

const G = GEOF14;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF14(ctx.world);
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

/** Hélice del resorte de largo unidad a lo largo de y local (se escala con la longitud real). */
/** Hélice de `turns` vueltas y largo `len` (cm) a lo largo de y. Se construye con su largo real para que, al escalarla en
 *  y con el estiramiento, el alambre no se ensanche hasta cerrar las espiras (escalas cercanas a 1). */
function helixGeometry(turns: number, r: number, wire: number, seg: number, len = 1): THREE.BufferGeometry {
  const n = Math.round(turns * seg);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(r * Math.cos(a), (t - 0.5) * len, r * Math.sin(a)));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, wire, 6, false);
}

/** Botones de la botonera del motor y del registrador: [parte, x, y o z, material]. */
const PENDANT_BTNS: Array<[string, number]> = [['power', 114], ['clutch', 117.5], ['freq', 121], ['amp', 124.2]];
const LOGGER_BTNS: Array<[string, number, number]> = [
  ['rec', 334.6, 5.6], ['zero', 337.4, 5.6], ['zeroF', 334.6, 3.6], ['cal', 337.4, 3.6], ['range', 334.6, 1.6], ['rate', 337.4, 1.6],
];
const LOGGER_PLUGS: Array<[string, number]> = [['plugC', 5.4], ['plugF', 3.5], ['plugA', 1.6]];

export function createObjVisualF(o: F14Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const springSteel = own(new THREE.MeshStandardMaterial({ color: 0xa9b2ba, metalness: 0.85, roughness: 0.28 }));
  const alu = own(new THREE.MeshStandardMaterial({ color: 0xb9c2ca, metalness: 0.75, roughness: 0.35 }));
  const cable = own(new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.7 }));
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

  let update: (ctx: FrameCtxF, ob: F14Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;

  switch (o.kind) {
    case 'base': {
      fitB('plate', R3.anodBlack);
      fitB('mount', R3.anodBlack);
      // Trabas de la base (verde: asegurada; roja: suelta) con su palanca.
      const lockA = fitC('lockA', red);
      const lockB = fitC('lockB', red);
      const handleGeo = new THREE.BoxGeometry(3.2, 0.5, 0.6);
      const hA = shadowed(new THREE.Mesh(handleGeo, R3.plasticBlack));
      const hB = shadowed(new THREE.Mesh(handleGeo, R3.plasticBlack));
      hA.position.copy(S3(G.base.lockAX, G.base.lockY, G.base.h + 1.75));
      hB.position.copy(S3(G.base.lockBX, G.base.lockY, G.base.h + 1.75));
      body.add(hA, hB);
      ringR = 22;
      update = (ctx) => {
        const on = ctx.world.baseSecured;
        lockA.material = lockB.material = on ? green : red;
        hA.rotation.y = hB.rotation.y = on ? Math.PI / 2 : 0;
      };
      break;
    }
    case 'rail': {
      setDecor(fitB('beam', alu), railDecor(q, 'none'), 0.3);
      fitB('endL', R3.plasticBlack);
      fitB('endR', R3.plasticBlack);
      // Regla impresa en el frente de la guía (cm desde la marca de equilibrio) y marca roja en x = 200.
      const len = G.rail.x1 - G.rail.x0;
      const k = 16;
      const tex = canvasTex(len * k, 48, (g) => {
        g.fillStyle = '#eef1f4';
        g.fillRect(0, 0, len * k, 48);
        g.strokeStyle = '#13212e';
        g.fillStyle = '#13212e';
        g.font = 'bold 22px sans-serif';
        g.textAlign = 'center';
        for (let c = 0; c <= len; c++) {
          const x = c * k;
          const v = G.rail.x0 + c - G.eqX;
          const major = v % 5 === 0;
          g.lineWidth = major ? 2.4 : 1.2;
          g.beginPath();
          g.moveTo(x, 0);
          g.lineTo(x, major ? 22 : 12);
          g.stroke();
          if (v % 10 === 0) g.fillText(String(v), Math.min(len * k - 14, Math.max(14, x)), 44);
        }
        g.fillStyle = '#c0392b';
        g.fillRect((G.eqX - G.rail.x0) * k - 3, 0, 6, 48);
      });
      own(tex.tex);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(len, G.rail.top - G.base.h - 0.4), own(new THREE.MeshBasicMaterial({ map: tex.tex })));
      face.position.copy(S3((G.rail.x0 + G.rail.x1) / 2, G.axisY - G.rail.w / 2 - 0.02, (G.rail.top + G.base.h) / 2));
      body.add(face);
      ringR = 36;
      break;
    }
    case 'glider': {
      fitB('body', own(new THREE.MeshStandardMaterial({ color: 0x2f7fd1, roughness: 0.4, metalness: 0.2 })));
      const fin = fitB('fin', red);
      // Índice blanco en la aleta: se ve contra la regla de la guía.
      const index = new THREE.Mesh(new THREE.PlaneGeometry(0.3, G.glider.finZ1 - G.glider.finZ0), own(new THREE.MeshBasicMaterial({ color: 0xffffff })));
      body.add(index);
      // Orejas del resorte (izquierda) y del vástago (derecha).
      const lugL = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.15, 8, 16), R3.brushedSteel));
      const lugR = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.15, 8, 16), R3.brushedSteel));
      lugL.rotation.y = lugR.rotation.y = Math.PI / 2;
      body.add(lugL, lugR);
      ringR = 7;
      update = (_ctx, _ob, at) => {
        const b = at('glider01', 'body');
        const f = at('glider01', 'fin');
        const onRail = !!f;
        index.visible = lugL.visible = lugR.visible = onRail;
        if (f) index.position.copy(S3((f[0] + f[1]) / 2, f[2] - 0.02, (f[4] + f[5]) / 2));
        if (b && onRail) {
          lugL.position.copy(S3(b[0] - 0.4, G.axisY, G.axisZ));
          lugR.position.copy(S3(b[1] + 0.4, G.axisY, G.axisZ));
        }
        void fin;
      };
      break;
    }
    case 'accel': {
      fitB('box', R3.plasticBlack);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), own(new THREE.MeshBasicMaterial({ color: 0x333333 })));
      const ledOn = own(new THREE.MeshBasicMaterial({ color: 0x38e070 }));
      const ledOff = led.material as THREE.MeshBasicMaterial;
      body.add(led);
      ringR = 3;
      update = (ctx, _ob, at) => {
        const b = at('accel01', 'box');
        if (!b) return;
        led.position.copy(S3((b[0] + b[1]) / 2, b[2] - 0.05, b[5] - 0.6));
        led.material = ctx.world.accelConnected ? ledOn : ledOff;
      };
      break;
    }
    case 'spring': {
      const L0 = 26;
      const coil = shadowed(new THREE.Mesh(own(helixGeometry(22, G.coilR, G.wireR, q === 'LOW' ? 10 : 18, L0)), springSteel));
      coil.rotation.z = -Math.PI / 2;
      const lying = shadowed(new THREE.Mesh(own(helixGeometry(22, G.coilR, G.wireR, 10, L0)), springSteel));
      lying.rotation.z = -Math.PI / 2;
      body.add(coil, lying);
      ringR = 4;
      update = (ctx, _ob, at) => {
        const c = at('spring01', 'coil');
        if (!c) return;
        const on = ctx.world.springAttached && ctx.world.glider.onRail && !ctx.world.glider.crashed;
        coil.visible = on;
        lying.visible = !on;
        const m = on ? coil : lying;
        m.position.set((c[0] + c[1]) / 2, (c[4] + c[5]) / 2, -(c[2] + c[3]) / 2);
        m.scale.set(1, Math.max(0.5, c[1] - c[0]) / L0, 1);
      };
      break;
    }
    case 'damper': {
      fitC('body', own(new THREE.MeshStandardMaterial({ color: 0x7a8794, metalness: 0.7, roughness: 0.35 })), 'cylX');
      fitC('rod', mats.chrome, 'cylX');
      // Dial graduado (0 a 6 kg/s) en el frente del cuerpo, con aguja a 0,6 cm de la escala.
      const dialTex = canvasTex(256, 256, () => undefined);
      own(dialTex.tex);
      const dial = new THREE.Mesh(new THREE.CircleGeometry(2.3, 48), own(new THREE.MeshBasicMaterial({ map: dialTex.tex })));
      body.add(dial);
      // Horquilla del vástago (articulación con el carro): roja si quedó invertida.
      const clevis = shadowed(new THREE.Mesh<THREE.BufferGeometry, THREE.Material>(new THREE.BoxGeometry(1.2, 1.4, 1.4), R3.anodBlack));
      body.add(clevis);
      extraHit('dial', (ctx) => {
        const f = dialFace(ctx.world);
        return [f.x - 2.4, f.x + 2.4, f.y - 0.5, f.y + 0.3, f.z - 2.4, f.z + 2.4];
      });
      let last = '';
      ringR = 9;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        const f = dialFace(w);
        dial.position.copy(S3(f.x, f.y - 0.01, f.z));
        const key = `${w.damper.dial}|${w.damper.inverted}`;
        if (key !== last) {
          last = key;
          drawDial(dialTex.g, w.damper.dial, w.params.dialMax, w.damper.inverted);
          dialTex.redraw();
        }
        const r = at('damper01', 'rod');
        if (r) {
          clevis.visible = w.damper.attached && w.glider.onRail && !w.glider.crashed;
          clevis.position.copy(S3(r[0] + 0.6, (r[2] + r[3]) / 2, (r[4] + r[5]) / 2));
          clevis.material = w.damper.inverted ? red : R3.anodBlack;
        }
      };
      break;
    }
    case 'motor': {
      fitB('box', own(new THREE.MeshStandardMaterial({ color: 0x35506b, roughness: 0.55, metalness: 0.2 })));
      fitB('guide', R3.brushedSteel);
      fitB('pendant', own(new THREE.MeshStandardMaterial({ color: 0x2b2f35, roughness: 0.6 })));
      const Pd = G.pendant;
      const yc = (Pd.y0 + Pd.y1) / 2;
      // Botonera: encendido (rojo/verde), embrague (palanca), frecuencia y amplitud (perillas con índice).
      const btnGeo = own(new THREE.CylinderGeometry(1.1, 1.1, 0.8, 18));
      const power = shadowed(new THREE.Mesh(btnGeo, red));
      power.position.copy(S3(PENDANT_BTNS[0][1], yc, Pd.h + 0.4));
      const lever = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.5, 2.2, 0.5), mats.chrome));
      lever.position.copy(S3(PENDANT_BTNS[1][1], yc, Pd.h + 1));
      const knobGeo = own(new THREE.CylinderGeometry(1.2, 1.3, 1.2, 20));
      const knobF = shadowed(new THREE.Mesh(knobGeo, R3.plasticBlack));
      const knobA = shadowed(new THREE.Mesh(knobGeo, R3.plasticBlack));
      knobF.position.copy(S3(PENDANT_BTNS[2][1], yc, Pd.h + 0.6));
      knobA.position.copy(S3(PENDANT_BTNS[3][1], yc, Pd.h + 0.6));
      const tick = new THREE.BoxGeometry(0.25, 0.1, 1.1);
      const markF = new THREE.Mesh(tick, own(new THREE.MeshBasicMaterial({ color: 0xffffff })));
      const markA = new THREE.Mesh(tick, markF.material);
      markF.position.set(0, 0.62, -0.55);
      markA.position.set(0, 0.62, -0.55);
      knobF.add(markF);
      knobA.add(markA);
      body.add(power, lever, knobF, knobA);
      for (const [part, x] of PENDANT_BTNS) extraHit(part, () => [x - 1.5, x + 1.5, yc - 2, yc + 2, Pd.h - 0.2, Pd.h + 2.4]);
      // Pantalla del motor en el frente de la botonera: frecuencia, amplitud y estado.
      const lcd = canvasTex(256, 96, () => undefined);
      own(lcd.tex);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(10, 3.75), own(new THREE.MeshBasicMaterial({ map: lcd.tex })));
      screen.position.copy(S3(Pd.x0 + 6.5, Pd.y0 - 0.02, Pd.h / 2));
      dressScreen(screen, q);
      body.add(screen);
      let last = '';
      ringR = 18;
      update = (ctx) => {
        const d = ctx.world.driver;
        power.material = d.on ? green : red;
        lever.rotation.x = d.clutch ? -0.5 : 0.5;
        knobF.rotation.y = -(d.freqHz / Math.max(1, ctx.world.params.freqMax)) * Math.PI * 1.5;
        knobA.rotation.y = -(d.ampCm / Math.max(0.1, ctx.world.params.ampMaxCm)) * Math.PI * 1.5;
        const key = `${d.freqHz}|${d.ampCm}|${d.on}|${d.clutch}|${d.coupled}`;
        if (key === last) return;
        last = key;
        const g = lcd.g;
        g.fillStyle = '#0d1a12';
        g.fillRect(0, 0, 256, 96);
        g.font = 'bold 34px Consolas, ui-monospace, monospace';
        g.fillStyle = d.on ? '#6ef08a' : '#4d7a5a';
        g.textBaseline = 'top';
        g.fillText(`${d.freqHz.toFixed(2)} Hz`, 10, 6);
        g.font = '22px Consolas, ui-monospace, monospace';
        g.fillStyle = '#9fb5a6';
        g.fillText(`${d.ampCm.toFixed(1)} cm ${d.clutch ? 'EMB' : '---'} ${d.coupled ? 'ACO' : '---'}`, 10, 54);
        lcd.redraw();
      };
      break;
    }
    case 'eccentric': {
      // Disco de la excéntrica (gira con la fase del motor), muñón, biela y anclaje deslizante.
      const disk = fitC('disk', own(new THREE.MeshStandardMaterial({ color: 0x8a96a3, metalness: 0.8, roughness: 0.3 })), 'cylY');
      fitB('anchor', R3.anodBlack);
      const pin = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 12), brass));
      pin.rotation.x = Math.PI / 2;
      const rod = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.35, 0.35, 1, 8)), R3.brushedSteel));
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(G.ecc.r * 1.8, 0.35, 0.08), own(new THREE.MeshBasicMaterial({ color: 0x1f262d })));
      body.add(pin, rod, spoke);
      ringR = 8;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        const d = w.driver;
        const E = G.ecc;
        const a = Math.max(0.6, Math.min(E.r - 0.8, d.ampCm));
        const px = E.cx + a * Math.cos(d.phase);
        const pz = E.cz + a * Math.sin(d.phase);
        pin.position.copy(S3(px, E.y0 - 0.5, pz));
        spoke.position.copy(S3(E.cx, E.y0 - 0.05, E.cz));
        spoke.rotation.z = d.phase;
        const an = at('ecc01', 'anchor');
        rod.visible = d.coupled && !!an;
        if (an) stretch(rod, S3(px, E.y0 - 0.9, pz), S3(an[0] + 0.5, E.y0 - 0.9, (an[4] + an[5]) / 2));
        void disk;
        void anchorXdCm;
      };
      break;
    }
    case 'force': {
      fitB('cell', R3.brushedSteel);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.25, 8, 6), own(new THREE.MeshBasicMaterial({ color: 0x333333 })));
      const ledOn = own(new THREE.MeshBasicMaterial({ color: 0x38e070 }));
      const ledOff = led.material as THREE.MeshBasicMaterial;
      body.add(led);
      ringR = 3;
      update = (ctx, _ob, at) => {
        const b = at('force01', 'cell');
        if (!b) return;
        led.position.copy(S3((b[0] + b[1]) / 2, b[2] - 0.1, b[5] - 0.4));
        led.material = ctx.world.force.connected ? ledOn : ledOff;
      };
      break;
    }
    case 'stops': {
      const rubber = mats.rubberRed;
      fitB('left', rubber);
      fitB('right', rubber);
      ringR = 6;
      break;
    }
    case 'cover': {
      const glass = own(new THREE.MeshPhysicalMaterial({ color: 0xdcecf6, roughness: 0.08, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
      fitB('top', glass);
      fitB('front', glass);
      ringR = 20;
      break;
    }
    case 'camera': {
      // Trípode (tres patas y columna dentro de la caja del pie) y cabezal con lente hacia la guía.
      const K = G.camera;
      const legs = [0, 1, 2].map(() => shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.3, 0.3, 1, 6)), R3.plasticBlack)));
      const column = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.6, 0.6, 1, 10)), R3.anodBlack));
      stretch(column, S3(K.x, K.y, 10), S3(K.x, K.y, K.h));
      legs.forEach((l, i) => {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
        stretch(l, S3(K.x + Math.cos(a) * (K.w / 2 - 0.5), K.y + Math.sin(a) * (K.d / 2 - 0.5), 0), S3(K.x, K.y, 10));
      });
      body.add(column, ...legs);
      const head = new THREE.Group();
      const shell = shadowed(new THREE.Mesh(new THREE.BoxGeometry(7, K.head, 7), R3.plasticBlack));
      const lens = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.8, 1.2, 20), R3.anodBlack));
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0, 3.5 + 0.6);
      const glassL = new THREE.Mesh(new THREE.CircleGeometry(1.3, 20), own(new THREE.MeshStandardMaterial({ color: 0x223355, metalness: 0.9, roughness: 0.1 })));
      glassL.position.set(0, 0, 4.25);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), own(new THREE.MeshBasicMaterial({ color: 0x333333 })));
      led.position.set(2.6, 2.2, 3.55);
      head.add(shell, lens, glassL, led);
      // La lente mira hacia −y de la sala (hacia la guía): +z de la escena.
      body.add(head);
      const ledOn = own(new THREE.MeshBasicMaterial({ color: 0x38e070 }));
      const ledOff = led.material as THREE.MeshBasicMaterial;
      const strands = Array.from({ length: 3 }, () => shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.22, 0.22, 1, 6)), cable)));
      body.add(...strands);
      ringR = 7;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        const h = at('camera01', 'head');
        if (!h) return;
        head.position.set((h[0] + h[1]) / 2, (h[4] + h[5]) / 2, -(h[2] + h[3]) / 2);
        head.rotation.y = (w.camera.tiltDeg * Math.PI) / 180;
        led.material = w.camera.connected ? ledOn : ledOff;
        const end = w.camera.connected ? S3(G.logger.x - G.logger.w / 2 - 0.6, G.logger.y + 3, LOGGER_PLUGS[0][1]) : S3(232, 58, 0.3);
        const pts = [S3(K.x + 2, K.y + 3.5, K.h + 2), S3(K.x + 2, K.y + 3.4, 0.25), S3(300, 56, 0.25), end];
        for (let i = 0; i < strands.length; i++) stretch(strands[i], pts[i], pts[i + 1]);
      };
      break;
    }
    case 'card': {
      const tex = canvasTex(256, 256, (g) => {
        g.fillStyle = '#ffffff';
        g.fillRect(0, 0, 256, 256);
        g.fillStyle = '#13212e';
        for (let i = 0; i < 8; i++) for (let j = 0; j < 8; j++) if ((i + j) % 2 === 0) g.fillRect(i * 32, j * 32, 32, 32);
        g.fillStyle = '#c0392b';
        g.fillRect(126, 0, 4, 256);
      });
      own(tex.tex);
      fitB('card', own(new THREE.MeshStandardMaterial({ map: tex.tex, roughness: 0.7 })));
      ringR = 11;
      break;
    }
    case 'logger': {
      const Lg = G.logger;
      const front = Lg.y - Lg.d / 2;
      const x0 = Lg.x - Lg.w / 2;
      fitB('body', own(new THREE.MeshStandardMaterial({ color: 0x2f4a66, roughness: 0.55 })));
      // Pantalla: posición y fuerza en vivo, traza del registro y estado del motor.
      const scr = canvasTex(512, 256, () => undefined);
      own(scr.tex);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(10.6, 5.3), own(new THREE.MeshBasicMaterial({ map: scr.tex })));
      screen.position.copy(S3(x0 + 6.2, front - 0.03, 3.6));
      dressScreen(screen, q);
      body.add(screen);
      const btnGeo = own(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 16));
      const keyMat = own(new THREE.MeshStandardMaterial({ color: 0xe6e9ec, roughness: 0.5 }));
      for (const [part, x, z] of LOGGER_BTNS) {
        const b = shadowed(new THREE.Mesh(btnGeo, part === 'rec' ? red : keyMat));
        b.rotation.x = Math.PI / 2;
        b.position.copy(S3(x, front - 0.25, z));
        body.add(b);
        extraHit(part, () => [x - 0.9, x + 0.9, front - 0.7, front + 0.2, z - 0.9, z + 0.9]);
      }
      const lab = canvasTex(128, 192, (g) => {
        g.fillStyle = '#2f4a66';
        g.fillRect(0, 0, 128, 192);
        g.fillStyle = '#e8eef4';
        g.font = 'bold 15px sans-serif';
        g.textAlign = 'center';
        const rows = [['REC', 'CERO x'], ['CERO F', 'CAL'], ['RANGO', 'Hz']];
        rows.forEach((r, i) => r.forEach((t, j) => g.fillText(t, 32 + j * 64, 22 + i * 64)));
      });
      own(lab.tex);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 6.6), own(new THREE.MeshBasicMaterial({ map: lab.tex })));
      plate.position.copy(S3(336, front - 0.02, 3.5));
      body.add(plate);
      // Tomas laterales: cámara, fuerza y acelerómetro.
      const jackGeo = own(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 12));
      for (const [part, z] of LOGGER_PLUGS) {
        const j = shadowed(new THREE.Mesh(jackGeo, brass));
        j.rotation.z = Math.PI / 2;
        j.position.copy(S3(x0 - 0.3, Lg.y + 3, z));
        body.add(j);
        extraHit(part, () => [x0 - 0.8, x0 + 0.1, Lg.y + 2.2, Lg.y + 3.8, z - 0.8, z + 0.8]);
      }
      extraHit('screen', () => [x0 + 0.9, x0 + 11.5, front - 0.4, front + 0.1, 0.9, 6.3]);
      let acc = 1;
      ringR = 11;
      update = (ctx) => {
        acc += ctx.dt;
        if (acc < 0.1) return;
        acc = 0;
        drawLogger(scr.g, ctx.world);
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

  group.traverse((c) => {
    const m = c as THREE.Mesh;
    if (m.isMesh && m.geometry && m.geometry !== unitBox) disposables.push(m.geometry);
  });

  realizeMaterials(disposables, q);

  return {
    group,
    update: (ctx, ob) => {
      const all = solidsOf(ctx);
      const at = (obj: string, part: string) => all.find((s) => s.obj === obj && s.part === part)?.b ?? null;
      // La tarjeta en la mano sigue la pose (el dominio la guarda en su lugar lógico).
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

/** Dial del émbolo: arco de 270° de 0 a `max` kg/s con marcas cada 0,1 y números cada 1; aguja en el valor elegido. */
function drawDial(g: CanvasRenderingContext2D, value: number, max: number, inverted: boolean) {
  const S = 256;
  const c = S / 2;
  g.clearRect(0, 0, S, S);
  g.fillStyle = '#f4f1e6';
  g.beginPath();
  g.arc(c, c, c - 2, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 24px sans-serif';
  const ang = (v: number) => Math.PI * 0.75 + (v / max) * Math.PI * 1.5;
  for (let i = 0; i <= max * 10; i++) {
    const v = i / 10;
    const a = ang(v);
    const major = i % 10 === 0;
    const mid = i % 5 === 0;
    const r1 = c - 8;
    const len = major ? 26 : mid ? 18 : 10;
    g.lineWidth = major ? 3 : 1.4;
    g.beginPath();
    g.moveTo(c + Math.cos(a) * r1, c + Math.sin(a) * r1);
    g.lineTo(c + Math.cos(a) * (r1 - len), c + Math.sin(a) * (r1 - len));
    g.stroke();
    if (major) g.fillText(String(v), c + Math.cos(a) * (r1 - 46), c + Math.sin(a) * (r1 - 46));
  }
  g.font = '18px sans-serif';
  g.fillText('kg/s', c, c + 62);
  if (inverted) {
    g.fillStyle = '#c0392b';
    g.fillText('⟲', c, c - 50);
  }
  const a = ang(Math.max(0, Math.min(max, value)));
  g.strokeStyle = '#c0392b';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(c, c);
  g.lineTo(c + Math.cos(a) * (c - 22), c + Math.sin(a) * (c - 22));
  g.stroke();
  g.fillStyle = '#13212e';
  g.beginPath();
  g.arc(c, c, 9, 0, Math.PI * 2);
  g.fill();
}

/** Pantalla del registrador: posición y fuerza en vivo (sin ruido: la vista no consume el generador), traza del
 *  registro en curso o del último y estado del motor. */
function drawLogger(g: CanvasRenderingContext2D, w: FrameCtxF['world']) {
  const W = 512;
  const H = 256;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.font = 'bold 24px Consolas, ui-monospace, monospace';
  g.textBaseline = 'top';
  const c = w.camera;
  const disp = cameraDisplayF14(w, false);
  g.fillStyle = '#6ef08a';
  g.fillText(c.connected && Number.isFinite(disp.d) ? `x ${(disp.d * 100).toFixed(2)} cm` : 'x  —.—— cm', 10, 8);
  const fd = forceDisplayF14(w, false);
  g.fillStyle = '#6ec8f0';
  g.fillText(w.force.connected && Number.isFinite(fd.f) ? `F ${fd.f.toFixed(3)} N` : 'F —.——— N', 250, 8);
  g.font = '16px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  g.fillText(`±${(rangeMF14(w) * 100).toFixed(0)} cm · ${c.rateHz} Hz${c.zeroed ? ' · 0' : ''}${c.calibrated ? ' · cal' : ''}`, 10, 38);
  const rec = recordingF14(w);
  if (rec) {
    g.fillStyle = '#ff4a3a';
    g.beginPath();
    g.arc(492, 46, 9, 0, Math.PI * 2);
    g.fill();
  }
  // Traza: últimos 6 s del registro en curso (o del último guardado).
  const run = rec ?? (w.runOrder.length ? w.runs[w.runOrder[w.runOrder.length - 1]] : null);
  const x0 = 10;
  const y0 = 62;
  const pw = W - 20;
  const ph = 150;
  g.strokeStyle = '#24402e';
  g.lineWidth = 1;
  g.strokeRect(x0, y0, pw, ph);
  if (run && run.samples.length > 1) {
    const tEnd = run.samples[run.samples.length - 1].t;
    const from = Math.max(0, tEnd - 6);
    const vis = run.samples.filter((p) => p.t >= from && Number.isFinite(p.x));
    if (vis.length > 1) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const p of vis) {
        lo = Math.min(lo, p.x);
        hi = Math.max(hi, p.x);
      }
      const pad = Math.max(0.002, (hi - lo) * 0.15);
      lo -= pad;
      hi += pad;
      g.strokeStyle = '#6ef08a';
      g.lineWidth = 2;
      g.beginPath();
      vis.forEach((p, i) => {
        const x = x0 + ((p.t - from) / 6) * pw;
        const y = y0 + ph - ((p.x - lo) / (hi - lo)) * ph;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.stroke();
      g.fillStyle = '#9fb5a6';
      g.font = '15px Consolas, ui-monospace, monospace';
      g.fillText(`#${run.id}  ${(hi * 100).toFixed(2)} cm`, x0 + 6, y0 + 4);
      g.fillText(`${(lo * 100).toFixed(2)} cm`, x0 + 6, y0 + ph - 20);
    }
  }
  const d = w.driver;
  g.font = 'bold 20px Consolas, ui-monospace, monospace';
  g.fillStyle = drivingF14(w) ? '#f0d36e' : '#59665e';
  g.fillText(`motor ${d.on ? `${d.freqHz.toFixed(2)} Hz` : 'apagado'} · b ${w.damper.attached ? w.damper.dial.toFixed(1) : '—'} kg/s`, 10, H - 36);
}

export { homeOf };
