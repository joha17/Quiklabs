/**
 * Guion de la demostración de F25: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; osciloscopio encendido, sonda de corriente en su zócalo con el cable enchufado y el cero sin
 * corriente; bobina de 0,30 H, resistor de 5 Ω y diodo de supresión; bobinado y resistor medidos con el óhmetro;
 * sonda diferencial sobre la bobina; tres ascensos con disparo, régimen y extinción por el contacto de descarga;
 * cambio a 10 Ω sin energía, ascenso y extinción; libreta y cierre seguro). Sigue la misma ruta que las pruebas de
 * integración (route.ts), en el mismo orden. No genera nota.
 */
import type { DemoDirectorF25, DemoStepF25 } from './director';
import type { F25Notebook } from '../../../practices/practice-f25/notebook';
import type { F25Command } from '../../../simulation/f25-world/commands';
import type { EyeTargetF25 } from '../../../engine/f25/F25Lab3D';
import { fillNotebookF25 } from '../../../practices/practice-f25/notebook-fill';
import { INSPECT_F25, emptyRouteIdsF25, routeAdivF25, routeVoltageF25 } from '../../../practices/practice-f25/route';
import { ROUTE_RL_F25 } from '../../../practices/practice-f25';
import { coilI } from '../../../simulation/f25-world/world';
import type { SlotId } from '../../../simulation/f25-world/types';
import { useF25 } from '../store';

export interface DemoUiHooksF25 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F25Notebook) => void): void;
}

export function buildDemoScriptF25(ui: DemoUiHooksF25): DemoStepF25[] {
  const ids = emptyRouteIdsF25();
  const D = (d: DemoDirectorF25, c: F25Command) => d.dispatch(c);
  const lens = (target: string | null) => useF25.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO. */
  const worldUntil = async (d: DemoDirectorF25, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF25, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (de frente y a la altura de la pantalla) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF25, target: EyeTargetF25) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(3);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF25, id: string, c: F25Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  /** Espera a que se estabilice el multímetro (tiempo del mundo). */
  const settle = async (d: DemoDirectorF25) => {
    await d.fast(3, () => worldUntil(d, () => d.w.timeS >= d.w.meter.settleUntil, 6));
    await worldWait(d, 0.2);
  };

  /** Espera a que termine el registro armado o en curso. */
  const waitRun = async (d: DemoDirectorF25, maxS: number) => {
    await d.fast(4, () => worldUntil(d, () => d.w.recording === null && !d.w.scope.armed, maxS));
  };

  /** Sin energía: descarga, fuente apagada, corriente en cero y conmutador abierto (como `deenergize` de la ruta). */
  const deenergize = async (d: DemoDirectorF25) => {
    d.station('C');
    if (d.w.sw.pos === 'charge' || Math.abs(coilI(d.w)) > 0) await tap(d, 'switch01', { type: 'setSwitch', pos: 'discharge' });
    d.station('A');
    await tap(d, 'supply01', { type: 'supplyPower', on: false });
    await d.fast(3, () => worldUntil(d, () => Math.abs(coilI(d.w)) <= 1e-3, 4));
    d.station('C');
    await tap(d, 'switch01', { type: 'setSwitch', pos: 'open' });
    if (d.w.safety.block) D(d, { type: 'acknowledge' });
  };

  /** Módulo en su zócalo y en el sentido correcto (como `seat` de la ruta). */
  const seat = async (d: DemoDirectorF25, id: string, slot: SlotId) => {
    const rev = slot === 'sense' ? d.w.senseReversed : slot === 'd' ? d.w.diodeReversed : false;
    if (d.w.slots[slot] === id && !rev) return;
    const cur = d.w.slots[slot];
    if (cur) await tap(d, cur, { type: 'placePart', id: cur, slot: null }, 0.5);
    await tap(d, id, { type: 'placePart', id, slot, reversed: false }, 0.6);
  };

  /** Óhmetro sobre la bobina o el resistor. */
  const ohm = async (d: DemoDirectorF25, at: 'L' | 'R') => {
    d.station('D');
    await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'ohm' });
    d.station('B');
    await tap(d, 'probes01', { type: 'placeProbes', at }, 0.5);
    await settle(d);
    await eyeLevel(d, 'dmm01');
    const r = d.c.readMeter()?.id ?? '';
    await d.wait(0.8);
    lens(null);
    return r;
  };

  const meterOff = async (d: DemoDirectorF25) => {
    d.station('D');
    await tap(d, 'probes01', { type: 'placeProbes', at: 'none' });
    await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'off' });
  };

  /** Un registro con disparo: armar, mover el conmutador y esperar la ventana completa. */
  const capture = async (d: DemoDirectorF25, trigger: 'rise' | 'fall', pos: 'charge' | 'discharge') => {
    d.station('E');
    await tap(d, 'scope01', { type: 'setTrigger', mode: trigger });
    await tap(d, 'scope01', { type: 'armScope' });
    await worldWait(d, 0.2);
    d.station('C');
    await d.wait(0.4);
    await tap(d, 'switch01', { type: 'setSwitch', pos }, 0.4);
    await waitRun(d, 10 * d.w.scope.tdiv + 1);
  };

  const readRise = async (d: DemoDirectorF25) => {
    await eyeLevel(d, 'scope01');
    lens('scope01');
    await d.wait(0.6);
    const win = 10 * d.w.scope.tdiv;
    const inf = d.c.readCursor('ch2', win);
    ids.inf.push(inf?.id ?? '');
    await d.wait(0.5);
    ids.cross.push(d.c.readCrossing('ch2', Math.round(0.632 * (inf?.value ?? 0) * 1000) / 1000)?.id ?? '');
    await d.wait(0.8);
  };

  const readDecay = async (d: DemoDirectorF25) => {
    await eyeLevel(d, 'scope01');
    lens('scope01');
    await d.wait(0.6);
    const i0 = d.c.readCursor('ch2', 0);
    ids.i0.push(i0?.id ?? '');
    await d.wait(0.5);
    ids.dCross.push(d.c.readCrossing('ch2', Math.round(0.368 * (i0?.value ?? 0) * 1000) / 1000)?.id ?? '');
    await d.wait(0.8);
    lens(null);
  };

  return [
    {
      part: 'F', key: 'ppe',
      run: async (d) => {
        d.station('F');
        for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) D(d, { type: 'equipPpe', item, on: true });
        D(d, { type: 'startWork' });
        await d.wait(1.2);
      },
    },
    {
      part: 'F', key: 'inspect',
      run: async (d) => {
        d.station('F');
        await d.wait(0.8);
        for (const id of INSPECT_F25) {
          await d.press(id, undefined, 0.2);
          D(d, { type: 'inspect', target: id });
        }
        d.endPress();
      },
    },
    {
      part: 'E', key: 'prepare',
      run: async (d) => {
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        await deenergize(d);
        d.station('E');
        await d.wait(0.6);
        await tap(d, 'scope01', { type: 'scopePower', on: true });
        d.station('B');
        await seat(d, 'cs01', 'sense');
        await tap(d, 'ch2c', { type: 'plugCurrent', on: true }, 0.5);
        d.station('E');
        await tap(d, 'scope01', { type: 'zeroProbe' }, 0.4);
      },
    },
    {
      part: 'B', key: 'design',
      run: async (d) => {
        d.station('B');
        await d.wait(0.6);
        await seat(d, 'l300', 'l');
        await seat(d, 'r5', 'rs');
        await seat(d, 'd01', 'd');
        ids.rL = await ohm(d, 'L');
        ids.r1 = await ohm(d, 'R');
        await meterOff(d);
      },
    },
    {
      part: 'E', key: 'connect',
      run: async (d) => {
        const R = ROUTE_RL_F25;
        d.station('B');
        await tap(d, 'ch1p', { type: 'setDiff', at: 'L', reversed: false }, 0.5);
        d.station('E');
        await tap(d, 'scope01', { type: 'setVdiv', v: R.vdiv });
        await tap(d, 'scope01', { type: 'setAdiv', a: routeAdivF25(d.w) });
        await tap(d, 'scope01', { type: 'setTdiv', s: R.tdiv });
        d.station('A');
        await tap(d, 'supply01', { type: 'setSupplyMode', mode: 'dc' });
        const V = routeVoltageF25(d.w);
        await d.press('supply01', undefined, 0.2);
        await d.steps01(d.w.supply.setV, V, 0.5, (v) => void D(d, { type: 'setSupplyV', v: Math.round(v * 10) / 10 }), 0.05);
        D(d, { type: 'setSupplyV', v: V });
        d.endPress();
        if (!d.w.probeCalibrated) {
          // Sonda sin certificar (S12): se calibra contra el amperímetro en serie con la corriente establecida.
          d.station('D');
          await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'A' });
          d.station('B');
          await tap(d, 'probes01', { type: 'placeProbes', at: 'series' }, 0.5);
          d.station('A');
          await tap(d, 'supply01', { type: 'supplyPower', on: true });
          d.station('C');
          await tap(d, 'switch01', { type: 'setSwitch', pos: 'charge' });
          await worldWait(d, 1);
          d.station('E');
          await tap(d, 'scope01', { type: 'calibrateProbe' });
          d.station('C');
          await tap(d, 'switch01', { type: 'setSwitch', pos: 'discharge' });
          await worldWait(d, 1);
          d.station('A');
          await tap(d, 'supply01', { type: 'supplyPower', on: false });
          d.station('C');
          await tap(d, 'switch01', { type: 'setSwitch', pos: 'open' });
          await meterOff(d);
        }
        d.station('A');
        await tap(d, 'supply01', { type: 'supplyPower', on: true }, 0.4);
      },
    },
    {
      part: 'C', key: 'rise',
      run: async (d) => {
        for (let k = 0; k < ROUTE_RL_F25.trials; k++) {
          await capture(d, 'rise', 'charge');
          await readRise(d);
          if (k === 0) {
            ids.vL = d.c.readCursor('ch1', 10 * d.w.scope.tdiv)?.id ?? '';
            await d.wait(0.8);
            lens(null);
            d.station('D');
            await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'V' });
            d.station('B');
            await tap(d, 'probes01', { type: 'placeProbes', at: 'R' }, 0.5);
            await settle(d);
            await eyeLevel(d, 'dmm01');
            ids.vR = d.c.readMeter()?.id ?? '';
            await d.wait(0.8);
            lens(null);
            await meterOff(d);
            await capture(d, 'fall', 'discharge');
            await readDecay(d);
          } else {
            lens(null);
            d.station('C');
            await tap(d, 'switch01', { type: 'setSwitch', pos: 'discharge' });
          }
          await worldWait(d, 0.5);
        }
      },
    },
    {
      part: 'C', key: 'second',
      run: async (d) => {
        await deenergize(d);
        d.station('B');
        await seat(d, 'r10', 'rs');
        ids.r2 = await ohm(d, 'R');
        await meterOff(d);
        d.station('E');
        await tap(d, 'scope01', { type: 'setTdiv', s: ROUTE_RL_F25.tdivShort });
        d.station('A');
        await tap(d, 'supply01', { type: 'supplyPower', on: true });
        await capture(d, 'rise', 'charge');
        await capture(d, 'fall', 'discharge');
        await readDecay(d);
      },
    },
    {
      part: 'F', key: 'notebook',
      run: async (d) => {
        d.station('F');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF25(d.w, ids, nb);
        });
        for (const tab of ['setup', 'comp', 'rise', 'steady', 'decay', 'calc', 'analysis']) {
          ui.notebook(true, tab);
          await d.wait(1.2);
        }
        ui.notebook(false);
      },
    },
    {
      part: 'F', key: 'close',
      run: async (d) => {
        d.station('E');
        D(d, { type: 'stopScope' });
        await deenergize(d);
        await meterOff(d);
        await worldWait(d, 0.5);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
