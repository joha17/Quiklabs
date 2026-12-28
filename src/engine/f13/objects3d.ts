/**
 * Vistas 3D procedurales de F13: soporte de 120 cm con su varilla, nuez, brazo y gancho con pestillo; resorte helicoidal
 * (se estira con la elongación real del dominio); portamasas con discos ranurados de 50 g y aleta de amortiguación;
 * soporte de masas; gato elevador de tijera con el detector de movimiento (cara dorada hacia la masa), protección en
 * anillo y placa de referencia en su varilla; registrador con pantalla (traza del registro, distancia en vivo y periodo
 * de la fotopuerta) y botones; balanza de 0,01 g; soporte del péndulo con pivote, transportador graduado, regla
 * vertical (cero en el pivote), balín de acero en su hilo y fotopuerta en U.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF13`), así lo que se ve es lo
 * que choca y la prueba de contactos vale también para el dibujo. Las vistas SOLO leen el estado; cada pieza funcional
 * tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F13Object } from '../../simulation/f13-world/types';
import { GEOF13, solidsF13, type Box, type Solid } from '../../simulation/f13-world/geometry';
import { rangeMF13, recordingF13, sensorDisplayF13 } from '../../simulation/f13-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { dressScreen, kitFit, realizeMaterials } from '../renderers/fitKit';
import { lcdTexture } from '../renderers/textures';
import type { FrameCtxF } from './F13Lab3D';
import { homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F13Object): void;
  dispose(): void;
}

const G = GEOF13;
const FAR = -5000;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF13(ctx.world);
    solidCache.set(ctx, s);
  }
  return s;
}

/** Dueño de cada caja para los colisionadores: los discos son del portamasas, del soporte o del plato. */
function ownerOf(s: Solid): { obj: string; part: string } {
  if (s.obj !== 'disk') return { obj: s.obj, part: s.part };
  if (s.part[0] === 'd') return { obj: 'hanger01', part: 'disks' };
  if (s.part[0] === 'r') return { obj: 'rack01', part: 'disks' };
  return { obj: 'balance01', part: 'pan' };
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
  m.scale.set(Math.max(1e-3, (b[1] - b[0]) / 2), Math.max(1e-3, b[5] - b[4]), Math.max(1e-3, (b[3] - b[2]) / 2));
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

/** Pieza estirada entre dos puntos de la escena (hilo, cable). Geometría: cilindro de alto unidad. */
function stretch(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3) {
  const d = b.clone().sub(a);
  const len = Math.max(0.01, d.length());
  m.scale.set(1, len, 1);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.position.copy(a).add(b).multiplyScalar(0.5);
}

const S3 = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

/** Hélice del resorte de alto unidad (se escala con la longitud real). */
function helixGeometry(turns: number, r: number, wire: number, seg: number): THREE.BufferGeometry {
  const n = Math.round(turns * seg);
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const a = t * turns * Math.PI * 2;
    pts.push(new THREE.Vector3(r * Math.cos(a), t - 0.5, r * Math.sin(a)));
  }
  return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), n, wire, 6, false);
}

export function createObjVisualF(o: F13Object, _w0: FrameCtxF['world'], q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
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
  const gold = own(new THREE.MeshStandardMaterial({ color: 0xd8b64a, metalness: 0.9, roughness: 0.35 }));
  const springSteel = own(new THREE.MeshStandardMaterial({ color: 0xa9b2ba, metalness: 0.85, roughness: 0.28 }));
  const diskMat = own(new THREE.MeshStandardMaterial({ color: 0x8c96a0, metalness: 0.7, roughness: 0.35 }));
  const vaneMat = own(new THREE.MeshPhysicalMaterial({ color: 0xd8eef8, roughness: 0.15, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  const stringMat = own(new THREE.MeshStandardMaterial({ color: 0xf2efe6, roughness: 0.9 }));
  const cable = own(new THREE.MeshStandardMaterial({ color: 0x24282d, roughness: 0.7 }));
  const beamMat = own(new THREE.MeshBasicMaterial({ color: 0xff3030, transparent: true, opacity: 0.55 }));
  const body = new THREE.Group();
  group.add(body);

  // Piezas que siguen una caja del dominio: [malla, parte, forma].
  const fitted: Array<{ mesh: THREE.Object3D; obj: string; part: string; shape: 'box' | 'cyl' }> = [];
  const fit = (mesh: THREE.Object3D, part: string, shape: 'box' | 'cyl' = 'box', obj = id) => {
    fitted.push({ mesh, obj, part, shape });
    body.add(shadowed(mesh));
    return mesh;
  };
  const fitB = (part: string, mat: THREE.Material, obj = id) => fit(new THREE.Mesh(unitBox, mat), part, 'box', obj);
  const fitC = (part: string, mat: THREE.Material, obj = id) => fit(new THREE.Mesh(cylGeo, mat), part, 'cyl', obj);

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

  let update: (ctx: FrameCtxF, ob: F13Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;

  switch (o.kind) {
    case 'stand': {
      fitB('base', R3.anodBlack);
      fitC('rod', R3.brushedSteel);
      fitB('boss', R3.anodBlack);
      fitB('arm', R3.brushedSteel);
      fitC('hook', brass);
      // Pestillo del gancho: lengüeta que cierra la boca (abierta, gira 70°).
      const latch = shadowed(new THREE.Mesh(new THREE.BoxGeometry(0.25, 1.4, 0.25), brass));
      const hookEye = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.12, 8, 18), brass));
      body.add(latch, hookEye);
      // Traba de la base (verde: asegurada; roja: suelta).
      const lock = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.2, 16), red));
      lock.position.copy(S3(161, 36, G.stand.h + 0.6));
      const handle = shadowed(new THREE.Mesh(new THREE.BoxGeometry(3, 0.5, 0.5), R3.plasticBlack));
      handle.position.copy(S3(161, 36, G.stand.h + 1.45));
      body.add(lock, handle);
      extraHit('base', () => [159.5, 162.5, 34.5, 37.5, G.stand.h, G.stand.h + 2]);
      ringR = 14;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        const hk = at('stand01', 'hook');
        if (hk) {
          hookEye.position.set(G.axisX, hk[4] - 0.2, -G.axisY);
          latch.position.set(G.axisX + 0.45, hk[4] + 0.2, -G.axisY);
          latch.rotation.z = w.spring.latched ? 0.15 : 1.2;
        }
        lock.material = w.secured.spring ? green : red;
        handle.rotation.y = w.secured.spring ? Math.PI / 2 : 0;
      };
      break;
    }
    case 'spring': {
      const coil = shadowed(new THREE.Mesh(own(helixGeometry(14, G.coilR, G.wireR, q === 'LOW' ? 10 : 18)), springSteel));
      const loopGeo = own(new THREE.TorusGeometry(0.55, G.wireR, 6, 16));
      const top = shadowed(new THREE.Mesh(loopGeo, springSteel));
      const bot = shadowed(new THREE.Mesh(loopGeo, springSteel));
      const lying = shadowed(new THREE.Mesh(own(helixGeometry(14, G.coilR, G.wireR, 10)), springSteel));
      body.add(coil, top, bot, lying);
      ringR = 3;
      update = (ctx, _ob, at) => {
        const onHook = ctx.world.spring.onHook;
        coil.visible = top.visible = bot.visible = onHook;
        lying.visible = !onHook;
        if (onHook) {
          const c = at('spring01', 'coil');
          const t = at('spring01', 'top');
          const b = at('spring01', 'bottom');
          if (c) {
            coil.position.set(G.axisX, (c[4] + c[5]) / 2, -G.axisY);
            coil.scale.set(1, Math.max(0.5, c[5] - c[4]), 1);
          }
          if (t) top.position.set(G.axisX, (t[4] + t[5]) / 2 + 0.1, -G.axisY);
          if (b) bot.position.set(G.axisX, (b[4] + b[5]) / 2 - 0.1, -G.axisY);
        } else {
          const l = at('spring01', 'lying');
          if (l) {
            lying.rotation.set(0, 0, Math.PI / 2);
            lying.scale.set(1, l[1] - l[0], 1);
            lying.position.set((l[0] + l[1]) / 2, (l[4] + l[5]) / 2, -(l[2] + l[3]) / 2);
          }
        }
      };
      break;
    }
    case 'hanger': {
      fitC('base', R3.brushedSteel);
      fitC('rod', R3.brushedSteel);
      const loop = shadowed(new THREE.Mesh(new THREE.TorusGeometry(0.6, 0.12, 8, 16), R3.brushedSteel));
      body.add(loop);
      ringR = 4;
      update = (_ctx, _ob, at) => {
        const l = at('hanger01', 'loop');
        if (l) loop.position.set((l[0] + l[1]) / 2, (l[4] + l[5]) / 2 + 0.1, -(l[2] + l[3]) / 2);
      };
      break;
    }
    case 'rack': {
      fitB('base', mats.wood);
      fitC('peg', R3.brushedSteel);
      fitC('post', R3.brushedSteel);
      fitB('hook', R3.brushedSteel);
      fitB('slot', R3.plasticBlack);
      // Todos los discos se dibujan aquí, donde estén (portamasas, soporte o plato), con su ranura.
      const diskGeo = own(new THREE.CylinderGeometry(1, 1, 1, seg));
      const slotGeo = own(new THREE.BoxGeometry(1, 1.02, 0.18));
      const disks = Array.from({ length: 4 }, () => {
        const g = new THREE.Group();
        const d = shadowed(new THREE.Mesh(diskGeo, diskMat));
        const s = new THREE.Mesh(slotGeo, R3.anodBlack);
        s.position.x = 0.5;
        g.add(d, s);
        body.add(g);
        return { g, d, s };
      });
      ringR = 11;
      update = (ctx) => {
        const ds = solidsOf(ctx).filter((s) => s.obj === 'disk');
        disks.forEach((k, i) => {
          const s = ds[i];
          k.g.visible = !!s;
          if (!s) return;
          const b = s.b;
          k.g.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
          k.d.scale.set((b[1] - b[0]) / 2, (b[5] - b[4]) * 0.96, (b[3] - b[2]) / 2);
          k.s.scale.set((b[1] - b[0]) / 2, (b[5] - b[4]), 1);
        });
      };
      break;
    }
    case 'vane': {
      const disc = shadowed(new THREE.Mesh(cylGeo, vaneMat));
      body.add(disc);
      ringR = 7;
      update = (ctx, _ob, at) => {
        const b = at('vane01', 'vane');
        if (!b) return;
        const onSpring = ctx.world.spring.vane;
        disc.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
        if (onSpring) {
          disc.rotation.set(0, 0, 0);
          disc.scale.set((b[1] - b[0]) / 2, b[5] - b[4], (b[3] - b[2]) / 2);
        } else {
          // De canto en la ranura del soporte (plano x–z).
          disc.rotation.set(Math.PI / 2, 0, 0);
          disc.scale.set((b[1] - b[0]) / 2, b[3] - b[2], (b[5] - b[4]) / 2);
        }
      };
      break;
    }
    case 'jack': {
      // Gato de tijera: placas de base y plataforma, cuatro brazos cruzados y el tornillo con su manivela.
      const basePl = shadowed(new THREE.Mesh(unitBox, R3.anodBlack));
      const topPl = shadowed(new THREE.Mesh(unitBox, R3.anodBlack));
      const armGeo = own(new THREE.BoxGeometry(0.5, 1, 0.5));
      const arms = Array.from({ length: 4 }, () => shadowed(new THREE.Mesh(armGeo, mats.plasticYellow)));
      const screw = shadowed(new THREE.Mesh(cylGeo, R3.brushedSteel));
      const crank = shadowed(new THREE.Mesh(unitBox, R3.plasticBlack));
      body.add(basePl, topPl, screw, crank, ...arms);
      ringR = 7;
      update = (_ctx, _ob, at) => {
        const b = at('jack01', 'body');
        if (!b) return;
        const W = G.jack.w;
        const z0 = b[4];
        const z1 = b[5];
        fitBox(basePl, [b[0], b[1], b[2], b[3], z0, z0 + 0.8]);
        fitBox(topPl, [b[0], b[1], b[2], b[3], z1 - 0.8, z1]);
        const za = z0 + 0.8;
        const zb = z1 - 0.8;
        let i = 0;
        for (const yy of [G.axisY - W / 2 + 0.6, G.axisY + W / 2 - 0.6]) {
          stretch(arms[i++], S3(G.axisX - W / 2 + 1, yy, za), S3(G.axisX + W / 2 - 1, yy, zb));
          stretch(arms[i++], S3(G.axisX + W / 2 - 1, yy, za), S3(G.axisX - W / 2 + 1, yy, zb));
        }
        const zm = (za + zb) / 2;
        screw.position.set(G.axisX, zm, -G.axisY);
        screw.rotation.set(0, 0, Math.PI / 2);
        screw.scale.set(0.3, W - 0.4, 0.3);
        fitBox(crank, [G.axisX + W / 2 - 0.6, G.axisX + W / 2, G.axisY - 1.6, G.axisY + 1.6, zm - 0.3, zm + 0.3]);
      };
      break;
    }
    case 'sensor': {
      // Detector ultrasónico: cuerpo negro, cara dorada en malla y su cable al registrador.
      const pivot = new THREE.Group();
      const can = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(G.sensor.r, G.sensor.r, G.sensor.h, seg), R3.plasticBlack));
      can.position.y = G.sensor.h / 2;
      const face = new THREE.Mesh(new THREE.CircleGeometry(G.sensor.r * 0.82, seg), gold);
      face.rotation.x = -Math.PI / 2;
      face.position.y = G.sensor.h + 0.02;
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), own(new THREE.MeshBasicMaterial({ color: 0x333333 })));
      led.position.set(0, G.sensor.h * 0.7, G.sensor.r);
      pivot.add(can, face, led);
      body.add(pivot);
      const ledOn = own(new THREE.MeshBasicMaterial({ color: 0x38e070 }));
      const ledOff = led.material as THREE.MeshBasicMaterial;
      const strands = Array.from({ length: 5 }, () => shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.22, 0.22, 1, 6)), cable)));
      body.add(...strands);
      ringR = 4;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        const b = at('sensor01', 'body');
        if (!b) return;
        pivot.position.set(G.axisX, b[4], -G.axisY);
        pivot.rotation.x = (w.sensor.tiltDeg * Math.PI) / 180;
        led.material = w.sensor.connected ? ledOn : ledOff;
        // Cable: sale por detrás del sensor, baja por la plataforma y la base y va por la mesada hasta el registrador.
        const end = w.sensor.connected ? S3(G.logger.x - G.logger.w / 2 - 0.6, 48, 4.5) : S3(190, 47, 0.3);
        const pts = [S3(G.axisX, G.axisY + G.sensor.r + 0.1, b[4] + 1.5), S3(G.axisX + 1, G.axisY + 6, G.stand.h + 0.25), S3(164, 38, G.stand.h + 0.25), S3(166, 46, 0.25), S3(188, 47, 0.25), end];
        for (let i = 0; i < strands.length; i++) stretch(strands[i], pts[i], pts[i + 1]);
      };
      break;
    }
    case 'guard': {
      // Anillo de protección (corona metálica) en tres postes; cruzado en el haz lleva la rejilla dentro de la boca.
      const shape = new THREE.Shape();
      shape.absarc(0, 0, G.guard.rOut, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, G.guard.rIn, 0, Math.PI * 2, true);
      shape.holes.push(hole);
      const ring = shadowed(new THREE.Mesh(own(new THREE.ExtrudeGeometry(shape, { depth: G.guard.ring, bevelEnabled: false, curveSegments: seg })), R3.brushedSteel));
      ring.rotation.x = -Math.PI / 2;
      const grid = new THREE.Mesh(own(new THREE.CircleGeometry(G.guard.rIn, seg)), own(new THREE.MeshStandardMaterial({ color: 0x55606a, metalness: 0.6, roughness: 0.5, transparent: true, opacity: 0.8, side: THREE.DoubleSide })));
      grid.rotation.x = -Math.PI / 2;
      body.add(ring, grid);
      const posts = [90, 210, 330].map((a) => fitC(`post${a}`, R3.brushedSteel));
      ringR = 5;
      update = (ctx, ob, at) => {
        const w = ctx.world;
        const r = at('guard01', 'ring');
        if (!r) return;
        // En la mano, la protección sigue la pose (el dominio la guarda sobre la mesada).
        const off = ob.support === 'hand' ? { x: ob.pose.x - G.guard.offX, y: ob.pose.y - G.guard.offY, z: ob.pose.z } : { x: 0, y: 0, z: 0 };
        body.position.set(off.x, off.z, -off.y);
        ring.position.set((r[0] + r[1]) / 2, r[4], -(r[2] + r[3]) / 2);
        grid.visible = w.sensor.guard === 'beam';
        grid.position.set((r[0] + r[1]) / 2, r[4] + G.guard.ring / 2, -(r[2] + r[3]) / 2);
        void posts;
      };
      break;
    }
    case 'reference': {
      fitC('foot', R3.anodBlack);
      fitC('rod', R3.brushedSteel);
      fitB('slider', R3.anodBlack);
      fitB('arm', R3.brushedSteel);
      fitC('plate', R3.paintLight);
      ringR = 4;
      break;
    }
    case 'logger': {
      const Lg = G.logger;
      fitB('body', own(new THREE.MeshStandardMaterial({ color: 0x2f4a66, roughness: 0.55 })));
      // Pantalla en el frente: traza del registro, distancia en vivo y periodo de la fotopuerta.
      const scr = canvasTex(512, 256, () => undefined);
      own(scr.tex);
      const screen = new THREE.Mesh(new THREE.PlaneGeometry(11, 5.5), own(new THREE.MeshBasicMaterial({ map: scr.tex })));
      screen.position.copy(S3(Lg.x - Lg.w / 2 + 6.2, Lg.y - Lg.d / 2 - 0.03, 3.7));
      dressScreen(screen, q);
      body.add(screen);
      const btnGeo = own(new THREE.CylinderGeometry(0.75, 0.75, 0.5, 16));
      const keyMat = own(new THREE.MeshStandardMaterial({ color: 0xe6e9ec, roughness: 0.5 }));
      const BTN: Array<[string, number, number, THREE.Material]> = [
        ['rec', 210.2, 5.6, red], ['zero', 212.6, 5.6, keyMat], ['cal', 210.2, 3.6, keyMat], ['range', 212.6, 3.6, keyMat], ['rate', 210.2, 1.6, keyMat],
      ];
      for (const [part, x, z, mat] of BTN) {
        const b = shadowed(new THREE.Mesh(btnGeo, mat));
        b.rotation.x = Math.PI / 2;
        b.position.copy(S3(x, Lg.y - Lg.d / 2 - 0.25, z));
        body.add(b);
        extraHit(part, () => [x - 0.9, x + 0.9, Lg.y - Lg.d / 2 - 0.7, Lg.y - Lg.d / 2 + 0.2, z - 0.9, z + 0.9]);
      }
      // Etiquetas de los botones (impresas en el frente).
      const lab = canvasTex(128, 192, (g) => {
        g.fillStyle = '#2f4a66';
        g.fillRect(0, 0, 128, 192);
        g.fillStyle = '#e8eef4';
        g.font = 'bold 15px sans-serif';
        g.textAlign = 'center';
        const rows = [['REC', 'CERO'], ['CAL', 'RANGO'], ['Hz', '']];
        rows.forEach((r, i) => r.forEach((t, j) => g.fillText(t, 30 + j * 64, 22 + i * 64)));
      });
      own(lab.tex);
      const plate = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 6.6), own(new THREE.MeshBasicMaterial({ map: lab.tex })));
      plate.position.copy(S3(211.4, Lg.y - Lg.d / 2 - 0.02, 3.5));
      body.add(plate);
      // Tomas laterales: detector (arriba) y fotopuerta (abajo).
      const jackGeo = own(new THREE.CylinderGeometry(0.45, 0.45, 0.6, 12));
      for (const [part, z] of [['plugS', 4.5], ['plugG', 2.5]] as const) {
        const j = shadowed(new THREE.Mesh(jackGeo, brass));
        j.rotation.z = Math.PI / 2;
        j.position.copy(S3(Lg.x - Lg.w / 2 - 0.3, 48, z));
        body.add(j);
        extraHit(part, () => [Lg.x - Lg.w / 2 - 0.8, Lg.x - Lg.w / 2 + 0.1, 47.2, 48.8, z - 0.8, z + 0.8]);
      }
      extraHit('screen', () => [Lg.x - Lg.w / 2 + 0.7, Lg.x - Lg.w / 2 + 11.7, Lg.y - Lg.d / 2 - 0.4, Lg.y - Lg.d / 2 + 0.1, 0.9, 6.5]);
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
    case 'balance': {
      const B = G.balance;
      fitB('body', R3.paintLight);
      fitC('pan', R3.brushedSteel);
      const lcd = lcdTexture(256, 96);
      own(lcd.texture);
      const disp = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.6), own(new THREE.MeshBasicMaterial({ map: lcd.texture })));
      disp.position.copy(S3(B.x - 2, B.y - B.d / 2 - 0.03, B.h * 0.55));
      dressScreen(disp, q);
      const tare = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.8, 0.8, 0.5, 16), R3.plasticBlack));
      tare.rotation.x = Math.PI / 2;
      tare.position.copy(S3(B.x + 5, B.y - B.d / 2 - 0.25, B.h * 0.55));
      body.add(disp, tare);
      extraHit('tare', () => [B.x + 4, B.x + 6, B.y - B.d / 2 - 0.7, B.y - B.d / 2 + 0.1, B.h * 0.55 - 1, B.h * 0.55 + 1]);
      ringR = 10;
      update = (ctx) => {
        const w = ctx.world;
        const p = w.params;
        const b = w.balance;
        const kg = b.item === 'hanger' ? p.hangerKg : b.item === 'disks' ? p.diskKg.slice(0, 4).reduce((s, m) => s + m, 0) : 0;
        const gShown = Math.round((kg * 1000 + b.offsetG) / p.balance.resG) * p.balance.resG;
        lcd.set(`${gShown.toFixed(2)} g`, '#6ef08a', b.tared ? '' : 'sin tara');
      };
      break;
    }
    case 'pstand': {
      fitB('base', R3.anodBlack);
      fitC('rod', R3.brushedSteel);
      fitB('boss', R3.anodBlack);
      fitB('arm', R3.brushedSteel);
      const lock = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 1.2, 16), red));
      lock.position.copy(S3(290, 42, G.pstand.h + 0.6));
      const handle = shadowed(new THREE.Mesh(new THREE.BoxGeometry(3, 0.5, 0.5), R3.plasticBlack));
      handle.position.copy(S3(290, 42, G.pstand.h + 1.45));
      body.add(lock, handle);
      extraHit('base', () => [288.5, 291.5, 40.5, 43.5, G.pstand.h, G.pstand.h + 2]);
      ringR = 15;
      update = (ctx) => {
        const on = ctx.world.secured.pendulum;
        lock.material = on ? green : red;
        handle.rotation.y = on ? Math.PI / 2 : 0;
      };
      break;
    }
    case 'pivot': {
      fitB('block', R3.anodBlack);
      // Clavija de enrollar el hilo (largo del péndulo).
      const peg = shadowed(new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 2, 12), brass));
      peg.rotation.z = Math.PI / 2;
      peg.position.copy(S3(G.pivot.x + 2.2, G.pivot.y, 160.4));
      body.add(peg);
      ringR = 3;
      break;
    }
    case 'protractor': {
      // Semicírculo graduado detrás del hilo (cero hacia abajo, ±90°).
      const P = G.protractor;
      const tex = canvasTex(1024, 1024, (g) => drawProtractor(g, 1024));
      own(tex.tex);
      const plate = new THREE.Mesh(new THREE.CircleGeometry(P.r, 96, Math.PI, Math.PI), own(new THREE.MeshStandardMaterial({ map: tex.tex, transparent: true, roughness: 0.4, side: THREE.DoubleSide })));
      plate.position.copy(S3(G.pivot.x, P.y, G.pivot.z));
      body.add(plate);
      ringR = 12;
      break;
    }
    case 'scale': {
      const Sc = G.scale;
      const len = Sc.z1 - Sc.z0;
      fitB('stick', own(new THREE.MeshStandardMaterial({ color: 0xf4f1e6, roughness: 0.6 })));
      const tex = canvasTex(96, Math.round(len * 12), (g) => drawRuler(g, len, 12, G.pivot.z - Sc.z1));
      own(tex.tex);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(Sc.w, len), own(new THREE.MeshBasicMaterial({ map: tex.tex })));
      face.position.copy(S3(Sc.x, Sc.y - Sc.t / 2 - 0.02, (Sc.z0 + Sc.z1) / 2));
      body.add(face);
      // Marcas a la altura de la cara superior e inferior del balín: se leen haciendo clic en cada una.
      const yb = Sc.y - Sc.t / 2 - 0.8;
      const level = (ctx: FrameCtxF, sign: 1 | -1): Box => {
        const w = ctx.world;
        const zc = G.pivot.z - (w.pendulum.L * 100 + w.pendulum.driftCm);
        const z = zc + sign * w.params.bobRcm;
        return [Sc.x - Sc.w / 2 - 0.4, Sc.x + Sc.w / 2 + 0.4, yb, Sc.y, z - 0.9, z + 0.9];
      };
      extraHit('top', (ctx) => level(ctx, 1));
      extraHit('bottom', (ctx) => level(ctx, -1));
      ringR = 3;
      break;
    }
    case 'bob': {
      const ball = shadowed(new THREE.Mesh(new THREE.SphereGeometry(1, seg, Math.round(seg * 0.7)), mats.chrome));
      const thread = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(0.05, 0.05, 1, 5)), stringMat));
      body.add(ball, thread);
      ringR = 3;
      update = (_ctx, _ob, at) => {
        const b = at('bob01', 'ball');
        if (!b) return;
        const r = (b[1] - b[0]) / 2;
        const c = { x: (b[0] + b[1]) / 2, y: (b[2] + b[3]) / 2, z: (b[4] + b[5]) / 2 };
        ball.position.copy(S3(c.x, c.y, c.z));
        ball.scale.setScalar(r);
        const top = S3(G.pivot.x, G.pivot.y, G.pivot.z);
        const cv = S3(c.x, c.y, c.z);
        const dir = top.clone().sub(cv).normalize();
        stretch(thread, top, cv.clone().add(dir.multiplyScalar(r)));
      };
      break;
    }
    case 'gate': {
      const dark = own(new THREE.MeshStandardMaterial({ color: 0x1f2a36, roughness: 0.6 }));
      fitB('bar', dark);
      fitB('armF', dark);
      fitB('armB', dark);
      fitB('holder', R3.brushedSteel);
      fitB('clamp', R3.anodBlack);
      const led = new THREE.Mesh(new THREE.SphereGeometry(0.3, 8, 6), own(new THREE.MeshBasicMaterial({ color: 0x333333 })));
      const ledRed = own(new THREE.MeshBasicMaterial({ color: 0xff3a2a }));
      const ledGreen = own(new THREE.MeshBasicMaterial({ color: 0x38e070 }));
      const ledOff = led.material as THREE.MeshBasicMaterial;
      const beam = new THREE.Mesh(own(new THREE.CylinderGeometry(0.06, 0.06, 1, 5)), beamMat);
      body.add(led, beam);
      ringR = 4;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        const a = at('gate01', 'armF');
        if (!a) return;
        led.position.set(G.pivot.x, a[5] + 0.3, -(a[2] + a[3]) / 2);
        led.material = !w.gate.connected ? ledOff : w.gate.blocked ? ledRed : ledGreen;
        beam.visible = w.gate.connected;
        stretch(beam, S3(G.pivot.x, G.pivot.y - G.gate.halfGap, w.gate.z), S3(G.pivot.x, G.pivot.y + G.gate.halfGap, w.gate.z));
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
      for (const f of fitted) {
        const b = at(f.obj, f.part);
        f.mesh.visible = !!b;
        if (!b) continue;
        if (f.shape === 'box') {
          if (!kitFit(f, b, q, unitBox)) fitBox(f.mesh, b);
        } else fitCyl(f.mesh, b);
      }
      // Colisionadores con las cajas del dominio (la protección en la mano, corrida a su pose).
      const shift = id === 'guard01' && ob.support === 'hand' ? { x: ob.pose.x - G.guard.offX, y: ob.pose.y - G.guard.offY, z: ob.pose.z } : null;
      let n = 0;
      for (const s of all) {
        const own2 = ownerOf(s);
        if (own2.obj !== id) continue;
        const b = shift ? ([s.b[0] + shift.x, s.b[1] + shift.x, s.b[2] + shift.y, s.b[3] + shift.y, s.b[4] + shift.z, s.b[5] + shift.z] as Box) : s.b;
        fitBox(hitFor(n++, own2.part), b);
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

/** Pantalla del registrador: estado, distancia en vivo (sin ruido: la vista no consume el generador), traza del registro
 *  en curso o del último y periodo de la fotopuerta. */
function drawLogger(g: CanvasRenderingContext2D, w: FrameCtxF['world']) {
  const W = 512;
  const H = 256;
  g.fillStyle = '#0d1a12';
  g.fillRect(0, 0, W, H);
  g.font = 'bold 26px Consolas, ui-monospace, monospace';
  g.textBaseline = 'top';
  const s = w.sensor;
  const disp = sensorDisplayF13(w, false);
  g.fillStyle = '#6ef08a';
  g.fillText(s.connected && Number.isFinite(disp.d) ? `d ${disp.d.toFixed(3)} m` : 'd  —.——— m', 10, 8);
  g.font = '18px Consolas, ui-monospace, monospace';
  g.fillStyle = '#9fb5a6';
  g.fillText(`${rangeMF13(w).toFixed(1)} m · ${s.rateHz} Hz${s.zeroed ? ' · 0' : ''}${s.calibrated ? ' · cal' : ''}`, 250, 14);
  const rec = recordingF13(w);
  if (rec) {
    g.fillStyle = '#ff4a3a';
    g.beginPath();
    g.arc(492, 22, 9, 0, Math.PI * 2);
    g.fill();
  }
  // Traza: últimos 6 s del registro en curso (o del último guardado).
  const run = rec ?? (w.runOrder.length ? w.runs[w.runOrder[w.runOrder.length - 1]] : null);
  const x0 = 10;
  const y0 = 48;
  const pw = W - 20;
  const ph = 158;
  g.strokeStyle = '#24402e';
  g.lineWidth = 1;
  g.strokeRect(x0, y0, pw, ph);
  if (run && run.samples.length > 1) {
    const tEnd = run.samples[run.samples.length - 1].t;
    const from = Math.max(0, tEnd - 6);
    const vis = run.samples.filter((p) => p.t >= from && Number.isFinite(p.d));
    if (vis.length > 1) {
      let lo = Infinity;
      let hi = -Infinity;
      for (const p of vis) {
        lo = Math.min(lo, p.d);
        hi = Math.max(hi, p.d);
      }
      const pad = Math.max(0.004, (hi - lo) * 0.15);
      lo -= pad;
      hi += pad;
      g.strokeStyle = '#6ef08a';
      g.lineWidth = 2;
      g.beginPath();
      vis.forEach((p, i) => {
        const x = x0 + ((p.t - from) / 6) * pw;
        const y = y0 + ph - ((p.d - lo) / (hi - lo)) * ph;
        if (i) g.lineTo(x, y);
        else g.moveTo(x, y);
      });
      g.stroke();
      g.fillStyle = '#9fb5a6';
      g.font = '15px Consolas, ui-monospace, monospace';
      g.fillText(`#${run.id}  ${hi.toFixed(3)}`, x0 + 6, y0 + 4);
      g.fillText(lo.toFixed(3), x0 + 6, y0 + ph - 20);
    }
  }
  // Fotopuerta: último periodo completo (dos interrupciones intercaladas).
  const b = w.gate.blocks;
  g.font = 'bold 22px Consolas, ui-monospace, monospace';
  g.fillStyle = w.gate.connected ? '#f0d36e' : '#59665e';
  const T = w.gate.connected && b.length >= 3 ? (b[b.length - 1] - b[b.length - 3]).toFixed(4) : '—.————';
  g.fillText(`T fotopuerta ${T} s`, 10, H - 40);
}

/** Transportador: lienzo cuadrado, arco inferior de −90° a 90° con marcas cada grado y números cada 10°. */
function drawProtractor(g: CanvasRenderingContext2D, S: number) {
  const c = S / 2;
  g.clearRect(0, 0, S, S);
  g.fillStyle = 'rgba(244, 241, 230, 0.92)';
  g.beginPath();
  g.arc(c, c, c - 2, 0, Math.PI, false);
  g.closePath();
  g.fill();
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 30px sans-serif';
  for (let d = -90; d <= 90; d++) {
    // Ángulo medido desde la vertical hacia abajo; el lienzo tiene y hacia abajo.
    const a = (d * Math.PI) / 180;
    const sx = Math.sin(a);
    const sy = Math.cos(a);
    const r1 = c - 6;
    const len = d % 10 === 0 ? 60 : d % 5 === 0 ? 40 : 22;
    g.lineWidth = d % 10 === 0 ? 3 : 1.5;
    g.beginPath();
    g.moveTo(c + sx * r1, c + sy * r1);
    g.lineTo(c + sx * (r1 - len), c + sy * (r1 - len));
    g.stroke();
    if (d % 10 === 0) g.fillText(String(Math.abs(d)), c + sx * (r1 - 90), c + sy * (r1 - 90));
  }
  g.beginPath();
  g.arc(c, c, 10, 0, Math.PI * 2);
  g.fill();
}

/** Regla vertical: cero a la altura del pivote, crece hacia abajo. `top` = cm bajo el pivote del borde superior. */
function drawRuler(g: CanvasRenderingContext2D, len: number, k: number, top: number) {
  const W = 96;
  const H = Math.round(len * k);
  g.fillStyle = '#f4f1e6';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.font = 'bold 22px sans-serif';
  g.textAlign = 'right';
  g.textBaseline = 'middle';
  for (let v = Math.ceil(top * 2) / 2; v <= top + len; v += 0.5) {
    const y = (v - top) * k;
    const major = Math.abs(v % 10) < 1e-6;
    const mid = Math.abs(v % 5) < 1e-6;
    const whole = Math.abs(v % 1) < 1e-6;
    g.lineWidth = major ? 2.4 : mid ? 1.8 : 1;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(major ? 40 : mid ? 28 : whole ? 18 : 9, y);
    g.stroke();
    if (major) g.fillText(String(v), W - 4, y);
  }
}

export { homeOf };
