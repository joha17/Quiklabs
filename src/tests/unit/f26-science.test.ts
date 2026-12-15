/**
 * F26 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (L = 0,1 H y C = 100 µF ⇒ f₀ = 50,33 Hz;
 * 100 µF a 5 V ⇒ 1,25 mJ; a T/4 toda la energía en la bobina con i = 0,158 A) y el motor contra ellos: solución
 * exacta del lazo, registro del osciloscopio, desfase de 90°, decaimiento por la resistencia, balance de energía.
 */
import { describe, expect, it } from 'vitest';
import {
  dampedPeriod, energyC, energyL, expm2, f0LC, freeRLC, iMaxLC, logDecrement, periodLC, qFactor, rCritical, rFromDecrement, rlcMatrix, solve2,
} from '../../simulation/models/f26/equations';
import { uEnergy, uF0 } from '../../simulation/models/f26/uncertainty';
import { F26_REFERENCE as R } from '../../simulation/models/f26/reference';
import { energyResidualF26, SF26, storedEnergyF26 } from '../../simulation/f26-world/world';
import type { F26Command } from '../../simulation/f26-world/commands';
import type { F26Params } from '../../simulation/f26-world/types';
import { evaluateF26, notebookIssuesF26 } from '../../practices/practice-f26/rubric';
import * as h from '../helpersF26';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

/** Banco preparado y armado con 100 µF y 100 mH, cargado a 5 V con S1 ya abierto. */
function bench(mode: F26Params['scientificMode'] = 'CURRICULAR', scenarios: string[] = []) {
  const w = h.worldF26({ scientificMode: mode, scenarios: scenarios as never });
  const C = (c: F26Command) => h.cmdF26(w, c);
  const run = (s: number) => h.runF26(w, s);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  h.prepareRoute(() => w, C, run);
  h.mountRoute(() => w, C, run, 'c100u', 'l100m');
  h.buildRoute(() => w, C);
  h.chargeRoute(() => w, C, run);
  return { w, C, run };
}

describe('F26 — oráculos de la especificación', () => {
  it('f₀ = 1/(2π√(LC)) = 50,329 Hz y T = 19,869 ms', () => {
    const f = R.frequency;
    expect(rel(f0LC(f.L, f.C), f.f0)).toBeLessThan(1e-7);
    expect(rel(periodLC(f.L, f.C), f.T)).toBeLessThan(1e-5);
    // Con R pequeña el período amortiguado apenas cambia.
    expect(rel(dampedPeriod(f.L, f.C, 3.2), f.T)).toBeLessThan(0.002);
  });

  it('energía: U₀ = ½CV² = 1,25 mJ; a T/4, i = V₀√(C/L) y ½Li² = U₀', () => {
    const e = R.energy;
    expect(energyC(e.C, e.V0)).toBeCloseTo(e.U0, 12);
    const q = R.quarter;
    expect(iMaxLC(q.V0, q.L, q.C)).toBeCloseTo(q.i, 6);
    expect(energyL(q.L, iMaxLC(q.V0, q.L, q.C))).toBeCloseTo(q.UL, 12);
  });

  it('solución exacta: e^{At} reproduce la oscilación libre y conserva energía con R = 0', () => {
    const f = R.frequency;
    const A = rlcMatrix(f.L, f.C, 0, 0);
    const [v, i] = solve2(A, [0, 0], [5, 0], periodLC(f.L, f.C) / 4);
    expect(Math.abs(v)).toBeLessThan(1e-9);
    expect(Math.abs(i)).toBeCloseTo(R.quarter.i, 6);
    const free = freeRLC(f.L, f.C, 0, 5, periodLC(f.L, f.C) / 2);
    expect(free.v).toBeCloseTo(-5, 9);
    // e^{A·0} = I y e^{A(t1+t2)} = e^{At1}·e^{At2}.
    expm2(A, 0).forEach((x, k) => expect(x).toBeCloseTo([1, 0, 0, 1][k], 15));
    const a = expm2(A, 0.003);
    const b = expm2(A, 0.004);
    const ab = expm2(A, 0.007);
    const prod = [a[0] * b[0] + a[1] * b[2], a[0] * b[1] + a[1] * b[3], a[2] * b[0] + a[3] * b[2], a[2] * b[1] + a[3] * b[3]];
    prod.forEach((x, k) => expect(x).toBeCloseTo(ab[k], 12));
  });

  it('casos extremos: sobreamortiguado sin desbordes; Q, R crítica y decremento', () => {
    const A = rlcMatrix(0.1, 100e-6, 1e5, 0);
    const m = expm2(A, 10);
    m.forEach((x) => expect(Number.isFinite(x)).toBe(true));
    expect(rCritical(0.1, 100e-6)).toBeCloseTo(63.2456, 3);
    expect(qFactor(0.1, 100e-6, 3.2)).toBeCloseTo(9.882, 3);
    const d = logDecrement(5, 5 * Math.exp(-0.3), 3);
    expect(d).toBeCloseTo(0.1, 12);
    expect(rFromDecrement(0.1, d, 0.02)).toBeCloseTo(1, 12);
    expect(Number.isNaN(f0LC(0, 1))).toBe(true);
  });

  it('incertidumbre: u(f₀) = f₀·½√((uL/L)² + (uC/C)²) y u(U) por propagación', () => {
    const f0 = f0LC(0.1, 100e-6);
    expect(uF0(f0, 0.1, 0.003, 100e-6, 4e-6)).toBeCloseTo(f0 * 0.5 * Math.hypot(0.03, 0.04), 9);
    expect(uEnergy(0.00125, 100e-6, 1e-6, 5, 0.05)).toBeGreaterThan(0);
  });
});

describe('F26 — motor del lazo', () => {
  it('el osciloscopio registra la oscilación: período y picos como el modelo', () => {
    const { w, C, run } = bench();
    expect(Math.abs(w.vNode - 5)).toBeLessThan(0.01);
    C({ type: 'armScope' });
    run(0.1);
    C({ type: 'setS2', on: true });
    h.waitRun(() => w, run, 2);
    const run0 = w.runs[w.runOrder[w.runOrder.length - 1]];
    const loop = h.trueLoopF26(w);
    const T = h.periodF26(run0, 'ch1', 3);
    expect(rel(T, 1 / loop.f)).toBeLessThan(0.002);
    expect(rel(T, R.frequency.T)).toBeLessThan(0.01);
    const p1 = h.peakF26(run0, 'ch1', 1);
    const p2 = h.peakF26(run0, 'ch1', 2);
    expect(p1.v).toBeLessThan(5);
    expect(p2.v).toBeLessThan(p1.v);
    // El decremento da la R del lazo (bobina + contactos).
    const Rd = rFromDecrement(loop.L, logDecrement(p1.v, p2.v, 1), T);
    expect(rel(Rd, loop.R)).toBeLessThan(0.05);
    // Un cuarto de período después del pico: v_C ≈ 0 y la corriente es máxima (desfase de 90°).
    const ch1 = h.channelF26(run0, 'ch1');
    const ch2 = h.channelF26(run0, 'ch2');
    const k = Math.round((p1.t + T / 4) * run0.rateHz);
    // Una muestra cada 0,4 ms y dv/dt ≈ V·ω ≈ 1,6 V/ms: el cursor cae a menos de media muestra del cero.
    expect(Math.abs(ch1.x[k])).toBeLessThan(0.4);
    const q = Math.round((T / 4) * run0.rateHz);
    const lobe = Math.max(...ch2.x.slice(k - q, k + q).map(Math.abs));
    expect(Math.abs(ch2.x[k])).toBeGreaterThan(0.97 * lobe);
    // El primer lóbulo de corriente queda algo por debajo de V₀√(C/L) = 0,158 A por la resistencia de la bobina.
    const iMax = Math.max(...ch2.x.map(Math.abs));
    expect(iMax).toBeGreaterThan(0.13);
    expect(iMax).toBeLessThan(R.quarter.i);
  });

  it('balance de energía: almacenada + calor − trabajo de la fuente se conserva en todo el ciclo', () => {
    const { w, C, run } = bench('REALISTIC');
    const r0 = energyResidualF26(w);
    expect(Math.abs(r0)).toBeLessThan(1e-6);
    C({ type: 'setS2', on: true });
    for (let k = 0; k < 20; k++) {
      run(0.05);
      expect(Math.abs(energyResidualF26(w))).toBeLessThan(1e-6);
    }
    expect(storedEnergyF26(w)).toBeLessThan(1e-6);
    C({ type: 'setS2', on: false });
    C({ type: 'supplyPower', on: true });
    C({ type: 'setS1', on: true });
    run(0.5);
    expect(Math.abs(energyResidualF26(w))).toBeLessThan(1e-6);
  });

  it('ideal (S09): R = 0 conserva la energía en el lazo', () => {
    const { w, C, run } = bench('CURRICULAR', [SF26.IDEAL]);
    const U0 = storedEnergyF26(w);
    C({ type: 'setS2', on: true });
    run(1.03);
    expect(rel(storedEnergyF26(w), U0)).toBeLessThan(1e-3);
  });
});

describe('F26 — ruta ideal y libreta', () => {
  it('la ruta completa deja la libreta sin errores y con nota alta', () => {
    const { w, ids } = h.idealRouteF26(126, [], 'CURRICULAR');
    const nb = h.fillNotebookF26(w, ids);
    expect(notebookIssuesF26(w, nb)).toEqual([]);
    const ev = evaluateF26(w, nb);
    const fails = ev.components.flatMap((c) => c.items.filter((i) => i.ok === false).map((i) => i.key));
    expect(fails).toEqual([]);
    expect(ev.total).toBeGreaterThan(0.85);
  });
});
