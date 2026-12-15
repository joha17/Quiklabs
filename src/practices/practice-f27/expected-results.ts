/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus componentes medidos, sus filas del barrido, sus cursores), su incertidumbre y el modo
 * activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia de cada etapa.
 */
import type { F27Setup, F27World, ReadingF27 } from '../../simulation/f27-world/types';
import { alphaFromPeaks, qFromDecay, resonanceHz } from '../../simulation/models/f27/equations';
import { parseNum, type CompRow, type F27Notebook, type SweepRow, type TransientRow } from './notebook';

export const readingsOfF27 = (w: F27World): ReadingF27[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF27, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF27 = (w: F27World, id: string | null | undefined) => (id ? (w.readings[id] ?? null) : null);

/** Resistencia de salida del generador declarada en su hoja de datos (Ω): entra en el Q teórico. */
export const GEN_R_F27 = 50;

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_LCR = ['NO_ZERO', 'UNSTABLE'];
/** Lo que invalida un Vpp o una frecuencia del barrido. */
export const BAD_SWEEP = ['CLIPPED', 'UNPLUGGED', 'NO_GROUND', 'CONFIG_CHANGED', 'TRANSIENT', 'ALIASED', 'NO_SOURCE', 'ATTEN', 'PARALLEL_R', 'WRONG_ROW', 'GROUND_NODE', 'SHORT', 'SERIES_V', 'HOT_R', 'SATURATED', 'NO_C', 'NO_L', 'HIGH_R'];
/** La fase, además, con el CH2 invertido. */
export const BAD_PHASE = [...BAD_SWEEP, 'INVERTED'];
/** Cursores del transitorio. */
export const BAD_TRACE = BAD_SWEEP.filter((f) => f !== 'TRANSIENT');

const valid = (w: F27World, kind: ReadingF27['kind'], flags: string[]) => readingsOfF27(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));

/** El montaje de la lectura es el RLC serie correcto: cable en IN, masa en GND, puente en la entrada, L y C en s1–s2, R en s3 y nada en p. */
export function builtSetupF27(w: F27World, s: Partial<F27Setup> | undefined): boolean {
  if (!s?.slots) return false;
  const kind = (id: string | null) => (id ? w.parts[id]?.kind : null);
  const pair = [kind(s.slots.s1), kind(s.slots.s2)].sort().join('');
  return s.lead === 'IN' && s.ground === 'GND' && kind(s.slots.in) === 'J' && kind(s.slots.s3) === 'R' && pair === 'CL' && !s.slots.p
    && !(s.slots.s1 && w.parts[s.slots.s1].polarized) && !(s.slots.s2 && w.parts[s.slots.s2].polarized);
}

export const validLcrF27 = (w: F27World) => readingsOfF27(w).filter((r) => r.kind.startsWith('lcr') && Number.isFinite(r.value) && r.valid !== false && !bad(r, BAD_LCR));
/** Vpp del resistor (CH2 en N2) en el montaje correcto con la senoide. */
export const sweepVrF27 = (w: F27World) => valid(w, 'vpp', BAD_SWEEP).filter((r) => r.channel === 'ch2' && r.target === 'N2' && r.setup?.mode === 'sine' && builtSetupF27(w, r.setup));
export const sweepPhaseF27 = (w: F27World) => valid(w, 'phase', BAD_PHASE).filter((r) => r.target === 'N2' && r.setup?.mode === 'sine' && builtSetupF27(w, r.setup));
export const transientTracesF27 = (w: F27World) => valid(w, 'trace', BAD_TRACE).filter((r) => r.channel === 'ch2' && r.target === 'N2' && r.setup?.mode === 'square' && builtSetupF27(w, r.setup));

/** Módulos medidos con el LCR, por tipo. */
export function lcrMeasuredF27(w: F27World) {
  const kinds = new Set(validLcrF27(w).map((r) => w.parts[r.target ?? '']?.polarized ? 'P' : r.kind));
  return { R: kinds.has('lcrR'), L: kinds.has('lcrL'), C: kinds.has('lcrC') };
}

/** Frecuencias distintas del barrido válido (con la misma amplitud), relativas a la f₀ verdadera de cada lectura. */
export function sweepCoverageF27(w: F27World) {
  const vr = sweepVrF27(w);
  const byAmp = new Map<number, ReadingF27[]>();
  for (const r of vr) byAmp.set(r.setup!.vpp!, [...(byAmp.get(r.setup!.vpp!) ?? []), r]);
  let best = { n: 0, below: 0, above: 0, near: 0 };
  for (const rs of byAmp.values()) {
    const rel = [...new Set(rs.map((r) => Math.round((r.setup!.freq! / r.setup!.trueF0!) * 1000) / 1000))];
    const c = { n: rel.length, below: rel.filter((x) => x < 0.97).length, above: rel.filter((x) => x > 1.03).length, near: rel.filter((x) => Math.abs(x - 1) <= 0.03).length };
    if (c.n > best.n) best = c;
  }
  return { ...best, phases: new Set(sweepPhaseF27(w).map((r) => r.setup!.freq)).size };
}

/** Registros del transitorio con al menos tres cursores válidos. */
export function transientRunsF27(w: F27World): number[] {
  const n = new Map<number, number>();
  for (const r of transientTracesF27(w)) if (r.run !== undefined) n.set(r.run, (n.get(r.run) ?? 0) + 1);
  return [...n.entries()].filter(([, k]) => k >= 3).map(([id]) => id);
}

/** V_R en resonancia (±5 %) medido con los dos órdenes de L y C. */
export function swapDoneF27(w: F27World) {
  const near = sweepVrF27(w).filter((r) => Math.abs(r.setup!.freq! / r.setup!.trueF0! - 1) <= 0.05);
  const orders = new Set(near.map((r) => r.setup!.order));
  return orders.has('LC') && orders.has('CL');
}

// ─────────────────────────── Valores esperados ───────────────────────────

/** Componentes que el estudiante midió (SI): R (Ω), L (H) con su R_L (Ω) y C (F). */
export function compValuesF27(w: F27World, c: CompRow) {
  const R = rdF27(w, c.rId);
  const L = rdF27(w, c.lId);
  const C = rdF27(w, c.cId);
  const cF = C ? C.value * (C.unit === 'µF' ? 1e-6 : 1e-9) : NaN;
  return {
    R: R?.kind === 'lcrR' ? R.value : NaN,
    uR: R?.uncertainty ?? NaN,
    L: L?.kind === 'lcrL' ? L.value / 1000 : NaN,
    uL: L ? L.uncertainty / 1000 : NaN,
    RL: L?.kind === 'lcrL' ? (L.aux ?? 0) : NaN,
    C: C?.kind === 'lcrC' ? cF : NaN,
    uC: C ? C.uncertainty * (C.unit === 'µF' ? 1e-6 : 1e-9) : NaN,
  };
}

/** Frecuencia de una fila (Hz): la medida en el osciloscopio o la de la pantalla del generador. */
export const rowFreqF27 = (w: F27World, row: SweepRow) => {
  const r = rdF27(w, row.fId);
  return r && (r.kind === 'freq' || r.kind === 'gen') ? r.value : NaN;
};

/** Lo que corresponde a una fila del barrido. */
export function expectedRowF27(w: F27World, nb: F27Notebook, row: SweepRow) {
  const { R } = compValuesF27(w, nb.comp);
  const vr = rdF27(w, row.vrId);
  const vin = rdF27(w, row.vinId);
  const ph = rdF27(w, row.phId);
  const f = rdF27(w, row.fId);
  const irms = vr && vr.kind === 'vpp' ? (vr.value / (2 * Math.SQRT2) / R) * 1000 : NaN;
  const runs = [vr, vin, ph, f].filter((r) => r && r.kind !== 'gen').map((r) => r!.run);
  const sameRun = runs.length > 0 && runs.every((x) => x === runs[0]);
  // Pantalla del generador: corresponde si su frecuencia es la del registro.
  const genOk = !f || f.kind !== 'gen' || !vr || f.setup?.freq === vr.setup?.freq;
  return { irms, f: rowFreqF27(w, row), vr: vr?.value ?? NaN, vin: vin?.value ?? NaN, phase: ph?.value ?? NaN, sameRun, genOk, amp: vr?.setup?.vpp ?? NaN };
}

/** Filas completas del barrido ordenadas por frecuencia. */
export function sweepTableF27(w: F27World, nb: F27Notebook) {
  return nb.sweepRows.map((row) => ({ row, ...expectedRowF27(w, nb, row) })).filter((x) => Number.isFinite(x.f) && Number.isFinite(x.vr)).sort((a, b) => a.f - b.f);
}

/** Transitorio: T_d entre el primer y el tercer pico, α y Q del decremento. */
export function expectedTransientF27(w: F27World, t: TransientRow) {
  const p = t.pIds.map((id) => rdF27(w, id));
  if (p.some((r) => !r || r.kind !== 'trace')) return { td: NaN, alpha: NaN, q: NaN, sameRun: false };
  const [a, , c] = p as ReadingF27[];
  const td = (c.aux ?? NaN) - (a.aux ?? NaN);
  const alpha = alphaFromPeaks(a.value, c.value, td);
  return { td, alpha, q: qFromDecay(alpha, td), sameRun: p.every((r) => r!.run === a.run) };
}

const mean = (xs: number[]) => xs.reduce((s, x) => s + x, 0) / xs.length;

export function expectedCalcF27(w: F27World, nb: F27Notebook) {
  const c = compValuesF27(w, nb.comp);
  const f0Pred = resonanceHz(c.L, c.C);
  const uF0Pred = f0Pred * 0.5 * Math.hypot(c.uL / c.L, c.uC / c.C);
  const tab = sweepTableF27(w, nb);
  let f0Meas = NaN;
  let uF0Meas = NaN;
  let qBw = NaN;
  if (tab.length >= 3) {
    const k = tab.reduce((b, x, i) => (x.vr > tab[b].vr ? i : b), 0);
    f0Meas = tab[k].f;
    const gaps = [k > 0 ? tab[k].f - tab[k - 1].f : NaN, k < tab.length - 1 ? tab[k + 1].f - tab[k].f : NaN].filter(Number.isFinite);
    uF0Meas = gaps.length ? Math.min(...gaps) / 2 / Math.sqrt(3) : NaN;
    // Ancho de banda: cruces del nivel V_max/√2 interpolados a cada lado del máximo.
    const lvl = tab[k].vr / Math.SQRT2;
    let f1 = NaN;
    let f2 = NaN;
    for (let i = k; i > 0; i--) if (tab[i - 1].vr < lvl && tab[i].vr >= lvl) { f1 = tab[i - 1].f + ((lvl - tab[i - 1].vr) / (tab[i].vr - tab[i - 1].vr)) * (tab[i].f - tab[i - 1].f); break; }
    for (let i = k; i < tab.length - 1; i++) if (tab[i + 1].vr < lvl && tab[i].vr >= lvl) { f2 = tab[i].f + ((tab[i].vr - lvl) / (tab[i].vr - tab[i + 1].vr)) * (tab[i + 1].f - tab[i].f); break; }
    qBw = f2 > f1 ? f0Meas / (f2 - f1) : NaN;
  }
  const rTot = c.R + c.RL + GEN_R_F27;
  const qTh = (2 * Math.PI * f0Pred * c.L) / rTot;
  const qOnlyR = (2 * Math.PI * f0Pred * c.L) / c.R;
  const tr = expectedTransientF27(w, nb.transient);
  const res = nb.resIds.map((id) => rdF27(w, id)).filter((r): r is ReadingF27 => !!r && r.kind === 'vpp').map((r) => r.value);
  const vRes = res.length ? mean(res) : tab.length ? Math.max(...tab.map((x) => x.vr)) : NaN;
  const irmsRes = (vRes / (2 * Math.SQRT2) / c.R) * 1000;
  const pRes = (irmsRes / 1000) ** 2 * c.R * 1000;
  const low = tab[0];
  const vinRms = low ? low.vin / (2 * Math.SQRT2) : NaN;
  const iLow = low ? low.vr / (2 * Math.SQRT2) / c.R : NaN;
  const pLow = vinRms * iLow * Math.cos(((low?.phase ?? NaN) * Math.PI) / 180) * 1000;
  const sLow = vinRms * iLow * 1000;
  return { f0Pred, uF0Pred, f0Meas, uF0Meas, qBw, uQBw: qBw * 0.15, qTh, qOnlyR, qTr: tr.q, irmsRes, pRes, pLow, sLow, rTot, res };
}
