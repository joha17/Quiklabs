/**
 * Evaluación por evidencia de F26 (§13): seguridad 15, operación directa de instrumentos 20, ejecución física y
 * control experimental 20, datos e incertidumbre 15, modelización y cálculos 20, análisis y libreta 10.
 * `evaluateF26` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Un accidente consumado (el electrolítico dañado por tensión inversa) anula solo el componente de seguridad.
 */
import type { F26World, ReadingF26 } from '../../simulation/f26-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f26StageEvidence } from './evidence';
import {
  balanceDoneF26, cellSiF26, componentsF26, expectedCalcF26, expectedDecayF26, expectedQuarterF26, expectedTrialF26, rdF26, trialsF26,
} from './expected-results';
import { answered, answeredCountF26, CALC_FIELDS_F26, CALC_WITH_U_F26, isNum, parseNum, type F26Notebook } from './notebook';

const n = (w: F26World, k: string) => w.evidence[k] ?? 0;
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  return near(parseNum(s), v, rel, abs);
};

export const F26_WEIGHTS = { safety: 0.15, instruments: 0.2, execution: 0.2, data: 0.15, modelling: 0.2, analysis: 0.1 } as const;

/** Escalas de un prefijo mal aplicado (k ↔ 1, m ↔ 1, µ ↔ m…). */
const WRONG_SCALES = [1000, 0.001, 1e6, 1e-6];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF26(w: F26World, nb: F26Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const kindOk = (id: string | null, kind: ReadingF26['kind']) => {
    const r = rdF26(w, id);
    return !r || r.kind === kind;
  };
  // Componentes: cada celda debe venir de la lectura del tipo correcto.
  if (!kindOk(nb.comp.cId, 'cap') || !kindOk(nb.comp.lId, 'ind') || !kindOk(nb.comp.rId, 'ohm') || !kindOk(nb.comp.v0Id, 'volt')) add('E11');
  // Ensayos.
  const used = new Map<string, number>();
  const runs: number[] = [];
  nb.trials.forEach((row) => {
    if ((isNum(row.f) || isNum(row.I)) && !row.periodId) add('E20');
    if (!kindOk(row.periodId, 'period') || !kindOk(row.vpkId, 'peak') || !kindOk(row.ipkId, 'peak')) add('E11');
    for (const id of [row.periodId, row.vpkId, row.ipkId]) if (id) used.set(id, (used.get(id) ?? 0) + 1);
    if (!row.periodId) return;
    const e = expectedTrialF26(w, row);
    if (!e.sameRun || !e.channelsOk) add('E11');
    const r = rdF26(w, row.periodId);
    if (r?.run !== undefined) runs.push(r.run);
    if (misScaled(parseNum(row.f), e.f) || misScaled(parseNum(row.I), e.I)) add('E09');
  });
  if ([...used.values()].some((k) => k > 1) || new Set(runs).size < runs.length) add('E12');
  if (nb.trials.some((r) => isNum(r.f)) && nb.trials.filter((r) => r.periodId && isNum(r.f)).length < 3) add('E10');
  // Decaimiento.
  const d = expectedDecayF26(w, nb);
  if (nb.decay.pkIds.some((id) => !kindOk(id, 'peak'))) add('E11');
  if (d.n > 1 && !d.sameRun) add('E11');
  // Cuarto de período.
  const q = nb.quarter;
  if ((isNum(q.UC) || isNum(q.UL)) && (!q.vId || !q.iId)) add('E20');
  const eq = expectedQuarterF26(w, nb);
  if (q.vId && q.iId && (!eq.sameRun || !eq.channelsOk)) add('E11');
  if (parseNum(q.UC) < 0 || parseNum(q.UL) < 0) add('E38');
  if (misScaled(parseNum(q.UC), eq.UC) || misScaled(parseNum(q.UL), eq.UL)) add('E09');
  // Cálculos.
  const C = nb.calc;
  const ex = expectedCalcF26(w, nb);
  for (const k of CALC_FIELDS_F26) if (isNum(C[k].value) && !C[k].unit) add('E08');
  const si = (k: (typeof CALC_FIELDS_F26)[number]) => cellSiF26(k, C[k]);
  const f0 = si('f0pred');
  const { L, C: cap } = componentsF26(w, nb);
  if (near(f0, ex.f0pred / 1000, 0.02) || near(f0, ex.f0pred * 1000, 0.02)) add('E25');
  else if (near(f0, 1 / (2 * Math.PI * L * cap), 0.02) || near(f0, 1 / (L * cap), 0.02)) add('E31');
  else if (misScaled(f0, ex.f0pred)) add('E09');
  for (const k of ['fMeas', 'U0', 'ULq', 'Reff'] as const) if (misScaled(si(k), ex[k])) add('E09');
  if (si('U0') < 0 || si('ULq') < 0) add('E38');
  if (nb.mcq1 === '0') add('E36');
  if (nb.mcq3 === 'constant') add('E33');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF26(nb: F26Notebook): number {
  const c = nb.comp;
  const q = nb.quarter;
  const cells = [
    ...(c.cId || c.lId || c.rId || c.v0Id ? [!!c.cId, !!c.lId, !!c.rId, !!c.v0Id] : []),
    ...nb.trials.filter((r) => r.periodId || r.vpkId || r.ipkId || isNum(r.f) || isNum(r.I)).map((r) => !!r.periodId && !!r.vpkId && !!r.ipkId),
    ...(nb.decay.pkIds.some(Boolean) ? [nb.decay.pkIds.every(Boolean)] : []),
    ...(q.vId || q.iId || isNum(q.UC) || isNum(q.UL) ? [!!q.vId && !!q.iId] : []),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF26(w: F26World, nb: F26Notebook): Evaluation {
  const flags = f26StageEvidence(w, nb);
  const issues = notebookIssuesF26(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto. */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'damage') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);

  const ev = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f26.${key}`, gate && e.length === 0, max, `f26fb.${e[0] ?? key}`);
  };
  const safety = accident
    ? [item('f26.accident', false, 15, 'f26fb.damage')]
    : [
      item('f26.ppe', flags.ppeReady && ppeErrs === 0, 4, 'f26fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      ev(['E18', 'E24'], 'energized', 3),
      ev(['E21', 'E22'], 'ratings', 3, flags.built),
      ev(['E29'], 'flyback', 2, flags.oscillated),
      item('f26.closed', flags.stationClosed && err('E19').length === 0, 3, `f26fb.${err('E19')[0] ?? 'closed'}`),
    ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f26.${key}`, gate && e.length === 0, max, `f26fb.${e[0] ?? key}`);
  };
  const instruments = [
    item('f26.inspected', flags.instrumentsInspected, 2, 'f26fb.inspected'),
    item('f26.setup', flags.setupReady, 2, 'f26fb.setup'),
    inst(['dmm01'], ['E03', 'E06', 'E27'], 'meter', 4, flags.verified),
    inst(['scope01'], ['E02', 'E05', 'E37'], 'scope', 4, flags.oscillated),
    inst(['scope01'], ['E07', 'E26'], 'scopeConfig', 4, flags.oscillated),
    inst(['scope01'], ['E04', 'E32'], 'clamp', 4, flags.oscillated),
  ];

  const execution = [
    ev(['E13', 'E14', 'E15', 'E16', 'E17', 'E35', 'E39'], 'handling', 4, flags.built),
    ev(['E30', 'E34'], 'circuit', 4, flags.built),
    ev(['E23'], 'switching', 4, flags.oscillated),
    ev(['E28', 'E40'], 'loop', 4, flags.oscillated),
    item('f26.balance', balanceDoneF26(w), 4, 'f26fb.balance'),
  ];

  const importedF = importedFractionF26(nb);
  const C = nb.calc;
  const tr = trialsF26(w);
  const data = [
    item('f26.traceable', importedF >= 0.9 && !has('E20') ? true : importedF >= 0.5 ? null : false, 4, 'f26fb.E20', { pct: Math.round(importedF * 100) }, importedF),
    item('f26.repeats', tr.runs.length >= 3 && tr.configs.length >= 2 && !has('E10'), 3, 'f26fb.E10'),
    item('f26.sameRun', !has('E11') && !has('E12'), 3, `f26fb.${has('E11') ? 'E11' : 'E12'}`),
    item('f26.uncertainty', CALC_WITH_U_F26.every((k) => isNum(C[k].uncertainty)), 3, 'f26fb.uncertainty'),
    item('f26.units', !['E08', 'E09', 'E25'].some(has), 2, `f26fb.${['E25', 'E09', 'E08'].find(has) ?? 'E08'}`),
  ];

  const ex = expectedCalcF26(w, nb);
  const filledTr = nb.trials.filter((r) => r.periodId);
  const trOk = filledTr.every((r) => {
    const e = expectedTrialF26(w, r);
    return close(r.f, e.f, 0.005) && close(r.I, e.I, 0.01);
  });
  const eq = expectedQuarterF26(w, nb);
  const si = (k: (typeof CALC_FIELDS_F26)[number]) => cellSiF26(k, C[k]);
  const modelling = [
    item('f26.trialsCalc', filledTr.length >= 3 && trOk, 4, 'f26fb.trialsCalc'),
    item('f26.quarterCalc', close(nb.quarter.UC, eq.UC, 0.02, 1e-4) && close(nb.quarter.UL, eq.UL, 0.02, 1e-4) && !has('E38'), 3, `f26fb.${has('E38') ? 'E38' : 'quarterCalc'}`),
    item('f26.f0Calc', near(si('f0pred'), ex.f0pred, 0.01) && near(si('fMeas'), ex.fMeas, 0.01) && close(C.diff.value, ex.diff, 0.05, 0.2) && !['E25', 'E31'].some(has), 5,
      `f26fb.${['E25', 'E31'].find(has) ?? 'f0Calc'}`),
    item('f26.energyCalc', near(si('U0'), ex.U0, 0.02) && near(si('ULq'), ex.ULq, 0.02), 4, 'f26fb.energyCalc'),
    item('f26.reffCalc', near(si('Reff'), ex.Reff, 0.1, 0.05) && !has('E33'), 4, `f26fb.${has('E33') ? 'E33' : 'reffCalc'}`),
  ];

  const k = answeredCountF26(nb);
  const analysis = [
    item('f26.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f26fb.hypothesis', undefined, 0.6),
    item('f26.mcq', nb.mcq1 === '90' && nb.mcq2 === 'half' && nb.mcq3 === 'decreases', 1, `f26fb.${['E36', 'E33'].find(has) ?? 'mcq'}`),
    item('f26.questions', k >= 3 ? null : false, 3, 'f26fb.questions', { n: k }, (k / 5) * 0.6),
    item('f26.contrastText', answered(nb.contrastText) ? null : false, 2, 'f26fb.contrastText', undefined, 0.6),
    item('f26.closure', answered(nb.closure) ? null : false, 2, 'f26fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F26_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F26_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F26_WEIGHTS.execution, execution),
    finalizeComponent('data', F26_WEIGHTS.data, data),
    finalizeComponent('modelling', F26_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F26_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f26.hypothesis', k >= 3 ? 'f26.questions' : '', answered(nb.contrastText) ? 'f26.contrastText' : '', answered(nb.closure) ? 'f26.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF26 = (w: F26World) => {
  const t = trialsF26(w);
  return { runs: t.runs.length, configs: t.configs.length };
};
