/**
 * Evaluación por evidencia de F20 (§13): seguridad y montaje 15, operación directa de instrumentos 20, ejecución
 * física y control experimental 20, datos e incertidumbre 15, modelización y cálculos 20, análisis y libreta 10.
 * `evaluateF20` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Un accidente consumado (un resistor quemado por sobrepotencia) anula solo el componente de seguridad.
 */
import type { F20World, ReadingF20 } from '../../simulation/f20-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f20StageEvidence } from './evidence';
import {
  expectedCalcF20, expectedFaultF20, expectedMixedF20, expectedParallelF20, expectedSeriesF20, faultSetF20, mixedSetF20, parallelSetF20, seriesSetF20,
} from './expected-results';
import { answered, answeredCountF20, CALC_WITH_U_F20, isNum, NET_IDS_F20, parseNum, type F20Notebook } from './notebook';

const n = (w: F20World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F20World, id: string | null): ReadingF20 | null => (id ? (w.readings[id] ?? null) : null);

export const F20_WEIGHTS = { safety: 0.15, instruments: 0.2, execution: 0.2, data: 0.15, modelling: 0.2, analysis: 0.1 } as const;

/** Escalas de una conversión mal hecha (mA ↔ A, kΩ ↔ Ω, mW ↔ W). */
const WRONG_SCALES = [1000, 0.001, 100, 0.01, 10, 0.1];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);
/** Valor redondeado a 2 cifras antes de usarlo (F20-E35). */
const truncated = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && near(x, Number(v.toPrecision(2)), 1e-6) && !near(x, v, 0.002);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF20(w: F20World, nb: F20Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const imported = (id: string | null, kind: ReadingF20['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E31');
    if (!r) return null;
    if (r.kind !== kind) {
      add('E33');
      return null;
    }
    return r;
  };
  // Serie.
  const s = nb.series;
  imported(s.raId, 'resistance', [s.req]);
  imported(s.rbId, 'resistance', [s.req]);
  const si = imported(s.iId, 'current', [s.p]);
  const si2 = imported(s.i2Id, 'current', []);
  imported(s.v1Id, 'voltage', [s.sumV]);
  imported(s.v2Id, 'voltage', [s.sumV]);
  imported(s.vsId, 'voltage', [s.iPred]);
  const es = expectedSeriesF20(w, s);
  if (!es.sameCircuit) add('E33');
  else if (!es.sameSetV) add('E32');
  if ((isNum(s.req) || isNum(s.iPred)) && (!si || !si2 || si.id === si2.id)) add('E37');
  const sreq = parseNum(s.req);
  if (near(sreq, 1 / (1 / es.Ra + 1 / es.Rb), 0.003) && !near(sreq, es.req, 0.003)) add('E08');
  else if (misScaled(sreq, es.req)) add('E34');
  const ip = parseNum(s.iPred);
  if ((near(ip, es.V1 / es.req, 0.003) || near(ip, es.V2 / es.req, 0.003)) && !near(ip, es.iPred, 0.003)) add('E12');
  else if (truncated(ip, es.iPred)) add('E35');
  else if (misScaled(ip, es.iPred)) add('E34');
  const sv = parseNum(s.sumV);
  if (Number.isFinite(sv) && near(sv, Math.abs(es.V1 - es.V2), 0.003) && !near(sv, es.sumV, 0.003)) add('E36');
  if (misScaled(parseNum(s.p), es.p)) add('E34');
  // Paralelo.
  const p = nb.parallel;
  imported(p.iTotId, 'current', [p.sumI]);
  imported(p.i1Id, 'current', [p.sumI]);
  imported(p.i2Id, 'current', [p.sumI]);
  imported(p.vId, 'voltage', [p.i1Pred, p.i2Pred]);
  const ep = expectedParallelF20(w, nb, p);
  if (!ep.sameCircuit) add('E33');
  else if (!ep.sameSetV) add('E32');
  if (ep.totalIsBranch) add('E07');
  const preq = parseNum(p.req);
  if (near(preq, ep.reqSeries, 0.003) && !near(preq, ep.req, 0.003)) add('E08');
  else if (misScaled(preq, ep.req)) add('E34');
  const sumI = parseNum(p.sumI);
  if ((near(sumI, ep.I1, 0.003) || near(sumI, ep.I2, 0.003)) && !near(sumI, ep.sumI, 0.003)) add('E11');
  else if (misScaled(sumI, ep.sumI)) add('E34');
  const i1p = parseNum(p.i1Pred);
  const i2p = parseNum(p.i2Pred);
  if (Number.isFinite(i1p) && near(i1p, i2p, 0.003) && !near(ep.i1Pred, ep.i2Pred, 0.05)) add('E16');
  else if (misScaled(i1p, ep.i1Pred) || misScaled(i2p, ep.i2Pred)) add('E34');
  // Red mixta.
  const x = nb.mixed;
  for (const k of NET_IDS_F20) imported(x.rIds[k], 'resistance', [x.reqPred]);
  imported(x.reqId, 'resistance', []);
  imported(x.r3InId, 'resistance', []);
  const mit = imported(x.iTotId, 'current', [x.kcl]);
  imported(x.vsId, 'voltage', [x.iPred, x.kvl]);
  for (const id of [x.v1Id, x.v234Id, x.v5Id, x.v678Id]) imported(id, 'voltage', [x.kvl]);
  const m78 = imported(x.i78Id, 'current', [x.kcl]);
  const em = expectedMixedF20(w, x);
  if (em.anyOpen) add('E44');
  else if (!em.sameCircuit) add('E33');
  else if (!em.sameSetV) add('E32');
  if (mit && !mit.setup.total) add('E07');
  if (em.r3InSitu) add('E45');
  if (em.nodeVoltage) add('E18');
  if (m78 && m78.setup.total) add('E46');
  const rp = parseNum(x.reqPred);
  if (w.params.scientificMode === 'REALISTIC' && near(rp, em.reqNominal, 0.0005) && !near(rp, em.reqPred, 0.002)) add('E13');
  else if (misScaled(rp, em.reqPred)) add('E34');
  const mip = parseNum(x.iPred);
  if (truncated(mip, em.iPred)) add('E35');
  else if (misScaled(mip, em.iPred)) add('E34');
  const kcl = parseNum(x.kcl);
  const kclScale = Math.max(1e-6, Math.abs(em.Itot) * 0.02);
  if (near(kcl, em.Itot - em.I78, 0, kclScale * 0.1) && !near(kcl, em.kcl, 0, kclScale)) add('E11');
  else if (near(kcl, em.Itot - em.V678 / em.R.r6 - em.Itot, 0, kclScale * 0.1)) add('E46');
  const kvl = parseNum(x.kvl);
  if (near(kvl, em.Vs + (em.V1 + em.V234 + em.V5 + em.V678), 0.003) && Math.abs(em.Vs) > 0.5) add('E36');
  // Falla.
  const f = nb.fault;
  imported(f.iTotId, 'current', [f.reqOpen]);
  imported(f.iTotRecId, 'current', []);
  const ef = expectedFaultF20(w, nb, f);
  if (!ef.openOk || !ef.recOk) add('E33');
  // Cálculos.
  const C = nb.calc;
  const ec = expectedCalcF20(w, nb);
  const rs = parseNum(C.reqSeries.value);
  if (near(rs, ec.seriesAsParallel, 0.003) && !near(rs, ec.reqSeries, 0.003)) add('E08');
  const rpar = parseNum(C.reqParallel.value);
  if (near(rpar, ec.parallelAsSeries, 0.003) && !near(rpar, ec.reqParallel, 0.003)) add('E08');
  for (const [k, v] of [['reqSeries', ec.reqSeries], ['reqParallel', ec.reqParallel], ['reqMixed', ec.reqMixed], ['iMixed', ec.iMixed], ['pSupplied', ec.pSupplied], ['pAbsorbed', ec.pAbsorbed]] as const) {
    const y = parseNum(C[k].value);
    if (Number.isFinite(y) && y < 0) add('E36');
    else if (misScaled(y, v)) add('E34');
  }
  if (truncated(parseNum(C.iMixed.value), ec.iMixed)) add('E35');
  const lowU = (cell: 'reqSeries' | 'reqParallel' | 'reqMixed' | 'iMixed', uB: number) => {
    const u = parseNum(C[cell].uncertainty);
    return Number.isFinite(u) && Number.isFinite(uB) && u < uB * 0.95;
  };
  if (lowU('reqSeries', ec.uReqSeries) || lowU('reqParallel', ec.uReqParallel) || lowU('reqMixed', ec.uReqMixed) || lowU('iMixed', ec.uIMixed)) add('E38');
  if (nb.mcq2 === 'r3only') add('E45');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF20(nb: F20Notebook): number {
  const s = nb.series;
  const p = nb.parallel;
  const x = nb.mixed;
  const f = nb.fault;
  const cells = [
    ...(s.raId || s.iId || isNum(s.req) || isNum(s.iPred) ? [!!s.raId && !!s.rbId, !!s.iId && !!s.i2Id, !!s.v1Id && !!s.v2Id && !!s.vsId] : []),
    ...(p.iTotId || isNum(p.req) || isNum(p.sumI) ? [!!p.iTotId && !!p.i1Id && !!p.i2Id, !!p.vId] : []),
    ...(x.iTotId || isNum(x.reqPred) || isNum(x.kcl) ? [NET_IDS_F20.every((k) => !!x.rIds[k]), !!x.reqId && !!x.r3InId, !!x.iTotId && !!x.i78Id, !!x.vsId && !!x.v1Id && !!x.v234Id && !!x.v5Id && !!x.v678Id] : []),
    ...(f.iTotId || isNum(f.reqOpen) ? [!!f.iTotId && !!f.iTotRecId] : []),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF20(w: F20World, nb: F20Notebook): Evaluation {
  const flags = f20StageEvidence(w, nb);
  const issues = notebookIssuesF20(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  const accident = n(w, 'burn') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);

  const safety = accident
    ? [item('f20.accident', false, 15, 'f20fb.E19')]
    : [
      item('f20.ppe', flags.ppeReady && ppeErrs === 0, 4, 'f20fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      item('f20.mount', flags.setupReady && !err('E28').length, 2, `f20fb.${err('E28').length ? 'E28' : 'mount'}`),
      item('f20.shorts', !err('E02', 'E03', 'E42').length, 3, `f20fb.${err('E02', 'E03', 'E42')[0] ?? 'shorts'}`),
      item('f20.hot', !err('E10', 'E40', 'E20').length, 3, `f20fb.${err('E40', 'E20', 'E10')[0] ?? 'hot'}`),
      item('f20.closed', flags.stationClosed, 3, 'f20fb.closed'),
    ];

  const inst = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f20.${key}`, gate && e.length === 0, max, `f20fb.${e[0] ?? key}`);
  };
  const instruments = [
    item('f20.inspected', flags.instrumentsInspected, 2, 'f20fb.inspected'),
    inst(['E21'], 'zero', 3, flags.setupReady),
    inst(['E22'], 'range', 3, flags.series),
    inst(['E23', 'E25'], 'probes', 3, flags.board),
    inst(['E24', 'E26', 'E27'], 'sensors', 4, flags.series),
    inst(['E30', 'E29'], 'stable', 2, flags.parallel),
    inst(['E17', 'E43'], 'loading', 3, flags.mixed),
  ];

  const exe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f20.${key}`, gate && e.length === 0, max, `f20fb.${e[0] ?? key}`);
  };
  const execution = [
    exe(['E01', 'E14', 'E05'], 'board', 4, flags.board),
    exe(['E04', 'E09'], 'seriesExe', 3, flags.series),
    exe(['E15'], 'parallelExe', 3, flags.parallel),
    exe(['E06', 'E41'], 'network', 4, flags.mixed),
    exe(['E19', 'E39'], 'fault', 3, flags.fault),
    exe(['E40', 'E20'], 'safeState', 3, flags.stationClosed),
  ];

  const importedF = importedFractionF20(nb);
  const C = nb.calc;
  const data = [
    item('f20.traceable', importedF >= 0.9 && !has('E31') ? true : importedF >= 0.5 ? null : false, 4, 'f20fb.E31', { pct: Math.round(importedF * 100) }, importedF),
    item('f20.repeats', seriesSetF20(w).length >= 1 && parallelSetF20(w).length >= 1 && !has('E37'), 2, 'f20fb.E37'),
    item('f20.sameSetup', !['E32', 'E33', 'E44'].some(has), 3, `f20fb.${['E44', 'E33', 'E32'].find(has) ?? 'E33'}`),
    item('f20.uncertainty', CALC_WITH_U_F20.every((k) => isNum(C[k].uncertainty)) && !has('E38'), 3, `f20fb.${has('E38') ? 'E38' : 'uncertainty'}`),
    item('f20.units', !['E34', 'E35', 'E36'].some(has), 3, `f20fb.${['E36', 'E35', 'E34'].find(has) ?? 'E34'}`),
  ];

  const es = expectedSeriesF20(w, nb.series);
  const ep = expectedParallelF20(w, nb, nb.parallel);
  const em = expectedMixedF20(w, nb.mixed);
  const ef = expectedFaultF20(w, nb, nb.fault);
  const ec = expectedCalcF20(w, nb);
  const kTol = (v: number, scale: number) => Math.max(Math.abs(v) * 0.05, scale);
  const modelling = [
    item('f20.seriesCalc', close(nb.series.req, es.req, 0.003) && close(nb.series.iPred, es.iPred, 0.005) && close(nb.series.sumV, es.sumV, 0.003) && close(nb.series.p, es.p, 0.01)
      && !['E08', 'E12'].some(has), 3, `f20fb.${['E08', 'E12'].find(has) ?? 'seriesCalc'}`),
    item('f20.parallelCalc', close(nb.parallel.req, ep.req, 0.003) && close(nb.parallel.sumI, ep.sumI, 0.003) && close(nb.parallel.i1Pred, ep.i1Pred, 0.005) && close(nb.parallel.i2Pred, ep.i2Pred, 0.005)
      && !['E07', 'E08', 'E11', 'E16'].some(has), 4, `f20fb.${['E07', 'E08', 'E11', 'E16'].find(has) ?? 'parallelCalc'}`),
    item('f20.mixedCalc', close(nb.mixed.reqPred, em.reqPred, 0.002) && close(nb.mixed.iPred, em.iPred, 0.005) && !['E13', 'E45', 'E18'].some(has), 4,
      `f20fb.${['E13', 'E45', 'E18'].find(has) ?? 'mixedCalc'}`),
    item('f20.kirchhoff', close(nb.mixed.kcl, em.kcl, 0, kTol(em.kcl, Math.abs(em.Itot) * 0.002)) && close(nb.mixed.kvl, em.kvl, 0, kTol(em.kvl, 0.005)) && !['E11', 'E46', 'E36'].some(has), 4,
      `f20fb.${['E11', 'E46', 'E36'].find(has) ?? 'kirchhoff'}`),
    item('f20.faultCalc', close(nb.fault.reqOpen, ef.reqOpen, 0.003) && !has('E44'), 2, `f20fb.${has('E44') ? 'E44' : 'faultCalc'}`),
    item('f20.calc', close(C.reqSeries.value, ec.reqSeries, 0.003) && close(C.reqParallel.value, ec.reqParallel, 0.003) && close(C.reqMixed.value, ec.reqMixed, 0.002)
      && close(C.iMixed.value, ec.iMixed, 0.005) && close(C.pSupplied.value, ec.pSupplied, 0.01) && close(C.pAbsorbed.value, ec.pAbsorbed, 0.01)
      && close(C.kcl.value, ec.kcl, 0, kTol(ec.kcl, Math.abs(em.Itot) * 0.002)) && close(C.kvl.value, ec.kvl, 0, kTol(ec.kvl, 0.005)), 3, 'f20fb.calc'),
  ];

  const k = answeredCountF20(nb);
  const analysis = [
    item('f20.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f20fb.hypothesis', undefined, 0.6),
    item('f20.mcq', nb.mcq1 === 'series' && nb.mcq2 === 'parallelPaths', 1, `f20fb.${has('E45') ? 'E45' : 'mcq'}`),
    item('f20.questions', k >= 3 ? null : false, 3, 'f20fb.questions', { n: k }, (k / 4) * 0.6),
    item('f20.contrastText', answered(nb.contrastText) ? null : false, 2, 'f20fb.contrastText', undefined, 0.6),
    item('f20.closure', answered(nb.closure) ? null : false, 2, 'f20fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F20_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F20_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F20_WEIGHTS.execution, execution),
    finalizeComponent('data', F20_WEIGHTS.data, data),
    finalizeComponent('modelling', F20_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F20_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f20.hypothesis', k >= 3 ? 'f20.questions' : '', answered(nb.contrastText) ? 'f20.contrastText' : '', answered(nb.closure) ? 'f20.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por etapa (para el panel del docente). */
export const validCountsF20 = (w: F20World) => {
  const m = mixedSetF20(w);
  const f = faultSetF20(w);
  return { series: seriesSetF20(w).length, parallel: parallelSetF20(w).length, mixed: Object.values(m).filter(Boolean).length, fault: Number(f.open) + Number(f.recovered) };
};
