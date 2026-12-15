/**
 * F16 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (0,20 kg de agua con ΔT = 10 K ⇒ 8372 J;
 * 0,10 kg de Al a 80 °C en 0,20 kg de agua a 20 °C ⇒ T_eq = 25,824 °C) y el motor contra ellos: mezcla en un
 * calorímetro adiabático, capacidad del vaso, Fourier en régimen, retardos de las barras, balance de energía,
 * sonda con retardo de primer orden e incertidumbre.
 */
import { describe, expect, it } from 'vitest';
import {
  cupCapacity, diffusivity, equilibriumTemp, fourierFlux, gradient, linearExpansion, sensibleHeat, specificHeatByMixing,
} from '../../simulation/models/f16/equations';
import { propagate } from '../../simulation/models/f16/uncertainty';
import { F16_REFERENCE as R } from '../../simulation/models/f16/reference';
import { energyResidualF16 } from '../../simulation/f16-world/conservation';
import { SF16, barTAt, delayOfF16 } from '../../simulation/f16-world/world';
import type { F16Command } from '../../simulation/f16-world/commands';
import type { F16Params, F16World } from '../../simulation/f16-world/types';
import * as h from '../helpersF16';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

/** Mundo con EPP y montaje (sondas en cero, barras trabadas, termopares en cero). */
function bench(mode: F16Params['scientificMode'] = 'CURRICULAR', scenarios: string[] = []) {
  const w = h.worldF16({ scientificMode: mode, scenarios: scenarios as never });
  const C = (c: F16Command) => h.cmdF16(w, c);
  const run = (s: number) => h.runF16(w, s);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  h.prepareRoute(() => w, C, run);
  return { w, C, run };
}

describe('F16 — oráculos de la especificación', () => {
  it('calor sensible: Q = m·c·ΔT = 8372 J', () => {
    const S = R.sensible;
    expect(Math.abs(sensibleHeat(S.m, S.c, S.dT) - S.Q)).toBeLessThan(1);
  });

  it('equilibrio: Al a 80 °C en agua a 20 °C ⇒ T_eq = 25,824 °C, y c despejado de esa mezcla vuelve a 900', () => {
    const E = R.equilibrium;
    const Teq = equilibriumTemp([{ C: E.mAl * E.cAl, T: E.TAl }, { C: E.mW * E.cW, T: E.TW }]);
    expect(Math.abs(Teq - E.Teq)).toBeLessThan(0.1);
    expect(rel(specificHeatByMixing(E.mW, E.cW, E.TW, 0, Teq, E.mAl, E.TAl), E.cAl)).toBeLessThan(1e-9);
  });

  it('Fourier, gradiente, capacidad del vaso, difusividad y dilatación', () => {
    expect(gradient(60, 0.05, 40, 0.12)).toBeCloseTo(-285.714, 2);
    expect(fourierFlux(205, 1e-4, -200)).toBeCloseTo(4.1, 9);
    expect(cupCapacity(0.04, 900)).toBeCloseTo(36, 9);
    expect(diffusivity(401, 8960, 385)).toBeGreaterThan(diffusivity(205, 2700, 900));
    expect(linearExpansion(23e-6, 0.3, 60)).toBeCloseTo(4.14e-4, 9);
  });

  it('entradas inválidas dan NaN, nunca un número', () => {
    expect(sensibleHeat(NaN, 1, 1)).toBeNaN();
    expect(gradient(1, 0.1, 2, 0.1)).toBeNaN();
    expect(cupCapacity(-1, 900)).toBeNaN();
    expect(diffusivity(1, 0, 1)).toBeNaN();
  });

  it('propagación: u de un producto con la regla de las derivadas', () => {
    const u = propagate((x) => x[0] * x[1], [0.04, 900], [0.0001, 0]);
    expect(u).toBeCloseTo(0.09, 6);
  });
});

describe('F16 — el motor contra los oráculos', () => {
  it('mezcla en el calorímetro adiabático: T_eq coincide con el balance de capacidades', () => {
    const { w, C, run } = bench('CURRICULAR', [SF16.IDEAL_CAL]);
    const ids = h.emptyRouteIdsF16();
    h.calibrateRoute(() => w, C, run, ids);
    const before = { Tw: (w.cup.Tlow * 0.4 + w.cup.Tup * 0.6), Tc: w.cup.T };
    h.mixRoute(() => w, C, run, ids, 'al', 0);
    const b = w.blocks.blockAl;
    const Teq = equilibriumTemp([
      { C: w.cup.water * w.params.cWater, T: before.Tw },
      { C: w.cup.C, T: before.Tc },
      { C: b.m * b.c, T: w.readings[ids.tm0[0]].trueValue },
    ]);
    // La sonda 2 leyó el metal en el baño y el agua cambió un poco mientras se agitaba: tolerancia de 0,3 °C.
    expect(Math.abs(w.readings[ids.teq[0]].trueValue - Teq)).toBeLessThan(0.3);
  });

  it('balance de energía exacto en el baño, el calorímetro y las barras', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w, C, run } = bench(mode);
      const ids = h.emptyRouteIdsF16();
      h.calibrateRoute(() => w, C, run, ids);
      h.mixRoute(() => w, C, run, ids, 'cu', 0);
      h.conductionRoute(() => w, C, run, ids, 'barCu', 0);
      expect(Math.abs(energyResidualF16(w)), mode).toBeLessThan(1e-4);
    }
  });

  it('barras: el calor llega antes por el cobre y el perfil baja desde la fuente', () => {
    const delays: Record<string, number> = {};
    for (const bar of ['barAl', 'barCu'] as const) {
      const { w, C, run } = bench('CURRICULAR');
      const ids = h.emptyRouteIdsF16();
      h.conductionRoute(() => w, C, run, ids, bar, 0);
      const r = w.runs[w.runOrder[w.runOrder.length - 1]];
      delays[bar] = delayOfF16(r, 'tc3');
      const T = [5, 12, 20].map((x) => barTAt(w, bar, x));
      expect(T[0]).toBeGreaterThan(T[1]);
      expect(T[1]).toBeGreaterThan(T[2]);
      expect(delayOfF16(r, 'tc1')).toBeLessThan(delayOfF16(r, 'tc2'));
    }
    expect(delays.barAl / delays.barCu).toBeGreaterThan(1.1);
  });

  it('sonda: retardo de primer orden (63 % en τ = 2 s) y cero/pendiente corrigen el sesgo', () => {
    const { w, C, run } = bench('REALISTIC');
    const p = w.probes.probe1;
    const T0 = p.Tp;
    C({ type: 'placeProbe', id: 'probe1', place: 'rack' });
    run(20);
    const Tair = w.probes.probe1.Tp;
    C({ type: 'placeProbe', id: 'probe1', place: 'ice' });
    run(2);
    const frac = (Tair - w.probes.probe1.Tp) / (Tair - T0);
    expect(frac).toBeGreaterThan(0.55);
    expect(frac).toBeLessThan(0.7);
    run(20);
    const r = w.readings[C({ type: 'readProbe', id: 'probe1' }).id!];
    expect(Math.abs(r.value)).toBeLessThan(0.05);
  });

  it('convergencia: a la mitad de Δt la barra y la mezcla cambian menos de 1 %', () => {
    const at = (dtS: number) => {
      const w = h.worldF16({ scientificMode: 'CURRICULAR', params: { dtS } });
      const C = (c: F16Command) => h.cmdF16(w, c);
      for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
      C({ type: 'startWork' });
      C({ type: 'lockStand', bar: 'barCu', on: true });
      C({ type: 'sourcePower', on: true });
      h.runF16(w, 200);
      C({ type: 'coupleSource', bar: 'barCu', end: 'metal' });
      h.runF16(w, 120);
      return [5, 12, 20].map((x) => barTAt(w, 'barCu', x) - w.params.roomC);
    };
    const a = at(0.05);
    const b = at(0.025);
    for (let i = 0; i < 3; i++) expect(rel(a[i], b[i])).toBeLessThan(0.01);
  });

  it('modo curricular: sin ruido ni corrimientos, la misma semilla repite el mismo mundo', () => {
    const a = bench('CURRICULAR').w;
    const b = bench('CURRICULAR').w;
    const strip = (w: F16World) => JSON.stringify({ t: w.timeS, bath: w.bath, cup: w.cup, probes: w.probes });
    expect(strip(a)).toBe(strip(b));
  });
});
