/**
 * Evaluación por evidencia de F25 (§13): seguridad y comprobación inicial 10, montaje 3D y conexión 20, operación de
 * controles y medición 20, comparación científica 25, repetibilidad y control de variables 10, libreta y argumentación
 * 15. `evaluateF25` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan con lo que
 * corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente (`ok: null`).
 * Una chispa al abrir la bobina o un golpe consumado anulan solo el componente de seguridad.
 */
import type { F25World, ReadingF25 } from '../../simulation/f25-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f25StageEvidence } from './evidence';
import { decayConfigsF25, expectedCalcF25, expectedDecayF25, expectedRiseF25, riseConfigsF25, validCrossingsF25 } from './expected-results';
import {
  answered, answeredCountF25, calcSI, CALC_FIELDS_F25, CALC_UNITS_F25, CALC_WITH_U_F25, isNum, parseNum, type CalcFieldF25, type F25Notebook,
} from './notebook';

const n = (w: F25World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F25World, id: string | null): ReadingF25 | null => (id ? (w.readings[id] ?? null) : null);

export const F25_WEIGHTS = { safety: 0.1, assembly: 0.2, operation: 0.2, science: 0.25, repeat: 0.1, notebook: 0.15 } as const;

/** Escalas de una conversión mal hecha (prefijos m, k, µ). */
const WRONG_SCALES = [1000, 0.001, 1e6, 1e-6];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);

/** Valor que corresponde a cada celda de cálculo (SI). */
const calcTarget = (ex: ReturnType<typeof expectedCalcF25>): Record<CalcFieldF25, number> => ({ rtot: ex.rtot, tauPred: ex.tauPred, tau: ex.tau, L: ex.L, iInf: ex.iInf, U: ex.U });

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF25(w: F25World, nb: F25Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const imported = (id: string | null, kind: ReadingF25['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E20');
    if (!r) return null;
    if (r.kind !== kind) {
      add('E11');
      return null;
    }
    return r;
  };
  // Componentes.
  imported(nb.comp.rLId, 'ohm', []);
  imported(nb.comp.rId, 'ohm', []);
  // Ascensos: tres válidos, del mismo montaje, sin repetir lecturas ni registros.
  const usedIds: string[] = [];
  const runs: number[] = [];
  const configs = new Set<string>();
  const okCross = new Set(validCrossingsF25(w).map((r) => r.id));
  let validRows = 0;
  for (const row of nb.riseRows) {
    imported(row.infId, 'trace', [row.tau]);
    const cr = imported(row.crossId, 'crossing', [row.tau]);
    const e = expectedRiseF25(w, row);
    if (row.infId) usedIds.push(row.infId);
    if (row.crossId) usedIds.push(row.crossId);
    if (cr) {
      runs.push(e.run);
      configs.add(e.config);
      if (okCross.has(cr.id)) validRows++;
      if (row.infId && !e.sameRun) add('E12');
    }
    const t = parseNum(row.tau);
    if (misScaled(t, e.tau)) add('E09');
  }
  if (nb.riseRows.some((r) => isNum(r.tau)) && validRows < 3) add('E10');
  if (configs.size > 1) add('E11');
  if (new Set(usedIds).size < usedIds.length || new Set(runs).size < runs.length) add('E12');
  // Régimen: v_L sobre la bobina y v_R sobre el resistor.
  const vL = imported(nb.steady.vLId, 'trace', []);
  const vR = imported(nb.steady.vRId, 'volt', []);
  if ((vL && vL.target !== 'L') || (vR && vR.target !== 'R')) add('E35');
  // Extinciones.
  for (const row of nb.decayRows) {
    imported(row.i0Id, 'trace', [row.tau]);
    const c = imported(row.crossId, 'crossing', [row.tau]);
    imported(row.rId, 'ohm', []);
    const e = expectedDecayF25(w, row);
    if (c && row.i0Id && !e.sameRun) add('E12');
    if (c && row.rId && !e.rMatch) add('E11');
    if (misScaled(parseNum(row.tau), e.tau)) add('E09');
  }
  // Cálculos: unidad elegida, prefijo, y los errores típicos del modelo.
  const C = nb.calc;
  const ex = expectedCalcF25(w, nb);
  const target = calcTarget(ex);
  for (const k of CALC_FIELDS_F25) {
    const e = C[k];
    if (!isNum(e.value)) continue;
    if (!e.unit || !(e.unit in CALC_UNITS_F25[k])) {
      add('E08');
      continue;
    }
    if (misScaled(calcSI(e, k), target[k])) add('E09');
  }
  const si = (k: CalcFieldF25) => calcSI(C[k], k);
  if (near(si('tauPred'), ex.tauNoRL, 0.005) && !near(si('tauPred'), ex.tauPred, 0.005)) add('E23');
  if (near(si('L'), ex.lNoRL, 0.005) && !near(si('L'), ex.L, 0.005)) add('E30');
  if (near(si('rtot'), ex.rtotNoSense, 0.002) && !near(si('rtot'), ex.rtot, 0.002) && w.params.sensor.R > 0.01) add('E37');
  if (near(si('U'), ex.uMilli, 0.02)) add('E36');
  if (CALC_FIELDS_F25.some((k) => isNum(C[k].value)) && !nb.riseRows.some((r) => r.crossId)) add('E20');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF25(nb: F25Notebook): number {
  const cells = [
    ...(nb.comp.rLId || nb.comp.rId ? [!!nb.comp.rLId && !!nb.comp.rId] : []),
    ...nb.riseRows.filter((r) => r.crossId || r.infId || isNum(r.tau)).map((r) => !!r.crossId && !!r.infId),
    ...(nb.steady.vLId || nb.steady.vRId ? [!!nb.steady.vLId && !!nb.steady.vRId] : []),
    ...nb.decayRows.filter((r) => r.crossId || r.i0Id || isNum(r.tau)).map((r) => !!r.crossId && !!r.i0Id && !!r.rId),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF25(w: F25World, nb: F25Notebook): Evaluation {
  const flags = f25StageEvidence(w, nb);
  const issues = notebookIssuesF25(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto. */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'arc') > 0 || n(w, 'impact') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const chk = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f25.${key}`, gate && e.length === 0, max, `f25fb.${e[0] ?? key}`);
  };
  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f25.${key}`, gate && e.length === 0, max, `f25fb.${e[0] ?? key}`);
  };

  const safety = accident
    ? [item('f25.accident', false, 10, `f25fb.${n(w, 'arc') > 0 ? (err('E33')[0] ?? 'E22') : 'E17'}`)]
    : [
      item('f25.ppe', flags.ppeReady && ppeErrs === 0, 3, 'f25fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      chk(['E18', 'E31'], 'live', 3),
      chk(['E28', 'E21', 'E32'], 'shorts', 2),
      item('f25.closed', flags.stationClosed && err('E19', 'E34').length === 0, 2, `f25fb.${err('E19', 'E34')[0] ?? 'closed'}`),
    ];

  const assembly = [
    item('f25.inspected', flags.instrumentsInspected, 3, 'f25fb.inspected'),
    chk(['E13', 'E14', 'E15', 'E16', 'E40'], 'handling', 4),
    chk(['E21', 'E26', 'E29'], 'circuit', 5, flags.designed),
    chk(['E24', 'E32'], 'orientation', 4, flags.connected),
    item('f25.connected', flags.connected, 4, 'f25fb.connected'),
  ];

  const operation = [
    inst(['scope01'], ['E01', 'E02', 'E03', 'E04', 'E05'], 'scope', 6, flags.energized),
    inst(['scope01'], ['E06', 'E07', 'E25'], 'scopeConfig', 4, flags.energized),
    inst(['dmm01'], ['E01', 'E06', 'E27', 'E28'], 'meter', 4, flags.designed),
    chk(['E39', 'E38', 'E33'], 'runs', 3, flags.discharged),
    item('f25.discharged', flags.discharged, 3, 'f25fb.discharged'),
  ];

  const C = nb.calc;
  const ex = expectedCalcF25(w, nb);
  const target = calcTarget(ex);
  const filledRise = nb.riseRows.filter((r) => r.crossId);
  const riseOk = filledRise.length >= 3 && filledRise.every((r) => close(r.tau, expectedRiseF25(w, r).tau, 0.005));
  const filledDecay = nb.decayRows.filter((r) => r.crossId);
  const decayOk = filledDecay.length >= 2 && filledDecay.every((r) => close(r.tau, expectedDecayF25(w, r).tau, 0.005));
  const cOk = (k: CalcFieldF25, rel = 0.01) => near(calcSI(C[k], k), target[k], rel);
  const science = [
    item('f25.riseCalc', riseOk && !has('E09'), 5, `f25fb.${has('E09') ? 'E09' : 'riseCalc'}`),
    item('f25.decayCalc', decayOk, 4, 'f25fb.decayCalc'),
    item('f25.model', cOk('rtot', 0.002) && cOk('tauPred') && !['E23', 'E37'].some(has), 5, `f25fb.${['E23', 'E37'].find(has) ?? 'model'}`),
    item('f25.inductance', cOk('tau') && cOk('L') && !has('E30'), 5, `f25fb.${has('E30') ? 'E30' : 'inductance'}`),
    item('f25.energy', cOk('iInf') && cOk('U', 0.02) && !has('E36'), 3, `f25fb.${has('E36') ? 'E36' : 'energy'}`),
    item('f25.steady', !!nb.steady.vLId && !!nb.steady.vRId && !has('E35'), 3, `f25fb.${has('E35') ? 'E35' : 'steady'}`),
  ];

  const importedF = importedFractionF25(nb);
  const repeat = [
    item('f25.trials', riseConfigsF25(w).length >= 1 && !has('E10'), 3, 'f25fb.E10'),
    item('f25.sameSetup', !has('E11') && !has('E12'), 3, `f25fb.${has('E11') ? 'E11' : 'E12'}`),
    item('f25.configs', new Set(decayConfigsF25(w).map((c) => c.split('|')[0])).size >= 2, 2, 'f25fb.configs'),
    item('f25.uncertainty', CALC_WITH_U_F25.every((k) => isNum(C[k].uncertainty)), 2, 'f25fb.uncertainty'),
  ];

  const k = answeredCountF25(nb);
  const notebook = [
    item('f25.traceable', importedF >= 0.9 && !has('E20') ? true : importedF >= 0.5 ? null : false, 3, 'f25fb.E20', { pct: Math.round(importedF * 100) }, importedF),
    item('f25.units', !['E08', 'E09'].some(has) && CALC_FIELDS_F25.every((f) => !!C[f].unit), 2, `f25fb.${['E08', 'E09'].find(has) ?? 'E08'}`),
    item('f25.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f25fb.hypothesis', undefined, 0.6),
    item('f25.mcq', nb.mcq1 === 'source' && nb.mcq2 === 'spark' && nb.mcq3 === 'rl', 2, 'f25fb.mcq'),
    item('f25.questions', k >= 3 ? null : false, 3, 'f25fb.questions', { n: k }, (k / 5) * 0.6),
    item('f25.contrastText', answered(nb.contrastText) ? null : false, 2, 'f25fb.contrastText', undefined, 0.6),
    item('f25.closure', answered(nb.closure) ? null : false, 1, 'f25fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F25_WEIGHTS.safety, safety),
    finalizeComponent('assembly', F25_WEIGHTS.assembly, assembly),
    finalizeComponent('operation', F25_WEIGHTS.operation, operation),
    finalizeComponent('science', F25_WEIGHTS.science, science),
    finalizeComponent('repeat', F25_WEIGHTS.repeat, repeat),
    finalizeComponent('notebook', F25_WEIGHTS.notebook, notebook),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f25.hypothesis', k >= 3 ? 'f25.questions' : '', answered(nb.contrastText) ? 'f25.contrastText' : '', answered(nb.closure) ? 'f25.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF25 = (w: F25World) => ({ configs: decayConfigsF25(w).length, crossings: validCrossingsF25(w).length });
