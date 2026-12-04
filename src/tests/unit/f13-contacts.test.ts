/**
 * F13 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de 0,05 s de la ruta ideal (masa oscilando, balín a 60°, gato, placa,
 *   fotopuerta subiendo y bajando);
 * - en los extremos de cada movimiento (masa estirada al máximo, péndulo a ±90° con el hilo más largo).
 */
import { describe, expect, it } from 'vitest';
import type { F13Command } from '../../simulation/f13-world/commands';
import type { F13World } from '../../simulation/f13-world/types';
import { stepF13World } from '../../simulation/f13-world/world';
import { overlapsF13, solidsF13, stringHitsGate } from '../../simulation/f13-world/geometry';
import { F13_SCENARIOS } from '../../practices/practice-f13/error-scenarios';
import { BENCH_F13 } from '../../practices/practice-f13/definition';
import * as h from '../helpersF13';

const SEEDS = [113, 20261119, 7];

describe('F13 — contactos y AABB', () => {
  it.each([undefined, ...F13_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF13({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF13(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF13(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F13.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F13.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F13_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa ni el hilo cruza la fotopuerta', (s) => {
    const w = h.worldF13({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF13(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
      if (stringHitsGate(w)) bad.push(`${where} t=${w.timeS}: hilo contra la fotopuerta`);
    };
    const cmd = (c: F13Command) => {
      const r = h.cmdF13(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF13World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF13(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: masa estirada al límite con 4 discos y la aleta, péndulo de 1,50 m y 0,30 m a ±90°', () => {
    const w: F13World = h.worldF13();
    const C = (c: F13Command) => h.cmdF13(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    C({ type: 'hangSpring', on: true });
    C({ type: 'latchHook', on: true });
    C({ type: 'setGuard', pos: 'ring' });
    C({ type: 'attachHanger', on: true });
    h.setDisks(() => w, C, 4);
    C({ type: 'fitVane', on: true });
    for (const j of [0, 20, 55]) {
      C({ type: 'setJack', cm: j });
      for (const dz of [-5, 10]) {
        C({ type: 'pullMass', dzCm: dz });
        expect(overlapsF13(w), `jack ${j} dz ${dz}`).toEqual([]);
      }
      C({ type: 'stopMass' });
    }
    C({ type: 'setGateHeight', cm: 7 });
    for (const cm of [150, 30]) {
      C({ type: 'setLength', cm });
      for (const a of [-90, -60, 0, 60, 90]) {
        for (const lat of [-3, 0, 3]) {
          C({ type: 'pullBob', angleDeg: a, lateralDeg: lat });
          expect(overlapsF13(w), `L ${cm} θ ${a} φ ${lat}`).toEqual([]);
        }
      }
      C({ type: 'stopBob' });
    }
  });
});
