/**
 * F29 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal;
 * - en los extremos de cada movimiento (disco girado, fotómetro en todo el círculo, carros en los topes del riel).
 */
import { describe, expect, it } from 'vitest';
import type { F29Command } from '../../simulation/f29-world/commands';
import { stepF29World } from '../../simulation/f29-world/world';
import { overlapsF29, solidsF29 } from '../../simulation/f29-world/geometry';
import { F29_SCENARIOS } from '../../practices/practice-f29/error-scenarios';
import { BENCH_F29 } from '../../practices/practice-f29/definition';
import * as h from '../helpersF29';

const SEEDS = [129, 20261205, 7];

describe('F29 — contactos y AABB', () => {
  it.each([undefined, ...F29_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF29({ seed, scenarios: s ? [s as never] : [], scientificMode: mode });
        expect(overlapsF29(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF29(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F29.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F29.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F29_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF29({ scenarios: s ? [s as never] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF29(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F29Command) => {
      const r = h.cmdF29(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF29World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF29(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: disco en todo el giro con cada elemento, fotómetro alrededor y carros en los topes', () => {
    const w = h.worldF29();
    const C = (c: F29Command) => h.cmdF29(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    for (const item of ['mirror', 'block'] as const) {
      expect(C({ type: 'placeElement', item, on: true }).ok, item).toBe(true);
      for (const deg of [0, 45, 90, 135, 180, 270, 359]) {
        C({ type: 'lockPlatform', on: false });
        C({ type: 'rotatePlatform', deg });
        for (const det of [0, 60, 120, 180, 240, 300]) {
          C({ type: 'moveDetector', deg: det });
          expect(overlapsF29(w), `${item} φ${deg} ψ${det}`).toEqual([]);
        }
      }
      C({ type: 'placeElement', item, on: false });
    }
    C({ type: 'mountMirror', which: 'concave' });
    for (const [o, s] of [[200, 6], [40, 20], [10, 5], [200, 190]]) {
      C({ type: 'moveCarriage', id: 'object', cm: o });
      C({ type: 'moveCarriage', id: 'screen', cm: s });
      expect(overlapsF29(w), `objeto ${o} pantalla ${s}`).toEqual([]);
    }
  });
});
