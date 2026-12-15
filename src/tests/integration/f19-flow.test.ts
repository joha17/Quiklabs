/**
 * F19 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F19-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { CompId, F19World, ReadingF19 } from '../../simulation/f19-world/types';
import type { F19Command } from '../../simulation/f19-world/commands';
import { SF19, compRF19 } from '../../simulation/f19-world/world';
import { conservedTotalsF19, energyResidualF19 } from '../../simulation/f19-world/conservation';
import { curveRow, emptyF19Notebook, type F19Notebook } from '../../practices/practice-f19/notebook';
import { f19StageEvidence } from '../../practices/practice-f19/evidence';
import { practiceF19Machine, f19StageName } from '../../practices/practice-f19/workflow.machine';
import { F19_WEIGHTS, evaluateF19, notebookIssuesF19 } from '../../practices/practice-f19/rubric';
import { SIMULATED_ERRORS_F19, F19_SCENARIOS, errKeyF19 } from '../../practices/practice-f19/error-scenarios';
import { sanitizeOnResumeF19 } from '../../practices/practice-f19/resume';
import { expectedCalcF19, expectedLampRowF19, expectedRowF19 } from '../../practices/practice-f19/expected-results';
import { ROUTE_F19 } from '../../practices/practice-f19';
import esF19 from '../../locales/es/practiceF19.json';
import * as h from '../helpersF19';

const ev = (w: F19World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F19World, r: { id?: string }): ReadingF19 => w.readings[r.id!];
const errsOf = (w: F19World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 119, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF19(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF19(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F19World) => ({ W: () => w, C: (c: F19Command) => h.cmdF19(w, c), Rn: (s: number) => h.runF19(w, s) });

function base(opts: Parameters<typeof h.worldF19>[0] = {}) {
  const w = h.worldF19(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF19(w, { type: 'equipPpe', item, on: true });
  h.cmdF19(w, { type: 'startWork' });
  return w;
}

/** Montaje como la ruta: protoboard trabada, límite de 0,5 A, termopar encendido y multímetros calibrados. */
function ready(opts: Parameters<typeof h.worldF19>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  return w;
}

/** Circuito de la ruta con `comp` y la salida encendida a `v` (con el REL del amperímetro hecho). */
function lit(w: F19World, comp: CompId, v: number, settle = ROUTE_F19.settleS, ammeter: 'mA200' | 'A2' = 'mA200') {
  const { W, C, Rn } = io(w);
  h.buildRoute(W, C, comp);
  if (ammeter !== 'mA200') C({ type: 'setDial', meter: 'm2', pos: ammeter });
  if (!w.meters.m2.zeroedA) {
    C({ type: 'plug', tip: 'm2R', at: null });
    C({ type: 'plug', tip: 'm2K', at: null });
    C({ type: 'meterRel', meter: 'm2' });
    C({ type: 'plug', tip: 'm2R', at: h.CIRCUIT_F19.m2R });
    C({ type: 'plug', tip: 'm2K', at: h.CIRCUIT_F19.m2K });
  }
  C({ type: 'setVoltage', v });
  C({ type: 'supplyOutput', on: true });
  Rn(settle);
}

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

  it.each([7, 2024, 99991])('semilla %i: las R ajustadas coinciden con la R del motor y la lámpara llega a ~2600 °C', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF19(w, nb);
    // La R del resistor sube un poco al calentarse durante la serie (α = 2·10⁻⁴ 1/K): ≤ 1 %.
    expect(rel(ec.rFit, w.comps.r100.r20)).toBeLessThan(0.012);
    expect(rel(ec.rFit2, w.comps.r50.r20)).toBeLessThan(0.012);
    expect(rel(ec.R0, w.comps.r100.r20)).toBeLessThan(0.01);
    expect(Math.abs(ec.dev)).toBeLessThan(1.5);
    expect(rel(ec.pMax, 0.25)).toBeLessThan(0.08);
    expect(ec.tHot).toBeGreaterThan(2300);
    expect(ec.tHot).toBeLessThan(2900);
    // La lámpara no es óhmica: R a 6 V varias veces la de 1,5 V.
    const rows = nb.lamp.map((r) => expectedLampRowF19(w, nb, r).R);
    expect(rows[5] / rows[0]).toBeGreaterThan(1.5);
    expect(errsOf(w)).toEqual([]);
  });

  it('modo curricular: R ajustada = R rotulada y sin errores', () => {
    const { w, nb } = ideal(119, [], 'CURRICULAR');
    const ec = expectedCalcF19(w, nb);
    expect(rel(ec.rFit, 100)).toBeLessThan(0.004);
    expect(rel(ec.rFit2, 50)).toBeLessThan(0.004);
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF19(w, nb)).toEqual([]);
  });

  it('conserva los componentes y cierra el libro de energía', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(119, [], mode);
      expect(conservedTotalsF19(w).components).toBe(w.initialTotals.components);
      expect(Math.abs(energyResidualF19(w)) / w.energy.supplied).toBeLessThan(0.02);
    }
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F19World; nb?: F19Notebook; check?: (w: F19World, nb?: F19Notebook) => void };

const nbWith = (mut: (nb: F19Notebook, w: F19World, ids: h.RouteIdsF19) => void, seed = 119, scenarios: string[] = []) => {
  const { w, nb, ids } = ideal(seed, scenarios);
  mut(nb, w, ids);
  return { w, nb };
};

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'plug', tip: 'psP', at: h.CIRCUIT_F19.psP });
    C({ type: 'plug', tip: 'psN', at: h.CIRCUIT_F19.psN });
    C({ type: 'setDial', meter: 'm2', pos: 'mA200' });
    C({ type: 'plug', tip: 'm2R', at: '+8' });
    C({ type: 'plug', tip: 'm2K', at: '-8' });
    C({ type: 'setVoltage', v: 3 });
    C({ type: 'supplyOutput', on: true });
    Rn(0.5);
    // La derivación casi sin resistencia funde el fusible de 0,4 A: el circuito queda abierto.
    return { w, check: () => {
      expect(w.meters.m2.fuseOk).toBe(false);
      expect(w.events.some((e) => e.code === 'FUSE_BLOWN')).toBe(true);
    } };
  },
  E02: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    h.buildRoute(W, C, 'r100');
    // El voltímetro reemplaza al puente: queda en serie con el resistor.
    C({ type: 'plug', tip: 'j1a', at: null });
    C({ type: 'plug', tip: 'j1b', at: null });
    C({ type: 'plug', tip: 'm1R', at: 'b12' });
    C({ type: 'plug', tip: 'm1K', at: '-14' });
    C({ type: 'setVoltage', v: 5 });
    C({ type: 'supplyOutput', on: true });
    Rn(1);
    return { w, check: () => expect(Math.abs(w.comps.r100.i)).toBeLessThan(1e-4) };
  },
  E03: () => {
    const w = ready();
    const r = h.cmdF19(w, { type: 'insert', comp: 'r100', a: '+4', b: '+8' });
    return { w, check: () => {
      expect(r.ok).toBe(true);
      h.cmdF19(w, { type: 'plug', tip: 'psP', at: h.CIRCUIT_F19.psP });
      h.cmdF19(w, { type: 'plug', tip: 'psN', at: h.CIRCUIT_F19.psN });
      h.cmdF19(w, { type: 'setVoltage', v: 3 });
      h.cmdF19(w, { type: 'supplyOutput', on: true });
      h.runF19(w, 0.5);
      expect(Math.abs(w.comps.r100.i)).toBeLessThan(1e-6);
    } };
  },
  E04: () => nbWith((nb) => (nb.curve.comp = 'r50')),
  E05: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'setVoltage', v: 4 });
    C({ type: 'supplyOutput', on: true });
    Rn(0.2);
    C({ type: 'plug', tip: 'psN', at: h.CIRCUIT_F19.psN });
    C({ type: 'plug', tip: 'psP', at: h.CIRCUIT_F19.psP });
    return { w, check: () => expect(w.events.some((e) => e.code === 'SPARK')).toBe(true) };
  },
  E06: () => nbWith((nb, w) => (nb.calc.dev.value = expectedCalcF19(w, nb).devNominal.toFixed(3))),
  E07: () => nbWith((nb, w) => {
    const r = h.cmdF19(w, { type: 'readSupply', what: 'V', viewDeg: 0 });
    nb.curve.rows[0].vId = r.id!;
  }),
  E08: () => {
    const w = ready();
    lit(w, 'r100', 0.5);
    const r = h.cmdF19(w, { type: 'readMeter', meter: 'm1' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('COARSE') };
  },
  E09: () => {
    const w = ready();
    lit(w, 'r10', 2.1);
    h.runF19(w, 60);
    h.cmdF19(w, { type: 'supplyOutput', on: false });
    const r = h.cmdF19(w, { type: 'remove', comp: 'r10' });
    return { w, check: () => {
      expect(r.code).toBe('HOT');
      expect(w.comps.r10.at).not.toBeNull();
    } };
  },
  E10: () => {
    const w = ready();
    lit(w, 'lamp', 1.5, ROUTE_F19.lampSettleS);
    h.cmdF19(w, { type: 'setVoltage', v: 4 });
    h.runF19(w, 0.6);
    const r = h.cmdF19(w, { type: 'readMeter', meter: 'm2' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('TRANSIENT') };
  },
  E11: () => nbWith((nb) => (nb.mcq1 = 'ohmic')),
  E12: () => nbWith((nb, w) => (nb.lamp[0].r = (1 / expectedLampRowF19(w, nb, nb.lamp[0]).R).toPrecision(5))),
  E13: () => nbWith((nb, w) => (nb.curve.rows[0].p = (expectedRowF19(w, nb.curve.rows[0]).P * 1000).toPrecision(5))),
  E14: () => {
    const w = ready();
    lit(w, 'r10', 3);
    return { w, check: () => expect(w.comps.r10.p).toBeGreaterThan(0.5) };
  },
  E15: () => {
    const w = ready();
    lit(w, 'r100', 3);
    h.cmdF19(w, { type: 'remove', comp: 'r100' });
    h.cmdF19(w, { type: 'insert', comp: 'r50', a: ROUTE_F19.legs.a, b: ROUTE_F19.legs.b });
    return { w };
  },
  E16: () => {
    const w = ready({ scenarios: [SF19.LOOSE] });
    const { C } = io(w);
    lit(w, 'r100', 3);
    C({ type: 'supplyOutput', on: false });
    C({ type: 'plug', tip: 'psP', at: '+1' });
    C({ type: 'supplyOutput', on: true });
    h.runF19(w, 2);
    const r = C({ type: 'readMeter', meter: 'm2' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('LOOSE') };
  },
  E17: () => {
    const w = ready();
    lit(w, 'r100', 3);
    h.cmdF19(w, { type: 'plug', tip: 'm1R', at: 'd12' });
    h.cmdF19(w, { type: 'plug', tip: 'm1K', at: 'd8' });
    h.runF19(w, 1);
    const r = h.cmdF19(w, { type: 'readMeter', meter: 'm1' });
    return { w, check: () => expect(R(w, r).value).toBeLessThan(0) };
  },
  E18: () => nbWith((nb) => (nb.mcq2 = 'resistor')),
  E19: () => nbWith((nb, w) => (nb.calc.rFit.value = expectedCalcF19(w, nb).origin.toPrecision(5)), 119, [SF19.HEATING]),
  E20: () => nbWith((nb, w) => {
    const a = expectedRowF19(w, nb.curve.rows[0]);
    const b = expectedRowF19(w, nb.curve.rows[1]);
    nb.curve.rows[1].p = (a.V * b.I).toPrecision(5);
  }),
  E21: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'setDial', meter: 'm1', pos: 'Ω200' });
    C({ type: 'plug', tip: 'm1R', at: 'X:r100:a' });
    C({ type: 'plug', tip: 'm1K', at: 'X:r100:b' });
    Rn(1);
    const r = C({ type: 'readMeter', meter: 'm1' });
    return { w, check: () => expect(R(w, r).value).toBeGreaterThan(w.comps.r100.r20 + 0.2) };
  },
  E22: () => {
    const w = ready();
    lit(w, 'r100', 5);
    h.cmdF19(w, { type: 'setDial', meter: 'm1', pos: 'V2' });
    h.runF19(w, 1);
    const r = h.cmdF19(w, { type: 'readMeter', meter: 'm1' });
    return { w, check: () => expect(R(w, r).valid).toBe(false) };
  },
  E23: () => {
    const w = ready();
    const r = h.cmdF19(w, { type: 'readMeter', meter: 'm1' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNPLUGGED') };
  },
  E24: () => {
    const w = ready();
    lit(w, 'r100', 1);
    const { C, Rn } = io(w);
    C({ type: 'setMeterRate', meter: 'm1', rate: 'slow' });
    Rn(1.5);
    for (let k = 1; k <= 20; k++) {
      C({ type: 'setVoltage', v: 1 + k * 0.2 });
      Rn(0.1);
    }
    const r = C({ type: 'readMeter', meter: 'm1' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('LOW_RATE') };
  },
  E25: () => {
    const w = ready();
    lit(w, 'r100', 5);
    h.cmdF19(w, { type: 'clipThermo', comp: 'r100', spot: 'leg' });
    h.runF19(w, 40);
    const r = h.cmdF19(w, { type: 'readTemperature' });
    return { w, check: () => expect(R(w, r).value).toBeLessThan(w.comps.r100.tC - 3) };
  },
  E26: () => {
    const w = ready();
    lit(w, 'r100', 5);
    h.cmdF19(w, { type: 'tiltSupply', on: true });
    h.runF19(w, 1);
    const r = h.cmdF19(w, { type: 'readSupply', what: 'V', viewDeg: 0 });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('TILTED') };
  },
  E27: () => {
    const w = base();
    const { C } = io(w);
    C({ type: 'secureBoard', on: true });
    lit(w, 'r100', 5);
    const r = C({ type: 'readMeter', meter: 'm1' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNCALIBRATED') };
  },
  E28: () => {
    const w = base();
    const { C } = io(w);
    C({ type: 'plug', tip: 'psP', at: h.CIRCUIT_F19.psP });
    C({ type: 'plug', tip: 'psN', at: h.CIRCUIT_F19.psN });
    for (const t of ['j1a', 'j1b', 'j2a'] as const) C({ type: 'plug', tip: t, at: `a${t === 'j1a' ? 15 : t === 'j1b' ? 16 : 17}` });
    return { w, check: () => expect(w.tips.psP === null || w.tips.psN === null).toBe(true) };
  },
  E29: () => {
    const w = ready();
    lit(w, 'r100', 5);
    const r = h.cmdF19(w, { type: 'readSupply', what: 'V', viewDeg: 35 });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('PARALLAX') };
  },
  E30: () => {
    const w = ready();
    lit(w, 'r100', 2);
    h.cmdF19(w, { type: 'setVoltage', v: 4 });
    h.runF19(w, 0.05);
    const r = h.cmdF19(w, { type: 'readMeter', meter: 'm1' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNSTABLE') };
  },
  E31: () => nbWith((nb) => (nb.curve.rows[0].vId = null)),
  E32: () => {
    const w = ready();
    lit(w, 'r100', 2);
    const { C, Rn } = io(w);
    C({ type: 'readMeter', meter: 'm2' });
    C({ type: 'setMeterRate', meter: 'm2', rate: 'slow' });
    C({ type: 'setVoltage', v: 3 });
    Rn(3);
    const r = C({ type: 'readMeter', meter: 'm2' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('CONFIG_CHANGED') };
  },
  E33: () => nbWith((nb) => (nb.curve.rows[0].iId = nb.curve.rows[1].iId)),
  E34: () => nbWith((nb, w) => (nb.calc.pMax.value = (expectedCalcF19(w, nb).pMax * 100).toPrecision(4))),
  E35: () => nbWith((nb, w) => {
    const k = nb.curve.rows.findIndex((r) => {
      const e = expectedRowF19(w, r);
      return Math.abs(e.V * Math.round(e.I * 100) / 100 - e.P) > 0.02 * e.P;
    });
    const e = expectedRowF19(w, nb.curve.rows[k]);
    nb.curve.rows[k].p = (e.V * Math.round(e.I * 100) / 100).toPrecision(5);
  }),
  E36: () => nbWith((nb) => (nb.curve.rows[2].p = String(-Number(nb.curve.rows[2].p)))),
  E37: () => nbWith((nb) => (nb.second.rows[4] = curveRow())),
  E38: () => nbWith((nb) => (nb.calc.rFit.uncertainty = '0.0001')),
  E39: () => {
    const w = ready();
    lit(w, 'r10', 3.6, ROUTE_F19.settleS, 'A2');
    h.runF19(w, 60);
    const r = h.cmdF19(w, { type: 'readMeter', meter: 'm2' });
    return { w, check: () => {
      expect(w.comps.r10.drift).toBeGreaterThan(1);
      expect(w.comps.r10.burnt).toBe(false);
      expect(R(w, r).qualityFlags).toContain('DAMAGED');
    } };
  },
  E40: () => {
    const w = ready();
    lit(w, 'r100', 2);
    const r = h.cmdF19(w, { type: 'closeStation' });
    return { w, check: () => {
      expect(r.code).toBe('OUTPUT_ON');
      expect(w.evidence.stationClosed).toBeFalsy();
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
    const { w, nb } = ideal(119, [s]);
    const flags = f19StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF19(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF19({ scenarios: [s as never] });
    expect(W(SF19.R10).comps.r10.at).not.toBeNull();
    expect(W(SF19.R50).comps.r50.at).not.toBeNull();
    expect(W(SF19.R100).comps.r100.at).not.toBeNull();
    expect(W(SF19.LAMP).comps.lamp.at).not.toBeNull();
    expect(W(SF19.LIMIT).supply.iLim).toBe(W(SF19.R10).params.supply.iLimMin);
    expect(W(SF19.VOLTMETER).params.meter.rinV).toBe(1e4);
    expect(W(SF19.AMMETER).params.meter.shuntmA).toBeGreaterThan(h.worldF19().params.meter.shuntmA * 4);
    expect(W(SF19.HEATING).comps.r100.alpha).toBeGreaterThan(0.003);
    expect(W(SF19.TOLERANCE).comps.r100.tolPct).toBe(10);
    expect(W(SF19.LOOSE).loose).toContain('+1');
    expect(W(SF19.RANGE).meters.m1.dial).toBe('V2');
    const ns = W(SF19.NO_SUPPLY);
    expect(ns.comps.r100.at).not.toBeNull();
    expect(ns.tips.m1R).not.toBeNull();
    expect(ns.tips.psP).toBeNull();
  });

  it('S06: el voltímetro de 10 kΩ carga el circuito: el amperímetro lee la corriente del resistor más la suya', () => {
    const amps = (s: string[]) => {
      const w = ready({ scenarios: s as never, scientificMode: 'CURRICULAR' });
      lit(w, 'r100', 5, 2);
      return R(w, h.cmdF19(w, { type: 'readMeter', meter: 'm2' })).value;
    };
    expect(amps([SF19.VOLTMETER]) - amps([])).toBeGreaterThan(0.3);
  });

  it('S08: el resistor que se calienta mucho sube su R a 5 V', () => {
    const w = ready({ scenarios: [SF19.HEATING] });
    const r0 = compRF19(w, 'r100');
    lit(w, 'r100', 5);
    h.runF19(w, 60);
    expect(compRF19(w, 'r100') / r0).toBeGreaterThan(1.15);
  });

  it('S12: el circuito sin fuente no conduce aunque la salida esté encendida', () => {
    const w = ready({ scenarios: [SF19.NO_SUPPLY] });
    expect(w.comps.r100.at).toBeNull();
    const v = base({ scenarios: [SF19.NO_SUPPLY] });
    h.cmdF19(v, { type: 'setVoltage', v: 5 });
    h.cmdF19(v, { type: 'supplyOutput', on: true });
    h.runF19(v, 1);
    expect(Math.abs(v.comps.r100.i)).toBeLessThan(1e-6);
  });
});

describe('F19 — seguridad y reanudación', () => {
  it('un resistor que se quema bloquea el puesto hasta retirarlo frío y reconocer', () => {
    const w = ready();
    const { C, Rn } = io(w);
    lit(w, 'r10', 6, ROUTE_F19.settleS, 'A2');
    Rn(60);
    expect(w.comps.r10.burnt).toBe(true);
    expect(w.safety.block?.code).toBe('COMPONENT_BURNT');
    expect(evaluateF19(w, emptyF19Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    expect(C({ type: 'readMeter', meter: 'm1' }).code).toBe('BLOCKED');
    expect(C({ type: 'acknowledge' }).code).toBe('OUTPUT_ON');
    C({ type: 'supplyOutput', on: false });
    expect(C({ type: 'acknowledge' }).code).toBe('REMOVE_FIRST');
    // Quemado queda abierto: sin corriente se enfría y se puede retirar.
    Rn(60);
    expect(w.comps.r10.tC).toBeLessThan(70);
    expect(C({ type: 'remove', comp: 'r10' }).ok).toBe(true);
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
  });

  it('el cierre se rechaza con la salida encendida, un componente caliente, un multímetro o el termopar encendido', () => {
    const w = ready();
    const { C, Rn } = io(w);
    lit(w, 'r10', 2.1);
    Rn(60);
    expect(C({ type: 'closeStation' }).code).toBe('OUTPUT_ON');
    C({ type: 'supplyOutput', on: false });
    expect(C({ type: 'closeStation' }).code).toBe('HOT');
    Rn(120);
    expect(C({ type: 'closeStation' }).code).toBe('METER_ON');
    C({ type: 'setDial', meter: 'm1', pos: 'OFF' });
    C({ type: 'setDial', meter: 'm2', pos: 'OFF' });
    expect(C({ type: 'closeStation' }).code).toBe('THERMO_ON');
    C({ type: 'thermoPower', on: false });
    expect(C({ type: 'closeStation' }).ok).toBe(true);
  });

  it('sin EPP no se opera; la reanudación apaga la salida y enfría los componentes', () => {
    const w = h.worldF19();
    expect(h.cmdF19(w, { type: 'setVoltage', v: 1 }).code).toBe('PPE');
    const v = ready();
    lit(v, 'r100', 5);
    h.runF19(v, 30);
    sanitizeOnResumeF19(v);
    expect(v.supply.out).toBe(false);
    expect(v.comps.r100.tC).toBe(v.params.ambientC);
    h.runF19(v, 1);
    expect(Math.abs(v.comps.r100.i)).toBe(0);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F19World) => JSON.parse(JSON.stringify(x)) as F19World;
    const { w } = h.idealRouteF19(119, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF19(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
