/**
 * F17 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (+10 nC y −20 nC a 0,10 m ⇒ |F| = 1,7975·10⁻⁴ N
 * atractiva; a 0,20 m ⇒ 4,494·10⁻⁵ N), superposición y potencial de cargas puntuales, papel conductor (simetría,
 * bordes aislados, linealidad), y el motor contra ellos: sensor de fuerza, sonda, electrómetro, voltímetro, libro de
 * carga e incertidumbre.
 */
import { describe, expect, it } from 'vitest';
import { KE, coulombForce, fieldAt, keFromSlope, linearFit, potentialAt, powerExponent, sphereForce, uniformField } from '../../simulation/models/f17/equations';
import { uField, uKe } from '../../simulation/models/f17/uncertainty';
import { F17_REFERENCE as R } from '../../simulation/models/f17/reference';
import { phiAt, solvePaper } from '../../simulation/models/f17/paper';
import { chargeResidualF17 } from '../../simulation/f17-world/conservation';
import { expectedCalcF17, expectedFitF17 } from '../../practices/practice-f17/expected-results';
import type { F17Command } from '../../simulation/f17-world/commands';
import type { F17Params } from '../../simulation/f17-world/types';
import * as h from '../helpersF17';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

/** Mundo montado y calibrado (EPP, sensor trabado, en cero y calibrado, sonda en cero, papel cableado). */
function bench(mode: F17Params['scientificMode'] = 'CURRICULAR', scenarios: string[] = []) {
  const w = h.worldF17({ scientificMode: mode, scenarios: scenarios as never });
  const C = (c: F17Command) => h.cmdF17(w, c);
  const run = (s: number) => h.runF17(w, s);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  h.prepareRoute(() => w, C, run);
  const ids = h.emptyRouteIdsF17();
  h.calibrateRoute(() => w, C, run, ids);
  return { w, C, run, ids };
}

describe('F17 — oráculos de la especificación', () => {
  it('Coulomb: |F| a 0,10 m y a 0,20 m (< 0,5 %), atractiva, y la cuarta parte al duplicar r', () => {
    const c = R.coulomb;
    const F1 = coulombForce(c.q1, c.q2, c.r);
    expect(F1).toBeLessThan(0);
    expect(rel(Math.abs(F1), c.F)).toBeLessThan(c.tol);
    const F2 = coulombForce(c.q1, c.q2, R.scaling.r);
    expect(rel(Math.abs(F2), R.scaling.F)).toBeLessThan(R.scaling.tol);
    expect(F1 / F2).toBeCloseTo(4, 10);
    expect(coulombForce(10e-9, 10e-9, 0.1)).toBeGreaterThan(0);
  });

  it('esferas: la inducción solo corrige ~0,5 % a 10 cm y desaparece lejos', () => {
    const c = R.coulomb;
    const pt = coulombForce(c.q1, c.q2, 0.1);
    expect(rel(sphereForce(c.q1, c.q2, 0.1, 0.01), pt)).toBeLessThan(0.01);
    expect(rel(sphereForce(c.q1, c.q2, 0.4, 0.01), coulombForce(c.q1, c.q2, 0.4))).toBeLessThan(1e-4);
    expect(Number.isNaN(sphereForce(c.q1, c.q2, 0.015, 0.01))).toBe(true);
  });

  it('superposición: el campo y el potencial son sumas; el campo de una carga negativa apunta hacia ella', () => {
    const a = { q: 10e-9, x: 0, y: 0 };
    const b = { q: -10e-9, x: 0.2, y: 0 };
    const [ea] = fieldAt([a], 0.1, 0.05);
    const [eb] = fieldAt([b], 0.1, 0.05);
    const [ex] = fieldAt([a, b], 0.1, 0.05);
    expect(ex).toBeCloseTo(ea + eb, 6);
    // Punto medio de un dipolo: V = 0 y E hacia la carga negativa (+x).
    expect(Math.abs(potentialAt([a, b], 0.1, 0))).toBeLessThan(1e-9);
    expect(fieldAt([a, b], 0.1, 0)[0]).toBeGreaterThan(0);
    const [nx] = fieldAt([{ q: -1e-9, x: 0, y: 0 }], 0.1, 0);
    expect(nx).toBeLessThan(0);
  });

  it('ke de la pendiente, exponente 2 del ajuste log–log y campo uniforme ΔV/d', () => {
    const rs = [0.3, 0.2, 0.15, 0.12, 0.1, 0.08];
    const fs = rs.map((r) => Math.abs(coulombForce(10e-9, -20e-9, r)));
    const fit = linearFit(rs.map((r) => 1 / (r * r)), fs)!;
    expect(rel(keFromSlope(fit.b, 10e-9, -20e-9), KE)).toBeLessThan(1e-9);
    expect(powerExponent(rs, fs)).toBeCloseTo(2, 9);
    expect(uniformField(5, 0.25)).toBeCloseTo(20, 12);
    expect(Number.isNaN(uniformField(5, 0))).toBe(true);
  });

  it('incertidumbre: u(ke) y u(E) por propagación relativa', () => {
    const u = uKe(9e9, 1.8e-6, 1.8e-8, 10e-9, 0.1e-9, 20e-9, 0.2e-9);
    expect(u / 9e9).toBeCloseTo(Math.sqrt(3) * 0.01, 9);
    expect(uField(1000, 1e-4, 1e-6, 1e-7, 0)).toBeCloseTo(10, 9);
  });
});

describe('F17 — papel conductor', () => {
  const base = { w: 50, h: 35, step: 0.5, sigmaGrad: 0 };

  it('dos electrodos puntuales: φ = 0 y 1 en ellos, 1/2 en el plano medio y simétrico respecto del eje', () => {
    const s = solvePaper({ ...base, kind: 'point', L: { px: 12, py: 17.5 }, R: { px: 38, py: 17.5 } });
    expect(phiAt(s, 12, 17.5)).toBeCloseTo(0, 6);
    expect(phiAt(s, 38, 17.5)).toBeCloseTo(1, 6);
    for (const y of [5, 17.5, 30]) expect(phiAt(s, 25, y)).toBeCloseTo(0.5, 2);
    expect(phiAt(s, 20, 10)).toBeCloseTo(phiAt(s, 20, 25), 2);
    expect(phiAt(s, 20, 10) + phiAt(s, 30, 10)).toBeCloseTo(1, 2);
    // Monótono a lo largo del eje.
    let prev = -1;
    for (let x = 13; x <= 37; x += 2) {
      const v = phiAt(s, x, 17.5);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
  });

  it('dos barras paralelas: campo casi uniforme entre ellas', () => {
    const s = solvePaper({ ...base, kind: 'bar', L: { px: 10, py: 17.5 }, R: { px: 40, py: 17.5 } });
    const e1 = (phiAt(s, 20, 17.5) - phiAt(s, 15, 17.5)) / 5;
    const e2 = (phiAt(s, 35, 17.5) - phiAt(s, 30, 17.5)) / 5;
    expect(rel(e1, e2)).toBeLessThan(0.05);
    expect(rel(e1, 1 / 30)).toBeLessThan(0.1);
  });

  it('conductividad no uniforme: el punto medio deja de estar a la mitad', () => {
    const s = solvePaper({ ...base, kind: 'point', L: { px: 12, py: 17.5 }, R: { px: 38, py: 17.5 }, sigmaGrad: 0.6 });
    expect(Math.abs(phiAt(s, 25, 17.5) - 0.5)).toBeGreaterThan(0.02);
  });

  it('determinista: la misma configuración da la misma solución', () => {
    const c = { ...base, kind: 'point' as const, L: { px: 12, py: 17.5 }, R: { px: 38, py: 17.5 } };
    expect(phiAt(solvePaper(c), 21.3, 9.7)).toBe(phiAt(solvePaper({ ...c }), 21.3, 9.7));
  });
});

describe('F17 — el motor contra los oráculos', () => {
  it('curricular: el sensor lee |F| a 10 y 20 cm con < 0,5 % y la fuerza es atractiva', () => {
    const { w, C, run } = bench();
    C({ type: 'setCharge', nc: 10 });
    C({ type: 'chargeSphere', target: 'A' });
    C({ type: 'setCharge', nc: -20 });
    C({ type: 'chargeSphere', target: 'B' });
    for (const [r, F] of [[10, R.coulomb.F], [20, R.scaling.F]] as const) {
      C({ type: 'moveCarriage', rCm: r });
      run(5);
      const rd = h.readingOfF17(w, C({ type: 'readForce' }));
      expect(rd.value).toBeLessThan(0);
      expect(rel(Math.abs(rd.value) / 1000, F)).toBeLessThan(0.005);
      expect(rd.qualityFlags).toEqual([]);
    }
  });

  it('el sensor sin cero o sin calibrar se aparta del oráculo y lo marca', () => {
    const w = h.worldF17({ scientificMode: 'REALISTIC' });
    const C = (c: F17Command) => h.cmdF17(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    C({ type: 'connectForce', on: true });
    C({ type: 'secureSensor', on: true });
    C({ type: 'setForceRate', hz: 20 });
    C({ type: 'setForceRange', idx: 0 });
    h.runF17(w, 5);
    const rd = h.readingOfF17(w, C({ type: 'readForce' }));
    expect(rd.qualityFlags).toContain('NO_ZERO');
    expect(rd.qualityFlags).toContain('UNCALIBRATED');
  });

  it('sonda y electrómetro: la lectura sigue a la fuerza y al potencial verdaderos', () => {
    const { w, C, run } = bench();
    h.superpositionRoute(() => w, C, run, h.emptyRouteIdsF17());
    // superpositionRoute descarga al final: se repite con dos fuentes y se lee.
    C({ type: 'placeSource', id: 'c3', on: false });
    C({ type: 'setCharge', nc: 10 });
    C({ type: 'chargeSphere', target: 'c1' });
    C({ type: 'setCharge', nc: -10 });
    C({ type: 'chargeSphere', target: 'c2' });
    C({ type: 'setCharge', nc: 2 });
    C({ type: 'chargeSphere', target: 'probe' });
    run(3);
    const t = h.probeTrueF17(w);
    const fx = h.readingOfF17(w, C({ type: 'readProbe', axis: 'x' }));
    const fy = h.readingOfF17(w, C({ type: 'readProbe', axis: 'y' }));
    expect(Math.abs(fx.value / 1000 - t.fx)).toBeLessThanOrEqual(fx.resolution / 1000 + 1e-12);
    expect(Math.abs(fy.value / 1000 - t.fy)).toBeLessThanOrEqual(fy.resolution / 1000 + 1e-12);
    // c1 positivo a la izquierda y c2 negativo a la derecha: la carga de prueba positiva va hacia +x.
    expect(fx.value).toBeGreaterThan(0);
    const v = h.readingOfF17(w, C({ type: 'readPotential' }));
    expect(Math.abs(v.value - h.potentialTrueF17(w))).toBeLessThanOrEqual(2 * v.resolution);
  });

  it('voltímetro: sigue el potencial del papel y el punto medio queda a la mitad de la fuente', () => {
    const { w, C, run } = bench();
    C({ type: 'setVoltage', v: 5 });
    C({ type: 'supplyPower', on: true });
    run(0.5);
    C({ type: 'moveTip', px: 25, py: 17.5 });
    C({ type: 'pressTip', on: true });
    run(0.2);
    const rd = h.readingOfF17(w, C({ type: 'readVoltage' }));
    expect(rd.value).toBeCloseTo(h.paperVF17(w, 25, 17.5), 1);
    expect(rd.value).toBeCloseTo(2.5, 1);
  });

  it('ruta ideal: la carga se conserva en el libro y el ajuste recupera ke y n', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w, ids } = h.idealRouteF17(117, [], mode);
      expect(Math.abs(chargeResidualF17(w))).toBeLessThan(1e-15);
      const nb = h.fillNotebookF17(w, ids);
      const fit = expectedFitF17(w, nb);
      expect(rel(fit.kExp, KE)).toBeLessThan(mode === 'CURRICULAR' ? 0.005 : 0.04);
      expect(fit.nExp).toBeCloseTo(2, 1);
      expect(fit.sense).toBe('attractive');
      const c = expectedCalcF17(w, nb);
      expect(rel(c.F10, R.coulomb.F)).toBeLessThan(mode === 'CURRICULAR' ? 0.005 : 0.04);
      expect(c.Epaper).toBeGreaterThan(0);
    }
  });
});
