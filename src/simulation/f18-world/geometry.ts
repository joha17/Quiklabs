/**
 * Geometría física de F18 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna las colisiones y el dibujo: la escena 3D lee estas MISMAS medidas y la
 * prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A: tablero de conexiones con módulos enchufables (resistores, puente y capacitores sobre bases de 14 × 8 cm con
 *   clavijas, a escala didáctica), la fuente-generador detrás a la izquierda y el osciloscopio detrás. Tres zócalos:
 *   resistor en serie, capacitor y resistor en paralelo; cuatro bornes de prueba (S, N1, N2, GND); bandeja con los
 *   módulos de repuesto a la derecha.
 * - D: conmutador de carga/descarga con palanca y contactos visibles, y llave de descarga, sobre el mismo tablero.
 * - C: multímetro acostado con su selector y el par de puntas.
 * - B: capacitor de placas de 10 × 10 cm sobre un riel: placa fija, carro con la placa móvil, tornillo micrométrico,
 *   traba, perilla de giro y lámina dieléctrica que entra desde el frente apoyada en la placa fija.
 * - E: vernier del carro, batería con su pinza, electrómetro con el capacitor patrón y la galga de 4,00 mm.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f18-contacts`).
 */
import type { F18World, NodeId, ProbeAt, SlotId, TipAt } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF18 = {
  supply: { x0: 14, x1: 52, y0: 36, y1: 56, h: 20 },
  scope: { x0: 60, x1: 126, y0: 36, y1: 60, h: 26 },
  board: { x0: 34, x1: 166, y0: 4, y1: 30, h: 1.5 },
  /** Módulo enchufable: base y cuerpo del componente encima. */
  module: { w: 14, d: 8, h: 1.2 },
  /** Zócalos (centro x, y) sobre el tablero. */
  slots: { rs: [78, 13], c: [98, 13], rp: [118, 13] } as Record<SlotId, [number, number]>,
  /** Bornes de prueba (x) en la fila de atrás del tablero (y 24–26), alto 4 cm. */
  posts: { S: 40, N1: 66, N2: 90, GND: 136 } as Record<NodeId, number>,
  postY: [24, 26] as [number, number],
  postH: 4,
  /** Conmutador (base, palanca) y llave de descarga. */
  sw: { x0: 40, x1: 58, y0: 7, y1: 21, h: 2.5, lever: { w: 3, d: 3, h: 6 } },
  key: { x0: 60, x1: 66, y0: 15, y1: 21, h: 3 },
  /** Puente del lazo donde se intercala el multímetro en serie. */
  link: { x0: 60, x1: 68, y0: 9, y1: 13, h: 2.2 },
  /** Bandeja de repuestos: lugar de cada módulo fuera del tablero. */
  tray: {
    r56k: [176, 12], r100k: [194, 12], r1k: [212, 12], jumper01: [230, 12], c10u: [176, 24], c100n: [194, 24],
  } as Record<string, [number, number]>,
  dmm: { x0: 170, x1: 196, y0: 36, y1: 56, h: 9 },
  probesHome: { x0: 200, x1: 212, y0: 40, y1: 48, h: 1.5 },
  scopeProbes: { ch1p: [130, 40], ch2p: [136, 40], gnd01: [142, 40] } as Record<string, [number, number]>,
  /** Placas: riel, placa fija (cara interna en x = fixedX), espesor de las placas, carro, tornillo y perilla. */
  plates: { railX0: 270, railX1: 352, railY0: 2, railY1: 36, railH: 2, fixedX: 290.2, py0: 20, py1: 30, pz0: 4, pz1: 14, knob: { x0: 344, x1: 350, y0: 22, y1: 28, z0: 4, z1: 10 } },
  vernier: { x0: 288, x1: 330, y0: 3, y1: 5, h: 2.4 },
  lock: { x0: 334, x1: 340, y0: 33, y1: 36, h: 4 },
  battery: { x0: 364, x1: 378, y0: 30, y1: 42, h: 8 },
  elec: { x0: 384, x1: 420, y0: 34, y1: 56, h: 14 },
  cref: { home: [424, 40] as [number, number], w: 8, d: 6, h: 3 },
  feelerHome: { x0: 340, x1: 352, y0: 40, y1: 46 },
};

const G = GEOF18;

// ─────────────────────────── Posiciones derivadas del estado ───────────────────────────

/** Cara interna de la placa móvil (x de la sala, cm). */
export const movableFaceX = (w: F18World) => G.plates.fixedX + w.plates.d * 100;
/** Espesor de una placa (cm). */
export const plateThickCm = (w: F18World) => w.params.plates.thick * 100;

/** Centro (x, y) del zócalo o del lugar en la bandeja de una pieza. */
export function partSpot(w: F18World, id: string): [number, number] {
  for (const s of ['rs', 'c', 'rp'] as SlotId[]) if (w.slots[s] === id) return G.slots[s];
  return G.tray[id] ?? [176, 12];
}

/** Dónde quedan las puntas del multímetro (centro x, y). */
export function probeSpot(at: ProbeAt): [number, number] | null {
  switch (at) {
    case 'C': return [G.slots.c[0], G.slots.c[1] + 4];
    case 'R': return [G.slots.rs[0], G.slots.rs[1] + 4];
    case 'series': return [(G.link.x0 + G.link.x1) / 2, (G.link.y0 + G.link.y1) / 2];
    case 'source': return [G.posts.S, 20.5];
    default: return null;
  }
}

/** Borne en el que está una punta del osciloscopio (x) o null si está en su gancho. */
export const tipPostX = (at: TipAt | 'GND' | 'none') => (at === 'none' ? null : G.posts[at as NodeId]);

// ─────────────────────────── Cajas de colisión ───────────────────────────

const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];

/** Partes rígidas del montaje en el estado actual. */
export function solidsF18(w: F18World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const B = G.board;
  // Fuente-generador y osciloscopio.
  add('supply01', 'body', [G.supply.x0, G.supply.x1, G.supply.y0, G.supply.y1, 0, G.supply.h]);
  add('scope01', 'body', [G.scope.x0, G.scope.x1, G.scope.y0, G.scope.y1, 0, G.scope.h]);
  // Tablero, bornes, conmutador, llave y puente del lazo.
  add('board01', 'base', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  for (const n of ['S', 'N1', 'N2', 'GND'] as NodeId[]) add('board01', `post${n}`, [G.posts[n] - 0.6, G.posts[n] + 0.6, G.postY[0], G.postY[1], B.h, B.h + G.postH]);
  const S = G.sw;
  add('switch01', 'base', [S.x0, S.x1, S.y0, S.y1, B.h, B.h + S.h]);
  const lx = (S.x0 + S.x1) / 2 + (w.sw.pos === 'charge' ? -4 : w.sw.pos === 'discharge' ? 4 : 0);
  add('switch01', 'lever', box(lx, (S.y0 + S.y1) / 2, B.h + S.h, S.lever.w, S.lever.d, S.lever.h));
  const K = G.key;
  add('switch01', 'key', [K.x0, K.x1, K.y0, K.y1, B.h, B.h + (w.sw.key ? K.h - 1 : K.h)]);
  if (w.meter.probes !== 'series') add('board01', 'link', [G.link.x0, G.link.x1, G.link.y0, G.link.y1, B.h, G.link.h]);
  // Módulos: en su zócalo o en la bandeja.
  const M = G.module;
  for (const id of [...Object.keys(w.resistors), ...Object.keys(w.caps)]) {
    if (w.objects[id]?.support === 'hand') continue;
    const [cx, cy] = partSpot(w, id);
    const onBoard = (['rs', 'c', 'rp'] as SlotId[]).some((s) => w.slots[s] === id);
    const z0 = onBoard ? B.h : 0;
    add(id, 'base', box(cx, cy, z0, M.w, M.d, M.h));
    if (id in w.caps) {
      const big = w.caps[id].polarized;
      add(id, 'body', box(cx, cy, z0 + M.h, big ? 3 : 2.4, big ? 3 : 1.2, big ? 4 : 2.6));
    } else if (id === 'jumper01') add(id, 'body', box(cx, cy, z0 + M.h, 10, 0.6, 0.6));
    else add(id, 'body', box(cx, cy, z0 + M.h + 0.4, 7, 1.6, 1.6));
  }
  // Multímetro y sus puntas.
  add('dmm01', 'body', [G.dmm.x0, G.dmm.x1, G.dmm.y0, G.dmm.y1, 0, G.dmm.h]);
  if (w.objects.probes01?.support !== 'hand') {
    const sp = probeSpot(w.meter.probes);
    if (sp) add('probes01', 'tips', box(sp[0], sp[1], B.h + (w.meter.probes === 'source' ? G.postH : 2.6), 3, 2, 1.4));
    else add('probes01', 'tips', [G.probesHome.x0, G.probesHome.x1, G.probesHome.y0, G.probesHome.y1, 0, G.probesHome.h]);
  }
  // Puntas del osciloscopio y pinza de masa: sobre su borne o en su gancho.
  const tip = (obj: string, at: TipAt | 'GND' | 'none', dx: number, dz: number) => {
    if (w.objects[obj]?.support === 'hand') return;
    const px = tipPostX(at);
    if (px === null) {
      const [hx, hy] = G.scopeProbes[obj];
      add(obj, 'body', box(hx, hy, 0, 3, 6, 1.6));
    } else add(obj, 'body', box(px + dx, (G.postY[0] + G.postY[1]) / 2, B.h + G.postH + dz, 1.6, 1.6, 3));
  };
  tip('ch1p', w.scope.ch1.tip, -0.9, 0);
  tip('ch2p', w.scope.ch2.tip, 0.9, 0);
  tip('gnd01', w.scope.ground, 0, 3.1);
  // Placas: riel, placa fija y su pie, carro con la placa móvil, tornillo, perilla, vernier y traba.
  const P = G.plates;
  add('plates01', 'rail', [P.railX0, P.railX1, P.railY0, P.railY1, 0, P.railH]);
  const th = plateThickCm(w);
  add('plates01', 'fixedStand', [P.fixedX - th - 4, P.fixedX - th, 22, 28, P.railH, P.pz0]);
  add('plates01', 'fixedPlate', [P.fixedX - th, P.fixedX, P.py0, P.py1, P.pz0, P.pz1]);
  const mx = movableFaceX(w);
  add('plates01', 'movPlate', [mx, mx + th, P.py0, P.py1, P.pz0, P.pz1]);
  add('plates01', 'carriage', [mx + th, mx + th + 4, 21, 29, P.railH, P.pz0]);
  add('plates01', 'tilt', [mx + th + 1, mx + th + 3, 23, 27, P.pz0, P.pz0 + 2]);
  add('plates01', 'screw', [mx + th + 4, P.knob.x0, 24.5, 25.5, 2.5, 3.5]);
  add('plates01', 'knob', [P.knob.x0, P.knob.x1, P.knob.y0, P.knob.y1, P.knob.z0, P.knob.z1]);
  add('plates01', 'knobStand', [P.knob.x0, P.knob.x1, 23, 27, P.railH, P.knob.z0]);
  add('plates01', 'pointer', [mx + th + 1.6, mx + th + 2.2, G.vernier.y1, 21, P.railH, P.railH + 0.6]);
  add('plates01', 'vernier', [G.vernier.x0, G.vernier.x1, G.vernier.y0, G.vernier.y1, P.railH, G.vernier.h]);
  add('plates01', 'lock', [G.lock.x0, G.lock.x1, G.lock.y0, G.lock.y1, P.railH, P.railH + G.lock.h]);
  // Lámina dieléctrica: apoyada en la cara de la placa fija, entra desde el frente.
  if (w.objects.slab01?.support !== 'hand') {
    const t = w.params.plates.slabT * 100;
    const y1 = P.py0 + 11 * w.plates.slabF;
    add('slab01', 'sheet', [P.fixedX, P.fixedX + t, y1 - 12, y1, P.railH, P.railH + 12]);
  }
  // Galga entre las placas o en su lugar.
  if (w.objects.feeler01?.support !== 'hand') {
    if (w.plates.feeler) add('feeler01', 'blade', [P.fixedX, P.fixedX + w.params.plates.feeler * 100, 21, 29, 6, 12]);
    else add('feeler01', 'blade', [G.feelerHome.x0, G.feelerHome.x1, G.feelerHome.y0, G.feelerHome.y1, 0, 0.4]);
  }
  // Batería con su pinza, electrómetro y capacitor patrón.
  const Bt = G.battery;
  add('battery01', 'body', [Bt.x0, Bt.x1, Bt.y0, Bt.y1, 0, Bt.h]);
  add('battery01', 'clip', w.plates.battery ? [Bt.x0 - 3, Bt.x0, 33, 37, 4, 6] : [Bt.x0 + 2, Bt.x0 + 6, Bt.y0 - 3, Bt.y0, 0, 1.2]);
  const E = G.elec;
  add('elec01', 'body', [E.x0, E.x1, E.y0, E.y1, 0, E.h]);
  add('elec01', 'input', [400, 404, 40, 44, E.h, E.h + 1.5]);
  if (w.objects.cref01?.support !== 'hand') {
    const C = G.cref;
    if (w.elec.refOn) add('cref01', 'body', [398, 406, 39, 45, E.h + 1.5, E.h + 1.5 + C.h]);
    else add('cref01', 'body', [C.home[0], C.home[0] + C.w, C.home[1], C.home[1] + C.d, 0, C.h]);
  }
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enchufan por diseño. */
const ALLOWED = new Set<string>([
  'slab01:sheet|plates01:fixedPlate', 'slab01:sheet|plates01:movPlate', 'feeler01:blade|plates01:fixedPlate', 'feeler01:blade|plates01:movPlate',
  'plates01:screw|plates01:knob', 'cref01:body|elec01:input',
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
export function overlapsF18(w: F18World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF18(w).sort((p, q) => p.b[0] - q.b[0]);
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
