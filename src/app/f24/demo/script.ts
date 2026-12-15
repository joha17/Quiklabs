/**
 * Guion de la demostración de F24: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento con el rotor bloqueado; carga de 10 Ω cableada y sujeta, voltímetro en CA, pinza orientada,
 * cero del par y analizador con el rotor declarado; manivela a 0,5, 1,0 y 1,5 rev/s con lecturas y capturas; carga
 * cerrada, rotor de 200 vueltas y entrehierro ancho; libreta y cierre con el rotor detenido solo).
 *
 * Usa EXACTAMENTE la ruta de las pruebas de integración (route.ts) en el mismo orden: la ruta se ejecuta antes en una
 * copia del mundo para obtener la secuencia de comandos y el instante del mundo de cada uno, y la demostración los
 * repite sobre el mundo real esperando a ese mismo instante (las esperas son tiempo del mundo, no del director). Como el
 * dominio es determinista, el mundo real pasa por los mismos estados y los ids de las lecturas coinciden. No genera nota.
 */
import type { DemoDirectorF24, DemoPartF24, DemoStepF24 } from './director';
import type { F24Notebook } from '../../../practices/practice-f24/notebook';
import type { F24Command, F24DispatchResult } from '../../../simulation/f24-world/commands';
import type { F24World } from '../../../simulation/f24-world/types';
import type { EyeTargetF24 } from '../../../engine/f24/F24Lab3D';
import { fillNotebookF24 } from '../../../practices/practice-f24/notebook-fill';
import {
  INSPECT_F24, closeRouteF24, compareRouteF24, emptyRouteIdsF24, prepareRouteF24, spinRouteF24, type RouteIdsF24,
} from '../../../practices/practice-f24/route';
import { dispatchF24, runF24For } from '../../../simulation/f24-world/world';
import { useF24 } from '../store';

export interface DemoUiHooksF24 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F24Notebook) => void): void;
}

interface Planned {
  t: number;
  cmd: F24Command;
}

type SegKey = 'ppe' | 'prepare' | 'spin' | 'compare' | 'close';
const SEGMENTS: Array<{ key: SegKey; part: DemoPartF24 }> = [
  { key: 'ppe', part: 'A' },
  { key: 'prepare', part: 'D' },
  { key: 'spin', part: 'C' },
  { key: 'compare', part: 'B' },
  { key: 'close', part: 'F' },
];

/** Ejecuta la ruta en una copia del mundo y guarda, por tramo, cada comando con el instante del mundo en que se dio. */
export function planDemoF24(w0: F24World): { plan: Record<SegKey, Planned[]>; ids: RouteIdsF24 } {
  const w = structuredClone(w0);
  const plan = Object.fromEntries(SEGMENTS.map((s) => [s.key, [] as Planned[]])) as Record<SegKey, Planned[]>;
  let seg: SegKey = 'ppe';
  const get = () => w;
  const cmd = (c: F24Command): F24DispatchResult => {
    plan[seg].push({ t: w.timeS, cmd: c });
    return dispatchF24(w, c);
  };
  const run = (s: number) => runF24For(w, s);
  const ids = emptyRouteIdsF24();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F24) cmd({ type: 'inspect', target: t });
  seg = 'prepare';
  prepareRouteF24(get, cmd, run);
  seg = 'spin';
  spinRouteF24(get, cmd, run, ids);
  seg = 'compare';
  compareRouteF24(get, cmd, run, ids);
  seg = 'close';
  closeRouteF24(get, cmd, run);
  return { plan, ids };
}

/** Qué mira la cámara y qué señala la mano para cada comando. */
function focusOf(c: F24Command): { station?: string; eye?: EyeTargetF24; id?: string } {
  switch (c.type) {
    case 'equipPpe':
    case 'startWork':
    case 'closeStation':
    case 'acknowledge':
      return {};
    case 'inspect':
      return { id: c.target };
    case 'setGuard':
    case 'latchGuard':
      return { station: 'A', id: 'guard01' };
    case 'setPin':
      return { station: 'A', id: 'pin01' };
    case 'setBrake':
      return { station: 'C', id: 'brake01' };
    case 'gripCrank':
    case 'turnCrank':
      return { station: 'C', id: 'crank01' };
    case 'swapRotor':
      return { station: 'B', id: 'rotor01' };
    case 'setGap':
    case 'flipMagnets':
      return { station: 'B', id: 'magnets01' };
    case 'setBrushes':
    case 'resetBreaker':
      return { station: 'B', id: 'brushes01' };
    case 'wireLoad':
      return { station: 'D', id: 'terminals01' };
    case 'clampLoad':
    case 'setLoad':
    case 'loadSwitch':
      return { station: 'D', id: 'load01' };
    case 'voltmeterPower':
    case 'voltmeterLeads':
    case 'voltmeterMode':
    case 'voltmeterRange':
      return { station: 'D', id: 'vm01' };
    case 'readVoltmeter':
      return { eye: 'vm01', id: 'vm01' };
    case 'clampProbe':
    case 'flipProbe':
      return { station: 'D', id: 'probe01' };
    case 'tachoPower':
      return { station: 'C', id: 'tacho01' };
    case 'readTacho':
      return { eye: 'tacho01', id: 'tacho01' };
    case 'zeroTorque':
      return { eye: 'torque01', id: 'torque01' };
    case 'scopePower':
    case 'setRate':
    case 'setVRange':
    case 'setRotorSetting':
    case 'capture':
      return { station: 'E', id: 'scope01' };
    case 'readPeak':
    case 'readFreq':
    case 'readCurrent':
    case 'readTorque':
    case 'readPowerIn':
    case 'readPowerOut':
      return { eye: 'scope01', id: 'scope01' };
    default:
      return {};
  }
}

export function buildDemoScriptF24(ui: DemoUiHooksF24): DemoStepF24[] {
  let planned: ReturnType<typeof planDemoF24> | null = null;
  const lens = (target: string | null) => useF24.getState().setSettings({ lens: target });

  /** Deja correr el mundo hasta el instante planeado y lo detiene ahí (acelera las esperas largas). */
  const worldUntilT = async (d: DemoDirectorF24, t: number) => {
    d.lab.runtime.stopAt = t;
    if (d.w.timeS >= t - 1e-9) return;
    const gap = t - d.w.timeS;
    const go = () => d.until(() => d.w.timeS >= t - 1e-9, 900);
    if (gap > 2) await d.fast(gap > 20 ? 10 : 5, go);
    else await go();
  };

  const playSegment = async (d: DemoDirectorF24, key: SegKey) => {
    if (!planned) planned = planDemoF24(d.w);
    let station = '';
    for (const p of planned.plan[key]) {
      await worldUntilT(d, p.t);
      const f = focusOf(p.cmd);
      if (f.eye) {
        d.lab.camera?.eyeLevel(f.eye);
        await d.wait(2.2);
        station = '';
        lens(f.eye);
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

  const steps: DemoStepF24[] = SEGMENTS.map(({ key, part }) => ({ part, key, run: (d) => playSegment(d, key) }));
  steps.splice(steps.length - 1, 0, {
    part: 'F', key: 'notebook',
    run: async (d) => {
      d.station('F');
      ui.notebook(true, 'readings');
      await d.wait(1.6);
      const ids = planned?.ids ?? emptyRouteIdsF24();
      ui.edit((nb) => {
        Object.assign(nb, fillNotebookF24(d.w, ids), { history: nb.history });
      });
      for (const tab of ['setup', 'speed', 'compare', 'load', 'energy', 'calc', 'analysis']) {
        ui.notebook(true, tab);
        await d.wait(1.2);
      }
      ui.notebook(false);
    },
  });
  return steps;
}
