/**
 * F21 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F21-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F21World } from '../../simulation/f21-world/types';
import type { F21Command } from '../../simulation/f21-world/commands';
import { SF21, coilCenterUTF21, energyResidualF21 } from '../../simulation/f21-world/world';
import { conservedTotalsF21 } from '../../simulation/f21-world/conservation';
import { GEOF21 as G } from '../../simulation/f21-world/geometry';
import { emptyF21Notebook, type F21Notebook } from '../../practices/practice-f21/notebook';
import { f21StageEvidence } from '../../practices/practice-f21/evidence';
import { practiceF21Machine, f21StageName } from '../../practices/practice-f21/workflow.machine';
import { F21_WEIGHTS, evaluateF21, notebookIssuesF21 } from '../../practices/practice-f21/rubric';
import { SIMULATED_ERRORS_F21, F21_SCENARIOS, errKeyF21 } from '../../practices/practice-f21/error-scenarios';
import { sanitizeOnResumeF21 } from '../../practices/practice-f21/resume';
import { expectedCalcF21, expectedCoilIF21 } from '../../practices/practice-f21/expected-results';
import esF21 from '../../locales/es/practiceF21.json';
import * as h from '../helpersF21';

const ev = (w: F21World, k: string) => w.evidence[`err:${k}`] ?? 0;
const errsOf = (w: F21World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);
const last = (w: F21World) => w.readings[w.readingOrder[w.readingOrder.length - 1]];

function ideal(seed = 121, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF21(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF21(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F21World) => ({ W: () => w, C: (c: F21Command) => h.cmdF21(w, c), Rn: (s: number) => h.runF21(w, s) });

function base(opts: Parameters<typeof h.worldF21>[0] = {}) {
  const w = h.worldF21(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF21(w, { type: 'equipPpe', item, on: true });
  h.cmdF21(w, { type: 'startWork' });
  return w;
}

/** Montaje como la ruta (tablero nivelado, sondas conectadas y con cero absoluto, bobina de 10 vueltas conectada). */
function ready(opts: Parameters<typeof h.worldF21>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  return w;
}

/** Lee la sonda 1 en (gx, gy) con el eje pedido tras asentarse. */
function p1At(w: F21World, gx: number, gy: number, yaw = 0) {
  const { W, C, Rn } = io(w);
  C({ type: 'moveCarriage', gx, gy });
  C({ type: 'rotateProbe', id: 'p1', yawDeg: yaw });
  h.settleProbe(W, Rn, 'p1');
  return C({ type: 'readField', id: 'p1' }).id!;
}

/** Fuente encendida a `a` amperios y estacionaria. */
function energize(w: F21World, a = 1) {
  const { W, C, Rn } = io(w);
  C({ type: 'setCurrent', a });
  C({ type: 'supplyPower', on: true });
  Rn(0.2);
  h.settleSupply(W, Rn);
  h.settleProbe(W, Rn, 'p2');
}

describe('F21 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f21StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF21Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f21StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f21StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF21(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF21(w, nb);
    expect(Object.values(F21_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'notebook')) expect(c.score, c.id).toBe(1);
    // En la libreta, lo que no da el máximo son solo las respuestas abiertas (null = a revisión docente).
    expect(e.components.flatMap((c) => c.items).filter((i) => i.ok === false).map((i) => i.key)).toEqual([]);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF21Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f21StageEvidence(w, h.fillNotebookF21(w, h.emptyRouteIdsF21())) });
    expect(f21StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: Bh, m, la razón axial y las pendientes coinciden con el modelo', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF21(w, nb);
    const site = w.params.sites[w.params.site];
    expect(rel(ec.bh, site.bh)).toBeLessThan(0.03);
    expect(Math.abs(ec.incl - (Math.atan2(site.bDown, site.bh) * 180) / Math.PI)).toBeLessThan(1.5);
    expect(rel(ec.m, w.params.magnet.m)).toBeLessThan(0.25);
    expect(ec.ratio).toBeGreaterThan(6);
    expect(ec.ratio).toBeLessThan(10);
    expect(rel(ec.kI, ec.kTheory)).toBeLessThan(0.03);
    expect(rel(ec.kN, ec.kTheory / 10)).toBeLessThan(0.03);
    expect(evaluateF21(w, nb).total).toBeGreaterThan(0.95);
  });

  it('modo curricular: el centro de la bobina da 2√2·μ₀NI/(πa) y B(I) pasa por B₀', () => {
    const { w, nb } = ideal(121, [], 'CURRICULAR');
    const ec = expectedCalcF21(w, nb);
    expect(rel(ec.kI, 56.57)).toBeLessThan(0.02);
    const neg = nb.coilIRows[5];
    expect(expectedCoilIF21(w, nb, neg).bCoil).toBeLessThan(0);
  });

  it('conserva la masa y cierra el libro de energía de la bobina (Joule = calor guardado + perdido)', () => {
    for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
      const { w } = ideal(121, [], mode);
      expect(conservedTotalsF21(w).massKg).toBeCloseTo(w.initialTotals.massKg, 12);
      expect(Math.abs(energyResidualF21(w))).toBeLessThan(1e-6);
      expect(w.energy.work).toBeGreaterThan(0);
    }
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F21World; nb?: F21Notebook; check?: (w: F21World, nb?: F21Notebook) => void };

/** Ruta ideal hasta el final y libreta correcta, para alterar una celda. */
const idealNb = () => ideal(121, [], 'CURRICULAR');

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    const ids = h.emptyRouteIdsF21();
    C({ type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 });
    h.earthRoute(W, C, Rn, ids);
    return { w, nb: h.fillNotebookF21(w, ids) };
  },
  E02: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    h.settleNeedle(W, Rn, 'compass');
    const hd = C({ type: 'readCompass', viewDeg: 0 });
    C({ type: 'rotateDip', deg: (hd.value ?? 0) + 50 });
    h.settleNeedle(W, Rn, 'dip');
    const ids = { ...h.emptyRouteIdsF21(), heading: hd.id!, dip: C({ type: 'readDip', viewDeg: 0 }).id! };
    return { w, nb: h.fillNotebookF21(w, ids), check: (x) => expect(last(x).qualityFlags).toContain('OFF_MERIDIAN') };
  },
  E03: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'placeCompass', onGrid: true, gx: 12, gy: 12 });
    C({ type: 'readCompass', viewDeg: 0 });
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('MOVING') };
  },
  E04: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    C({ type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 });
    C({ type: 'placeCompass', onGrid: true, gx: 0, gy: 5 });
    h.settleNeedle(W, Rn, 'compass');
    C({ type: 'readCompass', viewDeg: 0 });
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('TOO_CLOSE') };
  },
  E05: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    C({ type: 'levelGrid', on: false });
    C({ type: 'placeCompass', onGrid: true, gx: 12, gy: 12 });
    h.settleNeedle(W, Rn, 'compass');
    C({ type: 'readCompass', viewDeg: 0 });
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('TILTED') };
  },
  E06: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 });
    C({ type: 'moveIron', x: G.grid.cx - G.grid.half - G.iron.len / 2 - 1, y: G.grid.cy });
    p1At(w, -12, 0);
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('IRON_NEAR') };
  },
  E07: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 });
    const a = p1At(w, 10, 10, 0);
    C({ type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 90 });
    const b = p1At(w, 10, 10, 90);
    const nb = emptyF21Notebook();
    nb.mapRows[0] = { bxId: a, byId: b, mag: '50', ang: '30' };
    return { w, nb };
  },
  E08: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 });
    const a = p1At(w, 6, 0);
    const b = p1At(w, 12, 0);
    const nb = emptyF21Notebook();
    nb.axial = { aId: a, bId: b, r1: '6', r2: '12', ratio: '5' };
    return { w, nb };
  },
  E09: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 });
    const r = C({ type: 'moveCarriage', gx: 0, gy: 0 });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E10: () => {
    const w = ready();
    const r = h.cmdF21(w, { type: 'setPose', id: 'magnet01', pose: { x: G.grid.cx, y: G.grid.cy, z: 1, rotationRad: 0 } });
    return { w, check: () => expect(r.code).toBe('COLLISION') };
  },
  E11: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    h.settleNeedle(W, Rn, 'compass');
    C({ type: 'readCompass', viewDeg: 0 });
    const s = Object.keys(w.params.sites).find((k) => k !== w.params.site)!;
    C({ type: 'setSite', site: s });
    return { w };
  },
  E12: () => {
    const { w, nb } = idealNb();
    const row = nb.coilIRows[2];
    row.bCoil = String(w.readings[row.bId!].value);
    return { w, nb };
  },
  E13: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'connectLead', end: 'b', on: false });
    energize(w, 1);
    C({ type: 'readField', id: 'p2' });
    return { w, check: (x) => expect(x.supply.iOut).toBe(0) };
  },
  E14: () => {
    const w = ready();
    energize(w, 1);
    h.cmdF21(w, { type: 'zeroProbe', id: 'p2' });
    return { w };
  },
  E15: () => {
    const w = ready();
    h.cmdF21(w, { type: 'rotateProbe', id: 'p2', yawDeg: 0 });
    energize(w, 1);
    h.cmdF21(w, { type: 'readField', id: 'p2' });
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('AXIS_OFF') };
  },
  E16: () => {
    const w = ready();
    energize(w, 1);
    const s = w.coil.sides;
    h.cmdF21(w, { type: 'windSide', dir: 1 });
    return { w, check: (x) => expect(x.coil.sides).toBe(s) };
  },
  E17: () => {
    const w = ready({ scenarios: [SF21.HOT] });
    const { W, C, Rn } = io(w);
    h.windTo(W, C, Rn, 20);
    C({ type: 'setVoltage', v: w.params.supply.vMax });
    energize(w, w.params.supply.iMax);
    for (let i = 0; i < 1200 && !w.safety.block; i++) Rn(1);
    return { w, check: (x) => {
      expect(x.safety.block?.code).toBe('OVERHEAT');
      expect(x.supply.on).toBe(false);
    } };
  },
  E18: () => {
    const w = ready();
    energize(w, 1);
    const r = h.cmdF21(w, { type: 'connectLead', end: 'b', on: false });
    return { w, check: (x) => {
      expect(r.ok).toBe(false);
      expect(x.coil.leadB).toBe(true);
    } };
  },
  E19: () => {
    const w = ready();
    h.cmdF21(w, { type: 'setCurrent', a: 1 });
    h.cmdF21(w, { type: 'supplyPower', on: true });
    h.runF21(w, 0.05);
    h.cmdF21(w, { type: 'readCurrent' });
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('TRANSIENT') };
  },
  E20: () => {
    const { w, nb, ids } = idealNb();
    nb.coilNRows[0] = { ...nb.coilNRows[0], iId: ids.iI[4] };
    return { w, nb };
  },
  E21: () => {
    const w = ready();
    h.cmdF21(w, { type: 'teslaPower', on: false });
    const r = h.cmdF21(w, { type: 'readField', id: 'p1' });
    return { w, check: () => expect(r.id ? last(w).valid : false).toBe(false) };
  },
  E22: () => {
    const w = ready();
    h.cmdF21(w, { type: 'connectProbe', id: 'p1', on: false });
    h.cmdF21(w, { type: 'readField', id: 'p1' });
    return { w };
  },
  E23: () => {
    const w = base();
    h.cmdF21(w, { type: 'teslaPower', on: true });
    h.cmdF21(w, { type: 'connectProbe', id: 'p1', on: true });
    h.runF21(w, 5);
    h.cmdF21(w, { type: 'readField', id: 'p1' });
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('NO_ZERO') };
  },
  E24: () => {
    const w = base();
    const { W, C, Rn } = io(w);
    C({ type: 'levelGrid', on: true });
    C({ type: 'teslaPower', on: true });
    C({ type: 'connectProbe', id: 'p1', on: true });
    C({ type: 'setRange', idx: 1 });
    C({ type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 });
    C({ type: 'moveCarriage', gx: 8, gy: 0 });
    h.settleProbe(W, Rn, 'p1');
    C({ type: 'zeroProbe', id: 'p1' });
    return { w };
  },
  E25: () => {
    const w = ready();
    p1At(w, -18, -18, 180);
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('REVERSED') };
  },
  E26: () => {
    const w = ready();
    h.cmdF21(w, { type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 });
    p1At(w, 5, 0);
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('CLIPPED') };
  },
  E27: () => {
    const w = ready();
    h.cmdF21(w, { type: 'setRange', idx: 1 });
    p1At(w, -18, -18);
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('RANGE_CHANGED') };
  },
  E28: () => {
    const w = ready();
    h.cmdF21(w, { type: 'sleeveProbe', id: 'p1', on: true });
    p1At(w, -18, -18);
    return { w, check: (x) => expect(Math.abs(last(x).value)).toBeLessThan(2) };
  },
  E29: () => {
    const w = ready();
    h.cmdF21(w, { type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 });
    h.cmdF21(w, { type: 'moveCarriage', gx: 12, gy: 0 });
    h.cmdF21(w, { type: 'readField', id: 'p1' });
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('UNSETTLED') };
  },
  E30: () => {
    const w = ready();
    h.settleNeedle(() => w, (s) => h.runF21(w, s), 'compass');
    h.cmdF21(w, { type: 'readCompass', viewDeg: 40 });
    return { w, check: (x) => expect(last(x).qualityFlags).toContain('PARALLAX') };
  },
  E31: () => {
    const { w, nb } = idealNb();
    nb.earth.bxId = null;
    return { w, nb };
  },
  E32: () => {
    const { w, nb, ids } = idealNb();
    nb.mapRows[0].bxId = ids.heading;
    nb.earth.hId = null;
    nb.earth.decl = '';
    return { w, nb };
  },
  E33: () => {
    const { w, nb } = idealNb();
    nb.setup.a.value = String(w.params.coil.a * 100);
    return { w, nb };
  },
  E34: () => {
    const { w, nb } = idealNb();
    const row = nb.coilIRows[5];
    row.bCoil = String(Math.abs(parseFloat(row.bCoil)));
    return { w, nb };
  },
  E35: () => {
    const { w, nb } = idealNb();
    nb.calc.kTheory.value = String(expectedCalcF21(w, nb).kCircle);
    return { w, nb };
  },
  E36: () => {
    const { w, nb } = idealNb();
    for (const i of [2, 3, 4]) nb.coilIRows[i] = { iId: null, bId: null, tId: null, bCoil: '' };
    return { w, nb };
  },
  E37: () => {
    const { w, nb } = idealNb();
    nb.calc.bh.uncertainty = '0.0001';
    return { w, nb };
  },
  E38: () => {
    const { w, nb } = idealNb();
    nb.mcq1 = 'force';
    return { w, nb };
  },
  E39: () => {
    const w = ready();
    energize(w, 1);
    const r = h.cmdF21(w, { type: 'closeStation' });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E40: () => {
    const { w, nb } = idealNb();
    nb.mapRows[1].bxId = nb.mapRows[0].bxId;
    return { w, nb };
  },
};

describe('F21 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos, 20 + 20, con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F21).toHaveLength(40);
    expect(SIMULATED_ERRORS_F21.filter((e) => e.group === 'EXPERIMENTAL')).toHaveLength(20);
    const fb = (esF21 as { f21fb: Record<string, string> }).f21fb;
    for (const e of SIMULATED_ERRORS_F21) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF21(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F21.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF21(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF21(fx.w, fx.nb ?? emptyF21Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F21 — escenarios docentes', () => {
  it.each(F21_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(121, [s]);
    const flags = f21StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF21(w, nb)).toEqual([]);
    expect(evaluateF21(w, nb).total).toBeGreaterThan(0.95);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF21({ scenarios: [s as never] });
    expect(W(SF21.OFFSET).params.tesla.offset).toBeGreaterThan(h.worldF21().params.tesla.offset);
    expect(Math.max(...W(SF21.RANGE).params.tesla.ranges)).toBeLessThan(150);
    expect(W(SF21.TILT).gridLevel).toBe(false);
    expect(W(SF21.DELAY).params.tesla.tauS).toBe(2);
    expect(W(SF21.REVERSED).probes.p2.sign).toBe(-1);
    expect(W(SF21.IRON).iron.x).toBeLessThan(G.grid.cx - G.grid.half);
    expect(W(SF21.STRONG).params.magnet.m).toBe(2);
    expect(W(SF21.HOT).params.heat.hPerM).toBeLessThan(h.worldF21().params.heat.hPerM);
    expect(W(SF21.RESUME).coil.sides).toBe(40);
    expect(W(SF21.UNCERT).probes.p1.scale).toBe(1.03);
  });

  it('S07: con el acero junto al tablero el mapa cambia; la ruta lo aleja antes de medir', () => {
    const w = ready({ scenarios: [SF21.IRON] });
    expect(Math.hypot(w.iron.x - G.grid.cx, w.iron.y - G.grid.cy)).toBeGreaterThan(60);
  });

  it('la bobina sin corriente no aporta; con 1 A da su campo en el centro', () => {
    const w = ready({ scientificMode: 'CURRICULAR' });
    expect(coilCenterUTF21(w)).toBe(0);
    energize(w, 1);
    expect(rel(Math.abs(coilCenterUTF21(w)), 56.57)).toBeLessThan(0.02);
  });
});

describe('F21 — seguridad y reanudación', () => {
  it('el corte térmico bloquea el puesto, anula la seguridad y se reconoce con el alambre frío', () => {
    const fx = FIXTURES.E17();
    const w = fx.w;
    expect(evaluateF21(w, emptyF21Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    expect(h.cmdF21(w, { type: 'supplyPower', on: true }).ok).toBe(false);
    for (let i = 0; i < 1200 && w.coil.tempC > w.params.heat.resetC; i++) h.runF21(w, 1);
    expect(h.cmdF21(w, { type: 'acknowledge' }).ok).toBe(true);
    expect(w.safety.block).toBeNull();
  });

  it('sin EPP no se opera; la reanudación deja la fuente apagada y las agujas quietas', () => {
    const w = h.worldF21();
    expect(h.cmdF21(w, { type: 'teslaPower', on: true }).code).toBe('PPE');
    const v = ready();
    energize(v, 1);
    h.cmdF21(v, { type: 'placeCompass', onGrid: true, gx: 10, gy: 10 });
    sanitizeOnResumeF21(v);
    expect(v.supply.on).toBe(false);
    expect(v.supply.iOut).toBe(0);
    expect(h.needleMovingF21(v, 'compass')).toBe(false);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F21World) => JSON.parse(JSON.stringify(x)) as F21World;
    const { w } = h.idealRouteF21(121, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF21(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
