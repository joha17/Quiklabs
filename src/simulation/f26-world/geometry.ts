/**
 * Geometría física de F26 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna las colisiones y el dibujo: la escena 3D lee estas MISMAS medidas y la
 * prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A: fuente de laboratorio detrás a la izquierda y la barrera de descarga (pulsador con 100 Ω) sobre el tablero.
 * - B: tablero LC con tres zócalos (capacitor con presillas, capacitor auxiliar en paralelo y bobina con dos tornillos),
 *   cinco bornes de prueba (S, C, K, AUX, GND) y dos bucles de cable para la pinza de corriente; bandeja de repuestos
 *   (tres capacitores y tres bobinas) a la derecha.
 * - C: dos palancas, S1 (carga a través de 220 Ω) y S2 (lazo capacitor–bobina).
 * - D: osciloscopio detrás con la punta del CH1, su pinza de masa y la pinza de corriente del CH2 colgadas a su derecha.
 * - Multímetro LCR acostado con sus puntas, a la derecha de la bandeja.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f26-contacts`).
 */
import type { F26World, NodeId, ProbeAt, SlotId, TipAt } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF26 = {
  supply: { x0: 14, x1: 52, y0: 36, y1: 56, h: 20 },
  scope: { x0: 60, x1: 126, y0: 36, y1: 60, h: 26 },
  board: { x0: 34, x1: 166, y0: 4, y1: 30, h: 1.5 },
  /** Módulos enchufables: capacitor (base 14 × 8) y bobina (base 16 × 10). */
  capModule: { w: 14, d: 8, h: 1.2 },
  indModule: { w: 16, d: 10, h: 1.2 },
  /** Zócalos (centro x, y) sobre el tablero. */
  slots: { c: [84, 12], cp: [104, 12], l: [132, 13] } as Record<SlotId, [number, number]>,
  /** Bornes de prueba (x) en la fila de atrás del tablero (y 24–26), alto 4 cm. */
  posts: { S: 40, C: 76, K: 118, AUX: 146, GND: 158 } as Record<NodeId, number>,
  postY: [24, 26] as [number, number],
  postH: 4,
  /** Base de las palancas S1 y S2 y barrera de descarga. */
  sw: { x0: 38, x1: 60, y0: 7, y1: 19, h: 2.5, s1x: 44, s2x: 54, lever: { w: 2, d: 2, h: 5 } },
  key: { x0: 62, x1: 68, y0: 15, y1: 21, h: 3 },
  /** Bucles de cable que abraza la pinza de corriente: rama de la fuente y rama de la bobina. */
  loops: { S: [66, 8], L: [150, 9] } as Record<'S' | 'L', [number, number]>,
  /** Bandeja de repuestos: lugar de cada módulo fuera del tablero. */
  tray: {
    c100u: [180, 10], c47u: [198, 10], ce100: [216, 10], l100m: [182, 24], l220m: [202, 24], lhr: [222, 24],
  } as Record<string, [number, number]>,
  dmm: { x0: 240, x1: 266, y0: 36, y1: 56, h: 9 },
  probesHome: { x0: 270, x1: 282, y0: 40, y1: 48, h: 1.5 },
  /** Ganchos de la punta del CH1, su pinza de masa y la pinza de corriente. */
  hooks: { ch1p: [131, 42], gnd01: [137, 42], clamp01: [145, 42] } as Record<string, [number, number]>,
};

const G = GEOF26;

// ─────────────────────────── Posiciones derivadas del estado ───────────────────────────

export const SLOT_IDS: SlotId[] = ['c', 'cp', 'l'];

/** Centro (x, y) del zócalo o del lugar en la bandeja de una pieza. */
export function partSpot(w: F26World, id: string): [number, number] {
  for (const s of SLOT_IDS) if (w.slots[s] === id) return G.slots[s];
  return G.tray[id] ?? [180, 10];
}

/** Medidas (ancho, fondo, alto) del cuerpo de una pieza: capacitores cilíndricos y bobinas con su carrete. */
export function partBody(w: F26World, id: string): { r: number; h: number } {
  const c = w.caps[id];
  if (c) return c.polarized ? { r: 1.3, h: 3.6 } : { r: 1.6, h: c.nominal > 60e-6 ? 4.2 : 3.2 };
  const l = w.inds[id];
  if (l) return id === 'l220m' ? { r: 3.8, h: 6.5 } : id === 'lhr' ? { r: 3.2, h: 5.5 } : { r: 3.4, h: 5.8 };
  return { r: 1, h: 1 };
}

/** Dónde quedan las puntas del multímetro (centro x, y). */
export function probeSpot(at: ProbeAt): [number, number] | null {
  switch (at) {
    case 'C': return [G.slots.c[0], G.slots.c[1] + 4.9];
    case 'L': return [G.slots.l[0], G.slots.l[1] + 6];
    case 'S': return [G.posts.S, 21];
    case 'short': return [(G.probesHome.x0 + G.probesHome.x1) / 2, (G.probesHome.y0 + G.probesHome.y1) / 2];
    default: return null;
  }
}

/** Borne en el que está la punta del CH1 o la pinza de masa (x), o null si está en su gancho. */
export const tipPostX = (at: TipAt | 'GND' | 'none') => (at === 'none' ? null : G.posts[at as NodeId]);

// ─────────────────────────── Cajas de colisión ───────────────────────────

const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];

/** Partes rígidas del montaje en el estado actual. */
export function solidsF26(w: F26World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const B = G.board;
  const tol = w.scenarios.some((s) => s.includes('S04')) ? w.params.geometryTolCm : 0;
  add('supply01', 'body', [G.supply.x0, G.supply.x1, G.supply.y0, G.supply.y1, 0, G.supply.h]);
  add('scope01', 'body', [G.scope.x0, G.scope.x1, G.scope.y0, G.scope.y1, 0, G.scope.h]);
  // Tablero, bornes y bucles de la pinza.
  add('board01', 'base', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  for (const n of Object.keys(G.posts) as NodeId[]) add('board01', `post${n}`, [G.posts[n] - 0.6, G.posts[n] + 0.6, G.postY[0], G.postY[1], B.h, B.h + G.postH]);
  for (const k of ['S', 'L'] as const) {
    const [x, y] = G.loops[k];
    add('board01', `loop${k}`, [x - 0.3, x + 0.3, y - 2, y + 2, B.h, B.h + 3.5]);
  }
  // Palancas S1 y S2 (inclinadas hacia el frente cerradas) y barrera de descarga.
  const S = G.sw;
  add('switch01', 'base', [S.x0, S.x1, S.y0, S.y1, B.h, B.h + S.h]);
  const cy = (S.y0 + S.y1) / 2;
  add('switch01', 'lever1', box(S.s1x, cy + (w.sw.s1 ? -2.4 : 2.4), B.h + S.h, S.lever.w, S.lever.d, S.lever.h));
  add('switch01', 'lever2', box(S.s2x, cy + (w.sw.s2 ? -2.4 : 2.4), B.h + S.h, S.lever.w, S.lever.d, S.lever.h));
  const K = G.key;
  add('switch01', 'key', [K.x0, K.x1, K.y0, K.y1, B.h, B.h + (w.sw.key ? K.h - 1 : K.h)]);
  // Módulos: en su zócalo o en la bandeja; presillas del capacitor y tornillos de la bobina.
  for (const id of [...Object.keys(w.caps), ...Object.keys(w.inds)]) {
    if (w.objects[id]?.support === 'hand') continue;
    const [cx0, cy0] = partSpot(w, id);
    const onBoard = SLOT_IDS.some((s) => w.slots[s] === id);
    const cx = cx0 + (onBoard ? tol : 0);
    const cy1 = cy0;
    const z0 = onBoard ? B.h : 0;
    const M = id in w.inds ? G.indModule : G.capModule;
    add(id, 'base', box(cx, cy1, z0, M.w, M.d, M.h));
    const pb = partBody(w, id);
    add(id, 'body', box(cx, cy1, z0 + M.h, 2 * pb.r, 2 * pb.r, pb.h));
  }
  const [ccx, ccy] = G.slots.c;
  const clipZ = B.h + G.capModule.h;
  // Presillas: un poste fijo a cada lado y una barra que, cerrada, apoya sobre el borde de la base; abierta, queda vertical.
  for (const [side, sg] of [['L', -1], ['R', 1]] as const) {
    const xa = ccx + sg * 7.4;
    const xb = ccx + sg * 8.4;
    add('board01', `clipPost${side}`, [Math.min(xa, xb), Math.max(xa, xb), ccy - 1.5, ccy + 1.5, B.h, clipZ + 0.5]);
    const xc = ccx + sg * 6.2;
    add('board01', `clip${side}`, w.clips
      ? [Math.min(xa, xc), Math.max(xa, xc), ccy - 1.5, ccy + 1.5, clipZ, clipZ + 0.5]
      : [Math.min(xa, xb), Math.max(xa, xb), ccy - 1.5, ccy + 1.5, clipZ + 0.5, clipZ + 2.2]);
  }
  const [lx, ly] = G.slots.l;
  for (const [i, dx] of [[1, -6.5], [2, 6.5]] as const) {
    const z = B.h + G.indModule.h;
    add('board01', `screw${i}`, [lx + dx - 0.7, lx + dx + 0.7, ly + 3 - 0.7, ly + 3 + 0.7, z, z + (w.screws ? 0.8 : 2.2)]);
  }
  // Multímetro y sus puntas.
  add('dmm01', 'body', [G.dmm.x0, G.dmm.x1, G.dmm.y0, G.dmm.y1, 0, G.dmm.h]);
  if (w.objects.probes01?.support !== 'hand') {
    const sp = probeSpot(w.meter.probes);
    if (sp && w.meter.probes !== 'short') add('probes01', 'tips', box(sp[0], sp[1], B.h + (w.meter.probes === 'S' ? G.postH : 0.2), 3, 1.6, 1.4));
    else add('probes01', 'tips', [G.probesHome.x0, G.probesHome.x1, G.probesHome.y0, G.probesHome.y1, 0, G.probesHome.h]);
  }
  // Punta del CH1 y pinza de masa: sobre su borne o en su gancho.
  const tip = (obj: string, at: TipAt | 'GND' | 'none', dz: number) => {
    if (w.objects[obj]?.support === 'hand') return;
    const px = tipPostX(at);
    if (px === null) {
      const [hx, hy] = G.hooks[obj];
      add(obj, 'body', box(hx, hy, 0, 3, 6, 1.6));
    } else add(obj, 'body', box(px, (G.postY[0] + G.postY[1]) / 2, B.h + G.postH + dz, 1.6, 1.6, 3));
  };
  tip('ch1p', w.scope.ch1.tip, 0);
  tip('gnd01', w.scope.ground, 0);
  // Pinza de corriente: cerrada sobre un bucle o en su gancho.
  if (w.objects.clamp01?.support !== 'hand') {
    if (w.clamp.at === 'none') {
      const [hx, hy] = G.hooks.clamp01;
      add('clamp01', 'jaw', box(hx, hy, 0, 4, 7, 2.4));
    } else {
      const [x, y] = G.loops[w.clamp.at];
      add('clamp01', 'jaw', box(x, y, B.h + 3.6, 4, 5, 2.6));
    }
  }
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enchufan por diseño. */
const ALLOWED = new Set<string>([]);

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
export function overlapsF26(w: F26World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF26(w).sort((p, q) => p.b[0] - q.b[0]);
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
