/**
 * F26 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal;
 * - en los extremos de cada movimiento (palancas S1 y S2 y barrera, puntas del multímetro, punta y masa del canal 1,
 *   pinza de corriente en cada bucle y en cada sentido, capacitores y bobinas en cada zócalo).
 */
import { describe, expect, it } from 'vitest';
import type { F26Command } from '../../simulation/f26-world/commands';
import { stepF26World } from '../../simulation/f26-world/world';
import { overlapsF26, solidsF26 } from '../../simulation/f26-world/geometry';
import { F26_SCENARIOS } from '../../practices/practice-f26/error-scenarios';
import { BENCH_F26 } from '../../practices/practice-f26/definition';
import * as h from '../helpersF26';

const SEEDS = [126, 20261202, 7];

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

  it('extremos: palancas, barrera, puntas, sondas, pinza y módulos en cada zócalo', () => {
    const w = h.worldF26();
    const C = (c: F26Command) => h.cmdF26(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    for (const s1 of [false, true]) {
      for (const s2 of [false, true]) {
        C({ type: 'setS1', on: s1 });
        C({ type: 'setS2', on: s2 });
        C({ type: 'dischargeKey', on: true });
        expect(overlapsF26(w), `S1 ${s1} S2 ${s2} barrera`).toEqual([]);
        C({ type: 'dischargeKey', on: false });
      }
    }
    C({ type: 'setS1', on: false });
    C({ type: 'setS2', on: false });
    for (const at of ['C', 'L', 'S', 'short', 'none'] as const) {
      C({ type: 'placeProbes', at });
      expect(overlapsF26(w), `puntas ${at}`).toEqual([]);
    }
    for (const at of ['S', 'C', 'K', 'AUX', 'none'] as const) {
      C({ type: 'setTip', at });
      C({ type: 'setGround', at: at === 'none' ? 'none' : 'GND' });
      expect(overlapsF26(w), `sonda ${at}`).toEqual([]);
    }
    for (const at of ['L', 'S', 'none'] as const) {
      C({ type: 'placeClamp', at });
      for (let k = 0; k < 2; k++) {
        C({ type: 'flipClamp' });
        expect(overlapsF26(w), `pinza ${at} ${k}`).toEqual([]);
      }
    }
    for (const [c, cp, l] of [['c100u', null, 'l100m'], ['c47u', 'c100u', 'l220m'], ['ce100', 'c47u', 'lhr']] as const) {
      C({ type: 'setClips', on: false });
      C({ type: 'setScrews', on: false });
      for (const s of ['c', 'cp', 'l'] as const) if (w.slots[s]) C({ type: 'placePart', id: w.slots[s] as string, slot: null });
      C({ type: 'placePart', id: c, slot: 'c' });
      if (cp) C({ type: 'placePart', id: cp, slot: 'cp' });
      C({ type: 'placePart', id: l, slot: 'l' });
      C({ type: 'setClips', on: true });
      C({ type: 'setScrews', on: true });
      expect(overlapsF26(w), `módulos ${c} ${cp} ${l}`).toEqual([]);
      expect([w.slots.c, w.slots.cp, w.slots.l]).toEqual([c, cp, l]);
    }
  });
});
