/**
 * Guion de la demostración de F19: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; protoboard trabada, fuente con límite de corriente, termopar encendido y multímetros
 * calibrados con el patrón de 1 V; continuidad de una tira y de un bus, R de cada componente en su pinza y REL del
 * amperímetro; circuito armado con la salida apagada; curva de 100 Ω de 1 a 5 V con su temperatura; curva de 50 Ω;
 * lámpara de 1,5 a 6 V; libreta y cierre seguro).
 * Sigue la misma ruta que las pruebas de integración (route.ts), en el mismo orden. No genera nota.
 */
import type { DemoDirectorF19, DemoStepF19 } from './director';
import type { F19Notebook } from '../../../practices/practice-f19/notebook';
import type { F19Command } from '../../../simulation/f19-world/commands';
import type { EyeTargetF19 } from '../../../engine/f19/F19Lab3D';
import { COMP_IDS, TIP_IDS, type CompId, type MeterId, type TipId } from '../../../simulation/f19-world/types';
import { pointXY, traySocket } from '../../../simulation/f19-world/geometry';
import { HOT_CLOSE_F19 } from '../../../simulation/f19-world/world';
import { fillNotebookF19 } from '../../../practices/practice-f19/notebook-fill';
import { CIRCUIT_F19, INSPECT_F19, emptyRouteIdsF19 } from '../../../practices/practice-f19/route';
import { ROUTE_F19 } from '../../../practices/practice-f19';
import { useF19 } from '../store';

export interface DemoUiHooksF19 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F19Notebook) => void): void;
}

const meterObj = (m: MeterId) => (m === 'm1' ? 'mm1' : 'mm2');

export function buildDemoScriptF19(ui: DemoUiHooksF19): DemoStepF19[] {
  const ids = emptyRouteIdsF19();
  const D = (d: DemoDirectorF19, c: F19Command) => d.dispatch(c);
  const lens = (target: string | null) => useF19.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO. */
  const worldUntil = async (d: DemoDirectorF19, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF19, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (de frente, a la altura de la pantalla) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF19, target: EyeTargetF19) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(3);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF19, id: string, c: F19Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  /** Lleva una punta (cable de la fuente o del multímetro, o puente) a un agujero, borne o pinza; null: la suelta. */
  const plug = async (d: DemoDirectorF19, tip: TipId, at: string | null) => {
    await d.press(tip.startsWith('j') ? 'jumpers' : 'leads', undefined, 0.15);
    const p = at ? pointXY(at) : null;
    if (p) await d.press(null, { x: p.x, y: p.y, z: p.z + 2 }, 0.25);
    D(d, { type: 'plug', tip, at });
    d.endPress();
  };

  const dial = (d: DemoDirectorF19, m: MeterId, pos: Extract<F19Command, { type: 'setDial' }>['pos']) => tap(d, meterObj(m), { type: 'setDial', meter: m, pos }, 0.25);

  /** Lee el multímetro de frente (sin paralaje) y muestra su pantalla. */
  const read = async (d: DemoDirectorF19, m: MeterId) => {
    await eyeLevel(d, meterObj(m));
    const id = d.c.readMeter(m)?.id ?? '';
    lens(null);
    return id;
  };

  /** La fuente sube o baja a pasos (como girar la perilla). */
  const voltage = async (d: DemoDirectorF19, v: number) => {
    await d.press('ps01', undefined, 0.15);
    await d.steps01(d.w.supply.vSet, v, 0.5, (x) => void D(d, { type: 'setVoltage', v: Math.round(x * 100) / 100 }), 0.05);
    D(d, { type: 'setVoltage', v });
    d.endPress();
  };

  const powerOff = async (d: DemoDirectorF19) => {
    if (d.w.supply.out) await tap(d, 'ps01', { type: 'supplyOutput', on: false });
    await voltage(d, 0);
  };

  const coolDown = async (d: DemoDirectorF19, maxC = HOT_CLOSE_F19 - 3, limitS = 120) => {
    const hot = () => COMP_IDS.some((c) => d.w.comps[c].tC > maxC);
    if (hot()) await d.fast(6, () => worldUntil(d, () => !hot(), limitS));
  };

  const calibrate = async (d: DemoDirectorF19, m: MeterId) => {
    await dial(d, m, 'V2');
    await tap(d, meterObj(m), { type: 'setMeterRate', meter: m, rate: 'fast' }, 0.2);
    await plug(d, `${m}R`, 'REF+');
    await plug(d, `${m}K`, 'REF-');
    await worldWait(d, 0.5);
    await tap(d, meterObj(m), { type: 'calibrateMeter', meter: m }, 0.4);
    await plug(d, `${m}R`, null);
    await plug(d, `${m}K`, null);
  };

  const sweep = async (d: DemoDirectorF19, volts: readonly number[], out: { v: string[]; i: string[] }, settleS: number) => {
    await voltage(d, volts[0]);
    if (!d.w.supply.out) await tap(d, 'ps01', { type: 'supplyOutput', on: true });
    for (const v of volts) {
      d.station('B');
      await voltage(d, v);
      await worldWait(d, settleS);
      out.v.push(await read(d, 'm1'));
      out.i.push(await read(d, 'm2'));
    }
  };

  const swap = async (d: DemoDirectorF19, from: CompId, to: CompId) => {
    await powerOff(d);
    if (d.w.thermo.clip) await tap(d, 'thermo01', { type: 'clipThermo', comp: null });
    await coolDown(d, 65);
    d.station('E');
    await tap(d, from, { type: 'remove', comp: from }, 0.4);
    await tap(d, to, { type: 'insert', comp: to, a: ROUTE_F19.legs.a, b: ROUTE_F19.legs.b }, 0.5);
    await d.wait(0.6);
  };

  return [
    {
      part: 'E', key: 'ppe',
      run: async (d) => {
        d.station('F');
        for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) D(d, { type: 'equipPpe', item, on: true });
        D(d, { type: 'startWork' });
        await d.wait(1.2);
      },
    },
    {
      part: 'E', key: 'inspect',
      run: async (d) => {
        d.station('F');
        await d.wait(0.8);
        for (const id of INSPECT_F19) {
          await d.press(id, undefined, 0.2);
          D(d, { type: 'inspect', target: id });
        }
        d.endPress();
      },
    },
    {
      part: 'E', key: 'mount',
      run: async (d) => {
        d.station('B');
        await powerOff(d);
        d.station('A');
        await tap(d, 'board01', { type: 'secureBoard', on: true }, 0.5);
        d.station('B');
        await tap(d, 'ps01', { type: 'tiltSupply', on: false });
        await d.press('ps01', undefined, 0.2);
        await d.steps01(d.w.supply.iLim, 0.5, 0.05, (a) => void D(d, { type: 'setCurrentLimit', a: Math.round(a * 100) / 100 }), 0.06);
        D(d, { type: 'setCurrentLimit', a: 0.5 });
        d.endPress();
        for (const t of TIP_IDS) if (d.w.tips[t]) await plug(d, t, null);
        await coolDown(d);
        for (const c of COMP_IDS) if (d.w.comps[c].at) await tap(d, c, { type: 'remove', comp: c });
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        d.station('A');
        await tap(d, 'thermo01', { type: 'thermoPower', on: true });
        await tap(d, 'thermo01', { type: 'clipThermo', comp: null }, 0.2);
      },
    },
    {
      part: 'D', key: 'calib',
      run: async (d) => {
        d.station('D');
        await d.wait(0.6);
        for (const m of ['m1', 'm2'] as const) await calibrate(d, m);
      },
    },
    {
      part: 'A', key: 'examine',
      run: async (d) => {
        const C = CIRCUIT_F19;
        d.station('E');
        await dial(d, 'm1', 'Ω200');
        await plug(d, 'm1R', C.strip[0]);
        await plug(d, 'm1K', C.strip[1]);
        await worldWait(d, 0.3);
        await tap(d, 'mm1', { type: 'meterRel', meter: 'm1' });
        await worldWait(d, ROUTE_F19.settleS);
        ids.cont = await read(d, 'm1');
        d.station('E');
        await plug(d, 'm1R', C.bus[0]);
        await plug(d, 'm1K', C.bus[1]);
        await worldWait(d, ROUTE_F19.settleS);
        ids.bus = await read(d, 'm1');
        d.station('C');
        for (const c of COMP_IDS) {
          if (d.w.comps[c].at) continue;
          d.station('C');
          await plug(d, 'm1R', traySocket(c, 'a'));
          await plug(d, 'm1K', traySocket(c, 'b'));
          await worldWait(d, ROUTE_F19.settleS);
          ids.r0[c] = await read(d, 'm1');
        }
        d.station('E');
        await plug(d, 'm1R', null);
        await plug(d, 'm1K', null);
        await dial(d, 'm2', 'mA200');
        await plug(d, 'm2R', C.idleA[0]);
        await plug(d, 'm2K', C.idleA[1]);
        await worldWait(d, 0.3);
        await tap(d, 'mm2', { type: 'meterRel', meter: 'm2' });
        await plug(d, 'm2R', null);
        await plug(d, 'm2K', null);
      },
    },
    {
      part: 'A', key: 'build',
      run: async (d) => {
        const C = CIRCUIT_F19;
        const L = ROUTE_F19.legs;
        const comp = ROUTE_F19.curve.comp;
        d.station('B');
        await powerOff(d);
        d.station('A');
        await plug(d, 'psP', C.psP);
        await plug(d, 'psN', C.psN);
        await dial(d, 'm2', 'mA200');
        await plug(d, 'm2R', C.m2R);
        await plug(d, 'm2K', C.m2K);
        d.station('E');
        await tap(d, comp, { type: 'insert', comp, a: L.a, b: L.b }, 0.5);
        await plug(d, 'j1a', C.j1a);
        await plug(d, 'j1b', C.j1b);
        await dial(d, 'm1', 'V20');
        await plug(d, 'm1R', C.m1R);
        await plug(d, 'm1K', C.m1K);
        d.station('A');
        await d.wait(1);
      },
    },
    {
      part: 'B', key: 'curve',
      run: async (d) => {
        const R = ROUTE_F19.curve;
        await sweep(d, R.volts, ids.curve, ROUTE_F19.settleS);
        d.station('E');
        await tap(d, 'thermo01', { type: 'clipThermo', comp: R.comp, spot: 'body' }, 0.5);
        await d.fast(6, () => worldWait(d, ROUTE_F19.heatS));
        await eyeLevel(d, 'thermo01');
        ids.temp = d.c.readTemperature()?.id ?? '';
        await d.wait(0.8);
        lens(null);
        await powerOff(d);
      },
    },
    {
      part: 'C', key: 'second',
      run: async (d) => {
        await swap(d, ROUTE_F19.curve.comp, ROUTE_F19.second.comp);
        await sweep(d, ROUTE_F19.second.volts, ids.second, ROUTE_F19.settleS);
        await powerOff(d);
      },
    },
    {
      part: 'C', key: 'lamp',
      run: async (d) => {
        await swap(d, ROUTE_F19.second.comp, 'lamp');
        await sweep(d, ROUTE_F19.lamp.volts, ids.lamp, ROUTE_F19.lampSettleS);
        d.station('E');
        await d.wait(1.2);
        await powerOff(d);
      },
    },
    {
      part: 'F', key: 'notebook',
      run: async (d) => {
        d.station('F');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF19(d.w, ids, nb);
        });
        for (const tab of ['setup', 'examine', 'curve', 'second', 'lamp', 'calc', 'analysis']) {
          ui.notebook(true, tab);
          await d.wait(1.2);
        }
        ui.notebook(false);
      },
    },
    {
      part: 'F', key: 'close',
      run: async (d) => {
        d.station('B');
        await powerOff(d);
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        d.station('A');
        if (d.w.thermo.clip) await tap(d, 'thermo01', { type: 'clipThermo', comp: null });
        await coolDown(d);
        await tap(d, 'thermo01', { type: 'thermoPower', on: false });
        d.station('D');
        await dial(d, 'm1', 'OFF');
        await dial(d, 'm2', 'OFF');
        await worldWait(d, 0.2);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
