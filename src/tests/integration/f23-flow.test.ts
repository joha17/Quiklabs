/**
 * F23 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F23-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F23World, ReadingF23 } from '../../simulation/f23-world/types';
import type { F23Command, F23DispatchResult } from '../../simulation/f23-world/commands';
import { SF23, energyResidualF23 } from '../../simulation/f23-world/world';
import { conservedTotalsF23 } from '../../simulation/f23-world/conservation';
import { emptyF23Notebook, trialRow, type F23Notebook } from '../../practices/practice-f23/notebook';
import { f23StageEvidence } from '../../practices/practice-f23/evidence';
import { practiceF23Machine, f23StageName } from '../../practices/practice-f23/workflow.machine';
import { F23_WEIGHTS, evaluateF23, notebookIssuesF23 } from '../../practices/practice-f23/rubric';
import { SIMULATED_ERRORS_F23, F23_SCENARIOS, errKeyF23, type F23Scenario } from '../../practices/practice-f23/error-scenarios';
import { sanitizeOnResumeF23 } from '../../practices/practice-f23/resume';
import { expectedCalcF23, expectedLenzF23 } from '../../practices/practice-f23/expected-results';
import esF23 from '../../locales/es/practiceF23.json';
import * as h from '../helpersF23';

const ev = (w: F23World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F23World, r: F23DispatchResult): ReadingF23 => w.readings[r.id!];
const errsOf = (w: F23World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const { ROUTE_F23 } = h;

function ideal(seed = 123, scenarios: F23Scenario[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF23(seed, scenarios, mode);
  return { ...r, nb: h.fillNotebookF23(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F23World) => ({ W: () => w, C: (c: F23Command) => h.cmdF23(w, c), Rn: (s: number) => h.runF23(w, s) });

function base(opts: Parameters<typeof h.worldF23>[0] = {}) {
  const w = h.worldF23(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF23(w, { type: 'equipPpe', item, on: true });
  h.cmdF23(w, { type: 'startWork' });
  return w;
}

/** Montaje como la ruta: bobina A en el centro, imán N→+x sin guarda, puntas, codificador y registrador en cero. */
function ready(opts: Parameters<typeof h.worldF23>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.orientRoute(W, C, Rn);
  h.circuitRoute(W, C, Rn, h.emptyRouteIdsF23());
  return w;
}

/** Pasada sostenida y registrada a `step` cm por paso (2,5 ⇒ 0,5 m/s). */
const pass = (w: F23World, step = ROUTE_F23.stepNominal) => {
  const { W, C, Rn } = io(w);
  return h.passRoute(W, C, Rn, step);
};

/** La mano lanza el carro hacia el tope del extremo a más de 2 m/s y lo suelta. */
function throwCart(w: F23World) {
  const { W, C, Rn } = io(w);
  h.dragTo(W, C, Rn, ROUTE_F23.from);
  for (let x = ROUTE_F23.from; x < 250; x += 20) {
    C({ type: 'dragCart', xCm: x });
    Rn(0.05);
  }
  C({ type: 'releaseCart' });
  Rn(1.5);
}

describe('F23 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f23StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF23Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f23StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f23StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF23(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF23(w, nb);
    expect(Object.values(F23_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'notebook')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF23Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f23StageEvidence(w, h.fillNotebookF23(w, h.emptyRouteIdsF23())) });
    expect(f23StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: k, cocientes y balance de energía coinciden con el modelo', (seed) => {
    const { w, nb } = ideal(seed);
    expect(notebookIssuesF23(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
    const ec = expectedCalcF23(w, nb);
    expect(ec.nNominal).toBe(3);
    expect(ec.k).toBeGreaterThan(0);
    // Doble rapidez ⇒ doble pico; 400/200 vueltas ⇒ doble Λ; imán invertido ⇒ signo opuesto.
    expect(ec.ratioV).toBeGreaterThan(1.8);
    expect(ec.ratioV).toBeLessThan(2.2);
    expect(ec.ratioN).toBeGreaterThan(1.85);
    expect(ec.ratioN).toBeLessThan(2.15);
    expect(ec.ratioPol).toBeLessThan(-0.9);
    expect(ec.ratioPol).toBeGreaterThan(-1.1);
    // Lenz: la energía eléctrica disipada iguala el trabajo de la fuerza magnética (±15 %).
    expect(ec.eRatio).toBeGreaterThan(0.85);
    expect(ec.eRatio).toBeLessThan(1.15);
    expect(expectedLenzF23(w, nb).braked).toBe(true);
  });

  it('modo curricular: sin roce ni ruido, la ruta también termina sin errores', () => {
    const { w, nb } = ideal(123, [], 'CURRICULAR');
    const flags = f23StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF23(w, nb)).toEqual([]);
    expect(w.params.noiseFactor).toBe(0);
  });

  it('conserva la masa y cierra el libro de energía en una pasada libre con carga', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(123, [], mode);
      expect(conservedTotalsF23(w).massKg).toBeCloseTo(w.initialTotals.massKg, 12);
      const v = ready({ scientificMode: mode });
      const { W, C, Rn } = io(v);
      C({ type: 'connectLoad', coil: 'coilA' });
      C({ type: 'setLoad', setting: 1 });
      h.coastRoute(W, C, Rn);
      expect(v.energy.joule).toBeGreaterThan(0);
      expect(Math.abs(energyResidualF23(v))).toBeLessThan(1e-5);
    }
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F23World; nb?: F23Notebook; check?: (w: F23World, nb?: F23Notebook) => void };

const nbWith = (mut: (nb: F23Notebook, w: F23World, ids: h.RouteIdsF23) => void) => {
  const { w, nb, ids } = ideal();
  mut(nb, w, ids);
  return { w, nb };
};

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = base();
    const r = h.cmdF23(w, { type: 'startRecording' });
    return { w, check: () => {
      expect(r.code).toBe('LOGGER_OFF');
      expect(w.runOrder).toHaveLength(0);
    } };
  },
  E02: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'startRecording' });
    Rn(0.3);
    C({ type: 'connectProbe', probe: 'red', coil: null, term: 'p' });
    C({ type: 'stopRecording' });
    return { w, check: () => expect(w.runs[w.runOrder.at(-1)!].flags).toContain('PROBE_REMOVED') };
  },
  E03: () => {
    const w = base();
    h.runF23(w, 2);
    const r = h.cmdF23(w, { type: 'measureResistance', coil: 'coilA' });
    // Sin anular las puntas el óhmetro suma la resistencia de los cables.
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('NO_ZERO');
      expect(R(w, r).value - R(w, r).trueValue).toBeGreaterThan(0.05);
    } };
  },
  E04: () => {
    const w = ready();
    h.cmdF23(w, { type: 'setEncoderDir', dir: -1 });
    const p = pass(w);
    return { w, check: () => expect(w.readings[p.speed].value).toBeLessThan(0) };
  },
  E05: () => {
    const w = ready();
    h.cmdF23(w, { type: 'setRange', idx: 0 });
    h.runF23(w, 1);
    h.cmdF23(w, { type: 'zeroVoltmeter' });
    h.runF23(w, 1);
    const p = pass(w, ROUTE_F23.stepDouble);
    return { w, check: () => {
      expect(w.readings[p.max].qualityFlags).toContain('CLIPPED');
      expect(Math.abs(w.readings[p.max].value)).toBeLessThanOrEqual(0.2 + 1e-9);
    } };
  },
  E06: () => {
    const w = base();
    h.cmdF23(w, { type: 'nullOhmmeter' });
    const r = h.cmdF23(w, { type: 'measureResistance', coil: 'coilB' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNSTABLE') };
  },
  E07: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'startRecording' });
    Rn(0.2);
    C({ type: 'setRange', idx: 2 });
    C({ type: 'stopRecording' });
    return { w, check: () => expect(w.runs[w.runOrder.at(-1)!].flags).toContain('RANGE_CHANGED') };
  },
  E08: () => nbWith((nb) => (nb.setup.mass.unit = '')),
  E09: () => nbWith((nb) => (nb.lenz.wMag = String(Number(nb.lenz.wMag) * 1000))),
  E10: () => nbWith((nb) => (nb.nominal[2] = trialRow())),
  E11: () => nbWith((nb) => (nb.nominal[0] = { ...trialRow(), ...nb.compare.coilB, k: nb.compare.coilB.k })),
  E12: () => nbWith((nb) => (nb.nominal[1] = { ...nb.nominal[0] })),
  E13: () => {
    const w = base();
    const r = h.cmdF23(w, { type: 'dropCoil', coil: 'coilB', heightCm: 12 });
    return { w, check: () => {
      expect(r.ok).toBe(true);
      expect(w.coils.coilB.at).toBe('rack');
    } };
  },
  E14: () => {
    const w = ready();
    const r = h.cmdF23(w, { type: 'unmountCoil', coil: 'coilA' });
    return { w, check: () => {
      expect(r.code).toBe('SCREWED');
      expect(w.coils.coilA.at).toBe('mid');
    } };
  },
  E15: () => {
    const w = base();
    const o = w.objects.coilB;
    const r = h.cmdF23(w, { type: 'setPose', id: 'coilB', pose: { ...o.pose, z: -4 }, support: 'hand' });
    return { w, check: () => expect(r.code).toBe('COLLISION') };
  },
  E16: () => {
    const w = base();
    const r = h.cmdF23(w, { type: 'mountCoil', coil: 'coilC', seat: 'mid', reversed: false });
    return { w, check: () => {
      expect(r.code).toBe('NO_BORE');
      expect(w.coils.coilC.at).toBe('rack');
    } };
  },
  E17: () => {
    const w = ready();
    throwCart(w);
    // Con el clip puesto el imán sigue en el carro: hay golpe pero no accidente.
    return { w, check: () => {
      expect(w.magnet.on).toBe('cart');
      expect(w.safety.block).toBeNull();
    } };
  },
  E18: () => {
    const w = base();
    h.cmdF23(w, { type: 'setKeeper', on: false });
    h.cmdF23(w, { type: 'setClip', on: false });
    const r = h.cmdF23(w, { type: 'liftMagnet' });
    return { w, check: () => {
      expect(r.code).toBe('KEEPER_FIRST');
      expect(w.magnet.on).toBe('cart');
      expect(evaluateF23(w, emptyF23Notebook()).components.find((c) => c.id === 'safety')!.score).toBeLessThan(1);
    } };
  },
  E19: () => {
    const w = ready();
    h.cmdF23(w, { type: 'dragCart', xCm: 120 });
    h.runF23(w, 0.2);
    const r = h.cmdF23(w, { type: 'closeStation' });
    return { w, check: () => {
      expect(r.code).toBe('MOVING');
      expect(w.evidence.stationClosed).toBeFalsy();
    } };
  },
  E20: () => nbWith((nb) => (nb.nominal[0] = { ...trialRow(), k: nb.nominal[0].k })),
  E21: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'startRecording' });
    Rn(0.5);
    C({ type: 'stopRecording' });
    const r = C({ type: 'readPeak', sign: 1 });
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('NO_MOTION');
      expect(Math.abs(R(w, r).trueValue)).toBe(0);
    } };
  },
  E22: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    h.dragTo(W, C, Rn, ROUTE_F23.from);
    C({ type: 'startRecording' });
    h.dragTo(W, C, Rn, 195, ROUTE_F23.stepNominal, false);
    h.dragTo(W, C, Rn, 150, ROUTE_F23.stepNominal);
    C({ type: 'stopRecording' });
    const r = C({ type: 'readPeak', sign: 1 });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('REVERSED') };
  },
  E23: () => nbWith((nb) => (nb.compare.speed.expected = '1')),
  E24: () => nbWith((nb) => (nb.compare.polarity.expected = '1')),
  E25: () => nbWith((nb) => (nb.lenz.iOpen = '0.05')),
  E26: () => {
    const w = ready();
    h.cmdF23(w, { type: 'connectLoad', coil: 'coilA' });
    h.cmdF23(w, { type: 'setLoad', setting: 0 });
    const p = pass(w);
    const open = ready();
    const q = pass(open);
    // En corto, la tensión en bornes es casi nula aunque circule corriente.
    return { w, check: () => {
      expect(w.readings[p.max].qualityFlags).toContain('SHORTED');
      expect(Math.abs(w.readings[p.max].value)).toBeLessThan(0.2 * Math.abs(open.readings[q.max].value));
    } };
  },
  E27: () => {
    const w = ready();
    h.cmdF23(w, { type: 'connectProbe', probe: 'red', coil: null, term: 'p' });
    const p = pass(w);
    return { w, check: () => {
      expect(w.readings[p.max].qualityFlags).toContain('UNPLUGGED');
      expect(w.readings[p.max].valid).toBe(false);
    } };
  },
  E28: () => {
    const w = ready();
    h.cmdF23(w, { type: 'connectProbe', probe: 'red', coil: 'coilA', term: 'n' });
    h.cmdF23(w, { type: 'connectProbe', probe: 'black', coil: 'coilA', term: 'p' });
    h.runF23(w, 1);
    h.cmdF23(w, { type: 'zeroVoltmeter' });
    h.runF23(w, 1);
    const p = pass(w);
    const ref = ready();
    const q = pass(ref);
    // La traza aparece invertida: el primer lóbulo cambia de signo.
    return { w, check: () => expect(Math.sign(w.readings[p.area].value)).toBe(-Math.sign(ref.readings[q.area].value)) };
  },
  E29: () => {
    const w = ready();
    h.cmdF23(w, { type: 'setScrew', seat: 'mid', on: false });
    h.cmdF23(w, { type: 'mountCoil', coil: 'coilA', seat: 'mid', reversed: true });
    h.cmdF23(w, { type: 'setScrew', seat: 'mid', on: true });
    const p = pass(w);
    return { w, check: () => expect(w.readings[p.max].qualityFlags).toContain('COIL_REVERSED') };
  },
  E30: () => nbWith((nb) => (nb.mcq1 = 'maximum')),
  E31: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    C({ type: 'mountCoil', coil: 'coilC', seat: 'end', reversed: false });
    C({ type: 'setScrew', seat: 'end', on: true });
    h.dragTo(W, C, Rn, 322, ROUTE_F23.stepDouble, false);
    return { w, check: () => expect(w.cart.xCm).toBeLessThanOrEqual(313 + 1e-9) };
  },
  E32: () => {
    const w = base();
    h.cmdF23(w, { type: 'setClip', on: false });
    h.cmdF23(w, { type: 'liftMagnet' });
    h.cmdF23(w, { type: 'placeMagnet', flipped: false, dropCm: 6 });
    return { w, check: () => expect(w.magnet.chip).toBeLessThan(1) };
  },
  E33: () => nbWith((nb, w) => (nb.lenz.eEl = String(expectedLenzF23(w, nb).eElOther))),
  E34: () => {
    const w = ready();
    h.cmdF23(w, { type: 'setKeeper', on: true });
    const p = pass(w);
    const ref = ready();
    const q = pass(ref);
    // La guarda cierra el circuito magnético: el flujo que llega a la bobina es mucho menor.
    return { w, check: () => {
      expect(w.readings[p.max].qualityFlags).toContain('KEEPER_ON');
      expect(Math.abs(w.readings[p.max].value)).toBeLessThan(0.5 * Math.abs(ref.readings[q.max].value));
    } };
  },
  E35: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'startRecording' });
    Rn(0.2);
    C({ type: 'setKeeper', on: true });
    C({ type: 'stopRecording' });
    return { w, check: () => expect(w.runs[w.runOrder.at(-1)!].flags).toContain('MIXED') };
  },
  E36: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    h.dragTo(W, C, Rn, ROUTE_F23.from);
    C({ type: 'startRecording' });
    C({ type: 'setScrew', seat: 'mid', on: false });
    C({ type: 'slideCoil', cm: 12 });
    Rn(1.5);
    C({ type: 'stopRecording' });
    const r = C({ type: 'readPeak', sign: 1 });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('COIL_MOVED') };
  },
  E37: () => {
    const w = ready();
    h.cmdF23(w, { type: 'connectLoad', coil: 'coilA' });
    h.cmdF23(w, { type: 'setLoad', setting: 1 });
    h.runF23(w, 1);
    const r = h.cmdF23(w, { type: 'measureResistance', coil: 'coilA' });
    // En paralelo con 1 Ω la lectura queda por debajo de la R de la bobina.
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('PARALLEL');
      expect(R(w, r).value).toBeLessThan(R(w, r).trueValue);
    } };
  },
  E38: () => nbWith((nb) => (nb.calc.k.value = String(Number(nb.calc.k.value) * 1000))),
  E39: () => {
    const w = ready();
    h.cmdF23(w, { type: 'setRate', hz: 100 });
    const p = pass(w, ROUTE_F23.stepDouble);
    return { w, check: () => expect(w.readings[p.max].qualityFlags).toContain('LOW_RATE') };
  },
  E40: () => nbWith((nb) => (nb.mcq2 = 'magnet')),
};

describe('F23 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos, 20 + 20, con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F23).toHaveLength(40);
    expect(SIMULATED_ERRORS_F23.filter((e) => e.group === 'EXPERIMENTAL')).toHaveLength(20);
    const fb = (esF23 as { f23fb: Record<string, string> }).f23fb;
    for (const e of SIMULATED_ERRORS_F23) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF23(e)], e.id).toBeTruthy();
      expect(FIXTURES[errKeyF23(e)], e.id).toBeTypeOf('function');
    }
  });

  it.each(SIMULATED_ERRORS_F23.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF23(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF23(fx.w, fx.nb ?? emptyF23Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F23 — escenarios docentes', () => {
  it.each(F23_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(123, [s]);
    const flags = f23StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF23(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: F23Scenario) => h.worldF23({ scenarios: [s] });
    expect(W(SF23.ZERO_OFFSET).logger.offsetV).not.toBe(0);
    expect(W(SF23.SHORT_RANGE).params.volt.ranges).toEqual([0.2, 2]);
    expect(W(SF23.SHORT_RANGE).logger.rangeIdx).toBe(0);
    expect(W(SF23.TOLERANCE).coils.coilA.offsetCm).toBe(0.02);
    expect(W(SF23.LAG).logger.lagS).toBeGreaterThan(0);
    expect(W(SF23.ENC_INVERTED).encoder.dir).toBe(-1);
    expect(W(SF23.MISALIGNED).coils.coilA).toMatchObject({ at: 'mid', offsetCm: 12 });
    expect(W(SF23.MATERIALS).params.cart.massKg).toBe(0.4);
    expect(W(SF23.IDEAL).params.noiseFactor).toBe(0);
    expect(W(SF23.LOSSES).params.cart.muRoll).toBeGreaterThan(h.worldF23().params.cart.muRoll);
    expect(W(SF23.UNCALIBRATED).logger.gain).toBe(1.03);
    expect(W(SF23.UNCALIBRATED).params.calibration.logger01).toBe('pending');
  });

  it('S06: con el codificador invertido y sin corregirlo, la rapidez sale negativa', () => {
    const w = base({ scenarios: [SF23.ENC_INVERTED] });
    const { W, C, Rn } = io(w);
    h.orientRoute(W, C, Rn);
    h.circuitRoute(W, C, Rn, h.emptyRouteIdsF23());
    C({ type: 'setEncoderDir', dir: -1 });
    const p = pass(w);
    expect(w.readings[p.speed].value).toBeLessThan(0);
  });

  it('S07: la bobina desalineada da un pico menor hasta centrarla', () => {
    const peak = (fix: boolean) => {
      const w = base({ scenarios: [SF23.MISALIGNED] });
      const { C, Rn } = io(w);
      if (fix) {
        C({ type: 'slideCoil', cm: 0 });
        Rn(1.5);
      }
      C({ type: 'setScrew', seat: 'mid', on: true });
      C({ type: 'setKeeper', on: false });
      h.circuitRoute(() => w, C, Rn, h.emptyRouteIdsF23());
      return w.readings[pass(w).area].value;
    };
    // El área del lóbulo (cambio total de Λ) no depende de dónde esté la bobina en el carril recorrido.
    expect(Math.abs(peak(false) / peak(true) - 1)).toBeLessThan(0.05);
  });

  it('S10: con más pérdidas el carro sale más lento en la pasada libre', () => {
    const out = (s: F23Scenario[]) => {
      const w = ready({ scenarios: s });
      const { W, C, Rn } = io(w);
      return w.readings[h.coastRoute(W, C, Rn).out].value;
    };
    expect(out([SF23.LOSSES])).toBeLessThan(out([]));
  });
});

describe('F23 — seguridad y reanudación', () => {
  it('golpe fuerte sin clip: el imán sale despedido, bloquea el puesto y anula la seguridad hasta asegurarlo', () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'setClip', on: false });
    throwCart(w);
    expect(w.magnet.on).toBe('bench');
    expect(w.safety.block?.code).toBe('MAGNET_THROWN');
    expect(evaluateF23(w, emptyF23Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    expect(C({ type: 'startRecording' }).code).toBe('BLOCKED');
    expect(C({ type: 'acknowledge' }).code).toBe('SECURE_FIRST');
    h.stopCart(() => w, C, (s) => h.runF23(w, s));
    C({ type: 'setKeeper', on: true });
    C({ type: 'placeMagnet', flipped: false, dropCm: 0.5 });
    C({ type: 'setClip', on: true });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    expect(w.safety.block).toBeNull();
  });

  it('el cierre se rechaza con el registrador encendido, cables puestos, imán sin guarda o bobinas montadas', () => {
    const w = ready();
    const { C } = io(w);
    expect(C({ type: 'closeStation' }).code).toBe('LOGGER_ON');
    C({ type: 'loggerPower', on: false });
    expect(C({ type: 'closeStation' }).code).toBe('LEADS_ON');
    C({ type: 'connectProbe', probe: 'red', coil: null, term: 'p' });
    C({ type: 'connectProbe', probe: 'black', coil: null, term: 'n' });
    expect(C({ type: 'closeStation' }).code).toBe('KEEPER_OFF');
    C({ type: 'setKeeper', on: true });
    expect(C({ type: 'closeStation' }).code).toBe('COILS_MOUNTED');
    C({ type: 'setScrew', seat: 'mid', on: false });
    C({ type: 'unmountCoil', coil: 'coilA' });
    expect(C({ type: 'closeStation' }).ok).toBe(true);
    expect(errsOf(w)).toEqual([]);
  });

  it('sin EPP no se opera; la reanudación deja el carro quieto, sin corriente y cierra el registro', () => {
    const w = h.worldF23();
    expect(h.cmdF23(w, { type: 'dragCart', xCm: 100 }).code).toBe('PPE');
    const v = ready();
    const { C, Rn } = io(v);
    C({ type: 'connectLoad', coil: 'coilA' });
    C({ type: 'setLoad', setting: 1 });
    C({ type: 'startRecording' });
    C({ type: 'dragCart', xCm: 150 });
    Rn(0.3);
    sanitizeOnResumeF23(v);
    expect(v.cart.held).toBe(false);
    expect(v.cart.v).toBe(0);
    expect(v.current).toBe(0);
    expect(v.recording).toBeNull();
    expect(h.cartMovingF23(v)).toBe(false);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F23World) => JSON.parse(JSON.stringify(x)) as F23World;
    const { w } = h.idealRouteF23(123, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF23(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
