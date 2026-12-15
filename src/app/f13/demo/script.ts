/**
 * Guion de la demostración de F13: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; bases aseguradas, resorte con pestillo, gato, protección; detector conectado en el rango de
 * 1,2 m a 50 Hz, cero con la placa a 25 cm y escala a 50 cm; masas en la balanza tarada; equilibrio con 1, 2 y 3
 * discos; oscilaciones pequeñas soltando la masa quieta, registro y dos crestas; registro con la aleta; péndulo de
 * 1,00 m y 0,50 m a 5° y 60° con la regla y el transportador leídos de frente y la fotopuerta en el centro del balín;
 * libreta y cierre). Usa la misma ruta que las pruebas de integración (route.ts), en el mismo orden y con la cámara
 * donde corresponde. No genera nota.
 */
import type { DemoDirectorF13, DemoStepF13 } from './director';
import type { F13Notebook } from '../../../practices/practice-f13/notebook';
import type { F13Command } from '../../../simulation/f13-world/commands';
import type { EyeTargetF13 } from '../../../engine/f13/F13Lab3D';
import { fillNotebookF13 } from '../../../practices/practice-f13/notebook-fill';
import { INSPECT_F13, emptyRouteIdsF13 } from '../../../practices/practice-f13/route';
import { ROUTE_DISKS_F13, ROUTE_PENDULUM_F13, ROUTE_RUN_F13 } from '../../../practices/practice-f13';
import { SF13, bobZF13, springMovingF13, swingingF13, xEqF13 } from '../../../simulation/f13-world/world';
import { GEOF13 } from '../../../simulation/f13-world/geometry';
import { bobRoom } from '../../../engine/f13/layout';
import { useF13 } from '../store';

export interface DemoUiHooksF13 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F13Notebook) => void): void;
}

export function buildDemoScriptF13(ui: DemoUiHooksF13): DemoStepF13[] {
  const ids = emptyRouteIdsF13();
  const D = (d: DemoDirectorF13, c: F13Command) => d.dispatch(c);
  const lens = (target: string | null) => useF13.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO. */
  const worldUntil = async (d: DemoDirectorF13, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF13, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (de frente y a la altura de la marca) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF13, target: EyeTargetF13) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(1);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF13, id: string, c: F13Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  /** Detiene la masa y espera que el detector se estabilice (tiempo del mundo). */
  const settle = async (d: DemoDirectorF13) => {
    if (springMovingF13(d.w)) await tap(d, 'hanger01', { type: 'stopMass' });
    await d.fast(3, () => worldUntil(d, () => d.w.timeS >= d.w.sensor.settleUntil, 5));
    await worldWait(d, 0.2);
  };

  const setDisks = async (d: DemoDirectorF13, n: number) => {
    if (springMovingF13(d.w)) await tap(d, 'hanger01', { type: 'stopMass' });
    if (d.w.spring.vane) await tap(d, 'vane01', { type: 'fitVane', on: false });
    for (let i = 0; i < 6 && d.w.spring.disks < n; i++) await tap(d, 'rack01', { type: 'addDisk', offsetCm: 0 }, 0.35);
    for (let i = 0; i < 6 && d.w.spring.disks > n; i++) await tap(d, 'hanger01', { type: 'removeDisk' }, 0.35);
    if (d.w.spring.disks > 0 && Math.abs(d.w.spring.offsetCm) > 0) await tap(d, 'hanger01', { type: 'centerLoad' });
  };

  /** La mano baja el portamasas a pasos, lo suelta quieto, registra y lee dos crestas en la pantalla. */
  const recordRun = async (d: DemoDirectorF13, crestB: number): Promise<[string, string]> => {
    const hb = () => ({ x: GEOF13.axisX, y: GEOF13.axisY - 3, z: GEOF13.hookZ - GEOF13.L0 - d.w.spring.x * 100 - GEOF13.hangerLen });
    await d.press('hanger01', hb(), 0.3);
    await d.steps01(0, ROUTE_RUN_F13.pullCm, 0.5, (v) => {
      D(d, { type: 'pullMass', dzCm: Math.round(v * 10) / 10 });
      void d.press(null, hb(), 0);
    }, 0.06);
    await d.wait(0.4);
    D(d, { type: 'releaseMass', vCmS: 0 });
    d.endPress();
    await worldWait(d, ROUTE_RUN_F13.waitS);
    D(d, { type: 'startRecording' });
    await d.press('logger01', undefined, 0.2);
    d.endPress();
    await worldWait(d, ROUTE_RUN_F13.recordS);
    await tap(d, 'logger01', { type: 'stopRecording' }, 0.2);
    lens('logger01');
    await d.wait(0.6);
    const a = d.c.readCrest(ROUTE_RUN_F13.crestA)?.id ?? '';
    await d.wait(0.5);
    const b = d.c.readCrest(crestB)?.id ?? '';
    await d.wait(0.6);
    lens(null);
    await tap(d, 'hanger01', { type: 'stopMass' });
    return [a, b];
  };

  return [
    {
      part: 'A', key: 'ppe',
      run: async (d) => {
        d.station('A');
        for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) D(d, { type: 'equipPpe', item, on: true });
        D(d, { type: 'startWork' });
        await d.wait(1.2);
      },
    },
    {
      part: 'A', key: 'inspect',
      run: async (d) => {
        d.station('F');
        await d.wait(0.8);
        for (const id of INSPECT_F13) {
          await d.press(id, undefined, 0.2);
          D(d, { type: 'inspect', target: id });
        }
        d.endPress();
      },
    },
    {
      part: 'A', key: 'mount',
      run: async (d) => {
        d.station('A');
        await d.wait(1);
        if (swingingF13(d.w)) await tap(d, 'bob01', { type: 'stopBob' });
        await tap(d, 'stand01', { type: 'secureBase', stand: 'spring', on: true });
        await tap(d, 'pstand01', { type: 'secureBase', stand: 'pendulum', on: true });
        await tap(d, 'spring01', { type: 'hangSpring', on: true });
        await tap(d, 'stand01', { type: 'latchHook', on: true }, 0.5);
        if (springMovingF13(d.w)) await tap(d, 'hanger01', { type: 'stopMass' });
        d.station('B');
        await d.wait(1);
        await tap(d, 'jack01', { type: 'setJack', cm: 0 });
        await tap(d, 'sensor01', { type: 'tiltSensor', deg: 0 });
        await tap(d, 'guard01', { type: 'setGuard', pos: 'ring' }, 0.5);
      },
    },
    {
      part: 'B', key: 'sensor',
      run: async (d) => {
        await tap(d, 'logger01', { type: 'connectSensor', on: true });
        await tap(d, 'logger01', { type: 'setRange', idx: 1 });
        await tap(d, 'logger01', { type: 'setRate', hz: 50 });
        await tap(d, 'ref01', { type: 'placeReference', pos: 'near' }, 0.5);
        await settle(d);
        await tap(d, 'logger01', { type: 'zeroSensor' });
        await tap(d, 'ref01', { type: 'placeReference', pos: 'far' }, 0.5);
        await worldWait(d, 0.2);
        await tap(d, 'logger01', { type: 'calibrateSensor' });
        await tap(d, 'ref01', { type: 'placeReference', pos: 'aside' }, 0.5);
      },
    },
    {
      part: 'C', key: 'masses',
      run: async (d) => {
        d.station('D');
        await d.wait(1);
        if (d.w.spring.hanger) {
          await setDisks(d, 0);
          await tap(d, 'hanger01', { type: 'attachHanger', on: false });
        }
        if (d.w.balance.item) await tap(d, 'balance01', { type: 'placeOnBalance', item: null });
        await tap(d, 'balance01', { type: 'tareBalance' });
        await tap(d, 'hanger01', { type: 'placeOnBalance', item: 'hanger' }, 0.5);
        await eyeLevel(d, 'balance01');
        ids.mH = d.c.readBalance()?.id ?? '';
        await d.wait(0.6);
        await tap(d, 'balance01', { type: 'placeOnBalance', item: null });
        await tap(d, 'rack01', { type: 'placeOnBalance', item: 'disks' }, 0.5);
        ids.m4 = d.c.readBalance()?.id ?? '';
        await d.wait(0.6);
        lens(null);
        await tap(d, 'balance01', { type: 'placeOnBalance', item: null });
      },
    },
    {
      part: 'C', key: 'equilibrium',
      run: async (d) => {
        d.station('A');
        await d.wait(0.8);
        await tap(d, 'hanger01', { type: 'attachHanger', on: true }, 0.5);
        for (const n of ROUTE_DISKS_F13) {
          await setDisks(d, n);
          await settle(d);
          await d.press('logger01', undefined, 0.3);
          ids.eq.push(d.c.readEquilibrium()?.id ?? '');
          d.endPress();
          await d.wait(0.6);
        }
        lens(null);
      },
    },
    {
      part: 'D', key: 'oscillation',
      run: async (d) => {
        for (const n of ROUTE_DISKS_F13) {
          await setDisks(d, n);
          await settle(d);
          const [a, b] = await recordRun(d, ROUTE_RUN_F13.crestB);
          ids.ca.push(a);
          ids.cb.push(b);
        }
      },
    },
    {
      part: 'D', key: 'damped',
      run: async (d) => {
        await tap(d, 'vane01', { type: 'fitVane', on: true }, 0.5);
        const [a, b] = await recordRun(d, 6);
        ids.vane.push(a, b);
        await tap(d, 'vane01', { type: 'fitVane', on: false });
        // Antes del péndulo, la masa queda quieta en su equilibrio.
        if (Math.abs(d.w.spring.x - xEqF13(d.w)) > 1e-3) await tap(d, 'hanger01', { type: 'stopMass' });
      },
    },
    {
      part: 'E', key: 'pendulum',
      run: async (d) => {
        d.station('C');
        await d.wait(1.2);
        if (swingingF13(d.w)) await tap(d, 'bob01', { type: 'stopBob' });
        await tap(d, 'logger01', { type: 'connectGate', on: true });
        const lateral = d.w.scenarios.includes(SF13.MISALIGNED) ? -1.5 : 0;
        for (const row of ROUTE_PENDULUM_F13) {
          if (swingingF13(d.w)) await tap(d, 'bob01', { type: 'stopBob' });
          d.station('C');
          await d.wait(0.8);
          if (Math.abs(d.w.pendulum.L * 100 - row.cm) > 0.05) {
            await d.press('pivot01', undefined, 0.2);
            await d.steps01(d.w.pendulum.L * 100, row.cm, 2, (v) => void D(d, { type: 'setLength', cm: Math.round(v * 10) / 10 }), 0.03);
            d.endPress();
          }
          await d.press('gate01', undefined, 0.2);
          await d.steps01(d.w.gate.z, Math.round(bobZF13(d.w) * 10) / 10, 2, (v) => void D(d, { type: 'setGateHeight', cm: Math.round(v * 10) / 10 }), 0.03);
          d.endPress();
          await eyeLevel(d, 'scaleTop');
          ids.top.push(d.c.readScale('top')?.id ?? '');
          await d.wait(0.5);
          await eyeLevel(d, 'scaleBottom');
          ids.bot.push(d.c.readScale('bottom')?.id ?? '');
          await d.wait(0.5);
          lens(null);
          d.station('C');
          await d.wait(0.9);
          // La mano lleva el balín por su arco hasta el ángulo de la fila.
          await d.press('bob01', bobRoom(d.w), 0.2);
          await d.steps01(0, row.deg, row.deg > 10 ? 3 : 0.5, (v) => {
            D(d, { type: 'pullBob', angleDeg: Math.round(v * 10) / 10, lateralDeg: lateral });
            void d.press(null, bobRoom(d.w), 0);
          }, 0.04);
          await eyeLevel(d, 'protractor01');
          ids.angle.push(d.c.readAngle()?.id ?? '');
          await d.wait(0.6);
          D(d, { type: 'releaseBob', vDegS: 0 });
          d.endPress();
          lens(null);
          d.station('C');
          await worldWait(d, 3.2);
          await d.press('gate01', undefined, 0.2);
          ids.period.push(d.c.readGate()?.id ?? '');
          d.endPress();
          await d.wait(0.8);
          lens(null);
          await tap(d, 'bob01', { type: 'stopBob' });
        }
      },
    },
    {
      part: 'F', key: 'notebook',
      run: async (d) => {
        d.station('F');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF13(d.w, ids, nb);
        });
        for (const tab of ['setup', 'spring', 'osc', 'pendulum', 'calc', 'analysis']) {
          ui.notebook(true, tab);
          await d.wait(1.2);
        }
        ui.notebook(false);
      },
    },
    {
      part: 'F', key: 'close',
      run: async (d) => {
        d.station('A');
        if (d.w.recording !== null) D(d, { type: 'stopRecording' });
        if (d.w.safety.block) {
          if (d.w.spring.fallen) D(d, { type: 'attachHanger', on: false });
          D(d, { type: 'acknowledge' });
        }
        if (springMovingF13(d.w)) await tap(d, 'hanger01', { type: 'stopMass' });
        if (swingingF13(d.w)) await tap(d, 'bob01', { type: 'stopBob' });
        await tap(d, 'ref01', { type: 'placeReference', pos: 'aside' });
        await worldWait(d, 0.5);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
