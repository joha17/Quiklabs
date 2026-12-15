/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus cargas, sus separaciones, sus fuerzas, su sonda y su mapa), su incertidumbre y el
 * modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F17World, ReadingF17 } from '../../simulation/f17-world/types';
import { keFromSlope, linearFit, magnitude, powerExponent } from '../../simulation/models/f17/equations';
import { combinedMean, mean, uField, uKe } from '../../simulation/models/f17/uncertainty';
import { parseNum, type CoulombRow, type Entry, type F17Notebook } from './notebook';

export const readingsOfF17 = (w: F17World): ReadingF17[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF17, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF17 = (w: F17World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF17(w: F17World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_RULER = ['PARALLAX', 'DRIFT'];
/** Fuerza: lo que la satura, la deja sin origen o escala, la toma en movimiento o mide otra cosa que la interacción A–B. */
export const BAD_FORCE = [
  'UNPLUGGED', 'CLIPPED', 'LOW_RATE', 'UNSTABLE', 'NO_ZERO', 'ZERO_LOADED', 'UNCALIBRATED', 'TILTED', 'POST_IMPACT', 'CAL_MASS_ON', 'MOVING', 'SHIELDED', 'DRIFT', 'CONTACT',
];
export const BAD_PROBE = ['UNPLUGGED', 'CLIPPED', 'PROBE_NO_ZERO', 'ZERO_LOADED', 'UNSTABLE', 'PERTURBING', 'NO_TEST_CHARGE'];
export const BAD_POTENTIAL = ['NO_REF', 'UNSTABLE', 'CLIPPED'];
export const BAD_VOLTAGE = ['UNPLUGGED', 'NO_CONTACT', 'OPEN_CIRCUIT', 'SAME_NET', 'REVERSED', 'SUPPLY_OFF', 'METER_NO_ZERO', 'ZERO_LOADED', 'TRANSIENT'];

const valid = (w: F17World, kind: ReadingF17['kind'], flags: string[]) => readingsOfF17(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validCharges = (w: F17World) => valid(w, 'charge', []);
export const validRulers = (w: F17World) => valid(w, 'ruler', BAD_RULER);
export const validForces = (w: F17World) => valid(w, 'force', BAD_FORCE);
export const validProbes = (w: F17World) => valid(w, 'probeForce', BAD_PROBE);
export const validPotentials = (w: F17World) => valid(w, 'potential', BAD_POTENTIAL);
export const validVoltages = (w: F17World) => valid(w, 'voltage', BAD_VOLTAGE);

/** Serie de Coulomb: fuerzas válidas con las mismas cargas, en posiciones del carro separadas al menos 1,5 cm. */
export function coulombSeriesF17(w: F17World): ReadingF17[] {
  const by = new Map<number, ReadingF17[]>();
  for (const r of validForces(w)) {
    const v = r.setup?.chargeVersion ?? -1;
    by.set(v, [...(by.get(v) ?? []), r]);
  }
  let best: ReadingF17[] = [];
  for (const rs of by.values()) {
    const picked: ReadingF17[] = [];
    for (const r of rs) if (!picked.some((p) => Math.abs((p.setup?.railCm ?? 0) - (r.setup?.railCm ?? 0)) < 1.5)) picked.push(r);
    if (picked.length > best.length) best = picked;
  }
  return best;
}

/** Superposición: componentes x e y válidas en un mismo punto con dos fuentes y con tres. */
export function superpositionSetF17(w: F17World) {
  const pr = validProbes(w);
  const pairs = (n: number) => {
    const out: Array<{ key: string; x: ReadingF17; y: ReadingF17 }> = [];
    for (const x of pr) {
      if (x.target !== 'x' || (x.setup?.sources ?? '').split('+').filter(Boolean).length !== n) continue;
      const y = pr.find((r) => r.target === 'y' && r.setup?.boardVersion === x.setup?.boardVersion && r.setup?.probeGx === x.setup?.probeGx && r.setup?.probeGy === x.setup?.probeGy);
      if (y) out.push({ key: `${x.setup?.probeGx},${x.setup?.probeGy}`, x, y });
    }
    return out;
  };
  const two = pairs(2);
  const three = pairs(3);
  return { two: two.length > 0, three: three.length > 0, samePoint: two.some((a) => three.some((b) => a.key === b.key)) };
}

/** Puntos distintos del papel medidos con la misma frontera (versión del papel) y filas y distintas. */
export function mapSetF17(w: F17World): { points: number; rows: number } {
  const by = new Map<number, Map<string, number>>();
  for (const r of validVoltages(w)) {
    const v = r.setup?.paperVersion ?? -1;
    const m = by.get(v) ?? new Map<string, number>();
    m.set(`${r.px},${r.py}`, r.py ?? NaN);
    by.set(v, m);
  }
  let best = { points: 0, rows: 0 };
  for (const m of by.values()) {
    const rows = new Set([...m.values()]).size;
    if (m.size > best.points) best = { points: m.size, rows };
  }
  return best;
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F17World, id: string | null, kind: ReadingF17['kind'] | ReadingF17['kind'][]) => {
  const r = rdF17(w, id);
  const ks = Array.isArray(kind) ? kind : [kind];
  return r && ks.includes(r.kind) ? r : null;
};

/** Cargas leídas del generador (C). */
export function chargesF17(w: F17World, nb: F17Notebook) {
  const a = rv(w, nb.charges.q1Id, 'charge');
  const b = rv(w, nb.charges.q2Id, 'charge');
  return { q1: a ? a.value * 1e-9 : NaN, q2: b ? b.value * 1e-9 : NaN, uq: w.params.uB.chargeNc * 1e-9 };
}

/** Fila de Coulomb: r (m) de la regla, 1/r² (1/m²) y |F| (N); si r viene del calibre es la separación entre superficies. */
export function expectedCoulombRowF17(w: F17World, row: CoulombRow) {
  const r = rv(w, row.rId, ['ruler', 'gap']);
  const f = rv(w, row.fId, 'force');
  const rM = r ? r.value / 100 : NaN;
  const F = f ? f.value / 1000 : NaN;
  return {
    r: rM, invR2: 1 / (rM * rM), fAbs: Math.abs(F), F,
    /** r tomada como separación entre superficies (calibre). */
    gap: r?.kind === 'gap',
    /** La regla y la fuerza son del mismo montaje (carro y cargas). */
    samePlace: !!r && !!f && r.kind === 'ruler' && Math.abs((r.setup?.railCm ?? NaN) - (f.setup?.railCm ?? NaN)) < 0.05 && r.setup?.chargeVersion === f.setup?.chargeVersion,
    chargeVersion: f?.setup?.chargeVersion ?? null,
    configVersion: f?.configVersion ?? null,
  };
}

const filledRows = (w: F17World, nb: F17Notebook) => nb.coulombRows.filter((r) => r.rId && r.fId).map((r) => expectedCoulombRowF17(w, r)).filter((e) => Number.isFinite(e.invR2) && Number.isFinite(e.fAbs));

/** Ajuste |F| = a + b/r², ke = b/|q₁q₂| con su u, exponente n del ajuste log-log y sentido de la fuerza. */
export function expectedFitF17(w: F17World, nb: F17Notebook) {
  const rows = filledRows(w, nb);
  const fit = linearFit(rows.map((e) => e.invR2), rows.map((e) => e.fAbs));
  const { q1, q2, uq } = chargesF17(w, nb);
  const slope = fit ? fit.b : NaN;
  const kExp = keFromSlope(slope, q1, q2);
  const uSlope = fit ? Math.max(fit.ub, 1e-4 * Math.abs(slope)) : NaN;
  const signs = rows.map((e) => Math.sign(e.F)).filter((s) => s !== 0);
  const sense = signs.length ? (mean(signs) < 0 ? 'attractive' : 'repulsive') : '';
  return {
    n: rows.length, slope, uSlope, kExp, uKExp: uKe(kExp, slope, uSlope, q1, uq, q2, uq), nExp: powerExponent(rows.map((e) => e.r), rows.map((e) => e.fAbs)), sense,
    /** Filas de la serie con cargas o configuración del sensor distintas (réplica mezclada). */
    mixed: new Set(rows.map((e) => e.chargeVersion)).size > 1 || new Set(rows.map((e) => e.configVersion)).size > 1,
  };
}

/** Repeticiones a 10 cm: |F| media (N) con u combinada (tipo A + tipo B del sensor). */
export function expectedRepeatsF17(w: F17World, nb: F17Notebook) {
  const ok = new Set(validForces(w).map((r) => r.id));
  const reps = nb.repeatIds.map((id) => rv(w, id, 'force')).filter((r): r is ReadingF17 => !!r);
  const vals = reps.map((r) => Math.abs(r.value) / 1000);
  const F10 = vals.length ? mean(vals) : NaN;
  const uB = w.params.uB.forceMn / 1000;
  return {
    F10, uF10: vals.length >= 2 ? combinedMean(vals, uB) : NaN, uB,
    /** Repeticiones válidas, tomadas cerca de 10 cm (±0,5 cm en la regla). */
    validNear10: reps.filter((r) => ok.has(r.id) && Math.abs((r.setup?.railCm ?? 0) - 10) <= 0.5).length,
  };
}

/** Superposición: |F| neta con tres fuentes, aporte de la tercera, E neto = |F|/q y u. */
export function expectedSuperF17(w: F17World, nb: F17Notebook) {
  const p = w.params;
  const s = nb.sup;
  const comp = (id: string | null) => {
    const r = rv(w, id, 'probeForce');
    return r ? r.value / 1000 : NaN;
  };
  const f2x = comp(s.two.fxId);
  const f2y = comp(s.two.fyId);
  const f3x = comp(s.three.fxId);
  const f3y = comp(s.three.fyId);
  const q = rv(w, s.qId, 'charge');
  const qt = q ? Math.abs(q.value) * 1e-9 : NaN;
  const F3 = magnitude(f3x, f3y);
  const uF = Math.SQRT2 * p.uB.probeMn / 1000;
  const E = F3 / qt;
  const r2 = rdF17(w, s.two.fxId);
  const r3 = rdF17(w, s.three.fxId);
  return {
    F3, fc3x: f3x - f2x, fc3y: f3y - f2y, F2: magnitude(f2x, f2y), Enet: E, uEnet: uField(E, F3, uF, qt, p.uB.chargeNc * 1e-9),
    /** Error típico: sumar magnitudes en lugar de componentes. */
    scalarSums: [Math.abs(f3x) + Math.abs(f3y), magnitude(f2x, f2y) + magnitude(f3x - f2x, f3y - f2y)],
    samePoint: !!r2 && !!r3 && r2.setup?.probeGx === r3.setup?.probeGx && r2.setup?.probeGy === r3.setup?.probeGy,
    sameBoard: [s.two, s.three].every((pp) => {
      const a = rdF17(w, pp.fxId);
      const b = rdF17(w, pp.fyId);
      return !a || !b || a.setup?.boardVersion === b.setup?.boardVersion;
    }),
  };
}

/** Mapa del papel: E en el eje (V/m) por ajuste lineal de V contra x en la fila más poblada; u del ajuste y del voltímetro. */
export function expectedMapF17(w: F17World, nb: F17Notebook) {
  const p = w.params;
  const rs = nb.map.vIds.map((id) => rv(w, id, 'voltage')).filter((r): r is ReadingF17 => !!r && Number.isFinite(r.value) && r.px !== null && r.py !== null);
  const rows = new Map<number, ReadingF17[]>();
  for (const r of rs) rows.set(r.py!, [...(rows.get(r.py!) ?? []), r]);
  const axis = [...rows.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  const fit = axis.length >= 2 ? linearFit(axis.map((r) => r.px! / 100), axis.map((r) => r.value)) : null;
  const span = axis.length >= 2 ? (Math.max(...axis.map((r) => r.px!)) - Math.min(...axis.map((r) => r.px!))) / 100 : NaN;
  const E = fit ? Math.abs(fit.b) : NaN;
  const uE = fit ? Math.hypot(fit.ub, (Math.SQRT2 * p.uB.voltageV) / span) : NaN;
  const src = rv(w, nb.map.sourceId, 'supply');
  return {
    Epaper: E, uEpaper: uE, nAxis: axis.length, supplyV: src ? src.value : NaN,
    /** Lecturas del mapa con fronteras distintas (versión del papel). */
    mixed: new Set(rs.map((r) => r.setup?.paperVersion)).size > 1,
  };
}

export function expectedCalcF17(w: F17World, nb: F17Notebook) {
  const fit = expectedFitF17(w, nb);
  const rep = expectedRepeatsF17(w, nb);
  const sup = expectedSuperF17(w, nb);
  const map = expectedMapF17(w, nb);
  return {
    slope: fit.slope, kExp: fit.kExp, uKExp: fit.uKExp, nExp: fit.nExp, F10: rep.F10, uF10: rep.uF10, Enet: sup.Enet, uEnet: sup.uEnet, Epaper: map.Epaper, uEpaper: map.uEpaper,
  };
}
