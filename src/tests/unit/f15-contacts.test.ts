/**
 * F15 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (pulso, modos, clic, diapasones, bloque puesto y quitado);
 * - en los extremos de cada movimiento (sensores en los topes del riel, bloque en cada asiento, varilla del micrófono
 *   adentro y afuera, altavoz atrás, tapa puesta, extremo libre, cuerda cortada).
 */
import { describe, expect, it } from 'vitest';
import type { F15Command } from '../../simulation/f15-world/commands';
import { stepF15World } from '../../simulation/f15-world/world';
import { overlapsF15, solidsF15 } from '../../simulation/f15-world/geometry';
import { F15_SCENARIOS } from '../../practices/practice-f15/error-scenarios';
import { BENCH_F15 } from '../../practices/practice-f15/definition';
import * as h from '../helpersF15';

const SEEDS = [115, 20261121, 7];

describe('F15 — contactos y AABB', () => {
  it.each([undefined, ...F15_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF15({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF15(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF15(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F15.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F15.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F15_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF15({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF15(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F15Command) => {
      const r = h.cmdF15(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF15World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF15(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: sensores en los topes, bloque en cada asiento, micrófono, altavoz, tapa, extremo libre y cuerda cortada', () => {
    const w = h.worldF15();
    const C = (c: F15Command) => h.cmdF15(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    C({ type: 'secureSupport', on: true });
    for (const [a, b] of [[10, 190], [10, 16], [184, 190], [95, 101]]) {
      C({ type: 'moveSensor', id: 's1', xCm: a });
      C({ type: 'moveSensor', id: 's2', xCm: b });
      expect(overlapsF15(w), `sensores ${a} ${b}`).toEqual([]);
    }
    for (const [seat, s1, s2] of [[0, 12, 100], [1, 60, 188]]) {
      C({ type: 'moveSensor', id: 's1', xCm: s1 });
      C({ type: 'moveSensor', id: 's2', xCm: s2 });
      expect(C({ type: 'placeGauge', on: true, seat }).ok, `asiento ${seat}`).toBe(true);
      expect(overlapsF15(w), `bloque ${seat}`).toEqual([]);
      C({ type: 'placeGauge', on: false });
    }
    for (const cm of [2, 40, 120, 160]) {
      C({ type: 'moveMic', cm });
      for (const back of [0, 10]) {
        C({ type: 'moveSpeaker', cm: back });
        for (const cap of [false, true]) {
          C({ type: 'setCap', on: cap });
          expect(overlapsF15(w), `mic ${cm} altavoz ${back} tapa ${cap}`).toEqual([]);
        }
      }
    }
    C({ type: 'setCap', on: false });
    C({ type: 'placeSample', on: true });
    expect(overlapsF15(w), 'muestra en la balanza').toEqual([]);
    C({ type: 'setFarEnd', end: 'free' });
    expect(overlapsF15(w), 'extremo libre').toEqual([]);
    C({ type: 'setFarEnd', end: 'fixed' });
    C({ type: 'setTension', n: 60 });
    expect(w.string.snapped).toBe(true);
    expect(overlapsF15(w), 'cuerda cortada').toEqual([]);
  });
});
