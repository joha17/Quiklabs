/**
 * Guion de la demostración de F26: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; osciloscopio encendido con la masa en GND, pinza de corriente en cero y puntas del multímetro
 * anuladas; capacitor de 100 µF y bobina de 100 mH montados, C, L y R medidos con el multímetro LCR y el capacitor
 * comprobado descargado; punta del CH1 en C y pinza en la rama de la bobina; carga a 5 V y tres ensayos: 100 µF con
 * 100 mH, 47 µF con 100 mH y 100 µF con 220 mH, con los cuatro picos y el cuarto de período del primero; libreta y
 * cierre seguro). Usa la misma ruta que las pruebas de integración (route.ts), en el mismo orden. No genera nota.
 */
import type { DemoDirectorF26, DemoStepF26 } from './director';
import type { F26Notebook } from '../../../practices/practice-f26/notebook';
import type { F26Command } from '../../../simulation/f26-world/commands';
import type { EyeTargetF26 } from '../../../engine/f26/F26Lab3D';
import { fillNotebookF26 } from '../../../practices/practice-f26/notebook-fill';
import { INSPECT_F26, emptyRouteIdsF26, routeScaleF26 } from '../../../practices/practice-f26/route';
import { ROUTE_F26 } from '../../../practices/practice-f26';
import { useF26 } from '../store';

export interface DemoUiHooksF26 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F26Notebook) => void): void;
}

export function buildDemoScriptF26(ui: DemoUiHooksF26): DemoStepF26[] {
  const ids = emptyRouteIdsF26();
  const D = (d: DemoDirectorF26, c: F26Command) => d.dispatch(c);
  const lens = (target: string | null) => useF26.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO. */
  const worldUntil = async (d: DemoDirectorF26, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF26, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (de frente y a la altura de la pantalla) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF26, target: EyeTargetF26) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(3);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF26, id: string, c: F26Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  /** Espera a que se estabilice el multímetro (tiempo del mundo). */
  const settle = async (d: DemoDirectorF26) => {
    await d.fast(3, () => worldUntil(d, () => d.w.timeS >= d.w.meter.settleUntil, 6));
    await worldWait(d, 0.2);
  };

  /** Espera a que termine el registro armado o en curso. */
  const waitRun = async (d: DemoDirectorF26, maxS: number) => {
    await d.fast(2, () => worldUntil(d, () => d.w.recording === null && !d.w.scope.armed, maxS));
  };

  /** Lectura del multímetro en un modo y un punto, ya estabilizada. */
  const meter = async (d: DemoDirectorF26, mode: 'V' | 'ohm' | 'C' | 'L', at: 'C' | 'L') => {
    d.station('B');
    await tap(d, 'dmm01', { type: 'setMeterMode', mode });
    await tap(d, 'probes01', { type: 'placeProbes', at }, 0.5);
    await settle(d);
    await eyeLevel(d, 'dmm01');
    const r = d.c.readMeter()?.id ?? '';
    await d.wait(0.8);
    lens(null);
    return r;
  };

  /** Barrera de descarga apretada medio segundo. */
  const discharge = async (d: DemoDirectorF26) => {
    d.station('A');
    await d.press('switch01', undefined, 0.2);
    D(d, { type: 'dischargeKey', on: true });
    await worldWait(d, 0.5);
    D(d, { type: 'dischargeKey', on: false });
    d.endPress();
  };

  /** Monta el capacitor (con presillas) y la bobina (atornillada), quitando lo que sobre. */
  const mount = async (d: DemoDirectorF26, cap: string, ind: string) => {
    await discharge(d);
    d.station('B');
    await d.wait(0.6);
    if (d.w.slots.cp) await tap(d, d.w.slots.cp, { type: 'placePart', id: d.w.slots.cp, slot: null }, 0.5);
    if (d.w.slots.c !== cap) {
      await tap(d, 'board01', { type: 'setClips', on: false });
      if (d.w.slots.c) await tap(d, d.w.slots.c, { type: 'placePart', id: d.w.slots.c, slot: null }, 0.5);
      if (Math.abs(d.w.caps[cap]?.v ?? 0) > d.w.params.safeV) await tap(d, cap, { type: 'touchCap', id: cap });
      await tap(d, cap, { type: 'placePart', id: cap, slot: 'c', reversed: false }, 0.6);
    }
    await tap(d, 'board01', { type: 'setClips', on: true });
    if (d.w.slots.l !== ind) {
      await tap(d, 'board01', { type: 'setScrews', on: false });
      if (d.w.slots.l) await tap(d, d.w.slots.l, { type: 'placePart', id: d.w.slots.l, slot: null }, 0.5);
      await tap(d, ind, { type: 'placePart', id: ind, slot: 'l' }, 0.6);
    }
    await tap(d, 'board01', { type: 'setScrews', on: true });
  };

  /** Carga a través de 220 Ω; en el primer ensayo, V₀ con el voltímetro. */
  const charge = async (d: DemoDirectorF26, first: boolean) => {
    d.station('A');
    await tap(d, 'supply01', { type: 'supplyPower', on: true }, 0.4);
    d.station('C');
    await d.wait(0.4);
    await tap(d, 'switch01', { type: 'setS1', on: true }, 0.4);
    await worldWait(d, 0.5);
    if (first) {
      ids.v0 = await meter(d, 'V', 'C');
      d.station('B');
      await tap(d, 'probes01', { type: 'placeProbes', at: 'none' });
      await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'off' });
    }
    d.station('C');
    await tap(d, 'switch01', { type: 'setS1', on: false }, 0.4);
  };

  /** Un ensayo: armar, cerrar S2, esperar la ventana y leer en la pantalla. */
  const trial = async (d: DemoDirectorF26, k: number) => {
    const t = ROUTE_F26.trials[k];
    d.station('D');
    await d.wait(0.5);
    await tap(d, 'scope01', { type: 'setTdiv', s: t.tdiv });
    await tap(d, 'scope01', { type: 'armScope' });
    await worldWait(d, 0.1);
    d.station('C');
    await d.wait(0.6);
    await tap(d, 'switch01', { type: 'setS2', on: true }, 0.4);
    await waitRun(d, 10 * t.tdiv + 1);
    await eyeLevel(d, 'scope01');
    lens('scope01');
    await d.wait(0.8);
    const T = d.c.readPeriod('ch1', t.cycles);
    await d.wait(0.6);
    const vpk = d.c.readPeak('ch1', 1);
    await d.wait(0.6);
    ids.trials.push({ T: T?.id ?? '', vpk: vpk?.id ?? '', ipk: d.c.readPeak('ch2', 1)?.id ?? '' });
    await d.wait(0.6);
    if (k === 0) {
      ids.decay.push(vpk?.id ?? '');
      for (let n = 2; n <= 4; n++) {
        ids.decay.push(d.c.readPeak('ch1', n)?.id ?? '');
        await d.wait(0.5);
      }
      const tp = vpk?.id ? (d.w.readings[vpk.id]?.aux ?? 0) : 0;
      const tq = tp + (T?.value ?? 0) / 4;
      ids.qv = d.c.readCursor('ch1', tq)?.id ?? '';
      await d.wait(0.5);
      ids.qi = d.c.readCursor('ch2', tq)?.id ?? '';
      await d.wait(0.8);
      lens('energy');
      d.station('E');
      await d.wait(2.5);
    }
    lens(null);
    await worldWait(d, 1);
    d.station('C');
    await tap(d, 'switch01', { type: 'setS2', on: false }, 0.4);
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
        for (const id of INSPECT_F26) {
          await d.press(id, undefined, 0.2);
          D(d, { type: 'inspect', target: id });
        }
        d.endPress();
      },
    },
    {
      part: 'D', key: 'prepare',
      run: async (d) => {
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        d.station('A');
        await d.wait(0.8);
        if (d.w.supply.on) await tap(d, 'supply01', { type: 'supplyPower', on: false });
        if (d.w.sw.s1) await tap(d, 'switch01', { type: 'setS1', on: false });
        if (d.w.sw.s2) {
          await worldWait(d, 1);
          await tap(d, 'switch01', { type: 'setS2', on: false });
        }
        d.station('D');
        await d.wait(0.8);
        await tap(d, 'scope01', { type: 'scopePower', on: true });
        await tap(d, 'gnd01', { type: 'setGround', at: 'GND' }, 0.5);
        if (d.w.clamp.at !== 'none') await tap(d, 'clamp01', { type: 'placeClamp', at: 'none' });
        if (d.w.clamp.dir !== 1) await tap(d, 'clamp01', { type: 'flipClamp' });
        await tap(d, 'clamp01', { type: 'zeroClamp' }, 0.4);
        d.station('B');
        await d.wait(0.6);
        await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'ohm' });
        await tap(d, 'probes01', { type: 'placeProbes', at: 'short' }, 0.5);
        await settle(d);
        await tap(d, 'dmm01', { type: 'nullMeter' }, 0.4);
        await tap(d, 'probes01', { type: 'placeProbes', at: 'none' });
      },
    },
    {
      part: 'B', key: 'verify',
      run: async (d) => {
        const t0 = ROUTE_F26.trials[0];
        await mount(d, t0.cap, t0.ind);
        ids.c = await meter(d, 'C', 'C');
        ids.l = await meter(d, 'L', 'L');
        ids.r = await meter(d, 'ohm', 'L');
        await discharge(d);
        await meter(d, 'V', 'C');
        d.station('B');
        await tap(d, 'probes01', { type: 'placeProbes', at: 'none' });
      },
    },
    {
      part: 'D', key: 'build',
      run: async (d) => {
        const { vdiv1, V } = routeScaleF26(d.w);
        d.station('B');
        await d.wait(0.6);
        await tap(d, 'ch1p', { type: 'setTip', at: 'C' }, 0.5);
        await tap(d, 'clamp01', { type: 'placeClamp', at: 'L' }, 0.5);
        d.station('D');
        await d.wait(0.6);
        await tap(d, 'scope01', { type: 'setVdiv', ch: 'ch1', v: vdiv1 });
        await tap(d, 'scope01', { type: 'setVdiv', ch: 'ch2', v: ROUTE_F26.vdiv2 });
        await tap(d, 'scope01', { type: 'setTdiv', s: ROUTE_F26.trials[0].tdiv });
        await tap(d, 'scope01', { type: 'setTrigger', mode: 'fall' });
        await tap(d, 'scope01', { type: 'setTrigLevel', v: 0.8 * V });
        d.station('A');
        await d.press('supply01', undefined, 0.2);
        await d.steps01(d.w.supply.setV, V, 0.5, (v) => void D(d, { type: 'setSupplyV', v: Math.round(v * 10) / 10 }), 0.05);
        D(d, { type: 'setSupplyV', v: V });
        d.endPress();
      },
    },
    {
      part: 'C', key: 'trial1',
      run: async (d) => {
        await charge(d, true);
        await trial(d, 0);
      },
    },
    {
      part: 'C', key: 'trial2',
      run: async (d) => {
        const t = ROUTE_F26.trials[1];
        d.station('A');
        await tap(d, 'supply01', { type: 'supplyPower', on: false });
        await mount(d, t.cap, t.ind);
        await charge(d, false);
        await trial(d, 1);
      },
    },
    {
      part: 'C', key: 'trial3',
      run: async (d) => {
        const t = ROUTE_F26.trials[2];
        d.station('A');
        await tap(d, 'supply01', { type: 'supplyPower', on: false });
        await mount(d, t.cap, t.ind);
        await charge(d, false);
        await trial(d, 2);
      },
    },
    {
      part: 'F', key: 'notebook',
      run: async (d) => {
        d.station('F');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF26(d.w, ids, nb);
        });
        for (const tab of ['setup', 'comp', 'trials', 'energy', 'calc', 'analysis']) {
          ui.notebook(true, tab);
          await d.wait(1.2);
        }
        ui.notebook(false);
      },
    },
    {
      part: 'A', key: 'close',
      run: async (d) => {
        d.station('A');
        if (d.w.recording !== null || d.w.scope.armed) D(d, { type: 'stopScope' });
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        await tap(d, 'supply01', { type: 'supplyPower', on: false });
        if (d.w.sw.s1) await tap(d, 'switch01', { type: 'setS1', on: false });
        if (d.w.sw.s2) {
          await worldWait(d, 1);
          await tap(d, 'switch01', { type: 'setS2', on: false });
        }
        await discharge(d);
        d.station('B');
        await tap(d, 'probes01', { type: 'placeProbes', at: 'none' });
        await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'off' });
        await worldWait(d, 0.5);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
