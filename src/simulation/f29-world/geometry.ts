/**
 * Geometría física de F29 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna el trazador de rayos, las colisiones y el dibujo: la escena 3D lee
 * estas MISMAS medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A–C, mesa de rayos: fuente de rayos (caja de luz con rendija, filtro y tornillo de puntería) que emite hacia +x a
 *   3,3 cm de la mesada; plataforma giratoria con el disco transportador (Ø 25 cm, centro en x = 170, y = 30) y su traba;
 *   el espejo plano o el bloque semicircular (R = 5 cm) se atornillan sobre el disco; el fotómetro corre en un brazo
 *   alrededor del disco (radio 15,5 cm) y su lector está detrás. Bandeja con el espejo y el bloque guardados.
 * - D, banco de espejos: riel de 220 cm con regla (cero en x = 300), eje óptico a 14 cm; carro del espejo esférico con
 *   su aro y diafragma (polo 1,2 cm delante del índice), carro de la media pantalla (bajo el eje) y carro del objeto
 *   luminoso (flecha de 20 mm sobre el eje). Estuche con la lente y el espejo que no está montado.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f29-contacts`).
 */
import type { CarriageId, F29World } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
  /** Pieza redonda (base y disco): el contacto se mide contra el círculo, no contra las esquinas de su caja. */
  circle?: { x: number; y: number; r: number };
}

export const GEOF29 = {
  /** Centro de la plataforma, radio de lectura del disco, altura del haz y del disco. */
  P: { x: 170, y: 30 },
  discR: 12,
  discVisR: 12.5,
  baseR: 8,
  baseH: 2.4,
  discTop: 3,
  beamZ: 3.3,
  lock: { x0: 168, x1: 172, y0: 19.5, y1: 22.2, z0: 1, h: 2.2 },
  lamp: { x0: 112, x1: 136, y0: 25, y1: 35, h: 9, nose: { x1: 139, y0: 27.5, y1: 32.5, z0: 1.5, z1: 6 }, screw: { x0: 120, x1: 124, y0: 23, y1: 25, z0: 3, z1: 7 }, filter: { x0: 136, x1: 139, y0: 33, y1: 35.5, z0: 1.5, z1: 6 } },
  mirrorPlate: { len: 10, t: 0.5, h: 4 },
  blockH: 2,
  /** Fotómetro: radio del brazo, semilado del cabezal, alto; lector. */
  detector: { r: 15.5, half: 1.5, h: 6, armR0: 8.5 },
  meter: { x0: 196, x1: 214, y0: 44, y1: 56, h: 10 },
  /** Bandeja de la mesa de rayos (espejo y bloque guardados). */
  case1: { x0: 196, x1: 236, y0: 4, y1: 18, h: 1 },
  mirrorAside: [200, 210, 8, 12] as [number, number, number, number],
  blockAside: [218, 228, 7, 12] as [number, number, number, number],
  /** Banco de espejos: riel con regla (cero en x0), eje óptico, carros. */
  bench: { x0: 300, x1: 520, y0: 27, y1: 33, h: 3, axisY: 30, axisZ: 14, len: 220 },
  carriage: { h0: 3, h1: 5, y0: 26, y1: 34 },
  /** Extensión de cada carro a lo largo del riel respecto de su índice (cm). */
  extent: { mirror: [-2.5, 2.5], screen: [-2, 2], object: [-2, 6] } as Record<CarriageId, [number, number]>,
  holder: { ringX0: -0.6, ringX1: 0.6, dishX0: 0.6, dishX1: 1.7, y0: 24, y1: 36, z0: 8, z1: 20 },
  screen: { half: 0.2, y0: 26, y1: 34, z0: 7, z1: 13.8 },
  objLamp: { x0: 0, x1: 6, y0: 27, y1: 33, z0: 8, z1: 18, plate: 0.2 },
  case2: { x0: 456, x1: 504, y0: 44, y1: 60, h: 1.5 },
  lensAside: [462, 470, 48, 56] as [number, number, number, number],
  spareMirror: [478, 488, 48, 58] as [number, number, number, number],
  /** Límites de cada carro sobre la regla (cm). */
  sMin: 3,
  sMax: 214,
};

const G = GEOF29;
const DEG = Math.PI / 180;

// ─────────────────────────── Posiciones derivadas del estado ───────────────────────────

/** x de la sala del índice de un carro. */
export const carriageX = (s: number) => G.bench.x0 + s;

/** Normal del elemento sobre la plataforma (apunta hacia la fuente con el disco en 0°) y su tangente. */
export function elementFrame(w: F29World): { C: [number, number]; n: [number, number]; t: [number, number]; alpha: number } {
  const p = w.platform;
  const a = (p.angleDeg + p.skewDeg) * DEG;
  const n: [number, number] = [-Math.cos(a), -Math.sin(a)];
  const t: [number, number] = [Math.sin(a), -Math.cos(a)];
  const C: [number, number] = [G.P.x + p.offT * t[0] + p.offN * n[0], G.P.y + p.offT * t[1] + p.offN * n[1]];
  return { C, n, t, alpha: p.angleDeg + p.skewDeg };
}

/** Normal de referencia del disco (línea 0°), sin el giro propio del elemento. */
export function discNormal(w: F29World): [number, number] {
  const a = w.platform.angleDeg * DEG;
  return [-Math.cos(a), -Math.sin(a)];
}

/** Centro del cabezal del fotómetro. */
export function detectorXY(w: F29World): [number, number] {
  const a = w.detector.psiDeg * DEG;
  return [G.P.x + G.detector.r * Math.cos(a), G.P.y + G.detector.r * Math.sin(a)];
}

// ─────────────────────────── Cajas de colisión ───────────────────────────

/** Caja que envuelve un rectángulo girado (centro, semiejes a lo largo de t y n). */
function rotRect(c: [number, number], t: [number, number], n: [number, number], ht: number, hn0: number, hn1: number, z0: number, z1: number): Box {
  const xs: number[] = [];
  const ys: number[] = [];
  for (const st of [-ht, ht]) {
    for (const sn of [hn0, hn1]) {
      xs.push(c[0] + st * t[0] + sn * n[0]);
      ys.push(c[1] + st * t[1] + sn * n[1]);
    }
  }
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), z0, z1];
}

/** Caja que envuelve el semicírculo del bloque (cara plana por C, arco del lado −m). */
function halfDiscBox(c: [number, number], m: [number, number], R: number, z0: number, z1: number): Box {
  const xs: number[] = [];
  const ys: number[] = [];
  for (let k = 0; k <= 12; k++) {
    const b = (-90 + 15 * k) * DEG;
    const t: [number, number] = [-m[1], m[0]];
    xs.push(c[0] + R * (-Math.cos(b) * m[0] + Math.sin(b) * t[0]));
    ys.push(c[1] + R * (-Math.cos(b) * m[1] + Math.sin(b) * t[1]));
  }
  return [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys), z0, z1];
}

/** Partes rígidas del montaje en el estado actual. */
export function solidsF29(w: F29World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box, circle?: Solid['circle']) => out.push(circle ? { obj, part, b, circle } : { obj, part, b });
  const L = G.lamp;
  // Fuente de rayos: cuerpo, nariz con la rendija, filtro y tornillo de puntería (o levantada en la mano).
  const lh = w.objects.lamp01?.support === 'hand' ? w.objects.lamp01.pose.z : 0;
  add('lamp01', 'body', [L.x0, L.x1, L.y0, L.y1, lh, lh + L.h]);
  add('lamp01', 'nose', [L.x1, L.nose.x1, L.nose.y0, L.nose.y1, lh + L.nose.z0, lh + L.nose.z1]);
  add('lamp01', 'filter', [L.filter.x0, L.filter.x1, L.filter.y0, L.filter.y1, lh + L.filter.z0, lh + L.filter.z1]);
  add('lamp01', 'screw', [L.screw.x0, L.screw.x1, L.screw.y0, L.screw.y1, lh + L.screw.z0, lh + L.screw.z1]);
  // Plataforma: base, disco y traba.
  const P = G.P;
  add('platform01', 'base', [P.x - G.baseR, P.x + G.baseR, P.y - G.baseR, P.y + G.baseR, 0, G.baseH], { x: P.x, y: P.y, r: G.baseR });
  add('platform01', 'disc', [P.x - G.discVisR, P.x + G.discVisR, P.y - G.discVisR, P.y + G.discVisR, G.baseH, G.discTop], { x: P.x, y: P.y, r: G.discVisR });
  add('platform01', 'lock', [G.lock.x0, G.lock.x1, G.lock.y0, G.lock.y1, G.lock.z0, G.lock.h]);
  // Elemento sobre el disco o guardado en la bandeja.
  const f = elementFrame(w);
  const it = w.platform.item;
  const C1 = G.case1;
  add('case01', 'tray', [C1.x0, C1.x1, C1.y0, C1.y1, 0, C1.h]);
  const aside = (obj: string, r: [number, number, number, number], h: number) => {
    const o = w.objects[obj];
    if (o?.support === 'hand') {
      const cx = (r[0] + r[1]) / 2;
      const cy = (r[2] + r[3]) / 2;
      const dx = o.pose.x - cx;
      const dy = o.pose.y - cy;
      add(obj, 'body', [r[0] + dx, r[1] + dx, r[2] + dy, r[3] + dy, o.pose.z, o.pose.z + h]);
    } else add(obj, 'body', [r[0], r[1], r[2], r[3], C1.h, C1.h + h]);
  };
  if (it === 'mirror') add('mirror01', 'body', rotRect(f.C, f.t, f.n, G.mirrorPlate.len / 2, -G.mirrorPlate.t, 0, G.discTop, G.discTop + G.mirrorPlate.h));
  else aside('mirror01', G.mirrorAside, G.mirrorPlate.t);
  if (it === 'block') {
    const m: [number, number] = w.platform.orient === 'flat' ? f.n : [-f.n[0], -f.n[1]];
    add('block01', 'body', halfDiscBox(f.C, m, w.params.block.R, G.discTop, G.discTop + G.blockH));
  } else aside('block01', G.blockAside, G.blockH);
  // Fotómetro: cabezal en su brazo y lector.
  const [dx, dy] = detectorXY(w);
  const D = G.detector;
  add('detector01', 'head', [dx - D.half, dx + D.half, dy - D.half, dy + D.half, 0, D.h]);
  const a = w.detector.psiDeg * DEG;
  const r0 = D.armR0;
  const r1 = D.r - D.half;
  const ax = [P.x + r0 * Math.cos(a), P.x + r1 * Math.cos(a)];
  const ay = [P.y + r0 * Math.sin(a), P.y + r1 * Math.sin(a)];
  add('detector01', 'arm', [Math.min(...ax) - 0.4, Math.max(...ax) + 0.4, Math.min(...ay) - 0.4, Math.max(...ay) + 0.4, 0, 0.8]);
  const M = G.meter;
  add('meter01', 'body', [M.x0, M.x1, M.y0, M.y1, 0, M.h]);
  // Banco de espejos: riel, carros, aro con el espejo, media pantalla y objeto luminoso.
  const B = G.bench;
  add('bench01', 'rail', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  const Cg = G.carriage;
  const car = (obj: string, id: CarriageId) => {
    const x = carriageX(w.bench.carriages[id].s);
    const [e0, e1] = G.extent[id];
    add(obj, 'carriage', [x + e0, x + e1, Cg.y0, Cg.y1, Cg.h0, Cg.h1]);
    return x;
  };
  const xm = car('holder01', 'mirror');
  const H = G.holder;
  add('holder01', 'post', [xm - 0.6, xm + 0.6, B.axisY - 0.6, B.axisY + 0.6, Cg.h1, H.z0]);
  add('holder01', 'ring', [xm + H.ringX0, xm + H.ringX1, H.y0, H.y1, H.z0, H.z1]);
  const mounted = w.bench.mounted;
  const C2 = G.case2;
  add('case02', 'tray', [C2.x0, C2.x1, C2.y0, C2.y1, 0, C2.h]);
  const lens = w.objects.lens01;
  if (lens?.support === 'hand') {
    const r = G.lensAside;
    const ddx = lens.pose.x - (r[0] + r[1]) / 2;
    const ddy = lens.pose.y - (r[2] + r[3]) / 2;
    add('lens01', 'body', [r[0] + ddx, r[1] + ddx, r[2] + ddy, r[3] + ddy, lens.pose.z, lens.pose.z + 1]);
  } else add('lens01', 'body', [G.lensAside[0], G.lensAside[1], G.lensAside[2], G.lensAside[3], C2.h, C2.h + 1]);
  for (const id of ['concave01', 'convex01'] as const) {
    const on = (id === 'concave01' && mounted === 'concave') || (id === 'convex01' && mounted === 'convex');
    if (on) add(id, 'dish', [xm + H.dishX0, xm + H.dishX1, B.axisY - 5, B.axisY + 5, B.axisZ - 5, B.axisZ + 5]);
    else {
      const r = G.spareMirror;
      const off = id === 'convex01' ? 0 : 12;
      add(id, 'dish', [r[0] + off, r[1] + off, r[2], r[3], C2.h, C2.h + 1.2]);
    }
  }
  const xs = car('screen01', 'screen');
  const S = G.screen;
  add('screen01', 'post', [xs - 0.5, xs + 0.5, B.axisY - 0.5, B.axisY + 0.5, Cg.h1, S.z0]);
  add('screen01', 'plate', [xs - S.half, xs + S.half, S.y0, S.y1, S.z0, S.z1]);
  const xo = car('objlamp01', 'object');
  const O = G.objLamp;
  add('objlamp01', 'post', [xo + 1.4, xo + 2.6, B.axisY - 0.6, B.axisY + 0.6, Cg.h1, O.z0]);
  add('objlamp01', 'plate', [xo - O.plate, xo, O.y0 + 1, O.y1 - 1, O.z0, O.z1]);
  add('objlamp01', 'housing', [xo + O.x0, xo + O.x1, O.y0, O.y1, O.z0, O.z1]);
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan por diseño. */
const ALLOWED = new Set<string>([
  'detector01:arm|platform01:base', 'detector01:arm|platform01:disc',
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

/** Penetración entre dos partes; una pieza redonda se compara por su círculo en planta. */
export function solidPenetration(a: Solid, b: Solid): number {
  const d = penetration(a.b, b.b);
  if (d <= 0 || (!a.circle && !b.circle)) return d;
  const [c, box] = a.circle ? [a.circle, b.b] : [b.circle!, a.b];
  const qx = Math.max(box[0], Math.min(c.x, box[1]));
  const qy = Math.max(box[2], Math.min(c.y, box[3]));
  const inside = c.r - Math.hypot(qx - c.x, qy - c.y);
  return inside > 0 ? Math.min(d, inside) : 0;
}

/** Interpenetraciones no autorizadas mayores que `tol` (cm) entre piezas de objetos distintos (barrido en x). */
export function overlapsF29(w: F29World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF29(w).sort((p, q) => p.b[0] - q.b[0]);
  const out: Array<{ a: string; b: string; depth: number }> = [];
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length && s[j].b[0] < s[i].b[1]; j++) {
      if (s[i].obj === s[j].obj || allowedContact(s[i], s[j])) continue;
      const d = solidPenetration(s[i], s[j]);
      if (d > tol) out.push({ a: `${s[i].obj}:${s[i].part}`, b: `${s[j].obj}:${s[j].part}`, depth: Math.round(d * 1000) / 1000 });
    }
  }
  return out;
}
