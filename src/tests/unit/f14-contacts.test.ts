/**
 * F14 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (carro oscilando contra el émbolo, excéntrica girando,
 *   anclaje forzado, tarjeta puesta y quitada, cubierta);
 * - en los extremos de cada movimiento (carro contra cada tope y contra los extremos de la guía, excéntrica de 2 cm,
 *   cubierta abierta, carro caído).
 */
import { describe, expect, it } from 'vitest';
import type { F14Command } from '../../simulation/f14-world/commands';
import type { F14World } from '../../simulation/f14-world/types';
import { stepF14World } from '../../simulation/f14-world/world';
import { overlapsF14, solidsF14 } from '../../simulation/f14-world/geometry';
import { F14_SCENARIOS } from '../../practices/practice-f14/error-scenarios';
import { BENCH_F14 } from '../../practices/practice-f14/definition';
import * as h from '../helpersF14';

const SEEDS = [114, 20261120, 7];

describe('F14 — contactos y AABB', () => {
  it.each([undefined, ...F14_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF14({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF14(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF14(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F14.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F14.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F14_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF14({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF14(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F14Command) => {
      const r = h.cmdF14(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF14World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF14(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: carro contra los topes y los extremos de la guía, excéntrica de 2 cm en todas las fases, cubierta abierta y carro caído', () => {
    const w: F14World = h.worldF14();
    const C = (c: F14Command) => h.cmdF14(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    C({ type: 'secureBase', on: true });
    C({ type: 'attachSpring', on: true });
    C({ type: 'placeCard', on: true });
    for (const stops of [true, false]) {
      C({ type: 'mountStops', on: stops });
      for (const damper of [false, true]) {
        C({ type: 'attachDamper', on: damper });
        for (const dx of [-40, -10, 0, 10, 40]) {
          C({ type: 'pullGlider', dxCm: dx });
          expect(overlapsF14(w), `topes ${stops} émbolo ${damper} dx ${dx}`).toEqual([]);
        }
        C({ type: 'stopGlider' });
      }
    }
    C({ type: 'attachDamper', on: false });
    C({ type: 'placeCard', on: false });
    C({ type: 'mountStops', on: true });
    C({ type: 'coupleDriver', on: true });
    C({ type: 'setDriveAmp', cm: 2 });
    for (const closed of [true, false]) {
      C({ type: 'setCover', closed });
      for (let k = 0; k < 16; k++) {
        w.driver.drive = 1;
        w.driver.phase = (k / 16) * Math.PI * 2;
        expect(overlapsF14(w), `cubierta ${closed} fase ${k}`).toEqual([]);
      }
    }
    // Carro caído delante de la base (accidente).
    w.glider.crashed = true;
    expect(overlapsF14(w)).toEqual([]);
  });
});
