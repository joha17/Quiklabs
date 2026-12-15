/**
 * F16 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (bloques al baño, a la balanza y al calorímetro, vaso a la
 *   balanza y de vuelta, sondas en cada lugar, fuente acoplada a cada barra, termopares en cada barra);
 * - en los extremos de cada movimiento (termopares en los topes de la barra, sonda con la punta arriba y abajo, fuente
 *   en cada barra y estacionada, ambos bloques en el calorímetro y sobre el platillo).
 */
import { describe, expect, it } from 'vitest';
import type { F16Command } from '../../simulation/f16-world/commands';
import { stepF16World } from '../../simulation/f16-world/world';
import { overlapsF16, solidsF16 } from '../../simulation/f16-world/geometry';
import { F16_SCENARIOS } from '../../practices/practice-f16/error-scenarios';
import { BENCH_F16 } from '../../practices/practice-f16/definition';
import * as h from '../helpersF16';

const SEEDS = [116, 20261122, 7];

describe('F16 — contactos y AABB', () => {
  it.each([undefined, ...F16_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF16({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF16(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF16(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F16.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F16.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F16_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF16({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF16(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F16Command) => {
      const r = h.cmdF16(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF16World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF16(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: termopares en los topes, sonda arriba y abajo, fuente en cada barra, bloques en cada lugar', () => {
    const w = h.worldF16();
    const bad: string[] = [];
    const C = (c: F16Command) => {
      h.cmdF16(w, c);
      const o = overlapsF16(w);
      if (o.length) bad.push(`${JSON.stringify(c)}: ${JSON.stringify(o)}`);
    };
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    for (const bar of ['barAl', 'barCu'] as const) {
      C({ type: 'lockStand', bar, on: true });
      for (const tc of ['tc1', 'tc2', 'tc3'] as const) {
        C({ type: 'clipTc', id: tc, bar, xCm: 0.5 });
        C({ type: 'moveTc', id: tc, xCm: 29.5 });
        C({ type: 'tiltTc', id: tc, deg: 30 });
        C({ type: 'clipTc', id: tc, bar: null });
      }
      C({ type: 'coupleSource', bar, end: 'metal' });
      C({ type: 'coupleSource', bar, end: 'plastic' });
      C({ type: 'coupleSource', bar: null });
    }
    for (const id of ['probe1', 'probe2'] as const) {
      for (const place of ['ice', 'bath', 'cal', 'rack'] as const) {
        C({ type: 'placeProbe', id, place });
        C({ type: 'setProbeTip', id, cm: 0 });
        C({ type: 'setProbeTip', id, cm: 8 });
      }
    }
    C({ type: 'setLid', on: false });
    for (const place of ['bath', 'cal', 'balance', 'rack'] as const) {
      for (const id of ['blockAl', 'blockCu'] as const) {
        C({ type: 'grabBlock', id, tool: 'tongs' });
        C({ type: 'placeBlock', id, place });
      }
    }
    C({ type: 'moveCup', to: 'balance' });
    C({ type: 'fillCylinder', ml: 250 });
    C({ type: 'pourCylinder' });
    C({ type: 'moveCup', to: 'jacket' });
    C({ type: 'setLid', on: true });
    expect(bad.slice(0, 5)).toEqual([]);
  });
});
