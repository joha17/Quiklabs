/**
 * Verificación de entregas: la cinta de comandos repetida tic a tic reconstruye exactamente el estado entregado
 * (también tras reanudar a mitad del intento), y el servidor recalcula la nota y detecta estados manipulados.
 *
 * Las funciones `dispatch*` del dominio se envuelven para grabar la cinta igual que la graba el runtime de la app:
 * `[tic, comando]` de cada comando de primer nivel sobre el mundo del intento.
 */
import { appendFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { AttemptSnapshot, AttemptTape, GradedLab, TapeEntry } from '../../practices/grading';

const rec = vi.hoisted(() => ({ world: null as unknown, entries: [] as Array<[number, unknown]>, depth: 0 }));
// Solo los comandos de primer nivel: `dispatchPerm` (B03) delega en `dispatchCell` (B02), que delega en `dispatchB01`;
// los internos no deben grabarse otra vez.
const wrap = <F extends (...a: never[]) => unknown>(f: F) =>
  ((...args: Parameters<F>) => {
    const w = args[0] as unknown as { tick: number };
    if (w === rec.world && rec.depth === 0) rec.entries.push([w.tick, JSON.parse(JSON.stringify(args[1]))]);
    rec.depth++;
    try {
      return f(...args);
    } finally {
      rec.depth--;
    }
  }) as F;

vi.mock('../../simulation/world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/world/world')>();
  return { ...m, dispatchMut: wrap(m.dispatchMut) };
});
vi.mock('../../simulation/flame-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/flame-world/world')>();
  return { ...m, dispatchFlame: wrap(m.dispatchFlame) };
});
vi.mock('../../simulation/reaction-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/reaction-world/world')>();
  return { ...m, dispatchReaction: wrap(m.dispatchReaction) };
});
vi.mock('../../simulation/stoich-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/stoich-world/world')>();
  return { ...m, dispatchStoich: wrap(m.dispatchStoich) };
});
vi.mock('../../simulation/gas-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/gas-world/world')>();
  return { ...m, dispatchGas: wrap(m.dispatchGas) };
});
vi.mock('../../simulation/density-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/density-world/world')>();
  return { ...m, dispatchP01: wrap(m.dispatchP01) };
});
vi.mock('../../simulation/bonding-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/bonding-world/world')>();
  return { ...m, dispatchP07: wrap(m.dispatchP07) };
});
vi.mock('../../simulation/organic-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/organic-world/world')>();
  return { ...m, dispatchP08: wrap(m.dispatchP08) };
});
vi.mock('../../simulation/cation-analysis-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/cation-analysis-world/world')>();
  return { ...m, dispatchP09: wrap(m.dispatchP09) };
});
vi.mock('../../simulation/optical-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/optical-world/world')>();
  return { ...m, dispatchB01: wrap(m.dispatchB01) };
});
vi.mock('../../simulation/cell-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/cell-world/world')>();
  return { ...m, dispatchCell: wrap(m.dispatchCell) };
});
vi.mock('../../simulation/div-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/div-world/world')>();
  return { ...m, dispatchDiv: wrap(m.dispatchDiv) };
});
vi.mock('../../simulation/photo-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/photo-world/world')>();
  return { ...m, dispatchPhoto: wrap(m.dispatchPhoto) };
});
vi.mock('../../simulation/plant-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/plant-world/world')>();
  return { ...m, dispatchPlant: wrap(m.dispatchPlant) };
});
vi.mock('../../simulation/animal-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/animal-world/world')>();
  return { ...m, dispatchAnimal: wrap(m.dispatchAnimal) };
});
vi.mock('../../simulation/micro-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/micro-world/world')>();
  return { ...m, dispatchMicro: wrap(m.dispatchMicro) };
});
vi.mock('../../simulation/perm-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/perm-world/world')>();
  return { ...m, dispatchPerm: wrap(m.dispatchPerm) };
});
vi.mock('../../simulation/bio-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/bio-world/world')>();
  return { ...m, dispatchBio: wrap(m.dispatchBio) };
});
vi.mock('../../simulation/enz-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/enz-world/world')>();
  return { ...m, dispatchEnz: wrap(m.dispatchEnz) };
});
vi.mock('../../simulation/f101-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f101-world/world')>();
  return { ...m, dispatchF101: wrap(m.dispatchF101) };
});
vi.mock('../../simulation/f102-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f102-world/world')>();
  return { ...m, dispatchF102: wrap(m.dispatchF102) };
});
vi.mock('../../simulation/f103-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f103-world/world')>();
  return { ...m, dispatchF103: wrap(m.dispatchF103) };
});
vi.mock('../../simulation/f04-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f04-world/world')>();
  return { ...m, dispatchF04: wrap(m.dispatchF04) };
});
vi.mock('../../simulation/f05-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f05-world/world')>();
  return { ...m, dispatchF05: wrap(m.dispatchF05) };
});
vi.mock('../../simulation/f06-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f06-world/world')>();
  return { ...m, dispatchF06: wrap(m.dispatchF06) };
});
vi.mock('../../simulation/f07-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f07-world/world')>();
  return { ...m, dispatchF07: wrap(m.dispatchF07) };
});
vi.mock('../../simulation/f08-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f08-world/world')>();
  return { ...m, dispatchF08: wrap(m.dispatchF08) };
});
vi.mock('../../simulation/f09-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f09-world/world')>();
  return { ...m, dispatchF09: wrap(m.dispatchF09) };
});
vi.mock('../../simulation/f10-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f10-world/world')>();
  return { ...m, dispatchF10: wrap(m.dispatchF10) };
});
vi.mock('../../simulation/f11-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f11-world/world')>();
  return { ...m, dispatchF11: wrap(m.dispatchF11) };
});
vi.mock('../../simulation/f13-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f13-world/world')>();
  return { ...m, dispatchF13: wrap(m.dispatchF13) };
});
vi.mock('../../simulation/f14-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f14-world/world')>();
  return { ...m, dispatchF14: wrap(m.dispatchF14) };
});
vi.mock('../../simulation/f15-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f15-world/world')>();
  return { ...m, dispatchF15: wrap(m.dispatchF15) };
});
vi.mock('../../simulation/f16-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f16-world/world')>();
  return { ...m, dispatchF16: wrap(m.dispatchF16) };
});
vi.mock('../../simulation/f17-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f17-world/world')>();
  return { ...m, dispatchF17: wrap(m.dispatchF17) };
});
vi.mock('../../simulation/f18-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f18-world/world')>();
  return { ...m, dispatchF18: wrap(m.dispatchF18) };
});
vi.mock('../../simulation/f19-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f19-world/world')>();
  return { ...m, dispatchF19: wrap(m.dispatchF19) };
});
vi.mock('../../simulation/f20-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f20-world/world')>();
  return { ...m, dispatchF20: wrap(m.dispatchF20) };
});
vi.mock('../../simulation/f21-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f21-world/world')>();
  return { ...m, dispatchF21: wrap(m.dispatchF21) };
});
vi.mock('../../simulation/f22-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f22-world/world')>();
  return { ...m, dispatchF22: wrap(m.dispatchF22) };
});
vi.mock('../../simulation/f23-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f23-world/world')>();
  return { ...m, dispatchF23: wrap(m.dispatchF23) };
});
vi.mock('../../simulation/f24-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f24-world/world')>();
  return { ...m, dispatchF24: wrap(m.dispatchF24) };
});
vi.mock('../../simulation/f25-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f25-world/world')>();
  return { ...m, dispatchF25: wrap(m.dispatchF25) };
});
vi.mock('../../simulation/f26-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f26-world/world')>();
  return { ...m, dispatchF26: wrap(m.dispatchF26) };
});
vi.mock('../../simulation/f27-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f27-world/world')>();
  return { ...m, dispatchF27: wrap(m.dispatchF27) };
});
vi.mock('../../simulation/f28-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f28-world/world')>();
  return { ...m, dispatchF28: wrap(m.dispatchF28) };
});
vi.mock('../../simulation/f29-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f29-world/world')>();
  return { ...m, dispatchF29: wrap(m.dispatchF29) };
});
vi.mock('../../simulation/f30-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f30-world/world')>();
  return { ...m, dispatchF30: wrap(m.dispatchF30) };
});
vi.mock('../../simulation/f12-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/f12-world/world')>();
  return { ...m, dispatchF12: wrap(m.dispatchF12) };
});
vi.mock('../../simulation/calorimetry-world/world', async (orig) => {
  const m = await orig<typeof import('../../simulation/calorimetry-world/world')>();
  return { ...m, dispatchCalor: wrap(m.dispatchCalor) };
});

const { ADAPTERS, GRADED_LABS, RESUME, gradeSnapshot, replayTape } = await import('../../practices/grading');
const { newPracticeWorld } = await import('../../practices/practice-02');
const { emptyNotebook } = await import('../../practices/practice-02/notebook');
const { sanitizeOnResume2 } = await import('../../practices/practice-02/resume');
const h2 = await import('../helpers');
const { emptyP3Notebook } = await import('../../practices/practice-03/notebook');
const { sanitizeOnResume3 } = await import('../../practices/practice-03/resume');
const h3 = await import('../helpers3');
const { loopIdFor } = await import('../../practices/practice-03/definition');
const { emptyP4Notebook } = await import('../../practices/practice-04/notebook');
const { sanitizeOnResume4 } = await import('../../practices/practice-04/resume');
const h4 = await import('../helpers4');
const { emptyP5Notebook } = await import('../../practices/practice-05/notebook');
const { sanitizeOnResume5 } = await import('../../practices/practice-05/resume');
const h5 = await import('../helpers5');
const { emptyP6Notebook } = await import('../../practices/practice-06/notebook');
const { sanitizeOnResume6 } = await import('../../practices/practice-06/resume');
const h6 = await import('../helpers6');
const { emptyP10Notebook } = await import('../../practices/practice-10/notebook');
const { sanitizeOnResume10 } = await import('../../practices/practice-10/resume');
const h10 = await import('../helpers10');
const { emptyP01Notebook } = await import('../../practices/practice-01/notebook');
const { sanitizeOnResume01 } = await import('../../practices/practice-01/resume');
const h01 = await import('../helpers01');

type W = { tick: number; seed: number };

/** Graba un intento: `route` recibe el mundo y una función para «cerrar y reanudar» (JSON + estado seguro). */
function record<T extends W>(labId: GradedLab, options: unknown, create: () => T, route: (w: T, resume: (w: T) => T) => T, sanitize: (w: T) => unknown) {
  rec.entries = [];
  const w0 = create();
  rec.world = w0;
  const resume = (w: T): T => {
    const back = JSON.parse(JSON.stringify(w)) as T;
    sanitize(back);
    rec.entries.push([back.tick, RESUME]);
    rec.world = back;
    return back;
  };
  const w = route(w0, resume);
  rec.world = null;
  const tape: AttemptTape = { v: 1, labId, attemptId: `${labId}-${w.seed.toString(36)}-test`, options, entries: rec.entries as TapeEntry[] };
  return { w, tape };
}

function snapshotOf(w: unknown, notebook: unknown): AttemptSnapshot {
  const world = JSON.parse(JSON.stringify(w)) as { events: unknown[] };
  world.events = [];
  return { world, notebook, ppe: true, mode: 'PRACTICE' };
}

/** Cintas reales de cada práctica: el punto de partida del agente al azar del final de este archivo. */
const corpus = new Map<GradedLab, { tape: AttemptTape; notebook: unknown; mode: unknown }>();

async function verify(labId: GradedLab, r: { w: W; tape: AttemptTape }, notebook: unknown) {
  const snap = snapshotOf(r.w, notebook);
  const graded = gradeSnapshot(labId, structuredClone(snap), { attemptId: r.tape.attemptId, options: r.tape.options });
  expect(graded.issues).toEqual([]);
  corpus.set(labId, { tape: JSON.parse(JSON.stringify(r.tape)), notebook, mode: snap.mode });
  // La cinta viaja como JSON (igual que en la entrega).
  const tape = JSON.parse(JSON.stringify(r.tape)) as AttemptTape;
  const out = await replayTape(tape, structuredClone(snap), graded.evaluation, { yieldEvery: 1e9 });
  expect(out.error).toBeUndefined();
  expect(out.exactState).toBe(true);
  expect(out.status).toBe('OK');
  expect(out.steps).toBe(r.w.tick);
  return { snap, graded, tape };
}

describe('repetición determinista de la cinta (cinco prácticas)', () => {
  it('P2: separación de mezcla con reanudación a mitad', async () => {
    const opts = { mode: 'PRACTICE' as const, seed: 77, oilProfile: 'OIL_VEG' as const };
    const r = record('p2', opts, () => newPracticeWorld(opts), (w, resume) => {
      h2.cmd(w, { type: 'place', id: 't1', support: 'rack:0' });
      h2.cmd(w, { type: 'scoop', toolId: 'spatula', sourceId: 'jar_nacl' });
      h2.cmd(w, { type: 'tapTool', toolId: 'spatula', targetId: 't1' });
      h2.squeezeTo(w, 'cyl', 2);
      w = resume(w);
      h2.pourMl(w, 'cyl', 't1', 2, 1);
      h2.cmd(w, { type: 'setAgitation', vesselId: 't1', intensity: 0.8, tool: 'SHAKE' });
      h2.run(w, 4);
      h2.cmd(w, { type: 'setAgitation', vesselId: 't1', intensity: 0, tool: 'NONE' });
      return w;
    }, sanitizeOnResume2);
    await verify('p2', r, emptyNotebook());
  });

  it('P3: encendido, llama azul y prueba a la llama con reanudación', async () => {
    const opts = { mode: 'PRACTICE' as const, seed: 2024 };
    const r = record('p3', opts, () => h3.world3(opts), (w, resume) => {
      h3.precheck(w);
      h3.ignite(w);
      h3.run3(w, 4);
      h3.makeBlue(w);
      w = resume(w);
      // Al reanudar el gas quedó cerrado: se vuelve a encender.
      h3.ignite(w);
      h3.makeBlue(w);
      h3.loadLoop(w, 'sol_nacl');
      h3.loopToFlame(w, loopIdFor('sol_nacl'));
      h3.shutdown(w);
      return w;
    }, sanitizeOnResume3);
    await verify('p3', r, emptyP3Notebook());
  });

  it('P4: neutralización y combustión del magnesio con reanudación', async () => {
    const opts = { mode: 'PRACTICE' as const, seed: 2025 };
    const r = record('p4', opts, () => h4.world4(opts), (w, resume) => {
      h4.cmd4(w, { type: 'confirmPpe' });
      h4.measure(w, 'bottle_hcl', 'cyl10', 5.06);
      h4.pourMl(w, 'cyl10', 'beaker', 6);
      h4.drops(w, 'pheno', 'beaker', 2);
      h4.stir(w, 'beaker', 2);
      w = resume(w);
      for (const t of ['extinguisher', 'blanket', 'estop']) h4.cmd4(w, { type: 'inspect', target: t });
      h4.lightBurner(w);
      h4.burnMg(w);
      h4.burnerOff(w);
      h4.run4(w, 30);
      return w;
    }, sanitizeOnResume4);
    await verify('p4', r, emptyP4Notebook());
  });

  it('P5: pesadas y calentamiento con reanudación', async () => {
    const opts = { mode: 'PRACTICE' as const, seed: 101 };
    const r = record('p5', opts, () => h5.world5(opts), (w, resume) => {
      h5.cmd5(w, { type: 'confirmPpe' });
      h5.calibrate(w);
      h5.weighTube(w);
      h5.addSolid(w, 'MnO2', 0.1);
      h5.addSolid(w, 'KClO3', 1.5);
      w = resume(w);
      h5.weighTube(w);
      h5.mix(w, 14);
      h5.mount(w);
      h5.burnerUnderSample(w, 0);
      h5.lightBurner(w, 0.3, 0.35);
      h5.heatGradually(w, 200);
      h5.burnerOff(w);
      return w;
    }, sanitizeOnResume5);
    await verify('p5', r, emptyP5Notebook());
  });

  it('P6: ensayo completo del hierro con reanudación durante el baño', async () => {
    const opts = { mode: 'PRACTICE' as const, seed: 601 };
    const r = record('p6', opts, () => h6.world6(opts), (w, resume) => {
      h6.cmd6(w, { type: 'confirmPpe' });
      h6.calibrate(w);
      h6.fillBath(w);
      w = resume(w);
      h6.fullRun(w, 'tube_fe', 'jar_fe');
      return w;
    }, sanitizeOnResume6);
    const nb = emptyP6Notebook();
    const { graded } = await verify('p6', r, nb);
    expect(graded.durationS).toBeGreaterThan(600);
  });
});

describe('repetición determinista — Práctica 10', () => {
  it('P10: pesada, disolución, reacción y Boyle con reanudación a mitad', async () => {
    const opts = { mode: 'PRACTICE' as const, seed: 1010 };
    const r = record('p10', opts, () => h10.world10(opts), (w, resume) => {
      h10.cmd10(w, { type: 'confirmPpe' });
      h10.setupGas(w);
      h10.weighBicarb(w);
      w = resume(w);
      h10.prepareSolution(w);
      h10.pipetteAliquot(w);
      h10.measureVinegar(w);
      h10.runReaction(w, { waitS: 120 });
      h10.gasMeasurements(w);
      w = resume(w);
      h10.boyleSetup(w);
      h10.boyleCollect(w, [5, 9, 13, 17]);
      return w;
    }, sanitizeOnResume10);
    const { graded } = await verify('p10', r, emptyP10Notebook());
    expect(graded.durationS).toBeGreaterThan(300);
  });
});

describe('repetición determinista — Práctica 1', () => {
  it('P01: balanza, dos series de agua, clavos y cilindro con reanudación a mitad', async () => {
    const opts = { mode: 'PRACTICE' as const, seed: 1001 };
    const r = record('p01', opts, () => h01.world01(opts), (w, resume) => {
      h01.ppe(w);
      h01.recognize(w);
      h01.balanceCheck(w);
      h01.waterSeries(w, 'room');
      w = resume(w);
      h01.coolReservoir(w, 200);
      h01.waterSeries(w, 'cold');
      w = resume(w);
      h01.displacement(w);
      h01.geometry(w);
      return w;
    }, sanitizeOnResume01);
    const { graded } = await verify('p01', r, emptyP01Notebook());
    expect(graded.durationS).toBeGreaterThan(300);
  });
});

describe('repetición determinista — Práctica 7', () => {
  it('P7: hipótesis, disolventes, detector, conductímetro e incógnitas con reanudación en A, C y D', async () => {
    const h07 = await import('../helpers07');
    const { sanitizeOnResume07 } = await import('../../practices/practice-07/resume');
    const { emptyP07Notebook } = await import('../../practices/practice-07/notebook');
    const opts = { mode: 'PRACTICE' as const, seed: 7007 };
    const nb = emptyP07Notebook();
    const r = record('p7', opts, () => h07.world07(opts), (w, resume) => h07.runIdealRoute07(w, nb, resume).w, sanitizeOnResume07);
    const { graded } = await verify('p7', r, nb);
    expect(graded.durationS).toBeGreaterThan(200);
    expect(graded.evaluation.total).toBeGreaterThan(0.9);
  });
});

describe('repetición determinista — Práctica 8', () => {
  for (const route of ['ISO', 'ASA', 'MS'] as const) {
    it(`P8 ${route}: síntesis, aislamiento y análisis con reanudación tras dosificar, calentar y enfriar`, async () => {
      const h08 = await import('../helpers08');
      const { sanitizeOnResume08 } = await import('../../practices/practice-08/resume');
      const opts = { mode: 'PRACTICE' as const, seed: 8008, route };
      let nb: unknown = null;
      const r = record('p8', opts, () => h08.world08(opts), (w, resume) => {
        const out = h08.idealAttempt(route, 8008, [], resume, w);
        nb = out.nb;
        return out.w;
      }, sanitizeOnResume08);
      const { graded } = await verify('p8', r, nb);
      expect(graded.durationS).toBeGreaterThan(1000);
      expect(graded.evaluation.total).toBeGreaterThan(0.9);
    }, 300000);
  }
});

describe('repetición determinista — Práctica 9', () => {
  it('P9: atlas, soportes, marcha con centrífuga y confirmación con reanudación entre estaciones', async () => {
    const h09 = await import('../helpers09');
    const { sanitizeOnResume09 } = await import('../../practices/practice-09/resume');
    const opts = { mode: 'PRACTICE' as const, seed: 9009, scenarios: [] };
    let nb: unknown = null;
    const r = record('p9', opts, () => h09.world09(opts), (w, resume) => {
      const out = h09.idealAttempt09(9009, [], resume, w);
      nb = out.nb;
      return out.w;
    }, sanitizeOnResume09);
    const { graded } = await verify('p9', r, nb);
    expect(graded.durationS).toBeGreaterThan(200);
    expect(graded.evaluation.total).toBeGreaterThan(0.9);
  }, 300000);
});

describe('repetición determinista — Biología B01', () => {
  for (const seed of [1101, 7, 2026]) {
    it(`B01 semilla ${seed}: montaje, microscopio, lámina fija y estereoscopio con reanudación entre estaciones`, async () => {
      const hb = await import('../helpersB01');
      const { sanitizeOnResumeB01 } = await import('../../practices/practice-b01/resume');
      const { emptyB01Notebook } = await import('../../practices/practice-b01/notebook');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('b01', opts, () => hb.worldB01(opts), (w, resume) => {
        const out = hb.idealRouteB01(w, resume);
        const n = emptyB01Notebook(`b01-${seed.toString(36)}-x`);
        hb.fillNotebookB01(out.w, n, out.res);
        nb = n;
        return out.w;
      }, sanitizeOnResumeB01);
      const { graded } = await verify('b01', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.9);
    }, 300000);
  }
});

describe('repetición determinista — Biología B02', () => {
  for (const seed of [2202, 31]) {
    it(`B02 semilla ${seed}: cortes, raspado con Lugol, frotis y Elodea con reanudación entre muestras`, async () => {
      const hc = await import('../helpersB02');
      const { sanitizeOnResumeB02 } = await import('../../practices/practice-b02/resume');
      const { emptyB02Notebook } = await import('../../practices/practice-b02/notebook');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('b02', opts, () => hc.worldB02(opts), (w, resume) => {
        const out = hc.idealRouteB02(w, resume);
        const n = emptyB02Notebook(`b02-${seed.toString(36)}-x`);
        hc.fillNotebookB02(out.w, n, out.res);
        nb = n;
        return out.w;
      }, sanitizeOnResumeB02);
      const { graded } = await verify('b02', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.9);
    }, 300000);
  }
});

describe('repetición determinista — Biología B03', () => {
  for (const seed of [3303, 47]) {
    it(`B03 semilla ${seed}: membranas, difusión, diálisis, ósmosis y Elodea con reanudación entre etapas`, async () => {
      const hp = await import('../helpersB03');
      const { sanitizeOnResumeB03 } = await import('../../practices/practice-b03/resume');
      const { emptyB03Notebook } = await import('../../practices/practice-b03/notebook');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('b03', opts, () => hp.worldB03(opts), (w, resume) => {
        const out = hp.idealRouteB03(w, resume);
        const n = emptyB03Notebook(`b03-${seed.toString(36)}-x`);
        hp.fillNotebookB03(out.w, n, out.res);
        nb = n;
        return out.w;
      }, sanitizeOnResumeB03);
      const { graded } = await verify('b03', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Biología B04', () => {
  for (const seed of [4404, 59]) {
    it(`B04 semilla ${seed}: preparaciones, ensayos, Feulgen, catalasa y amilasa con reanudación entre etapas`, async () => {
      const hb4 = await import('../helpersB04');
      const { sanitizeOnResumeB04 } = await import('../../practices/practice-b04/resume');
      const { emptyB04Notebook } = await import('../../practices/practice-b04/notebook');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('b04', opts, () => hb4.worldB04(opts), (w, resume) => {
        const out = hb4.idealRouteB04(w, resume);
        const n = emptyB04Notebook(`b04-${seed.toString(36)}-x`);
        hb4.fillNotebookB04(out.w, n, out.res);
        nb = n;
        return out.w;
      }, sanitizeOnResumeB04);
      const { graded } = await verify('b04', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Biología B05', () => {
  for (const seed of [5505, 61]) {
    it(`B05 semilla ${seed}: preparaciones, catalasa, amilasa y papa al microscopio con reanudación entre estaciones`, async () => {
      const hb5 = await import('../helpersB05');
      const { sanitizeOnResumeB05 } = await import('../../practices/practice-b05/resume');
      const { emptyB05Notebook } = await import('../../practices/practice-b05/notebook');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('b05', opts, () => hb5.worldB05(opts), (w, resume) => {
        const out = hb5.idealRouteB05(w, resume);
        const n = emptyB05Notebook(`b05-${seed.toString(36)}-x`);
        hb5.fillNotebookB05(out.w, n, out.res);
        nb = n;
        return out.w;
      }, sanitizeOnResumeB05);
      const { graded } = await verify('b05', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Biología B06', () => {
  for (const [seed, scenarios] of [[2606, []], [67, ['SC-BACT-IMMERSION']]] as const) {
    it(`B06 semilla ${seed}: preparaciones frescas, protistas, láminas permanentes, marcas y medición con reanudación entre rutas`, async () => {
      const hb6 = await import('../helpersB06');
      const { sanitizeOnResumeB06 } = await import('../../practices/practice-b06/resume');
      const { emptyB06Notebook } = await import('../../practices/practice-b06/notebook');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [...scenarios] };
      let nb: unknown = null;
      const r = record('b06', opts, () => hb6.worldB06(opts), (w, resume) => {
        const out = hb6.idealRouteB06(w, resume);
        const n = emptyB06Notebook(`b06-${seed.toString(36)}-x`);
        hb6.fillNotebookB06(out.w, n, out.res);
        nb = n;
        return out.w;
      }, sanitizeOnResumeB06);
      const { graded } = await verify('b06', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.9);
    }, 300000);
  }
});

describe('repetición determinista — Biología B07', () => {
  for (const seed of [2607, 71]) {
    it(`B07 semilla ${seed}: medios, placas, frotis y Gram, controles, medida y reanudación`, async () => {
      const hb7 = await import('../helpersB07');
      const { sanitizeOnResumeB07 } = await import('../../practices/practice-b07/resume');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('b07', opts, () => hb7.worldB07(opts), (w, resume) => {
        const out = hb7.idealRouteB07(w, resume);
        nb = hb7.fillNotebookB07(out);
        return out.w;
      }, sanitizeOnResumeB07);
      const { graded } = await verify('b07', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('calificación en el servidor', () => {
  const opts = { mode: 'PRACTICE' as const, seed: 601 };
  const base = record('p6', opts, () => h6.world6(opts), (w) => {
    h6.cmd6(w, { type: 'confirmPpe' });
    h6.calibrate(w);
    return w;
  }, sanitizeOnResume6);
  const ctx = { attemptId: base.tape.attemptId, options: opts };
  const snap = () => snapshotOf(base.w, emptyP6Notebook());

  it('cambiar la incógnita o la semilla en el estado entregado queda marcado', () => {
    const s = snap();
    const params = (s.world as { params: { unknownMetal: string } }).params;
    params.unknownMetal = params.unknownMetal === 'Pb' ? 'Cu' : 'Pb';
    expect(gradeSnapshot('p6', s, ctx).issues).toContain('FIXED_STATE_CHANGED');
    expect(gradeSnapshot('p6', snap(), { ...ctx, attemptId: 'p6-zz-1' }).issues).toContain('SEED_MISMATCH');
  });

  it('un reloj inconsistente, el modo equivocado o una nota del cliente distinta quedan marcados', () => {
    const s = snap();
    (s.world as { timeS: number }).timeS += 100;
    expect(gradeSnapshot('p6', s, ctx).issues).toContain('CLOCK_INCONSISTENT');
    expect(gradeSnapshot('p6', snap(), { ...ctx, requiredMode: 'EVALUATION' }).issues).toContain('MODE_MISMATCH');
    expect(gradeSnapshot('p6', snap(), { ...ctx, clientScore: 1 }).issues).toContain('CLIENT_SCORE_MISMATCH');
    expect(gradeSnapshot('p6', snap(), { ...ctx, options: null }).issues).toEqual(['NO_TAPE']);
  });

  it('P5: crear materia en el tubo rompe la conservación de elementos', () => {
    const o = { mode: 'PRACTICE' as const, seed: 101 };
    const r = record('p5', o, () => h5.world5(o), (w) => w, sanitizeOnResume5);
    const s = snapshotOf(r.w, emptyP5Notebook());
    (s.world as { tube: { contents: { KCl: number } } }).tube.contents.KCl += 0.01;
    expect(gradeSnapshot('p5', s, { attemptId: r.tape.attemptId, options: o }).issues).toContain('NOT_CONSERVED');
  });

  it('una lectura inventada en el estado entregado no coincide con la repetición', async () => {
    const forged = snap();
    (forged.world as { evidence: Record<string, number> }).evidence.forged = 1;
    const graded = gradeSnapshot('p6', structuredClone(forged), ctx);
    const out = await replayTape(JSON.parse(JSON.stringify(base.tape)), forged, graded.evaluation);
    expect(out.exactState).toBe(false);
  });

  it('una cinta truncada no llega al estado entregado', async () => {
    const s = snap();
    const graded = gradeSnapshot('p6', structuredClone(s), ctx);
    const tape = { ...base.tape, entries: base.tape.entries.slice(0, 3) };
    const out = await replayTape(tape, s, graded.evaluation);
    expect(out.exactState).toBe(false);
    expect(out.status === 'MISMATCH' || out.status === 'OK').toBe(true);
  });
});

describe('repetición determinista — Biología B08', () => {
  for (const seed of [2608, 83]) {
    it(`B08 semilla ${seed}: par luz/oscuridad, BTB, extracción, cromatograma y reanudación`, async () => {
      const hb8 = await import('../helpersB08');
      const { sanitizeOnResumeB08 } = await import('../../practices/practice-b08/resume');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('b08', opts, () => hb8.worldB08(opts), (w, resume) => {
        const out = hb8.idealRouteB08(w, resume);
        nb = hb8.fillNotebookB08(out);
        return out.w;
      }, sanitizeOnResumeB08);
      const { graded } = await verify('b08', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Biología B09', () => {
  for (const seed of [20261030, 909]) {
    it(`B09 semilla ${seed}: órganos, cortes, Wiesner, láminas, medida y reanudación`, async () => {
      const hb9 = await import('../helpersB09');
      const { sanitizeOnResumeB09 } = await import('../../practices/practice-b09/resume');
      const { emptyB09Notebook } = await import('../../practices/practice-b09/notebook');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('b09', opts, () => hb9.worldB09(opts), (w, resume) => {
        const out = hb9.idealRouteB09(w, resume);
        const n = emptyB09Notebook('replay');
        hb9.fillNotebookB09(out.w, n, out.res);
        nb = n;
        return out.w;
      }, sanitizeOnResumeB09);
      const { graded } = await verify('b09', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Biología B10', () => {
  for (const seed of [20261031, 1010]) {
    it(`B10 semilla ${seed}: láminas, estereoscopio, modelos, huellas y reanudación`, async () => {
      const hb10 = await import('../helpersB10');
      const { sanitizeOnResumeB10 } = await import('../../practices/practice-b10/resume');
      const { emptyB10Notebook } = await import('../../practices/practice-b10/notebook');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('b10', opts, () => hb10.worldB10(opts), (w, resume) => {
        const out = hb10.idealRouteB10(w, resume);
        const n = emptyB10Notebook('replay');
        hb10.fillNotebookB10(out.w, n, out.res);
        nb = n;
        return out.w;
      }, sanitizeOnResumeB10);
      const { graded } = await verify('b10', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }

  const session = async () => {
    const hb10 = await import('../helpersB10');
    const { sanitizeOnResumeB10 } = await import('../../practices/practice-b10/resume');
    const { emptyB10Notebook } = await import('../../practices/practice-b10/notebook');
    const opts = { mode: 'PRACTICE' as const, seed: 1010, scenarios: [] };
    let nb: unknown = null;
    const r = record('b10', opts, () => hb10.worldB10(opts), (w, resume) => {
      const out = hb10.idealRouteB10(w, resume);
      const n = emptyB10Notebook('replay');
      hb10.fillNotebookB10(out.w, n, out.res);
      nb = n;
      return out.w;
    }, sanitizeOnResumeB10);
    const snap = snapshotOf(r.w, nb);
    const graded = gradeSnapshot('b10', structuredClone(snap), { attemptId: r.tape.attemptId, options: r.tape.options });
    return { r, snap, graded, tape: JSON.parse(JSON.stringify(r.tape)) as AttemptTape };
  };

  it('B10: inflar el mundo entregado no pasa la repetición, aunque la nota calculada suba', async () => {
    const { snap, graded, tape } = await session();
    const forged = [
      (w: any) => { for (const k of Object.keys(w.evidence)) if (k.startsWith('err:')) delete w.evidence[k]; w.evidence.forged = 1; },
      (w: any) => { for (const l of w.animal.labels) l.ok = true; w.animal.labels.push({ ...w.animal.labels[0], regionId: 'zz' }); },
      (w: any) => { for (const o of Object.values<any>(w.observations)) o.isObservationValid = true; delete w.observations[Object.keys(w.observations)[0]]; },
      (w: any) => { w.animal.identified.forged = { ok: true, guess: 'x' }; },
    ];
    for (const f of forged) {
      const s = structuredClone(snap) as AttemptSnapshot;
      f(s.world);
      // El servidor recalcula la nota del mundo entregado; la repetición lo contrasta con lo que de verdad pasó.
      let regraded;
      try {
        regraded = gradeSnapshot('b10', structuredClone(s), { attemptId: tape.attemptId, options: tape.options });
      } catch (e) {
        // Un mundo que la rúbrica ni siquiera puede leer se rechaza en la entrega.
        expect((e as Error).message).toBe('INVALID_NOTEBOOK');
        continue;
      }
      const out = await replayTape(tape, s, regraded.evaluation, { yieldEvery: 1e9 });
      expect(out.exactState).toBe(false);
    }
    // Una entrega honesta sigue validando, para que lo anterior no sea un falso positivo.
    const honest = await replayTape(tape, structuredClone(snap), graded.evaluation, { yieldEvery: 1e9 });
    expect(honest.exactState).toBe(true);
    expect(honest.status).toBe('OK');
  }, 300000);

  it('B10: una cinta recortada, alterada o de otro laboratorio no valida la entrega', async () => {
    const { snap, graded, tape } = await session();
    const run = (t: unknown) => replayTape(t as AttemptTape, structuredClone(snap), graded.evaluation, { yieldEvery: 1e9 });
    const cut = structuredClone(tape);
    cut.entries = cut.entries.slice(0, Math.floor(cut.entries.length / 2));
    expect((await run(cut)).exactState).toBe(false);
    const other = structuredClone(tape);
    (other.options as { seed: number }).seed = 7;
    expect((await run(other)).exactState).toBe(false);
    const lab = structuredClone(tape);
    lab.labId = 'b09';
    expect((await run(lab)).exactState).toBe(false);
    const junk = structuredClone(tape);
    junk.entries.splice(3, 0, [junk.entries[3][0], { type: 'labelRegion', modelId: '__proto__', regionId: 'constructor', part: 'x' }] as never);
    expect(await run(junk)).toMatchObject({ status: 'FAILED', error: 'BAD_TAPE' });
  }, 300000);

  it('B10: sesión desordenada con comandos rechazados: la cinta reproduce exactamente', async () => {
    const hb10 = await import('../helpersB10');
    const { sanitizeOnResumeB10 } = await import('../../practices/practice-b10/resume');
    const { emptyB10Notebook } = await import('../../practices/practice-b10/notebook');
    const { ANATOMY_MODELS } = await import('../../simulation/animal-world/catalog');
    const { dispatchAnimal } = await import('../../simulation/animal-world/world');
    const opts = { mode: 'PRACTICE' as const, seed: 5150, scenarios: [] };
    let s = 12345;
    const rnd = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
    const r = record('b10', opts, () => hb10.worldB10(opts), (w, resume) => {
      hb10.ppeB10(w);
      for (let i = 0; i < 400; i++) {
        const m = ANATOMY_MODELS[Math.floor(rnd() * ANATOMY_MODELS.length)];
        const reg = m.regions[Math.floor(rnd() * m.regions.length)];
        const cmds: any[] = [
          { type: 'openModel', modelId: m.id }, { type: 'orientModel', modelId: m.id, yawDeg: rnd() * 720 - 360, pitchDeg: rnd() * 120 - 60, zoom: 1 + rnd() },
          { type: 'labelRegion', modelId: m.id, regionId: reg?.id ?? 'a', part: reg?.part ?? 'x' }, { type: 'turnCoarse', deltaTurns: rnd() - 0.5 },
          { type: 'setPower', device: 'microscope', on: rnd() < 0.5 }, { type: 'selectObjective', objectiveX: [4, 10, 40][Math.floor(rnd() * 3)] },
          { type: 'identifyModel', modelId: m.id, guess: m.taxon }, { type: 'wipe', targetId: 'nope', toolId: 'lp' }, { type: 'captureObservation', instrument: 'compound' },
        ];
        dispatchAnimal(w, cmds[Math.floor(rnd() * cmds.length)]);
        if (i === 200) w = resume(w);
        if (i % 7 === 0) hb10.runA(w, rnd() * 2);
      }
      return w;
    }, sanitizeOnResumeB10);
    await verify('b10', r, emptyB10Notebook('replay'));
  }, 300000);
});

describe('repetición determinista — Física F101', () => {
  for (const seed of [20261107, 101]) {
    it(`F101 semilla ${seed}: dimensiones, masa y volumen, equilibrio, sensor y reanudación`, async () => {
      const hf = await import('../helpersF101');
      const { sanitizeOnResumeF101 } = await import('../../practices/practice-f101/resume');
      const { newPracticeF101World } = await import('../../practices/practice-f101');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f101', opts, () => newPracticeF101World(opts), (w, resume) => {
        const out = hf.idealRoute(seed, [], undefined, w, resume);
        nb = hf.fillNotebook(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF101);
      const { graded } = await verify('f101', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F102', () => {
  for (const seed of [20261102, 102]) {
    it(`F102 semilla ${seed}: nivelación, MRU, MRUA con cinta, caída libre, filtros y reanudación`, async () => {
      const hf = await import('../helpersF102');
      const { sanitizeOnResumeF102 } = await import('../../practices/practice-f102/resume');
      const { newPracticeF102World } = await import('../../practices/practice-f102');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f102', opts, () => newPracticeF102World(opts), (w, resume) => {
        const out = hf.idealRouteF2(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF2(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF102);
      const { graded } = await verify('f102', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F103', () => {
  for (const seed of [20261103, 103]) {
    it(`F103 semilla ${seed}: soporte, fotopuerta, barrido de ángulos, altura y viento, trayectoria y reanudación`, async () => {
      const hf = await import('../helpersF103');
      const { sanitizeOnResumeF103 } = await import('../../practices/practice-f103/resume');
      const { newPracticeF103World } = await import('../../practices/practice-f103');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f103', opts, () => newPracticeF103World(opts), (w, resume) => {
        const out = hf.idealRouteF3(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF3(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF103);
      const { graded } = await verify('f103', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F04', () => {
  for (const seed of [20261104, 104]) {
    it(`F04 semilla ${seed}: balanza, diagramas, nivel, polea, ensayos, barrido de masa, tercera ley y reanudación`, async () => {
      const hf = await import('../helpersF04');
      const { sanitizeOnResumeF04 } = await import('../../practices/practice-f04/resume');
      const { newPracticeF04World } = await import('../../practices/practice-f04');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f04', opts, () => newPracticeF04World(opts), (w, resume) => {
        const out = hf.idealRouteF4(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF4(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF04);
      const { graded } = await verify('f04', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F05', () => {
  for (const seed of [20261113, 105]) {
    it(`F05 semilla ${seed}: balanza, diagramas, célula de carga, tirones, barrido de carga, ángulos críticos, bajada y reanudación`, async () => {
      const hf = await import('../helpersF05');
      const { sanitizeOnResumeF05 } = await import('../../practices/practice-f05/resume');
      const { newPracticeF05World } = await import('../../practices/practice-f05');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f05', opts, () => newPracticeF05World(opts), (w, resume) => {
        const out = hf.idealRouteF5(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF5(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF05);
      const { graded } = await verify('f05', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F30', () => {
  for (const seed of [20261206, 130]) {
    it(`F30 semilla ${seed}: cero a oscuras, alineación, rendija simple, doble rendija, serie en distancia y reanudación`, async () => {
      const hf = await import('../helpersF30');
      const { sanitizeOnResumeF30 } = await import('../../practices/practice-f30/resume');
      const { newPracticeF30World } = await import('../../practices/practice-f30');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f30', opts, () => newPracticeF30World(opts), (w, resume) => {
        const out = hf.idealRouteF30(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF30(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF30);
      const { graded } = await verify('f30', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('agente al azar en todas las prácticas', () => {
  const SESSIONS = Number(process.env.FUZZ_SESSIONS ?? 3);
  const failures: Record<string, Set<string>> = {};
  const note = (lab: string, what: string) => void (failures[lab] ??= new Set()).add(what.slice(0, 220));

  for (const labId of GRADED_LABS) {
    it(`${labId}: una sesión desordenada no revienta, no deja NaN y se repite idéntica`, async () => {
      const src = corpus.get(labId);
      if (!src) return; // Filtrado con -t: sin cinta de partida no hay nada que mutar.
      for (let s = 0; s < SESSIONS; s++) {
        for (const problem of await messySession(labId, src, 7000 + s)) note(labId, problem);
      }
      if (process.env.FUZZ_REPORT) appendFileSync(process.env.FUZZ_REPORT, `${labId}\t${[...(failures[labId] ?? [])].join('\n\t')}\n`);
      expect([...(failures[labId] ?? [])]).toEqual([]);
    }, 120000 * SESSIONS + 60000);

    it(`${labId}: una cinta con basura termina en un resultado, nunca en un cuelgue`, async () => {
      const src = corpus.get(labId);
      if (!src) return;
      for (let s = 0; s < SESSIONS; s++) {
        const r = lcg(9000 + s);
        const tape = structuredClone(src.tape);
        tape.entries = tape.entries.map(([t, c]) => [t, c === RESUME || r() > 0.2 ? c : mutateCommand(c, src.tape, r, true, s % 2 === 0)] as TapeEntry);
        const before = JSON.stringify(Object.prototype);
        const a = ADAPTERS[labId];
        const world = JSON.parse(JSON.stringify(a.create(tape.options))) as AttemptSnapshot['world'];
        const out = await replayTape(tape, { world, notebook: src.notebook, ppe: true, mode: src.mode } as AttemptSnapshot, { total: 0, needsTeacherReview: [], components: [] }, { yieldEvery: 1e9 });
        expect(['OK', 'MISMATCH', 'FAILED']).toContain(out.status);
        expect(JSON.stringify(Object.prototype)).toBe(before);
        expect(({} as Record<string, unknown>).polluted).toBeUndefined();
      }
    }, 600000);
  }
});

function lcg(seed: number) {
  let s = seed >>> 0;
  return () => (s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
}

/** Valores que el corpus usa en cada campo: cambiar un id por otro válido llega más lejos que inventarlo. */
function fieldValues(tape: AttemptTape) {
  const by = new Map<string, unknown[]>();
  for (const [, c] of tape.entries) {
    if (c === RESUME || typeof c !== 'object' || !c) continue;
    for (const [k, v] of Object.entries(c)) {
      if (k !== 'type' && (typeof v === 'string' || typeof v === 'number' || typeof v === 'boolean')) by.set(k, [...(by.get(k) ?? []), v]);
    }
  }
  return by;
}

const NASTY: unknown[] = [NaN, Infinity, -Infinity, null, undefined, -1, 1e9, '', 'nope', '__proto__', 'constructor', [], {}];

function mutateCommand(cmd: unknown, tape: AttemptTape, r: () => number, garbage: boolean, proto = false): unknown {
  const c = structuredClone(cmd) as Record<string, unknown>;
  const keys = Object.keys(c).filter((k) => k !== 'type');
  if (!keys.length) return garbage && r() < 0.3 ? { ...c, type: 'nope' } : c;
  const k = keys[Math.floor(r() * keys.length)];
  if (garbage) {
    if (r() < 0.1) delete c[k];
    else {
      // Con `__proto__` la cinta se rechaza entera: las demás sesiones prueban hasta dónde aguanta el resto de la basura.
      const pool = proto ? NASTY : NASTY.filter((x) => x !== '__proto__' && x !== 'constructor');
      c[k] = pool[Math.floor(r() * pool.length)];
    }
    return c;
  }
  const pool = fieldValues(tape).get(k);
  if (typeof c[k] === 'number' && r() < 0.6) c[k] = (c[k] as number) * (r() * 3 - 0.5) + (r() - 0.5);
  else if (pool?.length) c[k] = pool[Math.floor(r() * pool.length)];
  return c;
}

function firstDiff(a: unknown, b: unknown, path = '', out: string[] = []): string[] {
  if (out.length > 5 || path === '.events' || path.includes('stage:')) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) firstDiff((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`, out);
  } else if (a !== b && !(a == null && b == null)) out.push(`${path}: ${JSON.stringify(a)?.slice(0, 40)} ≠ ${JSON.stringify(b)?.slice(0, 40)}`);
  return out;
}

function badNumbers(o: unknown, path = '', out: string[] = [], seen = new Set<unknown>()): string[] {
  if (typeof o === 'number') {
    if (!Number.isFinite(o)) out.push(path);
  } else if (o && typeof o === 'object' && !seen.has(o)) {
    seen.add(o);
    for (const [k, v] of Object.entries(o)) badNumbers(v, `${path}.${k}`, out, seen);
  }
  return out;
}

/** Una lectura marcada inválida puede no tener valor (fuera de rango, balanza inestable): es su forma de decirlo. El resto no admite NaN. */
function unexpectedNaN(w: unknown) {
  return badNumbers(w).filter((path) => {
    const m = /^\.readings\.([^.]+)\.value$/.exec(path);
    return !(m && (w as { readings: Record<string, { valid?: boolean }> }).readings[m[1]].valid === false);
  });
}

/**
 * Parte de la cinta real, la desordena, borra, repite y altera con valores razonables (lo que podría hacer un estudiante torpe), y la ejecuta
 * como el runtime. Devuelve los problemas: excepciones, NaN, nota fuera de rango, sospechas falsas de manipulación o repetición distinta.
 */
async function messySession(labId: GradedLab, src: { tape: AttemptTape; notebook: unknown; mode: unknown }, seed: number): Promise<string[]> {
  const problems: string[] = [];
  const a = ADAPTERS[labId];
  const r = lcg(seed);
  const options = src.tape.options;
  let w = a.create(options) as { tick: number; seed: number; params: { dtS: number } };
  const entries: TapeEntry[] = [];
  const list = src.tape.entries.filter(([, c]) => c !== RESUME);
  // Se aprovecha el orden real con perturbaciones locales: mantiene la práctica avanzando en vez de morir en los primeros rechazos.
  const script: Array<[number, unknown]> = [];
  for (let i = 0; i < list.length; i++) {
    const roll = r();
    const j = Math.min(list.length - 1, Math.max(0, i + Math.floor((r() - 0.5) * 12)));
    if (roll < 0.08) continue;
    script.push([list[i][0], roll < 0.2 ? list[j][1] : roll < 0.32 ? mutateCommand(list[i][1], src.tape, r, false) : list[i][1]]);
    if (roll > 0.95) script.push([list[i][0], list[i][1]]);
  }
  const latchEvery = Math.max(1, Math.round(1 / w.params.dtS));
  const c0 = a.conserved(w as never);
  let drift = '';
  let idx = 0;
  let last = 0;
  const started = Date.now();
  try {
    for (const [tick, cmd] of script) {
      if (Date.now() - started > 60000) break;
      const delta = Math.min(Math.max(0, tick - last), 600);
      last = tick;
      for (let i = 0; i < delta; i++) {
        a.step(w as never);
        if (w.tick % latchEvery === 0) a.latch(w as never, src.notebook);
      }
      idx++;
      entries.push([w.tick, JSON.parse(JSON.stringify(cmd))]);
      a.dispatch(w as never, cmd);
      a.latch(w as never, src.notebook);
      if (!drift) {
        const now = a.conserved(w as never);
        const k = Object.keys(c0).find((x) => Math.abs((now[x] ?? 0) - c0[x]) > 1e-9 * Math.max(1, Math.abs(c0[x])));
        if (k) drift = `${k}: ${c0[k]} → ${now[k]} tras ${JSON.stringify(cmd).slice(0, 110)}`;
      }
      if (idx % 150 === 0) {
        const back = JSON.parse(JSON.stringify(w));
        a.sanitize(back);
        entries.push([back.tick, RESUME]);
        w = back;
      }
      if (idx % 40 === 0) {
        const bad = unexpectedNaN(w);
        if (bad.length) {
          problems.push(`NaN en ${bad[0]} tras ${JSON.stringify(cmd).slice(0, 110)}`);
          return problems;
        }
      }
    }
  } catch (e) {
    problems.push(`excepción: ${(e as Error).message} en ${JSON.stringify(entries[entries.length - 1]?.[1]).slice(0, 120)}`);
    return problems;
  }
  const bad = unexpectedNaN(w);
  if (bad.length) problems.push(`NaN al final en ${bad[0]}`);
  const attemptId = `${labId}-${w.seed.toString(36)}-fuzz`;
  const snap = snapshotOf(w, src.notebook);
  (snap as { mode: unknown }).mode = src.mode;
  let graded;
  try {
    graded = gradeSnapshot(labId, structuredClone(snap), { attemptId, options });
  } catch (e) {
    problems.push(`calificación: ${(e as Error).message}`);
    return problems;
  }
  if (!(graded.evaluation.total >= 0 && graded.evaluation.total <= 1)) problems.push(`nota fuera de rango: ${graded.evaluation.total}`);
  // Un estudiante torpe no es un tramposo: ninguna de estas marcas debe saltar con una sesión honesta.
  const falseFlags = graded.issues.filter((x) => x !== 'CLIENT_SCORE_MISMATCH');
  if (falseFlags.length) problems.push(`sospecha falsa: ${falseFlags.join(',')} ${drift}`);
  const out = await replayTape({ v: 1, labId, attemptId, options, entries } as AttemptTape, structuredClone(snap), graded.evaluation, { yieldEvery: 1e9 });
  if (out.error) problems.push(`repetición: ${out.error}`);
  else if (!out.exactState) {
    // Se repite aquí para señalar la primera diferencia: sin ella, el fallo no dice nada.
    let v = a.create(options) as { tick: number };
    for (const [tick, cmd] of entries) {
      while (v.tick < tick) { a.step(v as never); if (v.tick % latchEvery === 0) a.latch(v as never, src.notebook); }
      if (cmd === RESUME) { v = JSON.parse(JSON.stringify(v)); a.sanitize(v as never); }
      else { a.dispatch(v as never, cmd); a.latch(v as never, src.notebook); }
    }
    while (v.tick < w.tick) { a.step(v as never); if (v.tick % latchEvery === 0) a.latch(v as never, src.notebook); }
    a.latch(v as never, src.notebook);
    problems.push(`la repetición no llega al mismo estado: ${firstDiff(v, snap.world).slice(0, 4).join(' | ')}`);
  }
  else if (out.status !== 'OK') problems.push(`la repetición da otra nota: ${out.replayScore} vs ${graded.evaluation.total}`);
  return problems;
}

describe('repetición determinista — Física F06', () => {
  for (const seed of [20261113, 106]) {
    it(`F06 semilla ${seed}: balanza, calibración del resorte, sensores, disparos, alturas, péndulo, pérdidas y reanudación`, async () => {
      const hf = await import('../helpersF06');
      const { sanitizeOnResumeF06 } = await import('../../practices/practice-f06/resume');
      const { newPracticeF06World } = await import('../../practices/practice-f06');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f06', opts, () => newPracticeF06World(opts), (w, resume) => {
        const out = hf.idealRouteF6(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF6(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF06);
      const { graded } = await verify('f06', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F07', () => {
  for (const seed of [20261113, 107]) {
    it(`F07 semilla ${seed}: masas, nivelación, sensores, choques elásticos, velcro, centro de masa y reanudación`, async () => {
      const hf = await import('../helpersF07');
      const { sanitizeOnResumeF07 } = await import('../../practices/practice-f07/resume');
      const { newPracticeF07World } = await import('../../practices/practice-f07');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f07', opts, () => newPracticeF07World(opts), (w, resume) => {
        const out = hf.idealRouteF7(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF7(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF07);
      const { graded } = await verify('f07', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F08', () => {
  for (const seed of [20261114, 108]) {
    it(`F08 semilla ${seed}: masas, calibre, encoder en cero, eje, disco, aro, masas corredizas, eje desplazado y reanudación`, async () => {
      const hf = await import('../helpersF08');
      const { sanitizeOnResumeF08 } = await import('../../practices/practice-f08/resume');
      const { newPracticeF08World } = await import('../../practices/practice-f08');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f08', opts, () => newPracticeF08World(opts), (w, resume) => {
        const out = hf.idealRouteF8(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF8(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF08);
      const { graded } = await verify('f08', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F09', () => {
  for (const seed of [20261115, 109]) {
    it(`F09 semilla ${seed}: masas, sensores, masa orbitante, cuatro velocidades, dos tirones, conservación de L y reanudación`, async () => {
      const hf = await import('../helpersF09');
      const { sanitizeOnResumeF09 } = await import('../../practices/practice-f09/resume');
      const { newPracticeF09World } = await import('../../practices/practice-f09');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f09', opts, () => newPracticeF09World(opts), (w, resume) => {
        const out = hf.idealRouteF9(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF9(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF09);
      const { graded } = await verify('f09', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F10', () => {
  for (const seed of [20261116, 110]) {
    it(`F10 semilla ${seed}: pesos, centro de masa, reacciones en cuatro posiciones, escalones elásticos, ciclo plástico y reanudación`, async () => {
      const hf = await import('../helpersF10');
      const { sanitizeOnResumeF10 } = await import('../../practices/practice-f10/resume');
      const { newPracticeF10World } = await import('../../practices/practice-f10');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f10', opts, () => newPracticeF10World(opts), (w, resume) => {
        const out = hf.idealRouteF10(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF10(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF10);
      const { graded } = await verify('f10', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F11', () => {
  for (const seed of [20261117, 111]) {
    it(`F11 semilla ${seed}: perfiles de presión en agua y salmuera, densidades, empuje en el vaso de rebose, flotación y reanudación`, async () => {
      const hf = await import('../helpersF11');
      const { sanitizeOnResumeF11 } = await import('../../practices/practice-f11/resume');
      const { newPracticeF11World } = await import('../../practices/practice-f11');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f11', opts, () => newPracticeF11World(opts), (w, resume) => {
        const out = hf.idealRouteF11(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF11(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF11);
      const { graded } = await verify('f11', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F12', () => {
  for (const seed of [20261118, 112]) {
    it(`F12 semilla ${seed}: circuito purgado, sensores en cero, cinco caudales, recolección cronometrada, tramo rugoso y reanudación`, async () => {
      const hf = await import('../helpersF12');
      const { sanitizeOnResumeF12 } = await import('../../practices/practice-f12/resume');
      const { newPracticeF12World } = await import('../../practices/practice-f12');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f12', opts, () => newPracticeF12World(opts), (w, resume) => {
        const out = hf.idealRouteF12(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF12(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF12);
      const { graded } = await verify('f12', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F13', () => {
  for (const seed of [20261119, 113]) {
    it(`F13 semilla ${seed}: resorte con pestillo y protección, detector en cero y calibrado, tres masas, oscilaciones, péndulo con fotopuerta y reanudación`, async () => {
      const hf = await import('../helpersF13');
      const { sanitizeOnResumeF13 } = await import('../../practices/practice-f13/resume');
      const { newPracticeF13World } = await import('../../practices/practice-f13');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f13', opts, () => newPracticeF13World(opts), (w, resume) => {
        const out = hf.idealRouteF13(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF13(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF13);
      const { graded } = await verify('f13', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F14', () => {
  for (const seed of [20261120, 114]) {
    it(`F14 semilla ${seed}: oscilador con topes y cubierta, cámara calibrada, sin pérdidas, émbolo, tres regímenes, barrido forzado y reanudación`, async () => {
      const hf = await import('../helpersF14');
      const { sanitizeOnResumeF14 } = await import('../../practices/practice-f14/resume');
      const { newPracticeF14World } = await import('../../practices/practice-f14');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f14', opts, () => newPracticeF14World(opts), (w, resume) => {
        const out = hf.idealRouteF14(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF14(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF14);
      const { graded } = await verify('f14', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F15', () => {
  for (const seed of [20261121, 115]) {
    it(`F15 semilla ${seed}: cuerda calibrada, pulso con reflejo, tres modos, retardo del clic a dos temperaturas, pulsaciones y reanudación`, async () => {
      const hf = await import('../helpersF15');
      const { sanitizeOnResumeF15 } = await import('../../practices/practice-f15/resume');
      const { newPracticeF15World } = await import('../../practices/practice-f15');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f15', opts, () => newPracticeF15World(opts), (w, resume) => {
        const out = hf.idealRouteF15(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF15(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF15);
      const { graded } = await verify('f15', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F16', () => {
  for (const seed of [20261122, 116]) {
    it(`F16 semilla ${seed}: sondas calibradas, C_cal, mezclas con Al y Cu, conducción en dos barras y reanudación`, async () => {
      const hf = await import('../helpersF16');
      const { sanitizeOnResumeF16 } = await import('../../practices/practice-f16/resume');
      const { newPracticeF16World } = await import('../../practices/practice-f16');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f16', opts, () => newPracticeF16World(opts), (w, resume) => {
        const out = hf.idealRouteF16(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF16(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF16);
      const { graded } = await verify('f16', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F17', () => {
  for (const seed of [20261123, 117]) {
    it(`F17 semilla ${seed}: sensor calibrado, serie de Coulomb, superposición, mapa del papel y reanudación`, async () => {
      const hf = await import('../helpersF17');
      const { sanitizeOnResumeF17 } = await import('../../practices/practice-f17/resume');
      const { newPracticeF17World } = await import('../../practices/practice-f17');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f17', opts, () => newPracticeF17World(opts), (w, resume) => {
        const out = hf.idealRouteF17(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF17(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF17);
      const { graded } = await verify('f17', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F18', () => {
  for (const seed of [20261124, 118]) {
    it(`F18 semilla ${seed}: componentes, carga, dos descargas, onda cuadrada, placas con aire y lámina a V fija y Q fija, y reanudación`, async () => {
      const hf = await import('../helpersF18');
      const { sanitizeOnResumeF18 } = await import('../../practices/practice-f18/resume');
      const { newPracticeF18World } = await import('../../practices/practice-f18');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f18', opts, () => newPracticeF18World(opts), (w, resume) => {
        const out = hf.idealRouteF18(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF18(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF18);
      const { graded } = await verify('f18', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F19', () => {
  for (const seed of [20261125, 119]) {
    it(`F19 semilla ${seed}: multímetros calibrados, continuidad y R de cada componente, curvas de dos resistores, lámpara y reanudación`, async () => {
      const hf = await import('../helpersF19');
      const { sanitizeOnResumeF19 } = await import('../../practices/practice-f19/resume');
      const { newPracticeF19World } = await import('../../practices/practice-f19');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f19', opts, () => newPracticeF19World(opts), (w, resume) => {
        const out = hf.idealRouteF19(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF19(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF19);
      const { graded } = await verify('f19', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F20', () => {
  for (const seed of [20261126, 120]) {
    it(`F20 semilla ${seed}: mapa de la placa, serie y paralelo con sensores calibrados, red mixta a 10 V, rama abierta y reanudación`, async () => {
      const hf = await import('../helpersF20');
      const { sanitizeOnResumeF20 } = await import('../../practices/practice-f20/resume');
      const { newPracticeF20World } = await import('../../practices/practice-f20');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f20', opts, () => newPracticeF20World(opts), (w, resume) => {
        const out = hf.idealRouteF20(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF20(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF20);
      const { graded } = await verify('f20', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F21', () => {
  for (const seed of [20261127, 121]) {
    it(`F21 semilla ${seed}: campo terrestre, mapa del imán, superposición, bobina contra I y N, y reanudación`, async () => {
      const hf = await import('../helpersF21');
      const { sanitizeOnResumeF21 } = await import('../../practices/practice-f21/resume');
      const { newPracticeF21World } = await import('../../practices/practice-f21');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f21', opts, () => newPracticeF21World(opts), (w, resume) => {
        const out = hf.idealRouteF21(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF21(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF21);
      const { graded } = await verify('f21', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F22', () => {
  for (const seed of [20261128, 122]) {
    it(`F22 semilla ${seed}: circuito, ceros y tara, F contra I, L y B en la balanza, varilla y espira en el electroimán y reanudación`, async () => {
      const hf = await import('../helpersF22');
      const { sanitizeOnResumeF22 } = await import('../../practices/practice-f22/resume');
      const { newPracticeF22World } = await import('../../practices/practice-f22');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f22', opts, () => newPracticeF22World(opts), (w, resume) => {
        const out = hf.idealRouteF22(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF22(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF22);
      const { graded } = await verify('f22', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F23', () => {
  for (const seed of [20261129, 123]) {
    it(`F23 semilla ${seed}: orientación, circuito y resistencias, tres pasadas, doble rapidez, imán invertido, bobina de 400 vueltas, Lenz con carga y reanudación`, async () => {
      const hf = await import('../helpersF23');
      const { sanitizeOnResumeF23 } = await import('../../practices/practice-f23/resume');
      const { newPracticeF23World } = await import('../../practices/practice-f23');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f23', opts, () => newPracticeF23World(opts), (w, resume) => {
        const out = hf.idealRouteF23(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF23(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF23);
      const { graded } = await verify('f23', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F24', () => {
  for (const seed of [20261130, 124]) {
    it(`F24 semilla ${seed}: inspección con el rotor bloqueado, tres rapideces, carga, otro rotor, entrehierro ancho, balance y reanudación`, async () => {
      const hf = await import('../helpersF24');
      const { sanitizeOnResumeF24 } = await import('../../practices/practice-f24/resume');
      const { newPracticeF24World } = await import('../../practices/practice-f24');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f24', opts, () => newPracticeF24World(opts), (w, resume) => {
        const out = hf.idealRouteF24(seed, [], undefined, w, resume, true);
        nb = hf.fillNotebookF24(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF24);
      const { graded } = await verify('f24', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F25', () => {
  for (const seed of [20261201, 125]) {
    it(`F25 semilla ${seed}: sonda con cero, bobina y resistores medidos, tres ascensos, régimen, extinciones con 5 Ω y 10 Ω, y reanudación`, async () => {
      const hf = await import('../helpersF25');
      const { sanitizeOnResumeF25 } = await import('../../practices/practice-f25/resume');
      const { newPracticeF25World } = await import('../../practices/practice-f25');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f25', opts, () => newPracticeF25World(opts), (w, resume) => {
        const out = hf.idealRouteF25(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF25(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF25);
      const { graded } = await verify('f25', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F26', () => {
  for (const seed of [20261202, 126]) {
    it(`F26 semilla ${seed}: componentes, carga, tres ensayos LC (dos configuraciones), picos y cuarto de período, y reanudación`, async () => {
      const hf = await import('../helpersF26');
      const { sanitizeOnResumeF26 } = await import('../../practices/practice-f26/resume');
      const { newPracticeF26World } = await import('../../practices/practice-f26');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f26', opts, () => newPracticeF26World(opts), (w, resume) => {
        const out = hf.idealRouteF26(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF26(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF26);
      const { graded } = await verify('f26', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F27', () => {
  for (const seed of [20261203, 127]) {
    it(`F27 semilla ${seed}: componentes con el LCR, barrido con fase, tres repeticiones en f₀, timbre con la cuadrada, permutación y reanudación`, async () => {
      const hf = await import('../helpersF27');
      const { sanitizeOnResumeF27 } = await import('../../practices/practice-f27/resume');
      const { newPracticeF27World } = await import('../../practices/practice-f27');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f27', opts, () => newPracticeF27World(opts), (w, resume) => {
        const out = hf.idealRouteF27(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF27(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF27);
      const { graded } = await verify('f27', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F28', () => {
  for (const seed of [20261204, 128]) {
    it(`F28 semilla ${seed}: red calibrada con el Hg, líneas solares, ley de la distancia, panel, Malus, filtros y reanudación`, async () => {
      const hf = await import('../helpersF28');
      const { sanitizeOnResumeF28 } = await import('../../practices/practice-f28/resume');
      const { newPracticeF28World } = await import('../../practices/practice-f28');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f28', opts, () => newPracticeF28World(opts), (w, resume) => {
        const out = hf.idealRouteF28(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF28(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF28);
      const { graded } = await verify('f28', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});

describe('repetición determinista — Física F29', () => {
  for (const seed of [20261205, 129]) {
    it(`F29 semilla ${seed}: reflexión, refracción con Fresnel, ángulo crítico, espejo cóncavo a tres distancias, convexo y reanudación`, async () => {
      const hf = await import('../helpersF29');
      const { sanitizeOnResumeF29 } = await import('../../practices/practice-f29/resume');
      const { newPracticeF29World } = await import('../../practices/practice-f29');
      const opts = { mode: 'PRACTICE' as const, seed, scenarios: [] };
      let nb: unknown = null;
      const r = record('f29', opts, () => newPracticeF29World(opts), (w, resume) => {
        const out = hf.idealRouteF29(seed, [], undefined, w, resume);
        nb = hf.fillNotebookF29(out.w, out.ids);
        return out.w;
      }, sanitizeOnResumeF29);
      const { graded } = await verify('f29', r, nb);
      expect(graded.evaluation.total).toBeGreaterThan(0.85);
    }, 300000);
  }
});
