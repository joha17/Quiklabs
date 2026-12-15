/**
 * F20 — ciencia (§17, matriz «Unitarias»): oráculos de la especificación (serie 300 Ω y 16,667 mA; paralelo 66,667 Ω
 * con 75/50/25 mA; red mixta 1042,7518 Ω y 9,59001 mA a 10 V), el solucionador nodal contra ellos (KCL, KVL, R_eq,
 * nodos flotantes) y el motor de la protoboard: lo que mide el multímetro y los sensores sobre la placa.
 */
import { describe, expect, it } from 'vitest';
import { currentDivider, mixedNetworkReq, mixedNetworkSolution, ohmCurrent, parallel, powerIR, powerVI, relDiff, series, voltageDivider } from '../../simulation/models/f20/equations';
import { elementPower, equivalentResistance, kclResiduals, solveCircuit, type CircuitElement } from '../../simulation/models/f20/circuit';
import { uDigital, uParallel2, uRel, uSum } from '../../simulation/models/f20/uncertainty';
import { F20_REFERENCE as REF } from '../../simulation/models/f20/reference';
import { holeNode, parseHole } from '../../simulation/f20-world/geometry';
import type { F20Command } from '../../simulation/f20-world/commands';
import * as h from '../helpersF20';

const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);

describe('F20 — oráculos de la especificación', () => {
  it('serie: R_eq, I y divisor de tensión', () => {
    const S = REF.series;
    expect(series(S.r1, S.r2)).toBe(S.req);
    expect(rel(ohmCurrent(S.v, S.req), S.i)).toBeLessThan(1e-4);
    expect(Math.abs(voltageDivider(S.v, S.r1, S.req) - S.v1)).toBeLessThan(S.tolV);
    expect(Math.abs(voltageDivider(S.v, S.r2, S.req) - S.v2)).toBeLessThan(S.tolV);
  });

  it('paralelo: R_eq y divisor de corriente', () => {
    const P = REF.parallel;
    const req = parallel(P.r1, P.r2);
    expect(rel(req, P.req)).toBeLessThan(1e-4);
    expect(rel(P.v / req, P.i)).toBeLessThan(P.tolRel);
    expect(rel(currentDivider(P.i, P.r1, req), P.i1)).toBeLessThan(P.tolRel);
    expect(rel(currentDivider(P.i, P.r2, req), P.i2)).toBeLessThan(P.tolRel);
  });

  it('red mixta: R234, R78, R678, R_eq e I a 10 V; las caídas suman la fuente', () => {
    const M = REF.mixed;
    const s = mixedNetworkSolution(M.r, M.v);
    expect(rel(s.r234, M.r234)).toBeLessThan(1e-6);
    expect(s.r78).toBe(M.r78);
    expect(rel(s.r678, M.r678)).toBeLessThan(1e-6);
    expect(rel(mixedNetworkReq(M.r), M.req)).toBeLessThan(1e-6);
    expect(rel(s.i, M.i)).toBeLessThan(1e-5);
    expect(s.v1 + s.v234 + s.v5 + s.v678).toBeCloseTo(M.v, 12);
    expect(s.i2 + s.i3 + s.i4).toBeCloseTo(s.i, 12);
    expect(s.i6 + s.i78).toBeCloseTo(s.i, 12);
  });

  it('potencia y diferencia relativa', () => {
    expect(powerIR(0.1, 100)).toBeCloseTo(1, 12);
    expect(powerVI(5, 0.02)).toBeCloseTo(0.1, 12);
    expect(relDiff(101, 100)).toBeCloseTo(1, 12);
  });

  it('entradas inválidas dan NaN, nunca un número', () => {
    for (const v of [series(), parallel(100, 0), ohmCurrent(5, 0), voltageDivider(5, 1, 0), currentDivider(1, 0, 1), relDiff(1, 0)]) expect(v).toBeNaN();
  });

  it('incertidumbre: tipo B digital, suma, cociente y paralelo', () => {
    expect(uDigital(100, 1, 2, 0.1)).toBeCloseTo((1 + 0.2) / Math.sqrt(3), 12);
    expect(uSum(3, 4)).toBeCloseTo(5, 12);
    expect(uRel(10, [5, 0.05], [0.5, 0.005])).toBeCloseTo(10 * Math.hypot(0.01, 0.01), 12);
    const u = uParallel2(100, 1, 200, 2);
    expect(u).toBeGreaterThan(0);
    expect(uParallel2(100, 2, 200, 2)).toBeGreaterThan(u);
  });
});

describe('F20 — solucionador nodal', () => {
  const net = (v: number): CircuitElement[] => [
    { id: 'V', kind: 'V', a: 'p', b: '0', v },
    { id: 'r1', kind: 'R', a: 'p', b: 'n1', r: 100 },
    { id: 'r2', kind: 'R', a: 'n1', b: 'n2', r: 1000 },
    { id: 'r3', kind: 'R', a: 'n1', b: 'n2', r: 2000 },
    { id: 'r4', kind: 'R', a: 'n1', b: 'n2', r: 3000 },
    { id: 'r5', kind: 'R', a: 'n2', b: 'n3', r: 100 },
    { id: 'r6', kind: 'R', a: 'n3', b: '0', r: 330 },
    { id: 'r7', kind: 'R', a: 'n3', b: 'n4', r: 2000 },
    { id: 'r8', kind: 'R', a: 'n4', b: '0', r: 1000 },
  ];

  it('la red mixta da la corriente del oráculo, KCL en cada nodo y potencia balanceada', () => {
    const els = net(10);
    const sol = solveCircuit(els, '0');
    expect(sol.singular).toBe(false);
    expect(rel(-sol.i.V, REF.mixed.i)).toBeLessThan(1e-6);
    for (const [n, r] of Object.entries(kclResiduals(els, sol))) expect(Math.abs(r), n).toBeLessThan(1e-9);
    const P = elementPower(els, sol);
    expect(Math.abs(Object.values(P).reduce((s, x) => s + x, 0))).toBeLessThan(1e-8);
    expect(rel(equivalentResistance(els, 'p', '0'), REF.mixed.req)).toBeLessThan(1e-6);
  });

  it('un nodo sin camino queda flotante y una rama abierta no lleva corriente', () => {
    const els = net(10).filter((e) => e.id !== 'r8');
    const sol = solveCircuit(els, '0');
    expect(Math.abs(sol.i.r7)).toBeLessThan(1e-9);
    expect(equivalentResistance([{ id: 'r', kind: 'R', a: 'a', b: 'b', r: 10 }, { id: 'x', kind: 'R', a: 'c', b: 'd', r: 1 }], 'a', 'c')).toBe(Infinity);
  });
});

describe('F20 — la protoboard', () => {
  it('franjas de cinco agujeros, canal central y buses (enteros o partidos)', () => {
    expect(holeNode('a12', false)).toBe(holeNode('e12', false));
    expect(holeNode('e12', false)).not.toBe(holeNode('f12', false));
    expect(holeNode('a12', false)).not.toBe(holeNode('a13', false));
    expect(holeNode('P1', false)).toBe(holeNode('P60', false));
    expect(holeNode('P1', true)).not.toBe(holeNode('P60', true));
    expect(holeNode('P1', false)).not.toBe(holeNode('p1', false));
    expect(parseHole('z1')).toBeNull();
    expect(parseHole('a61')).toBeNull();
  });
});

describe('F20 — el motor frente al modelo', () => {
  /** Puesto preparado como la ruta, en modo curricular (resistores nominales, instrumentos ideales). */
  function bench(mode: 'CURRICULAR' | 'REALISTIC' = 'CURRICULAR', scenarios: string[] = []) {
    const w = h.worldF20({ scientificMode: mode, scenarios: scenarios as never });
    const C = (c: F20Command) => h.cmdF20(w, c);
    const run = (s: number) => h.runF20(w, s);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    h.prepareRouteF20(() => w, C, run);
    return { w, C, run };
  }

  it('serie a 5 V: los dos sensores miden 16,67 mA y las caídas el divisor de tensión', () => {
    const { w, C, run } = bench();
    const ids = h.emptyRouteIdsF20();
    h.seriesRouteF20(() => w, C, run, ids);
    for (const id of [ids.sI1, ids.sI2]) expect(rel(w.readings[id].value, REF.series.i * 1000)).toBeLessThan(0.01);
    expect(Math.abs(w.readings[ids.sV1].value - REF.series.v1)).toBeLessThan(0.02);
    expect(Math.abs(w.readings[ids.sV2].value - REF.series.v2)).toBeLessThan(0.02);
    expect(rel(w.readings[ids.ra].value, 100)).toBeLessThan(0.005);
  });

  it('paralelo a 5 V: 75 mA en total, 50 y 25 mA por rama', () => {
    const { w, C, run } = bench();
    const ids = h.emptyRouteIdsF20();
    h.seriesRouteF20(() => w, C, run, ids);
    h.parallelRouteF20(() => w, C, run, ids);
    expect(rel(w.readings[ids.pIt].value, 75)).toBeLessThan(0.01);
    expect(rel(w.readings[ids.pI1].value, 50)).toBeLessThan(0.01);
    expect(rel(w.readings[ids.pI2].value, 25)).toBeLessThan(0.01);
  });

  it('red mixta a 10 V: I del oráculo, R_eq de los bornes y R3 en el circuito menor que aislada', () => {
    const { w, C, run } = bench();
    const ids = h.emptyRouteIdsF20();
    h.mixedRouteF20(() => w, C, run, ids);
    expect(rel(w.readings[ids.mIt].value / 1000, REF.mixed.i)).toBeLessThan(0.01);
    expect(rel(w.readings[ids.mReq].value, REF.mixed.req)).toBeLessThan(0.01);
    expect(w.readings[ids.mR3In].value).toBeLessThan(w.readings[ids.r.r3].value * 0.8);
    const s = mixedNetworkSolution(REF.mixed.r, 10);
    expect(rel(w.readings[ids.mI78].value / 1000, s.i78)).toBeLessThan(0.02);
  });

  it('un resistor sobrecargado se calienta y se quema; dentro de su potencia no', () => {
    // Escenario S10: Ra de 1/8 W.
    const { w, C, run } = bench('REALISTIC', [h.SF20.HOT_RESISTOR]);
    C({ type: 'place', id: 'j1', a: 'P5', b: 'a5' });
    C({ type: 'place', id: 'ra', a: 'b5', b: 'b9' });
    C({ type: 'place', id: 'j2', a: 'a9', b: 'N9' });
    C({ type: 'setVoltage', v: 4 });
    C({ type: 'supplyOutput', on: true });
    run(30);
    expect(w.parts.ra.burnt).toBe(false);
    expect(w.parts.ra.tempC).toBeGreaterThan(w.params.ambientC + 5);
    C({ type: 'setVoltage', v: 10 });
    run(120);
    expect(w.parts.ra.burnt).toBe(true);
  });
});
