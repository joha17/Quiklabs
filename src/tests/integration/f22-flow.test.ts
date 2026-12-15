/**
 * F22 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F22-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F22World, ReadingF22 } from '../../simulation/f22-world/types';
import type { F22Command } from '../../simulation/f22-world/commands';
import { SF22 } from '../../simulation/f22-world/world';
import { energyResidualF22, conservedTotalsF22 } from '../../simulation/f22-world/conservation';
import { currentRow, emptyF22Notebook, type F22Notebook } from '../../practices/practice-f22/notebook';
import { f22StageEvidence } from '../../practices/practice-f22/evidence';
import { practiceF22Machine, f22StageName } from '../../practices/practice-f22/workflow.machine';
import { F22_WEIGHTS, evaluateF22, notebookIssuesF22 } from '../../practices/practice-f22/rubric';
import { SIMULATED_ERRORS_F22, F22_SCENARIOS, errKeyF22 } from '../../practices/practice-f22/error-scenarios';
import { sanitizeOnResumeF22 } from '../../practices/practice-f22/resume';
import { expectedAngleRowF22, expectedCalcF22, expectedCurrentRowF22, expectedLengthRowF22 } from '../../practices/practice-f22/expected-results';
import esF22 from '../../locales/es/practiceF22.json';
import * as h from '../helpersF22';

const ev = (w: F22World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F22World, r: { id?: string }): ReadingF22 => w.readings[r.id!];
const errsOf = (w: F22World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 122, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF22(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF22(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F22World) => ({ W: () => w, C: (c: F22Command) => h.cmdF22(w, c), Rn: (s: number) => h.runF22(w, s) });

function base(opts: Parameters<typeof h.worldF22>[0] = {}) {
  const w = h.worldF22(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF22(w, { type: 'equipPpe', item, on: true });
  h.cmdF22(w, { type: 'startWork' });
  return w;
}

/** Montaje como la ruta: circuito a la placa de 3 cm trabada en el entrehierro, sonda y sensor en cero, balanza tarada. */
function ready(opts: Parameters<typeof h.worldF22>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  return w;
}

/** Enciende a `a` amperes y espera el estacionario. */
function on(w: F22World, a: number) {
  const { W, C, Rn } = io(w);
  C({ type: 'setCurrent', a });
  C({ type: 'sourceOutput', on: true });
  h.settle(W, Rn);
}

/** Pasa el circuito al goniómetro con la pieza indicada y el electroimán a `b` teslas. */
function stage(w: F22World, mount: 'rod' | 'loop', b: number) {
  const { W, C, Rn } = io(w);
  h.deenergize(W, C, Rn);
  C({ type: 'setArm', z: h.ARM_UP_F22 });
  C({ type: 'connectLead', lead: 'black', to: 'stage' });
  C({ type: 'connectLead', lead: 'blue', to: 'stage' });
  C({ type: 'mountStage', mount });
  C({ type: 'emPower', on: true });
  C({ type: 'setField', t: b });
  h.settle(W, Rn);
}

type Fixture = () => { w: F22World; nb?: F22Notebook; check?: (w: F22World, nb?: F22Notebook) => void };

const nbWith = (mut: (nb: F22Notebook, w: F22World, ids: h.RouteIdsF22) => void, seed = 122) => {
  const { w, nb, ids } = ideal(seed);
  mut(nb, w, ids);
  return { w, nb };
};

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = ready();
    h.cmdF22(w, { type: 'clampPlate', on: false });
    on(w, 2);
    const r = h.cmdF22(w, { type: 'readMass' });
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('LOOSE');
      expect(Math.abs(h.wireDzF22(w))).toBeGreaterThan(0);
    } };
  },
  E02: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    C({ type: 'setArm', z: h.ARM_UP_F22 });
    C({ type: 'alignStand', dy: 0.6 });
    C({ type: 'setArm', z: h.ARM_DOWN_F22 });
    h.settle(W, Rn);
    const r = C({ type: 'readMass' });
    return { w, check: () => {
      expect(h.contactF22(w)).toBeGreaterThan(0);
      expect(R(w, r).qualityFlags).toContain('CONTACT');
    } };
  },
  E03: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    C({ type: 'setArm', z: h.ARM_DOWN_F22 + 1.5 });
    h.settle(W, Rn);
    C({ type: 'tareBalance' });
    on(w, 2);
    const low = R(w, C({ type: 'readMass' }));
    return { w, check: () => {
      expect(low.qualityFlags).toContain('OUT_OF_GAP');
      expect(Math.abs(low.trueValue)).toBeLessThan(Math.abs(h.plateForceF22(ready()) || 1) + 10);
    } };
  },
  E04: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'setArm', z: h.ARM_UP_F22 });
    C({ type: 'setMagnets', n: 4 });
    C({ type: 'setArm', z: h.ARM_DOWN_F22 });
    on(w, 2);
    const r = C({ type: 'readMass' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('NO_TARE') };
  },
  E05: () => {
    const w = ready();
    on(w, 1);
    h.cmdF22(w, { type: 'tareBalance' });
    return { w, check: () => expect(w.balance.taredLive).toBe(true) };
  },
  E06: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    on(w, 1);
    C({ type: 'setCurrent', a: 2 });
    Rn(0.5);
    const r = C({ type: 'readMass' });
    h.settle(W, Rn);
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNSTABLE') };
  },
  E07: () => {
    const w = base({ scenarios: [SF22.LOSSES] });
    const { W, C, Rn } = io(w);
    C({ type: 'connectLead', lead: 'red', to: 'ammeter' });
    C({ type: 'connectLead', lead: 'black', to: 'holder' });
    C({ type: 'connectLead', lead: 'blue', to: 'holder' });
    C({ type: 'setAmmeterRange', idx: 1 });
    C({ type: 'mountPlate', plate: 'p3' });
    C({ type: 'clampPlate', on: true });
    C({ type: 'setArm', z: h.ARM_DOWN_F22 });
    h.settle(W, Rn);
    C({ type: 'tareBalance' });
    on(w, 2);
    const r = C({ type: 'readMass' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('LOOSE_CONTACT') };
  },
  E08: () => {
    const w = ready();
    stage(w, 'loop', 0.2);
    on(w, 4);
    const r = h.cmdF22(w, { type: 'readCurrent' });
    return { w, check: () => {
      expect(w.source.cv).toBe(true);
      expect(R(w, r).value).toBeLessThan(4);
    } };
  },
  E09: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'connectLead', lead: 'black', to: 'srcMinus' });
    C({ type: 'setCurrent', a: 1 });
    C({ type: 'sourceOutput', on: true });
    Rn(1);
    return { w, check: () => {
      expect(w.safety.block?.code).toBe('SHORT_TRIP');
      expect(w.source.output).toBe(false);
      expect(evaluateF22(w, emptyF22Notebook()).components.find((c) => c.id === 'safety')!.score).toBeLessThan(1);
    } };
  },
  E10: () => {
    const w = ready();
    stage(w, 'loop', 0.2);
    on(w, 2);
    h.runF22(w, 5);
    return { w, check: () => expect(w.thermal.loop).toBeGreaterThan(w.thermal.room + 1) };
  },
  E11: () => {
    const w = ready();
    stage(w, 'loop', 0.2);
    h.cmdF22(w, { type: 'setAngle', deg: 0 });
    on(w, 0.5);
    h.cmdF22(w, { type: 'lockStage', on: false });
    h.runF22(w, 1);
    return { w, check: () => expect(Math.abs(w.stage.theta)).toBeGreaterThan(5) };
  },
  E12: () => {
    const w = ready();
    stage(w, 'rod', 0.3);
    h.cmdF22(w, { type: 'zeroSensor' });
    on(w, 2);
    h.cmdF22(w, { type: 'lockStage', on: false });
    const r = h.cmdF22(w, { type: 'readForce' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNLOCKED') };
  },
  E13: () => {
    const w = ready();
    stage(w, 'rod', 0.3);
    const before = w.stage.theta;
    const r = h.cmdF22(w, { type: 'setAngle', deg: before + 30 });
    return { w, check: () => {
      expect(r.ok).toBe(false);
      expect(w.stage.theta).toBe(before);
    } };
  },
  E14: () => {
    const w = ready();
    h.cmdF22(w, { type: 'setArm', z: 0 });
    return { w, check: () => expect(w.stand.armZ).toBeGreaterThan(5) };
  },
  E15: () => {
    const w = ready();
    const r = h.cmdF22(w, { type: 'placeProbe', at: 'gap' });
    return { w, check: () => {
      expect(r.ok).toBe(false);
      expect(w.probe.at).toBe('rest');
    } };
  },
  E16: () => {
    const w = ready();
    const r = h.cmdF22(w, { type: 'setMagnets', n: 3 });
    return { w, check: () => {
      expect(r.ok).toBe(false);
      expect(w.magnets.n).toBe(5);
    } };
  },
  E17: () => nbWith((nb, w) => (nb.lengthRows[0].L = String(expectedLengthRowF22(w, nb.lengthRows[0]).L + 0.01))),
  E18: () => nbWith((nb, w) => (nb.angleRows[1].sin = String(expectedAngleRowF22(w, nb, nb.angleRows[1]).cos))),
  E19: () => nbWith((nb) => (nb.mcq1 = 'same')),
  E20: () => nbWith((nb, w) => (nb.currentRows[0].F = String(-expectedCurrentRowF22(w, nb.currentRows[0]).F))),
  E21: () => {
    const w = ready();
    h.cmdF22(w, { type: 'connectProbe', on: false });
    const r = h.cmdF22(w, { type: 'readField' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNPLUGGED') };
  },
  E22: () => {
    const w = ready();
    h.cmdF22(w, { type: 'connectLead', lead: 'blue', to: null });
    on(w, 1);
    const r = h.cmdF22(w, { type: 'readCurrent' });
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('OPEN_CIRCUIT');
      expect(Math.abs(w.source.i)).toBeLessThan(0.01);
    } };
  },
  E23: () => {
    const w = base();
    const { C, Rn } = io(w);
    C({ type: 'connectProbe', on: true });
    Rn(3);
    const r = C({ type: 'readField' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('NO_ZERO') };
  },
  E24: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    C({ type: 'setArm', z: h.ARM_UP_F22 });
    C({ type: 'flipProbe' });
    C({ type: 'placeProbe', at: 'gap' });
    C({ type: 'setProbeRange', idx: 1 });
    h.settle(W, Rn);
    const r = C({ type: 'readField' });
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('PROBE_FLIPPED');
      expect(Math.sign(R(w, r).value)).toBe(-Math.sign(R(w, r).trueValue));
    } };
  },
  E25: () => {
    const w = ready();
    stage(w, 'rod', 0.3);
    const { W, C, Rn } = io(w);
    C({ type: 'placeProbe', at: 'em' });
    C({ type: 'setProbeRange', idx: 0 });
    h.settle(W, Rn);
    const r = C({ type: 'readField' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('OVERRANGE') };
  },
  E26: () => {
    const w = ready();
    on(w, 1);
    h.cmdF22(w, { type: 'setAmmeterRange', idx: 0 });
    return { w };
  },
  E27: () => {
    const w = ready();
    stage(w, 'rod', 0.2);
    const { W, C, Rn } = io(w);
    C({ type: 'placeProbe', at: 'em' });
    C({ type: 'setProbeRange', idx: 1 });
    h.settle(W, Rn);
    C({ type: 'zeroProbe' });
    const r = C({ type: 'readField' });
    return { w, check: () => {
      expect(w.probe.zeroInField).toBe(true);
      expect(Math.abs(R(w, r).value)).toBeLessThan(0.05);
    } };
  },
  E28: () => nbWith((nb, w) => (nb.currentRows[2].F = String(expectedCurrentRowF22(w, nb.currentRows[2]).dm / 1000))),
  E29: () => {
    const w = ready();
    const r = h.cmdF22(w, { type: 'readRuler', viewDeg: 25 });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('PARALLAX') };
  },
  E30: () => nbWith((nb) => (nb.setup.rodL.value = '10')),
  E31: () => nbWith((nb) => (nb.currentRows[0].mId = null)),
  E32: () => nbWith((nb, _w, ids) => (nb.currentRows[0].iId = ids.rodI[0])),
  E33: () => nbWith((nb) => (nb.currentRows[1].mId = nb.currentRows[0].mId)),
  E34: () => nbWith((nb) => {
    for (let i = 1; i < nb.currentRows.length; i++) nb.currentRows[i] = currentRow();
  }),
  E35: () => nbWith((nb) => (nb.calc.kFI.uncertainty = '0.000000001')),
  E36: () => nbWith((nb, w) => (nb.currentRows[4].F = String(Math.abs(expectedCurrentRowF22(w, nb.currentRows[4]).F)))),
  E37: () => {
    const w = ready();
    on(w, 1);
    const r = h.cmdF22(w, { type: 'mountPlate', plate: 'p2' });
    return { w, check: () => {
      expect(r.ok).toBe(false);
      expect(w.stand.plate).toBe('p3');
    } };
  },
  E38: () => {
    const w = ready();
    on(w, 1);
    const r = h.cmdF22(w, { type: 'closeStation' });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E39: () => {
    const w = ready();
    on(w, 1);
    h.cmdF22(w, { type: 'setCurrent', a: 2 });
    const r = h.cmdF22(w, { type: 'readCurrent' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('TRANSIENT') };
  },
  E40: () => nbWith((nb) => (nb.fieldRows[0].bId = null)),
};

describe('F22 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f22StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF22Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f22StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f22StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF22(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF22(w, nb);
    expect(Object.values(F22_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'analysis')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF22Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f22StageEvidence(w, h.fillNotebookF22(w, h.emptyRouteIdsF22())) });
    expect(f22StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: F/I, B, F/sen θ y τ/sen θ medidos coinciden con el modelo', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF22(w, nb);
    const reads = w.readingOrder.map((id) => w.readings[id]);
    const gap = reads.find((r) => r.kind === 'field' && r.target === 'gap')!;
    // La balanza da un B medio sobre el largo efectivo: dentro de unos pocos por ciento del de la sonda.
    expect(rel(ec.Bbal, gap.setup.bBal)).toBeLessThan(0.05);
    expect(rel(ec.Bprobe, gap.setup.bBal)).toBeLessThan(0.03);
    // Varilla: I·L·B; espira: N·I·A·B.
    expect(rel(ec.kRod, 2 * w.params.rod.L * 0.3)).toBeLessThan(0.04);
    expect(rel(ec.kLoop, w.params.loop.N * 0.5 * w.params.loop.A * 0.2)).toBeLessThan(0.04);
    expect(ec.kFI).toBeGreaterThan(0);
    expect(ec.kFB).toBeGreaterThan(0);
  });

  it('modo curricular: campo uniforme, B de la balanza igual al de la sonda', () => {
    const { w, nb } = ideal(122, [], 'CURRICULAR');
    const ec = expectedCalcF22(w, nb);
    expect(rel(ec.Bbal, ec.Bprobe)).toBeLessThan(0.02);
    expect(w.params.noiseFactor).toBe(0);
  });

  it('conserva la masa y cierra el libro de energía (Joule = calor guardado + pérdidas al aire)', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(122, [], mode);
      expect(conservedTotalsF22(w).massG).toBeCloseTo(w.initialTotals.massG, 9);
      expect(Math.abs(energyResidualF22(w))).toBeLessThan(1e-9);
      expect(w.energy.joule).toBeGreaterThan(0);
    }
  });
});

describe('F22 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos, 20 + 20, con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F22).toHaveLength(40);
    expect(SIMULATED_ERRORS_F22.filter((e) => e.group === 'EXPERIMENTAL')).toHaveLength(20);
    const fb = (esF22 as { f22fb: Record<string, string> }).f22fb;
    for (const e of SIMULATED_ERRORS_F22) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF22(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F22.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF22(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF22(fx.w, fx.nb ?? emptyF22Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F22 — escenarios docentes', () => {
  it.each(F22_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(122, [s]);
    const flags = f22StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF22({ scenarios: [s as never] });
    const n = h.worldF22();
    expect(W(SF22.OFFSETS).balance.offsetG).not.toBe(n.balance.offsetG);
    expect(W(SF22.PROBE_FLIPPED).probe.flipped).toBe(true);
    expect(W(SF22.MISALIGNED).stand.dy).toBe(0.5);
    expect(W(SF22.MATERIALS).bPer).toBeLessThan(n.bPer);
    expect(W(SF22.LOSSES).leads.blue.tight).toBe(false);
    expect(W(SF22.INTERRUPTED).source.output).toBe(true);
    expect(W(SF22.UNCALIBRATED).probe.scale).toBe(1.05);
    expect(W(SF22.GAP_TOL).params.uniformCm).toBeLessThan(n.params.uniformCm);
    expect(W(SF22.DELAY).params.balance.settleS).toBeGreaterThan(n.params.balance.settleS);
    expect(W(SF22.RANGES).params.probe.ranges[0]).toBeLessThan(n.params.probe.ranges[0]);
  });

  it('S06: con la sonda dada vuelta sin corregir, B sale negativo', () => {
    const w = ready({ scenarios: [SF22.PROBE_FLIPPED] });
    const { W, C, Rn } = io(w);
    expect(w.probe.flipped).toBe(false);
    C({ type: 'flipProbe' });
    C({ type: 'setArm', z: h.ARM_UP_F22 });
    C({ type: 'placeProbe', at: 'gap' });
    C({ type: 'setProbeRange', idx: 1 });
    h.settle(W, Rn);
    expect(R(w, C({ type: 'readField' })).value).toBeLessThan(0);
  });
});

describe('F22 — seguridad y reanudación', () => {
  it('cortocircuito: la protección corta, bloquea y se repone sin el cable al borne −', () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'connectLead', lead: 'black', to: 'srcMinus' });
    C({ type: 'setCurrent', a: 1 });
    C({ type: 'sourceOutput', on: true });
    Rn(1);
    expect(w.safety.block?.code).toBe('SHORT_TRIP');
    expect(C({ type: 'sourceOutput', on: true }).ok).toBe(false);
    Rn(2);
    expect(C({ type: 'acknowledge' }).code).toBe('SHORT');
    expect(C({ type: 'connectLead', lead: 'black', to: 'holder' }).ok).toBe(true);
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    expect(w.safety.block).toBeNull();
  });

  it('sobrecalentamiento de la espira: bloquea, es accidente y anula la seguridad', () => {
    const w = ready();
    stage(w, 'loop', 0.2);
    on(w, 3);
    h.runF22(w, 600);
    expect(w.safety.block?.code).toBe('OVERHEAT');
    expect(evaluateF22(w, emptyF22Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
  });

  it('el cierre se rechaza con la salida o el electroimán encendidos y con cables puestos', () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    C({ type: 'emPower', on: true });
    expect(C({ type: 'closeStation' }).ok).toBe(false);
    C({ type: 'emPower', on: false });
    h.closeRoute(W, C, Rn);
    expect(w.evidence.stationClosed).toBeTruthy();
  });

  it('sin EPP no se opera; la reanudación deja la salida y el electroimán apagados', () => {
    const w = h.worldF22();
    expect(h.cmdF22(w, { type: 'setCurrent', a: 1 }).code).toBe('PPE');
    const v = ready();
    on(v, 1);
    v.em.on = true;
    sanitizeOnResumeF22(v);
    expect(v.source.output).toBe(false);
    expect(v.em.on).toBe(false);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F22World) => JSON.parse(JSON.stringify(x)) as F22World;
    const { w } = h.idealRouteF22(122, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF22(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
