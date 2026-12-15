/**
 * F25 — ciencia: el motor contra los oráculos de §8 (τ = 50 ms, I(τ) = 1,264 A, I∞ = 2 A y v_L ideal = 0), la
 * extinción, la energía disipada, el diodo de supresión, la chispa y el libro de energía.
 */
import { describe, expect, it } from 'vitest';
import { F25_REFERENCE as R } from '../../simulation/models/f25/reference';
import { decayI, energyL, energySat, inductanceFrom, riseI, tauFromDecay, tauFromRise, tauRL } from '../../simulation/models/f25/equations';
import { coilI, energyResidualF25, idealVLF25, pairVoltageF25, stepF25World, trueTauF25 } from '../../simulation/f25-world/world';
import type { F25World } from '../../simulation/f25-world/types';
import { cmdF25, worldF25 } from '../helpersF25';

/** Mundo curricular con EPP y el lazo armado: sensor, resistor, bobina (y diodo si se pide). */
function built(opts: { r?: string; coil?: string; diode?: boolean; mode?: 'CURRICULAR' | 'REALISTIC'; V?: number } = {}): F25World {
  const w = worldF25({ seed: 125, scientificMode: opts.mode ?? 'CURRICULAR' });
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmdF25(w, { type: 'equipPpe', item, on: true });
  cmdF25(w, { type: 'startWork' });
  cmdF25(w, { type: 'placePart', id: 'cs01', slot: 'sense' });
  cmdF25(w, { type: 'placePart', id: opts.r ?? 'r5', slot: 'rs' });
  cmdF25(w, { type: 'placePart', id: opts.coil ?? 'l300', slot: 'l' });
  if (opts.diode) cmdF25(w, { type: 'placePart', id: 'd01', slot: 'd' });
  cmdF25(w, { type: 'setSupplyV', v: opts.V ?? 12 });
  cmdF25(w, { type: 'supplyPower', on: true });
  return w;
}

const stepTo = (w: F25World, t: number) => {
  while (w.timeS < t - 1e-9) stepF25World(w);
};

describe('F25 — ecuaciones', () => {
  it('oráculos de §8', () => {
    expect(tauRL(R.tau.L, R.tau.R)).toBeCloseTo(0.05, 12);
    expect(riseI(R.rise.V, R.rise.R, R.rise.tau, R.rise.tau)).toBeCloseTo(R.rise.Itau, 6);
    expect(riseI(12, 6, 10, 0.05)).toBeCloseTo(R.steady.I, 9);
    expect(energyL(0.3, 2)).toBeCloseTo(R.steady.U, 12);
    expect(tauFromRise(0.05, 1 - Math.exp(-1))).toBeCloseTo(0.05, 9);
    expect(tauFromDecay(0.05, Math.exp(-1))).toBeCloseTo(0.05, 9);
    expect(decayI(2, 0.05, 0.05)).toBeCloseTo(2 / Math.E, 9);
    expect(inductanceFrom(0.05, 6)).toBeCloseTo(0.3, 12);
    expect(energySat(0.3, 0.8, 0.05, 0.5)).toBeCloseTo(energyL(0.3, 0.5), 12);
    expect(energySat(0.3, 0.8, 0.05, 1.2)).toBeCloseTo(0.5 * 0.3 * 0.64 + 0.5 * 0.05 * (1.44 - 0.64), 12);
    expect(Number.isNaN(tauRL(0.3, 0))).toBe(true);
  });
});

describe('F25 — motor contra los oráculos (modo curricular)', () => {
  it('τ = 50 ms, I(τ) = 1,264 A, I∞ = 2 A y v_L ideal → 0', () => {
    const w = built();
    cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    expect(trueTauF25(w)).toBeCloseTo(0.05, 4);
    stepTo(w, 0.05);
    expect(coilI(w)).toBeCloseTo(R.rise.Itau, 3);
    stepTo(w, 1.0);
    expect(coilI(w)).toBeCloseTo(2, 3);
    expect(Math.abs(idealVLF25(w))).toBeLessThan(1e-3);
    // Bornes de la bobina real: R_L·I∞ = 2 V.
    expect(pairVoltageF25(w, 'L')).toBeCloseTo(2, 2);
    expect(Math.abs(energyResidualF25(w))).toBeLessThan(1e-9);
  });

  it('extinción por el contacto de descarga: τ igual, energía ½LI² disipada', () => {
    const w = built();
    cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    stepTo(w, 1);
    const I0 = coilI(w);
    const heat0 = w.energy.heat;
    cmdF25(w, { type: 'setSwitch', pos: 'discharge' });
    stepTo(w, 1.05);
    expect(coilI(w) / I0).toBeCloseTo(Math.exp(-1), 3);
    stepTo(w, 2);
    expect(Math.abs(coilI(w))).toBeLessThan(1e-6);
    // Sin la fuente en el lazo, todo lo que se calentó en la extinción vino de la bobina.
    expect(w.energy.source).toBeGreaterThan(0);
    expect(w.energy.heat - heat0).toBeGreaterThan(0.5 * 0.3 * I0 * I0 * 0.999);
    expect(Math.abs(energyResidualF25(w))).toBeLessThan(1e-9);
  });

  it('abrir sin diodo: chispa con toda la energía; con diodo: extinción por el diodo hasta cero', () => {
    const a = built();
    cmdF25(a, { type: 'setSwitch', pos: 'charge' });
    stepTo(a, 1);
    cmdF25(a, { type: 'setSwitch', pos: 'open' });
    expect(coilI(a)).toBe(0);
    expect(a.energy.arc).toBeCloseTo(0.6, 3);
    expect(a.evidence['err:E22']).toBe(1);
    expect(Math.abs(energyResidualF25(a))).toBeLessThan(1e-9);
    const b = built({ diode: true });
    cmdF25(b, { type: 'setSwitch', pos: 'charge' });
    stepTo(b, 1);
    cmdF25(b, { type: 'setSwitch', pos: 'open' });
    expect(b.energy.arc).toBe(0);
    stepTo(b, 1.03);
    expect(coilI(b)).toBeGreaterThan(0.5);
    stepTo(b, 2);
    expect(coilI(b)).toBe(0);
    expect(b.evidence['err:E22']).toBeUndefined();
    expect(Math.abs(energyResidualF25(b))).toBeLessThan(1e-9);
  });

  it('diodo al revés y puente en serie: la fuente entra en límite (E32, E21)', () => {
    const a = built({ diode: false });
    cmdF25(a, { type: 'supplyPower', on: false });
    cmdF25(a, { type: 'placePart', id: 'd01', slot: 'd', reversed: true });
    cmdF25(a, { type: 'supplyPower', on: true });
    cmdF25(a, { type: 'setSwitch', pos: 'charge' });
    stepTo(a, 0.5);
    expect(a.supply.limited).toBe(true);
    expect(a.evidence['err:E32']).toBe(1);
    const b = built({ r: 'jumper01' });
    cmdF25(b, { type: 'setSwitch', pos: 'charge' });
    stepTo(b, 2);
    expect(b.evidence['err:E21']).toBe(1);
    expect(Math.abs(coilI(b))).toBeLessThan(3.05);
    expect(Math.abs(energyResidualF25(b))).toBeLessThan(1e-6);
  });

  it('núcleo saturable: la corriente sube más rápido por encima de i_sat y el libro cierra', () => {
    const w = built({ coil: 'lsat' });
    cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    stepTo(w, 0.02);
    const lin = riseI(12, 6, 0.02, 0.05);
    expect(coilI(w)).toBeGreaterThan(lin);
    expect(Math.abs(energyResidualF25(w))).toBeLessThan(1e-9);
  });

  it('el paso del motor no cambia la solución (refinamiento: τ exacta, independiente del paso)', () => {
    const a = built();
    cmdF25(a, { type: 'setSwitch', pos: 'charge' });
    stepTo(a, 0.1);
    const b = built();
    b.params.dtS = 0.01;
    cmdF25(b, { type: 'setSwitch', pos: 'charge' });
    stepTo(b, 0.1);
    expect(coilI(a)).toBeCloseTo(coilI(b), 9);
  });
});

describe('F25 — modo realista', () => {
  it('R_tot incluye sensor, conmutador y fuente; τ algo menor que L/(R + R_L)', () => {
    const w = built({ mode: 'REALISTIC' });
    cmdF25(w, { type: 'setSwitch', pos: 'charge' });
    const L = w.coils.l300.L;
    const Rn = w.resistors.r5.R + w.coils.l300.R;
    const tau = trueTauF25(w);
    expect(tau).toBeLessThan(L / Rn);
    expect(tau).toBeCloseTo(L / (Rn + 0.1 + 0.02 + 0.05), 4);
  });
});
