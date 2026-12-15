/**
 * F19 — diseño físico (§6, regla dimensional): ninguna pieza atraviesa a otra. Las cajas de colisión salen del MISMO
 * perfil que dibuja la escena (`geometry.ts`), así que estas pruebas validan también lo que se ve:
 * - al crear el mundo, en cada escenario, semilla y modo;
 * - después de cada comando y de cada paso de la ruta ideal (armado, cambios de componente, termopar, cierre);
 * - en los extremos: componentes en los bordes de la protoboard, todas las puntas enchufadas a la vez, termopar en
 *   cada componente, puntas en los bornes del patrón y en las pinzas de la bandeja.
 */
import { describe, expect, it } from 'vitest';
import type { F19Command } from '../../simulation/f19-world/commands';
import { stepF19World } from '../../simulation/f19-world/world';
import { overlapsF19, solidsF19 } from '../../simulation/f19-world/geometry';
import { F19_SCENARIOS } from '../../practices/practice-f19/error-scenarios';
import { BENCH_F19 } from '../../practices/practice-f19/definition';
import { COMP_IDS, TIP_IDS, type CompId } from '../../simulation/f19-world/types';
import { traySocket } from '../../simulation/f19-world/geometry';
import * as h from '../helpersF19';

const SEEDS = [119, 20261125, 7];

describe('F19 — contactos y AABB', () => {
  it.each([undefined, ...F19_SCENARIOS])('al crear el mundo (%s) no hay interpenetraciones y todo queda sobre la mesada', (s) => {
    for (const seed of SEEDS) {
      for (const mode of ['REALISTIC', 'CURRICULAR'] as const) {
        const w = h.worldF19({ seed, scenarios: s ? [s] : [], scientificMode: mode });
        expect(overlapsF19(w), `${s} ${seed} ${mode}`).toEqual([]);
        for (const sol of solidsF19(w)) {
          expect(sol.b[0], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[1], sol.obj).toBeLessThanOrEqual(BENCH_F19.length);
          expect(sol.b[2], sol.obj).toBeGreaterThanOrEqual(0);
          expect(sol.b[3], sol.obj).toBeLessThanOrEqual(BENCH_F19.depth);
          expect(sol.b[4], sol.obj).toBeGreaterThanOrEqual(-1e-9);
        }
      }
    }
  });

  it.each([undefined, ...F19_SCENARIOS])('a lo largo de la ruta ideal (%s), paso a paso, nada se atraviesa', (s) => {
    const w = h.worldF19({ scenarios: s ? [s] : [] });
    const bad: string[] = [];
    const check = (where: string) => {
      const o = overlapsF19(w);
      if (o.length) bad.push(`${where} t=${w.timeS}: ${JSON.stringify(o)}`);
    };
    const cmd = (c: F19Command) => {
      const r = h.cmdF19(w, c);
      check(c.type);
      return r;
    };
    const run = (sec: number) => {
      const n = Math.round(sec / w.params.dtS);
      for (let i = 0; i < n; i++) {
        stepF19World(w);
        check('step');
      }
    };
    h.idealRouteCommandsF19(() => w, cmd, run);
    expect(bad.slice(0, 5)).toEqual([]);
  });

  it('extremos: componentes en cada borde de la protoboard, todas las puntas enchufadas a la vez, bornes, pinzas y termopar', () => {
    const w = h.worldF19();
    const C = (c: F19Command) => h.cmdF19(w, c);
    for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) C({ type: 'equipPpe', item, on: true });
    C({ type: 'startWork' });
    C({ type: 'secureBoard', on: true });
    // Componentes en las primeras y últimas columnas, arriba y abajo.
    const spots: Array<[CompId, string, string]> = [['r10', 'a1', 'a5'], ['r50', 'j20', 'j24'], ['r100', 'f1', 'f5'], ['lamp', 'e20', 'e24']];
    for (const [c, a, b] of spots) {
      expect(C({ type: 'insert', comp: c, a, b }).ok, `${c} ${a}-${b}`).toBe(true);
      expect(overlapsF19(w), `${c} ${a}-${b}`).toEqual([]);
    }
    // Todas las puntas a la vez en agujeros libres, cerca de los componentes.
    const holes = ['b1', 'b5', 'i20', 'i24', 'g1', 'g5', 'd20', 'd24', '+1', '-1', '+24', '-24'];
    TIP_IDS.forEach((t, k) => {
      expect(C({ type: 'plug', tip: t, at: holes[k] }).ok, `${t} ${holes[k]}`).toBe(true);
    });
    expect(overlapsF19(w), 'todas las puntas').toEqual([]);
    // Termopar en cada componente (cuerpo y pata).
    C({ type: 'thermoPower', on: true });
    for (const c of COMP_IDS) {
      for (const spot of ['body', 'leg'] as const) {
        C({ type: 'clipThermo', comp: c, spot });
        expect(overlapsF19(w), `termopar ${c} ${spot}`).toEqual([]);
      }
    }
    C({ type: 'clipThermo', comp: null });
    // Puntas a los bornes del patrón y a las pinzas de la bandeja (con los componentes de vuelta en ella).
    for (const t of TIP_IDS) C({ type: 'plug', tip: t, at: null });
    for (const c of COMP_IDS) C({ type: 'remove', comp: c });
    C({ type: 'plug', tip: 'm1R', at: 'REF+' });
    C({ type: 'plug', tip: 'm1K', at: 'REF-' });
    C({ type: 'plug', tip: 'm2R', at: traySocket('lamp', 'a') });
    C({ type: 'plug', tip: 'm2K', at: traySocket('lamp', 'b') });
    expect(overlapsF19(w), 'bornes y pinzas').toEqual([]);
  });
});
