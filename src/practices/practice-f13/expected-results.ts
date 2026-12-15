/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus masas, sus distancias, sus crestas, su regla, su transportador y su fotopuerta), su
 * incertidumbre y el modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F13World, MotionRun, ReadingF13 } from '../../simulation/f13-world/types';
import { kFromSlope, linearFit, pendulumPeriod, pendulumSeries, pendulumT0, phaseFromCrest, rad } from '../../simulation/models/f13/equations';
import { mean, typeA, uGB, uKDynB, uKStaticB, uPeriodCrests } from '../../simulation/models/f13/uncertainty';
import { parseNum, type DynRow, type Entry, type F13Notebook, type PendRow, type StaticRow } from './notebook';

export const readingsOfF13 = (w: F13World): ReadingF13[] => w.readingOrder.map((id) => w.readings[id]);
const lastOf = <T,>(a: T[]) => a[a.length - 1] ?? null;
const bad = (r: ReadingF13, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF13 = (w: F13World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF13(w: F13World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_DISTANCE = ['UNPLUGGED', 'NO_TARGET', 'OCCLUDED', 'FALSE_ECHO', 'NEAR', 'CLIPPED', 'TILTED', 'NO_ZERO', 'UNCALIBRATED', 'UNSTABLE', 'POST_IMPACT', 'DRIFT', 'MOVING', 'SWAY'];
/** Para los tiempos de las crestas no importan el cero ni la escala del detector, sí todo lo que deforma la señal. */
export const BAD_CREST = ['UNPLUGGED', 'NO_TARGET', 'PUSHED', 'JOLT', 'CONFIG_CHANGED', 'LOW_RATE', 'CLIPPED', 'NEAR', 'FALSE_ECHO', 'OCCLUDED', 'POST_IMPACT', 'DRIFT', 'SWAY'];
export const BAD_PERIOD = ['UNPLUGGED', 'CONICAL', 'LENGTH_CHANGED', 'POST_IMPACT', 'DRIFT'];
export const BAD_ANGLE = ['PARALLAX', 'MOVING'];
export const BAD_LENGTH = ['PARALLAX', 'MOVING', 'DRIFT'];
export const BAD_MASS = ['NO_ZERO'];

const valid = (w: F13World, kind: ReadingF13['kind'], flags: string[]) => readingsOfF13(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validDistances = (w: F13World) => valid(w, 'distance', BAD_DISTANCE).filter((r) => r.target === 'eq');
export const validCrests = (w: F13World) => valid(w, 'crest', BAD_CREST);
export const validPeriods = (w: F13World) => valid(w, 'period', BAD_PERIOD);
export const validAngles = (w: F13World) => valid(w, 'angle', BAD_ANGLE);
export const validLengths = (w: F13World, target?: 'top' | 'bottom') => valid(w, 'length', BAD_LENGTH).filter((r) => !target || r.target === target);
export const validMasses = (w: F13World, target?: 'hanger' | 'disks') => valid(w, 'mass', BAD_MASS).filter((r) => !target || r.target === target);

export const massOf = (w: F13World, t: 'hanger' | 'disks') => lastOf(validMasses(w, t));
/** Cargas (discos) con equilibrio válido. */
export const eqLoads = (w: F13World) => new Set(validDistances(w).filter((r) => !r.vane).map((r) => r.disks ?? -1));

export interface CrestPair {
  a: ReadingF13;
  b: ReadingF13;
}

/** Pares de crestas válidas del mismo registro separadas al menos 5 lugares, uno por registro. */
export function crestPairs(w: F13World, opts: { vane?: boolean } = {}): CrestPair[] {
  const byRun = new Map<number, ReadingF13[]>();
  for (const r of validCrests(w)) {
    if (opts.vane !== undefined && !!r.vane !== opts.vane) continue;
    const a = byRun.get(r.run ?? -1) ?? [];
    a.push(r);
    byRun.set(r.run ?? -1, a);
  }
  const out: CrestPair[] = [];
  for (const rs of byRun.values()) {
    const s = [...rs].sort((x, y) => (x.index ?? 0) - (y.index ?? 0));
    const a = s[0];
    const b = s[s.length - 1];
    if (a && b && (b.index ?? 0) - (a.index ?? 0) >= 5) out.push({ a, b });
  }
  return out;
}
/** Cargas distintas con un par válido sin aleta. */
export const dynLoads = (w: F13World) => new Set(crestPairs(w, { vane: false }).map((p) => p.a.disks ?? -1));
/** Registro con la aleta y al menos dos crestas leídas. */
export const vaneCrests = (w: F13World) => validCrests(w).filter((r) => r.vane);
/** Amplitud real del ensayo de una lectura de periodo (°, del montaje; solo para acreditar la etapa). */
const ampOf = (r: ReadingF13) => r.setup?.trueAmpDeg ?? 0;
export const pendulumCells = (w: F13World) => {
  const ps = validPeriods(w);
  const cell = (r: ReadingF13) => `${Math.round((r.L ?? 0) * 20)}:${ampOf(r) < 10 ? 's' : ampOf(r) >= 30 ? 'l' : 'm'}`;
  return new Set(ps.map(cell).filter((c) => !c.endsWith('m')));
};

export const runOfF13 = (w: F13World, r: ReadingF13 | null): MotionRun | null => (r && r.run !== undefined ? (w.runs[r.run] ?? null) : null);

// ─────────────────────────── Valores esperados ───────────────────────────

const TWO_PI = 2 * Math.PI;

/** Masas del montaje (g) que usa el estudiante. */
export function setupF13(w: F13World, nb: F13Notebook) {
  return { mH: cellValueF13(w, nb.setup.mH), m4: cellValueF13(w, nb.setup.m4) };
}

/** Masa colgada (kg) con n discos según las masas del montaje (sin la aleta). */
export const massKgF13 = (w: F13World, nb: F13Notebook, disks: number) => {
  const s = setupF13(w, nb);
  return (s.mH + (disks * s.m4) / 4) / 1000;
};

const rv = (w: F13World, id: string | null, kind: ReadingF13['kind']) => {
  const r = rdF13(w, id);
  return r && r.kind === kind ? r : null;
};

export function expectedStaticRowF13(w: F13World, nb: F13Notebook, row: StaticRow) {
  const r = rv(w, row.eqId, 'distance');
  const n = r?.disks ?? NaN;
  const m = massKgF13(w, nb, n);
  return { d: r ? r.value : NaN, m, disks: n, mNominal: (n * 50) / 1000, mNoHanger: (n * setupF13(w, nb).m4) / 4000 };
}

export function expectedDynRowF13(w: F13World, nb: F13Notebook, row: DynRow) {
  const a = rv(w, row.aId, 'crest');
  const b = rv(w, row.bId, 'crest');
  const n = a?.disks ?? NaN;
  const N = a && b ? (b.index ?? 0) - (a.index ?? 0) : NaN;
  const dt = a && b ? b.value - a.value : NaN;
  const T = dt / N;
  const Nw = parseNum(row.N);
  return {
    m: massKgF13(w, nb, n), disks: n, N, T, dt, rate: a ? 1 / a.resolution : NaN,
    mNominal: (n * 50) / 1000, mNoHanger: (n * setupF13(w, nb).m4) / 4000,
    /** Variantes: N escrito distinto de la diferencia de índices (E09), T redondeado (E35), frecuencia (E15). */
    TwrongN: Number.isFinite(Nw) && Nw > 0 ? dt / Nw : NaN,
    Tr: Math.round(T * 100) / 100,
    f: 1 / T,
  };
}

/** Ajuste de un registro: A = d_cresta − d_eq, ω de las dos crestas, φ de la primera, decrecimiento A_B/A_A. */
export function expectedOscF13(w: F13World, nb: F13Notebook) {
  const o = nb.osc;
  const eq = rv(w, o.eqId, 'distance');
  const c1 = rv(w, o.c1Id, 'crest');
  const c2 = rv(w, o.c2Id, 'crest');
  const deq = eq ? eq.value : NaN;
  const a1 = c1?.aux ?? NaN;
  const a2 = c2?.aux ?? NaN;
  const dn = c1 && c2 ? (c2.index ?? 0) - (c1.index ?? 0) : NaN;
  const omega = c1 && c2 ? (TWO_PI * dn) / (c2.value - c1.value) : NaN;
  return {
    A: a1 - deq, Araw: a1, omega, phi: c1 ? phaseFromCrest(omega, c1.value) : NaN, decay: (a2 - deq) / (a1 - deq), dn,
    sameRun: !!c1 && !!c2 && c1.run === c2.run, sameLoad: !!eq && !!c1 && eq.disks === c1.disks && !!eq.vane === !!c1.vane,
  };
}

export function expectedPendRowF13(w: F13World, row: PendRow) {
  const g = w.params.g;
  const top = rv(w, row.topId, 'length');
  const bot = rv(w, row.botId, 'length');
  const ang = rv(w, row.angleId, 'angle');
  const per = rv(w, row.periodId, 'period');
  const L = top && bot ? (top.value + bot.value) / 200 : NaN;
  const deg = ang ? Math.abs(ang.value) : NaN;
  return {
    L, Ltop: top ? top.value / 100 : NaN, deg, T: per ? per.value : NaN,
    Tpred: pendulumPeriod(L, g, rad(deg)), Tseries: pendulumSeries(L, g, rad(deg)), T0: pendulumT0(L, g),
    /** Variante: la serie con el ángulo en grados (E10). */
    TdegSeries: pendulumT0(L, g) * (1 + (deg * deg) / 16),
    sameL: !!top && !!bot && !!per && top.L === bot.L && bot.L === per.L && (!ang || ang.L === per.L),
  };
}

/** k estático del ajuste d = d₀ − (g/k)·m de la tabla de equilibrio (pendiente negativa). */
export function kStaticFitF13(w: F13World, nb: F13Notebook) {
  const p = w.params;
  const rows = nb.staticRows.map((r) => expectedStaticRowF13(w, nb, r)).filter((e) => Number.isFinite(e.d) && Number.isFinite(e.m));
  const fit = linearFit(rows.map((e) => e.m), rows.map((e) => e.d));
  const k = fit ? -p.g / fit.b : NaN;
  const lo = rows.reduce<(typeof rows)[number] | null>((a, e) => (!a || e.m < a.m ? e : a), null);
  const hi = rows.reduce<(typeof rows)[number] | null>((a, e) => (!a || e.m > a.m ? e : a), null);
  const uB = lo && hi && hi !== lo ? uKStaticB(k, hi.d - lo.d, p.uB.sensorM, hi.m - lo.m, p.uB.balanceG / 1000) : NaN;
  const uA = fit && fit.b !== 0 ? Math.abs(k) * (fit.ub / Math.abs(fit.b)) : NaN;
  return { k, u: Math.hypot(Number.isFinite(uA) ? uA : 0, Number.isFinite(uB) ? uB : 0), uB, slope: fit ? fit.b : NaN, n: rows.length };
}

/** k dinámico de la pendiente de T² frente a m: k = 4π²/pendiente; variantes con el eje invertido. */
export function kDynFitF13(w: F13World, nb: F13Notebook) {
  const p = w.params;
  const rows = nb.dynRows.map((r) => expectedDynRowF13(w, nb, r)).filter((e) => Number.isFinite(e.T) && Number.isFinite(e.m));
  const fit = linearFit(rows.map((e) => e.m), rows.map((e) => e.T * e.T));
  const inv = linearFit(rows.map((e) => e.T * e.T), rows.map((e) => e.m));
  const k = fit ? kFromSlope(fit.b) : NaN;
  const hi = rows.reduce<(typeof rows)[number] | null>((a, e) => (!a || e.m > a.m ? e : a), null);
  const uT = hi ? uPeriodCrests(1 / hi.rate, hi.N) : NaN;
  const uB = hi ? uKDynB(k, hi.T, uT, hi.m, p.uB.balanceG / 1000) : NaN;
  const uA = fit && fit.b !== 0 ? Math.abs(k) * (fit.ub / Math.abs(fit.b)) : NaN;
  return {
    k, u: Math.hypot(Number.isFinite(uA) ? uA : 0, Number.isFinite(uB) ? uB : 0), uB, slope: fit ? fit.b : NaN,
    kInv: inv ? (4 * Math.PI * Math.PI) / inv.b : NaN, n: rows.length,
  };
}

/** g de las filas de ángulo pequeño (< 10°): 4π²L/T², promedio con su incertidumbre. */
export function gFitF13(w: F13World, nb: F13Notebook) {
  const p = w.params;
  const rows = nb.pendRows.map((r) => expectedPendRowF13(w, r)).filter((e) => Number.isFinite(e.L) && Number.isFinite(e.T) && e.deg < 10);
  const gs = rows.map((e) => (4 * Math.PI * Math.PI * e.L) / (e.T * e.T));
  const g = mean(gs);
  const top = rows.reduce<(typeof rows)[number] | null>((a, e) => (!a || e.L < a.L ? e : a), null);
  const uB = top ? uGB(g, top.L, p.uB.scaleCm / 100 / Math.SQRT2, top.T, p.uB.gateS) : NaN;
  const uA = gs.length >= 2 ? typeA(gs) : NaN;
  return { g, u: Math.hypot(Number.isFinite(uA) ? uA : 0, Number.isFinite(uB) ? uB : 0), uB, n: gs.length, gTop: mean(rows.map((e) => (4 * Math.PI * Math.PI * e.Ltop) / (e.T * e.T))) };
}

/** k estático, k dinámico, g, frecuencia con 100 g y cociente T(grande)/T(pequeño) a la misma longitud. */
export function expectedCalcF13(w: F13World, nb: F13Notebook) {
  const ks = kStaticFitF13(w, nb);
  const kd = kDynFitF13(w, nb);
  const gf = gFitF13(w, nb);
  const dyn = nb.dynRows.map((r) => expectedDynRowF13(w, nb, r)).filter((e) => Number.isFinite(e.T));
  const light = dyn.reduce<(typeof dyn)[number] | null>((a, e) => (!a || e.m < a.m ? e : a), null);
  const pend = nb.pendRows.map((r) => expectedPendRowF13(w, r)).filter((e) => Number.isFinite(e.T) && Number.isFinite(e.L));
  let ratio = NaN;
  for (const big of pend.filter((e) => e.deg >= 30)) {
    const small = pend.find((e) => e.deg < 10 && Math.abs(e.L - big.L) < 0.01);
    if (small) {
      ratio = big.T / small.T;
      break;
    }
  }
  return {
    kStatic: ks.k, uKStatic: ks.u, uKStaticB: ks.uB, slopeStatic: ks.slope, kDyn: kd.k, uKDyn: kd.u, uKDynB: kd.uB, slopeDyn: kd.slope, kDynInv: kd.kInv,
    g: gf.g, uG: gf.u, uGB: gf.uB, gTop: gf.gTop, f100: light ? light.f : NaN, T100: light ? light.T : NaN, ratio, nStatic: ks.n, nDyn: kd.n, nSmall: gf.n, nPend: pend.length,
  };
}
