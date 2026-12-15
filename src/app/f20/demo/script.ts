/**
 * Guion de la demostración de F20: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; placa asegurada, fuente limitada y multímetro con REL; mapa de la protoboard; serie con dos
 * sensores calibrados contra el multímetro; paralelo con el sensor en cada rama; red mixta de ocho resistores a 10 V,
 * R3 en el circuito y R_eq de los bornes; rama R7–R8 abierta y recuperada; libreta y cierre).
 *
 * Usa EXACTAMENTE la ruta de las pruebas de integración (route.ts) en el mismo orden: la ruta se ejecuta antes en una
 * copia del mundo para obtener la secuencia de comandos y el instante del mundo de cada uno, y la demostración los
 * repite sobre el mundo real esperando a ese mismo instante (las esperas son tiempo del mundo, no del director). Como el
 * dominio es determinista, el mundo real pasa por los mismos estados y los ids de las lecturas coinciden. No genera nota.
 */
import type { DemoDirectorF20, DemoPartF20, DemoStepF20 } from './director';
import type { F20Notebook } from '../../../practices/practice-f20/notebook';
import type { F20Command, F20DispatchResult } from '../../../simulation/f20-world/commands';
import type { F20World } from '../../../simulation/f20-world/types';
import type { EyeTargetF20 } from '../../../engine/f20/F20Lab3D';
import { fillNotebookF20 } from '../../../practices/practice-f20/notebook-fill';
import {
  INSPECT_F20, boardRouteF20, closeRouteF20, emptyRouteIdsF20, faultRouteF20, mixedRouteF20, parallelRouteF20, prepareRouteF20, seriesRouteF20,
  type RouteIdsF20,
} from '../../../practices/practice-f20/route';
import { dispatchF20, runF20For } from '../../../simulation/f20-world/world';
import { useF20 } from '../store';

export interface DemoUiHooksF20 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F20Notebook) => void): void;
}

interface Planned {
  t: number;
  cmd: F20Command;
}

type SegKey = 'ppe' | 'prepare' | 'board' | 'series' | 'parallel' | 'mixed' | 'fault' | 'close';
const SEGMENTS: Array<{ key: SegKey; part: DemoPartF20 }> = [
  { key: 'ppe', part: 'A' },
  { key: 'prepare', part: 'A' },
  { key: 'board', part: 'B' },
  { key: 'series', part: 'C' },
  { key: 'parallel', part: 'C' },
  { key: 'mixed', part: 'D' },
  { key: 'fault', part: 'E' },
  { key: 'close', part: 'F' },
];

/** Ejecuta la ruta en una copia del mundo y guarda, por tramo, cada comando con el instante del mundo en que se dio. */
export function planDemoF20(w0: F20World): { plan: Record<SegKey, Planned[]>; ids: RouteIdsF20 } {
  const w = structuredClone(w0);
  const plan = Object.fromEntries(SEGMENTS.map((s) => [s.key, [] as Planned[]])) as Record<SegKey, Planned[]>;
  let seg: SegKey = 'ppe';
  const get = () => w;
  const cmd = (c: F20Command): F20DispatchResult => {
    plan[seg].push({ t: w.timeS, cmd: c });
    return dispatchF20(w, c);
  };
  const run = (s: number) => runF20For(w, s);
  const ids = emptyRouteIdsF20();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F20) cmd({ type: 'inspect', target: t });
  seg = 'prepare';
  prepareRouteF20(get, cmd, run);
  seg = 'board';
  boardRouteF20(get, cmd, run, ids);
  seg = 'series';
  seriesRouteF20(get, cmd, run, ids);
  seg = 'parallel';
  parallelRouteF20(get, cmd, run, ids);
  seg = 'mixed';
  mixedRouteF20(get, cmd, run, ids);
  seg = 'fault';
  faultRouteF20(get, cmd, run, ids);
  seg = 'close';
  closeRouteF20(get, cmd, run);
  return { plan, ids };
}

/** Qué mira la cámara y qué señala la mano para cada comando. */
function focusOf(c: F20Command): { station?: string; eye?: EyeTargetF20; id?: string } {
  switch (c.type) {
    case 'equipPpe':
    case 'startWork':
    case 'closeStation':
    case 'acknowledge':
      return {};
    case 'inspect':
      return { id: c.target };
    case 'secureBoard':
      return { station: 'A', id: 'board01' };
    case 'place':
    case 'seat':
    case 'toggleSwitch':
      return { station: 'A', id: c.id };
    case 'replacePart':
      return { station: 'B', id: c.id };
    case 'setVoltage':
    case 'setLimit':
    case 'supplyOutput':
    case 'supplyLead':
      return { station: 'C', id: 'supply01' };
    case 'readSupply':
      return { eye: 'supply01', id: 'supply01' };
    case 'meterMode':
    case 'meterRange':
    case 'meterRel':
    case 'replaceFuse':
      return { station: 'D', id: 'meter01' };
    case 'probe':
      return { station: 'A', id: 'meter01' };
    case 'readMeter':
      return { eye: 'meter01', id: 'meter01' };
    case 'zeroSensor':
    case 'calibrateSensor':
    case 'sensorRate':
      return { station: 'D', id: c.id };
    case 'readSensor':
      return { eye: c.id, id: c.id };
    default:
      return {};
  }
}

export function buildDemoScriptF20(ui: DemoUiHooksF20): DemoStepF20[] {
  let planned: ReturnType<typeof planDemoF20> | null = null;
  const lens = (target: string | null) => useF20.getState().setSettings({ lens: target });

  /** Deja correr el mundo hasta el instante planeado y lo detiene ahí (acelera las esperas largas). */
  const worldUntilT = async (d: DemoDirectorF20, t: number) => {
    d.lab.runtime.stopAt = t;
    if (d.w.timeS >= t - 1e-9) return;
    const gap = t - d.w.timeS;
    const go = () => d.until(() => d.w.timeS >= t - 1e-9, 900);
    if (gap > 2) await d.fast(gap > 20 ? 10 : 5, go);
    else await go();
  };

  const playSegment = async (d: DemoDirectorF20, key: SegKey) => {
    if (!planned) planned = planDemoF20(d.w);
    let station = '';
    for (const p of planned.plan[key]) {
      await worldUntilT(d, p.t);
      const f = focusOf(p.cmd);
      if (f.eye) {
        d.lab.camera?.eyeLevel(f.eye);
        await d.wait(2.2);
        station = '';
        if (f.eye !== 'supply01') lens(f.eye);
      } else if (f.station && f.station !== station) {
        station = f.station;
        d.station(f.station);
        await d.wait(0.8);
      }
      // El mundo sigue detenido en el instante planeado mientras la cámara y la mano se mueven.
      if (f.id && d.w.objects[f.id]) await d.press(f.id, undefined, f.eye ? 0.5 : 0.25);
      d.dispatch(p.cmd);
      d.endPress();
      if (f.eye) {
        await d.wait(0.9);
        lens(null);
      }
    }
    // El mundo queda detenido en el último instante del tramo: las pausas entre pasos no desfasan el siguiente.
  };

  const steps: DemoStepF20[] = SEGMENTS.map(({ key, part }) => ({ part, key, run: (d) => playSegment(d, key) }));
  steps.splice(steps.length - 1, 0, {
    part: 'F', key: 'notebook',
    run: async (d) => {
      d.station('F');
      ui.notebook(true, 'readings');
      await d.wait(1.6);
      const ids = planned?.ids ?? emptyRouteIdsF20();
      ui.edit((nb) => {
        Object.assign(nb, fillNotebookF20(d.w, ids), { history: nb.history });
      });
      for (const tab of ['setup', 'board', 'series', 'parallel', 'mixed', 'fault', 'calc', 'analysis']) {
        ui.notebook(true, tab);
        await d.wait(1.2);
      }
      ui.notebook(false);
    },
  });
  return steps;
}
