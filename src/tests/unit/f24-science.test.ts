/**
 * F24 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (N = 100, B = 0,10 T, A = 0,002 m² a 5 Hz ⇒
 * V_pico 0,628319 V y V_rms 0,444288 V; el doble de ω duplica V_pico), las ecuaciones del modelo y el motor del
 * generador: lo que miden el voltímetro, el tacómetro y el analizador con el rotor girando, la carga y la energía.
 */
import { describe, expect, it } from 'vitest';
import { efficiency, emfAt, emfPeak, fluxLinkage, jouleW, meanEmTorque, omegaFromHz, omegaFromRpm, rmsOfPeak, terminalVoltage } from '../../simulation/models/f24/equations';
import { F24_REFERENCE as REF } from '../../simulation/models/f24/reference';
import { energyResidualF24, kF24, rInternalF24 } from '../../simulation/f24-world/world';
import type { F24Command } from '../../simulation/f24-world/commands';
import type { F24World } from '../../simulation/f24-world/types';
import * as h from '../helpersF24';
import { ROUTE_F24 } from '../../practices/practice-f24';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('F24 — oráculos de la especificación', () => {
  it('V_pico = N·B·A·ω = 0,628319 V y V_rms = 0,444288 V a 5 Hz', () => {
    const P = REF.peak;
    const vp = emfPeak(P.N, P.B, P.A, omegaFromHz(P.f));
    expect(Math.abs(vp - P.vPeak)).toBeLessThan(1e-6);
    expect(Math.abs(rmsOfPeak(vp) - REF.rms.vRms)).toBeLessThan(1e-6);
  });

  it('duplicar ω duplica V_pico', () => {
    const P = REF.peak;
    const v1 = emfPeak(P.N, P.B, P.A, omegaFromHz(P.f));
    const v2 = emfPeak(P.N, P.B, P.A, omegaFromHz(REF.double.f));
    expect(Math.abs(v2 - REF.double.vPeak)).toBeLessThan(1e-6);
    expect(rel(v2, 2 * v1)).toBeLessThan(1e-12);
  });

  it('ε = −dλ/dt: la derivada numérica del enlace de flujo coincide con la fem', () => {
    const P = REF.peak;
    const w = omegaFromHz(P.f);
    for (const t of [0.01, 0.033, 0.07]) {
      const dt = 1e-7;
      const d = -(fluxLinkage(P.N, P.B, P.A, w * (t + dt)) - fluxLinkage(P.N, P.B, P.A, w * (t - dt))) / (2 * dt);
      expect(Math.abs(d - emfAt(P.N, P.B, P.A, w, w * t))).toBeLessThan(1e-6);
    }
  });

  it('conversiones, divisor de tensión, par medio, Joule y eficiencia', () => {
    expect(omegaFromRpm(300)).toBeCloseTo(10 * Math.PI, 12);
    expect(terminalVoltage(1, 2, 8)).toBeCloseTo(0.8, 12);
    // P_e media = ε_rms²/R = (kω)²/(2R) = τ·ω.
    const k = 0.02, om = 31.4, R = 12;
    expect(meanEmTorque(k, om, R) * om).toBeCloseTo((k * om) ** 2 / (2 * R), 12);
    expect(jouleW(0.1, 5)).toBeCloseTo(0.05, 12);
    expect(efficiency(1, 4)).toBe(0.25);
    expect(efficiency(1, 0)).toBeNaN();
    expect(emfPeak(NaN, 1, 1, 1)).toBeNaN();
  });
});

/** Banco listo (ruta de preparación), en el modo dado, con la manivela tomada. */
function ready(mode: 'CURRICULAR' | 'REALISTIC' = 'CURRICULAR'): { w: F24World; c: (x: F24Command) => ReturnType<typeof h.cmdF24> } {
  const w = h.worldF24({ scientificMode: mode });
  const c = (x: F24Command) => h.cmdF24(w, x);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) c({ type: 'equipPpe', item, on: true });
  c({ type: 'startWork' });
  h.prepareRouteF24(() => w, c, (s) => h.runF24(w, s));
  return { w, c };
}

describe('F24 — motor del generador', () => {
  it('modo curricular a 1 rev/s de manivela: rotor a 5 Hz, pico ≈ 0,628 V, V_rms ≈ 0,444 V y 300 rpm', () => {
    const { w, c } = ready();
    const r = h.spinAndCaptureF24(() => w, c, (s) => h.runF24(w, s), 1);
    const peak = w.readings[r.peak].value;
    const rms = w.readings[r.rms].value;
    const rpm = w.readings[r.tach].value;
    const f = w.readings[r.freq].value;
    expect(rel(f, 5)).toBeLessThan(0.02);
    expect(rel(rpm, 300)).toBeLessThan(0.02);
    expect(rel(peak, REF.peak.vPeak)).toBeLessThan(0.02);
    expect(rel(rms, REF.rms.vRms)).toBeLessThan(0.02);
    expect(rel(rms / peak, Math.SQRT1_2)).toBeLessThan(0.02);
  });

  it('el doble de rapidez duplica el pico; el rotor de 200 vueltas también', () => {
    const { w, c } = ready();
    const run = (s: number) => h.runF24(w, s);
    const a = h.spinAndCaptureF24(() => w, c, run, 0.5);
    const b = h.spinAndCaptureF24(() => w, c, run, 1);
    const pa = w.readings[a.peak].value, pb = w.readings[b.peak].value;
    expect(rel(pb, 2 * pa)).toBeLessThan(0.03);
    h.stopRotorF24(() => w, c, run);
    h.swapRotorF24(() => w, c, 200);
    const n = h.spinAndCaptureF24(() => w, c, run, 1);
    expect(rel(w.readings[n.peak].value, 2 * pb)).toBeLessThan(0.03);
  });

  it('con el rotor quieto la fem es cero', () => {
    const { w, c } = ready();
    const r = c({ type: 'readVoltmeter' });
    expect(Math.abs(w.readings[r.id!].value)).toBeLessThan(0.002);
  });

  it('con carga: cae la tensión en bornes como el divisor R_L/(R_int + R_L) y crece el par de la mano', () => {
    const { w, c } = ready();
    const run = (s: number) => h.runF24(w, s);
    const open = h.spinAndCaptureF24(() => w, c, run, 1);
    const tOpen = w.readings[c({ type: 'readTorque', run: open.run }).id!].value;
    c({ type: 'loadSwitch', on: true });
    const load = h.spinAndCaptureF24(() => w, c, run, 1);
    const tLoad = w.readings[c({ type: 'readTorque', run: load.run }).id!].value;
    const pOpen = w.readings[open.peak].value, pLoad = w.readings[load.peak].value;
    const RL = w.params.loads[ROUTE_F24.loadIdx] as number;
    const pred = terminalVoltage(pOpen, rInternalF24(w), RL);
    expect(rel(pLoad, pred)).toBeLessThan(0.03);
    expect(tLoad).toBeGreaterThan(tOpen);
    // Par electromagnético medio en el eje del rotor (ahí va el torquímetro): k²ω/(2R).
    const om = 2 * Math.PI * 5;
    const tauEm = meanEmTorque(kF24(w), om, rInternalF24(w) + RL);
    expect(rel(tLoad - tOpen, tauEm)).toBeLessThan(0.1);
    const pin = w.readings[c({ type: 'readPowerIn', run: load.run }).id!].value;
    const pout = w.readings[c({ type: 'readPowerOut', run: load.run }).id!].value;
    expect(pout).toBeGreaterThan(0);
    expect(pout).toBeLessThan(pin);
  });

  it('modo realista: la energía se conserva (trabajo de la mano = cinética + Joule + rozamiento)', () => {
    const { w, c } = ready('REALISTIC');
    const run = (s: number) => h.runF24(w, s);
    c({ type: 'loadSwitch', on: true });
    h.spinAndCaptureF24(() => w, c, run, 1.5);
    h.stopRotorF24(() => w, c, run);
    expect(Math.abs(energyResidualF24(w))).toBeLessThan(1e-6);
  });
});
