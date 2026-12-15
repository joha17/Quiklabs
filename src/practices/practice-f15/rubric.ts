/**
 * Evaluación por evidencia de F15 (§13): seguridad y montaje 15, operación directa de instrumentos 20, ejecución
 * física y control experimental 20, datos e incertidumbre 15, modelización y cálculos 20, análisis y libreta 10.
 * `evaluateF15` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Un accidente consumado (la cuerda cortada por sobretensión) anula solo el componente de seguridad.
 */
import type { F15World, ReadingF15 } from '../../simulation/f15-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f15StageEvidence } from './evidence';
import {
  expectedBeatsF15, expectedCalcF15, expectedCalibF15, expectedPulseF15, expectedSoundF15, expectedStandF15, modeSetF15, setupF15, soundTempsF15, validAmplitudes,
} from './expected-results';
import { answered, answeredCountF15, CALC_WITH_U_F15, isNum, parseNum, type F15Notebook } from './notebook';

const n = (w: F15World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F15World, id: string | null): ReadingF15 | null => (id ? (w.readings[id] ?? null) : null);

export const F15_WEIGHTS = { safety: 0.15, instruments: 0.2, execution: 0.2, data: 0.15, modelling: 0.2, analysis: 0.1 } as const;

/** Escalas de una conversión mal hecha (g ↔ kg, cm ↔ m, ms ↔ s, Hz ↔ rad/s…). */
const WRONG_SCALES = [1000, 0.001, 100, 0.01, 10, 0.1, 2 * Math.PI, 1 / (2 * Math.PI)];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF15(w: F15World, nb: F15Notebook): string[] {
  const p = w.params;
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const imported = (id: string | null, kind: ReadingF15['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E31');
    if (!r) return null;
    if (r.kind !== kind) {
      add('E33');
      return null;
    }
    return r;
  };
  // Montaje: largos en metros.
  const s = setupF15(w, nb);
  if (misScaled(s.ell, p.balance.sampleM) || misScaled(s.tubeL, p.tube.L)) add('E34');
  // Calibración de la cuerda.
  const c = nb.calib;
  imported(c.tId, 'tension', [c.vPred]);
  imported(c.mId, 'mass', [c.mu]);
  imported(c.lId, 'ruler', [c.f1Pred]);
  const cal = expectedCalibF15(w, nb);
  const mu = parseNum(c.mu);
  if (near(mu, cal.muOther, 0.03) && !near(mu, cal.mu, 0.03)) add('E02');
  else if (misScaled(mu, cal.mu)) add('E34');
  if (misScaled(parseNum(c.vPred), cal.v) || misScaled(parseNum(c.f1Pred), cal.f1)) add('E34');
  // Pulso.
  const pr = nb.pulse;
  imported(pr.x1Id, 'ruler', []);
  imported(pr.x2Id, 'ruler', []);
  const a = imported(pr.aId, 'arrival', [pr.dt, pr.v]);
  const b = imported(pr.bId, 'arrival', [pr.dt, pr.v]);
  const r = imported(pr.rId, 'arrival', []);
  const pu = expectedPulseF15(w, pr);
  if (a && b && (!pu.sameRun || (pr.x1Id && pr.x2Id && !pu.samePlace))) add('E33');
  if (r && pr.reflection && pu.reflection && pr.reflection !== pu.reflection) add('E05');
  const dt = parseNum(pr.dt);
  const v = parseNum(pr.v);
  if ((Number.isFinite(dt) && dt < 0) || (Number.isFinite(v) && v < 0) || (a && b && !pu.channelsOk)) add('E36');
  if (Number.isFinite(dt) && near(dt, Math.round(pu.dt * 1000) / 1000, 1e-6, 1e-9) && !near(dt, pu.dt, 0.002)) add('E35');
  else if (misScaled(dt, pu.dt) || misScaled(v, pu.v)) add('E34');
  // Ondas estacionarias.
  for (const row of nb.standRows) {
    imported(row.fId, 'drive', [row.v]);
    const A = imported(row.aId, 'amplitude', [row.lambda]);
    const B = imported(row.bId, 'amplitude', []);
    const e = expectedStandF15(w, nb, row);
    if (A && B && !e.sameRun) add('E33');
    const lam = parseNum(row.lambda);
    if (near(lam, e.lambdaHalf, 0.01) && !near(lam, e.lambda, 0.01)) add('E06');
    else if (misScaled(lam, e.lambda) || misScaled(parseNum(row.v), e.v)) add('E34');
  }
  // Sonido.
  for (const row of nb.soundRows) {
    imported(row.tempId, 'temperature', [row.cPred]);
    imported(row.d1Id, 'ruler', []);
    imported(row.d2Id, 'ruler', []);
    const t1 = imported(row.t1Id, 'arrival', [row.c]);
    const t2 = imported(row.t2Id, 'arrival', [row.c]);
    const e = expectedSoundF15(w, row);
    if (t1 && t2 && !e.sameSetup) add('E33');
    if (t1 && t2 && e.speakerMoved) add('E16');
    const cp = parseNum(row.cPred);
    if (near(cp, e.cPred20, 0.0005) && Math.abs(e.T - 20) > 2 && !near(cp, e.cPred, 0.002)) add('E08');
    const cc = parseNum(row.c);
    if (Number.isFinite(cc) && cc < 0) add('E36');
    else if (misScaled(cc, e.c)) add('E34');
  }
  // Pulsaciones.
  const bt = nb.beats;
  imported(bt.f1Id, 'frequency', []);
  imported(bt.f2Id, 'frequency', []);
  const ea = imported(bt.aId, 'envelope', [bt.fBeat]);
  const eb = imported(bt.bId, 'envelope', [bt.fBeat]);
  const be = expectedBeatsF15(w, bt);
  if (ea && eb && !be.sameRun) add('E33');
  const fb = parseNum(bt.fBeat);
  if (near(fb, be.sum, 0.002)) add('E11');
  else if (misScaled(fb, be.fBeat)) add('E34');
  // Cálculos.
  const C = nb.calc;
  const ec = expectedCalcF15(w, nb);
  if (near(parseNum(C.mu.value), ec.muOther, 0.03) && !near(parseNum(C.mu.value), ec.mu, 0.03)) add('E02');
  else if (misScaled(parseNum(C.mu.value), ec.mu)) add('E34');
  const cv = parseNum(C.v.value);
  if (Number.isFinite(cv) && cv < 0) add('E36');
  else if (misScaled(cv, ec.v)) add('E34');
  if (misScaled(parseNum(C.c.value), ec.c)) add('E34');
  const ft = parseNum(C.fTube.value);
  if (near(ft, ec.fTubeOpen, 0.01) && !near(ft, ec.fTube, 0.01)) add('E17');
  const er = parseNum(C.eRatio.value);
  if (near(er, 1, 0.02) && ec.eRatio < 0.9) add('E19');
  const cfb = parseNum(C.fBeat.value);
  if (near(cfb, be.sum, 0.002)) add('E11');
  if (nb.mcq1 === 'frequency') add('E09');
  if (nb.mcq2 === 'transverse') add('E18');
  // Repeticiones: tres modos y dos temperaturas válidas.
  const validAmp = new Set(validAmplitudes(w).map((x) => x.id));
  const okModes = nb.standRows.filter((row) => row.aId && validAmp.has(row.aId)).length;
  const okSound = nb.soundRows.filter((row) => row.t1Id && row.t2Id && expectedSoundF15(w, row).sameSetup).length;
  if ((isNum(C.vStand.value) && okModes < 3) || (isNum(C.dcdT.value) && okSound < 2)) add('E37');
  const lowU = (cell: 'mu' | 'v' | 'c' | 'fBeat', uB: number) => {
    const u = parseNum(C[cell].uncertainty);
    return Number.isFinite(u) && Number.isFinite(uB) && u < uB * 0.95;
  };
  if (lowU('mu', ec.uMu) || lowU('v', ec.uV) || lowU('c', ec.uC) || lowU('fBeat', ec.uFBeat)) add('E38');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF15(nb: F15Notebook): number {
  const c = nb.calib;
  const p = nb.pulse;
  const b = nb.beats;
  const cells = [
    ...(c.tId || c.mId || c.lId || isNum(c.mu) ? [!!c.tId && !!c.mId && !!c.lId] : []),
    ...(p.aId || p.bId || isNum(p.dt) || isNum(p.v) ? [!!p.aId && !!p.bId, !!p.x1Id && !!p.x2Id] : []),
    ...nb.standRows.filter((r) => r.fId || r.aId || isNum(r.v)).map((r) => !!r.fId && !!r.aId),
    ...nb.soundRows.filter((r) => r.t1Id || r.t2Id || isNum(r.c)).map((r) => !!r.t1Id && !!r.t2Id && !!r.d1Id && !!r.d2Id && !!r.tempId),
    ...(b.aId || b.bId || isNum(b.fBeat) ? [!!b.aId && !!b.bId] : []),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF15(w: F15World, nb: F15Notebook): Evaluation {
  const flags = f15StageEvidence(w, nb);
  const issues = notebookIssuesF15(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto (F15-E30 vale para varios). */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'snap') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const LOG = ['logger01'];

  const safety = accident
    ? [item('f15.accident', false, 15, 'f15fb.snap')]
    : [
      item('f15.ppe', flags.ppeReady && ppeErrs === 0, 4, 'f15fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      item('f15.mount', flags.setupReady && !err('E28').length && n(w, 'unloaded') === 0, 3, `f15fb.${err('E28').length ? 'E28' : n(w, 'unloaded') ? 'unloaded' : 'mount'}`),
      item('f15.dismantle', !err('E40').length, 3, 'f15fb.E40'),
      item('f15.sensorHit', n(w, 'sensorHit') === 0, 2, 'f15fb.sensorHit'),
      item('f15.closed', flags.stationClosed, 3, 'f15fb.closed'),
    ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f15.${key}`, gate && e.length === 0, max, `f15fb.${e[0] ?? key}`);
  };
  const instruments = [
    item('f15.inspected', flags.instrumentsInspected, 2, 'f15fb.inspected'),
    inst(LOG, ['E25', 'E26', 'E27'], 'sensorCal', 4, flags.setupReady),
    inst(LOG, ['E22', 'E23'], 'range', 3, flags.pulse),
    inst(LOG, ['E20', 'E24', 'E32', 'E12'], 'logger', 4, flags.beats),
    inst([...LOG, 'dyn01', 'balance01', 'generator01', 'ruler01', 'mic01'], ['E30', 'E29'], 'stable', 3, flags.calibrated),
    inst(['dyn01', 'balance01'], ['E21'], 'zero', 2, flags.calibrated),
    inst(['thermo01'], ['E23', 'E30'], 'thermo', 2, flags.sound),
  ];

  const exe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f15.${key}`, gate && e.length === 0, max, `f15fb.${e[0] ?? key}`);
  };
  const execution = [
    exe(['E01', 'E28'], 'tension', 3, flags.calibrated),
    exe(['E03', 'E04', 'E15'], 'pulse', 4, flags.pulse),
    exe(['E39'], 'modes', 3, flags.standing),
    exe(['E07', 'E13', 'E14'], 'tube', 4, flags.sound),
    exe(['E10'], 'forks', 3, flags.beats),
    exe(['E40'], 'safeState', 3, flags.stationClosed),
  ];

  const importedF = importedFractionF15(nb);
  const C = nb.calc;
  const data = [
    item('f15.traceable', importedF >= 0.9 && !has('E31') ? true : importedF >= 0.5 ? null : false, 4, 'f15fb.E31', { pct: Math.round(importedF * 100) }, importedF),
    item('f15.repeats', modeSetF15(w).length >= 3 && soundTempsF15(w).length >= 2 && !has('E37'), 3, 'f15fb.E37'),
    item('f15.sameSetup', !has('E33'), 2, 'f15fb.E33'),
    item('f15.uncertainty', CALC_WITH_U_F15.every((k) => isNum(C[k].uncertainty)) && !has('E38'), 4, `f15fb.${has('E38') ? 'E38' : 'uncertainty'}`),
    item('f15.units', !['E34', 'E35'].some(has), 2, `f15fb.${['E35', 'E34'].find(has) ?? 'E34'}`),
  ];

  const ec = expectedCalcF15(w, nb);
  const cal = expectedCalibF15(w, nb);
  const pu = expectedPulseF15(w, nb.pulse);
  const be = expectedBeatsF15(w, nb.beats);
  const filledSt = nb.standRows.filter((r) => r.aId);
  const filledSo = nb.soundRows.filter((r) => r.t1Id && r.t2Id);
  const stOk = nb.standRows.every((r) => {
    if (!r.aId) return true;
    const e = expectedStandF15(w, nb, r);
    return close(r.n, e.n, 0, 1e-9) && close(r.lambda, e.lambda, 0.005) && close(r.v, e.v, 0.005);
  });
  const soOk = nb.soundRows.every((r) => {
    if (!r.t1Id) return true;
    const e = expectedSoundF15(w, r);
    return close(r.c, e.c, 0.005) && (close(r.cPred, e.cPred, 0.003) || close(r.cPred, 331.3 * Math.sqrt(1 + e.T / 273.15), 0.003));
  });
  const modelling = [
    item('f15.calib', close(nb.calib.mu, cal.mu, 0.01) && close(nb.calib.vPred, cal.v, 0.01) && close(nb.calib.f1Pred, cal.f1, 0.01) && !has('E02'), 3, `f15fb.${has('E02') ? 'E02' : 'calib'}`),
    item('f15.pulseCalc', close(nb.pulse.dt, pu.dt, 0.003, 2e-5) && close(nb.pulse.v, pu.v, 0.01) && nb.pulse.reflection === pu.reflection && !['E05', 'E36', 'E35'].some(has), 4,
      `f15fb.${['E05', 'E36', 'E35'].find(has) ?? 'pulseCalc'}`),
    item('f15.modesCalc', filledSt.length >= 3 && stOk && !has('E06'), 4, `f15fb.${has('E06') ? 'E06' : 'modes'}`),
    item('f15.sound', filledSo.length >= 2 && soOk && !['E08', 'E16'].some(has), 3, `f15fb.${['E08', 'E16'].find(has) ?? 'sound'}`),
    item('f15.calc', close(C.mu.value, ec.mu, 0.01) && close(C.v.value, ec.v, 0.01) && close(C.vStand.value, ec.vStand, 0.01) && close(C.c.value, ec.c, 0.01) && close(C.dcdT.value, ec.dcdT, 0.05, 0.02),
      3, 'f15fb.calc'),
    item('f15.beatsCalc', close(nb.beats.N, be.N, 0, 1e-9) && close(nb.beats.fBeat, be.fBeat, 0.01) && close(C.fBeat.value, ec.fBeat, 0.01) && close(C.fTube.value, ec.fTube, 0.01)
      && close(C.eRatio.value, ec.eRatio, 0.03, 0.01) && !['E11', 'E17', 'E19'].some(has), 3, `f15fb.${['E11', 'E17', 'E19'].find(has) ?? 'beatsCalc'}`),
  ];

  const k = answeredCountF15(nb);
  const analysis = [
    item('f15.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f15fb.hypothesis', undefined, 0.6),
    item('f15.mcq', nb.mcq1 === 'amplitude' && nb.mcq2 === 'longitudinal', 1, `f15fb.${has('E09') ? 'E09' : has('E18') ? 'E18' : 'mcq'}`),
    item('f15.questions', k >= 3 ? null : false, 3, 'f15fb.questions', { n: k }, (k / 4) * 0.6),
    item('f15.contrastText', answered(nb.contrastText) ? null : false, 2, 'f15fb.contrastText', undefined, 0.6),
    item('f15.closure', answered(nb.closure) ? null : false, 2, 'f15fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F15_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F15_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F15_WEIGHTS.execution, execution),
    finalizeComponent('data', F15_WEIGHTS.data, data),
    finalizeComponent('modelling', F15_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F15_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f15.hypothesis', k >= 3 ? 'f15.questions' : '', answered(nb.contrastText) ? 'f15.contrastText' : '', answered(nb.closure) ? 'f15.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF15 = (w: F15World) => ({ modes: modeSetF15(w).length, temps: soundTempsF15(w).length, amplitudes: validAmplitudes(w).length });
