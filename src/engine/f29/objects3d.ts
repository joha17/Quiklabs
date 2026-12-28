/**
 * Vistas 3D procedurales de F29: fuente de rayos (cuerpo, nariz con la rendija, filtro de color, tornillo de puntería,
 * interruptor), plataforma con el disco transportador impreso que gira, su traba y los HACES que salen del trazador
 * del dominio (cada tramo con su color y su potencia), espejo plano con su cara plateada y el respaldo oscuro, bloque
 * semicircular de vidrio, fotómetro en su brazo con la ventana y su lector con pantalla y botones, bandejas, banco de
 * espejos con la regla impresa, carros con su índice y su traba, aro con el diafragma, media pantalla con escala en mm
 * y la IMAGEN que calcula el dominio (posición y desenfoque), objeto luminoso con la flecha.
 *
 * Regla dimensional: cada pieza se dibuja con las cajas de colisión del dominio (`solidsF29`) o, si gira (espejo,
 * bloque, cabezal), en el marco del dominio (`elementFrame`, `detectorXY`). Las vistas SOLO leen el estado; cada pieza
 * funcional tiene colisionadores invisibles (`userData {objId, part}`) con las mismas cajas.
 */
import * as THREE from 'three';
import type { F29Object, F29World, FilterColor } from '../../simulation/f29-world/types';
import { GEOF29, carriageX, detectorXY, elementFrame, solidsF29, type Box, type Solid } from '../../simulation/f29-world/geometry';
import { benchImageF29, meterDisplayF29, traceF29 } from '../../simulation/f29-world/world';
import type { QualityLevel } from '../quality';
import { materials } from '../renderers/materials';
import { bevelCylinder, realMaterials } from '../renderers/realism';
import { buttonRing, carriageDecor, dressScreen, kitFit, railDecor, realizeMaterials, setDecor } from '../renderers/fitKit';
import type { FrameCtxF } from './F29Lab3D';
import { RAIL_INDEX_Z, homeOf, objRoom } from './layout';

export interface ObjHandleF {
  group: THREE.Group;
  update(ctx: FrameCtxF, o: F29Object): void;
  dispose(): void;
}

const G = GEOF29;
const FAR = -5000;
const DEG = Math.PI / 180;

/** Las cajas del dominio se calculan una vez por fotograma y las comparten todas las vistas. */
const solidCache = new WeakMap<FrameCtxF, Solid[]>();
function solidsOf(ctx: FrameCtxF): Solid[] {
  let s = solidCache.get(ctx);
  if (!s) {
    s = solidsF29(ctx.world);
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

/** Cilindro vertical de radio unidad y alto unidad dentro de la caja. */
function fitCyl(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(0, 0, 0);
  m.scale.set(Math.max(1e-3, (b[1] - b[0]) / 2), Math.max(1e-3, b[5] - b[4]), Math.max(1e-3, (b[3] - b[2]) / 2));
}

/** Cilindro con el eje a lo largo de x de la sala. */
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

/** Pieza estirada entre dos puntos de la escena (haz, brazo). Geometría: caja o cilindro de alto unidad a lo largo de y. */
function stretch(m: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, thick = 1) {
  const d = b.clone().sub(a);
  const len = Math.max(0.01, d.length());
  m.scale.set(thick, len, thick);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  m.position.copy(a).add(b).multiplyScalar(0.5);
}

const S3 = (x: number, y: number, z: number) => new THREE.Vector3(x, z, -y);

/** Color de cada banda del filtro (el blanco se dibuja como la suma de las tres). */
export const BEAM_COLOR: Record<FilterColor, number> = { none: 0xffffff, red: 0xff3b30, green: 0x39ff6a, blue: 0x4a7dff };

export function createObjVisualF(o: F29Object, _w0: F29World, q: QualityLevel, _ghost?: () => { id: string; x: number; y: number; z: number } | null): ObjHandleF {
  const mats = materials(q);
  // Kit de realismo: metal cepillado, anodizado, plástico y pintura con textura en lugar de colores lisos.
  const R3 = realMaterials(q);
  const seg = q === 'LOW' ? 20 : q === 'MEDIUM' ? 32 : 48;
  const group = new THREE.Group();
  const disposables: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture> = [];
  const id = o.id;
  const own = <M extends THREE.Material | THREE.Texture | THREE.BufferGeometry>(m: M): M => {
    disposables.push(m);
    return m;
  };
  const cylGeo = own(bevelCylinder(seg, 0.06));
  const red = own(new THREE.MeshStandardMaterial({ color: 0xc0392b, roughness: 0.45 }));
  const green = own(new THREE.MeshStandardMaterial({ color: 0x2e9d57, roughness: 0.45, emissive: 0x0b3b1c }));
  const brass = own(new THREE.MeshStandardMaterial({ color: 0xb8913a, metalness: 0.8, roughness: 0.3 }));
  const alu = own(new THREE.MeshStandardMaterial({ color: 0xb9c2ca, metalness: 0.75, roughness: 0.35 }));
  const greyCase = own(new THREE.MeshStandardMaterial({ color: 0x5b6670, roughness: 0.55 }));
  const silver = own(new THREE.MeshStandardMaterial({ color: 0xf2f5f7, metalness: 1, roughness: 0.04 }));
  const felt = own(new THREE.MeshStandardMaterial({ color: 0x2b3a4a, roughness: 0.95 }));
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
  const screen = (W: number, H: number, x0: number, x1: number, y: number, z0: number, z1: number) => {
    const s = canvasTex(W, H, () => undefined);
    own(s.tex);
    const m = new THREE.Mesh(own(new THREE.PlaneGeometry(x1 - x0, z1 - z0)), own(new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false })));
    m.position.copy(S3((x0 + x1) / 2, y - 0.05, (z0 + z1) / 2));
    body.add(m);
    dressScreen(m, q);
    return s;
  };
  /** Botón sobre el frente: cilindro con el eje a lo largo de y. */
  const button = (mat: THREE.Material, x: number, y: number, z: number, r: number, d = 0.8) => {
    const m = shadowed(new THREE.Mesh(cylGeo, mat));
    m.rotation.x = Math.PI / 2;
    m.scale.set(r, d, r);
    m.position.copy(S3(x, y - d / 2, z));
    body.add(m);
    buttonRing(m, q);
    return m;
  };
  /** Botón sobre la tapa: cilindro vertical. */
  const topButton = (mat: THREE.Material, x: number, y: number, z: number, r: number, h = 0.6) => {
    const m = shadowed(new THREE.Mesh(cylGeo, mat));
    m.scale.set(r, h, r);
    m.position.copy(S3(x, y, z + h / 2));
    body.add(m);
    return m;
  };

  let update: (ctx: FrameCtxF, ob: F29Object, at: (obj: string, part: string) => Box | null) => void = () => undefined;
  let ringR = 6;
  const B = G.bench;
  const Cg = G.carriage;

  /** Índice, traba y arrastre de un carro del banco. */
  const carriageParts = (cid: 'mirror' | 'screen' | 'object') => {
    const clampKnob = shadowed(new THREE.Mesh(cylGeo, red));
    body.add(clampKnob);
    const idx = shadowed(new THREE.Mesh(unitBox, red));
    body.add(idx);
    const placeClamp = (w: F29World): Box => {
      const x = carriageX(w.bench.carriages[cid].s);
      const [, e1] = G.extent[cid];
      return [x + e1 - 1.6, x + e1 - 0.2, Cg.y0 - 1.4, Cg.y0, Cg.h0 + 0.2, Cg.h1 - 0.2];
    };
    const placeIdx = (w: F29World): Box => {
      const x = carriageX(w.bench.carriages[cid].s);
      return [x - 0.12, x + 0.12, B.y0 - 0.25, Cg.y0, B.h - 0.2, RAIL_INDEX_Z];
    };
    extraHit('clamp', (ctx) => placeClamp(ctx.world));
    extraHit('index', (ctx) => {
      const b = placeIdx(ctx.world);
      return [b[0] - 0.6, b[1] + 0.6, b[2] - 0.8, b[3], b[4] - 0.4, b[5] + 0.4];
    });
    return (w: F29World) => {
      const c = w.bench.carriages[cid];
      const kb = placeClamp(w);
      fitCylY(clampKnob, kb);
      clampKnob.material = c.clamped ? green : red;
      fitBox(idx, placeIdx(w));
    };
  };

  switch (o.kind) {
    case 'lamp': {
      const L = G.lamp;
      fitB('body', greyCase);
      fitB('nose', R3.anodBlack);
      const filter = fitB('filter', own(new THREE.MeshStandardMaterial({ color: 0x39ff6a, transparent: true, opacity: 0.8, roughness: 0.2 })));
      fitC('screw', brass, 'cylX');
      // Rendija en la cara de salida: una ranura simple o tres.
      const slitMat = own(new THREE.MeshBasicMaterial({ color: 0xfff7d6, toneMapped: false }));
      const slits = [0, 1, 2].map(() => {
        const m = new THREE.Mesh(unitBox, slitMat);
        body.add(m);
        return m;
      });
      const pw = topButton(red, L.x0 + 4, (L.y0 + L.y1) / 2, L.h, 1.2);
      extraHit('power', (ctx) => {
        const z = ctx.world.objects.lamp01?.support === 'hand' ? ctx.world.objects.lamp01.pose.z : 0;
        return [L.x0 + 2.6, L.x0 + 5.4, (L.y0 + L.y1) / 2 - 1.4, (L.y0 + L.y1) / 2 + 1.4, z + L.h, z + L.h + 1.2];
      });
      ringR = 14;
      update = (ctx, _ob, at) => {
        const w = ctx.world;
        const lh = w.objects.lamp01?.support === 'hand' ? w.objects.lamp01.pose.z : 0;
        pw.position.copy(S3(L.x0 + 4, (L.y0 + L.y1) / 2, lh + L.h + 0.3));
        pw.material = w.lamp.on && !w.lamp.interlocked ? green : red;
        (filter.material as THREE.MeshStandardMaterial).color.setHex(w.lamp.filter === 'none' ? 0xdddddd : BEAM_COLOR[w.lamp.filter]);
        (filter.material as THREE.MeshStandardMaterial).opacity = w.lamp.filter === 'none' ? 0.25 : 0.8;
        const nose = at(id, 'nose');
        const multi = w.lamp.slit === 'multi';
        const offs = multi ? [-w.params.lamp.multiSep, 0, w.params.lamp.multiSep] : [0];
        slits.forEach((m, i) => {
          m.visible = !!nose && i < offs.length;
          if (!nose || i >= offs.length) return;
          const y = G.P.y + w.lamp.aimCm + offs[i];
          fitBox(m, [nose[1] - 0.05, nose[1] + 0.02, y - 0.08, y + 0.08, lh + G.beamZ - 1.2, lh + G.beamZ + 1.2]);
        });
        slitMat.color.setHex(w.lamp.on && !w.lamp.interlocked ? 0xfff7d6 : 0x2a2a2a);
      };
      break;
    }
    case 'platform': {
      fitC('base', R3.anodBlack);
      fitC('disc', mats.enamel);
      const lock = fitB('lock', red);
      // Transportador impreso: gira con el disco. 0° (rojo) es la normal de referencia hacia la fuente.
      const tex = canvasTex(1024, 1024, (g) => drawProtractor(g, 1024));
      own(tex.tex);
      const face = new THREE.Mesh(own(new THREE.CircleGeometry(G.discVisR, 96)), own(new THREE.MeshStandardMaterial({ map: tex.tex, roughness: 0.7 })));
      face.rotation.x = -Math.PI / 2;
      const faceHolder = new THREE.Group();
      faceHolder.position.copy(S3(G.P.x, G.P.y, G.discTop + 0.02));
      faceHolder.add(face);
      face.receiveShadow = true;
      body.add(faceHolder);
      // Borde del disco para girarlo (anillo más grande que el disco).
      extraHit('rim', () => [G.P.x - G.discVisR - 0.6, G.P.x + G.discVisR + 0.6, G.P.y - G.discVisR - 0.6, G.P.y + G.discVisR + 0.6, G.baseH - 0.2, G.discTop + 0.3]);
      // Haces: un tramo por segmento del trazado del dominio, con su color y su potencia.
      const beamGeo = own(new THREE.BoxGeometry(1, 1, 1));
      const beamMats = new Map<FilterColor, THREE.MeshBasicMaterial>();
      const matFor = (c: FilterColor) => {
        let m = beamMats.get(c);
        if (!m) {
          m = own(new THREE.MeshBasicMaterial({ color: BEAM_COLOR[c], transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
          beamMats.set(c, m);
        }
        return m;
      };
      const pool: Array<{ mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial }> = [];
      const beams = new THREE.Group();
      group.add(beams);
      // Marcas donde el haz cruza el borde (se hace clic sobre ellas para leer el ángulo).
      const spotMat = own(new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false }));
      const spots: Record<string, THREE.Mesh> = {};
      for (const k of ['incident', 'reflected', 'refracted']) {
        const m = new THREE.Mesh(cylGeo, spotMat);
        m.scale.set(0.35, 0.05, 0.35);
        group.add(m);
        spots[k] = m;
      }
      const spotBox = (ctx: FrameCtxF, k: string): Box | null => {
        const p = (ctx as FrameCtxF & { beamSpots?: Record<string, { x: number; y: number } | null> }).beamSpots?.[k];
        if (!p) return null;
        return [p.x - 0.9, p.x + 0.9, p.y - 0.9, p.y + 0.9, G.discTop - 0.2, G.beamZ + 0.8];
      };
      for (const k of ['incident', 'reflected', 'refracted']) extraHit(`spot:${k}`, (ctx) => spotBox(ctx, k));
      // Tornillo que fija el elemento al disco (perilla sobre el centro del elemento).
      const screwK = shadowed(new THREE.Mesh(cylGeo, brass));
      body.add(screwK);
      const screwBox = (w: F29World): Box | null => {
        if (w.platform.item === 'none') return null;
        const f = elementFrame(w);
        const h = w.platform.item === 'mirror' ? G.mirrorPlate.h : G.blockH;
        // Sobre el espejo, la perilla va en el pie, detrás; sobre el bloque, dentro del semicírculo.
        const back = w.platform.item === 'mirror' ? 1.2 : w.platform.orient === 'flat' ? 1.5 : -1.5;
        const cx = f.C[0] - back * f.n[0];
        const cy = f.C[1] - back * f.n[1];
        return [cx - 0.6, cx + 0.6, cy - 0.6, cy + 0.6, G.discTop + h, G.discTop + h + 0.8];
      };
      extraHit('screw', (ctx) => {
        const b = screwBox(ctx.world);
        return b ? [b[0] - 0.3, b[1] + 0.3, b[2] - 0.3, b[3] + 0.3, b[4], b[5] + 0.3] : null;
      });
      ringR = 14;
      update = (ctx) => {
        const w = ctx.world;
        const sb = screwBox(w);
        screwK.visible = !!sb;
        if (sb) {
          fitCyl(screwK, sb);
          screwK.material = w.platform.screwed ? brass : red;
        }
        lock.material = w.platform.locked ? green : red;
        faceHolder.rotation.y = w.platform.angleDeg * DEG;
        const tr = traceF29(w);
        const pMax = Math.max(1, w.params.lamp.power.green);
        let i = 0;
        for (const s of tr.segs) {
          if (s.p < pMax * 0.004) continue;
          let e = pool[i];
          if (!e) {
            const mat = matFor(s.color);
            e = { mesh: new THREE.Mesh(beamGeo, mat), mat };
            beams.add(e.mesh);
            pool.push(e);
          }
          e.mesh.material = matFor(s.color);
          e.mesh.visible = true;
          const a = S3(s.a[0], s.a[1], G.beamZ);
          const b = S3(s.b[0], s.b[1], G.beamZ);
          stretch(e.mesh, a, b, 0.12 + 0.12 * Math.min(1, s.p / pMax));
          (e.mesh as THREE.Mesh & { renderOrder: number }).renderOrder = 5;
          i++;
          // La opacidad es compartida por color: se fija con el tramo más intenso de cada color.
        }
        for (; i < pool.length; i++) pool[i].mesh.visible = false;
        // Marcas de lectura sobre el borde.
        const marks: Record<string, { x: number; y: number } | null> = { incident: null, reflected: null, refracted: null };
        if (tr.entry) marks.incident = { x: tr.entry.q[0], y: tr.entry.q[1] };
        const nu = [-Math.cos(w.platform.angleDeg * DEG), -Math.sin(w.platform.angleDeg * DEG)];
        let bestR = -1;
        let bestT = -1;
        for (const e of tr.exits) {
          if (!e.central) continue;
          if (tr.entry && Math.hypot(e.q[0] - tr.entry.q[0], e.q[1] - tr.entry.q[1]) < 0.3) continue;
          const side = (e.q[0] - G.P.x) * nu[0] + (e.q[1] - G.P.y) * nu[1];
          if (side >= 0 && e.p > bestR) {
            bestR = e.p;
            marks.reflected = { x: e.q[0], y: e.q[1] };
          }
          if (side < 0 && e.p > bestT) {
            bestT = e.p;
            marks.refracted = { x: e.q[0], y: e.q[1] };
          }
        }
        if (w.platform.item === 'none') marks.reflected = null;
        (ctx as FrameCtxF & { beamSpots?: typeof marks }).beamSpots = marks;
        for (const k of Object.keys(spots)) {
          const p = marks[k];
          spots[k].visible = !!p;
          if (p) spots[k].position.copy(S3(p.x, p.y, G.discTop + 0.06));
        }
      };
      break;
    }
    case 'planeMirror': {
      // Sobre el disco: placa orientada en el marco del elemento (cara plateada hacia la normal). En la bandeja: acostada.
      const flat = fitB('body', R3.anodBlack);
      const rig = new THREE.Group();
      const plate = shadowed(new THREE.Mesh(unitBox, R3.anodBlack));
      const face = new THREE.Mesh(unitBox, silver);
      const t = G.mirrorPlate.t;
      plate.scale.set(t, G.mirrorPlate.h, G.mirrorPlate.len);
      plate.position.set(t / 2 + 0.03, G.mirrorPlate.h / 2, 0);
      face.scale.set(0.04, G.mirrorPlate.h - 0.2, G.mirrorPlate.len - 0.2);
      face.position.set(0.02, G.mirrorPlate.h / 2, 0);
      const foot = shadowed(new THREE.Mesh(unitBox, R3.plasticBlack));
      foot.scale.set(2.2, 0.6, 4);
      foot.position.set(1.1, 0.3, 0);
      rig.add(plate, face, foot);
      body.add(rig);
      ringR = 7;
      update = (ctx, ob) => {
        const w = ctx.world;
        const on = ob.support === 'platform01';
        rig.visible = on;
        flat.visible = !on;
        if (!on) return;
        const f = elementFrame(w);
        rig.position.copy(S3(f.C[0], f.C[1], G.discTop));
        // Eje local +x = −n̂ (hacia el respaldo): giro α alrededor de la vertical.
        rig.rotation.set(0, f.alpha * DEG, 0);
        (face.material as THREE.MeshStandardMaterial) = w.damaged[id] ? R3.brushedSteel : silver;
      };
      break;
    }
    case 'block': {
      const flat = fitB('body', mats.glass);
      const R = _w0.params.block.R;
      const half = shadowed(new THREE.Mesh(own(new THREE.CylinderGeometry(R, R, G.blockH, seg, 1, false, 0, Math.PI)), mats.glass));
      const faceM = new THREE.Mesh(own(new THREE.PlaneGeometry(2 * R, G.blockH)), own(new THREE.MeshStandardMaterial({ color: 0xcfe8f0, transparent: true, opacity: 0.35, side: THREE.DoubleSide })));
      faceM.rotation.y = Math.PI / 2;
      // Marca del centro sobre la cara plana (para centrarlo sobre el eje del disco).
      const mark = new THREE.Mesh(unitBox, red);
      mark.scale.set(0.05, G.blockH + 0.02, 0.15);
      const rig = new THREE.Group();
      half.position.y = G.blockH / 2;
      faceM.position.y = G.blockH / 2;
      mark.position.y = G.blockH / 2;
      rig.add(half, faceM, mark);
      body.add(rig);
      ringR = 7;
      update = (ctx, ob) => {
        const w = ctx.world;
        const on = ob.support === 'platform01';
        rig.visible = on;
        flat.visible = !on;
        if (!on) return;
        const f = elementFrame(w);
        rig.position.copy(S3(f.C[0], f.C[1], G.discTop));
        // El arco va del lado −m: con la cara plana hacia la fuente, m = n̂ y el arco mira lejos de la fuente.
        const m = w.platform.orient === 'flat' ? f.n : [-f.n[0], -f.n[1]];
        const beta = Math.atan2(-m[1], -m[0]);
        // Geometría del medio cilindro: θ ∈ [0, π] → x local = R sen θ ≥ 0; local +x ↔ dirección −m.
        rig.rotation.set(0, beta, 0);
      };
      break;
    }
    case 'detector': {
      const head = new THREE.Group();
      const box = shadowed(new THREE.Mesh(unitBox, R3.plasticBlack));
      const D = G.detector;
      box.scale.set(2 * D.half, D.h, 2 * D.half);
      box.position.y = D.h / 2;
      const win = new THREE.Mesh(unitBox, own(new THREE.MeshStandardMaterial({ color: 0x1c3b5a, emissive: 0x0b1a2a, roughness: 0.2 })));
      win.scale.set(0.06, 1.6, 1.6);
      win.position.set(-D.half - 0.02, G.beamZ, 0);
      head.add(box, win);
      body.add(head);
      const arm = shadowed(new THREE.Mesh(unitBox, alu));
      body.add(arm);
      const cable = shadowed(new THREE.Mesh(cylGeo, R3.plasticBlack));
      body.add(cable);
      ringR = 4;
      update = (ctx) => {
        const w = ctx.world;
        const [x, y] = detectorXY(w);
        const a = w.detector.psiDeg * DEG;
        head.position.copy(S3(x, y, 0));
        // Ventana hacia el centro del disco (o hacia afuera si está invertido): local −x apunta al centro.
        head.rotation.set(0, a + (w.detector.reversed ? Math.PI : 0), 0);
        const r0 = D.armR0;
        const r1 = D.r - D.half;
        stretch(arm, S3(G.P.x + r0 * Math.cos(a), G.P.y + r0 * Math.sin(a), 0.4), S3(G.P.x + r1 * Math.cos(a), G.P.y + r1 * Math.sin(a), 0.4), 0.8);
        cable.visible = w.detector.connected;
        if (cable.visible) stretch(cable, S3(x, y, D.h - 0.5), S3(G.meter.x0 + 3, G.meter.y0 + 2, G.meter.h - 1), 0.25);
      };
      break;
    }
    case 'meter': {
      const M = G.meter;
      fitB('body', greyCase);
      const scr = screen(320, 128, M.x0 + 2, M.x1 - 2, M.y0, 5, 9);
      const bPw = button(red, M.x0 + 3, M.y0, 2.6, 0.9);
      const bZero = button(R3.brushedSteel, M.x0 + 7, M.y0, 2.6, 0.9);
      const bRange = button(R3.brushedSteel, M.x0 + 11, M.y0, 2.6, 0.9);
      const plug = button(R3.anodBlack, M.x1 - 3, M.y0, 2.6, 1);
      extraHit('power', () => [M.x0 + 1.8, M.x0 + 4.2, M.y0 - 1, M.y0, 1.4, 3.8]);
      extraHit('zero', () => [M.x0 + 5.8, M.x0 + 8.2, M.y0 - 1, M.y0, 1.4, 3.8]);
      extraHit('range', () => [M.x0 + 9.8, M.x0 + 12.2, M.y0 - 1, M.y0, 1.4, 3.8]);
      extraHit('plug', () => [M.x1 - 4.4, M.x1 - 1.6, M.y0 - 1.2, M.y0, 1.2, 4]);
      extraHit('display', () => [M.x0 + 2, M.x1 - 2, M.y0 - 0.5, M.y0, 5, 9]);
      let acc = 1;
      ringR = 12;
      update = (ctx) => {
        const w = ctx.world;
        const d = w.detector;
        bPw.material = d.on ? green : red;
        plug.material = d.connected ? green : R3.anodBlack;
        bZero.material = d.zeroedRange === d.range ? green : R3.brushedSteel;
        bRange.material = d.range === 'low' ? brass : R3.brushedSteel;
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        const v = meterDisplayF29(w);
        const res = d.range === 'high' ? w.params.detector.resHigh : w.params.detector.resLow;
        const max = d.range === 'high' ? w.params.detector.maxHigh : w.params.detector.maxLow;
        const text = !d.on ? '' : !Number.isFinite(v) ? '----' : v >= max ? 'OL' : v.toFixed(res < 1 ? 1 : 0);
        lcd(scr.g, 320, 128, text, `${max} µW`, d.on ? '#13212e' : '#0b1015', '#dfe8c8');
        scr.redraw();
      };
      break;
    }
    case 'case': {
      fitB('tray', felt);
      ringR = 16;
      break;
    }
    case 'bench': {
      setDecor(fitB('rail', alu), railDecor(q), 0.35);
      // Regla impresa sobre la cara superior del riel, delante del eje: cero en x0.
      const s = canvasTex(4096, 96, (g) => drawScale(g, 4096, 96, B.len, 0, 0, B.len));
      own(s.tex);
      const strip = new THREE.Mesh(own(new THREE.PlaneGeometry(B.len, 2.4)), own(new THREE.MeshStandardMaterial({ map: s.tex, roughness: 0.8 })));
      strip.rotation.x = -Math.PI / 2;
      strip.position.copy(S3(B.x0 + B.len / 2, B.y0 + 1.2, B.h + 0.02));
      strip.receiveShadow = true;
      body.add(strip);
      ringR = 20;
      break;
    }
    case 'mirrorHolder': {
      setDecor(fitB('carriage', alu), carriageDecor(q), 0.4);
      fitC('post', R3.anodBlack);
      fitB('ring', R3.anodBlack);
      const car = carriageParts('mirror');
      // Diafragma: anillo delante del espejo (abertura chica o grande).
      const iris = new THREE.Mesh(own(new THREE.RingGeometry(1, 5, 48)), own(new THREE.MeshStandardMaterial({ color: 0x15191d, side: THREE.DoubleSide, roughness: 0.8 })));
      iris.rotation.y = Math.PI / 2;
      body.add(iris);
      extraHit('aperture', (ctx) => {
        const x = carriageX(ctx.world.bench.carriages.mirror.s);
        return [x + 1.7, x + 2.3, B.axisY - 5, B.axisY + 5, B.axisZ - 5, B.axisZ + 5];
      });
      ringR = 6;
      update = (ctx) => {
        const w = ctx.world;
        car(w);
        const x = carriageX(w.bench.carriages.mirror.s);
        iris.position.copy(S3(x + 2, B.axisY, B.axisZ));
        const rIn = w.bench.aperture === 'large' ? w.params.bench.apLarge : w.params.bench.apSmall;
        iris.scale.set(1, 1, 1);
        const geo = iris.geometry as THREE.RingGeometry;
        if (geo.parameters.innerRadius !== rIn) {
          iris.geometry = own(new THREE.RingGeometry(rIn, 5, 48));
        }
      };
      break;
    }
    case 'sphericalMirror': {
      const dish = fitC('dish', silver, 'cylX');
      const back = shadowed(new THREE.Mesh(cylGeo, R3.anodBlack));
      body.add(back);
      ringR = 5;
      update = (_ctx, ob, at) => {
        const b = at(id, 'dish');
        if (!b) return;
        const mounted = ob.support === 'holder01';
        if (mounted) {
          fitCylX(dish, [b[0], b[0] + 0.3, b[2], b[3], b[4], b[5]]);
          fitCylX(back, [b[0] + 0.3, b[1], b[2] + 0.3, b[3] - 0.3, b[4] + 0.3, b[5] - 0.3]);
          dish.material = id === 'concave01' ? silver : mats.chrome;
          back.visible = true;
        } else {
          fitCyl(dish, b);
          back.visible = false;
        }
      };
      break;
    }
    case 'lens': {
      fitC('body', mats.glass);
      ringR = 5;
      break;
    }
    case 'screen': {
      setDecor(fitB('carriage', alu), carriageDecor(q), 0.4);
      fitC('post', R3.anodBlack);
      const plate = fitB('plate', mats.paper);
      // Media pantalla: escala en mm hacia abajo desde el eje y la imagen que calcula el dominio.
      const S = G.screen;
      const W = 256;
      const H = Math.round((W * (S.z1 - S.z0)) / (S.y1 - S.y0));
      const s = canvasTex(W, H, () => undefined);
      own(s.tex);
      const face = new THREE.Mesh(own(new THREE.PlaneGeometry(S.y1 - S.y0, S.z1 - S.z0)), own(new THREE.MeshBasicMaterial({ map: s.tex, toneMapped: false })));
      face.rotation.y = -Math.PI / 2;
      body.add(face);
      const car = carriageParts('screen');
      ringR = 6;
      let acc = 1;
      update = (ctx) => {
        const w = ctx.world;
        car(w);
        plate.visible = true;
        const x = carriageX(w.bench.carriages.screen.s);
        face.position.copy(S3(x - S.half - 0.03, (S.y0 + S.y1) / 2, (S.z0 + S.z1) / 2));
        acc += ctx.dt;
        if (acc < 0.15) return;
        acc = 0;
        drawScreen(s.g, W, H, w);
        s.redraw();
      };
      break;
    }
    case 'objectLamp': {
      setDecor(fitB('carriage', alu), carriageDecor(q), 0.4);
      fitC('post', R3.anodBlack);
      fitB('housing', greyCase);
      const O = G.objLamp;
      const arrowTex = canvasTex(128, 256, () => undefined);
      own(arrowTex.tex);
      const plate = new THREE.Mesh(own(new THREE.PlaneGeometry(O.y1 - O.y0 - 2, O.z1 - O.z0)), own(new THREE.MeshBasicMaterial({ map: arrowTex.tex, toneMapped: false })));
      plate.rotation.y = -Math.PI / 2;
      body.add(plate);
      const sw = topButton(red, 0, 0, 0, 1);
      extraHit('power', (ctx) => {
        const x = carriageX(ctx.world.bench.carriages.object.s);
        return [x + 3.6, x + 5.4, B.axisY - 1, B.axisY + 1, O.z1, O.z1 + 1.2];
      });
      const car = carriageParts('object');
      ringR = 7;
      let last = '';
      update = (ctx) => {
        const w = ctx.world;
        car(w);
        const x = carriageX(w.bench.carriages.object.s);
        plate.position.copy(S3(x - O.plate - 0.03, B.axisY, (O.z0 + O.z1) / 2));
        sw.position.copy(S3(x + 4.5, B.axisY, O.z1 + 0.3));
        sw.material = w.bench.objLampOn ? green : red;
        const key = `${w.bench.objLampOn}`;
        if (key !== last) {
          last = key;
          drawArrow(arrowTex.g, 128, 256, w.bench.objLampOn, w.params.bench.objMm, O.z1 - O.z0, B.axisZ - O.z0);
          arrowTex.redraw();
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
      // Las cajas del dominio ya siguen la mano (las piezas en la mano se calculan en su pose).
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
      update(ctx, ob, at);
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
    },
    dispose() {
      for (const d of new Set(disposables)) d.dispose();
    },
  };
}

/** Cilindro con el eje a lo largo de y de la sala (perilla de traba de un carro). */
function fitCylY(m: THREE.Object3D, b: Box) {
  m.position.set((b[0] + b[1]) / 2, (b[4] + b[5]) / 2, -(b[2] + b[3]) / 2);
  m.rotation.set(Math.PI / 2, 0, 0);
  m.scale.set(Math.max(1e-3, (b[1] - b[0]) / 2), Math.max(1e-3, b[3] - b[2]), Math.max(1e-3, (b[5] - b[4]) / 2));
}

// ─────────────────────────── Pantallas y escalas impresas ───────────────────────────

/** Pantalla del lector: valor grande y el rango abajo. */
function lcd(g: CanvasRenderingContext2D, W: number, H: number, text: string, sub: string, bg: string, fg: string) {
  g.fillStyle = bg;
  g.fillRect(0, 0, W, H);
  g.fillStyle = fg;
  g.font = `bold ${Math.round(H * 0.5)}px Consolas, ui-monospace, monospace`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(text, W / 2, H * 0.42);
  g.font = `${Math.round(H * 0.2)}px Consolas, ui-monospace, monospace`;
  g.fillText(text ? sub : '', W / 2, H * 0.84);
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

/** Transportador: marcas cada grado, números cada 10°, la línea 0°–180° (normal de referencia) en rojo y la 90°–90° (superficie) en azul. */
function drawProtractor(g: CanvasRenderingContext2D, S: number) {
  const c = S / 2;
  g.fillStyle = '#f7f5ee';
  g.fillRect(0, 0, S, S);
  g.translate(c, c);
  const R = c * 0.98;
  g.strokeStyle = '#13212e';
  g.fillStyle = '#13212e';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${Math.round(S * 0.026)}px sans-serif`;
  // El ángulo de la textura cuenta desde −x (la fuente) con el disco en 0°. En la textura, +x es el eje u y +y el −v.
  for (let d = 0; d < 360; d++) {
    const a = Math.PI + d * DEG;
    const major = d % 10 === 0;
    const len = major ? R * 0.1 : d % 5 === 0 ? R * 0.07 : R * 0.04;
    g.lineWidth = major ? 2.4 : 1.1;
    g.beginPath();
    g.moveTo(R * Math.cos(a), -R * Math.sin(a));
    g.lineTo((R - len) * Math.cos(a), -(R - len) * Math.sin(a));
    g.stroke();
    if (major) {
      const lab = d <= 90 ? d : d <= 180 ? 180 - d : d <= 270 ? d - 180 : 360 - d;
      g.fillText(String(lab), (R - len - S * 0.03) * Math.cos(a), -(R - len - S * 0.03) * Math.sin(a));
    }
  }
  g.lineWidth = 3;
  g.strokeStyle = '#c0392b';
  g.beginPath();
  g.moveTo(-R * 0.86, 0);
  g.lineTo(R * 0.86, 0);
  g.stroke();
  g.strokeStyle = '#2f6fb0';
  g.setLineDash([10, 8]);
  g.beginPath();
  g.moveTo(0, -R * 0.86);
  g.lineTo(0, R * 0.86);
  g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#c0392b';
  g.beginPath();
  g.arc(0, 0, S * 0.008, 0, Math.PI * 2);
  g.fill();
  g.setTransform(1, 0, 0, 1, 0, 0);
}

/** Flecha del objeto luminoso (20 mm sobre el eje) sobre la placa difusora. */
function drawArrow(g: CanvasRenderingContext2D, W: number, H: number, on: boolean, objMm: number, plateCm: number, axisCm: number) {
  g.fillStyle = on ? '#fff3c4' : '#3a3f45';
  g.fillRect(0, 0, W, H);
  const pxCm = H / plateCm;
  const yAxis = H - axisCm * pxCm;
  const yTip = yAxis - (objMm / 10) * pxCm;
  g.strokeStyle = on ? '#1b1b1b' : '#6b7178';
  g.fillStyle = g.strokeStyle;
  g.lineWidth = 6;
  g.beginPath();
  g.moveTo(W / 2, yAxis);
  g.lineTo(W / 2, yTip + 10);
  g.stroke();
  g.beginPath();
  g.moveTo(W / 2, yTip);
  g.lineTo(W / 2 - 12, yTip + 18);
  g.lineTo(W / 2 + 12, yTip + 18);
  g.closePath();
  g.fill();
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(W * 0.2, yAxis);
  g.lineTo(W * 0.8, yAxis);
  g.stroke();
}

/** Media pantalla: escala en mm desde el eje hacia abajo y la imagen (flecha invertida con su desenfoque) o un brillo difuso. */
function drawScreen(g: CanvasRenderingContext2D, W: number, H: number, w: F29World) {
  const S = G.screen;
  const pxCm = H / (S.z1 - S.z0);
  // Fila 0 de la textura = arriba de la placa (z1); el eje está 0,2 cm más arriba.
  const yOf = (zCm: number) => (S.z1 - zCm) * pxCm;
  g.fillStyle = '#f4f2ec';
  g.fillRect(0, 0, W, H);
  g.strokeStyle = '#2b2b2b';
  g.fillStyle = '#2b2b2b';
  g.font = `bold ${Math.round(W * 0.06)}px sans-serif`;
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  const x0 = W * 0.08;
  for (let mm = 2; mm <= Math.floor((G.bench.axisZ - S.z0) * 10); mm++) {
    const y = yOf(G.bench.axisZ - mm / 10);
    const major = mm % 10 === 0;
    g.lineWidth = major ? 2 : 1;
    g.beginPath();
    g.moveTo(x0, y);
    g.lineTo(x0 + (major ? W * 0.1 : mm % 5 === 0 ? W * 0.07 : W * 0.04), y);
    g.stroke();
    if (major) g.fillText(String(mm), x0 + W * 0.12, y);
  }
  const b = w.bench;
  if (!b.objLampOn || b.mounted === 'none') return;
  const img = benchImageF29(w);
  const cx = W * 0.6;
  if (!img.real || !Number.isFinite(img.height) || img.hits < 2) {
    // Sin imagen real: solo un brillo difuso de la luz que vuelve del espejo.
    const grd = g.createRadialGradient(cx, H * 0.4, 2, cx, H * 0.4, W * 0.5);
    grd.addColorStop(0, 'rgba(255,236,170,0.35)');
    grd.addColorStop(1, 'rgba(255,236,170,0)');
    g.fillStyle = grd;
    g.fillRect(0, 0, W, H);
    return;
  }
  const blurPx = Math.max(1, (img.blurMm / 10) * pxCm);
  const yTip = yOf(G.bench.axisZ + img.height);
  const yAx = yOf(G.bench.axisZ);
  const alpha = Math.max(0.15, Math.min(0.95, 1.2 / (1 + img.blurMm)));
  g.save();
  g.filter = `blur(${Math.min(30, blurPx / 2).toFixed(1)}px)`;
  g.strokeStyle = `rgba(255,190,60,${alpha})`;
  g.fillStyle = g.strokeStyle;
  g.lineWidth = Math.max(4, blurPx);
  g.beginPath();
  g.moveTo(cx, yAx);
  g.lineTo(cx, yTip);
  g.stroke();
  g.beginPath();
  g.moveTo(cx, yTip + 4);
  g.lineTo(cx - 10, yTip - 12);
  g.lineTo(cx + 10, yTip - 12);
  g.closePath();
  g.fill();
  g.restore();
}

export { homeOf };
