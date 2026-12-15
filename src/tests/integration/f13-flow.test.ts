/**
 * F13 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F13-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F13World, ReadingF13 } from '../../simulation/f13-world/types';
import type { F13Command } from '../../simulation/f13-world/commands';
import { SF13, energyBalanceF13, obstacleZF13, springMovingF13, swingingF13, xEqF13 } from '../../simulation/f13-world/world';
import { conservedTotalsF13 } from '../../simulation/f13-world/conservation';
import { massBottomZ, overlapsF13 } from '../../simulation/f13-world/geometry';
import { emptyF13Notebook, type F13Notebook } from '../../practices/practice-f13/notebook';
import { f13StageEvidence } from '../../practices/practice-f13/evidence';
import { practiceF13Machine, f13StageName } from '../../practices/practice-f13/workflow.machine';
import { F13_WEIGHTS, evaluateF13, notebookIssuesF13 } from '../../practices/practice-f13/rubric';
import { SIMULATED_ERRORS_F13, F13_SCENARIOS, errKeyF13 } from '../../practices/practice-f13/error-scenarios';
import { sanitizeOnResumeF13 } from '../../practices/practice-f13/resume';
import { expectedCalcF13, expectedDynRowF13, expectedOscF13, expectedPendRowF13 } from '../../practices/practice-f13/expected-results';
import { pendulumPeriod, rad } from '../../simulation/models/f13/equations';
import esF13 from '../../locales/es/practiceF13.json';
import * as h from '../helpersF13';

const ev = (w: F13World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F13World, r: { id?: string }): ReadingF13 => w.readings[r.id!];

function ideal(seed = 113, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF13(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF13(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F13World) => ({ W: () => w, C: (c: F13Command) => h.cmdF13(w, c), Rn: (s: number) => h.runF13(w, s) });
const errsOf = (w: F13World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);

describe('F13 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f13StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF13Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f13StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f13StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF13(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF13(w, nb);
    expect(Object.values(F13_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'analysis')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = h.worldF13();
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF13(w, { type: 'equipPpe', item, on: true });
    h.cmdF13(w, { type: 'startWork' });
    const actor = createActor(practiceF13Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f13StageEvidence(w, h.fillNotebookF13(w, h.emptyRouteIdsF13())) });
    expect(f13StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: k estática ≈ k dinámica ≈ k verdadera, g ≈ 9,81 y T(60°)/T(5°) ≈ 1,073', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF13(w, nb);
    expect(Math.abs(ec.kDyn / w.params.k - 1)).toBeLessThan(0.02);
    expect(Math.abs(ec.kStatic / w.params.k - 1)).toBeLessThan(0.06);
    expect(Math.abs(ec.kStatic - ec.kDyn)).toBeLessThan(2.5 * Math.hypot(ec.uKStatic, ec.uKDyn) + 0.5);
    expect(Math.abs(ec.g - 9.81)).toBeLessThan(0.03);
    expect(ec.ratio).toBeGreaterThan(1.065);
    expect(ec.ratio).toBeLessThan(1.08);
    // Cada fila del péndulo coincide con el periodo exacto de su L y su amplitud.
    for (const row of nb.pendRows) {
      const e = expectedPendRowF13(w, row);
      expect(Math.abs(e.T / e.Tpred - 1)).toBeLessThan(0.004);
    }
    expect(notebookIssuesF13(w, nb)).toEqual([]);
  });

  it('modo curricular: MAS ideal, T² ∝ m sin masa propia y periodo del resorte = 2π√(m/k)', () => {
    const { w, nb } = ideal(113, [], 'CURRICULAR');
    expect(w.params.springMass).toBe(0);
    for (const row of nb.dynRows) {
      const e = expectedDynRowF13(w, nb, row);
      const T = 2 * Math.PI * Math.sqrt(e.m / 40);
      expect(Math.abs(e.T - T)).toBeLessThan(0.003);
    }
    expect(expectedOscF13(w, nb).decay).toBeGreaterThan(0.97);
  });

  it('conserva la masa (portamasas, discos y aleta) y la energía con la disipación contada', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(113, [], mode);
      expect(conservedTotalsF13(w).massKg).toBeCloseTo(w.initialTotals.massKg, 12);
    }
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const w = ready({ scientificMode: mode });
      load(w, 2);
      h.cmdF13(w, { type: 'pullMass', dzCm: 4 });
      h.cmdF13(w, { type: 'releaseMass', vCmS: 0 });
      h.cmdF13(w, { type: 'pullBob', angleDeg: 30, lateralDeg: 0 });
      h.cmdF13(w, { type: 'releaseBob', vDegS: 0 });
      const e0 = w.energy.spring0;
      h.runF13(w, 8);
      const b = energyBalanceF13(w);
      expect(Math.abs(b.spring)).toBeLessThan(1e-6 * Math.max(1, e0 * 1e3));
      expect(Math.abs(b.pendulum)).toBeLessThan(2e-6);
      if (mode === 'REALISTIC') expect(w.energy.springLost).toBeGreaterThan(0);
    }
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F13World; nb?: F13Notebook; check?: (w: F13World, nb?: F13Notebook) => void };

const base = (opts: Parameters<typeof h.worldF13>[0] = {}) => {
  const w = h.worldF13(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF13(w, { type: 'equipPpe', item, on: true });
  h.cmdF13(w, { type: 'startWork' });
  return w;
};

type ReadyOpts = Parameters<typeof h.worldF13>[0] & {
  secure?: boolean; latch?: boolean; guard?: 'off' | 'ring' | 'beam'; connect?: boolean; range?: number; rate?: number; zero?: boolean; calibrate?: boolean;
};

/** Montaje como la ruta (bases, pestillo, protección, detector, cero y escala), con interruptores para fallar. */
const ready = (opts: ReadyOpts = {}) => {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  if (opts.secure ?? true) {
    C({ type: 'secureBase', stand: 'spring', on: true });
    C({ type: 'secureBase', stand: 'pendulum', on: true });
  }
  C({ type: 'hangSpring', on: true });
  if (opts.latch ?? true) C({ type: 'latchHook', on: true });
  C({ type: 'setGuard', pos: opts.guard ?? 'ring' });
  if (opts.connect ?? true) C({ type: 'connectSensor', on: true });
  C({ type: 'setRange', idx: opts.range ?? 1 });
  C({ type: 'setRate', hz: opts.rate ?? 50 });
  C({ type: 'placeReference', pos: 'near' });
  h.settle(W, C, Rn);
  if (opts.zero ?? true) C({ type: 'zeroSensor' });
  C({ type: 'placeReference', pos: 'far' });
  Rn(0.2);
  if (opts.calibrate ?? true) C({ type: 'calibrateSensor' });
  C({ type: 'placeReference', pos: 'aside' });
  return w;
};

/** Portamasas colgado con n discos centrados, en reposo. */
const load = (w: F13World, n: number) => {
  const { W, C } = io(w);
  C({ type: 'attachHanger', on: true });
  h.setDisks(W, C, n);
};

/** Bajar 4 cm, soltar (con la velocidad dada) y registrar `s` segundos. */
const swing = (w: F13World, opts: { v?: number; s?: number; during?: () => void } = {}) => {
  const { C, Rn } = io(w);
  C({ type: 'pullMass', dzCm: 4 });
  C({ type: 'releaseMass', vCmS: opts.v ?? 0 });
  Rn(0.3);
  C({ type: 'startRecording' });
  Rn(1);
  opts.during?.();
  Rn(opts.s ?? 3);
  C({ type: 'stopRecording' });
  return R(w, C({ type: 'readCrest', n: 1 }));
};

/** Fotopuerta conectada a la altura del centro del balín, con la longitud dada. */
const pendReady = (w: F13World, cm = 100) => {
  const { C } = io(w);
  C({ type: 'connectGate', on: true });
  C({ type: 'setLength', cm });
  C({ type: 'setGateHeight', cm: h.bobZF13(w) });
};

const eq = (w: F13World) => R(w, h.cmdF13(w, { type: 'readEquilibrium' }));

const nbWith = (mut: (nb: F13Notebook, w: F13World, ids: h.RouteIdsF13) => void, seed = 113, scenarios: string[] = []) => {
  const { w, nb, ids } = ideal(seed, scenarios);
  mut(nb, w, ids);
  return { w, nb };
};

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = ready({ latch: false });
    load(w, 2);
    const r = h.cmdF13(w, { type: 'pullMass', dzCm: 5 });
    return { w, check: () => {
      expect(r.code).toBe('SLIPPED');
      expect(w.spring.fallen).toBe(true);
      expect(w.spring.onHook).toBe(false);
      expect(w.safety.block?.code).toBe('MASS_FELL');
      expect(evaluateF13(w, emptyF13Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    } };
  },
  E02: () => {
    const w = ready();
    load(w, 1);
    h.cmdF13(w, { type: 'pullMass', dzCm: 4 });
    h.cmdF13(w, { type: 'releaseMass', vCmS: 0 });
    h.runF13(w, 0.1);
    const r = eq(w);
    return { w, check: () => {
      expect(r.qualityFlags).toContain('MOVING');
      expect(Math.abs(r.value - r.trueValue)).toBeGreaterThan(0.005);
    } };
  },
  E03: () => {
    const w = ready();
    load(w, 1);
    const r = swing(w, { v: 25 });
    return { w, check: () => {
      expect(r.qualityFlags).toContain('PUSHED');
      expect(w.spring.releaseV).toBeCloseTo(0.25, 6);
    } };
  },
  E04: () => {
    const w = ready();
    load(w, 3);
    h.cmdF13(w, { type: 'setJack', cm: 55 });
    h.runF13(w, 1.2);
    const r = eq(w);
    return { w, check: () => {
      expect(r.qualityFlags).toContain('NEAR');
      expect(r.value).toBe(w.params.sensor.minM);
      expect(r.trueValue).toBeLessThan(w.params.sensor.minM);
    } };
  },
  E05: () => {
    const w = ready({ guard: 'beam' });
    load(w, 1);
    const r = swing(w);
    const run = w.runs[r.run!];
    return { w, check: () => {
      expect(r.qualityFlags).toContain('FALSE_ECHO');
      // Picos falsos: muestras que el detector «vio» a su distancia mínima.
      expect(run.samples.filter((s) => s.d <= w.params.sensor.minM + 1e-9).length).toBeGreaterThan(3);
    } };
  },
  E06: () => {
    const w = ready();
    load(w, 1);
    const r = swing(w, { during: () => h.cmdF13(w, { type: 'addDisk', offsetCm: 0 }) });
    return { w, check: () => {
      expect(r.qualityFlags).toContain('JOLT');
      expect(w.spring.disks).toBe(2);
    } };
  },
  E07: () => nbWith((nb, w) => {
    const r = w.readings[nb.staticRows[1].eqId!];
    nb.staticRows[1].m = (((r.disks ?? 0) * parseFloat(nb.setup.m4.value)) / 4000).toFixed(6);
  }),
  E08: () => nbWith((nb, w) => (nb.osc.A = expectedOscF13(w, nb).Araw.toFixed(4))),
  E09: () => nbWith((nb, w) => {
    const e = expectedDynRowF13(w, nb, nb.dynRows[0]);
    nb.dynRows[0].N = String(e.N + 1);
    nb.dynRows[0].T = (e.dt / (e.N + 1)).toFixed(5);
  }),
  E10: () => nbWith((nb, w) => (nb.pendRows[1].Tpred = expectedPendRowF13(w, nb.pendRows[1]).TdegSeries.toPrecision(6))),
  E11: () => {
    const w = ready();
    pendReady(w);
    h.cmdF13(w, { type: 'pullBob', angleDeg: 5, lateralDeg: 2 });
    h.cmdF13(w, { type: 'releaseBob', vDegS: 0 });
    h.runF13(w, 3.2);
    const r = R(w, h.cmdF13(w, { type: 'readGatePeriod' }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('CONICAL');
      expect(Math.abs(w.pendulum.releasePhi)).toBeGreaterThan(rad(1.5));
    } };
  },
  E12: () => nbWith((nb, w) => (nb.pendRows[1].Tpred = expectedPendRowF13(w, nb.pendRows[1]).T0.toPrecision(6))),
  E13: () => {
    const w = ready();
    pendReady(w);
    h.cmdF13(w, { type: 'pullBob', angleDeg: 10, lateralDeg: 0 });
    h.cmdF13(w, { type: 'releaseBob', vDegS: 0 });
    h.runF13(w, 0.4);
    const om = w.pendulum.omega;
    // Un centímetro más de hilo: el balín sigue cortando el haz, pero se tiró de él oscilando.
    h.cmdF13(w, { type: 'setLength', cm: 101 });
    const om2 = w.pendulum.omega;
    h.runF13(w, 3);
    const r = R(w, h.cmdF13(w, { type: 'readGatePeriod' }));
    return { w, check: () => {
      expect(om2 / om).toBeCloseTo((1 / 1.01) ** 2, 6);
      expect(r.qualityFlags).toContain('LENGTH_CHANGED');
    } };
  },
  E14: () => nbWith((nb, w) => (nb.pendRows[0].L = expectedPendRowF13(w, nb.pendRows[0]).Ltop.toFixed(4))),
  E15: () => nbWith((nb, w) => (nb.calc.f100.value = expectedCalcF13(w, nb).T100.toPrecision(5))),
  E16: () => nbWith((nb) => (nb.mcq = 'shm')),
  E17: () => {
    const w = ready();
    h.cmdF13(w, { type: 'attachHanger', on: true });
    h.cmdF13(w, { type: 'addDisk', offsetCm: 1.2 });
    h.cmdF13(w, { type: 'addDisk', offsetCm: 1.2 });
    const r = swing(w);
    return { w, check: () => {
      expect(r.qualityFlags).toContain('SWAY');
      expect(w.spring.offsetCm).toBeCloseTo(1.2, 6);
      expect(Math.abs(w.spring.sway) + Math.abs(w.spring.swayV)).toBeGreaterThan(0);
    } };
  },
  E18: () => nbWith((nb) => (nb.osc.decay = '1')),
  E19: () => nbWith((nb, w, ids) => {
    const run = w.readings[ids.ca[0]].run!;
    nb.osc.c2Id = h.cmdF13(w, { type: 'readCrest', n: 2, run }).id!;
  }),
  E20: () => {
    const w = ready();
    load(w, 1);
    h.cmdF13(w, { type: 'pullMass', dzCm: 4 });
    h.cmdF13(w, { type: 'releaseMass', vCmS: 0 });
    h.runF13(w, 0.5);
    const r = h.cmdF13(w, { type: 'closeStation' });
    return { w, check: () => {
      expect(r.code).toBe('MOVING');
      expect(w.evidence.stationClosed).toBeUndefined();
    } };
  },
  E21: () => {
    const w = ready({ zero: false, calibrate: false });
    load(w, 1);
    const r = eq(w);
    return { w, check: () => {
      expect(r.qualityFlags).toContain('NO_ZERO');
      expect(Math.abs(r.value - r.trueValue)).toBeGreaterThan(0.004);
    } };
  },
  E22: () => {
    const w = ready({ range: 0 });
    load(w, 1);
    const r = eq(w);
    return { w, check: () => {
      expect(r.qualityFlags).toContain('CLIPPED');
      expect(r.value).toBe(0.6);
      expect(r.trueValue).toBeGreaterThan(0.65);
    } };
  },
  E23: () => {
    const w = ready({ connect: false });
    load(w, 1);
    const r = eq(w);
    return { w, check: () => {
      expect(r.qualityFlags).toContain('UNPLUGGED');
      expect(r.valid).toBe(false);
    } };
  },
  E24: () => {
    const w = ready({ rate: 10 });
    load(w, 1);
    const r = swing(w);
    return { w, check: () => {
      expect(r.qualityFlags).toContain('LOW_RATE');
      expect(r.resolution).toBeCloseTo(0.1, 9);
    } };
  },
  E25: () => {
    const w = ready();
    load(w, 1);
    h.cmdF13(w, { type: 'placeReference', pos: 'near' });
    const r = eq(w);
    return { w, check: () => {
      expect(r.qualityFlags).toContain('OCCLUDED');
      expect(r.value).toBeCloseTo(0.25, 2);
    } };
  },
  E26: () => {
    const w = ready();
    load(w, 1);
    h.cmdF13(w, { type: 'tiltSensor', deg: 8 });
    h.runF13(w, 1.2);
    const r = eq(w);
    return { w, check: () => {
      expect(r.qualityFlags).toContain('TILTED');
      expect(r.value).toBeGreaterThan(r.trueValue + 0.005);
    } };
  },
  E27: () => {
    const w = ready({ calibrate: false, scenarios: [SF13.UNCAL] });
    load(w, 1);
    const r = eq(w);
    return { w, check: () => {
      expect(r.qualityFlags).toContain('UNCALIBRATED');
      expect(w.sensor.scale).toBe(1.06);
      expect(r.value).toBeGreaterThan(r.trueValue + 0.02);
    } };
  },
  E28: () => {
    const w = ready({ secure: false });
    load(w, 2);
    const r = swing(w, { s: 5 });
    return { w, check: () => {
      expect(w.spring.driftCm).toBeGreaterThan(0.05);
      expect(r.qualityFlags).toContain('DRIFT');
    } };
  },
  E29: () => {
    const w = ready();
    const r = R(w, h.cmdF13(w, { type: 'readScale', target: 'bottom', viewDeg: 12 }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('PARALLAX');
      expect(Math.abs(r.value - r.trueValue)).toBeGreaterThan(3);
    } };
  },
  E30: () => {
    const w = ready();
    load(w, 1);
    h.cmdF13(w, { type: 'setJack', cm: 5 });
    const r = eq(w);
    return { w, check: () => expect(r.qualityFlags).toContain('UNSTABLE') };
  },
  E31: () => nbWith((nb) => (nb.setup.mH = { value: '50', uncertainty: '', readingId: null })),
  E32: () => {
    const w = ready();
    load(w, 1);
    const r = swing(w, { during: () => h.cmdF13(w, { type: 'setRange', idx: 0 }) });
    return { w, check: () => {
      expect(r.qualityFlags).toContain('CONFIG_CHANGED');
      expect(w.configVersion).toBeGreaterThan(1);
    } };
  },
  E33: () => nbWith((nb, _w, ids) => (nb.dynRows[0].bId = ids.cb[1])),
  E34: () => nbWith((nb, w) => (nb.dynRows[1].m = (expectedDynRowF13(w, nb, nb.dynRows[1]).m * 1000).toFixed(3))),
  E35: () => nbWith((nb, w) => {
    const i = nb.dynRows.findIndex((r) => {
      const e = expectedDynRowF13(w, nb, r);
      return Math.abs(e.Tr - e.T) > 5e-4;
    });
    nb.dynRows[i].T = String(expectedDynRowF13(w, nb, nb.dynRows[i]).Tr);
  }),
  E36: () => nbWith((nb, w) => (nb.calc.kStatic.value = (-expectedCalcF13(w, nb).kStatic).toPrecision(5))),
  E37: () => nbWith((nb) => (nb.dynRows[2] = { aId: null, bId: null, m: '', N: '', T: '' })),
  E38: () => nbWith((nb, w) => (nb.calc.kDyn.uncertainty = (expectedCalcF13(w, nb).uKDynB / 10).toPrecision(2))),
  E39: () => {
    const w = ready({ latch: false, guard: 'off' });
    const { C } = io(w);
    load(w, 2);
    C({ type: 'pullMass', dzCm: 5 });
    const damaged = w.sensor.damaged;
    C({ type: 'attachHanger', on: false });
    C({ type: 'acknowledge' });
    C({ type: 'hangSpring', on: true });
    C({ type: 'latchHook', on: true });
    load(w, 1);
    const r = eq(w);
    return { w, check: () => {
      expect(damaged).toBe(true);
      expect(r.qualityFlags).toContain('POST_IMPACT');
    } };
  },
  E40: () => {
    const w = ready();
    load(w, 1);
    h.cmdF13(w, { type: 'pullMass', dzCm: 4 });
    h.cmdF13(w, { type: 'releaseMass', vCmS: 0 });
    h.runF13(w, 0.3);
    const r = h.cmdF13(w, { type: 'attachHanger', on: false });
    return { w, check: () => {
      expect(r.code).toBe('MOVING');
      expect(w.spring.hanger).toBe(true);
      expect(evaluateF13(w, emptyF13Notebook()).components.find((c) => c.id === 'safety')!.items.find((i) => i.key === 'f13.dismantle')!.ok).toBe(false);
    } };
  },
};

describe('F13 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos, 20 + 20, con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F13).toHaveLength(40);
    expect(SIMULATED_ERRORS_F13.filter((e) => e.group === 'EXPERIMENTAL')).toHaveLength(20);
    const fb = (esF13 as { f13fb: Record<string, string> }).f13fb;
    for (const e of SIMULATED_ERRORS_F13) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF13(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F13.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF13(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF13(fx.w, fx.nb ?? emptyF13Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F13 — escenarios docentes', () => {
  it.each(F13_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(113, [s]);
    const flags = f13StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF13(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF13({ scenarios: [s as never] });
    expect(W(SF13.IDEAL).params.springMass).toBe(0);
    expect(W(SF13.IDEAL).params.bAir).toBe(0);
    expect(W(SF13.SPRING_MASS).params.springMass).toBe(0.03);
    expect(W(SF13.DAMPED).params.bAir).toBe(0.04);
    expect(W(SF13.M100).spring.disks).toBe(1);
    expect(W(SF13.M200).spring.disks).toBe(3);
    expect(W(SF13.M200).spring.x).toBeCloseTo(xEqF13(W(SF13.M200)), 12);
    expect(swingingF13(W(SF13.P5))).toBe(true);
    expect(W(SF13.P60).pendulum.theta).toBeCloseTo(rad(60), 12);
    expect(W(SF13.SATURATION).sensor.jackCm).toBe(47);
    expect(W(SF13.DISPLACED).spring.driftCm).toBeGreaterThan(0);
    expect(W(SF13.UNCAL).sensor.scale).toBe(1.06);
  });

  it('S07 mide el periodo de gran amplitud; S10 corrige el desvío del hilo al separar el balín', () => {
    const w = base({ scenarios: [SF13.P60] });
    const { C, Rn } = io(w);
    pendReady(w);
    expect(swingingF13(w)).toBe(true);
    Rn(4.5);
    const T = C({ type: 'readGatePeriod' }).value!;
    expect(Math.abs(T - pendulumPeriod(1, 9.81, rad(60)))).toBeLessThan(0.012);
    const m = base({ scenarios: [SF13.MISALIGNED] });
    h.cmdF13(m, { type: 'pullBob', angleDeg: 5, lateralDeg: 0 });
    expect(m.pendulum.phi).toBeCloseTo(rad(1.5), 9);
    h.cmdF13(m, { type: 'pullBob', angleDeg: 5, lateralDeg: -1.5 });
    expect(m.pendulum.phi).toBeCloseTo(0, 12);
  });

  it('S09: los discos descentrados se balancean hasta centrar la carga', () => {
    const w = ready({ scenarios: [SF13.ECCENTRIC] });
    load(w, 0);
    h.cmdF13(w, { type: 'addDisk', offsetCm: 0 });
    expect(w.spring.offsetCm).toBeCloseTo(1.2, 9);
    h.cmdF13(w, { type: 'centerLoad' });
    expect(w.spring.offsetCm).toBe(0);
  });
});

describe('F13 — seguridad y reanudación', () => {
  it('la masa caída bloquea hasta recogerla; luego se puede volver a montar y cerrar', () => {
    const w = FIXTURES.E01().w;
    const { C, Rn } = io(w);
    expect(C({ type: 'readEquilibrium' }).code).toBe('BLOCKED');
    expect(C({ type: 'acknowledge' }).code).toBe('SECURE_FIRST');
    C({ type: 'attachHanger', on: false });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    C({ type: 'hangSpring', on: true });
    C({ type: 'latchHook', on: true });
    Rn(0.5);
    expect(C({ type: 'closeStation' }).ok).toBe(true);
  });

  it('sin EPP no se opera; la reanudación deja la masa y el balín quietos y cierra el registro', () => {
    const w0 = h.worldF13();
    expect(h.cmdF13(w0, { type: 'hangSpring', on: true }).code).toBe('PPE');
    const w = ready();
    load(w, 1);
    h.cmdF13(w, { type: 'pullMass', dzCm: 4 });
    h.cmdF13(w, { type: 'releaseMass', vCmS: 0 });
    h.cmdF13(w, { type: 'pullBob', angleDeg: 20, lateralDeg: 0 });
    h.cmdF13(w, { type: 'startRecording' });
    h.runF13(w, 0.3);
    expect(springMovingF13(w)).toBe(true);
    sanitizeOnResumeF13(w);
    expect(springMovingF13(w)).toBe(false);
    expect(swingingF13(w)).toBe(false);
    expect(w.recording).toBeNull();
  });

  it('el gato y la placa no suben hasta la masa: se detienen antes de tocarla', () => {
    const w = ready();
    load(w, 4);
    const gap = () => massBottomZ(w.spring.x, w.spring.driftCm) - obstacleZF13(w);
    h.cmdF13(w, { type: 'setJack', cm: 55 });
    h.cmdF13(w, { type: 'pullMass', dzCm: 10 });
    expect(gap()).toBeGreaterThanOrEqual(0.5 - 1e-9);
    expect(overlapsF13(w)).toEqual([]);
    h.cmdF13(w, { type: 'stopMass' });
    h.cmdF13(w, { type: 'setJack', cm: 0 });
    h.cmdF13(w, { type: 'pullMass', dzCm: 10 });
    h.cmdF13(w, { type: 'setJack', cm: 55 });
    expect(gap()).toBeGreaterThanOrEqual(0.5 - 1e-9);
    expect(overlapsF13(w)).toEqual([]);
    h.cmdF13(w, { type: 'stopMass' });
    h.cmdF13(w, { type: 'setJack', cm: 0 });
    expect(h.cmdF13(w, { type: 'placeReference', pos: 'far' }).ok).toBe(true);
    h.cmdF13(w, { type: 'placeReference', pos: 'aside' });
    h.cmdF13(w, { type: 'setJack', cm: 30 });
    expect(h.cmdF13(w, { type: 'placeReference', pos: 'far' }).code).toBe('MASS_IN_WAY');
  });

  it('la fotopuerta no se sube contra el balín ni el hilo se alarga contra ella', () => {
    const w = ready();
    pendReady(w, 100);
    expect(h.cmdF13(w, { type: 'setGateHeight', cm: 70 }).code).toBe('BOB_IN_PATH');
    h.cmdF13(w, { type: 'setLength', cm: 50 });
    h.cmdF13(w, { type: 'setGateHeight', cm: h.bobZF13(w) });
    expect(h.cmdF13(w, { type: 'setLength', cm: 100 }).code).toBe('GATE_IN_PATH');
  });
});
