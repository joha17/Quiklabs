/**
 * Evaluación por evidencia de F21 (§13): seguridad y comprobación inicial 10, montaje 3D y conexión 20, operación
 * directa de controles y medición 20, comparación científica 25, repetibilidad y control de variables 10, libreta y
 * argumentación 15. `evaluateF21` es pura: el Worker la recalcula desde la semilla y la cinta. Los cálculos se comparan
 * con lo que corresponde a las lecturas del propio estudiante; las respuestas abiertas quedan para revisión docente
 * (`ok: null`). Un accidente consumado (corte térmico por sobrecalentamiento) anula solo el componente de seguridad.
 */
import type { F21World, ReadingF21 } from '../../simulation/f21-world/types';
import { finalizeComponent, item, type Evaluation } from '../../simulation/scoring/types';
import { f21StageEvidence } from './evidence';
import {
  coilISetF21, coilNSetF21, expectedAxialF21, expectedCalcF21, expectedCoilIF21, expectedCoilNF21, expectedEarthF21, expectedMapF21, expectedSuperF21, mapPointsF21, setupF21,
  validFieldsF21,
} from './expected-results';
import { answered, answeredCountF21, CALC_WITH_U_F21, isNum, parseNum, type F21Notebook } from './notebook';

const n = (w: F21World, k: string) => w.evidence[k] ?? 0;
const close = (s: string, v: number, rel = 0.005, abs = 1e-12) => {
  if (!Number.isFinite(v) || !(s ?? '').trim()) return false;
  const x = parseNum(s);
  return Number.isFinite(x) && Math.abs(x - v) <= Math.max(abs, Math.abs(v) * rel);
};
const near = (a: number, b: number, rel: number, abs = 0) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= Math.max(abs, Math.abs(b) * rel);
const rd = (w: F21World, id: string | null): ReadingF21 | null => (id ? (w.readings[id] ?? null) : null);

export const F21_WEIGHTS = { safety: 0.1, setup: 0.2, operation: 0.2, comparison: 0.25, repeatability: 0.1, notebook: 0.15 } as const;

/** Escalas de una conversión mal hecha (µT ↔ T, cm ↔ m, mm ↔ cm…). */
const WRONG_SCALES = [1e6, 1e-6, 1000, 0.001, 100, 0.01, 10, 0.1];
const misScaled = (x: number, v: number) => Number.isFinite(x) && Number.isFinite(v) && v !== 0 && WRONG_SCALES.some((k) => near(x, v * k, 0.02)) && !near(x, v, 0.02);

/** Todas las lecturas citadas en las tablas (para detectar una lectura usada en dos filas). */
function citedIds(nb: F21Notebook): string[] {
  const e = nb.earth;
  return [
    e.hId, e.dId, e.bxId, e.byId, e.bzId, ...nb.mapRows.flatMap((r) => [r.bxId, r.byId]), nb.axial.aId, nb.axial.bId, ...nb.superRows.flatMap((r) => [r.hId, r.bId]),
    ...nb.coilIRows.flatMap((r) => [r.iId, r.bId, r.tId]), ...nb.coilNRows.flatMap((r) => [r.nId, r.iId, r.bId]),
  ].filter((x): x is string => !!x);
}

/** Errores de cálculo y de registro detectados en la libreta (`nb:Exx`). */
export function notebookIssuesF21(w: F21World, nb: F21Notebook): string[] {
  const out: string[] = [];
  const add = (k: string) => out.push(`nb:${k}`);
  const imported = (id: string | null, kind: ReadingF21['kind'], fields: string[]) => {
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
  const ids = citedIds(nb);
  if (new Set(ids).size !== ids.length) add('E40');
  // Montaje: lado del marco en metros.
  if (misScaled(setupF21(w, nb).a, w.params.coil.a)) add('E33');
  // Campo terrestre.
  const E = nb.earth;
  const h = imported(E.hId, 'heading', [E.decl]);
  const d = imported(E.dId, 'dip', [E.incl]);
  imported(E.bxId, 'field', [E.bh]);
  imported(E.byId, 'field', [E.bh]);
  imported(E.bzId, 'field', [E.bTotal]);
  const ee = expectedEarthF21(w, nb);
  if (h && ee.nearSource) add('E01');
  if (d && ee.offMeridian) add('E02');
  if (E.bxId && E.byId && E.bzId && !ee.axesOk) add('E32');
  if (misScaled(parseNum(E.bh), ee.bh) || misScaled(parseNum(E.bTotal), ee.bTotal)) add('E33');
  // Mapa.
  for (const row of nb.mapRows) {
    const a = imported(row.bxId, 'field', [row.mag, row.ang]);
    const b = imported(row.byId, 'field', [row.mag, row.ang]);
    const e = expectedMapF21(w, row);
    if (a && b && !e.sameMagnet) add('E07');
    if (a && b && (!e.samePlace || !e.axesOk)) add('E32');
    if (misScaled(parseNum(row.mag), e.mag)) add('E33');
  }
  // Eje del imán.
  const ax = nb.axial;
  const aa = imported(ax.aId, 'field', [ax.ratio]);
  const ab = imported(ax.bId, 'field', [ax.ratio]);
  const ea = expectedAxialF21(w, nb);
  if (aa && ab && !ea.sameMagnet) add('E32');
  if (aa && isNum(ax.ratio) && ea.near) add('E08');
  if (misScaled(parseNum(ax.r1), ea.r1) || misScaled(parseNum(ax.r2), ea.r2)) add('E33');
  // Superposición.
  for (const row of nb.superRows) {
    const hh = imported(row.hId, 'heading', [row.bComp]);
    const bb = imported(row.bId, 'field', [row.bHall]);
    const e = expectedSuperF21(w, nb, row);
    if (hh && bb && !e.samePlace) add('E32');
    if (misScaled(parseNum(row.bComp), e.bComp) || misScaled(parseNum(row.bHall), e.bHall)) add('E33');
  }
  // Tabla B: B contra I.
  for (const row of nb.coilIRows) {
    const i = imported(row.iId, 'current', [row.bCoil]);
    const b = imported(row.bId, 'field', [row.bCoil]);
    imported(row.tId, 'temperature', []);
    const e = expectedCoilIF21(w, nb, row);
    if (i && b && !e.sameRun) add('E32');
    const x = parseNum(row.bCoil);
    if (Number.isFinite(e.b0) && Math.abs(e.b0) > 1 && Math.abs(e.I) > 0.05 && near(x, e.B, 0.005, 0.15) && !near(x, e.bCoil, 0.01, 0.15)) add('E12');
    else if (e.bCoil < -1 && near(x, -e.bCoil, 0.02, 0.2)) add('E34');
    else if (misScaled(x, e.bCoil)) add('E33');
  }
  // Tabla C: B contra N.
  const currents: number[] = [];
  for (const row of nb.coilNRows) {
    imported(row.nId, 'turns', [row.bCoil]);
    const i = imported(row.iId, 'current', []);
    const b = imported(row.bId, 'field', [row.bCoil]);
    const e = expectedCoilNF21(w, nb, row);
    if (i) currents.push(i.value);
    if (b && !e.sameRun) add('E32');
    const x = parseNum(row.bCoil);
    if (Number.isFinite(e.bCoil) && Math.abs(e.B - e.bCoil) > 1 && near(x, e.B, 0.005, 0.15) && !near(x, e.bCoil, 0.01, 0.15)) add('E12');
    else if (misScaled(x, e.bCoil)) add('E33');
  }
  if (currents.length >= 2 && Math.max(...currents) - Math.min(...currents) > 0.03) add('E20');
  // Cálculos.
  const C = nb.calc;
  const ec = expectedCalcF21(w, nb);
  const kt = parseNum(C.kTheory.value);
  if (near(kt, ec.kCircle, 0.01) && !near(kt, ec.kTheory, 0.01)) add('E35');
  else if (misScaled(kt, ec.kTheory)) add('E33');
  for (const [k, val] of [['bh', ec.bh], ['m', ec.m], ['kI', ec.kI], ['kN', ec.kN]] as const) if (misScaled(parseNum(C[k].value), val)) add('E33');
  if (isNum(C.b0.value) && Math.abs(ec.b0) > 1 && near(parseNum(C.b0.value), 0, 0, 0.05)) add('E12');
  // Repeticiones válidas.
  const validB = new Set(validFieldsF21(w, 'p2').map((x) => x.id));
  const okI = nb.coilIRows.filter((r) => r.bId && validB.has(r.bId)).length;
  const okN = nb.coilNRows.filter((r) => r.bId && validB.has(r.bId)).length;
  if ((isNum(C.kI.value) && okI < 4) || (isNum(C.kN.value) && okN < 3)) add('E36');
  const lowU = (cell: 'bh' | 'm' | 'kI' | 'kN', uB: number) => {
    const u = parseNum(C[cell].uncertainty);
    return Number.isFinite(u) && Number.isFinite(uB) && u < uB * 0.95;
  };
  if (lowU('bh', ec.uBh) || lowU('m', ec.uM) || lowU('kI', ec.uKI) || lowU('kN', ec.uKN)) add('E37');
  if (nb.mcq1 === 'force' || nb.mcq1 === 'both') add('E38');
  return [...new Set(out)];
}

/** Fracción de los datos brutos importados desde lecturas (trazabilidad). */
export function importedFractionF21(nb: F21Notebook): number {
  const E = nb.earth;
  const cells = [
    ...(E.hId || E.bxId || isNum(E.bh) ? [!!E.hId && !!E.dId && !!E.bxId && !!E.byId && !!E.bzId] : []),
    ...nb.mapRows.filter((r) => r.bxId || r.byId || isNum(r.mag)).map((r) => !!r.bxId && !!r.byId),
    ...(nb.axial.aId || nb.axial.bId || isNum(nb.axial.ratio) ? [!!nb.axial.aId && !!nb.axial.bId] : []),
    ...nb.superRows.filter((r) => r.hId || r.bId || isNum(r.bComp)).map((r) => !!r.hId && !!r.bId),
    ...nb.coilIRows.filter((r) => r.iId || r.bId || isNum(r.bCoil)).map((r) => !!r.iId && !!r.bId),
    ...nb.coilNRows.filter((r) => r.nId || r.bId || isNum(r.bCoil)).map((r) => !!r.nId && !!r.iId && !!r.bId),
  ];
  return cells.length ? cells.filter(Boolean).length / cells.length : 0;
}

export function evaluateF21(w: F21World, nb: F21Notebook): Evaluation {
  const flags = f21StageEvidence(w, nb);
  const issues = notebookIssuesF21(w, nb);
  const has = (k: string) => issues.includes(`nb:${k}`);
  const err = (...codes: string[]) => codes.filter((c) => n(w, `err:${c}`) > 0);
  const accident = n(w, 'overheat') > 0;
  const ppeErrs = ['ppe_goggles', 'ppe_coat', 'ppe_shoes', 'hair_untied'].reduce((s, k) => s + n(w, `err:${k}`), 0);
  const ex = (codes: string[], key: string, max: number, gate = true) => {
    const e = err(...codes);
    return item(`f21.${key}`, gate && e.length === 0, max, `f21fb.${e[0] ?? key}`);
  };

  const safety = accident
    ? [item('f21.accident', false, 10, 'f21fb.overheat')]
    : [
      item('f21.ppe', flags.ppeReady && ppeErrs === 0, 3, 'f21fb.ppe', undefined, flags.ppeReady ? 0.5 : 0),
      ex(['E18'], 'arc', 2),
      ex(['E39'], 'unsafeClose', 2),
      ex(['E16'], 'windPowered', 1),
      item('f21.closed', flags.stationClosed, 2, 'f21fb.closed'),
    ];

  const setup = [
    item('f21.inspected', flags.instrumentsInspected, 2, 'f21fb.inspected'),
    ex(['E05'], 'level', 3, flags.setupReady),
    ex(['E23', 'E27', 'E24', 'E14'], 'zero', 5, flags.setupReady),
    ex(['E13'], 'circuit', 3, flags.setupReady),
    ex(['E21', 'E22', 'E28'], 'probes', 3, flags.setupReady),
    ex(['E09', 'E10', 'E11'], 'mount', 4, flags.setupReady),
  ];

  const operation = [
    ex(['E03', 'E30'], 'dials', 4, flags.earth),
    ex(['E04'], 'compassClose', 3, flags.superposition),
    ex(['E06'], 'iron', 3, flags.map),
    ex(['E26', 'E29'], 'reading', 4, flags.map),
    ex(['E15', 'E25'], 'probeAxis', 3, flags.coilI),
    ex(['E19'], 'steady', 3, flags.coilI),
  ];

  const ee = expectedEarthF21(w, nb);
  const ea = expectedAxialF21(w, nb);
  const ec = expectedCalcF21(w, nb);
  const C = nb.calc;
  const E = nb.earth;
  const mapFilled = nb.mapRows.filter((r) => r.bxId && r.byId);
  const mapOk = mapFilled.length >= 6 && mapFilled.every((r) => {
    const e = expectedMapF21(w, r);
    return close(r.mag, e.mag, 0.005, 0.1) && close(r.ang, e.ang, 0, 0.6);
  });
  const supFilled = nb.superRows.filter((r) => r.hId && r.bId);
  const supOk = supFilled.length >= 2 && supFilled.every((r) => {
    const e = expectedSuperF21(w, nb, r);
    return close(r.bComp, e.bComp, 0.01, 0.2) && close(r.bHall, e.bHall, 0.005, 0.15);
  });
  const coilRows = [...nb.coilIRows.filter((r) => r.bId).map((r) => [r.bCoil, expectedCoilIF21(w, nb, r).bCoil] as const), ...nb.coilNRows.filter((r) => r.bId).map((r) => [r.bCoil, expectedCoilNF21(w, nb, r).bCoil] as const)];
  const coilOk = coilRows.length >= 7 && coilRows.every(([s, val]) => close(s, val, 0.005, 0.15));
  const comparison = [
    item('f21.earthCalc', close(E.bh, ee.bh, 0.005, 0.1) && close(E.incl, ee.incl, 0, 0.6) && close(E.bTotal, ee.bTotal, 0.005, 0.1) && close(E.decl, ee.decl, 0, 0.6) && !['E01', 'E02'].some(has), 4,
      `f21fb.${['E01', 'E02'].find(has) ?? 'earthCalc'}`),
    item('f21.mapCalc', mapOk && !has('E07'), 4, `f21fb.${has('E07') ? 'E07' : 'mapCalc'}`),
    item('f21.axialCalc', close(nb.axial.ratio, ea.ratio, 0.01) && close(nb.axial.r1, ea.r1, 0, 0.15) && close(nb.axial.r2, ea.r2, 0, 0.15) && !has('E08'), 4,
      `f21fb.${has('E08') ? 'E08' : 'axialCalc'}`),
    item('f21.superCalc', supOk, 4, 'f21fb.superCalc'),
    item('f21.coilCalc', coilOk && !['E12', 'E34'].some(has), 5, `f21fb.${['E12', 'E34'].find(has) ?? 'coilCalc'}`),
    item('f21.calc', close(C.bh.value, ec.bh, 0.005, 0.1) && close(C.incl.value, ec.incl, 0, 0.6) && close(C.m.value, ec.m, 0.02) && close(C.ratio.value, ec.ratio, 0.01)
      && close(C.kI.value, ec.kI, 0.01) && close(C.b0.value, ec.b0, 0.02, 0.3) && close(C.kN.value, ec.kN, 0.01) && close(C.kTheory.value, ec.kTheory, 0.005) && !has('E35'), 4,
      `f21fb.${has('E35') ? 'E35' : 'calc'}`),
  ];

  const importedF = importedFractionF21(nb);
  const ci = coilISetF21(w);
  const repeatability = [
    item('f21.repeats', mapPointsF21(w) >= 6 && ci.n >= 4 && coilNSetF21(w) >= 3 && !has('E36'), 4, 'f21fb.E36'),
    item('f21.sameSetup', !['E32', 'E07', 'E20'].some(has), 3, `f21fb.${['E20', 'E07', 'E32'].find(has) ?? 'E32'}`),
    item('f21.traceable', importedF >= 0.9 && !has('E31') && !has('E40') ? true : importedF >= 0.5 ? null : false, 3, `f21fb.${has('E40') ? 'E40' : 'E31'}`, { pct: Math.round(importedF * 100) }, importedF),
  ];

  const k = answeredCountF21(nb);
  const notebook = [
    item('f21.units', CALC_WITH_U_F21.every((c) => isNum(C[c].uncertainty)) && !['E33', 'E37'].some(has), 4, `f21fb.${['E33', 'E37'].find(has) ?? 'uncertainty'}`),
    item('f21.hypothesis', answered(nb.hypothesis.question) || answered(nb.hypothesis.prediction) ? null : false, 2, 'f21fb.hypothesis', undefined, 0.6),
    item('f21.mcq', nb.mcq1 === 'torque' && nb.mcq2 === 'coilSign', 2, `f21fb.${has('E38') ? 'E38' : 'mcq'}`),
    item('f21.questions', k >= 3 ? null : false, 3, 'f21fb.questions', { n: k }, (k / 5) * 0.6),
    item('f21.contrastText', answered(nb.contrastText) ? null : false, 2, 'f21fb.contrastText', undefined, 0.6),
    item('f21.closure', answered(nb.closure) ? null : false, 2, 'f21fb.closure', undefined, 0.6),
  ];

  const components = [
    finalizeComponent('safety', F21_WEIGHTS.safety, safety),
    finalizeComponent('setup', F21_WEIGHTS.setup, setup),
    finalizeComponent('operation', F21_WEIGHTS.operation, operation),
    finalizeComponent('comparison', F21_WEIGHTS.comparison, comparison),
    finalizeComponent('repeatability', F21_WEIGHTS.repeatability, repeatability),
    finalizeComponent('notebook', F21_WEIGHTS.notebook, notebook),
  ];
  const total = components.reduce((s, c) => s + c.weight * c.score, 0);
  const needsTeacherReview = ['f21.hypothesis', k >= 3 ? 'f21.questions' : '', answered(nb.contrastText) ? 'f21.contrastText' : '', answered(nb.closure) ? 'f21.closure' : ''].filter(Boolean);
  return { components, total, needsTeacherReview };
}

/** Lecturas válidas por tipo (para el panel del docente). */
export const validCountsF21 = (w: F21World) => ({ map: mapPointsF21(w), coilI: coilISetF21(w).n, coilN: coilNSetF21(w), fields: validFieldsF21(w).length });
