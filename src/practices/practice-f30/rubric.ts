/**
 * Evaluación por evidencia de F30 (§13): seguridad 10, montaje y operación de instrumentos 20, ejecución experimental
 * 20, repetibilidad y datos 10, ciencia (modelización y cálculos) 25, libreta y análisis 15. `evaluateF30` es pura:
 * el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que corresponde a las lecturas
 * del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 */
import type { F30World, ReadingF30 } from '../../simulation/f30-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f30StageEvidence } from './evidence';
import { distanceSetF30, expectedCalcF30, expectedDistF30, expectedDoubleF30, expectedSingleF30 } from './expected-results';
import { answered, answeredCountF30, CALC_WITH_U_F30, isNum, LENGTH_CALC_F30, lengthM, parseNum, type F30Notebook } from './notebook';

const n = (w: F30World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F30World, id: string | null): ReadingF30 | null => (id ? (w.readings[id] ?? null) : null);
/** Longitud escrita (valor y unidad) igual a la esperada en m. */
const closeLen = (value: string, unit: string, v: number, rel = 0.01) => near(lengthM(value, unit), v, rel);

export const F30_WEIGHTS = { safety: 0.1, instruments: 0.2, execution: 0.2, data: 0.1, modelling: 0.25, analysis: 0.15 } as const;

/** Potencia de 10 de una conversión mal hecha (k ≠ 0) o 0 si la escala es la correcta; NaN si no se parece. */
function scaleOf(x: number, v: number): number {
  if (!Number.isFinite(x) || !Number.isFinite(v) || v === 0 || x === 0) return NaN;
  const k = Math.round(Math.log10(x / v));
  return near(x, v * 10 ** k, 0.02) ? k : NaN;
}

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF30(w: F30World, nb: F30Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const seen = new Set<string>();
  const imported = (id: string | null, kind: ReadingF30['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E20');
    if (!r) return null;
    if (seen.has(r.id)) add('E12');
    seen.add(r.id);
    if (r.kind !== kind) {
      add('E11');
      return null;
    }
    return r;
  };
  /** Longitud escrita con unidad: sin unidad (E08), µm↔mm (E27) u otra potencia de 10 (E09). */
  const lengthCell = (value: string, unit: string, v: number, mmOrUm = true) => {
    if (!isNum(value)) return;
    if (!(unit ?? '').trim()) {
      add('E08');
      return;
    }
    const k = scaleOf(lengthM(value, unit), v);
    if (!Number.isFinite(k) || k === 0) return;
    if (mmOrUm && Math.abs(k) === 3 && ['mm', 'µm', 'um'].includes(unit.trim())) add('E27');
    else add('E09');
  };
  const sideIssues = (e: { theta: number; plus: number; center: number; y: number }, written: string, exact: number, par: number, writtenLen: number) => {
    // Posición de un solo rasgo medida desde el cero de la escala, con el patrón corrido (E26).
    const y = parseNum(written);
    if (Number.isFinite(y) && Math.abs(e.center) > 0.05 && near(y, e.plus, 0.002) && !near(y, e.y, 0.002)) add('E26');
    // Aproximación paraxial fuera de su validez (E28).
    if (Math.abs(e.theta) > 0.05 && near(writtenLen, par, 0.003) && !near(writtenLen, exact, 0.003)) add('E28');
  };
  // Alineación.
  imported(nb.align.nearId, 'spot', []);
  imported(nb.align.farId, 'spot', []);
  // Rendija simple.
  for (const row of nb.singleRows) {
    imported(row.wId, 'width', []);
    imported(row.dId, 'distance', [row.a]);
    imported(row.lId, 'wavelength', [row.a]);
    const a = imported(row.plusId, 'feature', [row.y, row.a]);
    const b = imported(row.minusId, 'feature', [row.y, row.a]);
    if (!a || !b) continue;
    const e = expectedSingleF30(w, row);
    if (e.channel === 'max' || e.module === 'double') add('E21');
    if (!e.sameRun || !e.sameSetup) add('E11');
    lengthCell(row.a, row.aUnit, e.a);
    sideIssues(e, row.y, e.a, e.aPar, lengthM(row.a, row.aUnit));
  }
  // Doble rendija.
  for (const row of nb.doubleRows) {
    imported(row.pId, 'label', []);
    imported(row.dId, 'distance', [row.d]);
    imported(row.lId, 'wavelength', [row.d]);
    const a = imported(row.plusId, 'feature', [row.dy, row.d]);
    const b = imported(row.minusId, 'feature', [row.dy, row.d]);
    if (!a || !b) continue;
    const e = expectedDoubleF30(w, row);
    // Mínimos de la envolvente tomados como franjas (E37); patrón de la rendija simple con la fórmula de la doble (E21).
    if (e.channel === 'min' && e.module === 'double') add('E37');
    else if (e.module === 'single') add('E21');
    if (!e.sameRun || !e.sameSetup) add('E11');
    lengthCell(row.d, row.dUnit, e.d);
    sideIssues({ ...e, y: e.y }, String(parseNum(row.dy) * e.n), e.d, e.dPar, lengthM(row.d, row.dUnit));
  }
  // Serie en distancia: un mismo par (P1) y una misma fuente en todas las filas.
  const dist = nb.distRows.map((row) => {
    imported(row.dId, 'distance', [row.dy]);
    const a = imported(row.plusId, 'feature', [row.dy]);
    const b = imported(row.minusId, 'feature', [row.dy]);
    return a && b ? expectedDistF30(w, row) : null;
  }).filter((x): x is ReturnType<typeof expectedDistF30> => !!x);
  if (dist.some((x) => !x.sameRun || !x.sameSetup || x.pair !== dist[0].pair || x.source !== dist[0].source)) add('E11');
  if (dist.some((x) => x.channel === 'min')) add('E37');
  const C = nb.calc;
  const ec = expectedCalcF30(w, nb);
  if (isNum(C.slope.value) && dist.filter((x) => x.sameRun && x.sameSetup).length < 3) add('E10');
  // Cálculos.
  const want: Record<string, number> = { a1: ec.a1, a2: ec.a2, dP1: ec.dP1, dP2: ec.dP2, dFit: ec.dFit };
  for (const k of LENGTH_CALC_F30) lengthCell(C[k].value, C[k].unit, want[k]);
  const ks = scaleOf(parseNum(C.slope.value), ec.slope);
  if (Number.isFinite(ks) && ks !== 0) add('E09');
  if (nb.mcq1 === 'narrows') add('E36');
  if (nb.mcq2 === 'doubles') add('E38');
  if (nb.mcq3 === 'stableFringes') add('E25');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF30(nb: F30Notebook): number {
  const cells = [
    ...nb.singleRows.filter((r) => r.plusId || r.minusId || isNum(r.a)).map((r) => !!r.plusId && !!r.minusId && !!r.dId && !!r.lId && !!r.wId),
    ...nb.doubleRows.filter((r) => r.plusId || r.minusId || isNum(r.d)).map((r) => !!r.plusId && !!r.minusId && !!r.dId && !!r.lId && !!r.pId),
    ...nb.distRows.filter((r) => r.plusId || r.minusId || isNum(r.dy)).map((r) => !!r.plusId && !!r.minusId && !!r.dId),
    ...(nb.align.nearId || nb.align.farId ? [!!nb.align.nearId && !!nb.align.farId] : []),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF30(w: F30World, nb: F30Notebook): Evaluation {
  const flags = f30StageEvidence(w, nb);
  const issues = notebookIssuesF30(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);

  const one = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f30.${key}`, gate && e.length === 0, max, `f30fb.${e[0] ?? key}`);
  };
  const safety = [
    item('f30.ppe', flags.ppeReady && ppeErrs === 0, 3, 'f30fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
    one(['E18'], 'beam', 3),
    one(['E19'], 'laserOff', 2),
    one(['E13', 'E14', 'E15', 'E16', 'E17', 'E30'], 'handling', 2),
    item('f30.closed', flags.stationClosed, 2, 'f30fb.closed'),
  ];

  const instruments = [
    item('f30.inspected', flags.instrumentsInspected, 2, 'f30fb.inspected'),
    one(['E01', 'E02', 'E04'], 'signal', 3, flags.setupReady),
    one(['E03', 'E32'], 'zero', 4, flags.setupReady),
    one(['E05', 'E07', 'E31'], 'range', 4, flags.single),
    one(['E06', 'E39'], 'scan', 4, flags.double),
    one(['E35'], 'tape', 3, flags.distance),
  ];

  const execution = [
    one(['E24'], 'align', 4, flags.aligned),
    one(['E22', 'E23'], 'single', 4, flags.single),
    one(['E33'], 'double', 4, flags.double),
    one(['E34'], 'distance', 3, flags.distance),
    one(['E29', 'E40'], 'source', 3, flags.double),
    one(['E19'], 'safeState', 2, flags.stationClosed),
  ];

  const importedF = importedFractionF30(nb);
  const C = nb.calc;
  const data = [
    item('f30.traceable', importedF >= 0.9 && !has('E20') ? true : importedF >= 0.5 ? null : false, 4, 'f30fb.E20', { pct: Math.round(importedF * 100) }, importedF),
    item('f30.repeats', distanceSetF30(w).length >= 3 && !has('E10'), 2, 'f30fb.E10'),
    item('f30.sameSetup', !has('E11') && !has('E12'), 2, `f30fb.${has('E12') ? 'E12' : 'E11'}`),
    item('f30.uncertainty', CALC_WITH_U_F30.every((k) => isNum(C[k].uncertainty)), 2, 'f30fb.uncertainty'),
  ];

  const ec = expectedCalcF30(w, nb);
  const filledS = nb.singleRows.filter((r) => r.plusId);
  const filledD = nb.doubleRows.filter((r) => r.plusId);
  const filledX = nb.distRows.filter((r) => r.plusId);
  const sOk = filledS.every((r) => {
    const e = expectedSingleF30(w, r);
    return close(r.m, e.m, 0, 1e-9) && close(r.y, e.y, 0.005, 0.01) && closeLen(r.a, r.aUnit, e.a);
  });
  const dOk = filledD.every((r) => {
    const e = expectedDoubleF30(w, r);
    return close(r.n, e.n, 0, 1e-9) && close(r.dy, e.dy, 0.005, 0.01) && closeLen(r.d, r.dUnit, e.d);
  });
  const xOk = filledX.every((r) => {
    const e = expectedDistF30(w, r);
    return close(r.dy, e.dy, 0.005, 0.01);
  });
  const units = ['E08', 'E09', 'E27'].find(has);
  const modelling = [
    item('f30.singleCalc', filledS.length >= 2 && sOk && !['E21', 'E26', 'E28'].some(has), 5, `f30fb.${['E21', 'E26', 'E28'].find(has) ?? 'singleCalc'}`),
    item('f30.doubleCalc', filledD.length >= 2 && dOk && !['E37', 'E21'].some(has), 5, `f30fb.${['E37', 'E21'].find(has) ?? 'doubleCalc'}`),
    item('f30.distCalc', filledX.length >= 3 && xOk, 3, 'f30fb.distCalc'),
    item('f30.calc', closeLen(C.a1.value, C.a1.unit, ec.a1) && closeLen(C.a2.value, C.a2.unit, ec.a2) && close(C.ratio.value, ec.ratio, 0.01)
      && closeLen(C.dP1.value, C.dP1.unit, ec.dP1) && closeLen(C.dP2.value, C.dP2.unit, ec.dP2), 5, 'f30fb.calc'),
    item('f30.fit', close(C.slope.value, ec.slope, 0.01) && closeLen(C.dFit.value, C.dFit.unit, ec.dFit) && close(C.lambdaRatio.value, ec.lambdaRatio, 0.01)
      && close(C.fresnel.value, ec.fresnel, 0.05), 4, 'f30fb.fit'),
    item('f30.units', !units, 3, `f30fb.${units ?? 'E08'}`),
  ];

  const k = answeredCountF30(nb);
  const mcqErr = ['E36', 'E38', 'E25'].find(has);
  const analysis = [
    item('f30.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f30fb.hypothesis', undefined, 0.6),
    item('f30.mcq', nb.mcq1 === 'widens' && nb.mcq2 === 'halves' && nb.mcq3 === 'noFringes', 3, `f30fb.${mcqErr ?? 'mcq'}`),
    item('f30.questions', k >= 3 ? null : false, 3, 'f30fb.questions', { n: k }, (k / 4) * 0.6),
    item('f30.contrastText', answered(nb.contrastText) ? null : false, 2, 'f30fb.contrastText', undefined, 0.6),
    item('f30.closure', answered(nb.closure) ? null : false, 2, 'f30fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F30_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F30_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F30_WEIGHTS.execution, execution),
    finalizeComponent('data', F30_WEIGHTS.data, data),
    finalizeComponent('modelling', F30_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F30_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f30.hypothesis', k >= 3 ? 'f30.questions' : '', answered(nb.contrastText) ? 'f30.contrastText' : '', answered(nb.closure) ? 'f30.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF30 = (w: F30World) => ({ distances: distanceSetF30(w).length });
