/**
 * F21 — ciencia (§8): oráculos de la especificación (superposición perpendicular 35 µT ⊥ 80 µT ⇒ 87,321 µT a 23,629°;
 * dipolo 1/r³; bobina cuadrada N = 10, I = 1 A, a = 0,20 m ⇒ 56,569 µT) y el motor contra ellos: campo terrestre,
 * imán de dos polos, Biot–Savart por tramos, acero inducido, balance de energía e incertidumbre.
 */
import { describe, expect, it } from 'vitest';
import {
  angleFromXDeg, barMagnetField, circularCoilCenter, dipoleAxial, dipoleEquatorial, dipoleField, fieldFromDeflection, headingDeg, inclinationDeg, magnitude,
  momentFromAxial, segmentField, squareCoilAxial, squareCoilCenter, type V3,
} from '../../simulation/models/f21/equations';
import { uDeflection, uMagnitude, uMoment } from '../../simulation/models/f21/uncertainty';
import { F21_REFERENCE as R } from '../../simulation/models/f21/reference';
import { coilCenterUTF21, earthFieldF21, energyResidualF21, fieldAtF21, magnetFieldF21, runF21For, siteOfF21 } from '../../simulation/f21-world/world';
import { GEOF21 as G, mapZ } from '../../simulation/f21-world/geometry';
import { worldF21 } from '../helpersF21';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('F21 — oráculos de la especificación', () => {
  it('superposición perpendicular: |B| y ángulo desde +y', () => {
    const bx = R.perpendicular.bt[0] + R.perpendicular.bm[0];
    const by = R.perpendicular.bt[1] + R.perpendicular.bm[1];
    expect(magnitude(bx, by)).toBeCloseTo(R.perpendicular.mag, 3);
    expect(90 - angleFromXDeg(bx, by)).toBeCloseTo(R.perpendicular.angleFromY, 3);
    expect(headingDeg(0, 1)).toBeCloseTo(0, 9);
  });

  it('dipolo: B axial = 2·B ecuatorial y cae a 1/8 al duplicar r; m se recupera de B axial', () => {
    expect(dipoleAxial(1, 0.1) / dipoleEquatorial(1, 0.1)).toBeCloseTo(2, 12);
    expect(dipoleAxial(1, 0.1) / dipoleAxial(1, 0.2)).toBeCloseTo(R.dipole.ratio, 12);
    expect(momentFromAxial(dipoleAxial(0.8, 0.15), 0.15)).toBeCloseTo(0.8, 12);
    const b = dipoleField([0, 0.8, 0], [0, 0.15, 0]);
    expect(b[1]).toBeCloseTo(dipoleAxial(0.8, 0.15), 15);
  });

  it('imán de dos polos: lejos se parece al dipolo (1/r³) y cerca se aparta', () => {
    const f = (r: number) => barMagnetField([0, 0, 0], [0, 1, 0], 0.8, 0.04, 0.003, [0, r, 0])[1];
    expect(rel(f(0.3), dipoleAxial(0.8, 0.3))).toBeLessThan(0.01);
    expect(rel(f(0.2) / f(0.4), 8)).toBeLessThan(0.03);
    expect(rel(f(0.04), dipoleAxial(0.8, 0.04))).toBeGreaterThan(0.1);
  });

  it('bobina cuadrada: fórmula, suma de cuatro tramos y la fórmula circular que NO vale', () => {
    const { N, I, a, bUT } = R.coil;
    expect(squareCoilCenter(N, I, a) * 1e6).toBeCloseTo(bUT, 2);
    expect(squareCoilCenter(2 * N, I, a) / squareCoilCenter(N, I, a)).toBeCloseTo(2, 12);
    const h = a / 2;
    const corners: V3[] = [[-h, 0, -h], [h, 0, -h], [h, 0, h], [-h, 0, h]];
    let by = 0;
    for (let i = 0; i < 4; i++) by += segmentField(corners[i], corners[(i + 1) % 4], I, [0, 0, 0])[1];
    expect(Math.abs(by) * N * 1e6).toBeCloseTo(bUT, 2);
    expect(squareCoilAxial(N, I, a, 0)).toBeCloseTo(squareCoilCenter(N, I, a), 12);
    expect(rel(circularCoilCenter(N, I, h), squareCoilCenter(N, I, a))).toBeGreaterThan(0.05);
  });

  it('desviación e inclinación', () => {
    expect(fieldFromDeflection(30, 45)).toBeCloseTo(30, 9);
    expect(inclinationDeg(30, 30)).toBeCloseTo(45, 9);
  });

  it('entradas inválidas dan NaN, nunca un número', () => {
    expect(magnitude(NaN, 1)).toBeNaN();
    expect(dipoleAxial(1, 0)).toBeNaN();
    expect(momentFromAxial(1, -1)).toBeNaN();
    expect(squareCoilCenter(10, 1, 0)).toBeNaN();
    expect(inclinationDeg(0, 10)).toBeNaN();
    expect(dipoleField([0, 1, 0], [0, 0, 0]).every(Number.isNaN)).toBe(true);
  });

  it('incertidumbre: |B|, B⊥ = Bh·tan θ y m', () => {
    expect(uMagnitude(3, 4, 0.5)).toBe(0.5);
    expect(uDeflection(30, 1, 0, 1)).toBeCloseTo(30 * Math.PI / 180, 9);
    expect(uMoment(1, 0.1, 0.001, 1e-4, 1e-6)).toBeCloseTo(Math.hypot(0.03, 0.01), 9);
    expect(uMoment(1, 0, 0.001, 1, 1)).toBeNaN();
  });
});

describe('F21 — el motor contra los oráculos', () => {
  it('campo terrestre del sitio: Bh e inclinación coinciden con la tabla', () => {
    const w = worldF21();
    const s = siteOfF21(w);
    const e = earthFieldF21(w).map((v) => v * 1e6);
    const bh = Math.hypot(e[0], e[1]);
    expect(rel(bh, s.bh)).toBeLessThan(1e-6);
    expect(-e[2]).toBeCloseTo(s.bDown, 6);
  });

  it('imán en el tablero: B cae ~1/r³ en su eje y el campo total suma el terrestre', () => {
    const w = worldF21();
    w.magnet.onGrid = true;
    w.magnet.gx = 0;
    w.magnet.gy = 0;
    w.magnet.deg = 0;
    const z = mapZ / 100;
    const c = { x: G.grid.cx / 100, y: G.grid.cy / 100 };
    const by = (d: number) => magnetFieldF21(w, [c.x, c.y + d, z] as V3)[0]; // ecuatorial: el eje del imán va en x
    expect(rel(by(0.15) / by(0.3), 8)).toBeLessThan(0.05);
    const P = { x: G.grid.cx, y: G.grid.cy + 15, z: G.grid.feetH + G.grid.t + 1 };
    const tot = fieldAtF21(w, P);
    const e = earthFieldF21(w);
    const m = magnetFieldF21(w, [P.x / 100, P.y / 100, P.z / 100]);
    for (let i = 0; i < 3; i++) expect(Math.abs(tot[i] - e[i] - m[i])).toBeLessThan(1e-9);
  });

  it('bobina de 10 espiras con 1 A: centro ≈ 56,6 µT y proporcional a I', () => {
    const w = worldF21();
    w.coil.sides = 40;
    w.supply.iOut = 1;
    const b1 = Math.abs(coilCenterUTF21(w));
    expect(rel(b1, R.coil.bUT)).toBeLessThan(0.02);
    w.supply.iOut = 0.5;
    expect(Math.abs(coilCenterUTF21(w))).toBeCloseTo(b1 / 2, 6);
    w.coil.sides = 80;
    expect(rel(Math.abs(coilCenterUTF21(w)), b1)).toBeLessThan(0.01);
  });

  it('el balance de energía de la bobina cierra (residuo ≈ 0) con la fuente andando', () => {
    const w = worldF21();
    runF21For(w, 5);
    expect(Math.abs(energyResidualF21(w))).toBeLessThan(1e-6);
  });
});
