/**
 * Geometría física de F14 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física, las colisiones y el dibujo: la escena 3D lee estas MISMAS
 * medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - E: base pesada de 190 × 24 × 3 cm con dos trabas; la guía lineal (x 165–235) con sus extremos; los topes, dos postes
 *   delanteros que atajan la aleta del carro; la cubierta transparente sobre la excéntrica.
 * - A: carro de 0,20 kg (10 × 10 × 5 cm, aleta delantera y acelerómetro arriba) con su marca de equilibrio en x = 200;
 *   resorte de 20 N/m del anclaje al carro.
 * - C: caja del motor con la excéntrica (disco Ø 12 cm) y su biela al anclaje deslizante; mandos en la tapa.
 * - B: émbolo viscoso a la derecha con su vástago articulado al carro; desacoplado queda tendido detrás.
 * - D: cámara de posición en su trípode detrás de la guía, tarjeta de calibración, sensor de fuerza en el anclaje; el
 *   registrador a la derecha.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f14-contacts`).
 */
import type { F14World } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF14 = {
  /** Marca de equilibrio del carro (centro, cm) y eje de la guía. */
  eqX: 200,
  axisY: 28,
  axisZ: 8.5,
  base: { x0: 100, x1: 290, y0: 16, y1: 40, h: 3, lockAX: 102, lockBX: 282, lockY: 37 },
  rail: { x0: 165, x1: 235, w: 3, top: 6, endW: 3, endTop: 7 },
  glider: { half: 5, y0: 23, y1: 33, z0: 6, z1: 11, fin: 1.5, finY0: 20.5, finY1: 23, finZ0: 6.5, finZ1: 9.5 },
  accel: { half: 2, y0: 26, y1: 30, h: 2 },
  /** Postes de los topes (adelante, atajan la aleta) y su lugar guardado. */
  stops: { w: 1.2, y0: 20, y1: 22.5, z1: 10, stowX: 300, stowY: 12 },
  /** Motor: caja, disco de la excéntrica (en x–z, delante de la caja) y su guía con el anclaje. */
  motor: { x0: 105, x1: 135, y0: 17, y1: 39, z1: 21 },
  /** Botonera del motor sobre la mesada, delante de la cubierta (se opera con la cubierta cerrada). */
  pendant: { x0: 102, x1: 126, y0: 4, y1: 11, h: 6 },
  ecc: { cx: 120, cz: 12, r: 6, y0: 15, y1: 17 },
  guide: { x0: 140, x1: 161, w: 3, h: 2 },
  anchor: { x: 150, w: 4, y0: 25, y1: 31, z1: 12 },
  forceLen: 3,
  /** Resorte: radio de la hélice (cm); largo con el carro en equilibrio = 195 − 157 = 38 cm. */
  coilR: 1,
  wireR: 0.1,
  /** Émbolo: cuerpo, montaje sobre la base, vástago y lugar desacoplado. */
  damper: { x0: 240, x1: 268, r: 3, mountZ: 5.5, rodR: 0.3, parkY: 51 },
  /** Cubierta: panel superior y frontal (cerrada) o levantada atrás (abierta). */
  cover: { x0: 104, x1: 166, y0: 13, y1: 43, z1: 24, t: 1 },
  camera: { x: 200, y: 53, w: 10, d: 6, h: 22, head: 6 },
  card: { x0: 190, x1: 210, y: 36, t: 0.4, z1: 20, asideX: 300, asideY: 26 },
  logger: { x: 330, y: 50, w: 18, d: 10, h: 7 },
};

const G = GEOF14;

// ─────────────────────────── Posiciones derivadas del estado ───────────────────────────

/** Centro del carro (x de la sala, cm). */
export const gliderCX = (xM: number) => G.eqX + xM * 100;
/** Desplazamiento del anclaje (cm) con la excéntrica en la fase dada. */
export const anchorCX = (xdCm: number) => G.anchor.x + xdCm;
/** Cara interior de los topes (x de la sala) a cada lado. */
export function stopFaces(travelM: number, loose: boolean): { left: number; right: number } {
  const off = G.glider.fin + (travelM / 2) * 100 + (loose ? 0.5 : 0);
  return { left: G.eqX - off, right: G.eqX + off };
}
/** Límite de carrera del carro (m) con los topes montados. */
export const stopLimitM = (travelM: number, loose: boolean) => travelM / 2 + (loose ? 0.005 : 0);
/** Límite de la guía (m): el carro choca con el extremo. */
export const railLimitM = () => (G.rail.x1 - G.eqX - G.glider.half) / 100;

// ─────────────────────────── Cajas de colisión ───────────────────────────

const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];

/** Desplazamiento actual del anclaje (cm) según la excéntrica. */
export function anchorXdCm(w: F14World): number {
  const d = w.driver;
  if (!d.coupled) return 0;
  return d.ampCm * d.drive * Math.cos(d.phase);
}

/** Partes rígidas del montaje en el estado actual. */
export function solidsF14(w: F14World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const B = G.base;
  add('base01', 'plate', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  add('base01', 'lockA', box(B.lockAX, B.lockY, B.h, 3, 3, 1.5));
  add('base01', 'lockB', box(B.lockBX, B.lockY, B.h, 3, 3, 1.5));
  add('base01', 'mount', [G.damper.x0 - 2, G.damper.x1 + 2, G.axisY - 4, G.axisY + 4, B.h, G.damper.mountZ]);
  // Guía con sus extremos.
  const R = G.rail;
  add('rail01', 'beam', [R.x0, R.x1, G.axisY - R.w / 2, G.axisY + R.w / 2, B.h, R.top]);
  add('rail01', 'endL', [R.x0 - R.endW, R.x0, G.axisY - 2.5, G.axisY + 2.5, B.h, R.endTop]);
  add('rail01', 'endR', [R.x1, R.x1 + R.endW, G.axisY - 2.5, G.axisY + 2.5, B.h, R.endTop]);
  // Carro (sobre la guía o caído delante de la base tras el choque).
  const g = w.glider;
  const Gl = G.glider;
  if (g.crashed || !g.onRail) {
    add('glider01', 'body', [250, 260, 4, 14, 0, Gl.z1 - Gl.z0]);
    add('accel01', 'box', [253, 257, 7, 11, Gl.z1 - Gl.z0, Gl.z1 - Gl.z0 + G.accel.h]);
  } else {
    const cx = gliderCX(g.x);
    add('glider01', 'body', [cx - Gl.half, cx + Gl.half, Gl.y0, Gl.y1, Gl.z0, Gl.z1]);
    add('glider01', 'fin', [cx - Gl.fin, cx + Gl.fin, Gl.finY0, Gl.finY1, Gl.finZ0, Gl.finZ1]);
    add('accel01', 'box', [cx - G.accel.half, cx + G.accel.half, G.accel.y0, G.accel.y1, Gl.z1, Gl.z1 + G.accel.h]);
  }
  // Topes: montados junto a la guía o guardados sobre la mesada.
  const S = G.stops;
  if (w.stops.mounted) {
    const f = stopFaces(w.stops.travel, w.stops.loose);
    add('stops01', 'left', [f.left - S.w, f.left, S.y0, S.y1, B.h, S.z1]);
    add('stops01', 'right', [f.right, f.right + S.w, S.y0, S.y1, B.h, S.z1]);
  } else {
    add('stops01', 'left', [S.stowX, S.stowX + 7, S.stowY - 1.2, S.stowY, 0, S.y1 - S.y0]);
    add('stops01', 'right', [S.stowX, S.stowX + 7, S.stowY + 1, S.stowY + 2.2, 0, S.y1 - S.y0]);
  }
  // Motor, excéntrica, guía del anclaje, anclaje con el sensor de fuerza.
  const M = G.motor;
  add('motor01', 'box', [M.x0, M.x1, M.y0, M.y1, B.h, M.z1]);
  const Pd = G.pendant;
  add('motor01', 'pendant', [Pd.x0, Pd.x1, Pd.y0, Pd.y1, 0, Pd.h]);
  add('motor01', 'guide', [G.guide.x0, G.guide.x1, G.axisY - G.guide.w / 2, G.axisY + G.guide.w / 2, B.h, B.h + G.guide.h]);
  const E = G.ecc;
  add('ecc01', 'disk', [E.cx - E.r, E.cx + E.r, E.y0, E.y1, E.cz - E.r, E.cz + E.r]);
  const ax = anchorCX(anchorXdCm(w));
  const A = G.anchor;
  add('ecc01', 'anchor', [ax - A.w / 2, ax + A.w / 2, A.y0, A.y1, B.h + G.guide.h, A.z1]);
  const fx0 = ax + A.w / 2;
  add('force01', 'cell', [fx0, fx0 + G.forceLen, G.axisY - 1.2, G.axisY + 1.2, G.axisZ - 1.2, G.axisZ + 1.2]);
  // Resorte: del sensor de fuerza a la cara izquierda del carro, o tendido detrás de la base.
  if (w.springAttached && g.onRail && !g.crashed) {
    const x0 = fx0 + G.forceLen;
    const x1 = gliderCX(g.x) - Gl.half;
    add('spring01', 'coil', [x0, x1, G.axisY - G.coilR - G.wireR, G.axisY + G.coilR + G.wireR, G.axisZ - G.coilR - G.wireR, G.axisZ + G.coilR + G.wireR]);
  } else add('spring01', 'coil', [300, 338, 58, 60.4, 0, 2.2]);
  // Émbolo: acoplado en línea con el vástago al carro, o tendido detrás.
  const D = G.damper;
  if (w.damper.attached && g.onRail && !g.crashed) {
    add('damper01', 'body', [D.x0, D.x1, G.axisY - D.r, G.axisY + D.r, G.axisZ - D.r, G.axisZ + D.r]);
    add('damper01', 'rod', [gliderCX(g.x) + Gl.half, D.x0, G.axisY - D.rodR, G.axisY + D.rodR, G.axisZ - D.rodR, G.axisZ + D.rodR]);
  } else {
    add('damper01', 'body', [D.x0, D.x1, D.parkY - D.r, D.parkY + D.r, 0, 2 * D.r]);
    add('damper01', 'rod', [D.x0 - 14, D.x0, D.parkY - D.rodR, D.parkY + D.rodR, D.r - D.rodR, D.r + D.rodR]);
  }
  // Cubierta transparente.
  const C = G.cover;
  if (w.coverClosed) {
    add('cover01', 'top', [C.x0, C.x1, C.y0, C.y1, C.z1 - C.t, C.z1]);
    add('cover01', 'front', [C.x0, C.x1, C.y0, C.y0 + C.t, 0, C.z1 - C.t]);
  } else {
    // Levantada y apoyada de canto detrás de la base.
    add('cover01', 'top', [C.x0, C.x1, 44, 44 + C.t, 0, C.y1 - C.y0]);
    add('cover01', 'front', [C.x0, C.x1, 45, 45 + C.t, 0, C.z1 - C.t]);
  }
  // Cámara en su trípode, tarjeta de calibración y registrador.
  const K = G.camera;
  add('camera01', 'stand', box(K.x, K.y, 0, K.w, K.d, K.h));
  add('camera01', 'head', box(K.x, K.y - 1, K.h, 7, 7, K.head));
  const Cd = G.card;
  if (w.camera.card) add('card01', 'card', [Cd.x0, Cd.x1, Cd.y, Cd.y + Cd.t, B.h, Cd.z1]);
  else add('card01', 'card', [Cd.asideX, Cd.asideX + (Cd.x1 - Cd.x0), Cd.asideY, Cd.asideY + (Cd.z1 - B.h), 0, Cd.t]);
  const Lg = G.logger;
  add('logger01', 'body', box(Lg.x, Lg.y, 0, Lg.w, Lg.d, Lg.h));
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enhebran por diseño. */
const ALLOWED = new Set<string>(['cover01:front|base01:plate', 'cover01:top|motor01:box']);

const key = (a: Solid, b: Solid) => `${a.obj}:${a.part}|${b.obj}:${b.part}`;
export const allowedContact = (a: Solid, b: Solid) => ALLOWED.has(key(a, b)) || ALLOWED.has(key(b, a));

/** Penetración (cm) entre dos cajas: la menor superposición por eje, o 0 si no se tocan. */
export function penetration(a: Box, b: Box): number {
  const ox = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  const oy = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  const oz = Math.min(a[5], b[5]) - Math.max(a[4], b[4]);
  return ox > 0 && oy > 0 && oz > 0 ? Math.min(ox, oy, oz) : 0;
}

/** Interpenetraciones no autorizadas mayores que `tol` (cm) entre piezas de objetos distintos. */
export function overlapsF14(w: F14World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF14(w);
  const out: Array<{ a: string; b: string; depth: number }> = [];
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length; j++) {
      if (s[i].obj === s[j].obj || allowedContact(s[i], s[j])) continue;
      const d = penetration(s[i].b, s[j].b);
      if (d > tol) out.push({ a: `${s[i].obj}:${s[i].part}`, b: `${s[j].obj}:${s[j].part}`, depth: Math.round(d * 1000) / 1000 });
    }
  }
  return out;
}
