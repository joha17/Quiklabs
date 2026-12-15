/**
 * F19 — ciencia: oráculos de la especificación (§8), ecuaciones e incertidumbres, solucionador nodal, fuente CV→CC,
 * calentamiento de resistores y del filamento, y conservación de energía y carga en la ruta ideal.
 */
import { describe, expect, it } from 'vitest';
import { F19_REFERENCE } from '../../simulation/models/f19/reference';
import { deviationPct, linearFit, ohmCurrent, powerOf, resistanceAtT, resistanceOf, tempFromR } from '../../simulation/models/f19/equations';
import { uDigital, uPower, uResistance } from '../../simulation/models/f19/uncertainty';
import { solveNet, vAcross } from '../../simulation/f19-world/circuit';
import { chargeResidualF19, energyResidualF19 } from '../../simulation/f19-world/conservation';
import { compRF19, lampKRad } from '../../simulation/f19-world/world';
import { ROUTE_F19 } from '../../practices/practice-f19';
import { CIRCUIT_F19, buildRouteRaw, cmdF19, idealRouteF19, runF19, worldF19 } from './f19-science.helpers';

describe('F19 · oráculos', () => {
  it('100 Ω a 5 V y a 2,5 V', () => {
    for (const o of [F19_REFERENCE.r100at5, F19_REFERENCE.r100at2p5]) {
      expect(ohmCurrent(o.V, o.R)).toBeCloseTo(o.I, 10);
      expect(powerOf(o.V, o.I)).toBeCloseTo(o.P, 10);
      expect(resistanceOf(o.V, o.I)).toBeCloseTo(o.R, 10);
    }
  });

  it('filamento: R₀ = 3,172 Ω, R = 40 Ω ⇒ T ≈ 2600 °C, y la inversa', () => {
    const L = F19_REFERENCE.lamp;
    const T = tempFromR(L.R, L.R0, L.alpha);
    expect(Math.abs(T - L.T)).toBeLessThan(5);
    expect(resistanceAtT(L.R0, L.alpha, T)).toBeCloseTo(L.R, 8);
  });

  it('ecuaciones devuelven NaN fuera de dominio', () => {
    expect(ohmCurrent(1, 0)).toBeNaN();
    expect(resistanceOf(1, 0)).toBeNaN();
    expect(tempFromR(10, 0, 0.004)).toBeNaN();
    expect(deviationPct(101, 100)).toBeCloseTo(1, 10);
  });

  it('ajuste V–I de puntos exactos da la pendiente R', () => {
    const I = [0.01, 0.02, 0.03, 0.04, 0.05];
    const fit = linearFit(I, I.map((i) => 100 * i));
    expect(fit!.b).toBeCloseTo(100, 8);
  });

  it('incertidumbres: digital, R y P', () => {
    expect(uDigital(1, 0.001, 0)).toBeCloseTo(0.001 / Math.sqrt(12), 12);
    const uR = uResistance(100, 5, 0.01, 0.05, 0.0001);
    expect(uR).toBeCloseTo(100 * Math.hypot(0.01 / 5, 0.0001 / 0.05), 8);
    const uP = uPower(0.25, 5, 0.01, 0.05, 0.0001);
    expect(uP).toBeCloseTo(0.25 * Math.hypot(0.01 / 5, 0.0001 / 0.05), 8);
  });
});

describe('F19 · solucionador nodal', () => {
  it('divisor de tensión y corriente de la fuente', () => {
    const s = solveNet({ ground: 'g', v: { p: 'p', n: 'g', v: 10, tag: 'V' }, i: [], r: [{ a: 'p', b: 'm', r: 100, tag: 'a' }, { a: 'm', b: 'g', r: 300, tag: 'b' }] });
    expect(s.ok).toBe(true);
    expect(vAcross(s, 'm', 'g')).toBeCloseTo(7.5, 5);
    expect(s.iV).toBeCloseTo(0.025, 6);
  });

  it('un nodo flotante queda definido (gmin) y sin NaN', () => {
    const s = solveNet({ ground: 'g', v: { p: 'p', n: 'g', v: 5, tag: 'V' }, i: [], r: [{ a: 'p', b: 'g', r: 10, tag: 'a' }, { a: 'x', b: 'y', r: 10, tag: 'f' }] });
    for (const v of Object.values(s.V)) expect(Number.isFinite(v)).toBe(true);
  });
});

describe('F19 · circuito del laboratorio', () => {
  it('curricular: 100 Ω a 5 V lee I ≈ 50 mA y V/I ≈ 100 Ω con el circuito de la ruta', () => {
    const w = worldF19({ scientificMode: 'CURRICULAR' });
    buildRouteRaw(w, 'r100');
    cmdF19(w, { type: 'setVoltage', v: 5 });
    cmdF19(w, { type: 'supplyOutput', on: true });
    runF19(w, 1);
    const v = w.readings[cmdF19(w, { type: 'readMeter', meter: 'm1' }).id!];
    const i = w.readings[cmdF19(w, { type: 'readMeter', meter: 'm2' }).id!];
    // La fuente fija 5 V en sus bornes: el amperímetro y los cables se llevan unas decenas de mV (F19-E07).
    expect(v.value).toBeLessThan(5);
    expect(Math.abs(v.value - 5)).toBeLessThan(0.1);
    expect(Math.abs(i.value - 50)).toBeLessThan(1);
    expect(Math.abs((v.value / i.value) * 1000 - 100)).toBeLessThan(0.5);
    expect(v.qualityFlags.filter((f) => f !== 'UNCALIBRATED')).toEqual([]);
  });

  it('amperímetro en paralelo: la fuente pasa a corriente constante con su límite', () => {
    const w = worldF19({ scientificMode: 'CURRICULAR' });
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmdF19(w, { type: 'equipPpe', item, on: true });
    cmdF19(w, { type: 'startWork' });
    cmdF19(w, { type: 'secureBoard', on: true });
    cmdF19(w, { type: 'setCurrentLimit', a: 0.2 });
    cmdF19(w, { type: 'plug', tip: 'psP', at: CIRCUIT_F19.psP });
    cmdF19(w, { type: 'plug', tip: 'psN', at: CIRCUIT_F19.psN });
    cmdF19(w, { type: 'setDial', meter: 'm2', pos: 'A2' });
    cmdF19(w, { type: 'plug', tip: 'm2R', at: '+8' });
    cmdF19(w, { type: 'plug', tip: 'm2K', at: '-8' });
    cmdF19(w, { type: 'setVoltage', v: 5 });
    cmdF19(w, { type: 'supplyOutput', on: true });
    runF19(w, 0.5);
    expect(w.supply.mode).toBe('CC');
    expect(w.events.some((e) => e.code === 'AMMETER_PARALLEL')).toBe(true);
  });

  it('el resistor se calienta hacia su equilibrio y su R sube con α', () => {
    const w = worldF19();
    buildRouteRaw(w, 'r100');
    cmdF19(w, { type: 'setVoltage', v: 5 });
    cmdF19(w, { type: 'supplyOutput', on: true });
    const r0 = compRF19(w, 'r100');
    runF19(w, 60);
    const c = w.comps.r100;
    expect(c.tC).toBeGreaterThan(40);
    expect(c.tC).toBeLessThan(70);
    expect(compRF19(w, 'r100')).toBeGreaterThan(r0);
  });

  it('lámpara a 6 V: ~0,15 A y filamento cerca de 2600 °C; R crece con V', () => {
    const w = worldF19({ scientificMode: 'CURRICULAR' });
    buildRouteRaw(w, 'lamp');
    cmdF19(w, { type: 'setVoltage', v: 1.5 });
    cmdF19(w, { type: 'supplyOutput', on: true });
    runF19(w, ROUTE_F19.lampSettleS);
    const rLow = compRF19(w, 'lamp');
    cmdF19(w, { type: 'setVoltage', v: 6 });
    runF19(w, ROUTE_F19.lampSettleS);
    const L = w.comps.lamp;
    expect(Math.abs(Math.abs(L.i) - 0.15)).toBeLessThan(0.012);
    expect(Math.abs(L.tC - 2600)).toBeLessThan(150);
    expect(compRF19(w, 'lamp')).toBeGreaterThan(rLow * 2);
    expect(lampKRad(w.params)).toBeGreaterThan(0);
  });
});

describe('F19 · conservación', () => {
  it('energía entregada ≈ disipada + almacenada y carga que sale = carga que vuelve', () => {
    const { w } = idealRouteF19(119);
    const supplied = w.energy.supplied;
    expect(supplied).toBeGreaterThan(1);
    expect(Math.abs(energyResidualF19(w)) / supplied).toBeLessThan(0.02);
    expect(Math.abs(chargeResidualF19(w))).toBeLessThan(1e-6 * Math.max(1, w.charge.out));
  });
});
