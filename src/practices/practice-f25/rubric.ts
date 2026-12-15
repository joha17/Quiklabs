/**
 * Evaluación por evidencia de F25 (§13): seguridad y montaje 15, operación directa de instrumentos 20, ejecución
 * física y control experimental 20, datos e incertidumbre 15, modelización y cálculos 20, análisis y libreta 10.
 * `evaluateF25` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Un accidente consumado (el electrolítico dañado por tensión inversa) anula solo el componente de seguridad.
 */
import type { F25World, ReadingF25 } from '../../simulation/f25-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f25StageEvidence } from './evidence';
import {
  dischargeConfigsF25, expectedCalcF25, expectedChargeF25, expectedDischargeF25, expectedPlateF25, expectedSquareF25, squareDoneF25, validCrossingsF25,
} from './expected-results';
import { answered, answeredCountF25, CALC_WITH_U_F25, isNum, parseNum, type F25Notebook } from './notebook';

const n = (w: F25World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F25World, id: string | null): ReadingF25 | null => (id ? (w.readings[id] ?? null) : null);

export const F25_WEIGHTS = { safety: 0.15, instruments: 0.2, execution: 0.2, data: 0.15, modelling: 0.2, analysis: 0.1 } as const;

/** Escalas de una conversión mal hecha (k ↔ 1, m ↔ µ, n ↔ µ, mm ↔ m…). */
const WRONG_SCALES = [1000, 0.001, 1e6, 1e-6, 100, 0.01, 10, 0.1];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);
/** Confusión nF ↔ µF ↔ pF (un factor 1000 exacto). */
const milli = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && (near(x, v * 1000, 0.02) || near(x, v / 1000, 0.02));

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF25(w: F25World, nb: F25Notebook): string[] {
  const p = w.params;
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const imported = (id: string | null, kind: ReadingF25['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E31');
    if (!r) return null;
    if (r.kind !== kind) {
      add('E33');
      return null;
    }
    return r;
  };
  // Montaje: lado y espesor en metros.
  const side = parseNum(nb.setup.side.value);
  const slabT = parseNum(nb.setup.slabT.value);
  if (misScaled(side, p.plates.a) || misScaled(slabT, p.plates.slabT)) add('E34');
  // Componentes: C nominal en faradios.
  imported(nb.comp.r1Id, 'ohm', []);
  imported(nb.comp.r2Id, 'ohm', []);
  imported(nb.comp.v0Id, 'volt', []);
  const cNom = parseNum(nb.comp.cNom);
  const cTrue = w.caps.c10u?.nominal ?? 1e-5;
  if (milli(cNom, cTrue)) add('E10');
  else if (misScaled(cNom, cTrue)) add('E34');
  // Carga.
  const ch = nb.charge;
  ch.pIds.forEach((id) => imported(id, 'trace', []));
  imported(ch.infId, 'trace', [ch.tau]);
  const cr = imported(ch.crossId, 'crossing', [ch.tau]);
  const ec = expectedChargeF25(w, ch);
  if (cr && ch.infId && !ec.sameRun) add('E33');
  const tau = parseNum(ch.tau);
  if (Number.isFinite(tau) && tau > 3 * ec.tau && Number.isFinite(ec.tau)) add('E09');
  else if (Number.isFinite(tau) && near(tau, Math.round(ec.tau * 10) / 10, 1e-6, 1e-9) && !near(tau, ec.tau, 0.002)) add('E35');
  else if (misScaled(tau, ec.tau)) add('E34');
  // Descargas.
  for (const row of nb.dischargeRows) {
    imported(row.v0Id, 'trace', [row.tau]);
    const c = imported(row.crossId, 'crossing', [row.tau]);
    imported(row.rId, 'ohm', [row.rc]);
    const e = expectedDischargeF25(w, nb, row);
    if (c && row.v0Id && !e.sameRun) add('E33');
    if (c && row.rId && !e.rMatch) add('E33');
    const t = parseNum(row.tau);
    if (Number.isFinite(t) && t < 0) add('E36');
    else if (Number.isFinite(t) && near(t, Math.round(e.tau * 10) / 10, 1e-6, 1e-9) && !near(t, e.tau, 0.002)) add('E35');
    else if (misScaled(t, e.tau)) add('E34');
    const rc = parseNum(row.rc);
    if (milli(rc, e.rc)) add('E10');
    else if (misScaled(rc, e.rc)) add('E34');
  }
  // Onda cuadrada.
  const sq = nb.square;
  imported(sq.hiId, 'trace', [sq.vpp]);
  imported(sq.loId, 'trace', [sq.vpp]);
  imported(sq.crossId, 'crossing', [sq.tau]);
  const es = expectedSquareF25(w, sq);
  if (sq.hiId && sq.crossId && !es.sameRun) add('E33');
  const vpp = parseNum(sq.vpp);
  if (near(vpp, es.half, 0.02) && !near(vpp, es.vpp, 0.02)) add('E45');
  if (misScaled(parseNum(sq.tau), es.tau)) add('E34');
  // Placas.
  for (const row of nb.plateRows) {
    imported(row.gapId, 'gap', []);
    const q = imported(row.qId, 'charge', [row.C, row.U]);
    const v = imported(row.vId, 'potential', [row.C, row.U]);
    const e = expectedPlateF25(w, row);
    if (q && v && !e.sameSetup) add('E33');
    if (q && v && row.cond && e.cond && row.cond !== e.cond) add('E11');
    const C = parseNum(row.C);
    if (milli(C, e.C)) add('E10');
    else if (misScaled(C, e.C) || misScaled(parseNum(row.U), e.U)) add('E34');
  }
  // Cálculos.
  const C = nb.calc;
  const ex = expectedCalcF25(w, nb);
  const ct = parseNum(C.tau.value);
  if (Number.isFinite(ct) && ct > 3 * ex.tau && Number.isFinite(ex.tau)) add('E09');
  else if (ct < 0) add('E36');
  else if (misScaled(ct, ex.tau)) add('E34');
  if (milli(parseNum(C.q.value), ex.q)) add('E10');
  else if (misScaled(parseNum(C.q.value), ex.q)) add('E34');
  for (const k of ['cAirPred', 'cAir'] as const) {
    const x = parseNum(C[k].value);
    if (milli(x, ex[k])) add('E10');
    else if (misScaled(x, ex[k])) add('E34');
  }
  const ur = parseNum(C.uRatio.value);
  if (Number.isFinite(ur) && ur < 1 && ex.uRatio > 1) add('E20');
  if (nb.mcq1 === 'grows') add('E16');
  if (nb.mcq2 === 'jumps') add('E44');
  if (nb.mcq3 === 'decreases') add('E20');
  // Repeticiones: dos configuraciones R·C válidas en la descarga.
  const okCross = new Set(validCrossingsF25(w).map((r) => r.id));
  const configs = new Set(nb.dischargeRows.filter((r) => r.crossId && okCross.has(r.crossId)).map((r) => expectedDischargeF25(w, nb, r).config));
  if (nb.dischargeRows.some((r) => isNum(r.tau)) && configs.size < 2) add('E37');
  const lowU = (cell: 'tau' | 'cAirPred' | 'cAir' | 'er', uB: number) => {
    const u = parseNum(C[cell].uncertainty);
    return Number.isFinite(u) && Number.isFinite(uB) && u < uB * 0.95;
  };
  if (lowU('tau', ex.uTau) || lowU('cAirPred', ex.uCAirPred) || lowU('cAir', ex.uCAir) || lowU('er', ex.uEr)) add('E38');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF25(nb: F25Notebook): number {
  const ch = nb.charge;
  const sq = nb.square;
  const cells = [
    ...(nb.comp.r1Id || nb.comp.r2Id || nb.comp.v0Id ? [!!nb.comp.r1Id && !!nb.comp.r2Id, !!nb.comp.v0Id] : []),
    ...(ch.crossId || ch.infId || isNum(ch.tau) ? [ch.pIds.filter(Boolean).length >= 4, !!ch.infId && !!ch.crossId] : []),
    ...nb.dischargeRows.filter((r) => r.crossId || r.v0Id || isNum(r.tau)).map((r) => !!r.crossId && !!r.v0Id && !!r.rId),
    ...(sq.hiId || sq.crossId || isNum(sq.vpp) || isNum(sq.tau) ? [!!sq.hiId && !!sq.loId && !!sq.crossId] : []),
    ...nb.plateRows.filter((r) => r.qId || r.vId || isNum(r.C)).map((r) => !!r.qId && !!r.vId && !!r.gapId),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF25(w: F25World, nb: F25Notebook): Evaluation {
  const flags = f25StageEvidence(w, nb);
  const issues = notebookIssuesF25(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto (F25-E21 y E30 valen para varios). */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'damage') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);

  const safe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f25.${key}`, gate && e.length === 0, max, `f25fb.${e[0] ?? key}`);
  };
  const safety = accident
    ? [item('f25.accident', false, 15, 'f25fb.damage')]
    : [
      item('f25.ppe', flags.ppeReady && ppeErrs === 0, 4, 'f25fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      safe(['E04', 'E43', 'E02'], 'shorts', 3),
      safe(['E05', 'E40'], 'discharge', 3),
      safe(['E06'], 'polarity', 2, flags.built),
      item('f25.closed', flags.stationClosed, 3, 'f25fb.closed'),
    ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f25.${key}`, gate && e.length === 0, max, `f25fb.${e[0] ?? key}`);
  };
  const instruments = [
    item('f25.inspected', flags.instrumentsInspected, 2, 'f25fb.inspected'),
    inst(['dmm01'], ['E03', 'E08', 'E18', 'E30'], 'meter', 4, flags.components),
    inst(['scope01'], ['E22', 'E23', 'E24', 'E41', 'E42'], 'scope', 4, flags.charged),
    inst(['scope01'], ['E32'], 'scopeConfig', 3, flags.discharged),
    inst(['elec01'], ['E21', 'E23', 'E25', 'E27', 'E30'], 'elec', 4, flags.dielectric),
    inst(['vernier01'], ['E14', 'E21', 'E29'], 'vernier', 3, flags.dielectric),
  ];

  const exe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f25.${key}`, gate && e.length === 0, max, `f25fb.${e[0] ?? key}`);
  };
  const execution = [
    exe(['E01', 'E07'], 'circuit', 4, flags.built),
    exe(['E15', 'E19'], 'charge', 4, flags.charged),
    exe(['E39'], 'dischargeRuns', 3, flags.discharged),
    item('f25.square', squareDoneF25(w), 3, 'f25fb.square'),
    exe(['E12', 'E13', 'E17', 'E26', 'E28'], 'plates', 4, flags.dielectric),
    exe(['E40'], 'safeState', 2, flags.stationClosed),
  ];

  const importedF = importedFractionF25(nb);
  const C = nb.calc;
  const data = [
    item('f25.traceable', importedF >= 0.9 && !has('E31') ? true : importedF >= 0.5 ? null : false, 4, 'f25fb.E31', { pct: Math.round(importedF * 100) }, importedF),
    item('f25.repeats', dischargeConfigsF25(w).length >= 2 && !has('E37'), 3, 'f25fb.E37'),
    item('f25.sameSetup', !has('E33'), 2, 'f25fb.E33'),
    item('f25.uncertainty', CALC_WITH_U_F25.every((k) => isNum(C[k].uncertainty)) && !has('E38'), 4, `f25fb.${has('E38') ? 'E38' : 'uncertainty'}`),
    item('f25.units', !['E34', 'E35', 'E10'].some(has), 2, `f25fb.${['E10', 'E35', 'E34'].find(has) ?? 'E34'}`),
  ];

  const ex = expectedCalcF25(w, nb);
  const ech = expectedChargeF25(w, nb.charge);
  const es = expectedSquareF25(w, nb.square);
  const filledDis = nb.dischargeRows.filter((r) => r.crossId);
  const disOk = nb.dischargeRows.every((r) => {
    if (!r.crossId) return true;
    const e = expectedDischargeF25(w, nb, r);
    return close(r.tau, e.tau, 0.005) && close(r.rc, e.rc, 0.005);
  });
  const filledPl = nb.plateRows.filter((r) => r.qId && r.vId);
  const plOk = nb.plateRows.every((r) => {
    if (!r.qId || !r.vId) return true;
    const e = expectedPlateF25(w, r);
    return close(r.C, e.C, 0.005) && close(r.U, e.U, 0.005) && r.cond === e.cond;
  });
  const modelling = [
    item('f25.chargeCalc', close(nb.charge.tau, ech.tau, 0.005) && !['E09', 'E35'].some(has), 4, `f25fb.${['E09', 'E35'].find(has) ?? 'chargeCalc'}`),
    item('f25.dischargeCalc', filledDis.length >= 2 && disOk && !has('E36'), 4, `f25fb.${has('E36') ? 'E36' : 'dischargeCalc'}`),
    item('f25.squareCalc', close(nb.square.vpp, es.vpp, 0.01) && close(nb.square.tau, es.tau, 0.02) && !['E45', 'E44'].some(has), 3, `f25fb.${['E45', 'E44'].find(has) ?? 'squareCalc'}`),
    item('f25.platesCalc', filledPl.length >= 3 && plOk && !has('E11'), 4, `f25fb.${has('E11') ? 'E11' : 'platesCalc'}`),
    item('f25.calc', close(C.tau.value, ex.tau, 0.01) && close(C.rc.value, ex.rc, 0.01) && close(C.q.value, ex.q, 0.01) && close(C.cAirPred.value, ex.cAirPred, 0.01)
      && close(C.cAir.value, ex.cAir, 0.01) && close(C.er.value, ex.er, 0.01) && close(C.uRatio.value, ex.uRatio, 0.02) && !['E10', 'E20'].some(has), 5,
      `f25fb.${['E10', 'E20'].find(has) ?? 'calc'}`),
  ];

  const k = answeredCountF25(nb);
  const analysis = [
    item('f25.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f25fb.hypothesis', undefined, 0.6),
    item('f25.mcq', nb.mcq1 === 'decays' && nb.mcq2 === 'continuous' && nb.mcq3 === 'increases', 1, `f25fb.${['E16', 'E44', 'E20'].find(has) ?? 'mcq'}`),
    item('f25.questions', k >= 3 ? null : false, 3, 'f25fb.questions', { n: k }, (k / 4) * 0.6),
    item('f25.contrastText', answered(nb.contrastText) ? null : false, 2, 'f25fb.contrastText', undefined, 0.6),
    item('f25.closure', answered(nb.closure) ? null : false, 2, 'f25fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F25_WEIGHTS.safety, safety),
    finalizeComponent('instruments', F25_WEIGHTS.instruments, instruments),
    finalizeComponent('execution', F25_WEIGHTS.execution, execution),
    finalizeComponent('data', F25_WEIGHTS.data, data),
    finalizeComponent('modelling', F25_WEIGHTS.modelling, modelling),
    finalizeComponent('analysis', F25_WEIGHTS.analysis, analysis),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f25.hypothesis', k >= 3 ? 'f25.questions' : '', answered(nb.contrastText) ? 'f25.contrastText' : '', answered(nb.closure) ? 'f25.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF25 = (w: F25World) => ({ configs: dischargeConfigsF25(w).length, crossings: validCrossingsF25(w).length });
