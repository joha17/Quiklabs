/**
 * F25 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F25-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F25World, ReadingF25 } from '../../simulation/f25-world/types';
import type { F25Command } from '../../simulation/f25-world/commands';
import { SF25, energyResidualF25, trueTauF25 } from '../../simulation/f25-world/world';
import { emptyF25Notebook, type F25Notebook } from '../../practices/practice-f25/notebook';
import { f25StageEvidence } from '../../practices/practice-f25/evidence';
import { practiceF25Machine, f25StageName } from '../../practices/practice-f25/workflow.machine';
import { F25_WEIGHTS, evaluateF25, notebookIssuesF25 } from '../../practices/practice-f25/rubric';
import { SIMULATED_ERRORS_F25, F25_SCENARIOS, errKeyF25 } from '../../practices/practice-f25/error-scenarios';
import { sanitizeOnResumeF25 } from '../../practices/practice-f25/resume';
import { expectedCalcF25 } from '../../practices/practice-f25/expected-results';
import esF25 from '../../locales/es/practiceF25.json';
import * as h from '../helpersF25';

const ev = (w: F25World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F25World, r: { id?: string }): ReadingF25 => w.readings[r.id!];
const errsOf = (w: F25World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 125, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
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
    for (const c of e.components.filter((x) => x.id !== 'notebook')) expect(c.score, c.id).toBe(1);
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

  it.each([7, 2024, 99991])('semilla %i: τ medida coincide con L/R_tot verdadero y L con la bobina', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF25(w, nb);
    const run = w.runs[w.runOrder.find((i) => w.runs[i].trigger === 'rise')!];
    expect(rel(ec.tau, run.setup.trueTau)).toBeLessThan(0.03);
    expect(rel(ec.L, w.coils.l300.L)).toBeLessThan(0.05);
    expect(rel(ec.iInf, run.setup.supplyV / run.setup.trueRtot)).toBeLessThan(0.03);
    expect(evaluateF25(w, nb).total).toBeGreaterThan(0.95);
  });

  it('modo curricular: τ = L/R_tot nominal (0,30 H / 6 Ω = 50 ms) y U = ½LI²', () => {
    const { w, nb } = ideal(125, [], 'CURRICULAR');
    const ec = expectedCalcF25(w, nb);
    expect(rel(ec.tau, 0.05)).toBeLessThan(0.01);
    expect(rel(ec.L, 0.3)).toBeLessThan(0.01);
    expect(rel(ec.iInf, 10 / 6)).toBeLessThan(0.01);
    expect(rel(ec.U, 0.5 * 0.3 * (10 / 6) ** 2)).toBeLessThan(0.02);
  });

  it('cierra el libro de energía del circuito', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(125, [], mode);
      expect(Math.abs(energyResidualF25(w))).toBeLessThan(1e-6);
      expect(w.energy.heat).toBeGreaterThan(0);
      expect(w.energy.arc).toBe(0);
    }
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F25World; nb?: F25Notebook; check?: (w: F25World, nb?: F25Notebook) => void };

function base(opts: Parameters<typeof h.worldF25>[0] = {}) {
  const w = h.worldF25(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF25(w, { type: 'equipPpe', item, on: true });
  h.cmdF25(w, { type: 'startWork' });
  return w;
}

/** Preparación como la ruta: osciloscopio encendido, sonda de corriente enchufada y con cero. */
function ready(opts: Parameters<typeof h.worldF25>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  return w;
}

/** Bobina de 0,30 H, resistor de 5 Ω y diodo en sus zócalos (medidos con el óhmetro). */
function designed(opts: Parameters<typeof h.worldF25>[0] = {}) {
  const w = ready(opts);
  const { W, C, Rn } = io(w);
  h.designRoute(W, C, Rn, h.emptyRouteIdsF25());
  return w;
}

/** Sonda diferencial sobre la bobina, escalas de la ruta y la fuente a 10 V encendida (conmutador abierto). */
function connected(opts: Parameters<typeof h.worldF25>[0] = {}) {
  const w = designed(opts);
  const { W, C, Rn } = io(w);
  h.connectRoute(W, C, Rn);
  return w;
}

/** Arma con disparo en subida y pasa el conmutador a carga; espera la ventana. */
function captureRise(w: F25World, trigger: 'off' | 'rise' | 'fall' = 'rise') {
  const { W, C, Rn } = io(w);
  C({ type: 'setTrigger', mode: trigger });
  C({ type: 'armScope' });
  Rn(0.2);
  C({ type: 'setSwitch', pos: 'charge' });
  h.waitRun(W, Rn, 10 * w.scope.tdiv + 1);
}

/** Lazo con el módulo dado en el zócalo en serie (sin energía) y la fuente a `v`. */
function loopWith(rs: string, v: number, diodeRev = false, coil = 'l300') {
  const w = ready();
  const C = (c: F25Command) => h.cmdF25(w, c);
  C({ type: 'placePart', id: coil, slot: 'l' });
  C({ type: 'placePart', id: rs, slot: 'rs' });
  C({ type: 'placePart', id: 'd01', slot: 'd', reversed: diodeRev });
  C({ type: 'setDiff', at: 'L' });
  C({ type: 'setSupplyV', v });
  C({ type: 'supplyPower', on: true });
  return w;
}

const nbWith = (mut: (nb: F25Notebook, w: F25World, ids: h.RouteIdsF25) => void, seed = 125, scenarios: string[] = []) => {
  const { w, nb, ids } = ideal(seed, scenarios);
  mut(nb, w, ids);
  return { w, nb };
};

const flagsOf = (w: F25World, r: { id?: string }) => R(w, r).qualityFlags;
const lastRun = (w: F25World) => w.runs[w.runOrder[w.runOrder.length - 1]];
const endCursor = (w: F25World, ch: 'ch1' | 'ch2' = 'ch2') => h.cmdF25(w, { type: 'readCursor', ch, tS: 10 * w.scope.tdiv });

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = base();
    const r = h.cmdF25(w, { type: 'armScope' });
    return { w, check: () => expect(r.code).toBe('SCOPE_OFF') };
  },
  E02: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setDiff', at: 'none' });
    // Sin la sonda el disparo del CH1 nunca llega: se registra en modo libre.
    captureRise(w, 'off');
    const r = endCursor(w, 'ch1');
    return { w, check: () => expect(R(w, r).valid).toBe(false) };
  },
  E03: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 1);
    h.cmdF25(w, { type: 'zeroProbe' });
    return { w, check: () => expect(Math.abs(w.sensor.offset)).toBeGreaterThan(1) };
  },
  E04: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setDiff', at: 'L', reversed: true });
    // Con las pinzas cruzadas v_L baja al cerrar: el disparo que llega es el de bajada.
    captureRise(w, 'fall');
    const r = h.cmdF25(w, { type: 'readCursor', ch: 'ch1', tS: 0.01 });
    return { w, check: () => expect(R(w, r).value).toBeLessThan(0) };
  },
  E05: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setAdiv', a: 0.1 });
    captureRise(w);
    const r = endCursor(w);
    return { w, check: () => expect(flagsOf(w, r)).toContain('CLIPPED') };
  },
  E06: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setTrigger', mode: 'rise' });
    h.cmdF25(w, { type: 'armScope' });
    h.runF25(w, 0.2);
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 0.05);
    h.cmdF25(w, { type: 'setSupplyV', v: 8 });
    return { w, check: () => expect(lastRun(w).flags).toContain('ADJUSTED') };
  },
  E07: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setTrigger', mode: 'rise' });
    h.cmdF25(w, { type: 'armScope' });
    h.runF25(w, 0.2);
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 0.05);
    h.cmdF25(w, { type: 'setTdiv', s: 0.1 });
    return { w, check: () => expect(lastRun(w).flags).toContain('SCALE_CHANGED') };
  },
  E08: () => nbWith((nb) => (nb.calc.tau.unit = '')),
  E09: () => nbWith((nb) => (nb.calc.tau.unit = 's')),
  E10: () => nbWith((nb) => {
    nb.riseRows[1].crossId = null;
    nb.riseRows[2].crossId = null;
  }),
  E11: () => nbWith((nb, _w, ids) => (nb.riseRows[2].crossId = ids.dCross[1])),
  E12: () => nbWith((nb) => (nb.riseRows[1] = { ...nb.riseRows[0] })),
  E13: () => {
    const w = base();
    h.cmdF25(w, { type: 'setPose', id: 'r1', pose: { x: 214, y: 11, z: 10, rotationRad: 0 }, support: 'bench' });
    return { w, check: () => expect(w.objects.r1.pose.z).toBe(0) };
  },
  E14: () => {
    const w = base();
    const r = h.cmdF25(w, { type: 'setPose', id: 'supply01', pose: { x: 10, y: 10, z: 0, rotationRad: 0 }, support: 'hand' });
    return { w, check: () => expect(r.code).toBe('FIXED') };
  },
  E15: () => {
    const w = base();
    h.cmdF25(w, { type: 'setPose', id: 'r1', pose: { x: 214, y: 11, z: -3, rotationRad: 0 }, support: 'hand' });
    return { w, check: () => expect(w.objects.r1.pose.z).toBe(0) };
  },
  E16: () => {
    const w = designed();
    const r = h.cmdF25(w, { type: 'placePart', id: 'r10', slot: 'rs' });
    return { w, check: () => {
      expect(r.code).toBe('SLOT_TAKEN');
      expect(w.slots.rs).toBe('r5');
    } };
  },
  E17: () => {
    const w = base();
    h.cmdF25(w, { type: 'setPose', id: 'r1', pose: { x: 214, y: 11, z: 2, rotationRad: 0 }, support: 'hand' });
    h.cmdF25(w, { type: 'setPose', id: 'r1', pose: { x: 214, y: 11, z: 0, rotationRad: 0 }, support: 'bench', speed: 400 });
    return { w };
  },
  E18: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 0.5);
    const r = h.cmdF25(w, { type: 'touchTerminal', target: 'L' });
    return { w, check: () => {
      expect(r.code).toBe('ENERGIZED');
      expect(w.safety.block?.code).toBe('TOUCH');
    } };
  },
  E19: () => {
    const w = connected();
    const r = h.cmdF25(w, { type: 'closeStation' });
    return { w, check: () => {
      expect(r.code).toBe('UNSAFE');
      expect(w.evidence.stationClosed).toBeFalsy();
    } };
  },
  E20: () => nbWith((nb) => (nb.riseRows[0].infId = null)),
  E21: () => {
    const w = loopWith('jumper01', 10);
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 1);
    return { w, check: () => expect(w.supply.limited).toBe(true) };
  },
  E22: () => {
    const w = ready();
    const C = (c: F25Command) => h.cmdF25(w, c);
    C({ type: 'placePart', id: 'l300', slot: 'l' });
    C({ type: 'placePart', id: 'r5', slot: 'rs' });
    C({ type: 'setSupplyV', v: 10 });
    C({ type: 'supplyPower', on: true });
    C({ type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 0.5);
    C({ type: 'setSwitch', pos: 'open' });
    h.runF25(w, 0.1);
    return { w, check: () => {
      expect(w.energy.arc).toBeGreaterThan(0.1);
      expect(w.safety.block?.code).toBe('ARC');
      expect(h.coilI(w)).toBe(0);
    } };
  },
  E23: () => nbWith((nb, w) => {
    nb.calc.tauPred.value = String(expectedCalcF25(w, nb).tauNoRL);
    nb.calc.tauPred.unit = 's';
  }),
  E24: () => {
    const w = ready();
    h.cmdF25(w, { type: 'placePart', id: 'cs01', slot: null });
    h.cmdF25(w, { type: 'placePart', id: 'cs01', slot: 'sense', reversed: true });
    h.cmdF25(w, { type: 'plugCurrent', on: true });
    const { W, C, Rn } = io(w);
    h.designRoute(W, C, Rn, h.emptyRouteIdsF25());
    h.connectRoute(W, C, Rn);
    captureRise(w);
    const r = endCursor(w);
    return { w, check: () => expect(R(w, r).value).toBeLessThan(0) };
  },
  E25: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setTdiv', s: 0.002 });
    captureRise(w);
    const r = h.cmdF25(w, { type: 'readCrossing', ch: 'ch2', level: 0.2 });
    return { w, check: () => expect(flagsOf(w, r)).toContain('SHORT_WINDOW') };
  },
  E26: () => {
    const w = ready();
    h.cmdF25(w, { type: 'placePart', id: 'r5', slot: 'rs' });
    h.cmdF25(w, { type: 'setSupplyV', v: 10 });
    h.cmdF25(w, { type: 'supplyPower', on: true });
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 0.5);
    return { w, check: () => expect(Math.abs(w.live.iSense)).toBeLessThan(1e-3) };
  },
  E27: () => {
    const w = designed();
    h.cmdF25(w, { type: 'setMeterMode', mode: 'V' });
    h.cmdF25(w, { type: 'placeProbes', at: 'series' });
    h.cmdF25(w, { type: 'setSupplyV', v: 10 });
    h.cmdF25(w, { type: 'supplyPower', on: true });
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 1);
    return { w, check: () => expect(Math.abs(h.coilI(w))).toBeLessThan(1e-4) };
  },
  E28: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setMeterMode', mode: 'A' });
    h.cmdF25(w, { type: 'placeProbes', at: 'R' });
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 1);
    return { w, check: () => expect(w.meter.fuseOk).toBe(false) };
  },
  E29: () => {
    const w = loopWith('r1', 12);
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 1);
    return { w, check: () => expect(Math.abs(w.live.iSense)).toBeLessThanOrEqual(3.01) };
  },
  E30: () => nbWith((nb, w) => {
    nb.calc.L.value = String(expectedCalcF25(w, nb).lNoRL);
    nb.calc.L.unit = 'H';
  }),
  E31: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    const r = h.cmdF25(w, { type: 'placePart', id: 'r5', slot: null });
    return { w, check: () => {
      expect(r.code).toBe('INTERLOCK');
      expect(w.supply.on).toBe(false);
      expect(w.slots.rs).toBe('r5');
    } };
  },
  E32: () => {
    const w = loopWith('r5', 10, true);
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 0.5);
    return { w, check: () => expect(w.supply.limited).toBe(true) };
  },
  E33: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 0.5);
    h.cmdF25(w, { type: 'setSwitch', pos: 'discharge' });
    h.cmdF25(w, { type: 'supplyPower', on: false });
    h.cmdF25(w, { type: 'placePart', id: 'l300', slot: null });
    return { w, check: () => expect(w.energy.arc).toBeGreaterThan(0.1) };
  },
  E34: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 0.5);
    h.cmdF25(w, { type: 'setSwitch', pos: 'discharge' });
    h.cmdF25(w, { type: 'supplyPower', on: false });
    const r = h.cmdF25(w, { type: 'closeStation' });
    return { w, check: () => expect(r.code).toBe('UNSAFE') };
  },
  E35: () => nbWith((nb, _w, ids) => (nb.steady.vLId = ids.inf[0])),
  E36: () => nbWith((nb, w) => {
    nb.calc.U.value = String(expectedCalcF25(w, nb).uMilli);
    nb.calc.U.unit = 'J';
  }),
  E37: () => nbWith((nb, w) => {
    nb.calc.rtot.value = String(expectedCalcF25(w, nb).rtotNoSense);
    nb.calc.rtot.unit = 'Ω';
  }),
  E38: () => {
    const w = loopWith('r5', 10, false, 'lsat');
    h.cmdF25(w, { type: 'setVdiv', v: 5 });
    h.cmdF25(w, { type: 'setAdiv', a: 0.5 });
    h.cmdF25(w, { type: 'setTdiv', s: 0.05 });
    h.cmdF25(w, { type: 'supplyPower', on: true });
    captureRise(w);
    const r = endCursor(w);
    return { w, check: () => expect(flagsOf(w, r)).toContain('SATURATED') };
  },
  E39: () => {
    const w = connected();
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    h.runF25(w, 0.5);
    h.cmdF25(w, { type: 'setSwitch', pos: 'discharge' });
    h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    return { w };
  },
  E40: () => {
    const w = designed();
    const r = h.cmdF25(w, { type: 'setPose', id: 'probes01', pose: { x: 132, y: 15, z: 8, rotationRad: 0 }, support: 'hand' });
    return { w, check: () => expect(r.code).toBe('COLLISION') };
  },
};

describe('F25 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F25).toHaveLength(40);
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

  it('una chispa anula la seguridad de la evaluación', () => {
    const { w } = FIXTURES.E22();
    expect(evaluateF25(w, emptyF25Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
  });
});

describe('F25 — escenarios docentes', () => {
  it.each(F25_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(125, [s]);
    const flags = f25StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF25(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
    expect(evaluateF25(w, nb).total).toBeGreaterThan(0.95);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF25({ scenarios: [s as never] });
    const b = h.worldF25();
    expect(Math.abs(W(SF25.ZERO).sensor.offset)).toBeGreaterThan(Math.abs(b.sensor.offset));
    expect(W(SF25.RANGE).sensor.range).toBe(1);
    expect(W(SF25.TOL).coils.l300.L).toBeCloseTo(0.3 * 1.05, 6);
    expect(W(SF25.LAG).sensor.lagS).toBe(0.002);
    expect(W(SF25.REVERSED).senseReversed).toBe(true);
    expect(W(SF25.MISPLACED).diodeReversed).toBe(true);
    expect(W(SF25.HIGH_L).coils.l300.L).toBeGreaterThan(0.4);
    expect(W(SF25.IDEAL).sensor.offset).toBe(0);
    expect(W(SF25.LOSSY).coils.l300.R).toBeGreaterThan(1.9);
    const res = W(SF25.RESUME);
    expect(res.supply.on).toBe(true);
    expect(Math.abs(h.coilI(res))).toBeGreaterThan(1);
    expect(W(SF25.UNCERT).sensor.gain).toBeCloseTo(1.03, 6);
    expect(W(SF25.UNCERT).probeCalibrated).toBe(false);
  });

  it('S08: el núcleo de 0,45 H alarga τ en proporción', () => {
    const tau = (s: string[]) => {
      const w = connected({ scenarios: s as never });
      h.cmdF25(w, { type: 'setSwitch', pos: 'charge' });
      return trueTauF25(w);
    };
    expect(tau([SF25.HIGH_L]) / tau([])).toBeGreaterThan(1.4);
  });
});

describe('F25 — seguridad y reanudación', () => {
  it('la chispa bloquea hasta reconocerla', () => {
    const { w } = FIXTURES.E22();
    const { C } = io(w);
    expect(C({ type: 'readMeter' }).code).toBe('BLOCKED');
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
  });

  it('el cierre se rechaza con la fuente encendida o con corriente en la bobina', () => {
    const w = connected();
    const { C, Rn } = io(w);
    C({ type: 'setSwitch', pos: 'charge' });
    Rn(0.5);
    expect(C({ type: 'closeStation' }).code).toBe('UNSAFE');
    C({ type: 'setSwitch', pos: 'discharge' });
    C({ type: 'supplyPower', on: false });
    expect(C({ type: 'closeStation' }).code).toBe('UNSAFE');
    Rn(1);
    C({ type: 'setSwitch', pos: 'open' });
    expect(C({ type: 'closeStation' }).ok).toBe(true);
  });

  it('sin EPP no se opera; la reanudación apaga la fuente y cierra el registro', () => {
    const w = h.worldF25();
    expect(h.cmdF25(w, { type: 'supplyPower', on: true }).code).toBe('PPE');
    const v = connected();
    const { C, Rn } = io(v);
    C({ type: 'setTrigger', mode: 'off' });
    C({ type: 'armScope' });
    C({ type: 'setSwitch', pos: 'charge' });
    Rn(0.1);
    sanitizeOnResumeF25(v);
    expect(v.supply.on).toBe(false);
    expect(v.recording).toBeNull();
    expect(v.scope.armed).toBe(false);
    expect(Math.abs(energyResidualF25(v))).toBeLessThan(1e-6);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F25World) => JSON.parse(JSON.stringify(x)) as F25World;
    const { w } = h.idealRouteF25(125, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF25(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
