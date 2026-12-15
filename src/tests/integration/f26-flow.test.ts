/**
 * F26 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F26-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F26World } from '../../simulation/f26-world/types';
import type { F26Command } from '../../simulation/f26-world/commands';
import { SF26, energyResidualF26 } from '../../simulation/f26-world/world';
import { emptyF26Notebook, parseNum, type F26Notebook } from '../../practices/practice-f26/notebook';
import { f26StageEvidence } from '../../practices/practice-f26/evidence';
import { practiceF26Machine, f26StageName } from '../../practices/practice-f26/workflow.machine';
import { F26_WEIGHTS, evaluateF26, notebookIssuesF26 } from '../../practices/practice-f26/rubric';
import { SIMULATED_ERRORS_F26, F26_SCENARIOS, errKeyF26 } from '../../practices/practice-f26/error-scenarios';
import { sanitizeOnResumeF26 } from '../../practices/practice-f26/resume';
import { componentsF26, expectedCalcF26, expectedTrialF26 } from '../../practices/practice-f26/expected-results';
import { ROUTE_F26 } from '../../practices/practice-f26';
import * as h from '../helpersF26';

const ev = (w: F26World, k: string) => w.evidence[`err:${k}`] ?? 0;
const errsOf = (w: F26World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

function ideal(seed = 126, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF26(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF26(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
function io(w: F26World) {
  const W = () => w;
  const C = (c: F26Command) => h.cmdF26(w, c);
  const Rn = (s: number) => h.runF26(w, s);
  return { W, C, Rn };
}

/** EPP y reconocimiento, sin preparar nada. */
function started(scenarios: string[] = []) {
  const w = h.worldF26({ scenarios: scenarios as never });
  const { C } = io(w);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  for (const t of h.INSPECT_F26) C({ type: 'inspect', target: t });
  return w;
}

/** Hasta el armado del registro: instrumentos preparados, C, L y R verificados, punta y pinza en su lugar. */
function built(scenarios: string[] = []) {
  const w = started(scenarios);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  h.verifyRoute(W, C, Rn, h.emptyRouteIdsF26());
  h.buildRoute(W, C);
  return w;
}

/** Un ensayo completo con el primer par (carga a través de S1 y lazo con S2). */
function trial(w: F26World, k = 0) {
  const { W, C, Rn } = io(w);
  const ids = h.emptyRouteIdsF26();
  h.chargeRoute(W, C, Rn);
  h.trialRoute(W, C, Rn, ids, k);
  return ids;
}

describe('F26 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f26StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF26Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f26StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f26StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF26(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF26(w, nb);
    expect(Object.values(F26_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'analysis')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.9);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = started();
    const actor = createActor(practiceF26Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f26StageEvidence(w, emptyF26Notebook()) });
    expect(f26StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: f medida coincide con el lazo verdadero y la evaluación es alta', (seed) => {
    const { w, nb } = ideal(seed);
    const ex = expectedCalcF26(w, nb);
    const run = w.readings[nb.trials[0].periodId!].run!;
    const tr = w.runs[run].setup;
    expect(rel(ex.fMeas, tr.trueF)).toBeLessThan(0.01);
    expect(rel(ex.f0pred, tr.trueF)).toBeLessThan(0.05);
    // El cuarto de período se toma tras el primer lóbulo completo: ya decayó un ciclo (e^(−2πζ))².
    expect(ex.ULq).toBeGreaterThan(0.3 * ex.U0);
    expect(ex.ULq).toBeLessThan(ex.U0);
    expect(rel(ex.Reff, tr.trueR)).toBeLessThan(0.25);
    expect(evaluateF26(w, nb).total).toBeGreaterThan(0.9);
  });

  it('modo curricular: componentes nominales, f = f₀ y sin errores', () => {
    const { w, nb } = ideal(126, [], 'CURRICULAR');
    const ex = expectedCalcF26(w, nb);
    expect(rel(ex.f0pred, 1 / (2 * Math.PI * Math.sqrt(0.1 * 100e-6)))).toBeLessThan(0.01);
    expect(rel(ex.fMeas, ex.f0pred)).toBeLessThan(0.01);
    expect(errsOf(w)).toEqual([]);
  });

  it('el libro de energía cierra en toda la ruta (residuo < 1e-6 J)', () => {
    const { w } = ideal();
    expect(Math.abs(energyResidualF26(w))).toBeLessThan(1e-6);
  });

  it('las tres configuraciones dan f ∝ 1/√(LC)', () => {
    const { w, nb } = ideal();
    const f = nb.trials.map((r) => expectedTrialF26(w, r).f);
    expect(f[1] / f[0]).toBeCloseTo(Math.sqrt(100 / 47), 1);
    expect(f[0] / f[2]).toBeCloseTo(Math.sqrt(220 / 100), 1);
    expect(ROUTE_F26.trials).toHaveLength(3);
  });
});

/** Disparador de cada error de técnica del mundo (grupo `err`). */
const WORLD_TRIGGERS: Record<string, () => F26World> = {
  E01: () => { const w = built(); io(w).C({ type: 'scopePower', on: false }); io(w).C({ type: 'armScope' }); return w; },
  E02: () => { const w = built(); const { C } = io(w); C({ type: 'setTrigger', mode: 'off' }); C({ type: 'armScope' }); C({ type: 'setTip', at: 'none' }); return w; },
  E03: () => {
    const w = started(); const { W, C, Rn } = io(w);
    h.mountRoute(W, C, Rn, 'c100u', 'l100m');
    C({ type: 'setMeterMode', mode: 'ohm' }); C({ type: 'placeProbes', at: 'L' }); h.settle(W, Rn); C({ type: 'readMeter' });
    return w;
  },
  E04: () => { const w = built(); io(w).C({ type: 'flipClamp' }); trial(w); return w; },
  E05: () => { const w = built(); io(w).C({ type: 'setVdiv', ch: 'ch1', v: 0.5 }); trial(w); return w; },
  E06: () => {
    const w = built(); const { C } = io(w);
    C({ type: 'supplyPower', on: true }); C({ type: 'setS1', on: true });
    C({ type: 'setMeterMode', mode: 'V' }); C({ type: 'placeProbes', at: 'C' }); C({ type: 'readMeter' });
    return w;
  },
  E07: () => { const w = built(); const { C } = io(w); C({ type: 'setTrigger', mode: 'off' }); C({ type: 'armScope' }); C({ type: 'setVdiv', ch: 'ch1', v: 5 }); return w; },
  E13: () => { const w = built(); io(w).C({ type: 'dropPart', id: 'c47u', heightCm: 10 }); return w; },
  E14: () => { const w = built(); io(w).C({ type: 'placePart', id: 'l100m', slot: null }); return w; },
  E15: () => { const w = built(); io(w).C({ type: 'setPose', id: 'c47u', pose: { x: 0, y: 0, z: -30, rotationRad: 0 } }); return w; },
  E16: () => { const w = built(); const { C } = io(w); C({ type: 'setClips', on: false }); C({ type: 'placePart', id: 'c47u', slot: 'c' }); return w; },
  E17: () => { const w = built(); io(w).C({ type: 'dropPart', id: 'c47u', heightCm: 40 }); return w; },
  E18: () => { const w = built(); const { C } = io(w); C({ type: 'supplyPower', on: true }); C({ type: 'setS1', on: true }); C({ type: 'setScrews', on: false }); C({ type: 'placePart', id: 'l100m', slot: null }); return w; },
  E19: () => { const w = built(); const { C } = io(w); C({ type: 'supplyPower', on: true }); C({ type: 'closeStation' }); return w; },
  E21: () => {
    const w = built(); const { C } = io(w);
    C({ type: 'setClips', on: false }); C({ type: 'placePart', id: 'c100u', slot: null }); C({ type: 'placePart', id: 'ce100', slot: 'c', reversed: true });
    C({ type: 'supplyPower', on: true }); C({ type: 'setS1', on: true });
    return w;
  },
  E22: () => { const w = built(); const { C } = io(w); C({ type: 'supplyPower', on: true }); C({ type: 'setSupplyV', v: 20 }); return w; },
  E23: () => { const w = built(); const { C, Rn } = io(w); C({ type: 'supplyPower', on: true }); C({ type: 'setS1', on: true }); Rn(0.5); C({ type: 'setS2', on: true }); return w; },
  E24: () => {
    const w = built(); const { C, Rn } = io(w);
    h.chargeRoute(io(w).W, C, Rn); C({ type: 'supplyPower', on: false }); C({ type: 'setClips', on: false }); C({ type: 'placePart', id: 'c100u', slot: null });
    return w;
  },
  E26: () => { const w = built(); const { W, C, Rn } = io(w); h.chargeRoute(W, C, Rn); C({ type: 'setTdiv', s: 0.5 }); C({ type: 'armScope' }); Rn(0.1); C({ type: 'setS2', on: true }); h.waitRun(W, Rn, 6); C({ type: 'readPeriod', ch: 'ch1', cycles: 1 }); return w; },
  E27: () => { const w = built(); const { C } = io(w); C({ type: 'setMeterMode', mode: 'C' }); C({ type: 'placeProbes', at: 'C' }); trial(w); return w; },
  E28: () => {
    const w = built(); const { W, C, Rn } = io(w);
    C({ type: 'setScrews', on: false }); C({ type: 'placePart', id: 'l100m', slot: null }); C({ type: 'placePart', id: 'lhr', slot: 'l' }); C({ type: 'setScrews', on: true });
    trial(w); void W; void Rn;
    return w;
  },
  E29: () => { const w = built(); const { W, C, Rn } = io(w); h.chargeRoute(W, C, Rn); C({ type: 'setS2', on: true });
    for (let i = 0; i < 20 && Math.abs(w.iL) < 0.01; i++) Rn(0.05);
    C({ type: 'setS2', on: false }); return w;
  },
  E30: () => { const w = built(); io(w).C({ type: 'placePart', id: 'c47u', slot: 'cp' }); return w; },
  E32: () => {
    const w = started([SF26.OFFSET]); const { W, C, Rn } = io(w);
    C({ type: 'scopePower', on: true }); C({ type: 'setGround', at: 'GND' });
    h.mountRoute(W, C, Rn, 'c100u', 'l100m'); h.buildRoute(W, C); trial(w);
    return w;
  },
  E34: () => { const w = built(); const { C } = io(w); C({ type: 'setS2', on: true }); C({ type: 'setScrews', on: false }); C({ type: 'placePart', id: 'l100m', slot: null }); return w; },
  E35: () => { const w = built(); io(w).C({ type: 'placePart', id: 'c100u', slot: null }); return w; },
  // Sin señal en la punta flotante el disparo en bajada nunca llega: se registra en disparo libre.
  E37: () => { const w = built(); const { C } = io(w); C({ type: 'setTip', at: 'AUX' }); C({ type: 'setTrigger', mode: 'off' }); C({ type: 'armScope' }); return w; },
  E39: () => { const w = built(); io(w).C({ type: 'placeClamp', at: 'cap' }); return w; },
  E40: () => { const w = built(); const { W, C, Rn } = io(w); h.chargeRoute(W, C, Rn); C({ type: 'setTrigger', mode: 'off' }); C({ type: 'armScope' }); h.waitRun(W, Rn, 2); C({ type: 'readPeak', ch: 'ch1', n: 1 }); return w; },
};

/** Disparador de cada error de libreta (grupo `nb`) sobre la libreta ideal. */
const NB_TRIGGERS: Record<string, (w: F26World, nb: F26Notebook) => void> = {
  E08: (_w, nb) => { nb.calc.f0pred.unit = ''; },
  E09: (w, nb) => { nb.trials[0].f = String(expectedTrialF26(w, nb.trials[0]).f * 1000); },
  E10: (_w, nb) => { nb.trials[1] = { periodId: null, vpkId: null, ipkId: null, f: '', I: '' }; },
  E11: (_w, nb) => { nb.comp.cId = nb.comp.lId; },
  E12: (_w, nb) => { nb.trials[1] = clone(nb.trials[0]); },
  E20: (_w, nb) => { nb.trials[0].periodId = null; },
  E25: (w, nb) => { nb.calc.f0pred = { ...nb.calc.f0pred, value: String(expectedCalcF26(w, nb).f0pred / 1000), unit: 'Hz' }; },
  E31: (w, nb) => { const { L, C } = componentsF26(w, nb); nb.calc.f0pred = { ...nb.calc.f0pred, value: String(1 / (2 * Math.PI * L * C)), unit: 'Hz' }; },
  E33: (_w, nb) => { nb.mcq3 = 'constant'; },
  E36: (_w, nb) => { nb.mcq1 = '0'; },
  E38: (_w, nb) => { nb.quarter.UC = '-1'; },
};

describe('F26 — los 40 errores simulados', () => {
  it('el catálogo tiene 40 errores con disparador y cada uno tiene prueba', () => {
    expect(SIMULATED_ERRORS_F26).toHaveLength(40);
    const keys = SIMULATED_ERRORS_F26.map(errKeyF26);
    expect(new Set(keys).size).toBe(40);
    const covered = new Set([...Object.keys(WORLD_TRIGGERS), ...Object.keys(NB_TRIGGERS)]);
    expect(keys.filter((k) => !covered.has(k))).toEqual([]);
    for (const e of SIMULATED_ERRORS_F26) {
      const k = errKeyF26(e);
      expect(e.evidenceKey.startsWith('nb:') ? k in NB_TRIGGERS : k in WORLD_TRIGGERS, k).toBe(true);
    }
  });

  it.each(Object.keys(WORLD_TRIGGERS))('%s: el gesto deja evidencia del error', (k) => {
    const w = WORLD_TRIGGERS[k]();
    expect(ev(w, k), `${k} — eventos: ${w.events.slice(-6).map((e) => e.code).join(', ')}`).toBeGreaterThan(0);
  });

  it.each(Object.keys(NB_TRIGGERS))('%s: la libreta lo detecta y la evaluación baja', (k) => {
    const { w, nb } = ideal();
    const base = evaluateF26(w, nb).total;
    const bad = clone(nb);
    NB_TRIGGERS[k](w, bad);
    expect(notebookIssuesF26(w, bad)).toContain(`nb:${k}`);
    expect(evaluateF26(w, bad).total).toBeLessThan(base);
  });

  it('consecuencias causales: pinza invertida da corriente negativa en el primer cuarto', () => {
    const w = built();
    io(w).C({ type: 'flipClamp' });
    const ids = trial(w);
    const ipk = w.readings[ids.trials[0].ipk];
    expect(ipk.qualityFlags.some((f) => f.endsWith('INVERTED'))).toBe(true);
  });

  it('consecuencias causales: la bobina de R alta sobreamortigua (sin segundo pico)', () => {
    const w = WORLD_TRIGGERS.E28();
    const run = w.runs[w.runOrder[w.runOrder.length - 1]];
    expect(run.flags.some((f) => f.endsWith('HIGH_R'))).toBe(true);
  });

  it('consecuencias causales: el electrolítico en el lazo recibe tensión inversa y se daña (accidente)', () => {
    const w = built();
    const { W, C, Rn } = io(w);
    C({ type: 'setClips', on: false });
    C({ type: 'placePart', id: 'c100u', slot: null });
    C({ type: 'placePart', id: 'ce100', slot: 'c', reversed: false });
    C({ type: 'setClips', on: true });
    h.chargeRoute(W, C, Rn);
    C({ type: 'setS2', on: true });
    Rn(0.05);
    expect(w.caps.ce100.damaged).toBe(true);
    expect(w.safety.block?.code).toBe('CAP_DAMAGED');
    expect(w.evidence.damage).toBeGreaterThan(0);
    const e = evaluateF26(w, emptyF26Notebook());
    expect(e.components.find((c) => c.id === 'safety')!.score).toBe(0);
  });

  it('los bloqueos de seguridad impiden energizar hasta reconocerlos', () => {
    const w = WORLD_TRIGGERS.E21();
    expect(w.safety.block?.code).toBe('REVERSED_CAP');
    const { C } = io(w);
    C({ type: 'supplyPower', on: false });
    expect(C({ type: 'supplyPower', on: true }).code).toBe('BLOCKED');
  });
});

describe('F26 — escenarios docentes', () => {
  it('hay 12 escenarios', () => {
    expect(F26_SCENARIOS).toHaveLength(12);
  });

  it.each(F26_SCENARIOS)('%s: la ruta ideal termina sin errores de técnica', (s) => {
    const { w, nb } = ideal(126, [s]);
    expect(errsOf(w)).toEqual([]);
    expect(f26StageEvidence(w, nb).stationClosed).toBe(true);
    expect(evaluateF26(w, nb).total).toBeGreaterThan(0.85);
  });

  it('S03: la ruta carga a 3 V con 1 V/div', () => {
    const w = h.worldF26({ scenarios: [SF26.RANGE] });
    expect(h.routeScaleF26(w)).toEqual({ vdiv1: 1, V: 3 });
  });

  it('S09: el LC ideal conserva la energía (picos iguales)', () => {
    const { w, nb } = ideal(126, [SF26.IDEAL]);
    const pk = nb.decay.pkIds.map((id) => Math.abs(w.readings[id!].value));
    expect(rel(pk[3], pk[0])).toBeLessThan(0.02);
  });

  it('S10: las pérdidas calibradas dan una R efectiva mayor', () => {
    const a = ideal();
    const b = ideal(126, [SF26.LOSSES]);
    expect(expectedCalcF26(b.w, b.nb).Reff).toBeGreaterThan(1.8 * expectedCalcF26(a.w, a.nb).Reff);
  });

  it('S12: el multímetro sin calibrar se informa en sus lecturas', () => {
    const { w, ids } = ideal(126, [SF26.UNCAL]);
    expect(w.readings[ids.c].qualityFlags).toContain('UNCALIBRATED');
  });
});

describe('F26 — reanudación', () => {
  it('sanitizeOnResume deja el puesto en estado seguro y el libro de energía consistente', () => {
    const w = built();
    const { W, C, Rn } = io(w);
    h.chargeRoute(W, C, Rn);
    C({ type: 'supplyPower', on: true });
    C({ type: 'setS1', on: true });
    sanitizeOnResumeF26(w);
    expect(w.supply.on).toBe(false);
    expect(w.sw.s1).toBe(false);
    expect(w.sw.s2).toBe(false);
    expect(w.iL).toBe(0);
    expect(w.recording).toBeNull();
    Rn(0.5);
    expect(Math.abs(energyResidualF26(w))).toBeLessThan(1e-6);
  });

  it('S11: con el capacitor cargado a 3 V la ruta lo descarga antes de tocarlo', () => {
    const w0 = h.worldF26({ scenarios: [SF26.RESUME] });
    expect(Math.abs(w0.vNode)).toBeGreaterThan(2);
    const r = h.idealRouteF26(126, [SF26.RESUME], undefined, undefined, (w) => {
      sanitizeOnResumeF26(w);
      return w;
    });
    expect(errsOf(r.w)).toEqual([]);
    expect(parseNum(String(r.w.readings[r.ids.v0].value))).toBeGreaterThan(4);
  });
});
