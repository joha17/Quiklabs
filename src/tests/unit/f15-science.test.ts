/**
 * F15 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (T = 20 N y μ = 5 g/m ⇒ v = 63,246 m/s y
 * f₁ = 15,811 Hz; c(20 °C) = 343,42 m/s; 440 y 444 Hz ⇒ 4 Hz), y el motor contra ellos: rapidez del pulso, polaridad
 * del reflejo, resonancias de la cuerda, retardo del clic en el tubo, pulsaciones, balance de energía e incertidumbre.
 */
import { describe, expect, it } from 'vitest';
import {
  beatFreq, beatFromMaxima, harmonicFixed, harmonicFree, lambdaFixed, lambdaOf, linearDensity, nodesFixed, soundSpeedIdeal, soundSpeedLinear, speedFromTimes,
  tubeOpenClosed, tubeOpenOpen, waveSpeed,
} from '../../simulation/models/f15/equations';
import { uMu, uRatio, uSampleTime, uSqrtSpeed } from '../../simulation/models/f15/uncertainty';
import { F15_REFERENCE as R } from '../../simulation/models/f15/reference';
import { energyResidualF15, stringEnergyF15 } from '../../simulation/f15-world/conservation';
import { fork2Hz } from '../../simulation/f15-world/geometry';
import type { F15Command } from '../../simulation/f15-world/commands';
import type { F15Params } from '../../simulation/f15-world/types';
import * as h from '../helpersF15';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

/** Mundo montado y calibrado (EPP, tensor trabado, sensores calibrados y en cero) a 20 N. */
function bench(mode: F15Params['scientificMode'] = 'CURRICULAR', scenarios: string[] = []) {
  const w = h.worldF15({ scientificMode: mode, scenarios: scenarios as never });
  const C = (c: F15Command) => h.cmdF15(w, c);
  const run = (s: number) => h.runF15(w, s);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  h.prepareRoute(() => w, C, run);
  const ids = h.emptyRouteIdsF15();
  h.calibrateRoute(() => w, C, run, ids);
  return { w, C, run, ids };
}

describe('F15 — oráculos de la especificación', () => {
  it('cuerda: v = √(T/μ), f₁ = v/2L y f₃', () => {
    const S = R.string;
    expect(rel(waveSpeed(S.T, S.mu), S.v)).toBeLessThan(1e-4);
    expect(rel(harmonicFixed(1, S.v, S.L), S.f1)).toBeLessThan(1e-4);
    expect(rel(harmonicFixed(3, S.v, S.L), S.f3)).toBeLessThan(1e-4);
    expect(lambdaFixed(4, 2)).toBeCloseTo(1, 12);
    expect(harmonicFree(1, 4, 1)).toBeCloseTo(1, 12);
    expect(linearDensity(5, 1)).toBeCloseTo(0.005, 12);
    expect(nodesFixed(3, 2).map((x) => Math.round(x * 1000) / 1000).sort()).toEqual([0.667, 1.333]);
  });

  it('sonido: c(20 °C) lineal y con √T, λ a 440 Hz, tubo abierto y tapado', () => {
    expect(rel(soundSpeedLinear(R.sound.tc), R.sound.c)).toBeLessThan(1e-4);
    expect(rel(soundSpeedIdeal(20), 343.2)).toBeLessThan(1e-3);
    expect(rel(lambdaOf(R.sound.c, R.sound.f), R.sound.lambda)).toBeLessThan(1e-3);
    expect(rel(tubeOpenOpen(R.sound.c, R.tube.L), R.tube.f1)).toBeLessThan(1e-3);
    expect(tubeOpenClosed(R.sound.c, R.tube.L)).toBeCloseTo(tubeOpenOpen(R.sound.c, R.tube.L) / 2, 9);
  });

  it('pulsaciones: |f₁ − f₂| y N/Δt', () => {
    expect(beatFreq(R.beats.f1, R.beats.f2)).toBeCloseTo(R.beats.fb, 12);
    expect(beatFromMaxima(0.1, 0.1 + 8 * R.beats.Tb, 8)).toBeCloseTo(R.beats.fb, 9);
    expect(speedFromTimes(0.8, 0.0126)).toBeCloseTo(63.49, 1);
  });

  it('entradas inválidas dan NaN, nunca un número', () => {
    for (const v of [waveSpeed(-1, 0.005), waveSpeed(20, 0), harmonicFixed(0, 60, 2), speedFromTimes(1, 0), lambdaOf(343, 0), beatFromMaxima(1, 1, 3)]) expect(v).toBeNaN();
  });

  it('incertidumbre: u(μ), u(v) por √(T/μ), u(Δd/Δt) y la del muestreo son positivas y crecen con sus entradas', () => {
    const a = uMu(0.005, 5, 0.003, 1, 0.0003);
    expect(a).toBeGreaterThan(0);
    expect(uMu(0.005, 5, 0.03, 1, 0.0003)).toBeGreaterThan(a);
    expect(uSqrtSpeed(63.2, 20, 0.1, 0.005, 0.00002)).toBeGreaterThan(0);
    expect(uRatio(343, 0.8, 0.001, 0.00233, 0.00002)).toBeGreaterThan(0);
    expect(uSampleTime(16000)).toBeCloseTo(1 / (16000 * Math.sqrt(12)), 12);
  });
});

describe('F15 — el motor frente al modelo', () => {
  it('el pulso viaja a √(T/μ) (< 1 %) y el reflejo en el extremo fijo vuelve invertido', () => {
    const { w, C, run, ids } = bench();
    h.pulseRoute(() => w, C, run, ids);
    const a = w.readings[ids.arrA];
    const b = w.readings[ids.arrB];
    const r = w.readings[ids.refl];
    const dx = (w.readings[ids.x2].value - w.readings[ids.x1].value) / 100;
    const v = dx / (b.value - a.value);
    expect(rel(v, Math.sqrt(w.string.tension / w.muTrue.A))).toBeLessThan(0.01);
    expect(a.aux).toBe(1);
    expect(r.aux).toBe(-1);
  });

  it('las resonancias de la cuerda están en n·v/2L: vientre ≫ nodo en los modos 3, 4 y 5', () => {
    const { w, C, run, ids } = bench();
    h.standingRoute(() => w, C, run, ids);
    for (let i = 0; i < 3; i++) {
      const A = w.readings[ids.anti[i]].value;
      const B = w.readings[ids.node[i]].value;
      expect(A, `modo ${i + 3}`).toBeGreaterThan(1);
      expect(A / Math.max(B, 1e-3), `modo ${i + 3}`).toBeGreaterThan(5);
      expect(rel(w.readings[ids.drive[i]].value, harmonicFixed(i + 3, Math.sqrt(20 / w.muTrue.A), 2))).toBeLessThan(0.01);
    }
  });

  it('el retardo del clic da c(T) (< 0,5 %) a la temperatura de la sala y con el aire calentado', () => {
    const { w, C, run, ids } = bench();
    h.soundRoute(() => w, C, run, ids);
    for (let i = 0; i < 2; i++) {
      const dd = (w.readings[ids.d2[i]].value - w.readings[ids.d1[i]].value) / 100;
      const dt = w.readings[ids.t2[i]].value - w.readings[ids.t1[i]].value;
      const T = w.readings[ids.temp[i]].value;
      expect(rel(dd / dt, soundSpeedLinear(T)), `fila ${i}`).toBeLessThan(0.005);
    }
    expect(w.readings[ids.temp[1]].value).toBeGreaterThan(w.readings[ids.temp[0]].value + 5);
  });

  it('las pulsaciones tienen la frecuencia de la diferencia de los diapasones (< 2 %)', () => {
    const { w, C, run, ids } = bench();
    h.beatsRoute(() => w, C, run, ids);
    const f1 = w.readings[ids.f1].value;
    const f2 = w.readings[ids.f2].value;
    expect(rel(f1, 440)).toBeLessThan(0.002);
    expect(rel(f2, fork2Hz(w))).toBeLessThan(0.002);
    const ta = w.readings[ids.envA].value;
    const tb = w.readings[ids.envB].value;
    const N = 8;
    expect(rel(N / (tb - ta), Math.abs(f2 - f1))).toBeLessThan(0.02);
  });

  it('el libro de energía de la cuerda cierra al redondeo con trabajo del excitador y calor (modo realista)', () => {
    const { w, C, run } = bench('REALISTIC');
    C({ type: 'pluckString', xCm: 37, mm: 4 });
    for (let k = 0; k < 20; k++) {
      run(0.1);
      expect(Math.abs(energyResidualF15(w)), `t ${w.timeS}`).toBeLessThan(1e-9 + 1e-6 * Math.abs(stringEnergyF15(w)));
    }
    C({ type: 'muteString' });
    C({ type: 'setFrequency', hz: 40 });
    C({ type: 'vibratorPower', on: true });
    for (let k = 0; k < 20; k++) {
      run(0.1);
      expect(Math.abs(energyResidualF15(w))).toBeLessThan(1e-9 + 1e-6 * Math.abs(stringEnergyF15(w)));
    }
  });
});
