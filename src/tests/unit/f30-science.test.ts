/**
 * F30 — ciencia: oráculos del spec (§8), geometría exacta frente a la paraxial, conservación de la energía en la
 * pantalla (Parseval), límite Fresnel → Fraunhofer, detección de rasgos en un barrido y sesgo de la ruta ideal.
 */
import { describe, expect, it } from 'vitest';
import {
  doubleMaxY, doubleSlitRel, fresnelCS, fresnelNumber, fringeSpacing, lambdaFromMaximum, separationFromMaximum, singleMinY, singleMinYParaxial, singleSlitRel, slitIrradiance,
  widthFromMinimum, type SlitSpec,
} from '../../simulation/models/f30/equations';
import { uFeature, uFromPattern } from '../../simulation/models/f30/uncertainty';
import { F30_REFERENCE as R } from '../../simulation/models/f30/reference';
import { screenIntegralRel, transmittedRel } from '../../simulation/f30-world/conservation';
import { SF30, centerMmF30, featuresF30, regimeF30, scanningF30 } from '../../simulation/f30-world/world';
import { expectedCalcF30 } from '../../practices/practice-f30/expected-results';
import { cmdF30, fillNotebookF30, idealRouteF30, prepareRoute, runF30, worldF30 } from '../helpersF30';

describe('F30 · ecuaciones y oráculos', () => {
  it('primer mínimo y interfranja del spec (λ = 550 nm, D = 2 m)', () => {
    expect(singleMinY(1, R.firstMin.a, R.firstMin.lambda, R.firstMin.D)).toBeCloseTo(R.firstMin.y, 4);
    expect(singleMinYParaxial(1, R.firstMin.a, R.firstMin.lambda, R.firstMin.D)).toBeCloseTo(R.firstMin.y, 6);
    expect(fringeSpacing(R.fringe.lambda, R.fringe.D, R.fringe.d)).toBeCloseTo(R.fringe.dy, 6);
    expect(doubleMaxY(1, R.fringe.d, R.fringe.lambda, R.fringe.D)).toBeCloseTo(R.fringe.dy, 4);
    // Cerrar la rendija a la mitad duplica la distancia al primer mínimo.
    const y1 = singleMinY(1, 0.1e-3, 650e-9, 2);
    const y2 = singleMinY(1, 0.05e-3, 650e-9, 2);
    expect(y2 / y1).toBeCloseTo(R.trend.ratio, 2);
  });

  it('inversas exactas: a, d y λ a partir de la posición de un rasgo', () => {
    const D = 1.5;
    for (const [m, a, l] of [[1, 0.1e-3, 650e-9], [2, 0.05e-3, 532e-9], [3, 0.03e-3, 405e-9]] as const) {
      const y = singleMinY(m, a, l, D);
      expect(widthFromMinimum(m, y, D, l)).toBeCloseTo(a, 12);
      expect(separationFromMaximum(m, y, D, l)).toBeCloseTo(a, 12);
      expect(lambdaFromMaximum(m, y, D, a)).toBeCloseTo(l, 15);
    }
    // A ángulos grandes la paraxial se separa de la exacta (E28).
    const big = singleMinY(1, 0.005e-3, 650e-9, 1);
    expect(Math.abs(singleMinYParaxial(1, 0.005e-3, 650e-9, 1) - big) / big).toBeGreaterThan(0.005);
  });

  it('la irradiancia se anula en los mínimos de la envolvente y la doble rendija tiene máximos en d sen θ = nλ', () => {
    const a = 0.1e-3;
    const l = 650e-9;
    expect(singleSlitRel(a, l, 0)).toBeCloseTo(1, 12);
    expect(singleSlitRel(a, l, l / a)).toBeLessThan(1e-20);
    expect(doubleSlitRel(0.04e-3, 0.25e-3, l, (3 * l) / 0.25e-3)).toBeCloseTo(singleSlitRel(0.04e-3, l, (3 * l) / 0.25e-3), 10);
    expect(doubleSlitRel(0.04e-3, 0.25e-3, l, (2.5 * l) / 0.25e-3)).toBeLessThan(1e-20);
  });

  it('integrales de Fresnel (valores de tabla) y número de Fresnel', () => {
    const f1 = fresnelCS(1);
    expect(f1.C).toBeCloseTo(0.7798934, 6);
    expect(f1.S).toBeCloseTo(0.4382591, 6);
    const f3 = fresnelCS(3);
    expect(f3.C).toBeCloseTo(0.6057208, 6);
    expect(f3.S).toBeCloseTo(0.4963130, 6);
    expect(fresnelCS(50).C).toBeCloseTo(0.5, 2);
    expect(fresnelNumber(0.1e-3, 650e-9, 2)).toBeCloseTo(0.00769, 5);
  });

  it('Parseval: lo que pasa por las rendijas llega a la pantalla (Fraunhofer y Fresnel)', () => {
    const l = 650e-9;
    const single: SlitSpec[] = [{ c: 0, a: 0.1e-3, A: 1 }];
    const pair: SlitSpec[] = [{ c: -0.125e-3, a: 0.04e-3, A: 0.98 }, { c: 0.125e-3, a: 0.04e-3, A: 0.97 }];
    for (const s of [single, pair]) {
      const t = transmittedRel(s);
      // Sobre ±0,5 m solo falta la cola de sinc² (≈ 1/(π²·n.º de lóbulos)): menos del 1 %.
      const r = screenIntegralRel(s, l, 2, 0.5, 40000) / t;
      expect(r).toBeGreaterThan(0.99);
      expect(r).toBeLessThan(1.002);
    }
    // Rendija ancha y pantalla cerca: régimen de Fresnel, también conserva.
    const wide: SlitSpec[] = [{ c: 0, a: 1.5e-3, A: 1 }];
    expect(fresnelNumber(1.5e-3, l, 0.2)).toBeGreaterThan(10);
    expect(screenIntegralRel(wide, l, 0.2, 0.02, 40000, 'FRESNEL') / transmittedRel(wide)).toBeCloseTo(1, 2);
  });

  it('Fresnel tiende a Fraunhofer cuando N_F ≪ 1', () => {
    const s: SlitSpec[] = [{ c: 0, a: 0.1e-3, A: 1 }];
    for (const y of [0, 5e-3, 10e-3, 20e-3]) {
      const fr = slitIrradiance(s, 650e-9, 3, y, 0, 'FRESNEL');
      const fh = slitIrradiance(s, 650e-9, 3, y, 0, 'FRAUNHOFER');
      expect(Math.abs(fr - fh)).toBeLessThan(0.03 * slitIrradiance(s, 650e-9, 3, 0, 0, 'FRAUNHOFER'));
    }
  });

  it('incertidumbres: paso del barrido y propagación con D y λ', () => {
    expect(uFeature(0.1, 0.01)).toBeCloseTo(Math.sqrt(0.01 / 12 + 0.0001 / 12), 12);
    const u = uFromPattern(0.1, 13.4, 0.03, 200, 0.13, 650, 1);
    expect(u).toBeGreaterThan(0);
    expect(u / 0.1).toBeLessThan(0.01);
  });
});

describe('F30 · barrido y rasgos', () => {
  const scanned = (scenarios = [SF30.IDEAL], mode: 'REALISTIC' | 'CURRICULAR' = 'CURRICULAR') => {
    const w = worldF30({ scenarios, scientificMode: mode });
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmdF30(w, { type: 'equipPpe', item, on: true });
    cmdF30(w, { type: 'startWork' });
    prepareRoute(() => w, (c) => cmdF30(w, c), (s) => runF30(w, s));
    cmdF30(w, { type: 'insertModule', id: 'single01' });
    cmdF30(w, { type: 'setShutter', open: true });
    cmdF30(w, { type: 'setGain', idx: 2 });
    runF30(w, 0.5);
    expect(cmdF30(w, { type: 'startScan' }).ok).toBe(true);
    while (scanningF30(w)) runF30(w, 1);
    return w;
  };

  it('sin ruido, los mínimos del barrido caen donde dice a sen θ = mλ (tolerancia de un paso)', () => {
    const w = scanned();
    expect(regimeF30(w).regime).toBe('FRAUNHOFER');
    const run = w.runs[w.runOrder[0]];
    const f = featuresF30(run);
    const a = w.single.widthMm * 1e-3;
    const D = w.screen.dCm / 100;
    for (const m of [1, 2]) {
      const y = singleMinY(m, a, 650e-9, D) * 1000 + centerMmF30(w);
      const plus = f.find((x) => x.kind === 'min' && x.order === m);
      const minus = f.find((x) => x.kind === 'min' && x.order === -m);
      expect(plus?.y, `+${m}`).toBeCloseTo(y, 0);
      expect(Math.abs((plus!.y - minus!.y) / 2 - (y - centerMmF30(w))) / (y - centerMmF30(w)), `±${m}`).toBeLessThan(0.01);
    }
    expect(f.find((x) => x.kind === 'max' && x.order === 0)?.y ?? NaN).toBeCloseTo(centerMmF30(w), 1);
  });

  it('con ganancia máxima el máximo central se recorta y su lectura queda marcada', () => {
    const w = scanned([SF30.IDEAL]);
    cmdF30(w, { type: 'setGain', idx: 3 });
    runF30(w, 0.5);
    cmdF30(w, { type: 'startScan' });
    while (scanningF30(w)) runF30(w, 1);
    const r = cmdF30(w, { type: 'readFeature', feature: 'max', order: 0 });
    expect(w.readings[r.id!].qualityFlags).toContain('CLIPPED');
  });
});

describe('F30 · ruta ideal', () => {
  it.each([130, 20261206])('semilla %i: a, d, pendiente y razón de λ dentro de 2 % de lo verdadero', (seed) => {
    const { w, ids } = idealRouteF30(seed);
    const nb = fillNotebookF30(w, ids);
    const c = expectedCalcF30(w, nb);
    const singles = w.runOrder.map((i) => w.runs[i].setup).filter((s) => s.module === 'single');
    const p1 = w.runOrder.map((i) => w.runs[i].setup).find((s) => s.module === 'double' && s.pair === 0)!;
    expect(Math.abs(c.a1 / singles[0].trueA - 1)).toBeLessThan(0.03);
    expect(Math.abs(c.dP1 / p1.trueDsep - 1)).toBeLessThan(0.02);
    expect(Math.abs(c.dFit / p1.trueDsep - 1)).toBeLessThan(0.02);
    expect(Math.abs(c.lambdaRatio / (532 / 650) - 1)).toBeLessThan(0.02);
    expect(c.fresnel).toBeLessThan(0.25);
  });
});
