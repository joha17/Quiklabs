/**
 * Guion de la demostración de F30: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; detector conectado, cero del fotómetro a oscuras y láser encendido; alineación con el
 * portamuestras vacío leyendo el punto cerca y lejos; rendija simple de 0,10 y 0,05 mm con sus mínimos; doble rendija
 * P1 rojo, P2 rojo y P1 verde con sus máximos; serie en distancia; libreta y cierre seguro).
 *
 * Usa EXACTAMENTE la ruta de las pruebas de integración (route.ts) en el mismo orden: la ruta se ejecuta antes en una
 * copia del mundo para obtener la secuencia de comandos y el instante del mundo de cada uno, y la demostración los
 * repite sobre el mundo real esperando a ese mismo instante (las esperas son tiempo del mundo, no del director). Como el
 * dominio es determinista, el mundo real pasa por los mismos estados y los ids de las lecturas coinciden. No genera nota.
 */
import type { DemoDirectorF30, DemoPartF30, DemoStepF30 } from './director';
import type { F30Notebook } from '../../../practices/practice-f30/notebook';
import type { F30Command, F30DispatchResult } from '../../../simulation/f30-world/commands';
import type { F30World } from '../../../simulation/f30-world/types';
import type { EyeTargetF30 } from '../../../engine/f30/F30Lab3D';
import type { F30Lens } from '../../../engine/f30/host';
import { fillNotebookF30 } from '../../../practices/practice-f30/notebook-fill';
import {
  INSPECT_F30, alignRoute, closeRoute, distanceRoute, doubleRoute, emptyRouteIdsF30, prepareRoute, singleRoute, type RouteIdsF30,
} from '../../../practices/practice-f30/route';
import { dispatchF30, runF30For } from '../../../simulation/f30-world/world';
import { useF30 } from '../store';

export interface DemoUiHooksF30 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F30Notebook) => void): void;
}

interface Planned {
  t: number;
  cmd: F30Command;
}

type SegKey = 'ppe' | 'prepare' | 'align' | 'single' | 'double' | 'distance' | 'close';
const SEGMENTS: Array<{ key: SegKey; part: DemoPartF30 }> = [
  { key: 'ppe', part: 'A' },
  { key: 'prepare', part: 'A' },
  { key: 'align', part: 'B' },
  { key: 'single', part: 'C' },
  { key: 'double', part: 'D' },
  { key: 'distance', part: 'E' },
  { key: 'close', part: 'F' },
];

/** Ejecuta la ruta en una copia del mundo y guarda, por tramo, cada comando con el instante del mundo en que se dio. */
export function planDemoF30(w0: F30World): { plan: Record<SegKey, Planned[]>; ids: RouteIdsF30 } {
  const w = structuredClone(w0);
  const plan = Object.fromEntries(SEGMENTS.map((s) => [s.key, [] as Planned[]])) as Record<SegKey, Planned[]>;
  let seg: SegKey = 'ppe';
  const get = () => w;
  const cmd = (c: F30Command): F30DispatchResult => {
    plan[seg].push({ t: w.timeS, cmd: c });
    return dispatchF30(w, c);
  };
  const run = (s: number) => runF30For(w, s);
  const ids = emptyRouteIdsF30();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F30) cmd({ type: 'inspect', target: t });
  seg = 'prepare';
  prepareRoute(get, cmd, run);
  seg = 'align';
  alignRoute(get, cmd, run, ids);
  seg = 'single';
  singleRoute(get, cmd, run, ids);
  seg = 'double';
  doubleRoute(get, cmd, run, ids);
  seg = 'distance';
  distanceRoute(get, cmd, run, ids);
  seg = 'close';
  closeRoute(get, cmd, run);
  return { plan, ids };
}

/** Qué mira la cámara, qué visor se abre y qué señala la mano para cada comando. */
function focusOf(c: F30Command): { station?: string; eye?: EyeTargetF30; lens?: F30Lens; id?: string } {
  switch (c.type) {
    case 'equipPpe':
    case 'startWork':
    case 'closeStation':
    case 'acknowledge':
      return {};
    case 'inspect':
      return { id: c.target };
    case 'laserPower':
    case 'setShutter':
    case 'selectModule':
    case 'turnScrew':
      return { station: 'A', id: 'laser01' };
    case 'readWavelength':
      return { eye: 'laser01', lens: 'laser01', id: 'laser01' };
    case 'insertModule':
    case 'removeModule':
      return { station: 'B', id: c.id };
    case 'setMicrometer':
      return { station: 'C', id: 'single01' };
    case 'readMicrometer':
      return { eye: 'micrometer', lens: 'micrometer', id: 'single01' };
    case 'setSlide':
      return { station: 'C', id: 'double01' };
    case 'readSlideLabel':
      return { eye: 'slide', lens: 'slide', id: 'double01' };
    case 'lockScreen':
    case 'moveScreen':
      return { station: 'D', id: 'screen01' };
    case 'readSpot':
      return { eye: 'card', lens: 'card', id: 'screen01' };
    case 'readDistance':
      return { eye: 'tape', lens: 'tape', id: 'tape01' };
    case 'connectDetector':
    case 'flipDetector':
    case 'moveStage':
      return { station: 'D', id: 'det01' };
    case 'meterPower':
    case 'setGain':
    case 'zeroMeter':
    case 'setStep':
    case 'setRange':
    case 'setSlow':
    case 'startScan':
    case 'stopScan':
      return { station: 'E', id: 'meter01' };
    case 'readIntensity':
    case 'readFeature':
      return { eye: 'meter01', lens: 'meter01', id: 'meter01' };
    case 'roomLights':
      return { id: 'lights01' };
    default:
      return {};
  }
}

export function buildDemoScriptF30(ui: DemoUiHooksF30): DemoStepF30[] {
  let planned: ReturnType<typeof planDemoF30> | null = null;
  const lens = (target: string | null) => useF30.getState().setSettings({ lens: target });

  /** Deja correr el mundo hasta el instante planeado y lo detiene ahí (acelera las esperas largas, como un barrido). */
  const worldUntilT = async (d: DemoDirectorF30, t: number) => {
    d.lab.runtime.stopAt = t;
    if (d.w.timeS >= t - 1e-9) return;
    const gap = t - d.w.timeS;
    const go = () => d.until(() => d.w.timeS >= t - 1e-9, 900);
    if (gap > 2) await d.fast(gap > 20 ? 10 : 5, go);
    else await go();
  };

  const playSegment = async (d: DemoDirectorF30, key: SegKey) => {
    if (!planned) planned = planDemoF30(d.w);
    let station = '';
    let lastEye = '';
    for (const p of planned.plan[key]) {
      await worldUntilT(d, p.t);
      const f = focusOf(p.cmd);
      if (f.eye) {
        // Lecturas seguidas del mismo instrumento (los rasgos de un barrido) comparten la vista.
        if (f.eye !== lastEye) {
          d.lab.camera?.eyeLevel(f.eye);
          await d.wait(2.2);
        }
        lastEye = f.eye;
        station = '';
        if (f.lens) lens(f.lens);
      } else if (f.station && f.station !== station) {
        station = f.station;
        lastEye = '';
        d.station(f.station);
        await d.wait(0.8);
      }
      // El mundo sigue detenido en el instante planeado mientras la cámara y la mano se mueven.
      if (f.id && d.w.objects[f.id]) await d.press(f.id, undefined, f.eye ? 0.5 : 0.25);
      d.dispatch(p.cmd);
      d.endPress();
      if (f.eye) await d.wait(0.9);
      if (!f.eye) lens(null);
    }
    lens(null);
    // El mundo queda detenido en el último instante del tramo: las pausas entre pasos no desfasan el siguiente.
  };

  const steps: DemoStepF30[] = SEGMENTS.map(({ key, part }) => ({ part, key, run: (d) => playSegment(d, key) }));
  steps.splice(steps.length - 1, 0, {
    part: 'F', key: 'notebook',
    run: async (d) => {
      d.station('F');
      ui.notebook(true, 'readings');
      await d.wait(1.6);
      const ids = planned?.ids ?? emptyRouteIdsF30();
      ui.edit((nb) => {
        Object.assign(nb, fillNotebookF30(d.w, ids), { history: nb.history });
      });
      for (const tab of ['setup', 'align', 'single', 'double', 'distance', 'calc', 'analysis']) {
        ui.notebook(true, tab);
        await d.wait(1.2);
      }
      ui.notebook(false);
    },
  });
  return steps;
}
