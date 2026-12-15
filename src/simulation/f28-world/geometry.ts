/**
 * Geometría física de F28 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física, las colisiones y el dibujo: la escena 3D lee estas MISMAS
 * medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - Espectrómetro (izquierda): asiento de la fuente (lámpara de Hg o punta de la fibra) frente a la rendija, colimador
 *   de 48 cm a lo largo de x con el eje a 14 cm, mesa de la red con su perilla y su traba, y el brazo del detector que gira
 *   alrededor del centro de la mesa (ángulo positivo hacia el fondo). El brazo se describe con tramos cortos, así su
 *   caja sigue al brazo girado. Delante a la derecha, el lector del detector y del codificador.
 * - Simulador solar con su fibra (centro, al fondo): abertura al frente, obturador, rueda de perfiles y etiqueta.
 * - Riel óptico (derecha): fuente (lámpara de filamento o panel difusor) con el filamento en el cero de la regla, carro
 *   del luxómetro-radiómetro, tres asientos para polarizadores y filtro; detrás, la fuente de alimentación, la unidad del
 *   luxómetro, la bandeja de los elementos ópticos y el interruptor de las luces de la sala.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f28-contacts`).
 */
import type { F28World, RailSeat } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF28 = {
  /** Eje óptico del espectrómetro (y, z) y centro de la mesa de la red. */
  axisY: 32,
  axisZ: 14,
  table: { cx: 112, cy: 32, r: 8, h: 9, knob: [109, 115, 21.5, 24, 2.5, 7.5] as Box, lock: [116.5, 119.5, 21.5, 24, 1, 4] as Box },
  grating: { half: 4, t: 0.4, z0: 9, z1: 16.5 },
  /** Brazo del detector: radios de los tramos del tubo (cm desde el centro de la mesa), semiancho, alturas; cabezal. */
  arm: { r0: 9, r1: 28, seg: 4.75, hw: 1.6, z0: 12.4, z1: 15.6, head: { r0: 28, r1: 34, hw: 3, z0: 9, z1: 18 }, foot: { r: 22, hw: 1.2, z1: 12.4 } },
  slit: { x0: 38, x1: 42, y0: 28.5, y1: 35.5, h: 18 },
  collimator: { x0: 42, x1: 90, r: 2.4, posts: [50, 78], postW: 4 },
  /** Asiento de la fuente frente a la rendija y lugares a un lado. */
  hg: { seat: [22, 34, 27, 37, 0, 22] as Box, aside: [20, 32, 46, 56, 0, 22] as Box, window: 14 },
  fiber: { seat: [30, 37, 30, 34, 0, 16] as Box, tipZ: 14, hook: [180, 185, 44, 48, 0, 18] as Box },
  readout: { x0: 150, x1: 178, y0: 2, y1: 16, h: 12 },
  solar: { x0: 186, x1: 232, y0: 38, y1: 62, h: 26, aperture: { x: 209, z: 15, r: 5 }, port: { x: 196, z: 8 } },
  /** Riel: viga, cero de la regla (filamento) en x = 262, regla de 160 cm. */
  rail: { x0: 248, x1: 430, y0: 17, y1: 23, h: 4, zero: 262, axisZ: 14, y: 20 },
  bulb: { housing: [258, 266, 15, 25, 9, 19] as Box, post: [259, 265, 18, 22, 4, 9] as Box, aside: [252, 262, 44, 56, 0, 10] as Box },
  panel: { housing: [256, 262, 12.5, 27.5, 6.5, 21.5] as Box, post: [257, 261, 18, 22, 4, 6.5] as Box, aside: [252, 262, 28, 42, 0, 15] as Box },
  /** Carro del sensor (respecto del índice, que es la cara del cabezal) y cabezal. */
  sensor: { carBack: 3, carFront: 2, carZ1: 7, postZ1: 10.5, headD: 3, y0: 16.5, y1: 23.5, z0: 10.5, z1: 17.5, capT: 0.8 },
  cap: { aside: [312, 318, 30, 36, 0, 2] as Box },
  /** Asientos de los elementos ópticos (cm desde el filamento) y forma de cada soporte. */
  seats: { p1: 14, p2: 22, f: 30 } as Record<RailSeat, number>,
  optic: { baseHalf: 1.5, baseZ1: 6, frameHalf: 0.6, y0: 13, y1: 27, z0: 7, z1: 21 },
  tray: { x0: 345, x1: 395, y0: 44, y1: 58, h: 3, slots: { pol1: 353, pol2: 369, filter01: 385 } as Record<string, number> },
  supply: { x0: 270, x1: 300, y0: 44, y1: 60, h: 14 },
  luxmeter: { x0: 306, x1: 336, y0: 44, y1: 60, h: 10 },
  lights: { x0: 446, x1: 458, y0: 57, y1: 63, h: 16 },
};

const G = GEOF28;
const DEG = Math.PI / 180;

// ─────────────────────────── Posiciones derivadas del estado ───────────────────────────

/** x de la sala de una posición de la regla del riel (cm desde el filamento). */
export const railX = (cm: number) => G.rail.zero + cm;
/** Punto del brazo a radio r (cm) para el ángulo verdadero del brazo. */
export function armPoint(w: F28World, r: number): { x: number; y: number } {
  const a = w.spectro.armDeg * DEG;
  return { x: G.table.cx + r * Math.cos(a), y: G.table.cy + r * Math.sin(a) };
}
/** Caja de un tramo del brazo entre los radios a y b con semiancho hw (AABB del tramo girado). */
function armBox(w: F28World, a: number, b: number, hw: number, z0: number, z1: number): Box {
  const th = w.spectro.armDeg * DEG;
  const c = Math.abs(Math.cos(th));
  const s = Math.abs(Math.sin(th));
  const p = armPoint(w, (a + b) / 2);
  const L = (b - a) / 2;
  const ex = c * L + s * hw;
  const ey = s * L + c * hw;
  return [p.x - ex, p.x + ex, p.y - ey, p.y + ey, z0, z1];
}

/** Posición x de la sala del frente del cabezal (índice) del sensor. */
export const sensorX = (w: F28World) => railX(w.rail.sensorCm);

/** Centro de la abertura del simulador solar (cm de la sala) y su normal (hacia −y). */
export const solarAperture = () => ({ x: G.solar.aperture.x, y: G.solar.y0, z: G.solar.aperture.z });

// ─────────────────────────── Cajas de colisión ───────────────────────────

const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];

/** Caja de un soporte óptico en el riel (seat) o en la bandeja. */
export function opticBoxes(w: F28World, id: 'pol1' | 'pol2' | 'filter01'): { base: Box; frame: Box } {
  const O = G.optic;
  const seat = id === 'filter01' ? w.filter.seat : w.pols[id].seat;
  if (seat) {
    const cx = railX(G.seats[seat]);
    return {
      base: [cx - O.baseHalf, cx + O.baseHalf, G.rail.y0 - 1, G.rail.y1 + 1, G.rail.h, O.baseZ1],
      frame: [cx - O.frameHalf, cx + O.frameHalf, O.y0, O.y1, O.z0, O.z1],
    };
  }
  const cx = G.tray.slots[id];
  const T = G.tray;
  return {
    base: [cx - O.baseHalf, cx + O.baseHalf, T.y0 + 3, T.y1 - 3, T.h, T.h + 2],
    frame: [cx - O.frameHalf, cx + O.frameHalf, T.y0, T.y1, T.h + 3, T.h + 3 + (O.z1 - O.z0)],
  };
}

/** Partes rígidas del montaje en el estado actual. */
export function solidsF28(w: F28World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const sp = w.spectro;
  // Fuente del espectrómetro: lámpara de Hg (asiento o a un lado) y punta de la fibra (asiento o gancho).
  const H = w.hg.seated ? G.hg.seat : G.hg.aside;
  add('hglamp01', 'base', [H[0], H[1], H[2], H[3], 0, 3]);
  add('hglamp01', 'housing', [H[0] + 2, H[1] - 2, H[2] + 1, H[3] - 1, 3, H[5]]);
  if (w.solar.fiberSeated) {
    const F = G.fiber.seat;
    add('fiber01', 'stand', [F[0] + 2, F[1] - 2, F[2] + 1, F[3] - 1, 0, G.fiber.tipZ - 2]);
    add('fiber01', 'tip', [F[0], F[1], F[2], F[3], G.fiber.tipZ - 2, G.fiber.tipZ + 2]);
  } else {
    const K = G.fiber.hook;
    add('fiber01', 'stand', [K[0], K[1], K[2], K[3], 0, K[5] - 4]);
    add('fiber01', 'tip', [K[0] - 1, K[1], K[2] - 0.5, K[3] + 0.5, K[5] - 4, K[5]]);
  }
  // Rendija y colimador.
  const S = G.slit;
  add('slit01', 'stand', [S.x0, S.x1, S.y0, S.y1, 0, 10]);
  add('slit01', 'plate', [S.x0 + 1, S.x1, S.y0, S.y1, 10, S.h]);
  add('slit01', 'knob', [S.x0 + 0.5, S.x1 - 0.5, G.axisY - 1.5, G.axisY + 1.5, S.h, S.h + 2.5]);
  const C = G.collimator;
  add('collimator01', 'tube', [C.x0, C.x1, G.axisY - C.r, G.axisY + C.r, G.axisZ - C.r, G.axisZ + C.r]);
  for (const px of C.posts) add('collimator01', `post${px}`, [px, px + C.postW, G.axisY - 2, G.axisY + 2, 0, G.axisZ - C.r]);
  // Mesa de la red, red, perilla y traba.
  const T = G.table;
  add('grating01', 'table', [T.cx - T.r, T.cx + T.r, T.cy - T.r, T.cy + T.r, 0, T.h]);
  const gr = G.grating;
  const ga = sp.tableDeg * DEG;
  const gx = Math.abs(Math.sin(ga)) * gr.half + Math.abs(Math.cos(ga)) * gr.t / 2;
  const gy = Math.abs(Math.cos(ga)) * gr.half + Math.abs(Math.sin(ga)) * gr.t / 2;
  add('grating01', 'grating', [T.cx - gx, T.cx + gx, T.cy - gy, T.cy + gy, gr.z0, gr.z1]);
  add('grating01', 'knob', T.knob);
  add('grating01', 'lock', T.lock);
  // Brazo del detector: tramos del tubo, pie y cabezal.
  const A = G.arm;
  for (let r = A.r0, i = 0; r < A.r1 - 1e-9; r += A.seg, i++) add('arm01', `tube${i}`, armBox(w, r, Math.min(A.r1, r + A.seg), A.hw, A.z0, A.z1));
  add('arm01', 'foot', armBox(w, A.foot.r - A.foot.hw, A.foot.r + A.foot.hw, A.foot.hw, 0, A.foot.z1));
  add('arm01', 'head', armBox(w, A.head.r0, A.head.r1, A.head.hw, A.head.z0, A.head.z1));
  // Lector del detector y codificador.
  const R = G.readout;
  add('readout01', 'body', [R.x0, R.x1, R.y0, R.y1, 0, R.h]);
  // Simulador solar.
  const So = G.solar;
  add('solar01', 'body', [So.x0, So.x1, So.y0, So.y1, 0, So.h]);
  // Riel, fuente montada y la otra a un lado.
  const Rl = G.rail;
  add('rail01', 'beam', [Rl.x0, Rl.x1, Rl.y0, Rl.y1, 0, Rl.h]);
  const bulbOn = w.rail.source === 'bulb';
  if (bulbOn) {
    add('bulb01', 'post', G.bulb.post);
    add('bulb01', 'housing', G.bulb.housing);
    const P = G.panel.aside;
    add('panel01', 'housing', P);
  } else {
    add('panel01', 'post', G.panel.post);
    add('panel01', 'housing', G.panel.housing);
    add('bulb01', 'housing', G.bulb.aside);
  }
  // Sensor: carro, poste, cabezal (y la tapa de oscuridad si está puesta).
  const Sn = G.sensor;
  const sx = sensorX(w);
  add('luxhead01', 'carriage', [sx - Sn.carBack, sx + Sn.carFront, Rl.y0 - 0.5, Rl.y1 + 0.5, Rl.h, Sn.carZ1]);
  add('luxhead01', 'post', [sx - 0.8, sx + 0.8, Rl.y - 0.8, Rl.y + 0.8, Sn.carZ1, Sn.z0]);
  add('luxhead01', 'head', [sx, sx + Sn.headD, Sn.y0, Sn.y1, Sn.z0, Sn.z1]);
  if (w.lux.capOn) add('cap01', 'cap', [sx - Sn.capT, sx, Sn.y0, Sn.y1, Sn.z0, Sn.z1]);
  else add('cap01', 'cap', G.cap.aside);
  // Elementos ópticos y bandeja.
  const Tr = G.tray;
  add('tray01', 'tray', [Tr.x0, Tr.x1, Tr.y0, Tr.y1, 0, Tr.h]);
  for (const id of ['pol1', 'pol2', 'filter01'] as const) {
    const b = opticBoxes(w, id);
    add(id, 'base', b.base);
    add(id, 'frame', b.frame);
  }
  // Fuente de alimentación, luxómetro, interruptor de luces.
  const Su = G.supply;
  add('supply01', 'body', [Su.x0, Su.x1, Su.y0, Su.y1, 0, Su.h]);
  const Lx = G.luxmeter;
  add('lux01', 'body', [Lx.x0, Lx.x1, Lx.y0, Lx.y1, 0, Lx.h]);
  const Li = G.lights;
  add('lights01', 'body', [Li.x0, Li.x1, Li.y0, Li.y1, 0, Li.h]);
  void box;
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan por diseño (la bandeja sostiene los elementos guardados). */
const ALLOWED = new Set<string>(['tray01:tray|pol1:base', 'tray01:tray|pol2:base', 'tray01:tray|filter01:base']);

const key = (a: Solid, b: Solid) => `${a.obj}:${a.part}|${b.obj}:${b.part}`;
export const allowedContact = (a: Solid, b: Solid) => ALLOWED.has(key(a, b)) || ALLOWED.has(key(b, a));

/** Penetración (cm) entre dos cajas: la menor superposición por eje, o 0 si no se tocan. */
export function penetration(a: Box, b: Box): number {
  const ox = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  const oy = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  const oz = Math.min(a[5], b[5]) - Math.max(a[4], b[4]);
  return ox > 0 && oy > 0 && oz > 0 ? Math.min(ox, oy, oz) : 0;
}

/** Interpenetraciones no autorizadas mayores que `tol` (cm) entre piezas de objetos distintos (barrido en x). */
export function overlapsF28(w: F28World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF28(w).sort((p, q) => p.b[0] - q.b[0]);
  const out: Array<{ a: string; b: string; depth: number }> = [];
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length && s[j].b[0] < s[i].b[1]; j++) {
      if (s[i].obj === s[j].obj || allowedContact(s[i], s[j])) continue;
      const d = penetration(s[i].b, s[j].b);
      if (d > tol) out.push({ a: `${s[i].obj}:${s[i].part}`, b: `${s[j].obj}:${s[j].part}`, depth: Math.round(d * 1000) / 1000 });
    }
  }
  return out;
}

/** Límites del índice del sensor en el riel según lo que haya montado (fuente y elementos en sus asientos). */
export function sensorLimits(w: F28World): { min: number; max: number; blocker: string | null } {
  const Sn = G.sensor;
  let min = w.rail.source === 'bulb' ? G.bulb.housing[1] - G.rail.zero + (w.lux.capOn ? Sn.capT : 0) + 0.2 : 0.2 + (w.lux.capOn ? Sn.capT : 0);
  min = Math.max(min, w.params.rail.minCm);
  let blocker: string | null = null;
  for (const id of ['pol1', 'pol2', 'filter01'] as const) {
    const seat = id === 'filter01' ? w.filter.seat : w.pols[id].seat;
    if (!seat) continue;
    // El carro (que se extiende detrás del índice) no puede pasar sobre la base del soporte.
    const lim = G.seats[seat] + G.optic.baseHalf + Sn.carBack + 0.2;
    if (lim > min) {
      min = lim;
      blocker = id;
    }
  }
  return { min, max: w.params.rail.maxCm, blocker };
}
