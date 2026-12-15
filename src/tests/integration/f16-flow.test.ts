/**
 * F16 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F16-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F16World } from '../../simulation/f16-world/types';
import type { F16Command } from '../../simulation/f16-world/commands';
import { SF16, energyResidualF16, probeSettledF16 } from '../../simulation/f16-world/world';
import { emptyF16Notebook, type F16Notebook } from '../../practices/practice-f16/notebook';
import { f16StageEvidence } from '../../practices/practice-f16/evidence';
import { practiceF16Machine, f16StageName } from '../../practices/practice-f16/workflow.machine';
import { F16_WEIGHTS, evaluateF16, notebookIssuesF16 } from '../../practices/practice-f16/rubric';
import { SIMULATED_ERRORS_F16, F16_SCENARIOS, errKeyF16 } from '../../practices/practice-f16/error-scenarios';
import { sanitizeOnResumeF16 } from '../../practices/practice-f16/resume';
import { expectedCalcF16, expectedMixF16, expectedCondF16 } from '../../practices/practice-f16/expected-results';
import * as h from '../helpersF16';

const ev = (w: F16World, k: string) => w.evidence[`err:${k}`] ?? 0;
const errsOf = (w: F16World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);
const clone = <T,>(x: T): T => structuredClone(x);

const cache = new Map<string, h.IdealResultF16 & { nb: F16Notebook }>();
function ideal(seed = 116, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const key = `${seed}|${scenarios.join(',')}|${mode ?? ''}`;
  if (!cache.has(key)) {
    const r = h.idealRouteF16(seed, scenarios as never, mode);
    cache.set(key, { ...r, nb: h.fillNotebookF16(r.w, r.ids) });
  }
  const c = cache.get(key)!;
  return { w: clone(c.w), ids: clone(c.ids), nb: clone(c.nb) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F16World) => ({ W: () => w, C: (c: F16Command) => h.cmdF16(w, c), Rn: (s: number) => h.runF16(w, s) });

/** Mundo con EPP, inspección y el montaje de la ruta (sondas en cero, barras trabadas, termopares en cero, fuente calentando). */
function ready(opts: Parameters<typeof h.worldF16>[0] = {}) {
  const w = h.worldF16(opts);
  const { W, C, Rn } = io(w);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  for (const t of h.INSPECT_F16) C({ type: 'inspect', target: t });
  h.prepareRoute(W, C, Rn);
  return w;
}

/** Vaso con 200 mL pesados (tarado con el vaso) de vuelta en la camisa. */
function water(w: F16World, ml = 200) {
  const { W, C, Rn } = io(w);
  C({ type: 'setLid', on: false });
  C({ type: 'moveCup', to: 'balance' });
  h.settleBalance(W, Rn);
  C({ type: 'tareBalance' });
  C({ type: 'fillCylinder', ml });
  C({ type: 'pourCylinder' });
  C({ type: 'moveCup', to: 'jacket' });
}

/** Baño encendido con los dos bloques dentro hasta `c` °C. */
function hotBath(w: F16World, c = 70) {
  const { W, C, Rn } = io(w);
  C({ type: 'setBathSetpoint', c: 80 });
  C({ type: 'hotplatePower', on: true });
  for (const b of ['blockAl', 'blockCu'] as const) {
    C({ type: 'grabBlock', id: b, tool: 'tongs' });
    C({ type: 'placeBlock', id: b, place: 'bath' });
  }
  h.runUntil(W, Rn, () => W().blocks.blockAl.T > c, 1500, 5);
}

/** Barra lista para registrar: termopares a 5, 12 y 20 cm, intervalo 1 s y fuente caliente (sin acoplar). */
function condReady(w: F16World, bar: 'barAl' | 'barCu' = 'barAl') {
  const { W, C, Rn } = io(w);
  C({ type: 'setInterval', s: 1 });
  h.TCS_F16.forEach((tc, i) => C({ type: 'clipTc', id: tc, bar, xCm: [5, 12, 20][i] }));
  C({ type: 'sourcePower', on: true });
  h.runUntil(W, Rn, () => W().source.T > 79.4, 400, 2);
}
function record(w: F16World, bar: 'barAl' | 'barCu' = 'barAl', s = 120) {
  const { C, Rn } = io(w);
  C({ type: 'startRecording' });
  Rn(1);
  C({ type: 'coupleSource', bar, end: 'metal' });
  Rn(s);
  C({ type: 'stopRecording' });
}

describe('F16 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f16StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF16Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f16StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f16StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF16(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF16(w, nb);
    expect(Object.values(F16_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'analysis')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = h.worldF16();
    const actor = createActor(practiceF16Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f16StageEvidence(w, emptyF16Notebook()) });
    expect(f16StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024])('semilla %i: C_cal, c del Al y del Cu y el retardo salen del modelo', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF16(w, nb);
    expect(rel(ec.Ccal, w.params.cup.m * w.params.cup.c)).toBeLessThan(0.01);
    // Realista: el bloque pierde calor en el traslado y el calorímetro fuga un poco → c medido algo menor que el real.
    expect(rel(ec.cAl, w.blocks.blockAl.c)).toBeLessThan(0.04);
    expect(rel(ec.cCu, w.blocks.blockCu.c)).toBeLessThan(0.06);
    expect(Math.abs(ec.cAl - ec.cCu - (w.blocks.blockAl.c - w.blocks.blockCu.c))).toBeLessThan(50);
    expect(ec.qLoss).toBeGreaterThan(0);
    // El cobre conduce mejor: el calor llega antes a T3.
    expect(ec.delayRatio).toBeGreaterThan(1.1);
    expect(ec.qCu).toBeGreaterThan(ec.qAl);
  });

  it('modo curricular: sin fugas el balance cierra casi en cero y c coincide con el del bloque', () => {
    const { w, nb } = ideal(116, [], 'CURRICULAR');
    const ec = expectedCalcF16(w, nb);
    expect(rel(ec.cAl, w.blocks.blockAl.c)).toBeLessThan(0.015);
    expect(rel(ec.cCu, w.blocks.blockCu.c)).toBeLessThan(0.02);
    const qAl = expectedMixF16(w, nb, nb.mixRows[0]);
    expect(Math.abs(ec.qLoss)).toBeLessThan(Math.abs(qAl.dTw) * 1000 * 0.05);
  });

  it('cierra el libro de energía en toda la ruta', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(116, [], mode);
      expect(Math.abs(energyResidualF16(w))).toBeLessThan(1e-3);
      expect(w.energy.qIn).toBeGreaterThan(1e4);
    }
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F16World; nb?: F16Notebook };

/** Libreta ideal con un cambio. */
const nbFix = (edit: (nb: F16Notebook, w: F16World, ids: h.RouteIdsF16) => void): Fixture => () => {
  const { w, nb, ids } = ideal();
  edit(nb, w, ids);
  return { w, nb };
};

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    C({ type: 'setLid', on: false });
    C({ type: 'moveCup', to: 'balance' });
    h.settleBalance(W, Rn);
    C({ type: 'fillCylinder', ml: 200 });
    C({ type: 'pourCylinder' });
    h.settleBalance(W, Rn);
    C({ type: 'readMass' });
    return { w };
  },
  E02: () => {
    const w = ready();
    water(w);
    const { C, Rn } = io(w);
    C({ type: 'grabBlock', id: 'blockAl', tool: 'tongs' });
    C({ type: 'placeBlock', id: 'blockAl', place: 'cal' });
    Rn(8);
    return { w };
  },
  E03: () => {
    const w = ready();
    const { C, Rn } = io(w);
    hotBath(w);
    C({ type: 'grabBlock', id: 'blockAl', tool: 'tongs' });
    C({ type: 'placeBlock', id: 'blockAl', place: 'rack' });
    Rn(30);
    C({ type: 'grabBlock', id: 'blockAl', tool: 'tongs' });
    C({ type: 'placeBlock', id: 'blockAl', place: 'bath' });
    C({ type: 'placeProbe', id: 'probe2', place: 'bath' });
    Rn(8);
    C({ type: 'readProbe', id: 'probe2' });
    return { w };
  },
  E04: () => {
    const w = ready();
    hotBath(w);
    h.cmdF16(w, { type: 'grabBlock', id: 'blockAl', tool: 'hand' });
    expect(w.safety.block?.code).toBe('BURN');
    return { w };
  },
  E05: () => {
    const w = ready();
    water(w);
    hotBath(w);
    const { C, Rn } = io(w);
    C({ type: 'grabBlock', id: 'blockAl', tool: 'tongs' });
    Rn(12);
    C({ type: 'placeBlock', id: 'blockAl', place: 'cal' });
    return { w };
  },
  E06: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'setLid', on: false });
    C({ type: 'grabBlock', id: 'blockAl', tool: 'tongs' });
    C({ type: 'placeBlock', id: 'blockAl', place: 'cal' });
    return { w };
  },
  E07: () => {
    const w = ready();
    water(w);
    hotBath(w);
    const { C, Rn } = io(w);
    C({ type: 'setProbeRange', id: 'probe1', range: 'low' });
    C({ type: 'placeProbe', id: 'probe1', place: 'cal' });
    C({ type: 'grabBlock', id: 'blockAl', tool: 'tongs' });
    C({ type: 'placeBlock', id: 'blockAl', place: 'cal' });
    C({ type: 'setLid', on: true });
    Rn(20);
    C({ type: 'readProbe', id: 'probe1' });
    return { w };
  },
  E08: () => {
    const w = ready();
    water(w);
    const { C, Rn } = io(w);
    C({ type: 'setProbeRange', id: 'probe1', range: 'low' });
    C({ type: 'placeProbe', id: 'probe1', place: 'cal' });
    C({ type: 'setProbeTip', id: 'probe1', cm: 7 });
    Rn(15);
    C({ type: 'readProbe', id: 'probe1' });
    return { w };
  },
  E09: nbFix((nb, w) => {
    const e = expectedMixF16(w, nb, nb.mixRows[0]);
    nb.mixRows[0].dTw = String(e.dTw + 273.15);
  }),
  E10: nbFix((nb, w) => {
    nb.mixRows[0].teqPred = expectedMixF16(w, nb, nb.mixRows[0]).teqPredOther.toFixed(3);
  }),
  E11: nbFix((nb) => {
    nb.calib.Ccal = '0';
  }),
  E12: nbFix((nb) => {
    nb.mcq2 = 'perfect';
  }),
  E13: () => {
    const w = ready();
    water(w, 200);
    const { C } = io(w);
    C({ type: 'fillCylinder', ml: 100 });
    C({ type: 'pourCylinder' });
    return { w };
  },
  E14: () => {
    const w = ready();
    condReady(w, 'barAl');
    h.cmdF16(w, { type: 'clipTc', id: 'tc3', bar: 'barCu', xCm: 20 });
    record(w, 'barAl');
    h.cmdF16(w, { type: 'sourcePower', on: false });
    h.cmdF16(w, { type: 'readDelay', channel: 'tc3' });
    return { w };
  },
  E15: nbFix((nb) => {
    nb.condRows[0].dx = String(Number(nb.condRows[0].dx.replace(',', '.')) * 1.5);
  }),
  E16: () => {
    const w = ready();
    h.cmdF16(w, { type: 'coupleSource', bar: 'barAl', end: 'plastic' });
    h.runF16(w, 5);
    return { w };
  },
  E17: () => {
    const w = ready();
    water(w);
    hotBath(w);
    const { C, Rn } = io(w);
    C({ type: 'setProbeRange', id: 'probe1', range: 'low' });
    C({ type: 'placeProbe', id: 'probe1', place: 'cal' });
    Rn(10);
    C({ type: 'grabBlock', id: 'blockAl', tool: 'tongs' });
    C({ type: 'placeBlock', id: 'blockAl', place: 'cal' });
    C({ type: 'setLid', on: true });
    C({ type: 'stir', strokes: 6 });
    Rn(2);
    C({ type: 'readProbe', id: 'probe1' });
    return { w };
  },
  E18: nbFix((nb) => {
    nb.mcq1 = 'coldToHot';
  }),
  E19: nbFix((nb) => {
    nb.mcq3 = 'destroyed';
  }),
  E20: () => {
    const w = ready();
    condReady(w);
    record(w, 'barAl', 30);
    h.runF16(w, 100);
    return { w };
  },
  E21: () => {
    const w = h.worldF16();
    const { C, Rn } = io(w);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    C({ type: 'connectProbe', id: 'probe1', on: true });
    C({ type: 'placeProbe', id: 'probe1', place: 'ice' });
    Rn(20);
    C({ type: 'readProbe', id: 'probe1' });
    return { w };
  },
  E22: () => {
    const w = ready();
    hotBath(w, 60);
    const { C, Rn } = io(w);
    C({ type: 'setProbeRange', id: 'probe2', range: 'low' });
    C({ type: 'placeProbe', id: 'probe2', place: 'bath' });
    Rn(20);
    C({ type: 'readProbe', id: 'probe2' });
    return { w };
  },
  E23: () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'connectProbe', id: 'probe1', on: false });
    C({ type: 'readProbe', id: 'probe1' });
    return { w };
  },
  E24: () => {
    const w = ready();
    condReady(w);
    h.cmdF16(w, { type: 'setInterval', s: 10 });
    h.cmdF16(w, { type: 'startRecording' });
    return { w };
  },
  E25: () => {
    const w = ready();
    condReady(w);
    h.cmdF16(w, { type: 'clipTc', id: 'tc3', bar: 'barAl', xCm: 28.5 });
    record(w);
    h.cmdF16(w, { type: 'sourcePower', on: false });
    h.cmdF16(w, { type: 'readBarTemp', channel: 'tc3' });
    return { w };
  },
  E26: () => {
    const w = ready();
    condReady(w);
    h.cmdF16(w, { type: 'tiltTc', id: 'tc2', deg: 20 });
    record(w);
    h.cmdF16(w, { type: 'sourcePower', on: false });
    h.cmdF16(w, { type: 'readBarTemp', channel: 'tc2' });
    return { w };
  },
  E27: () => {
    const w = ready();
    h.runF16(w, 5);
    h.cmdF16(w, { type: 'readProbe', id: 'probe1' });
    return { w };
  },
  E28: () => {
    const w = ready();
    h.cmdF16(w, { type: 'lockStand', bar: 'barAl', on: false });
    condReady(w);
    record(w);
    h.cmdF16(w, { type: 'sourcePower', on: false });
    h.cmdF16(w, { type: 'readDelay', channel: 'tc1' });
    return { w };
  },
  E29: () => {
    const w = ready();
    h.cmdF16(w, { type: 'readThermometer', viewDeg: 30 });
    return { w };
  },
  E30: () => {
    const w = ready();
    hotBath(w, 50);
    h.cmdF16(w, { type: 'placeProbe', id: 'probe2', place: 'bath' });
    h.runF16(w, 1);
    h.cmdF16(w, { type: 'readProbe', id: 'probe2' });
    return { w };
  },
  E31: nbFix((nb) => {
    nb.mixRows[0].mmId = null;
  }),
  E32: () => {
    const w = ready();
    condReady(w);
    h.cmdF16(w, { type: 'startRecording' });
    h.runF16(w, 3);
    h.cmdF16(w, { type: 'setInterval', s: 2 });
    return { w };
  },
  E33: nbFix((nb, _w, ids) => {
    nb.mixRows[0].teqId = ids.teq[1];
  }),
  E34: nbFix((nb) => {
    nb.setup.cWater.value = '4,186';
  }),
  E35: nbFix((nb, w) => {
    nb.mixRows[0].c = expectedMixF16(w, nb, nb.mixRows[0]).cRounded.toFixed(3);
  }),
  E36: nbFix((nb, w) => {
    nb.mixRows[0].dTw = String(-expectedMixF16(w, nb, nb.mixRows[0]).dTw);
  }),
  E37: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    const ids = h.emptyRouteIdsF16();
    h.calibrateRoute(W, C, Rn, ids);
    h.mixRoute(W, C, Rn, ids, 'al', 0);
    const nb = h.fillNotebookF16(w, ids);
    return { w, nb };
  },
  E38: nbFix((nb) => {
    nb.calc.cAl.uncertainty = '0,01';
  }),
  E39: () => {
    const w = ready();
    water(w);
    const { C } = io(w);
    C({ type: 'grabBlock', id: 'blockAl', tool: 'tongs' });
    C({ type: 'placeBlock', id: 'blockAl', place: 'cal', dropCm: 10 });
    return { w };
  },
  E40: () => {
    const w = ready();
    condReady(w);
    h.cmdF16(w, { type: 'coupleSource', bar: 'barAl', end: 'metal' });
    h.runF16(w, 2);
    expect(h.cmdF16(w, { type: 'coupleSource', bar: null }).ok).toBe(false);
    return { w };
  },
};

describe('F16 — catálogo de 40 errores', () => {
  it('tiene 40 errores, 20 experimentales y 20 de instrumentación, con fixture', () => {
    expect(SIMULATED_ERRORS_F16).toHaveLength(40);
    expect(SIMULATED_ERRORS_F16.filter((e) => e.group === 'EXPERIMENTAL')).toHaveLength(20);
    for (const e of SIMULATED_ERRORS_F16) expect(FIXTURES[errKeyF16(e)], e.id).toBeTypeOf('function');
  });

  it.each(SIMULATED_ERRORS_F16.map((e) => [errKeyF16(e), e.evidenceKey] as const))('%s se detecta (%s)', (k, evidence) => {
    const { w, nb } = FIXTURES[k]();
    if (evidence.startsWith('err:')) expect(ev(w, k), k).toBeGreaterThan(0);
    else expect(notebookIssuesF16(w, nb ?? emptyF16Notebook()), k).toContain(`nb:${k}`);
  });

  it('un error de libreta baja la nota del componente que corresponde', () => {
    const base = ideal();
    const before = evaluateF16(base.w, base.nb);
    const { w, nb } = FIXTURES.E11();
    const after = evaluateF16(w, nb!);
    const comp = (e: typeof before, id: string) => e.components.find((c) => c.id === id)!.score;
    expect(comp(after, 'modelling')).toBeLessThan(comp(before, 'modelling'));
  });

  it('la quemadura anula el componente de seguridad', () => {
    const { w } = FIXTURES.E04();
    const e = evaluateF16(w, emptyF16Notebook());
    expect(e.components.find((c) => c.id === 'safety')!.score).toBe(0);
  });
});

// ─────────────────────────── 12 escenarios ───────────────────────────

describe('F16 — escenarios docentes', () => {
  it('hay 12 escenarios con identificador F16-Sxx', () => {
    expect(F16_SCENARIOS).toHaveLength(12);
    for (const s of F16_SCENARIOS) expect(s).toMatch(/^F16-S\d\d_/);
  });

  it('S01 calorímetro adiabático: el balance casi cierra; S02 vaso pesado: C_cal mayor', () => {
    const a = ideal(116, [SF16.IDEAL_CAL]);
    const b = ideal(116, [SF16.HEAVY_CUP]);
    const base = ideal();
    expect(errsOf(a.w)).toEqual([]);
    expect(Math.abs(expectedCalcF16(a.w, a.nb).qLoss)).toBeLessThan(Math.abs(expectedCalcF16(base.w, base.nb).qLoss) * 0.5);
    expect(expectedCalcF16(b.w, b.nb).Ccal).toBeGreaterThan(expectedCalcF16(base.w, base.nb).Ccal * 2);
  });

  it('S03 tapa que pierde: más calor no recuperado', () => {
    const a = ideal(116, [SF16.LID_LOSS]);
    const base = ideal();
    expect(expectedCalcF16(a.w, a.nb).qLoss).toBeGreaterThan(expectedCalcF16(base.w, base.nb).qLoss * 1.5);
  });

  it('S04 agua fría, S05 metal caliente y S10 aire caliente cambian las temperaturas de partida', () => {
    expect(h.worldF16({ scenarios: [SF16.COLD_WATER] }).jugC).toBe(10);
    const hot = h.worldF16({ scenarios: [SF16.HOT_METAL] });
    expect(hot.bath.on).toBe(true);
    expect(hot.bath.T).toBeGreaterThan(85);
    const air = h.worldF16({ scenarios: [SF16.HOT_AIR] });
    expect(air.blocks.blockAl.T).toBe(35);
  });

  it('S06 y S07: la fuente empieza acoplada a una barra', () => {
    expect(h.worldF16({ scenarios: [SF16.CU_BAR] }).source.bar).toBe('barCu');
    expect(h.worldF16({ scenarios: [SF16.AL_BAR] }).source.bar).toBe('barAl');
  });

  it('S08 sonda poco profunda: la sonda 1 mide aire en el vaso con la punta por defecto', () => {
    const w = ready({ scenarios: [SF16.SHALLOW_PROBE] });
    water(w);
    h.cmdF16(w, { type: 'setProbeRange', id: 'probe1', range: 'low' });
    h.cmdF16(w, { type: 'placeProbe', id: 'probe1', place: 'cal' });
    h.runF16(w, 15);
    const r = h.readingOfF16(w, h.cmdF16(w, { type: 'readProbe', id: 'probe1' }));
    expect(r.qualityFlags).toContain('IN_AIR');
  });

  it('S09 agitación deficiente: el agua tarda más en igualarse', () => {
    const mix = (scenarios: string[]) => {
      const w = ready({ scenarios: scenarios as never });
      water(w);
      hotBath(w);
      h.cmdF16(w, { type: 'grabBlock', id: 'blockAl', tool: 'tongs' });
      h.cmdF16(w, { type: 'placeBlock', id: 'blockAl', place: 'cal' });
      h.cmdF16(w, { type: 'setLid', on: true });
      h.cmdF16(w, { type: 'stir', strokes: 6 });
      h.runF16(w, 10);
      return Math.abs(w.cup.Tup - w.cup.Tlow);
    };
    expect(mix([SF16.POOR_STIR])).toBeGreaterThan(mix([]));
  });

  it('S11 termopar corrido: sin el cero, T2 lee más de 1 °C distinto con la barra fría; con el cero, no', () => {
    const spread = (zero: boolean) => {
      const w = h.worldF16({ scenarios: [SF16.TC_OFFSET] });
      const { C, Rn } = io(w);
      for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
      C({ type: 'startWork' });
      h.TCS_F16.forEach((tc, i) => {
        C({ type: 'connectTc', id: tc, on: true });
        C({ type: 'clipTc', id: tc, bar: 'barAl', xCm: [5, 12, 20][i] });
      });
      if (zero) C({ type: 'zeroTcs' });
      C({ type: 'setInterval', s: 1 });
      C({ type: 'startRecording' });
      Rn(5);
      C({ type: 'stopRecording' });
      const T = (c: 'tc1' | 'tc2') => h.readingOfF16(w, C({ type: 'readBarTemp', channel: c })).value;
      return Math.abs(T('tc2') - T('tc1'));
    };
    expect(spread(false)).toBeGreaterThan(1);
    expect(spread(true)).toBeLessThan(0.3);
  });

  it('S12 mal contacto: el calor llega más tarde a T3', () => {
    const delay = (scenarios: string[]) => {
      const w = ready({ scenarios: scenarios as never });
      condReady(w);
      record(w, 'barAl', 200);
      h.cmdF16(w, { type: 'sourcePower', on: false });
      return h.readingOfF16(w, h.cmdF16(w, { type: 'readDelay', channel: 'tc2' })).value;
    };
    expect(delay([SF16.POOR_CONTACT])).toBeGreaterThan(delay([]) * 1.3);
  });
});

// ─────────────────────────── seguridad y reanudación ───────────────────────────

describe('F16 — seguridad y reanudación', () => {
  it('sin EPP no se empieza y queda registrado cada faltante', () => {
    const w = h.worldF16();
    h.cmdF16(w, { type: 'equipPpe', item: 'coat', on: true });
    expect(h.cmdF16(w, { type: 'startWork' }).code).toBe('PPE_MISSING');
    expect(w.evidence['err:ppe_goggles']).toBe(1);
    expect(w.evidence['err:hair_untied']).toBe(1);
  });

  it('con la quemadura pendiente no se puede encender la plancha ni la fuente', () => {
    const { w } = FIXTURES.E04();
    expect(h.cmdF16(w, { type: 'sourcePower', on: true }).code).toBe('BLOCKED');
    h.cmdF16(w, { type: 'acknowledge' });
    expect(w.safety.block).toBeNull();
  });

  it('cerrar el puesto con la plancha encendida es E40', () => {
    const w = ready();
    h.cmdF16(w, { type: 'hotplatePower', on: true });
    h.cmdF16(w, { type: 'placeProbe', id: 'probe1', place: 'rack' });
    h.cmdF16(w, { type: 'placeProbe', id: 'probe2', place: 'rack' });
    h.cmdF16(w, { type: 'closeStation' });
    expect(ev(w, 'E40')).toBeGreaterThan(0);
  });

  it('al reanudar se apagan plancha y fuente, se cierra el registro y el bloque en la mano vuelve al estante', () => {
    const w = ready();
    condReady(w);
    h.cmdF16(w, { type: 'startRecording' });
    h.cmdF16(w, { type: 'grabBlock', id: 'blockCu', tool: 'tongs' });
    sanitizeOnResumeF16(w);
    expect(w.source.on).toBe(false);
    expect(w.recording).toBeNull();
    expect(w.holding).toBeNull();
    expect(w.blocks.blockCu.place).toBe('rack');
  });

  it('la ruta ideal con una reanudación a mitad sigue sin errores', () => {
    const r = h.idealRouteF16(116, [], undefined, undefined, (w) => {
      const c = structuredClone(w);
      sanitizeOnResumeF16(c);
      return c;
    });
    expect(errsOf(r.w)).toEqual([]);
    expect(probeSettledF16(r.w, 'probe1')).toBeTypeOf('boolean');
    const nb = h.fillNotebookF16(r.w, r.ids);
    expect(expectedCondF16(r.w, nb, nb.condRows[1]).delay).toBeGreaterThan(0);
  });
});
