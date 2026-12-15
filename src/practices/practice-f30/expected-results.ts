/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus mínimos y máximos, su D medida con la cinta, la λ del certificado), su
 * incertidumbre y el modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F30World, ReadingF30 } from '../../simulation/f30-world/types';
import { linearFit, sinOf } from '../../simulation/models/f30/equations';
import { uFromPattern, uHalf } from '../../simulation/models/f30/uncertainty';
import type { DistRow, DoubleRow, F30Notebook, SingleRow } from './notebook';

export const readingsOfF30 = (w: F30World): ReadingF30[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF30, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF30 = (w: F30World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_SPOT = ['POLYCHROMATIC'];
export const BAD_DISTANCE = ['WRONG_ORIGIN', 'UNLOCKED'];
export const BAD_WIDTH = ['DAMAGED'];
export const BAD_LABEL = ['SLIDE_BETWEEN', 'DAMAGED'];
export const BAD_WAVELENGTH = ['POLYCHROMATIC', 'UNCALIBRATED'];
/** Rasgos de un barrido: todo lo que deja el perfil sin señal, mezcla configuraciones o corre las posiciones. */
export const BAD_FEATURE = [
  'UNPLUGGED', 'NO_ZERO', 'REVERSED', 'LASER_OFF', 'ADJUSTED', 'LAG', 'UNLOCKED', 'RANGE_CHANGED', 'DAMAGED', 'POST_IMPACT', 'SLIT_CLOSED', 'OFF_AXIS', 'POLYCHROMATIC', 'CLIPPED',
  'BACKGROUND', 'SLIDE_BETWEEN', 'SOURCE_MOVED', 'ALIASED', 'NOT_FOUND',
];

const valid = (w: F30World, kind: ReadingF30['kind'], flags: string[]) => readingsOfF30(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validSpots = (w: F30World) => valid(w, 'spot', BAD_SPOT);
export const validDistances = (w: F30World) => valid(w, 'distance', BAD_DISTANCE);
export const validWidths = (w: F30World) => valid(w, 'width', BAD_WIDTH);
export const validLabels = (w: F30World) => valid(w, 'label', BAD_LABEL);
export const validWavelengths = (w: F30World) => valid(w, 'wavelength', BAD_WAVELENGTH);
export const validFeatures = (w: F30World) => valid(w, 'feature', BAD_FEATURE);

/** Pares de rasgos ±k del mismo barrido y del tipo pedido (para la evidencia). */
function pairedRuns(w: F30World, kind: 'min' | 'max', module: 'single' | 'double'): ReadingF30[][] {
  const by = new Map<number, ReadingF30[]>();
  for (const r of validFeatures(w)) {
    if (r.channel !== kind || r.run === undefined || r.setup?.module !== module) continue;
    by.set(r.run, [...(by.get(r.run) ?? []), r]);
  }
  return [...by.values()].filter((rs) => rs.some((a) => (a.index ?? 0) > 0 && rs.some((b) => b.index === -(a.index ?? 0))));
}

/** Alineación: dos lecturas del punto del haz (portamuestras vacío) en |y| ≤ 0,5 mm, misma versión de los tornillos, D a ≥ 1 m. */
export function alignedF30(w: F30World): boolean {
  const s = validSpots(w).filter((r) => r.setup?.module === 'none' && Math.abs(r.value) <= 0.5);
  return s.some((a) => s.some((b) => a.setup?.alignVersion === b.setup?.alignVersion && Math.abs((a.setup?.trueD ?? 0) - (b.setup?.trueD ?? 0)) >= 1 - 1e-9));
}

/** Anchos distintos (0,01 mm) de la rendija simple con mínimos ±1 válidos del mismo barrido. */
export function singleSetF30(w: F30World): number[] {
  const set = new Set<number>();
  for (const rs of pairedRuns(w, 'min', 'single')) if (rs.some((r) => r.index === 1) && rs.some((r) => r.index === -1)) set.add(Math.round((rs[0].setup?.widthMm ?? 0) * 100));
  return [...set].map((k) => k / 100);
}

/** Configuraciones distintas (par, fuente) de la doble rendija con máximos ±n válidos del mismo barrido. */
export function doubleSetF30(w: F30World): string[] {
  const set = new Set<string>();
  for (const rs of pairedRuns(w, 'max', 'double')) set.add(`${rs[0].setup?.pair}|${rs[0].setup?.source}`);
  return [...set];
}

/** Distancias (m) con P1 y la misma fuente: máximos ±n válidos y una lectura de cinta válida a esa D. Separadas ≥ 30 cm. */
export function distanceSetF30(w: F30World): number[] {
  const tapes = validDistances(w);
  const bySrc = new Map<string, number[]>();
  for (const rs of pairedRuns(w, 'max', 'double')) {
    const s = rs[0].setup;
    if (!s || s.pair !== 0) continue;
    const D = s.trueD ?? NaN;
    if (!tapes.some((t) => Math.abs(t.value / 100 - D) < 0.01)) continue;
    const arr = bySrc.get(s.source ?? '') ?? [];
    if (!arr.some((x) => Math.abs(x - D) < 0.3 - 1e-9)) arr.push(D);
    bySrc.set(s.source ?? '', arr);
  }
  return [...bySrc.values()].reduce((best, a) => (a.length > best.length ? a : best), [] as number[]);
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F30World, id: string | null, kind: ReadingF30['kind']) => {
  const r = rdF30(w, id);
  return r && r.kind === kind ? r : null;
};

/** Semidistancia y (mm) entre dos rasgos ±k, su orden |k| y si son del mismo barrido. */
function halfOf(w: F30World, plusId: string | null, minusId: string | null) {
  const a = rdF30(w, plusId);
  const b = rdF30(w, minusId);
  const ok = !!a && !!b && a.kind === 'feature' && b.kind === 'feature';
  const y = ok ? (a!.value - b!.value) / 2 : NaN;
  const k = ok ? Math.abs(a!.index ?? 0) : NaN;
  return {
    a: ok ? a : null, b: ok ? b : null, y, k,
    sameRun: ok && a!.run === b!.run,
    symmetric: ok && (a!.index ?? 0) === -(b!.index ?? 0) && (a!.index ?? 0) !== 0,
    channel: ok ? (a!.channel === b!.channel ? a!.channel : 'mixed') : '',
    module: ok ? a!.setup?.module : undefined,
    u: ok ? uHalf(Math.hypot(a!.uncertainty, b!.uncertainty)) : NaN,
  };
}

/** D (m) y λ (m) de una fila: lecturas importadas; si falta la cinta, NaN. */
const dOf = (w: F30World, id: string | null) => {
  const r = rv(w, id, 'distance');
  return r ? r.value / 100 : NaN;
};
const lOf = (w: F30World, id: string | null) => {
  const r = rv(w, id, 'wavelength');
  return r ? r.value * 1e-9 : NaN;
};

/** Rendija simple: a = mλ/sen θ con la geometría exacta, su variante paraxial mλD/y y la u propagada. */
export function expectedSingleF30(w: F30World, row: SingleRow) {
  const p = w.params;
  const h = halfOf(w, row.plusId, row.minusId);
  const D = dOf(w, row.dId);
  const lambda = lOf(w, row.lId);
  const yM = h.y / 1000;
  const s = sinOf(yM, D);
  const a = (h.k * lambda) / s;
  const aPar = (h.k * lambda * D) / yM;
  const run = h.a?.setup;
  const dist = rv(w, row.dId, 'distance');
  return {
    m: h.k, y: h.y, D, lambda, a, aPar, theta: Math.atan2(yM, D),
    uA: uFromPattern(a, h.y, h.u, D * 100, p.uB.dCm, lambda * 1e9, p.uB.lambdaNm),
    sameRun: h.sameRun && h.symmetric,
    /** La D, el ancho y la λ corresponden al barrido de los rasgos. */
    sameSetup: !!run && (!dist || Math.abs(dist.value / 100 - (run.trueD ?? NaN)) < 0.01) && (!rv(w, row.wId, 'width') || Math.abs((rv(w, row.wId, 'width')!.value) - (run.widthMm ?? NaN)) < 0.006)
      && (!rv(w, row.lId, 'wavelength') || rv(w, row.lId, 'wavelength')!.target === run.source),
    channel: h.channel, module: h.module,
    /** Posición de un solo rasgo tomada como y (medida desde el cero de la escala y no desde el centro del patrón). */
    plus: h.a?.value ?? NaN, center: h.a && h.b ? (h.a.value + h.b.value) / 2 : NaN,
  };
}

/** Doble rendija: Δy = (y₊ − y₋)/2n, d = nλ/sen θ y u propagada. */
export function expectedDoubleF30(w: F30World, row: DoubleRow) {
  const p = w.params;
  const h = halfOf(w, row.plusId, row.minusId);
  const D = dOf(w, row.dId);
  const lambda = lOf(w, row.lId);
  const yM = h.y / 1000;
  const d = (h.k * lambda) / sinOf(yM, D);
  const label = rv(w, row.pId, 'label');
  const run = h.a?.setup;
  const dist = rv(w, row.dId, 'distance');
  return {
    n: h.k, y: h.y, dy: h.y / h.k, D, lambda, d, dPar: (h.k * lambda * D) / yM, theta: Math.atan2(yM, D),
    uD: uFromPattern(d, h.y, h.u, D * 100, p.uB.dCm, lambda * 1e9, p.uB.lambdaNm),
    pair: label?.channel ?? '', source: rv(w, row.lId, 'wavelength')?.target ?? '', aNominal: label?.aux ?? NaN, dNominal: label?.value ?? NaN,
    sameRun: h.sameRun && h.symmetric,
    sameSetup: !!run && (!dist || Math.abs(dist.value / 100 - (run.trueD ?? NaN)) < 0.01) && (!label || label.index === run.pair) && (!rv(w, row.lId, 'wavelength') || rv(w, row.lId, 'wavelength')!.target === run.source),
    channel: h.channel, module: h.module,
    plus: h.a?.value ?? NaN, center: h.a && h.b ? (h.a.value + h.b.value) / 2 : NaN,
  };
}

/** Fila de la serie en distancia: Δy (mm) y D (m). */
export function expectedDistF30(w: F30World, row: DistRow) {
  const h = halfOf(w, row.plusId, row.minusId);
  const D = dOf(w, row.dId);
  const dist = rv(w, row.dId, 'distance');
  const run = h.a?.setup;
  return {
    n: h.k, dy: h.y / h.k, D,
    sameRun: h.sameRun && h.symmetric,
    sameSetup: !!run && (!dist || Math.abs(dist.value / 100 - (run.trueD ?? NaN)) < 0.01),
    pair: run?.pair ?? -1, source: run?.source ?? '', channel: h.channel, module: h.module,
  };
}

/** Celdas de cálculo: a₁, a₂, cociente de y₁, d de P1 y P2, pendiente Δy(D), d del ajuste, λ verde/λ roja y N_F. */
export function expectedCalcF30(w: F30World, nb: F30Notebook) {
  const s = nb.singleRows.map((r) => expectedSingleF30(w, r));
  const dRows = nb.doubleRows.map((r) => expectedDoubleF30(w, r));
  const isRed = (x: { lambda: number }) => Math.abs(x.lambda * 1e9 - w.params.laser.lambdaNm.red) < 5;
  const isGreen = (x: { lambda: number }) => Math.abs(x.lambda * 1e9 - w.params.laser.lambdaNm.green) < 5;
  const p1Red = dRows.find((x) => x.pair === 'P1' && isRed(x));
  const p1Green = dRows.find((x) => x.pair === 'P1' && isGreen(x));
  const p2 = dRows.find((x) => x.pair === 'P2');
  const dist = nb.distRows.map((r) => expectedDistF30(w, r)).filter((x) => Number.isFinite(x.dy) && Number.isFinite(x.D));
  const fit = linearFit(dist.map((x) => x.D), dist.map((x) => x.dy));
  const lambdaFit = p1Red?.lambda ?? w.params.laser.lambdaNm.red * 1e-9;
  const slope = fit ? fit.b : NaN;
  const dFit = lambdaFit / (slope / 1000);
  const r0 = s[0];
  const r1 = s[1];
  return {
    a1: r0?.a ?? NaN, uA1: r0?.uA ?? NaN, a2: r1?.a ?? NaN,
    ratio: r0 && r1 ? (r1.y / r1.m) / (r0.y / r0.m) : NaN,
    dP1: p1Red?.d ?? NaN, uDP1: p1Red?.uD ?? NaN, dP2: p2?.d ?? NaN,
    slope, uSlope: fit ? fit.ub : NaN, nFit: dist.length,
    dFit, uDFit: fit ? Math.abs(dFit) * (fit.ub / Math.abs(fit.b)) : NaN,
    lambdaRatio: p1Red && p1Green ? p1Green.dy / p1Red.dy : NaN,
    fresnel: r0 ? r0.a ** 2 / (r0.lambda * r0.D) : NaN,
    /** Variantes de error: el cociente de d en vez de Δy y el promedio de las λ nominales. */
    p1Red, p1Green, p2,
  };
}
