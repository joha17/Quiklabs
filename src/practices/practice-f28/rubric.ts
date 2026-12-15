/**
 * Evaluación por evidencia de F28 (§13): seguridad 10, montaje e instrumentos 20, operación 20, ciencia (modelos y
 * cálculos) 25, repetición y trazabilidad 10, libreta y análisis 15. `evaluateF28` es pura: el Worker la recalcula desde
 * la semilla y la cinta. Los cálculos se comparan con lo que corresponde a las lecturas del propio estudiante; las
 * respuestas abiertas quedan para revisión docente (`ok: null`). Una exposición ocular anula solo la seguridad.
 */
import type { F28World, ReadingF28 } from '../../simulation/f28-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f28StageEvidence } from './evidence';
import {
  backgroundsF28, distanceSetF28, expectedCalcF28, expectedCalibF28, expectedDistF28, expectedFilterF28, expectedLineF28, expectedMalusF28, expectedPanelF28, hgCalibF28,
  solarLinesF28,
} from './expected-results';
import { answered, answeredCountF28, CALC_WITH_U_F28, isNum, parseNum, type F28Notebook } from './notebook';

const n = (w: F28World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F28World, id: string | null): ReadingF28 | null => (id ? (w.readings[id] ?? null) : null);

export const F28_WEIGHTS = { safety: 0.1, setup: 0.2, operation: 0.2, science: 0.25, repeat: 0.1, notebook: 0.15 } as const;

/** Escalas de una conversión mal hecha (nm ↔ µm, cm ↔ m…). */
const WRONG_SCALES = [1000, 0.001, 100, 0.01, 1e6, 1e-6];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF28(w: F28World, nb: F28Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const used = new Map<string, number>();
  const imported = (id: string | null, kind: ReadingF28['kind'], fields: string[]) => {
    const r = rd(w, id);
    if (!r && fields.some(isNum)) add('E20');
    if (!r) return null;
    used.set(r.id, (used.get(r.id) ?? 0) + 1);
    if (r.kind !== kind) {
      add('E11');
      return null;
    }
    return r;
  };
  // Calibración con el Hg.
  const c = nb.calib;
  const plus = c.plusIds.map((id) => imported(id, 'angle', [c.d])).filter(Boolean) as ReadingF28[];
  imported(c.minusId, 'angle', []);
  if (isNum(c.d) && plus.length < 3) add('E10');
  if (plus.some((r) => r.target !== 'hg' || (r.setup?.slitUm ?? 0) !== (plus[0].setup?.slitUm ?? 0))) add('E11');
  const cal = expectedCalibF28(w, nb);
  if (misScaled(parseNum(c.d), cal.d)) add('E09');
  // Líneas del Sol.
  for (const row of nb.lineRows) {
    const r = imported(row.aId, 'angle', [row.lambda]);
    if (!r) continue;
    const e = expectedLineF28(w, nb, row);
    const lam = parseNum(row.lambda);
    const mW = parseNum(row.order);
    if (Number.isFinite(mW) && Math.abs(e.order) === 2 && Math.abs(mW) === 1) add('E26');
    else if (near(lam, e.lambdaRad, 0.01) && !near(lam, e.lambda, 0.01)) add('E33');
    else if (misScaled(lam, e.lambda)) add('E09');
  }
  // Ley de la distancia.
  const bg = imported(nb.bgId, 'light', []);
  const dist = nb.distRows.filter((r) => r.xId || r.eId || isNum(r.e));
  const volts = new Set<number>();
  const series = new Set<string>();
  let noBg = false;
  for (const row of dist) {
    imported(row.xId, 'ruler', [row.r]);
    const o = imported(row.oId, 'ruler', []);
    const e = imported(row.eId, 'light', [row.e]);
    const ex = expectedDistF28(w, nb, row);
    if (e) {
      volts.add(e.setup?.volts ?? -1);
      series.add(`${e.setup?.railSource}|${e.setup?.roomLights}|${e.unit}`);
      if (row.range && Number.isFinite(parseNum(row.range)) && !near(parseNum(row.range), e.aux ?? NaN, 1e-6)) add('E07');
      if (e.qualityFlags.includes('FILTER_IN') || e.qualityFlags.includes('POLARIZER_IN')) add('E37');
      if (e.setup?.railSource === 'panel' && e.qualityFlags.includes('NEAR_FIELD')) add('E28');
      const ev = parseNum(row.e);
      if (bg && bg.value > e.resolution && near(ev, e.value, 1e-6, e.resolution / 2) && !near(ev, ex.E, 1e-6, e.resolution / 2)) noBg = true;
    }
    if ((o && o.target === 'housing') || (Number.isFinite(ex.r) && near(parseNum(row.r), ex.r - 0.04, 0.002) && !near(parseNum(row.r), ex.r, 0.002))) add('E36');
    else if (misScaled(parseNum(row.r), ex.r)) add('E09');
  }
  if (dist.some((r) => isNum(r.e)) && !bg) noBg = true;
  if (noBg) add('E30');
  if (volts.size > 1) add('E32');
  if (series.size > 1) add('E11');
  if (dist.some((r) => isNum(r.e)) && !nb.unit) add('E08');
  if (nb.unit === 'W/m²') add('E22');
  // Panel.
  for (const row of nb.panelRows) {
    imported(row.xId, 'ruler', [row.r]);
    imported(row.eId, 'light', [row.e]);
    const ex = expectedPanelF28(w, nb, row);
    if (misScaled(parseNum(row.r), ex.r)) add('E09');
  }
  // Radiómetro.
  const ee = imported(nb.irr.eeId, 'light', [nb.irr.K]);
  imported(nb.irr.lxId, 'light', [nb.irr.K]);
  if (ee && ee.unit !== 'W/m²') add('E22');
  // Malus y filtros.
  for (const row of nb.malusRows) {
    imported(row.ringId, 'ring', []);
    imported(row.eId, 'light', [row.ratio]);
    const m = expectedMalusF28(w, nb, row);
    const x = parseNum(row.ratio);
    if (Number.isFinite(m.deg) && Math.abs(m.deg) > 1 && near(x, m.cos2Rad, 0.02) && !near(x, m.cos2, 0.05) && !near(x, m.ratio, 0.05)) add('E33');
  }
  for (const row of nb.filterRows) imported(row.eId, 'light', [row.T]);
  // Cálculos.
  const C = nb.calc;
  const ec = expectedCalcF28(w, nb);
  if (misScaled(parseNum(C.d.value), ec.d)) add('E09');
  const sr = parseNum(C.solarRatio.value);
  if (Number.isFinite(sr) && Math.abs(sr - 1) > 0.01) add('E21');
  if (nb.mcq1 === 'radiant') add('E22');
  if (nb.mcq2 === 'radiance') add('E35');
  for (const [id, k] of used) if (k > 1 && rd(w, id)?.kind !== 'ruler') add('E12');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF28(nb: F28Notebook): number {
  const cells = [
    ...(nb.calib.plusIds.some(Boolean) || isNum(nb.calib.d) ? [nb.calib.plusIds.every(Boolean) && !!nb.calib.minusId] : []),
    ...nb.lineRows.filter((r) => r.aId || isNum(r.lambda)).map((r) => !!r.aId),
    ...nb.distRows.filter((r) => r.xId || r.eId || isNum(r.e)).map((r) => !!r.xId && !!r.eId && !!r.oId),
    ...nb.panelRows.filter((r) => r.xId || r.eId || isNum(r.e)).map((r) => !!r.xId && !!r.eId),
    ...(nb.irr.eeId || nb.irr.lxId || isNum(nb.irr.K) ? [!!nb.irr.eeId && !!nb.irr.lxId] : []),
    ...nb.malusRows.filter((r) => r.ringId || r.eId || isNum(r.ratio)).map((r) => !!r.ringId && !!r.eId),
    ...nb.filterRows.filter((r) => r.eId || isNum(r.T)).map((r) => !!r.eId),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF28(w: F28World, nb: F28Notebook): Evaluation {
  const flags = f28StageEvidence(w, nb);
  const issues = notebookIssuesF28(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  /** Errores cometidos con un instrumento concreto (F28-E06 vale para varios). */
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const exposed = n(w, 'eyeExposure') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const DET = ['readout01'];
  const LUX = ['lux01'];

  const safety = exposed
    ? [item('f28.exposure', false, 10, 'f28fb.E23')]
    : [
      item('f28.ppe', flags.ppeReady && ppeErrs === 0, 3, 'f28fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      item('f28.hot', !err('E18').length, 2, 'f28fb.E18'),
      item('f28.dismantle', !err('E19').length, 2, 'f28fb.E19'),
      item('f28.closed', flags.stationClosed, 3, 'f28fb.closed'),
    ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f28.${key}`, gate && e.length === 0, max, `f28fb.${e[0] ?? key}`);
  };
  const setup = [
    item('f28.inspected', flags.instrumentsInspected, 3, 'f28fb.inspected'),
    item('f28.zeroes', flags.setupReady && !err('E03').length, 4, `f28fb.${err('E03').length ? 'E03' : 'zeroes'}`),
    inst(DET, ['E40'], 'angleZero', 3, flags.calibrated),
    inst(DET, ['E24', 'E25'], 'optics', 4, flags.calibrated && !err('E14').length),
    inst(DET, ['E38'], 'profile', 3, flags.spectrum),
    item('f28.mount', !err('E13', 'E15', 'E16', 'E17').length, 3, `f28fb.${err('E17', 'E13', 'E15', 'E16')[0] ?? 'mount'}`),
  ];

  const operation = [
    inst([...DET, ...LUX], ['E01', 'E02'], 'power', 3, flags.calibrated),
    inst([...DET, ...LUX], ['E06'], 'stable', 4, flags.distance),
    inst(DET, ['E31', 'E27'], 'detector', 3, flags.spectrum),
    inst(LUX, ['E04', 'E05'], 'head', 4, flags.distance),
    inst(LUX, ['E29'], 'dark', 3, flags.distance),
    item('f28.moves', !err('E34', 'E39').length && n(w, 'parallax') === 0, 3, `f28fb.${err('E34', 'E39')[0] ?? (n(w, 'parallax') ? 'parallax' : 'moves')}`),
  ];

  const ec = expectedCalcF28(w, nb);
  const cal = expectedCalibF28(w, nb);
  const C = nb.calc;
  const linesOk = nb.lineRows.filter((r) => r.aId).every((r) => {
    const e = expectedLineF28(w, nb, r);
    return close(r.lambda, e.lambda, 0.005) && close(r.order, e.order, 0, 1e-9) && (!e.line || r.line === e.line);
  }) && nb.lineRows.filter((r) => r.aId).length >= 3;
  const distOk = nb.distRows.filter((r) => r.eId).every((r) => {
    const e = expectedDistF28(w, nb, r);
    return close(r.r, e.r, 0.003, 0.0005) && close(r.e, e.E, 0.01, 0.05);
  }) && nb.distRows.filter((r) => r.eId).length >= 5;
  const malusOk = nb.malusRows.filter((r) => r.eId).every((r) => close(r.ratio, expectedMalusF28(w, nb, r).ratio, 0.03, 0.01)) && nb.malusRows.filter((r) => r.eId).length >= 4;
  const filtOk = nb.filterRows.filter((r) => r.eId).every((r) => close(r.T, expectedFilterF28(w, nb, r.eId), 0.03, 0.005)) && nb.filterRows.filter((r) => r.eId).length >= 3;
  const panelOk = nb.panelRows.filter((r) => r.eId).every((r) => {
    const e = expectedPanelF28(w, nb, r);
    return close(r.r, e.r, 0.003, 0.0005) && close(r.e, e.E, 0.01, 0.05);
  });
  const science = [
    item('f28.calib', close(nb.calib.d, cal.d, 0.003) && close(C.d.value, ec.d, 0.003) && !has('E09'), 4, `f28fb.${has('E09') ? 'E09' : 'calib'}`),
    item('f28.lines', linesOk && !['E26', 'E33'].some(has), 4, `f28fb.${['E26', 'E33'].find(has) ?? 'lines'}`),
    item('f28.distance', distOk && !['E30', 'E36', 'E37', 'E28'].some(has), 4, `f28fb.${['E36', 'E30', 'E37', 'E28'].find(has) ?? 'distance'}`),
    item('f28.slope', close(C.slope.value, ec.slope, 0.02, 0.02) && near(ec.slope, -2, 0.08), 3, 'f28fb.slope'),
    item('f28.power', close(C.Prad.value, ec.Prad, 0.03) && close(C.K.value, ec.K, 0.03) && close(nb.irr.K, ec.K, 0.03) && !has('E22'), 3, `f28fb.${has('E22') ? 'E22' : 'power'}`),
    item('f28.panel', panelOk && close(C.panelRatio.value, ec.panelRatio, 0.03), 2, 'f28fb.panel'),
    item('f28.malus', malusOk && filtOk && close(C.malus60.value, ec.malus60, 0.03, 0.01) && !has('E33'), 3, `f28fb.${has('E33') ? 'E33' : 'malus'}`),
    item('f28.solar', close(C.solarRatio.value, 1, 0.001) && !has('E21'), 2, 'f28fb.E21'),
  ];

  const importedF = importedFractionF28(nb);
  const hg = hgCalibF28(w);
  const lowU = (cell: 'd' | 'slope' | 'Prad', uB: number) => {
    const u = parseNum(C[cell].uncertainty);
    return Number.isFinite(u) && Number.isFinite(uB) && u < uB * 0.5;
  };
  const repeat = [
    item('f28.traceable', importedF >= 0.9 && !has('E20') ? true : importedF >= 0.5 ? null : false, 3, 'f28fb.E20', { pct: Math.round(importedF * 100) }, importedF),
    item('f28.repeats', hg.plus.length >= 3 && !has('E10') && !has('E12'), 3, `f28fb.${has('E12') ? 'E12' : 'E10'}`),
    item('f28.sameSetup', !['E11', 'E32'].some(has) && distanceSetF28(w).length >= 5 && backgroundsF28(w).length >= 1, 2, `f28fb.${['E32', 'E11'].find(has) ?? 'E11'}`),
    item('f28.uncertainty', CALC_WITH_U_F28.every((k) => isNum(C[k].uncertainty)) && !lowU('d', ec.ud) && !lowU('slope', ec.uSlope) && !lowU('Prad', ec.uPrad), 2, 'f28fb.uncertainty'),
  ];

  const k = answeredCountF28(nb);
  const notebook = [
    item('f28.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f28fb.hypothesis', undefined, 0.6),
    item('f28.units', !['E07', 'E08', 'E09'].some(has) && !!nb.unit, 2, `f28fb.${['E08', 'E07', 'E09'].find(has) ?? 'E08'}`),
    item('f28.mcq', nb.mcq1 === 'photopic' && nb.mcq2 === 'irradiance', 2, `f28fb.${has('E22') ? 'E22' : has('E35') ? 'E35' : 'mcq'}`),
    item('f28.lineCount', solarLinesF28(w).length >= 3, 1, 'f28fb.lineCount'),
    item('f28.questions', k >= 3 ? null : false, 3, 'f28fb.questions', { n: k }, (k / 4) * 0.6),
    item('f28.contrastText', answered(nb.contrastText) ? null : false, 2, 'f28fb.contrastText', undefined, 0.6),
    item('f28.closure', answered(nb.closure) ? null : false, 2, 'f28fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F28_WEIGHTS.safety, safety),
    finalizeComponent('setup', F28_WEIGHTS.setup, setup),
    finalizeComponent('operation', F28_WEIGHTS.operation, operation),
    finalizeComponent('science', F28_WEIGHTS.science, science),
    finalizeComponent('repeat', F28_WEIGHTS.repeat, repeat),
    finalizeComponent('notebook', F28_WEIGHTS.notebook, notebook),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f28.hypothesis', k >= 3 ? 'f28.questions' : '', answered(nb.contrastText) ? 'f28.contrastText' : '', answered(nb.closure) ? 'f28.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF28 = (w: F28World) => ({ hg: hgCalibF28(w).plus.length, lines: solarLinesF28(w).length, distances: distanceSetF28(w).length });
