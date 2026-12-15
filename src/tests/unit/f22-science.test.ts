/**
 * F22 — ciencia: ecuaciones (F = I L B sen θ, τ = N I A B sen θ, F = Δm·g), incertidumbres, el oráculo de referencia
 * de la especificación y el modelo del mundo (campo del entrehierro con saturación, largo efectivo con bordes, perfil
 * vertical, fuerza sobre la placa con signo, varilla y espira en el electroimán).
 */
import { describe, expect, it } from 'vitest';
import { fieldFromSlope, forceFromMass, loopTorque, magneticMoment, massFromForce, originFit, sinDeg, wireForce } from '../../simulation/models/f22/equations';
import { uFieldFromSlope, uForceFromMass, uWireForce } from '../../simulation/models/f22/uncertainty';
import { F22_REFERENCE } from '../../simulation/models/f22/reference';
import { bGapF22, effLengthCm, verticalProfile } from '../../simulation/f22-world/world';
import * as h from '../helpersF22';

describe('F22 — ecuaciones', () => {
  it('fuerza sobre un conductor recto: I L B sen θ, máxima a 90°, nula a 0°, cambia de signo con I', () => {
    expect(wireForce(2, 0.1, 0.3)).toBeCloseTo(0.06, 12);
    expect(wireForce(2, 0.1, 0.3, 30)).toBeCloseTo(0.03, 12);
    expect(wireForce(2, 0.1, 0.3, 0)).toBeCloseTo(0, 12);
    expect(wireForce(-2, 0.1, 0.3)).toBeCloseTo(-0.06, 12);
    expect(Number.isNaN(wireForce(NaN, 0.1, 0.3))).toBe(true);
  });

  it('torque sobre la espira y momento magnético', () => {
    expect(loopTorque(20, 0.5, 0.01, 0.2)).toBeCloseTo(0.02, 12);
    expect(loopTorque(20, 0.5, 0.01, 0.2, 30)).toBeCloseTo(0.01, 12);
    expect(magneticMoment(20, 0.5, 0.01)).toBeCloseTo(0.1, 12);
  });

  it('balanza: F = Δm·g y vuelta; B = (F/I)/L', () => {
    expect(forceFromMass(1.2232)).toBeCloseTo(0.012, 4);
    expect(massFromForce(forceFromMass(3.21))).toBeCloseTo(3.21, 10);
    expect(fieldFromSlope(0.006, 0.03)).toBeCloseTo(0.2, 12);
    expect(sinDeg(90)).toBeCloseTo(1, 12);
  });

  it('ajuste por el origen recupera la pendiente', () => {
    const xs = [0.5, 1, 1.5, 2];
    const fit = originFit(xs, xs.map((x) => 0.006 * x))!;
    expect(fit.k).toBeCloseTo(0.006, 12);
    expect(fit.uk).toBeCloseTo(0, 9);
    expect(fit.n).toBe(4);
  });

  it('incertidumbres: positivas, crecen con sus entradas', () => {
    expect(uForceFromMass(0.01)).toBeGreaterThan(0);
    expect(uFieldFromSlope(0.2, 0.006, 0.0001, 0.03, 0.0005)).toBeGreaterThan(uFieldFromSlope(0.2, 0.006, 0.00005, 0.03, 0.0005));
    expect(uWireForce(0.06, 2, 0.01, 0.1, 0.001, 0.3, 0.003, 90, 1)).toBeGreaterThan(0);
  });

  it('oráculo de la especificación (reference.ts)', () => {
    const r = F22_REFERENCE;
    expect(forceFromMass(r.balance.dmG)).toBeCloseTo(r.balance.F, 4);
    expect(wireForce(2, 0.1, 0.3, 90)).toBeCloseTo(r.rod.F90, 10);
    expect(loopTorque(20, 0.5, 0.01, 0.2, 90)).toBeCloseTo(r.loop.tau, 10);
  });
});

describe('F22 — modelo del mundo', () => {
  it('el campo del entrehierro crece con los pares, con saturación, y se invierte al dar vuelta los imanes', () => {
    const w = h.worldF22({ scientificMode: 'CURRICULAR' });
    const B = (n: number) => {
      w.magnets.n = n;
      return bGapF22(w);
    };
    const b = [1, 2, 3, 4, 5, 6].map(B);
    for (let i = 1; i < b.length; i++) expect(b[i]).toBeGreaterThan(b[i - 1]);
    expect(b[5] - b[4]).toBeLessThan(b[1] - b[0]);
    w.magnets.flipped = true;
    expect(B(5)).toBeCloseTo(-b[4], 12);
  });

  it('largo efectivo: igual al real dentro de los polos; con bordes, mayor que el real en placas cortas y acotado en las largas', () => {
    const c = h.worldF22({ scientificMode: 'CURRICULAR' });
    const r = h.worldF22({ scientificMode: 'REALISTIC' });
    expect(effLengthCm(c, 3)).toBeCloseTo(3, 12);
    expect(effLengthCm(c, 8)).toBeCloseTo(5, 12);
    expect(effLengthCm(r, 3)).toBeCloseTo(3, 9);
    expect(effLengthCm(r, 5)).toBeLessThan(5);
    expect(effLengthCm(r, 8)).toBeCloseTo(5, 9);
  });

  it('perfil vertical: 1 en la región uniforme, cae a 0 fuera del entrehierro', () => {
    const w = h.worldF22();
    expect(verticalProfile(w, 0)).toBe(1);
    expect(verticalProfile(w, w.params.uniformCm)).toBe(1);
    expect(verticalProfile(w, w.params.uniformCm + 0.5)).toBeLessThan(1);
    expect(verticalProfile(w, 20)).toBe(0);
  });

  it('fuerza sobre la placa: proporcional a I y con signo; la balanza ve la reacción', () => {
    const w = h.worldF22({ scientificMode: 'CURRICULAR' });
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF22(w, { type: 'equipPpe', item, on: true });
    h.cmdF22(w, { type: 'startWork' });
    h.prepareRoute(() => w, (c) => h.cmdF22(w, c), (s) => h.runF22(w, s));
    const F = (a: number, p: 1 | -1) => {
      h.deenergize(() => w, (c) => h.cmdF22(w, c), (s) => h.runF22(w, s));
      h.cmdF22(w, { type: 'setPolarity', p });
      h.cmdF22(w, { type: 'setCurrent', a });
      h.cmdF22(w, { type: 'sourceOutput', on: true });
      h.runF22(w, 3);
      return h.plateForceF22(w);
    };
    const f1 = F(1, 1);
    const f2 = F(2, 1);
    expect(f2 / f1).toBeCloseTo(2, 2);
    expect(F(2, -1)).toBeCloseTo(-f2, 6);
    const L = w.plates.p3 / 100;
    expect(Math.abs(f2)).toBeCloseTo(2 * L * Math.abs(bGapF22(w)), 3);
  });
});
