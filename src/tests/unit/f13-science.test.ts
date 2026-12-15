/**
 * F13 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (m = 0,10 kg, k = 40 N/m ⇒ T = 0,31416 s;
 * L = 1,00 m ⇒ T = 2,006 s a 5°), péndulo no lineal de gran amplitud contra la integral elíptica, convergencia con el
 * paso, ecuaciones, incertidumbre, regímenes y conservación.
 */
import { describe, expect, it } from 'vitest';
import {
  effectiveMass, ellipticK, gFromPendulum, kFromSlope, linearFit, pendulumPeriod, pendulumSeries, pendulumT0, phaseFromCrest, rad, relDiff, shmV, shmX, springOmega, springPeriod,
} from '../../simulation/models/f13/equations';
import { uGB, uKDynB, uKStaticB, uPeriodCrests } from '../../simulation/models/f13/uncertainty';
import { F13_REFERENCE } from '../../simulation/models/f13/reference';
import { LARGE_ANGLE_DEG, SMALL_ANGLE_DEG, classifyRun } from '../../simulation/models/f13/regimes';
import { effMassF13, loadMassF13, xEqF13 } from '../../simulation/f13-world/conservation';
import { SF13, crestsF13, energyBalanceF13, pendulumAmpF13, sensorDisplayF13 } from '../../simulation/f13-world/world';
import type { F13Command } from '../../simulation/f13-world/commands';
import type { F13Params, F13World } from '../../simulation/f13-world/types';
import * as h from '../helpersF13';

/** Mundo curricular con EPP y bases aseguradas. */
function bench(o: { params?: Partial<F13Params>; mode?: F13Params['scientificMode']; scenarios?: string[] } = {}) {
  const w = h.worldF13({ scientificMode: o.mode ?? 'CURRICULAR', params: o.params, scenarios: o.scenarios as never });
  const C = (c: F13Command) => h.cmdF13(w, c);
  const run = (s: number) => h.runF13(w, s);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  C({ type: 'secureBase', stand: 'spring', on: true });
  C({ type: 'secureBase', stand: 'pendulum', on: true });
  return { w, C, run };
}

/** Periodo del resorte medido con los cruces ascendentes de x − x_eq (interpolados), en s. */
function springPeriodSim(w: F13World, run: (s: number) => void, cycles = 20): number {
  const eq = xEqF13(w);
  const ups: number[] = [];
  let prev = w.spring.x - eq;
  let t = w.timeS;
  // Se avanza de a un paso del mundo y se interpolan los cruces de cada paso.
  for (let i = 0; i < 4000 && ups.length < cycles + 1; i++) {
    run(w.params.dtS);
    const cur = w.spring.x - eq;
    if (prev < 0 && cur >= 0) ups.push(t + (w.params.dtS * -prev) / (cur - prev));
    prev = cur;
    t = w.timeS;
  }
  return (ups[ups.length - 1] - ups[0]) / (ups.length - 1);
}

/** Periodo del péndulo medido con los cruces por θ = 0 en el mismo sentido, en s. */
function pendulumPeriodSim(w: F13World, run: (s: number) => void, cycles = 4): number {
  const ups: number[] = [];
  let prev = w.pendulum.theta;
  let t = w.timeS;
  for (let i = 0; i < 4000 && ups.length < cycles + 1; i++) {
    run(w.params.dtS);
    const cur = w.pendulum.theta;
    if (prev < 0 && cur >= 0) ups.push(t + (w.params.dtS * -prev) / (cur - prev));
    prev = cur;
    t = w.timeS;
  }
  return (ups[ups.length - 1] - ups[0]) / (ups.length - 1);
}

describe('F13 — oráculos de la especificación', () => {
  it('MAS vertical: m = 0,10 kg, k = 40 N/m ⇒ T = 2π√(0,10/40) = 0,31416 s (±0,003 s)', () => {
    const r = F13_REFERENCE.spring;
    expect(Math.abs(springPeriod(r.k, r.m) - r.T)).toBeLessThan(1e-5);
    expect(springOmega(r.k, r.m)).toBeCloseTo(20, 12);
  });

  it('el resorte simulado con 100 g (portamasas + 1 disco) oscila con T = 0,31416 s ± 0,003 s', () => {
    const { w, C, run } = bench();
    C({ type: 'hangSpring', on: true });
    C({ type: 'latchHook', on: true });
    C({ type: 'attachHanger', on: true });
    C({ type: 'addDisk', offsetCm: 0 });
    expect(loadMassF13(w)).toBeCloseTo(0.1, 12);
    C({ type: 'pullMass', dzCm: 4 });
    C({ type: 'releaseMass', vCmS: 0 });
    const T = springPeriodSim(w, run);
    expect(Math.abs(T - F13_REFERENCE.spring.T)).toBeLessThan(F13_REFERENCE.spring.tol);
    expect(Math.abs(T - F13_REFERENCE.spring.T)).toBeLessThan(2e-4);
  });

  it('péndulo pequeño: L = 1,00 m, g = 9,81 m/s² ⇒ T = 2,006 s (±0,02 s a 5°) en la fórmula y en la simulación', () => {
    const r = F13_REFERENCE.pendulum;
    expect(Math.abs(pendulumT0(r.L, r.g) - r.T)).toBeLessThan(1e-3);
    const { w, C, run } = bench();
    C({ type: 'pullBob', angleDeg: r.ampDeg, lateralDeg: 0 });
    C({ type: 'releaseBob', vDegS: 0 });
    const T = pendulumPeriodSim(w, run);
    expect(Math.abs(T - r.T)).toBeLessThan(r.tol);
    expect(Math.abs(T - pendulumPeriod(r.L, r.g, rad(r.ampDeg)))).toBeLessThan(2e-4);
  });

  it('gran amplitud (no lineal): T(60°)/T₀ = 1,07318 y T(90°)/T₀ = 1,18034 con la integral elíptica y en la simulación', () => {
    const r = F13_REFERENCE.large;
    const T0 = pendulumT0(1, 9.81);
    expect(Math.abs(pendulumPeriod(1, 9.81, rad(60)) / T0 - r.ratio60)).toBeLessThan(r.tolRel);
    expect(Math.abs(pendulumPeriod(1, 9.81, rad(90)) / T0 - r.ratio90)).toBeLessThan(r.tolRel);
    for (const [deg, ratio] of [[60, r.ratio60], [90, r.ratio90]] as const) {
      const { w, C, run } = bench();
      C({ type: 'pullBob', angleDeg: deg, lateralDeg: 0 });
      C({ type: 'releaseBob', vDegS: 0 });
      const T = pendulumPeriodSim(w, run, 3);
      expect(Math.abs(T / T0 - ratio)).toBeLessThan(3e-4);
    }
    // La fórmula de ángulo pequeño subestima: 7 % a 60°, 18 % a 90°.
    expect(relDiff(T0, pendulumPeriod(1, 9.81, rad(60)))).toBeLessThan(-6.5);
  });
});

describe('F13 — ecuaciones e incertidumbre', () => {
  it('MAS: x = A cos(ωt + φ), v = −Aω sen(ωt + φ) y la fase de una cresta', () => {
    expect(shmX(0.04, 20, 0, 0)).toBeCloseTo(0.04, 12);
    expect(shmV(0.04, 20, Math.PI / 2, 0)).toBeCloseTo(-0.8, 12);
    const phi = phaseFromCrest(20, 0.5);
    expect(Math.cos(20 * 0.5 + phi)).toBeCloseTo(1, 12);
    expect(Math.abs(phi)).toBeLessThanOrEqual(Math.PI);
  });

  it('masa efectiva, k desde la pendiente de T², g desde el periodo y K(0) = π/2', () => {
    expect(effectiveMass(0.1, 0.03)).toBeCloseTo(0.11, 12);
    expect(kFromSlope((4 * Math.PI * Math.PI) / 40)).toBeCloseTo(40, 10);
    expect(gFromPendulum(1, pendulumT0(1, 9.81))).toBeCloseTo(9.81, 10);
    expect(ellipticK(0)).toBeCloseTo(Math.PI / 2, 14);
    expect(Math.abs(pendulumSeries(1, 9.81, rad(30)) / pendulumPeriod(1, 9.81, rad(30)) - 1)).toBeLessThan(2e-4);
    const fit = linearFit([0.1, 0.15, 0.2], [0.1, 0.15, 0.2].map((m) => (4 * Math.PI * Math.PI * (m + 0.004)) / 40));
    expect(kFromSlope(fit!.b)).toBeCloseTo(40, 9);
    expect(fit!.ub).toBeCloseTo(0, 12);
  });

  it('propagación: u(T) de N ciclos, u_B(k) dinámico y estático, u_B(g)', () => {
    expect(uPeriodCrests(0.02, 10)).toBeCloseTo((Math.SQRT2 * 0.02) / Math.sqrt(12) / 10, 14);
    expect(uKDynB(40, 0.45, 0.001, 0.2, 1e-5)).toBeCloseTo(40 * Math.hypot(0.002 / 0.45, 5e-5), 12);
    expect(uKStaticB(40, 0.0245, 0.0003, 0.1, 3e-6)).toBeGreaterThan(0);
    expect(uGB(9.81, 1, 0.0002, 2.006, 0.0002)).toBeCloseTo(9.81 * Math.hypot(0.0002, 0.0004 / 2.006), 12);
    expect(Number.isNaN(uGB(9.81, 0, 0.1, 2, 0.1))).toBe(true);
  });

  it('regímenes: el registro amortiguado no es MAS; uno con empujón o saturado no vale', () => {
    expect(classifyRun([])).toBe('shm');
    expect(classifyRun(['DAMPED'])).toBe('damped');
    expect(classifyRun(['PUSHED'])).toBe('invalid');
    expect(classifyRun(['CLIPPED', 'DAMPED'])).toBe('invalid');
    expect(SMALL_ANGLE_DEG).toBeLessThan(LARGE_ANGLE_DEG);
    expect(relDiff(pendulumT0(1, 9.81), pendulumPeriod(1, 9.81, rad(SMALL_ANGLE_DEG)))).toBeGreaterThan(-0.2);
  });
});

describe('F13 — simulación', () => {
  it('converge con el paso: 5 ms y 2,5 ms dan el mismo periodo (< 10 µs) en el resorte y en el péndulo a 60°', () => {
    const per = (sub: number) => {
      const s = bench({ params: { subSteps: sub } });
      s.C({ type: 'hangSpring', on: true });
      s.C({ type: 'latchHook', on: true });
      s.C({ type: 'attachHanger', on: true });
      s.C({ type: 'addDisk', offsetCm: 0 });
      s.C({ type: 'pullMass', dzCm: 4 });
      s.C({ type: 'releaseMass', vCmS: 0 });
      return springPeriodSim(s.w, s.run);
    };
    expect(Math.abs(per(10) - per(20))).toBeLessThan(1e-5);
    const pend = (sub: number) => {
      const s = bench({ params: { subSteps: sub } });
      s.C({ type: 'pullBob', angleDeg: 60, lateralDeg: 0 });
      s.C({ type: 'releaseBob', vDegS: 0 });
      return pendulumPeriodSim(s.w, s.run, 3);
    };
    expect(Math.abs(pend(10) - pend(20))).toBeLessThan(1e-5);
  });

  it('el equilibrio cae a (m + m_r/2)g/k y el periodo usa m + m_r/3 (S02: resorte con masa propia)', () => {
    const { w, C, run } = bench({ scenarios: [SF13.SPRING_MASS] });
    C({ type: 'hangSpring', on: true });
    C({ type: 'latchHook', on: true });
    C({ type: 'attachHanger', on: true });
    h.setDisks(() => w, C, 2);
    expect(xEqF13(w)).toBeCloseTo(((0.15 + 0.015) * 9.81) / 40, 12);
    expect(effMassF13(w)).toBeCloseTo(0.16, 12);
    C({ type: 'pullMass', dzCm: 3 });
    C({ type: 'releaseMass', vCmS: 0 });
    expect(Math.abs(springPeriodSim(w, run) - springPeriod(40, 0.16))).toBeLessThan(3e-4);
  });

  it('el detector mide la distancia a la base del portamasas: sube la masa ⇒ crece la distancia; las crestas son sus máximos', () => {
    const { w, C, run } = bench();
    C({ type: 'hangSpring', on: true });
    C({ type: 'latchHook', on: true });
    C({ type: 'setGuard', pos: 'ring' });
    C({ type: 'connectSensor', on: true });
    C({ type: 'setRange', idx: 1 });
    C({ type: 'setRate', hz: 50 });
    C({ type: 'attachHanger', on: true });
    C({ type: 'addDisk', offsetCm: 0 });
    run(1.2);
    const d0 = sensorDisplayF13(w, false).truth;
    C({ type: 'pullMass', dzCm: 4 });
    expect(sensorDisplayF13(w, false).truth).toBeCloseTo(d0 - 0.04, 9);
    C({ type: 'releaseMass', vCmS: 0 });
    C({ type: 'startRecording' });
    run(3.3);
    C({ type: 'stopRecording' });
    const cr = crestsF13(w.runs[w.runOrder[0]]);
    expect(cr.length).toBeGreaterThanOrEqual(9);
    for (const c of cr) expect(c.d).toBeCloseTo(d0 + 0.04, 2);
    expect(Math.abs((cr[cr.length - 1].t - cr[0].t) / (cr.length - 1) - 0.31416)).toBeLessThan(0.003);
  });

  it('la energía mecánica más lo disipado se conserva; en curricular no se pierde nada', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w, C, run } = bench({ mode });
      C({ type: 'hangSpring', on: true });
      C({ type: 'latchHook', on: true });
      C({ type: 'attachHanger', on: true });
      h.setDisks(() => w, C, 3);
      C({ type: 'fitVane', on: true });
      C({ type: 'pullMass', dzCm: 5 });
      C({ type: 'releaseMass', vCmS: 0 });
      C({ type: 'pullBob', angleDeg: 45, lateralDeg: 0 });
      C({ type: 'releaseBob', vDegS: 0 });
      const a0 = pendulumAmpF13(w);
      run(10);
      const b = energyBalanceF13(w);
      expect(Math.abs(b.spring)).toBeLessThan(2e-6);
      expect(Math.abs(b.pendulum)).toBeLessThan(2e-6);
      if (mode === 'CURRICULAR') expect(pendulumAmpF13(w)).toBeCloseTo(a0, 4);
      else expect(pendulumAmpF13(w)).toBeLessThan(a0);
    }
  });
});
