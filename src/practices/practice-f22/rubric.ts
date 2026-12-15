/**
 * Evaluación por evidencia de F22 (§13): seguridad y montaje 15, operación directa de instrumentos 20, ejecución
 * física y control experimental 20, datos e incertidumbre 15, modelización y cálculos 20, análisis y libreta 10.
 * `evaluateF22` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Un accidente consumado (la espira sobrecalentada hasta el bloqueo) anula solo el componente de seguridad.
 */
import type { F22World, ReadingF22 } from '../../simulation/f22-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f22StageEvidence } from './evidence';
import {
  angleSetF22, currentSetF22, expectedAngleRowF22, expectedCalcF22, expectedCurrentRowF22, expectedFieldRowF22, expectedLengthRowF22, expectedTorqueRowF22, fieldSetF22,
  lengthSetF22, setupF22, torqueSetF22,
} from './expected-results';
import { answered, answeredCountF22, CALC_WITH_U_F22, isNum, parseNum, type F22Notebook } from './notebook';

const n = (w: F22World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F22World, id: string | null): ReadingF22 | null => (id ? (w.readings[id] ?? null) : null);

export const F22_WEIGHTS = { safety: 0.15, instruments: 0.2, execution: 0.2, data: 0.15, modelling: 0.2, analysis: 0.1 } as const;

/** Escalas de una conversión mal hecha (g ↔ kg, cm ↔ m, cm² ↔ m², mN ↔ N…). */
const WRONG_SCALES = [1000, 0.001, 100, 0.01, 10, 0.1, 1e4, 1e-4];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF22(w: F22World, nb: F22Notebook): string[] {
  const p = w.params;
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const imported = (id: string | null, kind: ReadingF22['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E31');
    if (!r) return null;
    if (r.kind !== kind) {
      add('E32');
      return null;
    }
    return r;
  };
  // Una misma lectura en dos filas.
  const used = [
    ...nb.currentRows.map((r) => r.mId), ...nb.lengthRows.map((r) => r.mId), ...nb.fieldRows.map((r) => r.mId), ...nb.angleRows.map((r) => r.fId), ...nb.torqueRows.map((r) => r.tId),
  ].filter((x): x is string => !!x);
  if (new Set(used).size < used.length) add('E33');
  // Montaje en SI.
  const s = setupF22(w, nb);
  if (misScaled(s.rodL, p.rod.L) || misScaled(s.loopA, p.loop.A)) add('E30');
  // F escrita a partir de Δm: signo, factor g y escala.
  const checkF = (txt: string, F: number, dm: number) => {
    const f = parseNum(txt);
    if (!Number.isFinite(f) || !Number.isFinite(F) || F === 0) return;
    if (F < 0 && near(f, -F, 0.02)) add('E36');
    else if (F > 0 && near(f, -F, 0.02)) add('E20');
    else if (near(Math.abs(f), Math.abs(dm) / 1000, 0.02) || near(Math.abs(f), Math.abs(dm), 0.02)) add('E28');
    else if (misScaled(Math.abs(f), Math.abs(F))) add('E30');
  };
  const c = nb.calib;
  imported(c.bId, 'field', []);
  imported(c.lId, 'length', []);
  for (const row of nb.currentRows) {
    const i = imported(row.iId, 'current', [row.F]);
    const m = imported(row.mId, 'mass', [row.F]);
    const e = expectedCurrentRowF22(w, row);
    if (i && m && !e.same) add('E32');
    checkF(row.F, e.F, e.dm);
  }
  for (const row of nb.lengthRows) {
    imported(row.lId, 'length', [row.L]);
    const i = imported(row.iId, 'current', [row.F]);
    const m = imported(row.mId, 'mass', [row.F]);
    const e = expectedLengthRowF22(w, row);
    if (i && m && !e.same) add('E32');
    const L = parseNum(row.L);
    if ((m && e.plateCm > 5.05) || (Number.isFinite(e.L) && near(L, e.L + 0.01, 0.01))) add('E17');
    else if (misScaled(L, e.L)) add('E30');
    checkF(row.F, e.F, e.dm);
  }
  for (const row of nb.fieldRows) {
    imported(row.bId, 'field', []);
    const i = imported(row.iId, 'current', [row.F]);
    const m = imported(row.mId, 'mass', [row.F]);
    const e = expectedFieldRowF22(w, row);
    if (i && m && !e.same) add('E32');
    if (m && !e.measuredB) add('E40');
    checkF(row.F, e.F, e.dm);
  }
  imported(nb.rodB, 'field', []);
  imported(nb.loopB, 'field', []);
  const sinCos = (txt: string, e: { sin: number; cos: number }) => {
    const v = parseNum(txt);
    if (Number.isFinite(v) && near(v, e.cos, 0.01, 0.005) && !near(e.cos, e.sin, 0.05, 0.02)) add('E18');
  };
  for (const row of nb.angleRows) {
    imported(row.aId, 'angle', [row.sin]);
    const i = imported(row.iId, 'current', [row.Fpred]);
    const f = imported(row.fId, 'force', []);
    const e = expectedAngleRowF22(w, nb, row);
    if (i && f && !e.same) add('E32');
    sinCos(row.sin, e);
    if (misScaled(parseNum(row.Fpred), e.Fpred)) add('E30');
  }
  for (const row of nb.torqueRows) {
    imported(row.aId, 'angle', [row.sin]);
    const i = imported(row.iId, 'current', [row.tPred]);
    const t = imported(row.tId, 'torque', []);
    const e = expectedTorqueRowF22(w, nb, row);
    if (i && t && !e.same) add('E32');
    sinCos(row.sin, e);
    if (misScaled(parseNum(row.tPred), e.tPred)) add('E30');
  }
  // Cálculos.
  const C = nb.calc;
  const ec = expectedCalcF22(w, nb);
  if (misScaled(parseNum(C.Bbal.value), ec.Bbal) || misScaled(parseNum(C.kFL.value), ec.kFL)) add('E30');
  if (nb.mcq1 === 'same') add('E19');
  if (nb.mcq2 === 'normalParallel') add('E18');
  // Series con al menos tres filas válidas.
  if ((isNum(C.kFI.value) && ec.nFI < 3) || (isNum(C.kFL.value) && ec.nFL < 3) || (isNum(C.kFB.value) && ec.nFB < 3) || (isNum(C.kRod.value) && ec.nRod < 3)
    || (isNum(C.kLoop.value) && ec.nLoop < 3)) add('E34');
  const lowU = (cell: 'kFI' | 'Bbal' | 'kRod' | 'kLoop', u: number) => {
    const x = parseNum(C[cell].uncertainty);
    return Number.isFinite(x) && Number.isFinite(u) && x < u * 0.95;
  };
  if (lowU('kFI', ec.uKFI) || lowU('Bbal', ec.uBbal) || lowU('kRod', ec.uKRod) || lowU('kLoop', ec.uKLoop)) add('E35');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF22(nb: F22Notebook): number {
  const cells = [
    ...nb.currentRows.filter((r) => r.iId || r.mId || isNum(r.F)).map((r) => !!r.iId && !!r.mId),
    ...nb.lengthRows.filter((r) => r.lId || r.mId || isNum(r.F)).map((r) => !!r.lId && !!r.iId && !!r.mId),
    ...nb.fieldRows.filter((r) => r.bId || r.mId || isNum(r.F)).map((r) => !!r.bId && !!r.iId && !!r.mId),
    ...nb.angleRows.filter((r) => r.aId || r.fId || isNum(r.Fpred)).map((r) => !!r.aId && !!r.iId && !!r.fId),
    ...nb.torqueRows.filter((r) => r.aId || r.tId || isNum(r.tPred)).map((r) => !!r.aId && !!r.iId && !!r.tId),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF22(w: F22World, nb: F22Notebook): Evaluation {
  const flags = f22StageEvidence(w, nb);
  const issues = notebookIssuesF22(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto (F22-E25 vale para varios). */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'overheat') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);

  const safety = accident
    ? [item('f22.accident', false, 15, 'f22fb.overheat')]
    : [
      item('f22.ppe', flags.ppeReady && ppeErrs === 0, 4, 'f22fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      item('f22.energized', !err('E37').length, 3, 'f22fb.E37'),
      item('f22.short', !err('E09').length, 3, 'f22fb.E09'),
      item('f22.loopSafe', !err('E10').length, 2, 'f22fb.E10'),
      item('f22.closed', flags.stationClosed && !err('E38').length, 3, `f22fb.${err('E38').length ? 'E38' : 'closed'}`),
    ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f22.${key}`, gate && e.length === 0, max, `f22fb.${e[0] ?? key}`);
  };
  const ALL = ['ammeter01', 'balance01', 'tesla01', 'fsensor01', 'stage01'];
  const instruments = [
    item('f22.inspected', flags.instrumentsInspected, 2, 'f22fb.inspected'),
    item('f22.ammeter', flags.current && !err('E26').length && !errAt(['ammeter01'], ['E25', 'E22']).length, 3, `f22fb.${err('E26')[0] ?? errAt(['ammeter01'], ['E25', 'E22'])[0] ?? 'ammeter'}`),
    inst(['balance01'], ['E04', 'E05', 'E06', 'E25'], 'balance', 4, flags.current),
    inst(['tesla01'], ['E21', 'E23', 'E24', 'E25', 'E27'], 'probe', 4, flags.calibrated),
    inst(['fsensor01'], ['E21', 'E23', 'E27', 'E25', 'E06'], 'sensor', 4, flags.angle),
    inst(['ruler01'], ['E29'], 'ruler', 1, flags.calibrated),
    inst(ALL, ['E39'], 'transient', 2, flags.current),
  ];

  const exe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f22.${key}`, gate && e.length === 0, max, `f22fb.${e[0] ?? key}`);
  };
  const execution = [
    exe(['E01', 'E02', 'E03', 'E14', 'E16'], 'plate', 4, flags.current),
    exe(['E07', 'E08', 'E22'], 'circuit', 3, flags.current),
    exe(['E15'], 'fieldSeries', 3, flags.field),
    exe(['E12', 'E13'], 'rod', 3, flags.angle),
    exe(['E11', 'E10'], 'loop', 4, flags.torque),
    exe(['E38'], 'safeState', 3, flags.stationClosed),
  ];

  const importedF = importedFractionF22(nb);
  const C = nb.calc;
  const cs = currentSetF22(w);
  const data = [
    item('f22.traceable', importedF >= 0.9 && !has('E31') ? true : importedF >= 0.5 ? null : false, 4, 'f22fb.E31', { pct: Math.round(importedF * 100) }, importedF),
    item('f22.repeats', cs.n >= 4 && lengthSetF22(w) >= 3 && fieldSetF22(w) >= 3 && angleSetF22(w) >= 4 && torqueSetF22(w) >= 3 && !has('E34'), 3, 'f22fb.E34'),
    item('f22.sameSetup', !has('E32') && !has('E33'), 2, `f22fb.${has('E33') ? 'E33' : 'E32'}`),
    item('f22.uncertainty', CALC_WITH_U_F22.every((k) => isNum(C[k].uncertainty)) && !has('E35'), 4, `f22fb.${has('E35') ? 'E35' : 'uncertainty'}`),
    item('f22.units', !['E28', 'E30'].some(has), 2, `f22fb.${['E28', 'E30'].find(has) ?? 'E30'}`),
  ];

  const ec = expectedCalcF22(w, nb);
  const fOk = (txt: string, F: number) => close(txt, F, 0.01, 2e-5);
  const filled = <T>(rows: T[], key: (r: T) => string | null) => rows.filter((r) => !!key(r));
  const curOk = nb.currentRows.every((r) => !r.mId || fOk(r.F, expectedCurrentRowF22(w, r).F));
  const lenOk = nb.lengthRows.every((r) => {
    if (!r.mId) return true;
    const e = expectedLengthRowF22(w, r);
    return fOk(r.F, e.F) && close(r.L, e.L, 0.01);
  });
  const fldOk = nb.fieldRows.every((r) => !r.mId || fOk(r.F, expectedFieldRowF22(w, r).F));
  const angOk = nb.angleRows.every((r) => {
    if (!r.fId) return true;
    const e = expectedAngleRowF22(w, nb, r);
    return close(r.sin, e.sin, 0.01, 0.005) && close(r.Fpred, e.Fpred, 0.02, 3e-4);
  });
  const torOk = nb.torqueRows.every((r) => {
    if (!r.tId) return true;
    const e = expectedTorqueRowF22(w, nb, r);
    return close(r.sin, e.sin, 0.01, 0.005) && close(r.tPred, e.tPred, 0.02, 3e-5);
  });
  const modelling = [
    item('f22.currentCalc', filled(nb.currentRows, (r) => r.mId).length >= 4 && curOk && !['E20', 'E36', 'E28'].some(has), 4, `f22fb.${['E20', 'E36', 'E28'].find(has) ?? 'currentCalc'}`),
    item('f22.lengthCalc', filled(nb.lengthRows, (r) => r.mId).length >= 3 && lenOk && !has('E17'), 3, `f22fb.${has('E17') ? 'E17' : 'lengthCalc'}`),
    item('f22.fieldCalc', filled(nb.fieldRows, (r) => r.mId).length >= 3 && fldOk && !has('E40'), 3, `f22fb.${has('E40') ? 'E40' : 'fieldCalc'}`),
    item('f22.angleCalc', filled(nb.angleRows, (r) => r.fId).length >= 4 && angOk && !has('E18'), 3, `f22fb.${has('E18') ? 'E18' : 'angleCalc'}`),
    item('f22.torqueCalc', filled(nb.torqueRows, (r) => r.tId).length >= 3 && torOk, 3, 'f22fb.torqueCalc'),
    item('f22.calc', close(C.kFI.value, ec.kFI, 0.01) && close(C.Bbal.value, ec.Bbal, 0.01) && close(C.kFL.value, ec.kFL, 0.02) && close(C.kFB.value, ec.kFB, 0.02)
      && close(C.kRod.value, ec.kRod, 0.02) && close(C.kLoop.value, ec.kLoop, 0.02), 4, 'f22fb.calc'),
  ];

  const k = answeredCountF22(nb);
  const analysis = [
    item('f22.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f22fb.hypothesis', undefined, 0.6),
    item('f22.mcq', nb.mcq1 === 'flips' && nb.mcq2 === 'normalPerp', 1, `f22fb.${has('E19') ? 'E19' : has('E18') ? 'E18' : 'mcq'}`),
    item('f22.questions', k >= 3 ? null : false, 3, 'f22fb.questions', { n: k }, (k / 4) * 0.6),
    item('f22.contrastText', answered(nb.contrastText) ? null : false, 2, 'f22fb.contrastText', undefined, 0.6),
    item('f22.closure', answered(nb.closure) ? null : false, 2, 'f22fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F22_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F22_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F22_WEIGHTS.execution, execution),
    finalizeComponent('data', F22_WEIGHTS.data, data),
    finalizeComponent('modelling', F22_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F22_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f22.hypothesis', k >= 3 ? 'f22.questions' : '', answered(nb.contrastText) ? 'f22.contrastText' : '', answered(nb.closure) ? 'f22.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por serie (para el panel del docente). */
export const validCountsF22 = (w: F22World) => ({
  currents: currentSetF22(w).n, plates: lengthSetF22(w), fields: fieldSetF22(w), angles: angleSetF22(w), torques: torqueSetF22(w),
});
