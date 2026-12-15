/**
 * Geometría física de F19 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física, las colisiones y el dibujo: la escena 3D lee estas MISMAS
 * medidas, el circuito sale de qué agujero ocupa cada pata o punta y la prueba de contactos recorre estas cajas.
 *
 * - A: protoboard didáctica de paso 15 mm (24 columnas): dos buses atrás (+ y −) a todo lo largo, tiras de cinco
 *   agujeros a–e y f–j por columna separadas por el canal central; trabas a los costados.
 * - B: fuente de laboratorio atrás a la izquierda con dos agujas (V y A), perillas de tensión y de límite de corriente,
 *   botón de salida, bornes + y − con sus cables y pata delantera abatible.
 * - C: bandeja de componentes delante a la izquierda con pinzas de prueba (10, 50 y 100 Ω y la lámpara de 6 V).
 * - D: dos multímetros de pie a la derecha (selector, REL, CAL, velocidad, bornes), patrón de 1 V y el lector del
 *   termopar con su pinza.
 * - E: la lámpara en su zócalo de dos patas, que se inserta en la protoboard como un componente.
 * Ninguna pieza se superpone a otra al crear el mundo ni al enchufar (prueba `f19-contacts`).
 */
import type { CompId, F19World, TipId } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

const ROWS_Y: Record<string, number> = { j: 8, i: 9.5, h: 11, g: 12.5, f: 14, e: 17, d: 18.5, c: 20, b: 21.5, a: 23, '-': 26, '+': 27.5 };

export const GEOF19 = {
  board: { x0: 196, x1: 236, y0: 6, y1: 30, h: 1.6, cols: 24, cx0: 198.5, pitch: 1.5, rows: ROWS_Y, lockW: 3, lockY0: 14, lockY1: 22, lockH: 1.2 },
  supply: {
    x0: 112, x1: 152, y0: 36, y1: 58, h: 18,
    needleV: { x0: 115, x1: 129, z0: 9, z1: 16 }, needleA: { x0: 131, x1: 145, z0: 9, z1: 16 },
    knobV: { x: 119, z: 4.5, r: 1.6 }, knobI: { x: 126, z: 4.5, r: 1.3 }, out: { x0: 131, x1: 136, z0: 3, z1: 6 },
    postP: { x: 142, z: 4.5 }, postN: { x: 148, z: 4.5 }, postR: 0.7, postLen: 2,
    foot: { x0: 116, x1: 148, d: 2, h: 1.2 },
  },
  tray: { x0: 138, x1: 188, y0: 6, y1: 22, h: 1.2, y: 15, socketY: 9.5, slots: { r10: 145, r50: 157, r100: 169, lamp: 181 } as Record<CompId, number> },
  /** Componente: separación de las patas en la bandeja (cm), cuerpo del resistor (largo, radio, altura del eje), zócalo y bombillo de la lámpara. */
  comp: { span: 6, bodyLen: 2.4, bodyR: 0.45, axisZ: 1, legW: 0.2, minSpan: 4.4, maxSpan: 9.1, base: 2.4, baseH: 1.4, bulbR: 1.4, bulbH: 3.2 },
  meters: { m1: { x0: 252, x1: 266 }, m2: { x0: 270, x1: 284 }, y0: 38, y1: 44, h: 22, lcd: [15, 20.5], dialZ: 10.5, dialR: 2.8, btnZ: 5.2, jackZ: 2.2 },
  ref: { x0: 294, x1: 310, y0: 36, y1: 48, h: 6, posts: { p: [298, 42], n: [306, 42] } as Record<'p' | 'n', [number, number]>, postH: 2, postR: 0.6 },
  thermo: { x0: 246, x1: 258, y0: 8, y1: 16, h: 5, park: [262, 11] as [number, number] },
  tip: { half: 0.35, h: 1.6, stack: 1.3 },
  park: {
    psP: [147, 31], psN: [151, 31], m1R: [262, 33], m1K: [256, 33], m2R: [280, 33], m2K: [274, 33],
    j1a: [241, 9], j1b: [241, 12], j2a: [241, 15], j2b: [241, 18], j3a: [241, 21], j3b: [241, 24],
  } as Record<TipId, [number, number]>,
};

const G = GEOF19;
const B = G.board;

// ─────────────────────────── Agujeros, bornes y nodos ───────────────────────────

/** Filas de un agujero: «a3», «+12», «-5». */
export function parseHole(id: string): { row: string; col: number } | null {
  const m = /^([a-j+-])(\d{1,2})$/.exec(id);
  if (!m) return null;
  const col = Number(m[2]);
  if (col < 1 || col > B.cols) return null;
  return { row: m[1], col };
}

export const holeX = (col: number) => B.cx0 + (col - 1) * B.pitch;

/** Bornes que aceptan puntas además de los agujeros (varias puntas por borne). */
export const POSTS = ['S+', 'S-', 'REF+', 'REF-'] as const;
export const isPost = (at: string) => (POSTS as readonly string[]).includes(at);
/** Zócalos de prueba de la bandeja: «X:r10:a». */
export const traySocket = (c: CompId, leg: 'a' | 'b') => `X:${c}:${leg}`;
export const parseSocket = (at: string): { comp: CompId; leg: 'a' | 'b' } | null => {
  const m = /^X:(r10|r50|r100|lamp):([ab])$/.exec(at);
  return m ? { comp: m[1] as CompId, leg: m[2] as 'a' | 'b' } : null;
};

/** Posición (x, y, z de apoyo) de un agujero, borne o zócalo. */
export function pointXY(at: string): { x: number; y: number; z: number } | null {
  const h = parseHole(at);
  if (h) return { x: holeX(h.col), y: B.rows[h.row], z: B.h };
  const S = G.supply;
  if (at === 'S+') return { x: S.postP.x, y: S.y0 - S.postLen, z: S.postP.z };
  if (at === 'S-') return { x: S.postN.x, y: S.y0 - S.postLen, z: S.postN.z };
  if (at === 'REF+') return { x: G.ref.posts.p[0], y: G.ref.posts.p[1], z: G.ref.h + G.ref.postH };
  if (at === 'REF-') return { x: G.ref.posts.n[0], y: G.ref.posts.n[1], z: G.ref.h + G.ref.postH };
  const s = parseSocket(at);
  if (s) return { x: G.tray.slots[s.comp] + (s.leg === 'a' ? -1 : 1) * G.comp.span / 2, y: G.tray.socketY, z: G.tray.h };
  return null;
}

export const isPlugPoint = (at: string) => pointXY(at) !== null;

/** Nodo eléctrico de un agujero o borne (las tiras de la protoboard unen sus cinco agujeros; los buses, toda la fila). */
export function holeNode(at: string): string {
  const h = parseHole(at);
  if (h) {
    if (h.row === '+') return 'P';
    if (h.row === '-') return 'N';
    return 'abcde'.includes(h.row) ? `T${h.col}` : `B${h.col}`;
  }
  if (at === 'S+' || at === 'S-') return at;
  if (at === 'REF+') return 'R+';
  if (at === 'REF-') return 'R-';
  const s = parseSocket(at);
  if (s) return `X:${s.comp}:${s.leg}`;
  return `?${at}`;
}

/** Distancia (cm) entre dos agujeros alineados (misma fila o misma columna); NaN si no están alineados. */
export function legSpan(a: string, b: string): number {
  const pa = parseHole(a);
  const pb = parseHole(b);
  if (!pa || !pb) return NaN;
  if (pa.row === pb.row) return Math.abs(holeX(pa.col) - holeX(pb.col));
  if (pa.col === pb.col) return Math.abs(B.rows[pa.row] - B.rows[pb.row]);
  return NaN;
}

/** Patas de un componente (x, y) en la protoboard o en su pinza de la bandeja. */
export function legsOf(w: F19World, c: CompId): { a: { x: number; y: number }; b: { x: number; y: number }; z: number } {
  const st = w.comps[c];
  if (st.at) {
    const a = pointXY(st.at.a)!;
    const b = pointXY(st.at.b)!;
    return { a: { x: a.x, y: a.y }, b: { x: b.x, y: b.y }, z: B.h };
  }
  const cx = G.tray.slots[c];
  return { a: { x: cx - G.comp.span / 2, y: G.tray.y }, b: { x: cx + G.comp.span / 2, y: G.tray.y }, z: G.tray.h };
}

/** Lugar de una punta: el agujero o borne donde está, o su lugar de reposo sobre la mesada. */
export function tipPlace(w: F19World, t: TipId): { x: number; y: number; z: number; at: string | null; stack: number } {
  const at = w.tips[t];
  if (at) {
    const p = pointXY(at)!;
    // En un borne pueden apilarse varias puntas: cada una un poco más afuera.
    const stack = isPost(at) ? (Object.keys(w.tips) as TipId[]).filter((k) => w.tips[k] === at).indexOf(t) : 0;
    return { ...p, at, stack };
  }
  const [x, y] = G.park[t];
  return { x, y, z: 0, at: null, stack: 0 };
}

// ─────────────────────────── Cajas de colisión ───────────────────────────

const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];

/** Cuerpo y patas de un componente donde está (protoboard o bandeja). */
export function compSolids(w: F19World, c: CompId): Solid[] {
  const out: Solid[] = [];
  const { a, b, z } = legsOf(w, c);
  const C = G.comp;
  const mx = (a.x + b.x) / 2;
  const my = (a.y + b.y) / 2;
  const alongX = Math.abs(b.x - a.x) >= Math.abs(b.y - a.y);
  const half = c === 'lamp' ? C.base / 2 : C.bodyLen / 2;
  const legBox = (p: { x: number; y: number }, sgn: number): Box => {
    const lz = z + (c === 'lamp' ? 0.4 : C.axisZ);
    if (alongX) {
      const e = mx + sgn * half;
      return [Math.min(p.x, e) - C.legW / 2, Math.max(p.x, e) + C.legW / 2, p.y - C.legW / 2, p.y + C.legW / 2, z, lz];
    }
    const e = my + sgn * half;
    return [p.x - C.legW / 2, p.x + C.legW / 2, Math.min(p.y, e) - C.legW / 2, Math.max(p.y, e) + C.legW / 2, z, lz];
  };
  const sa = alongX ? Math.sign(a.x - mx) || -1 : Math.sign(a.y - my) || -1;
  out.push({ obj: c, part: 'legA', b: legBox(a, sa) });
  out.push({ obj: c, part: 'legB', b: legBox(b, -sa) });
  if (c === 'lamp') {
    out.push({ obj: c, part: 'base', b: box(mx, my, z, C.base, C.base, C.baseH) });
    out.push({ obj: c, part: 'bulb', b: box(mx, my, z + C.baseH, 2 * C.bulbR, 2 * C.bulbR, C.bulbH) });
  } else {
    const zc = z + C.axisZ;
    out.push({ obj: c, part: 'body', b: alongX ? [mx - half, mx + half, my - C.bodyR, my + C.bodyR, zc - C.bodyR, zc + C.bodyR] : [mx - C.bodyR, mx + C.bodyR, my - half, my + half, zc - C.bodyR, zc + C.bodyR] });
  }
  return out;
}

/** Caja de una punta enchufada o en reposo. */
export function tipSolid(w: F19World, t: TipId): Solid {
  const p = tipPlace(w, t);
  const T = G.tip;
  const obj = t.startsWith('ps') ? 'leads' : t.startsWith('m1') ? 'mm1' : t.startsWith('m2') ? 'mm2' : `jumper${t[1]}`;
  if (!p.at) return { obj, part: `tip:${t}`, b: [p.x - T.half, p.x + T.half, p.y - T.half, p.y + T.half, 0, 0.8] };
  if (p.at === 'S+' || p.at === 'S-') {
    // Bornes horizontales de la fuente: las puntas se apilan hacia adelante.
    const y1 = p.y - p.stack * T.stack;
    return { obj, part: `tip:${t}`, b: [p.x - T.half - 0.1, p.x + T.half + 0.1, y1 - T.stack + 0.05, y1, p.z - T.half - 0.1, p.z + T.half + 0.1] };
  }
  if (p.at === 'REF+' || p.at === 'REF-') {
    const z0 = p.z + p.stack * T.stack;
    return { obj, part: `tip:${t}`, b: [p.x - T.half - 0.1, p.x + T.half + 0.1, p.y - T.half - 0.1, p.y + T.half + 0.1, z0, z0 + T.stack - 0.05] };
  }
  return { obj, part: `tip:${t}`, b: [p.x - T.half, p.x + T.half, p.y - T.half, p.y + T.half, p.z, p.z + T.h] };
}

/** Pinza del termopar: sobre el cuerpo o sobre una pata de su componente, o en reposo. */
export function thermoClipSolid(w: F19World): Solid {
  const th = w.thermo;
  if (th.clip) {
    const s = compSolids(w, th.clip);
    const part = th.spot === 'leg' ? s.find((x) => x.part === 'legB')! : s.find((x) => x.part === (th.clip === 'lamp' ? 'base' : 'body'))!;
    const cx = (part.b[0] + part.b[1]) / 2;
    const cy = (part.b[2] + part.b[3]) / 2;
    return { obj: 'thermo01', part: 'clip', b: [cx - 0.3, cx + 0.3, cy - 0.3, cy + 0.3, part.b[5], part.b[5] + 0.8] };
  }
  const [x, y] = G.thermo.park;
  return { obj: 'thermo01', part: 'clip', b: [x - 0.6, x + 0.6, y - 0.6, y + 0.6, 0, 0.8] };
}

/** Partes rígidas del montaje en el estado actual. */
export function solidsF19(w: F19World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  // Protoboard y trabas laterales.
  add('board01', 'board', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  const lk = w.board.secured ? B.lockH : B.lockH * 0.5;
  add('board01', 'lockL', [B.x0 - B.lockW, B.x0, B.lockY0, B.lockY1, 0, lk]);
  add('board01', 'lockR', [B.x1, B.x1 + B.lockW, B.lockY0, B.lockY1, 0, lk]);
  // Fuente: caja, agujas, perillas, botón, bornes y pata.
  const S = G.supply;
  add('ps01', 'body', [S.x0, S.x1, S.y0, S.y1, 0, S.h]);
  add('ps01', 'needleV', [S.needleV.x0, S.needleV.x1, S.y0 - 0.3, S.y0, S.needleV.z0, S.needleV.z1]);
  add('ps01', 'needleA', [S.needleA.x0, S.needleA.x1, S.y0 - 0.3, S.y0, S.needleA.z0, S.needleA.z1]);
  add('ps01', 'knobV', [S.knobV.x - S.knobV.r, S.knobV.x + S.knobV.r, S.y0 - 1.2, S.y0, S.knobV.z - S.knobV.r, S.knobV.z + S.knobV.r]);
  add('ps01', 'knobI', [S.knobI.x - S.knobI.r, S.knobI.x + S.knobI.r, S.y0 - 1.2, S.y0, S.knobI.z - S.knobI.r, S.knobI.z + S.knobI.r]);
  add('ps01', 'out', [S.out.x0, S.out.x1, S.y0 - 0.8, S.y0, S.out.z0, S.out.z1]);
  add('ps01', 'postP', [S.postP.x - S.postR, S.postP.x + S.postR, S.y0 - S.postLen, S.y0, S.postP.z - S.postR, S.postP.z + S.postR]);
  add('ps01', 'postN', [S.postN.x - S.postR, S.postN.x + S.postR, S.y0 - S.postLen, S.y0, S.postN.z - S.postR, S.postN.z + S.postR]);
  add('ps01', 'foot', w.supply.tilted ? [S.foot.x0, S.foot.x1, S.y0 - S.foot.d, S.y0, 0, S.foot.h] : [S.foot.x0, S.foot.x1, S.y0, S.y0 + S.foot.d, 0, S.foot.h]);
  // Bandeja.
  const Tr = G.tray;
  add('tray01', 'tray', [Tr.x0, Tr.x1, Tr.y0, Tr.y1, 0, Tr.h]);
  // Componentes (en la protoboard o en la bandeja).
  for (const c of ['r10', 'r50', 'r100', 'lamp'] as CompId[]) for (const s of compSolids(w, c)) out.push(s);
  // Multímetros.
  const M = G.meters;
  for (const id of ['m1', 'm2'] as const) {
    const m = M[id];
    const obj = id === 'm1' ? 'mm1' : 'mm2';
    add(obj, 'body', [m.x0, m.x1, M.y0, M.y1, 0, M.h]);
  }
  // Patrón con sus bornes y lector del termopar.
  const R = G.ref;
  add('ref01', 'body', [R.x0, R.x1, R.y0, R.y1, 0, R.h]);
  for (const k of ['p', 'n'] as const) add('ref01', `post${k}`, [R.posts[k][0] - R.postR, R.posts[k][0] + R.postR, R.posts[k][1] - R.postR, R.posts[k][1] + R.postR, R.h, R.h + R.postH]);
  const Th = G.thermo;
  add('thermo01', 'body', [Th.x0, Th.x1, Th.y0, Th.y1, 0, Th.h]);
  out.push(thermoClipSolid(w));
  // Puntas.
  for (const t of Object.keys(w.tips) as TipId[]) out.push(tipSolid(w, t));
  return out;
}

/** Encajes y contactos explícitos (§6): patas y puntas entran en los agujeros, puntas en los bornes, pinza sobre el componente. */
function allowed(a: Solid, b: Solid): boolean {
  const pair = (p: (s: Solid) => boolean, q: (s: Solid) => boolean) => (p(a) && q(b)) || (p(b) && q(a));
  const tip = (s: Solid) => s.part.startsWith('tip:');
  const leg = (s: Solid) => s.part === 'legA' || s.part === 'legB';
  const boardS = (s: Solid) => s.obj === 'board01' && s.part === 'board';
  const trayS = (s: Solid) => s.obj === 'tray01';
  const post = (s: Solid) => s.part.startsWith('post');
  const clip = (s: Solid) => s.obj === 'thermo01' && s.part === 'clip';
  const compPart = (s: Solid) => ['r10', 'r50', 'r100', 'lamp'].includes(s.obj);
  return pair(tip, boardS) || pair(tip, leg) || pair(leg, boardS) || pair(leg, trayS) || pair(tip, post) || pair(tip, trayS) || pair(clip, compPart);
}

/** Penetración (cm) entre dos cajas: la menor superposición por eje, o 0 si no se tocan. */
export function penetration(a: Box, b: Box): number {
  const ox = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  const oy = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  const oz = Math.min(a[5], b[5]) - Math.max(a[4], b[4]);
  return ox > 0 && oy > 0 && oz > 0 ? Math.min(ox, oy, oz) : 0;
}

/** Interpenetraciones no autorizadas mayores que `tol` (cm) entre piezas de objetos distintos (barrido en x). */
export function overlapsF19(w: F19World, tol = 0.02, only?: (s: Solid) => boolean): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF19(w).sort((p, q) => p.b[0] - q.b[0]);
  const out: Array<{ a: string; b: string; depth: number }> = [];
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length && s[j].b[0] < s[i].b[1]; j++) {
      if (s[i].obj === s[j].obj || allowed(s[i], s[j])) continue;
      if (only && !only(s[i]) && !only(s[j])) continue;
      const d = penetration(s[i].b, s[j].b);
      if (d > tol) out.push({ a: `${s[i].obj}:${s[i].part}`, b: `${s[j].obj}:${s[j].part}`, depth: Math.round(d * 1000) / 1000 });
    }
  }
  return out;
}
