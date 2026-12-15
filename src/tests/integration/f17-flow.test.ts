/**
 * F17 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F17-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F17World, ReadingF17 } from '../../simulation/f17-world/types';
import type { F17Command } from '../../simulation/f17-world/commands';
import { SF17 } from '../../simulation/f17-world/world';
import { chargeResidualF17 } from '../../simulation/f17-world/conservation';
import { KE } from '../../simulation/models/f17/equations';
import { emptyF17Notebook, type F17Notebook } from '../../practices/practice-f17/notebook';
import { f17StageEvidence } from '../../practices/practice-f17/evidence';
import { practiceF17Machine, f17StageName } from '../../practices/practice-f17/workflow.machine';
import { F17_WEIGHTS, evaluateF17, notebookIssuesF17 } from '../../practices/practice-f17/rubric';
import { SIMULATED_ERRORS_F17, F17_SCENARIOS, errKeyF17 } from '../../practices/practice-f17/error-scenarios';
import { sanitizeOnResumeF17 } from '../../practices/practice-f17/resume';
import { expectedCalcF17, expectedFitF17, expectedSuperF17 } from '../../practices/practice-f17/expected-results';
import esF17 from '../../locales/es/practiceF17.json';
import * as h from '../helpersF17';

const ev = (w: F17World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F17World, r: { id?: string }): ReadingF17 => w.readings[r.id!];
const errsOf = (w: F17World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 117, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF17(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF17(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F17World) => ({ W: () => w, C: (c: F17Command) => h.cmdF17(w, c), Rn: (s: number) => h.runF17(w, s) });

function base(opts: Parameters<typeof h.worldF17>[0] = {}) {
  const w = h.worldF17(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF17(w, { type: 'equipPpe', item, on: true });
  h.cmdF17(w, { type: 'startWork' });
  return w;
}

/** Montaje como la ruta (sensor en cero, calibrado y trabado; sonda en cero; electrómetro a tierra; papel cableado). */
function ready(opts: Parameters<typeof h.worldF17>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  return w;
}

/** Esferas A y B cargadas con las cargas del protocolo con el carro a 30 cm. */
function charged(w: F17World) {
  const { C } = io(w);
  C({ type: 'moveCarriage', rCm: 30 });
  C({ type: 'setCharge', nc: w.protocol.qA });
  C({ type: 'chargeSphere', target: 'A' });
  C({ type: 'setCharge', nc: w.protocol.qB });
  C({ type: 'chargeSphere', target: 'B' });
}

/** Papel a 5 V con la punta apoyada en (px, py). */
function paperOn(w: F17World, px = 25, py = 17.5, press = true) {
  const { C, Rn } = io(w);
  C({ type: 'supplyPower', on: true });
  Rn(1);
  C({ type: 'moveTip', px, py });
  if (press) C({ type: 'pressTip', on: true });
  Rn(0.3);
}

/** Ruta ideal sin el cierre: el puesto sigue abierto para tomar lecturas extra. */
function openRoute(seed = 117) {
  const w = base({ seed });
  const { W, C, Rn } = io(w);
  for (const t of h.INSPECT_F17) C({ type: 'inspect', target: t });
  const ids = h.emptyRouteIdsF17();
  h.prepareRoute(W, C, Rn);
  h.calibrateRoute(W, C, Rn, ids);
  h.coulombRoute(W, C, Rn, ids);
  h.superpositionRoute(W, C, Rn, ids);
  h.mapRoute(W, C, Rn, ids);
  return { w, ids, C, Rn };
}

describe('F17 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f17StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF17Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f17StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f17StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF17(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
      const { w, nb } = ideal(117, [], mode);
      const e = evaluateF17(w, nb);
      expect(Object.values(F17_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
      for (const c of e.components.filter((x) => x.id !== 'analysis')) expect(c.score, `${mode} ${c.id}`).toBe(1);
      expect(e.total).toBeGreaterThan(0.95);
      expect(e.needsTeacherReview.length).toBeGreaterThan(0);
    }
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF17Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f17StageEvidence(w, h.fillNotebookF17(w, h.emptyRouteIdsF17())) });
    expect(f17StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: ke, n, |F| a 10 cm y el campo del papel salen de los datos', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF17(w, nb);
    expect(rel(ec.kExp, KE)).toBeLessThan(0.04);
    expect(Math.abs(ec.nExp - 2)).toBeLessThan(0.1);
    expect(rel(ec.F10, 1.7975e-4)).toBeLessThan(0.04);
    expect(ec.Enet).toBeGreaterThan(0);
    // Dos electrodos puntuales separados 26 cm a 5 V: campo del orden de 10–20 V/m en el centro.
    expect(ec.Epaper).toBeGreaterThan(8);
    expect(ec.Epaper).toBeLessThan(25);
    expect(chargeResidualF17(w)).toBeCloseTo(0, 18);
  });

  it('modo curricular: |F| a 10 y 20 cm coincide con los oráculos (< 0,5 %)', () => {
    const { w, nb } = ideal(117, [], 'CURRICULAR');
    const ec = expectedCalcF17(w, nb);
    expect(rel(ec.F10, 1.7975e-4)).toBeLessThan(0.005);
    const at20 = nb.coulombRows.map((r) => (r.rId ? R(w, { id: r.rId }) : null)).findIndex((r) => r && Math.abs(r.value - 20) < 0.06);
    expect(at20).toBeGreaterThanOrEqual(0);
    const f20 = Math.abs(R(w, { id: nb.coulombRows[at20].fId! }).value) / 1000;
    expect(rel(f20, 4.494e-5)).toBeLessThan(0.005);
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F17World; nb?: F17Notebook; check?: (w: F17World, nb?: F17Notebook) => void };

const nbWith = (mut: (nb: F17Notebook, w: F17World, ids: h.RouteIdsF17) => void, seed = 117, scenarios: string[] = []) => {
  const { w, nb, ids } = ideal(seed, scenarios);
  mut(nb, w, ids);
  return { w, nb };
};

/** Lee la fuerza a `rail` cm después de esperar `wait` s. */
const forceAt = (w: F17World, rail: number, wait = 5) => {
  const { C, Rn } = io(w);
  C({ type: 'moveCarriage', rCm: rail });
  Rn(wait);
  return C({ type: 'readForce' });
};

const FIXTURES: Record<string, Fixture> = {
  E01: () => nbWith((nb) => (nb.sense = 'repulsive')),
  E02: () => nbWith((nb, w) => (nb.setup.radius.value = String(2 * w.params.sphereR))),
  E03: () => {
    const w = ready();
    charged(w);
    const r = h.cmdF17(w, { type: 'moveCarriage', rCm: 0 });
    return { w, check: () => {
      expect(r.code).toBe('CONTACT');
      expect(w.q.A).toBeCloseTo(w.q.B, 20);
    } };
  },
  E04: () => {
    const w = ready();
    paperOn(w, 25, 17.5, false);
    h.cmdF17(w, { type: 'setMeterMode', mode: 'A' });
    h.cmdF17(w, { type: 'pressTip', on: true });
    return { w, check: () => {
      expect(w.safety.block?.code).toBe('METER_SHORT');
      expect(w.supply.on).toBe(false);
    } };
  },
  E05: () => {
    const w = ready();
    h.cmdF17(w, { type: 'connectCom', to: 'elecR' });
    paperOn(w);
    const r = h.cmdF17(w, { type: 'readVoltage' });
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('REVERSED');
      expect(R(w, r).value).toBeLessThan(0);
    } };
  },
  E06: () => {
    const w = ready();
    paperOn(w);
    h.cmdF17(w, { type: 'pressTip', on: false });
    h.cmdF17(w, { type: 'moveTip', px: 55, py: 10 });
    h.cmdF17(w, { type: 'pressTip', on: true });
    const r = h.cmdF17(w, { type: 'readVoltage' });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E07: () => {
    const w = ready();
    paperOn(w);
    const v0 = w.paper.version;
    h.cmdF17(w, { type: 'moveElectrode', id: 'elecR', px: 36, py: 17.5 });
    return { w, check: () => expect(w.paper.version).toBeGreaterThan(v0) };
  },
  E08: () => nbWith((nb) => (nb.mcq.mcqArrows = 'equipotential')),
  E09: () => nbWith((nb) => (nb.mcq.mcqUnit = 'N/C')),
  E10: () => nbWith((nb, w) => (nb.sup.F3 = String(expectedSuperF17(w, nb).scalarSums[0]))),
  E11: () => {
    const w = base();
    const { C } = io(w);
    C({ type: 'connectForce', on: true });
    C({ type: 'secureSensor', on: true });
    charged(w);
    const r = forceAt(w, 10);
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('NO_ZERO') };
  },
  E12: () => {
    const w = ready();
    const { C, Rn } = io(w);
    for (const [t, nc] of [['c1', 10], ['c2', -10], ['probe', 15]] as const) {
      C({ type: 'setCharge', nc });
      C({ type: 'chargeSphere', target: t });
    }
    Rn(3);
    const r = C({ type: 'readProbe', axis: 'x' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('PERTURBING') };
  },
  E13: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'groundElectrometer', on: false });
    C({ type: 'setCharge', nc: 10 });
    C({ type: 'chargeSphere', target: 'c1' });
    Rn(3);
    const r = C({ type: 'readPotential' });
    return { w, check: () => expect(Math.abs(R(w, r).value - h.potentialTrueF17(w))).toBeGreaterThan(10) };
  },
  E14: () => nbWith((nb) => (nb.mcq.mcqPaper = 'identical')),
  E15: () => {
    const w = ready();
    h.cmdF17(w, { type: 'connectLead', id: 'elecL', to: '+' });
    paperOn(w, 20, 17.5);
    const r = h.cmdF17(w, { type: 'readVoltage' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('SAME_NET') };
  },
  E16: () => {
    const w = ready();
    paperOn(w, 25, 17.5, false);
    const r = h.cmdF17(w, { type: 'readVoltage' });
    return { w, check: () => expect(Number.isNaN(R(w, r).value)).toBe(true) };
  },
  E17: () => {
    const w = ready();
    charged(w);
    const r = forceAt(w, 10, 0);
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('MOVING') };
  },
  E18: () => {
    const w = ready();
    paperOn(w);
    h.cmdF17(w, { type: 'setVoltage', v: 13 });
    return { w, check: () => {
      expect(w.safety.block?.code).toBe('OVERVOLTAGE');
      expect(w.supply.on).toBe(false);
    } };
  },
  E19: () => nbWith((nb) => (nb.mcq.mcqNegative = 'outward')),
  E20: () => {
    const { w, ids, C, Rn } = openRoute();
    C({ type: 'moveElectrode', id: 'elecR', px: 34, py: 17.5 });
    C({ type: 'supplyPower', on: true });
    Rn(2);
    C({ type: 'moveTip', px: 17.5, py: 17.5 });
    C({ type: 'pressTip', on: true });
    Rn(0.3);
    const r = C({ type: 'readVoltage' });
    const nb = h.fillNotebookF17(w, ids);
    nb.map.vIds[0] = r.id!;
    return { w, nb };
  },
  E21: () => {
    const w = base();
    const { C } = io(w);
    C({ type: 'connectLead', id: 'elecR', to: '+' });
    C({ type: 'connectLead', id: 'elecL', to: '-' });
    C({ type: 'connectCom', to: 'elecL' });
    C({ type: 'setVoltage', v: 5 });
    paperOn(w);
    const r = C({ type: 'readVoltage' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('METER_NO_ZERO') };
  },
  E22: () => {
    const w = ready();
    charged(w);
    h.cmdF17(w, { type: 'setForceRange', idx: 0 });
    const r = forceAt(w, 4);
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('CLIPPED') };
  },
  E23: () => {
    const w = ready();
    h.cmdF17(w, { type: 'connectForce', on: false });
    const r = h.cmdF17(w, { type: 'readForce' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNPLUGGED') };
  },
  E24: () => {
    const w = ready();
    charged(w);
    h.cmdF17(w, { type: 'setForceRate', hz: 1 });
    const r = forceAt(w, 10, 1);
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('LOW_RATE') };
  },
  E25: () => {
    const w = ready();
    charged(w);
    h.cmdF17(w, { type: 'placeShield', on: true });
    h.runF17(w, 5);
    const r = h.cmdF17(w, { type: 'readForce' });
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('SHIELDED');
      // La pantalla atrae a A (fuerza negativa) aunque B esté cargada: no es la interacción A–B.
      expect(Math.abs(R(w, r).value / 1000 - h.coulombTrueF17(w))).toBeLessThan(1e-6);
    } };
  },
  E26: () => {
    const w = ready();
    h.cmdF17(w, { type: 'tiltForce', deg: 8 });
    charged(w);
    const r = forceAt(w, 10);
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('TILTED') };
  },
  E27: () => {
    const w = base();
    const { C, Rn } = io(w);
    C({ type: 'connectForce', on: true });
    C({ type: 'secureSensor', on: true });
    Rn(2);
    C({ type: 'zeroForce' });
    charged(w);
    const r = forceAt(w, 10);
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNCALIBRATED') };
  },
  E28: () => {
    const w = ready();
    h.cmdF17(w, { type: 'secureSensor', on: false });
    charged(w);
    const r = forceAt(w, 8, 20);
    return { w, check: () => {
      expect(Math.abs(w.coulomb.driftCm)).toBeGreaterThan(0.02);
      expect(R(w, r).qualityFlags).toContain('DRIFT');
    } };
  },
  E29: () => {
    const w = ready();
    const r = h.cmdF17(w, { type: 'readRuler', viewDeg: 25 });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('PARALLAX') };
  },
  E30: () => {
    const w = ready();
    charged(w);
    const r = forceAt(w, 10, 0.7);
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNSTABLE') };
  },
  E31: () => nbWith((nb) => {
    nb.coulombRows[0].rId = null;
  }),
  E32: () => {
    const { w, ids, C, Rn } = openRoute();
    C({ type: 'setCharge', nc: 5 });
    C({ type: 'chargeSphere', target: 'A' });
    C({ type: 'setCharge', nc: -20 });
    C({ type: 'chargeSphere', target: 'B' });
    C({ type: 'moveCarriage', rCm: 15 });
    Rn(5);
    const x = C({ type: 'readRuler', viewDeg: 0 }).id!;
    const f = C({ type: 'readForce' }).id!;
    const nb = h.fillNotebookF17(w, ids);
    nb.coulombRows[2].rId = x;
    nb.coulombRows[2].fId = f;
    return { w, nb, check: () => expect(expectedFitF17(w, nb).mixed).toBe(true) };
  },
  E33: () => nbWith((nb) => (nb.coulombRows[0].fId = nb.coulombRows[1].fId)),
  E34: () => nbWith((nb, w) => (nb.setup.radius.value = String(w.params.sphereR * 100))),
  E35: () => nbWith((nb, w) => (nb.calc.kExp.value = String(Number(expectedCalcF17(w, nb).kExp.toPrecision(2))))),
  E36: () => nbWith((nb) => (nb.coulombRows[0].fAbs = String(-Number(nb.coulombRows[0].fAbs)))),
  E37: () => nbWith((nb) => {
    nb.repeatIds[1] = null;
    nb.repeatIds[2] = null;
  }),
  E38: () => nbWith((nb) => (nb.calc.kExp.uncertainty = '1')),
  E39: () => {
    const w = ready();
    charged(w);
    forceAt(w, 10);
    h.cmdF17(w, { type: 'moveCarriage', rCm: 0 });
    h.cmdF17(w, { type: 'groundSphere', target: 'A' });
    h.cmdF17(w, { type: 'groundSphere', target: 'B' });
    charged(w);
    const r = forceAt(w, 10);
    return { w, check: () => {
      expect(w.force.knocked).toBe(true);
      expect(R(w, r).qualityFlags).toContain('POST_IMPACT');
    } };
  },
  E40: () => {
    const w = ready();
    paperOn(w, 25, 17.5, false);
    const r = h.cmdF17(w, { type: 'closeStation' });
    return { w, check: () => {
      expect(r.code).toBe('SUPPLY_ON');
      expect(evaluateF17(w, emptyF17Notebook()).components.find((c) => c.id === 'safety')!.score).toBeLessThan(1);
    } };
  },
};

describe('F17 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos, 20 + 20, con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F17).toHaveLength(40);
    expect(SIMULATED_ERRORS_F17.filter((e) => e.group === 'EXPERIMENTAL')).toHaveLength(20);
    const fb = (esF17 as { f17fb: Record<string, string> }).f17fb;
    for (const e of SIMULATED_ERRORS_F17) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF17(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F17.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF17(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF17(fx.w, fx.nb ?? emptyF17Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F17 — escenarios docentes', () => {
  it.each(F17_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
      const { w, nb } = ideal(117, [s], mode);
      const flags = f17StageEvidence(w, nb);
      expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k), mode).toEqual([]);
      expect(notebookIssuesF17(w, nb), mode).toEqual([]);
      expect(errsOf(w), mode).toEqual([]);
    }
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF17({ scenarios: [s as never] });
    expect(W(SF17.OPPOSITE).protocol).toMatchObject({ qA: 10, qB: -20 });
    expect(W(SF17.EQUAL).protocol).toMatchObject({ qA: 20, qB: 20 });
    expect(W(SF17.THIRD).protocol.c3).toBe(-15);
    expect(W(SF17.DIPOLE).paper.elec.elecR.px).toBe(42);
    expect(W(SF17.PLATES).paper.kind).toBe('bar');
    expect(W(SF17.REVERSED).supply.wires).toEqual({ elecL: '+', elecR: '-' });
    expect(W(SF17.CLOSE).coulomb.railCm).toBe(5);
    expect(W(SF17.FAR).coulomb.railCm).toBe(40);
    expect(W(SF17.PROBE_OFFSET).meter.offsetV).toBe(0.15);
    expect(W(SF17.ELECTRODE_OFF).paper.elec.elecR.py).not.toBe(W(SF17.ELECTRODE_OFF).paper.elec.elecL.py);
    expect(W(SF17.NONUNIFORM).paper.sigmaGrad).toBeGreaterThan(0);
    expect(W(SF17.WEAK_TEST).protocol.probe).toBe(0.5);
  });

  it('S02: con cargas iguales la fuerza es repulsiva y el sentido de la libreta lo sigue', () => {
    const { w, nb } = ideal(117, [SF17.EQUAL]);
    expect(expectedFitF17(w, nb).sense).toBe('repulsive');
    expect(nb.sense).toBe('repulsive');
  });

  it('S11: el papel no uniforme corre el potencial del punto medio', () => {
    const mid = (s: string[]) => {
      const w = ready({ scenarios: s as never, scientificMode: 'CURRICULAR' });
      paperOn(w);
      return R(w, h.cmdF17(w, { type: 'readVoltage' })).value;
    };
    expect(mid([])).toBeCloseTo(2.5, 1);
    expect(Math.abs(mid([SF17.NONUNIFORM]) - 2.5)).toBeGreaterThan(0.1);
  });
});

describe('F17 — seguridad y reanudación', () => {
  it('sobretensión: corta la fuente, bloquea el puesto y anula la seguridad hasta corregir', () => {
    const w = ready();
    const { C } = io(w);
    paperOn(w);
    C({ type: 'setVoltage', v: 14 });
    expect(w.safety.block?.code).toBe('OVERVOLTAGE');
    expect(evaluateF17(w, emptyF17Notebook()).components.find((c) => c.id === 'safety')!.score).toBeLessThan(1);
    expect(C({ type: 'readVoltage' }).code).toBe('BLOCKED');
    expect(C({ type: 'acknowledge' }).code).toBe('SECURE_FIRST');
    C({ type: 'setVoltage', v: 5 });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    expect(w.supply.on).toBe(false);
  });

  it('cortocircuito con el amperímetro: bloquea hasta levantar la punta o pasar a modo V', () => {
    const w = ready();
    const { C } = io(w);
    paperOn(w, 25, 17.5, false);
    C({ type: 'setMeterMode', mode: 'A' });
    C({ type: 'pressTip', on: true });
    expect(w.safety.block?.code).toBe('METER_SHORT');
    expect(C({ type: 'acknowledge' }).code).toBe('SECURE_FIRST');
    C({ type: 'pressTip', on: false });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
  });

  it('el cierre se rechaza con la fuente encendida, la punta apoyada, la pesa colgada o conductores cargados', () => {
    const w = ready();
    const { C } = io(w);
    paperOn(w);
    expect(C({ type: 'closeStation' }).code).toBe('SUPPLY_ON');
    C({ type: 'supplyPower', on: false });
    expect(C({ type: 'closeStation' }).code).toBe('TIP_DOWN');
    C({ type: 'pressTip', on: false });
    C({ type: 'placeCalMass', on: true });
    expect(C({ type: 'closeStation' }).code).toBe('CALMASS_ON');
    C({ type: 'placeCalMass', on: false });
    C({ type: 'setCharge', nc: 10 });
    C({ type: 'chargeSphere', target: 'c1' });
    expect(C({ type: 'closeStation' }).code).toBe('CHARGED');
    C({ type: 'groundSphere', target: 'c1' });
    expect(C({ type: 'closeStation' }).ok).toBe(true);
  });

  it('sin EPP no se opera; la reanudación apaga la fuente, levanta la punta y deja el sensor en reposo', () => {
    const w = h.worldF17();
    expect(h.cmdF17(w, { type: 'setCharge', nc: 10 }).code).toBe('PPE');
    const v = ready();
    const { C } = io(v);
    charged(v);
    paperOn(v);
    C({ type: 'placeCalMass', on: true });
    C({ type: 'moveCarriage', rCm: 10 });
    sanitizeOnResumeF17(v);
    expect(v.supply.on).toBe(false);
    expect(v.tip.pressed).toBe(false);
    expect(v.coulomb.calIn).toBe(false);
    expect(v.force.samples).toEqual([]);
    // Las cargas se conservan: la reanudación no inventa ni borra carga.
    expect(v.q.A).toBeGreaterThan(0);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F17World) => JSON.parse(JSON.stringify(x)) as F17World;
    const { w } = h.idealRouteF17(117, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF17(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
