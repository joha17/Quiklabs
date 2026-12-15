/**
 * Geometría física de F25 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna las colisiones y el dibujo: la escena 3D lee estas MISMAS medidas y la
 * prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A: fuente de continua (0–12 V, límite de 3 A) al fondo a la izquierda, con su borne S y su borne GND en el tablero.
 * - B: tablero de conexiones con cuatro zócalos para módulos enchufables (sonda de corriente, resistor de potencia,
 *   bobina y diodo de supresión) y la bandeja de repuestos a la derecha. Los módulos son bases de 14 × 8 cm (la bobina,
 *   18 × 12 cm) con clavijas, a escala didáctica.
 * - C: conmutador de palanca con los contactos de carga y descarga (de solape) sobre el mismo tablero.
 * - D: multímetro con sus puntas, sonda diferencial (canal 1) y cable de la sonda de corriente (canal 2).
 * - E: osciloscopio de dos canales detrás del tablero.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f25-contacts`).
 */
import type { DiffAt, F25World, ProbeAt, SlotId } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF25 = {
  supply: { x0: 14, x1: 52, y0: 36, y1: 56, h: 20 },
  scope: { x0: 60, x1: 126, y0: 36, y1: 60, h: 26 },
  board: { x0: 28, x1: 196, y0: 4, y1: 30, h: 1.5 },
  /** Módulo enchufable: base (la bobina usa una base mayor). */
  module: { w: 14, d: 8, h: 1.2 },
  coilBase: { w: 18, d: 12, h: 1.2 },
  /** Cuerpo de la bobina: carrete de 8 cm de diámetro y 7 cm de alto. */
  coil: { r: 4, h: 7 },
  /** Zócalos (centro x, y) sobre el tablero. */
  slots: { sense: [80, 13], rs: [104, 13], l: [132, 15], d: [166, 13] } as Record<SlotId, [number, number]>,
  /** Bornes de la fuente (x) en la fila de atrás del tablero (y 24–26), alto 4 cm. */
  posts: { S: 32, GND: 188 } as Record<'S' | 'GND', number>,
  postY: [24, 26] as [number, number],
  postH: 4,
  /** Conmutador (base, palanca). */
  sw: { x0: 38, x1: 56, y0: 7, y1: 21, h: 2.5, lever: { w: 3, d: 3, h: 6 } },
  /** Puente del lazo donde se intercala el multímetro en serie. */
  link: { x0: 60, x1: 68, y0: 9, y1: 13, h: 2.2 },
  /** Bandeja de repuestos: lugar de cada módulo fuera del tablero. */
  tray: {
    r1: [214, 11], r5: [230, 11], r10: [246, 11], jumper01: [262, 11], cs01: [278, 11],
    l300: [216, 28], l150: [236, 28], lsat: [256, 28], d01: [276, 28],
  } as Record<string, [number, number]>,
  dmm: { x0: 300, x1: 326, y0: 36, y1: 56, h: 9 },
  probesHome: { x0: 330, x1: 342, y0: 40, y1: 48, h: 1.5 },
  /** Gancho de la sonda diferencial y del cable de la sonda de corriente, junto al osciloscopio. */
  leads: { ch1p: [134, 42], ch2c: [142, 42] } as Record<string, [number, number]>,
};

const G = GEOF25;

// ─────────────────────────── Posiciones derivadas del estado ───────────────────────────

export const SLOTS_F25: SlotId[] = ['sense', 'rs', 'l', 'd'];

/** Base de un módulo: la bobina es más grande. */
export const baseOf = (w: F25World, id: string) => (id in w.coils ? G.coilBase : G.module);

/** Zócalo en que está una pieza, o null. */
export const slotOf = (w: F25World, id: string): SlotId | null => SLOTS_F25.find((s) => w.slots[s] === id) ?? null;

/** Centro (x, y) del zócalo o del lugar en la bandeja de una pieza. */
export function partSpot(w: F25World, id: string): [number, number] {
  const s = slotOf(w, id);
  if (s) return G.slots[s];
  return G.tray[id] ?? [214, 11];
}

/** Dónde quedan las puntas del multímetro (centro x, y): detrás del módulo. */
export function probeSpot(at: ProbeAt): [number, number] | null {
  switch (at) {
    case 'L': return [G.slots.l[0], G.slots.l[1] + G.coilBase.d / 2 + 1.5];
    case 'R': return [G.slots.rs[0], G.slots.rs[1] + G.module.d / 2 + 1.5];
    case 'series': return [(G.link.x0 + G.link.x1) / 2, (G.link.y0 + G.link.y1) / 2];
    case 'source': return [G.posts.S, 20.5];
    default: return null;
  }
}

/** Dónde queda la sonda diferencial (centro x, y): delante del módulo o sobre el borne S. */
export function diffSpot(at: DiffAt): [number, number] | null {
  switch (at) {
    case 'L': return [G.slots.l[0], G.slots.l[1] - G.coilBase.d / 2 - 1.5];
    case 'R': return [G.slots.rs[0], G.slots.rs[1] - G.module.d / 2 - 1.5];
    case 'S': return [G.posts.S, (G.postY[0] + G.postY[1]) / 2];
    default: return null;
  }
}

/** Ficha BNC del sensor de corriente (centro x, y) en su zócalo. */
export const jackSpot = (): [number, number] => [G.slots.sense[0] + 4.5, G.slots.sense[1]];

// ─────────────────────────── Cajas de colisión ───────────────────────────

export const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];

/** Cajas propias de un módulo con su base apoyada en z0 y centrada en (cx, cy). */
export function moduleSolids(w: F25World, id: string, cx: number, cy: number, z0: number): Array<[string, Box]> {
  const o = w.objects[id];
  const out: Array<[string, Box]> = [];
  if (!o) return out;
  if (o.kind === 'inductor') {
    const B = G.coilBase;
    out.push(['base', box(cx, cy, z0, B.w, B.d, B.h)]);
    out.push(['body', box(cx, cy, z0 + B.h, G.coil.r * 2, G.coil.r * 2, G.coil.h)]);
    // Núcleo de hierro: sobresale del carrete por arriba.
    out.push(['core', box(cx, cy, z0 + B.h + G.coil.h, 3, 3, 1.4)]);
    return out;
  }
  const M = G.module;
  out.push(['base', box(cx, cy, z0, M.w, M.d, M.h)]);
  if (o.kind === 'resistor') out.push(['body', box(cx, cy, z0 + M.h, 8, 2.4, 2.4)]);
  else if (o.kind === 'jumper') out.push(['body', box(cx, cy, z0 + M.h, 10, 0.6, 0.6)]);
  else if (o.kind === 'diode') out.push(['body', box(cx, cy, z0 + M.h + 0.3, 3, 1, 1)]);
  else if (o.kind === 'sensor') {
    out.push(['body', box(cx - 1.5, cy, z0 + M.h, 6, 4, 2.6)]);
    out.push(['jack', box(cx + 4.5, cy, z0 + M.h, 1.6, 1.6, 1.4)]);
  }
  return out;
}

const MODULE_KINDS = new Set(['resistor', 'jumper', 'inductor', 'diode', 'sensor']);
export const isModuleF25 = (w: F25World, id: string) => MODULE_KINDS.has(w.objects[id]?.kind ?? '');

/** Partes rígidas del montaje en el estado actual. */
export function solidsF25(w: F25World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const B = G.board;
  // Fuente y osciloscopio.
  add('supply01', 'body', [G.supply.x0, G.supply.x1, G.supply.y0, G.supply.y1, 0, G.supply.h]);
  add('scope01', 'body', [G.scope.x0, G.scope.x1, G.scope.y0, G.scope.y1, 0, G.scope.h]);
  // Tablero, bornes, conmutador y puente del lazo.
  add('board01', 'base', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  for (const n of ['S', 'GND'] as const) add('board01', `post${n}`, [G.posts[n] - 0.6, G.posts[n] + 0.6, G.postY[0], G.postY[1], B.h, B.h + G.postH]);
  const S = G.sw;
  add('switch01', 'base', [S.x0, S.x1, S.y0, S.y1, B.h, B.h + S.h]);
  const lx = (S.x0 + S.x1) / 2 + (w.sw.pos === 'charge' ? -4 : w.sw.pos === 'discharge' ? 4 : 0);
  add('switch01', 'lever', box(lx, (S.y0 + S.y1) / 2, B.h + S.h, S.lever.w, S.lever.d, S.lever.h));
  if (w.meter.probes !== 'series') add('board01', 'link', [G.link.x0, G.link.x1, G.link.y0, G.link.y1, B.h, G.link.h]);
  // Módulos: en su zócalo o en la bandeja.
  for (const id of Object.keys(w.objects)) {
    if (!isModuleF25(w, id) || w.objects[id].support === 'hand') continue;
    const [cx, cy] = partSpot(w, id);
    const z0 = slotOf(w, id) ? B.h : 0;
    for (const [part, b] of moduleSolids(w, id, cx, cy, z0)) add(id, part, b);
  }
  // Multímetro y sus puntas.
  add('dmm01', 'body', [G.dmm.x0, G.dmm.x1, G.dmm.y0, G.dmm.y1, 0, G.dmm.h]);
  if (w.objects.probes01?.support !== 'hand') {
    const sp = probeSpot(w.meter.probes);
    if (sp) add('probes01', 'tips', box(sp[0], sp[1], B.h + (w.meter.probes === 'source' ? G.postH : 2.6), 3, 2, 1.4));
    else add('probes01', 'tips', [G.probesHome.x0, G.probesHome.x1, G.probesHome.y0, G.probesHome.y1, 0, G.probesHome.h]);
  }
  // Sonda diferencial (canal 1): delante del módulo medido, sobre el borne S o en su gancho.
  if (w.objects.ch1p?.support !== 'hand') {
    const sp = diffSpot(w.scope.ch1.at);
    if (sp) add('ch1p', 'body', box(sp[0], sp[1], B.h + (w.scope.ch1.at === 'S' ? G.postH : 0.4), 3, 1.6, 2.4));
    else add('ch1p', 'body', box(G.leads.ch1p[0], G.leads.ch1p[1], 0, 3, 6, 1.6));
  }
  // Cable de la sonda de corriente (canal 2): enchufado al sensor o en su gancho.
  if (w.objects.ch2c?.support !== 'hand') {
    const on = w.scope.ch2.plugged && !!w.slots.sense && w.objects[w.slots.sense]?.kind === 'sensor';
    if (on) {
      const [jx, jy] = jackSpot();
      add('ch2c', 'plug', box(jx, jy, B.h + G.module.h + 1.4, 1.6, 1.6, 2.4));
    } else add('ch2c', 'plug', box(G.leads.ch2c[0], G.leads.ch2c[1], 0, 3, 6, 1.6));
  }
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enchufan por diseño. */
const ALLOWED = new Set<string>(['ch2c:plug|cs01:jack']);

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
export function overlapsF25(w: F25World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF25(w).sort((p, q) => p.b[0] - q.b[0]);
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

/** Cajas de los objetos apoyados (no en la mano) que choca una caja dada; excluye el propio objeto. */
export function hitsAt(w: F25World, id: string, b: Box): Solid[] {
  return solidsF25(w).filter((s) => s.obj !== id && penetration(s.b, b) > 0.02);
}
