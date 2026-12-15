/**
 * F20 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo (incluidos los circuitos ya armados);
 * - después de cada comando y de cada paso de la ruta ideal (serie, paralelo, red mixta, rama abierta, cierre);
 * - en los extremos: piezas en los bordes de la placa, componentes de lado a lado del canal y puentes largos.
 */
import { describe, expect, it } from 'vitest';
import type { F20Command } from '../../simulation/f20-world/commands';
import { stepF20World } from '../../simulation/f20-world/world';
import { overlapsF20, solidsF20 } from '../../simulation/f20-world/geometry';
import { F20_SCENARIOS } from '../../practices/practice-f20/error-scenarios';
import { BENCH_F20 } from '../../practices/practice-f20/definition';
import * as h from '../helpersF20';

const SEEDS = [120, 20261126, 7];

describe('F20 — contactos y AABB', () => {
  it.each([undefined, ...F20_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF20({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF20(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF20(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F20.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F20.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F20_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF20({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF20(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F20Command) => {
      const r = h.cmdF20(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF20World(w);
        if (i % 10 === 0) check('step');
      }
    };
    h.idealRouteCommandsF20(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: piezas en los bordes de la placa, a través del canal y puentes largos', () => {
    const w = h.worldF20();
    const C = (c: F20Command) => h.cmdF20(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    C({ type: 'secureBoard', on: true });
    const placed: Array<[string, string, string]> = [
      ['ra', 'a1', 'a5'], ['rb', 'j56', 'j60'], ['rc', 'e30', 'f30'], ['rd', 'b40', 'b44'],
      ['j1', 'P2', 'c2'], ['j2', 'n60', 'h59'], ['j3', 'c10', 'h50'], ['sw1', 'd20', 'd23'], ['bulb1', 'g20', 'g23'],
      ['cs1', 'P30', 'c33'], ['cs2', 'i33', 'n33'],
    ];
    for (const [id, a, b] of placed) {
      const r = C({ type: 'place', id, a, b });
      expect(r.ok, `${id} ${a}–${b}: ${r.code}`).toBe(true);
      expect(overlapsF20(w), `${id} ${a}–${b}`).toEqual([]);
    }
    // Un puente en un agujero tapado por el cuerpo de un resistor lo atravesaría: se rechaza.
    expect(C({ type: 'place', id: 'j5', a: 'a3', b: 'P8' }).code).toBe('COLLISION');
    expect(overlapsF20(w)).toEqual([]);
    C({ type: 'supplyLead', which: 'pos', hole: 'P60' });
    C({ type: 'supplyLead', which: 'neg', hole: 'N60' });
    C({ type: 'meterMode', mode: 'V' });
    C({ type: 'probe', which: 'red', at: 'ra:a' });
    C({ type: 'probe', which: 'black', at: 'e5' });
    expect(overlapsF20(w), 'bornes y puntas').toEqual([]);
    for (const [id] of placed) C({ type: 'place', id, a: null, b: null });
    expect(overlapsF20(w), 'todo de vuelta en la bandeja').toEqual([]);
  });
});
