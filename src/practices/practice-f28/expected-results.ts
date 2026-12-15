/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus ángulos, su d, sus distancias, su fondo, sus lecturas con polarizadores y filtros),
 * su incertidumbre y el modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F28World, ReadingF28 } from '../../simulation/f28-world/types';
import { AU_M, DEG, logLogSlope, solarShiftRatio } from '../../simulation/models/f28/equations';
import { HG_GREEN_NM } from '../../simulation/models/f28/spectra';
import { parseNum, type DistRow, type F28Notebook, type LineRow, type MalusRow, type PanelRow } from './notebook';

export const readingsOfF28 = (w: F28World): ReadingF28[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF28, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF28 = (w: F28World, id: string | null | undefined) => (id ? (w.readings[id] ?? null) : null);

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_ANGLE = ['NO_POWER', 'UNPLUGGED', 'NO_ZERO', 'BAD_ZERO', 'MOVING', 'UNSTABLE', 'NO_ZERO_ANGLE', 'WIDE_SLIT', 'GRATING_TILTED', 'UNLABELED_PROFILE', 'SATURATED', 'NO_LIGHT'];
export const BAD_LIGHT = ['NO_POWER', 'UNPLUGGED', 'NO_ZERO', 'BAD_ZERO', 'UNSTABLE', 'MOVING', 'TILTED', 'REVERSED', 'AMBIENT', 'CAPPED', 'OVER'];
export const BAD_RULER = ['PARALLAX'];

const valid = (w: F28World, kind: ReadingF28['kind'], flags: string[]) => readingsOfF28(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validAnglesF28 = (w: F28World) => valid(w, 'angle', BAD_ANGLE);
export const validLightsF28 = (w: F28World) => valid(w, 'light', BAD_LIGHT);
export const validRulersF28 = (w: F28World, target?: string) => valid(w, 'ruler', BAD_RULER).filter((r) => !target || r.target === target);

const cm = (r: ReadingF28) => Math.round((r.setup?.sensorCm ?? NaN) * 2) / 2;
const lit = (r: ReadingF28) => !r.qualityFlags.includes('LAMP_OFF');
const clean = (r: ReadingF28) => !r.qualityFlags.includes('FILTER_IN') && !r.qualityFlags.includes('POLARIZER_IN');

/** Calibración: ángulos válidos de la verde del Hg en el orden +1 (movimientos distintos) y en el −1. */
export function hgCalibF28(w: F28World): { plus: ReadingF28[]; minus: ReadingF28[] } {
  const g = validAnglesF28(w).filter((r) => r.target === 'hg' && r.line === 'hg546');
  const plus = g.filter((r) => r.order === 1);
  const seen = new Set<number>();
  const plusD = plus.filter((r) => (seen.has(r.move ?? -1) ? false : (seen.add(r.move ?? -1), true)));
  return { plus: plusD, minus: g.filter((r) => r.order === -1) };
}

/** Líneas del Sol distintas (grupo) medidas con un perfil etiquetado. */
export function solarLinesF28(w: F28World): string[] {
  return [...new Set(validAnglesF28(w).filter((r) => r.target === 'fiber' && r.line && r.setup?.profile !== 'X').map((r) => `${r.line}:${r.order}`))];
}

/** Fondo válido: luxómetro con la lámpara apagada y las luces de la sala apagadas. */
export const backgroundsF28 = (w: F28World) => validLightsF28(w).filter((r) => r.unit === 'lx' && !lit(r) && !r.setup?.roomLights);

/** Distancias distintas con la lámpara de filamento encendida, sin elementos en el haz, a la misma tensión. */
export function distanceSetF28(w: F28World): number[] {
  const by = new Map<number, Set<number>>();
  for (const r of validLightsF28(w)) {
    if (r.unit !== 'lx' || !lit(r) || !clean(r) || r.setup?.railSource !== 'bulb') continue;
    const v = r.setup?.volts ?? 0;
    by.set(v, (by.get(v) ?? new Set()).add(cm(r)));
  }
  let best: number[] = [];
  for (const s of by.values()) if (s.size > best.length) best = [...s];
  return best.sort((a, b) => a - b);
}

/** Distancias distintas medidas con el panel encendido. */
export const panelSetF28 = (w: F28World) => [...new Set(validLightsF28(w).filter((r) => r.unit === 'lx' && lit(r) && clean(r) && r.setup?.railSource === 'panel').map(cm))];

/** Ángulos distintos del analizador (dos polarizadores en el haz). */
export const malusSetF28 = (w: F28World) => [...new Set(validLightsF28(w).filter((r) => r.unit === 'lx' && lit(r) && r.setup?.pols === 2 && !r.setup?.filter).map((r) => Math.round(r.setup?.analyzerDeg ?? -1)))];

/** Colores de filtro medidos (sin polarizadores). */
export const filterSetF28 = (w: F28World) => [...new Set(validLightsF28(w).filter((r) => r.unit === 'lx' && lit(r) && r.setup?.filter && !r.setup?.pols).map((r) => r.setup!.filter as string))];

/** Irradiancias válidas de la lámpara (radiómetro). */
export const irradiancesF28 = (w: F28World) => validLightsF28(w).filter((r) => r.unit === 'W/m²' && lit(r) && clean(r) && r.setup?.railSource === 'bulb');

// ─────────────────────────── Valores esperados ───────────────────────────

const mean = (xs: number[]) => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : NaN);
const sd = (xs: number[]) => {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / (xs.length - 1));
};

/** Valor de la lectura de fondo (lx) elegida en la libreta, o 0 si no hay. */
export const bgValueF28 = (w: F28World, nb: F28Notebook) => {
  const r = rdF28(w, nb.bgId);
  return r && r.kind === 'light' ? r.value : 0;
};

/** Paso d (µm) de la calibración elegida: con el +1 y el −1, θ = (θ₊ − θ₋)/2 anula el cero del codificador. */
export function expectedCalibF28(w: F28World, nb: F28Notebook) {
  const plus = nb.calib.plusIds.map((id) => rdF28(w, id)).filter((r): r is ReadingF28 => !!r && r.kind === 'angle').map((r) => r.value);
  const mr = rdF28(w, nb.calib.minusId);
  const minus = mr && mr.kind === 'angle' ? mr.value : NaN;
  const tp = mean(plus);
  const th = Number.isFinite(minus) ? (tp - minus) / 2 : tp;
  const lam = HG_GREEN_NM * 1e-9;
  const d = (lam / Math.sin(th * DEG)) * 1e6;
  // u(θ): repetibilidad de las tres lecturas (desviación de la media) con la del codificador.
  const uTh = Math.hypot(plus.length > 1 ? sd(plus) / Math.sqrt(plus.length) : 0, w.params.uB.encDeg) * DEG;
  const ud = Math.abs(d / Math.tan(th * DEG)) * uTh;
  return { d, ud, theta: th, n: plus.length };
}

/** Línea del Sol: λ (nm) que corresponde al ángulo leído con el d del estudiante (o el de su calibración). */
export function expectedLineF28(w: F28World, nb: F28Notebook, row: LineRow) {
  const r = rdF28(w, row.aId);
  const dStudent = parseNum(nb.calc.d.value);
  const d = Number.isFinite(dStudent) && dStudent > 0.5 && dStudent < 5 ? dStudent : expectedCalibF28(w, nb).d;
  const m = r?.order ?? NaN;
  const mWritten = parseNum(row.order);
  const th = r && r.kind === 'angle' ? r.value : NaN;
  const lambda = (d * 1000 * Math.sin(th * DEG)) / m;
  const lambdaWritten = Number.isFinite(mWritten) && mWritten !== 0 ? (d * 1000 * Math.sin(th * DEG)) / mWritten : NaN;
  const lambdaRad = (d * 1000 * Math.sin(th)) / (Number.isFinite(mWritten) && mWritten !== 0 ? mWritten : m);
  return { lambda, lambdaWritten, lambdaRad, order: m, line: r?.line ?? null, th };
}

/** Fila de la ley de la distancia: r (m) desde el origen elegido y E neta (lx). */
export function expectedDistF28(w: F28World, nb: F28Notebook, row: DistRow) {
  const x = rdF28(w, row.xId);
  const o = rdF28(w, row.oId);
  const e = rdF28(w, row.eId);
  const origin = o && o.kind === 'ruler' ? o.value : 0;
  const r = x && x.kind === 'ruler' ? (x.value - origin) / 100 : NaN;
  const E = e && e.kind === 'light' ? e.value - bgValueF28(w, nb) : NaN;
  return { r, E, raw: e?.value ?? NaN, range: e?.aux ?? NaN, fromHousing: o?.target === 'housing' };
}

export function expectedPanelF28(w: F28World, nb: F28Notebook, row: PanelRow) {
  const x = rdF28(w, row.xId);
  const e = rdF28(w, row.eId);
  return { r: x && x.kind === 'ruler' ? x.value / 100 : NaN, E: e && e.kind === 'light' ? e.value - bgValueF28(w, nb) : NaN };
}

/** E con el analizador a θ respecto de E con el analizador a 0° (ambas netas). */
export function expectedMalusF28(w: F28World, nb: F28Notebook, row: MalusRow) {
  const e = rdF28(w, row.eId);
  const bg = bgValueF28(w, nb);
  const zero = nb.malusRows.map((m) => rdF28(w, m.eId)).find((r) => r && Math.abs(r.setup?.analyzerDeg ?? 99) < 0.6);
  const ratio = e && zero ? (e.value - bg) / (zero.value - bg) : NaN;
  const deg = e?.setup?.analyzerDeg ?? NaN;
  return { ratio, deg, cos2: Math.cos(deg * DEG) ** 2, cos2Rad: Math.cos(deg) ** 2 };
}

/** Transmitancia visual de un filtro: E con filtro / E sin filtro en la misma posición (ambas netas). */
export function expectedFilterF28(w: F28World, nb: F28Notebook, eId: string | null) {
  const e = rdF28(w, eId);
  const open = rdF28(w, nb.irr.lxId);
  const bg = bgValueF28(w, nb);
  return e && open ? (e.value - bg) / (open.value - bg) : NaN;
}

/** Cálculos: d, pendiente log–log, potencia radiada, eficacia, cociente del panel, Malus a 60° y cociente solar. */
export function expectedCalcF28(w: F28World, nb: F28Notebook) {
  const cal = expectedCalibF28(w, nb);
  const rows = nb.distRows.map((r) => expectedDistF28(w, nb, r)).filter((x) => Number.isFinite(x.r) && Number.isFinite(x.E) && x.r > 0 && x.E > 0);
  const fit = logLogSlope(rows.map((x) => x.r), rows.map((x) => x.E));
  const ee = rdF28(w, nb.irr.eeId);
  const lx = rdF28(w, nb.irr.lxId);
  const rIrr = ee?.setup?.sensorCm !== undefined ? ee.setup.sensorCm / 100 : NaN;
  const Ee = ee && ee.kind === 'light' && ee.unit === 'W/m²' ? ee.value : NaN;
  const Prad = 4 * Math.PI * rIrr * rIrr * Ee;
  const uPrad = Math.abs(Prad) * Math.hypot((2 * w.params.uB.rulerCm) / 100 / rIrr, (ee?.uncertainty ?? 0) / Ee);
  const Elx = lx && lx.kind === 'light' && lx.unit === 'lx' ? lx.value - bgValueF28(w, nb) : NaN;
  const K = Elx / Ee;
  const p = nb.panelRows.map((r) => expectedPanelF28(w, nb, r));
  const panelRatio = p.length >= 2 ? p[0].E / p[1].E : NaN;
  const panelPoint = p.length >= 2 ? (p[1].r / p[0].r) ** 2 : NaN;
  const m60 = nb.malusRows.map((r) => expectedMalusF28(w, nb, r)).find((m) => Math.abs(m.deg - 60) < 0.6);
  return {
    d: cal.d, ud: cal.ud, slope: fit?.b ?? NaN, uSlope: fit?.ub ?? NaN, nFit: rows.length, Prad, uPrad, K, panelRatio, panelPoint,
    malus60: m60?.ratio ?? NaN, solarRatio: solarShiftRatio(1, AU_M),
  };
}
