/**
 * F17 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (carro en cada separación, pesa colgada, fuentes y sonda
 *   en el tablero, punta apoyada en cada punto del mapa);
 * - en los extremos de cada movimiento (carro en los topes del riel, pantalla puesta, fuentes, sonda y lápiz en las
 *   esquinas del tablero, electrodos y punta en los bordes del papel).
 */
import { describe, expect, it } from 'vitest';
import type { F17Command } from '../../simulation/f17-world/commands';
import { stepF17World } from '../../simulation/f17-world/world';
import { overlapsF17, solidsF17 } from '../../simulation/f17-world/geometry';
import { F17_SCENARIOS } from '../../practices/practice-f17/error-scenarios';
import { BENCH_F17 } from '../../practices/practice-f17/definition';
import * as h from '../helpersF17';

const SEEDS = [117, 20261123, 7];

describe('F17 — contactos y AABB', () => {
  it.each([undefined, ...F17_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF17({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF17(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF17(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F17.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F17.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F17_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF17({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF17(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F17Command) => {
      const r = h.cmdF17(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF17World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF17(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: carro en los topes, pantalla, pesa, fuentes, sonda y lápiz en las esquinas, electrodos y punta en los bordes', () => {
    const w = h.worldF17();
    const C = (c: F17Command) => h.cmdF17(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    C({ type: 'connectForce', on: true });
    C({ type: 'secureSensor', on: true });
    for (const r of [w.params.rMinCm, 2.5, 10, 30, w.params.rMaxCm]) {
      C({ type: 'moveCarriage', rCm: r });
      expect(overlapsF17(w), `carro ${r}`).toEqual([]);
    }
    C({ type: 'moveCarriage', rCm: 30 });
    expect(C({ type: 'placeShield', on: true }).ok).toBe(true);
    expect(overlapsF17(w), 'pantalla').toEqual([]);
    C({ type: 'placeShield', on: false });
    expect(C({ type: 'placeCalMass', on: true }).ok).toBe(true);
    expect(overlapsF17(w), 'pesa').toEqual([]);
    C({ type: 'placeCalMass', on: false });
    C({ type: 'placeSource', id: 'c3', on: true });
    for (const [gx, gy] of [[2, 2], [48, 2], [2, 34], [48, 34]]) {
      for (const id of ['c1', 'c2', 'c3'] as const) C({ type: 'moveSource', id, gx, gy });
      C({ type: 'moveProbe', gx, gy });
      C({ type: 'moveVProbe', gx, gy });
      expect(overlapsF17(w), `tablero ${gx} ${gy}`).toEqual([]);
    }
    for (const id of ['c1', 'c2', 'c3'] as const) C({ type: 'placeSource', id, on: false });
    expect(overlapsF17(w), 'fuentes en la gradilla').toEqual([]);
    for (const [px, py] of [[1, 1], [49, 1], [1, 34], [49, 34], [25, 17.5]]) {
      C({ type: 'moveElectrode', id: 'elecR', px, py });
      C({ type: 'moveTip', px: 50 - px, py: 35 - py });
      C({ type: 'pressTip', on: true });
      expect(overlapsF17(w), `papel ${px} ${py}`).toEqual([]);
      C({ type: 'pressTip', on: false });
    }
  });
});
