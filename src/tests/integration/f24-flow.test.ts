/**
 * F24 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F24-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F24World, ReadingF24, TurnsN } from '../../simulation/f24-world/types';
import type { F24Command } from '../../simulation/f24-world/commands';
import { SF24, energyResidualF24, inertiaF24 } from '../../simulation/f24-world/world';
import { emptyF24Notebook, type F24Notebook } from '../../practices/practice-f24/notebook';
import { f24StageEvidence } from '../../practices/practice-f24/evidence';
import { practiceF24Machine, f24StageName } from '../../practices/practice-f24/workflow.machine';
import { F24_WEIGHTS, evaluateF24, notebookIssuesF24 } from '../../practices/practice-f24/rubric';
import { SIMULATED_ERRORS_F24, F24_SCENARIOS, errKeyF24 } from '../../practices/practice-f24/error-scenarios';
import { sanitizeOnResumeF24 } from '../../practices/practice-f24/resume';
import { expectedCalcF24, expectedSpeedF24 } from '../../practices/practice-f24/expected-results';
import esF24 from '../../locales/es/practiceF24.json';
import * as h from '../helpersF24';

const ev = (w: F24World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F24World, r: { id?: string }): ReadingF24 => w.readings[r.id!];
const errsOf = (w: F24World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 124, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF24(seed, scenarios as never, mode, undefined, undefined, true);
  return { ...r, nb: h.fillNotebookF24(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F24World) => ({ W: () => w, C: (c: F24Command) => h.cmdF24(w, c), Rn: (s: number) => h.runF24(w, s) });

describe('F24 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f24StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF24Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f24StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f24StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF24(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF24(w, nb);
    expect(Object.values(F24_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'notebook')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const actor = createActor(practiceF24Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f24StageEvidence(h.worldF24(), emptyF24Notebook()) });
    expect(f24StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 20261130])('semilla %i (realista): la pendiente V_pico–ω coincide con N·B·A del campo verdadero', (seed) => {
    const { w, nb } = ideal(seed, [], 'REALISTIC');
    const ec = expectedCalcF24(w, nb);
    const kTrue = 100 * w.bTrue.narrow * w.params.areaM2;
    expect(rel(ec.slope, kTrue)).toBeLessThan(0.02);
    expect(rel(ec.ratio, Math.SQRT1_2)).toBeLessThan(0.02);
    expect(ec.eta).toBeGreaterThan(0);
    expect(ec.eta).toBeLessThan(1);
    expect(evaluateF24(w, nb).total).toBeGreaterThan(0.9);
  });

  it('modo curricular: a 1 rev/s el pico es 0,628 V y V_rms 0,444 V (oráculo de la spec)', () => {
    const { w, ids } = ideal(124, [], 'CURRICULAR');
    expect(rel(w.readings[ids.peak[1]].value, 0.628319)).toBeLessThan(0.01);
    expect(rel(w.readings[ids.rms[1]].value, 0.444288)).toBeLessThan(0.01);
    expect(rel(w.readings[ids.nPeak].value, 2 * 0.628319)).toBeLessThan(0.02);
  });

  it('cierra el balance de energía y conserva la masa en ambos modos', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(124, [], mode);
      expect(Math.abs(energyResidualF24(w)), mode).toBeLessThan(1e-6);
      expect(w.energy.hand, mode).toBeGreaterThan(0);
      expect(w.energy.load, mode).toBeGreaterThan(0);
      expect(w.initialTotals.massKg).toBeGreaterThan(0);
    }
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F24World; nb?: F24Notebook; check?: (w: F24World, nb?: F24Notebook) => void };

function base(opts: Parameters<typeof h.worldF24>[0] = {}) {
  const w = h.worldF24(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF24(w, { type: 'equipPpe', item, on: true });
  h.cmdF24(w, { type: 'startWork' });
  return w;
}

/** Puesto preparado como la ruta (carga cableada y sujeta, voltímetro en CA, pinza, cero, tacómetro y analizador). */
function ready(opts: Parameters<typeof h.worldF24>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRouteF24(W, C, Rn);
  return w;
}

/** Manivela tomada girando a `rps` en régimen (cárter trabado, sin pasador). */
function spin(w: F24World, rps = 1, settle = 3) {
  const { W, C, Rn } = io(w);
  h.closeGuardF24(W, C);
  if (w.pinIn) C({ type: 'setPin', on: false });
  if (!w.hand.grip) C({ type: 'gripCrank', on: true });
  C({ type: 'turnCrank', rps });
  Rn(settle);
}

/** Captura completa y devuelve su número. */
function capture(w: F24World): number {
  const r = h.cmdF24(w, { type: 'capture' });
  h.waitCaptureF24(() => w, (s) => h.runF24(w, s));
  return r.value as number;
}

let cached: ReturnType<typeof ideal> | null = null;
/** Ruta ideal con la libreta correcta y un cambio puntual. */
function nbWith(edit: (nb: F24Notebook, w: F24World, ids: h.RouteIdsF24) => void) {
  cached ??= ideal();
  const nb = structuredClone(cached.nb);
  edit(nb, cached.w, cached.ids);
  return { w: cached.w, nb };
}

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = ready();
    h.cmdF24(w, { type: 'voltmeterPower', on: false });
    spin(w);
    const r = h.cmdF24(w, { type: 'readVoltmeter' });
    return { w, check: () => expect(R(w, r).valid).toBe(false) };
  },
  E02: () => {
    const w = ready();
    h.cmdF24(w, { type: 'voltmeterLeads', on: false });
    spin(w);
    const r = h.cmdF24(w, { type: 'readVoltmeter' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNPLUGGED') };
  },
  E03: () => {
    const w = base({ scenarios: [SF24.ZERO_OFFSET] });
    const { W, C, Rn } = io(w);
    h.prepareRouteF24(W, C, Rn);
    w.torque.zeroed = false;
    spin(w);
    const run = capture(w);
    const r = h.cmdF24(w, { type: 'readTorque', run });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNZEROED') };
  },
  E04: () => {
    const w = ready();
    h.cmdF24(w, { type: 'flipProbe' });
    h.cmdF24(w, { type: 'loadSwitch', on: true });
    spin(w);
    const run = capture(w);
    const r = h.cmdF24(w, { type: 'readPowerOut', run });
    return { w, check: () => expect(R(w, r).value).toBeLessThan(0) };
  },
  E05: () => {
    const w = ready();
    h.cmdF24(w, { type: 'voltmeterRange', idx: 0 });
    spin(w);
    const r = h.cmdF24(w, { type: 'readVoltmeter' });
    return { w, check: () => expect(R(w, r).valid).toBe(false) };
  },
  E06: () => {
    const w = ready();
    spin(w, 1);
    h.cmdF24(w, { type: 'turnCrank', rps: 1.5 });
    h.runF24(w, 0.2);
    const r = h.cmdF24(w, { type: 'readVoltmeter' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNSTABLE') };
  },
  E07: () => {
    const w = ready();
    spin(w);
    h.cmdF24(w, { type: 'capture' });
    h.runF24(w, 0.2);
    h.cmdF24(w, { type: 'setLoad', idx: 4 });
    h.waitCaptureF24(() => w, (s) => h.runF24(w, s));
    return { w, check: () => expect(w.runs[w.runOrder[w.runOrder.length - 1]].flags).toContain('CONFIG_CHANGED') };
  },
  E08: () => nbWith((nb) => (nb.speedRows[0].omegaUnit = '')),
  E09: () => nbWith((nb, w) => {
    const e = expectedSpeedF24(w, nb, nb.speedRows[0]);
    nb.speedRows[0].omega = (e.rpm * 2 * Math.PI).toPrecision(5);
  }),
  E10: () => nbWith((nb) => (nb.speedRows[2] = { ...nb.speedRows[2], peakId: null, tachId: null, freqId: null, rmsId: null, omega: '', epsPred: '', ratio: '' })),
  E11: () => nbWith((nb, _w, ids) => (nb.speedRows[1].peakId = ids.nPeak)),
  E12: () => nbWith((nb, _w, ids) => (nb.nRow.peakId = ids.peak[1])),
  E13: () => {
    const w = ready();
    h.cmdF24(w, { type: 'dropObject', id: 'cart200', heightCm: 12, speedCmS: 0 });
    return { w, check: () => expect(w.damage['200']).toBeGreaterThan(0) };
  },
  E14: () => {
    const w = ready();
    const r = h.cmdF24(w, { type: 'forceFixed', id: 'magnets01' });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E15: () => {
    const w = ready();
    const o = w.objects.cart50.pose;
    const r = h.cmdF24(w, { type: 'setPose', id: 'cart50', pose: { ...o, z: -6 }, support: 'hand' });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E16: () => {
    const w = ready();
    const r = h.cmdF24(w, { type: 'dropObject', id: 'cart50', heightCm: 0, speedCmS: 0, seat: 200 });
    return { w, check: () => expect(r.code).toBe('OCCUPIED') };
  },
  E17: () => {
    const w = ready();
    h.cmdF24(w, { type: 'dropObject', id: 'cart50', heightCm: 0, speedCmS: 400 });
    return { w, check: () => expect(w.damage['50']).toBeGreaterThan(0) };
  },
  E18: () => {
    const w = ready();
    spin(w);
    h.cmdF24(w, { type: 'latchGuard', on: false });
    h.cmdF24(w, { type: 'setGuard', closed: false });
    return { w, check: () => {
      expect(w.safety.block?.code).toBe('INTERLOCK');
      expect(w.hand.grip).toBe(false);
    } };
  },
  E19: () => {
    const w = ready();
    spin(w);
    const r = h.cmdF24(w, { type: 'closeStation' });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E20: () => nbWith((nb) => (nb.speedRows[0].tachId = null)),
  E21: () => {
    const w = ready();
    h.cmdF24(w, { type: 'gripCrank', on: true });
    const r = h.cmdF24(w, { type: 'turnCrank', rps: 1 });
    return { w, check: () => expect(r.code).toBe('LOCKED') };
  },
  E22: () => {
    const w = ready();
    spin(w);
    const run = capture(w);
    const r = h.cmdF24(w, { type: 'readCurrent', run });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('OPEN_CIRCUIT') };
  },
  E23: () => {
    const w = ready();
    h.cmdF24(w, { type: 'setLoad', idx: 1 });
    h.cmdF24(w, { type: 'loadSwitch', on: true });
    spin(w, 1, 1);
    return { w };
  },
  E24: () => {
    const w = ready();
    spin(w, -0.5);
    return { w, check: () => expect(w.rotor.omega).toBeLessThan(0) };
  },
  E25: () => {
    const w = ready();
    h.cmdF24(w, { type: 'setBrushes', down: false });
    spin(w);
    const r = h.cmdF24(w, { type: 'readVoltmeter' });
    return { w, check: () => expect(Math.abs(R(w, r).value)).toBeLessThan(0.01) };
  },
  E26: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    h.openGuardF24(W, C);
    C({ type: 'setBrushes', down: false });
    C({ type: 'swapRotor', n: 200 });
    C({ type: 'setBrushes', down: true });
    spin(w);
    const run = capture(w);
    Rn(0);
    const r = C({ type: 'readPowerIn', run });
    return { w, check: () => expect(r.code).toBe('ROTOR_MISMATCH') };
  },
  E27: () => {
    const w = ready();
    const { W, C } = io(w);
    h.openGuardF24(W, C);
    C({ type: 'flipMagnets' });
    spin(w);
    capture(w);
    return { w };
  },
  E28: () => {
    const w = ready();
    const run = capture(w);
    const r = h.cmdF24(w, { type: 'readPeak', run });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('NO_ROTATION') };
  },
  E29: () => nbWith((nb) => (nb.speedRows[0].ratio = '1')),
  E30: () => nbWith((nb, w) => (nb.speedRows[0].omega = expectedSpeedF24(w, nb, nb.speedRows[0]).rpm.toPrecision(5))),
  E31: () => {
    const w = ready();
    h.cmdF24(w, { type: 'latchGuard', on: false });
    h.cmdF24(w, { type: 'setPin', on: false });
    h.cmdF24(w, { type: 'gripCrank', on: true });
    const r = h.cmdF24(w, { type: 'turnCrank', rps: 1 });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E32: () => {
    const w = ready();
    h.cmdF24(w, { type: 'clampLoad', on: false });
    h.cmdF24(w, { type: 'loadSwitch', on: true });
    spin(w, 1.5);
    capture(w);
    return { w, check: () => expect(w.runs[w.runOrder[0]].flags).toContain('INTERMITTENT') };
  },
  E33: () => nbWith((nb) => (nb.energyRow.eta = '1,2')),
  E34: () => nbWith((nb) => (nb.energyRow.pfric = '0')),
  E35: () => {
    const w = ready();
    const { W, C } = io(w);
    h.swapRotorF24(W, C, 200);
    C({ type: 'setLoad', idx: 1 });
    C({ type: 'loadSwitch', on: true });
    spin(w, 3, 8);
    return { w, check: () => expect(w.circuit.tripped).toBe(true) };
  },
  E36: () => {
    const w = ready();
    const r = h.cmdF24(w, { type: 'turnCrank', rps: 1 });
    return { w, check: () => expect(r.code).toBe('NO_GRIP') };
  },
  E37: () => {
    const w = ready();
    h.cmdF24(w, { type: 'loadSwitch', on: true });
    spin(w, 1, 0.1);
    const run = capture(w);
    const r = h.cmdF24(w, { type: 'readPowerIn', run });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('TRANSIENT') };
  },
  E38: () => nbWith((nb) => (nb.speedRows[1].epsPred = String(2 * Number(nb.speedRows[1].epsPred.replace(',', '.'))))),
  E39: () => nbWith((nb) => (nb.loadRow.peakLoadId = nb.loadRow.peakOpenId)),
  E40: () => {
    const w = ready();
    spin(w);
    const r = h.cmdF24(w, { type: 'setPin', on: true });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
};

describe('F24 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F24).toHaveLength(40);
    for (const g of ['EXPERIMENTAL', 'INSTRUMENTATION']) expect(SIMULATED_ERRORS_F24.some((e) => e.group === g), g).toBe(true);
    const fb = (esF24 as { f24fb: Record<string, string> }).f24fb;
    for (const e of SIMULATED_ERRORS_F24) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF24(e)], e.id).toBeTruthy();
      expect(FIXTURES[errKeyF24(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F24.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF24(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF24(fx.w, fx.nb ?? emptyF24Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });

  it('los errores de la libreta bajan la nota de su componente', () => {
    const good = evaluateF24(nbWith(() => undefined).w, nbWith(() => undefined).nb).total;
    for (const k of ['E09', 'E33', 'E39']) {
      const fx = FIXTURES[k]();
      expect(evaluateF24(fx.w, fx.nb!).total, k).toBeLessThan(good);
    }
  });
});

describe('F24 — escenarios docentes', () => {
  it.each(F24_SCENARIOS)('%s permite terminar por una ruta válida (ambos modos)', (s) => {
    for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
      const { w, nb } = ideal(124, [s], mode);
      const flags = f24StageEvidence(w, nb);
      expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => `${mode}:${k}`)).toEqual([]);
      expect(notebookIssuesF24(w, nb), mode).toEqual([]);
      expect(errsOf(w), mode).toEqual([]);
      expect(evaluateF24(w, nb).total, mode).toBeGreaterThan(0.85);
    }
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF24({ scenarios: [s as never] });
    const w0 = h.worldF24();
    expect(W(SF24.ZERO_OFFSET).torque.offset).toBe(0.012);
    expect(W(SF24.LOW_RANGE).voltmeter.rangeIdx).toBe(0);
    expect(W(SF24.WORN_BRUSHES).circuit.rBrush).toBe(0.5);
    expect(W(SF24.PROBE_DELAY).params.scope.iDelayS).toBeGreaterThan(0);
    expect(W(SF24.PROBE_INVERTED).probe.dir).toBe(-1);
    expect(W(SF24.MISALIGNED).magnets.flipped).toBe(true);
    expect(W(SF24.HEAVY_ROTOR).rotor.J).toBeGreaterThan(w0.rotor.J);
    expect(W(SF24.HEAVY_ROTOR).rotor.J).toBeCloseTo(inertiaF24(w0.params, 100 as TurnsN, true), 9);
    expect(W(SF24.IDEAL).params.noiseFactor).toBe(0);
    expect(W(SF24.LOSSY).params.frictionC).toBeGreaterThan(w0.params.frictionC);
    expect(W(SF24.RESUMED).circuit.brushes).toBe('up');
    expect(W(SF24.UNCERTIFIED).tacho.scale).not.toBe(1);
  });
});

describe('F24 — seguridad y reanudación', () => {
  it('interbloqueo: abrir el cárter girando bloquea el puesto hasta que el rotor se detiene', () => {
    const w = ready();
    const { C, Rn } = io(w);
    spin(w);
    C({ type: 'latchGuard', on: false });
    C({ type: 'setGuard', closed: false });
    expect(w.safety.block?.code).toBe('INTERLOCK');
    expect(C({ type: 'readVoltmeter' }).code).toBe('BLOCKED');
    Rn(6);
    expect(h.stoppedF24(w)).toBe(true);
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    expect(w.safety.block).toBeNull();
  });

  it('el cierre se rechaza con el rotor girando, sin pasador, con la carga cerrada o los instrumentos encendidos', () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    spin(w);
    expect(C({ type: 'closeStation' }).ok).toBe(false);
    h.stopRotorF24(W, C, Rn);
    expect(C({ type: 'closeStation' }).code).toBe('PIN_OUT');
    C({ type: 'setPin', on: true });
    C({ type: 'loadSwitch', on: true });
    expect(C({ type: 'closeStation' }).code).toBe('LOAD_ON');
    C({ type: 'loadSwitch', on: false });
    expect(C({ type: 'closeStation' }).code).toBe('INSTRUMENTS_ON');
  });

  it('sin EPP no se opera; la reanudación deja el rotor quieto y la mano fuera de la manivela', () => {
    const w = h.worldF24();
    expect(h.cmdF24(w, { type: 'gripCrank', on: true }).code).toBe('PPE');
    const v = ready();
    spin(v, 1);
    v.recording = null;
    h.cmdF24(v, { type: 'capture' });
    sanitizeOnResumeF24(v);
    expect(v.rotor.omega).toBe(0);
    expect(v.hand.grip).toBe(false);
    expect(v.recording).toBeNull();
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F24World) => JSON.parse(JSON.stringify(x)) as F24World;
    const { w } = h.idealRouteF24(124, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF24(y);
      return y;
    }, true);
    expect(w.evidence.stationClosed).toBeTruthy();
    expect(errsOf(w)).toEqual([]);
  });
});
