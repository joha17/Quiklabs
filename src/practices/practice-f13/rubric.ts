/**
 * Evaluación por evidencia de F13 (§13): seguridad y montaje 15, operación directa de instrumentos 20, ejecución
 * física y control experimental 20, datos e incertidumbre 15, modelización y cálculos 20, análisis y libreta 10.
 * `evaluateF13` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Un accidente consumado (la masa cayó del resorte) anula solo el componente de seguridad.
 */
import type { F13World, ReadingF13 } from '../../simulation/f13-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f13StageEvidence } from './evidence';
import {
  crestPairs, dynLoads, expectedCalcF13, expectedDynRowF13, expectedOscF13, expectedPendRowF13, expectedStaticRowF13, pendulumCells, validCrests, validDistances,
  validPeriods,
} from './expected-results';
import { answered, answeredCountF13, isNum, parseNum, SETUP_FIELDS_F13, SETUP_SOURCE_F13, type DynRow, type F13Notebook, type PendRow, type StaticRow } from './notebook';

const n = (w: F13World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F13World, id: string | null): ReadingF13 | null => (id ? (w.readings[id] ?? null) : null);

export const F13_WEIGHTS = { safety: 0.15, instruments: 0.2, execution: 0.2, data: 0.15, modelling: 0.2, analysis: 0.1 } as const;

/** Escalas de una conversión mal hecha (g ↔ kg, cm ↔ m, ms ↔ s…). */
const WRONG_SCALES = [1000, 0.001, 100, 0.01, 10, 0.1];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF13(w: F13World, nb: F13Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  for (const k of SETUP_FIELDS_F13) {
    const e = nb.setup[k];
    if (e.value.trim() && !e.readingId) add('E31');
    const r = rd(w, e.readingId);
    if (r && (r.kind !== SETUP_SOURCE_F13[k].kind || r.target !== SETUP_SOURCE_F13[k].target)) add('E33');
  }
  const imported = (id: string | null, kind: ReadingF13['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E31');
    if (!r) return null;
    if (r.kind !== kind) {
      add('E33');
      return null;
    }
    return r;
  };
  const massIssues = (m: number, e: { m: number; mNominal: number; mNoHanger: number }) => {
    if (!Number.isFinite(m)) return;
    if ((near(m, e.mNominal, 0.002, 1e-6) || near(m, e.mNoHanger, 0.002, 1e-6)) && !near(m, e.m, 0.002)) add('E07');
    else if (misScaled(m, e.m)) add('E34');
  };
  nb.staticRows.forEach((row: StaticRow) => {
    const r = imported(row.eqId, 'distance', [row.m]);
    if (!r) return;
    if (r.target !== 'eq') add('E33');
    massIssues(parseNum(row.m), expectedStaticRowF13(w, nb, row));
  });
  nb.dynRows.forEach((row: DynRow) => {
    const a = imported(row.aId, 'crest', [row.T, row.N]);
    const b = imported(row.bId, 'crest', [row.T, row.N]);
    if (!a || !b) return;
    if (a.run !== b.run) add('E33');
    if (a.vane || b.vane) add('E16');
    const e = expectedDynRowF13(w, nb, row);
    massIssues(parseNum(row.m), e);
    const T = parseNum(row.T);
    const N = parseNum(row.N);
    if ((Number.isFinite(N) && N !== e.N) || (near(T, e.TwrongN, 0.002) && !near(T, e.T, 0.002))) add('E09');
    else if (near(T, e.Tr, 1e-6, 1e-9) && Math.abs(e.Tr - e.T) > 2e-4) add('E35');
    else if (misScaled(T, e.T)) add('E34');
  });
  const o = nb.osc;
  const eqO = imported(o.eqId, 'distance', [o.A]);
  const c1 = imported(o.c1Id, 'crest', [o.A, o.omega, o.phi]);
  const c2 = imported(o.c2Id, 'crest', [o.decay, o.omega]);
  if (eqO && c1 && c2) {
    const eo = expectedOscF13(w, nb);
    if (!eo.sameRun || !eo.sameLoad) add('E33');
    const A = parseNum(o.A);
    if (near(A, eo.Araw, 0.002) && !near(A, eo.A, 0.02)) add('E08');
    else if (misScaled(A, eo.A)) add('E34');
    if (eo.dn < 5) add('E19');
    const dec = parseNum(o.decay);
    if (Number.isFinite(dec) && dec >= 0.995 && eo.decay < 0.97) add('E18');
  }
  nb.pendRows.forEach((row: PendRow) => {
    const top = imported(row.topId, 'length', [row.L]);
    const bot = imported(row.botId, 'length', [row.L]);
    imported(row.angleId, 'angle', [row.Tpred]);
    const per = imported(row.periodId, 'period', [row.Tpred]);
    if (!top || !bot || !per) return;
    const e = expectedPendRowF13(w, row);
    if (!e.sameL || top.target !== 'top' || bot.target !== 'bottom') add('E33');
    const L = parseNum(row.L);
    if (near(L, e.Ltop, 0.0005) && !near(L, e.L, 0.0005)) add('E14');
    else if (misScaled(L, e.L)) add('E34');
    const Tp = parseNum(row.Tpred);
    if (Number.isFinite(Tp)) {
      if (near(Tp, e.TdegSeries, 0.01) && !near(Tp, e.Tpred, 0.01)) add('E10');
      else if (e.deg >= 30 && near(Tp, e.T0, 0.002) && !near(Tp, e.Tpred, 0.005)) add('E12');
      else if (misScaled(Tp, e.Tpred)) add('E34');
    }
  });
  const C = nb.calc;
  const ec = expectedCalcF13(w, nb);
  const kS = parseNum(C.kStatic.value);
  const kD = parseNum(C.kDyn.value);
  const sS = Math.abs(ec.slopeStatic);
  if (Number.isFinite(kS) && (kS < 0 || ((near(kS, sS, 0.03) || near(kS, 1 / sS, 0.03)) && !near(kS, ec.kStatic, 0.03)))) add('E36');
  else if (misScaled(kS, ec.kStatic)) add('E34');
  if (Number.isFinite(kD) && (kD < 0 || ((near(kD, ec.kDynInv, 0.03) || near(kD, ec.slopeDyn, 0.03) || near(kD, 1 / ec.slopeDyn, 0.03)) && !near(kD, ec.kDyn, 0.03)))) add('E36');
  else if (misScaled(kD, ec.kDyn)) add('E34');
  if (misScaled(parseNum(C.g.value), ec.g)) add('E34');
  const f = parseNum(C.f100.value);
  if (near(f, ec.T100, 0.01) && !near(f, ec.f100, 0.01)) add('E15');
  if (nb.mcq === 'shm') add('E16');
  // Repeticiones: tres masas válidas y cuatro filas del péndulo (dos a ángulo pequeño).
  const okDyn = new Set(nb.dynRows.filter((x) => crestPairs(w, { vane: false }).some((p) => p.a.id === x.aId || p.b.id === x.bId)).map((x) => rd(w, x.aId)?.disks ?? -1)).size;
  const okPend = nb.pendRows.filter((x) => validPeriods(w).some((r) => r.id === x.periodId)).length;
  if ((isNum(C.kDyn.value) && okDyn < 3) || (isNum(C.g.value) && (okPend < 4 || ec.nSmall < 2))) add('E37');
  const uK = parseNum(C.kDyn.uncertainty);
  const uG = parseNum(C.g.uncertainty);
  if ((Number.isFinite(uK) && Number.isFinite(ec.uKDynB) && uK < ec.uKDynB * 0.95) || (Number.isFinite(uG) && Number.isFinite(ec.uGB) && uG < ec.uGB * 0.95)) add('E38');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF13(nb: F13Notebook): number {
  const cells = [
    ...SETUP_FIELDS_F13.map((k) => !!nb.setup[k].readingId),
    ...nb.staticRows.filter((r) => r.eqId || isNum(r.m)).map((r) => !!r.eqId),
    ...nb.dynRows.filter((r) => r.aId || r.bId || isNum(r.T)).map((r) => !!r.aId && !!r.bId),
    ...nb.pendRows.filter((r) => r.topId || r.periodId || isNum(r.L)).map((r) => !!r.topId && !!r.botId && !!r.angleId && !!r.periodId),
    ...(nb.osc.eqId || isNum(nb.osc.A) ? [!!nb.osc.eqId && !!nb.osc.c1Id && !!nb.osc.c2Id] : []),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF13(w: F13World, nb: F13Notebook): Evaluation {
  const flags = f13StageEvidence(w, nb);
  const issues = notebookIssuesF13(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto (F13-E30 vale para varios). */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'massFell') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const SENS = ['sensor01', 'logger01'];

  const safety = accident
    ? [item('f13.accident', false, 15, 'f13fb.E01')]
    : [
      item('f13.ppe', flags.ppeReady && ppeErrs === 0, 4, 'f13fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      item('f13.guard', flags.setupReady && !err('E05').length, 3, `f13fb.${err('E05')[0] ?? 'guard'}`),
      item('f13.dismantle', !err('E40').length, 3, 'f13fb.E40'),
      item('f13.safeClose', !err('E20').length, 2, 'f13fb.E20'),
      item('f13.closed', flags.stationClosed, 3, 'f13fb.closed'),
    ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f13.${key}`, gate && e.length === 0, max, `f13fb.${e[0] ?? key}`);
  };
  const instruments = [
    item('f13.inspected', flags.instrumentsInspected, 2, 'f13fb.inspected'),
    inst(SENS, ['E04', 'E22', 'E23', 'E25'], 'sensorRange', 4, flags.equilibrium),
    inst(SENS, ['E21', 'E26', 'E27'], 'sensorCal', 4, flags.setupReady),
    inst(SENS, ['E24', 'E32'], 'logger', 2, flags.smallOscillation),
    inst([...SENS, 'gate01'], ['E30', 'E23'], 'stable', 2, flags.equilibrium),
    inst(['balance01'], ['E21'], 'balance', 2, flags.equilibrium),
    inst(['scale01', 'protractor01'], ['E29'], 'scales', 4, flags.pendulum),
  ];

  const exe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f13.${key}`, gate && e.length === 0, max, `f13fb.${e[0] ?? key}`);
  };
  const execution = [
    exe(['E01', 'E28'], 'mounted', 3, flags.setupReady),
    exe(['E02', 'E17'], 'restEq', 3, flags.equilibrium),
    exe(['E03', 'E06'], 'release', 4, flags.smallOscillation),
    exe(['E11', 'E13'], 'pendulumRelease', 4, flags.pendulum),
    exe(['E39'], 'integrity', 3),
    exe(['E40', 'E20'], 'safeState', 3, flags.stationClosed),
  ];

  const importedF = importedFractionF13(nb);
  const C = nb.calc;
  const data = [
    item('f13.traceable', importedF >= 0.9 && !has('E31') ? true : importedF >= 0.5 ? null : false, 4, 'f13fb.E31', { pct: Math.round(importedF * 100) }, importedF),
    item('f13.repeats', flags.masses && flags.pendulum && !has('E37'), 3, 'f13fb.E37'),
    item('f13.sameSetup', !has('E33') && !has('E09'), 2, `f13fb.${has('E09') ? 'E09' : 'E33'}`),
    item('f13.uncertainty', isNum(C.kDyn.uncertainty) && isNum(C.g.uncertainty) && !has('E38'), 4, `f13fb.${has('E38') ? 'E38' : 'uncertainty'}`),
    item('f13.units', !['E15', 'E34', 'E35', 'E10'].some(has), 2, `f13fb.${['E10', 'E15', 'E35', 'E34'].find(has) ?? 'E34'}`),
  ];

  const ec = expectedCalcF13(w, nb);
  const sRowOk = (row: StaticRow) => !!row.eqId && close(row.m, expectedStaticRowF13(w, nb, row).m, 0.002, 1e-6);
  const dRowOk = (row: DynRow) => {
    if (!row.aId || !row.bId) return false;
    const e = expectedDynRowF13(w, nb, row);
    return close(row.m, e.m, 0.002, 1e-6) && close(row.N, e.N, 0, 1e-9) && close(row.T, e.T, 0.002, 1e-4);
  };
  const pRowOk = (row: PendRow) => {
    if (!row.topId || !row.botId || !row.periodId || !row.angleId) return false;
    const e = expectedPendRowF13(w, row);
    return close(row.L, e.L, 0.0005, 1e-4) && close(row.Tpred, e.Tpred, 0.005, 1e-3);
  };
  const eo = expectedOscF13(w, nb);
  const filledS = nb.staticRows.filter((r) => r.eqId);
  const filledD = nb.dynRows.filter((r) => r.aId || r.bId);
  const filledP = nb.pendRows.filter((r) => r.topId || r.periodId);
  const modelling = [
    item('f13.springTables', filledS.length >= 3 && filledS.every(sRowOk) && filledD.length >= 3 && filledD.every(dRowOk) && !['E07', 'E09', 'E16'].some(has), 5, `f13fb.${['E07', 'E09', 'E16'].find(has) ?? 'springTables'}`),
    item('f13.oscFit', close(nb.osc.A, eo.A, 0.02, 2e-4) && close(nb.osc.omega, eo.omega, 0.005) && close(nb.osc.decay, eo.decay, 0.03, 0.01) && !['E08', 'E18', 'E19'].some(has), 3, `f13fb.${['E08', 'E18', 'E19'].find(has) ?? 'oscFit'}`),
    item('f13.k', close(C.kStatic.value, ec.kStatic, 0.02) && close(C.kDyn.value, ec.kDyn, 0.02) && !has('E36'), 4, `f13fb.${has('E36') ? 'E36' : 'kCalc'}`),
    item('f13.pendTable', filledP.length >= 4 && filledP.every(pRowOk) && !['E10', 'E12', 'E14'].some(has), 4, `f13fb.${['E14', 'E12', 'E10'].find(has) ?? 'pendTable'}`),
    item('f13.g', close(C.g.value, ec.g, 0.01) && close(C.ratio.value, ec.ratio, 0.01) && close(C.f100.value, ec.f100, 0.01) && !has('E15'), 4, `f13fb.${has('E15') ? 'E15' : 'gCalc'}`),
  ];

  const k = answeredCountF13(nb);
  const analysis = [
    item('f13.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f13fb.hypothesis', undefined, 0.6),
    item('f13.mcq', nb.mcq === 'damped', 1, `f13fb.${has('E16') ? 'E16' : 'mcq'}`),
    item('f13.questions', k >= 3 ? null : false, 3, 'f13fb.questions', { n: k }, (k / 4) * 0.6),
    item('f13.contrastText', answered(nb.contrastText) ? null : false, 2, 'f13fb.contrastText', undefined, 0.6),
    item('f13.closure', answered(nb.closure) ? null : false, 2, 'f13fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F13_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F13_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F13_WEIGHTS.execution, execution),
    finalizeComponent('data', F13_WEIGHTS.data, data),
    finalizeComponent('modelling', F13_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F13_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f13.hypothesis', k >= 3 ? 'f13.questions' : '', answered(nb.contrastText) ? 'f13.contrastText' : '', answered(nb.closure) ? 'f13.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF13 = (w: F13World) => ({
  distance: validDistances(w).length, crest: validCrests(w).length, period: validPeriods(w).length, loads: dynLoads(w).size, pendulum: pendulumCells(w).size,
});
