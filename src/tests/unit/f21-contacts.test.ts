/**
 * F21 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (mapa, superposición, bobina);
 * - en los extremos de cada movimiento (carro en las cuatro esquinas, sonda 2 en sus topes, funda puesta, brújula e imán
 *   en las esquinas de la cuadrícula, imán girado, acero en los extremos, bobina llena).
 */
import { describe, expect, it } from 'vitest';
import type { F21Command } from '../../simulation/f21-world/commands';
import { stepF21World } from '../../simulation/f21-world/world';
import { GEOF21, overlapsF21, solidsF21 } from '../../simulation/f21-world/geometry';
import { F21_SCENARIOS } from '../../practices/practice-f21/error-scenarios';
import { BENCH_F21 } from '../../practices/practice-f21/definition';
import * as h from '../helpersF21';

const SEEDS = [121, 20261127, 7];
const G = GEOF21;

describe('F21 — contactos y AABB', () => {
  it.each([undefined, ...F21_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF21({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF21(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF21(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F21.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F21.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F21_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF21({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF21(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F21Command) => {
      const r = h.cmdF21(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF21World(w);
        if (i % 10 === 0) check('step');
      }
    };
    h.idealRouteCommandsF21(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: carro en las esquinas, sonda 2 en sus topes, funda, brújula e imán en las esquinas, acero y bobina llena', () => {
    const w = h.worldF21();
    const C = (c: F21Command) => h.cmdF21(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    const L = G.grid.lim;
    for (const sleeve of [false, true]) {
      C({ type: 'sleeveProbe', id: 'p1', on: sleeve });
      C({ type: 'sleeveProbe', id: 'p2', on: sleeve });
      for (const [x, y] of [[-L, -L], [L, -L], [-L, L], [L, L], [0, 0]]) {
        C({ type: 'moveCarriage', gx: x, gy: y });
        expect(overlapsF21(w), `carro ${x} ${y} funda ${sleeve}`).toEqual([]);
      }
      for (const s of [G.probe2.sMin, 0, G.probe2.sMax]) {
        C({ type: 'moveProbe2', s });
        expect(overlapsF21(w), `sonda 2 en ${s} funda ${sleeve}`).toEqual([]);
      }
    }
    C({ type: 'sleeveProbe', id: 'p1', on: false });
    C({ type: 'moveCarriage', gx: -L, gy: -L });
    for (const [x, y] of [[L, L], [L, -L], [-L, L], [10, 0]]) {
      expect(C({ type: 'placeCompass', onGrid: true, gx: x, gy: y }).ok, `brújula ${x} ${y}`).toBe(true);
      expect(overlapsF21(w), `brújula ${x} ${y}`).toEqual([]);
    }
    C({ type: 'placeCompass', onGrid: false });
    for (const deg of [0, 45, 90, 135, 270]) {
      for (const [x, y] of [[0, 0], [L - 3, L - 3], [-(L - 3), 5]]) {
        C({ type: 'placeMagnet', onGrid: true, gx: x, gy: y, deg });
        expect(overlapsF21(w), `imán ${x} ${y} ${deg}`).toEqual([]);
      }
    }
    C({ type: 'placeMagnet', onGrid: false });
    for (const [x, y] of [[6, 4], [554, 60], [G.grid.cx - G.grid.half - G.iron.len / 2 - 1, G.grid.cy + 14]]) {
      C({ type: 'moveIron', x, y });
      expect(overlapsF21(w), `acero ${x} ${y}`).toEqual([]);
    }
    for (let k = 0; k < w.params.coil.maxSides + 2; k++) C({ type: 'windSide', dir: 1 });
    expect(w.coil.sides).toBe(w.params.coil.maxSides);
    C({ type: 'connectLead', end: 'a', on: true });
    C({ type: 'connectLead', end: 'b', on: true });
    expect(overlapsF21(w), 'bobina llena y conectada').toEqual([]);
  });
});
