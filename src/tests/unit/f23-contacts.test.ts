/**
 * F23 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (pasadas por la bobina, cambio de bobina e imán, Lenz);
 * - en los extremos de cada movimiento (carro en los topes, bobina corrida al máximo, maciza en el extremo, imán en la
 *   mano y en la cuna).
 */
import { describe, expect, it } from 'vitest';
import type { F23Command } from '../../simulation/f23-world/commands';
import { stepF23World } from '../../simulation/f23-world/world';
import { overlapsF23, solidsF23 } from '../../simulation/f23-world/geometry';
import { F23_SCENARIOS } from '../../practices/practice-f23/error-scenarios';
import { BENCH_F23 } from '../../practices/practice-f23/definition';
import * as h from '../helpersF23';

const SEEDS = [123, 20261129, 7];

describe('F23 — contactos y AABB', () => {
  it.each([undefined, ...F23_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF23({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF23(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF23(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F23.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F23.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F23_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF23({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF23(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F23Command) => {
      const r = h.cmdF23(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF23World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF23(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: carro en los dos topes, bobinas en cada asiento, corrida al máximo, imán en la mano y en el estuche', () => {
    const w = h.worldF23();
    const ok = (where: string) => expect(overlapsF23(w), where).toEqual([]);
    for (const c of ['equipPpe:coat', 'equipPpe:goggles', 'equipPpe:shoes', 'equipPpe:hair'] as const) h.cmdF23(w, { type: 'equipPpe', item: c.split(':')[1] as never, on: true });
    h.cmdF23(w, { type: 'startWork' });
    h.dragTo(() => w, (c) => h.cmdF23(w, c), (s) => h.runF23(w, s), 40);
    ok('carro al tope izquierdo');
    expect(h.cmdF23(w, { type: 'mountCoil', coil: 'coilA', seat: 'mid', reversed: false }).ok).toBe(true);
    ok('bobina A en el centro');
    for (const cm of [18, -18]) {
      h.cmdF23(w, { type: 'slideCoil', cm });
      h.runF23(w, 2);
      ok(`bobina corrida ${cm}`);
    }
    h.cmdF23(w, { type: 'slideCoil', cm: 0 });
    h.runF23(w, 2);
    expect(h.cmdF23(w, { type: 'mountCoil', coil: 'coilC', seat: 'end', reversed: false }).ok).toBe(true);
    ok('bobina maciza en el extremo');
    h.cmdF23(w, { type: 'setScrew', seat: 'mid', on: true });
    h.dragTo(() => w, (c) => h.cmdF23(w, c), (s) => h.runF23(w, s), 340, 2.5);
    ok('carro al tope derecho a través de la bobina');
    h.cmdF23(w, { type: 'setKeeper', on: true });
    h.cmdF23(w, { type: 'setClip', on: false });
    expect(h.cmdF23(w, { type: 'liftMagnet' }).ok).toBe(true);
    ok('imán en la mano');
    h.cmdF23(w, { type: 'placeMagnet', flipped: true, dropCm: 0.5 });
    ok('imán invertido en la cuna');
  });
});
