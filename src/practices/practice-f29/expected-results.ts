/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus ángulos, su crítico, sus potencias y sus posiciones en el banco), su incertidumbre y
 * el modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F29World, ReadingF29 } from '../../simulation/f29-world/types';
import { DEG, focalFromPair, indexFromAngles, indexFromCritical, mirrorImage } from '../../simulation/models/f29/equations';
import { mean, sampleStd, uCriticalFromIndex, uFocal, uIndex, uRatioI } from '../../simulation/models/f29/uncertainty';
import { parseNum, type CritRow, type Entry, type F29Notebook, type FresnelRow, type MirrorRow, type ReflRow, type RefrRow } from './notebook';

export const readingsOfF29 = (w: F29World): ReadingF29[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF29, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF29 = (w: F29World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF29(w: F29World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

/** Montaje de la mesa de rayos que invalida una lectura del disco. */
const BAD_TABLE = ['UNLOCKED', 'UNSTABLE', 'UNCLAMPED', 'SKEWED', 'OFF_CENTER', 'AIM_OFF', 'BROADBAND', 'MULTI_SLIT', 'IN_BEAM', 'BACK_HIT', 'DAMAGED'];
export const BAD_ANGLE = [...BAD_TABLE, 'PARALLAX', 'SURFACE_REF', 'NO_REFRACTED'];
export const BAD_CRITICAL = [...BAD_ANGLE, 'NO_TIR', 'BEFORE_CRITICAL', 'PAST_CRITICAL'];
export const BAD_INTENSITY = [...BAD_TABLE, 'NO_POWER', 'UNPLUGGED', 'REVERSED', 'NO_ZERO', 'RANGE_AFTER_ZERO', 'BAD_ZERO', 'CLIPPED', 'BEHIND_MIRROR'];
export const BAD_RULER = ['PARALLAX', 'UNCLAMPED'];
export const BAD_IMAGE = ['UNCLAMPED', 'UNSTABLE', 'VIBRATION', 'LARGE_APERTURE', 'NO_REAL_IMAGE', 'BLURRED', 'VIGNETTED'];

const valid = (w: F29World, kind: ReadingF29['kind'], flags: string[]) => readingsOfF29(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validAnglesF29 = (w: F29World, beam?: string) => valid(w, 'angle', BAD_ANGLE).filter((r) => !beam || r.target === beam);
export const validCriticalsF29 = (w: F29World) => valid(w, 'critical', BAD_CRITICAL).filter((r) => r.setup?.orient === 'curved');
export const validIntensitiesF29 = (w: F29World) => valid(w, 'intensity', BAD_INTENSITY);
export const validRailsF29 = (w: F29World, target?: string) => valid(w, 'ruler', BAD_RULER).filter((r) => !target || r.target === target);
export const validImagesF29 = (w: F29World) => valid(w, 'image', BAD_IMAGE).filter((r) => r.setup?.mounted === 'concave');

/** Giros del disco distintos (≥ 5°) en un conjunto de lecturas. */
function distinct(values: number[], gap: number): number[] {
  const out: number[] = [];
  for (const v of values) if (Number.isFinite(v) && !out.some((x) => Math.abs(x - v) < gap)) out.push(v);
  return out;
}

/** Alineación: haz incidente leído en 0° con el disco en 0° y potencia directa I₀ sin elemento. */
export function alignedF29(w: F29World): boolean {
  const inc = validAnglesF29(w, 'incident').some((r) => Math.abs(r.setup?.phi ?? 99) < 0.01 && Math.abs(r.value) <= 0.5);
  const i0 = validIntensitiesF29(w).some((r) => r.target === 'incident' && r.setup?.item === 'none');
  return inc && i0;
}

/** Giros con un par incidente–reflejado válido en el espejo plano. */
export function reflectSetF29(w: F29World): number[] {
  const ang = validAnglesF29(w).filter((r) => r.setup?.item === 'mirror');
  const phis = ang.filter((r) => r.target === 'reflected').map((r) => r.setup?.phi ?? NaN).filter((p) => ang.some((x) => x.target === 'incident' && x.setup?.phi === p));
  return distinct(phis, 5);
}

/** Giros con un par incidente–refractado válido (cara plana hacia la fuente). */
export function refractSetF29(w: F29World): number[] {
  const ang = validAnglesF29(w).filter((r) => r.setup?.item === 'block' && r.setup.orient === 'flat');
  const phis = ang.filter((r) => r.target === 'refracted').map((r) => r.setup?.phi ?? NaN).filter((p) => ang.some((x) => x.target === 'incident' && x.setup?.phi === p));
  return distinct(phis, 5);
}

/** Potencias reflejada y transmitida válidas por la cara plana con el mismo giro y filtro. */
export function fresnelSetF29(w: F29World): boolean {
  const I = validIntensitiesF29(w).filter((r) => r.setup?.item === 'block' && r.setup.orient === 'flat');
  return I.some((a) => a.target === 'reflected' && I.some((b) => b.target === 'refracted' && b.setup?.phi === a.setup?.phi && b.setup?.filter === a.setup?.filter));
}

/** Posiciones del objeto (cm de la regla) con una imagen nítida válida en el cóncavo. */
export const imageSetF29 = (w: F29World) => distinct(validImagesF29(w).map((r) => r.setup?.sObj ?? NaN), 3);

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F29World, id: string | null, kind: ReadingF29['kind']) => {
  const r = rdF29(w, id);
  return r && r.kind === kind ? r : null;
};
const sameSetup = (a: ReadingF29 | null, b: ReadingF29 | null, keys: Array<keyof NonNullable<ReadingF29['setup']>>) =>
  !!a && !!b && keys.every((k) => {
    const x = a.setup?.[k];
    const y = b.setup?.[k];
    return typeof x === 'number' && typeof y === 'number' ? Math.abs(x - y) < 0.05 : x === y;
  });

/** Montaje: longitud de onda (nm) y corrimiento del polo (cm) escritos. */
export const setupF29 = (w: F29World, nb: F29Notebook) => ({ lambda: cellValueF29(w, nb.setup.lambda), poleOff: cellValueF29(w, nb.setup.poleOff) });

export function expectedReflF29(w: F29World, row: ReflRow) {
  const i = rv(w, row.iId, 'angle');
  const r = rv(w, row.rId, 'angle');
  const ti = i ? i.value : NaN;
  const tr = r ? r.value : NaN;
  return {
    thetaI: ti, thetaR: tr, dev: Math.abs(tr - ti),
    same: sameSetup(i, r, ['phi', 'item', 'skewDeg', 'aimCm']) && i?.setup?.item === 'mirror',
    roles: (!i || i.target === 'incident') && (!r || r.target === 'reflected'),
  };
}

export function expectedRefrF29(w: F29World, row: RefrRow) {
  const p = w.params;
  const i = rv(w, row.iId, 'angle');
  const t = rv(w, row.tId, 'angle');
  const ti = i ? i.value : NaN;
  const tt = t ? t.value : NaN;
  const n = indexFromAngles(ti, tt);
  return {
    thetaI: ti, thetaT: tt, n, uN: uIndex(n, ti, p.uB.angleDeg, tt, p.uB.angleDeg),
    /** Variante con los ángulos desde la superficie (cosenos). */
    nCos: Math.cos(ti * DEG) / Math.cos(tt * DEG),
    same: sameSetup(i, t, ['phi', 'item', 'orient', 'filter', 'skewDeg', 'aimCm']) && i?.setup?.item === 'block',
    /** Se anotó el reflejado en la columna del refractado (F29-E24). */
    reflectedAsRefracted: t?.target === 'reflected',
    filter: t?.setup?.filter ?? i?.setup?.filter ?? null,
  };
}

export function expectedCritF29(w: F29World, row: CritRow) {
  const c = rv(w, row.cId, 'critical');
  const th = c ? c.value : NaN;
  return { thetaC: th, n: indexFromCritical(th), filter: c?.setup?.filter ?? null, orient: c?.setup?.orient ?? null };
}

export function expectedFresnelF29(w: F29World, row: FresnelRow) {
  const p = w.params;
  const i0 = rv(w, row.i0Id, 'intensity');
  const ir = rv(w, row.irId, 'intensity');
  const it = rv(w, row.itId, 'intensity');
  const I0 = i0 ? i0.value : NaN;
  const R = ir ? ir.value / I0 : NaN;
  const T = it ? it.value / I0 : NaN;
  const u = (v: number) => Math.max(v * p.uB.intensityRel, (i0?.resolution ?? 1) / Math.sqrt(12));
  return {
    I0, R, T, loss: 1 - R - T,
    uR: uRatioI(R, ir?.value ?? NaN, u(ir?.value ?? NaN), I0, u(I0)), uT: uRatioI(T, it?.value ?? NaN, u(it?.value ?? NaN), I0, u(I0)),
    same: sameSetup(ir, it, ['phi', 'item', 'orient', 'filter', 'range']) && (!i0 || i0.setup?.filter === ir?.setup?.filter),
    /** Lo que espera la física de la cara plana a ese giro (solo para comparar, nunca para la nota). */
    phi: ir?.setup?.phi ?? NaN,
  };
}

/** d_o y d_i desde el POLO (índice del carro + corrimiento), f = d_o·d_i/(d_o + d_i) y m = h/h_objeto. */
export function expectedMirrorF29(w: F29World, nb: F29Notebook, row: MirrorRow) {
  const p = w.params;
  const o = rv(w, row.oId, 'ruler');
  const m = rv(w, row.mId, 'ruler');
  const s = rv(w, row.sId, 'ruler');
  const h = rv(w, row.hId, 'image');
  const { poleOff } = setupF29(w, nb);
  const off = Number.isFinite(poleOff) ? poleOff : p.bench.poleOff;
  const pole = m ? m.value + off : NaN;
  const dObj = o ? o.value - pole : NaN;
  const dImg = s ? s.value - pole : NaN;
  const f = focalFromPair(dObj, dImg);
  const uD = Math.SQRT2 * p.uB.rulerCm;
  return {
    dObj, dImg, f, m: h ? h.value / p.bench.objMm : NaN, mPred: -dImg / dObj, uF: uFocal(dObj, uD, dImg, uD),
    /** Variante sin el corrimiento del polo (F29-E35). */
    dObjIdx: o && m ? o.value - m.value : NaN,
    dImgIdx: s && m ? s.value - m.value : NaN,
    same: !!h && [o, m, s].every((r) => !!r && sameSetup(r, h, ['sObj', 'sMir', 'sScr', 'mounted'])),
    roles: (!o || o.target === 'object') && (!m || m.target === 'mirror') && (!s || s.target === 'screen'),
  };
}

/** n medio de la refracción, θc medido y predicho, n desde θc, f media, R, d_i del convexo, pérdidas y desvío de la reflexión. */
export function expectedCalcF29(w: F29World, nb: F29Notebook) {
  const p = w.params;
  const rf = nb.refrRows.map((r) => expectedRefrF29(w, r)).filter((e) => Number.isFinite(e.n));
  const ns = rf.map((e) => e.n);
  const nMean = ns.length ? mean(ns) : NaN;
  const uA = ns.length >= 2 ? sampleStd(ns) / Math.sqrt(ns.length) : 0;
  const uB = rf.length ? mean(rf.map((e) => e.uN)) / Math.sqrt(rf.length) : NaN;
  const uN = Math.hypot(uA, uB);
  const cr = expectedCritF29(w, nb.critical);
  const mr = nb.mirrorRows.map((r) => expectedMirrorF29(w, nb, r)).filter((e) => Number.isFinite(e.f));
  const fs = mr.map((e) => e.f);
  const fMean = fs.length ? mean(fs) : NaN;
  const uFa = fs.length >= 2 ? sampleStd(fs) / Math.sqrt(fs.length) : 0;
  const uFb = mr.length ? mean(mr.map((e) => e.uF)) / Math.sqrt(mr.length) : NaN;
  const fr = expectedFresnelF29(w, nb.fresnel);
  const rl = nb.reflRows.map((r) => expectedReflF29(w, r)).filter((e) => Number.isFinite(e.dev));
  const do1 = mr.length ? mr[0].dObj : NaN;
  const fcx = -Math.abs(fMean);
  return {
    n: nMean, uN, nRows: rf.length,
    thetaC: cr.thetaC, uThetaC: p.uB.angleDeg,
    thetaCPred: Math.asin(1 / nMean) / DEG, uThetaCPred: uCriticalFromIndex(nMean, uN),
    nFromC: cr.n,
    f: fMean, uF: Math.hypot(uFa, uFb), R: 2 * fMean, fRows: mr.length,
    diConvex: mirrorImage(fcx, do1), do1,
    loss: fr.loss, R0: fr.R, T0: fr.T,
    devRefl: rl.length ? mean(rl.map((e) => e.dev)) : NaN,
    /** El crítico se midió con otro filtro que la refracción (F29-E28). */
    filterMismatch: !!cr.filter && rf.some((e) => e.filter && e.filter !== cr.filter),
  };
}
