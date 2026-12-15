/**
 * F28 — física del modelo (§3 y §8, oráculos): red de difracción, líneas del Hg y del Sol, espectro sintético
 * etiquetado, cuerpo negro y eficacia luminosa, ley del inverso del cuadrado, disco lambertiano, sensor coseno, Malus
 * con polarizadores reales, filtros pesados con V(λ), irradiancia solar en el aula y balance óptico del riel.
 */
import { describe, expect, it } from 'vitest';
import {
  AU_M, cosineResponse, diskAxial, gratingAngle, gratingLambda, gratingPitch, gratingPitchTwoSides, inverseSquareRatio, logLogSlope, malus, pointIrradiance, radiantPowerFrom, solarShiftRatio,
} from '../../simulation/models/f28/equations';
import { FRAUNHOFER, HG_GREEN_NM, LINE_TABLE, SOLAR_MODEL, blackbodyEfficacy, filterVisualT, photopic, solarRelative } from '../../simulation/models/f28/spectra';
import {
  bulbRadiantF28, countsDisplayF28, encoderDisplayF28, lineAtF28, opticalBudgetF28, polarizerTransmissionF28, railLightF28, spectroSignalTrueF28, supplyPowerF28,
} from '../../simulation/f28-world/world';
import { budgetResidualF28 } from '../../simulation/f28-world/conservation';
import * as h from '../helpersF28';

const io = (w: ReturnType<typeof h.worldF28>) => ({ W: () => w, C: (c: Parameters<typeof h.cmdF28>[1]) => h.cmdF28(w, c), Rn: (s: number) => h.runF28(w, s) });

function ready(opts: Parameters<typeof h.worldF28>[0] = {}) {
  const w = h.worldF28(opts);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) h.cmdF28(w, { type: 'equipPpe', item, on: true });
  h.cmdF28(w, { type: 'startWork' });
  const { W, C, Rn } = io(w);
  h.prepareRoute(W, C, Rn);
  return w;
}

describe('F28 — red de difracción', () => {
  const d = 1e-3 / 600;
  it('oráculo: la verde del Hg (546,07 nm) sale a 19,13° en +1 con 600 líneas/mm', () => {
    expect(gratingAngle(HG_GREEN_NM * 1e-9, d, 1)).toBeCloseTo(19.126, 3);
    expect(gratingAngle(HG_GREEN_NM * 1e-9, d, -1)).toBeCloseTo(-19.126, 3);
    expect(gratingAngle(HG_GREEN_NM * 1e-9, d, 2)).toBeCloseTo(40.94, 1);
  });

  it('λ, d y θ son inversos entre sí; el orden que no existe da NaN', () => {
    const th = gratingAngle(656.28e-9, d, 1, 0.3);
    expect(gratingLambda(th, d, 1, 0.3) * 1e9).toBeCloseTo(656.28, 6);
    expect(gratingPitch(HG_GREEN_NM * 1e-9, gratingAngle(HG_GREEN_NM * 1e-9, d, 1), 1)).toBeCloseTo(d, 12);
    expect(gratingAngle(800e-9, d, 3)).toBeNaN();
    expect(gratingLambda(10, d, 0)).toBeNaN();
  });

  it('una red girada rompe la simetría ±1; la media de |θ| reduce el error de d frente a un solo lado', () => {
    const a = 4;
    const tp = gratingAngle(HG_GREEN_NM * 1e-9, d, 1, a);
    const tm = gratingAngle(HG_GREEN_NM * 1e-9, d, -1, a);
    expect(Math.abs(tp + tm)).toBeGreaterThan(0.4);
    const two = Math.abs(gratingPitchTwoSides(HG_GREEN_NM * 1e-9, tp, tm) / d - 1);
    const one = Math.abs(gratingPitch(HG_GREEN_NM * 1e-9, tp, 1) / d - 1);
    expect(two).toBeLessThan(0.003);
    expect(two).toBeLessThan(one);
    // Dentro de la tolerancia de la mesa (0,45°) el error de d por el giro es despreciable.
    const t2 = gratingAngle(HG_GREEN_NM * 1e-9, d, 1, 0.45);
    const m2 = gratingAngle(HG_GREEN_NM * 1e-9, d, -1, 0.45);
    expect(Math.abs(gratingPitchTwoSides(HG_GREEN_NM * 1e-9, t2, m2) / d - 1)).toBeLessThan(1e-4);
  });

  it('el detector ve la línea verde donde la predice la red y nada entre líneas', () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'placeSource', which: 'hg', on: true });
    C({ type: 'hgPower', on: true });
    Rn(40);
    const th = gratingAngle(HG_GREEN_NM * 1e-9, w.spectro.d, 1, w.spectro.tableDeg);
    expect(spectroSignalTrueF28(w, th)).toBeGreaterThan(500);
    expect(spectroSignalTrueF28(w, 10)).toBeLessThan(1);
    expect(lineAtF28(w, th)?.order).toBe(1);
    // El codificador muestra el ángulo corrido por su cero de fábrica hasta que se pone a cero en el orden 0.
    expect(encoderDisplayF28(w, th) - th).toBeCloseTo(w.spectro.encOffset, 2);
  });

  it('la ganancia 100 satura (4095) y la 1 no', () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'placeSource', which: 'hg', on: true });
    C({ type: 'hgPower', on: true });
    Rn(40);
    const th = gratingAngle(HG_GREEN_NM * 1e-9, w.spectro.d, 1, w.spectro.tableDeg);
    expect(countsDisplayF28(w, th)).toBeLessThan(4095);
    C({ type: 'setGain', gain: 100 });
    expect(countsDisplayF28(w, th)).toBe(4095);
  });
});

describe('F28 — espectro solar sintético', () => {
  it('declara su procedencia: modelo QL-SOL-SINT v1.0, hipotético, 5772 K', () => {
    expect(SOLAR_MODEL).toMatchObject({ id: 'QL-SOL-SINT', version: '1.0', status: 'hypothetical', teff: 5772 });
  });

  it('las líneas de Fraunhofer son mínimos locales del espectro y AM1.5 tiene menos azul que AM0', () => {
    for (const ln of ['Ha', 'Hb'] as const) {
      const l = LINE_TABLE[ln];
      const at = solarRelative(l, 'AM15', 0.3);
      expect(at, ln).toBeLessThan(solarRelative(l - 2, 'AM15', 0.3));
      expect(at, ln).toBeLessThan(solarRelative(l + 2, 'AM15', 0.3));
    }
    expect(FRAUNHOFER.length).toBeGreaterThanOrEqual(8);
    const blueRed = (p: 'AM0' | 'AM15') => solarRelative(420, p, 0.5) / solarRelative(700, p, 0.5);
    expect(blueRed('AM15')).toBeLessThan(blueRed('AM0'));
  });

  it('dentro del aula el Sol no sigue 1/r²: 1 m de diferencia cambia la irradiancia en menos de 10⁻¹⁰', () => {
    expect(Math.abs(solarShiftRatio(1) - 1)).toBeLessThan(1e-10);
    expect(AU_M).toBeCloseTo(1.496e11, -8);
    // La lámpara del riel sí: de 20 a 40 cm cae a la cuarta parte.
    expect(inverseSquareRatio(0.2, 0.4)).toBeCloseTo(0.25, 12);
  });
});

describe('F28 — fotometría y radiometría', () => {
  it('V(λ) tiene su máximo cerca de 555 nm y se anula fuera del visible', () => {
    expect(photopic(555)).toBeGreaterThan(0.99);
    expect(photopic(450)).toBeLessThan(0.1);
    expect(photopic(300)).toBe(0);
    expect(photopic(900)).toBe(0);
  });

  it('oráculo: un cuerpo negro de 2850 K tiene una eficacia de unos 16 lm/W y uno de 5772 K, de unos 90', () => {
    expect(blackbodyEfficacy(2850)).toBeGreaterThan(14);
    expect(blackbodyEfficacy(2850)).toBeLessThan(18);
    expect(blackbodyEfficacy(5772)).toBeGreaterThan(80);
    expect(blackbodyEfficacy(5772)).toBeLessThan(100);
  });

  it('fuente puntual: E = P/4πr² y P = 4πr²E son inversas; la pendiente log–log es −2', () => {
    expect(pointIrradiance(4, 0.4)).toBeCloseTo(4 / (4 * Math.PI * 0.16), 12);
    expect(radiantPowerFrom(pointIrradiance(4, 0.4), 0.4)).toBeCloseTo(4, 12);
    const rs = [0.2, 0.3, 0.4, 0.6, 0.8];
    expect(logLogSlope(rs, rs.map((r) => pointIrradiance(3, r)))!.b).toBeCloseTo(-2, 10);
    expect(logLogSlope([0.2], [1])).toBeNull();
  });

  it('el disco lambertiano solo es puntual lejos: a r = a cae a la mitad de lo que predice 1/r²', () => {
    const a = 0.075;
    expect(diskAxial(6, a, a) / (6 / (a * a))).toBeCloseTo(0.5, 12);
    expect(diskAxial(6, a, 10 * a) / (6 / (100 * a * a))).toBeGreaterThan(0.99);
  });

  it('el sensor coseno mide E·cos α y nada si mira al revés', () => {
    expect(cosineResponse(60)).toBeCloseTo(0.5, 12);
    expect(cosineResponse(180)).toBe(0);
  });

  it('Malus con polarizadores reales: k₁²/2 en paralelo, k₁k₂ cruzados; ideal = cos²θ/2', () => {
    expect(malus(0, 0.8, 0.003)).toBeCloseTo(0.5 * (0.64 + 0.003 ** 2), 12);
    expect(malus(90, 0.8, 0.003)).toBeCloseTo(0.8 * 0.003, 12);
    expect(malus(60)).toBeCloseTo(0.125, 12);
  });

  it('los filtros pesados con V(λ): el verde deja pasar más luz visible que el azul', () => {
    expect(filterVisualT('green', 2850)).toBeGreaterThan(filterVisualT('blue', 2850));
    expect(filterVisualT('red', 2850)).toBeGreaterThan(filterVisualT('blue', 2850));
    expect(filterVisualT('green', 2850, 0.85)).toBeCloseTo(0.85 * filterVisualT('green', 2850), 6);
  });
});

describe('F28 — riel fotométrico (mundo)', () => {
  it('la lámpara a 6 V entrega unos 5 W y radia unos 4 W; apagada, nada', () => {
    const w = ready();
    expect(bulbRadiantF28(w)).toBe(0);
    const { C, Rn } = io(w);
    C({ type: 'setVolts', v: 6 });
    C({ type: 'supplyPower', on: true });
    Rn(3);
    expect(supplyPowerF28(w)).toBeCloseTo(6 * 0.833, 2);
    expect(bulbRadiantF28(w)).toBeGreaterThan(3.5);
    expect(bulbRadiantF28(w)).toBeLessThan(supplyPowerF28(w));
  });

  it('la iluminancia directa sigue 1/r² y la tapa deja el cabezal a oscuras', () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'setVolts', v: 6 });
    C({ type: 'supplyPower', on: true });
    Rn(3);
    C({ type: 'moveSensor', cm: 20 });
    const a = railLightF28(w).direct;
    C({ type: 'moveSensor', cm: 40 });
    const b = railLightF28(w).direct;
    expect(b / a).toBeCloseTo(0.25, 6);
    C({ type: 'placeCap', on: true });
    expect(railLightF28(w).lux).toBe(0);
  });

  it('dos polarizadores siguen Malus y el balance óptico cierra (incidente = transmitida + perdida)', () => {
    const w = ready();
    const { C, Rn } = io(w);
    C({ type: 'setVolts', v: 6 });
    C({ type: 'supplyPower', on: true });
    Rn(3);
    C({ type: 'moveSensor', cm: 40 });
    C({ type: 'placeOptic', id: 'pol1', seat: 'p1' });
    C({ type: 'placeOptic', id: 'pol2', seat: 'p2' });
    for (const deg of [0, 30, 60, 90]) {
      C({ type: 'rotatePolarizer', id: 'pol2', deg });
      expect(polarizerTransmissionF28(w)).toBeCloseTo(malus(deg, w.params.pol.k1, w.params.pol.k2), 12);
      const b = opticalBudgetF28(w);
      expect(Math.abs(budgetResidualF28(b))).toBeLessThan(1e-15);
      expect(b.transmitted).toBeLessThanOrEqual(b.incident);
    }
  });
});
