/**
 * Guion de la demostración de F23: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante y en
 * el mismo orden que la ruta de las pruebas (route.ts): EPP y reconocimiento; bobina A en el asiento central con la
 * normal hacia +x, imán con el norte hacia +x, clip y guarda; puntas, codificador y registrador en cero, resistencias
 * de A y B; tres pasadas a ≈ 0,5 m/s; doble rapidez, imán invertido y bobina de 400 vueltas; pasada libre con la
 * bobina abierta y con 1 Ω; cierre seguro; libreta. No genera nota.
 *
 * La ruta se ensaya primero sobre una COPIA del mundo (misma semilla, mismo estado) y se graba cada comando con su tic.
 * Después el mundo real repite esa cinta: cada comando se aplica justo antes del paso fijo de su tic (`preStep`), así la
 * física es idéntica a la de las pruebas aunque cambien los fps o la velocidad de la demostración. Entre una etapa y
 * la siguiente el mundo queda congelado mientras la cámara se mueve.
 */
import type { DemoDirectorF23, DemoPartF23, DemoStepF23 } from './director';
import type { F23Notebook } from '../../../practices/practice-f23/notebook';
import type { F23Command } from '../../../simulation/f23-world/commands';
import type { F23World } from '../../../simulation/f23-world/types';
import { fillNotebookF23 } from '../../../practices/practice-f23/notebook-fill';
import {
  INSPECT_F23, circuitRoute, closeRoute, compareRoute, emptyRouteIdsF23, lenzRoute, motionRoute, orientRoute, type RouteIdsF23,
} from '../../../practices/practice-f23/route';
import { dispatchF23, runF23For } from '../../../simulation/f23-world/world';
import { objRoom } from '../../../engine/f23/layout';
import { useF23 } from '../store';

export interface DemoUiHooksF23 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F23Notebook) => void): void;
}

interface Scheduled {
  tick: number;
  cmd: F23Command;
}

type Phase = 'inspect' | 'orient' | 'circuit' | 'motion' | 'compare' | 'lenz' | 'close';
const PHASES: Phase[] = ['inspect', 'orient', 'circuit', 'motion', 'compare', 'lenz', 'close'];

/** Ensaya la ruta sobre una copia del mundo y devuelve la cinta (comandos con su tic) y el inicio de cada etapa. */
export function recordRouteF23(start: F23World): { tape: Scheduled[]; phaseAt: Record<Phase, number>; ids: RouteIdsF23 } {
  const w = structuredClone(start);
  const tape: Scheduled[] = [];
  const cmd = (c: F23Command) => {
    tape.push({ tick: w.tick, cmd: structuredClone(c) });
    return dispatchF23(w, c);
  };
  const run = (s: number) => runF23For(w, s);
  const get = () => w;
  const ids = emptyRouteIdsF23();
  const phaseAt = {} as Record<Phase, number>;
  const mark = (p: Phase) => (phaseAt[p] = tape.length);
  mark('inspect');
  for (const t of INSPECT_F23) cmd({ type: 'inspect', target: t });
  mark('orient');
  orientRoute(get, cmd, run);
  mark('circuit');
  circuitRoute(get, cmd, run, ids);
  mark('motion');
  motionRoute(get, cmd, run, ids);
  mark('compare');
  compareRoute(get, cmd, run, ids);
  mark('lenz');
  lenzRoute(get, cmd, run, ids);
  mark('close');
  closeRoute(get, cmd, run);
  return { tape, phaseAt, ids };
}

/** Objeto sobre el que actúa la mano en cada comando (para el cursor y la selección). */
function targetOf(c: F23Command): string | null {
  switch (c.type) {
    case 'inspect':
      return c.target;
    case 'dragCart':
    case 'releaseCart':
    case 'setClip':
      return 'cart01';
    case 'liftMagnet':
    case 'placeMagnet':
    case 'setKeeper':
      return 'magnet01';
    case 'mountCoil':
    case 'unmountCoil':
      return c.coil;
    case 'setScrew':
      return `stand_${c.seat}`;
    case 'slideCoil':
      return 'stand_mid';
    case 'connectProbe':
      return c.coil ?? 'probes01';
    case 'connectLoad':
    case 'setLoad':
      return 'load01';
    case 'connectEncoder':
    case 'setEncoderDir':
      return 'encoder01';
    case 'nullOhmmeter':
    case 'measureResistance':
      return 'ohm01';
    case 'loggerPower':
    case 'zeroVoltmeter':
    case 'setRange':
    case 'setRate':
    case 'startRecording':
    case 'stopRecording':
    case 'readPeak':
    case 'readArea':
    case 'readSpeed':
    case 'readEnergy':
      return 'logger01';
    default:
      return null;
  }
}

export function buildDemoScriptF23(ui: DemoUiHooksF23): DemoStepF23[] {
  let rec: ReturnType<typeof recordRouteF23> | null = null;
  let next = 0;
  let stopAt = 0;
  const lens = (target: string | null) => useF23.getState().setSettings({ lens: target });

  /** Repite la cinta hasta el inicio de la etapa `until` (exclusivo) y congela el mundo ahí. */
  const play = async (d: DemoDirectorF23, until: number) => {
    const r = rec!;
    stopAt = until;
    const rt = d.lab.runtime;
    const endTick = until < r.tape.length ? r.tape[until].tick : Infinity;
    rt.preStep = (w) => {
      while (next < stopAt && r.tape[next].tick <= w.tick) {
        const c = r.tape[next++].cmd;
        const id = targetOf(c);
        if (id && w.objects[id] && c.type !== 'dragCart') {
          d.hooks.select(id);
          const p = objRoom(w, id);
          d.lab.demoCursor = { x: p.x, y: p.y, z: p.z + 4, down: true };
        }
        d.dispatch(c);
      }
      // La etapa siguiente empieza en este tic: el mundo espera a la cámara.
      return !(next >= stopAt && w.tick >= endTick);
    };
    // Comandos del mismo tic en que el mundo quedó congelado.
    if (next < stopAt && r.tape[next].tick <= d.w.tick) rt.preStep(d.w);
    await d.until(() => next >= stopAt && (until >= r.tape.length || d.w.tick >= endTick), 1800);
    d.lab.demoCursor = null;
  };
  const phase = (p: Phase) => {
    const i = PHASES.indexOf(p);
    return i + 1 < PHASES.length ? rec!.phaseAt[PHASES[i + 1]] : rec!.tape.length;
  };
  const step = (part: DemoPartF23, key: string, run: (d: DemoDirectorF23) => Promise<void>): DemoStepF23 => ({ part, key, run });

  return [
    step('F', 'inspect', async (d) => {
      d.station('F');
      await d.wait(1.5);
      // La cinta se graba desde el tic actual: si el mundo avanzara entre la grabación y la repetición, los comandos
      // atrasados saldrían todos juntos (p. ej. medir R sin esperar a que el óhmetro se asiente).
      rec = recordRouteF23(d.w);
      next = 0;
      await play(d, phase('inspect'));
    }),
    step('B', 'orient', async (d) => {
      d.station('B');
      await d.wait(1.6);
      await play(d, phase('orient'));
      d.station('C');
      await d.wait(1.6);
    }),
    step('D', 'circuit', async (d) => {
      d.station('D');
      await d.wait(1.6);
      await play(d, phase('circuit'));
      lens('ohm01');
      await d.wait(2);
      lens(null);
    }),
    step('A', 'motion', async (d) => {
      d.station('A');
      await d.wait(1.6);
      await play(d, phase('motion'));
      d.station('E');
      lens('logger01');
      await d.wait(3);
      lens(null);
    }),
    step('A', 'compare', async (d) => {
      d.station('A');
      await d.wait(1.4);
      await play(d, phase('compare'));
      d.station('E');
      lens('logger01');
      await d.wait(2.5);
      lens(null);
    }),
    step('A', 'lenz', async (d) => {
      d.station('A');
      await d.wait(1.4);
      await play(d, phase('lenz'));
      d.station('E');
      lens('logger01');
      await d.wait(2.5);
      lens(null);
    }),
    step('F', 'close', async (d) => {
      d.station('F');
      await d.wait(1.4);
      await play(d, phase('close'));
      d.lab.runtime.preStep = null;
    }),
    step('F', 'notebook', async (d) => {
      const ids = rec!.ids;
      ui.edit((nb) => void fillNotebookF23(d.w, ids, nb));
      for (const tab of ['setup', 'nominal', 'compare', 'lenz', 'calc', 'analysis']) {
        ui.notebook(true, tab);
        await d.wait(1.6);
      }
      ui.notebook(false);
    }),
  ];
}
