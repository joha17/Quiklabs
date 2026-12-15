/**
 * Evaluación por evidencia de F29 (§13): seguridad y comprobación inicial 10, montaje 3D y conexión 20, operación directa
 * de controles y medición 20, comparación científica 25, repetibilidad y control de variables 10, libreta y
 * argumentación 15. `evaluateF29` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan
 * con lo que corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente
 * (`ok: null`). Un accidente consumado (una pieza óptica caída) anula solo el componente de seguridad.
 */
import type { F29World, ReadingF29 } from '../../simulation/f29-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f29StageEvidence } from './evidence';
import {
  expectedCalcF29, expectedCritF29, expectedFresnelF29, expectedMirrorF29, expectedReflF29, expectedRefrF29, imageSetF29, reflectSetF29, refractSetF29, setupF29,
} from './expected-results';
import { answered, answeredCountF29, CALC_UNIT_OPTIONS_F29, CALC_WITH_U_F29, isNum, parseNum, type CalcFieldF29, type F29Notebook } from './notebook';

const n = (w: F29World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F29World, id: string | null): ReadingF29 | null => (id ? (w.readings[id] ?? null) : null);
const DEG = Math.PI / 180;

export const F29_WEIGHTS = { safety: 0.1, setup: 0.2, operation: 0.2, science: 0.25, repeat: 0.1, notebook: 0.15 } as const;

/** Escalas de una conversión mal hecha (cm ↔ m, nm ↔ µm ↔ m, ° ↔ rad). */
const WRONG_SCALES = [1000, 0.001, 100, 0.01, 10, 0.1, 1e9, 1e-9, DEG, 1 / DEG];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);

/** Valor de un cálculo llevado a la unidad por defecto según la unidad elegida (cm o °). */
export function calcInBaseF29(nb: F29Notebook, k: CalcFieldF29): number {
  const x = parseNum(nb.calc[k].value);
  const u = nb.calc[k].unit;
  if (u === 'm') return x * 100;
  if (u === 'rad') return x / DEG;
  return x;
}

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF29(w: F29World, nb: F29Notebook): string[] {
  const p = w.params;
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const used = new Map<string, number>();
  const imported = (id: string | null, kind: ReadingF29['kind'], fields: string[]) => {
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
  // Montaje: longitud de onda en nm y corrimiento del polo en cm.
  const s = setupF29(w, nb);
  const lam = p.lamp.lambda[w.lamp.filter === 'none' ? 'green' : w.lamp.filter];
  if (misScaled(s.lambda, lam) || misScaled(s.poleOff, p.bench.poleOff)) add('E09');
  // Reflexión.
  for (const row of nb.reflRows) {
    const i = imported(row.iId, 'angle', [row.thetaI]);
    const r = imported(row.rId, 'angle', [row.thetaR]);
    const e = expectedReflF29(w, row);
    if (i && r && (!e.same || !e.roles)) add('E11');
  }
  // Refracción.
  for (const row of nb.refrRows) {
    const i = imported(row.iId, 'angle', [row.thetaI, row.n]);
    const t = imported(row.tId, 'angle', [row.thetaT, row.n]);
    const e = expectedRefrF29(w, row);
    if (t && e.reflectedAsRefracted) add('E24');
    else if (i && t && !e.same) add('E11');
    const nn = parseNum(row.n);
    if (near(nn, e.nCos, 0.005) && !near(nn, e.n, 0.005)) add('E42');
  }
  // Ángulo crítico.
  const c = nb.critical;
  const cr = imported(c.cId, 'critical', [c.thetaC, c.n]);
  if (!cr && (isNum(c.thetaC) || isNum(c.n))) add('E20');
  if (cr && !Number.isFinite(cr.value)) add('E20');
  // Fresnel.
  const f = nb.fresnel;
  imported(f.i0Id, 'intensity', [f.R, f.T]);
  const ir = imported(f.irId, 'intensity', [f.R]);
  const it = imported(f.itId, 'intensity', [f.T]);
  const ef = expectedFresnelF29(w, f);
  if (ir && it && !ef.same) add('E11');
  // Espejo cóncavo.
  for (const row of nb.mirrorRows) {
    imported(row.oId, 'ruler', [row.dObj]);
    imported(row.mId, 'ruler', [row.dObj, row.dImg]);
    imported(row.sId, 'ruler', [row.dImg]);
    const h = imported(row.hId, 'image', [row.m]);
    const e = expectedMirrorF29(w, nb, row);
    if (h && (!e.same || !e.roles)) add('E11');
    const dob = parseNum(row.dObj);
    if (near(dob, e.dObjIdx, 0.001, 0.02) && !near(dob, e.dObj, 0.001, 0.02)) add('E35');
    else if (misScaled(dob, e.dObj) || misScaled(parseNum(row.f), e.f)) add('E09');
  }
  // Una misma lectura en dos filas (F29-E12).
  for (const k of used.values()) if (k > 1) add('E12');
  // Cálculos: unidad elegida, escala y signos.
  const C = nb.calc;
  for (const k of Object.keys(CALC_UNIT_OPTIONS_F29) as CalcFieldF29[]) if (isNum(C[k].value) && !C[k].unit) add('E08');
  const ec = expectedCalcF29(w, nb);
  const chk = (k: CalcFieldF29, v: number) => {
    const x = calcInBaseF29(nb, k);
    if (misScaled(x, v)) add('E09');
  };
  chk('thetaC', ec.thetaC);
  chk('thetaCPred', ec.thetaCPred);
  chk('f', ec.f);
  chk('R', ec.R);
  const dic = calcInBaseF29(nb, 'diConvex');
  if (Number.isFinite(dic) && dic > 0 && ec.diConvex < 0) add('E34');
  else chk('diConvex', ec.diConvex);
  if (isNum(C.thetaCPred.value) && ec.filterMismatch) add('E28');
  const loss = parseNum(C.loss.value);
  if (Number.isFinite(loss) && Math.abs(loss) < 0.005 && ec.loss > 0.02) add('E46');
  if (nb.mcq1 === 'none') add('E36');
  if (nb.mcq2 === 'real') add('E40');
  // Repeticiones: tres pares de cada tipo y tres filas del espejo válidas.
  const okRefl = nb.reflRows.filter((r) => r.iId && r.rId && expectedReflF29(w, r).same).length;
  const okRefr = nb.refrRows.filter((r) => r.iId && r.tId && expectedRefrF29(w, r).same).length;
  const okMir = nb.mirrorRows.filter((r) => r.hId && expectedMirrorF29(w, nb, r).same).length;
  if ((isNum(C.n.value) && okRefr < 3) || (isNum(C.f.value) && okMir < 3) || (isNum(C.devRefl.value) && okRefl < 3)) add('E10');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF29(nb: F29Notebook): number {
  const c = nb.critical;
  const f = nb.fresnel;
  const cells = [
    ...nb.reflRows.filter((r) => r.iId || r.rId || isNum(r.thetaI) || isNum(r.thetaR)).map((r) => !!r.iId && !!r.rId),
    ...nb.refrRows.filter((r) => r.iId || r.tId || isNum(r.n)).map((r) => !!r.iId && !!r.tId),
    ...(c.cId || isNum(c.thetaC) || isNum(c.n) ? [!!c.cId] : []),
    ...(f.i0Id || f.irId || f.itId || isNum(f.R) || isNum(f.T) ? [!!f.i0Id && !!f.irId && !!f.itId] : []),
    ...nb.mirrorRows.filter((r) => r.oId || r.hId || isNum(r.f)).map((r) => !!r.oId && !!r.mId && !!r.sId && !!r.hId),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF29(w: F29World, nb: F29Notebook): Evaluation {
  const flags = f29StageEvidence(w, nb);
  const issues = notebookIssuesF29(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  const errAt = (insts: string[], codes: string[]) => codes.filter((c) => insts.some((i) => n(w, `inst:${i}:${c}`) > 0));
  const accident = n(w, 'err:E13') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const DET = ['detector01'];
  const DISC = ['platform01'];
  const BENCH = ['bench01', 'screen01'];

  const safety = accident
    ? [item('f29.accident', false, 10, 'f29fb.E13')]
    : [
      item('f29.ppe', flags.ppeReady && ppeErrs === 0, 3, 'f29fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      item('f29.inspected', flags.instrumentsInspected, 2, 'f29fb.inspected'),
      item('f29.eyes', !err('E33', 'E18').length, 3, `f29fb.${err('E33', 'E18')[0] ?? 'eyes'}`),
      item('f29.closed', flags.stationClosed && !err('E19').length, 2, `f29fb.${err('E19').length ? 'E19' : 'closed'}`),
    ];

  const exe = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f29.${key}`, gate && e.length === 0, max, `f29fb.${e[0] ?? key}`);
  };
  const setup = [
    exe(['E31', 'E22', 'E41'], 'alignment', 5, flags.aligned),
    exe(['E14', 'E39', 'E44'], 'constraints', 4, flags.reflected),
    exe(['E16', 'E15', 'E32', 'E29'], 'fits', 3, flags.images),
    exe(['E23', 'E37', 'E45'], 'beamPath', 4, flags.refracted),
    exe(['E17'], 'bench', 2, flags.images),
    exe(['E43'], 'orientation', 2, flags.refracted),
  ];

  const inst = (insts: string[], codes: string[], key: string, max: number, gate = true) => {
    const e = errAt(insts, codes);
    return item(`f29.${key}`, gate && e.length === 0, max, `f29fb.${e[0] ?? key}`);
  };
  const operation = [
    inst(DET, ['E01', 'E02', 'E04'], 'detector', 4, flags.aligned),
    inst(DET, ['E03', 'E07', 'E05'], 'zero', 4, flags.refracted),
    inst([...DISC, ...DET, ...BENCH], ['E06'], 'stable', 3, flags.images),
    inst([...DISC, ...BENCH], ['E30', 'E21'], 'reading', 4, flags.reflected),
    exe(['E25', 'E38'], 'beams', 3, flags.refracted),
    exe(['E26', 'E27'], 'images', 2, flags.images),
  ];

  const ec = expectedCalcF29(w, nb);
  const C = nb.calc;
  const reflOk = nb.reflRows.filter((r) => r.iId && r.rId).length >= 3;
  const refrOk = nb.refrRows.every((r) => !r.tId || close(r.n, expectedRefrF29(w, r).n, 0.005)) && nb.refrRows.filter((r) => r.tId).length >= 3;
  const cr = expectedCritF29(w, nb.critical);
  const fr = expectedFresnelF29(w, nb.fresnel);
  const mirOk = nb.mirrorRows.filter((r) => r.hId).length >= 3 && nb.mirrorRows.every((r) => {
    if (!r.hId) return true;
    const e = expectedMirrorF29(w, nb, r);
    return close(r.dObj, e.dObj, 0.003, 0.05) && close(r.dImg, e.dImg, 0.003, 0.05) && close(r.f, e.f, 0.01) && close(r.m, e.m, 0.02, 0.01);
  });
  const calcOk = (k: CalcFieldF29, v: number, rel: number, abs = 0) => Number.isFinite(calcInBaseF29(nb, k)) && near(calcInBaseF29(nb, k), v, rel, abs);
  const science = [
    item('f29.reflection', reflOk && calcOk('devRefl', ec.devRefl, 0.05, 0.1), 3, 'f29fb.reflection'),
    item('f29.snell', refrOk && calcOk('n', ec.n, 0.005) && !['E24', 'E42'].some(has), 5, `f29fb.${['E24', 'E42'].find(has) ?? 'snell'}`),
    item('f29.critical', close(nb.critical.n, cr.n, 0.005) && calcOk('thetaC', ec.thetaC, 0.002, 0.01) && calcOk('thetaCPred', ec.thetaCPred, 0.005) && calcOk('nFromC', ec.nFromC, 0.005)
      && !['E28', 'E20'].some(has), 4, `f29fb.${['E28', 'E20'].find(has) ?? 'critical'}`),
    item('f29.fresnel', close(nb.fresnel.R, fr.R, 0.02, 0.002) && close(nb.fresnel.T, fr.T, 0.01, 0.002) && calcOk('loss', ec.loss, 0.1, 0.005) && !has('E46'), 4,
      `f29fb.${has('E46') ? 'E46' : 'fresnel'}`),
    item('f29.mirror', mirOk && calcOk('f', ec.f, 0.01) && calcOk('R', ec.R, 0.01) && !has('E35'), 5, `f29fb.${has('E35') ? 'E35' : 'mirror'}`),
    item('f29.convex', calcOk('diConvex', ec.diConvex, 0.02) && !has('E34'), 2, `f29fb.${has('E34') ? 'E34' : 'convex'}`),
    item('f29.uncertainty', CALC_WITH_U_F29.every((k) => isNum(C[k].uncertainty)), 2, 'f29fb.uncertainty'),
  ];

  const importedF = importedFractionF29(nb);
  const repeat = [
    item('f29.traceable', importedF >= 0.9 && !has('E20') ? true : importedF >= 0.5 ? null : false, 3, 'f29fb.E20', { pct: Math.round(importedF * 100) }, importedF),
    item('f29.repeats', reflectSetF29(w).length >= 3 && refractSetF29(w).length >= 3 && imageSetF29(w).length >= 3 && !has('E10'), 3, 'f29fb.E10'),
    item('f29.sameSetup', !['E11', 'E12'].some(has), 2, `f29fb.${['E11', 'E12'].find(has) ?? 'E11'}`),
    item('f29.units', !['E08', 'E09'].some(has), 2, `f29fb.${['E08', 'E09'].find(has) ?? 'E09'}`),
  ];

  const k = answeredCountF29(nb);
  const notebook = [
    item('f29.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f29fb.hypothesis', undefined, 0.6),
    item('f29.mcq', nb.mcq1 === 'both' && nb.mcq2 === 'virtual', 2, `f29fb.${has('E36') ? 'E36' : has('E40') ? 'E40' : 'mcq'}`),
    item('f29.questions', k >= 4 ? null : false, 5, 'f29fb.questions', { n: k }, (k / 5) * 0.6),
    item('f29.contrastText', answered(nb.contrastText) ? null : false, 3, 'f29fb.contrastText', undefined, 0.6),
    item('f29.closure', answered(nb.closure) ? null : false, 3, 'f29fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F29_WEIGHTS.safety, safety),
    finalizeComponent('setup', F29_WEIGHTS.setup, setup),
    finalizeComponent('operation', F29_WEIGHTS.operation, operation),
    finalizeComponent('science', F29_WEIGHTS.science, science),
    finalizeComponent('repeat', F29_WEIGHTS.repeat, repeat),
    finalizeComponent('notebook', F29_WEIGHTS.notebook, notebook),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = [
    'f29.hypothesis', k >= 4 ? 'f29.questions' : '', answered(nb.contrastText) ? 'f29.contrastText' : '', answered(nb.closure) ? 'f29.closure' : '',
    w.params.calibration.detector === 'pending' ? 'f29.detectorUncertified' : '',
  ].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF29 = (w: F29World) => ({ reflect: reflectSetF29(w).length, refract: refractSetF29(w).length, images: imageSetF29(w).length });
