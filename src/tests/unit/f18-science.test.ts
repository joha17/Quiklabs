/**
 * F18 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (10 µF a 5 V ⇒ 50 µC y 125 µJ; 100 kΩ y
 * 10 µF ⇒ τ = 1 s y v_C(τ) = 3,161 V; 1 kΩ y 100 nF ⇒ 100 µs; placas de 10 × 10 cm a 4 mm ⇒ 22,14 pF y 55,34 pF
 * con εr = 2,5), y el motor contra ellos: curva de carga y descarga, onda cuadrada, placas a V fija y a Q fija,
 * cargas de los instrumentos, balance de energía e incertidumbre.
 */
import { describe, expect, it } from 'vitest';
import {
  capacitanceQV, chargeI, chargeOf, chargeV, dischargeV, edgeFactor, energyCV, energyQC, plateCapacitance, slabCapacitance, squareSteadyAmp, tauFromCharge,
  tauFromDischarge, tauRC,
} from '../../simulation/models/f18/equations';
import { uCrossing, uProd } from '../../simulation/models/f18/uncertainty';
import { F18_REFERENCE as R } from '../../simulation/models/f18/reference';
import { energyResidualF18, plateCapF18, plateResidualF18, plateVoltageF18, trueTauF18 } from '../../simulation/f18-world/world';
import type { F18Command } from '../../simulation/f18-world/commands';
import type { F18Params } from '../../simulation/f18-world/types';
import * as h from '../helpersF18';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

/** Banco preparado (EPP, masa en GND, vernier y electrómetro en cero y calibrados) con el circuito armado a 5 V. */
function bench(mode: F18Params['scientificMode'] = 'CURRICULAR', scenarios: string[] = []) {
  const w = h.worldF18({ scientificMode: mode, scenarios: scenarios as never });
  const C = (c: F18Command) => h.cmdF18(w, c);
  const run = (s: number) => h.runF18(w, s);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  h.prepareRoute(() => w, C, run);
  const ids = h.emptyRouteIdsF18();
  h.componentsRoute(() => w, C, run, ids);
  h.buildRoute(() => w, C);
  return { w, C, run, ids };
}

describe('F18 — oráculos de la especificación', () => {
  it('capacitor: Q = CV y U = ½CV² = Q²/2C', () => {
    const c = R.capacitor;
    expect(rel(chargeOf(c.C, c.V), c.Q)).toBeLessThan(1e-12);
    expect(rel(energyCV(c.C, c.V), c.U)).toBeLessThan(1e-12);
    expect(rel(energyQC(c.Q, c.C), c.U)).toBeLessThan(1e-12);
    expect(rel(capacitanceQV(c.Q, c.V), c.C)).toBeLessThan(1e-12);
  });

  it('RC: τ = RC, v_C(τ) = 63,2 % y la corriente decae con la misma τ', () => {
    const t = R.tau;
    expect(tauRC(t.R, t.C)).toBeCloseTo(t.tau, 12);
    expect(chargeV(t.V, t.tau, t.tau)).toBeCloseTo(t.Vtau, 3);
    expect(dischargeV(t.V, t.tau, t.tau)).toBeCloseTo(t.V - t.Vtau, 3);
    expect(chargeI(t.V, t.R, t.tau, t.tau) / (t.V / t.R)).toBeCloseTo(Math.exp(-1), 12);
    expect(tauFromCharge(t.tau, 1 - Math.exp(-1))).toBeCloseTo(t.tau, 12);
    expect(tauFromDischarge(2 * t.tau, Math.exp(-2))).toBeCloseTo(t.tau, 12);
  });

  it('onda cuadrada sobre 1 kΩ y 100 nF: τ = 100 µs, 63,2 % y 36,8 % del escalón', () => {
    const r = R.rc;
    expect(tauRC(r.R, r.C)).toBeCloseTo(r.tau, 15);
    expect(chargeV(r.V, r.tau, r.tau)).toBeCloseTo(r.charge, 3);
    expect(dischargeV(r.V, r.tau, r.tau)).toBeCloseTo(r.discharge, 3);
    // Con T = 10τ la cuadrada de ±A llega casi a ±A.
    expect(squareSteadyAmp(2, r.T, r.tau)).toBeGreaterThan(1.97);
  });

  it('placas: C = ε₀A/d, lámina que llena el hueco ⇒ εr·C, lámina parcial y borde', () => {
    const p = R.plates;
    expect(rel(plateCapacitance(p.A, p.d), p.C)).toBeLessThan(1e-3);
    expect(rel(plateCapacitance(p.A, p.d, p.er), p.Cd)).toBeLessThan(1e-3);
    expect(rel(slabCapacitance(p.A, p.d, p.d, p.er), p.Cd)).toBeLessThan(1e-3);
    const half = slabCapacitance(p.A, p.d, p.d, p.er, 0.5);
    expect(half).toBeGreaterThan(p.C);
    expect(half).toBeLessThan(p.Cd);
    expect(edgeFactor(0.1, 0.004)).toBeGreaterThan(1);
    expect(edgeFactor(0.1, 0.008)).toBeGreaterThan(edgeFactor(0.1, 0.004));
  });

  it('entradas inválidas dan NaN y las incertidumbres son positivas', () => {
    expect(tauRC(-1, 1e-6)).toBeNaN();
    expect(plateCapacitance(0.01, 0)).toBeNaN();
    expect(capacitanceQV(1, 0)).toBeNaN();
    expect(uCrossing(250)).toBeGreaterThan(0);
    expect(uProd(1, 1, 0.01, 1, 0.02)).toBeCloseTo(Math.hypot(0.01, 0.02), 9);
  });
});

describe('F18 — motor contra los oráculos', () => {
  it('curricular: la carga sigue V(1 − e^(−t/τ)) con τ = 1 s', () => {
    const { w, C, run } = bench();
    C({ type: 'setSwitch', pos: 'charge' });
    expect(trueTauF18(w)).toBeCloseTo(1, 2);
    run(1);
    expect(w.caps.c10u.v).toBeCloseTo(R.tau.Vtau, 1);
    run(9);
    expect(w.caps.c10u.v).toBeCloseTo(5, 2);
    C({ type: 'setSwitch', pos: 'discharge' });
    run(1);
    expect(w.caps.c10u.v).toBeCloseTo(5 * Math.exp(-1), 1);
  });

  it('la ruta lee τ de la carga con el cruce al 63 % dentro del 2 %', () => {
    const { w, C, run, ids } = bench();
    h.chargeRoute(() => w, C, run, ids);
    expect(rel(w.readings[ids.cross].value, 1)).toBeLessThan(0.02);
    expect(rel(w.readings[ids.inf].value, 5)).toBeLessThan(0.01);
  });

  it('realista: τ = (R + R_fuente)·C con las tolerancias, y la fuga baja la asíntota', () => {
    const { w, C, run } = bench('REALISTIC');
    const R0 = w.resistors.r100k.R;
    C({ type: 'setSwitch', pos: 'charge' });
    expect(rel(trueTauF18(w), R0 * w.caps.c10u.C)).toBeLessThan(0.02);
    run(10);
    expect(w.caps.c10u.v).toBeLessThan(5);
    expect(w.caps.c10u.v).toBeGreaterThan(4.9);
  });

  it('placas: a V fija la lámina sube Q y U; a Q fija baja V; las energías cierran', () => {
    const w = h.worldF18({ scientificMode: 'CURRICULAR' });
    const C = (c: F18Command) => h.cmdF18(w, c);
    const run = (s: number) => h.runF18(w, s);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    h.prepareRoute(() => w, C, run);
    C({ type: 'setGap', mm: 4 });
    C({ type: 'lockCarriage', on: true });
    expect(rel(plateCapF18(w), R.plates.C)).toBeLessThan(0.01);
    C({ type: 'connectBattery', on: true });
    run(2);
    const q0 = w.plates.Q;
    expect(rel(q0, R.plates.C * 6)).toBeLessThan(0.01);
    C({ type: 'setSlab', f: 1 });
    run(2);
    expect(rel(w.plates.Q / q0, 2.5)).toBeLessThan(0.01);
    C({ type: 'connectBattery', on: false });
    const q1 = w.plates.Q;
    C({ type: 'setSlab', f: 0 });
    run(1);
    expect(w.plates.Q).toBeCloseTo(q1, 18);
    expect(rel(plateVoltageF18(w), 6 * 2.5)).toBeLessThan(0.01);
    expect(Math.abs(plateResidualF18(w))).toBeLessThan(1e-15);
  });

  it('cierra el libro de energía del circuito en carga, descarga y onda cuadrada', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w, C, run, ids } = bench(mode);
      h.chargeRoute(() => w, C, run, ids);
      h.dischargeRoute(() => w, C, run, ids);
      h.squareRoute(() => w, C, run, ids);
      expect(Math.abs(energyResidualF18(w))).toBeLessThan(1e-7);
      expect(w.energy.source).toBeGreaterThan(0);
    }
  });
});
