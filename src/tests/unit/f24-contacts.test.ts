/**
 * F24 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (giro, carga, cambio de rotor, entrehierro, cierre);
 * - en los extremos: cárter abierto, entrehierro ancho, imanes invertidos, cada cartucho montado y la manivela girando.
 */
import { describe, expect, it } from 'vitest';
import type { F24Command } from '../../simulation/f24-world/commands';
import { stepF24World } from '../../simulation/f24-world/world';
import { overlapsF24, solidsF24 } from '../../simulation/f24-world/geometry';
import { F24_SCENARIOS } from '../../practices/practice-f24/error-scenarios';
import { BENCH_F24 } from '../../practices/practice-f24/definition';
import * as h from '../helpersF24';

const SEEDS = [124, 20261130, 7];

describe('F24 — contactos y AABB', () => {
  it.each([undefined, ...F24_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF24({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF24(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF24(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F24.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F24.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F24_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF24({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF24(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F24Command) => {
      const r = h.cmdF24(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF24World(w);
        if (i % 10 === 0) check('step');
      }
    };
    h.idealRouteCommandsF24(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: cárter abierto, entrehierro ancho, imanes invertidos, cada cartucho y la manivela girando', () => {
    const w = h.worldF24();
    const C = (c: F24Command) => h.cmdF24(w, c);
    const run = (sec: number) => h.runF24(w, sec);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    h.openGuardF24(() => w, C);
    expect(overlapsF24(w), 'cárter abierto').toEqual([]);
    C({ type: 'setGap', wide: true });
    expect(overlapsF24(w), 'entrehierro ancho').toEqual([]);
    C({ type: 'flipMagnets' });
    expect(overlapsF24(w), 'imanes invertidos').toEqual([]);
    C({ type: 'flipMagnets' });
    C({ type: 'setGap', wide: false });
    for (const n of [50, 200, 100] as const) {
      h.swapRotorF24(() => w, C, n);
      expect(w.rotor.n).toBe(n);
      expect(overlapsF24(w), `rotor ${n}`).toEqual([]);
    }
    // Escobillas arriba y abajo: ni los brazos ni los anillos se cruzan.
    C({ type: 'setBrushes', down: false });
    expect(overlapsF24(w), 'escobillas arriba').toEqual([]);
    C({ type: 'setBrushes', down: true });
    // Un cartucho llevado a través de la mesada se rechaza y no queda dentro de ella.
    const r = C({ type: 'setPose', id: 'cart50', pose: { x: 300, y: 30, z: -5, rotationRad: 0 }, support: 'hand' });
    expect(r.ok).toBe(false);
    expect(overlapsF24(w)).toEqual([]);
    // Girando con todo cerrado: la manivela recorre su círculo sin tocar nada.
    h.prepareRouteF24(() => w, C, run);
    h.closeGuardF24(() => w, C);
    C({ type: 'setPin', on: false });
    C({ type: 'gripCrank', on: true });
    C({ type: 'turnCrank', rps: 1.5 });
    for (let i = 0; i < 40; i++) {
      run(0.05);
      expect(overlapsF24(w), `giro ${i}`).toEqual([]);
    }
  });
});
