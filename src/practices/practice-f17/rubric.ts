/**
 * Evaluación por evidencia de F17 (§13): seguridad y montaje 15, operación directa de instrumentos 20, ejecución
 * física y control experimental 20, datos e incertidumbre 15, modelización y cálculos 20, análisis y libreta 10.
 * `evaluateF17` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 */
import type { F17World, ReadingF17 } from '../../simulation/f17-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f17StageEvidence } from './evidence';
import {
  coulombSeriesF17, expectedCalcF17, expectedCoulombRowF17, expectedFitF17, expectedMapF17, expectedRepeatsF17, expectedSuperF17, mapSetF17, validForces,
} from './expected-results';
import { answered, answeredCountF17, CALC_WITH_U_F17, isNum, MCQ_CORRECT_F17, MCQ_ERR_F17, MCQ_KEYS_F17, parseNum, type F17Notebook } from './notebook';

const n = (w: F17World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-15) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F17World, id: string | null): ReadingF17 | null => (id ? (w.readings[id] ?? null) : null);

export const F17_WEIGHTS = { safety: 0.15, instruments: 0.2, execution: 0.2, data: 0.15, modelling: 0.2, analysis: 0.1 } as const;

/** Escalas de una conversión mal hecha (nC ↔ C, mN ↔ N, cm ↔ m, cm² ↔ m²…). */
const WRONG_SCALES = [1e3, 1e-3, 1e2, 1e-2, 1e4, 1e-4, 1e6, 1e-6, 1e9, 1e-9, 1e18, 1e-18];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);
/** Valor redondeado a dos cifras significativas antes de usarlo (F17-E35). */
const rounded2 = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && near(x, Number(v.toPrecision(2)), 1e-9) && !near(x, v, 0.002);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF17(w: F17World, nb: F17Notebook): string[] {
  const p = w.params;
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const imported = (id: string | null, kinds: ReadingF17['kind'][], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E31');
    if (!r) return null;
    if (!kinds.includes(r.kind)) {
      add('E33');
      return null;
    }
    return r;
  };
  // Montaje: radio de las esferas en metros.
  const radius = parseNum(nb.setup.radius.value);
  if (misScaled(radius, p.sphereR)) add('E34');
  else if (near(radius, 2 * p.sphereR, 0.02)) add('E02');
  // Cargas.
  imported(nb.charges.q1Id, ['charge'], []);
  imported(nb.charges.q2Id, ['charge'], []);
  // Serie de Coulomb.
  for (const row of nb.coulombRows) {
    const r = imported(row.rId, ['ruler', 'gap'], [row.invR2]);
    const f = imported(row.fId, ['force'], [row.fAbs]);
    const e = expectedCoulombRowF17(w, row);
    if (r && e.gap) add('E02');
    if (r && f && !e.gap && !e.samePlace) add('E33');
    const inv = parseNum(row.invR2);
    const fa = parseNum(row.fAbs);
    if (Number.isFinite(fa) && fa < 0) add('E36');
    if (rounded2(inv, e.invR2) || rounded2(fa, e.fAbs)) add('E35');
    else if (misScaled(inv, e.invR2) || misScaled(fa, e.fAbs)) add('E34');
  }
  const fit = expectedFitF17(w, nb);
  if (fit.mixed) add('E32');
  if (nb.sense && fit.sense && nb.sense !== fit.sense) add('E01');
  // Repeticiones.
  for (const id of nb.repeatIds) imported(id, ['force'], []);
  const rep = expectedRepeatsF17(w, nb);
  // Superposición.
  const s = nb.sup;
  for (const pp of [s.two, s.three]) {
    imported(pp.fxId, ['probeForce'], [s.F3]);
    imported(pp.fyId, ['probeForce'], [s.F3]);
  }
  imported(s.qId, ['charge'], []);
  imported(s.vId, ['potential'], []);
  const su = expectedSuperF17(w, nb);
  if ((s.two.fxId && s.three.fxId && !su.samePoint) || !su.sameBoard) add('E33');
  const F3 = parseNum(s.F3);
  if (su.scalarSums.some((x) => near(F3, x, 0.005)) && !near(F3, su.F3, 0.005)) add('E10');
  else if (misScaled(F3, su.F3) || misScaled(parseNum(s.fc3x), su.fc3x) || misScaled(parseNum(s.fc3y), su.fc3y)) add('E34');
  // Mapa.
  for (const id of nb.map.vIds) imported(id, ['voltage'], []);
  imported(nb.map.sourceId, ['supply'], []);
  const mp = expectedMapF17(w, nb);
  if (mp.mixed) add('E20');
  // Cálculos.
  const C = nb.calc;
  const ec = expectedCalcF17(w, nb);
  const slope = parseNum(C.slope.value);
  const kx = parseNum(C.kExp.value);
  const nx = parseNum(C.nExp.value);
  if ((Number.isFinite(slope) && slope < 0) || (Number.isFinite(kx) && kx < 0) || (Number.isFinite(nx) && nx < 0 && near(-nx, ec.nExp, 0.05))) add('E36');
  if (misScaled(slope, ec.slope) || misScaled(kx, ec.kExp) || misScaled(parseNum(C.F10.value), ec.F10) || misScaled(parseNum(C.Enet.value), ec.Enet) || misScaled(parseNum(C.Epaper.value), ec.Epaper)) add('E34');
  if (rounded2(kx, ec.kExp) || rounded2(slope, ec.slope)) add('E35');
  if (isNum(C.F10.value) && rep.validNear10 < 3) add('E37');
  const lowU = (cell: 'kExp' | 'F10' | 'Enet' | 'Epaper', uB: number) => {
    const u = parseNum(C[cell].uncertainty);
    return Number.isFinite(u) && Number.isFinite(uB) && u < uB * 0.95;
  };
  if (lowU('kExp', ec.uKExp) || lowU('F10', rep.uB) || lowU('Enet', ec.uEnet) || lowU('Epaper', ec.uEpaper)) add('E38');
  for (const k of MCQ_KEYS_F17) if (nb.mcq[k] && nb.mcq[k] !== MCQ_CORRECT_F17[k]) add(MCQ_ERR_F17[k]);
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF17(nb: F17Notebook): number {
  const s = nb.sup;
  const cells = [
    ...nb.coulombRows.filter((r) => r.rId || r.fId || isNum(r.invR2) || isNum(r.fAbs)).map((r) => !!r.rId && !!r.fId),
    ...(nb.coulombRows.some((r) => r.fId) ? [!!nb.charges.q1Id && !!nb.charges.q2Id] : []),
    ...(s.two.fxId || s.three.fxId || isNum(s.F3) ? [!!s.two.fxId && !!s.two.fyId, !!s.three.fxId && !!s.three.fyId, !!s.qId] : []),
    ...(nb.map.vIds.some(Boolean) || isNum(nb.calc.Epaper.value) ? [nb.map.vIds.filter(Boolean).length >= 9] : []),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF17(w: F17World, nb: F17Notebook): Evaluation {
  const flags = f17StageEvidence(w, nb);
  const issues = notebookIssuesF17(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto (F17-E30 vale para varios). */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const ALL = ['force01', 'ruler01', 'probe01', 'electrometer01', 'meter01'];

  const safety = [
    item('f17.ppe', flags.ppeReady && ppeErrs === 0, 4, 'f17fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
    item('f17.mount', flags.setupReady && !err('E28').length, 3, `f17fb.${err('E28').length ? 'E28' : 'mount'}`),
    item('f17.electrical', !err('E18', 'E04').length, 3, `f17fb.${err('E18', 'E04')[0] ?? 'electrical'}`),
    item('f17.dismantle', !err('E40').length, 2, 'f17fb.E40'),
    item('f17.closed', flags.stationClosed, 3, 'f17fb.closed'),
  ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f17.${key}`, gate && e.length === 0, max, `f17fb.${e[0] ?? key}`);
  };
  const instruments = [
    item('f17.inspected', flags.instrumentsInspected, 2, 'f17fb.inspected'),
    inst(['force01'], ['E11', 'E26', 'E27'], 'forceCal', 4, flags.calibrated),
    inst(['force01', 'probe01', 'electrometer01'], ['E22', 'E24'], 'range', 3, flags.coulomb),
    inst(['probe01', 'electrometer01'], ['E21', 'E13', 'E12'], 'probeRef', 3, flags.superposition),
    inst(['meter01'], ['E16', 'E23', 'E05', 'E21'], 'meter', 3, flags.map),
    inst(ALL, ['E30', 'E29', 'E17'], 'stable', 3, flags.coulomb),
    inst(['force01', 'ruler01'], ['E25', 'E28'], 'view', 2, flags.coulomb),
  ];

  const exe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f17.${key}`, gate && e.length === 0, max, `f17fb.${e[0] ?? key}`);
  };
  const execution = [
    exe(['E03', 'E39'], 'coulomb', 5, flags.coulomb),
    exe(['E12'], 'superposition', 4, flags.superposition),
    exe(['E06', 'E07', 'E15'], 'map', 4, flags.map),
    exe(['E05', 'E23'], 'wiring', 4, flags.map),
    exe(['E40'], 'safeState', 3, flags.stationClosed),
  ];

  const importedF = importedFractionF17(nb);
  const C = nb.calc;
  const data = [
    item('f17.traceable', importedF >= 0.9 && !has('E31') ? true : importedF >= 0.5 ? null : false, 4, 'f17fb.E31', { pct: Math.round(importedF * 100) }, importedF),
    item('f17.repeats', coulombSeriesF17(w).length >= 3 && mapSetF17(w).points >= 9 && !has('E37'), 3, 'f17fb.E37'),
    item('f17.sameSetup', !['E33', 'E20', 'E32'].some(has), 2, `f17fb.${['E33', 'E20', 'E32'].find(has) ?? 'E33'}`),
    item('f17.uncertainty', CALC_WITH_U_F17.every((k) => isNum(C[k].uncertainty)) && !has('E38'), 4, `f17fb.${has('E38') ? 'E38' : 'uncertainty'}`),
    item('f17.units', !['E34', 'E35'].some(has), 2, `f17fb.${['E35', 'E34'].find(has) ?? 'E34'}`),
  ];

  const ec = expectedCalcF17(w, nb);
  const fit = expectedFitF17(w, nb);
  const su = expectedSuperF17(w, nb);
  const filled = nb.coulombRows.filter((r) => r.rId && r.fId);
  const rowsOk = filled.every((r) => {
    const e = expectedCoulombRowF17(w, r);
    return close(r.invR2, e.invR2, 0.005) && close(r.fAbs, e.fAbs, 0.005);
  });
  const modelling = [
    item('f17.coulombRows', filled.length >= 3 && rowsOk && nb.sense === fit.sense && !['E01', 'E02', 'E36'].some(has), 5, `f17fb.${['E01', 'E02', 'E36'].find(has) ?? 'coulombRows'}`),
    item('f17.fit', close(C.slope.value, ec.slope, 0.01) && close(C.kExp.value, ec.kExp, 0.01) && close(C.nExp.value, ec.nExp, 0.03, 0.03), 5, 'f17fb.fit'),
    item('f17.F10', close(C.F10.value, ec.F10, 0.01), 2, 'f17fb.F10'),
    item('f17.superCalc', close(nb.sup.F3, su.F3, 0.01) && close(nb.sup.fc3x, su.fc3x, 0.02, 2e-8) && close(nb.sup.fc3y, su.fc3y, 0.02, 2e-8) && close(C.Enet.value, ec.Enet, 0.02) && !has('E10'),
      4, `f17fb.${has('E10') ? 'E10' : 'superCalc'}`),
    item('f17.paperCalc', close(C.Epaper.value, ec.Epaper, 0.03), 4, 'f17fb.paperCalc'),
  ];

  const k = answeredCountF17(nb);
  const mcqOk = MCQ_KEYS_F17.every((q) => nb.mcq[q] === MCQ_CORRECT_F17[q]);
  const mcqErr = MCQ_KEYS_F17.map((q) => MCQ_ERR_F17[q]).find(has);
  const analysis = [
    item('f17.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f17fb.hypothesis', undefined, 0.6),
    item('f17.mcq', mcqOk, 2, `f17fb.${mcqErr ?? 'mcq'}`),
    item('f17.questions', k >= 3 ? null : false, 3, 'f17fb.questions', { n: k }, (k / 4) * 0.6),
    item('f17.contrastText', answered(nb.contrastText) ? null : false, 1, 'f17fb.contrastText', undefined, 0.6),
    item('f17.closure', answered(nb.closure) ? null : false, 2, 'f17fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F17_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F17_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F17_WEIGHTS.execution, execution),
    finalizeComponent('data', F17_WEIGHTS.data, data),
    finalizeComponent('modelling', F17_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F17_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f17.hypothesis', k >= 3 ? 'f17.questions' : '', answered(nb.contrastText) ? 'f17.contrastText' : '', answered(nb.closure) ? 'f17.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF17 = (w: F17World) => ({ coulomb: coulombSeriesF17(w).length, forces: validForces(w).length, map: mapSetF17(w).points });
