/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus resistencias aisladas, sus corrientes y sus caídas), su incertidumbre y el montaje
 * con que se tomó cada lectura, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F20World, ReadingF20 } from '../../simulation/f20-world/types';
import { parseHole } from '../../simulation/f20-world/geometry';
import { NETWORK_IDS_F20 } from '../../simulation/f20-world/world';
import { mixedNetworkReq, parallel, series } from '../../simulation/models/f20/equations';
import { uParallel2, uSum } from '../../simulation/models/f20/uncertainty';
import { NET_IDS_F20, parseNum, type Entry, type F20Notebook, type FaultRow, type MixedRow, type ParallelRow, type SeriesRow } from './notebook';

export const readingsOfF20 = (w: F20World): ReadingF20[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF20, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF20 = (w: F20World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF20(w: F20World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

/** Lo que invalida cualquier lectura: sin señal, transitorio, saturada, sin cero o sin calibrar, con daño o placa corrida. */
export const BAD_ANY = ['UNPLUGGED', 'OCCLUDED', 'UNSTABLE', 'THERMAL', 'CLIPPED', 'FUSE', 'POST_DAMAGE', 'DRIFT', 'PARALLAX'];
export const BAD_VOLTAGE = [...BAD_ANY, 'SERIES_V'];
export const BAD_CURRENT = [...BAD_ANY, 'NO_ZERO', 'UNCALIBRATED', 'STALE', 'REVERSED', 'BURDEN'];
export const BAD_OHM = [...BAD_ANY, 'NO_ZERO', 'INVALID'];

const ok = (r: ReadingF20, flags: string[]) => Number.isFinite(r.value) && r.valid !== false && !bad(r, flags);
const of = (w: F20World, kind: ReadingF20['kind'], flags: string[]) => readingsOfF20(w).filter((r) => r.kind === kind && ok(r, flags));
export const validVoltagesF20 = (w: F20World) => of(w, 'voltage', BAD_VOLTAGE).filter((r) => r.setup.supplyOn);
export const validCurrentsF20 = (w: F20World) => of(w, 'current', BAD_CURRENT).filter((r) => r.setup.supplyOn);
export const validOhmsF20 = (w: F20World) => of(w, 'resistance', BAD_OHM);

/** Cantidad de cargas en la firma del ensayo (antes de «|S=»). */
export const loadCountF20 = (sig: string) => {
  const items = sig.split('|')[0];
  return items ? items.split(',').length : 0;
};
const loadsOf = (sig: string) => (sig.split('|')[0] || '').split(',').filter(Boolean).map((x) => x.split('=')[0]);

/** Resistencia aislada (en la bandeja) de una pieza, la última válida. */
export function isolatedOhmF20(w: F20World, id: string): ReadingF20 | null {
  const rs = validOhmsF20(w).filter((r) => r.setup.isolated && r.setup.across[0] === id);
  return rs.length ? rs[rs.length - 1] : null;
}

// ─────────────────────────── Mapa de la placa ───────────────────────────

const holesOf = (r: ReadingF20) => r.setup.holes.map((h) => parseHole(h));
/** Continuidad en una franja: dos agujeros distintos de la misma columna y la misma mitad, ≤ 2 Ω. */
export const isStripReading = (r: ReadingF20) => {
  const [a, b] = holesOf(r);
  return r.kind === 'resistance' && !!a && !!b && a.col === b.col && a.row !== b.row && /[a-j]/.test(a.row) && r.setup.nodes[0] === r.setup.nodes[1] && ok(r, BAD_OHM) && r.value < 2;
};
/** A través del canal: misma columna, una punta en a–e y otra en f–j, sin continuidad (OL). */
export const isGapReading = (r: ReadingF20) => {
  const [a, b] = holesOf(r);
  const half = (row: string) => ('abcde'.includes(row) ? 'T' : 'fghij'.includes(row) ? 'B' : '');
  return r.kind === 'resistance' && !!a && !!b && a.col === b.col && !!half(a.row) && !!half(b.row) && half(a.row) !== half(b.row)
    && (r.qualityFlags.includes('OL') || r.qualityFlags.includes('OPEN')) && !bad(r, BAD_OHM);
};
/** A lo largo de un bus: mismo bus, columnas separadas ≥ 20; continuidad (≤ 2 Ω) o abierto si está partido. */
export const isRailReading = (r: ReadingF20) => {
  const [a, b] = holesOf(r);
  if (r.kind !== 'resistance' || !a || !b || a.row !== b.row || !/[PNpn]/.test(a.row) || Math.abs(a.col - b.col) < 20 || bad(r, BAD_OHM)) return false;
  return (Number.isFinite(r.value) && r.value < 2) || r.qualityFlags.includes('OL') || r.qualityFlags.includes('OPEN');
};
export function boardSetF20(w: F20World) {
  const rs = readingsOfF20(w);
  return { strip: rs.some(isStripReading), gap: rs.some(isGapReading), rail: rs.some(isRailReading) };
}

// ─────────────────────────── Serie, paralelo y red mixta ───────────────────────────

/** Ensayos en serie: dos cargas, la corriente total pasa por las dos; dos corrientes válidas y la caída en cada una. */
export function seriesSetF20(w: F20World): string[] {
  const out: string[] = [];
  const cur = validCurrentsF20(w).filter((r) => r.setup.total && r.setup.series.length === 2 && loadCountF20(r.setup.sig) === 2 && r.setup.net === 'none');
  for (const sig of new Set(cur.map((r) => r.setup.sig))) {
    const loads = loadsOf(sig);
    const vs = validVoltagesF20(w).filter((r) => r.setup.sig === sig && r.setup.across.length === 1 && loads.includes(r.setup.across[0]));
    if (cur.filter((r) => r.setup.sig === sig).length >= 2 && new Set(vs.map((r) => r.setup.across[0])).size >= 2) out.push(sig);
  }
  return out;
}

/** Ensayos en paralelo: dos cargas, corriente total por ninguna sola, corriente de cada rama y la tensión del paralelo. */
export function parallelSetF20(w: F20World): string[] {
  const out: string[] = [];
  const cur = validCurrentsF20(w).filter((r) => loadCountF20(r.setup.sig) === 2 && r.setup.net === 'none');
  for (const sig of new Set(cur.filter((r) => r.setup.total && r.setup.series.length === 0).map((r) => r.setup.sig))) {
    const branches = new Set(cur.filter((r) => r.setup.sig === sig && !r.setup.total && r.setup.series.length === 1).map((r) => r.setup.series[0]));
    const v = validVoltagesF20(w).some((r) => r.setup.sig === sig && r.setup.across.length >= 1);
    if (branches.size >= 2 && v) out.push(sig);
  }
  return out;
}

/** Red mixta: R1…R8 aisladas, R_eq de los bornes, R3 en el circuito, I total, ≥ 3 caídas y la corriente de R7–R8. */
export function mixedSetF20(w: F20World) {
  const ohm = validOhmsF20(w);
  const cur = validCurrentsF20(w).filter((r) => r.setup.net === 'ok');
  const vs = validVoltagesF20(w).filter((r) => r.setup.net === 'ok' && r.setup.across.length >= 1);
  return {
    isolated: NETWORK_IDS_F20.every((id) => !!isolatedOhmF20(w, id)),
    req: ohm.some((r) => r.setup.network && r.setup.net === 'ok'),
    r3In: ohm.some((r) => !r.setup.isolated && r.setup.net === 'ok' && r.setup.across.includes('r3')),
    total: cur.some((r) => r.setup.total),
    drops: new Set(vs.map((r) => r.setup.across.join('+'))).size >= 3,
    branch: cur.some((r) => r.setup.series.includes('r7') && r.setup.series.includes('r8')),
  };
}

/** Falla: lecturas con la rama R7–R8 abierta (total y otra) y, después, la corriente total con la red recuperada. */
export function faultSetF20(w: F20World) {
  const open = [...validCurrentsF20(w), ...validVoltagesF20(w)].filter((r) => r.setup.net === 'open78');
  const openTotal = open.filter((r) => r.kind === 'current' && r.setup.total);
  const t0 = openTotal.length ? Math.min(...openTotal.map((r) => r.t)) : Infinity;
  return {
    open: openTotal.length >= 1 && open.length >= 2,
    recovered: validCurrentsF20(w).some((r) => r.setup.net === 'ok' && r.setup.total && r.t > t0),
  };
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F20World, id: string | null, kind: ReadingF20['kind']) => {
  const r = rdF20(w, id);
  return r && r.kind === kind ? r : null;
};
const val = (r: ReadingF20 | null, scale = 1) => (r ? r.value * scale : NaN);
const mA = 1e-3;

/** Serie: R_eq de las resistencias aisladas, I predicha con la tensión de la fuente leída, ΣV y potencia entregada. */
export function expectedSeriesF20(w: F20World, row: SeriesRow) {
  const ra = rv(w, row.raId, 'resistance');
  const rb = rv(w, row.rbId, 'resistance');
  const i = rv(w, row.iId, 'current');
  const i2 = rv(w, row.i2Id, 'current');
  const v1 = rv(w, row.v1Id, 'voltage');
  const v2 = rv(w, row.v2Id, 'voltage');
  const vs = rv(w, row.vsId, 'voltage');
  const req = series(val(ra), val(rb));
  const I = val(i, mA);
  const rows = [i, i2, v1, v2, vs].filter((x): x is ReadingF20 => !!x);
  return {
    req, uReq: uSum(ra?.uncertainty ?? NaN, rb?.uncertainty ?? NaN), iPred: val(vs) / req, sumV: val(v1) + val(v2), p: val(vs) * I, I, I2: val(i2, mA),
    V1: val(v1), V2: val(v2), Vs: val(vs), Ra: val(ra), Rb: val(rb),
    sameCircuit: rows.every((x) => x.setup.sig === rows[0].setup.sig),
    sameSetV: rows.every((x) => x.setup.setV === rows[0].setup.setV),
  };
}

/** Paralelo: R_eq de Ra y Rb aisladas, ΣI de ramas y corriente de cada rama predicha con la tensión del paralelo. */
export function expectedParallelF20(w: F20World, nb: F20Notebook, row: ParallelRow) {
  const ra = rv(w, nb.series.raId, 'resistance');
  const rb = rv(w, nb.series.rbId, 'resistance');
  const it = rv(w, row.iTotId, 'current');
  const i1 = rv(w, row.i1Id, 'current');
  const i2 = rv(w, row.i2Id, 'current');
  const v = rv(w, row.vId, 'voltage');
  const Ra = val(ra);
  const Rb = val(rb);
  const rows = [it, i1, i2, v].filter((x): x is ReadingF20 => !!x);
  return {
    req: parallel(Ra, Rb), uReq: uParallel2(Ra, ra?.uncertainty ?? NaN, Rb, rb?.uncertainty ?? NaN), reqSeries: series(Ra, Rb),
    sumI: val(i1, mA) + val(i2, mA), iTot: val(it, mA), I1: val(i1, mA), I2: val(i2, mA), i1Pred: val(v) / Ra, i2Pred: val(v) / Rb, V: val(v),
    sameCircuit: rows.every((x) => x.setup.sig === rows[0].setup.sig),
    sameSetV: rows.every((x) => x.setup.setV === rows[0].setup.setV),
    /** La corriente tomada como total es de una rama (F20-E07). */
    totalIsBranch: !!it && !it.setup.total,
  };
}

type NetR = Record<(typeof NET_IDS_F20)[number], number>;

/** Red mixta: R_eq predicha con las ocho resistencias aisladas, I predicha y residuos de Kirchhoff con lo medido. */
export function expectedMixedF20(w: F20World, row: MixedRow) {
  const R = Object.fromEntries(NET_IDS_F20.map((k) => [k, val(rv(w, row.rIds[k], 'resistance'))])) as NetR;
  const U = Object.fromEntries(NET_IDS_F20.map((k) => [k, rv(w, row.rIds[k], 'resistance')?.uncertainty ?? NaN])) as NetR;
  const reqPred = mixedNetworkReq(R);
  // u de R_eq por derivadas numéricas respecto de cada resistencia.
  let u2 = 0;
  for (const k of NET_IDS_F20) {
    const h = Math.max(1e-6, Math.abs(R[k]) * 1e-6);
    const d = (mixedNetworkReq({ ...R, [k]: R[k] + h }) - reqPred) / h;
    u2 += (d * U[k]) ** 2;
  }
  const nominal = Object.fromEntries(NET_IDS_F20.map((k) => [k, w.parts[k]?.nominal ?? NaN])) as NetR;
  const vs = rv(w, row.vsId, 'voltage');
  const it = rv(w, row.iTotId, 'current');
  const i78 = rv(w, row.i78Id, 'current');
  const v1 = rv(w, row.v1Id, 'voltage');
  const v234 = rv(w, row.v234Id, 'voltage');
  const v5 = rv(w, row.v5Id, 'voltage');
  const v678 = rv(w, row.v678Id, 'voltage');
  const req = rv(w, row.reqId, 'resistance');
  const r3In = rv(w, row.r3InId, 'resistance');
  const Itot = val(it, mA);
  const I78 = val(i78, mA);
  const V678 = val(v678);
  const live = [vs, it, i78, v1, v234, v5, v678].filter((x): x is ReadingF20 => !!x);
  return {
    R, reqPred, uReqPred: Math.sqrt(u2), reqNominal: mixedNetworkReq(nominal), iPred: val(vs) / reqPred, Vs: val(vs), Itot, I78,
    V1: val(v1), V234: val(v234), V5: val(v5), V678, reqMeasured: val(req), uReqMeasured: req?.uncertainty ?? NaN, r3In: val(r3In),
    kcl: Itot - V678 / R.r6 - I78,
    kvl: val(vs) - (val(v1) + val(v234) + val(v5) + V678),
    sameCircuit: live.every((x) => x.setup.sig === live[0].setup.sig),
    sameSetV: live.every((x) => x.setup.setV === live[0].setup.setV),
    anyOpen: live.some((x) => x.setup.net === 'open78'),
    /** Alguna «caída» es en realidad una tensión de nodo respecto del negativo (no hay pieza entre las puntas). */
    nodeVoltage: [v1, v234, v5, v678].some((x) => !!x && x.setup.across.length === 0),
    r3InSitu: !!rdF20(w, row.rIds.r3) && rdF20(w, row.rIds.r3)!.kind === 'resistance' && !rdF20(w, row.rIds.r3)!.setup.isolated,
  };
}

/** Falla: R_eq con la rama R7–R8 abierta (R1 + R234 + R5 + R6) y corrientes abierta/recuperada. */
export function expectedFaultF20(w: F20World, nb: F20Notebook, row: FaultRow) {
  const m = expectedMixedF20(w, nb.mixed);
  const R = m.R;
  const reqOpen = R.r1 + parallel(R.r2, R.r3, R.r4) + R.r5 + R.r6;
  const it = rv(w, row.iTotId, 'current');
  const i78 = rv(w, row.i78Id, 'current');
  const v678 = rv(w, row.v678Id, 'voltage');
  const itr = rv(w, row.iTotRecId, 'current');
  const i78r = rv(w, row.i78RecId, 'current');
  return {
    reqOpen, Itot: val(it, mA), I78: val(i78, mA), V678: val(v678), ItotRec: val(itr, mA), I78Rec: val(i78r, mA),
    openOk: [it, i78, v678].every((x) => !x || x.setup.net === 'open78'),
    recOk: [itr, i78r].every((x) => !x || x.setup.net === 'ok'),
  };
}

/** Cálculos: R_eq de los tres circuitos, I de la red con su R_eq medida, residuos y balance de potencia. */
export function expectedCalcF20(w: F20World, nb: F20Notebook) {
  const s = expectedSeriesF20(w, nb.series);
  const p = expectedParallelF20(w, nb, nb.parallel);
  const m = expectedMixedF20(w, nb.mixed);
  const iMixed = m.Vs / m.reqMeasured;
  const vsR = rdF20(w, nb.mixed.vsId);
  const uI = Math.abs(iMixed) * Math.hypot((vsR?.uncertainty ?? NaN) / m.Vs, m.uReqMeasured / m.reqMeasured);
  const R234 = parallel(m.R.r2, m.R.r3, m.R.r4);
  const R678 = parallel(m.R.r6, m.R.r7 + m.R.r8);
  const pAbsorbed = m.V1 ** 2 / m.R.r1 + m.V234 ** 2 / R234 + m.V5 ** 2 / m.R.r5 + m.V678 ** 2 / R678;
  return {
    reqSeries: s.req, uReqSeries: s.uReq, reqParallel: p.req, uReqParallel: p.uReq, reqMixed: m.reqPred, uReqMixed: m.uReqPred,
    iMixed, uIMixed: uI, kcl: m.kcl, kvl: m.kvl, pSupplied: m.Vs * m.Itot, pAbsorbed, reqNominal: m.reqNominal,
    seriesAsParallel: p.req, parallelAsSeries: p.reqSeries,
  };
}
