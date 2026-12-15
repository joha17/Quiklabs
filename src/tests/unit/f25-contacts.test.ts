/**
 * F25 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal;
 * - en los extremos de cada movimiento (conmutador en cada posición, puntas y sonda diferencial en cada lugar, cable de
 *   la sonda de corriente enchufado y suelto, cada módulo en cada zócalo que admite).
 */
import { describe, expect, it } from 'vitest';
import type { F25Command } from '../../simulation/f25-world/commands';
import { stepF25World } from '../../simulation/f25-world/world';
import { overlapsF25, solidsF25 } from '../../simulation/f25-world/geometry';
import { F25_SCENARIOS } from '../../practices/practice-f25/error-scenarios';
import { BENCH_F25 } from '../../practices/practice-f25/definition';
import * as h from '../helpersF25';

const SEEDS = [125, 20261201, 7];

describe('F25 — contactos y AABB', () => {
  it.each([undefined, ...F25_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF25({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF25(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF25(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F25.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F25.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F25_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF25({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF25(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F25Command) => {
      const r = h.cmdF25(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF25World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF25(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: conmutador, puntas, sonda diferencial, cable de corriente y módulos en cada zócalo', () => {
    const w = h.worldF25();
    const C = (c: F25Command) => h.cmdF25(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    for (const pos of ['charge', 'open', 'discharge'] as const) {
      C({ type: 'setSwitch', pos });
      expect(overlapsF25(w), `conmutador ${pos}`).toEqual([]);
    }
    C({ type: 'setSwitch', pos: 'open' });
    for (const [sense, rs, l, d] of [['cs01', 'r5', 'l300', 'd01'], ['jumper01', 'r10', 'l150', null], ['r1', 'jumper01', 'lsat', 'd01']] as const) {
      for (const s of ['sense', 'rs', 'l', 'd'] as const) if (w.slots[s]) C({ type: 'placePart', id: w.slots[s] as string, slot: null });
      C({ type: 'placePart', id: sense, slot: 'sense' });
      C({ type: 'placePart', id: rs, slot: 'rs' });
      C({ type: 'placePart', id: l, slot: 'l' });
      if (d) C({ type: 'placePart', id: d, slot: 'd', reversed: true });
      expect(overlapsF25(w), `módulos ${sense} ${rs} ${l} ${d}`).toEqual([]);
      for (const at of ['L', 'R', 'series', 'source', 'none'] as const) {
        C({ type: 'placeProbes', at });
        for (const da of ['L', 'R', 'S', 'none'] as const) {
          C({ type: 'setDiff', at: da });
          expect(overlapsF25(w), `puntas ${at} sonda ${da}`).toEqual([]);
        }
      }
      C({ type: 'plugCurrent', on: true });
      expect(overlapsF25(w), `cable de corriente con ${sense}`).toEqual([]);
      C({ type: 'plugCurrent', on: false });
    }
  });
});
