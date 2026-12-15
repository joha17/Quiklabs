/**
 * Evaluación por evidencia de F14 (§13): seguridad y montaje 15, operación directa de instrumentos 20, ejecución
 * física y control experimental 20, datos e incertidumbre 15, modelización y cálculos 20, análisis y libreta 10.
 * `evaluateF14` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Un accidente consumado (el carro salió despedido de la guía) anula solo el componente de seguridad.
 */
import type { F14World, ReadingF14 } from '../../simulation/f14-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f14StageEvidence } from './evidence';
import {
  expectedCalcF14, expectedDampedF14, expectedForcedRowF14, expectedFreeF14, expectedRegimesF14, f0ExpectedF14, kPairs, setupF14, steadySet, validSettles, validSteadies,
} from './expected-results';
import { answered, answeredCountF14, CALC_WITH_U_F14, isNum, parseNum, type F14Notebook } from './notebook';

const n = (w: F14World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F14World, id: string | null): ReadingF14 | null => (id ? (w.readings[id] ?? null) : null);

export const F14_WEIGHTS = { safety: 0.15, instruments: 0.2, execution: 0.2, data: 0.15, modelling: 0.2, analysis: 0.1 } as const;

/** Escalas de una conversión mal hecha (g ↔ kg, cm ↔ m, Hz ↔ rad/s…). */
const WRONG_SCALES = [1000, 0.001, 100, 0.01, 10, 0.1, 2 * Math.PI, 1 / (2 * Math.PI)];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF14(w: F14World, nb: F14Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const imported = (id: string | null, kind: ReadingF14['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E31');
    if (!r) return null;
    if (r.kind !== kind) {
      add('E33');
      return null;
    }
    return r;
  };
  // Montaje: masa en kg y F₀ en newtons (no el radio de la excéntrica).
  const s = setupF14(w, nb);
  if (Number.isFinite(s.m) && misScaled(s.m, w.params.m)) add('E34');
  const F0w = parseNum(nb.setup.F0.value);
  const F0e = f0ExpectedF14(w, nb);
  if (Number.isFinite(F0w) && Number.isFinite(s.a) && (near(F0w, s.a, 0.002) || near(F0w, s.a / 100, 0.002)) && !near(F0w, F0e, 0.03)) add('E13');
  else if (misScaled(F0w, F0e)) add('E34');
  // Calibración estática: posición y fuerza del mismo agarre.
  for (const row of nb.kRows) {
    const x = imported(row.posId, 'position', []);
    const f = imported(row.forceId, 'force', []);
    if (x && f && (x.hold === null || x.hold === undefined || x.hold !== f.hold)) add('E33');
  }
  // Oscilación libre.
  const fr = nb.free;
  const a = imported(fr.aId, 'peak', [fr.N, fr.T, fr.U]);
  const b = imported(fr.bId, 'peak', [fr.N, fr.T]);
  const v = imported(fr.vId, 'speed', []);
  if (isNum(fr.K) && !v) add('E19');
  if (a && b) {
    const e = expectedFreeF14(w, nb);
    if (!e.sameRun || a.damper || b.damper) add('E33');
    const T = parseNum(fr.T);
    if (near(T, e.Tr, 1e-6, 1e-9) && Math.abs(e.Tr - e.T) > 2e-4) add('E35');
    else if (misScaled(T, e.T)) add('E34');
    const U = parseNum(fr.U);
    if (near(U, e.Upp, 0.01) && !near(U, e.U, 0.01)) add('E04');
    else if (misScaled(U, e.U)) add('E34');
    if (v && misScaled(parseNum(fr.K), e.K)) add('E34');
  }
  // Oscilación amortiguada.
  const da = imported(nb.damped.aId, 'peak', []);
  const db = imported(nb.damped.bId, 'peak', []);
  const dm = expectedDampedF14(w, nb);
  if (da && db && (!dm.sameRun || !da.damper || !db.damper)) add('E33');
  // Regímenes: la envolvente exponencial aplicada a un registro sin cruces.
  const reg = expectedRegimesF14(w, nb);
  nb.regRows.forEach((row, i) => {
    imported(row.dialId, 'dial', []);
    const st = imported(row.settleId, 'settle', []);
    if (st && row.cls === 'under' && reg[i].cls && reg[i].cls !== 'under') add('E12');
  });
  // Forzado.
  for (const row of nb.forcedRows) {
    const r = imported(row.steadyId, 'steady', [row.omega, row.Xpred]);
    if (!r) continue;
    const e = expectedForcedRowF14(w, nb, row);
    if (misScaled(parseNum(row.omega), e.omega)) add('E34');
    if (misScaled(parseNum(row.Xpred), e.Xpred)) add('E34');
  }
  // Cálculos.
  const C = nb.calc;
  const ec = expectedCalcF14(w, nb);
  const k = parseNum(C.k.value);
  if (Number.isFinite(k) && (k < 0 || (near(k, ec.kInv, 0.03) && !near(k, ec.k, 0.03)) || (near(k, 1 / ec.k, 0.03) && !near(k, ec.k, 0.03)))) add('E36');
  else if (misScaled(k, ec.k)) add('E34');
  if (misScaled(parseNum(C.f0.value), ec.f0)) add('E34');
  const bw = parseNum(C.b.value);
  if (Number.isFinite(bw)) {
    if (bw < 0) add('E36');
    else if (near(bw, ec.zeta, 0.01) && !near(bw, ec.b, 0.01)) add('E18');
    else if (Number.isFinite(ec.dial) && near(bw, ec.dial, 0.005) && !near(bw, ec.b, 0.03)) add('E02');
    else if (misScaled(bw, ec.b)) add('E34');
  }
  const z = parseNum(C.zeta.value);
  if (Number.isFinite(z) && near(z, ec.b, 0.01) && !near(z, ec.zeta, 0.01)) add('E18');
  const heat = parseNum(C.heat.value);
  if (Number.isFinite(heat) && Math.abs(heat) < 1e-6 && ec.heat > 1e-4) add('E17');
  else if (near(heat, dm.heatPP, 0.01) && !near(heat, ec.heat, 0.01)) add('E04');
  else if (misScaled(heat, ec.heat)) add('E34');
  const fp = parseNum(C.fPeak.value);
  if (near(fp, ec.f0, 0.002) && !near(fp, ec.fPeak, 0.002)) add('E09');
  else if (misScaled(fp, ec.fPeak)) add('E34');
  const P = parseNum(C.P.value);
  if (near(P, ec.Pcos, 0.02) && !near(P, ec.P, 0.02)) add('E05');
  if (nb.mcq === 'air') add('E11');
  // Repeticiones: tres agarres, tres regímenes y seis frecuencias válidas.
  const pairs = new Set(kPairs(w).map((p) => p.pos.id));
  const okK = nb.kRows.filter((r) => r.posId && pairs.has(r.posId)).length;
  const okReg = nb.regRows.filter((r) => validSettles(w).some((s) => s.id === r.settleId)).length;
  const okF = nb.forcedRows.filter((r) => validSteadies(w).some((s) => s.id === r.steadyId)).length;
  if ((isNum(C.k.value) && okK < 3) || (nb.regRows.some((r) => r.cls) && okReg < 3) || (isNum(C.fPeak.value) && okF < 6)) add('E37');
  const lowU = (cell: 'k' | 'b' | 'f0', uB: number) => {
    const u = parseNum(C[cell].uncertainty);
    return Number.isFinite(u) && Number.isFinite(uB) && u < uB * 0.95;
  };
  if (lowU('k', ec.uKB) || lowU('b', ec.uBb) || lowU('f0', ec.uF0B)) add('E38');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF14(nb: F14Notebook): number {
  const fr = nb.free;
  const cells = [
    ...nb.kRows.filter((r) => r.posId || r.forceId).map((r) => !!r.posId && !!r.forceId),
    ...(fr.aId || fr.bId || isNum(fr.T) || isNum(fr.U) || isNum(fr.K) ? [!!fr.aId && !!fr.bId, !isNum(fr.K) || !!fr.vId] : []),
    ...(nb.damped.aId || nb.damped.bId ? [!!nb.damped.aId && !!nb.damped.bId] : []),
    ...nb.regRows.filter((r) => r.dialId || r.settleId || r.cls).map((r) => !!r.settleId),
    ...nb.forcedRows.filter((r) => r.steadyId || isNum(r.Xpred) || isNum(r.omega)).map((r) => !!r.steadyId),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF14(w: F14World, nb: F14Notebook): Evaluation {
  const flags = f14StageEvidence(w, nb);
  const issues = notebookIssuesF14(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto (F14-E30 vale para varios). */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'crash') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const CAM = ['camera01', 'logger01'];

  const safety = accident
    ? [item('f14.accident', false, 15, 'f14fb.crash')]
    : [
      item('f14.ppe', flags.ppeReady && ppeErrs === 0, 4, 'f14fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      item('f14.guards', flags.setupReady && !err('E07', 'E08').length, 3, `f14fb.${err('E07', 'E08')[0] ?? 'guards'}`),
      item('f14.dismantle', !err('E40').length, 3, 'f14fb.E40'),
      item('f14.safeClose', !err('E20').length, 2, 'f14fb.E20'),
      item('f14.closed', flags.stationClosed, 3, 'f14fb.closed'),
    ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f14.${key}`, gate && e.length === 0, max, `f14fb.${e[0] ?? key}`);
  };
  const instruments = [
    item('f14.inspected', flags.instrumentsInspected, 2, 'f14fb.inspected'),
    inst(CAM, ['E22', 'E23', 'E25'], 'cameraRange', 4, flags.free),
    inst(CAM, ['E21', 'E26', 'E27'], 'cameraCal', 4, flags.setupReady),
    inst(CAM, ['E24', 'E32'], 'logger', 3, flags.damped),
    inst([...CAM, 'force01'], ['E30', 'E23'], 'stable', 2, flags.free),
    inst(['force01'], ['E21', 'E22'], 'force', 3, flags.free),
    inst(['damper01'], ['E29'], 'dial', 2, flags.regimes),
  ];

  const exe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f14.${key}`, gate && e.length === 0, max, `f14fb.${e[0] ?? key}`);
  };
  const execution = [
    exe(['E01', 'E28'], 'mounted', 3, flags.setupReady && flags.damped),
    exe(['E03', 'E14'], 'release', 4, flags.free),
    exe(['E06'], 'damping', 3, flags.regimes),
    exe(['E10', 'E16', 'E08'], 'driving', 4, flags.forced),
    exe(['E15', 'E39'], 'integrity', 3),
    exe(['E40', 'E20'], 'safeState', 3, flags.stationClosed),
  ];

  const importedF = importedFractionF14(nb);
  const C = nb.calc;
  const data = [
    item('f14.traceable', importedF >= 0.9 && !has('E31') ? true : importedF >= 0.5 ? null : false, 4, 'f14fb.E31', { pct: Math.round(importedF * 100) }, importedF),
    item('f14.repeats', flags.free && flags.regimes && flags.forced && !has('E37'), 3, 'f14fb.E37'),
    item('f14.sameSetup', !has('E33'), 2, 'f14fb.E33'),
    item('f14.uncertainty', CALC_WITH_U_F14.every((k) => isNum(C[k].uncertainty)) && !has('E38'), 4, `f14fb.${has('E38') ? 'E38' : 'uncertainty'}`),
    item('f14.units', !['E13', 'E34', 'E35'].some(has), 2, `f14fb.${['E13', 'E35', 'E34'].find(has) ?? 'E34'}`),
  ];

  const ec = expectedCalcF14(w, nb);
  const fe = expectedFreeF14(w, nb);
  const regs = expectedRegimesF14(w, nb);
  const filledReg = nb.regRows.filter((r) => r.settleId);
  const filledF = nb.forcedRows.filter((r) => r.steadyId);
  const fRowOk = (i: number) => {
    const row = nb.forcedRows[i];
    const e = expectedForcedRowF14(w, nb, row);
    return close(row.omega, e.omega, 0.002) && close(row.Xpred, e.Xpred, 0.02, 2e-4);
  };
  const modelling = [
    item('f14.kCalc', close(C.k.value, ec.k, 0.02) && !has('E36'), 3, `f14fb.${has('E36') ? 'E36' : 'kCalc'}`),
    item('f14.freeTable', close(nb.free.N, fe.N, 0, 1e-9) && close(nb.free.T, fe.T, 0.002, 1e-4) && close(nb.free.U, fe.U, 0.02, 1e-5) && close(nb.free.K, fe.K, 0.02, 1e-5) && !['E04', 'E19', 'E35'].some(has), 4,
      `f14fb.${['E19', 'E04', 'E35'].find(has) ?? 'freeTable'}`),
    item('f14.f0', close(C.f0.value, ec.f0, 0.005), 2, 'f14fb.f0'),
    item('f14.dampCalc', close(C.b.value, ec.b, 0.02) && close(C.zeta.value, ec.zeta, 0.03) && close(C.eRatio.value, ec.eRatio, 0.03, 0.002) && close(C.heat.value, ec.heat, 0.03, 1e-5) && !['E02', 'E18', 'E17'].some(has), 4,
      `f14fb.${['E02', 'E18', 'E17'].find(has) ?? 'dampCalc'}`),
    item('f14.regimes', filledReg.length >= 3 && nb.regRows.every((r, i) => !r.settleId || (regs[i].cls !== null && r.cls === regs[i].cls)) && !has('E12'), 3, `f14fb.${has('E12') ? 'E12' : 'regimes'}`),
    item('f14.forced', filledF.length >= 6 && nb.forcedRows.every((r, i) => !r.steadyId || fRowOk(i)) && close(C.fPeak.value, ec.fPeak, 0.005) && close(C.P.value, ec.P, 0.03, 1e-5) && !['E05', 'E09', 'E13'].some(has), 4,
      `f14fb.${['E09', 'E05', 'E13'].find(has) ?? 'forced'}`),
  ];

  const k = answeredCountF14(nb);
  const analysis = [
    item('f14.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f14fb.hypothesis', undefined, 0.6),
    item('f14.mcq', nb.mcq === 'damper', 1, `f14fb.${has('E11') ? 'E11' : 'mcq'}`),
    item('f14.questions', k >= 3 ? null : false, 3, 'f14fb.questions', { n: k }, (k / 4) * 0.6),
    item('f14.contrastText', answered(nb.contrastText) ? null : false, 2, 'f14fb.contrastText', undefined, 0.6),
    item('f14.closure', answered(nb.closure) ? null : false, 2, 'f14fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F14_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F14_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F14_WEIGHTS.execution, execution),
    finalizeComponent('data', F14_WEIGHTS.data, data),
    finalizeComponent('modelling', F14_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F14_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f14.hypothesis', k >= 3 ? 'f14.questions' : '', answered(nb.contrastText) ? 'f14.contrastText' : '', answered(nb.closure) ? 'f14.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF14 = (w: F14World) => ({
  holds: kPairs(w).length, settle: validSettles(w).length, steady: validSteadies(w).length, sweep: steadySet(w).length,
});
