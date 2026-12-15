/**
 * F26 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal;
 * - en los extremos de cada movimiento (carro en los topes, placa girada, lámina dentro y fuera, galga, conmutador en
 *   cada posición, puntas y sondas en cada borne, módulos en cada zócalo).
 */
import { describe, expect, it } from 'vitest';
import type { F26Command } from '../../simulation/f26-world/commands';
import { stepF26World } from '../../simulation/f26-world/world';
import { overlapsF26, solidsF26 } from '../../simulation/f26-world/geometry';
import { F26_SCENARIOS } from '../../practices/practice-f26/error-scenarios';
import { BENCH_F26 } from '../../practices/practice-f26/definition';
import * as h from '../helpersF26';

const SEEDS = [118, 20261124, 7];

describe('F26 — contactos y AABB', () => {
  it.each([undefined, ...F26_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF26({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF26(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF26(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F26.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F26.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F26_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF26({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF26(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F26Command) => {
      const r = h.cmdF26(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF26World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF26(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: carro en los topes, placa girada, lámina, galga, conmutador, puntas, sondas y módulos', () => {
    const w = h.worldF26();
    const C = (c: F26Command) => h.cmdF26(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    for (const mm of [2, 4, 6, 10]) {
      C({ type: 'setGap', mm });
      for (const deg of [-2, 0, 2]) {
        C({ type: 'setTilt', deg });
        expect(overlapsF26(w), `separación ${mm} giro ${deg}`).toEqual([]);
      }
      C({ type: 'setTilt', deg: 0 });
      for (const f of [0, 0.5, 1]) {
        C({ type: 'setSlab', f });
        expect(overlapsF26(w), `separación ${mm} lámina ${f}`).toEqual([]);
      }
      C({ type: 'setSlab', f: 0 });
      C({ type: 'placeFeeler', on: true });
      expect(overlapsF26(w), `galga a ${mm}`).toEqual([]);
      C({ type: 'placeFeeler', on: false });
    }
    for (const pos of ['charge', 'open', 'discharge'] as const) {
      C({ type: 'setSwitch', pos });
      C({ type: 'dischargeKey', on: true });
      expect(overlapsF26(w), `conmutador ${pos}`).toEqual([]);
      C({ type: 'dischargeKey', on: false });
    }
    for (const at of ['C', 'R', 'series', 'source', 'none'] as const) {
      C({ type: 'placeProbes', at });
      expect(overlapsF26(w), `puntas ${at}`).toEqual([]);
    }
    for (const at of ['S', 'N1', 'N2', 'none'] as const) {
      C({ type: 'setTip', ch: 'ch1', at });
      C({ type: 'setTip', ch: 'ch2', at: at === 'N2' ? 'N1' : 'N2' });
      expect(overlapsF26(w), `sondas ${at}`).toEqual([]);
    }
    for (const [rs, rp, c] of [['r56k', 'r100k', 'c10u'], ['r1k', 'jumper01', 'c100n'], ['jumper01', 'r56k', 'c10u']] as const) {
      for (const s of ['rs', 'rp', 'c'] as const) if (w.slots[s]) C({ type: 'placePart', id: w.slots[s] as string, slot: null });
      C({ type: 'placePart', id: rs, slot: 'rs' });
      C({ type: 'placePart', id: rp, slot: 'rp' });
      C({ type: 'placePart', id: c, slot: 'c' });
      expect(overlapsF26(w), `módulos ${rs} ${rp} ${c}`).toEqual([]);
    }
    C({ type: 'placeRef', on: true });
    C({ type: 'connectBattery', on: true });
    expect(overlapsF26(w), 'patrón y batería').toEqual([]);
  });
});
