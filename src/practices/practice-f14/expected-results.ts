/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus agarres, sus crestas, su velocidad, sus asentamientos y su barrido), su
 * incertidumbre y el modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F14World, MotionRun, ReadingF14 } from '../../simulation/f14-world/types';
import { bFromDecay, linearFit, meanPower, steadyAmplitude } from '../../simulation/models/f14/equations';
import type { DampingClass } from '../../simulation/models/f14/regimes';
import { uDecayB, uFreq, uKB, uPeriodCrests } from '../../simulation/models/f14/uncertainty';
import { parseNum, type DampedRow, type Entry, type F14Notebook, type ForcedRow, type FreeRow, type RegimeRow } from './notebook';

export const readingsOfF14 = (w: F14World): ReadingF14[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF14, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF14 = (w: F14World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF14(w: F14World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_POSITION = ['UNPLUGGED', 'NO_TARGET', 'OCCLUDED', 'CLIPPED', 'TILTED', 'NO_ZERO', 'UNCALIBRATED', 'UNSTABLE', 'POST_IMPACT', 'DRIFT', 'MOVING'];
export const BAD_FORCE = ['UNPLUGGED', 'CLIPPED', 'NO_ZERO', 'UNSTABLE', 'MOVING'];
/** Crestas y velocidades: lo que deforma la señal o cambia el ensayo (el cero no importa para los tiempos, sí para A). */
export const BAD_RUN = ['UNPLUGGED', 'NO_TARGET', 'OCCLUDED', 'CLIPPED', 'TILTED', 'NO_ZERO', 'UNCALIBRATED', 'POST_IMPACT', 'DRIFT', 'IMPACT', 'CONFIG_CHANGED', 'B_CHANGED', 'LOW_RATE', 'ALIASED', 'FORCED_START', 'DAMPER_INVERTED', 'FREQ_JUMP'];
export const BAD_SETTLE = [...BAD_RUN, 'NOT_SETTLED'];
export const BAD_STEADY = [...BAD_RUN, 'TRANSIENT'];
export const BAD_DIAL = ['PARALLAX'];

const valid = (w: F14World, kind: ReadingF14['kind'], flags: string[]) => readingsOfF14(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validPositions = (w: F14World) => valid(w, 'position', BAD_POSITION);
export const validForces = (w: F14World) => valid(w, 'force', BAD_FORCE);
export const validPeaks = (w: F14World) => valid(w, 'peak', BAD_RUN);
export const validSpeeds = (w: F14World) => valid(w, 'speed', BAD_RUN);
export const validSettles = (w: F14World) => valid(w, 'settle', BAD_SETTLE);
export const validSteadies = (w: F14World) => valid(w, 'steady', BAD_STEADY);
export const validDials = (w: F14World) => valid(w, 'dial', BAD_DIAL);

/** Agarres con posición y fuerza válidas (uno por agarre, con el carro desplazado). */
export function kPairs(w: F14World): Array<{ pos: ReadingF14; force: ReadingF14 }> {
  const pos = new Map<number, ReadingF14>();
  for (const r of validPositions(w)) if (r.hold !== null && r.hold !== undefined && Math.abs(r.value) > 0.005) pos.set(r.hold, r);
  const out: Array<{ pos: ReadingF14; force: ReadingF14 }> = [];
  const seen = new Set<number>();
  for (const f of validForces(w)) {
    const h = f.hold;
    if (h === null || h === undefined || seen.has(h)) continue;
    const p = pos.get(h);
    if (p) {
      out.push({ pos: p, force: f });
      seen.add(h);
    }
  }
  return out;
}

export interface CrestPair {
  a: ReadingF14;
  b: ReadingF14;
}

/** Pares de crestas válidas del mismo registro separadas al menos `minN` lugares, uno por registro. */
export function crestPairs(w: F14World, opts: { damper: boolean; minN: number }): CrestPair[] {
  const byRun = new Map<number, ReadingF14[]>();
  for (const r of validPeaks(w)) {
    if (!!r.damper !== opts.damper) continue;
    const a = byRun.get(r.run ?? -1) ?? [];
    a.push(r);
    byRun.set(r.run ?? -1, a);
  }
  const out: CrestPair[] = [];
  for (const rs of byRun.values()) {
    const s = [...rs].sort((x, y) => (x.index ?? 0) - (y.index ?? 0));
    const a = s[0];
    const b = s[s.length - 1];
    if (a && b && (b.index ?? 0) - (a.index ?? 0) >= opts.minN) out.push({ a, b });
  }
  return out;
}
export const freePairs = (w: F14World) => crestPairs(w, { damper: false, minN: 5 });
export const dampedPairs = (w: F14World) => crestPairs(w, { damper: true, minN: 2 });
export const freeSpeeds = (w: F14World) => validSpeeds(w).filter((r) => !r.damper);

/** Diales distintos (0,1 kg/s) con un asentamiento válido, y si alguno oscila y alguno no. */
export function regimeSet(w: F14World) {
  const by = new Map<number, ReadingF14>();
  for (const r of validSettles(w)) if (r.damper) by.set(Math.round((r.dial ?? 0) * 10), r);
  const rs = [...by.values()];
  return { n: rs.length, osc: rs.some((r) => (r.aux ?? 0) > 0), still: rs.some((r) => (r.aux ?? 0) === 0) };
}

/** Frecuencias distintas (0,05 Hz) con respuesta estacionaria válida. */
export function steadySet(w: F14World) {
  const by = new Map<number, ReadingF14>();
  for (const r of validSteadies(w)) by.set(Math.round((r.freq ?? 0) * 20), r);
  return [...by.values()];
}

export const runOfF14 = (w: F14World, r: ReadingF14 | null): MotionRun | null => (r && r.run !== undefined ? (w.runs[r.run] ?? null) : null);

// ─────────────────────────── Valores esperados ───────────────────────────

const TWO_PI = 2 * Math.PI;

const rv = (w: F14World, id: string | null, kind: ReadingF14['kind']) => {
  const r = rdF14(w, id);
  return r && r.kind === kind ? r : null;
};

/** Montaje que usa el estudiante: m (kg) y radio de la excéntrica (cm) escritos. */
export const setupF14 = (w: F14World, nb: F14Notebook) => ({ m: cellValueF14(w, nb.setup.m), a: cellValueF14(w, nb.setup.a) });

/** k de la recta F–x de la calibración estática: pendiente con su incertidumbre; variante con los ejes invertidos. */
export function kFitF14(w: F14World, nb: F14Notebook) {
  const p = w.params;
  const rows = nb.kRows
    .map((r) => ({ x: rv(w, r.posId, 'position'), f: rv(w, r.forceId, 'force') }))
    .filter((r): r is { x: ReadingF14; f: ReadingF14 } => !!r.x && !!r.f)
    .map((r) => ({ x: r.x.value, F: r.f.value }));
  const fit = linearFit(rows.map((r) => r.x), rows.map((r) => r.F));
  const inv = linearFit(rows.map((r) => r.F), rows.map((r) => r.x));
  const k = fit ? fit.b : NaN;
  const lo = rows.reduce<(typeof rows)[number] | null>((a, e) => (!a || e.x < a.x ? e : a), null);
  const hi = rows.reduce<(typeof rows)[number] | null>((a, e) => (!a || e.x > a.x ? e : a), null);
  const uB = lo && hi && hi !== lo ? uKB(k, hi.F - lo.F, p.uB.forceN, hi.x - lo.x, p.uB.cameraM) : NaN;
  const uA = fit ? fit.ub : NaN;
  return { k, u: Math.hypot(Number.isFinite(uA) ? uA : 0, Number.isFinite(uB) ? uB : 0), uB, kInv: inv ? inv.b : NaN, n: rows.length };
}

/** F₀ = k·a (N) con la k de la calibración y el radio escrito. */
export const f0ExpectedF14 = (w: F14World, nb: F14Notebook) => (kFitF14(w, nb).k * setupF14(w, nb).a) / 100;

export function expectedFreeF14(w: F14World, nb: F14Notebook, row: FreeRow = nb.free) {
  const a = rv(w, row.aId, 'peak');
  const b = rv(w, row.bId, 'peak');
  const v = rv(w, row.vId, 'speed');
  const N = a && b ? (b.index ?? 0) - (a.index ?? 0) : NaN;
  const dt = a && b ? (b.aux ?? NaN) - (a.aux ?? NaN) : NaN;
  const T = dt / N;
  const k = kFitF14(w, nb).k;
  const m = setupF14(w, nb).m;
  const A = a ? a.value : NaN;
  const Nw = parseNum(row.N);
  return {
    N, dt, T, A, f0: 1 / T, U: 0.5 * k * A * A, K: v ? 0.5 * m * v.value * v.value : NaN, v: v ? v.value : NaN, rate: a ? 1 / a.resolution : NaN,
    runRate: a ? (runOfF14(w, a)?.rateHz ?? NaN) : NaN,
    /** Variantes: N escrito distinto de la diferencia de índices, T redondeado (E35), amplitud pico a pico (E04). */
    TwrongN: Number.isFinite(Nw) && Nw > 0 ? dt / Nw : NaN,
    Tr: Math.round(T * 100) / 100,
    Upp: 0.5 * k * (2 * A) ** 2,
    sameRun: !!a && !!b && a.run === b.run && (!v || v.run === a.run),
  };
}

export function expectedDampedF14(w: F14World, nb: F14Notebook, row: DampedRow = nb.damped) {
  const p = w.params;
  const a = rv(w, row.aId, 'peak');
  const b = rv(w, row.bId, 'peak');
  const m = setupF14(w, nb).m;
  const k = kFitF14(w, nb).k;
  const A1 = a ? a.value : NaN;
  const A2 = b ? b.value : NaN;
  const dt = a && b ? (b.aux ?? NaN) - (a.aux ?? NaN) : NaN;
  const bb = bFromDecay(m, A1, A2, dt);
  const run = runOfF14(w, a);
  const uA = p.uB.cameraM;
  const ut = run ? 1 / run.rateHz / Math.sqrt(6) : NaN;
  return {
    b: bb, uB: uDecayB(bb, m, 0.0005 / Math.sqrt(3), A1, A2, uA, dt, ut), A1, A2, dt, N: a && b ? (b.index ?? 0) - (a.index ?? 0) : NaN,
    eRatio: (A2 / A1) ** 2, heat: 0.5 * k * (A1 * A1 - A2 * A2), dial: a?.dial ?? NaN,
    /** Variante: amplitudes pico a pico (E04). */
    bpp: bFromDecay(m, 2 * A1, 2 * A2, dt), heatPP: 0.5 * k * 4 * (A1 * A1 - A2 * A2),
    sameRun: !!a && !!b && a.run === b.run,
  };
}

/** Clase de cada fila de régimen según SUS registros: con cruces, sub; entre las que no cruzan, la más rápida es la crítica. */
export function expectedRegimesF14(w: F14World, nb: F14Notebook): Array<{ cls: DampingClass | null; settle: number; crossings: number; dial: number }> {
  const rows = nb.regRows.map((row: RegimeRow) => {
    const s = rv(w, row.settleId, 'settle');
    const d = rv(w, row.dialId, 'dial');
    return { s, d, settle: s ? s.value : NaN, crossings: s ? (s.aux ?? 0) : 0, dial: d ? d.value : NaN };
  });
  const still = rows.filter((r) => r.s && r.crossings === 0 && Number.isFinite(r.settle));
  const fastest = still.reduce<(typeof still)[number] | null>((a, r) => (!a || r.settle < a.settle ? r : a), null);
  return rows.map((r) => ({
    cls: !r.s || !Number.isFinite(r.settle) ? null : r.crossings > 0 ? 'under' : r === fastest ? 'critical' : 'over',
    settle: r.settle, crossings: r.crossings, dial: r.dial,
  }));
}

/** b medido (del registro amortiguado), k, m y F₀ con que se predice el forzado. */
function forcedModel(w: F14World, nb: F14Notebook) {
  return { k: kFitF14(w, nb).k, m: setupF14(w, nb).m, b: expectedDampedF14(w, nb).b, F0: f0ExpectedF14(w, nb) };
}

export function expectedForcedRowF14(w: F14World, nb: F14Notebook, row: ForcedRow) {
  const r = rv(w, row.steadyId, 'steady');
  const f = r?.freq ?? NaN;
  const om = TWO_PI * f;
  const M = forcedModel(w, nb);
  return { X: r ? r.value : NaN, f, omega: om, deltaDeg: r?.phase ?? NaN, Xpred: steadyAmplitude(M.F0, M.k, M.m, M.b, om), omegaHz: f, dial: r?.dial ?? NaN };
}

/** k, f₀, b, ζ, cociente de energía, calor, frecuencia del pico y potencia media en la fila de mayor amplitud. */
export function expectedCalcF14(w: F14World, nb: F14Notebook) {
  const kf = kFitF14(w, nb);
  const fr = expectedFreeF14(w, nb);
  const dm = expectedDampedF14(w, nb);
  const m = setupF14(w, nb).m;
  const uT = uPeriodCrests(1 / fr.runRate, fr.N);
  const w0 = TWO_PI * fr.f0;
  const zeta = dm.b / (2 * Math.sqrt(kf.k * m));
  const s = w0 * w0 - (dm.b * dm.b) / (2 * m * m);
  const fPeak = s > 0 ? Math.sqrt(s) / TWO_PI : NaN;
  const F0 = f0ExpectedF14(w, nb);
  const rows = nb.forcedRows.map((r) => expectedForcedRowF14(w, nb, r)).filter((e) => Number.isFinite(e.X));
  const top = rows.reduce<(typeof rows)[number] | null>((a, e) => (!a || e.X > a.X ? e : a), null);
  const delta = top ? (Math.abs(top.deltaDeg) * Math.PI) / 180 : NaN;
  return {
    k: kf.k, uK: kf.u, uKB: kf.uB, kInv: kf.kInv, f0: fr.f0, uF0: uFreq(fr.f0, fr.T, uT), uF0B: uFreq(fr.f0, fr.T, uT), T: fr.T,
    b: dm.b, uBb: dm.uB, zeta, eRatio: dm.eRatio, heat: dm.heat, fPeak, P: top ? meanPower(F0, top.X, top.omega, delta) : NaN,
    Pcos: top ? 0.5 * F0 * top.X * top.omega * Math.cos(delta) : NaN, F0, nK: kf.n, nForced: rows.length, dial: dm.dial,
  };
}
