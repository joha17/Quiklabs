/**
 * F29 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 46 errores
 * F29-E01…E46 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F29World } from '../../simulation/f29-world/types';
import type { F29Command } from '../../simulation/f29-world/commands';
import { SF29 } from '../../simulation/f29-world/world';
import { conservedTotalsF29 } from '../../simulation/f29-world/conservation';
import { emptyF29Notebook, type F29Notebook } from '../../practices/practice-f29/notebook';
import { f29StageEvidence } from '../../practices/practice-f29/evidence';
import { practiceF29Machine, f29StageName } from '../../practices/practice-f29/workflow.machine';
import { F29_WEIGHTS, evaluateF29, notebookIssuesF29 } from '../../practices/practice-f29/rubric';
import { SIMULATED_ERRORS_F29, F29_SCENARIOS, errKeyF29 } from '../../practices/practice-f29/error-scenarios';
import { sanitizeOnResumeF29 } from '../../practices/practice-f29/resume';
import { expectedCalcF29 } from '../../practices/practice-f29/expected-results';
import esF29 from '../../locales/es/practiceF29.json';
import * as h from '../helpersF29';

const ev = (w: F29World, k: string) => w.evidence[`err:${k}`] ?? 0;
const errsOf = (w: F29World) => Object.keys(w.evidence).filter((k) => k.startsWith('err:') && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 129, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF29(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF29(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F29World) => ({ W: () => w, C: (c: F29Command) => h.cmdF29(w, c), Rn: (s: number) => h.runF29(w, s) });

describe('F29 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores', () => {
    const { w, nb } = ideal();
    const flags = f29StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF29Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f29StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f29StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF29(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF29(w, nb);
    expect(Object.values(F29_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'notebook')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.9);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF29Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f29StageEvidence(w, h.fillNotebookF29(w, h.emptyRouteIdsF29())) });
    expect(f29StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([7, 2024, 99991])('semilla %i: n, θc y f medidos coinciden con el lote', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF29(w, nb);
    expect(rel(ec.n, h.trueIndexF29(w, 'green'))).toBeLessThan(0.01);
    expect(Math.abs(ec.thetaC - h.criticalTrueF29(w, 'green'))).toBeLessThan(0.8);
    expect(rel(ec.f, w.truth.Rconcave / 2)).toBeLessThan(0.02);
    expect(ec.diConvex).toBeLessThan(0);
    expect(ec.loss).toBeGreaterThan(0.01);
    expect(Math.abs(ec.devRefl)).toBeLessThan(1);
  });

  it('modo curricular: n = 1,500 y f = 15 cm', () => {
    const { w, nb } = ideal(129, [], 'CURRICULAR');
    const ec = expectedCalcF29(w, nb);
    expect(Math.abs(ec.n - 1.5)).toBeLessThan(0.01);
    expect(Math.abs(ec.f - 15)).toBeLessThan(0.2);
  });

  it('conserva las piezas ópticas', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w } = ideal(129, [], mode);
      expect(conservedTotalsF29(w).pieces).toBe(w.initialTotals.pieces);
    }
  });
});

// ─────────────────────────── 46 errores ───────────────────────────

type Fixture = () => { w: F29World; nb?: F29Notebook; check?: (w: F29World, nb?: F29Notebook) => void };

function base(opts: Parameters<typeof h.worldF29>[0] = {}) {
  const w = h.worldF29(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF29(w, { type: 'equipPpe', item, on: true });
  h.cmdF29(w, { type: 'startWork' });
  return w;
}

/** Mesa alineada como la ruta: verde, rendija simple, disco trabado en 0°, fotómetro en cero y la fuente encendida. */
function aligned(opts: Parameters<typeof h.worldF29>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.alignRoute(W, C, Rn, h.emptyRouteIdsF29());
  return w;
}

/** Elemento montado (centrado, alineado y atornillado) con el disco trabado en `phi`. */
function withElement(item: 'mirror' | 'block', phi = 30, opts: Parameters<typeof h.worldF29>[0] = {}) {
  const w = aligned(opts);
  const { W, C, Rn } = io(w);
  h.mountElement(W, C, item);
  h.turnTo(W, C, phi);
  Rn(2);
  return w;
}

/** Banco con el cóncavo, diafragma pequeño, carros trabados y el objeto encendido a `d` cm del polo. */
function bench(d = 40, opts: Parameters<typeof h.worldF29>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  C({ type: 'mountMirror', which: 'concave' });
  C({ type: 'setAperture', size: 'small' });
  C({ type: 'clampCarriage', id: 'mirror', on: true });
  const pole = h.poleSF29(w);
  h.slide(W, C, Rn, 'screen', pole + 20);
  h.slide(W, C, Rn, 'object', pole + d);
  C({ type: 'objectLamp', on: true });
  h.slide(W, C, Rn, 'screen', h.bestFocusF29(w).s);
  for (const id of ['object', 'screen'] as const) C({ type: 'clampCarriage', id, on: true });
  Rn(3);
  return w;
}

const nbWith = (mut: (nb: F29Notebook, w: F29World, ids: h.RouteIdsF29) => void, seed = 129, scenarios: string[] = []) => {
  const { w, nb, ids } = ideal(seed, scenarios);
  mut(nb, w, ids);
  return { w, nb };
};

const flagOf = (w: F29World, r: { id?: string }) => w.readings[r.id!].qualityFlags;

const FIXTURES: Record<string, Fixture> = {
  E01: () => {
    const w = aligned();
    h.cmdF29(w, { type: 'detectorPower', on: false });
    const r = h.cmdF29(w, { type: 'readIntensity' });
    return { w, check: () => expect(Number.isNaN(w.readings[r.id!].value)).toBe(true) };
  },
  E02: () => {
    const w = aligned();
    h.cmdF29(w, { type: 'connectDetector', on: false });
    const r = h.cmdF29(w, { type: 'readIntensity' });
    return { w, check: () => expect(w.readings[r.id!].valid).toBe(false) };
  },
  E03: () => {
    // Cero con el haz entrando por la ventana: el haz queda restado de todo.
    const w = aligned();
    h.cmdF29(w, { type: 'zeroDetector' });
    h.runF29(w, 2);
    const r = h.cmdF29(w, { type: 'readIntensity' });
    return { w, check: () => expect(Math.abs(w.readings[r.id!].value)).toBeLessThan(20) };
  },
  E04: () => {
    const w = aligned();
    h.cmdF29(w, { type: 'flipDetector' });
    h.runF29(w, 2);
    const r = h.cmdF29(w, { type: 'readIntensity' });
    return { w, check: () => expect(w.readings[r.id!].value).toBeLessThan(50) };
  },
  E05: () => {
    const w = aligned();
    const { C, Rn } = io(w);
    C({ type: 'lampPower', on: false });
    C({ type: 'setRange', range: 'low' });
    Rn(2);
    C({ type: 'zeroDetector' });
    C({ type: 'lampPower', on: true });
    Rn(2);
    const r = C({ type: 'readIntensity' });
    return { w, check: () => expect(flagOf(w, r)).toContain('CLIPPED') };
  },
  E06: () => {
    const w = withElement('mirror');
    h.cmdF29(w, { type: 'lockPlatform', on: false });
    const r = h.cmdF29(w, { type: 'readAngle', beam: 'reflected', ref: 'normal', viewDeg: 0 });
    return { w, check: () => expect(flagOf(w, r)).toContain('UNLOCKED') };
  },
  E07: () => {
    const w = aligned();
    h.cmdF29(w, { type: 'setRange', range: 'low' });
    h.runF29(w, 2);
    const r = h.cmdF29(w, { type: 'readIntensity' });
    return { w, check: () => expect(flagOf(w, r)).toContain('RANGE_AFTER_ZERO') };
  },
  E08: () => nbWith((nb) => (nb.calc.f.unit = '')),
  E09: () => nbWith((nb) => (nb.setup.lambda.value = '0,532')),
  E10: () => nbWith((nb) => {
    nb.refrRows[2] = { iId: null, tId: null, thetaI: '', thetaT: '', n: '' };
  }),
  E11: () => nbWith((nb, _w, ids) => {
    nb.reflRows[0].rId = ids.reflR[1];
    nb.reflRows[1].rId = ids.reflR[0];
  }),
  E12: () => nbWith((nb, _w, ids) => (nb.reflRows[1].iId = ids.reflI[0])),
  E13: () => {
    const w = base();
    const { C } = io(w);
    C({ type: 'setPose', id: 'mirror01', pose: { x: 205, y: 10, z: 12, rotationRad: 0 }, support: 'hand' });
    C({ type: 'setPose', id: 'mirror01', pose: { x: 205, y: 10, z: 12, rotationRad: 0 }, support: 'bench' });
    return { w, check: () => {
      expect(w.damaged.mirror01).toBe(true);
      expect(evaluateF29(w, emptyF29Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    } };
  },
  E14: () => {
    const w = aligned();
    const r = h.cmdF29(w, { type: 'rotatePlatform', deg: 20 });
    return { w, check: () => {
      expect(r.ok).toBe(false);
      expect(w.platform.angleDeg).toBe(0);
    } };
  },
  E15: () => {
    const w = base();
    const r = h.cmdF29(w, { type: 'setPose', id: 'block01', pose: { x: 220, y: 10, z: -3, rotationRad: 0 }, support: 'hand' });
    return { w, check: () => expect(r.code).toBe('BELOW_BENCH') };
  },
  E16: () => {
    const w = withElement('block');
    const r = h.cmdF29(w, { type: 'placeElement', item: 'mirror', on: true });
    return { w, check: () => {
      expect(r.code).toBe('SEAT_TAKEN');
      expect(w.platform.item).toBe('block');
    } };
  },
  E17: () => {
    const w = base();
    h.cmdF29(w, { type: 'moveCarriage', id: 'object', cm: 120 });
    return { w, check: () => expect(w.bench.vibUntil).toBeGreaterThan(w.timeS) };
  },
  E18: () => {
    const w = aligned();
    h.cmdF29(w, { type: 'setFilter', filter: 'red' });
    return { w };
  },
  E19: () => {
    const w = aligned();
    const r = h.cmdF29(w, { type: 'closeStation' });
    return { w, check: () => expect(r.ok).toBe(false) };
  },
  E20: () => nbWith((nb) => {
    nb.reflRows[0].iId = null;
    nb.reflRows[0].thetaI = '20';
  }),
  E21: () => {
    const w = withElement('mirror', 30);
    const r = h.cmdF29(w, { type: 'readAngle', beam: 'reflected', ref: 'surface', viewDeg: 0 });
    return { w, check: () => expect(w.readings[r.id!].value).toBeCloseTo(60, 0) };
  },
  E22: () => {
    const w = withElement('mirror', 30);
    const { C, Rn } = io(w);
    C({ type: 'screwElement', on: false });
    C({ type: 'rotateElement', deg: 3 });
    C({ type: 'screwElement', on: true });
    Rn(2);
    const r = C({ type: 'readAngle', beam: 'reflected', ref: 'normal', viewDeg: 0 });
    return { w, check: () => expect(Math.abs(w.readings[r.id!].value - 30)).toBeGreaterThan(3) };
  },
  E23: () => {
    const w = withElement('mirror', 20);
    h.cmdF29(w, { type: 'moveDetector', deg: 0 });
    h.runF29(w, 2);
    const r = h.cmdF29(w, { type: 'readIntensity' });
    return { w, check: () => expect(w.readings[r.id!].value).toBeLessThan(20) };
  },
  E24: () => nbWith((nb, _w, ids) => (nb.refrRows[0].tId = ids.reflR[0])),
  E25: () => {
    const w = withElement('block', 0);
    const { W, C } = io(w);
    C({ type: 'screwElement', on: false });
    C({ type: 'flipBlock', orient: 'curved' });
    C({ type: 'screwElement', on: true });
    h.turnTo(W, C, 55);
    h.runF29(w, 2);
    const r = C({ type: 'readAngle', beam: 'refracted', ref: 'normal', viewDeg: 0 });
    return { w, check: () => expect(w.readings[r.id!].valid).toBe(false) };
  },
  E26: () => {
    const w = bench(40);
    const { C, Rn } = io(w);
    C({ type: 'objectLamp', on: false });
    C({ type: 'mountMirror', which: 'none' });
    C({ type: 'mountMirror', which: 'convex' });
    C({ type: 'objectLamp', on: true });
    Rn(3);
    const r = C({ type: 'readImage' });
    return { w, check: () => expect(Number.isNaN(w.readings[r.id!].value)).toBe(true) };
  },
  E27: () => {
    const w = bench(40);
    h.cmdF29(w, { type: 'setAperture', size: 'large' });
    h.runF29(w, 3);
    const r = h.cmdF29(w, { type: 'readImage' });
    return { w, check: () => expect(flagOf(w, r)).toContain('LARGE_APERTURE') };
  },
  E28: () => {
    const { w, nb } = ideal();
    // El crítico se vuelve a medir con el filtro rojo y se usa en la libreta (la refracción fue con verde).
    const { W, C, Rn } = io(w);
    C({ type: 'lampPower', on: false });
    C({ type: 'setFilter', filter: 'red' });
    C({ type: 'detectorPower', on: true });
    h.mountElement(W, C, 'block');
    C({ type: 'screwElement', on: false });
    C({ type: 'flipBlock', orient: 'curved' });
    C({ type: 'screwElement', on: true });
    C({ type: 'lampPower', on: true });
    let phi = 30;
    h.turnTo(W, C, phi);
    while (phi < 60 && !h.traceF29(w).tir) h.turnTo(W, C, (phi += 0.5));
    Rn(2);
    nb.critical.cId = C({ type: 'readCritical', viewDeg: 0 }).id!;
    return { w, nb };
  },
  E29: () => {
    const w = base();
    const r = h.cmdF29(w, { type: 'mountMirror', which: 'lens' });
    return { w, check: () => {
      expect(w.bench.mounted).toBe('none');
      expect(r.ok).toBe(false);
    } };
  },
  E30: () => {
    const w = withElement('mirror', 30);
    const r = h.cmdF29(w, { type: 'readAngle', beam: 'reflected', ref: 'normal', viewDeg: 30 });
    return { w, check: () => expect(flagOf(w, r)).toContain('PARALLAX') };
  },
  E31: () => {
    const w = aligned({ scenarios: [SF29.MISALIGNED] });
    const { W, C, Rn } = io(w);
    C({ type: 'placeElement', item: 'block', on: true });
    C({ type: 'screwElement', on: true });
    h.turnTo(W, C, 30);
    Rn(2);
    const r = C({ type: 'readAngle', beam: 'refracted', ref: 'normal', viewDeg: 0 });
    return { w, check: () => expect(flagOf(w, r)).toContain('OFF_CENTER') };
  },
  E32: () => {
    const w = base();
    h.cmdF29(w, { type: 'moveCarriage', id: 'screen', cm: 15 });
    h.cmdF29(w, { type: 'moveCarriage', id: 'screen', cm: 5 });
    return { w, check: () => expect(w.bench.carriages.screen.s).toBeGreaterThan(w.bench.carriages.mirror.s + 4) };
  },
  E33: () => {
    const w = aligned();
    h.cmdF29(w, { type: 'setPose', id: 'lamp01', pose: { x: 124, y: 30, z: 8, rotationRad: 0 }, support: 'hand' });
    return { w, check: () => {
      expect(w.lamp.interlocked).toBe(true);
      expect(w.safety.block?.code).toBe('EYE_HAZARD');
      expect(h.cmdF29(w, { type: 'readAngle', beam: 'incident', ref: 'normal', viewDeg: 0 }).code).toBe('BLOCKED');
    } };
  },
  E34: () => nbWith((nb) => (nb.calc.diConvex.value = nb.calc.diConvex.value.replace('−', '').replace('-', ''))),
  E35: () => nbWith((nb, w) => {
    const r = nb.mirrorRows[0];
    const o = w.readings[r.oId!].value;
    const m = w.readings[r.mId!].value;
    r.dObj = (o - m).toFixed(1).replace('.', ',');
  }),
  E36: () => nbWith((nb) => (nb.mcq1 = 'none')),
  E37: () => {
    const w = aligned();
    h.cmdF29(w, { type: 'moveDetector', deg: 180 });
    h.runF29(w, 2);
    const r = h.cmdF29(w, { type: 'readAngle', beam: 'incident', ref: 'normal', viewDeg: 0 });
    return { w, check: () => {
      expect(h.traceF29(w).detectorBlocks).toBe(true);
      expect(r.code).toBe('DETECTOR_IN_BEAM');
    } };
  },
  E38: () => {
    const w = aligned();
    const { C, Rn } = io(w);
    C({ type: 'lampPower', on: false });
    C({ type: 'setFilter', filter: 'none' });
    C({ type: 'lampPower', on: true });
    Rn(1);
    const r = C({ type: 'readAngle', beam: 'incident', ref: 'normal', viewDeg: 0 });
    return { w, check: () => expect(flagOf(w, r)).toContain('BROADBAND') };
  },
  E39: () => {
    const w = withElement('mirror', 30);
    const r = h.cmdF29(w, { type: 'rotateElement', deg: 5 });
    return { w, check: () => {
      expect(r.code).toBe('SCREWED');
      expect(w.platform.skewDeg).toBe(0);
    } };
  },
  E40: () => nbWith((nb) => (nb.mcq2 = 'real')),
  E41: () => {
    const w = withElement('block', 30);
    const { C, Rn } = io(w);
    C({ type: 'setAim', cm: 1.5 });
    Rn(1);
    const r = C({ type: 'readAngle', beam: 'refracted', ref: 'normal', viewDeg: 0 });
    return { w, check: () => expect(flagOf(w, r)).toContain('AIM_OFF') };
  },
  E42: () => nbWith((nb, w) => {
    const r = nb.refrRows[1];
    const ti = w.readings[r.iId!].value;
    const tt = w.readings[r.tId!].value;
    r.n = (Math.cos((ti * Math.PI) / 180) / Math.cos((tt * Math.PI) / 180)).toFixed(4).replace('.', ',');
  }),
  E43: () => {
    const w = withElement('block', 45);
    const r = h.cmdF29(w, { type: 'readCritical', viewDeg: 0 });
    return { w, check: () => expect(w.readings[r.id!].valid).toBe(false) };
  },
  E44: () => {
    const w = withElement('mirror', 30);
    const { C } = io(w);
    C({ type: 'lockPlatform', on: false });
    C({ type: 'screwElement', on: false });
    C({ type: 'centerElement' });
    return { w, check: () => expect(w.platform.angleDeg).not.toBe(30) };
  },
  E45: () => {
    const w = withElement('mirror', 0);
    const { W, C, Rn } = io(w);
    h.turnTo(W, C, 110);
    Rn(2);
    const r = C({ type: 'readAngle', beam: 'incident', ref: 'normal', viewDeg: 0 });
    return { w, check: () => {
      expect(h.traceF29(w).backHit).toBe(true);
      expect(flagOf(w, r)).toContain('BACK_HIT');
    } };
  },
  E46: () => nbWith((nb) => (nb.calc.loss.value = '0')),
};

describe('F29 — los 46 errores simulables', () => {
  it('el catálogo tiene 46 códigos con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F29).toHaveLength(46);
    const fb = (esF29 as { f29fb: Record<string, string> }).f29fb;
    for (const e of SIMULATED_ERRORS_F29) {
      expect(e.trigger && e.effect, e.id).toBeTruthy();
      expect(fb[errKeyF29(e)], e.id).toBeTruthy();
      expect(FIXTURES[errKeyF29(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F29.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF29(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF29(fx.w, fx.nb ?? emptyF29Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });
});

describe('F29 — escenarios docentes', () => {
  it.each(F29_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb } = ideal(129, [s]);
    const flags = f29StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF29(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF29({ scenarios: [s as never] });
    expect(W(SF29.REDUCED_RANGE).detector.range).toBe('low');
    expect(W(SF29.INVERTED).detector.reversed).toBe(true);
    expect(W(SF29.IDEAL).bench.aperture).toBe('small');
    expect(W(SF29.ACRYLIC).params.block.material).toBe('acrylic');
    expect(h.trueIndexF29(W(SF29.ACRYLIC))).toBeLessThan(h.trueIndexF29(W(SF29.NOMINAL)));
    expect(W(SF29.DELAY).params.detector.settleS).toBeGreaterThan(W(SF29.NOMINAL).params.detector.settleS);
    expect(W(SF29.UNCERTIFIED).params.calibration.detector).toBe('pending');
    expect(W(SF29.LOSSES).params.block.alpha).toBeGreaterThan(W(SF29.NOMINAL).params.block.alpha);
    expect(W(SF29.ZERO_OFFSET).params.detector.offsetHigh).toBeGreaterThan(W(SF29.NOMINAL).params.detector.offsetHigh);
    const tol = W(SF29.TOLERANCE);
    expect(Math.abs(tol.truth.blockA - W(SF29.IDEAL).truth.blockA)).toBeGreaterThan(0);
  });

  it('S07: el elemento queda descentrado y girado hasta centrarlo y alinearlo', () => {
    const w = aligned({ scenarios: [SF29.MISALIGNED] });
    h.cmdF29(w, { type: 'placeElement', item: 'mirror', on: true });
    expect(Math.hypot(w.platform.offT, w.platform.offN)).toBeGreaterThan(0.2);
    expect(Math.abs(w.platform.skewDeg)).toBeGreaterThan(0.5);
    h.cmdF29(w, { type: 'centerElement' });
    h.cmdF29(w, { type: 'alignElement', viewDeg: 0 });
    expect(w.platform.offT).toBe(0);
    expect(w.platform.skewDeg).toBe(0);
  });

  it('S12: el fotómetro sin certificado deja la potencia a revisión docente', () => {
    const { w, nb } = ideal(129, [SF29.UNCERTIFIED]);
    expect(evaluateF29(w, nb).needsTeacherReview).toContain('f29.detectorUncertified');
  });
});

describe('F29 — seguridad y reanudación', () => {
  it('levantar la fuente encendida bloquea hasta apagarla, bajarla y reconocer', () => {
    const w = aligned();
    const { C } = io(w);
    C({ type: 'setPose', id: 'lamp01', pose: { x: 124, y: 30, z: 8, rotationRad: 0 }, support: 'hand' });
    expect(w.safety.block?.code).toBe('EYE_HAZARD');
    expect(C({ type: 'readIntensity' }).code).toBe('BLOCKED');
    C({ type: 'lampPower', on: false });
    C({ type: 'setPose', id: 'lamp01', pose: { x: 124, y: 30, z: 0, rotationRad: 0 }, support: 'bench' });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    expect(w.lamp.interlocked).toBe(false);
  });

  it('el cierre se rechaza con una fuente encendida o con piezas fuera de su lugar', () => {
    const w = withElement('block', 0);
    const { W, C } = io(w);
    expect(C({ type: 'closeStation' }).ok).toBe(false);
    C({ type: 'lampPower', on: false });
    expect(C({ type: 'closeStation' }).ok).toBe(false);
    h.unmountElement(W, C);
    C({ type: 'detectorPower', on: false });
    expect(C({ type: 'closeStation' }).ok).toBe(true);
  });

  it('sin EPP no se opera; la reanudación deja el disco y el fotómetro por asentarse', () => {
    const w = h.worldF29();
    expect(h.cmdF29(w, { type: 'lampPower', on: true }).code).toBe('PPE');
    const v = withElement('mirror', 30);
    sanitizeOnResumeF29(v);
    expect(v.detector.settleUntil).toBeGreaterThan(v.timeS);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F29World) => JSON.parse(JSON.stringify(x)) as F29World;
    const { w } = h.idealRouteF29(129, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF29(y);
      return y;
    });
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
