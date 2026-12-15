/**
 * Evaluación por evidencia de F16 (§13): seguridad y montaje 15, operación directa de instrumentos 20, ejecución
 * física y control experimental 20, datos e incertidumbre 15, modelización y cálculos 20, análisis y libreta 10.
 * `evaluateF16` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Un accidente consumado (tomar el metal caliente con la mano) anula solo el componente de seguridad.
 */
import type { F16World, ReadingF16 } from '../../simulation/f16-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f16StageEvidence } from './evidence';
import { condBarsF16, expectedCalcF16, expectedCalibF16, expectedCondF16, expectedMixF16, mixMetalsF16, setupF16, validDelays, validProbe } from './expected-results';
import { answered, answeredCountF16, CALC_WITH_U_F16, isNum, parseNum, type F16Notebook } from './notebook';

const n = (w: F16World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F16World, id: string | null): ReadingF16 | null => (id ? (w.readings[id] ?? null) : null);

export const F16_WEIGHTS = { safety: 0.15, instruments: 0.2, execution: 0.2, data: 0.15, modelling: 0.2, analysis: 0.1 } as const;

/** Escalas de una conversión mal hecha (g ↔ kg, cm ↔ m, cm² ↔ m²…). */
const WRONG_SCALES = [1000, 0.001, 100, 0.01, 10, 0.1, 1e4, 1e-4];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);
const wrongSign = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && Math.abs(v) > 1e-9 && near(-x, v, 0.05);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF16(w: F16World, nb: F16Notebook): string[] {
  const p = w.params;
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const imported = (id: string | null, kind: ReadingF16['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E31');
    if (!r) return null;
    if (r.kind !== kind) {
      add('E33');
      return null;
    }
    return r;
  };
  // Montaje: c en J/(kg·K) y sección en m².
  const s = setupF16(w, nb);
  if (misScaled(s.cWater, p.cWater) || misScaled(s.cCup, p.cup.c) || misScaled(s.area, Math.PI * p.bar.r ** 2)) add('E34');
  // Calibración.
  const c = nb.calib;
  const cup = imported(c.cupId, 'mass', [c.Ccal]);
  imported(c.iceId, 'temperature', []);
  imported(c.refId, 'temperature', []);
  imported(c.probeRefId, 'temperature', []);
  if (cup && cup.target !== 'cup') add('E33');
  const cal = expectedCalibF16(w, nb);
  const Cc = parseNum(c.Ccal);
  if (Number.isFinite(Cc) && Math.abs(Cc) < 1e-9 && cal.C > 1) add('E11');
  else if (misScaled(Cc, cal.C)) add('E34');
  // Mezclas.
  for (const row of nb.mixRows) {
    imported(row.mmId, 'mass', [row.c]);
    imported(row.mwId, 'mass', [row.c]);
    const a = imported(row.tw0Id, 'temperature', [row.dTw]);
    imported(row.tm0Id, 'temperature', [row.dTm]);
    const b = imported(row.teqId, 'temperature', [row.dTw, row.dTm]);
    const e = expectedMixF16(w, nb, row);
    if (a && b && (!e.sameTrial || !e.metalOk)) add('E33');
    const dTw = parseNum(row.dTw);
    const dTm = parseNum(row.dTm);
    if ([dTw, dTm].some((x, i) => Number.isFinite(x) && [273.15, -273.15].some((k) => near(x, (i ? e.dTm : e.dTw) + k, 0, 0.6)))) add('E09');
    else if (wrongSign(dTw, e.dTw) || wrongSign(dTm, e.dTm)) add('E36');
    const cc = parseNum(row.c);
    if (Number.isFinite(cc) && cc < 0) add('E36');
    else if (near(cc, e.cNoCal, 0.005) && !near(cc, e.c, 0.005) && e.Ccal > 1) add('E11');
    else if (near(cc, e.cRounded, 0.003) && !near(cc, e.c, 0.005)) add('E35');
    else if (misScaled(cc, e.c)) add('E34');
    const tp = parseNum(row.teqPred);
    if (near(tp, e.teqPredOther, 0, 0.05) && !near(tp, e.teqPred, 0, 0.05)) add('E10');
  }
  // Conducción.
  for (const row of nb.condRows) {
    const x1 = imported(row.x1Id, 'ruler', [row.dx]);
    const x2 = imported(row.x2Id, 'ruler', [row.dx]);
    const t1 = imported(row.t1Id, 'temperature', [row.grad]);
    const t2 = imported(row.t2Id, 'temperature', [row.grad]);
    imported(row.dId, 'delay', []);
    const e = expectedCondF16(w, nb, row);
    if (t1 && t2 && !e.sameRun) add('E33');
    if (x1 && x2 && t1 && t2 && !e.samePlace) add('E15');
    const dx = parseNum(row.dx);
    if (misScaled(dx, e.dx)) add('E34');
    else if (Number.isFinite(dx) && Number.isFinite(e.dx) && !near(Math.abs(dx), Math.abs(e.dx), 0.01)) add('E15');
    const g = parseNum(row.grad);
    const q = parseNum(row.q);
    if (wrongSign(g, e.grad) || wrongSign(q, e.q)) add('E36');
    else if (misScaled(g, e.grad) || misScaled(q, e.q)) add('E34');
  }
  // Cálculos.
  const C = nb.calc;
  const ec = expectedCalcF16(w, nb);
  const cA = parseNum(C.cAl.value);
  const cC = parseNum(C.cCu.value);
  if ((near(cA, ec.cAlNoCal, 0.005) && !near(cA, ec.cAl, 0.005)) || (near(cC, ec.cCuNoCal, 0.005) && !near(cC, ec.cCu, 0.005))) add('E11');
  else if (misScaled(cA, ec.cAl) || misScaled(cC, ec.cCu) || misScaled(parseNum(C.Ccal.value), ec.Ccal)) add('E34');
  if ([parseNum(C.qAl.value), parseNum(C.qCu.value)].some((x) => Number.isFinite(x) && x < 0)) add('E36');
  if (nb.mcq1 === 'coldToHot' || nb.mcq1 === 'temperatureFlows') add('E18');
  if (nb.mcq2 === 'perfect') add('E12');
  if (nb.mcq3 === 'destroyed') add('E19');
  // Repeticiones: dos metales y dos barras válidas.
  if (((isNum(C.cAl.value) || isNum(C.cCu.value)) && mixMetalsF16(w).length < 2) || ((isNum(C.qAl.value) || isNum(C.delayRatio.value)) && condBarsF16(w).length < 2)) add('E37');
  const lowU = (cell: 'Ccal' | 'cAl' | 'cCu', uB: number) => {
    const u = parseNum(C[cell].uncertainty);
    return Number.isFinite(u) && Number.isFinite(uB) && u < uB * 0.95;
  };
  if (lowU('Ccal', ec.uCcal) || lowU('cAl', ec.uAl) || lowU('cCu', ec.uCu)) add('E38');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF16(nb: F16Notebook): number {
  const c = nb.calib;
  const cells = [
    ...(c.cupId || c.iceId || c.refId || isNum(c.Ccal) ? [!!c.cupId, !!c.iceId && !!c.refId] : []),
    ...nb.mixRows.filter((r) => r.mmId || r.teqId || isNum(r.c)).map((r) => !!r.mmId && !!r.mwId && !!r.tw0Id && !!r.tm0Id && !!r.teqId),
    ...nb.condRows.filter((r) => r.t1Id || r.x1Id || isNum(r.grad)).map((r) => !!r.x1Id && !!r.x2Id && !!r.t1Id && !!r.t2Id),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF16(w: F16World, nb: F16Notebook): Evaluation {
  const flags = f16StageEvidence(w, nb);
  const issues = notebookIssuesF16(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto (F16-E30 vale para varios). */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'burn') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const PROBES = ['probe1', 'probe2'];

  const safety = accident
    ? [item('f16.accident', false, 15, 'f16fb.burn')]
    : [
      item('f16.ppe', flags.ppeReady && ppeErrs === 0, 4, 'f16fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      item('f16.mount', flags.setupReady && !err('E28').length, 3, `f16fb.${err('E28').length ? 'E28' : 'mount'}`),
      item('f16.dismantle', !err('E40').length, 3, 'f16fb.E40'),
      item('f16.source', !err('E16', 'E20').length, 2, `f16fb.${err('E16', 'E20')[0] ?? 'source'}`),
      item('f16.closed', flags.stationClosed, 3, 'f16fb.closed'),
    ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f16.${key}`, gate && e.length === 0, max, `f16fb.${e[0] ?? key}`);
  };
  const instruments = [
    item('f16.inspected', flags.instrumentsInspected, 2, 'f16fb.inspected'),
    inst(PROBES, ['E27', 'E21'], 'probeCal', 4, flags.calibrated),
    inst(PROBES, ['E22', 'E23'], 'range', 3, flags.mix),
    item('f16.logger', flags.conduction && !err('E24', 'E32').length && !errAt(['logger01'], ['E21', 'E23']).length, 4,
      `f16fb.${err('E24', 'E32')[0] ?? errAt(['logger01'], ['E21', 'E23'])[0] ?? 'logger'}`),
    inst([...PROBES, 'balance01', 'thermo01'], ['E30'], 'stable', 3, flags.calibrated),
    item('f16.zero', flags.calibrated && !err('E01').length && !errAt(['balance01'], ['E21']).length, 2, `f16fb.${err('E01')[0] ?? 'zero'}`),
    inst(['thermo01', 'cyl01', 'ruler01'], ['E29'], 'parallax', 2, flags.calibrated),
  ];

  const exe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f16.${key}`, gate && e.length === 0, max, `f16fb.${e[0] ?? key}`);
  };
  const execution = [
    exe(['E13'], 'water', 3, flags.calibrated),
    exe(['E03', 'E05', 'E06', 'E39'], 'transfer', 4, flags.mix),
    exe(['E02', 'E07', 'E08', 'E17'], 'mixing', 4, flags.equilibrium),
    exe(['E14', 'E28'], 'bars', 4, flags.conduction),
    exe(['E25', 'E26'], 'tc', 2, flags.conduction),
    exe(['E40'], 'safeState', 3, flags.stationClosed),
  ];

  const importedF = importedFractionF16(nb);
  const C = nb.calc;
  const data = [
    item('f16.traceable', importedF >= 0.9 && !has('E31') ? true : importedF >= 0.5 ? null : false, 4, 'f16fb.E31', { pct: Math.round(importedF * 100) }, importedF),
    item('f16.repeats', mixMetalsF16(w).length >= 2 && condBarsF16(w).length >= 2 && !has('E37'), 3, 'f16fb.E37'),
    item('f16.sameSetup', !has('E33'), 2, 'f16fb.E33'),
    item('f16.uncertainty', CALC_WITH_U_F16.every((k) => isNum(C[k].uncertainty)) && !has('E38'), 4, `f16fb.${has('E38') ? 'E38' : 'uncertainty'}`),
    item('f16.units', !['E34', 'E35', 'E09'].some(has), 2, `f16fb.${['E09', 'E35', 'E34'].find(has) ?? 'E34'}`),
  ];

  const ec = expectedCalcF16(w, nb);
  const cal = expectedCalibF16(w, nb);
  const mixRows = nb.mixRows.filter((r) => r.teqId);
  const condRows = nb.condRows.filter((r) => r.t1Id && r.t2Id);
  const mixOk = mixRows.every((r) => {
    const e = expectedMixF16(w, nb, r);
    return close(r.dTw, e.dTw, 0.01, 0.02) && close(r.dTm, e.dTm, 0.01, 0.02) && close(r.c, e.c, 0.01) && close(r.teqPred, e.teqPred, 0, 0.1);
  });
  const condOk = condRows.every((r) => {
    const e = expectedCondF16(w, nb, r);
    return close(r.dx, e.dx, 0.01) && close(r.grad, e.grad, 0.01) && close(r.q, e.q, 0.01);
  });
  const modelling = [
    item('f16.calib', close(nb.calib.Ccal, cal.C, 0.01) && !has('E11'), 3, `f16fb.${has('E11') ? 'E11' : 'calib'}`),
    item('f16.mixCalc', mixRows.length >= 2 && mixOk && !['E09', 'E10', 'E36', 'E35'].some(has), 4, `f16fb.${['E09', 'E10', 'E36', 'E35'].find(has) ?? 'mixCalc'}`),
    item('f16.condCalc', condRows.length >= 2 && condOk && !['E15', 'E36'].some(has), 4, `f16fb.${['E15', 'E36'].find(has) ?? 'condCalc'}`),
    item('f16.calc', close(C.Ccal.value, ec.Ccal, 0.01) && close(C.cAl.value, ec.cAl, 0.01) && close(C.cCu.value, ec.cCu, 0.01) && close(C.qAl.value, ec.qAl, 0.01)
      && close(C.qCu.value, ec.qCu, 0.01) && close(C.delayRatio.value, ec.delayRatio, 0.03), 4, 'f16fb.calc'),
    item('f16.balance', close(C.qLoss.value, ec.qLoss, 0.05, 3), 3, 'f16fb.balance'),
  ];

  const k = answeredCountF16(nb);
  const analysis = [
    item('f16.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f16fb.hypothesis', undefined, 0.6),
    item('f16.mcq', nb.mcq1 === 'hotToCold' && nb.mcq2 === 'losses' && nb.mcq3 === 'environment', 1, `f16fb.${['E18', 'E12', 'E19'].find(has) ?? 'mcq'}`),
    item('f16.questions', k >= 3 ? null : false, 3, 'f16fb.questions', { n: k }, (k / 4) * 0.6),
    item('f16.contrastText', answered(nb.contrastText) ? null : false, 2, 'f16fb.contrastText', undefined, 0.6),
    item('f16.closure', answered(nb.closure) ? null : false, 2, 'f16fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F16_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F16_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F16_WEIGHTS.execution, execution),
    finalizeComponent('data', F16_WEIGHTS.data, data),
    finalizeComponent('modelling', F16_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F16_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f16.hypothesis', k >= 3 ? 'f16.questions' : '', answered(nb.contrastText) ? 'f16.contrastText' : '', answered(nb.closure) ? 'f16.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF16 = (w: F16World) => ({ metals: mixMetalsF16(w).length, bars: condBarsF16(w).length, probe: validProbe(w).length, delays: validDelays(w).length });
