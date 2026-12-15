/**
 * F29 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (aire → vidrio 1,50 a 30° ⇒ 19,471221°;
 * θc = 41,810315°; cóncavo f = 0,15 m con d_o = 0,30 m ⇒ d_i = 0,30 m y m = −1), y el motor contra ellos: trazador de
 * rayos (Snell, reflexión, crítico justo antes y justo después), Fresnel, banco de espejos con trazado exacto, balance
 * de potencia y determinismo.
 */
import { describe, expect, it } from 'vitest';
import {
  cauchy, criticalAngle, focalFromPair, fresnel, indexFromAngles, indexFromCritical, magnification, mirrorFocal, mirrorImage, snellAngle,
} from '../../simulation/models/f29/equations';
import { uCriticalFromIndex, uFocal, uIndex } from '../../simulation/models/f29/uncertainty';
import { F29_REFERENCE as R } from '../../simulation/models/f29/reference';
import { powerResidualF29 } from '../../simulation/f29-world/conservation';
import type { F29Command } from '../../simulation/f29-world/commands';
import type { F29Params } from '../../simulation/f29-world/types';
import * as h from '../helpersF29';


/** Mesa alineada (EPP, fuente con filtro verde, disco en 0°, fotómetro en cero y haz encendido). */
function table(mode: F29Params['scientificMode'] = 'CURRICULAR', scenarios: string[] = [], seed = 129) {
  const w = h.worldF29({ scientificMode: mode, scenarios: scenarios as never, seed });
  const C = (c: F29Command) => h.cmdF29(w, c);
  const run = (s: number) => h.runF29(w, s);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  const ids = h.emptyRouteIdsF29();
  h.alignRoute(() => w, C, run, ids);
  return { w, C, run, ids };
}

describe('F29 — oráculos de la especificación', () => {
  it('Snell, crítico e índice desde los ángulos', () => {
    const S = R.refraction;
    expect(snellAngle(S.n1, S.theta1, S.n2)).toBeCloseTo(S.theta2, 5);
    expect(criticalAngle(R.critical.n1, R.critical.n2)).toBeCloseTo(R.critical.thetaC, 5);
    expect(indexFromAngles(S.theta1, S.theta2)).toBeCloseTo(1.5, 6);
    expect(indexFromCritical(R.critical.thetaC)).toBeCloseTo(1.5, 6);
    // Más allá del crítico no hay refractado.
    expect(Number.isNaN(snellAngle(1.5, 45, 1))).toBe(true);
  });

  it('espejo cóncavo: f = R/2, d_i y m', () => {
    const M = R.mirror;
    expect(mirrorFocal(0.3)).toBeCloseTo(M.f, 12);
    expect(mirrorImage(M.f, M.dObj)).toBeCloseTo(M.dImg, 9);
    expect(magnification(M.dObj, M.dImg)).toBeCloseTo(M.m, 9);
    expect(focalFromPair(M.dObj, M.dImg)).toBeCloseTo(M.f, 9);
    // Convexo: imagen virtual (d_i < 0) y más chica.
    const di = mirrorImage(-0.15, 0.4);
    expect(di).toBeLessThan(0);
    expect(Math.abs(magnification(0.4, di))).toBeLessThan(1);
  });

  it('Fresnel: 4 % a incidencia normal, R + T = 1 y reflexión total más allá del crítico', () => {
    const F = fresnel(R.fresnelNormal.n1, 0, R.fresnelNormal.n2);
    expect(F.R).toBeCloseTo(R.fresnelNormal.R, 6);
    for (const th of [10, 30, 50, 70]) {
      const f = fresnel(1, th, 1.5);
      expect(f.R + f.T).toBeCloseTo(1, 12);
    }
    expect(fresnel(1.5, 45, 1).R).toBe(1);
    // Cauchy del bloque: n(532 nm) = 1,500.
    expect(cauchy(1.4875, 0.003538, 532)).toBeCloseTo(1.5, 3);
    expect(cauchy(1.4875, 0.003538, 450)).toBeGreaterThan(cauchy(1.4875, 0.003538, 635));
  });

  it('incertidumbres: positivas y finitas', () => {
    expect(uIndex(1.5, 30, 0.5, 19.47, 0.5)).toBeGreaterThan(0);
    expect(uCriticalFromIndex(1.5, 0.01)).toBeGreaterThan(0);
    expect(uFocal(30, 0.1, 30, 0.1)).toBeGreaterThan(0);
  });

  it('entradas inválidas dan NaN, nunca un número', () => {
    expect(Number.isNaN(snellAngle(NaN, 30, 1.5))).toBe(true);
    expect(Number.isNaN(criticalAngle(1, 1.5))).toBe(true);
    expect(Number.isNaN(indexFromCritical(0))).toBe(true);
    expect(Number.isNaN(mirrorFocal(0))).toBe(true);
    expect(Number.isNaN(mirrorImage(0.15, 0))).toBe(true);
    // Objeto en el foco: la imagen se va al infinito (no es un número finito).
    expect(Number.isFinite(mirrorImage(0.15, 0.15))).toBe(false);
    expect(Number.isNaN(magnification(0, 1))).toBe(true);
  });
});

describe('F29 — el motor contra los oráculos', () => {
  it('reflexión: el reflejado sale al mismo ángulo que el incidente', () => {
    const { w, C } = table();
    h.mountElement(() => w, C, 'mirror');
    for (const phi of [10, 25, 50, 70]) {
      h.turnTo(() => w, C, phi);
      expect(h.beamAngleF29(w, 'incident')).toBeCloseTo(phi, 1);
      expect(h.beamAngleF29(w, 'reflected')).toBeCloseTo(phi, 1);
    }
  });

  it('refracción: aire → vidrio a 30° da 19,47° (n = 1,500 en verde)', () => {
    const { w, C } = table();
    h.mountElement(() => w, C, 'block');
    h.turnTo(() => w, C, 30);
    expect(h.trueIndexF29(w)).toBeCloseTo(1.5, 3);
    expect(h.beamAngleF29(w, 'refracted')).toBeCloseTo(snellAngle(1, 30, h.trueIndexF29(w)), 1);
    // El rojo se desvía menos que el azul (dispersión).
    expect(h.trueIndexF29(w, 'blue')).toBeGreaterThan(h.trueIndexF29(w, 'red'));
  });

  it('ángulo crítico: con la cara curva, el refractado existe justo antes y desaparece justo después', () => {
    const { w, C } = table();
    h.mountElement(() => w, C, 'block');
    C({ type: 'screwElement', on: false });
    C({ type: 'flipBlock', orient: 'curved' });
    C({ type: 'screwElement', on: true });
    const thc = h.criticalTrueF29(w);
    expect(thc).toBeCloseTo(R.critical.thetaC, 1);
    h.turnTo(() => w, C, Math.floor(thc * 2) / 2 - 0.5);
    expect(h.traceF29(w).tir).toBe(false);
    expect(Number.isFinite(h.beamAngleF29(w, 'refracted'))).toBe(true);
    h.turnTo(() => w, C, Math.ceil(thc * 2) / 2 + 0.5);
    expect(h.traceF29(w).tir).toBe(true);
    // La lectura del crítico con la cara plana no existe (aire → vidrio).
    C({ type: 'screwElement', on: false });
    C({ type: 'flipBlock', orient: 'flat' });
    const r = C({ type: 'readCritical', viewDeg: 0 });
    expect(r.ok).toBe(true);
    expect(Number.isNaN(w.readings[r.id!].value)).toBe(true);
    expect(w.readings[r.id!].valid).toBe(false);
  });

  it('Fresnel: el reflejado en la cara plana a 40° es la fracción de Fresnel del directo', () => {
    const { w, C, run } = table();
    const i0 = h.detectorPowerF29(w);
    expect(i0).toBeGreaterThan(500);
    h.mountElement(() => w, C, 'block');
    h.turnTo(() => w, C, 40);
    C({ type: 'moveDetector', deg: Math.round(h.beamPsiF29(w, 'reflected') * 2) / 2 });
    run(2);
    const ir = h.detectorPowerF29(w);
    const R40 = fresnel(1, 40, 1.5).R;
    expect(Math.abs(ir / i0 - R40)).toBeLessThan(0.02);
    C({ type: 'moveDetector', deg: Math.round(h.beamPsiF29(w, 'refracted') * 2) / 2 });
    run(2);
    const it = h.detectorPowerF29(w);
    // La transmitida pierde la reflexión en la cara curva (y nada por absorción en el modo curricular).
    expect(it / i0).toBeLessThan(1 - R40);
    expect(it / i0).toBeGreaterThan(0.85);
  });

  it('balance de potencia: entrada = salida + absorbida + bloqueada + descartada en cada montaje', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const { w, C } = table(mode);
      for (const item of ['mirror', 'block'] as const) {
        h.mountElement(() => w, C, item);
        for (const phi of [0, 20, 45, 70, 85]) {
          h.turnTo(() => w, C, phi);
          h.traceF29(w);
          expect(Math.abs(powerResidualF29(w))).toBeLessThan(1e-6 * Math.max(1, w.power.input));
        }
        h.unmountElement(() => w, C);
      }
    }
  });

  it('espejo cóncavo: d_o = 40 cm desde el polo da la imagen a 24 cm, invertida y con m = −0,6', () => {
    const { w, C, run } = table();
    C({ type: 'mountMirror', which: 'concave' });
    C({ type: 'setAperture', size: 'small' });
    const pole = h.poleSF29(w);
    // (Con d_o = 2f = 30 cm la imagen cae sobre el objeto: la pantalla no cabe ahí; el oráculo se cumple con la ecuación.)
    const dImg = mirrorImage(15, 40);
    expect(dImg).toBeCloseTo(24, 9);
    h.slide(() => w, C, run, 'screen', pole + 20);
    h.slide(() => w, C, run, 'object', pole + 40);
    C({ type: 'objectLamp', on: true });
    const best = h.bestFocusF29(w);
    expect(Math.abs(best.s - pole - dImg)).toBeLessThan(0.3);
    h.slide(() => w, C, run, 'screen', best.s);
    const img = h.benchImageF29(w);
    expect(img.real).toBe(true);
    expect(img.height * 10).toBeCloseTo(magnification(40, dImg) * w.params.bench.objMm, 0);
    expect(img.blurMm).toBeLessThan(w.params.bench.sharpMm);
    // Con el diafragma grande el mejor foco es más ancho (aberración esférica).
    C({ type: 'setAperture', size: 'large' });
    expect(h.benchImageF29(w, h.bestFocusF29(w).s).blurMm).toBeGreaterThan(img.blurMm);
  });

  it('espejo convexo: no hay imagen real en la pantalla', () => {
    const { w, C } = table();
    C({ type: 'mountMirror', which: 'convex' });
    C({ type: 'objectLamp', on: true });
    expect(h.benchImageF29(w).real).toBe(false);
    const r = C({ type: 'readImage' });
    expect(Number.isNaN(w.readings[r.id!].value)).toBe(true);
  });

  it('determinismo: la misma semilla da las mismas lecturas; el modo realista varía el lote', () => {
    const a = h.idealRouteF29(129);
    const b = h.idealRouteF29(129);
    const vals = (w: typeof a.w) => w.readingOrder.map((id) => w.readings[id].value);
    expect(vals(a.w)).toEqual(vals(b.w));
    const ns = [1, 2, 3, 4, 5].map((s) => h.trueIndexF29(h.worldF29({ seed: s })));
    expect(new Set(ns.map((n) => n.toFixed(5))).size).toBeGreaterThan(1);
    for (const n of ns) expect(Math.abs(n - 1.5)).toBeLessThan(0.01);
  });
});
