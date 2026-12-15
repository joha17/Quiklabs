/**
 * Evaluación por evidencia de F24 (§13): seguridad 10, montaje 20, operación 20, comparación 25, repetibilidad 10 y
 * libreta 15. `evaluateF24` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con
 * lo que corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente
 * (`ok: null`).
 */
import type { F24World, ReadingF24 } from '../../simulation/f24-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f24StageEvidence } from './evidence';
import {
  energyRunsF24, expectedCalcF24, expectedCompareF24, expectedEnergyF24, expectedLoadF24, expectedSpeedF24, speedSetF24, validPeaks,
} from './expected-results';
import { answered, answeredCountF24, CALC_WITH_U_F24, isNum, parseNum, type F24Notebook } from './notebook';

const n = (w: F24World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F24World, id: string | null): ReadingF24 | null => (id ? (w.readings[id] ?? null) : null);

export const F24_WEIGHTS = { safety: 0.1, setup: 0.2, operation: 0.2, comparison: 0.25, repeatability: 0.1, notebook: 0.15 } as const;

/** ω escrita llevada a rad/s según la unidad declarada (sin unidad se toma como rad/s). */
export function omegaRadF24(value: string, unit: string): number {
  const x = parseNum(value);
  if (unit === 'rpm') return (x * 2 * Math.PI) / 60;
  if (unit === 'Hz') return x * 2 * Math.PI;
  return x;
}

/** Escalas de una ω o una fem mal contadas (polos o engranaje). */
const POLE_SCALES = [2, 0.5, 0.2, 5];
const poleScaled = (x: number, v: number) => Number.isFinite(x) && v !== 0 && POLE_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF24(w: F24World, nb: F24Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  /** Lectura importada del tipo pedido; escrita sin lectura → E20; de otro tipo → E11 (o E29 si es un pico como V_rms). */
  const imported = (id: string | null, kind: ReadingF24['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E20');
    if (!r) return null;
    if (r.kind !== kind) {
      add(kind === 'vrms' && r.kind === 'peak' ? 'E29' : 'E11');
      return null;
    }
    return r;
  };
  // Rapideces.
  const speedIds: string[] = [];
  for (const row of nb.speedRows) {
    imported(row.tachId, 'speed', [row.omega]);
    imported(row.freqId, 'freq', []);
    imported(row.peakId, 'peak', [row.ratio]);
    imported(row.rmsId, 'vrms', [row.ratio]);
    for (const id of [row.tachId, row.freqId, row.peakId, row.rmsId]) if (id) speedIds.push(id);
    const e = expectedSpeedF24(w, nb, row);
    if (!e.sameSetup) add('E11');
    if (isNum(row.omega) && !row.omegaUnit) add('E08');
    const om = omegaRadF24(row.omega, row.omegaUnit);
    if (Number.isFinite(om) && Number.isFinite(e.omega)) {
      if (row.omegaUnit !== 'rpm' && near(om, e.rpm, 0.005) && !near(om, e.omega, 0.005)) add('E30');
      else if ((near(om, e.omegaNo60, 0.005) || near(om, e.omegaNo2pi, 0.005)) && !near(om, e.omega, 0.005)) add('E09');
      else if (poleScaled(om, e.omega)) add('E38');
    }
    if (poleScaled(parseNum(row.epsPred), e.epsPred)) add('E38');
    const ratio = parseNum(row.ratio);
    if (near(ratio, 1, 0.05)) add('E29');
  }
  if (new Set(speedIds).size < speedIds.length) add('E12');
  // Comparaciones.
  for (const row of [nb.nRow, nb.bRow]) {
    imported(row.tachId, 'speed', []);
    imported(row.peakId, 'peak', [row.epsPred]);
    const e = expectedCompareF24(w, nb, row);
    if (!e.sameSetup) add('E11');
    if (row.peakId && speedIds.includes(row.peakId)) add('E12');
    if (poleScaled(parseNum(row.epsPred), e.epsPred)) add('E38');
  }
  if (nb.nRow.peakId && nb.nRow.peakId === nb.bRow.peakId) add('E12');
  // Carga.
  const L = nb.loadRow;
  imported(L.tachId, 'speed', []);
  imported(L.peakOpenId, 'peak', [L.vPred]);
  imported(L.peakLoadId, 'peak', []);
  imported(L.tauOpenId, 'torque', [L.dTau]);
  imported(L.tauLoadId, 'torque', [L.dTau]);
  const el = expectedLoadF24(w, nb, L);
  if (el.loadIsOpen || (L.peakLoadId && L.peakLoadId === L.peakOpenId)) add('E39');
  else if (isNum(L.vPred) && near(parseNum(L.vPred), el.vOpen, 0.005) && !near(el.vPred, el.vOpen, 0.01)) add('E39');
  if (!el.openIsOpen || !el.loadedIsLoaded || !el.sameSpeed || !el.sameRotor) add('E11');
  // Balance de energía.
  const E = nb.energyRow;
  imported(E.pinId, 'pin', [E.eta, E.pfric]);
  imported(E.poutId, 'pout', [E.eta]);
  imported(E.irmsId, 'current', [E.pcu]);
  imported(E.tachId, 'speed', []);
  const ee = expectedEnergyF24(w, nb, E);
  if (E.pinId && E.poutId && !ee.sameRun) add('E11');
  const C = nb.calc;
  const etas = [parseNum(E.eta), parseNum(C.eta.value)];
  if (etas.some((x) => Number.isFinite(x) && x > 1)) add('E33');
  const pf = [parseNum(E.pfric), parseNum(C.pfric.value)];
  if ((pf.some((x) => Number.isFinite(x) && Math.abs(x) <= 1e-9) && ee.pfric > 0) || etas.some((x) => near(x, ee.etaNoFriction, 0.01) && !near(x, ee.eta, 0.01))) add('E34');
  // Cálculos sin evidencia y repeticiones.
  const ec = expectedCalcF24(w, nb);
  if ((isNum(C.slope.value) || isNum(C.ratio.value)) && ec.nRows < 2) add('E20');
  if ((isNum(C.eta.value) || isNum(C.pfric.value)) && !(E.pinId && E.poutId)) add('E20');
  const okPeaks = new Set(validPeaks(w).map((r) => r.id));
  const okRows = nb.speedRows.filter((r) => r.peakId && okPeaks.has(r.peakId));
  const distinct = new Set(okRows.map((r) => Math.round(expectedSpeedF24(w, nb, r).rpm / 30))).size;
  if (isNum(C.slope.value) && distinct < 3) add('E10');
  if (nb.mcq1 === 'last') add('E28');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF24(nb: F24Notebook): number {
  const L = nb.loadRow;
  const E = nb.energyRow;
  const cells = [
    ...nb.speedRows.filter((r) => r.tachId || r.peakId || isNum(r.omega) || isNum(r.epsPred)).map((r) => !!r.tachId && !!r.peakId && !!r.freqId && !!r.rmsId),
    ...[nb.nRow, nb.bRow].filter((r) => r.peakId || isNum(r.epsPred)).map((r) => !!r.tachId && !!r.peakId),
    ...(L.peakOpenId || L.peakLoadId || isNum(L.vPred) || isNum(L.dTau) ? [!!L.peakOpenId && !!L.peakLoadId, !!L.tauOpenId && !!L.tauLoadId] : []),
    ...(E.pinId || E.poutId || isNum(E.eta) ? [!!E.pinId && !!E.poutId && !!E.irmsId] : []),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF24(w: F24World, nb: F24Notebook): Evaluation {
  const flags = f24StageEvidence(w, nb);
  const issues = notebookIssuesF24(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const ex = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f24.${key}`, gate && e.length === 0, max, `f24fb.${e[0] ?? key}`);
  };

  const safety = [
    item('f24.ppe', flags.ppeReady && ppeErrs === 0, 3, 'f24fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
    ex(['E18', 'E31'], 'guard', 2),
    ex(['E40'], 'pin', 2),
    ex(['E19'], 'closed', 3, flags.stationClosed),
  ];

  const setup = [
    item('f24.inspected', flags.instrumentsInspected, 4, 'f24fb.inspected'),
    ex(['E32', 'E23', 'E22'], 'load', 4, flags.setupReady),
    ex(['E25', 'E35'], 'brushes', 3, flags.setupReady),
    ex(['E27'], 'magnets', 3, flags.spin),
    ex(['E13', 'E14', 'E15', 'E16', 'E17'], 'handling', 3),
    ex(['E26'], 'rotorSetting', 3, flags.compare),
  ];

  const operation = [
    ex(['E01', 'E02', 'E04'], 'connected', 4, flags.spin),
    ex(['E03'], 'zero', 3, flags.energy),
    ex(['E05', 'E07'], 'range', 4, flags.spin),
    ex(['E06', 'E37', 'E28'], 'steady', 5, flags.spin),
    ex(['E21', 'E24', 'E36'], 'crank', 4, flags.spin),
  ];

  const sp = nb.speedRows.filter((r) => r.peakId);
  const spOk = sp.length >= 3 && sp.every((r) => {
    const e = expectedSpeedF24(w, nb, r);
    return near(omegaRadF24(r.omega, r.omegaUnit), e.omega, 0.005) && close(r.epsPred, e.epsPred, 0.01) && close(r.ratio, e.ratio, 0.01);
  });
  const cmpOk = [nb.nRow, nb.bRow].every((r) => r.peakId && close(r.epsPred, expectedCompareF24(w, nb, r).epsPred, 0.01))
    && expectedCompareF24(w, nb, nb.nRow).n !== 100 && expectedCompareF24(w, nb, nb.bRow).gapWide;
  const el = expectedLoadF24(w, nb, nb.loadRow);
  const loadOk = close(nb.loadRow.vPred, el.vPred, 0.02) && close(nb.loadRow.dTau, el.dTau, 0.05, 2e-5) && el.dTau > 0;
  const ee = expectedEnergyF24(w, nb, nb.energyRow);
  const enOk = close(nb.energyRow.pcu, ee.pcu, 0.05, 1e-5) && close(nb.energyRow.pfric, ee.pfric, 0.03, 1e-4) && close(nb.energyRow.eta, ee.eta, 0.03, 1e-3);
  const C = nb.calc;
  const ec = expectedCalcF24(w, nb);
  const calcOk = close(C.k.value, ec.k, 0.01) && close(C.slope.value, ec.slope, 0.02) && close(C.ratio.value, ec.ratio, 0.01)
    && close(C.eta.value, ec.eta, 0.03, 1e-3) && close(C.pfric.value, ec.pfric, 0.03, 1e-4);
  const firstOf = (codes: string[], dflt: string) => `f24fb.${codes.find(has) ?? dflt}`;
  const comparison = [
    item('f24.speedCalc', flags.spin && spOk && !['E08', 'E09', 'E30', 'E38', 'E29'].some(has), 6, firstOf(['E30', 'E09', 'E38', 'E29', 'E08'], 'speedCalc')),
    item('f24.compareCalc', flags.compare && cmpOk && !has('E38'), 5, firstOf(['E38'], 'compareCalc')),
    item('f24.loadCalc', flags.compare && loadOk && !has('E39'), 5, firstOf(['E39'], 'loadCalc')),
    item('f24.calc', calcOk, 5, 'f24fb.calc'),
    item('f24.energyCalc', flags.energy && enOk && !['E33', 'E34'].some(has), 4, firstOf(['E33', 'E34'], 'energyCalc')),
  ];

  const repeatability = [
    item('f24.repeats', speedSetF24(w).length >= 3 && energyRunsF24(w).length >= 1 && !has('E10'), 4, 'f24fb.E10'),
    item('f24.sameSetup', !has('E11') && !has('E12'), 3, firstOf(['E11', 'E12'], 'E11')),
    item('f24.uncertainty', CALC_WITH_U_F24.every((k) => isNum(C[k].uncertainty)), 3, 'f24fb.uncertainty'),
  ];

  const importedF = importedFractionF24(nb);
  const k = answeredCountF24(nb);
  const notebook = [
    item('f24.traceable', importedF >= 0.9 && !has('E20') ? true : importedF >= 0.5 ? null : false, 4, 'f24fb.E20', { pct: Math.round(importedF * 100) }, importedF),
    item('f24.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f24fb.hypothesis', undefined, 0.6),
    item('f24.mcq', nb.mcq1 === 'zero' && nb.mcq2 === 'more', 2, `f24fb.${has('E28') ? 'E28' : 'mcq'}`),
    item('f24.questions', k >= 3 ? null : false, 3, 'f24fb.questions', { n: k }, (k / 5) * 0.6),
    item('f24.contrastText', answered(nb.contrastText) ? null : false, 2, 'f24fb.contrastText', undefined, 0.6),
    item('f24.closure', answered(nb.closure) ? null : false, 2, 'f24fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F24_WEIGHTS.safety, safety),
    finalizeComponent('setup', F24_WEIGHTS.setup, setup),
    finalizeComponent('operation', F24_WEIGHTS.operation, operation),
    finalizeComponent('comparison', F24_WEIGHTS.comparison, comparison),
    finalizeComponent('repeatability', F24_WEIGHTS.repeatability, repeatability),
    finalizeComponent('notebook', F24_WEIGHTS.notebook, notebook),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f24.hypothesis', k >= 3 ? 'f24.questions' : '', answered(nb.contrastText) ? 'f24.contrastText' : '', answered(nb.closure) ? 'f24.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por etapa (para el panel del docente). */
export const validCountsF24 = (w: F24World) => ({ speeds: speedSetF24(w).length, energy: energyRunsF24(w).length, peaks: validPeaks(w).length });
