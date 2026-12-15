/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus tensiones, sus corrientes, sus resistencias medidas con el óhmetro), su
 * incertidumbre y el modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import { COMP_IDS, type CompId, type F19World, type ReadingF19 } from '../../simulation/f19-world/types';
import { linearFit } from '../../simulation/models/f19/equations';
import { uPower } from '../../simulation/models/f19/uncertainty';
import { ALPHA_W, parseNum, type CurveRow, type CurveTable, type Entry, type F19Notebook, type LampRow } from './notebook';

export const readingsOfF19 = (w: F19World): ReadingF19[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF19, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF19 = (w: F19World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF19(w: F19World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

/** Lectura en SI (V, A, Ω, °C): los mA del multímetro se pasan a A. */
export const siF19 = (r: ReadingF19 | null) => (!r ? NaN : r.unit === 'mA' ? r.value / 1000 : r.value);
export const uSiF19 = (r: ReadingF19 | null) => (!r ? NaN : r.unit === 'mA' ? r.uncertainty / 1000 : r.uncertainty);

// ─────────────────────────── Selección de lecturas ───────────────────────────

/** Lo que invalida una tensión o una corriente del circuito. */
export const BAD_VI = [
  'UNPLUGGED', 'CLIPPED', 'UNSTABLE', 'PARALLEL_A', 'SERIES_V', 'SHORTED', 'COARSE', 'TRANSIENT', 'OVERPOWER', 'LOOSE', 'REVERSED', 'UNCALIBRATED', 'DRIFT', 'CONFIG_CHANGED', 'DAMAGED',
  'LOW_RATE', 'FUSE',
];
export const BAD_I = [...BAD_VI, 'NO_ZERO'];
export const BAD_R = ['UNPLUGGED', 'CLIPPED', 'UNSTABLE', 'NO_ZERO', 'LIVE', 'UNCALIBRATED', 'DAMAGED', 'LOOSE'];
export const BAD_TEMPERATURE = ['UNPLUGGED', 'UNSTABLE', 'OFF_BODY'];

const valid = (w: F19World, kind: ReadingF19['kind'], flags: string[]) => readingsOfF19(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validVoltages = (w: F19World) => valid(w, 'voltage', BAD_VI).filter((r) => r.setup?.topo === 'ok' && !!r.setup.comp && r.target === r.setup.comp);
export const validCurrents = (w: F19World) => valid(w, 'current', BAD_I).filter((r) => r.setup?.topo === 'ok' && !!r.setup.comp);
export const validResistances = (w: F19World) => valid(w, 'resistance', BAD_R);
export const validTemperatures = (w: F19World) => valid(w, 'temperature', BAD_TEMPERATURE);

/** Par V–I del mismo punto de operación y el mismo componente. */
export const samePoint = (a: ReadingF19 | null, b: ReadingF19 | null) =>
  !!a && !!b && !!a.setup && !!b.setup && a.setup.point === b.setup.point && a.setup.trial === b.setup.trial && a.setup.comp === b.setup.comp;

/** Pares V–I válidos por componente (un par por punto de operación). */
export function validPairsF19(w: F19World): Array<{ comp: CompId; v: ReadingF19; i: ReadingF19 }> {
  const cur = validCurrents(w);
  const out: Array<{ comp: CompId; v: ReadingF19; i: ReadingF19 }> = [];
  const seen = new Set<string>();
  for (const v of validVoltages(w)) {
    const i = cur.find((x) => samePoint(v, x));
    if (!i) continue;
    const k = `${v.setup!.trial}:${v.setup!.point}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push({ comp: v.setup!.comp as CompId, v, i });
  }
  return out;
}

/** Puntos distintos (tensión de la fuente, 0,1 V) con par válido, por componente. */
export function pointsByCompF19(w: F19World): Record<CompId, number> {
  const out = Object.fromEntries(COMP_IDS.map((c) => [c, 0])) as Record<CompId, number>;
  const sets = Object.fromEntries(COMP_IDS.map((c) => [c, new Set<number>()])) as Record<CompId, Set<number>>;
  for (const p of validPairsF19(w)) sets[p.comp].add(Math.round((p.v.setup!.vSet ?? 0) * 10));
  for (const c of COMP_IDS) out[c] = sets[c].size;
  return out;
}

/** Resistencias fuera del circuito (componente en su pinza o sin fuente), por componente. */
export function offCircuitRF19(w: F19World): Record<CompId, ReadingF19[]> {
  const out = Object.fromEntries(COMP_IDS.map((c) => [c, [] as ReadingF19[]])) as Record<CompId, ReadingF19[]>;
  for (const r of validResistances(w)) if (r.target && (COMP_IDS as string[]).includes(r.target) && !r.setup?.out) out[r.target as CompId].push(r);
  return out;
}

/** Continuidad (≤ 1 Ω) de una tira y de un bus. */
export function continuityF19(w: F19World) {
  const rs = validResistances(w).filter((r) => r.value <= 1);
  return { strip: rs.some((r) => r.target === 'strip'), bus: rs.some((r) => r.target === 'bus') };
}

/** Temperatura válida de un resistor con la fuente entregando potencia (≥ 5 °C sobre la sala). */
export const hotResistorTempsF19 = (w: F19World) =>
  validTemperatures(w).filter((r) => r.target && r.target !== 'lamp' && r.target !== 'air' && r.setup?.out && r.value >= w.params.ambientC + 5);

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F19World, id: string | null, kind: ReadingF19['kind']) => {
  const r = rdF19(w, id);
  return r && r.kind === kind ? r : null;
};

/** Fila de una curva: V (V), I (A), P = V·I (W), y sus pares cruzados. */
export function expectedRowF19(w: F19World, row: CurveRow | LampRow) {
  const v = rv(w, row.vId, 'voltage') ?? rv(w, row.vId, 'supply');
  const i = rv(w, row.iId, 'current');
  const V = siF19(v);
  const I = siF19(i);
  return { v, i, V, I, P: V * I, R: V / I, paired: samePoint(v, i), fromSupply: !!v && (v.kind === 'supply' || v.target === 'supply') };
}

/** Componente de las lecturas de una tabla (el del primer V válido). */
export function tableCompF19(w: F19World, t: CurveTable): CompId | null {
  for (const row of t.rows) {
    const r = rdF19(w, row.vId) ?? rdF19(w, row.iId);
    if (r?.setup?.comp) return r.setup.comp;
  }
  return null;
}

/** R del óhmetro importada para un componente (Ω). */
export const r0OfF19 = (w: F19World, nb: F19Notebook, c: CompId | null) => (c ? siF19(rv(w, nb.examine.r0[c], 'resistance')) : NaN);

/** Ajuste V = a + R·I de una tabla y, aparte, el ajuste forzado por el origen R₀ = ΣVI/ΣI². */
export function fitTableF19(w: F19World, t: CurveTable) {
  const pts = t.rows.map((r) => expectedRowF19(w, r)).filter((e) => e.v && e.i && Number.isFinite(e.V) && Number.isFinite(e.I));
  const xs = pts.map((p) => p.I);
  const ys = pts.map((p) => p.V);
  const fit = linearFit(xs, ys);
  const sxy = pts.reduce((s, p) => s + p.V * p.I, 0);
  const sxx = pts.reduce((s, p) => s + p.I * p.I, 0);
  const R = fit ? fit.b : NaN;
  // Tipo B de R = V/I: exactitud relativa de V y de I (rectangulares).
  const p = w.params;
  const uB = Math.abs(R) * Math.hypot(p.uB.volt, p.uB.amp) / Math.sqrt(3);
  const uR = Math.hypot(fit ? fit.ub : NaN, uB);
  return { n: pts.length, R, a: fit ? fit.a : NaN, uR, uB, origin: sxx > 0 ? sxy / sxx : NaN, pts };
}

/** Fila de la lámpara: R = V/I y T = 20 °C + (R/R₀ − 1)/α con la R₀ medida con el óhmetro. */
export function expectedLampRowF19(w: F19World, nb: F19Notebook, row: LampRow) {
  const e = expectedRowF19(w, row);
  const R0 = r0OfF19(w, nb, 'lamp');
  return { ...e, T: Number.isFinite(R0) && R0 > 0 ? w.params.ambientC + (e.R / R0 - 1) / ALPHA_W : NaN, R0 };
}

/** Cálculos: R de cada recta con u, desviación respecto de la R medida (%), potencia máxima con u, R y T del filamento caliente. */
export function expectedCalcF19(w: F19World, nb: F19Notebook) {
  const f1 = fitTableF19(w, nb.curve);
  const f2 = fitTableF19(w, nb.second);
  const c1 = tableCompF19(w, nb.curve);
  const R0 = r0OfF19(w, nb, c1);
  const nominal = c1 ? w.comps[c1].nominal : NaN;
  // Potencia máxima de la primera curva, con su u propagada desde las lecturas.
  let pMax = NaN;
  let uP = NaN;
  for (const row of nb.curve.rows) {
    const e = expectedRowF19(w, row);
    if (!e.v || !e.i || !Number.isFinite(e.P)) continue;
    if (!(e.P <= pMax)) {
      pMax = e.P;
      uP = uPower(e.P, e.V, uSiF19(e.v), e.I, uSiF19(e.i));
    }
  }
  // Filamento caliente: la fila de mayor tensión.
  let hot: ReturnType<typeof expectedLampRowF19> | null = null;
  for (const row of nb.lamp) {
    const e = expectedLampRowF19(w, nb, row);
    if (!e.v || !e.i || !Number.isFinite(e.R)) continue;
    if (!hot || e.V > hot.V) hot = e;
  }
  return {
    rFit: f1.R, uRFit: f1.uR, uBRFit: f1.uB, origin: f1.origin, n1: f1.n,
    rFit2: f2.R, uRFit2: f2.uR, uBRFit2: f2.uB, n2: f2.n,
    dev: ((f1.R - R0) / R0) * 100, devNominal: ((f1.R - nominal) / nominal) * 100, R0, nominal, comp: c1,
    pMax, uP, rHot: hot ? hot.R : NaN, tHot: hot ? hot.T : NaN,
  };
}
