/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus picos, sus áreas, sus rapideces, su ∫V² y sus resistencias), nunca contra la tabla
 * ideal. También selecciona qué lecturas cuentan como evidencia de cada etapa.
 */
import type { CoilId, F23World, InductionRun, ReadingF23 } from '../../simulation/f23-world/types';
import { electricEnergy, kineticLoss, peakPerSpeed } from '../../simulation/models/f23/equations';
import { mean, typeA, uQuotient } from '../../simulation/models/f23/uncertainty';
import { parseNum, type CompareKindF23, type CompareRow, type Entry, type F23Notebook, type TrialRow } from './notebook';

export const readingsOfF23 = (w: F23World): ReadingF23[] => w.readingOrder.map((id) => w.readings[id]);
export const rdF23 = (w: F23World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF23(w: F23World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

/** Lectura válida: con valor, sin bandera de calidad que la invalide. */
export const goodF23 = (r: ReadingF23 | null): r is ReadingF23 => !!r && r.valid !== false && Number.isFinite(r.value) && r.qualityFlags.length === 0;

const valid = (w: F23World, kind: ReadingF23['kind']) => readingsOfF23(w).filter((r) => r.kind === kind && goodF23(r));
export const validPeaks = (w: F23World) => valid(w, 'peak');
export const validAreas = (w: F23World) => valid(w, 'area');
export const validSpeeds = (w: F23World) => valid(w, 'speed');
export const validEnergies = (w: F23World) => valid(w, 'energy');
export const validResistances = (w: F23World, coil?: CoilId) => valid(w, 'resistance').filter((r) => !coil || r.target === coil);

export const runOfF23 = (w: F23World, r: ReadingF23 | null): InductionRun | null => (r && r.run !== undefined ? (w.runs[r.run] ?? null) : null);

/** Clase de un registro por su montaje: nominal (A, imán N adelante, bobina abierta), bobina B, invertido o con carga. */
export function runClassF23(r: ReadingF23 | null): 'nominal' | 'coilB' | 'polarity' | 'load' | 'other' {
  const s = r?.setup;
  if (!s || s.seat !== 'mid' || s.reversed || s.keeper) return 'other';
  const open = s.load === 'open' || s.load === 'none';
  if (!open) return s.load === 1 || s.load === 10 ? 'load' : 'other';
  if (s.coil === 'coilA') return s.flipped ? 'polarity' : 'nominal';
  if (s.coil === 'coilB' && !s.flipped) return 'coilB';
  return 'other';
}

/** Lecturas válidas por registro. */
function byRun(w: F23World) {
  const m = new Map<number, ReadingF23[]>();
  for (const r of readingsOfF23(w)) {
    if (r.run === undefined || !goodF23(r)) continue;
    m.set(r.run, [...(m.get(r.run) ?? []), r]);
  }
  return m;
}

/** Registros nominales con pico y rapidez en la bobina válidos (rapidez de la mano 0,3–0,7 m/s). */
export function nominalRunsF23(w: F23World): Array<{ run: number; v: number; peak: number; area: number }> {
  const out: Array<{ run: number; v: number; peak: number; area: number }> = [];
  for (const [run, rs] of byRun(w)) {
    if (runClassF23(rs[0]) !== 'nominal') continue;
    const sp = rs.find((r) => r.kind === 'speed' && r.at === 'coil');
    const pk = rs.filter((r) => r.kind === 'peak');
    const ar = rs.find((r) => r.kind === 'area' && r.lobe === 1);
    if (!sp || !pk.length || Math.abs(sp.value) < 0.3 || Math.abs(sp.value) > 0.7) continue;
    out.push({ run, v: Math.abs(sp.value), peak: Math.max(...pk.map((r) => Math.abs(r.value))), area: ar ? ar.value : NaN });
  }
  return out;
}

/** Comparaciones logradas: bobina B (área), rapidez ≥ 1,6 veces la nominal (pico), imán invertido (área). */
export function compareSetF23(w: F23World) {
  const nom = nominalRunsF23(w);
  const v0 = nom.length ? mean(nom.map((n) => n.v)) : NaN;
  let coilB = false;
  let speed = false;
  let polarity = false;
  for (const [, rs] of byRun(w)) {
    const cls = runClassF23(rs[0]);
    if (cls === 'coilB' && rs.some((r) => r.kind === 'area')) coilB = true;
    if (cls === 'polarity' && rs.some((r) => r.kind === 'area')) polarity = true;
    if (cls === 'nominal') {
      const sp = rs.find((r) => r.kind === 'speed' && r.at === 'coil');
      if (sp && rs.some((r) => r.kind === 'peak') && Number.isFinite(v0) && Math.abs(sp.value) >= 1.6 * v0) speed = true;
    }
  }
  return { coilB, speed, polarity };
}

/** Lenz: pasada con carga (1 o 10 Ω) con rapidez de entrada y salida y ∫V², y pasada abierta con ambas rapideces. */
export function lenzSetF23(w: F23World) {
  let load = false;
  let open = false;
  for (const [, rs] of byRun(w)) {
    const cls = runClassF23(rs[0]);
    const both = rs.some((r) => r.kind === 'speed' && r.at === 'in') && rs.some((r) => r.kind === 'speed' && r.at === 'out');
    if (cls === 'load' && both && rs.some((r) => r.kind === 'energy')) load = true;
    if ((cls === 'nominal' || cls === 'coilB') && both) open = true;
  }
  return { load, open };
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F23World, id: string | null, kind: ReadingF23['kind']) => {
  const r = rdF23(w, id);
  return r && r.kind === kind ? r : null;
};

/** Masa del carro con el imán (kg) a partir de lo escrito y su unidad. */
export function massKgF23(w: F23World, nb: F23Notebook): number {
  const v = cellValueF23(w, nb.setup.mass);
  const u = (nb.setup.mass.unit ?? '').trim().toLowerCase();
  return u === 'g' ? v / 1000 : v;
}

/** Un ensayo: picos, área, rapidez, k = |ε|máx/|v| y si todo es del mismo registro. */
export function expectedTrialF23(w: F23World, row: TrialRow) {
  const sp = rv(w, row.speedId, 'speed');
  const mx = rv(w, row.maxId, 'peak');
  const mn = rv(w, row.minId, 'peak');
  const ar = rv(w, row.areaId, 'area');
  const peak = Math.max(mx ? Math.abs(mx.value) : 0, mn ? Math.abs(mn.value) : 0) || NaN;
  const v = sp ? Math.abs(sp.value) : NaN;
  const runs = [sp, mx, mn, ar].filter((r): r is ReadingF23 => !!r).map((r) => r.run);
  return {
    v, peak, area: ar ? ar.value : NaN, k: peakPerSpeed(peak, v),
    uK: uQuotient(peakPerSpeed(peak, v), peak, mx?.uncertainty ?? NaN, v, sp?.uncertainty ?? NaN),
    sameRun: runs.length > 0 && runs.every((r) => r === runs[0]),
    run: runs[0],
    cls: runClassF23(sp ?? mx ?? ar ?? mn),
  };
}

/** Medias nominales de las filas de la libreta: k, área del primer lóbulo, rapidez y pico. */
export function expectedNominalF23(w: F23World, nb: F23Notebook) {
  const rows = nb.nominal.map((r) => expectedTrialF23(w, r)).filter((e) => Number.isFinite(e.k));
  const ks = rows.map((e) => e.k);
  const areas = rows.map((e) => e.area).filter(Number.isFinite);
  const p = w.params;
  return {
    n: rows.length, k: mean(ks), uK: Math.hypot(typeA(ks), ...rows.map((e) => e.uK).filter(Number.isFinite).slice(0, 1)),
    area: mean(areas), lambda: Math.abs(mean(areas)), uLambda: Math.hypot(typeA(areas), 0.006 * Math.abs(mean(areas)), p.volt.noiseV * 0.01),
    v: mean(rows.map((e) => e.v)), peak: mean(rows.map((e) => e.peak)), rows,
  };
}

/** Cociente esperado (predicción con los datos del estudiante) y medido de una comparación. */
export function expectedCompareF23(w: F23World, nb: F23Notebook, kind: CompareKindF23, row: CompareRow = nb.compare[kind]) {
  const nom = expectedNominalF23(w, nb);
  const t = expectedTrialF23(w, row);
  const NA = cellValueF23(w, nb.setup.NA);
  const NB = cellValueF23(w, nb.setup.NB);
  let expected: number;
  let measured: number;
  if (kind === 'coilB') {
    expected = NB / NA;
    measured = t.area / nom.area;
  } else if (kind === 'speed') {
    expected = t.v / nom.v;
    measured = t.peak / nom.peak;
  } else {
    expected = -1;
    measured = t.area / nom.area;
  }
  return { ...t, expected, measured, nom };
}

/** Lenz y energía con las lecturas importadas, la masa escrita y la R de la bobina medida. */
export function expectedLenzF23(w: F23World, nb: F23Notebook) {
  const L = nb.lenz;
  const oi = rv(w, L.openInId, 'speed');
  const oo = rv(w, L.openOutId, 'speed');
  const li = rv(w, L.loadInId, 'speed');
  const lo = rv(w, L.loadOutId, 'speed');
  const en = rv(w, L.energyId, 'energy');
  const m = massKgF23(w, nb);
  const RL = typeof en?.setup?.load === 'number' ? en.setup.load : NaN;
  const coil = en?.setup?.coil ?? li?.setup?.coil ?? null;
  const rB = rv(w, nb.resist.bId, 'resistance');
  const rA = rv(w, nb.resist.aId, 'resistance');
  const Rc = coil === 'coilA' ? (rA?.value ?? NaN) : (rB?.value ?? NaN);
  const RcOther = coil === 'coilA' ? (rB?.value ?? NaN) : (rA?.value ?? NaN);
  const dKopen = kineticLoss(m, Math.abs(oi?.value ?? NaN), Math.abs(oo?.value ?? NaN));
  const dKload = kineticLoss(m, Math.abs(li?.value ?? NaN), Math.abs(lo?.value ?? NaN));
  const wMag = dKload - dKopen;
  const eEl = electricEnergy(en?.value ?? NaN, RL, Rc);
  const runPeak = (r: ReadingF23 | null) => {
    if (!r || r.run === undefined) return NaN;
    const pk = readingsOfF23(w).filter((x) => x.kind === 'peak' && x.run === r.run);
    return pk.length ? Math.max(...pk.map((x) => Math.abs(x.value))) : NaN;
  };
  return {
    m, RL, Rc, dKopen, dKload, wMag, eEl, eRatio: eEl / wMag,
    /** Variante con la R de la otra bobina (F23-E33). */
    eElOther: electricEnergy(en?.value ?? NaN, RL, RcOther),
    iOpen: 0, iLoad: runPeak(en ?? li) / RL,
    braked: !!oo && !!lo && Math.abs(lo.value) < Math.abs(oo.value),
    sameRuns: !!oi && !!oo && oi.run === oo.run && !!li && !!lo && li.run === lo.run && (!en || en.run === li.run),
  };
}

/** Cálculos finales: k ± u, Λ ± u, cocientes y balance de energía. */
export function expectedCalcF23(w: F23World, nb: F23Notebook) {
  const nom = expectedNominalF23(w, nb);
  const cN = expectedCompareF23(w, nb, 'coilB');
  const cV = expectedCompareF23(w, nb, 'speed');
  const cP = expectedCompareF23(w, nb, 'polarity');
  const lz = expectedLenzF23(w, nb);
  return { k: nom.k, uK: nom.uK, lambda: nom.lambda, uLambda: nom.uLambda, ratioN: cN.measured, ratioV: cV.measured, ratioPol: cP.measured, eRatio: lz.eRatio, nNominal: nom.n };
}
