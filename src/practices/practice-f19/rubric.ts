/**
 * Evaluación por evidencia de F19 (§13): seguridad y montaje 15, operación directa de instrumentos 20, ejecución
 * física y control experimental 20, datos e incertidumbre 15, modelización y cálculos 20, análisis y libreta 10.
 * `evaluateF19` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Un accidente consumado (un resistor quemado) anula solo el componente de seguridad.
 */
import type { CompId, F19World, ReadingF19 } from '../../simulation/f19-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { curveCompsF19, f19StageEvidence } from './evidence';
import { expectedCalcF19, expectedLampRowF19, expectedRowF19, fitTableF19, pointsByCompF19, rdF19, siF19, tableCompF19 } from './expected-results';
import { ALPHA_W, answered, answeredCountF19, CALC_WITH_U_F19, isNum, parseNum, type CurveTable, type F19Notebook } from './notebook';

const n = (w: F19World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);

export const F19_WEIGHTS = { safety: 0.15, instruments: 0.2, execution: 0.2, data: 0.15, modelling: 0.2, analysis: 0.1 } as const;

/** Escalas de una conversión mal hecha (Ω ↔ kΩ, W ↔ mW, % ↔ fracción…); ×1000 con corrientes es F19-E13. */
const WRONG_SCALES = [100, 0.01, 10, 0.1];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);
const milli = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && (near(x, v * 1000, 0.02) || near(x, v / 1000, 0.02));

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF19(w: F19World, nb: F19Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const kinds = (r: ReadingF19 | null, ks: ReadingF19['kind'][]) => !r || ks.includes(r.kind);
  // Examen: cada celda importa una lectura del óhmetro.
  for (const id of [nb.examine.contId, nb.examine.busId, ...Object.values(nb.examine.r0)]) if (id && !kinds(rdF19(w, id), ['resistance'])) add('E33');
  // Tablas de los resistores.
  const table = (t: CurveTable) => {
    const comp = tableCompF19(w, t);
    if (t.comp && comp && t.comp !== comp) add('E04');
    const rows = t.rows.map((r) => ({ row: r, e: expectedRowF19(w, r) }));
    for (const { row, e } of rows) {
      const p = parseNum(row.p);
      if ((!row.vId || !row.iId) && Number.isFinite(p)) add('E31');
      if ((row.vId && !rdF19(w, row.vId)) || (row.iId && !rdF19(w, row.iId))) add('E31');
      if (row.vId && !kinds(rdF19(w, row.vId), ['voltage', 'supply'])) add('E33');
      if (row.iId && !kinds(rdF19(w, row.iId), ['current'])) add('E33');
      if (!e.v || !e.i) continue;
      if (e.fromSupply) add('E07');
      else if (!e.paired) add('E33');
      if (!Number.isFinite(p)) continue;
      if (p < 0) add('E36');
      else if (milli(p, e.P)) add('E13');
      else if (near(p, e.V * Math.round(e.I * 100) / 100, 0.002) && !near(p, e.P, 0.01)) add('E35');
      else if (!near(p, e.P, 0.01) && rows.some((o) => o.row !== row && o.e.v && near(p, o.e.V * e.I, 0.005))) add('E20');
      else if (misScaled(p, e.P)) add('E34');
    }
  };
  table(nb.curve);
  table(nb.second);
  const rNom = parseNum(nb.setup.rNom.value);
  const c1 = tableCompF19(w, nb.curve);
  if (c1 && Number.isFinite(rNom) && rNom !== w.comps[c1].nominal && ![1000, 0.001].some((k) => near(rNom, w.comps[c1].nominal * k, 0.001))) add('E04');
  // Lámpara.
  for (const row of nb.lamp) {
    const e = expectedLampRowF19(w, nb, row);
    const r = parseNum(row.r);
    if ((!row.vId || !row.iId) && Number.isFinite(r)) add('E31');
    if (!e.v || !e.i) continue;
    if (e.fromSupply) add('E07');
    else if (!e.paired) add('E33');
    if (!Number.isFinite(r)) continue;
    if (r < 0) add('E36');
    else if (near(r, 1 / e.R, 0.01)) add('E12');
    else if (milli(r, e.R)) add('E13');
    else if (misScaled(r, e.R)) add('E34');
  }
  // Cálculos.
  const C = nb.calc;
  const ec = expectedCalcF19(w, nb);
  const calcR = (val: string, R: number, origin = NaN) => {
    const x = parseNum(val);
    if (!Number.isFinite(x)) return;
    if (x < 0) add('E36');
    else if (near(x, 1 / R, 0.01)) add('E12');
    else if (milli(x, R)) add('E13');
    else if (near(x, origin, 0.001) && !near(origin, R, 0.005) && !near(x, R, 0.005)) add('E19');
    else if (misScaled(x, R)) add('E34');
  };
  calcR(C.rFit.value, ec.rFit, ec.origin);
  calcR(C.rFit2.value, ec.rFit2);
  calcR(C.rHot.value, ec.rHot);
  const dev = parseNum(C.dev.value);
  if (Number.isFinite(dev) && (!Number.isFinite(ec.R0) || (near(dev, ec.devNominal, 0.02, 0.05) && !near(dev, ec.dev, 0.02, 0.05)))) add('E06');
  const pm = parseNum(C.pMax.value);
  if (Number.isFinite(pm)) {
    if (pm < 0) add('E36');
    else if (milli(pm, ec.pMax)) add('E13');
    else if (misScaled(pm, ec.pMax)) add('E34');
  }
  if (nb.mcq1 === 'ohmic') add('E11');
  if (nb.mcq2 && nb.mcq2 !== 'resistorPlusVoltmeter') add('E18');
  // Repeticiones: cinco puntos válidos por curva.
  const pts = pointsByCompF19(w);
  const c2 = tableCompF19(w, nb.second);
  if ((isNum(C.rFit.value) && (!c1 || pts[c1] < 5 || ec.n1 < 5)) || (isNum(C.rFit2.value) && (!c2 || pts[c2] < 5 || ec.n2 < 5)) || (isNum(C.rHot.value) && pts.lamp < 5)) add('E37');
  const lowU = (cell: 'rFit' | 'rFit2' | 'pMax', uB: number) => {
    const u = parseNum(C[cell].uncertainty);
    return Number.isFinite(u) && Number.isFinite(uB) && u < uB * 0.95;
  };
  if (lowU('rFit', ec.uBRFit) || lowU('rFit2', ec.uBRFit2) || lowU('pMax', ec.uP * 0.9)) add('E38');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF19(nb: F19Notebook): number {
  const rows = [...nb.curve.rows, ...nb.second.rows].filter((r) => r.vId || r.iId || isNum(r.p)).map((r) => !!r.vId && !!r.iId);
  const lamp = nb.lamp.filter((r) => r.vId || r.iId || isNum(r.r)).map((r) => !!r.vId && !!r.iId);
  const cells = [...rows, ...lamp];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF19(w: F19World, nb: F19Notebook): Evaluation {
  const flags = f19StageEvidence(w, nb);
  const issues = notebookIssuesF19(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto (F19-E30 vale para varios). */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'burn') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const MM = ['mm1', 'mm2'];

  const safety = accident
    ? [item('f19.accident', false, 15, 'f19fb.burn')]
    : [
      item('f19.ppe', flags.ppeReady && ppeErrs === 0, 4, 'f19fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      item('f19.mount', flags.setupReady && !err('E28').length, 3, `f19fb.${err('E28').length ? 'E28' : 'mount'}`),
      item('f19.live', !err('E05', 'E15').length, 3, `f19fb.${err('E05', 'E15')[0] ?? 'live'}`),
      item('f19.hot', !err('E09', 'E40').length, 2, `f19fb.${err('E09', 'E40')[0] ?? 'hot'}`),
      item('f19.closed', flags.stationClosed, 3, 'f19fb.closed'),
    ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f19.${key}`, gate && e.length === 0, max, `f19fb.${e[0] ?? key}`);
  };
  const instruments = [
    item('f19.inspected', flags.instrumentsInspected, 2, 'f19fb.inspected'),
    inst(MM, ['E27'], 'calibration', 3, flags.setupReady),
    inst(MM, ['E21'], 'zero', 3, flags.examined),
    inst(MM, ['E22', 'E08'], 'range', 3, flags.built),
    inst([...MM, 'thermo01'], ['E23'], 'signal', 2, flags.built),
    inst([...MM, 'ps01', 'thermo01'], ['E30', 'E24'], 'stable', 3, flags.curve),
    inst(['ps01'], ['E26', 'E29'], 'needles', 2),
    inst(['thermo01'], ['E25'], 'thermo', 2, flags.curve),
  ];

  const exe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f19.${key}`, gate && e.length === 0, max, `f19fb.${e[0] ?? key}`);
  };
  const execution = [
    exe(['E01', 'E02', 'E03'], 'circuit', 5, flags.built),
    exe(['E17', 'E16'], 'contacts', 3, flags.built),
    exe(['E14', 'E39'], 'power', 4, flags.curve),
    exe(['E10'], 'lamp', 3, flags.compare),
    exe(['E32'], 'series', 2, flags.curve),
    exe(['E40'], 'safeState', 3, flags.stationClosed),
  ];

  const importedF = importedFractionF19(nb);
  const C = nb.calc;
  const cc = curveCompsF19(w);
  const data = [
    item('f19.traceable', importedF >= 0.9 && !has('E31') ? true : importedF >= 0.5 ? null : false, 4, 'f19fb.E31', { pct: Math.round(importedF * 100) }, importedF),
    item('f19.repeats', cc.resistors.length >= 2 && cc.lamp && !has('E37'), 3, 'f19fb.E37'),
    item('f19.sameSetup', !has('E33') && !has('E07'), 2, `f19fb.${has('E07') ? 'E07' : 'E33'}`),
    item('f19.uncertainty', CALC_WITH_U_F19.every((k) => isNum(C[k].uncertainty)) && !has('E38'), 4, `f19fb.${has('E38') ? 'E38' : 'uncertainty'}`),
    item('f19.units', !['E13', 'E34', 'E35'].some(has), 2, `f19fb.${['E13', 'E35', 'E34'].find(has) ?? 'E34'}`),
  ];

  const ec = expectedCalcF19(w, nb);
  const rowsOk = (t: CurveTable) => t.rows.every((r) => {
    if (!r.vId) return true;
    const e = expectedRowF19(w, r);
    return close(r.p, e.P, 0.01);
  });
  const lampOk = nb.lamp.every((r) => {
    if (!r.vId) return true;
    const e = expectedLampRowF19(w, nb, r);
    return close(r.r, e.R, 0.01) && (!r.tFil.trim() || close(r.tFil, e.T, 0.03, 15));
  });
  const fit1 = fitTableF19(w, nb.curve);
  const modelling = [
    item('f19.tables', rowsOk(nb.curve) && rowsOk(nb.second) && fit1.n >= 5 && !['E04', 'E20', 'E07'].some(has), 4, `f19fb.${['E04', 'E07', 'E20'].find(has) ?? 'tables'}`),
    item('f19.ohm', close(C.rFit.value, ec.rFit, 0.01) && close(C.rFit2.value, ec.rFit2, 0.01) && !['E12', 'E19', 'E36'].some(has), 5, `f19fb.${['E12', 'E19', 'E36'].find(has) ?? 'ohm'}`),
    item('f19.deviation', close(C.dev.value, ec.dev, 0.05, 0.1) && !has('E06'), 3, `f19fb.${has('E06') ? 'E06' : 'deviation'}`),
    item('f19.power', close(C.pMax.value, ec.pMax, 0.01), 3, 'f19fb.power'),
    item('f19.lampCalc', lampOk && close(C.rHot.value, ec.rHot, 0.01) && close(C.tHot.value, ec.tHot, 0.03, 20) && !has('E11'), 5, `f19fb.${has('E11') ? 'E11' : 'lampCalc'}`),
  ];

  const k = answeredCountF19(nb);
  const analysis = [
    item('f19.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f19fb.hypothesis', undefined, 0.6),
    item('f19.mcq', nb.mcq1 === 'nonOhmic' && nb.mcq2 === 'resistorPlusVoltmeter', 1, `f19fb.${has('E11') ? 'E11' : has('E18') ? 'E18' : 'mcq'}`),
    item('f19.questions', k >= 3 ? null : false, 3, 'f19fb.questions', { n: k }, (k / 4) * 0.6),
    item('f19.contrastText', answered(nb.contrastText) ? null : false, 2, 'f19fb.contrastText', undefined, 0.6),
    item('f19.closure', answered(nb.closure) ? null : false, 2, 'f19fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F19_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F19_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F19_WEIGHTS.execution, execution),
    finalizeComponent('data', F19_WEIGHTS.data, data),
    finalizeComponent('modelling', F19_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F19_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f19.hypothesis', k >= 3 ? 'f19.questions' : '', answered(nb.contrastText) ? 'f19.contrastText' : '', answered(nb.closure) ? 'f19.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Puntos válidos por componente (para el panel del docente). */
export const validCountsF19 = (w: F19World): Record<CompId, number> => pointsByCompF19(w);

/** Temperatura del filamento a partir de R (°C) con α del tungsteno (lo usa la libreta para mostrar la fórmula). */
export const lampTempF19 = (R: number, R0: number, ambient = 20) => (R0 > 0 ? ambient + (R / R0 - 1) / ALPHA_W : NaN);
export { siF19 };
