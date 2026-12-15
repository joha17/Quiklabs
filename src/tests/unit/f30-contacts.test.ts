/**
 * F30 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (alineación, rendija simple, diapositiva, serie en distancia);
 * - en los extremos de cada movimiento (carro en los topes del carril, platina arriba y abajo, diapositiva en sus topes,
 *   tambor abierto y cerrado, cada módulo en la ranura).
 */
import { describe, expect, it } from 'vitest';
import type { F30Command } from '../../simulation/f30-world/commands';
import { stepF30World } from '../../simulation/f30-world/world';
import { overlapsF30, solidsF30 } from '../../simulation/f30-world/geometry';
import { F30_SCENARIOS } from '../../practices/practice-f30/error-scenarios';
import { BENCH_F30 } from '../../practices/practice-f30/definition';
import * as h from '../helpersF30';

const SEEDS = [130, 20261206, 7];

describe('F30 — contactos y AABB', () => {
  it.each([undefined, ...F30_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF30({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF30(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF30(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F30.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F30.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F30_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF30({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF30(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F30Command) => {
      const r = h.cmdF30(w, c);
      check(c.type);
      return r;
    };
    // Los barridos son largos: se revisa cada 10 pasos (nada se mueve durante un barrido salvo la platina).
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF30World(w);
        if (i % 10 === 0) check('step');
      }
    };
    h.idealRouteCommandsF30(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: carro en los topes, platina, diapositiva, tambor y cada módulo en la ranura', () => {
    const w = h.worldF30();
    const C = (c: F30Command) => h.cmdF30(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    C({ type: 'lockScreen', on: false });
    for (const module of ['single01', 'double01', null] as const) {
      if (module) expect(C({ type: 'insertModule', id: module }).ok, module).toBe(true);
      for (const d of [w.params.screen.dMinCm, 50, 200, w.params.screen.dMaxCm]) {
        C({ type: 'moveScreen', dCm: d, speedCmS: 5 });
        for (const y of [-w.params.stage.rangeMm, 0, w.params.stage.rangeMm]) {
          C({ type: 'moveStage', mm: y });
          expect(overlapsF30(w), `${module} D ${d} y ${y}`).toEqual([]);
        }
      }
      if (module === 'single01') {
        for (const a of [0, 0.02, w.params.slit.aMaxMm]) {
          C({ type: 'setMicrometer', mm: a });
          expect(overlapsF30(w), `tambor ${a}`).toEqual([]);
        }
      }
      if (module === 'double01') {
        for (const p of [w.params.slide.minMm, 10, w.params.slide.maxMm]) {
          C({ type: 'setSlide', mm: p });
          expect(overlapsF30(w), `diapositiva ${p}`).toEqual([]);
        }
      }
      if (module) C({ type: 'removeModule', id: module });
    }
  });
});
