/**
 * F27 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (LCR, montaje, barrido, transitorio, permutación, cierre);
 * - en los extremos (todos los zócalos ocupados, el cable en cada fila, puntas y pinza en cada borne, puntas del
 *   multímetro en cada lugar, llave apretada).
 */
import { describe, expect, it } from 'vitest';
import type { F27Command } from '../../simulation/f27-world/commands';
import type { ClipAt, RowId, TipAt } from '../../simulation/f27-world/types';
import { stepF27World } from '../../simulation/f27-world/world';
import { overlapsF27, solidsF27 } from '../../simulation/f27-world/geometry';
import { F27_SCENARIOS } from '../../practices/practice-f27/error-scenarios';
import { BENCH_F27 } from '../../practices/practice-f27/definition';
import * as h from '../helpersF27';

const SEEDS = [127, 20261203, 7];

describe('F27 — contactos y AABB', () => {
  it.each([undefined, ...F27_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF27({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF27(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF27(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F27.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F27.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F27_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF27({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF27(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F27Command) => {
      const r = h.cmdF27(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF27World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF27(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: tablero lleno, cable en cada fila, puntas y pinza en cada borne, multímetro y llave', () => {
    const w = h.worldF27();
    const C = (c: F27Command) => h.cmdF27(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    for (const [slot, id] of [['in', 'jw1'], ['s1', 'l100m'], ['s2', 'c220n'], ['s3', 'r2k2'], ['p', 'r680']] as const) expect(C({ type: 'placePart', id, slot }).ok, id).toBe(true);
    C({ type: 'placePart', id: 'c100n', slot: 'lcr' });
    expect(overlapsF27(w)).toEqual([]);
    for (const row of ['IN', 'S', 'N1', 'N2'] as RowId[]) {
      C({ type: 'setLead', row });
      expect(overlapsF27(w), `cable ${row}`).toEqual([]);
    }
    C({ type: 'setLead', row: 'IN' });
    for (const a of ['S', 'N1', 'N2'] as TipAt[]) {
      for (const b of ['IN', 'S', 'N1', 'N2'] as TipAt[]) {
        C({ type: 'setTip', ch: 'ch1', at: 'none' });
        C({ type: 'setTip', ch: 'ch2', at: 'none' });
        C({ type: 'setTip', ch: 'ch1', at: a });
        C({ type: 'setTip', ch: 'ch2', at: b });
        for (const g of ['GND', 'N1', 'none'] as ClipAt[]) {
          C({ type: 'setGround', at: g });
          expect(overlapsF27(w), `puntas ${a} ${b} masa ${g}`).toEqual([]);
          C({ type: 'setGround', at: 'none' });
        }
      }
    }
    C({ type: 'setMeterMode', mode: 'VAC' });
    for (const at of ['in', 's3', 'gen', 'none'] as const) {
      C({ type: 'placeLeads', at });
      expect(overlapsF27(w), `multímetro ${at}`).toEqual([]);
    }
    C({ type: 'dischargeKey', on: true });
    expect(overlapsF27(w)).toEqual([]);
  });
});
