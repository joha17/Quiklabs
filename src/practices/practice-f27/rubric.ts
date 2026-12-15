/**
 * Evaluación por evidencia de F27 (§13): seguridad y comprobación inicial 10, montaje 3D y conexión 20, operación
 * directa de controles y medición 20, comparación científica 25, repetibilidad y control de variables 10, libreta y
 * argumentación 15. `evaluateF27` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan
 * con lo que corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente.
 * Un accidente consumado (resistor quemado, cortocircuito del generador) anula solo el componente de seguridad.
 */
import type { F27World, ReadingF27 } from '../../simulation/f27-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f27StageEvidence } from './evidence';
import { expectedCalcF27, expectedRowF27, expectedTransientF27, rdF27, sweepCoverageF27 } from './expected-results';
import { answered, answeredCountF27, CALC_WITH_U_F27, isNum, parseNum, type F27Notebook } from './notebook';

const n = (w: F27World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);

export const F27_WEIGHTS = { safety: 0.1, setup: 0.2, operation: 0.2, comparison: 0.25, repeatability: 0.1, notebook: 0.15 } as const;

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF27(w: F27World, nb: F27Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const ex = expectedCalcF27(w, nb);
  // f₀ predicha: unidad, 2π y prefijos.
  const f0 = parseNum(nb.calc.f0Pred.value);
  if (isNum(nb.calc.f0Pred.value) && !nb.f0Unit) add('E08');
  if (Number.isFinite(f0) && Number.isFinite(ex.f0Pred)) {
    if (nb.f0Unit !== 'rad/s' && near(f0, ex.f0Pred * 2 * Math.PI, 0.02)) add('E26');
    else if ([Math.sqrt(1000), 1 / Math.sqrt(1000), 1000, 0.001].some((k) => near(f0, ex.f0Pred * k, 0.03) || near(f0, ex.f0Pred * k * 2 * Math.PI, 0.03))) add('E09');
  }
  // Repeticiones en resonancia.
  const reps = new Set(nb.resIds.filter((id): id is string => !!id && !!w.readings[id]));
  if ((nb.resIds.some(Boolean) || isNum(nb.calc.irmsRes.value)) && reps.size < 3) add('E10');
  // Barrido.
  const used = new Map<string, number>();
  const filled = nb.sweepRows.filter((r) => r.vrId || r.fId);
  const amps = new Set<number>();
  for (const row of filled) {
    const e = expectedRowF27(w, nb, row);
    if (!e.sameRun) add('E11');
    if (!e.genOk) add('E29');
    if (Number.isFinite(e.amp)) amps.add(e.amp);
    for (const id of [row.fId, row.vinId, row.vrId, row.phId]) if (id) used.set(id, (used.get(id) ?? 0) + 1);
    const x = parseNum(row.irms);
    if (Number.isFinite(x) && Number.isFinite(e.irms)) {
      if (near(x, e.irms * 2, 0.02)) add('E32');
      else if (near(x, e.irms * 2 * Math.SQRT2, 0.02)) add('E43');
    }
  }
  if ([...used.values()].some((k) => k > 1)) add('E12');
  if (amps.size > 1) add('E46');
  if (filled.length >= 4 && filled.filter((r) => r.phId).length < filled.length / 2) add('E37');
  // Transitorio escrito sin cursores.
  if ((isNum(nb.transient.td) || isNum(nb.transient.alpha)) && nb.transient.pIds.filter(Boolean).length < 3) add('E20');
  // Q teórico con solo el resistor.
  const qTh = parseNum(nb.calc.qTh.value);
  if (near(qTh, ex.qOnlyR, 0.03) && !near(qTh, ex.qTh, 0.03)) add('E27');
  // Potencia aparente en lugar de real.
  const pLow = parseNum(nb.calc.pLow.value);
  if (near(pLow, ex.sLow, 0.03) && !near(pLow, ex.pLow, 0.03)) add('E39');
  // I_rms en resonancia con Vpp o con el pico.
  const ir = parseNum(nb.calc.irmsRes.value);
  if (near(ir, ex.irmsRes * 2, 0.02)) add('E32');
  else if (near(ir, ex.irmsRes * 2 * Math.SQRT2, 0.02)) add('E43');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF27(nb: F27Notebook): number {
  const cells = [
    !!nb.comp.rId, !!nb.comp.lId, !!nb.comp.cId,
    ...nb.sweepRows.filter((r) => r.fId || r.vrId || isNum(r.irms)).map((r) => !!r.fId && !!r.vrId && !!r.vinId),
    ...(isNum(nb.transient.td) || nb.transient.pIds.some(Boolean) ? [nb.transient.pIds.filter(Boolean).length >= 3] : []),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF27(w: F27World, nb: F27Notebook): Evaluation {
  const flags = f27StageEvidence(w, nb);
  const issues = notebookIssuesF27(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'burned') > 0 || n(w, 'short') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const ok = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f27.${key}`, gate && e.length === 0, max, `f27fb.${e[0] ?? key}`);
  };
  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f27.${key}`, gate && e.length === 0, max, `f27fb.${e[0] ?? key}`);
  };

  const safety = accident
    ? [item('f27.accident', false, 10, 'f27fb.accident')]
    : [
      item('f27.ppe', flags.ppeReady && ppeErrs === 0, 3, 'f27fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      ok(['E18', 'E34', 'E33', 'E44'], 'live', 3),
      ok(['E19', 'E40', 'E28'], 'energy', 2),
      item('f27.closed', flags.stationClosed, 2, 'f27fb.closed'),
    ];

  const setup = [
    item('f27.inspected', flags.instrumentsInspected, 2, 'f27fb.inspected'),
    inst(['lcr01'], ['E03', 'E06'], 'lcr', 4, flags.predicted),
    ok(['E21', 'E41', 'E42', 'E22', 'E23'], 'circuit', 6, flags.built),
    ok(['E13', 'E14', 'E15', 'E16', 'E17', 'E38'], 'handling', 3),
    item('f27.swap', flags.swapped, 5, 'f27fb.swap'),
  ];

  const operation = [
    inst(['scope01'], ['E01', 'E02', 'E05', 'E07', 'E45'], 'scope', 5, flags.swept),
    inst(['scope01'], ['E04', 'E30'], 'phase', 3, flags.swept),
    ok(['E06', 'E25'], 'steady', 4, flags.swept),
    item('f27.transient', flags.transient, 5, 'f27fb.transient'),
    ok(['E35', 'E36', 'E24', 'E31'], 'loop', 3, flags.swept),
  ];

  const ex = expectedCalcF27(w, nb);
  const C = nb.calc;
  const rowsOk = nb.sweepRows.every((r) => !r.vrId || close(r.irms, expectedRowF27(w, nb, r).irms, 0.01));
  const tr = expectedTransientF27(w, nb.transient);
  const tolF0 = Math.max(ex.uF0Meas * Math.sqrt(3), ex.f0Meas * 0.01);
  const comparison = [
    item('f27.f0Pred', close(C.f0Pred.value, ex.f0Pred, 0.01) && nb.f0Unit === 'Hz' && !['E09', 'E26', 'E08'].some(has), 5, `f27fb.${['E26', 'E09', 'E08'].find(has) ?? 'f0Pred'}`),
    item('f27.f0Meas', Number.isFinite(parseNum(C.f0Meas.value)) && Math.abs(parseNum(C.f0Meas.value) - ex.f0Meas) <= tolF0, 4, 'f27fb.f0Meas'),
    item('f27.rows', nb.sweepRows.filter((r) => r.vrId).length >= 7 && rowsOk && !['E32', 'E43'].some(has), 4, `f27fb.${['E32', 'E43'].find(has) ?? 'rows'}`),
    item('f27.q', close(C.qTh.value, ex.qTh, 0.02) && close(C.qBw.value, ex.qBw, 0.2) && !has('E27'), 4, `f27fb.${has('E27') ? 'E27' : 'q'}`),
    item('f27.decay', close(nb.transient.td, tr.td, 0.01) && close(nb.transient.alpha, tr.alpha, 0.02) && close(C.qTr.value, ex.qTr, 0.03) && !has('E20'), 4, `f27fb.${has('E20') ? 'E20' : 'decay'}`),
    item('f27.power', close(C.irmsRes.value, ex.irmsRes, 0.02) && close(C.pRes.value, ex.pRes, 0.03) && close(C.pLow.value, ex.pLow, 0.05) && !has('E39'), 4, `f27fb.${has('E39') ? 'E39' : 'power'}`),
  ];

  const cov = sweepCoverageF27(w);
  const repeatability = [
    item('f27.repeats', nb.resIds.filter(Boolean).length >= 3 && !has('E10'), 3, 'f27fb.E10'),
    item('f27.sameRun', !['E11', 'E12', 'E29'].some(has), 3, `f27fb.${['E11', 'E12', 'E29'].find(has) ?? 'sameRun'}`),
    item('f27.coverage', cov.n >= 7 && !has('E46') && !has('E37'), 2, `f27fb.${['E46', 'E37'].find(has) ?? 'coverage'}`),
    item('f27.uncertainty', CALC_WITH_U_F27.every((k) => isNum(C[k].uncertainty)), 2, 'f27fb.uncertainty'),
  ];

  const importedF = importedFractionF27(nb);
  const k = answeredCountF27(nb);
  const notebook = [
    item('f27.traceable', importedF >= 0.9 ? true : importedF >= 0.5 ? null : false, 3, 'f27fb.traceable', { pct: Math.round(importedF * 100) }, importedF),
    item('f27.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f27fb.hypothesis', undefined, 0.6),
    item('f27.mcq', nb.mcq1 === 'zero' && nb.mcq2 === 'same' && nb.mcq3 === 'inductive', 3, 'f27fb.mcq'),
    item('f27.questions', k >= 3 ? null : false, 3, 'f27fb.questions', { n: k }, (k / 5) * 0.6),
    item('f27.contrastText', answered(nb.contrastText) ? null : false, 2, 'f27fb.contrastText', undefined, 0.6),
    item('f27.closure', answered(nb.closure) ? null : false, 2, 'f27fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F27_WEIGHTS.safety, safety),
    finalizeComponent('setup', F27_WEIGHTS.setup, setup),
    finalizeComponent('operation', F27_WEIGHTS.operation, operation),
    finalizeComponent('comparison', F27_WEIGHTS.comparison, comparison),
    finalizeComponent('repeatability', F27_WEIGHTS.repeatability, repeatability),
    finalizeComponent('notebook', F27_WEIGHTS.notebook, notebook),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f27.hypothesis', k >= 3 ? 'f27.questions' : '', answered(nb.contrastText) ? 'f27.contrastText' : '', answered(nb.closure) ? 'f27.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas útiles por tipo (para el panel del docente). */
export const validCountsF27 = (w: F27World) => ({ sweep: sweepCoverageF27(w).n, readings: w.readingOrder.length });
export type { ReadingF27 };
export { rdF27 };
