/**
 * Geometría física de F23 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física, las colisiones y el dibujo: la escena 3D lee estas MISMAS
 * medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - Carril de aluminio de x 60 a 320 (viga a 8,6–9,4 cm, sobre dos postes y dos bloques de tope con amortiguador). El
 *   eje del imán va a y = 20, z = 12 cm; la cinta del codificador corre por el costado de la viga.
 * - Carro (trineo de 12 cm) con el imán cilíndrico de Ø 2,5 × 5 cm en su cuna, clip protector y cabezal del codificador.
 * - Asiento central (placa ranurada x 168–212): la bobina hueca se monta alrededor del carril; el devanado (r 3,8–5,8,
 *   largo 6 cm) deja pasar el trineo por dentro. Asiento del extremo (x 323–337) detrás del tope derecho.
 * - Portabobinas atrás a la derecha con las tres bobinas, estuche del imán; registrador, caja de carga y óhmetro atrás a
 *   la izquierda, puntas del voltímetro delante del registrador.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f23-contacts`).
 */
import type { CoilId, F23World, SeatId } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF23 = {
  axisY: 20,
  axisZ: 12,
  rail: { x0: 60, x1: 320, y0: 19, y1: 21, z0: 8.6, z1: 9.4, posts: [120, 260], postW: 2, stripY1: 21.3 },
  blockL: { x0: 54, x1: 60, y0: 14, y1: 26, h: 9.4 },
  blockR: { x0: 320, x1: 322, y0: 14, y1: 26, h: 9.4 },
  bumper: 1,
  /** Trineo: medio largo, medio ancho, z de la base y de la cuna; cabezal del codificador. */
  cart: { half: 6, halfW: 1.4, z0: 9.4, z1: 10.75, head: { half: 1.5, y0: 21.4, y1: 22.4, z0: 8.4, z1: 10.4 }, clipHalf: 0.6, clipT: 0.35 },
  magnet: { len: 5, r: 1.25 },
  /** Devanado de las bobinas (cm) y pie. */
  coil: { r1: 3.8, r2: 5.8, len: 6, foot: { half: 3, y0: 15, y1: 25, h: 3.2 }, term: { h: 1.2, w: 1 } },
  /** Asientos: centro de la bobina sin corrimiento, placa y perilla del tornillo; rango del corrimiento (cm). */
  seats: {
    mid: { x: 190, plate: { x0: 168, x1: 212, y0: 12, y1: 28, h: 3 }, knob: { x0: 188, x1: 192, y0: 9, y1: 12, h: 3.5 }, slide: 18 },
    end: { x: 330, plate: { x0: 323, x1: 337, y0: 12, y1: 28, h: 3 }, knob: { x0: 328, x1: 332, y0: 9, y1: 12, h: 3.5 }, slide: 0 },
  } as Record<SeatId, { x: number; plate: { x0: number; x1: number; y0: number; y1: number; h: number }; knob: { x0: number; x1: number; y0: number; y1: number; h: number }; slide: number }>,
  rack: { x0: 205, x1: 295, y0: 40, y1: 56, h: 2, slots: { coilA: 220, coilB: 250, coilC: 280 } as Record<CoilId, number>, y: 48 },
  magnetCase: { x0: 302, x1: 314, y0: 44, y1: 52, h: 3 },
  logger: { x0: 60, x1: 100, y0: 38, y1: 58, h: 24 },
  load: { x0: 110, x1: 140, y0: 40, y1: 56, h: 10 },
  ohmmeter: { x0: 150, x1: 172, y0: 40, y1: 56, h: 6 },
  /** Puntas sueltas (pinzas roja y negra) delante del registrador. */
  probes: { red: { x0: 102, x1: 106, y0: 30, y1: 33 }, black: { x0: 107, x1: 111, y0: 30, y1: 33 }, h: 1.5 },
};

const G = GEOF23;

/** Recorrido del centro del imán (cm de la mesada) entre los topes. */
export const CART_MIN = G.rail.x0 + G.bumper + G.cart.half;
export const CART_MAX = G.rail.x1 - G.bumper - G.cart.half;

/** Centro de una bobina en la sala (x, y, z en cm) según su lugar. */
export function coilCenter(w: F23World, id: CoilId): { x: number; y: number; z: number } {
  const c = w.coils[id];
  if (c.at === 'mid' || c.at === 'end') return { x: G.seats[c.at].x + c.offsetCm, y: G.axisY, z: G.axisZ };
  const o = w.objects[id];
  if (c.at === 'hand' && o) return { x: o.pose.x, y: o.pose.y, z: o.pose.z + G.coil.foot.h + G.coil.r2 };
  return { x: G.rack.slots[id], y: G.rack.y, z: G.rack.h + G.coil.foot.h + G.coil.r2 };
}

/** Bobina montada en un asiento (o null). */
export const coilAt = (w: F23World, seat: SeatId): CoilId | null =>
  ((['coilA', 'coilB', 'coilC'] as CoilId[]).find((c) => w.coils[c].at === seat) ?? null);

/** Lugar de un borne de una bobina (cm de la sala). */
export function terminalPoint(w: F23World, id: CoilId, term: 'p' | 'n'): { x: number; y: number; z: number } {
  const c = coilCenter(w, id);
  return { x: c.x + (term === 'p' ? -1.2 : 1.2) * (w.coils[id].reversed ? -1 : 1), y: c.y, z: c.z + G.coil.r2 + G.coil.term.h };
}

/** Lectura del codificador (cm): posición del imán desde el tope izquierdo con el sentido declarado. */
export const encoderCm = (w: F23World, xCm = w.cart.xCm) => (xCm - CART_MIN) * w.encoder.dir;

// ─────────────────────────── Cajas de colisión ───────────────────────────

/** Cajas del devanado (anillo en cuatro tramos, núcleo si es maciza), pie y bornes de una bobina centrada en c. */
function coilBoxes(add: (part: string, b: Box) => void, c: { x: number; y: number; z: number }, solid: boolean) {
  const C = G.coil;
  const x0 = c.x - C.len / 2;
  const x1 = c.x + C.len / 2;
  add('top', [x0, x1, c.y - C.r2, c.y + C.r2, c.z + C.r1, c.z + C.r2]);
  add('bottom', [x0, x1, c.y - C.r2, c.y + C.r2, c.z - C.r2, c.z - C.r1]);
  add('front', [x0, x1, c.y - C.r2, c.y - C.r1, c.z - C.r1, c.z + C.r1]);
  add('back', [x0, x1, c.y + C.r1, c.y + C.r2, c.z - C.r1, c.z + C.r1]);
  if (solid) add('core', [x0, x1, c.y - C.r1, c.y + C.r1, c.z - C.r1, c.z + C.r1]);
  const zf = c.z - C.r2;
  add('foot', [c.x - C.foot.half, c.x + C.foot.half, c.y - 5, c.y + 5, zf - C.foot.h, zf]);
  add('termP', [c.x - 1.2 - C.term.w / 2, c.x - 1.2 + C.term.w / 2, c.y - 0.5, c.y + 0.5, c.z + C.r2, c.z + C.r2 + C.term.h]);
  add('termN', [c.x + 1.2 - C.term.w / 2, c.x + 1.2 + C.term.w / 2, c.y - 0.5, c.y + 0.5, c.z + C.r2, c.z + C.r2 + C.term.h]);
}

/** Partes rígidas del montaje en el estado actual. */
export function solidsF23(w: F23World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const R = G.rail;
  // Carril: viga, cinta del codificador, postes y bloques de tope.
  add('rail01', 'beam', [R.x0, R.x1, R.y0, R.y1, R.z0, R.z1]);
  add('encoder01', 'strip', [R.x0, R.x1, R.y1, R.stripY1, R.z0, R.z1]);
  for (const px of R.posts) add('rail01', `post${px}`, [px - R.postW / 2, px + R.postW / 2, R.y0, R.y1, 0, R.z0]);
  const BL = G.blockL;
  const BR = G.blockR;
  add('rail01', 'blockL', [BL.x0, BL.x1, BL.y0, BL.y1, 0, BL.h]);
  add('rail01', 'blockR', [BR.x0, BR.x1, BR.y0, BR.y1, 0, BR.h]);
  // Carro e imán.
  const Ca = G.cart;
  const x = w.cart.xCm;
  add('cart01', 'sled', [x - Ca.half, x + Ca.half, G.axisY - Ca.halfW, G.axisY + Ca.halfW, Ca.z0, Ca.z1]);
  add('cart01', 'head', [x - Ca.head.half, x + Ca.head.half, Ca.head.y0, Ca.head.y1, Ca.head.z0, Ca.head.z1]);
  const M = G.magnet;
  if (w.magnet.on === 'cart') {
    add('magnet01', 'body', [x - M.len / 2, x + M.len / 2, G.axisY - M.r, G.axisY + M.r, G.axisZ - M.r, G.axisZ + M.r]);
    if (w.cart.clip) add('cart01', 'clip', [x - Ca.clipHalf, x + Ca.clipHalf, G.axisY - Ca.halfW, G.axisY + Ca.halfW, G.axisZ + M.r, G.axisZ + M.r + Ca.clipT]);
  } else if (w.magnet.on === 'bench') {
    const Mc = G.magnetCase;
    const cx = (Mc.x0 + Mc.x1) / 2;
    const cy = (Mc.y0 + Mc.y1) / 2;
    add('magnet01', 'body', [cx - M.len / 2, cx + M.len / 2, cy - M.r, cy + M.r, Mc.h, Mc.h + 2 * M.r]);
  } else {
    const o = w.objects.magnet01;
    add('magnet01', 'body', [o.pose.x - M.len / 2, o.pose.x + M.len / 2, o.pose.y - M.r, o.pose.y + M.r, o.pose.z, o.pose.z + 2 * M.r]);
  }
  const Mc = G.magnetCase;
  add('rack01', 'case', [Mc.x0, Mc.x1, Mc.y0, Mc.y1, 0, Mc.h]);
  // Asientos (placa y perilla del tornillo).
  for (const s of ['mid', 'end'] as SeatId[]) {
    const S = G.seats[s];
    add(`stand_${s}`, 'plate', [S.plate.x0, S.plate.x1, S.plate.y0, S.plate.y1, 0, S.plate.h]);
    add(`stand_${s}`, 'knob', [S.knob.x0, S.knob.x1, S.knob.y0, S.knob.y1, 0, S.knob.h]);
  }
  // Bobinas.
  for (const id of ['coilA', 'coilB', 'coilC'] as CoilId[]) coilBoxes((part, b) => add(id, part, b), coilCenter(w, id), w.params.coils[id].solid);
  // Portabobinas, registrador, caja de carga, óhmetro, puntas.
  const Rk = G.rack;
  add('rack01', 'base', [Rk.x0, Rk.x1, Rk.y0, Rk.y1, 0, Rk.h]);
  add('logger01', 'body', [G.logger.x0, G.logger.x1, G.logger.y0, G.logger.y1, 0, G.logger.h]);
  add('load01', 'body', [G.load.x0, G.load.x1, G.load.y0, G.load.y1, 0, G.load.h]);
  add('ohm01', 'body', [G.ohmmeter.x0, G.ohmmeter.x1, G.ohmmeter.y0, G.ohmmeter.y1, 0, G.ohmmeter.h]);
  const P = G.probes;
  for (const pid of ['red', 'black'] as const) {
    if (w.probes[pid].coil) continue;
    const b = P[pid];
    add('probes01', pid, [b.x0, b.x1, b.y0, b.y1, 0, P.h]);
  }
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enhebran por diseño. */
const ALLOWED_PARTS = new Set<string>([
  'foot|plate', 'foot|base', 'body|case',
]);

const key = (a: Solid, b: Solid) => `${a.part}|${b.part}`;
export function allowedContact(a: Solid, b: Solid): boolean {
  if (ALLOWED_PARTS.has(key(a, b)) || ALLOWED_PARTS.has(key(b, a))) return true;
  // La viga y la cinta del codificador atraviesan el pie del tope por diseño (encastre).
  return false;
}

/** Penetración (cm) entre dos cajas: la menor superposición por eje, o 0 si no se tocan. */
export function penetration(a: Box, b: Box): number {
  const ox = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  const oy = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  const oz = Math.min(a[5], b[5]) - Math.max(a[4], b[4]);
  return ox > 0 && oy > 0 && oz > 0 ? Math.min(ox, oy, oz) : 0;
}

/** Interpenetraciones no autorizadas mayores que `tol` (cm) entre piezas de objetos distintos (barrido en x). */
export function overlapsF23(w: F23World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF23(w).sort((p, q) => p.b[0] - q.b[0]);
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
