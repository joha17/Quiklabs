/**
 * Guion de la demostración de F19: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; soporte asegurado y extremo fijo; sensores conectados, calibrados con el bloque patrón y en
 * cero; dinamómetro en cero y balanza tarada; cuerda a 20 N con la tensión, la masa de la muestra y el largo leídos
 * de frente; pulso con la palanca y su reflejo; modos 3, 4 y 5 con el sensor 1 en un vientre y el 2 en un nodo; clic en
 * el tubo con el micrófono a 40 y 120 cm, frío y con el aire calentado; diapasones solos y juntos; libreta y cierre).
 * Usa la misma ruta que las pruebas de integración (route.ts), en el mismo orden. No genera nota.
 */
import type { DemoDirectorF19, DemoStepF19 } from './director';
import type { F19Notebook } from '../../../practices/practice-f19/notebook';
import type { F19Command } from '../../../simulation/f19-world/commands';
import type { EyeTargetF19 } from '../../../engine/f19/F19Lab3D';
import { fillNotebookF19 } from '../../../practices/practice-f19/notebook-fill';
import { INSPECT_F19, emptyRouteIdsF19 } from '../../../practices/practice-f19/route';
import { ROUTE_FORKS_F19, ROUTE_MODES_F19, ROUTE_PULSE_F19, ROUTE_TENSION_F19, ROUTE_TUBE_F19 } from '../../../practices/practice-f19';
import { modeHzF19, stringMovingF19 } from '../../../simulation/f19-world/world';
import { useF19 } from '../store';

export interface DemoUiHooksF19 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F19Notebook) => void): void;
}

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

  /** La cámara llega a la vista de lectura (de frente y a la altura de la escala) antes de leer. */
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

  /** Apaga el vibrador y calla la cuerda si se mueve. */
  const quiet = async (d: DemoDirectorF19) => {
    if (d.w.exciter.on) await tap(d, 'generator01', { type: 'vibratorPower', on: false });
    if (stringMovingF19(d.w)) await tap(d, 'string01', { type: 'muteString' });
  };

  /** Espera a que se estabilicen los instrumentos (tiempo del mundo). */
  const settle = async (d: DemoDirectorF19) => {
    const w = () => d.w;
    const until = () => Math.max(w().sensors.s1.settleUntil, w().sensors.s2.settleUntil, w().dyn.settleUntil, w().balance.settleUntil, w().thermo.settleUntil, w().mics.mic1.settleUntil, w().mics.mic2.settleUntil);
    await d.fast(3, () => worldUntil(d, () => w().timeS >= until(), 6));
    await worldWait(d, 0.2);
  };

  /** Lleva un sensor por el riel a pasos (como arrastrar el carro). */
  const slide = async (d: DemoDirectorF19, sid: 's1' | 's2', cm: number) => {
    const id = sid === 's1' ? 'sens1' : 'sens2';
    await d.press(id, undefined, 0.2);
    await d.steps01(d.w.sensors[sid].xCm, cm, 6, (v) => void D(d, { type: 'moveSensor', id: sid, xCm: Math.round(v * 10) / 10 }), 0.03);
    D(d, { type: 'moveSensor', id: sid, xCm: cm });
    d.endPress();
  };

  /** Calibra un sensor: bloque patrón en el asiento, botón del cabezal, bloque fuera. */
  const calibrate = async (d: DemoDirectorF19, sid: 's1' | 's2', seat: number) => {
    await tap(d, 'gauge01', { type: 'placeGauge', on: true, seat }, 0.5);
    await tap(d, sid === 's1' ? 'sens1' : 'sens2', { type: 'calibrateSensor', id: sid }, 0.4);
    await tap(d, 'gauge01', { type: 'placeGauge', on: false }, 0.3);
  };

  const soundRow = async (d: DemoDirectorF19) => {
    await eyeLevel(d, 'thermo01');
    ids.temp.push(D(d, { type: 'readTemperature' }).id ?? '');
    lens('thermo01');
    await d.wait(0.8);
    lens(null);
    d.station('C');
    for (const [cm, dd, tt] of [[ROUTE_TUBE_F19.micA, ids.d1, ids.t1], [ROUTE_TUBE_F19.micB, ids.d2, ids.t2]] as const) {
      await d.press('mic01', undefined, 0.2);
      await d.steps01(d.w.tube.micCm, cm, 8, (v) => void D(d, { type: 'moveMic', cm: Math.round(v * 10) / 10 }), 0.03);
      D(d, { type: 'moveMic', cm });
      d.endPress();
      await worldWait(d, 0.2);
      await tap(d, 'speaker01', { type: 'firePulse' }, 0.3);
      await worldWait(d, 0.1);
      if (d.w.recording !== null) D(d, { type: 'stopRecording' });
      await eyeLevel(d, 'ruler:mic');
      dd.push(d.c.readRuler('mic')?.id ?? '');
      d.station('C');
      lens('logger01');
      await d.wait(0.6);
      tt.push(d.c.readArrival('m1', 1)?.id ?? '');
      await d.wait(0.8);
      lens(null);
    }
  };

  const forksRun = async (d: DemoDirectorF19, forks: Array<'fork1' | 'fork2'>, s: number) => {
    for (const id of forks) await tap(d, id, { type: 'strikeFork', id, strength: 1 }, 0.3);
    await worldWait(d, 0.1);
    D(d, { type: 'startRecording' });
    await worldWait(d, s);
    D(d, { type: 'stopRecording' });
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
        await d.wait(1);
        await quiet(d);
        await tap(d, 'support01', { type: 'secureSupport', on: true }, 0.5);
        if (!d.w.string.mounted || d.w.string.snapped || d.w.string.type !== 'A') {
          D(d, { type: 'setTension', n: 0 });
          await tap(d, 'spool01', { type: 'swapString', to: 'A' }, 0.5);
        }
        await tap(d, 'support01', { type: 'setFarEnd', end: 'fixed' }, 0.3);
        await tap(d, 'support01', { type: 'setTension', n: 0 }, 0.3);
        if (d.w.tube.capped) await tap(d, 'cap01', { type: 'setCap', on: false });
      },
    },
    {
      part: 'D', key: 'sensors',
      run: async (d) => {
        d.station('E');
        await d.wait(1);
        await tap(d, 'logger01', { type: 'connectSensor', id: 's1', on: true });
        await tap(d, 'logger01', { type: 'connectSensor', id: 's2', on: true });
        await tap(d, 'thermo01', { type: 'connectThermo', on: true });
        await tap(d, 'logger01', { type: 'connectMic', id: 'mic1', on: true });
        await tap(d, 'logger01', { type: 'connectMic', id: 'mic2', on: true });
        D(d, { type: 'tiltSensor', id: 's1', deg: 0 });
        D(d, { type: 'tiltSensor', id: 's2', deg: 0 });
        await tap(d, 'logger01', { type: 'setRange', idx: 1 });
        await tap(d, 'logger01', { type: 'setGain', gain: 'low' });
        await settle(d);
        d.station('B');
        await d.wait(0.8);
        await tap(d, 'dyn01', { type: 'zeroDynamometer' }, 0.4);
        if (d.w.balance.sampleOn) await tap(d, 'spool01', { type: 'placeSample', on: false });
        await tap(d, 'balance01', { type: 'tareBalance' }, 0.4);
        d.station('A');
        await d.wait(1);
        await slide(d, 's1', 12);
        await calibrate(d, 's1', 0);
        await slide(d, 's2', 188);
        await calibrate(d, 's2', 1);
        await tap(d, 'logger01', { type: 'zeroSensors' });
      },
    },
    {
      part: 'A', key: 'calib',
      run: async (d) => {
        d.station('B');
        await d.wait(1);
        await d.press('support01', undefined, 0.3);
        await d.steps01(d.w.string.tension, ROUTE_TENSION_F19, 1, (v) => void D(d, { type: 'setTension', n: Math.round(v * 10) / 10 }), 0.08);
        d.endPress();
        await tap(d, 'spool01', { type: 'placeSample', on: true }, 0.5);
        await settle(d);
        await eyeLevel(d, 'dyn01');
        ids.tension = d.c.readTension()?.id ?? '';
        await d.wait(0.8);
        await eyeLevel(d, 'balance01');
        ids.mass = d.c.readMass()?.id ?? '';
        await d.wait(0.8);
        lens(null);
        d.station('B');
        await tap(d, 'spool01', { type: 'placeSample', on: false }, 0.4);
        await eyeLevel(d, 'ruler:length');
        ids.length = d.c.readRuler('length')?.id ?? '';
        await d.wait(0.8);
        lens(null);
      },
    },
    {
      part: 'A', key: 'pulse',
      run: async (d) => {
        await quiet(d);
        d.station('A');
        await d.wait(0.8);
        await slide(d, 's1', ROUTE_PULSE_F19.s1Cm);
        await slide(d, 's2', ROUTE_PULSE_F19.s2Cm);
        await eyeLevel(d, 'ruler:s1');
        ids.x1 = d.c.readRuler('s1')?.id ?? '';
        await eyeLevel(d, 'ruler:s2');
        ids.x2 = d.c.readRuler('s2')?.id ?? '';
        lens(null);
        d.station('E');
        await tap(d, 'logger01', { type: 'setInput', input: 'string' });
        await tap(d, 'logger01', { type: 'setRate', hz: ROUTE_PULSE_F19.rateHz });
        await tap(d, 'logger01', { type: 'setTrigger', on: true });
        await worldWait(d, 0.2);
        d.station('A');
        await d.wait(0.8);
        await tap(d, 'exciter01', { type: 'flickExciter', mm: ROUTE_PULSE_F19.mm }, 0.4);
        await worldWait(d, 0.15);
        if (d.w.recording !== null) D(d, { type: 'stopRecording' });
        lens('logger01');
        await d.wait(0.8);
        ids.arrA = d.c.readArrival('s1', 1)?.id ?? '';
        await d.wait(0.5);
        ids.arrB = d.c.readArrival('s2', 1)?.id ?? '';
        await d.wait(0.5);
        ids.refl = d.c.readArrival('s2', 2)?.id ?? '';
        await d.wait(1);
        lens(null);
        await tap(d, 'string01', { type: 'muteString' });
      },
    },
    {
      part: 'A', key: 'standing',
      run: async (d) => {
        await quiet(d);
        d.station('E');
        await tap(d, 'logger01', { type: 'setTrigger', on: false });
        await tap(d, 'logger01', { type: 'setRate', hz: ROUTE_MODES_F19.rateHz });
        await tap(d, 'generator01', { type: 'setDriveAmp', mm: ROUTE_MODES_F19.ampMm });
        const L = d.w.params.L * 100;
        for (const n of ROUTE_MODES_F19.modes) {
          const lam = (2 * L) / n;
          d.station('E');
          await tap(d, 'generator01', { type: 'setFrequency', hz: Math.round(modeHzF19(d.w, n) * 10) / 10 });
          d.station('A');
          await slide(d, 's1', Math.round((L - (3 * lam) / 4) * 10) / 10);
          await slide(d, 's2', Math.round((L - lam / 2) * 10) / 10);
          if (!d.w.exciter.on) await tap(d, 'generator01', { type: 'vibratorPower', on: true });
          await d.fast(2, () => worldWait(d, ROUTE_MODES_F19.waitS));
          D(d, { type: 'startRecording' });
          await worldWait(d, ROUTE_MODES_F19.recordS);
          D(d, { type: 'stopRecording' });
          ids.drive.push(d.c.readDrive()?.id ?? '');
          lens('logger01');
          await d.wait(0.6);
          ids.anti.push(d.c.readAmplitude('s1')?.id ?? '');
          ids.node.push(d.c.readAmplitude('s2')?.id ?? '');
          await d.wait(0.8);
          lens(null);
        }
        await tap(d, 'generator01', { type: 'vibratorPower', on: false });
        await worldWait(d, 1);
        await tap(d, 'string01', { type: 'muteString' });
      },
    },
    {
      part: 'B', key: 'sound',
      run: async (d) => {
        await quiet(d);
        d.station('C');
        await d.wait(1);
        if (d.w.tube.capped) await tap(d, 'cap01', { type: 'setCap', on: false });
        await tap(d, 'speaker01', { type: 'moveSpeaker', cm: 0 });
        await tap(d, 'logger01', { type: 'setInput', input: 'tube' });
        await tap(d, 'logger01', { type: 'setRate', hz: ROUTE_TUBE_F19.rateHz });
        await tap(d, 'logger01', { type: 'setGain', gain: 'low' });
        await tap(d, 'logger01', { type: 'setTrigger', on: true });
        await settle(d);
        await soundRow(d);
      },
    },
    {
      part: 'B', key: 'warm',
      run: async (d) => {
        d.station('C');
        const target = Math.min(d.w.params.thermo.maxC, d.w.tube.roomC + ROUTE_TUBE_F19.heatC);
        await tap(d, 'heater01', { type: 'setSetpoint', c: target });
        await tap(d, 'heater01', { type: 'heaterPower', on: true }, 0.5);
        await d.fast(8, () => worldWait(d, Math.ceil(6 * d.w.params.thermo.tauHeatS)));
        await soundRow(d);
        await tap(d, 'heater01', { type: 'heaterPower', on: false });
        await tap(d, 'logger01', { type: 'setTrigger', on: false });
      },
    },
    {
      part: 'C', key: 'beats',
      run: async (d) => {
        d.station('D');
        await d.wait(1);
        await tap(d, 'logger01', { type: 'setInput', input: 'forks' });
        D(d, { type: 'setTrigger', on: false });
        await tap(d, 'logger01', { type: 'setRate', hz: ROUTE_FORKS_F19.rateHz });
        d.station('D');
        await tap(d, 'fork2', { type: 'setRider', mm: ROUTE_FORKS_F19.riderMm }, 0.5);
        D(d, { type: 'dampFork', id: 'fork1' });
        D(d, { type: 'dampFork', id: 'fork2' });
        await settle(d);
        await forksRun(d, ['fork1'], ROUTE_FORKS_F19.soloS);
        ids.f1 = d.c.readFrequency()?.id ?? '';
        await tap(d, 'fork1', { type: 'dampFork', id: 'fork1' });
        await forksRun(d, ['fork2'], ROUTE_FORKS_F19.soloS);
        ids.f2 = d.c.readFrequency()?.id ?? '';
        await tap(d, 'fork2', { type: 'dampFork', id: 'fork2' });
        await forksRun(d, ['fork1', 'fork2'], ROUTE_FORKS_F19.beatS);
        lens('logger01');
        await d.wait(0.8);
        ids.envA = d.c.readEnvelope(ROUTE_FORKS_F19.maxA)?.id ?? '';
        await d.wait(0.5);
        ids.envB = d.c.readEnvelope(ROUTE_FORKS_F19.maxB)?.id ?? '';
        await d.wait(1);
        lens(null);
        await tap(d, 'fork1', { type: 'dampFork', id: 'fork1' });
        await tap(d, 'fork2', { type: 'dampFork', id: 'fork2' });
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
        for (const tab of ['setup', 'calib', 'pulse', 'standing', 'sound', 'beats', 'calc', 'analysis']) {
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
        await quiet(d);
        if (d.w.safety.block) {
          D(d, { type: 'mountString', on: true });
          D(d, { type: 'acknowledge' });
        }
        if (d.w.tube.heaterOn) await tap(d, 'heater01', { type: 'heaterPower', on: false });
        if (d.w.gaugeIn) await tap(d, 'gauge01', { type: 'placeGauge', on: false });
        d.station('B');
        await d.press('support01', undefined, 0.3);
        await d.steps01(d.w.string.tension, 0, 2, (v) => void D(d, { type: 'setTension', n: Math.round(v * 10) / 10 }), 0.06);
        d.endPress();
        await worldWait(d, 0.5);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
