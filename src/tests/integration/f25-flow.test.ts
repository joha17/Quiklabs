/**
 * F25 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 45 errores
 * F25-E01…E45 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F25World, ReadingF25 } from '../../simulation/f25-world/types';
import type { F25Command } from '../../simulation/f25-world/commands';
import { SF25, energyResidualF25, plateResidualF25 } from '../../simulation/f25-world/world';
import { emptyF25Notebook, type F25Notebook } from '../../practices/practice-f25/notebook';
import { f25StageEvidence } from '../../practices/practice-f25/evidence';
import { practiceF25Machine, f25StageName } from '../../practices/practice-f25/workflow.machine';
import { F25_WEIGHTS, evaluateF25, notebookIssuesF25 } from '../../practices/practice-f25/rubric';
import { SIMULATED_ERRORS_F25, F25_SCENARIOS, errKeyF25 } from '../../practices/practice-f25/error-scenarios';
import { sanitizeOnResumeF25 } from '../../practices/practice-f25/resume';
import { expectedCalcF25, expectedChargeF25, expectedSquareF25 } from '../../practices/practice-f25/expected-results';
import { parseNum } from '../../practices/practice-f25/notebook';
import esF25 from '../../locales/es/practiceF25.json';
import * as h from '../helpersF25';

const ev = (w: F25World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F25World, r: { id?: string }): ReadingF25 => w.readings[r.id!];
const errsOf = (w: F25World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 118, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF25(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF25(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F25World) => ({ W: () => w, C: (c: F25Command) => h.cmdF25(w, c), Rn: (s: number) => h.runF25(w, s) });

describe('F25 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f25StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF25Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f25StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f25StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF25(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF25(w, nb);
    expect(Object.values(F25_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'analysis')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF25Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f25StageEvidence(w, h.fillNotebookF25(w, h.emptyRouteIdsF25())) });
    expect(f25StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: τ medida coincide con R·C verdadero y εr con la lámina', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF25(w, nb);
    const tauTrue = w.resistors.r100k.R * w.caps.c10u.C;
    expect(rel(ec.tau, tauTrue)).toBeLessThan(0.03);
    expect(rel(ec.rc, 100e3 * 10e-6)).toBeLessThan(0.02);
    expect(rel(ec.er, w.params.plates.er)).toBeLessThan(0.08);
    expect(ec.uRatio).toBeGreaterThan(1.5);
    expect(evaluateF25(w, nb).total).toBeGreaterThan(0.95);
  });

  it('modo curricular: τ = RC nominal, C del aire = ε₀A/d y εr = 2,5', () => {
    const { w, nb } = ideal(118, [], 'CURRICULAR');
    const ec = expectedCalcF25(w, nb);
    expect(rel(ec.tau, 1)).toBeLessThan(0.01);
    const c0 = ((8.8541878128e-12 * 0.01) / 0.004) * 1e12;
    expect(rel(ec.cAir, c0)).toBeLessThan(0.01);
    expect(rel(ec.er, 2.5)).toBeLessThan(0.01);
  });

  it('cierra el libro de energía del circuito y el de las placas', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(118, [], mode);
      expect(Math.abs(energyResidualF25(w))).toBeLessThan(1e-6);
      expect(Math.abs(plateResidualF25(w))).toBeLessThan(1e-12);
      expect(w.energy.heat).toBeGreaterThan(0);
    }
  });
});

// ─────────────────────────── 45 errores ───────────────────────────

type Fixture = () => { w: F25World; nb?: F25Notebook; check?: (w: F25World, nb?: F25Notebook) => void };

function base(opts: Parameters<typeof h.worldF25>[0] = {}) {
  const w = h.worldF25(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF25(w, { type: 'equipPpe', item, on: true });
  h.cmdF25(w, { type: 'startWork' });
  return w;
}

/** Preparación como la ruta: masa en GND, vernier en cero con la galga, electrómetro en cero y calibrado. */
function ready(opts: Parameters<typeof h.worldF25>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  return w;
}

/** Componentes medidos y circuito armado (fuente a 5 V encendida, conmutador abierto). */
function built(opts: Parameters<typeof h.worldF25>[0] = {}) {
  const w = ready(opts);
  const { W, C, Rn } = io(w);
  h.componentsRoute(W, C, Rn, h.emptyRouteIdsF25());
  h.buildRoute(W, C);
  return w;
}

/** Registro con disparo en subida mientras el conmutador pasa a carga. */
function captureCharge(w: F25World) {
  const { W, C, Rn } = io(w);
  C({ type: 'setTrigger', mode: 'rise' });
  C({ type: 'armScope' });
  Rn(0.2);
  C({ type: 'setSwitch', pos: 'charge' });
  h.waitRun(W, Rn, 10 * w.scope.tdiv + 2);
}

/** Placas con la batería conectada, esperadas, y una lectura de carga. */
function plateQ(w: F25World) {
  const { C, Rn } = io(w);
  C({ type: 'connectBattery', on: true });
  Rn(3);
  return C({ type: 'readElectrometer', qty: 'Q' });
}

const nbWith = (mut: (nb: F25Notebook, w: F25World, ids: h.RouteIdsF25) => void, seed = 118, scenarios: string[] = []) => {
  const { w, nb, ids } = ideal(seed, scenarios);
  mut(nb, w, ids);
  return { w, nb };
};

const flagsOf = (w: F25World, r: { id?: string }) => R(w, r).qualityFlags;

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = built();
    h.cmdF25(w, { type: 'placePart', id: 'r56k', slot: 'rp' });
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 10);
    return { w, check: () => expect(w.caps.c10u.v).toBeLessThan(2.5) };
  },
  E02: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    h.componentsRoute(W, C, Rn, h.emptyRouteIdsF25());
    C({ type: 'placePart', id: 'r100k', slot: null });
    C({ type: 'placePart', id: 'jumper01', slot: 'rs' });
    h.buildRoute(W, C);
    C({ type: 'setSwitch', pos: 'charge' });
    Rn(0.1);
    return { w };
  },
  E03: () => {
    const w = built();
    h.cmdF25(w, { type: 'setMeterMode', mode: 'V' });
    h.cmdF25(w, { type: 'placeProbes', at: 'series' });
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 5);
    return { w, check: () => expect(w.caps.c10u.v).toBeLessThan(1) };
  },
  E04: () => {
    const w = built();
    h.cmdF25(w, { type: 'setMeterMode', mode: 'A' });
    h.cmdF25(w, { type: 'placeProbes', at: 'source' });
    return { w, check: () => expect(w.meter.fuseOk).toBe(false) };
  },
  E05: () => {
    const w = built();
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 6);
    const r = h.cmdF25(w, { type: 'touchCap', id: 'c10u' });
    return { w, check: () => expect(r.code).toBe('CHARGED_CAP') };
  },
  E06: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    h.componentsRoute(W, C, Rn, h.emptyRouteIdsF25());
    C({ type: 'flipCap' });
    h.buildRoute(W, C);
    C({ type: 'setSwitch', pos: 'charge' });
    Rn(2);
    return { w, check: () => {
      expect(w.caps.c10u.damaged).toBe(true);
      expect(w.safety.block?.code).toBe('CAP_DAMAGED');
      expect(evaluateF25(w, emptyF25Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    } };
  },
  E07: () => {
    const w = built();
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.cmdF25(w, { type: 'placePart', id: 'r100k', slot: null });
    return { w, check: () => expect(w.slots.rs).toBeNull() };
  },
  E08: () => {
    const w = built();
    h.cmdF25(w, { type: 'setMeterMode', mode: 'V' });
    h.cmdF25(w, { type: 'placeProbes', at: 'C' });
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 1.2);
    const r = h.cmdF25(w, { type: 'readMeter' });
    return { w, check: () => expect(flagsOf(w, r)).toContain('TRANSIENT') };
  },
  E09: () => nbWith((nb) => (nb.charge.tau = String(parseNum(nb.charge.tau) * 5))),
  E10: () => nbWith((nb) => (nb.comp.cNom = '1e-8')),
  E11: () => nbWith((nb) => (nb.plateRows[0].cond = 'Q')),
  E12: () => {
    const w = ready();
    h.cmdF25(w, { type: 'setSlab', f: 0.5 });
    const r = plateQ(w);
    return { w, check: () => expect(flagsOf(w, r)).toContain('PARTIAL') };
  },
  E13: () => {
    const w = ready();
    h.cmdF25(w, { type: 'setSlab', f: 1 });
    h.cmdF25(w, { type: 'setGap', mm: 3 });
    return { w, check: () => expect(w.plates.d).toBeGreaterThanOrEqual(w.params.plates.slabT - 1e-9) };
  },
  E14: () => {
    const w = ready();
    const r = h.cmdF25(w, { type: 'readGap', faces: 'outer', viewDeg: 0 });
    return { w, check: () => expect(R(w, r).value - w.plates.d * 1000).toBeGreaterThan(3.5) };
  },
  E15: () => {
    const w = built();
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 3);
    h.cmdF25(w, { type: 'setSwitch', pos: 'open' });
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    return { w };
  },
  E16: () => nbWith((nb) => (nb.mcq1 = 'grows')),
  E17: () => {
    const w = ready();
    h.cmdF25(w, { type: 'setGap', mm: 9 });
    h.cmdF25(w, { type: 'lockCarriage', on: true });
    const r = plateQ(w);
    return { w, check: () => expect(flagsOf(w, r)).toContain('EDGE') };
  },
  E18: () => {
    const w = built();
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.cmdF25(w, { type: 'setMeterMode', mode: 'ohm' });
    h.cmdF25(w, { type: 'placeProbes', at: 'R' });
    h.runF25(w, 2);
    const r = h.cmdF25(w, { type: 'readMeter' });
    return { w, check: () => expect(flagsOf(w, r)).toContain('POWERED') };
  },
  E19: () => {
    const w = built();
    h.cmdF25(w, { type: 'dischargeKey', on: true });
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 6);
    return { w, check: () => expect(w.caps.c10u.v).toBeLessThan(1) };
  },
  E20: () => nbWith((nb) => (nb.mcq3 = 'decreases')),
  E21: () => {
    const w = base();
    h.cmdF25(w, { type: 'connectElectrometer', on: true });
    h.runF25(w, 3);
    const r = h.cmdF25(w, { type: 'readElectrometer', qty: 'V' });
    return { w, check: () => expect(flagsOf(w, r)).toContain('NO_ZERO') };
  },
  E22: () => {
    const w = built();
    h.cmdF25(w, { type: 'setVdiv', ch: 'ch2', v: 0.5 });
    h.cmdF25(w, { type: 'setTdiv', s: 1 });
    captureCharge(w);
    const r = h.cmdF25(w, { type: 'readCursor', ch: 'ch2', tS: 9 });
    return { w, check: () => expect(R(w, r).value).toBeLessThanOrEqual(2.001) };
  },
  E23: () => {
    const w = ready();
    h.cmdF25(w, { type: 'connectElectrometer', on: false });
    const r = h.cmdF25(w, { type: 'readElectrometer', qty: 'Q' });
    return { w, check: () => expect(R(w, r).valid).toBe(false) };
  },
  E24: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    h.componentsRoute(W, C, Rn, h.emptyRouteIdsF25());
    C({ type: 'placePart', id: 'r100k', slot: null });
    C({ type: 'placePart', id: 'r56k', slot: 'rs' });
    h.buildRoute(W, C);
    C({ type: 'setTdiv', s: 2 });
    captureCharge(w);
    const r = C({ type: 'readCrossing', ch: 'ch2', levelV: 3.16 });
    return { w, check: () => expect(flagsOf(w, r)).toContain('LOW_RATE') };
  },
  E25: () => {
    const w = ready();
    h.cmdF25(w, { type: 'lockCarriage', on: true });
    h.cmdF25(w, { type: 'placeRef', on: true });
    const r = plateQ(w);
    return { w, check: () => expect(flagsOf(w, r)).toContain('CREF') };
  },
  E26: () => {
    const w = ready();
    h.cmdF25(w, { type: 'lockCarriage', on: true });
    h.cmdF25(w, { type: 'setTilt', deg: 1.5 });
    const r = plateQ(w);
    return { w, check: () => expect(flagsOf(w, r)).toContain('TILTED') };
  },
  E27: () => {
    const w = base();
    h.cmdF25(w, { type: 'connectElectrometer', on: true });
    h.runF25(w, 3);
    h.cmdF25(w, { type: 'zeroElectrometer' });
    const r = plateQ(w);
    return { w, check: () => expect(flagsOf(w, r)).toContain('UNCALIBRATED') };
  },
  E28: () => {
    const w = ready();
    const r = plateQ(w);
    return { w, check: () => expect(flagsOf(w, r)).toContain('DRIFT') };
  },
  E29: () => {
    const w = ready();
    const r = h.cmdF25(w, { type: 'readGap', faces: 'inner', viewDeg: 30 });
    return { w, check: () => expect(Math.abs(R(w, r).value - w.plates.d * 1000)).toBeGreaterThan(0.05) };
  },
  E30: () => {
    const w = ready();
    h.cmdF25(w, { type: 'setMeterMode', mode: 'V' });
    h.cmdF25(w, { type: 'placeProbes', at: 'source' });
    const r = h.cmdF25(w, { type: 'readMeter' });
    return { w, check: () => expect(flagsOf(w, r)).toContain('UNSTABLE') };
  },
  E31: () => nbWith((nb) => (nb.charge.crossId = null)),
  E32: () => {
    const w = built();
    h.cmdF25(w, { type: 'setTdiv', s: 1 });
    h.cmdF25(w, { type: 'setTrigger', mode: 'rise' });
    h.cmdF25(w, { type: 'armScope' });
    h.runF25(w, 0.2);
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 1);
    h.cmdF25(w, { type: 'setVdiv', ch: 'ch2', v: 5 });
    return { w, check: () => expect(w.runs[w.runOrder[w.runOrder.length - 1]].flags).toContain('CONFIG_CHANGED') };
  },
  E33: () => nbWith((nb) => (nb.dischargeRows[0].v0Id = nb.dischargeRows[1].v0Id)),
  E34: () => nbWith((nb) => (nb.setup.side.value = '10')),
  E35: () => nbWith((nb, w) => {
    const t = expectedChargeF25(w, nb.charge).tau;
    nb.charge.tau = (Math.round(t * 10) / 10).toFixed(1);
  }),
  E36: () => nbWith((nb) => (nb.dischargeRows[0].tau = `-${nb.dischargeRows[0].tau}`)),
  E37: () => nbWith((nb) => (nb.dischargeRows[1] = { ...nb.dischargeRows[0] })),
  E38: () => nbWith((nb) => (nb.calc.tau.uncertainty = '1e-9')),
  E39: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    h.componentsRoute(W, C, Rn, h.emptyRouteIdsF25());
    C({ type: 'flipCap' });
    h.buildRoute(W, C);
    C({ type: 'setTdiv', s: 1 });
    captureCharge(w);
    return { w, check: () => expect(w.runs[w.runOrder[0]].flags).toContain('POST_DAMAGE') };
  },
  E40: () => {
    const w = built();
    const r = h.cmdF25(w, { type: 'closeStation' });
    return { w, check: () => {
      expect(r.code).toBe('UNSAFE');
      expect(w.evidence.stationClosed).toBeFalsy();
    } };
  },
  E41: () => {
    const w = built();
    h.cmdF25(w, { type: 'setTdiv', s: 0.1 });
    captureCharge(w);
    const r = h.cmdF25(w, { type: 'readCrossing', ch: 'ch2', levelV: 2 });
    return { w, check: () => expect(flagsOf(w, r)).toContain('SHORT_WINDOW') };
  },
  E42: () => {
    // Registro libre: el CH1 (en N1) sube de 0 a 5 V al pasar el conmutador a carga y su cruce no es el del capacitor.
    const w = built();
    h.cmdF25(w, { type: 'setTdiv', s: 0.5 });
    h.cmdF25(w, { type: 'setTrigger', mode: 'off' });
    h.cmdF25(w, { type: 'armScope' });
    h.runF25(w, 0.5);
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.waitRun(() => w, (x) => h.runF25(w, x), 6);
    const r = h.cmdF25(w, { type: 'readCrossing', ch: 'ch1', levelV: 2 });
    return { w, check: () => expect(flagsOf(w, r)).toContain('NOT_CAPACITOR') };
  },
  E43: () => {
    const w = built();
    h.cmdF25(w, { type: 'setGround', at: 'N2' });
    return { w, check: () => {
      expect(w.safety.block?.code).toBe('GROUND_LOOP');
      expect(h.cmdF25(w, { type: 'acknowledge' }).code).toBe('GROUND_STILL_N2');
    } };
  },
  E44: () => nbWith((nb) => (nb.mcq2 = 'jumps')),
  E45: () => nbWith((nb, w) => (nb.square.vpp = String(expectedSquareF25(w, nb.square).half))),
};

describe('F25 — los 45 errores simulables', () => {
  it('el catálogo tiene 45 códigos con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F25).toHaveLength(45);
    const fb = (esF25 as { f25fb: Record<string, string> }).f25fb;
    for (const e of SIMULATED_ERRORS_F25) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF25(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F25.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF25(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF25(fx.w, fx.nb ?? emptyF25Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F25 — escenarios docentes', () => {
  it.each(F25_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(118, [s]);
    const flags = f25StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF25(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF25({ scenarios: [s as never] });
    expect(W(SF25.SHORT_R).resistors.r56k.R).toBeLessThan(25e3);
    expect(W(SF25.LONG_R).resistors.r100k.R).toBeGreaterThan(200e3);
    expect(W(SF25.LOW_C).caps.c10u.C).toBeLessThan(6e-6);
    expect(W(SF25.HIGH_C).caps.c10u.C).toBeGreaterThan(18e-6);
    expect(W(SF25.AIR).plates.d).toBeCloseTo(0.006, 6);
    expect(W(SF25.PARTIAL).plates.slabF).toBe(0.5);
    expect(W(SF25.FULL).plates.slabF).toBe(1);
    expect(W(SF25.FIXED_V).plates.battery).toBe(true);
    expect(W(SF25.FIXED_Q).plates.battery).toBe(false);
    expect(Math.abs(W(SF25.FIXED_Q).plates.Q)).toBeGreaterThan(0);
    expect(W(SF25.LEAK).caps.c10u.leakR).toBe(2e6);
    expect(W(SF25.POLARITY).capReversed).toBe(true);
  });

  it('S11: con la fuga grande la carga queda por debajo de la fuente', () => {
    const vEnd = (s: string[]) => {
      const w = built({ scenarios: s as never });
      h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
      h.runF25(w, 10);
      return w.caps.c10u.v;
    };
    expect(vEnd([SF25.LEAK])).toBeLessThan(vEnd([]) - 0.15);
  });
});

describe('F25 — seguridad y reanudación', () => {
  it('electrolítico al revés: se daña, bloquea y anula la seguridad hasta reemplazarlo', () => {
    const fx = FIXTURES.E06();
    const w = fx.w;
    const { C } = io(w);
    expect(C({ type: 'readMeter' }).code).toBe('BLOCKED');
    expect(C({ type: 'acknowledge' }).code).toBe('CAP_STILL_DAMAGED');
    C({ type: 'supplyPower', on: false });
    expect(C({ type: 'replacePart', id: 'c10u' }).ok).toBe(true);
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    expect(w.caps.c10u.damaged).toBe(false);
  });

  it('el cierre se rechaza con la fuente encendida, el capacitor cargado o la batería conectada', () => {
    const w = built();
    const { C, Rn } = io(w);
    C({ type: 'setSwitch', pos: 'charge' });
    Rn(6);
    expect(C({ type: 'closeStation' }).code).toBe('UNSAFE');
    C({ type: 'supplyPower', on: false });
    expect(C({ type: 'closeStation' }).code).toBe('UNSAFE');
    C({ type: 'setSwitch', pos: 'discharge' });
    Rn(8);
    C({ type: 'connectBattery', on: true });
    expect(C({ type: 'closeStation' }).code).toBe('UNSAFE');
    C({ type: 'connectBattery', on: false });
    C({ type: 'groundPlates' });
    expect(C({ type: 'closeStation' }).ok).toBe(true);
  });

  it('sin EPP no se opera; la reanudación apaga la fuente y cierra el registro', () => {
    const w = h.worldF25();
    expect(h.cmdF25(w, { type: 'supplyPower', on: true }).code).toBe('PPE');
    const v = built();
    const { C, Rn } = io(v);
    C({ type: 'setTrigger', mode: 'off' });
    C({ type: 'armScope' });
    C({ type: 'setSwitch', pos: 'charge' });
    Rn(1);
    sanitizeOnResumeF25(v);
    expect(v.supply.on).toBe(false);
    expect(v.recording).toBeNull();
    expect(v.scope.armed).toBe(false);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F25World) => JSON.parse(JSON.stringify(x)) as F25World;
    const { w } = h.idealRouteF25(118, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF25(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
