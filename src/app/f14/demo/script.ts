/**
 * Guion de la demostración de F14: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; base asegurada, carro en la guía, resorte, topes y cubierta; cámara en ±15 cm a 50 Hz con la
 * tarjeta, cero de la cámara y del sensor de fuerza; tres agarres con posición y fuerza; suelta libre de 5 cm con dos
 * crestas y la velocidad; émbolo a 0,4 kg/s; tres regímenes con el dial leído de frente; barrido de siete frecuencias
 * con la excéntrica de 1 cm; libreta y cierre). Usa la misma ruta que las pruebas de integración (route.ts), en el
 * mismo orden y con la cámara donde corresponde. No genera nota.
 */
import type { DemoDirectorF14, DemoStepF14 } from './director';
import type { F14Notebook } from '../../../practices/practice-f14/notebook';
import type { F14Command } from '../../../simulation/f14-world/commands';
import type { EyeTargetF14 } from '../../../engine/f14/F14Lab3D';
import { fillNotebookF14 } from '../../../practices/practice-f14/notebook-fill';
import { INSPECT_F14, emptyRouteIdsF14 } from '../../../practices/practice-f14/route';
import { ROUTE_DIAL_F14, ROUTE_HOLDS_F14, ROUTE_REGIMES_F14, ROUTE_RUN_F14, ROUTE_SWEEP_F14 } from '../../../practices/practice-f14';
import { gliderMovingF14 } from '../../../simulation/f14-world/world';
import { GEOF14, gliderCX } from '../../../simulation/f14-world/geometry';
import { useF14 } from '../store';

export interface DemoUiHooksF14 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F14Notebook) => void): void;
}

const G = GEOF14;

export function buildDemoScriptF14(ui: DemoUiHooksF14): DemoStepF14[] {
  const ids = emptyRouteIdsF14();
  const D = (d: DemoDirectorF14, c: F14Command) => d.dispatch(c);
  const lens = (target: string | null) => useF14.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO. */
  const worldUntil = async (d: DemoDirectorF14, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF14, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (de frente y a la altura de la escala) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF14, target: EyeTargetF14) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(1);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF14, id: string, c: F14Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  /** Detiene el carro (si se mueve con el motor apagado) y espera que los sensores se estabilicen (tiempo del mundo). */
  const settle = async (d: DemoDirectorF14) => {
    if (gliderMovingF14(d.w) && !d.w.driver.on) await tap(d, 'glider01', { type: 'stopGlider' });
    await d.fast(3, () => worldUntil(d, () => d.w.timeS >= Math.max(d.w.camera.settleUntil, d.w.force.settleUntil), 4));
    await worldWait(d, 0.2);
  };

  /** Punto de agarre del carro (sobre su cara frontal). */
  const gripAt = (d: DemoDirectorF14) => ({ x: gliderCX(d.w.glider.x), y: G.glider.y0 - 0.5, z: G.glider.z1 });

  /** La mano corre el carro a pasos hasta `cm` del equilibrio y lo deja sostenido. */
  const pullTo = async (d: DemoDirectorF14, cm: number) => {
    await d.press('glider01', gripAt(d), 0.25);
    const from = d.w.glider.x * 100;
    await d.steps01(from, cm, 0.5, (v) => {
      D(d, { type: 'pullGlider', dxCm: Math.round(v * 10) / 10 });
      void d.press(null, gripAt(d), 0);
    }, 0.05);
  };

  /** Registro con suelta: grabar, correr el carro, soltarlo quieto, esperar en tiempo del mundo y cortar. */
  const releaseRun = async (d: DemoDirectorF14, seconds: number) => {
    await tap(d, 'logger01', { type: 'startRecording' }, 0.2);
    await worldWait(d, 0.2);
    await pullTo(d, ROUTE_RUN_F14.pullCm);
    await worldWait(d, 0.1);
    D(d, { type: 'releaseGlider', vCmS: 0 });
    d.endPress();
    d.station('A');
    await worldWait(d, seconds);
    await tap(d, 'logger01', { type: 'stopRecording' }, 0.2);
  };

  return [
    {
      part: 'E', key: 'ppe',
      run: async (d) => {
        d.station('A');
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
        for (const id of INSPECT_F14) {
          await d.press(id, undefined, 0.2);
          D(d, { type: 'inspect', target: id });
        }
        d.endPress();
      },
    },
    {
      part: 'E', key: 'mount',
      run: async (d) => {
        d.station('C');
        await d.wait(1);
        if (d.w.driver.on) await tap(d, 'motor01', { type: 'motorPower', on: false });
        await tap(d, 'motor01', { type: 'setClutch', on: false });
        if (gliderMovingF14(d.w)) await tap(d, 'glider01', { type: 'stopGlider' });
        await tap(d, 'base01', { type: 'secureBase', on: true }, 0.5);
        d.station('A');
        await d.wait(1);
        await tap(d, 'glider01', { type: 'seatGlider', on: true });
        await tap(d, 'spring01', { type: 'attachSpring', on: true }, 0.5);
        if (d.w.damper.attached) await tap(d, 'damper01', { type: 'attachDamper', on: false });
        d.station('E');
        await d.wait(1);
        await tap(d, 'stops01', { type: 'mountStops', on: true }, 0.5);
        await tap(d, 'cover01', { type: 'setCover', closed: true }, 0.5);
      },
    },
    {
      part: 'D', key: 'sensors',
      run: async (d) => {
        d.station('D');
        await d.wait(1);
        await tap(d, 'logger01', { type: 'connectCamera', on: true });
        await tap(d, 'logger01', { type: 'connectForce', on: true });
        await tap(d, 'logger01', { type: 'connectAccel', on: true });
        await tap(d, 'camera01', { type: 'tiltCamera', deg: 0 });
        await tap(d, 'logger01', { type: 'setRange', idx: 1 });
        await tap(d, 'logger01', { type: 'setRate', hz: 50 });
        await settle(d);
        await tap(d, 'card01', { type: 'placeCard', on: true }, 0.5);
        await tap(d, 'logger01', { type: 'calibrateCamera' });
        await tap(d, 'card01', { type: 'placeCard', on: false }, 0.5);
        await tap(d, 'logger01', { type: 'zeroCamera' });
        await tap(d, 'logger01', { type: 'zeroForce' });
      },
    },
    {
      part: 'A', key: 'static',
      run: async (d) => {
        d.station('A');
        await d.wait(1);
        for (const cm of ROUTE_HOLDS_F14) {
          await pullTo(d, cm);
          await worldWait(d, 0.6);
          ids.pos.push(D(d, { type: 'readPosition' }).id ?? '');
          ids.force.push(D(d, { type: 'readForce' }).id ?? '');
          d.endPress();
          lens('logger01');
          await d.wait(0.8);
          lens(null);
          D(d, { type: 'stopGlider' });
        }
      },
    },
    {
      part: 'A', key: 'free',
      run: async (d) => {
        await settle(d);
        await releaseRun(d, ROUTE_RUN_F14.freeS);
        lens('logger01');
        await d.wait(0.6);
        ids.freeA = d.c.readPeak(ROUTE_RUN_F14.crestA)?.id ?? '';
        await d.wait(0.5);
        ids.freeB = d.c.readPeak(ROUTE_RUN_F14.crestB)?.id ?? '';
        await d.wait(0.5);
        ids.speed = d.c.readSpeed(1)?.id ?? '';
        await d.wait(0.8);
        lens(null);
        await tap(d, 'glider01', { type: 'stopGlider' });
      },
    },
    {
      part: 'B', key: 'damped',
      run: async (d) => {
        d.station('B');
        await d.wait(1);
        if (gliderMovingF14(d.w)) await tap(d, 'glider01', { type: 'stopGlider' });
        await d.press('damper01', undefined, 0.3);
        D(d, { type: 'setDamping', b: ROUTE_DIAL_F14 });
        await tap(d, 'damper01', { type: 'attachDamper', on: true, inverted: false }, 0.5);
        await worldWait(d, 0.3);
        await releaseRun(d, ROUTE_RUN_F14.dampedS);
        lens('logger01');
        await d.wait(0.6);
        ids.dampA = d.c.readPeak(ROUTE_RUN_F14.crestA)?.id ?? '';
        await d.wait(0.5);
        ids.dampB = d.c.readPeak(ROUTE_RUN_F14.dampedB)?.id ?? '';
        await d.wait(0.8);
        lens(null);
        await tap(d, 'glider01', { type: 'stopGlider' });
      },
    },
    {
      part: 'B', key: 'regimes',
      run: async (d) => {
        for (const b of ROUTE_REGIMES_F14) {
          if (gliderMovingF14(d.w)) await tap(d, 'glider01', { type: 'stopGlider' });
          d.station('B');
          await d.wait(0.8);
          await d.press('damper01', undefined, 0.3);
          const from = d.w.damper.dial;
          await d.steps01(from, b, 0.5, (v) => void D(d, { type: 'setDamping', b: Math.round(v * 10) / 10 }), 0.08);
          d.endPress();
          // El dial se lee de frente: la aguja va sobre la escala y de costado se lee otra marca.
          await eyeLevel(d, 'dial');
          ids.dial.push(d.c.readDial()?.id ?? '');
          await d.wait(0.8);
          lens(null);
          await worldWait(d, 0.2);
          await releaseRun(d, ROUTE_RUN_F14.settleS);
          ids.settle.push(d.c.readSettle()?.id ?? '');
          lens('logger01');
          await d.wait(0.8);
          lens(null);
          await tap(d, 'glider01', { type: 'stopGlider' });
        }
      },
    },
    {
      part: 'C', key: 'forced',
      run: async (d) => {
        d.station('C');
        await d.wait(1);
        if (gliderMovingF14(d.w)) await tap(d, 'glider01', { type: 'stopGlider' });
        await tap(d, 'damper01', { type: 'setDamping', b: ROUTE_DIAL_F14 });
        await tap(d, 'ecc01', { type: 'coupleDriver', on: true }, 0.5);
        await tap(d, 'motor01', { type: 'setDriveAmp', cm: ROUTE_SWEEP_F14.ampCm });
        await tap(d, 'motor01', { type: 'setClutch', on: false });
        await tap(d, 'motor01', { type: 'setFrequency', hz: ROUTE_SWEEP_F14.freqs[0] });
        await tap(d, 'cover01', { type: 'setCover', closed: true });
        await tap(d, 'motor01', { type: 'motorPower', on: true }, 0.5);
        for (const f of ROUTE_SWEEP_F14.freqs) {
          d.station('C');
          await tap(d, 'motor01', { type: 'setClutch', on: false }, 0.2);
          await tap(d, 'motor01', { type: 'setFrequency', hz: f }, 0.2);
          await tap(d, 'motor01', { type: 'setClutch', on: true }, 0.2);
          d.station('A');
          await d.fast(2, () => worldWait(d, ROUTE_SWEEP_F14.waitS + Math.max(0, d.w.params.rampS - 1)));
          await tap(d, 'logger01', { type: 'startRecording' }, 0.2);
          await worldWait(d, ROUTE_SWEEP_F14.recordS);
          await tap(d, 'logger01', { type: 'stopRecording' }, 0.2);
          ids.steady.push(d.c.readSteady()?.id ?? '');
          lens('logger01');
          await d.wait(0.7);
          lens(null);
        }
        await tap(d, 'motor01', { type: 'setClutch', on: false });
        await tap(d, 'motor01', { type: 'motorPower', on: false }, 0.5);
        await worldWait(d, 1.2);
        await tap(d, 'glider01', { type: 'stopGlider' });
      },
    },
    {
      part: 'F', key: 'notebook',
      run: async (d) => {
        d.station('F');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF14(d.w, ids, nb);
        });
        for (const tab of ['setup', 'static', 'free', 'damped', 'forced', 'calc', 'analysis']) {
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
        if (d.w.driver.on) await tap(d, 'motor01', { type: 'motorPower', on: false });
        if (d.w.safety.block) {
          if (d.w.glider.crashed) D(d, { type: 'seatGlider', on: true });
          D(d, { type: 'acknowledge' });
        }
        if (gliderMovingF14(d.w)) await tap(d, 'glider01', { type: 'stopGlider' });
        await tap(d, 'card01', { type: 'placeCard', on: false });
        await worldWait(d, 0.5);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
