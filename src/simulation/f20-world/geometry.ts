/**
 * Geometría física de F20 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna los nodos eléctricos, las colisiones y el dibujo: la escena 3D lee
 * estas MISMAS medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A: protoboard de 840 puntos (60 columnas × 10 filas de franjas + 4 buses × 60) sujeta con una pinza. Paso 2,54 mm.
 *   Filas, del frente hacia atrás: bus «n» (−) y «p» (+) de abajo, franjas j…f, canal central, franjas e…a y buses
 *   «P» (+) y «N» (−) de arriba. Las cinco perforaciones de una columna en una mitad forman un nodo (T12 = a12…e12,
 *   B12 = f12…j12); cada bus es un nodo a todo lo largo, o dos (izquierda 1–30 y derecha 31–60) si la placa tiene los
 *   buses partidos.
 * - B: bandeja de componentes delante a la izquierda (resistores de 50, 100, 200 y 220 Ω, R1…R8 de la red, puentes,
 *   interruptor y bombillo); C: fuente de 0–12 V con límite de corriente detrás a la izquierda; D: multímetro de pie,
 *   detrás a la derecha, y los dos sensores de corriente con sus pantallas delante a la derecha; E: lámina con los tres
 *   esquemas (serie, paralelo y mixto) detrás de la placa.
 * Ninguna pieza se superpone a otra al crear el mundo ni en la ruta (prueba `f20-contacts`).
 */
import type { F20World, HoleId, PartState, ProbeTarget } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

const PITCH = 0.254;
const BX = 150;
const BY = 14;
/** Desplazamiento en y de cada fila desde el canto frontal de la placa (cm). */
const ROW_Y: Record<string, number> = {
  n: 0.4, p: 0.654,
  j: 1.25, i: 1.504, h: 1.758, g: 2.012, f: 2.266,
  e: 3.028, d: 3.282, c: 3.536, b: 3.79, a: 4.044,
  P: 4.64, N: 4.894,
};

export const GEOF20 = {
  pitch: PITCH,
  cols: 60,
  board: { x0: BX, x1: BX + 17.2, y0: BY, y1: BY + 5.3, h: 0.85, col1: BX + 1.1, clamp: { x0: BX - 2.2, x1: BX - 0.2, y0: BY + 1.2, y1: BY + 4.1, h: 1.6 } },
  rowY: ROW_Y,
  /** Resistor: largo y diámetro del cuerpo (cm), altura de su eje sobre la placa, separación máxima entre patas. */
  resistor: { len: 0.63, d: 0.23, lift: 0.35, maxSpan: 1.6, minSpan: 0.25 },
  jumper: { r: 0.03, maxSpan: 12, minSpan: 0.25 },
  sw: { len: 0.85, d: 0.45, h: 0.55, maxSpan: 1.6, minSpan: 0.5 },
  bulb: { r: 0.45, h: 1.6, base: 0.5, maxSpan: 1.6, minSpan: 0.5 },
  tray: { x0: 118, x1: 146, y0: 4, y1: 24, h: 1.2 },
  sheet: { x0: 138, x1: 182, y0: 30, y1: 54, t: 0.05 },
  supply: { x0: 58, x1: 98, y0: 30, y1: 54, h: 16, posX: 90, negX: 94, postZ: 4, postR: 0.6 },
  meter: { x0: 192, x1: 210, y0: 34, y1: 38, h: 30, stand: { y0: 38, y1: 44, h: 1 }, holsterY: 30, redX: 198, blackX: 204, jackZ: 3 },
  /** Sensores de corriente: caja con pantalla sobre la mesada (puntas con cable de 50 cm). */
  sensors: { cs1: { x0: 172, x1: 184, y0: 6, y1: 14, h: 3 }, cs2: { x0: 188, x1: 200, y0: 6, y1: 14, h: 3 }, reach: 50 },
};

const G = GEOF20;

// ─────────────────────────── Agujeros y nodos ───────────────────────────

const HOLE_RE = /^([a-jPNpn])(\d{1,2})$/;

export function parseHole(h: string | null | undefined): { row: string; col: number } | null {
  if (!h) return null;
  const m = HOLE_RE.exec(h);
  if (!m) return null;
  const col = Number(m[2]);
  if (col < 1 || col > G.cols) return null;
  return { row: m[1], col };
}

export const isHole = (h: unknown): h is HoleId => typeof h === 'string' && parseHole(h) !== null;

export const RAIL_ROWS = new Set(['P', 'N', 'p', 'n']);
export const TOP_ROWS = ['a', 'b', 'c', 'd', 'e'];
export const BOTTOM_ROWS = ['f', 'g', 'h', 'i', 'j'];

/** Nodo eléctrico de un agujero: franja T/B de su columna o bus (partido en dos mitades si la placa lo tiene). */
export function holeNode(h: HoleId, split: boolean): string {
  const p = parseHole(h);
  if (!p) return `?${h}`;
  if (RAIL_ROWS.has(p.row)) return split ? `${p.row}${p.col <= 30 ? 'L' : 'R'}` : p.row;
  return `${TOP_ROWS.includes(p.row) ? 'T' : 'B'}${p.col}`;
}

/** Posición del centro de un agujero sobre la cara de la placa (cm de la sala). */
export function holeXY(h: HoleId): { x: number; y: number } {
  const p = parseHole(h)!;
  return { x: G.board.col1 + (p.col - 1) * PITCH, y: G.board.y0 + ROW_Y[p.row] };
}

/** Agujero más cercano a un punto de la placa (o null si queda fuera o lejos de toda fila). */
export function holeAt(x: number, y: number, tol = 0.2): HoleId | null {
  const col = Math.round((x - G.board.col1) / PITCH) + 1;
  if (col < 1 || col > G.cols) return null;
  let best: string | null = null;
  let bd = tol;
  for (const [row, dy] of Object.entries(ROW_Y)) {
    const d = Math.abs(G.board.y0 + dy - y);
    if (d < bd) {
      bd = d;
      best = row;
    }
  }
  const cx = G.board.col1 + (col - 1) * PITCH;
  if (!best || Math.abs(cx - x) > Math.max(tol, PITCH / 2)) return null;
  return `${best}${col}`;
}

/** Todos los agujeros de la placa (840). */
export function allHoles(): HoleId[] {
  const out: HoleId[] = [];
  for (const row of Object.keys(ROW_Y)) for (let c = 1; c <= G.cols; c++) out.push(`${row}${c}`);
  return out;
}

export const distCm = (a: HoleId, b: HoleId) => {
  const p = holeXY(a);
  const q = holeXY(b);
  return Math.hypot(p.x - q.x, p.y - q.y);
};

/** Separación permitida entre los extremos de cada tipo de pieza (cm). */
export function spanLimits(kind: PartState['kind']): [number, number] {
  switch (kind) {
    case 'resistor': return [G.resistor.minSpan, G.resistor.maxSpan];
    case 'switch': return [G.sw.minSpan, G.sw.maxSpan];
    case 'bulb': return [G.bulb.minSpan, G.bulb.maxSpan];
    default: return [G.jumper.minSpan, G.jumper.maxSpan];
  }
}

/** Piezas rígidas (el cuerpo va entre las patas, sobre la placa). */
export const RIGID = new Set<PartState['kind']>(['resistor', 'switch', 'bulb']);

// ─────────────────────────── Bandeja y posiciones de reposo ───────────────────────────

/** Ranura de cada pieza en la bandeja (centro, cm de la sala). */
export const TRAY_SLOTS: Record<string, { x: number; y: number }> = (() => {
  const out: Record<string, { x: number; y: number }> = {};
  const T = G.tray;
  const kit = ['rc', 'ra', 'rb', 'rd'];
  const net = ['r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'r7', 'r8'];
  kit.forEach((id, k) => (out[id] = { x: T.x0 + 2.5 + k * 3, y: T.y1 - 3 }));
  net.forEach((id, k) => (out[id] = { x: T.x0 + 2.5 + k * 3, y: T.y1 - 7.5 }));
  ['j1', 'j2', 'j3', 'j4', 'j5', 'j6'].forEach((id, k) => (out[id] = { x: T.x0 + 2.5 + k * 4, y: T.y0 + 7 }));
  out.sw1 = { x: T.x0 + 15.5, y: T.y1 - 3 };
  out.bulb1 = { x: T.x0 + 20, y: T.y1 - 3 };
  return out;
})();

/** Posición de un extremo en la bandeja (patas a cada lado del cuerpo, a lo largo de x). */
export function traySpot(id: string, end: 'a' | 'b'): { x: number; y: number; z: number } {
  const s = TRAY_SLOTS[id] ?? { x: G.tray.x0 + 2, y: G.tray.y0 + 2 };
  const half = id.startsWith('j') ? 1.4 : 0.9;
  return { x: s.x + (end === 'a' ? -half : half), y: s.y, z: G.tray.h };
}

/** Funda de cada punta de los instrumentos (cuando no está en la placa). */
export function holsterOf(which: 'red' | 'black' | 'pos' | 'neg' | `${'cs1' | 'cs2'}:${'a' | 'b'}`): { x: number; y: number; z: number } {
  const M = G.meter;
  const S = G.supply;
  switch (which) {
    case 'red': return { x: M.redX, y: M.holsterY, z: 0.6 };
    case 'black': return { x: M.blackX, y: M.holsterY, z: 0.6 };
    case 'pos': return { x: S.posX, y: S.y0 - 3, z: 0.6 };
    case 'neg': return { x: S.negX, y: S.y0 - 3, z: 0.6 };
  }
  const [sid, end] = which.split(':') as ['cs1' | 'cs2', 'a' | 'b'];
  const B = G.sensors[sid];
  return { x: (B.x0 + B.x1) / 2 + (end === 'a' ? -2.5 : 2.5), y: B.y1 + 2, z: 0.6 };
}

/** Punto (cm de la sala) de un extremo de pieza: en su agujero (asentado o apenas apoyado) o en la bandeja / funda. */
export function terminalPos(w: F20World, id: string, end: 'a' | 'b'): { x: number; y: number; z: number } {
  const p = w.parts[id];
  const t = p?.[end];
  if (t?.hole) {
    const h = holeXY(t.hole);
    return { x: h.x, y: h.y, z: G.board.h + (t.seated ? 0 : 0.3) };
  }
  if (p?.kind === 'sensor') return holsterOf(`${id as 'cs1' | 'cs2'}:${end}`);
  return traySpot(id, end);
}

/** Punto de una punta del multímetro (agujero, pata de una pieza o funda). */
export function probePos(w: F20World, which: 'red' | 'black'): { x: number; y: number; z: number } {
  const t: ProbeTarget = w.meter[which];
  if (t && isHole(t)) {
    const h = holeXY(t);
    return { x: h.x, y: h.y, z: G.board.h };
  }
  if (t && t.includes(':')) {
    const [pid, end] = t.split(':') as [string, 'a' | 'b'];
    const q = terminalPos(w, pid, end);
    return { x: q.x, y: q.y, z: q.z + 0.15 };
  }
  return holsterOf(which);
}

/** Punto de un borne de la fuente. */
export function supplyLeadPos(w: F20World, which: 'pos' | 'neg'): { x: number; y: number; z: number } {
  const h = w.supply[which];
  if (h) {
    const q = holeXY(h);
    return { x: q.x, y: q.y, z: G.board.h };
  }
  return holsterOf(which);
}

// ─────────────────────────── Cuerpos sobre la placa ───────────────────────────

/** Huella del cuerpo de una pieza rígida (caja) según la posición de sus patas, o null si no está entera en la placa. */
export function bodyBox(w: F20World, id: string): Box | null {
  const p = w.parts[id];
  if (!p || !RIGID.has(p.kind)) return null;
  const A = terminalPos(w, id, 'a');
  const B = terminalPos(w, id, 'b');
  if (!p.a.hole && !p.b.hole) {
    // En la bandeja: el cuerpo descansa a lo largo de x.
    const s = TRAY_SLOTS[id] ?? { x: A.x, y: A.y };
    const L = p.kind === 'bulb' ? 0.9 : p.kind === 'switch' ? G.sw.len : G.resistor.len;
    const D = p.kind === 'bulb' ? 0.9 : p.kind === 'switch' ? G.sw.d : G.resistor.d;
    const H = p.kind === 'bulb' ? G.bulb.h : D;
    return [s.x - L / 2, s.x + L / 2, s.y - D / 2, s.y + D / 2, G.tray.h, G.tray.h + H];
  }
  const cx = (A.x + B.x) / 2;
  const cy = (A.y + B.y) / 2;
  const alongX = Math.abs(B.x - A.x) >= Math.abs(B.y - A.y);
  const z0 = G.board.h + (p.kind === 'resistor' ? G.resistor.lift - G.resistor.d / 2 : 0.15);
  let L: number;
  let D: number;
  let H: number;
  if (p.kind === 'resistor') [L, D, H] = [G.resistor.len, G.resistor.d, G.resistor.d];
  else if (p.kind === 'switch') [L, D, H] = [G.sw.len, G.sw.d, G.sw.h];
  else [L, D, H] = [0.75, 0.75, G.bulb.h];
  return alongX ? [cx - L / 2, cx + L / 2, cy - D / 2, cy + D / 2, z0, z0 + H] : [cx - D / 2, cx + D / 2, cy - L / 2, cy + L / 2, z0, z0 + H];
}

/** ¿El cuerpo de alguna pieza tapa este agujero? (una punta no llega al contacto: F20-E25). */
export function holeCovered(w: F20World, h: HoleId, exceptId?: string): string | null {
  const q = holeXY(h);
  for (const p of Object.values(w.parts)) {
    if (p.id === exceptId || !RIGID.has(p.kind) || !p.a.hole || !p.b.hole) continue;
    const b = bodyBox(w, p.id);
    if (b && q.x > b[0] + 0.02 && q.x < b[1] - 0.02 && q.y > b[2] + 0.02 && q.y < b[3] - 0.02) return p.id;
  }
  return null;
}

// ─────────────────────────── Cajas de colisión ───────────────────────────

const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];

/** Desempate del arco de cada puente (dos puentes del mismo largo no quedan en el mismo plano). */
const ARCH: Record<string, number> = { j1: 0, j2: 1, j3: 2, j4: 3, j5: 4, j6: 5 };

/**
 * Altura del tramo superior de un puente sobre la placa (cm): crece con el largo, como un cable preformado que se
 * dobla para pasar por encima. Así un puente largo pasa sobre las patas y el tramo de los puentes cortos que cruza.
 */
export function jumperTop(lenCm: number, id: string): number {
  return Math.min(4, 0.55 + 0.3 * lenCm + 0.04 * (ARCH[id] ?? 0));
}

/** Partes rígidas del montaje en el estado actual. Los cables flexibles de los instrumentos no chocan (decisión F20-6). */
export function solidsF20(w: F20World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const B = G.board;
  add('board01', 'body', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  add('board01', 'clamp', [B.clamp.x0, B.clamp.x1, B.clamp.y0, B.clamp.y1, 0, B.clamp.h]);
  const T = G.tray;
  add('tray01', 'body', [T.x0, T.x1, T.y0, T.y1, 0, T.h]);
  const Sh = G.sheet;
  add('sheet01', 'body', [Sh.x0, Sh.x1, Sh.y0, Sh.y1, 0, Sh.t]);
  const S = G.supply;
  add('supply01', 'body', [S.x0, S.x1, S.y0, S.y1, 0, S.h]);
  const M = G.meter;
  add('meter01', 'body', [M.x0, M.x1, M.y0, M.y1, 0, M.h]);
  add('meter01', 'stand', [M.x0 + 1, M.x1 - 1, M.stand.y0, M.stand.y1, 0, M.stand.h]);
  for (const sid of ['cs1', 'cs2'] as const) {
    const c = G.sensors[sid];
    add(sid, 'body', [c.x0, c.x1, c.y0, c.y1, 0, c.h]);
  }
  for (const p of Object.values(w.parts)) {
    if (p.kind === 'sensor') continue;
    if (RIGID.has(p.kind)) {
      const b = bodyBox(w, p.id);
      if (b) add(p.id, 'body', b);
      continue;
    }
    // Puente: dos patas verticales y el tramo superior a la altura de su arco.
    const A = terminalPos(w, p.id, 'a');
    const Bp = terminalPos(w, p.id, 'b');
    const r = G.jumper.r;
    if (!p.a.hole && !p.b.hole) {
      add(p.id, 'wire', [Math.min(A.x, Bp.x), Math.max(A.x, Bp.x), A.y - r, A.y + r, T.h, T.h + 2 * r]);
      continue;
    }
    const top = G.board.h + jumperTop(Math.hypot(Bp.x - A.x, Bp.y - A.y), p.id);
    add(p.id, 'legA', box(A.x, A.y, A.z + 0.02, 2 * r, 2 * r, top - A.z - 0.02));
    add(p.id, 'legB', box(Bp.x, Bp.y, Bp.z + 0.02, 2 * r, 2 * r, top - Bp.z - 0.02));
    add(p.id, 'span', [Math.min(A.x, Bp.x) - r, Math.max(A.x, Bp.x) + r, Math.min(A.y, Bp.y) - r, Math.max(A.y, Bp.y) + r, top - r, top + r]);
  }
  return out;
}

/** Contactos permitidos: lo que se apoya sobre la placa o la bandeja (patas en sus agujeros). */
const ON_BOARD = (o: string) => /^(r[a-d1-8]|j\d|sw1|bulb1)$/.test(o);
export function allowedContact(a: Solid, b: Solid): boolean {
  const pair = (x: Solid, y: Solid) =>
    (ON_BOARD(x.obj) && (y.obj === 'board01' || y.obj === 'tray01'))
    || (x.obj === 'board01' && y.obj === 'sheet01')
    || (x.obj === 'meter01' && x.part === 'stand' && y.obj === 'meter01');
  return a.obj === b.obj || pair(a, b) || pair(b, a);
}

export function penetration(a: Box, b: Box): number {
  const dx = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  const dy = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  const dz = Math.min(a[5], b[5]) - Math.max(a[4], b[4]);
  return Math.min(dx, dy, dz);
}

/** Pares de sólidos que se penetran más de `tol` cm (sin contar los contactos permitidos). */
export function overlapsF20(w: F20World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF20(w).sort((p, q) => p.b[0] - q.b[0]);
  const out: Array<{ a: string; b: string; depth: number }> = [];
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length; j++) {
      if (s[j].b[0] >= s[i].b[1]) break;
      if (allowedContact(s[i], s[j])) continue;
      const d = penetration(s[i].b, s[j].b);
      if (d > tol) out.push({ a: `${s[i].obj}.${s[i].part}`, b: `${s[j].obj}.${s[j].part}`, depth: Math.round(d * 1000) / 1000 });
    }
  }
  return out;
}
