/**
 * Geometría física de F21 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física (dónde se evalúa el campo), las colisiones y el dibujo: la
 * escena 3D lee estas MISMAS medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A: brújula horizontal en la mesada (izquierda) y bandeja de imanes con sus armaduras.
 * - B/C: tablero de 48 × 48 cm con cuadrícula de 40 × 40 cm sobre cuatro patas niveladoras; pórtico X/Y con el carro
 *   y la sonda Hall 1 vertical (punta sensible a la altura del centro del imán).
 * - D: inclinómetro (brújula de inclinación) con su anillo giratorio y el selector de sitio del docente; teslámetro.
 * - E: marco cuadrado aislante de 20 cm de lado (plano vertical, eje hacia el fondo = +y) sobre su base con bornes y
 *   contador de vueltas; sonda Hall 2 en un soporte que corre por el eje; carrete de alambre esmaltado; termopar con su
 *   lector; amperímetro, inversor de doble polo y fuente DC.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f21-contacts`).
 */
import type { F21World, ProbeId } from './types';
import type { V3 } from '../models/f21/equations';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF21 = {
  compass: { homeX: 30, homeY: 20, w: 8, h: 2.5, needleZ: 1.8 },
  tray: { x0: 50, x1: 86, y0: 40, y1: 56, h: 2, slotX: 68, slotY: 48 },
  /** Tablero (centro, lado, alto de las patas y espesor), cuadrícula útil ±20 cm. */
  grid: { cx: 170, cy: 32, half: 24, feetH: 3, t: 1.5, lim: 20, foot: 3 },
  /** Pórtico: rieles a lo largo de x (frente y fondo), puente que corre en x, carro que corre en y. */
  gantry: { x0: 142, x1: 198, front: [4, 6] as [number, number], back: [58, 60] as [number, number], railZ0: 8, railZ1: 10, post: 2, bridgeW: 3, bridgeZ0: 10, bridgeZ1: 12, carHalf: 2, carZ1: 15 },
  /** Sonda: medio ancho del vástago, holgura de la punta sobre el tablero, radio de la funda. */
  probe: { half: 0.4, tipGap: 0.3, sleeveR: 0.9, sleeveH: 3.2 },
  magnet: { len: 4, w: 1.5, h: 1.5 },
  iron: { len: 8, w: 4, h: 4, homeX: 525, homeY: 50 },
  dip: { x: 285, y: 30, baseR: 7, baseH: 2, ringR: 7, ringW: 1.2, needleZ: 10, site: { x0: 281, x1: 289, y0: 20, y1: 23, h: 2.5 } },
  tesla: { x0: 220, x1: 252, y0: 40, y1: 58, h: 12 },
  /** Marco de la bobina: centro, lado (cm del recorrido del alambre), perfil del canal, postes, base, bornes. */
  frame: { cx: 390, cy: 30, cz: 18, a: 20, bar: 1.2, posts: [384, 396], base: { x0: 372, x1: 408, y0: 25, y1: 35, h: 3 }, terms: [376, 404] },
  /** Sonda 2: riel delante de la bobina, soporte y vástago horizontal a lo largo del eje (+y); s = 0 en el centro. */
  probe2: { railX0: 386, railX1: 394, railY0: 0.5, railY1: 22.5, railH: 1, holderHalf: 2, holderZ1: 19, stick: 16, sMin: -12, sMax: 6 },
  spool: { x: 430, y: 14, r: 5, h: 6 },
  thermo: { x0: 350, x1: 364, y0: 44, y1: 54, h: 6 },
  ammeter: { x0: 414, x1: 432, y0: 42, y1: 54, h: 9 },
  reverser: { x0: 438, x1: 452, y0: 44, y1: 54, h: 4 },
  supply: { x0: 462, x1: 500, y0: 36, y1: 58, h: 16 },
};

const G = GEOF21;

/** Cara superior del tablero (z, cm). */
export const gridTop = G.grid.feetH + G.grid.t;
/** Altura del plano del mapa: el centro del imán acostado y la punta sensible de la sonda 1. */
export const mapZ = gridTop + G.magnet.h / 2;

/** Coordenadas de la cuadrícula → sala (cm). */
export const gridToRoom = (gx: number, gy: number) => ({ x: G.grid.cx + gx, y: G.grid.cy + gy });

/** Punto sensible de cada sonda (cm de la sala). */
export function probePoint(w: F21World, id: ProbeId): { x: number; y: number; z: number } {
  if (id === 'p1') {
    const r = gridToRoom(w.carriage.gx, w.carriage.gy);
    return { x: r.x, y: r.y, z: mapZ };
  }
  return { x: G.frame.cx, y: G.frame.cy + w.probe2S, z: G.frame.cz };
}

/** Centro de la aguja de la brújula horizontal (cm de la sala). */
export function compassPoint(w: F21World): { x: number; y: number; z: number } {
  const c = w.compass;
  if (c.onGrid) {
    const r = gridToRoom(c.gx, c.gy);
    return { x: r.x, y: r.y, z: gridTop + G.compass.needleZ };
  }
  return { x: G.compass.homeX, y: G.compass.homeY, z: G.compass.needleZ };
}

/** Centro del imán (cm de la sala) y dirección de su norte. En la bandeja queda con su armadura (sin campo exterior). */
export function magnetPose(w: F21World): { x: number; y: number; z: number; deg: number } {
  const m = w.magnet;
  if (m.onGrid) {
    const r = gridToRoom(m.gx, m.gy);
    return { x: r.x, y: r.y, z: mapZ, deg: m.deg };
  }
  return { x: G.tray.slotX, y: G.tray.slotY, z: G.tray.h + G.magnet.h / 2, deg: 0 };
}

/** Centro del bloque de acero (cm de la sala). */
export const ironPoint = (w: F21World) => ({ x: w.iron.x, y: w.iron.y, z: G.iron.h / 2 });

/** Altura de la aguja del inclinómetro. */
export const dipPoint = () => ({ x: G.dip.x, y: G.dip.y, z: G.dip.needleZ });

/**
 * Recorrido del alambre enrollado (m, terna de la sala) como tramos rectos: empieza en la esquina inferior izquierda
 * del marco (junto al borne A) y recorre los lados en el sentido que, con polaridad +, da campo hacia +y en el centro.
 * Cada vuelta se corre `pitch` hacia el fondo (el alambre no se superpone a sí mismo).
 */
export function coilSegments(sides: number, aM: number, pitchM: number): Array<[V3, V3]> {
  const cx = G.frame.cx / 100;
  const cz = G.frame.cz / 100;
  const y0 = G.frame.cy / 100;
  const h = aM / 2;
  const n = Math.max(0, Math.floor(sides));
  // Esquinas (x, z) recorridas: lado izquierdo hacia arriba, superior hacia la derecha, derecho hacia abajo e inferior
  // hacia la izquierda. Vista desde el frente (−y), la corriente gira en sentido horario ⇒ B apunta hacia el fondo (+y).
  const corners: Array<[number, number]> = [[-h, -h], [-h, h], [h, h], [h, -h]];
  const turnN = Math.max(1, Math.ceil(n / 4));
  const out: Array<[V3, V3]> = [];
  for (let k = 0; k < n; k++) {
    const t = Math.floor(k / 4);
    const yy = y0 + (t - (turnN - 1) / 2) * pitchM;
    const a = corners[k % 4];
    const b = corners[(k + 1) % 4];
    out.push([[cx + a[0], yy, cz + a[1]], [cx + b[0], yy, cz + b[1]]]);
  }
  return out;
}

// ─────────────────────────── Cajas de colisión ───────────────────────────

/** Caja que contiene un prisma de largo `l` y ancho `w` girado `deg` en el plano, centrado en (x, y). */
export function rotatedAabb(x: number, y: number, l: number, w: number, deg: number, z0: number, z1: number): Box {
  const c = Math.abs(Math.cos((deg * Math.PI) / 180));
  const s = Math.abs(Math.sin((deg * Math.PI) / 180));
  const hx = (l * c + w * s) / 2;
  const hy = (l * s + w * c) / 2;
  return [x - hx, x + hx, y - hy, y + hy, z0, z1];
}

/** ¿El punto (x, y) cae dentro del rectángulo girado del imán agrandado `pad` (cm)? */
export function insideMagnet(w: F21World, x: number, y: number, pad: number): boolean {
  const m = magnetPose(w);
  if (!w.magnet.onGrid) return false;
  const a = (m.deg * Math.PI) / 180;
  const dx = x - m.x;
  const dy = y - m.y;
  const u = dx * Math.cos(a) + dy * Math.sin(a);
  const v = -dx * Math.sin(a) + dy * Math.cos(a);
  return Math.abs(u) < G.magnet.len / 2 + pad && Math.abs(v) < G.magnet.w / 2 + pad;
}

const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];

/** Partes rígidas del montaje en el estado actual. */
export function solidsF21(w: F21World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  // Brújula: en su lugar de la mesada o sobre el tablero.
  const C = G.compass;
  const cp = compassPoint(w);
  add('compass01', 'body', box(cp.x, cp.y, w.compass.onGrid ? gridTop : 0, C.w, C.w, C.h));
  // Bandeja e imán (en la bandeja o sobre el tablero).
  const T = G.tray;
  add('tray01', 'body', [T.x0, T.x1, T.y0, T.y1, 0, T.h]);
  const mp = magnetPose(w);
  const M = G.magnet;
  add('magnet01', 'bar', w.magnet.onGrid ? rotatedAabb(mp.x, mp.y, M.len, M.w, mp.deg, gridTop, gridTop + M.h) : [mp.x - M.len / 2, mp.x + M.len / 2, mp.y - M.w / 2, mp.y + M.w / 2, T.h, T.h + M.h]);
  // Bloque de acero.
  const I = G.iron;
  add('iron01', 'block', box(w.iron.x, w.iron.y, 0, I.len, I.w, I.h));
  // Tablero, patas, rieles del pórtico, puente, carro y sonda 1.
  const Gr = G.grid;
  add('grid01', 'board', [Gr.cx - Gr.half, Gr.cx + Gr.half, Gr.cy - Gr.half, Gr.cy + Gr.half, Gr.feetH, gridTop]);
  for (const [i, [sx, sy]] of ([[-1, -1], [1, -1], [-1, 1], [1, 1]] as const).entries()) {
    const fx = Gr.cx + sx * (Gr.half - Gr.foot);
    const fy = Gr.cy + sy * (Gr.half - Gr.foot);
    add('grid01', `foot${i}`, box(fx, fy, 0, Gr.foot, Gr.foot, Gr.feetH));
  }
  const Gy = G.gantry;
  for (const [name, [y0, y1]] of [['railF', Gy.front], ['railB', Gy.back]] as const) {
    add('grid01', name, [Gy.x0, Gy.x1, y0, y1, Gy.railZ0, Gy.railZ1]);
    add('grid01', `${name}postL`, [Gy.x0, Gy.x0 + Gy.post, y0, y1, 0, Gy.railZ0]);
    add('grid01', `${name}postR`, [Gy.x1 - Gy.post, Gy.x1, y0, y1, 0, Gy.railZ0]);
  }
  const pp = probePoint(w, 'p1');
  add('probe1', 'bridge', [pp.x - Gy.bridgeW / 2, pp.x + Gy.bridgeW / 2, Gy.front[0], Gy.back[1], Gy.bridgeZ0, Gy.bridgeZ1]);
  add('probe1', 'carriage', [pp.x - Gy.carHalf, pp.x + Gy.carHalf, pp.y - Gy.carHalf, pp.y + Gy.carHalf, Gy.bridgeZ1, Gy.carZ1]);
  const P = G.probe;
  add('probe1', 'stem', [pp.x - P.half, pp.x + P.half, pp.y - P.half, pp.y + P.half, gridTop + P.tipGap, Gy.bridgeZ0]);
  if (w.probes.p1.sleeve) add('probe1', 'sleeve', [pp.x - P.sleeveR, pp.x + P.sleeveR, pp.y - P.sleeveR, pp.y + P.sleeveR, gridTop + P.tipGap, gridTop + P.tipGap + P.sleeveH]);
  // Inclinómetro (base, anillo que gira y selector de sitio).
  const D = G.dip;
  add('dip01', 'base', [D.x - D.baseR, D.x + D.baseR, D.y - D.baseR, D.y + D.baseR, 0, D.baseH]);
  add('dip01', 'ring', rotatedAabb(D.x, D.y, D.ringW, 2 * D.ringR, w.dip.betaDeg, D.baseH, D.needleZ + D.ringR + 1));
  add('dip01', 'site', [D.site.x0, D.site.x1, D.site.y0, D.site.y1, 0, D.site.h]);
  // Teslámetro.
  const Ts = G.tesla;
  add('teslameter01', 'body', [Ts.x0, Ts.x1, Ts.y0, Ts.y1, 0, Ts.h]);
  // Marco de la bobina: cuatro barras del canal, postes, base, bornes.
  const F = G.frame;
  const h = F.a / 2;
  const b2 = F.bar / 2;
  add('frame01', 'barBottom', [F.cx - h - b2, F.cx + h + b2, F.cy - b2, F.cy + b2, F.cz - h - b2, F.cz - h + b2]);
  add('frame01', 'barTop', [F.cx - h - b2, F.cx + h + b2, F.cy - b2, F.cy + b2, F.cz + h - b2, F.cz + h + b2]);
  add('frame01', 'barLeft', [F.cx - h - b2, F.cx - h + b2, F.cy - b2, F.cy + b2, F.cz - h + b2, F.cz + h - b2]);
  add('frame01', 'barRight', [F.cx + h - b2, F.cx + h + b2, F.cy - b2, F.cy + b2, F.cz - h + b2, F.cz + h - b2]);
  for (const px of F.posts) add('frame01', `post${px}`, [px - 1, px + 1, F.cy - b2, F.cy + b2, F.base.h, F.cz - h - b2]);
  add('frame01', 'base', [F.base.x0, F.base.x1, F.base.y0, F.base.y1, 0, F.base.h]);
  add('frame01', 'termA', [F.terms[0] - 1, F.terms[0] + 1, F.base.y0 + 0.5, F.base.y0 + 2.5, F.base.h, F.base.h + 1.6]);
  add('frame01', 'termB', [F.terms[1] - 1, F.terms[1] + 1, F.base.y0 + 0.5, F.base.y0 + 2.5, F.base.h, F.base.h + 1.6]);
  // Sonda 2: riel, soporte y vástago a lo largo del eje.
  const P2 = G.probe2;
  const tipY = F.cy + w.probe2S;
  const hY = tipY - P2.stick;
  add('probe2', 'rail', [P2.railX0, P2.railX1, P2.railY0, P2.railY1, 0, P2.railH]);
  add('probe2', 'holder', [F.cx - P2.holderHalf, F.cx + P2.holderHalf, hY - P2.holderHalf, hY + P2.holderHalf, P2.railH, P2.holderZ1]);
  add('probe2', 'stick', [F.cx - P.half, F.cx + P.half, hY + P2.holderHalf, tipY, F.cz - P.half, F.cz + P.half]);
  if (w.probes.p2.sleeve) add('probe2', 'sleeve', [F.cx - P.sleeveR, F.cx + P.sleeveR, tipY - P.sleeveH, tipY + 0.2, F.cz - P.sleeveR, F.cz + P.sleeveR]);
  // Carrete, lector del termopar, amperímetro, inversor y fuente.
  const S = G.spool;
  add('spool01', 'reel', [S.x - S.r, S.x + S.r, S.y - S.r, S.y + S.r, 0, S.h]);
  add('thermo01', 'body', [G.thermo.x0, G.thermo.x1, G.thermo.y0, G.thermo.y1, 0, G.thermo.h]);
  add('ammeter01', 'body', [G.ammeter.x0, G.ammeter.x1, G.ammeter.y0, G.ammeter.y1, 0, G.ammeter.h]);
  add('reverser01', 'base', [G.reverser.x0, G.reverser.x1, G.reverser.y0, G.reverser.y1, 0, G.reverser.h]);
  add('supply01', 'body', [G.supply.x0, G.supply.x1, G.supply.y0, G.supply.y1, 0, G.supply.h]);
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se apoyan o se enhebran por diseño. */
const ALLOWED = new Set<string>([
  'probe1:bridge|grid01:railF', 'probe1:bridge|grid01:railB', 'compass01:body|grid01:board', 'magnet01:bar|grid01:board', 'magnet01:bar|tray01:body',
  'probe2:holder|probe2:rail', 'dip01:ring|dip01:base',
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
export function overlapsF21(w: F21World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF21(w).sort((p, q) => p.b[0] - q.b[0]);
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

/** ¿La caja `b` choca con alguna pieza que no sea de `ignore`? */
export function collides(w: F21World, b: Box, ignore: string[], tol = 0.02): string | null {
  for (const s of solidsF21(w)) {
    if (ignore.includes(s.obj)) continue;
    if (penetration(s.b, b) > tol) return s.obj;
  }
  return null;
}
