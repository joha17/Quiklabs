/**
 * Geometría física de F27 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna las colisiones y el dibujo: la escena 3D lee estas MISMAS medidas y la
 * prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - B: protoboard didáctico con cinco filas conductoras (IN, S, N1, N2, GND) impresas a lo largo, cuatro zócalos en
 *   serie que puentean filas vecinas (in, s1, s2, s3), un zócalo trasero `p` cableado entre IN y GND, un jack por fila
 *   en el canto frontal para el cable del generador, un borne de prueba por fila atrás y la llave de descarga. Los
 *   módulos (resistores, bobina, capacitores y puentes) son bases de 14 × 8 cm con clavijas, a escala didáctica.
 * - C: generador de funciones al fondo a la izquierda (pantalla, perillas de frecuencia y amplitud, botones).
 * - D: osciloscopio de dos canales con sus dos puntas y la pinza de masa colgadas a su derecha.
 * - E: medidor LCR con zócalo de prueba y multímetro con sus puntas, a la derecha de la bandeja de módulos.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f27-contacts`).
 */
import type { ClipAt, F27World, LeadsAt, RowId, SlotId, TipAt } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF27 = {
  gen: { x0: 14, x1: 56, y0: 34, y1: 56, h: 16 },
  scope: { x0: 62, x1: 128, y0: 34, y1: 60, h: 24 },
  board: { x0: 28, x1: 150, y0: 2, y1: 30, h: 1.5 },
  /** Filas: x de cada tira conductora (corre a lo largo de y). */
  rows: { IN: 44, S: 62, N1: 86, N2: 110, GND: 136 } as Record<RowId, number>,
  /** Módulo enchufable: base y alto de la base. */
  module: { w: 14, d: 8, h: 1.2 },
  /** Zócalos (centro x, y) sobre el tablero. */
  slots: { in: [53, 10], s1: [74, 10], s2: [98, 10], s3: [123, 10], p: [90, 19] } as Record<SlotId, [number, number]>,
  /** Jacks del cable del generador en el canto frontal (y) y bornes de prueba atrás (y, alto). */
  jackY: [2.4, 5] as [number, number],
  postY: [24.5, 26.5] as [number, number],
  postH: 4,
  key: { x0: 30, x1: 37, y0: 16, y1: 23, h: 3 },
  /** Bandeja de módulos (centros) sobre la mesada. */
  tray: {
    r10: [162, 10], r100: [178, 10], r680: [194, 10], r2k2: [210, 10], jw1: [226, 10],
    l100m: [162, 22], c100n: [178, 22], c220n: [194, 22], c10u: [210, 22], jw2: [226, 22],
  } as Record<string, [number, number]>,
  lcr: { x0: 240, x1: 272, y0: 34, y1: 54, h: 10 },
  /** Zócalo de prueba del LCR, delante del aparato. */
  lcrSocket: { x0: 246, x1: 266, y0: 20, y1: 32, h: 1.2 },
  dmm: { x0: 282, x1: 306, y0: 36, y1: 54, h: 9 },
  leadsHome: { x0: 282, x1: 294, y0: 26, y1: 32, h: 1.5 },
  scopeProbes: { ch1p: [134, 42], ch2p: [140, 42], gnd01: [146, 42] } as Record<string, [number, number]>,
  /** Lugar del cable del generador sobre la mesada (cuando no está enchufado). */
  leadHome: [40, 31] as [number, number],
};

const G = GEOF27;

/** Centro (x, y) de una pieza: zócalo, zócalo del LCR o bandeja. */
export function partSpot(w: F27World, id: string): [number, number] {
  for (const s of Object.keys(G.slots) as SlotId[]) if (w.slots[s] === id) return G.slots[s];
  if (w.lcr.part === id) return [(G.lcrSocket.x0 + G.lcrSocket.x1) / 2, (G.lcrSocket.y0 + G.lcrSocket.y1) / 2];
  return G.tray[id] ?? [162, 10];
}

/** Dónde quedan las puntas del multímetro (centro x, y) o null en su lugar. */
export function leadsSpot(at: LeadsAt): [number, number] | null {
  switch (at) {
    case 'in': return [G.slots.in[0], G.slots.in[1] + 5.5];
    case 's3': return [G.slots.s3[0], G.slots.s3[1] + 5.5];
    case 'gen': return [26, 31];
    default: return null;
  }
}

/** x del borne de una fila (o null si la punta está en su gancho). */
export const postX = (at: TipAt | ClipAt) => (at === 'none' ? null : G.rows[at as RowId]);

const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];

/** Partes rígidas del montaje en el estado actual. */
export function solidsF27(w: F27World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const B = G.board;
  add('gen01', 'body', [G.gen.x0, G.gen.x1, G.gen.y0, G.gen.y1, 0, G.gen.h]);
  add('scope01', 'body', [G.scope.x0, G.scope.x1, G.scope.y0, G.scope.y1, 0, G.scope.h]);
  add('board01', 'base', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  for (const r of Object.keys(G.rows) as RowId[]) add('board01', `post${r}`, [G.rows[r] - 0.6, G.rows[r] + 0.6, G.postY[0], G.postY[1], B.h, B.h + G.postH]);
  const K = G.key;
  add('key01', 'button', [K.x0, K.x1, K.y0, K.y1, B.h, B.h + (w.key ? K.h - 1 : K.h)]);
  // Cable del generador: la ficha en el jack de su fila (o sobre la mesada si está en la mano).
  if (w.objects.lead01?.support !== 'hand') {
    const x = G.rows[w.lead];
    add('lead01', 'plug', [x - 1.2, x + 1.2, G.jackY[0], G.jackY[1], B.h, B.h + 2.4]);
  }
  // Módulos: en su zócalo, en el LCR o en la bandeja.
  const M = G.module;
  for (const id of Object.keys(w.parts)) {
    if (w.objects[id]?.support === 'hand') continue;
    const [cx, cy] = partSpot(w, id);
    const onBoard = (Object.keys(G.slots) as SlotId[]).some((s) => w.slots[s] === id);
    const z0 = onBoard ? B.h : w.lcr.part === id ? G.lcrSocket.h : 0;
    add(id, 'base', box(cx, cy, z0, M.w, M.d, M.h));
    const k = w.parts[id].kind;
    if (k === 'C') {
      const big = w.parts[id].polarized;
      add(id, 'body', box(cx, cy, z0 + M.h, big ? 3 : 4, big ? 3 : 1.6, big ? 4.2 : 3));
    } else if (k === 'L') add(id, 'body', box(cx, cy, z0 + M.h, 6, 5, 5));
    else if (k === 'J') add(id, 'body', box(cx, cy, z0 + M.h, 10, 0.6, 0.6));
    else add(id, 'body', box(cx, cy, z0 + M.h + 0.4, 7, 1.6, 1.6));
  }
  // Medidor LCR y su zócalo; multímetro y puntas.
  add('lcr01', 'body', [G.lcr.x0, G.lcr.x1, G.lcr.y0, G.lcr.y1, 0, G.lcr.h]);
  add('lcr01', 'socket', [G.lcrSocket.x0, G.lcrSocket.x1, G.lcrSocket.y0, G.lcrSocket.y1, 0, G.lcrSocket.h]);
  add('dmm01', 'body', [G.dmm.x0, G.dmm.x1, G.dmm.y0, G.dmm.y1, 0, G.dmm.h]);
  if (w.objects.leads01?.support !== 'hand') {
    const sp = leadsSpot(w.meter.leads);
    if (sp) add('leads01', 'tips', box(sp[0], sp[1], w.meter.leads === 'gen' ? 0 : B.h + 2.2, 3, 2, 1.4));
    else add('leads01', 'tips', [G.leadsHome.x0, G.leadsHome.x1, G.leadsHome.y0, G.leadsHome.y1, 0, G.leadsHome.h]);
  }
  // Puntas del osciloscopio y pinza de masa: sobre su borne o en su gancho.
  const tip = (obj: string, at: TipAt | ClipAt, dx: number, dz: number) => {
    if (w.objects[obj]?.support === 'hand') return;
    const px = postX(at);
    if (px === null) {
      const [hx, hy] = G.scopeProbes[obj];
      add(obj, 'body', box(hx, hy, 0, 3, 6, 1.6));
    } else add(obj, 'body', box(px + dx, (G.postY[0] + G.postY[1]) / 2, B.h + G.postH + dz, 1.6, 1.6, 3));
  };
  tip('ch1p', w.scope.ch1.tip, -0.9, 0);
  tip('ch2p', w.scope.ch2.tip, 0.9, 0);
  tip('gnd01', w.scope.ground, 0, 3.1);
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enchufan por diseño. */
const ALLOWED = new Set<string>([]);

const keyOf = (a: Solid, b: Solid) => `${a.obj}:${a.part}|${b.obj}:${b.part}`;
export const allowedContact = (a: Solid, b: Solid) => ALLOWED.has(keyOf(a, b)) || ALLOWED.has(keyOf(b, a));

/** Penetración (cm) entre dos cajas: la menor superposición por eje, o 0 si no se tocan. */
export function penetration(a: Box, b: Box): number {
  const ox = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  const oy = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  const oz = Math.min(a[5], b[5]) - Math.max(a[4], b[4]);
  return ox > 0 && oy > 0 && oz > 0 ? Math.min(ox, oy, oz) : 0;
}

/** Interpenetraciones no autorizadas mayores que `tol` (cm) entre piezas de objetos distintos (barrido en x). */
export function overlapsF27(w: F27World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF27(w).sort((p, q) => p.b[0] - q.b[0]);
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
