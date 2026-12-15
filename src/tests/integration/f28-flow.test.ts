/**
 * F28 — recorridos completos sin escena (§17, matriz «Integración»): ruta ideal por comandos hasta la entrega con la
 * máquina por etapas y la evaluación, en modo realista y curricular y con varias semillas; los 40 errores
 * F28-E01…E40 con su disparador y su consecuencia causal; los 12 escenarios docentes; seguridad y reanudación.
 */
import { describe, expect, it } from 'vitest';
import { createActor } from 'xstate';
import type { F28World, ReadingF28 } from '../../simulation/f28-world/types';
import type { F28Command } from '../../simulation/f28-world/commands';
import { SF28, energizedF28 } from '../../simulation/f28-world/world';
import { conservedTotalsF28 } from '../../simulation/f28-world/conservation';
import { gratingAngle } from '../../simulation/models/f28/equations';
import { HG_GREEN_NM } from '../../simulation/models/f28/spectra';
import { emptyF28Notebook, type F28Notebook } from '../../practices/practice-f28/notebook';
import { f28StageEvidence } from '../../practices/practice-f28/evidence';
import { practiceF28Machine, f28StageName } from '../../practices/practice-f28/workflow.machine';
import { F28_WEIGHTS, evaluateF28, notebookIssuesF28 } from '../../practices/practice-f28/rubric';
import { SIMULATED_ERRORS_F28, F28_SCENARIOS, errKeyF28 } from '../../practices/practice-f28/error-scenarios';
import { sanitizeOnResumeF28 } from '../../practices/practice-f28/resume';
import { expectedCalcF28, expectedLineF28 } from '../../practices/practice-f28/expected-results';
import esF28 from '../../locales/es/practiceF28.json';
import * as h from '../helpersF28';

const ev = (w: F28World, k: string) => w.evidence[`err:${k}`] ?? 0;
const R = (w: F28World, r: { id?: string }): ReadingF28 => w.readings[r.id!];
const errsOf = (w: F28World) => Object.keys(w.evidence).filter((k) => (k.startsWith('err:') || k.startsWith('inst:')) && w.evidence[k] > 0);
const rel = (a: number, b: number) => Math.abs(a / b - 1);

function ideal(seed = 128, scenarios: string[] = [], mode?: 'CURRICULAR' | 'REALISTIC') {
  const r = h.idealRouteF28(seed, scenarios as never, mode);
  return { ...r, nb: h.fillNotebookF28(r.w, r.ids) };
}

/** Atajos con la firma de la ruta (mundo diferido, comando, avance). */
const io = (w: F28World) => ({ W: () => w, C: (c: F28Command) => h.cmdF28(w, c), Rn: (s: number) => h.runF28(w, s) });

function base(opts: Parameters<typeof h.worldF28>[0] = {}) {
  const w = h.worldF28(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF28(w, { type: 'equipPpe', item, on: true });
  h.cmdF28(w, { type: 'startWork' });
  return w;
}

/** Montaje como la ruta: detector con cero de oscuridad, red alineada, sala a oscuras, luxómetro con cero bajo la tapa. */
function ready(opts: Parameters<typeof h.worldF28>[0] = {}) {
  const w = base(opts);
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  return w;
}

/** Lámpara de Hg montada, encendida y estable. */
function hgOn(w: F28World) {
  const { C, Rn } = io(w);
  C({ type: 'placeSource', which: 'hg', on: true });
  C({ type: 'hgPower', on: true });
  Rn(40);
}

/** Lámpara del riel a 6 V con el carro en `cm`, estable. */
function lampAt(w: F28World, cm: number) {
  const { W, C, Rn } = io(w);
  C({ type: 'setVolts', v: 6 });
  C({ type: 'supplyPower', on: true });
  C({ type: 'moveSensor', cm });
  Rn(2);
  h.settle(W, Rn);
}

/**
 * Ruta ideal por etapas con un desvío `mod` después de la ley de la distancia (antes del panel): el desvío puede
 * reemplazar ids de la ruta. Devuelve el mundo y la libreta llenada con esos ids.
 */
function routeWith(mod: (w: F28World, ids: h.RouteIdsF28) => void, seed = 128) {
  const w = base({ seed });
  const { W, C, Rn } = io(w);
  const ids = h.emptyRouteIdsF28();
  for (const t of h.INSPECT_F28) C({ type: 'inspect', target: t });
  h.prepareRoute(W, C, Rn);
  h.calibrateRoute(W, C, Rn, ids);
  h.spectrumRoute(W, C, Rn, ids);
  h.distanceRoute(W, C, Rn, ids);
  mod(w, ids);
  h.panelRoute(W, C, Rn, ids);
  h.opticsRoute(W, C, Rn, ids);
  h.closeRoute(W, C, Rn);
  return { w, nb: h.fillNotebookF28(w, ids), ids };
}

/** Repite la última fila de distancias (80 cm) con el banco tal como quedó y la pone en la fila 5. */
function redoLastRow(w: F28World, ids: h.RouteIdsF28) {
  const { W, C, Rn } = io(w);
  C({ type: 'moveSensor', cm: 80 });
  h.settle(W, Rn);
  h.autoRange(W, C, Rn);
  ids.distX[4] = C({ type: 'readRuler', target: 'sensor', viewDeg: 0 }).id!;
  ids.distE[4] = C({ type: 'readLight' }).id!;
}

describe('F28 — ruta ideal', () => {
  it('cumple las etapas por evidencia y llega a COMPLETE sin errores ni comandos rechazados', () => {
    const { w, nb, fails } = ideal();
    expect(fails).toEqual([]);
    const flags = f28StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    const actor = createActor(practiceF28Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    expect(f28StageName(actor.getSnapshot().value)).toBe('PREPARE');
    actor.send({ type: 'EVIDENCE', flags });
    expect(f28StageName(actor.getSnapshot().value)).toBe('COMPLETE');
    expect(errsOf(w)).toEqual([]);
    expect(notebookIssuesF28(w, nb)).toEqual([]);
  });

  it('la evaluación da el máximo automático (las respuestas abiertas quedan a revisión)', () => {
    const { w, nb } = ideal();
    const e = evaluateF28(w, nb);
    expect(Object.values(F28_WEIGHTS).reduce((s, x) => s + x, 0)).toBeCloseTo(1, 12);
    for (const c of e.components.filter((x) => x.id !== 'notebook')) expect(c.score, c.id).toBe(1);
    expect(e.total).toBeGreaterThan(0.95);
    expect(e.needsTeacherReview.length).toBeGreaterThan(0);
  });

  it('la máquina no avanza sin evidencia (no hay evento «Siguiente»)', () => {
    const w = base();
    const actor = createActor(practiceF28Machine).start();
    actor.send({ type: 'START' });
    actor.send({ type: 'PPE_CONFIRMED' });
    actor.send({ type: 'EVIDENCE', flags: f28StageEvidence(w, h.fillNotebookF28(w, h.emptyRouteIdsF28())) });
    expect(f28StageName(actor.getSnapshot().value)).toBe('PREPARE');
  });

  it.each([128, 20261204, 7, 99991])('semilla %i: d, las líneas, la pendiente, P, K y Malus coinciden con el modelo', (seed) => {
    const { w, nb } = ideal(seed);
    const ec = expectedCalcF28(w, nb);
    expect(rel(ec.d, w.spectro.d * 1e6)).toBeLessThan(0.002);
    for (const row of nb.lineRows) {
      const e = expectedLineF28(w, nb, row);
      expect(e.order).toBe(1);
      expect(['Ha', 'D', 'Hb']).toContain(e.line);
    }
    expect(Math.abs(Number(nb.lineRows[0].lambda) - 656.3)).toBeLessThan(1);
    expect(Math.abs(ec.slope + 2)).toBeLessThan(0.08);
    expect(ec.Prad).toBeGreaterThan(2);
    expect(ec.Prad).toBeLessThan(6);
    expect(ec.K).toBeGreaterThan(10);
    expect(ec.K).toBeLessThan(25);
    // Malus real: a 60° queda algo menos de cos² 60° = 0,25 por encima de la fuga k₂.
    expect(Math.abs(ec.malus60 - 0.25)).toBeLessThan(0.03);
    // El panel cerca no sigue 1/r²: su cociente queda por debajo del de una fuente puntual.
    expect(ec.panelRatio).toBeLessThan(ec.panelPoint * 0.9);
    expect(ec.solarRatio).toBeCloseTo(1, 9);
  });

  it('modo curricular: red exacta (600 líneas/mm), codificador sin corrimiento y Malus ideal', () => {
    const { w, nb } = ideal(128, [], 'CURRICULAR');
    const ec = expectedCalcF28(w, nb);
    expect(ec.d).toBeCloseTo(1000 / 600, 3);
    expect(w.spectro.encOffset).toBe(0);
    expect(ec.malus60).toBeCloseTo(0.25, 2);
    expect(errsOf(w)).toEqual([]);
  });

  it('conserva la masa de las piezas a lo largo de la ruta', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const w0 = h.worldF28({ scientificMode: mode });
      const { w } = ideal(128, [], mode);
      expect(conservedTotalsF28(w).massKg).toBeCloseTo(conservedTotalsF28(w0).massKg, 12);
    }
  });
});

// ─────────────────────────── 40 errores ───────────────────────────

type Fixture = () => { w: F28World; nb?: F28Notebook; check?: (w: F28World, nb?: F28Notebook) => void };

const nbWith = (mut: (nb: F28Notebook, w: F28World, ids: h.RouteIdsF28) => void, seed = 128, scenarios: string[] = []) => {
  const { w, nb, ids } = ideal(seed, scenarios);
  mut(nb, w, ids);
  return { w, nb };
};

const angleFlags = (mut: (w: F28World) => void, flag: string): Fixture => () => {
  const w = ready();
  hgOn(w);
  mut(w);
  const r = h.cmdF28(w, { type: 'readAngle' });
  return { w, check: () => expect(R(w, r).qualityFlags).toContain(flag) };
};

const lightFlags = (mut: (w: F28World) => void, flag: string): Fixture => () => {
  const w = ready();
  lampAt(w, 40);
  mut(w);
  const r = h.cmdF28(w, { type: 'readLight' });
  return { w, check: () => expect(R(w, r).qualityFlags).toContain(flag) };
};

const FIXTURES: Record<string, Fixture> = {
  E01: angleFlags((w) => h.cmdF28(w, { type: 'detectorPower', on: false }), 'NO_POWER'),
  E02: lightFlags((w) => h.cmdF28(w, { type: 'plugLux', on: false }), 'UNPLUGGED'),
  E03: angleFlags((w) => h.cmdF28(w, { type: 'setGain', gain: 10 }), 'NO_ZERO'),
  E04: lightFlags((w) => {
    h.cmdF28(w, { type: 'rotateHead', deg: 30 });
    h.runF28(w, 2);
  }, 'TILTED'),
  E05: () => {
    const w = ready();
    lampAt(w, 20);
    h.cmdF28(w, { type: 'setLuxRange', idx: 0 });
    h.runF28(w, 2);
    const r = h.cmdF28(w, { type: 'readLight' });
    return { w, check: () => {
      expect(R(w, r).qualityFlags).toContain('OVER');
      expect(Number.isFinite(R(w, r).value)).toBe(false);
    } };
  },
  E06: lightFlags((w) => h.cmdF28(w, { type: 'moveSensor', cm: 30 }), 'MOVING'),
  E07: () => nbWith((nb) => (nb.distRows[0].range = String(Number(nb.distRows[0].range) * 10))),
  E08: () => nbWith((nb) => (nb.unit = '')),
  E09: () => nbWith((nb) => (nb.calib.d = String(Number(nb.calib.d) * 1000))),
  E10: () => nbWith((nb) => (nb.calib.plusIds[2] = null)),
  E11: () => nbWith((nb, _w, ids) => {
    nb.distRows[0].eId = ids.panelE[1];
  }),
  E12: () => nbWith((nb) => (nb.distRows[1].eId = nb.distRows[0].eId)),
  E13: () => {
    const w = base();
    h.cmdF28(w, { type: 'dropItem', id: 'pol1', heightCm: 8 });
    return { w, check: () => {
      expect(w.objects.pol1.support).toBe('bench');
      expect(w.pols.pol1.damaged).toBe(false);
    } };
  },
  E14: () => {
    const w = base();
    const r = h.cmdF28(w, { type: 'rotateTable', deg: 2 });
    return { w, check: () => {
      expect(r.code).toBe('LOCKED');
      expect(w.spectro.tableDeg).toBe(0);
    } };
  },
  E15: () => {
    const w = base();
    const p = w.objects.cap01.pose;
    const r = h.cmdF28(w, { type: 'setPose', id: 'cap01', pose: { ...p, z: -3 } });
    return { w, check: () => {
      expect(r.code).toBe('COLLISION');
      expect(w.objects.cap01.pose.z).toBe(0);
    } };
  },
  E16: () => {
    const w = base();
    h.cmdF28(w, { type: 'placeSource', which: 'fiber', on: true });
    const r = h.cmdF28(w, { type: 'placeSource', which: 'hg', on: true });
    return { w, check: () => {
      expect(r.code).toBe('SEAT_TAKEN');
      expect(w.hg.seated).toBe(false);
    } };
  },
  E17: () => {
    const w = base();
    h.cmdF28(w, { type: 'dropItem', id: 'filter01', heightCm: 20 });
    return { w, check: () => expect(w.filter.damaged).toBe(true) };
  },
  E18: () => {
    const w = base();
    h.cmdF28(w, { type: 'hgPower', on: true });
    const r = h.cmdF28(w, { type: 'placeSource', which: 'hg', on: true });
    return { w, check: () => {
      expect(r.code).toBe('HOT');
      expect(evaluateF28(w, emptyF28Notebook()).components.find((c) => c.id === 'safety')!.items.find((i) => i.key === 'f28.hot')!.ok).toBe(false);
    } };
  },
  E19: () => {
    const w = base();
    h.cmdF28(w, { type: 'supplyPower', on: true });
    const r = h.cmdF28(w, { type: 'closeStation' });
    return { w, check: () => {
      expect(r.code).toBe('ENERGIZED');
      expect(w.evidence.stationClosed).toBeFalsy();
    } };
  },
  E20: () => nbWith((nb) => (nb.distRows[0].eId = null)),
  E21: () => nbWith((nb) => (nb.calc.solarRatio.value = '0.25')),
  E22: () => nbWith((nb) => (nb.unit = 'W/m²')),
  E23: () => {
    const w = base();
    h.cmdF28(w, { type: 'solarLamp', on: true });
    h.cmdF28(w, { type: 'solarShutter', open: true });
    const r = h.cmdF28(w, { type: 'eyeExposure', source: 'solar' });
    return { w, check: () => {
      expect(r.code).toBe('EYE_EXPOSURE');
      expect(w.safety.block?.code).toBe('EYE_EXPOSURE');
      expect(evaluateF28(w, emptyF28Notebook()).components.find((c) => c.id === 'safety')!.score).toBe(0);
    } };
  },
  E24: angleFlags((w) => h.cmdF28(w, { type: 'setSlit', um: 400 }), 'WIDE_SLIT'),
  E25: angleFlags((w) => {
    h.cmdF28(w, { type: 'lockTable', on: false });
    h.cmdF28(w, { type: 'rotateTable', deg: 3 });
    h.cmdF28(w, { type: 'lockTable', on: true });
  }, 'GRATING_TILTED'),
  E26: () => {
    const w = ready();
    const { W, C, Rn } = io(w);
    const ids = h.emptyRouteIdsF28();
    h.calibrateRoute(W, C, Rn, ids);
    const th2 = gratingAngle(HG_GREEN_NM * 1e-9, w.spectro.d, 2, w.spectro.tableDeg);
    C({ type: 'rotateArm', deg: Math.round(th2 * 1000) / 1000 });
    h.settle(W, Rn);
    h.centerArm(W, C, Rn, th2, 'max');
    const id = C({ type: 'readAngle' }).id!;
    const nb = h.fillNotebookF28(w, ids);
    nb.lineRows[0] = { aId: id, order: '1', line: '', lambda: '' };
    nb.lineRows[0].lambda = String(expectedLineF28(w, nb, nb.lineRows[0]).lambdaWritten);
    return { w, nb, check: () => expect(Number(nb.lineRows[0].lambda)).toBeGreaterThan(1000) };
  },
  E27: angleFlags((w) => {
    h.cmdF28(w, { type: 'rotateArm', deg: 10 });
    h.runF28(w, 1);
  }, 'NO_LIGHT'),
  E28: () => nbWith((nb, _w, ids) => {
    nb.distRows[0].xId = ids.panelX[0];
    nb.distRows[0].eId = ids.panelE[0];
  }),
  E29: lightFlags((w) => {
    h.cmdF28(w, { type: 'roomLights', on: true });
    h.runF28(w, 1);
  }, 'AMBIENT'),
  E30: () => nbWith((nb) => (nb.bgId = null)),
  E31: angleFlags((w) => {
    h.cmdF28(w, { type: 'setGain', gain: 100 });
    h.cmdF28(w, { type: 'rotateArm', deg: 0 });
    h.runF28(w, 1);
  }, 'SATURATED'),
  E32: () => routeWith((w, ids) => {
    h.cmdF28(w, { type: 'setVolts', v: 5 });
    h.runF28(w, 2);
    redoLastRow(w, ids);
    h.cmdF28(w, { type: 'setVolts', v: 6 });
    h.runF28(w, 2);
  }),
  E33: () => nbWith((nb, w) => (nb.lineRows[0].lambda = String(expectedLineF28(w, nb, nb.lineRows[0]).lambdaRad))),
  E34: () => {
    const w = ready();
    h.cmdF28(w, { type: 'moveSensor', cm: 60 });
    h.cmdF28(w, { type: 'placeOptic', id: 'pol1', seat: 'p2' });
    const r = h.cmdF28(w, { type: 'moveSensor', cm: 10 });
    return { w, check: () => {
      expect(r.code).toBe('COLLISION');
      expect(w.rail.sensorCm).toBeGreaterThan(22);
    } };
  },
  E35: () => nbWith((nb) => (nb.mcq2 = 'radiance')),
  E36: () => nbWith((nb) => nb.distRows.forEach((r) => (r.r = (Number(r.r) - 0.04).toFixed(4)))),
  E37: () => routeWith((w, ids) => {
    h.cmdF28(w, { type: 'placeOptic', id: 'filter01', seat: 'f' });
    h.cmdF28(w, { type: 'setFilter', color: 'green' });
    redoLastRow(w, ids);
    h.cmdF28(w, { type: 'placeOptic', id: 'filter01', seat: null });
  }),
  E38: () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'placeSource', which: 'fiber', on: true });
    C({ type: 'setProfile', profile: 'X' });
    C({ type: 'solarLamp', on: true });
    C({ type: 'solarShutter', open: true });
    Rn(2);
    const r = C({ type: 'readAngle' });
    return { w, check: () => expect(R(w, r).qualityFlags).toContain('UNLABELED_PROFILE') };
  },
  E39: () => {
    const w = ready();
    const r = h.cmdF28(w, { type: 'rotateArm', deg: 70 });
    return { w, check: () => {
      expect(r.code).toBe('COLLISION');
      expect(w.spectro.armDeg).toBe(w.params.armMaxDeg);
    } };
  },
  E40: angleFlags(() => undefined, 'NO_ZERO_ANGLE'),
};

describe('F28 — los 40 errores simulables', () => {
  it('el catálogo tiene 40 códigos, 20 + 20, con contrato completo y texto de retroalimentación', () => {
    expect(SIMULATED_ERRORS_F28).toHaveLength(40);
    expect(SIMULATED_ERRORS_F28.filter((e) => e.group === 'EXPERIMENTAL')).toHaveLength(20);
    const fb = (esF28 as { f28fb: Record<string, string> }).f28fb;
    for (const e of SIMULATED_ERRORS_F28) {
      expect(e.trigger && e.effect && e.fixture, e.id).toBeTruthy();
      expect(fb[errKeyF28(e)], e.id).toBeTruthy();
    }
  });

  it.each(SIMULATED_ERRORS_F28.map((e) => [e.id, e] as const))('%s: disparador → evidencia y consecuencia', (_id, e) => {
    const key = errKeyF28(e);
    const fx = FIXTURES[key]();
    if (e.evidenceKey.startsWith('err:')) expect(ev(fx.w, key), e.id).toBeGreaterThan(0);
    else expect(notebookIssuesF28(fx.w, fx.nb ?? emptyF28Notebook())).toContain(`nb:${key}`);
    fx.check?.(fx.w, fx.nb);
  });

  it('cada error del cuaderno baja la nota respecto de la ruta ideal', () => {
    const top = evaluateF28(ideal().w, ideal().nb).total;
    for (const e of SIMULATED_ERRORS_F28.filter((x) => x.evidenceKey.startsWith('nb:'))) {
      const fx = FIXTURES[errKeyF28(e)]();
      expect(evaluateF28(fx.w, fx.nb!).total, e.id).toBeLessThan(top);
    }
  });
});

describe('F28 — escenarios docentes', () => {
  it.each(F28_SCENARIOS)('%s permite terminar por una ruta válida', (s) => {
    const { w, nb, fails } = ideal(128, [s]);
    expect(fails).toEqual([]);
    const flags = f28StageEvidence(w, nb);
    expect(Object.entries(flags).filter(([, v]) => !v).map(([k]) => k)).toEqual([]);
    expect(notebookIssuesF28(w, nb)).toEqual([]);
    expect(errsOf(w)).toEqual([]);
  });

  it('cada escenario cambia lo que declara', () => {
    const W = (s: string) => h.worldF28({ scenarios: [s as never] });
    const N = h.worldF28();
    expect(W(SF28.NOMINAL).spectro.encZeroed && W(SF28.NOMINAL).spectro.darkZeroed && W(SF28.NOMINAL).lux.zeroed).toBe(true);
    expect(Math.abs(W(SF28.ZERO_SHIFT).spectro.encOffset)).toBeGreaterThan(Math.abs(N.spectro.encOffset));
    expect(W(SF28.SHORT_RANGE).params.lux.ranges).toEqual([20, 200]);
    expect(W(SF28.TOL_LIMIT).spectro.tableDeg).toBe(0.45);
    expect(W(SF28.SENSOR_DELAY).params.lux.settleS).toBe(3);
    expect(W(SF28.HEAD_REVERSED).rail.headDeg).toBe(180);
    expect(W(SF28.MISALIGNED).spectro.tableDeg).toBe(4);
    expect(W(SF28.OTHER_GRATING).params.linesPerMm).toBe(500);
    expect(W(SF28.IDEAL).params.det.noise).toBe(0);
    expect(W(SF28.LOSSES).params.pol.k2).toBe(0.03);
    expect(W(SF28.INTERRUPTED).hg.on && W(SF28.INTERRUPTED).rail.supplyOn).toBe(true);
    expect(W(SF28.UNCERTIFIED).params.calibration.lux01).toBe('pending');
  });

  it('S08: la otra red da un d mayor y las líneas en ángulos menores', () => {
    const a = ideal(128);
    const b = ideal(128, [SF28.OTHER_GRATING]);
    expect(expectedCalcF28(b.w, b.nb).d).toBeGreaterThan(expectedCalcF28(a.w, a.nb).d * 1.15);
    expect(R(b.w, { id: b.ids.lines[0] }).value).toBeLessThan(R(a.w, { id: a.ids.lines[0] }).value);
  });

  it('S10: con pérdidas, Malus a 90° deja pasar más luz cruzada', () => {
    const a = ideal(128);
    const b = ideal(128, [SF28.LOSSES]);
    const at90 = (x: ReturnType<typeof ideal>) => Number(x.nb.malusRows[3].ratio);
    expect(at90(b)).toBeGreaterThan(at90(a));
  });
});

describe('F28 — seguridad y reanudación', () => {
  it('mirar la salida abierta bloquea el puesto hasta cerrar el obturador y reconocer', () => {
    const w = base();
    const { C } = io(w);
    C({ type: 'solarLamp', on: true });
    C({ type: 'solarShutter', open: true });
    expect(C({ type: 'eyeExposure', source: 'solar' }).code).toBe('EYE_EXPOSURE');
    expect(C({ type: 'readAngle' }).code).toBe('BLOCKED');
    expect(C({ type: 'acknowledge' }).code).toBe('SOURCE_OPEN');
    // Durante el bloqueo no se puede volver a abrir: solo cerrar y apagar.
    expect(C({ type: 'solarShutter', open: true }).code).toBe('BLOCKED');
    C({ type: 'solarShutter', open: false });
    expect(C({ type: 'acknowledge' }).ok).toBe(true);
    expect(C({ type: 'solarShutter', open: true }).ok).toBe(true);
  });

  it('con el obturador cerrado, mirar la salida no hace nada', () => {
    const w = base();
    h.cmdF28(w, { type: 'solarLamp', on: true });
    expect(h.cmdF28(w, { type: 'eyeExposure', source: 'solar' }).ok).toBe(true);
    expect(w.safety.block).toBeNull();
  });

  it('el cierre se rechaza con fuentes encendidas, con ópticas en el riel o sin la tapa', () => {
    const w = ready();
    const { C } = io(w);
    C({ type: 'hgPower', on: true });
    expect(C({ type: 'closeStation' }).code).toBe('ENERGIZED');
    C({ type: 'hgPower', on: false });
    C({ type: 'detectorPower', on: false });
    C({ type: 'luxPower', on: false });
    expect(energizedF28(w)).toEqual([]);
    C({ type: 'moveSensor', cm: 60 });
    C({ type: 'placeOptic', id: 'pol1', seat: 'p1' });
    expect(C({ type: 'closeStation' }).code).toBe('OPTICS_ON_RAIL');
    C({ type: 'placeOptic', id: 'pol1', seat: null });
    expect(C({ type: 'closeStation' }).code).toBe('CAP_OFF');
    C({ type: 'placeCap', on: true });
    expect(C({ type: 'closeStation' }).ok).toBe(true);
  });

  it('sin EPP no se opera; la reanudación deja las lámparas frías, la fuente apagada y el obturador cerrado', () => {
    const w = h.worldF28();
    expect(h.cmdF28(w, { type: 'hgPower', on: true }).code).toBe('PPE');
    const v = ready();
    const { C, Rn } = io(v);
    hgOn(v);
    C({ type: 'solarLamp', on: true });
    C({ type: 'solarShutter', open: true });
    lampAt(v, 40);
    Rn(1);
    sanitizeOnResumeF28(v);
    expect(v.hg.on).toBe(false);
    expect(v.solar.shutter).toBe(false);
    expect(v.rail.supplyOn).toBe(false);
    expect(v.rail.filamentK).toBeLessThan(400);
  });

  it('la reanudación a mitad de la ruta llega al mismo final', () => {
    const json = (x: F28World) => JSON.parse(JSON.stringify(x)) as F28World;
    const { w, fails } = h.idealRouteF28(128, [], undefined, undefined, (x) => {
      const y = json(x);
      sanitizeOnResumeF28(y);
      return y;
    });
    expect(fails).toEqual([]);
    expect(w.evidence.stationClosed).toBeTruthy();
  });
});
