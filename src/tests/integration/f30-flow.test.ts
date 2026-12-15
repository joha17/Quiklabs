/**
 * F30 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F30-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F30World, ReadingF30 } from '../../simulation/f30-world/types';
import type { F30Command } from '../../simulation/f30-world/commands';
import { SF30, centerMmF30, meterDisplayF30, regimeF30 } from '../../simulation/f30-world/world';
import { conservedTotalsF30 } from '../../simulation/f30-world/conservation';
import { emptyF30Notebook, type F30Notebook } from '../../practices/practice-f30/notebook';
import { f30StageEvidence } from '../../practices/practice-f30/evidence';
import { practiceF30Machine, f30StageName } from '../../practices/practice-f30/workflow.machine';
import { F30_WEIGHTS, evaluateF30, notebookIssuesF30 } from '../../practices/practice-f30/rubric';
import { SIMULATED_ERRORS_F30, F30_SCENARIOS, errKeyF30 } from '../../practices/practice-f30/error-scenarios';
import { sanitizeOnResumeF30 } from '../../practices/practice-f30/resume';
import { expectedCalcF30, expectedSingleF30 } from '../../practices/practice-f30/expected-results';
import esF30 from '../../locales/es/practiceF30.json';
import * as h from '../helpersF30';

const ev = (w: F30World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F30World, r: { id?: string }): ReadingF30 => w.readings[r.id!];
const errsOf = (w: F30World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 130, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF30(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF30(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F30World) => ({ W: () => w, C: (c: F30Command) => h.cmdF30(w, c), Rn: (s: number) => h.runF30(w, s) });

function base(opts: Parameters<typeof h.worldF30>[0] = {}) {
  const w = h.worldF30(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF30(w, { type: 'equipPpe', item, on: true });
  h.cmdF30(w, { type: 'startWork' });
  return w;
}

/** Montaje como la ruta: cero a oscuras, láser encendido y haz alineado (obturador abierto, ranura vacía). */
function ready(opts: Parameters<typeof h.worldF30>[0] = {}, align = true) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  if (align) h.alignRoute(W, C, Rn, h.emptyRouteIdsF30());
  else C({ type: 'setShutter', open: true });
  return w;
}

/** Pone un módulo con el obturador cerrado y lo vuelve a abrir. */
function put(w: F30World, id: 'single01' | 'double01') {
  const { C } = io(w);
  C({ type: 'setShutter', open: false });
  C({ type: 'insertModule', id });
  C({ type: 'setShutter', open: true });
}

/** Barrido completo con la ganancia `gain` (o la de la ruta si no se da); `during` se ejecuta a mitad del barrido. */
function scanOnce(w: F30World, gain?: number, during?: () => void) {
  const { W, C, Rn } = io(w);
  if (gain === undefined) h.autoGain(W, C, Rn);
  else {
    C({ type: 'setGain', idx: gain });
    Rn(0.5);
  }
  const r = C({ type: 'startScan' });
  if (!r.ok) return r;
  if (during) {
    Rn(5);
    during();
  }
  while (h.scanningF30(w)) Rn(1);
  return r;
}

type Fixture = () => { w: F30World; nb?: F30Notebook; check?: (w: F30World, nb?: F30Notebook) => void };

/** Libreta ideal con un cambio. */
function nbFx(edit: (nb: F30Notebook, w: F30World, ids: h.RouteIdsF30) => void): ReturnType<Fixture> {
  const { w, ids, nb } = ideal();
  edit(nb, w, ids);
  return { w, nb };
}

const lastRun = (w: F30World) => w.runs[w.runOrder[w.runOrder.length - 1]];

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = ready();
    put(w, 'single01');
    h.cmdF30(w, { type: 'meterPower', on: false });
    const r = h.cmdF30(w, { type: 'startScan' });
    return { w, check: () => expect(r.code).toBe('METER_OFF') };
  },
  E02: () => {
    const w = ready();
    put(w, 'single01');
    h.cmdF30(w, { type: 'connectDetector', on: false });
    scanOnce(w, 2);
    return { w, check: () => {
      const run = lastRun(w);
      expect(run.flags).toContain('UNPLUGGED');
      expect(Math.max(...run.v)).toBeLessThan(5);
    } };
  },
  E03: () => {
    const w = ready();
    put(w, 'single01');
    // Cero con el haz entrando al fotodiodo: resta el máximo central.
    h.cmdF30(w, { type: 'moveStage', mm: 0 });
    h.cmdF30(w, { type: 'zeroMeter' });
    scanOnce(w, 2);
    return { w, check: () => {
      expect(w.meter.zeroOk).toBe(false);
      expect(lastRun(w).flags).toContain('NO_ZERO');
      expect(Math.min(...lastRun(w).v)).toBeLessThan(-5);
    } };
  },
  E04: () => {
    const w = ready();
    put(w, 'single01');
    h.cmdF30(w, { type: 'flipDetector' });
    scanOnce(w, 2);
    return { w, check: () => {
      expect(lastRun(w).flags).toContain('REVERSED');
      expect(Math.min(...lastRun(w).v)).toBeLessThan(-50);
    } };
  },
  E05: () => {
    const w = ready();
    put(w, 'single01');
    h.cmdF30(w, { type: 'setGain', idx: 3 });
    h.cmdF30(w, { type: 'moveStage', mm: centerMmF30(w) });
    h.runF30(w, 1);
    const r = h.cmdF30(w, { type: 'readIntensity' });
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('OVER');
      expect(R(w, r).valid).toBe(false);
    } };
  },
  E06: () => {
    const w = ready();
    put(w, 'single01');
    scanOnce(w, 2, () => h.cmdF30(w, { type: 'setMicrometer', mm: 0.08 }));
    return { w, check: () => expect(lastRun(w).flags).toContain('ADJUSTED') };
  },
  E07: () => {
    const w = ready();
    put(w, 'single01');
    scanOnce(w, 2, () => h.cmdF30(w, { type: 'setGain', idx: 1 }));
    return { w, check: () => expect(lastRun(w).flags).toContain('RANGE_CHANGED') };
  },
  E08: () => nbFx((nb) => {
    nb.singleRows[0].aUnit = '';
  }),
  E09: () => nbFx((nb) => {
    nb.calc.a1.unit = 'm';
  }),
  E10: () => nbFx((nb) => {
    nb.distRows[2] = { dId: null, plusId: null, minusId: null, n: '', dy: '' };
    nb.distRows[3] = { dId: null, plusId: null, minusId: null, n: '', dy: '' };
  }),
  E11: () => nbFx((nb) => {
    nb.singleRows[0].minusId = nb.singleRows[1].minusId;
  }),
  E12: () => nbFx((nb) => {
    nb.doubleRows[1].plusId = nb.doubleRows[0].plusId;
  }),
  E13: () => {
    const w = base();
    h.cmdF30(w, { type: 'dropModule', id: 'single01', fromCm: 12 });
    return { w, check: () => {
      expect(w.single.chipped).toBe(true);
      // El ancho verdadero ya no es el del tambor.
      put(w, 'single01');
      const r = h.cmdF30(w, { type: 'readMicrometer' });
      expect(R(w, r).qualityFlags).toContain('DAMAGED');
    } };
  },
  E14: () => {
    const w = base();
    const d0 = w.screen.dCm;
    const r = h.cmdF30(w, { type: 'moveScreen', dCm: 150, speedCmS: 5 });
    return { w, check: () => {
      expect(r.code).toBe('LOCKED');
      expect(w.screen.dCm).toBe(d0);
    } };
  },
  E15: () => {
    const w = base();
    const r = h.cmdF30(w, { type: 'setPose', id: 'single01', pose: { x: 470, y: 50, z: -5, rotationRad: 0 }, support: 'hand' });
    return { w, check: () => expect(r.code).toBe('BELOW_BENCH') };
  },
  E16: () => {
    const w = base();
    h.cmdF30(w, { type: 'insertModule', id: 'single01' });
    const r = h.cmdF30(w, { type: 'insertModule', id: 'double01' });
    return { w, check: () => {
      expect(r.code).toBe('SLOT_OCCUPIED');
      expect(w.holder.module).toBe('single');
    } };
  },
  E17: () => {
    const w = base();
    h.cmdF30(w, { type: 'lockScreen', on: false });
    h.cmdF30(w, { type: 'moveScreen', dCm: 400, speedCmS: 60 });
    return { w, check: () => {
      expect(w.det.bumpMm).not.toBe(0);
      h.cmdF30(w, { type: 'inspect', target: 'screen01' });
      expect(w.det.bumpMm).toBe(0);
    } };
  },
  E18: () => {
    const w = ready();
    const r = h.cmdF30(w, { type: 'insertModule', id: 'single01' });
    return { w, check: () => {
      expect(r.code).toBe('BEAM_OPEN');
      expect(w.safety.block?.code).toBe('BEAM_EXPOSED');
      expect(h.cmdF30(w, { type: 'acknowledge' }).ok).toBe(false);
      h.cmdF30(w, { type: 'setShutter', open: false });
      expect(h.cmdF30(w, { type: 'acknowledge' }).ok).toBe(true);
      expect(w.safety.block).toBeNull();
    } };
  },
  E19: () => {
    const w = ready();
    h.cmdF30(w, { type: 'setShutter', open: false });
    const r = h.cmdF30(w, { type: 'closeStation' });
    return { w, check: () => {
      expect(r.code).toBe('LASER_ON');
      expect(w.evidence.stationClosed ?? 0).toBe(0);
    } };
  },
  E20: () => nbFx((nb) => {
    nb.singleRows[0].plusId = null;
  }),
  E21: () => nbFx((nb, _w, ids) => {
    nb.doubleRows[0].plusId = ids.single[0].plus;
    nb.doubleRows[0].minusId = ids.single[0].minus;
  }),
  E22: () => {
    const w = ready({ scientificMode: 'CURRICULAR' });
    put(w, 'single01');
    h.cmdF30(w, { type: 'setMicrometer', mm: 0 });
    scanOnce(w, 3);
    return { w, check: () => {
      expect(lastRun(w).flags).toContain('SLIT_CLOSED');
      expect(Math.max(...lastRun(w).v)).toBeLessThan(5);
    } };
  },
  E23: () => {
    const w = ready({ scientificMode: 'CURRICULAR' });
    put(w, 'single01');
    h.cmdF30(w, { type: 'setMicrometer', mm: 0.01 });
    const r = h.cmdF30(w, { type: 'startScan' });
    return { w, check: () => expect(r.code).toBe('OUT_OF_MODEL') };
  },
  E24: () => {
    const w = ready({ scenarios: [SF30.MISALIGNED] }, false);
    put(w, 'single01');
    scanOnce(w);
    return { w, check: () => {
      expect(lastRun(w).flags).toContain('OFF_AXIS');
      expect(Math.abs(lastRun(w).setup.centerMm)).toBeGreaterThan(1);
    } };
  },
  E25: () => nbFx((nb) => {
    nb.mcq3 = 'stableFringes';
  }),
  E26: () => {
    // Láser muy desalineado: tras alinear con la resolución de la tarjeta (0,5 mm) el patrón queda corrido unas décimas,
    // y y se toma como la posición del rasgo +1 sobre la escala, no como la semidistancia entre +1 y −1.
    const w = ready({ scenarios: [SF30.MISALIGNED] });
    const { C } = io(w);
    put(w, 'single01');
    scanOnce(w);
    const plus = C({ type: 'readFeature', feature: 'min', order: 1 }).id!;
    const minus = C({ type: 'readFeature', feature: 'min', order: -1 }).id!;
    const nb = emptyF30Notebook();
    const row = nb.singleRows[0];
    Object.assign(row, { wId: C({ type: 'readMicrometer' }).id, dId: C({ type: 'readDistance', from: 'slit' }).id, lId: C({ type: 'readWavelength' }).id, plusId: plus, minusId: minus });
    row.m = '1';
    row.y = String(w.readings[plus].value);
    const e = expectedSingleF30(w, row);
    row.a = String((e.lambda * e.D) / (w.readings[plus].value / 1000) * 1000);
    row.aUnit = 'mm';
    return { w, nb, check: () => expect(Math.abs(e.center)).toBeGreaterThan(0.05) };
  },
  E27: () => nbFx((nb) => {
    nb.singleRows[0].aUnit = 'µm';
  }),
  E28: () => {
    // Rendija de 0,02 mm a 30 cm: el tercer mínimo cae a θ ≈ 0,1 rad y la paraxial se separa de la exacta.
    const w = ready({ scientificMode: 'CURRICULAR' });
    const { W, C } = io(w);
    h.placeScreen(W, C, 30);
    put(w, 'single01');
    C({ type: 'setMicrometer', mm: 0.02 });
    C({ type: 'setStep', mm: 0.05 });
    scanOnce(w);
    const plus = C({ type: 'readFeature', feature: 'min', order: 3 }).id!;
    const minus = C({ type: 'readFeature', feature: 'min', order: -3 }).id!;
    const nb = emptyF30Notebook();
    const row = nb.singleRows[0];
    Object.assign(row, { wId: C({ type: 'readMicrometer' }).id, dId: C({ type: 'readDistance', from: 'slit' }).id, lId: C({ type: 'readWavelength' }).id, plusId: plus, minusId: minus });
    const e = expectedSingleF30(w, row);
    row.m = '3';
    row.y = String(e.y);
    row.a = String(e.aPar * 1000);
    row.aUnit = 'mm';
    return { w, nb, check: () => {
      expect(Number.isFinite(w.readings[plus].value)).toBe(true);
      expect(e.theta).toBeGreaterThan(0.05);
      expect(rel(e.aPar, e.a)).toBeGreaterThan(0.003);
    } };
  },
  E29: () => {
    const w = ready();
    h.cmdF30(w, { type: 'selectModule', module: 'white' });
    put(w, 'double01');
    scanOnce(w);
    return { w, check: () => expect(lastRun(w).flags).toContain('POLYCHROMATIC') };
  },
  E30: () => {
    const w = base();
    h.cmdF30(w, { type: 'lockScreen', on: false });
    h.cmdF30(w, { type: 'moveScreen', dCm: 5, speedCmS: 5 });
    return { w, check: () => expect(w.screen.dCm).toBe(w.params.screen.dMinCm) };
  },
  E31: () => {
    const w = ready();
    put(w, 'single01');
    scanOnce(w, 3);
    const r = h.cmdF30(w, { type: 'readFeature', feature: 'max', order: 0 });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('CLIPPED') };
  },
  E32: () => {
    const w = ready();
    put(w, 'single01');
    h.cmdF30(w, { type: 'roomLights', on: true });
    scanOnce(w, 2);
    return { w, check: () => {
      expect(lastRun(w).flags).toContain('BACKGROUND');
      // La luz ambiente llena los mínimos: el fondo queda muy por encima de cero.
      expect(Math.min(...lastRun(w).v)).toBeGreaterThan(5);
    } };
  },
  E33: () => {
    const w = ready();
    put(w, 'double01');
    h.cmdF30(w, { type: 'setSlide', mm: 5 });
    scanOnce(w, 3);
    return { w, check: () => {
      expect(lastRun(w).flags).toContain('SLIDE_BETWEEN');
      const r = h.cmdF30(w, { type: 'readSlideLabel' });
      expect(R(w, r).valid).toBe(false);
    } };
  },
  E34: () => {
    const w = ready();
    put(w, 'single01');
    scanOnce(w, 2, () => h.cmdF30(w, { type: 'turnScrew', screw: 'tilt', delta: 3 }));
    return { w, check: () => expect(lastRun(w).flags).toContain('SOURCE_MOVED') };
  },
  E35: () => {
    const w = base();
    const r = h.cmdF30(w, { type: 'readDistance', from: 'carriage' });
    return { w, check: () => expect(R(w, r).value - w.screen.dCm).toBeCloseTo(w.params.screen.slitToIndexCm, 0) };
  },
  E36: () => nbFx((nb) => {
    nb.mcq1 = 'narrows';
  }),
  E37: () => nbFx((nb, w, ids) => {
    const run = w.readings[ids.double[0].plus].run;
    nb.doubleRows[0].plusId = h.cmdF30(w, { type: 'readFeature', feature: 'min', order: 1, run }).id!;
    nb.doubleRows[0].minusId = h.cmdF30(w, { type: 'readFeature', feature: 'min', order: -1, run }).id!;
  }),
  E38: () => nbFx((nb) => {
    nb.mcq2 = 'doubles';
  }),
  E39: () => {
    const w = ready();
    put(w, 'double01');
    // P2 a 2 m: interfranja ≈ 2,6 mm; con paso de 2 mm las franjas quedan entre muestras.
    h.cmdF30(w, { type: 'setSlide', mm: 10 });
    h.cmdF30(w, { type: 'setStep', mm: 2 });
    scanOnce(w);
    return { w, check: () => expect(lastRun(w).flags).toContain('ALIASED') };
  },
  E40: () => {
    const w = ready();
    h.cmdF30(w, { type: 'selectModule', module: 'violet' });
    const r = h.cmdF30(w, { type: 'readWavelength' });
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('UNCALIBRATED');
      expect(Math.abs(R(w, r).value - R(w, r).trueValue)).toBeLessThan(2 * w.params.laser.violetSpreadNm + 1);
    } };
  },
};

describe('F30 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f30StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF30Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f30StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f30StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF30(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF30(w, nb);
    expect(Object.values(F30_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'analysis')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF30Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f30StageEvidence(w, h.fillNotebookF30(w, h.emptyRouteIdsF30())) });
    expect(f30StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: a, d, la pendiente y la razón de λ coinciden con el modelo', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF30(w, nb);
    const setups = w.runOrder.map((i) => w.runs[i].setup);
    const s1 = setups.find((s) => s.module === 'single')!;
    const p1 = setups.find((s) => s.module === 'double' && s.pair === 0)!;
    const p2 = setups.find((s) => s.module === 'double' && s.pair === 1)!;
    expect(rel(ec.a1, s1.trueA)).toBeLessThan(0.03);
    expect(rel(ec.dP1, p1.trueDsep)).toBeLessThan(0.02);
    expect(rel(ec.dP2, p2.trueDsep)).toBeLessThan(0.02);
    expect(rel(ec.slope, (p1.trueLambda / p1.trueDsep) * 1000)).toBeLessThan(0.02);
    expect(rel(ec.lambdaRatio, 532 / 650)).toBeLessThan(0.02);
    expect(ec.ratio).toBeGreaterThan(1.85);
    expect(ec.ratio).toBeLessThan(2.15);
    expect(ec.fresnel).toBeLessThan(0.25);
  });

  it('modo curricular: sin ruido, a y d salen dentro de 1,5 % y el régimen es de Fraunhofer', () => {
    const { w, nb } = ideal(130, [], 'CURRICULAR');
    const ec = expectedCalcF30(w, nb);
    expect(rel(ec.a1, 0.1e-3)).toBeLessThan(0.015);
    expect(rel(ec.dP1, 0.25e-3)).toBeLessThan(0.015);
    expect(rel(ec.dFit, 0.25e-3)).toBeLessThan(0.015);
    expect(regimeF30(w).regime).toBe('FRAUNHOFER');
  });

  it('conserva la potencia del láser y el recorrido de la diapositiva', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(130, [], mode);
      const t = conservedTotalsF30(w);
      expect(t.laserMw).toBeCloseTo(w.initialTotals.laserMw, 12);
      expect(t.slideMm).toBeCloseTo(w.initialTotals.slideMm, 12);
    }
  });
});

describe('F30 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos, 20 + 20, con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F30).toHaveLength(40);
    expect(SIMULATED_ERRORS_F30.filter((e) => e.group === 'EXPERIMENTAL')).toHaveLength(20);
    const fb = (esF30 as { f30fb: Record<string, string> }).f30fb;
    for (const e of SIMULATED_ERRORS_F30) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF30(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F30.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF30(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF30(fx.w, fx.nb ?? emptyF30Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F30 — escenarios docentes', () => {
  it.each(F30_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(130, [s]);
    const flags = f30StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF30(w, nb)).toEqual([]);
    // S12: el certificado vencido marca la λ leída como hipotética (E40); no hay otra forma de medir λ en ese puesto.
    expect(errsOf(w).filter((k) => !(s === SF30.UNCERTIFIED && k === 'err:E40'))).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF30({ scenarios: [s as never] });
    expect(W(SF30.NOMINAL).source.offsetMm).toBe(0);
    expect(W(SF30.ZERO_OFFSET).single.zeroErrMm).toBe(0.015);
    expect(W(SF30.LOW_RANGE).params.meter.fsMv).toBe(199.9);
    expect(Math.abs(W(SF30.TOLERANCE).double.indexErrMm)).toBe(0.45);
    expect(W(SF30.LAG).params.meter.tauS).toBe(0.4);
    expect(W(SF30.REVERSED).det.reversed).toBe(true);
    expect(Math.abs(W(SF30.MISALIGNED).source.offsetMm)).toBe(1.6);
    expect(W(SF30.OTHER_BATCH).single.zeroErrMm).toBe(0.012);
    expect(W(SF30.IDEAL).params.noiseFactor).toBe(0);
    expect(W(SF30.LOSSES).lights.residual).toBe(0.15);
    expect(W(SF30.INTERRUPTED).source.on).toBe(true);
    expect(W(SF30.INTERRUPTED).screen.locked).toBe(false);
    expect(W(SF30.UNCERTIFIED).params.calibration.red).toBe('hypothetical');
  });

  it('S03: con el fondo de escala reducido la ruta baja la ganancia y el máximo no se recorta', () => {
    const { w } = ideal(130, [SF30.LOW_RANGE]);
    for (const id of w.runOrder) expect(w.runs[id].flags).not.toContain('CLIPPED');
    expect(Math.max(...w.runOrder.map((id) => Math.max(...w.runs[id].v)))).toBeLessThan(199.9);
  });

  it('S07: sin alinear el patrón queda corrido; alineado vuelve al centro', () => {
    const w = ready({ scenarios: [SF30.MISALIGNED] }, false);
    put(w, 'single01');
    const off = centerMmF30(w);
    expect(Math.abs(off)).toBeGreaterThan(1);
    const v = ready({ scenarios: [SF30.MISALIGNED] });
    put(v, 'single01');
    // La tarjeta resuelve 0,5 mm: la alineación deja el patrón a menos de 1 mm (sin la bandera de desalineado).
    expect(Math.abs(centerMmF30(v))).toBeLessThan(Math.min(1, Math.abs(off) / 3));
  });
});

describe('F30 — seguridad y reanudación', () => {
  it('sin EPP no se opera', () => {
    const w = h.worldF30();
    expect(h.cmdF30(w, { type: 'laserPower', on: true }).code).toBe('PPE');
  });

  it('el cierre exige el láser apagado y deja el puesto cerrado', () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'setShutter', open: false });
    expect(C({ type: 'closeStation' }).code).toBe('LASER_ON');
    C({ type: 'laserPower', on: false });
    expect(C({ type: 'closeStation' }).ok).toBe(true);
    expect(w.evidence.stationClosed).toBeTruthy();
  });

  it('la reanudación cierra el obturador y corta el barrido en curso', () => {
    const w = ready();
    put(w, 'single01');
    h.cmdF30(w, { type: 'setGain', idx: 2 });
    h.cmdF30(w, { type: 'startScan' });
    h.runF30(w, 3);
    sanitizeOnResumeF30(w);
    expect(w.source.shutterOpen).toBe(false);
    expect(w.scanning).toBeNull();
    expect(lastRun(w).flags).toContain('PARTIAL');
    expect(meterDisplayF30(w)).toBeLessThan(5);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F30World) => JSON.parse(JSON.stringify(x)) as F30World;
    const { w } = h.idealRouteF30(130, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF30(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
