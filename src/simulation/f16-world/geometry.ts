/**
 * Geometría física de F16 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física, las colisiones y el dibujo: la escena 3D lee estas MISMAS
 * medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A: área de calentamiento cerrada (mampara trasera y laterales) con la plancha, el vaso del baño, la canasta y el
 *   termómetro de vidrio en su soporte; el baño de hielo (termo) a la derecha; la pinza delante; el soporte de sondas.
 * - D: soporte de los dos bloques (aluminio y cobre).
 * - B: calorímetro de doble pared (camisa, vaso interior de aluminio de 250 mL, tapa con orificio y agitador de anillo)
 *   y el medidor de dos canales de las sondas.
 * - C: balanza de 0,01 g, probeta de 250 mL, jarra con agua y vaso de desecho.
 * - E: dos barras de 30 cm (aluminio y cobre) en soportes trabables con mango aislante en el extremo lejano; fuente
 *   caliente sobre un riel que la acopla al extremo metálico de una barra; tres termopares con pinza; regla; registrador.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f16-contacts`).
 */
import type { BarId, BlockId, F16World, ProbeId, TcId } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF16 = {
  guard: { back: [20, 70, 54, 56, 0, 36] as Box, left: [20, 22, 14, 54, 0, 30] as Box, right: [68, 70, 14, 54, 0, 30] as Box },
  hotplate: { body: [28, 62, 18, 50, 0, 8] as Box, knob: [51, 56, 17, 18, 2, 6] as Box, power: [33, 37, 17, 18, 2, 6] as Box },
  /** Vaso del baño (eje vertical), canasta interior y termómetro de vidrio en su soporte. */
  bath: { x: 45, y: 34, r: 9, z0: 8, h: 14, water: 11 },
  thermo: { x: 51, y: 38, z0: 10, z1: 40, post: [64, 66, 36, 40, 0, 42] as Box, arm: [51, 66, 37.5, 38.5, 38, 40] as Box },
  ice: { x: 90, y: 34, r: 7, h: 14 },
  tongs: [76, 98, 6, 9, 0, 1.5] as Box,
  rack: { base: [104, 128, 46, 58, 0, 1.5] as Box, post: [115, 117, 55, 58, 1.5, 26] as Box, arm: [104, 128, 50, 52, 24, 26] as Box },
  /** Sonda: largo de la varilla (cm), mango (cm), radio. */
  probe: { rod: 16, handle: 4, r: 0.3, hr: 0.8 },
  blockRack: { box: [140, 170, 6, 16, 0, 1.5] as Box, seat: { blockAl: [148, 11], blockCu: [162, 11] } as Record<BlockId, [number, number]> },
  /** Camisa del calorímetro, vaso interior (radio interior 4,0 cm), tapa y agitador. */
  cal: { x: 190, y: 32, r: 7.5, h: 8, cupR: 4.1, cupZ0: 1.5, cupH: 5.1, bottom: 0.1, lidR: 8, lidT: 1, lidAside: [208, 54] as [number, number], stirY: 35 },
  meter: [200, 224, 24, 36, 0, 9] as Box,
  balance: { body: [235, 265, 26, 46, 0, 6] as Box, pan: { x: 250, y: 36, r: 6, h: 0.5 } },
  cylinder: { x: 282, y: 40, r: 2.2, h: 28, base: 0.8 },
  jug: { x: 300, y: 44, r: 5.5, h: 15 },
  waste: { x: 318, y: 44, r: 5, h: 10 },
  /** Barras: extremo metálico en x = 400, ejes y = 20 (aluminio) e y = 34 (cobre), eje a 10 cm. */
  bars: { x0: 400, len: 30, z: 10, r: 0.635, y: { barAl: 20, barCu: 34 } as Record<BarId, number>, posts: [410, 422], handle: 3 },
  source: { w: 12, d: 10, z0: 1, h: 15, jaw: 3, rail: [384, 400, 12, 55, 0, 1] as Box, parkY: 48 },
  ruler: [400.2, 432, 25.5, 28.5, 0, 0.5] as Box,
  tcPark: { x: [462, 468, 474], y: 39, z: 8 },
  logger: [455, 495, 40, 58, 0, 18] as Box,
};

const G = GEOF16;

// ─────────────────────────── Medidas derivadas ───────────────────────────

/** Área interior del vaso (cm²) y altura del agua sobre el fondo (cm) para `kg` de agua. */
export const cupAreaCm2 = () => Math.PI * (G.cal.cupR - 0.1) ** 2;
export const waterHeightCm = (w: F16World) => (w.cup.water * 1000) / w.params.rhoWater / cupAreaCm2();
/** Lado del cubo de un bloque (cm). */
export const blockSideCm = (w: F16World, id: BlockId) => Math.cbrt((w.blocks[id].m * 1000) / w.params.blocks[w.blocks[id].metal].rho);
/** Volumen de un bloque (cm³ = mL). */
export const blockVolMl = (w: F16World, id: BlockId) => (w.blocks[id].m * 1000) / w.params.blocks[w.blocks[id].metal].rho;
/** Base del vaso interior (x, y, z del fondo interior). */
export function cupBase(w: F16World): { x: number; y: number; z: number } {
  if (w.cup.place === 'jacket') return { x: G.cal.x, y: G.cal.y, z: G.cal.cupZ0 + G.cal.bottom };
  return { x: G.balance.pan.x, y: G.balance.pan.y, z: G.balance.body[5] + G.balance.pan.h + G.cal.bottom };
}

/** Lugar (x, y, z de la base) de un bloque. */
export function blockBase(w: F16World, id: BlockId): { x: number; y: number; z: number } {
  const b = w.blocks[id];
  const o = w.objects[id];
  switch (b.place) {
    case 'rack': {
      const [x, y] = G.blockRack.seat[id];
      return { x, y, z: G.blockRack.box[5] };
    }
    case 'bath':
      return id === 'blockAl' ? { x: 48, y: 37, z: G.bath.z0 + 1 } : { x: 45, y: 31, z: G.bath.z0 + 1 };
    case 'cal': {
      const c = cupBase(w);
      return { x: c.x, y: c.y - 1, z: c.z };
    }
    case 'balance':
      return { x: G.balance.pan.x, y: G.balance.pan.y, z: G.balance.body[5] + G.balance.pan.h };
    default:
      return o ? { x: o.pose.x, y: o.pose.y, z: o.pose.z } : { x: 0, y: 0, z: 0 };
  }
}

const PROBE_SLOT: Record<ProbeId, number> = { probe1: 0, probe2: 1 };

/** Punta de una sonda (x, y, z). */
export function probeTip(w: F16World, id: ProbeId): { x: number; y: number; z: number } {
  const p = w.probes[id];
  const i = PROBE_SLOT[id];
  switch (p.place) {
    case 'ice':
      return { x: G.ice.x - 2 + 4 * i, y: G.ice.y, z: 2 };
    case 'bath':
      return { x: 40 + 4 * i, y: 28, z: G.bath.z0 + 2 };
    case 'cal': {
      const c = cupBase(w);
      return { x: c.x + (i ? -3 : 3), y: c.y - 1, z: c.z + p.tipCm };
    }
    default:
      return { x: 108 + 16 * i, y: 51, z: 6 };
  }
}

/** x de la sala de un punto de la barra a `cm` de su extremo metálico. */
export const barX = (cm: number) => G.bars.x0 + cm;

/** y del eje de la fuente (la de la barra acoplada, o la de su estacionamiento). */
export const sourceY = (w: F16World) => (w.source.bar ? G.bars.y[w.source.bar] : G.source.parkY);

// ─────────────────────────── Cajas de colisión ───────────────────────────

const cyl = (x: number, y: number, r: number, z0: number, z1: number): Box => [x - r, x + r, y - r, y + r, z0, z1];

/** Partes rígidas del montaje en el estado actual. */
export function solidsF16(w: F16World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  // A — mampara, plancha, baño, termómetro, hielo, pinza y soporte de sondas.
  add('hotplate01', 'guardBack', G.guard.back);
  add('hotplate01', 'guardLeft', G.guard.left);
  add('hotplate01', 'guardRight', G.guard.right);
  add('hotplate01', 'body', G.hotplate.body);
  add('hotplate01', 'knob', G.hotplate.knob);
  add('hotplate01', 'power', G.hotplate.power);
  const B = G.bath;
  add('bath01', 'beaker', cyl(B.x, B.y, B.r, B.z0, B.z0 + B.h));
  add('thermo01', 'stem', [G.thermo.x - 0.4, G.thermo.x + 0.4, G.thermo.y - 0.4, G.thermo.y + 0.4, G.thermo.z0, G.thermo.z1]);
  add('thermo01', 'post', G.thermo.post);
  add('thermo01', 'arm', G.thermo.arm);
  add('ice01', 'dewar', cyl(G.ice.x, G.ice.y, G.ice.r, 0, G.ice.h));
  add('rack01', 'base', G.rack.base);
  add('rack01', 'post', G.rack.post);
  add('rack01', 'arm', G.rack.arm);
  // Sondas: varilla de la punta hacia arriba y mango.
  const P = G.probe;
  for (const id of ['probe1', 'probe2'] as const) {
    const t = probeTip(w, id);
    add(id, 'rod', [t.x - P.r, t.x + P.r, t.y - P.r, t.y + P.r, t.z, t.z + P.rod]);
    add(id, 'handle', [t.x - P.hr, t.x + P.hr, t.y - P.hr, t.y + P.hr, t.z + P.rod, t.z + P.rod + P.handle]);
  }
  // D — soporte de bloques y bloques (cubos).
  add('blockRack01', 'base', G.blockRack.box);
  for (const id of ['blockAl', 'blockCu'] as const) {
    const s = blockSideCm(w, id);
    const p = blockBase(w, id);
    add(id, 'block', [p.x - s / 2, p.x + s / 2, p.y - s / 2, p.y + s / 2, p.z, p.z + s]);
  }
  // Pinza: sobre la mesada o sosteniendo un bloque desde arriba.
  const held = w.holding && w.blocks[w.holding].place === 'tongs' ? w.holding : null;
  if (held) {
    const p = blockBase(w, held);
    const s = blockSideCm(w, held);
    add('tongs01', 'jaws', [p.x - s / 2 - 0.4, p.x + s / 2 + 0.4, p.y - 0.6, p.y + 0.6, p.z + s * 0.3, p.z + s + 1]);
    add('tongs01', 'grip', [p.x - 0.6, p.x + 0.6, p.y - 0.6, p.y + 0.6, p.z + s + 1, p.z + s + 14]);
  } else add('tongs01', 'body', G.tongs);
  // B — calorímetro: camisa, vaso (en la camisa o en el platillo), tapa y agitador.
  const C = G.cal;
  add('cal01', 'jacket', cyl(C.x, C.y, C.r, 0, C.h));
  const cb = cupBase(w);
  add('cup01', 'cup', cyl(cb.x, cb.y, C.cupR, cb.z - C.bottom, cb.z - C.bottom + C.cupH));
  if (w.cup.lid) add('lid01', 'lid', cyl(C.x, C.y, C.lidR, C.h, C.h + C.lidT));
  else add('lid01', 'lid', cyl(C.lidAside[0], C.lidAside[1], C.lidR, 0, C.lidT));
  const stroke = w.timeS < w.cup.stirUntil ? 0.8 * Math.abs(Math.sin(w.timeS * 6)) : 0;
  if (w.cup.lid) {
    const z0 = cb.z + 0.4 + stroke;
    add('stirrer01', 'rod', [C.x - 0.3, C.x + 0.3, C.stirY - 0.3, C.stirY + 0.3, z0, C.h + C.lidT + 6 + stroke]);
    add('stirrer01', 'knob', [C.x - 1, C.x + 1, C.stirY - 1, C.stirY + 1, C.h + C.lidT + 6 + stroke, C.h + C.lidT + 8 + stroke]);
  } else {
    const [x, y] = C.lidAside;
    add('stirrer01', 'rod', [x - 0.3, x + 0.3, y + 3 - 0.3, y + 3 + 0.3, C.lidT, C.lidT + 14]);
    add('stirrer01', 'knob', [x - 1, x + 1, y + 2, y + 4, C.lidT + 14, C.lidT + 16]);
  }
  add('meter01', 'body', G.meter);
  // C — balanza, probeta, jarra y desecho.
  add('balance01', 'body', G.balance.body);
  const pan = G.balance.pan;
  add('balance01', 'pan', cyl(pan.x, pan.y, pan.r, G.balance.body[5], G.balance.body[5] + pan.h));
  const Cy = G.cylinder;
  add('cyl01', 'base', cyl(Cy.x, Cy.y, Cy.r + 1.8, 0, Cy.base));
  add('cyl01', 'tube', cyl(Cy.x, Cy.y, Cy.r, Cy.base, Cy.h));
  add('jug01', 'jug', cyl(G.jug.x, G.jug.y, G.jug.r, 0, G.jug.h));
  add('waste01', 'beaker', cyl(G.waste.x, G.waste.y, G.waste.r, 0, G.waste.h));
  // E — barras con sus soportes, mango y traba; fuente en su riel; termopares; regla; registrador.
  const Bb = G.bars;
  for (const id of ['barAl', 'barCu'] as const) {
    const y = Bb.y[id];
    add(id, 'rod', [Bb.x0, Bb.x0 + Bb.len, y - Bb.r, y + Bb.r, Bb.z - Bb.r, Bb.z + Bb.r]);
    add(id, 'handle', [Bb.x0 + Bb.len - Bb.handle, Bb.x0 + Bb.len + 1, y - 1, y + 1, Bb.z - 1, Bb.z + 1]);
    add(id, 'base', [406, 428, y - 3, y + 3, 0, 1]);
    for (const px of Bb.posts) add(id, `post${px}`, [px, px + 2, y - 0.8, y + 0.8, 1, Bb.z - Bb.r]);
    add(id, 'lock', [428.5, 431, y - 2, y + 2, 0, 1.5]);
  }
  const S = G.source;
  add('source01', 'rail', S.rail);
  const sy = sourceY(w);
  if (w.source.bar && w.source.end === 'plastic') {
    const x0 = Bb.x0 + Bb.len + 1;
    add('source01', 'body', [x0 + S.jaw, x0 + S.jaw + S.w, sy - S.d / 2, sy + S.d / 2, S.z0, S.z0 + S.h]);
    add('source01', 'jaw', [x0 - 2, x0 + S.jaw, sy - 1.5, sy + 1.5, Bb.z - 1.5, Bb.z + 1.5]);
  } else {
    const xj = Bb.x0 - S.jaw + (w.source.bar ? 1 : -2);
    add('source01', 'body', [xj - S.w, xj, sy - S.d / 2, sy + S.d / 2, S.z0, S.z0 + S.h]);
    add('source01', 'jaw', [xj, xj + S.jaw, sy - 1.5, sy + 1.5, Bb.z - 1.5, Bb.z + 1.5]);
  }
  for (const [i, id] of (['tc1', 'tc2', 'tc3'] as const).entries()) {
    const tc = w.tcs[id];
    if (tc.bar) {
      const x = barX(tc.xCm);
      const y = Bb.y[tc.bar];
      add(id, 'clip', [x - 0.4, x + 0.4, y - 1.2, y + 1.2, Bb.z + Bb.r + 0.01, Bb.z + Bb.r + 1.6]);
    } else {
      const x = G.tcPark.x[i];
      add(id, 'clip', [x - 0.4, x + 0.4, G.tcPark.y - 0.6, G.tcPark.y + 0.4, G.tcPark.z, G.tcPark.z + 2.4]);
    }
  }
  add('ruler01', 'scale', G.ruler);
  add('logger01', 'body', G.logger);
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enhebran por diseño. */
const ALLOWED = new Set<string>([
  'hotplate01:guardBack|hotplate01:guardLeft', 'bath01:beaker|thermo01:stem', 'thermo01:arm|thermo01:stem', 'cup01:cup|cal01:jacket', 'lid01:lid|stirrer01:rod',
  'stirrer01:rod|cup01:cup', 'stirrer01:rod|cal01:jacket', 'balance01:pan|cup01:cup', 'tongs01:jaws|blockAl:block', 'tongs01:jaws|blockCu:block',
  'tongs01:grip|blockAl:block', 'tongs01:grip|blockCu:block',
]);
/** Contactos por familia: varillas de sonda dentro de recipientes, bloques dentro del baño o del vaso, mordaza sobre la barra, pinzas de termopar. */
const ALLOWED_FAMILY: Array<[RegExp, RegExp]> = [
  [/^probe[12]:(rod|handle)$/, /^(bath01:beaker|ice01:dewar|cup01:cup|cal01:jacket|lid01:lid|rack01:arm)$/],
  [/^block(Al|Cu):block$/, /^(bath01:beaker|cup01:cup|cal01:jacket|balance01:pan|blockRack01:base)$/],
  // La pinza baja con el bloque dentro del baño, del vaso o hasta el platillo (no los atraviesa: entra por la boca).
  [/^tongs01:(jaws|grip)$/, /^(bath01:beaker|cup01:cup|cal01:jacket|balance01:pan|blockRack01:base)$/],
  [/^source01:jaw$/, /^bar(Al|Cu):(rod|handle)$/],
  [/^source01:(body|jaw)$/, /^source01:rail$/],
  [/^tc[123]:clip$/, /^bar(Al|Cu):(rod|handle)$/],
];

const key = (a: Solid, b: Solid) => `${a.obj}:${a.part}|${b.obj}:${b.part}`;
export function allowedContact(a: Solid, b: Solid): boolean {
  if (ALLOWED.has(key(a, b)) || ALLOWED.has(key(b, a))) return true;
  const ka = `${a.obj}:${a.part}`;
  const kb = `${b.obj}:${b.part}`;
  return ALLOWED_FAMILY.some(([p, q]) => (p.test(ka) && q.test(kb)) || (p.test(kb) && q.test(ka)));
}

/** Penetración (cm) entre dos cajas: la menor superposición por eje, o 0 si no se tocan. */
export function penetration(a: Box, b: Box): number {
  const ox = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  const oy = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  const oz = Math.min(a[5], b[5]) - Math.max(a[4], b[4]);
  return ox > 0 && oy > 0 && oz > 0 ? Math.min(ox, oy, oz) : 0;
}

/** Interpenetraciones no autorizadas mayores que `tol` (cm) entre piezas de objetos distintos (barrido en x). */
export function overlapsF16(w: F16World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF16(w).sort((p, q) => p.b[0] - q.b[0]);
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

export type { TcId };
