/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus masas, sus temperaturas, sus posiciones y sus retardos), su incertidumbre y el modo
 * activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { CondRun, F16World, ReadingF16 } from '../../simulation/f16-world/types';
import { cupCapacity, equilibriumTemp, fourierFlux, gradient, specificHeatByMixing } from '../../simulation/models/f16/equations';
import { propagate } from '../../simulation/models/f16/uncertainty';
import { parseNum, TABLE_C_F16, TABLE_K_F16, type CondRow, type Entry, type F16Notebook, type MixRow } from './notebook';

export const readingsOfF16 = (w: F16World): ReadingF16[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF16, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF16 = (w: F16World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF16(w: F16World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_MASS = ['NO_ZERO', 'UNSTABLE', 'CUP_NOT_TARED'];
export const BAD_PROBE = [
  'UNPLUGGED', 'NO_ZERO', 'UNCALIBRATED', 'UNSTABLE', 'CLIPPED', 'NOT_SOAKED', 'NOT_MIXED', 'IN_AIR', 'TRANSIENT', 'LID_OFF', 'SLOW_TRANSFER', 'DRY_CONTACT', 'SPILLED', 'POST_IMPACT',
  'CONFIG_CHANGED',
];
export const BAD_THERMO = ['PARALLAX', 'UNSTABLE'];
export const BAD_SCALE = ['PARALLAX'];
export const BAD_DELAY = ['UNPLUGGED', 'WRONG_BAR', 'OCCLUDED', 'TILTED', 'LOW_RATE', 'CONFIG_CHANGED', 'TC_MOVED', 'DRIFT', 'NO_ORIGIN', 'NO_RISE'];
export const BAD_BAR = ['UNPLUGGED', 'WRONG_BAR', 'OCCLUDED', 'TILTED', 'NO_ZERO', 'CONFIG_CHANGED', 'TC_MOVED', 'DRIFT'];

const okR = (r: ReadingF16) => Number.isFinite(r.value) && r.valid !== false;
const valid = (w: F16World, kind: ReadingF16['kind'], flags: string[]) => readingsOfF16(w).filter((r) => r.kind === kind && okR(r) && !bad(r, flags));
export const validMasses = (w: F16World, target?: string) => valid(w, 'mass', BAD_MASS).filter((r) => !target || r.target === target);
export const validVolumes = (w: F16World) => valid(w, 'volume', BAD_SCALE);
export const validRulers = (w: F16World) => valid(w, 'ruler', BAD_SCALE);
/** Lecturas de sonda válidas (por destino: ice, bath, metal, water0, mix). */
export const validProbe = (w: F16World, target?: string) =>
  readingsOfF16(w).filter((r) => r.kind === 'temperature' && r.instrumentId.startsWith('probe') && okR(r) && !bad(r, BAD_PROBE) && (!target || r.target === target));
export const validThermo = (w: F16World) => readingsOfF16(w).filter((r) => r.instrumentId === 'thermo01' && okR(r) && !bad(r, BAD_THERMO));
export const validDelays = (w: F16World) => valid(w, 'delay', BAD_DELAY);
export const validBarTemps = (w: F16World) => readingsOfF16(w).filter((r) => r.kind === 'temperature' && r.instrumentId === 'logger01' && okR(r) && !bad(r, BAD_BAR));

export const runOfF16 = (w: F16World, r: ReadingF16 | null): CondRun | null => (r && r.run !== undefined ? (w.runs[r.run] ?? null) : null);

/** Metales con una T de equilibrio válida (en ensayos distintos). */
export function mixMetalsF16(w: F16World): string[] {
  const out = new Set<string>();
  for (const r of validProbe(w, 'mix')) if (r.setup?.metal) out.add(r.setup.metal);
  return [...out];
}

/** Barras con al menos dos retardos válidos del mismo registro. */
export function condBarsF16(w: F16World): string[] {
  const by = new Map<string, Set<string>>();
  for (const r of validDelays(w)) {
    const run = runOfF16(w, r);
    if (!run?.bar || r.setup?.bar !== run.bar) continue;
    const k = `${run.bar}|${run.id}`;
    by.set(k, new Set([...(by.get(k) ?? []), r.channel ?? '']));
  }
  return [...new Set([...by.entries()].filter(([, s]) => s.size >= 2).map(([k]) => k.split('|')[0]))];
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F16World, id: string | null, kind: ReadingF16['kind']) => {
  const r = rdF16(w, id);
  return r && r.kind === kind ? r : null;
};
const v = (r: ReadingF16 | null) => (r ? r.value : NaN);

/** Montaje escrito: c del agua, c del vaso y sección de la barra (con los valores de la guía si faltan). */
export function setupF16(w: F16World, nb: F16Notebook) {
  const cw = cellValueF16(w, nb.setup.cWater);
  const cc = cellValueF16(w, nb.setup.cCup);
  const A = cellValueF16(w, nb.setup.area);
  return { cWater: Number.isFinite(cw) ? cw : 4186, cCup: Number.isFinite(cc) ? cc : 900, area: Number.isFinite(A) ? A : Math.PI * w.params.bar.r ** 2 };
}

/** C_cal = m_vaso·c_vaso con la masa leída del vaso vacío. */
export function expectedCalibF16(w: F16World, nb: F16Notebook) {
  const s = setupF16(w, nb);
  const cup = rv(w, nb.calib.cupId, 'mass');
  const m = v(cup) / 1000;
  const C = cupCapacity(m, s.cCup);
  return { m, C, uC: propagate((x) => cupCapacity(x[0], s.cCup), [m], [w.params.uB.massG / 1000]), target: cup?.target ?? null };
}

/** Una fila de mezcla: ΔT, c del metal con C_cal, sin C_cal, con temperaturas redondeadas y T_eq predicha con la tabla. */
export function expectedMixF16(w: F16World, nb: F16Notebook, row: MixRow) {
  const s = setupF16(w, nb);
  const cal = expectedCalibF16(w, nb);
  const Ccal = Number.isFinite(parseNum(nb.calib.Ccal)) ? parseNum(nb.calib.Ccal) : cal.C;
  const mm = v(rv(w, row.mmId, 'mass')) / 1000;
  const mw = v(rv(w, row.mwId, 'mass')) / 1000;
  const tw0 = rv(w, row.tw0Id, 'temperature');
  const tm0 = rv(w, row.tm0Id, 'temperature');
  const teq = rv(w, row.teqId, 'temperature');
  const Tw0 = v(tw0);
  const Tm0 = v(tm0);
  const Teq = v(teq);
  const c = specificHeatByMixing(mw, s.cWater, Tw0, Ccal, Teq, mm, Tm0);
  const cTab = TABLE_C_F16[row.metal] ?? NaN;
  const uM = w.params.uB.massG / 1000;
  const uT = w.params.uB.probeC;
  const f = (x: number[]) => specificHeatByMixing(x[0], s.cWater, x[1], x[2], x[3], x[4], x[5]);
  const uC = propagate(f, [mw, Tw0, Ccal, Teq, mm, Tm0], [uM, uT, cal.uC, uT, uM, uT]);
  const mmR = rv(w, row.mmId, 'mass');
  return {
    mm, mw, Tw0, Tm0, Teq, dTw: Teq - Tw0, dTm: Tm0 - Teq, c, uC, Ccal,
    cNoCal: specificHeatByMixing(mw, s.cWater, Tw0, 0, Teq, mm, Tm0),
    cRounded: specificHeatByMixing(mw, s.cWater, Math.round(Tw0), Ccal, Math.round(Teq), mm, Math.round(Tm0)),
    teqPred: equilibriumTemp([{ C: mm * cTab, T: Tm0 }, { C: mw * s.cWater + Ccal, T: Tw0 }]),
    /** Variante: T_eq predicha con el c del otro metal (F16-E10). */
    teqPredOther: equilibriumTemp([{ C: mm * (TABLE_C_F16[row.metal === 'cu' ? 'al' : 'cu'] ?? NaN), T: Tm0 }, { C: mw * s.cWater + Ccal, T: Tw0 }]),
    /** Calor cedido por el metal con la c de la tabla menos el ganado por el agua y el vaso (J): pérdidas. */
    qLoss: mm * cTab * (Tm0 - Teq) - (mw * s.cWater + Ccal) * (Teq - Tw0),
    /** Agua, T inicial y T de equilibrio del mismo ensayo; bloque pesado del metal de la fila. */
    sameTrial: !!teq && !!tw0 && teq.setup?.trial === tw0.setup?.trial && (!rv(w, row.mwId, 'mass') || rv(w, row.mwId, 'mass')!.setup?.trial === teq.setup?.trial),
    metalOk: (!mmR || mmR.target === `block_${row.metal}`) && (!teq || !teq.setup?.metal || teq.setup.metal === row.metal),
  };
}

/** Una fila de conducción: Δx (m) de la regla, gradiente (K/m), flujo (W) con la k de la tabla y retardo. */
export function expectedCondF16(w: F16World, nb: F16Notebook, row: CondRow) {
  const s = setupF16(w, nb);
  const x1 = rv(w, row.x1Id, 'ruler');
  const x2 = rv(w, row.x2Id, 'ruler');
  const t1 = rv(w, row.t1Id, 'temperature');
  const t2 = rv(w, row.t2Id, 'temperature');
  const d = rv(w, row.dId, 'delay');
  const dx = (v(x2) - v(x1)) / 100;
  const grad = gradient(v(t1), v(x1) / 100, v(t2), v(x2) / 100);
  const k = TABLE_K_F16[row.bar] ?? NaN;
  return {
    dx, grad, q: fourierFlux(k, s.area, grad), delay: v(d),
    sameRun: !!t1 && !!t2 && t1.run === t2.run && (!d || d.run === t1.run),
    /** Las posiciones de la regla son las de los termopares del registro y la barra es la de la fila. */
    samePlace: !!t1 && !!t2 && !!x1 && !!x2 && x1.channel === t1.channel && x2.channel === t2.channel && Math.abs(v(x1) - (t1.setup?.xCm ?? NaN)) < 0.6 && Math.abs(v(x2) - (t2.setup?.xCm ?? NaN)) < 0.6
      && (!row.bar || t1.setup?.bar === row.bar),
    trueDx: t1 && t2 ? ((t2.setup?.xCm ?? NaN) - (t1.setup?.xCm ?? NaN)) / 100 : NaN,
  };
}

/** Cálculos: C_cal, c de cada metal, pérdidas del ensayo de aluminio, flujos y cociente de retardos. */
export function expectedCalcF16(w: F16World, nb: F16Notebook) {
  const cal = expectedCalibF16(w, nb);
  const mix = (m: string) => {
    const row = nb.mixRows.find((r) => r.metal === m);
    return row ? expectedMixF16(w, nb, row) : null;
  };
  const cond = (b: string) => {
    const row = nb.condRows.find((r) => r.bar === b);
    return row ? expectedCondF16(w, nb, row) : null;
  };
  const al = mix('al');
  const cu = mix('cu');
  const ca = cond('barAl');
  const cc = cond('barCu');
  return {
    Ccal: cal.C, uCcal: cal.uC, cAl: al?.c ?? NaN, uAl: al?.uC ?? NaN, cCu: cu?.c ?? NaN, uCu: cu?.uC ?? NaN, qLoss: al?.qLoss ?? NaN,
    qAl: ca?.q ?? NaN, qCu: cc?.q ?? NaN, delayRatio: (ca?.delay ?? NaN) / (cc?.delay ?? NaN),
    cAlNoCal: al?.cNoCal ?? NaN, cCuNoCal: cu?.cNoCal ?? NaN,
  };
}
