/**
 * Evaluación por evidencia de F23 (§13): seguridad y comprobación inicial 10, montaje 3D y conexión 20, operación
 * directa y medición 20, comparación científica 25, repetibilidad y control de variables 10, libreta y argumentación
 * 15. `evaluateF23` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Un accidente consumado (el imán despedido del carro) anula solo el componente de seguridad.
 */
import type { F23World, ReadingF23 } from '../../simulation/f23-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f23StageEvidence } from './evidence';
import {
  expectedCalcF23, expectedCompareF23, expectedLenzF23, expectedNominalF23, expectedTrialF23, massKgF23, nominalRunsF23, rdF23,
} from './expected-results';
import { answered, answeredCountF23, CALC_WITH_U_F23, COMPARE_KINDS_F23, isNum, parseNum, type F23Notebook, type TrialRow } from './notebook';

const n = (w: F23World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);

export const F23_WEIGHTS = { safety: 0.1, setup: 0.2, operation: 0.2, comparison: 0.25, repeatability: 0.1, notebook: 0.15 } as const;

/** Escalas de una conversión mal hecha (g ↔ kg, mV ↔ V, mJ ↔ J…). */
const WRONG_SCALES = [1000, 0.001, 1e6, 1e-6, 100, 0.01];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.03)) && !near(x, v, 0.03);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF23(w: F23World, nb: F23Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const rd = (id: string | null): ReadingF23 | null => rdF23(w, id);
  // Montaje: la masa con unidad (E08) y bien convertida (E09).
  const ms = nb.setup.mass;
  if (ms.value.trim() && !(ms.unit ?? '').trim()) add('E08');
  // Filas de ensayos: procedencia (E20), mismo registro (E12), k en mV (E38).
  const runsUsed: number[] = [];
  const trialChecks = (row: TrialRow) => {
    const ids = [row.speedId, row.maxId, row.minId, row.areaId];
    if (isNum(row.k) && !ids.some((id) => rd(id))) add('E20');
    const e = expectedTrialF23(w, row);
    if (rd(row.maxId) || rd(row.speedId)) {
      if (e.run !== undefined) runsUsed.push(e.run);
    }
    if (misScaled(parseNum(row.k), e.k)) add('E38');
    return e;
  };
  const nom = nb.nominal.map(trialChecks);
  const full = nom.filter((e) => Number.isFinite(e.k));
  if (nb.nominal.some((r) => isNum(r.k)) && full.length < 3) add('E10');
  if (full.some((e) => e.cls !== 'nominal' || !e.sameRun)) add('E11');
  for (const kind of COMPARE_KINDS_F23) {
    const row = nb.compare[kind];
    trialChecks(row);
    const c = expectedCompareF23(w, nb, kind);
    const exp = parseNum(row.expected);
    if (kind === 'speed' && near(exp, 1, 0.05) && c.expected > 1.3) add('E23');
    if (kind === 'polarity' && near(exp, 1, 0.1)) add('E24');
  }
  if (new Set(runsUsed).size < runsUsed.length) add('E12');
  // Lenz y energía.
  const L = nb.lenz;
  const lz = expectedLenzF23(w, nb);
  const hasLenzIds = [L.openInId, L.openOutId, L.loadInId, L.loadOutId, L.energyId].some((id) => rd(id));
  if (!hasLenzIds && [L.dKopen, L.dKload, L.wMag, L.eEl].some(isNum)) add('E20');
  const io = parseNum(L.iOpen);
  if (Number.isFinite(io) && Math.abs(io) > 1e-3) add('E25');
  const ee = parseNum(L.eEl);
  if (near(ee, lz.eElOther, 0.01) && !near(ee, lz.eEl, 0.01)) add('E33');
  if (misScaled(ee, lz.eEl) || misScaled(parseNum(L.dKopen), lz.dKopen) || misScaled(parseNum(L.dKload), lz.dKload) || misScaled(parseNum(L.wMag), lz.wMag)) add('E09');
  const m = massKgF23(w, nb);
  if (Number.isFinite(m) && (m > 50 || m < 0.0005)) add('E09');
  // Opción múltiple y balance.
  if (nb.mcq1 && nb.mcq1 !== 'zero') add('E30');
  const er = parseNum(nb.calc.eRatio.value);
  if ((nb.mcq2 && nb.mcq2 !== 'work') || (Number.isFinite(er) && er > 1.15) || (Number.isFinite(ee) && Number.isFinite(parseNum(L.wMag)) && ee > 1.15 * parseNum(L.wMag) && parseNum(L.wMag) > 0)) add('E40');
  // Cálculos: k en mV.
  if (misScaled(parseNum(nb.calc.k.value), expectedNominalF23(w, nb).k)) add('E38');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF23(nb: F23Notebook): number {
  const rows: TrialRow[] = [...nb.nominal, ...COMPARE_KINDS_F23.map((k) => nb.compare[k])];
  const L = nb.lenz;
  const cells = [
    ...rows.filter((r) => r.speedId || r.maxId || isNum(r.k)).map((r) => !!r.speedId && !!r.maxId && !!r.areaId),
    ...(isNum(L.eEl) || isNum(L.wMag) || L.energyId ? [!!L.openInId && !!L.openOutId && !!L.loadInId && !!L.loadOutId && !!L.energyId] : []),
    ...(nb.resist.aId || nb.resist.bId ? [!!nb.resist.aId && !!nb.resist.bId] : []),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF23(w: F23World, nb: F23Notebook): Evaluation {
  const flags = f23StageEvidence(w, nb);
  const issues = notebookIssuesF23(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  const accident = n(w, 'accident') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const ok = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f23.${key}`, gate && e.length === 0, max, `f23fb.${e[0] ?? key}`);
  };

  const safety = accident
    ? [item('f23.accident', false, 10, 'f23fb.accident')]
    : [
      item('f23.ppe', flags.ppeReady && ppeErrs === 0, 3, 'f23fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      ok(['E18'], 'keeper', 2),
      ok(['E17'], 'hits', 1),
      ok(['E19'], 'safeState', 2),
      item('f23.closed', flags.stationClosed, 2, 'f23fb.closed'),
    ];

  const setup = [
    item('f23.inspected', flags.instrumentsInspected, 2, 'f23fb.inspected'),
    item('f23.orientation', flags.orientation, 4, 'f23fb.orientation'),
    item('f23.circuit', flags.circuit, 4, 'f23fb.circuit'),
    ok(['E13', 'E14', 'E15', 'E16', 'E31'], 'mount', 4),
    ok(['E27', 'E28', 'E29', 'E02'], 'leads', 4, flags.circuit),
    item('f23.resist', !!nb.resist.aId && !!nb.resist.bId && !err('E37').length, 2, `f23fb.${err('E37')[0] ?? 'resist'}`),
  ];

  const operation = [
    ok(['E01', 'E03', 'E06'], 'logger', 4, flags.circuit),
    ok(['E05', 'E07', 'E39'], 'range', 4, flags.motion),
    ok(['E04'], 'encoder', 2, flags.motion),
    ok(['E21', 'E22', 'E34'], 'motion', 4, flags.motion),
    ok(['E26', 'E32', 'E36'], 'technique', 3, flags.comparison),
    ok(['E35', 'E37'], 'series', 3, flags.lenz),
  ];

  const C = nb.calc;
  const ec = expectedCalcF23(w, nb);
  const lz = expectedLenzF23(w, nb);
  const nomOk = nb.nominal.every((r) => !r.speedId || close(r.k, expectedTrialF23(w, r).k, 0.01));
  const cmpOk = COMPARE_KINDS_F23.every((k) => {
    const row = nb.compare[k];
    const c = expectedCompareF23(w, nb, k);
    return close(row.measured, c.measured, 0.02, 0.01) && close(row.expected, c.expected, 0.03, 0.02) && close(row.k, c.k, 0.01);
  });
  const L = nb.lenz;
  const lenzOk = close(L.dKopen, lz.dKopen, 0.03, 2e-4) && close(L.dKload, lz.dKload, 0.03, 2e-4) && close(L.wMag, lz.wMag, 0.05, 5e-4) && close(L.eEl, lz.eEl, 0.03, 2e-4)
    && close(L.iOpen, 0, 0, 1e-3) && close(L.iLoad, lz.iLoad, 0.05, 1e-3);
  const comparison = [
    item('f23.compared', flags.comparison, 3, 'f23fb.compared'),
    item('f23.lenz', flags.lenz && lz.braked, 3, 'f23fb.lenz'),
    item('f23.nominal', nb.nominal.filter((r) => r.speedId).length >= 3 && nomOk && !has('E38'), 4, `f23fb.${has('E38') ? 'E38' : 'nominal'}`),
    item('f23.compareCalc', cmpOk && !['E23', 'E24'].some(has), 5, `f23fb.${['E23', 'E24'].find(has) ?? 'compareCalc'}`),
    item('f23.energy', lenzOk && !['E09', 'E25', 'E33', 'E40'].some(has), 5, `f23fb.${['E25', 'E33', 'E40', 'E09'].find(has) ?? 'energy'}`),
    item('f23.calc', close(C.k.value, ec.k, 0.01) && close(C.lambda.value, ec.lambda, 0.01) && close(C.ratioN.value, ec.ratioN, 0.02) && close(C.ratioV.value, ec.ratioV, 0.02)
      && close(C.ratioPol.value, ec.ratioPol, 0.02) && close(C.eRatio.value, ec.eRatio, 0.05, 0.02), 5, 'f23fb.calc'),
  ];

  const importedF = importedFractionF23(nb);
  const lowU = (cell: 'k' | 'lambda', uRef: number) => {
    const u = parseNum(C[cell].uncertainty);
    return Number.isFinite(u) && Number.isFinite(uRef) && u < uRef * 0.5;
  };
  const repeatability = [
    item('f23.repeats', nominalRunsF23(w).length >= 3 && !has('E10'), 3, 'f23fb.E10'),
    item('f23.sameSetup', !has('E11') && !has('E12'), 3, `f23fb.${has('E11') ? 'E11' : 'E12'}`),
    item('f23.uncertainty', CALC_WITH_U_F23.every((k) => isNum(C[k].uncertainty)) && !lowU('k', ec.uK) && !lowU('lambda', ec.uLambda), 2, 'f23fb.uncertainty'),
    item('f23.traceable', importedF >= 0.9 && !has('E20') ? true : importedF >= 0.5 ? null : false, 2, 'f23fb.E20', { pct: Math.round(importedF * 100) }, importedF),
  ];

  const k = answeredCountF23(nb);
  const signOk = nb.hypothesis.sign === 'negative';
  const notebook = [
    item('f23.hypothesis', (answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction)) ? null : false, 2, 'f23fb.hypothesis', undefined, 0.6),
    item('f23.sign', signOk, 2, 'f23fb.sign'),
    item('f23.units', !has('E08') && !has('E09'), 2, `f23fb.${has('E08') ? 'E08' : 'E09'}`),
    item('f23.mcq', nb.mcq1 === 'zero' && nb.mcq2 === 'work', 2, `f23fb.${has('E30') ? 'E30' : has('E40') ? 'E40' : 'mcq'}`),
    item('f23.questions', k >= 3 ? null : false, 3, 'f23fb.questions', { n: k }, (k / 5) * 0.6),
    item('f23.contrastText', answered(nb.contrastText) ? null : false, 2, 'f23fb.contrastText', undefined, 0.6),
    item('f23.closure', answered(nb.closure) ? null : false, 2, 'f23fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F23_WEIGHTS.safety, safety),
    finalizeComponent('setup', F23_WEIGHTS.setup, setup),
    finalizeComponent('operation', F23_WEIGHTS.operation, operation),
    finalizeComponent('comparison', F23_WEIGHTS.comparison, comparison),
    finalizeComponent('repeatability', F23_WEIGHTS.repeatability, repeatability),
    finalizeComponent('notebook', F23_WEIGHTS.notebook, notebook),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f23.hypothesis', k >= 3 ? 'f23.questions' : '', answered(nb.contrastText) ? 'f23.contrastText' : '', answered(nb.closure) ? 'f23.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF23 = (w: F23World) => ({ nominal: nominalRunsF23(w).length, readings: w.readingOrder.length });
