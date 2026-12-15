/**
 * F28 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (lámpara de Hg y fibra, brazo, carro, panel, ópticas);
 * - en los extremos de cada movimiento (brazo en los topes, carro en los topes del riel, cada óptica en cada asiento,
 *   cabezal girado, tapa puesta, panel montado).
 */
import { describe, expect, it } from 'vitest';
import type { F28Command } from '../../simulation/f28-world/commands';
import { stepF28World } from '../../simulation/f28-world/world';
import { overlapsF28, sensorLimits, solidsF28 } from '../../simulation/f28-world/geometry';
import { F28_SCENARIOS } from '../../practices/practice-f28/error-scenarios';
import { BENCH_F28 } from '../../practices/practice-f28/definition';
import * as h from '../helpersF28';

const SEEDS = [128, 20261204, 7];

describe('F28 — contactos y AABB', () => {
  it.each([undefined, ...F28_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF28({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF28(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF28(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F28.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F28.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F28_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF28({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF28(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F28Command) => {
      const r = h.cmdF28(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF28World(w);
        if (i % 10 === 0) check('step');
      }
    };
    h.idealRouteCommandsF28(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: brazo en los topes, carro en los topes, cada óptica en cada asiento, cabezal girado, tapa y panel', () => {
    const w = h.worldF28();
    const C = (c: F28Command) => h.cmdF28(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    for (const deg of [-60, -30, 0, 30, 60]) {
      C({ type: 'rotateArm', deg });
      expect(overlapsF28(w), `brazo ${deg}`).toEqual([]);
    }
    C({ type: 'lockTable', on: false });
    for (const deg of [-15, 15, 0]) {
      C({ type: 'rotateTable', deg });
      expect(overlapsF28(w), `mesa ${deg}`).toEqual([]);
    }
    for (const which of ['hg', 'fiber'] as const) {
      C({ type: 'placeSource', which, on: true });
      expect(overlapsF28(w), `fuente ${which}`).toEqual([]);
      C({ type: 'placeSource', which, on: false });
    }
    for (const src of ['bulb', 'panel'] as const) {
      if (w.rail.source !== src) C({ type: 'swapRailSource' });
      const lim = sensorLimits(w);
      for (const cm of [lim.min, 40, lim.max]) {
        C({ type: 'moveSensor', cm });
        for (const deg of [0, 45, -45, 180]) {
          C({ type: 'rotateHead', deg });
          for (const cap of [false, true]) {
            C({ type: 'placeCap', on: cap });
            expect(overlapsF28(w), `${src} carro ${cm} cabezal ${deg} tapa ${cap}`).toEqual([]);
          }
        }
      }
    }
    C({ type: 'rotateHead', deg: 0 });
    C({ type: 'placeCap', on: false });
    C({ type: 'moveSensor', cm: 80 });
    for (const [a, b, c] of [['pol1', 'pol2', 'filter01'], ['filter01', 'pol1', 'pol2'], ['pol2', 'filter01', 'pol1']] as const) {
      C({ type: 'placeOptic', id: a, seat: 'p1' });
      C({ type: 'placeOptic', id: b, seat: 'p2' });
      C({ type: 'placeOptic', id: c, seat: 'f' });
      expect(overlapsF28(w), `${a} ${b} ${c}`).toEqual([]);
      const lim = sensorLimits(w);
      C({ type: 'moveSensor', cm: lim.min });
      expect(overlapsF28(w), `carro contra ${lim.blocker}`).toEqual([]);
      C({ type: 'moveSensor', cm: 80 });
      for (const id of [a, b, c]) C({ type: 'placeOptic', id, seat: null });
    }
    expect(overlapsF28(w), 'todo en la bandeja').toEqual([]);
  });
});
