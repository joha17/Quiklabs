/**
 * F19 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F19-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F19World, ReadingF19 } from '../../simulation/f19-world/types';
import type { F19Command } from '../../simulation/f19-world/commands';
import { SF19, energyResidualF19, pulsesF19 } from '../../simulation/f19-world/world';
import { conservedTotalsF19 } from '../../simulation/f19-world/conservation';
import { emptyF19Notebook, standRow, type F19Notebook } from '../../practices/practice-f19/notebook';
import { f19StageEvidence } from '../../practices/practice-f19/evidence';
import { practiceF19Machine, f19StageName } from '../../practices/practice-f19/workflow.machine';
import { F19_WEIGHTS, evaluateF19, notebookIssuesF19 } from '../../practices/practice-f19/rubric';
import { SIMULATED_ERRORS_F19, F19_SCENARIOS, errKeyF19 } from '../../practices/practice-f19/error-scenarios';
import { sanitizeOnResumeF19 } from '../../practices/practice-f19/resume';
import { expectedBeatsF19, expectedCalcF19, expectedSoundF19, expectedStandF19 } from '../../practices/practice-f19/expected-results';
import esF19 from '../../locales/es/practiceF19.json';
import * as h from '../helpersF19';

const ev = (w: F19World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F19World, r: { id?: string }): ReadingF19 => w.readings[r.id!];
const errsOf = (w: F19World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 115, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF19(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF19(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F19World) => ({ W: () => w, C: (c: F19Command) => h.cmdF19(w, c), Rn: (s: number) => h.runF19(w, s) });

describe('F19 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f19StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF19Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f19StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f19StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF19(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF19(w, nb);
    expect(Object.values(F19_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'analysis')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF19Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f19StageEvidence(w, h.fillNotebookF19(w, h.emptyRouteIdsF19())) });
    expect(f19StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: v del pulso, v de los modos, c y f_p medidos coinciden con el modelo', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF19(w, nb);
    const vTrue = Math.sqrt(20 / w.muTrue.A);
    expect(rel(ec.v, vTrue)).toBeLessThan(0.01);
    expect(rel(ec.vStand, vTrue)).toBeLessThan(0.01);
    expect(rel(ec.vPred, vTrue)).toBeLessThan(0.02);
    expect(rel(ec.mu, w.muTrue.A)).toBeLessThan(0.005);
    expect(rel(ec.c, 331.3 * Math.sqrt(1 + 20 / 273.15))).toBeLessThan(0.015);
    expect(ec.dcdT).toBeGreaterThan(0.4);
    expect(ec.dcdT).toBeLessThan(0.8);
    const fb = Math.abs(w.forks.fork1.f - w.forks.fork2.f);
    expect(Math.abs(ec.fBeat - fb)).toBeLessThan(0.05);
    // Realista: los diapasones pierden energía entre los máximos 1 y 9.
    expect(ec.eRatio).toBeLessThan(0.7);
    const st = expectedStandF19(w, nb, nb.standRows[0]);
    expect(st.n).toBe(3);
    expect(st.gain).toBeGreaterThan(4);
  });

  it('modo curricular: c sigue 331,3 + 0,606·T y la cuerda casi no pierde entre modos', () => {
    const { w, nb } = ideal(115, [], 'CURRICULAR');
    for (const row of nb.soundRows) {
      const e = expectedSoundF19(w, row);
      expect(Math.abs(e.c - (331.3 + 0.606 * e.T))).toBeLessThan(4);
    }
    expect(w.params.gamma).toBe(1.2);
    expect(expectedBeatsF19(w, nb.beats).eRatio).toBeGreaterThan(0.9);
  });

  it('conserva la masa y cierra el libro de energía de la cuerda con el trabajo del excitador y el calor', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(115, [], mode);
      expect(conservedTotalsF19(w).massKg).toBeCloseTo(w.initialTotals.massKg, 12);
      const v = ready({ scientificMode: mode });
      const { C, Rn } = io(v);
      C({ type: 'setTension', n: 20 });
      Rn(2);
      C({ type: 'flickExciter', mm: 6 });
      Rn(0.5);
      expect(Math.abs(energyResidualF19(v))).toBeLessThan(1e-12);
      expect(v.energy.heat).toBeGreaterThan(0);
      C({ type: 'muteString' });
      C({ type: 'setFrequency', hz: 47.4 });
      C({ type: 'vibratorPower', on: true });
      Rn(3);
      expect(v.energy.work).toBeGreaterThan(1e-4);
      expect(Math.abs(energyResidualF19(v))).toBeLessThan(1e-12);
    }
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F19World; nb?: F19Notebook; check?: (w: F19World, nb?: F19Notebook) => void };

function base(opts: Parameters<typeof h.worldF19>[0] = {}) {
  const w = h.worldF19(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF19(w, { type: 'equipPpe', item, on: true });
  h.cmdF19(w, { type: 'startWork' });
  return w;
}

/** Montaje como la ruta (soporte, cuerda A, sensores calibrados y en cero, dinamómetro y balanza). */
function ready(opts: Parameters<typeof h.worldF19>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  return w;
}

/** Cuerda a 20 N vibrando en el modo n (vibrador en la resonancia), registro de 0,6 s. */
function mode(w: F19World, n = 3, s1?: number) {
  const { C, Rn } = io(w);
  if (w.string.tension !== 20) C({ type: 'setTension', n: 20 });
  Rn(2);
  C({ type: 'setInput', input: 'string' });
  C({ type: 'setTrigger', on: false });
  C({ type: 'setRate', hz: 2000 });
  if (s1 !== undefined) C({ type: 'moveSensor', id: 's1', xCm: s1 });
  C({ type: 'setFrequency', hz: Math.round(h.modeHzF19(w, n) * 10) / 10 });
  C({ type: 'vibratorPower', on: true });
  Rn(5);
  C({ type: 'startRecording' });
  Rn(0.6);
  C({ type: 'stopRecording' });
}

/** Tubo listo (micrófono 1 conectado, 16 kHz, disparo) con el micrófono en `cm`; dispara un clic y lee la llegada. */
function click(w: F19World, cm: number, opts: { rate?: number; trigger?: boolean; connect?: boolean } = {}) {
  const { C, Rn } = io(w);
  C({ type: 'connectMic', id: 'mic1', on: opts.connect ?? true });
  C({ type: 'setInput', input: 'tube' });
  C({ type: 'setRate', hz: opts.rate ?? 16000 });
  C({ type: 'setTrigger', on: opts.trigger ?? true });
  Rn(1.5);
  C({ type: 'moveMic', cm });
  if (!(opts.trigger ?? true)) C({ type: 'startRecording' });
  C({ type: 'firePulse' });
  Rn(0.1);
  if (w.recording !== null) C({ type: 'stopRecording' });
  return C({ type: 'readArrival', channel: 'm1', n: 1 });
}

/** Diapasones golpeados y registrados `s` segundos a `rate`. */
function forks(w: F19World, ids: Array<'fork1' | 'fork2'>, s: number, rate = 4000) {
  const { C, Rn } = io(w);
  C({ type: 'connectMic', id: 'mic2', on: true });
  C({ type: 'setInput', input: 'forks' });
  C({ type: 'setRate', hz: rate });
  Rn(1.5);
  for (const id of ids) C({ type: 'strikeFork', id, strength: 1 });
  C({ type: 'startRecording' });
  Rn(s);
  C({ type: 'stopRecording' });
}

const nbWith = (mut: (nb: F19Notebook, w: F19World, ids: h.RouteIdsF19) => void, seed = 115, scenarios: string[] = []) => {
  const { w, nb, ids } = ideal(seed, scenarios);
  mut(nb, w, ids);
  return { w, nb };
};

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = ready();
    h.cmdF19(w, { type: 'setTension', n: 3 });
    h.runF19(w, 2);
    h.cmdF19(w, { type: 'flickExciter', mm: 6 });
    return { w, check: () => expect(h.waveSpeedF19(w)).toBeLessThan(30) };
  },
  E02: () => nbWith((nb, w) => (nb.calib.mu = String(w.params.muB))),
  E03: () => {
    const w = ready();
    h.cmdF19(w, { type: 'setTension', n: 20 });
    h.runF19(w, 2);
    h.cmdF19(w, { type: 'pluckString', xCm: 100, mm: 5 });
    // Punteada en el centro: la forma es simétrica y el modo 2 (nodo central) queda sin excitar.
    return { w, check: () => expect(Math.abs(w.string.y[25] - w.string.y[75])).toBeLessThan(1e-9) };
  },
  E04: () => {
    const w = ready();
    h.cmdF19(w, { type: 'setTension', n: 20 });
    h.cmdF19(w, { type: 'vibratorPower', on: true });
    h.runF19(w, 1);
    h.cmdF19(w, { type: 'setTension', n: 25 });
    return { w };
  },
  E05: () => nbWith((nb) => (nb.pulse.reflection = 'upright')),
  E06: () => nbWith((nb, w) => (nb.standRows[0].lambda = String(expectedStandF19(w, nb, nb.standRows[0]).lambda / 2))),
  E07: () => {
    const w = ready();
    const r = click(w, 5);
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('CLIPPED') };
  },
  E08: () => nbWith((nb) => (nb.soundRows[1].cPred = (331.3 + 0.606 * 20).toFixed(2))),
  E09: () => nbWith((nb) => (nb.mcq1 = 'frequency')),
  E10: () => {
    const w = ready();
    h.cmdF19(w, { type: 'setRider', mm: 10 });
    forks(w, ['fork1', 'fork2'], 2.6);
    const r = h.cmdF19(w, { type: 'readEnvelope', n: 1 });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('NO_BEATS') };
  },
  E11: () => nbWith((nb, w) => (nb.beats.fBeat = String(expectedBeatsF19(w, nb.beats).sum))),
  E12: () => {
    const w = ready();
    forks(w, ['fork1'], 0.5, 800);
    const r = h.cmdF19(w, { type: 'readFrequency' });
    // Muestreado a 800 Hz, el diapasón de 440 Hz aparece como 360 Hz.
    return { w, check: () => expect(Math.abs(r.value! - 360)).toBeLessThan(2) };
  },
  E13: () => {
    const w = ready();
    click(w, 155);
    return { w };
  },
  E14: () => {
    const w = ready();
    h.cmdF19(w, { type: 'setCap', on: true });
    const r = click(w, 120);
    // Con la tapa el eco vuelve derecho (mismo signo que el directo).
    return { w, check: () => {
      const ps = pulsesF19(w.runs[R(w, r).run!], 'm1');
      expect(ps.length).toBeGreaterThanOrEqual(2);
      expect(ps[1].sign).toBe(ps[0].sign);
    } };
  },
  E15: () => {
    const w = ready();
    h.cmdF19(w, { type: 'setTension', n: 20 });
    h.runF19(w, 2);
    h.cmdF19(w, { type: 'flickExciter', mm: 6 });
    h.runF19(w, 0.05);
    h.cmdF19(w, { type: 'flickExciter', mm: 6 });
    return { w };
  },
  E16: () => {
    const { w, nb } = ideal();
    const { C, Rn } = io(w);
    C({ type: 'setInput', input: 'tube' });
    C({ type: 'setRate', hz: 16000 });
    C({ type: 'setTrigger', on: true });
    C({ type: 'moveSpeaker', cm: 6 });
    C({ type: 'moveMic', cm: 120 });
    C({ type: 'firePulse' });
    Rn(0.1);
    nb.soundRows[0].t2Id = C({ type: 'readArrival', channel: 'm1', n: 1 }).id!;
    return { w, nb };
  },
  E17: () => nbWith((nb, w) => (nb.calc.fTube.value = String(expectedCalcF19(w, nb).fTubeOpen))),
  E18: () => nbWith((nb) => (nb.mcq2 = 'transverse')),
  E19: () => nbWith((nb) => (nb.calc.eRatio.value = '1.000')),
  E20: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'setTension', n: 20 });
    Rn(2);
    C({ type: 'setRate', hz: 8000 });
    C({ type: 'startRecording' });
    C({ type: 'flickExciter', mm: 6 });
    Rn(0.1);
    C({ type: 'stopRecording' });
    C({ type: 'readArrival', channel: 's1', n: 1 });
    return { w };
  },
  E21: () => {
    const w = base();
    const { C, Rn } = io(w);
    C({ type: 'secureSupport', on: true });
    C({ type: 'setTension', n: 20 });
    Rn(3);
    const r = C({ type: 'readTension' });
    return { w, check: () => expect(Math.abs(R(w, r).value - 20)).toBeGreaterThan(0.2) };
  },
  E22: () => {
    const w = ready();
    h.cmdF19(w, { type: 'setGain', gain: 'high' });
    const r = click(w, 40);
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('CLIPPED') };
  },
  E23: () => {
    const w = ready();
    h.cmdF19(w, { type: 'connectMic', id: 'mic1', on: false });
    const r = click(w, 40, { connect: false });
    return { w, check: () => expect(R(w, r).valid).toBe(false) };
  },
  E24: () => {
    const w = ready();
    click(w, 40, { rate: 2000 });
    return { w };
  },
  E25: () => {
    const w = ready();
    h.cmdF19(w, { type: 'setTension', n: 20 });
    h.runF19(w, 2);
    h.cmdF19(w, { type: 'moveSensor', id: 's1', xCm: 12 });
    h.cmdF19(w, { type: 'placeGauge', on: true, seat: 0 });
    mode(w, 3);
    h.cmdF19(w, { type: 'readAmplitude', channel: 's1' });
    return { w };
  },
  E26: () => {
    const w = ready();
    h.cmdF19(w, { type: 'tiltSensor', id: 's1', deg: 6 });
    mode(w, 3, 100);
    h.cmdF19(w, { type: 'readAmplitude', channel: 's1' });
    return { w };
  },
  E27: () => {
    const w = base();
    const { C } = io(w);
    C({ type: 'secureSupport', on: true });
    C({ type: 'connectSensor', id: 's1', on: true });
    C({ type: 'connectSensor', id: 's2', on: true });
    mode(w, 3, 100);
    const r = C({ type: 'readAmplitude', channel: 's1' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNCALIBRATED') };
  },
  E28: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'secureSupport', on: false });
    C({ type: 'setTension', n: 20 });
    C({ type: 'setFrequency', hz: 47.4 });
    C({ type: 'vibratorPower', on: true });
    Rn(4);
    const r = C({ type: 'readTension' });
    return { w, check: () => expect(R(w, r).trueValue).toBeLessThan(20) };
  },
  E29: () => {
    const w = ready();
    const r = h.cmdF19(w, { type: 'readRuler', target: 's1', viewDeg: 35 });
    return { w, check: () => expect(Math.abs(R(w, r).value - w.sensors.s1.xCm)).toBeGreaterThan(0.2) };
  },
  E30: () => {
    const w = ready();
    h.cmdF19(w, { type: 'setTension', n: 20 });
    h.cmdF19(w, { type: 'readTension' });
    return { w };
  },
  E31: () => nbWith((nb) => (nb.pulse.aId = null)),
  E32: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'setTrigger', on: false });
    C({ type: 'startRecording' });
    Rn(0.2);
    C({ type: 'setRange', idx: 0 });
    return { w };
  },
  E33: () => nbWith((nb, _w, ids) => (nb.standRows[0].bId = ids.node[1])),
  E34: () => nbWith((nb, w) => (nb.calib.mu = String(expectedCalcF19(w, nb).mu * 1000))),
  E35: () => nbWith((nb) => (nb.pulse.dt = (Math.round(Number(nb.pulse.dt) * 1000) / 1000).toFixed(3))),
  E36: () => nbWith((nb) => (nb.pulse.dt = String(-Number(nb.pulse.dt)))),
  E37: () => nbWith((nb) => (nb.standRows[2] = standRow())),
  E38: () => nbWith((nb) => (nb.calc.c.uncertainty = '0.01')),
  E39: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'setTension', n: 20 });
    Rn(2);
    C({ type: 'moveSensor', id: 's1', xCm: 100 });
    // Punteo fuerte justo bajo el cabezal: la cuerda lo golpea y lo corre.
    C({ type: 'pluckString', xCm: 100, mm: 30 });
    Rn(0.5);
    C({ type: 'muteString' });
    mode(w, 3);
    const r = C({ type: 'readAmplitude', channel: 's1' });
    return { w, check: () => {
      expect(w.sensors.s1.knocked).toBe(true);
      expect(R(w, r).qualityFlags).toContain('POST_IMPACT');
    } };
  },
  E40: () => {
    const w = ready();
    h.cmdF19(w, { type: 'setTension', n: 20 });
    h.cmdF19(w, { type: 'vibratorPower', on: true });
    h.runF19(w, 1);
    const r = h.cmdF19(w, { type: 'secureSupport', on: false });
    return { w, check: () => {
      expect(r.code).toBe('MOVING');
      expect(w.support.secured).toBe(true);
      expect(evaluateF19(w, emptyF19Notebook()).components.find((c) => c.id === 'safety')!.score).toBeLessThan(1);
    } };
  },
};

describe('F19 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos, 20 + 20, con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F19).toHaveLength(40);
    expect(SIMULATED_ERRORS_F19.filter((e) => e.group === 'EXPERIMENTAL')).toHaveLength(20);
    const fb = (esF19 as { f19fb: Record<string, string> }).f19fb;
    for (const e of SIMULATED_ERRORS_F19) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF19(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F19.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF19(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF19(fx.w, fx.nb ?? emptyF19Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F19 — escenarios docentes', () => {
  it.each(F19_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(115, [s]);
    const flags = f19StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF19(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF19({ scenarios: [s as never] });
    expect(W(SF19.TIGHT).string.tension).toBe(45);
    expect(W(SF19.SLACK).string.tension).toBe(3);
    expect(W(SF19.MODE1).exciter.freqHz).toBeCloseTo(15.8, 1);
    expect(W(SF19.MODE2).exciter.freqHz).toBeCloseTo(31.6, 1);
    expect(W(SF19.FIXED_END).support.secured).toBe(true);
    expect(W(SF19.FIXED_END).string.tension).toBe(20);
    expect(W(SF19.FREE_END).string.farEnd).toBe('free');
    expect(W(SF19.COLD).tube.airC).toBe(10);
    expect(W(SF19.WARM).tube.airC).toBe(32);
    expect(W(SF19.EQUAL_FORKS).forks.riderMm).toBe(10);
    expect(W(SF19.DETUNED).forks.riderMm).toBe(1);
    expect(W(SF19.SATURATED).logger.gain).toBe('high');
    expect(W(SF19.DAMPED).params.gamma).toBe(5);
  });

  it('S06: con el extremo libre el reflejo vuelve derecho; con el fijo, invertido', () => {
    const sign = (s: string[]) => {
      const w = ready({ scenarios: s as never });
      const { C, Rn } = io(w);
      if (s.length) C({ type: 'setFarEnd', end: 'free' });
      C({ type: 'setTension', n: 20 });
      C({ type: 'moveSensor', id: 's1', xCm: 60 });
      C({ type: 'moveSensor', id: 's2', xCm: 140 });
      C({ type: 'setRate', hz: 8000 });
      C({ type: 'setTrigger', on: true });
      Rn(2);
      C({ type: 'flickExciter', mm: 6 });
      Rn(0.15);
      return R(w, C({ type: 'readArrival', channel: 's2', n: 2 })).aux;
    };
    expect(sign([])).toBe(-1);
    expect(sign([SF19.FREE_END])).toBe(1);
  });

  it('S07/S08: el clic llega antes con el aire caliente', () => {
    const dt = (s: string) => {
      const w = ready({ scenarios: [s as never] });
      const a = R(w, click(w, 40)).value;
      const b = R(w, click(w, 120)).value;
      return b - a;
    };
    expect(dt(SF19.WARM)).toBeLessThan(dt(SF19.COLD));
  });
});

describe('F19 — seguridad y reanudación', () => {
  it('sobretensión: la cuerda se corta, bloquea el puesto y anula la seguridad hasta montar otra', () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'setTension', n: 55 });
    expect(w.string.snapped).toBe(true);
    expect(w.safety.block?.code).toBe('STRING_SNAP');
    expect(evaluateF19(w, emptyF19Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    expect(C({ type: 'readTension' }).code).toBe('BLOCKED');
    expect(C({ type: 'acknowledge' }).code).toBe('SECURE_FIRST');
    C({ type: 'mountString', on: true });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    expect(w.string.tension).toBe(0);
  });

  it('el vibrador sin cuerda golpea libre: bloquea hasta reconocer con la cuerda montada', () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'mountString', on: false });
    expect(C({ type: 'vibratorPower', on: true }).ok).toBe(false);
    expect(w.safety.block?.code).toBe('VIBRATOR_UNLOADED');
    C({ type: 'mountString', on: true });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
  });

  it('el cierre se rechaza con el calefactor encendido, el bloque puesto o la cuerda tensa', () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'heaterPower', on: true });
    expect(C({ type: 'closeStation' }).code).toBe('HEATER_ON');
    C({ type: 'heaterPower', on: false });
    C({ type: 'setTension', n: 20 });
    expect(C({ type: 'closeStation' }).code).toBe('TENSIONED');
    C({ type: 'setTension', n: 0 });
    expect(C({ type: 'closeStation' }).ok).toBe(true);
  });

  it('sin EPP no se opera; la reanudación deja todo apagado y quieto y cierra el registro', () => {
    const w = h.worldF19();
    expect(h.cmdF19(w, { type: 'setTension', n: 10 }).code).toBe('PPE');
    const v = ready();
    const { C, Rn } = io(v);
    C({ type: 'setTension', n: 20 });
    C({ type: 'vibratorPower', on: true });
    C({ type: 'heaterPower', on: true });
    C({ type: 'strikeFork', id: 'fork1', strength: 1 });
    C({ type: 'setTrigger', on: false });
    C({ type: 'startRecording' });
    Rn(1);
    sanitizeOnResumeF19(v);
    expect(v.exciter.on).toBe(false);
    expect(v.tube.heaterOn).toBe(false);
    expect(v.recording).toBeNull();
    expect(h.stringMovingF19(v)).toBe(false);
    expect(v.forks.fork1.A0).toBe(0);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F19World) => JSON.parse(JSON.stringify(x)) as F19World;
    const { w } = h.idealRouteF19(115, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF19(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
