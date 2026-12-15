/**
 * F20 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 46 errores
 * F20-E01…E46 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F20World, HoleId, ReadingF20 } from '../../simulation/f20-world/types';
import type { F20Command } from '../../simulation/f20-world/commands';
import { SF20, energyResidualF20, partCurrentF20, powerResidualF20 } from '../../simulation/f20-world/world';
import { conservedTotalsF20 } from '../../simulation/f20-world/conservation';
import { emptyF20Notebook, type F20Notebook } from '../../practices/practice-f20/notebook';
import { f20StageEvidence } from '../../practices/practice-f20/evidence';
import { practiceF20Machine, f20StageName } from '../../practices/practice-f20/workflow.machine';
import { F20_WEIGHTS, evaluateF20, notebookIssuesF20 } from '../../practices/practice-f20/rubric';
import { SIMULATED_ERRORS_F20, F20_SCENARIOS, errKeyF20 } from '../../practices/practice-f20/error-scenarios';
import { sanitizeOnResumeF20 } from '../../practices/practice-f20/resume';
import { expectedCalcF20, expectedMixedF20, expectedParallelF20, expectedSeriesF20 } from '../../practices/practice-f20/expected-results';
import { mixedNetworkReq } from '../../simulation/models/f20/equations';
import esF20 from '../../locales/es/practiceF20.json';
import * as h from '../helpersF20';

const ev = (w: F20World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F20World, r: { id?: string }): ReadingF20 => w.readings[r.id!];
const errsOf = (w: F20World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 120, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF20(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF20(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F20World) => ({ W: () => w, C: (c: F20Command) => h.cmdF20(w, c), Rn: (s: number) => h.runF20(w, s) });

describe('F20 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f20StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF20Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f20StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f20StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF20(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF20(w, nb);
    expect(Object.values(F20_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'analysis')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF20Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f20StageEvidence(w, h.fillNotebookF20(w, h.emptyRouteIdsF20())) });
    expect(f20StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: R_eq, divisores y Kirchhoff medidos coinciden con los resistores reales', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF20(w, nb);
    const T = (id: string) => w.parts[id].rTrue;
    expect(rel(ec.reqSeries, T('ra') + T('rb'))).toBeLessThan(0.01);
    expect(rel(ec.reqParallel, 1 / (1 / T('ra') + 1 / T('rb')))).toBeLessThan(0.01);
    const truth = mixedNetworkReq(Object.fromEntries(h.NETWORK_IDS_F20.map((k) => [k, T(k)])) as never);
    expect(rel(ec.reqMixed, truth)).toBeLessThan(0.01);
    expect(rel(expectedMixedF20(w, nb.mixed).reqMeasured, truth)).toBeLessThan(0.01);
    // KCL y KVL cierran dentro de la resolución de los instrumentos.
    expect(Math.abs(ec.kcl)).toBeLessThan(0.02 * expectedMixedF20(w, nb.mixed).Itot);
    expect(Math.abs(ec.kvl)).toBeLessThan(0.05);
    // La corriente es la misma antes y después de la serie; el paralelo reparte en proporción inversa a R.
    const es = expectedSeriesF20(w, nb.series);
    expect(rel(es.I, es.I2)).toBeLessThan(0.01);
    const ep = expectedParallelF20(w, nb, nb.parallel);
    expect(rel(ep.iTot, ep.I1 + ep.I2)).toBeLessThan(0.01);
    expect(rel(ep.I1 / ep.I2, T('rb') / T('ra'))).toBeLessThan(0.02);
    // R3 dentro de la red mide menos que aislada; la rama abierta baja la corriente total.
    expect(R(w, { id: nb.mixed.r3InId! }).value).toBeLessThan(R(w, { id: nb.mixed.rIds.r3! }).value);
    expect(R(w, { id: nb.fault.iTotId! }).value).toBeLessThan(R(w, { id: nb.mixed.iTotId! }).value);
    expect(Math.abs(R(w, { id: nb.fault.i78Id! }).value)).toBeLessThan(0.05);
  });

  it('modo curricular: los resistores son los nominales y la red da 1042,75 Ω y 9,590 mA a 10 V', () => {
    const { w, nb } = ideal(120, [], 'CURRICULAR');
    expect(w.parts.ra.rTrue).toBe(100);
    const em = expectedMixedF20(w, nb.mixed);
    expect(em.reqPred).toBeCloseTo(1042.75, 0);
    expect(rel(em.Itot, 10 / 1042.7518)).toBeLessThan(0.01);
  });

  it('conserva las piezas y cierra el balance de potencia y de energía', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(120, [], mode);
      expect(conservedTotalsF20(w).parts).toBe(w.initialTotals.parts);
      const v = ready({ scientificMode: mode });
      const { C, Rn } = io(v);
      for (const [id, a, b] of h.MIXED_LAYOUT_F20) C({ type: 'place', id, a, b });
      C({ type: 'place', id: 'cs1', a: 'P12', b: 'a12' });
      C({ type: 'place', id: 'cs2', a: 'i28', b: 'e28' });
      C({ type: 'setVoltage', v: 10 });
      C({ type: 'supplyOutput', on: true });
      Rn(3);
      expect(v.circuit.pSupplied).toBeGreaterThan(0.09);
      expect(Math.abs(powerResidualF20(v))).toBeLessThan(1e-6 * v.circuit.pSupplied + 1e-12);
      expect(Math.abs(energyResidualF20(v))).toBeLessThan(1e-6 * v.energy.supplied + 1e-12);
      expect(v.energy.supplied).toBeGreaterThan(0);
    }
  });
});

// ─────────────────────────── 46 errores ───────────────────────────

type Fixture = () => { w: F20World; nb?: F20Notebook; check?: (w: F20World, nb?: F20Notebook) => void };

function base(opts: Parameters<typeof h.worldF20>[0] = {}) {
  const w = h.worldF20(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF20(w, { type: 'equipPpe', item, on: true });
  h.cmdF20(w, { type: 'startWork' });
  return w;
}

/** Puesto preparado como la ruta (placa sujeta, fuente limitada a 5 V, bornes en P1/N1, REL, sensores en cero). */
function ready(opts: Parameters<typeof h.worldF20>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRouteF20(W, C, Rn);
  return w;
}

/** Serie 100 Ω + 200 Ω a 5 V cerrada con j2 (sin sensores calibrados ni multímetro). */
function series(w: F20World, opts: { sensors?: boolean; close?: boolean } = {}) {
  const { C } = io(w);
  C({ type: 'place', id: 'j1', a: 'P5', b: 'a5' });
  C({ type: 'place', id: 'ra', a: 'b5', b: 'b9' });
  C({ type: 'place', id: 'rb', a: 'c9', b: 'c13' });
  if (opts.sensors) {
    C({ type: 'place', id: 'cs1', a: 'd13', b: 'a17' });
    C({ type: 'place', id: 'cs2', a: 'c17', b: 'c21' });
    if (opts.close ?? true) C({ type: 'place', id: 'j2', a: 'a21', b: 'N21' });
  } else if (opts.close ?? true) C({ type: 'place', id: 'j2', a: 'a13', b: 'N13' });
}

const on = (w: F20World, s = 2) => {
  h.cmdF20(w, { type: 'supplyOutput', on: true });
  h.runF20(w, s);
};
const meter = (w: F20World, mode: 'V' | 'A' | 'OHM', red: string | null, black: string | null, idx = 1) => {
  const { C } = io(w);
  C({ type: 'meterMode', mode });
  C({ type: 'meterRange', idx });
  C({ type: 'probe', which: 'red', at: red as HoleId });
  C({ type: 'probe', which: 'black', at: black as HoleId });
};
const settled = (w: F20World) => h.settleF20(() => w, (s) => h.runF20(w, s));

const nbWith = (mut: (nb: F20Notebook, w: F20World, ids: h.RouteIdsF20) => void, seed = 120, scenarios: string[] = []) => {
  const { w, nb, ids } = ideal(seed, scenarios);
  mut(nb, w, ids);
  return { w, nb };
};

/** Red mixta armada y medida con la ruta en un puesto preparado (para lecturas extra). */
function mixed() {
  const w = ready();
  const { W, C, Rn } = io(w);
  const ids = h.emptyRouteIdsF20();
  h.mixedRouteF20(W, C, Rn, ids);
  return { w, ids };
}

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = ready();
    h.cmdF20(w, { type: 'place', id: 'ra', a: 'a30', b: 'e30' });
    return { w, check: () => expect(w.evidence['shorted:ra']).toBeGreaterThan(0) };
  },
  E02: () => {
    const w = ready();
    h.cmdF20(w, { type: 'place', id: 'j1', a: 'P10', b: 'N10' });
    on(w, 1);
    return { w, check: () => {
      expect(w.safety.block?.code).toBe('SUPPLY_SHORT');
      expect(w.supply.tripped).toBe(true);
    } };
  },
  E03: () => {
    const w = ready();
    series(w);
    h.cmdF20(w, { type: 'place', id: 'cs1', a: 'P20', b: 'N20' });
    on(w, 1);
    return { w, check: () => expect(w.supply.cc || w.supply.tripped).toBe(true) };
  },
  E04: () => {
    const w = ready();
    series(w, { close: false });
    meter(w, 'V', 'a13', 'N13');
    on(w, 2);
    return { w, check: () => expect(Math.abs(partCurrentF20(w, 'ra'))).toBeLessThan(1e-5) };
  },
  E05: () => {
    const w = ready({ scenarios: [SF20.SPLIT_BUS] });
    const { C } = io(w);
    C({ type: 'place', id: 'j1', a: 'P5', b: 'a5' });
    C({ type: 'place', id: 'ra', a: 'b5', b: 'b9' });
    C({ type: 'place', id: 'j2', a: 'a9', b: 'N45' });
    on(w, 1);
    return { w, check: () => expect(Math.abs(partCurrentF20(w, 'ra'))).toBeLessThan(1e-6) };
  },
  E06: () => {
    const w = ready();
    const { C } = io(w);
    for (const [id, a, b] of h.MIXED_LAYOUT_F20) C(id === 'r5' ? { type: 'place', id, a: 'a20', b: 'a25' } : { type: 'place', id, a, b });
    C({ type: 'place', id: 'cs1', a: 'P12', b: 'a12' });
    C({ type: 'setVoltage', v: 10 });
    on(w, 1);
    return { w };
  },
  E07: () => nbWith((nb, _w, ids) => (nb.mixed.iTotId = ids.mI78)),
  E08: () => nbWith((nb, w) => {
    const es = expectedSeriesF20(w, nb.series);
    nb.series.req = String(1 / (1 / es.Ra + 1 / es.Rb));
  }),
  E09: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'supplyLead', which: 'neg', hole: null });
    C({ type: 'supplyLead', which: 'pos', hole: 'N1' });
    C({ type: 'supplyLead', which: 'neg', hole: 'P1' });
    series(w);
    on(w, 1);
    return { w, check: () => expect(partCurrentF20(w, 'ra')).toBeLessThan(0) };
  },
  E10: () => {
    const w = ready();
    series(w);
    on(w, 1);
    h.cmdF20(w, { type: 'place', id: 'rb', a: 'c9', b: 'c14' });
    return { w, check: () => expect(w.events.some((e) => e.code === 'SPARK')).toBe(true) };
  },
  E11: () => nbWith((nb, w) => (nb.parallel.sumI = String(expectedParallelF20(w, nb, nb.parallel).I1))),
  E12: () => nbWith((nb, w) => {
    const es = expectedSeriesF20(w, nb.series);
    nb.series.iPred = String(es.V1 / es.req);
  }),
  E13: () => nbWith((nb, w) => (nb.mixed.reqPred = String(expectedMixedF20(w, nb.mixed).reqNominal))),
  E14: () => {
    const w = ready();
    series(w);
    h.cmdF20(w, { type: 'seat', id: 'ra', end: 'a', on: false });
    on(w, 1);
    return { w, check: () => expect(Math.abs(partCurrentF20(w, 'rb'))).toBeLessThan(1e-6) };
  },
  E15: () => {
    const w = ready();
    series(w);
    h.cmdF20(w, { type: 'place', id: 'j3', a: 'e9', b: 'e13' });
    on(w, 1);
    return { w, check: () => expect(Math.abs(partCurrentF20(w, 'rb'))).toBeLessThan(1e-4) };
  },
  E16: () => nbWith((nb, w) => {
    const half = String(expectedParallelF20(w, nb, nb.parallel).V / 133.3);
    nb.parallel.i1Pred = half;
    nb.parallel.i2Pred = half;
  }),
  E17: () => {
    const w = ready({ scenarios: [SF20.NONIDEAL_METER] });
    const { C } = io(w);
    C({ type: 'place', id: 'j1', a: 'P5', b: 'a5' });
    C({ type: 'place', id: 'ra', a: 'b5', b: 'b9' });
    meter(w, 'A', 'a9', 'N9', 2);
    on(w, 1);
    settled(w);
    const r = C({ type: 'readMeter' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('BURDEN') };
  },
  E18: () => {
    const { w, ids } = mixed();
    const { C } = io(w);
    C({ type: 'supplyOutput', on: true });
    meter(w, 'V', 'r2:a', 'N2');
    settled(w);
    const nb = h.fillNotebookF20(w, ids);
    nb.mixed.v234Id = C({ type: 'readMeter' }).id!;
    return { w, nb };
  },
  E19: () => {
    const w = ready({ scenarios: [SF20.HOT_RESISTOR] });
    const { C } = io(w);
    C({ type: 'place', id: 'j1', a: 'P5', b: 'a5' });
    C({ type: 'place', id: 'ra', a: 'b5', b: 'b9' });
    C({ type: 'place', id: 'j2', a: 'a9', b: 'N9' });
    C({ type: 'setVoltage', v: 10 });
    on(w, 120);
    return { w, check: () => {
      expect(w.parts.ra.burnt).toBe(true);
      expect(Math.abs(partCurrentF20(w, 'ra'))).toBeLessThan(1e-6);
      expect(evaluateF20(w, emptyF20Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    } };
  },
  E20: () => {
    const w = ready();
    on(w, 1);
    const r = h.cmdF20(w, { type: 'closeStation' });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E21: () => {
    const w = base();
    meter(w, 'OHM', 'ra:a', 'ra:b', 0);
    settled(w);
    const r = h.cmdF20(w, { type: 'readMeter' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('NO_ZERO') };
  },
  E22: () => {
    const w = ready();
    series(w);
    meter(w, 'V', 'P2', 'N2', 0);
    on(w, 1);
    settled(w);
    const r = h.cmdF20(w, { type: 'readMeter' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('CLIPPED') };
  },
  E23: () => {
    const w = ready();
    const r = h.cmdF20(w, { type: 'readSensor', id: 'cs1' });
    return { w, check: () => expect(R(w, r).valid).toBe(false) };
  },
  E24: () => {
    const w = ready();
    series(w, { sensors: true });
    h.cmdF20(w, { type: 'sensorRate', id: 'cs1', hz: 2 });
    on(w, 3);
    // Justo después de una muestra, cambia la tensión y lee: la pantalla todavía muestra la muestra anterior.
    const t0 = w.sensors.cs1.sampleT;
    for (let i = 0; i < 40 && w.sensors.cs1.sampleT === t0; i++) h.runF20(w, 0.05);
    const before = w.sensors.cs1.sampleA;
    h.cmdF20(w, { type: 'setVoltage', v: 8 });
    const r = h.cmdF20(w, { type: 'readSensor', id: 'cs1' });
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('STALE');
      expect(w.sensors.cs1.sampleA).toBe(before);
    } };
  },
  E25: () => {
    const w = ready();
    series(w);
    meter(w, 'V', 'b7', 'N2');
    on(w, 1);
    settled(w);
    const r = h.cmdF20(w, { type: 'readMeter' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('OCCLUDED') };
  },
  E26: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'place', id: 'j1', a: 'P5', b: 'a5' });
    C({ type: 'place', id: 'ra', a: 'b5', b: 'b9' });
    C({ type: 'place', id: 'rb', a: 'c9', b: 'c13' });
    C({ type: 'place', id: 'cs1', a: 'a17', b: 'd13' });
    C({ type: 'place', id: 'j2', a: 'b17', b: 'N17' });
    on(w, 2);
    settled(w);
    const r = C({ type: 'readSensor', id: 'cs1' });
    return { w, check: () => expect(R(w, r).value).toBeLessThan(0) };
  },
  E27: () => {
    const w = ready();
    series(w, { sensors: true });
    on(w, 2);
    settled(w);
    const r = h.cmdF20(w, { type: 'readSensor', id: 'cs1' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNCALIBRATED') };
  },
  E28: () => {
    const w = base();
    const { C } = io(w);
    for (const [id, a, b] of h.MIXED_LAYOUT_F20) C({ type: 'place', id, a, b });
    return { w, check: () => expect(w.board.driftCm).toBeGreaterThan(0.2) };
  },
  E29: () => {
    const w = ready();
    series(w);
    on(w, 2);
    const r = h.cmdF20(w, { type: 'readSupply', what: 'V', viewDeg: 35 });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('PARALLAX') };
  },
  E30: () => {
    const w = ready();
    series(w);
    on(w, 2);
    meter(w, 'V', 'P2', 'N2');
    const r = h.cmdF20(w, { type: 'readMeter' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNSTABLE') };
  },
  E31: () => nbWith((nb) => (nb.series.raId = null)),
  E32: () => {
    const { w, ids } = mixed();
    const { C } = io(w);
    C({ type: 'setVoltage', v: 5 });
    C({ type: 'supplyOutput', on: true });
    meter(w, 'V', 'P2', 'N2');
    settled(w);
    const nb = h.fillNotebookF20(w, ids);
    nb.mixed.vsId = C({ type: 'readMeter' }).id!;
    return { w, nb };
  },
  E33: () => nbWith((nb, _w, ids) => (nb.series.iId = ids.pIt)),
  E34: () => nbWith((nb, w) => (nb.series.req = String(expectedSeriesF20(w, nb.series).req / 1000))),
  E35: () => nbWith((nb, w) => (nb.series.iPred = expectedSeriesF20(w, nb.series).iPred.toPrecision(2))),
  E36: () => nbWith((nb, w) => {
    const es = expectedSeriesF20(w, nb.series);
    nb.series.sumV = String(Math.abs(es.V1 - es.V2));
  }),
  E37: () => nbWith((nb) => (nb.series.i2Id = nb.series.iId)),
  E38: () => nbWith((nb) => (nb.calc.reqSeries.uncertainty = '0.0001')),
  E39: () => {
    // Fusible fundido por el amperímetro en paralelo; después se sigue midiendo corriente con él.
    const w = FIXTURES.E42().w;
    const { C } = io(w);
    C({ type: 'supplyOutput', on: false });
    meter(w, 'A', null, null);
    C({ type: 'acknowledge' });
    series(w, { close: false });
    meter(w, 'A', 'a13', 'N13');
    on(w, 1);
    settled(w);
    const r = C({ type: 'readMeter' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('POST_DAMAGE') };
  },
  E40: () => {
    const w = ready();
    on(w, 1);
    const r = h.cmdF20(w, { type: 'supplyLead', which: 'pos', hole: null });
    return { w, check: () => {
      expect(r.ok).toBe(false);
      expect(w.supply.pos).toBe('P1');
    } };
  },
  E41: () => {
    const w = ready();
    const { C } = io(w);
    for (const [id, a, b] of h.MIXED_LAYOUT_F20) C({ type: 'place', id, a, b });
    C({ type: 'place', id: 'cs1', a: 'P12', b: 'a12' });
    C({ type: 'place', id: 'j3', a: 'a20', b: 'a24' });
    C({ type: 'setVoltage', v: 10 });
    on(w, 1);
    return { w, check: () => expect(Math.abs(partCurrentF20(w, 'r5'))).toBeLessThan(1e-4) };
  },
  E42: () => {
    const w = ready();
    meter(w, 'A', 'P10', 'N10');
    on(w, 1);
    return { w, check: () => expect(w.meter.fuseOk).toBe(false) };
  },
  E43: () => {
    const w = ready();
    series(w);
    on(w, 1);
    meter(w, 'OHM', 'ra:a', 'ra:b', 0);
    settled(w);
    const r = h.cmdF20(w, { type: 'readMeter' });
    return { w, check: () => expect(R(w, r).valid).toBe(false) };
  },
  E44: () => nbWith((nb, _w, ids) => (nb.mixed.iTotId = ids.fIt)),
  E45: () => nbWith((nb) => (nb.mcq2 = 'r3only')),
  E46: () => nbWith((nb, _w, ids) => (nb.mixed.i78Id = ids.mIt)),
};

describe('F20 — los 46 errores simulables', () => {
  it('el catálogo tiene 46 códigos con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F20).toHaveLength(46);
    for (const g of ['EXPERIMENTAL', 'INSTRUMENTATION', 'NETWORK']) expect(SIMULATED_ERRORS_F20.some((e) => e.group === g), g).toBe(true);
    const fb = (esF20 as { f20fb: Record<string, string> }).f20fb;
    for (const e of SIMULATED_ERRORS_F20) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF20(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F20.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF20(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF20(fx.w, fx.nb ?? emptyF20Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F20 — escenarios docentes', () => {
  it.each(F20_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(120, [s]);
    const flags = f20StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF20(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF20({ scenarios: [s as never] });
    expect(W(SF20.SERIES).parts.ra.a.hole).not.toBeNull();
    expect(W(SF20.PARALLEL).parts.rb.a.hole).not.toBeNull();
    expect(W(SF20.MIXED).parts.r8.a.hole).not.toBeNull();
    expect(W(SF20.SPLIT_BUS).board.splitRails).toBe(true);
    expect(W(SF20.LOOSE_WIRE).parts.j5.b.seated).toBe(false);
    expect(W(SF20.LIMITED).supply.limitA).toBeCloseTo(0.05, 6);
    expect(W(SF20.UNEQUAL).parts.rb.nominal).toBe(220);
    expect(W(SF20.TOLERANCE).params.resistor.tolerance).toBeGreaterThanOrEqual(0.1);
    expect(W(SF20.NONIDEAL_METER).params.meter.vIn).toBe(1e6);
    expect(W(SF20.HOT_RESISTOR).parts.ra.ratingW).toBe(0.125);
    expect(W(SF20.SHORT).parts.j6.a.hole).toBe('P58');
    expect(W(SF20.BULB).parts.rb.kind).toBe('bulb');
  });

  it('S04: con el bus partido, la mitad derecha no tiene fuente hasta puentearla', () => {
    const w = ready({ scenarios: [SF20.SPLIT_BUS] });
    meter(w, 'OHM', 'P3', 'P57', 0);
    settled(w);
    expect(R(w, h.cmdF20(w, { type: 'readMeter' })).valid).toBe(false);
  });
});

describe('F20 — seguridad y reanudación', () => {
  it('cortocircuito: bloquea el puesto y no se reconoce hasta quitar el puente', () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'place', id: 'j1', a: 'P10', b: 'N10' });
    on(w, 1);
    expect(w.safety.block?.code).toBe('SUPPLY_SHORT');
    expect(C({ type: 'readMeter' }).code).toBe('BLOCKED');
    C({ type: 'supplyOutput', on: false });
    expect(C({ type: 'acknowledge' }).code).toBe('STILL_SHORTED');
    C({ type: 'place', id: 'j1', a: null, b: null });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
  });

  it('el cierre se rechaza con la fuente encendida o los bornes en la placa', () => {
    const w = ready();
    const { C } = io(w);
    on(w, 1);
    expect(C({ type: 'closeStation' }).ok).toBe(false);
    C({ type: 'supplyOutput', on: false });
    expect(C({ type: 'closeStation' }).code).toBe('METER_ON');
    C({ type: 'meterMode', mode: 'OFF' });
    expect(C({ type: 'closeStation' }).code).toBe('LEADS_IN');
  });

  it('sin EPP no se opera; la reanudación deja la fuente apagada y los resistores fríos', () => {
    const w = h.worldF20();
    expect(h.cmdF20(w, { type: 'supplyOutput', on: true }).code).toBe('PPE');
    const v = ready();
    series(v);
    on(v, 20);
    expect(v.parts.ra.tempC).toBeGreaterThan(v.params.ambientC);
    sanitizeOnResumeF20(v);
    expect(v.supply.on).toBe(false);
    expect(v.parts.ra.tempC).toBe(v.params.ambientC);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F20World) => JSON.parse(JSON.stringify(x)) as F20World;
    const { w } = h.idealRouteF20(120, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF20(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
