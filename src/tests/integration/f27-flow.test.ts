/**
 * F27 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 46 errores
 * F27-E01…E46 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F27World } from '../../simulation/f27-world/types';
import type { F27Command } from '../../simulation/f27-world/commands';
import { SF27, energyResidualF27, loopTruthF27 } from '../../simulation/f27-world/world';
import { conservedTotalsF27 } from '../../simulation/f27-world/conservation';
import { emptyF27Notebook, type F27Notebook } from '../../practices/practice-f27/notebook';
import { f27StageEvidence } from '../../practices/practice-f27/evidence';
import { practiceF27Machine, f27StageName } from '../../practices/practice-f27/workflow.machine';
import { F27_WEIGHTS, evaluateF27, notebookIssuesF27 } from '../../practices/practice-f27/rubric';
import { SIMULATED_ERRORS_F27, F27_SCENARIOS, errKeyF27 } from '../../practices/practice-f27/error-scenarios';
import { sanitizeOnResumeF27 } from '../../practices/practice-f27/resume';
import { expectedCalcF27 } from '../../practices/practice-f27/expected-results';
import esF27 from '../../locales/es/practiceF27.json';
import * as h from '../helpersF27';

const errsOf = (w: F27World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);
/** Q verdadero del lazo montado y excitado (la salida de 50 Ω del generador entra al lazo): ω₀L / R_total. */
const qOf = (w: F27World) => {
  if (!w.gen.on) h.cmdF27(w, { type: 'genPower', on: true });
  const t = loopTruthF27(w);
  return (2 * Math.PI * t.f0 * t.L) / t.R;
};

function ideal(seed = 127, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF27(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF27(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F27World) => ({ W: () => w, C: (c: F27Command) => h.cmdF27(w, c), Rn: (s: number) => h.runF27(w, s) });

function base(opts: Parameters<typeof h.worldF27>[0] = {}) {
  const w = h.worldF27(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF27(w, { type: 'equipPpe', item, on: true });
  h.cmdF27(w, { type: 'startWork' });
  return w;
}

/** Preparado como la ruta (masa en GND, LCR compensado, tablero vacío). */
function ready(opts: Parameters<typeof h.worldF27>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  return w;
}

/** Montado como la ruta (L-C-R en serie, puntas en IN y N2), generador apagado. */
function built(opts: Parameters<typeof h.worldF27>[0] = {}) {
  const w = ready(opts);
  const { W, C } = io(w);
  h.buildRoute(W, C);
  return w;
}

/** Registro a `hz` (generador encendido si `on`), esperando el régimen estacionario salvo `settle: false`. */
function cap(w: F27World, hz = 1600, opts: { on?: boolean; settle?: boolean; tdiv?: number } = {}) {
  const { W, C, Rn } = io(w);
  C({ type: 'setGenFreq', hz });
  if ((opts.on ?? true) !== w.gen.on) C({ type: 'genPower', on: opts.on ?? true });
  if (!(opts.on ?? true)) C({ type: 'setTrigger', mode: 'off' });
  C({ type: 'setTdiv', s: opts.tdiv ?? h.tdivFor(w, hz) });
  if (opts.settle ?? true) Rn(0.3);
  C({ type: 'armScope' });
  h.waitRun(W, Rn, 10 * w.scope.tdiv + 0.3);
}

const nbWith = (mut: (nb: F27Notebook, w: F27World, ids: h.RouteIdsF27) => void, seed = 127) => {
  const { w, nb, ids } = ideal(seed);
  mut(nb, w, ids);
  return { w, nb };
};

describe('F27 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f27StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF27Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f27StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f27StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF27(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF27(w, nb);
    expect(Object.values(F27_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    // La libreta incluye las respuestas abiertas (revisión docente): solo se exige el resto.
    for (const c of e.components.filter((x) => x.id !== 'notebook')) expect(c.score, c.id).toBe(1);
    expect(e.components.find((c) => c.id === 'notebook')!.score).toBeGreaterThan(0.7);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF27Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f27StageEvidence(w, h.fillNotebookF27(w, h.emptyRouteIdsF27())) });
    expect(f27StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: f₀ predicha y medida, Q del ancho de banda y del timbre coinciden con el lazo verdadero', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF27(w, nb);
    const t = { ...loopTruthF27(w), q: qOf(built({ seed })) };
    expect(rel(ec.f0Pred, t.f0)).toBeLessThan(0.01);
    // El máximo cae en la fila más cercana a f₀ (separación de filas del 5 %).
    expect(rel(ec.f0Meas, t.f0)).toBeLessThan(0.04);
    expect(rel(ec.qTh, t.q)).toBeLessThan(0.05);
    expect(rel(ec.qBw, t.q)).toBeLessThan(0.2);
    expect(rel(ec.qTr, t.q)).toBeLessThan(0.15);
    // Permutar L y C no cambia V_R en f₀.
    const swap = w.readings[nb.swapId!].value;
    expect(rel(swap, ec.res[0])).toBeLessThan(0.02);
  });

  it('modo curricular: componentes nominales sin pérdidas de la bobina', () => {
    const { w, nb } = ideal(127, [], 'CURRICULAR');
    expect(w.parts.l100m.value).toBe(w.parts.l100m.nominal);
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF27(w, nb)).toEqual([]);
  });

  it('cierra el libro de energía (fuente = calor + almacenada + conmutación) en ambos modos', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(127, [], mode);
      expect(conservedTotalsF27(w).parts).toBe(w.initialTotals.parts);
      expect(Math.abs(energyResidualF27(w))).toBeLessThan(1e-9);
      expect(w.energy.source).toBeGreaterThan(0);
      expect(w.energy.heat).toBeGreaterThan(0);
    }
  });
});

// ─────────────────────────── 46 errores ───────────────────────────

type Fixture = () => { w: F27World; nb?: F27Notebook; check?: (w: F27World, nb?: F27Notebook) => void };

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = built();
    cap(w, 1600, { on: false });
    const r = h.cmdF27(w, { type: 'measure', ch: 'ch2', qty: 'vpp' });
    return { w, check: () => expect(w.readings[r.id!].value).toBeLessThan(0.05) };
  },
  E02: () => {
    const w = built();
    h.cmdF27(w, { type: 'setGround', at: 'none' });
    cap(w);
    h.cmdF27(w, { type: 'measure', ch: 'ch1', qty: 'vpp' });
    return { w };
  },
  E03: () => {
    const w = base();
    const { C, Rn } = io(w);
    C({ type: 'placePart', id: 'r100', slot: 'lcr' });
    Rn(2);
    const r = C({ type: 'readLcr' });
    return { w, check: () => expect(w.readings[r.id!].value).toBeGreaterThan(w.parts.r100.value) };
  },
  E04: () => {
    const w = built();
    h.cmdF27(w, { type: 'setInvert', on: true });
    cap(w, Math.round(loopTruthF27(w).f0));
    const r = h.cmdF27(w, { type: 'measure', ch: 'ch2', qty: 'phase' });
    return { w, check: () => expect(Math.abs(w.readings[r.id!].value)).toBeGreaterThan(150) };
  },
  E05: () => {
    const w = built();
    h.cmdF27(w, { type: 'setVdiv', ch: 'ch1', v: 0.05 });
    cap(w);
    const r = h.cmdF27(w, { type: 'measure', ch: 'ch1', qty: 'vpp' });
    return { w, check: () => expect(w.readings[r.id!].value).toBeLessThan(1) };
  },
  E06: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'placePart', id: 'r100', slot: 'lcr' });
    C({ type: 'readLcr' });
    return { w };
  },
  E07: () => {
    const w = built();
    h.cmdF27(w, { type: 'setProbeX10', ch: 'ch2', on: true });
    cap(w, Math.round(loopTruthF27(w).f0));
    const r = h.cmdF27(w, { type: 'measure', ch: 'ch2', qty: 'vpp' });
    return { w, check: () => expect(w.readings[r.id!].value).toBeLessThan(0.3) };
  },
  E08: () => nbWith((nb) => (nb.f0Unit = '')),
  E09: () => nbWith((nb, w) => (nb.calc.f0Pred.value = String(expectedCalcF27(w, nb).f0Pred * Math.sqrt(1000)))),
  E10: () => nbWith((nb) => (nb.resIds = [nb.resIds[0], null, null])),
  E11: () => nbWith((nb) => (nb.sweepRows[0].vrId = nb.sweepRows[1].vrId)),
  E12: () => nbWith((nb) => (nb.sweepRows[1] = { ...nb.sweepRows[0] })),
  E13: () => {
    const w = ready();
    h.cmdF27(w, { type: 'placePart', id: 'r100', slot: 's3' });
    h.cmdF27(w, { type: 'placePart', id: 'r100', slot: null, dropCm: 12 });
    return { w };
  },
  E14: () => {
    const w = ready();
    const r = h.cmdF27(w, { type: 'setPose', id: 'gen01', pose: { x: 0, y: 0, z: 0, rotationRad: 0 } });
    return { w, check: () => expect(r.code).toBe('FIXED') };
  },
  E15: () => {
    const w = ready();
    h.cmdF27(w, { type: 'setPose', id: 'r100', pose: { x: w.objects.r100.pose.x, y: w.objects.r100.pose.y, z: -3, rotationRad: 0 } });
    return { w, check: () => expect(w.objects.r100.pose.z).toBe(0) };
  },
  E16: () => {
    const w = ready();
    h.cmdF27(w, { type: 'placePart', id: 'r680', slot: 's3' });
    const r = h.cmdF27(w, { type: 'placePart', id: 'r100', slot: 's3' });
    return { w, check: () => expect(r.code).toBe('SLOT_TAKEN') };
  },
  E17: () => {
    const w = ready();
    const L0 = w.parts.l100m.value;
    h.cmdF27(w, { type: 'placePart', id: 'l100m', slot: 's1', speedCmS: 220 });
    return { w, check: () => expect(w.parts.l100m.value).toBeLessThan(L0) };
  },
  E18: () => {
    const w = built();
    h.cmdF27(w, { type: 'genPower', on: true });
    const r = h.cmdF27(w, { type: 'placePart', id: 'r100', slot: null });
    return { w, check: () => expect(r.code).toBe('POWERED') };
  },
  E19: () => {
    const w = built();
    h.cmdF27(w, { type: 'genPower', on: true });
    const r = h.cmdF27(w, { type: 'closeStation' });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E20: () => nbWith((nb) => (nb.transient.pIds = [nb.transient.pIds[0], null, null])),
  E21: () => {
    const w = built();
    h.cmdF27(w, { type: 'placePart', id: 'r680', slot: 'p' });
    cap(w);
    h.cmdF27(w, { type: 'measure', ch: 'ch1', qty: 'vpp' });
    return { w };
  },
  E22: () => {
    const w = ready();
    const { C } = io(w);
    for (const [slot, id] of [['in', 'jw1'], ['s1', 'l100m'], ['s2', 'jw2'], ['s3', 'r100']] as const) C({ type: 'placePart', id, slot });
    C({ type: 'setTip', ch: 'ch1', at: 'IN' });
    C({ type: 'setTip', ch: 'ch2', at: 'N2' });
    cap(w);
    C({ type: 'measure', ch: 'ch2', qty: 'vpp' });
    return { w };
  },
  E23: () => {
    const w = ready();
    const { C } = io(w);
    for (const [slot, id] of [['in', 'jw1'], ['s1', 'jw2'], ['s2', 'c100n'], ['s3', 'r100']] as const) C({ type: 'placePart', id, slot });
    C({ type: 'setTip', ch: 'ch1', at: 'IN' });
    C({ type: 'setTip', ch: 'ch2', at: 'N2' });
    cap(w);
    C({ type: 'measure', ch: 'ch2', qty: 'vpp' });
    return { w };
  },
  E24: () => {
    const w = built();
    h.cmdF27(w, { type: 'genPower', on: true });
    h.cmdF27(w, { type: 'setTip', ch: 'ch1', at: 'none' });
    h.cmdF27(w, { type: 'setGround', at: 'IN' });
    return { w, check: () => expect(w.safety.block?.code).toBe('GROUND_SHORT') };
  },
  E25: () => {
    const w = built();
    cap(w, 1200);
    cap(w, 1600, { settle: false });
    h.cmdF27(w, { type: 'measure', ch: 'ch2', qty: 'vpp' });
    return { w };
  },
  E26: () => nbWith((nb, w) => (nb.calc.f0Pred.value = String(expectedCalcF27(w, nb).f0Pred * 2 * Math.PI))),
  E27: () => nbWith((nb, w) => (nb.calc.qTh.value = String(expectedCalcF27(w, nb).qOnlyR))),
  E28: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'placePart', id: 'r10', slot: 'p' });
    C({ type: 'setGenZ', z: 'low' });
    C({ type: 'setGenAmp', vpp: 10 });
    C({ type: 'genPower', on: true });
    Rn(20);
    return { w, check: () => expect(w.parts.r10.tempC).toBeGreaterThan(60) };
  },
  E29: () => {
    const { w, nb } = ideal();
    nb.sweepRows[0].fId = h.cmdF27(w, { type: 'readGen' }).id!;
    return { w, nb };
  },
  E30: () => {
    const w = built();
    h.cmdF27(w, { type: 'setTip', ch: 'ch1', at: 'none' });
    h.cmdF27(w, { type: 'setTrigger', mode: 'off' });
    cap(w);
    const r = h.cmdF27(w, { type: 'measure', ch: 'ch2', qty: 'phase' });
    return { w, check: () => expect(r.code).toBe('NO_REFERENCE') };
  },
  E31: () => {
    const w = built();
    const { C } = io(w);
    C({ type: 'placePart', id: 'jw1', slot: null });
    C({ type: 'setMeterMode', mode: 'VAC' });
    C({ type: 'placeLeads', at: 'in' });
    return { w };
  },
  E32: () => nbWith((nb, w) => (nb.calc.irmsRes.value = String(expectedCalcF27(w, nb).irmsRes * 2))),
  E33: () => {
    const w = base({ scenarios: [SF27.RESUME] });
    const r = h.cmdF27(w, { type: 'placePart', id: 'c100n', slot: 'lcr' });
    return { w, check: () => expect(r.code).toBe('CAP_CHARGED') };
  },
  E34: () => {
    const w = built();
    h.cmdF27(w, { type: 'genPower', on: true });
    h.cmdF27(w, { type: 'placePart', id: 'c100n', slot: null });
    return { w };
  },
  E35: () => {
    const w = ready();
    const { C } = io(w);
    for (const [slot, id] of [['in', 'jw1'], ['s1', 'l100m'], ['s2', 'c100n'], ['s3', 'r2k2']] as const) C({ type: 'placePart', id, slot });
    C({ type: 'setTip', ch: 'ch1', at: 'IN' });
    C({ type: 'setTip', ch: 'ch2', at: 'N2' });
    cap(w);
    C({ type: 'measure', ch: 'ch2', qty: 'vpp' });
    return { w };
  },
  E36: () => {
    const w = ready();
    const { C, Rn } = io(w);
    for (const [slot, id] of [['in', 'jw1'], ['s1', 'l100m'], ['s2', 'c100n'], ['s3', 'r10']] as const) C({ type: 'placePart', id, slot });
    C({ type: 'setGenZ', z: 'low' });
    C({ type: 'setGenAmp', vpp: 10 });
    C({ type: 'setGenFreq', hz: 1600 });
    C({ type: 'genPower', on: true });
    Rn(3);
    return { w, check: () => expect(w.events.some((e) => e.code === 'CORE_SATURATED')).toBe(true) };
  },
  E37: () => nbWith((nb) => nb.sweepRows.forEach((r, i) => i > 1 && (r.phId = null))),
  E38: () => {
    const w = ready();
    h.cmdF27(w, { type: 'setTip', ch: 'ch1', at: 'IN' });
    const r = h.cmdF27(w, { type: 'setGround', at: 'IN' });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E39: () => nbWith((nb, w) => (nb.calc.pLow.value = String(expectedCalcF27(w, nb).sLow))),
  E40: () => {
    const w = built();
    h.cmdF27(w, { type: 'genPower', on: true });
    h.cmdF27(w, { type: 'pause', on: true });
    return { w };
  },
  E41: () => {
    const w = built();
    h.cmdF27(w, { type: 'setLead', row: 'S' });
    return { w, check: () => expect(w.lead).toBe('S') };
  },
  E42: () => {
    const w = built();
    h.cmdF27(w, { type: 'setGround', at: 'N1' });
    return { w };
  },
  E43: () => nbWith((nb, w) => (nb.calc.irmsRes.value = String(expectedCalcF27(w, nb).irmsRes * 2 * Math.SQRT2))),
  E44: () => {
    const w = ready();
    const r = h.cmdF27(w, { type: 'placePart', id: 'c10u', slot: 's2' });
    return { w, check: () => expect(r.code).toBe('POLARIZED_AC') };
  },
  E45: () => {
    const w = built();
    cap(w, 1600, { tdiv: 0.05 });
    const r = h.cmdF27(w, { type: 'measure', ch: 'ch2', qty: 'vpp' });
    return { w, check: () => expect(r.code).toBe('ALIASED') };
  },
  E46: () => {
    const w = built();
    const nb = emptyF27Notebook();
    cap(w, 1500);
    nb.sweepRows[0].vrId = h.cmdF27(w, { type: 'measure', ch: 'ch2', qty: 'vpp' }).id!;
    h.cmdF27(w, { type: 'setGenAmp', vpp: 2 });
    cap(w, 1700);
    nb.sweepRows[1].vrId = h.cmdF27(w, { type: 'measure', ch: 'ch2', qty: 'vpp' }).id!;
    return { w, nb };
  },
};

describe('F27 — 46 errores simulables', () => {
  it('el catálogo tiene 46 errores con textos y un caso de prueba cada uno', () => {
    expect(SIMULATED_ERRORS_F27).toHaveLength(46);
    const fb = (esF27 as unknown as { f27fb: Record<string, string> }).f27fb;
    for (const e of SIMULATED_ERRORS_F27) {
      expect(fb[errKeyF27(e)], e.id).toBeTruthy();
      expect(FIXTURES[errKeyF27(e)], e.id).toBeTypeOf('function');
    }
  });

  it.each(SIMULATED_ERRORS_F27.map((e) => [e.id, e] as const))('%s se dispara con su gesto y deja su evidencia', (_id, e) => {
    const k = errKeyF27(e);
    const { w, nb, check } = FIXTURES[k]();
    if (e.evidenceKey.startsWith('nb:')) expect(notebookIssuesF27(w, nb ?? emptyF27Notebook())).toContain(e.evidenceKey);
    else expect(errsOf(w)).toContain(e.evidenceKey);
    check?.(w, nb);
  });

  it('un error de libreta baja la evaluación respecto de la ideal', () => {
    const { w, nb } = ideal();
    const best = evaluateF27(w, nb).total;
    nb.calc.qTh.value = String(expectedCalcF27(w, nb).qOnlyR);
    expect(evaluateF27(w, nb).total).toBeLessThan(best);
  });
});

// ─────────────────────────── escenarios ───────────────────────────

describe('F27 — escenarios docentes', () => {
  it.each(F27_SCENARIOS.map((s) => [s] as const))('%s: la ruta ideal (con preparación) termina el puesto', (s) => {
    const { w } = ideal(127, [s]);
    expect(w.evidence.stationClosed).toBeTruthy();
    expect(w.safety.block).toBeNull();
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF27({ scenarios: [s as never] });
    const b = h.worldF27();
    expect(W(SF27.ZERO).params.lcr.offR).toBeGreaterThan(b.params.lcr.offR);
    expect(W(SF27.RANGE).params.scope.vdivs[0]).toBeGreaterThanOrEqual(0.2);
    expect(W(SF27.INVERTED).scope.inv).toBe(true);
    expect(W(SF27.MISPLACED).lead).toBe('S');
    expect(W(SF27.MISPLACED).slots.s1).toBe('r100');
    expect(W(SF27.ALT).parts.l100m.nominal).toBe(0.15);
    expect(W(SF27.ALT).parts.c100n.nominal).toBe(68e-9);
    expect(W(SF27.IDEAL).parts.l100m.rs).toBe(0);
    expect(W(SF27.LOSSY).parts.l100m.rs).toBeGreaterThan(0);
    expect(Math.abs(W(SF27.RESUME).parts.c100n.v)).toBeCloseTo(3, 9);
    expect(W(SF27.UNCAL).params.lcr.scale).toBe(1.03);
    const tol = W(SF27.TOL);
    expect(Math.abs(tol.parts.c100n.value / tol.parts.c100n.nominal - 1)).toBeCloseTo(tol.params.tolC, 6);
  });

  it('S07: el montaje heredado se detecta (cable en S) y la preparación lo corrige', () => {
    const w = base({ scenarios: [SF27.MISPLACED] });
    const { W, C, Rn } = io(w);
    h.prepareRoute(W, C, Rn);
    expect(w.lead).toBe('IN');
    expect(Object.values(w.slots).every((x) => x === null)).toBe(true);
  });

  it('S10 con pérdidas: Q baja respecto del ideal', () => {
    expect(qOf(built({ scenarios: [SF27.LOSSY] }))).toBeLessThan(qOf(built({ scenarios: [SF27.IDEAL] })));
  });

  it('S08 componentes alternativos: f₀ predicha y medida siguen al nuevo L·C', () => {
    const { w, nb } = ideal(127, [SF27.ALT]);
    const ec = expectedCalcF27(w, nb);
    expect(rel(ec.f0Pred, 1 / (2 * Math.PI * Math.sqrt(w.parts.l100m.value * w.parts.c100n.value)))).toBeLessThan(0.01);
    expect(ec.f0Pred).toBeLessThan(1600);
  });
});

describe('F27 — seguridad y reanudación', () => {
  it('cortocircuito de la salida: bloquea y anula la seguridad hasta corregir', () => {
    const w = built();
    const { C } = io(w);
    C({ type: 'genPower', on: true });
    C({ type: 'setTip', ch: 'ch1', at: 'none' });
    C({ type: 'setGround', at: 'IN' });
    expect(w.safety.block?.code).toBe('GROUND_SHORT');
    expect(evaluateF27(w, emptyF27Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    C({ type: 'genPower', on: false });
    C({ type: 'setGround', at: 'GND' });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    expect(w.safety.block).toBeNull();
  });

  it('el cierre se rechaza con el generador encendido o un capacitor cargado', () => {
    const w = base({ scenarios: [SF27.RESUME] });
    const { C } = io(w);
    expect(C({ type: 'closeStation' }).ok).toBe(false);
    C({ type: 'acknowledge' });
    const v = ready({ scenarios: [SF27.RESUME] });
    expect(Math.abs(v.parts.c100n.v)).toBeLessThan(0.5);
    expect(h.cmdF27(v, { type: 'closeStation' }).ok).toBe(true);
  });

  it('sin EPP no se opera; la reanudación deja todo apagado y cierra el registro', () => {
    const w = h.worldF27();
    expect(h.cmdF27(w, { type: 'genPower', on: true }).code).toBe('PPE');
    const v = built();
    const { C, Rn } = io(v);
    C({ type: 'setTdiv', s: 0.05 });
    C({ type: 'setTrigger', mode: 'off' });
    C({ type: 'genPower', on: true });
    C({ type: 'armScope' });
    Rn(0.1);
    C({ type: 'dischargeKey', on: true });
    sanitizeOnResumeF27(v);
    expect(v.gen.on).toBe(false);
    expect(v.key).toBe(false);
    expect(v.recording).toBeNull();
    expect(v.scope.armed).toBe(false);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F27World) => JSON.parse(JSON.stringify(x)) as F27World;
    const { w } = h.idealRouteF27(127, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF27(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
