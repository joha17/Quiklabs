/**
 * F14 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (m = 0,20 kg, b = 0,12 kg/s, A₀ = 0,05 m ⇒
 * A(5 s) = 0,011157 m y E(5 s)/E₀ = e^(−3)), frecuencia natural y b crítico, respuesta forzada estacionaria y desfase,
 * regímenes, convergencia con el paso, balance de energía, ecuaciones e incertidumbre.
 */
import { describe, expect, it } from 'vitest';
import {
  bCritical, bFromDecay, energyRatio, envelope, linearFit, meanPower, omega0, omegaDamped, omegaPeak, phaseLag, qualityFactor, steadyAmplitude, zetaOf,
} from '../../simulation/models/f14/equations';
import { uDecayB, uFreq, uKB, uPeriodCrests } from '../../simulation/models/f14/uncertainty';
import { F14_REFERENCE } from '../../simulation/models/f14/reference';
import { classOfZeta } from '../../simulation/models/f14/regimes';
import { energyResidualF14, mechEnergyF14, totalBF14 } from '../../simulation/f14-world/conservation';
import { SF14, crestsF14, steadyF14 } from '../../simulation/f14-world/world';
import type { F14Command } from '../../simulation/f14-world/commands';
import type { F14Params, F14World } from '../../simulation/f14-world/types';
import * as h from '../helpersF14';

/** Diferencia relativa (fracción, sin signo). */
const relDiff = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

/** Mundo con EPP, base asegurada, carro con resorte, topes y cubierta; la cámara conectada a 100 Hz en ±15 cm. */
function bench(o: { params?: Partial<F14Params>; mode?: F14Params['scientificMode']; scenarios?: string[] } = {}) {
  const w = h.worldF14({ scientificMode: o.mode ?? 'CURRICULAR', params: o.params, scenarios: o.scenarios as never });
  const C = (c: F14Command) => h.cmdF14(w, c);
  const run = (s: number) => h.runF14(w, s);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  for (const c of [
    { type: 'secureBase', on: true }, { type: 'attachSpring', on: true }, { type: 'mountStops', on: true }, { type: 'setCover', closed: true },
    { type: 'connectCamera', on: true }, { type: 'setRange', idx: 1 }, { type: 'setRate', hz: 100 },
  ] as F14Command[]) C(c);
  run(1);
  C({ type: 'placeCard', on: true });
  C({ type: 'calibrateCamera' });
  C({ type: 'placeCard', on: false });
  C({ type: 'zeroCamera' });
  return { w, C, run };
}

/** Periodo medido con los cruces ascendentes por cero (interpolados), en s. */
function periodSim(w: F14World, run: (s: number) => void, cycles = 10): number {
  const ups: number[] = [];
  let prev = w.glider.x;
  let t = w.timeS;
  for (let i = 0; i < 20000 && ups.length < cycles + 1; i++) {
    run(w.params.dtS);
    const cur = w.glider.x;
    if (prev < 0 && cur >= 0) ups.push(t + (w.params.dtS * -prev) / (cur - prev));
    prev = cur;
    t = w.timeS;
  }
  return (ups[ups.length - 1] - ups[0]) / (ups.length - 1);
}

describe('F14 — oráculos de la especificación', () => {
  it('envolvente: m = 0,20 kg, b = 0,12 kg/s, A₀ = 0,05 m ⇒ A(5 s) = 0,011157 m (< 1 %)', () => {
    const R = F14_REFERENCE.envelope;
    expect(relDiff(envelope(R.A0, R.b, R.m, R.t), R.A)).toBeLessThan(R.tolRel);
  });

  it('el carro simulado (S02: émbolo a 0,12 kg/s) decae con esa envolvente en sus crestas (< 1 %)', () => {
    const R = F14_REFERENCE.envelope;
    const { w, C, run } = bench({ scenarios: [SF14.UNDER] });
    expect(totalBF14(w)).toBeCloseTo(R.b, 9);
    C({ type: 'startRecording' });
    run(0.2);
    C({ type: 'pullGlider', dxCm: R.A0 * 100 });
    C({ type: 'releaseGlider', vCmS: 0 });
    run(5.6);
    C({ type: 'stopRecording' });
    const runRec = w.runs[w.runOrder[w.runOrder.length - 1]];
    const t0 = runRec.releaseT!;
    const crests = crestsF14(runRec);
    expect(crests.length).toBeGreaterThan(6);
    for (const c of crests) {
      const exp = envelope(R.A0, R.b, R.m, c.t - t0);
      expect(Math.abs(c.x - exp), `t ${c.t}`).toBeLessThan(R.tolRel * exp + 2e-4);
    }
    // La cresta más cercana a 5 s cae sobre A(5 s) corregida por el instante real de la cresta.
    const near = crests.reduce((a, b) => (Math.abs(b.t - t0 - 5) < Math.abs(a.t - t0 - 5) ? b : a));
    expect(Math.abs(near.t - t0 - 5)).toBeLessThan(0.35);
    expect(relDiff(near.x, envelope(R.A0, R.b, R.m, near.t - t0))).toBeLessThan(R.tolRel);
  });

  it('energía: E(5 s)/E₀ = e^(−bt/m) = 0,0498 (< 2 %), en la fórmula y con ½kA² de las crestas simuladas', () => {
    const R = F14_REFERENCE.energy;
    expect(relDiff(energyRatio(R.b, R.m, R.t), R.ratio)).toBeLessThan(R.tolRel);
    const { w, C, run } = bench({ scenarios: [SF14.UNDER] });
    C({ type: 'pullGlider', dxCm: 5 });
    C({ type: 'releaseGlider', vCmS: 0 });
    const E0 = mechEnergyF14(w);
    run(5);
    // Promedio de E en el ciclo centrado en 5 s.
    const T = (2 * Math.PI) / omegaDamped(w.params.k, w.params.m, R.b);
    let sum = 0;
    let n = 0;
    const t1 = w.timeS;
    while (w.timeS < t1 + T) {
      run(w.params.dtS);
      sum += mechEnergyF14(w);
      n++;
    }
    const avg = sum / n;
    const expAvg = E0 * energyRatio(R.b, R.m, 5 + T / 2);
    expect(relDiff(avg, expAvg)).toBeLessThan(R.tolRel);
  });

  it('oscilador de la estación: k = 20 N/m, m = 0,20 kg ⇒ ω₀ = 10 rad/s, f₀ = 1,5915 Hz, b_c = 4 kg/s; el simulado oscila con T = 0,6283 s', () => {
    const N = F14_REFERENCE.natural;
    expect(omega0(N.k, N.m)).toBeCloseTo(N.w0, 9);
    expect(omega0(N.k, N.m) / (2 * Math.PI)).toBeCloseTo(N.f0, 4);
    expect(bCritical(N.k, N.m)).toBeCloseTo(N.bc, 9);
    const { w, C, run } = bench({ scenarios: [SF14.LOSSLESS] });
    C({ type: 'pullGlider', dxCm: 4 });
    C({ type: 'releaseGlider', vCmS: 0 });
    expect(Math.abs(periodSim(w, run) - (2 * Math.PI) / N.w0)).toBeLessThan(2e-4);
  });
});

describe('F14 — ecuaciones e incertidumbre', () => {
  it('amortiguado: ω_d, b desde el decaimiento, ζ, Q y la clase del régimen', () => {
    expect(omegaDamped(20, 0.2, 0.4)).toBeCloseTo(Math.sqrt(100 - 1), 9);
    expect(Number.isNaN(omegaDamped(20, 0.2, 5))).toBe(true);
    const A1 = envelope(0.05, 0.4, 0.2, 0.3);
    const A2 = envelope(0.05, 0.4, 0.2, 2.1);
    expect(bFromDecay(0.2, A1, A2, 1.8)).toBeCloseTo(0.4, 9);
    expect(zetaOf(1, 20, 0.2)).toBeCloseTo(0.25, 9);
    expect(qualityFactor(20, 0.2, 0.4)).toBeCloseTo(5, 9);
    expect(classOfZeta(zetaOf(1, 20, 0.2))).toBe('under');
    expect(classOfZeta(zetaOf(4, 20, 0.2))).toBe('critical');
    expect(classOfZeta(zetaOf(6, 20, 0.2))).toBe('over');
  });

  it('forzado: amplitud estacionaria, desfase de 90° en ω₀, pico por debajo de ω₀ y potencia media', () => {
    const k = 20;
    const m = 0.2;
    const b = 0.4;
    const F0 = k * 0.01;
    expect(steadyAmplitude(F0, k, m, b, 10)).toBeCloseTo(F0 / (b * 10), 9);
    expect((phaseLag(k, m, b, 10) * 180) / Math.PI).toBeCloseTo(90, 9);
    expect(omegaPeak(k, m, b)).toBeCloseTo(Math.sqrt(k / m - (b * b) / (2 * m * m)), 9);
    expect(omegaPeak(k, m, b)).toBeLessThan(10);
    // En la resonancia de fase toda la potencia de la fuerza se disipa en el émbolo: ½F₀Xω = ½bω²X².
    const X = steadyAmplitude(F0, k, m, b, 10);
    expect(meanPower(F0, X, 10, Math.PI / 2)).toBeCloseTo(0.5 * b * 100 * X * X, 12);
  });

  it('propagación: u(T) de N ciclos, u(f), u(b) del decaimiento y u_B(k) de la pendiente', () => {
    expect(uPeriodCrests(0.02, 10)).toBeCloseTo((Math.SQRT2 * 0.02) / Math.sqrt(12) / 10, 12);
    expect(uFreq(1.6, 0.625, 0.001)).toBeCloseTo((1.6 * 0.001) / 0.625, 12);
    const ub = uDecayB(0.4, 0.2, 0.0005, 0.04, 0.008, 0.0002, 1.8, 0.01);
    expect(ub).toBeGreaterThan(0);
    expect(ub).toBeLessThan(0.05);
    expect(uKB(20, 0.8, 0.005, 0.04, 0.0002)).toBeGreaterThan(0);
    const fit = linearFit([0.02, 0.04, 0.06], [-0.4, -0.8, -1.2]);
    expect(fit?.b).toBeCloseTo(-20, 9);
  });
});

describe('F14 — simulación', () => {
  it('converge con el paso: 5 ms y 2,5 ms dan el mismo periodo amortiguado (< 20 µs)', () => {
    const T = (dt: number) => {
      const { w, C, run } = bench({ scenarios: [SF14.UNDER], params: { dtS: dt } });
      C({ type: 'pullGlider', dxCm: 4 });
      C({ type: 'releaseGlider', vCmS: 0 });
      return periodSim(w, run, 8);
    };
    expect(Math.abs(T(0.005) - T(0.0025))).toBeLessThan(2e-5);
  });

  it('forzado estacionario: el carro responde con la amplitud y el desfase del modelo lineal (< 2 % y < 3°)', () => {
    const { w, C, run } = bench();
    C({ type: 'setDamping', b: 0.4 });
    C({ type: 'attachDamper', on: true });
    C({ type: 'coupleDriver', on: true });
    C({ type: 'setDriveAmp', cm: 1 });
    for (const f of [1.2, 1.6, 2.0]) {
      C({ type: 'setClutch', on: false });
      C({ type: 'setFrequency', hz: f });
      if (!w.driver.on) C({ type: 'motorPower', on: true });
      C({ type: 'setClutch', on: true });
      run(10);
      C({ type: 'startRecording' });
      run(3);
      C({ type: 'stopRecording' });
      const st = steadyF14(w.runs[w.runOrder[w.runOrder.length - 1]])!;
      const wd = 2 * Math.PI * f;
      const b = totalBF14(w);
      expect(relDiff(st.X, steadyAmplitude(w.params.k * 0.01, w.params.k, w.params.m, b, wd)), `f ${f}`).toBeLessThan(0.02);
      expect(Math.abs(st.deltaDeg - (phaseLag(w.params.k, w.params.m, b, wd) * 180) / Math.PI), `f ${f}`).toBeLessThan(3);
    }
  });

  it('regímenes: con b = 1 kg/s cruza el centro; con 4 y 6 kg/s se asienta sin cruzar', () => {
    for (const [b, crosses] of [[1, true], [4, false], [6, false]] as const) {
      const { w, C, run } = bench();
      C({ type: 'setDamping', b });
      C({ type: 'attachDamper', on: true });
      C({ type: 'startRecording' });
      run(0.2);
      C({ type: 'pullGlider', dxCm: 5 });
      C({ type: 'releaseGlider', vCmS: 0 });
      run(3);
      C({ type: 'stopRecording' });
      const r = h.readingOfF14(w, C({ type: 'readSettle' }));
      expect((r.aux ?? 0) > 0, `b ${b}`).toBe(crosses);
    }
  });

  it('balance de energía: mecánica + calor + golpes − trabajo del motor se conserva (realista, con émbolo y forzado)', () => {
    const { w, C, run } = bench({ mode: 'REALISTIC' });
    C({ type: 'setDamping', b: 0.4 });
    C({ type: 'attachDamper', on: true });
    C({ type: 'pullGlider', dxCm: 6 });
    C({ type: 'releaseGlider', vCmS: 0 });
    run(4);
    expect(Math.abs(energyResidualF14(w))).toBeLessThan(1e-5);
    expect(w.energy.damperHeat).toBeGreaterThan(0.9 * (w.energy.e0 - mechEnergyF14(w)));
    C({ type: 'stopGlider' });
    C({ type: 'coupleDriver', on: true });
    C({ type: 'setDriveAmp', cm: 1 });
    C({ type: 'setFrequency', hz: 1.5 });
    C({ type: 'motorPower', on: true });
    C({ type: 'setClutch', on: true });
    run(8);
    expect(w.energy.motorWork).toBeGreaterThan(0);
    expect(Math.abs(energyResidualF14(w))).toBeLessThan(1e-4 * Math.max(1e-3, w.energy.motorWork + w.energy.e0));
  });
});
