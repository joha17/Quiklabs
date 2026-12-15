/**
 * F14 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F14-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F14World, ReadingF14 } from '../../simulation/f14-world/types';
import type { F14Command } from '../../simulation/f14-world/commands';
import { SF14, damperBF14, drivingF14, energyResidualF14, gliderMovingF14 } from '../../simulation/f14-world/world';
import { conservedTotalsF14 } from '../../simulation/f14-world/conservation';
import { railLimitM } from '../../simulation/f14-world/geometry';
import { emptyF14Notebook, kRow, type F14Notebook } from '../../practices/practice-f14/notebook';
import { f14StageEvidence } from '../../practices/practice-f14/evidence';
import { practiceF14Machine, f14StageName } from '../../practices/practice-f14/workflow.machine';
import { F14_WEIGHTS, evaluateF14, notebookIssuesF14 } from '../../practices/practice-f14/rubric';
import { SIMULATED_ERRORS_F14, F14_SCENARIOS, errKeyF14 } from '../../practices/practice-f14/error-scenarios';
import { sanitizeOnResumeF14 } from '../../practices/practice-f14/resume';
import { expectedCalcF14, expectedDampedF14, expectedForcedRowF14, expectedFreeF14 } from '../../practices/practice-f14/expected-results';
import esF14 from '../../locales/es/practiceF14.json';
import * as h from '../helpersF14';

const ev = (w: F14World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F14World, r: { id?: string }): ReadingF14 => w.readings[r.id!];
const errsOf = (w: F14World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 114, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF14(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF14(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F14World) => ({ W: () => w, C: (c: F14Command) => h.cmdF14(w, c), Rn: (s: number) => h.runF14(w, s) });

describe('F14 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f14StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF14Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f14StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f14StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF14(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF14(w, nb);
    expect(Object.values(F14_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'analysis')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF14Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f14StageEvidence(w, h.fillNotebookF14(w, h.emptyRouteIdsF14())) });
    expect(f14StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: k, f₀ y b medidos coinciden con el modelo; la resonancia cae cerca de f₀', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF14(w, nb);
    const p = w.params;
    expect(rel(ec.k, p.k)).toBeLessThan(0.04);
    expect(rel(ec.f0, Math.sqrt(p.k / p.m) / (2 * Math.PI))).toBeLessThan(0.01);
    const bTrue = p.bAir + 0.4 * w.damper.scale;
    expect(rel(ec.b, bTrue)).toBeLessThan(0.08);
    expect(ec.zeta).toBeGreaterThan(0.06);
    expect(ec.zeta).toBeLessThan(0.14);
    expect(ec.fPeak).toBeLessThan(ec.f0);
    // La fila de mayor amplitud está cerca de f₀ y su desfase cerca de 90°.
    const rows = nb.forcedRows.map((r) => expectedForcedRowF14(w, nb, r));
    const top = rows.reduce((a, e) => (e.X > a.X ? e : a));
    expect(Math.abs(top.f - ec.f0)).toBeLessThan(0.15);
    expect(Math.abs(Math.abs(top.deltaDeg) - 90)).toBeLessThan(35);
    // Lejos del pico la predicción con b medido acierta.
    for (const e of rows) expect(rel(e.X, e.Xpred), String(e.f)).toBeLessThan(0.2);
    expect(notebookIssuesF14(w, nb)).toEqual([]);
  });

  it('modo curricular: sin aire la amplitud libre no decae y el cociente de energía amortiguado es e^(−bΔt/m)', () => {
    const { w, nb } = ideal(114, [], 'CURRICULAR');
    expect(w.params.bAir).toBe(0);
    const fr = expectedFreeF14(w, nb);
    const b = R(w, { id: nb.free.bId! });
    expect(Math.abs(b.value - fr.A)).toBeLessThan(0.0005);
    const dm = expectedDampedF14(w, nb);
    expect(rel(dm.eRatio, Math.exp((-0.4 * dm.dt) / w.params.m))).toBeLessThan(0.05);
  });

  it('conserva la masa y cierra el libro de energía con el trabajo del motor y el calor contados', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(114, [], mode);
      expect(conservedTotalsF14(w).massKg).toBeCloseTo(w.initialTotals.massKg, 12);
    }
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const w = ready({ scientificMode: mode });
      const { C, Rn } = io(w);
      C({ type: 'setDamping', b: 0.4 });
      C({ type: 'attachDamper', on: true });
      C({ type: 'pullGlider', dxCm: 5 });
      C({ type: 'releaseGlider', vCmS: 0 });
      Rn(4);
      expect(Math.abs(energyResidualF14(w))).toBeLessThan(1e-6);
      expect(w.energy.damperHeat).toBeGreaterThan(0.01);
      // Forzado: el trabajo del motor entra al libro.
      C({ type: 'stopGlider' });
      C({ type: 'coupleDriver', on: true });
      C({ type: 'setDriveAmp', cm: 1 });
      C({ type: 'setFrequency', hz: 1.5 });
      C({ type: 'setClutch', on: true });
      C({ type: 'motorPower', on: true });
      Rn(6);
      expect(w.energy.motorWork).toBeGreaterThan(0.01);
      expect(Math.abs(energyResidualF14(w))).toBeLessThan(1e-6);
    }
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F14World; nb?: F14Notebook; check?: (w: F14World, nb?: F14Notebook) => void };

function base(opts: Parameters<typeof h.worldF14>[0] = {}) {
  const w = h.worldF14(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF14(w, { type: 'equipPpe', item, on: true });
  h.cmdF14(w, { type: 'startWork' });
  return w;
}

type ReadyOpts = Parameters<typeof h.worldF14>[0] & {
  secure?: boolean; stops?: boolean; camera?: boolean; range?: number; rate?: number; zero?: boolean; calibrate?: boolean;
};

/** Montaje como la ruta (base, resorte, topes, cubierta, cámara y fuerza), con interruptores para fallar. */
function ready(opts: ReadyOpts = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  if (opts.secure ?? true) C({ type: 'secureBase', on: true });
  C({ type: 'seatGlider', on: true });
  C({ type: 'attachSpring', on: true });
  if (opts.stops ?? true) C({ type: 'mountStops', on: true });
  C({ type: 'setCover', closed: true });
  if (opts.camera ?? true) C({ type: 'connectCamera', on: true });
  C({ type: 'connectForce', on: true });
  C({ type: 'setRange', idx: opts.range ?? 1 });
  C({ type: 'setRate', hz: opts.rate ?? 50 });
  h.settle(W, C, Rn);
  if (opts.calibrate ?? true) {
    C({ type: 'placeCard', on: true });
    C({ type: 'calibrateCamera' });
    C({ type: 'placeCard', on: false });
  }
  if (opts.zero ?? true) {
    C({ type: 'zeroCamera' });
    C({ type: 'zeroForce' });
  }
  return w;
}

/** Suelta de `cm` (con velocidad), registrada `s` segundos; devuelve el número de registro. */
function swing(w: F14World, opts: { cm?: number; v?: number; s?: number; during?: () => void } = {}) {
  const { C, Rn } = io(w);
  C({ type: 'startRecording' });
  Rn(0.2);
  C({ type: 'pullGlider', dxCm: opts.cm ?? 5 });
  C({ type: 'releaseGlider', vCmS: opts.v ?? 0 });
  Rn(1);
  opts.during?.();
  Rn(opts.s ?? 2.5);
  C({ type: 'stopRecording' });
}

/** Biela acoplada, excéntrica y motor andando con el embrague puesto. */
function drive(w: F14World, hz = 1.5, cm = 1) {
  const { C } = io(w);
  C({ type: 'coupleDriver', on: true });
  C({ type: 'setDriveAmp', cm });
  C({ type: 'setFrequency', hz });
  C({ type: 'setClutch', on: true });
  return C({ type: 'motorPower', on: true });
}

const nbWith = (mut: (nb: F14Notebook, w: F14World, ids: h.RouteIdsF14) => void, seed = 114, scenarios: string[] = []) => {
  const { w, nb, ids } = ideal(seed, scenarios);
  mut(nb, w, ids);
  return { w, nb };
};

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = ready();
    h.cmdF14(w, { type: 'setDamping', b: 0.4 });
    h.cmdF14(w, { type: 'attachDamper', on: true, inverted: true });
    swing(w);
    const r = R(w, h.cmdF14(w, { type: 'readPeak', n: 1 }));
    return { w, check: () => {
      expect(damperBF14(w)).toBeCloseTo(0.25 * 0.4 * w.damper.scale, 9);
      expect(r.qualityFlags).toContain('DAMPER_INVERTED');
    } };
  },
  E02: () => nbWith((nb, w) => (nb.calc.b.value = expectedCalcF14(w, nb).dial.toPrecision(5)), 114, [SF14.WEAK_DAMPER]),
  E03: () => {
    const w = ready();
    const r = h.cmdF14(w, { type: 'pullGlider', dxCm: 12 });
    return { w, check: () => {
      expect(r.value).toBe(10);
      expect(w.glider.x).toBeCloseTo(w.stops.travel / 2, 9);
    } };
  },
  E04: () => nbWith((nb, w) => (nb.free.U = expectedFreeF14(w, nb).Upp.toPrecision(5))),
  E05: () => nbWith((nb, w) => (nb.calc.P.value = expectedCalcF14(w, nb).Pcos.toPrecision(4))),
  E06: () => {
    const w = ready();
    h.cmdF14(w, { type: 'setDamping', b: 0.4 });
    h.cmdF14(w, { type: 'attachDamper', on: true });
    swing(w, { during: () => h.cmdF14(w, { type: 'setDamping', b: 1.2 }) });
    const r = R(w, h.cmdF14(w, { type: 'readPeak', n: 1 }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('B_CHANGED');
      expect(w.damper.dial).toBe(1.2);
    } };
  },
  E07: () => {
    const w = ready();
    const r = h.cmdF14(w, { type: 'motorPower', on: true });
    return { w, check: () => {
      expect(r.code).toBe('NOT_COUPLED');
      expect(w.driver.on).toBe(false);
      expect(w.safety.block?.code).toBe('SUPPORT_SHAKE');
    } };
  },
  E08: () => {
    const w = ready();
    drive(w, 1.5);
    const r = h.cmdF14(w, { type: 'setFrequency', hz: 4.5 });
    return { w, check: () => {
      expect(r.value).toBe(4.5);
      expect(w.driver.on).toBe(false);
    } };
  },
  E09: () => nbWith((nb, w) => (nb.calc.fPeak.value = expectedCalcF14(w, nb).f0.toPrecision(5))),
  E10: () => {
    const w = ready();
    h.cmdF14(w, { type: 'setDamping', b: 0.4 });
    h.cmdF14(w, { type: 'attachDamper', on: true });
    drive(w, 1.3);
    h.runF14(w, 0.5);
    h.cmdF14(w, { type: 'startRecording' });
    h.runF14(w, 2.6);
    h.cmdF14(w, { type: 'stopRecording' });
    const r = R(w, h.cmdF14(w, { type: 'readSteady' }));
    return { w, check: () => expect(r.qualityFlags).toContain('TRANSIENT') };
  },
  E11: () => nbWith((nb) => (nb.mcq = 'air')),
  E12: () => nbWith((nb) => (nb.regRows[1].cls = 'under')),
  E13: () => nbWith((nb) => (nb.setup.F0.value = nb.setup.a.value)),
  E14: () => {
    const w = ready();
    h.cmdF14(w, { type: 'setDamping', b: 0.4 });
    h.cmdF14(w, { type: 'attachDamper', on: true });
    drive(w, 1.3);
    h.runF14(w, 2);
    h.cmdF14(w, { type: 'startRecording' });
    h.cmdF14(w, { type: 'pullGlider', dxCm: 4 });
    h.cmdF14(w, { type: 'releaseGlider', vCmS: 0 });
    h.runF14(w, 1);
    h.cmdF14(w, { type: 'stopRecording' });
    return { w, check: () => {
      expect(drivingF14(w)).toBe(true);
      expect(w.runs[w.runOrder[w.runOrder.length - 1]].flags).toContain('FORCED_START');
    } };
  },
  E15: () => {
    const w = ready();
    swing(w, { cm: 10, v: 30 });
    const r = R(w, h.cmdF14(w, { type: 'readPeak', n: 2 }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('IMPACT');
      expect(w.energy.impactLoss + w.thermal.impact).toBeGreaterThan(0);
      expect(w.stops.loose).toBe(false);
    } };
  },
  E16: () => {
    const w = ready();
    drive(w, 1.3);
    h.cmdF14(w, { type: 'startRecording' });
    h.runF14(w, 1);
    h.cmdF14(w, { type: 'setFrequency', hz: 1.7 });
    h.runF14(w, 1);
    h.cmdF14(w, { type: 'stopRecording' });
    return { w, check: () => expect(w.runs[w.runOrder[w.runOrder.length - 1]].flags).toContain('FREQ_JUMP') };
  },
  E17: () => nbWith((nb) => (nb.calc.heat.value = '0')),
  E18: () => nbWith((nb, w) => (nb.calc.b.value = expectedCalcF14(w, nb).zeta.toPrecision(5))),
  E19: () => nbWith((nb) => (nb.free.vId = null)),
  E20: () => {
    const w = ready();
    drive(w, 1.3);
    h.runF14(w, 1);
    const r = h.cmdF14(w, { type: 'closeStation' });
    return { w, check: () => {
      expect(r.code).toBe('MOTOR_ON');
      expect(w.evidence.stationClosed).toBeUndefined();
    } };
  },
  E21: () => {
    const w = ready({ zero: false });
    h.cmdF14(w, { type: 'pullGlider', dxCm: 3 });
    h.runF14(w, 0.5);
    const r = R(w, h.cmdF14(w, { type: 'readPosition' }));
    const f = R(w, h.cmdF14(w, { type: 'readForce' }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('NO_ZERO');
      expect(f.qualityFlags).toContain('NO_ZERO');
      expect(Math.abs(f.value - f.trueValue)).toBeGreaterThan(0.01);
    } };
  },
  E22: () => {
    const w = ready({ range: 0 });
    h.cmdF14(w, { type: 'pullGlider', dxCm: 7 });
    h.runF14(w, 1.2);
    const r = R(w, h.cmdF14(w, { type: 'readPosition' }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('CLIPPED');
      expect(Math.abs(r.value)).toBeCloseTo(0.05, 9);
      expect(r.trueValue).toBeGreaterThan(0.065);
    } };
  },
  E23: () => {
    const w = ready({ camera: false, calibrate: false, zero: false });
    const r = R(w, h.cmdF14(w, { type: 'readPosition' }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('UNPLUGGED');
      expect(r.valid).toBe(false);
    } };
  },
  E24: () => {
    const w = ready({ rate: 10 });
    swing(w);
    const r = R(w, h.cmdF14(w, { type: 'readPeak', n: 1 }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('LOW_RATE');
      expect(w.runs[r.run!].rateHz).toBe(10);
    } };
  },
  E25: () => {
    const w = ready();
    h.cmdF14(w, { type: 'placeCard', on: true });
    h.runF14(w, 1.2);
    const r = R(w, h.cmdF14(w, { type: 'readPosition' }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('OCCLUDED');
      expect(Math.abs(r.value - w.camera.offset)).toBeLessThan(0.002);
    } };
  },
  E26: () => {
    const w = ready();
    h.cmdF14(w, { type: 'tiltCamera', deg: 8 });
    h.runF14(w, 1.2);
    h.cmdF14(w, { type: 'pullGlider', dxCm: 6 });
    h.runF14(w, 0.5);
    const r = R(w, h.cmdF14(w, { type: 'readPosition' }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('TILTED');
      expect(r.value).toBeGreaterThan(r.trueValue + 0.0005);
    } };
  },
  E27: () => {
    const w = ready({ calibrate: false });
    h.cmdF14(w, { type: 'pullGlider', dxCm: 6 });
    h.runF14(w, 0.5);
    const r = R(w, h.cmdF14(w, { type: 'readPosition' }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('UNCALIBRATED');
      expect(w.camera.scale).not.toBe(1);
      expect(Math.abs(r.value - r.trueValue)).toBeGreaterThan(0.0005);
    } };
  },
  E28: () => {
    const w = ready({ secure: false });
    swing(w, { s: 4 });
    const r = R(w, h.cmdF14(w, { type: 'readPeak', n: 2 }));
    return { w, check: () => {
      expect(w.driftCm).toBeGreaterThan(0.05);
      expect(r.qualityFlags).toContain('DRIFT');
    } };
  },
  E29: () => {
    const w = ready();
    h.cmdF14(w, { type: 'setDamping', b: 2 });
    const r = R(w, h.cmdF14(w, { type: 'readDial', viewDeg: 30 }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('PARALLAX');
      expect(Math.abs(r.value - 2)).toBeGreaterThan(0.1);
    } };
  },
  E30: () => {
    const w = ready();
    h.cmdF14(w, { type: 'pullGlider', dxCm: 4 });
    h.cmdF14(w, { type: 'releaseGlider', vCmS: 0 });
    h.runF14(w, 0.3);
    const r = R(w, h.cmdF14(w, { type: 'readPosition' }));
    return { w, check: () => {
      expect(gliderMovingF14(w)).toBe(true);
      expect(r.qualityFlags).toContain('MOVING');
    } };
  },
  E31: () => nbWith((nb) => (nb.free.aId = null)),
  E32: () => {
    const w = ready();
    swing(w, { during: () => h.cmdF14(w, { type: 'setRange', idx: 0 }) });
    const r = R(w, h.cmdF14(w, { type: 'readPeak', n: 1 }));
    return { w, check: () => {
      expect(r.qualityFlags).toContain('CONFIG_CHANGED');
      expect(w.configVersion).toBeGreaterThan(1);
    } };
  },
  E33: () => nbWith((nb) => (nb.kRows[0].forceId = nb.kRows[1].forceId)),
  E34: () => nbWith((nb) => (nb.setup.m.value = '200')),
  E35: () => nbWith((nb, w) => (nb.free.T = String(expectedFreeF14(w, nb).Tr))),
  E36: () => nbWith((nb, w) => (nb.calc.k.value = (-expectedCalcF14(w, nb).k).toPrecision(5))),
  E37: () => nbWith((nb) => (nb.kRows[2] = kRow())),
  E38: () => nbWith((nb, w) => (nb.calc.k.uncertainty = (expectedCalcF14(w, nb).uKB / 10).toPrecision(2))),
  E39: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'pullGlider', dxCm: 10 });
    C({ type: 'releaseGlider', vCmS: 50 });
    Rn(1);
    const loose = w.stops.loose;
    C({ type: 'stopGlider' });
    Rn(0.5);
    const r = R(w, C({ type: 'readPosition' }));
    return { w, check: () => {
      expect(loose).toBe(true);
      expect(r.qualityFlags).toContain('POST_IMPACT');
    } };
  },
  E40: () => {
    const w = ready();
    h.cmdF14(w, { type: 'pullGlider', dxCm: 5 });
    h.cmdF14(w, { type: 'releaseGlider', vCmS: 0 });
    h.runF14(w, 0.3);
    const r = h.cmdF14(w, { type: 'attachSpring', on: false });
    return { w, check: () => {
      expect(r.code).toBe('MOVING');
      expect(w.springAttached).toBe(true);
      expect(evaluateF14(w, emptyF14Notebook()).components.find((c) => c.id === 'safety')!.score).toBeLessThan(1);
    } };
  },
};

describe('F14 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos, 20 + 20, con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F14).toHaveLength(40);
    expect(SIMULATED_ERRORS_F14.filter((e) => e.group === 'EXPERIMENTAL')).toHaveLength(20);
    const fb = (esF14 as { f14fb: Record<string, string> }).f14fb;
    for (const e of SIMULATED_ERRORS_F14) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF14(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F14.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF14(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF14(fx.w, fx.nb ?? emptyF14Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F14 — escenarios docentes', () => {
  it.each(F14_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(114, [s]);
    const flags = f14StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF14(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF14({ scenarios: [s as never] });
    expect(W(SF14.LOSSLESS).params.bAir).toBe(0);
    expect(W(SF14.UNDER).damper.attached).toBe(true);
    expect(W(SF14.UNDER).damper.dial).toBe(0.12);
    expect(W(SF14.NEAR_CRITICAL).damper.dial).toBe(3.8);
    expect(W(SF14.OVER).damper.dial).toBe(6);
    expect(W(SF14.RESONANT).driver.coupled).toBe(true);
    expect(W(SF14.RESONANT).driver.freqHz).toBe(1.6);
    expect(W(SF14.SLOW_MOTOR).params.rampS).toBe(3);
    expect(W(SF14.FAST_MOTOR).driver.freqHz).toBe(3.5);
    expect(W(SF14.WEAK_DAMPER).damper.scale).toBe(0.7);
    expect(W(SF14.STRONG_DAMPER).damper.scale).toBe(1.3);
    expect(W(SF14.SHORT_STOPS).stops.travel).toBe(0.12);
    expect(W(SF14.SATURATED).camera.rateHz).toBe(10);
    expect(W(SF14.PHASE_OFFSET).params.encoderOffsetDeg).toBe(25);
  });

  it('S12: el desfase leído incluye el corrimiento del codificador', () => {
    const run = (s: string[]) => {
      const w = ready({ scenarios: s as never });
      h.cmdF14(w, { type: 'setDamping', b: 0.4 });
      h.cmdF14(w, { type: 'attachDamper', on: true });
      drive(w, 1.0);
      h.runF14(w, 7);
      h.cmdF14(w, { type: 'startRecording' });
      h.runF14(w, 2.6);
      h.cmdF14(w, { type: 'stopRecording' });
      return R(w, h.cmdF14(w, { type: 'readSteady' })).phase!;
    };
    expect(Math.abs(run([SF14.PHASE_OFFSET]) - run([]) - 25)).toBeLessThan(1.5);
  });
});

describe('F14 — seguridad y reanudación', () => {
  it('sin topes, la resonancia lleva el carro al extremo de la guía y sale despedido: bloquea hasta volver a calzarlo', () => {
    const w = ready({ stops: false });
    const { C, Rn } = io(w);
    drive(w, 1.59, 3);
    for (let i = 0; i < 40 && !w.glider.crashed; i++) Rn(0.5);
    expect(railLimitM()).toBeGreaterThan(0.2);
    expect(w.glider.crashed).toBe(true);
    expect(w.driver.on).toBe(false);
    expect(w.safety.block?.code).toBe('GLIDER_CRASH');
    expect(evaluateF14(w, emptyF14Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    expect(C({ type: 'readPosition' }).code).toBe('BLOCKED');
    expect(C({ type: 'acknowledge' }).code).toBe('SECURE_FIRST');
    C({ type: 'setClutch', on: false });
    C({ type: 'seatGlider', on: true });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    // La excéntrica tarda la rampa del embrague en volver al centro: luego se detiene el carro y se ponen los topes.
    Rn(1.2);
    C({ type: 'stopGlider' });
    expect(C({ type: 'mountStops', on: true }).ok).toBe(true);
    Rn(0.5);
    expect(C({ type: 'closeStation' }).ok).toBe(true);
  });

  it('el motor sin biela sacude el soporte: se reconoce con el motor apagado y la biela puesta', () => {
    const w = FIXTURES.E07().w;
    const { C } = io(w);
    expect(C({ type: 'motorPower', on: true }).code).toBe('BLOCKED');
    expect(C({ type: 'acknowledge' }).code).toBe('NOT_COUPLED');
    C({ type: 'coupleDriver', on: true });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    expect(w.safety.block).toBeNull();
  });

  it('tres golpes con el motor forzando cortan el motor y bloquean el puesto', () => {
    const w = ready({ scenarios: [SF14.SHORT_STOPS] });
    const { C, Rn } = io(w);
    drive(w, 1.59, 3);
    for (let i = 0; i < 40 && !w.safety.block; i++) Rn(0.5);
    expect(w.safety.block?.code).toBe('STOP_IMPACTS');
    expect(w.driver.on).toBe(false);
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
  });

  it('cubierta abierta: el motor no arranca y abrirla con el motor andando lo corta', () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'setCover', closed: false });
    C({ type: 'coupleDriver', on: true });
    C({ type: 'setDriveAmp', cm: 1 });
    expect(C({ type: 'motorPower', on: true }).code).toBe('COVER_OPEN');
    C({ type: 'setCover', closed: true });
    expect(C({ type: 'motorPower', on: true }).ok).toBe(true);
    C({ type: 'setCover', closed: false });
    expect(w.driver.on).toBe(false);
  });

  it('sin EPP no se opera; la reanudación deja el motor apagado, el carro quieto y cierra el registro', () => {
    const w0 = h.worldF14();
    expect(h.cmdF14(w0, { type: 'seatGlider', on: true }).code).toBe('PPE');
    const w = ready();
    drive(w, 1.4);
    h.cmdF14(w, { type: 'startRecording' });
    h.runF14(w, 2);
    expect(gliderMovingF14(w)).toBe(true);
    sanitizeOnResumeF14(w);
    expect(w.driver.on).toBe(false);
    expect(w.driver.clutch).toBe(false);
    expect(gliderMovingF14(w)).toBe(false);
    expect(w.recording).toBeNull();
  });

  it('el émbolo y la biela no se acoplan con el carro en movimiento', () => {
    const w = ready();
    h.cmdF14(w, { type: 'pullGlider', dxCm: 5 });
    h.cmdF14(w, { type: 'releaseGlider', vCmS: 0 });
    h.runF14(w, 0.3);
    expect(h.cmdF14(w, { type: 'attachDamper', on: true }).code).toBe('MOVING');
    expect(h.cmdF14(w, { type: 'coupleDriver', on: true }).code).toBe('MOVING');
    expect(h.cmdF14(w, { type: 'placeCard', on: true }).code).toBe('MOVING');
  });
});
