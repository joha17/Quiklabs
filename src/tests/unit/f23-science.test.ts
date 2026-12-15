/**
 * F23 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (N = 100, A = 0,010 m², ΔB = 0,20 T en
 * 0,50 s ⇒ ε = −0,400 V; en 0,25 s ⇒ −0,800 V; sin cambio ⇒ 0), el flujo de la cadena de dipolos contra la forma
 * cerrada y la integración numérica con refinamiento, y el motor contra la ley de Faraday (área del lóbulo = Λ máx,
 * pico ∝ v, signo con la polaridad, área ∝ N) y la de Lenz (frenado y balance de energía).
 */
import { describe, expect, it } from 'vitest';
import { electricEnergy, emfFromMotion, faradayUniform, kineticLoss, peakPerSpeed, tauRL } from '../../simulation/models/f23/equations';
import { dipoleDiskFluxNumeric, dipoleLoopFlux, linkage, type FluxGeometry } from '../../simulation/models/f23/flux';
import { uQuotient } from '../../simulation/models/f23/uncertainty';
import { F23_REFERENCE as R } from '../../simulation/models/f23/reference';
import { cartMassF23, energyResidualF23, fluxGeometry, linkageF23 } from '../../simulation/f23-world/world';
import type { F23Command } from '../../simulation/f23-world/commands';
import type { F23Params } from '../../simulation/f23-world/types';
import * as h from '../helpersF23';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const MU0 = 4e-7 * Math.PI;

/** Mundo con la bobina A orientada, el circuito listo y el registrador en cero. */
function bench(mode: F23Params['scientificMode'] = 'CURRICULAR', scenarios: string[] = []) {
  const w = h.worldF23({ scientificMode: mode, scenarios: scenarios as never });
  const C = (c: F23Command) => h.cmdF23(w, c);
  const run = (s: number) => h.runF23(w, s);
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
  C({ type: 'startWork' });
  h.orientRoute(() => w, C, run);
  const ids = h.emptyRouteIdsF23();
  h.circuitRoute(() => w, C, run, ids);
  return { w, C, run, ids, get: () => w };
}
const val = (w: ReturnType<typeof bench>['w'], id: string) => w.readings[id].value;

describe('F23 — oráculos de la especificación', () => {
  it('ley de Faraday con B uniforme: −0,400 V, −0,800 V al doble de rapidez y 0 sin cambio', () => {
    expect(faradayUniform(R.uniform.N, R.uniform.A, R.uniform.dB, R.uniform.dt)).toBeCloseTo(R.uniform.emf, 10);
    expect(faradayUniform(R.doubleRate.N, R.doubleRate.A, R.doubleRate.dB, R.doubleRate.dt)).toBeCloseTo(R.doubleRate.emf, 10);
    expect(Math.abs(faradayUniform(R.static.N, R.static.A, R.static.dB, R.static.dt))).toBe(0);
    expect(Number.isNaN(faradayUniform(100, 0.01, 0.2, 0))).toBe(true);
  });

  it('fem del movimiento, constante RL, energía eléctrica y cinética', () => {
    expect(emfFromMotion(1.4, 0.5)).toBeCloseTo(-0.7, 12);
    expect(tauRL(11.3e-3, 0.99)).toBeCloseTo(0.011414, 5);
    // ∫V² dt en bornes de R_L ⇒ E = (R_L + R_c)/R_L² · ∫V².
    expect(electricEnergy(0.02, 1, 1)).toBeCloseTo(0.04, 12);
    expect(kineticLoss(0.5, 1, 0.5)).toBeCloseTo(0.1875, 12);
    expect(peakPerSpeed(-0.55, 0.5)).toBeCloseTo(1.1, 12);
    expect(uQuotient(1.1, 0.55, 0.0055, 0.5, 0)).toBeCloseTo(0.011, 9);
  });
});

describe('F23 — flujo de la cadena de dipolos', () => {
  it('la integral numérica sobre el disco converge a la forma cerrada al refinar la malla', () => {
    const exact = dipoleLoopFlux(MU0, 24, 0.05, 0.03);
    const errs = [10, 40, 160, 640].map((n) => rel(dipoleDiskFluxNumeric(MU0, 24, 0.05, 0.03, n), exact));
    for (let i = 1; i < errs.length; i++) expect(errs[i]).toBeLessThan(errs[i - 1]);
    expect(errs[errs.length - 1]).toBeLessThan(1e-4);
  });

  it('una espira delgada con un solo dipolo reproduce la forma cerrada; dΛ/ds coincide con la diferencia finita', () => {
    const g: FluxGeometry = { m: 24, magnetLen: 1e-6, dipoles: 1, N: 1, r1: 0.04, r2: 0.04, len: 1e-6, radialNodes: 1, mu0: MU0 };
    for (const s of [0, 0.02, 0.05, -0.08]) expect(rel(linkage(g, s).lambda, dipoleLoopFlux(MU0, 24, 0.04, s))).toBeLessThan(1e-4);
    const G2: FluxGeometry = { m: 24.4, magnetLen: 0.05, dipoles: 16, N: 400, r1: 0.038, r2: 0.058, len: 0.06, radialNodes: 5, mu0: MU0 };
    for (const s of [-0.1, -0.04, 0.01, 0.07]) {
      const d = 1e-6;
      const fd = (linkage(G2, s + d).lambda - linkage(G2, s - d).lambda) / (2 * d);
      expect(rel(linkage(G2, s).dlds, fd)).toBeLessThan(1e-5);
    }
    // Simetría: Λ par y dΛ/ds impar respecto del centro; Λ es máximo con el imán centrado.
    expect(rel(linkage(G2, 0.03).lambda, linkage(G2, -0.03).lambda)).toBeLessThan(1e-12);
    expect(linkage(G2, 0.03).dlds).toBeCloseTo(-linkage(G2, -0.03).dlds, 12);
    expect(linkage(G2, 0).lambda).toBeGreaterThan(linkage(G2, 0.01).lambda);
  });

  it('refinar la cadena de dipolos y los nodos radiales cambia Λ máx menos de 0,5 %', () => {
    const w = h.worldF23();
    const g = fluxGeometry(w, 'coilB');
    const fine = linkage({ ...g, dipoles: 128, radialNodes: 6 }, 0).lambda;
    expect(rel(linkage(g, 0).lambda, fine)).toBeLessThan(5e-3);
  });

  it('Λ es proporcional a N (A: 200 vueltas, B: 400 de la misma geometría)', () => {
    const w = h.worldF23();
    expect(rel(linkage(fluxGeometry(w, 'coilB'), 0).lambda / linkage(fluxGeometry(w, 'coilA'), 0).lambda, 2)).toBeLessThan(1e-9);
  });
});

describe('F23 — el motor contra Faraday y Lenz', () => {
  it('área del primer lóbulo = −Λ máx; el pico crece con la rapidez y el área no; el imán invertido cambia el signo', () => {
    const b = bench();
    const lam = linkageF23(b.w, 'coilA', 190).lambda;
    const nom = h.passRoute(b.get, b.C, b.run, h.ROUTE_F23.stepNominal);
    expect(rel(-val(b.w, nom.area), lam)).toBeLessThan(0.02);
    expect(val(b.w, nom.max)).toBeGreaterThan(0);
    const fast = h.passRoute(b.get, b.C, b.run, h.ROUTE_F23.stepDouble);
    expect(rel(val(b.w, fast.area), val(b.w, nom.area))).toBeLessThan(0.03);
    const kN = Math.abs(val(b.w, nom.min)) / val(b.w, nom.speed);
    const kF = Math.abs(val(b.w, fast.min)) / val(b.w, fast.speed);
    expect(rel(kF, kN)).toBeLessThan(0.05);
    expect(val(b.w, fast.speed) / val(b.w, nom.speed)).toBeGreaterThan(1.6);
    h.setMagnet(b.get, b.C, b.run, true);
    const flip = h.passRoute(b.get, b.C, b.run, h.ROUTE_F23.stepNominal);
    expect(rel(val(b.w, flip.area), -val(b.w, nom.area))).toBeLessThan(0.02);
  });

  it('la bobina de 400 vueltas da el doble de área', () => {
    const b = bench();
    const a = h.passRoute(b.get, b.C, b.run, h.ROUTE_F23.stepNominal);
    h.swapCoil(b.get, b.C, b.run, 'coilB');
    const bb = h.passRoute(b.get, b.C, b.run, h.ROUTE_F23.stepNominal);
    expect(rel(val(b.w, bb.area) / val(b.w, a.area), 2)).toBeLessThan(0.02);
  });

  it('con el imán quieto en la bobina no hay fem (el pico es ruido y queda marcado)', () => {
    const b = bench('REALISTIC');
    h.dragTo(b.get, b.C, b.run, 190);
    b.run(0.5);
    b.C({ type: 'startRecording' });
    b.run(0.5);
    b.C({ type: 'stopRecording' });
    const r = b.C({ type: 'readPeak', sign: 1 });
    expect(Math.abs(r.value ?? 0)).toBeLessThan(0.01);
    expect(b.w.readings[r.id!].qualityFlags).toContain('NO_MOTION');
  });

  it('Lenz: con 1 Ω el carro frena; la energía eléctrica (∫V²) cuadra con el trabajo magnético y el libro de energía cierra', () => {
    for (const mode of ['CURRICULAR', 'REALISTIC'] as const) {
      const b = bench(mode);
      h.swapCoil(b.get, b.C, b.run, 'coilB');
      b.C({ type: 'setLoad', setting: 'open' });
      const open = h.coastRoute(b.get, b.C, b.run);
      expect(Math.abs(energyResidualF23(b.w))).toBeLessThan(1e-3);
      h.stopCart(b.get, b.C, b.run);
      b.C({ type: 'connectLoad', coil: 'coilB' });
      b.C({ type: 'setLoad', setting: 1 });
      const load = h.coastRoute(b.get, b.C, b.run);
      const e = b.C({ type: 'readEnergy' });
      expect(Math.abs(energyResidualF23(b.w))).toBeLessThan(2e-3);
      const m = cartMassF23(b.w);
      const dOpen = kineticLoss(m, val(b.w, open.in), val(b.w, open.out));
      const dLoad = kineticLoss(m, val(b.w, load.in), val(b.w, load.out));
      expect(val(b.w, load.out)).toBeLessThan(val(b.w, open.out) * 0.8);
      const W = dLoad - dOpen;
      const Rc = b.w.params.coils.coilB.R * b.w.rTrue.coilB;
      const E = electricEnergy(e.value!, 1, Rc);
      expect(rel(E, W), mode).toBeLessThan(0.06);
    }
  });

  it('el mismo comando con la misma semilla da las mismas lecturas (determinismo)', () => {
    const a = h.idealRouteF23(123);
    const b = h.idealRouteF23(123);
    expect(a.w.readingOrder.map((id) => a.w.readings[id].value)).toEqual(b.w.readingOrder.map((id) => b.w.readings[id].value));
    const c = h.idealRouteF23(124);
    expect(c.w.readingOrder.map((id) => c.w.readings[id].value)).not.toEqual(a.w.readingOrder.map((id) => a.w.readings[id].value));
  });
});
