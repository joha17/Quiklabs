/**
 * F25 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal;
 * - en los extremos de cada movimiento (carro en los topes, placa girada, lámina dentro y fuera, galga, conmutador en
 *   cada posición, puntas y sondas en cada borne, módulos en cada zócalo).
 */
import { describe, expect, it } from 'vitest';
import type { F25Command } from '../../simulation/f25-world/commands';
import { stepF25World } from '../../simulation/f25-world/world';
import { overlapsF25, solidsF25 } from '../../simulation/f25-world/geometry';
import { F25_SCENARIOS } from '../../practices/practice-f25/error-scenarios';
import { BENCH_F25 } from '../../practices/practice-f25/definition';
import * as h from '../helpersF25';

const SEEDS = [118, 20261124, 7];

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

  it('extremos: carro en los topes, placa girada, lámina, galga, conmutador, puntas, sondas y módulos', () => {
    const w = h.worldF25();
    const C = (c: F25Command) => h.cmdF25(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    for (const mm of [2, 4, 6, 10]) {
      C({ type: 'setGap', mm });
      for (const deg of [-2, 0, 2]) {
        C({ type: 'setTilt', deg });
        expect(overlapsF25(w), `separación ${mm} giro ${deg}`).toEqual([]);
      }
      C({ type: 'setTilt', deg: 0 });
      for (const f of [0, 0.5, 1]) {
        C({ type: 'setSlab', f });
        expect(overlapsF25(w), `separación ${mm} lámina ${f}`).toEqual([]);
      }
      C({ type: 'setSlab', f: 0 });
      C({ type: 'placeFeeler', on: true });
      expect(overlapsF25(w), `galga a ${mm}`).toEqual([]);
      C({ type: 'placeFeeler', on: false });
    }
    for (const pos of ['charge', 'open', 'discharge'] as const) {
      C({ type: 'setSwitch', pos });
      C({ type: 'dischargeKey', on: true });
      expect(overlapsF25(w), `conmutador ${pos}`).toEqual([]);
      C({ type: 'dischargeKey', on: false });
    }
    for (const at of ['C', 'R', 'series', 'source', 'none'] as const) {
      C({ type: 'placeProbes', at });
      expect(overlapsF25(w), `puntas ${at}`).toEqual([]);
    }
    for (const at of ['S', 'N1', 'N2', 'none'] as const) {
      C({ type: 'setTip', ch: 'ch1', at });
      C({ type: 'setTip', ch: 'ch2', at: at === 'N2' ? 'N1' : 'N2' });
      expect(overlapsF25(w), `sondas ${at}`).toEqual([]);
    }
    for (const [rs, rp, c] of [['r56k', 'r100k', 'c10u'], ['r1k', 'jumper01', 'c100n'], ['jumper01', 'r56k', 'c10u']] as const) {
      for (const s of ['rs', 'rp', 'c'] as const) if (w.slots[s]) C({ type: 'placePart', id: w.slots[s] as string, slot: null });
      C({ type: 'placePart', id: rs, slot: 'rs' });
      C({ type: 'placePart', id: rp, slot: 'rp' });
      C({ type: 'placePart', id: c, slot: 'c' });
      expect(overlapsF25(w), `módulos ${rs} ${rp} ${c}`).toEqual([]);
    }
    C({ type: 'placeRef', on: true });
    C({ type: 'connectBattery', on: true });
    expect(overlapsF25(w), 'patrón y batería').toEqual([]);
  });
});
