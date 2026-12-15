/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus componentes terrestres, su mapa, su eje, sus desvíos de brújula y sus series de la
 * bobina), su incertidumbre y el modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como
 * evidencia.
 */
import type { F21World, ReadingF21 } from '../../simulation/f21-world/types';
import { angleFromXDeg, fieldFromDeflection, inclinationDeg, linearFit, magnitude, momentFromAxial, squareCoilCenter } from '../../simulation/models/f21/equations';
import { uDeflection, uMoment } from '../../simulation/models/f21/uncertainty';
import { parseNum, type AxialRow, type CoilIRow, type CoilNRow, type Entry, type F21Notebook, type MapRow, type SuperRow } from './notebook';

export const readingsOfF21 = (w: F21World): ReadingF21[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF21, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF21 = (w: F21World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF21(w: F21World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

/** Diferencia angular con signo a − b en (−180, 180]. */
export const dAngF21 = (a: number, b: number) => {
  const d = (((a - b) % 360) + 540) % 360 - 180;
  return d === -180 ? 180 : d;
};

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_FIELD = ['OFF', 'UNPLUGGED', 'SHIELDED', 'NO_ZERO', 'RANGE_CHANGED', 'BAD_ZERO', 'UNSETTLED', 'CLIPPED', 'TRANSIENT', 'OPEN_CIRCUIT', 'AXIS_OFF', 'REVERSED', 'IRON_NEAR'];
export const BAD_DIAL = ['MOVING', 'PARALLAX', 'TILTED', 'TOO_CLOSE'];
export const BAD_CURRENT = ['TRANSIENT', 'OPEN_CIRCUIT'];

const valid = (w: F21World, kind: ReadingF21['kind'], flags: string[]) => readingsOfF21(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validFieldsF21 = (w: F21World, probe?: string) => valid(w, 'field', BAD_FIELD).filter((r) => !probe || r.target === probe);
export const validHeadingsF21 = (w: F21World) => valid(w, 'heading', BAD_DIAL);
export const validDipsF21 = (w: F21World) => valid(w, 'dip', [...BAD_DIAL, 'OFF_MERIDIAN']);
export const validCurrentsF21 = (w: F21World) => valid(w, 'current', BAD_CURRENT);

/** Eje de una lectura de la sonda 1: 'x' (giro ≈ 0°), 'y' (≈ 90°), 'z' (inclinada ≈ 90°) o null. */
export function axisOfF21(r: ReadingF21 | null): 'x' | 'y' | 'z' | null {
  const s = r?.setup;
  if (!s || s.yaw === undefined || s.pitch === undefined) return null;
  if (s.pitch > 80) return 'z';
  if (Math.abs(s.pitch) > 5) return null;
  const y = ((s.yaw % 360) + 360) % 360;
  if (y < 5 || y > 355) return 'x';
  if (Math.abs(y - 90) < 5) return 'y';
  return null;
}

const poseKey = (r: ReadingF21) => `${r.setup?.magnetOn}|${r.setup?.mx}|${r.setup?.my}|${r.setup?.mDeg}`;
const posKey = (r: ReadingF21) => `${r.setup?.px}|${r.setup?.py}`;

/** Lecturas terrestres válidas: sonda 1 con cero absoluto y el imán guardado; brújula en la mesada; inclinómetro en el meridiano. */
export function earthSetF21(w: F21World) {
  const f = validFieldsF21(w, 'p1').filter((r) => !r.setup?.magnetOn && r.setup?.zeroMode === 'abs');
  return {
    heading: validHeadingsF21(w).some((r) => !r.setup?.magnetOn && !r.setup?.cOnGrid),
    dip: validDipsF21(w).length > 0,
    x: f.some((r) => axisOfF21(r) === 'x'),
    y: f.some((r) => axisOfF21(r) === 'y'),
    z: f.some((r) => axisOfF21(r) === 'z'),
  };
}

/** Puntos del mapa con Bx y By válidas, mismo imán: el mayor número de lugares distintos de un mismo montaje del imán. */
export function mapPointsF21(w: F21World): number {
  const groups = new Map<string, Map<string, Set<string>>>();
  for (const r of validFieldsF21(w, 'p1')) {
    if (!r.setup?.magnetOn) continue;
    const ax = axisOfF21(r);
    if (ax !== 'x' && ax !== 'y') continue;
    const g = groups.get(poseKey(r)) ?? new Map<string, Set<string>>();
    g.set(posKey(r), (g.get(posKey(r)) ?? new Set()).add(ax));
    groups.set(poseKey(r), g);
  }
  let best = 0;
  for (const g of groups.values()) best = Math.max(best, [...g.values()].filter((s) => s.size === 2).length);
  return best;
}

/** Posiciones de superposición: rumbo válido con la brújula y el imán en la cuadrícula y Bx válida en el mismo punto y montaje. */
export function superPointsF21(w: F21World): number {
  const fx = validFieldsF21(w, 'p1').filter((r) => r.setup?.magnetOn && axisOfF21(r) === 'x');
  const set = new Set<string>();
  for (const h of validHeadingsF21(w)) {
    const s = h.setup;
    if (!s?.cOnGrid || !s.magnetOn) continue;
    if (fx.some((r) => poseKey(r) === poseKey(h) && Math.abs((r.setup?.px ?? NaN) - (s.cx ?? NaN)) < 0.05 && Math.abs((r.setup?.py ?? NaN) - (s.cy ?? NaN)) < 0.05)) set.add(`${s.cx}|${s.cy}`);
  }
  return set.size;
}

/** Lecturas válidas de la sonda 2 en el eje de la bobina. */
const coilFields = (w: F21World) => validFieldsF21(w, 'p2');

/** Serie B(I): el mayor número de corrientes distintas (0,1 A) con un mismo N, y si incluye una negativa. */
export function coilISetF21(w: F21World): { n: number; negative: boolean } {
  const by = new Map<number, Set<number>>();
  for (const r of coilFields(w)) {
    const N = r.setup?.N ?? 0;
    by.set(N, (by.get(N) ?? new Set()).add(Math.round((r.setup?.I ?? 0) * 10)));
  }
  let best = { n: 0, negative: false };
  for (const s of by.values()) {
    const neg = [...s].some((k) => k < 0);
    if (s.size > best.n || (s.size === best.n && neg)) best = { n: s.size, negative: neg };
  }
  return best;
}

/** Serie B(N): el mayor número de vueltas distintas con la misma corriente (±0,02 A, distinta de cero). */
export function coilNSetF21(w: F21World): number {
  const by = new Map<number, Set<number>>();
  for (const r of coilFields(w)) {
    const I = r.setup?.I ?? 0;
    if (Math.abs(I) < 0.05) continue;
    const k = Math.round(I * 50);
    by.set(k, (by.get(k) ?? new Set()).add(r.setup?.N ?? 0));
  }
  return Math.max(0, ...[...by.values()].map((s) => s.size));
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F21World, id: string | null, kind: ReadingF21['kind']) => {
  const r = rdF21(w, id);
  return r && r.kind === kind ? r : null;
};
const v = (r: ReadingF21 | null) => (r ? r.value : NaN);

/** Lado del marco (m) escrito. */
export const setupF21 = (w: F21World, nb: F21Notebook) => ({ a: cellValueF21(w, nb.setup.a) });

/** Campo terrestre: Bh, inclinación, módulo y declinación de las lecturas del cuadro. */
export function expectedEarthF21(w: F21World, nb: F21Notebook) {
  const e = nb.earth;
  const h = rv(w, e.hId, 'heading');
  const bx = v(rv(w, e.bxId, 'field'));
  const by = v(rv(w, e.byId, 'field'));
  const bz = v(rv(w, e.bzId, 'field'));
  const bh = magnitude(bx, by);
  const uF = w.params.uB.fieldUT;
  return {
    bx, by, bz, bh, incl: inclinationDeg(bh, -bz), bTotal: magnitude(bx, by, bz), decl: h ? dAngF21(h.value, 0) : NaN, heading0: h ? h.value : NaN, uBh: Math.hypot(uF, 0.1 / Math.sqrt(12)),
    dipRead: v(rv(w, e.dId, 'dip')),
    /** El norte se tomó con la brújula cerca del imán (en la cuadrícula) o del acero. */
    nearSource: !!h && (!!h.setup?.magnetOn || Math.hypot((h.setup?.ironX ?? 999) - 30, (h.setup?.ironY ?? 999) - 20) < 25),
    offMeridian: !!rv(w, e.dId, 'dip')?.qualityFlags.includes('OFF_MERIDIAN'),
    axesOk: axisOfF21(rv(w, e.bxId, 'field')) === 'x' && axisOfF21(rv(w, e.byId, 'field')) === 'y' && axisOfF21(rv(w, e.bzId, 'field')) === 'z',
  };
}

/** Punto del mapa: |B| y ángulo desde +x de la componente horizontal medida. */
export function expectedMapF21(w: F21World, row: MapRow) {
  const a = rv(w, row.bxId, 'field');
  const b = rv(w, row.byId, 'field');
  const bx = v(a);
  const by = v(b);
  return {
    bx, by, mag: magnitude(bx, by), ang: angleFromXDeg(bx, by),
    samePlace: !!a && !!b && a.setup?.px === b.setup?.px && a.setup?.py === b.setup?.py,
    sameMagnet: !!a && !!b && poseKey(a) === poseKey(b),
    axesOk: axisOfF21(a) === 'x' && axisOfF21(b) === 'y',
    px: a?.setup?.px ?? NaN, py: a?.setup?.py ?? NaN,
  };
}

/** Eje del imán: distancias de cada lectura al centro del imán (cm) y razón con la componente terrestre restada. */
export function expectedAxialF21(w: F21World, nb: F21Notebook, row: AxialRow = nb.axial) {
  const a = rv(w, row.aId, 'field');
  const b = rv(w, row.bId, 'field');
  const ex = expectedEarthF21(w, nb).bx;
  const dist = (r: ReadingF21 | null) => (r?.setup ? Math.hypot((r.setup.px ?? NaN) - (r.setup.mx ?? NaN), (r.setup.py ?? NaN) - (r.setup.my ?? NaN)) : NaN);
  const r1 = dist(a);
  const r2 = dist(b);
  const b1 = v(a) - ex;
  const b2 = v(b) - ex;
  const m = momentFromAxial(b2 * 1e-6, r2 / 100);
  return {
    r1, r2, b1, b2, ratio: b1 / b2, ratioRaw: v(a) / v(b), m,
    uM: uMoment(m, r2 / 100, w.params.uB.posCm / 100, b2, Math.hypot(w.params.uB.fieldUT, w.params.uB.fieldUT)),
    near: !!a && (a.qualityFlags.includes('NEAR_FIELD') || r1 < 2.5 * w.params.magnet.len - 1e-9),
    sameMagnet: !!a && !!b && poseKey(a) === poseKey(b),
  };
}

/** Superposición: desvío de la brújula respecto del norte, B por la brújula (Bh·tan θ) y por la sonda (Bx − B_Tx). */
export function expectedSuperF21(w: F21World, nb: F21Notebook, row: SuperRow) {
  const h = rv(w, row.hId, 'heading');
  const b = rv(w, row.bId, 'field');
  const earth = expectedEarthF21(w, nb);
  const theta = h ? dAngF21(h.value, earth.heading0) : NaN;
  const bh = earth.bh;
  return {
    theta, bComp: fieldFromDeflection(bh, theta), bHall: v(b) - earth.bx, uComp: uDeflection(bh, earth.uBh, theta, w.params.uB.deg),
    samePlace: !!h && !!b && h.setup?.cOnGrid === true && Math.abs((b.setup?.px ?? NaN) - (h.setup?.cx ?? NaN)) < 0.05 && Math.abs((b.setup?.py ?? NaN) - (h.setup?.cy ?? NaN)) < 0.05 && poseKey(h) === poseKey(b),
  };
}

/** B en el centro con I = 0 (componente terrestre a lo largo del eje) de la Tabla B. */
export function coilZeroF21(w: F21World, nb: F21Notebook): number {
  for (const row of nb.coilIRows) {
    const i = rv(w, row.iId, 'current');
    const b = rv(w, row.bId, 'field');
    if (i && b && Math.abs(i.value) < 0.005) return b.value;
  }
  return NaN;
}

/** Fila de la Tabla B: B_bobina = B − B(I = 0). */
export function expectedCoilIF21(w: F21World, nb: F21Notebook, row: CoilIRow) {
  const i = rv(w, row.iId, 'current');
  const b = rv(w, row.bId, 'field');
  const b0 = coilZeroF21(w, nb);
  return {
    I: v(i), B: v(b), b0, bCoil: v(b) - b0,
    sameRun: !!i && !!b && Math.abs((i.setup?.I ?? NaN) - (b.setup?.I ?? NaN)) < 0.01 && i.setup?.N === b.setup?.N && i.setup?.polarity === b.setup?.polarity,
    N: b?.setup?.N ?? NaN,
  };
}

/** Fila de la Tabla C: B_bobina = B − B(I = 0) con el mismo eje. */
export function expectedCoilNF21(w: F21World, nb: F21Notebook, row: CoilNRow) {
  const n = rv(w, row.nId, 'turns');
  const i = rv(w, row.iId, 'current');
  const b = rv(w, row.bId, 'field');
  const b0 = coilZeroF21(w, nb);
  return {
    N: v(n), I: v(i), B: v(b), bCoil: v(b) - b0,
    sameRun: !!n && !!b && !!i && n.value === b.setup?.N && i.setup?.N === b.setup?.N && Math.abs((i.setup?.I ?? NaN) - (b.setup?.I ?? NaN)) < 0.01,
  };
}

/** Bh, inclinación, momento del imán, razón axial, pendientes de B(I) y B(N), intersección y la teoría de la bobina. */
export function expectedCalcF21(w: F21World, nb: F21Notebook) {
  const earth = expectedEarthF21(w, nb);
  const ax = expectedAxialF21(w, nb);
  const rowsI = nb.coilIRows.map((r) => expectedCoilIF21(w, nb, r)).filter((e) => Number.isFinite(e.I) && Number.isFinite(e.B));
  const fitI = linearFit(rowsI.map((e) => e.I), rowsI.map((e) => e.B));
  const rowsN = nb.coilNRows.map((r) => expectedCoilNF21(w, nb, r)).filter((e) => Number.isFinite(e.N) && Number.isFinite(e.bCoil));
  const fitN = linearFit(rowsN.map((e) => e.N), rowsN.map((e) => e.bCoil));
  const { a } = setupF21(w, nb);
  const nI = rowsI.length ? rowsI[0].N : NaN;
  const uF = w.params.uB.fieldUT;
  const spanI = rowsI.length ? Math.max(...rowsI.map((e) => e.I)) - Math.min(...rowsI.map((e) => e.I)) : NaN;
  const spanN = rowsN.length ? Math.max(...rowsN.map((e) => e.N)) - Math.min(...rowsN.map((e) => e.N)) : NaN;
  const iN = rowsN.length ? rowsN.reduce((s, e) => s + e.I, 0) / rowsN.length : NaN;
  return {
    bh: earth.bh, uBh: earth.uBh, incl: earth.incl, m: ax.m, uM: ax.uM, ratio: ax.ratio,
    kI: fitI ? fitI.b : NaN, b0: fitI ? fitI.a : NaN, uKI: fitI ? Math.hypot(fitI.ub, (Math.SQRT2 * uF) / spanI) : NaN,
    kN: fitN ? fitN.b : NaN, uKN: fitN ? Math.hypot(fitN.ub, (Math.SQRT2 * uF) / spanN) : NaN,
    kTheory: squareCoilCenter(nI, 1, a) * 1e6, kCircle: (4e-7 * Math.PI * nI) / (2 * (a / 2)) * 1e6, nI, iN, a,
  };
}
