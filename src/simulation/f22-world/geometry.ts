/**
 * Geometría física de F22 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física, las colisiones y el dibujo: la escena 3D lee estas MISMAS
 * medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A: fuente de corriente continua (perilla, salida, polaridad, bornes y paro de emergencia) y amperímetro.
 * - B: balanza de 0,01 g con el portaimanes sobre el platillo (dos polos con un entrehierro de 1 cm a lo largo de y:
 *   B horizontal a lo largo de y); soporte en T detrás con su brazo y el portaplacas, que baja la placa al entrehierro
 *   con su tramo inferior a lo largo de x; gradilla de placas, caja de imanes y regla delante.
 * - Teslámetro con la sonda Hall (en su pinza, en el entrehierro de la balanza o en el del electroimán) y termómetro IR.
 * - C/D: electroimán con las caras polares a los lados (B a lo largo de x, entrehierro de 14 cm), goniómetro con traba y
 *   sensor de fuerza y torque en el eje vertical, que sostiene la varilla recta o la espira de 20 vueltas; control del
 *   campo, pantalla del sensor y soporte de piezas.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f22-contacts`).
 */
import type { F22World, PlateId } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const PLATE_IDS: PlateId[] = ['p1', 'p2', 'p3', 'p4', 'p6', 'p8'];
/** Largo nominal del tramo inferior de cada placa (cm). */
export const PLATE_CM: Record<PlateId, number> = { p1: 1, p2: 2, p3: 3, p4: 4, p6: 6, p8: 8 };

export const GEOF22 = {
  source: { x0: 20, x1: 56, y0: 30, y1: 52, h: 16, knob: { x: 46, z: 10, r: 2.2 }, estop: { x: 50, y: 46, r: 2, h: 1.6 } },
  ammeter: { x0: 62, x1: 80, y0: 32, y1: 48, h: 9 },
  balance: { x0: 110, x1: 140, y0: 16, y1: 40, h: 8, panR: 8, panH: 0.6 },
  /** Portaimanes: base, polos (a lo largo de y, entrehierro y0g–y1g), centro del entrehierro. */
  yoke: { x0: 119, x1: 131, y0: 23, y1: 33, z0: 8.6, z1: 9.6, poleX0: 122.5, poleX1: 127.5, poleZ1: 12.6, gapY0: 27.5, gapY1: 28.5 },
  gap: { x: 125, y: 28, z: 11.1 },
  /** Soporte en T: base, varilla, brazo, portaplacas. Placa de 4 cm de alto que cuelga del portaplacas; conductor 0,25 cm sobre su borde. */
  stand: { x0: 115, x1: 135, y0: 46, y1: 58, h: 1.5, rodY: 52, rodR: 0.7, rodH: 40, armH: 1.2, holderHalf: 4, holderH: 1.6, zMax: 34, dyMax: 1.2 },
  plate: { h: 4, t: 0.16, wire: 0.25 },
  rack: { x0: 146, x1: 170, y0: 44, y1: 58, h: 5 },
  magbox: { x0: 146, x1: 162, y0: 6, y1: 16, h: 3 },
  ruler: { x0: 104, x1: 144, y0: 4, y1: 8, h: 0.4 },
  tesla: { x0: 176, x1: 196, y0: 40, y1: 54, h: 8 },
  thermo: { x0: 200, x1: 210, y0: 8, y1: 14, h: 4 },
  /** Electroimán: bobinas, caras polares (B a lo largo de x), base, centro del entrehierro. */
  em: { base: [260, 340, 20, 48, 0, 2] as Box, coilL: [262, 284, 22, 46, 2, 30] as Box, poleL: [284, 293, 26, 42, 8, 24] as Box, poleR: [307, 316, 26, 42, 8, 24] as Box, coilR: [316, 338, 22, 46, 2, 30] as Box },
  emGap: { x: 300, y: 34, z: 16 },
  /** Goniómetro (dial, traba, bornes), celda del sensor y eje. */
  stage: { dial: [295, 305, 29, 39, 2, 6] as Box, lock: [298, 302, 26.5, 29, 3, 5] as Box, jacks: [302.5, 305.5, 27, 29, 2, 4] as Box, cell: [297, 303, 31, 37, 6, 9] as Box, shaft: [299.6, 300.4, 33.6, 34.4, 9, 16] as Box },
  rod: { half: 5, r: 0.3 },
  loop: { half: 5, t: 0.3 },
  fieldctl: { x0: 344, x1: 362, y0: 40, y1: 54, h: 12 },
  fdisp: { x0: 366, x1: 384, y0: 40, y1: 54, h: 10 },
  mountrack: { x0: 344, x1: 372, y0: 6, y1: 20, h: 4 },
};

const G = GEOF22;

// ─────────────────────────── Posiciones derivadas del estado ───────────────────────────

/** z del conductor de la placa (cm) con el brazo a `armZ`. */
export const wireZ = (armZ: number) => armZ - G.stand.holderH - G.plate.h + G.plate.wire;
/** Altura del brazo con el conductor en el centro del entrehierro (cm). */
export const ARM_CENTER = G.gap.z - G.plate.wire + G.plate.h + G.stand.holderH;
/** Corrimiento lateral máximo con que la placa pasa por el entrehierro sin tocar (cm) y con que todavía entra rozando. */
export const DY_FREE = (G.yoke.gapY1 - G.yoke.gapY0) / 2 - G.plate.t / 2;
export const DY_RUB = 0.6;

/** Borde inferior de la placa (cm). */
export const plateBottom = (w: F22World) => w.stand.armZ - G.stand.holderH - G.plate.h + w.stand.slip;

/** La placa está (al menos en parte) por debajo de la cara superior de los polos: dentro del entrehierro. */
export const plateInGap = (w: F22World) => !!w.stand.plate && plateBottom(w) < G.yoke.poleZ1 - 1e-6;

/** Corrimiento lateral de la placa dibujada (cm): dentro del entrehierro queda contra el polo si roza. */
export function plateDy(w: F22World): number {
  const dy = w.stand.dy;
  if (!plateInGap(w)) return dy;
  return Math.max(-DY_FREE, Math.min(DY_FREE, dy));
}

/** Altura mínima del brazo (cm): la placa no atraviesa la base del portaimanes ni los polos. */
export function armMin(w: F22World): number {
  const s = w.stand;
  const base = G.stand.holderH + (s.plate ? G.plate.h : 0);
  // Desalineada más allá del roce, la placa se apoya en la cara superior de un polo.
  const floor = s.plate && Math.abs(s.dy) > DY_RUB ? G.yoke.poleZ1 : s.plate ? G.yoke.z1 : G.yoke.poleZ1;
  return floor + base;
}

// ─────────────────────────── Cajas de colisión ───────────────────────────

/** Caja que encierra la varilla o la espira girada θ (°) alrededor del eje vertical del goniómetro. */
export function mountBox(w: F22World): Box | null {
  const s = w.stage;
  if (!s.mount) return null;
  const th = (s.theta * Math.PI) / 180;
  const c = G.emGap;
  if (s.mount === 'rod') {
    const hx = G.rod.half * Math.abs(Math.cos(th)) + G.rod.r;
    const hy = G.rod.half * Math.abs(Math.sin(th)) + G.rod.r;
    return [c.x - hx, c.x + hx, c.y - hy, c.y + hy, c.z - G.rod.r, c.z + G.rod.r];
  }
  // Espira: la normal forma θ con B (x); su plano contiene z y la dirección (−sen θ, cos θ).
  const hx = G.loop.half * Math.abs(Math.sin(th)) + G.loop.t;
  const hy = G.loop.half * Math.abs(Math.cos(th)) + G.loop.t;
  return [c.x - hx, c.x + hx, c.y - hy, c.y + hy, c.z - G.loop.half, c.z + G.loop.half];
}

/** Caja de la placa colgada del portaplacas. */
export function plateBox(w: F22World): Box | null {
  const s = w.stand;
  if (!s.plate) return null;
  const L = w.plates[s.plate];
  const y = G.gap.y + plateDy(w);
  const z0 = plateBottom(w);
  return [G.gap.x - (L + 1) / 2, G.gap.x + (L + 1) / 2, y - G.plate.t / 2, y + G.plate.t / 2, z0, z0 + G.plate.h];
}

/** Partes rígidas del montaje en el estado actual. */
export function solidsF22(w: F22World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  // Fuente, paro de emergencia y amperímetro.
  const S = G.source;
  add('source01', 'body', [S.x0, S.x1, S.y0, S.y1, 0, S.h]);
  add('source01', 'estop', [S.estop.x - S.estop.r, S.estop.x + S.estop.r, S.estop.y - S.estop.r, S.estop.y + S.estop.r, S.h, S.h + S.estop.h]);
  const A = G.ammeter;
  add('ammeter01', 'body', [A.x0, A.x1, A.y0, A.y1, 0, A.h]);
  // Balanza, platillo, portaimanes con sus polos.
  const B = G.balance;
  add('balance01', 'body', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  const pcx = (B.x0 + B.x1) / 2;
  const pcy = (B.y0 + B.y1) / 2;
  add('balance01', 'pan', [pcx - B.panR, pcx + B.panR, pcy - B.panR, pcy + B.panR, B.h, B.h + B.panH]);
  const Y = G.yoke;
  add('magnets01', 'base', [Y.x0, Y.x1, Y.y0, Y.y1, Y.z0, Y.z1]);
  add('magnets01', 'poleF', [Y.poleX0, Y.poleX1, Y.y0, Y.gapY0, Y.z1, Y.poleZ1]);
  add('magnets01', 'poleB', [Y.poleX0, Y.poleX1, Y.gapY1, Y.y1, Y.z1, Y.poleZ1]);
  // Soporte en T: base, varilla, brazo y portaplacas (se corren con dy y con la altura del brazo).
  const T = G.stand;
  const st = w.stand;
  const dy = st.dy;
  add('stand01', 'base', [T.x0, T.x1, T.y0 + dy, T.y1 + dy, 0, T.h]);
  add('stand01', 'rod', [G.gap.x - T.rodR, G.gap.x + T.rodR, T.rodY + dy - T.rodR, T.rodY + dy + T.rodR, T.h, T.rodH]);
  const hy = G.gap.y + plateDy(w);
  add('stand01', 'arm', [G.gap.x - 0.7, G.gap.x + 0.7, hy + 0.6, T.rodY + dy - T.rodR, st.armZ, st.armZ + T.armH]);
  add('stand01', 'holder', [G.gap.x - T.holderHalf, G.gap.x + T.holderHalf, hy - 0.6, hy + 0.6, st.armZ - T.holderH + st.slip * 0, st.armZ]);
  const pb = plateBox(w);
  if (pb) add('plate01', 'plate', pb);
  // Gradilla con las placas guardadas.
  const R = G.rack;
  add('rack01', 'body', [R.x0, R.x1, R.y0, R.y1, 0, R.h]);
  PLATE_IDS.forEach((p, k) => {
    if (st.plate === p) return;
    const x = R.x0 + 2 + k * 4;
    const L = w.plates[p];
    add('rack01', `slot${p}`, [x, x + 0.3, R.y0 + 1, R.y0 + 1 + Math.min(12, L + 1), R.h, R.h + G.plate.h]);
  });
  const Mb = G.magbox;
  add('magbox01', 'body', [Mb.x0, Mb.x1, Mb.y0, Mb.y1, 0, Mb.h]);
  const Ru = G.ruler;
  add('ruler01', 'scale', [Ru.x0, Ru.x1, Ru.y0, Ru.y1, 0, Ru.h]);
  // Teslámetro y sonda Hall.
  const Te = G.tesla;
  add('tesla01', 'body', [Te.x0, Te.x1, Te.y0, Te.y1, 0, Te.h]);
  const p = w.probe;
  if (p.at === 'rest') {
    add('probe01', 'wand', [Te.x0 + 2, Te.x1 - 2, Te.y0 + 6, Te.y0 + 8, Te.h, Te.h + 1]);
  } else if (p.at === 'gap') {
    const g = G.gap;
    add('probe01', 'tip', [g.x - 3, g.x + 6, g.y - 0.05, g.y + 0.05, g.z - 0.2, g.z + 0.2]);
    add('probe01', 'wand', [g.x + 6, g.x + 22, g.y - 0.6, g.y + 0.6, g.z - 0.5, g.z + 0.5]);
  } else {
    const c = G.emGap;
    add('probe01', 'tip', [c.x - 0.4, c.x + 0.4, c.y - 8, c.y - 5.6, c.z - 0.2, c.z + 0.2]);
    add('probe01', 'wand', [c.x - 0.6, c.x + 0.6, c.y - 22, c.y - 8, c.z - 0.4, c.z + 0.4]);
  }
  const Th = G.thermo;
  add('thermo01', 'body', [Th.x0, Th.x1, Th.y0, Th.y1, 0, Th.h]);
  // Electroimán.
  const E = G.em;
  add('em01', 'base', E.base);
  add('em01', 'coilL', E.coilL);
  add('em01', 'poleL', E.poleL);
  add('em01', 'poleR', E.poleR);
  add('em01', 'coilR', E.coilR);
  // Goniómetro, sensor y eje.
  const Sg = G.stage;
  add('stage01', 'dial', Sg.dial);
  add('stage01', 'lock', Sg.lock);
  add('stage01', 'jacks', Sg.jacks);
  add('fsensor01', 'cell', Sg.cell);
  add('stage01', 'shaft', Sg.shaft);
  const mb = mountBox(w);
  const Mr = G.mountrack;
  add('mountrack01', 'body', [Mr.x0, Mr.x1, Mr.y0, Mr.y1, 0, Mr.h]);
  if (w.stage.mount === 'rod' && mb) add('rod01', 'rod', mb);
  else add('rod01', 'rod', [Mr.x0 + 2, Mr.x0 + 12, Mr.y0 + 3, Mr.y0 + 3.6, Mr.h, Mr.h + 0.6]);
  if (w.stage.mount === 'loop' && mb) add('loop01', 'loop', mb);
  else add('loop01', 'loop', [Mr.x0 + 15, Mr.x0 + 25.6, Mr.y0 + 2, Mr.y0 + 12.6, Mr.h, Mr.h + 0.6]);
  // Control del campo y pantalla del sensor.
  const F = G.fieldctl;
  add('fieldctl01', 'body', [F.x0, F.x1, F.y0, F.y1, 0, F.h]);
  const Fd = G.fdisp;
  add('fsensor01', 'display', [Fd.x0, Fd.x1, Fd.y0, Fd.y1, 0, Fd.h]);
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enhebran por diseño. */
const ALLOWED = new Set<string>([
  'stand01:holder|plate01:plate', 'stand01:arm|stand01:holder', 'rod01:rod|stage01:shaft', 'loop01:loop|stage01:shaft', 'probe01:wand|tesla01:body',
]);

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
export function overlapsF22(w: F22World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF22(w).sort((p, q) => p.b[0] - q.b[0]);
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
