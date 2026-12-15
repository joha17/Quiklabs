/**
 * Guion de la demostración de F21: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; tablero nivelado, imán guardado y acero lejos, teslámetro con las sondas en cero absoluto bajo
 * la funda, bobina de 10 vueltas conectada; campo terrestre con brújula, inclinómetro y tres componentes; mapa del imán
 * en seis puntos y su eje; superposición con la brújula; B contra I con la corriente invertida; B contra N; libreta y
 * cierre con la fuente apagada).
 *
 * Usa EXACTAMENTE la ruta de las pruebas de integración (route.ts) en el mismo orden: la ruta se ejecuta antes en una
 * copia del mundo para obtener la secuencia de comandos y el instante del mundo de cada uno, y la demostración los
 * repite sobre el mundo real esperando a ese mismo instante (las esperas son tiempo del mundo, no del director). Como el
 * dominio es determinista, el mundo real pasa por los mismos estados y los ids de las lecturas coinciden. No genera nota.
 */
import type { DemoDirectorF21, DemoPartF21, DemoStepF21 } from './director';
import type { F21Notebook } from '../../../practices/practice-f21/notebook';
import type { F21Command, F21DispatchResult } from '../../../simulation/f21-world/commands';
import type { F21World } from '../../../simulation/f21-world/types';
import type { EyeTargetF21 } from '../../../engine/f21/F21Lab3D';
import { fillNotebookF21 } from '../../../practices/practice-f21/notebook-fill';
import {
  INSPECT_F21, closeRoute, coilIRoute, coilNRoute, earthRoute, emptyRouteIdsF21, mapRoute, prepareRoute, superRoute, type RouteIdsF21,
} from '../../../practices/practice-f21/route';
import { dispatchF21, runF21For } from '../../../simulation/f21-world/world';
import { useF21 } from '../store';

export interface DemoUiHooksF21 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F21Notebook) => void): void;
}

interface Planned {
  t: number;
  cmd: F21Command;
}

type SegKey = 'ppe' | 'prepare' | 'earth' | 'map' | 'super' | 'coilI' | 'coilN' | 'close';
const SEGMENTS: Array<{ key: SegKey; part: DemoPartF21; station: string }> = [
  { key: 'ppe', part: 'A', station: 'F' },
  { key: 'prepare', part: 'A', station: 'B' },
  { key: 'earth', part: 'D', station: 'D' },
  { key: 'map', part: 'B', station: 'C' },
  { key: 'super', part: 'C', station: 'C' },
  { key: 'coilI', part: 'E', station: 'E' },
  { key: 'coilN', part: 'E', station: 'E' },
  { key: 'close', part: 'F', station: 'F' },
];

/** Ejecuta la ruta en una copia del mundo y guarda, por tramo, cada comando con el instante del mundo en que se dio. */
export function planDemoF21(w0: F21World): { plan: Record<SegKey, Planned[]>; ids: RouteIdsF21 } {
  const w = structuredClone(w0);
  const plan = Object.fromEntries(SEGMENTS.map((s) => [s.key, [] as Planned[]])) as Record<SegKey, Planned[]>;
  let seg: SegKey = 'ppe';
  const get = () => w;
  const cmd = (c: F21Command): F21DispatchResult => {
    plan[seg].push({ t: w.timeS, cmd: c });
    return dispatchF21(w, c);
  };
  const run = (s: number) => runF21For(w, s);
  const ids = emptyRouteIdsF21();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F21) cmd({ type: 'inspect', target: t });
  seg = 'prepare';
  prepareRoute(get, cmd, run);
  seg = 'earth';
  earthRoute(get, cmd, run, ids);
  seg = 'map';
  mapRoute(get, cmd, run, ids);
  seg = 'super';
  superRoute(get, cmd, run, ids);
  seg = 'coilI';
  coilIRoute(get, cmd, run, ids);
  seg = 'coilN';
  coilNRoute(get, cmd, run, ids);
  seg = 'close';
  closeRoute(get, cmd, run);
  return { plan, ids };
}

/** Qué mira la cámara y qué señala la mano para cada comando. */
function focusOf(c: F21Command): { station?: string; eye?: EyeTargetF21; lens?: string; id?: string } {
  switch (c.type) {
    case 'equipPpe':
    case 'startWork':
    case 'closeStation':
    case 'acknowledge':
    case 'teacherStop':
    case 'setPose':
      return {};
    case 'inspect':
      return { id: c.target };
    case 'levelGrid':
      return { station: 'B', id: 'grid01' };
    case 'placeCompass':
      return { station: c.onGrid ? 'C' : 'A', id: 'compass01' };
    case 'readCompass':
      return { eye: 'compass01', lens: 'compass01', id: 'compass01' };
    case 'rotateDip':
    case 'setSite':
      return { station: 'D', id: 'dip01' };
    case 'readDip':
      return { eye: 'dip01', lens: 'dip01', id: 'dip01' };
    case 'placeMagnet':
      return { station: 'B', id: 'magnet01' };
    case 'moveIron':
      return { station: 'E', id: 'iron01' };
    case 'moveCarriage':
      return { station: 'C', id: 'probe1' };
    case 'rotateProbe':
    case 'tiltProbe':
    case 'sleeveProbe':
      return { station: c.id === 'p2' ? 'E' : 'C', id: c.id === 'p2' ? 'probe2' : 'probe1' };
    case 'moveProbe2':
      return { station: 'E', id: 'probe2' };
    case 'connectProbe':
    case 'teslaPower':
    case 'setRange':
    case 'zeroProbe':
      return { station: 'D', id: 'teslameter01' };
    case 'readField':
      return { lens: 'teslameter01', id: 'teslameter01' };
    case 'windSide':
    case 'connectLead':
      return { station: 'E', id: 'frame01' };
    case 'readTurns':
      return { eye: 'frame01', lens: 'frame01', id: 'frame01' };
    case 'setPolarity':
      return { station: 'E', id: 'reverser01' };
    case 'supplyPower':
    case 'setCurrent':
    case 'setVoltage':
      return { station: 'E', id: 'supply01' };
    case 'readCurrent':
      return { lens: 'ammeter01', id: 'ammeter01' };
    case 'readTemperature':
      return { lens: 'thermo01', id: 'thermo01' };
    default:
      return {};
  }
}

/** Comandos que solo mueven algo un poco (se muestran sin pausa de la mano). */
const QUICK = new Set<F21Command['type']>(['moveCarriage', 'rotateProbe', 'tiltProbe', 'moveProbe2', 'rotateDip', 'windSide', 'setCurrent', 'equipPpe', 'inspect']);

export function buildDemoScriptF21(ui: DemoUiHooksF21): DemoStepF21[] {
  let planned: ReturnType<typeof planDemoF21> | null = null;
  const lens = (target: string | null) => useF21.getState().setSettings({ lens: target });

  /** Deja correr el mundo hasta el instante planeado y lo detiene ahí (acelera las esperas largas). */
  const worldUntilT = async (d: DemoDirectorF21, t: number) => {
    d.lab.runtime.stopAt = t;
    if (d.w.timeS >= t - 1e-9) return;
    const gap = t - d.w.timeS;
    const go = () => d.until(() => d.w.timeS >= t - 1e-9, 900);
    if (gap > 2) await d.fast(gap > 20 ? 10 : 5, go);
    else await go();
  };

  const playSegment = async (d: DemoDirectorF21, key: SegKey, home: string) => {
    if (!planned) {
      // El mundo queda detenido donde está mientras se planea: el primer comando sale en ese mismo instante.
      d.lab.runtime.stopAt = d.w.timeS;
      planned = planDemoF21(d.w);
    }
    let station = home;
    d.station(home);
    await d.wait(0.8);
    for (const p of planned.plan[key]) {
      await worldUntilT(d, p.t);
      const f = focusOf(p.cmd);
      if (f.eye) {
        d.lab.camera?.eyeLevel(f.eye);
        await d.wait(2.2);
        station = '';
      } else if (f.station && f.station !== station) {
        station = f.station;
        d.station(f.station);
        await d.wait(0.8);
      }
      // El mundo sigue detenido en el instante planeado mientras la cámara y la mano se mueven.
      if (f.id && d.w.objects[f.id]) await d.press(f.id, undefined, QUICK.has(p.cmd.type) ? 0.06 : f.eye ? 0.5 : 0.25);
      d.dispatch(p.cmd);
      d.endPress();
      if (f.lens) {
        lens(f.lens);
        await d.wait(f.eye ? 0.9 : 0.5);
        lens(null);
      }
    }
    // El mundo queda detenido en el último instante del tramo: las pausas entre pasos no desfasan el siguiente.
  };

  const steps: DemoStepF21[] = SEGMENTS.map(({ key, part, station }) => ({ part, key, run: (d) => playSegment(d, key, station) }));
  steps.splice(steps.length - 1, 0, {
    part: 'F', key: 'notebook',
    run: async (d) => {
      d.station('F');
      ui.notebook(true, 'readings');
      await d.wait(1.6);
      const ids = planned?.ids ?? emptyRouteIdsF21();
      ui.edit((nb) => {
        Object.assign(nb, fillNotebookF21(d.w, ids), { history: nb.history });
      });
      for (const tab of ['setup', 'earth', 'map', 'super', 'coilI', 'coilN', 'calc', 'analysis']) {
        ui.notebook(true, tab);
        await d.wait(1.2);
      }
      ui.notebook(false);
    },
  });
  return steps;
}
