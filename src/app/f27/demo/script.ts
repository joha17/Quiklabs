/**
 * Guion de la demostración de F27: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; masa del osciloscopio en GND, cable en IN y LCR compensado; R, L y C medidos con el LCR;
 * lazo puente–L–C–R montado con el generador apagado y las puntas en IN y N2; barrido de nueve frecuencias alrededor
 * de la f₀ predicha con tres repeticiones en f₀; timbre con la cuadrada de 50 Hz y cursores en tres picos; L y C
 * intercambiados tras descargar con la llave; libreta y cierre seguro). Sigue la ruta de las pruebas (route.ts) en el
 * MISMO orden y con los mismos valores. No genera nota.
 */
import type { DemoDirectorF27, DemoStepF27 } from './director';
import type { F27Notebook } from '../../../practices/practice-f27/notebook';
import type { F27Command } from '../../../simulation/f27-world/commands';
import type { SlotId } from '../../../simulation/f27-world/types';
import type { EyeTargetF27 } from '../../../engine/f27/F27Lab3D';
import { fillNotebookF27 } from '../../../practices/practice-f27/notebook-fill';
import { INSPECT_F27, emptyRouteIdsF27, predictedF0, ringPeaks, tdivFor, vdivAtLeast } from '../../../practices/practice-f27/route';
import { ROUTE_STEP_F27, ROUTE_SWEEP_F27 } from '../../../practices/practice-f27';
import { useF27 } from '../store';

export interface DemoUiHooksF27 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F27Notebook) => void): void;
}

export function buildDemoScriptF27(ui: DemoUiHooksF27): DemoStepF27[] {
  const ids = emptyRouteIdsF27();
  const D = (d: DemoDirectorF27, c: F27Command) => d.dispatch(c);
  const lens = (target: string | null) => useF27.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO (las esperas del director corren con la velocidad). */
  const worldUntil = async (d: DemoDirectorF27, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF27, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (de frente y a la altura de la pantalla) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF27, target: EyeTargetF27) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(3);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF27, id: string, c: F27Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  /** Espera a que termine el registro armado o en curso. */
  const waitRun = async (d: DemoDirectorF27, maxS: number) => {
    await d.fast(4, () => worldUntil(d, () => d.w.recording === null && !d.w.scope.armed, maxS));
  };

  /** Módulo al zócalo de prueba del LCR, lectura estable y de vuelta a la bandeja. */
  const lcrRead = async (d: DemoDirectorF27, id: string) => {
    await tap(d, id, { type: 'placePart', id, slot: 'lcr' }, 0.5);
    await d.fast(3, () => worldUntil(d, () => d.w.timeS >= d.w.lcr.settleUntil, 6));
    await worldWait(d, 0.1);
    await eyeLevel(d, 'lcr01');
    const r = d.c.readLcr()?.id ?? '';
    await d.wait(1);
    lens(null);
    d.station('E');
    await tap(d, id, { type: 'placePart', id, slot: null }, 0.3);
    return r;
  };

  /** Un registro a la frecuencia dada, con el régimen estacionario ya alcanzado (como `captureAt` de la ruta). */
  const captureAt = async (d: DemoDirectorF27, hz: number) => {
    D(d, { type: 'setGenFreq', hz });
    if (!d.w.gen.on) await tap(d, 'gen01', { type: 'genPower', on: true });
    D(d, { type: 'setTdiv', s: tdivFor(d.w, hz) });
    await worldWait(d, 0.3);
    D(d, { type: 'armScope' });
    await waitRun(d, 10 * d.w.scope.tdiv + 0.2);
  };

  /** Descarga controlada: generador apagado y la llave cerrando el lazo por 10 Ω (`dischargeRoute`). */
  const discharge = async (d: DemoDirectorF27) => {
    await tap(d, 'gen01', { type: 'genPower', on: false });
    await d.press('key01', undefined, 0.3);
    D(d, { type: 'dischargeKey', on: true });
    await worldWait(d, 0.3);
    D(d, { type: 'dischargeKey', on: false });
    d.endPress();
  };

  return [
    {
      part: 'A', key: 'safety',
      run: async (d) => {
        d.station('A');
        await d.wait(1.6);
        for (const id of INSPECT_F27) {
          d.lab.focusObject(id, 1);
          await d.wait(0.5);
          await tap(d, id, { type: 'inspect', target: id }, 0.4);
          await d.wait(0.4);
        }
        d.station('A');
        await d.wait(0.6);
      },
    },
    {
      part: 'A', key: 'prepare',
      run: async (d) => {
        d.station('B');
        await d.wait(1);
        if (d.w.gen.on) await tap(d, 'gen01', { type: 'genPower', on: false });
        await tap(d, 'gnd01', { type: 'setGround', at: 'GND' }, 0.6);
        if (d.w.lead !== 'IN') await tap(d, 'lead01', { type: 'setLead', row: 'IN' });
        d.station('E');
        await d.wait(1);
        await tap(d, 'lcr01', { type: 'zeroLcr' }, 0.5);
        await d.wait(0.6);
      },
    },
    {
      part: 'E', key: 'lcr',
      run: async (d) => {
        d.station('E');
        await d.wait(1);
        ids.r = await lcrRead(d, 'r100');
        ids.l = await lcrRead(d, 'l100m');
        ids.c = await lcrRead(d, 'c100n');
      },
    },
    {
      part: 'B', key: 'build',
      run: async (d) => {
        d.station('B');
        await d.wait(1);
        if (d.w.gen.on) await tap(d, 'gen01', { type: 'genPower', on: false });
        const want: Array<[SlotId, string]> = [['in', 'jw1'], ['s1', 'l100m'], ['s2', 'c100n'], ['s3', 'r100']];
        for (const [slot, part] of want) await tap(d, part, { type: 'placePart', id: part, slot, dropCm: 1 }, 0.6);
        await d.wait(0.4);
        await tap(d, 'ch1p', { type: 'setTip', ch: 'ch1', at: 'IN' }, 0.5);
        await tap(d, 'ch2p', { type: 'setTip', ch: 'ch2', at: 'N2' }, 0.5);
        await d.wait(0.6);
      },
    },
    {
      part: 'C', key: 'gen',
      run: async (d) => {
        d.station('C');
        await d.wait(1);
        await tap(d, 'gen01', { type: 'setGenMode', mode: 'sine' });
        await tap(d, 'gen01', { type: 'setGenAmp', vpp: ROUTE_SWEEP_F27.vpp });
        d.station('D');
        await d.wait(1);
        await tap(d, 'scope01', { type: 'setVdiv', ch: 'ch1', v: vdivAtLeast(d.w, ROUTE_SWEEP_F27.vdiv1) });
        await tap(d, 'scope01', { type: 'setVdiv', ch: 'ch2', v: vdivAtLeast(d.w, ROUTE_SWEEP_F27.vdiv2) });
        await tap(d, 'scope01', { type: 'setTrigger', mode: 'rise' });
      },
    },
    {
      part: 'D', key: 'sweep',
      run: async (d) => {
        const f0 = predictedF0(d.w, ids);
        d.note(d.hooks.t('f27.demo.notes.f0', { f0: Math.round(f0) }));
        await eyeLevel(d, 'scope01');
        lens('scope01');
        for (const k of ROUTE_SWEEP_F27.fractions) {
          await d.press('gen01', undefined, 0.2);
          d.endPress();
          await captureAt(d, Math.round(f0 * k));
          ids.f.push(d.c.measure('ch1', 'freq')?.id ?? '');
          ids.vin.push(d.c.measure('ch1', 'vpp')?.id ?? '');
          ids.vr.push(d.c.measure('ch2', 'vpp')?.id ?? '');
          ids.ph.push(d.c.measure('ch2', 'phase')?.id ?? '');
          await d.wait(0.9);
        }
        lens(null);
      },
    },
    {
      part: 'D', key: 'resonance',
      run: async (d) => {
        D(d, { type: 'setGenFreq', hz: Math.round(predictedF0(d.w, ids)) });
        await worldWait(d, 0.3);
        await eyeLevel(d, 'scope01');
        lens('scope01');
        for (let i = 0; i < 3; i++) {
          D(d, { type: 'armScope' });
          await waitRun(d, 10 * d.w.scope.tdiv + 0.2);
          ids.res.push(d.c.measure('ch2', 'vpp')?.id ?? '');
          await d.wait(0.8);
        }
        lens(null);
      },
    },
    {
      part: 'D', key: 'transient',
      run: async (d) => {
        const S = ROUTE_STEP_F27;
        d.station('C');
        await d.wait(0.8);
        await tap(d, 'gen01', { type: 'setGenMode', mode: 'square' });
        D(d, { type: 'setGenFreq', hz: S.hz });
        D(d, { type: 'setGenAmp', vpp: S.vpp });
        d.station('D');
        await d.wait(0.8);
        await tap(d, 'scope01', { type: 'setTdiv', s: S.tdiv });
        await tap(d, 'scope01', { type: 'setVdiv', ch: 'ch2', v: vdivAtLeast(d.w, S.vdiv) });
        if (!d.w.gen.on) await tap(d, 'gen01', { type: 'genPower', on: true });
        await worldWait(d, 0.2);
        D(d, { type: 'armScope' });
        await waitRun(d, 1);
        await eyeLevel(d, 'scope01');
        lens('scope01');
        await d.wait(1);
        for (const t of ringPeaks(d.w)) {
          ids.peaks.push(d.c.readCursor('ch2', t)?.id ?? '');
          await d.wait(0.7);
        }
        await d.wait(0.6);
        lens(null);
      },
    },
    {
      part: 'B', key: 'swap',
      run: async (d) => {
        d.station('B');
        await d.wait(1);
        await discharge(d);
        await tap(d, 'l100m', { type: 'placePart', id: 'l100m', slot: null, dropCm: 1 });
        await tap(d, 'c100n', { type: 'placePart', id: 'c100n', slot: null, dropCm: 1 });
        await tap(d, 'c100n', { type: 'placePart', id: 'c100n', slot: 's1', dropCm: 1 }, 0.5);
        await tap(d, 'l100m', { type: 'placePart', id: 'l100m', slot: 's2', dropCm: 1 }, 0.5);
        D(d, { type: 'setGenMode', mode: 'sine' });
        D(d, { type: 'setGenAmp', vpp: ROUTE_SWEEP_F27.vpp });
        D(d, { type: 'setVdiv', ch: 'ch2', v: vdivAtLeast(d.w, ROUTE_SWEEP_F27.vdiv2) });
        await captureAt(d, Math.round(predictedF0(d.w, ids)));
        await eyeLevel(d, 'scope01');
        lens('scope01');
        ids.swap = d.c.measure('ch2', 'vpp')?.id ?? '';
        await d.wait(1.2);
        lens(null);
      },
    },
    {
      part: 'F', key: 'notebook',
      run: async (d) => {
        d.station('F');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF27(d.w, ids, nb);
        });
        for (const tab of ['setup', 'comp', 'sweep', 'resonance', 'transient', 'calc', 'analysis']) {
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
        if (d.w.recording !== null || d.w.scope.armed) D(d, { type: 'stopScope' });
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        await discharge(d);
        await tap(d, 'leads01', { type: 'placeLeads', at: 'none' });
        await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'off' });
        await worldWait(d, 0.3);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
