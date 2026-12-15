/**
 * F27 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (L = 0,1 H y C = 100 µF ⇒ f₀ = 50,329 Hz;
 * R = 20 Ω y V_rms = 2 V en resonancia ⇒ I_rms = 0,1 A, P = 0,2 W y Q = 1,5811; L = 0,1 H y C = 100 nF ⇒ f₀ =
 * 1591,55 Hz; en resonancia V_R = V_in) y el motor contra ellos: solución exacta del lazo frente a RK4, respuesta en
 * frecuencia, fase, timbre amortiguado, permutación de L y C, frecuencias de 10 kHz o más y balance de energía.
 */
import { describe, expect, it } from 'vitest';
import {
  alphaFromPeaks, alphaOf, apparentPower, currentRms, dampedOmega, impedanceMag, impedancePhase, omega0, powerR, ppToRms, qFromBandwidth, qFromDecay, qualityFactor,
  reactance, realPower, resonanceHz,
} from '../../simulation/models/f27/equations';
import { segmentIntegrals, solveLoop, stateAt, steadyCurrentAmp, type LoopModel } from '../../simulation/models/f27/circuit';
import type { F27Command } from '../../simulation/f27-world/commands';
import { trueAmpF27 } from '../../simulation/f27-world/world';
import { ROUTE_SWEEP_F27 } from '../../practices/practice-f27';
import * as h from '../helpersF27';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('F27 — oráculos de la especificación', () => {
  it('f₀ = 1/(2π√(LC)) para 0,1 H con 100 µF y con 100 nF', () => {
    expect(resonanceHz(0.1, 100e-6)).toBeCloseTo(50.329212, 5);
    expect(resonanceHz(0.1, 100e-9)).toBeCloseTo(1591.549, 2);
    expect(omega0(0.1, 100e-9)).toBeCloseTo(1e4, 6);
    expect(reactance(resonanceHz(0.1, 100e-9), 0.1, 100e-9)).toBeCloseTo(0, 6);
  });

  it('en resonancia: I_rms = V/R, P = I²R y Q = (1/R)√(L/C)', () => {
    const f0 = resonanceHz(0.1, 100e-6);
    const I = currentRms(2, f0, 20, 0.1, 100e-6);
    expect(I).toBeCloseTo(0.1, 9);
    expect(powerR(I, 20)).toBeCloseTo(0.2, 9);
    expect(qualityFactor(20, 0.1, 100e-6)).toBeCloseTo(1.581139, 5);
    expect(impedanceMag(f0, 20, 0.1, 100e-6)).toBeCloseTo(20, 9);
    expect(impedancePhase(f0, 20, 0.1, 100e-6)).toBeCloseTo(0, 9);
  });

  it('con 680 Ω, en resonancia V_R = V_in (4 Vpp) y la fase cambia de signo al cruzar f₀', () => {
    const f0 = resonanceHz(0.1, 100e-9);
    const Ipp = 4 / impedanceMag(f0, 680, 0.1, 100e-9);
    expect(Ipp * 680).toBeCloseTo(4, 9);
    expect(impedancePhase(f0 * 0.8, 680, 0.1, 100e-9)).toBeLessThan(0);
    expect(impedancePhase(f0 * 1.25, 680, 0.1, 100e-9)).toBeGreaterThan(0);
  });

  it('ancho de banda, decremento y potencias', () => {
    expect(qFromBandwidth(1000, 950, 1050)).toBeCloseTo(10, 9);
    const R = 190;
    const L = 0.1;
    const C = 100e-9;
    const a = alphaOf(R, L);
    const wd = dampedOmega(R, L, C);
    const Td = (2 * Math.PI) / wd;
    expect(alphaFromPeaks(1, Math.exp(-a * Td), Td)).toBeCloseTo(a, 9);
    expect(qFromDecay(a, Td)).toBeCloseTo(qualityFactor(R, L, C), 1);
    expect(ppToRms(2 * Math.SQRT2)).toBeCloseTo(1, 12);
    expect(realPower(2, 0.1, Math.PI / 3)).toBeCloseTo(0.1, 12);
    expect(apparentPower(2, 0.1)).toBeCloseTo(0.2, 12);
  });

  it('entradas inválidas dan NaN, nunca un número', () => {
    for (const v of [resonanceHz(0, 1e-7), resonanceHz(0.1, -1), qualityFactor(0, 0.1, 1e-7), alphaFromPeaks(1, -1, 1), qFromBandwidth(1, 2, 1), ppToRms(NaN)]) expect(Number.isNaN(v)).toBe(true);
  });
});

/** Integración de referencia (RK4 con paso fino) del lazo L di/dt = v_s − R i − v, dv/dt = K i. */
function rk4(m: LoopModel, x0: { v: number; i: number }, T: number, n: number) {
  let { v, i } = x0;
  const dt = T / n;
  const vs = (t: number) => (m.src.kind === 'dc' ? m.src.V : m.src.Vp * Math.sin(m.src.w * t + m.src.th));
  const f = (t: number, vv: number, ii: number) => [m.K * ii, (vs(t) - m.R * ii - vv) / m.L];
  let t = 0;
  let I2 = 0;
  for (let k = 0; k < n; k++) {
    const a = f(t, v, i);
    const b = f(t + dt / 2, v + (dt / 2) * a[0], i + (dt / 2) * a[1]);
    const c = f(t + dt / 2, v + (dt / 2) * b[0], i + (dt / 2) * b[1]);
    const d = f(t + dt, v + dt * c[0], i + dt * c[1]);
    I2 += dt * i * i;
    v += (dt / 6) * (a[0] + 2 * b[0] + 2 * c[0] + d[0]);
    i += (dt / 6) * (a[1] + 2 * b[1] + 2 * c[1] + d[1]);
    t += dt;
  }
  return { v, i, I2 };
}

describe('F27 — solución exacta del lazo', () => {
  const cases: Array<[string, LoopModel]> = [
    ['senoidal subamortiguado', { R: 188, L: 0.1, K: 1e7, src: { kind: 'sine', Vp: 2, w: 2 * Math.PI * 1500, th: 0.3 } }],
    ['escalón subamortiguado', { R: 188, L: 0.1, K: 1e7, src: { kind: 'dc', V: 2 } }],
    ['sin capacitor (puente)', { R: 50, L: 0.1, K: 0, src: { kind: 'sine', Vp: 2, w: 2 * Math.PI * 1500, th: 0 } }],
    ['sobreamortiguado', { R: 2300, L: 0.1, K: 1e7, src: { kind: 'dc', V: -2 } }],
    ['amortiguamiento crítico', { R: 2 * Math.sqrt(0.1 / 1e-7), L: 0.1, K: 1e7, src: { kind: 'dc', V: 1 } }],
  ];
  it.each(cases)('%s coincide con RK4 y cierra el balance de energía', (_n, m) => {
    const x0 = { v: 0.5, i: 0.001 };
    const T = 0.003;
    const s = solveLoop(m, x0);
    const e = stateAt(s, T);
    const r = rk4(m, x0, T, 200000);
    expect(Math.abs(e.v - r.v)).toBeLessThan(1e-6);
    expect(Math.abs(e.i - r.i)).toBeLessThan(1e-8);
    const I = segmentIntegrals(s, T);
    expect(rel(I.i2, r.I2)).toBeLessThan(1e-3);
    const U = (x: { v: number; i: number }) => 0.5 * m.L * x.i * x.i + (m.K > 0 ? (x.v * x.v) / (2 * m.K) : 0);
    // Sin capacitor (K = 0) la tensión retenida actúa como una fuente fija: entrega −v·∫i.
    const held = m.K === 0 ? x0.v * I.q : 0;
    expect(Math.abs(U(e) - U(x0) - I.si + m.R * I.i2 + held)).toBeLessThan(1e-12);
  });

  it('la amplitud estacionaria es la del fasor V/|Z|', () => {
    const m: LoopModel = { R: 188, L: 0.1, K: 1e7, src: { kind: 'sine', Vp: 2, w: 2 * Math.PI * 1300, th: 0 } };
    expect(steadyCurrentAmp(m)).toBeCloseTo(2 / impedanceMag(1300, 188, 0.1, 1e-7), 10);
  });
});

describe('F27 — el motor frente a la teoría', () => {
  const out = h.idealRouteF27(127);
  const { w, ids } = out;
  const vr = ids.vr.map((id) => w.readings[id]);

  it('cada fila del barrido: V_R del osciloscopio = 2·R·V/|Z| con los valores verdaderos del lazo', () => {
    expect(vr).toHaveLength(ROUTE_SWEEP_F27.fractions.length);
    for (const r of vr) {
      const s = r.setup!;
      const Ipk = ((s.vpp ?? NaN) / 2) * (1 + (w.evidence.__genAmpErr ?? 0)) / impedanceMag(s.trueFreq!, s.trueR!, s.trueL!, s.trueC!);
      const th = 2 * Ipk * w.parts.r100.value;
      expect(Math.abs(r.value - th), `${s.trueFreq} Hz`).toBeLessThan(0.02 + 0.015 * th);
    }
  });

  it('el máximo de V_R está en la fila más cercana a la f₀ verdadera y la fase cambia de signo allí', () => {
    const k = vr.reduce((b, r, i) => (r.value > vr[b].value ? i : b), 0);
    const f0 = vr[k].setup!.trueF0!;
    const fs = vr.map((r) => r.setup!.trueFreq!);
    const near = fs.reduce((b, f, i) => (Math.abs(f - f0) < Math.abs(fs[b] - f0) ? i : b), 0);
    expect(k).toBe(near);
    const ph = ids.ph.map((id) => w.readings[id].value);
    for (let i = 0; i < ph.length; i++) {
      if (fs[i] < f0 * 0.97) expect(ph[i], `${fs[i]}`).toBeGreaterThan(0);
      if (fs[i] > f0 * 1.03) expect(ph[i], `${fs[i]}`).toBeLessThan(0);
    }
    expect(Math.abs(ph[k])).toBeLessThan(10);
  });

  it('la frecuencia medida por el osciloscopio es la verdadera del generador', () => {
    for (const id of ids.f) {
      const r = w.readings[id];
      expect(rel(r.value, r.setup!.trueFreq!)).toBeLessThan(0.005);
    }
  });

  it('el timbre: los tres picos dan el período amortiguado y el α verdaderos del lazo del escalón (dentro del ruido de 10 bits)', () => {
    const p = ids.peaks.map((id) => w.readings[id]);
    expect(p).toHaveLength(3);
    const s = p[0].setup!;
    const Td = p[2].aux! - p[0].aux!;
    expect(rel(Td, (2 * Math.PI) / dampedOmega(s.trueR!, s.trueL!, s.trueC!))).toBeLessThan(0.06);
    expect(rel(alphaFromPeaks(p[0].value, p[2].value, Td), alphaOf(s.trueR!, s.trueL!))).toBeLessThan(0.15);
  });

  it('intercambiar L y C no cambia V_R en f₀ (permutación en serie)', () => {
    const res = ids.res.map((id) => w.readings[id].value);
    const mean = res.reduce((a, b) => a + b, 0) / res.length;
    expect(rel(w.readings[ids.swap].value, mean)).toBeLessThan(0.01);
    expect(w.readings[ids.swap].setup?.order).toBe('CL');
  });

  it('el balance de energía del lazo cierra a lo largo de toda la ruta', () => {
    expect(Math.abs(h.energyResidualF27(w))).toBeLessThan(1e-9);
  });

  it('a 10 kHz o más el osciloscopio mide la frecuencia y el Vpp esperados', () => {
    const w2 = h.worldF27();
    const C = (c: F27Command) => h.cmdF27(w2, c);
    const run = (s: number) => h.runF27(w2, s);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    h.prepareRoute(() => w2, C, run);
    h.buildRoute(() => w2, C);
    for (const hz of [10000, 15000]) {
      C({ type: 'setGenFreq', hz });
      C({ type: 'genPower', on: true });
      C({ type: 'setTdiv', s: h.tdivFor(w2, hz) });
      C({ type: 'setVdiv', ch: 'ch2', v: 0.05 });
      run(0.3);
      C({ type: 'armScope' });
      h.waitRun(() => w2, run, 1);
      const f = w2.readings[C({ type: 'measure', ch: 'ch1', qty: 'freq' }).id!];
      expect(rel(f.value, f.setup!.trueFreq!)).toBeLessThan(0.01);
      const v = w2.readings[C({ type: 'measure', ch: 'ch2', qty: 'vpp' }).id!];
      const s = v.setup!;
      const th = (2 * trueAmpF27(w2) / impedanceMag(s.trueFreq!, s.trueR!, s.trueL!, s.trueC!)) * w2.parts.r100.value;
      // El Vpp de una traza con ruido suma el pico a pico del ruido (≈ 8 mV): el sesgo es del instrumento.
      expect(v.value - th, `${hz} Hz`).toBeGreaterThan(-0.03 * th);
      expect(v.value - th, `${hz} Hz`).toBeLessThan(0.012 + 0.03 * th);
    }
  });
});
