/**
 * F22 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal;
 * - en los extremos de cada movimiento (brazo arriba y en su mínimo, cada placa, soporte desalineado, sonda en cada
 *   lugar, varilla y espira girando una vuelta).
 */
import { describe, expect, it } from 'vitest';
import type { F22Command } from '../../simulation/f22-world/commands';
import { stepF22World } from '../../simulation/f22-world/world';
import { PLATE_IDS, armMin, overlapsF22, solidsF22 } from '../../simulation/f22-world/geometry';
import { F22_SCENARIOS } from '../../practices/practice-f22/error-scenarios';
import { BENCH_F22 } from '../../practices/practice-f22/definition';
import * as h from '../helpersF22';

const SEEDS = [122, 20261128, 7];

describe('F22 — contactos y AABB', () => {
  it.each([undefined, ...F22_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF22({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF22(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF22(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F22.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F22.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F22_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF22({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF22(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F22Command) => {
      const r = h.cmdF22(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF22World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF22(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: brazo arriba y en su mínimo con cada placa, soporte corrido, sonda en cada lugar, piezas girando', () => {
    const w = h.worldF22();
    const C = (c: F22Command) => h.cmdF22(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    for (const p of PLATE_IDS) {
      C({ type: 'setArm', z: h.ARM_UP_F22 });
      expect(C({ type: 'mountPlate', plate: p }).ok, p).toBe(true);
      C({ type: 'clampPlate', on: true });
      expect(overlapsF22(w), `${p} arriba`).toEqual([]);
      for (const dy of [-1.2, 0, 1.2]) {
        C({ type: 'setArm', z: h.ARM_UP_F22 });
        C({ type: 'alignStand', dy });
        C({ type: 'setArm', z: 0 });
        expect(w.stand.armZ).toBeCloseTo(armMin(w), 6);
        expect(overlapsF22(w), `${p} abajo dy ${dy}`).toEqual([]);
        C({ type: 'setArm', z: h.ARM_DOWN_F22 });
        expect(overlapsF22(w), `${p} centro dy ${dy}`).toEqual([]);
      }
      C({ type: 'setArm', z: h.ARM_UP_F22 });
      C({ type: 'alignStand', dy: 0 });
    }
    C({ type: 'connectProbe', on: true });
    for (const at of ['gap', 'em', 'rest'] as const) {
      C({ type: 'placeProbe', at });
      expect(overlapsF22(w), `sonda ${at}`).toEqual([]);
    }
    for (const m of ['rod', 'loop'] as const) {
      C({ type: 'mountStage', mount: m });
      C({ type: 'lockStage', on: false });
      for (let deg = -180; deg <= 180; deg += 15) {
        C({ type: 'setAngle', deg });
        expect(overlapsF22(w), `${m} ${deg}°`).toEqual([]);
      }
      C({ type: 'lockStage', on: true });
    }
  });
});
