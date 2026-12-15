/**
 * Guion de la demostración de F28: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; detector con cero de oscuridad y rendija tapada; luces apagadas y cero del luxómetro bajo la
 * tapa; lámpara de Hg caliente, cero del ángulo en el orden 0 y la verde en +1 tres veces y en −1; fibra del simulador
 * con el perfil AM1.5, ganancia 10 y tres líneas de Fraunhofer; fondo, origen en el filamento y cinco distancias a 6 V;
 * radiómetro; panel difusor; polarizadores y filtros; libreta y cierre). Usa la misma ruta que las pruebas de
 * integración (route.ts), en el mismo orden. No genera nota.
 */
import type { DemoDirectorF28, DemoStepF28 } from './director';
import type { F28Notebook } from '../../../practices/practice-f28/notebook';
import type { F28Command } from '../../../simulation/f28-world/commands';
import type { EyeTargetF28 } from '../../../engine/f28/F28Lab3D';
import { fillNotebookF28 } from '../../../practices/practice-f28/notebook-fill';
import { INSPECT_F28, emptyRouteIdsF28 } from '../../../practices/practice-f28/route';
import { ROUTE_HG_F28, ROUTE_OPTICS_F28, ROUTE_RAIL_F28, ROUTE_SOLAR_F28 } from '../../../practices/practice-f28';
import { countsDisplayF28, railLightF28 } from '../../../simulation/f28-world/world';
import { gratingAngle } from '../../../simulation/models/f28/equations';
import { HG_GREEN_NM, LINE_TABLE } from '../../../simulation/models/f28/spectra';
import { useF28 } from '../store';

export interface DemoUiHooksF28 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F28Notebook) => void): void;
}

export function buildDemoScriptF28(ui: DemoUiHooksF28): DemoStepF28[] {
  const ids = emptyRouteIdsF28();
  const D = (d: DemoDirectorF28, c: F28Command) => d.dispatch(c);
  const lens = (target: string | null) => useF28.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO. */
  const worldUntil = async (d: DemoDirectorF28, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF28, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (de frente y a la altura de la escala) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF28, target: EyeTargetF28) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(3);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF28, id: string, c: F28Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  /** Espera a que se estabilicen el detector, el luxómetro, el carro y la lámpara (tiempo del mundo). */
  const settle = async (d: DemoDirectorF28) => {
    const w = () => d.w;
    const until = () => Math.max(w().spectro.settleUntil, w().lux.settleUntil, w().rail.movedT + w().params.lux.moveS, w().rail.changedT + 1);
    await d.fast(3, () => worldUntil(d, () => w().timeS >= until(), 8));
    await worldWait(d, 0.2);
  };

  /** Gira el brazo a pasos hasta `deg` (como mantener pulsado el botón del brazo). */
  const armTo = async (d: DemoDirectorF28, deg: number, step = 1) => {
    await d.press('arm01', undefined, 0.2);
    await d.steps01(d.w.spectro.armDeg, deg, step, (v) => void D(d, { type: 'rotateArm', deg: Math.round(v * 1000) / 1000 }), 0.04);
    D(d, { type: 'rotateArm', deg: Math.round(deg * 1000) / 1000 });
    d.endPress();
  };

  /** Centra el brazo en el máximo o el mínimo de cuentas cerca del ángulo esperado, mirando la pantalla del lector. */
  const center = async (d: DemoDirectorF28, deg: number, kind: 'max' | 'min', span = 0.08) => {
    let best = deg;
    let bv = kind === 'max' ? -Infinity : Infinity;
    for (let a = deg - span; a <= deg + span + 1e-9; a += 0.005) {
      const c = countsDisplayF28(d.w, a);
      if ((kind === 'max' && c > bv) || (kind === 'min' && c < bv)) {
        bv = c;
        best = a;
      }
    }
    await armTo(d, deg - span, 0.05);
    await armTo(d, best, 0.01);
    await settle(d);
  };

  /** Elige el rango más fino del luxómetro que no se pase. */
  const autoRange = async (d: DemoDirectorF28) => {
    const w = d.w;
    if (w.lux.mode !== 'lux') return;
    const L = railLightF28(w).lux + Math.max(0, w.lux.offsetLx);
    const rs = w.params.lux.ranges;
    let i = rs.findIndex((r) => L * 1.1 < r);
    if (i < 0) i = rs.length - 1;
    if (i !== w.lux.rangeIdx) {
      await tap(d, 'lux01', { type: 'setLuxRange', idx: i });
      await settle(d);
    }
  };

  /** Lleva el carro del sensor a `cm` (como arrastrarlo por el riel). */
  const slide = async (d: DemoDirectorF28, cm: number) => {
    await d.press('luxhead01', undefined, 0.2);
    await d.steps01(d.w.rail.sensorCm, cm, 4, (v) => void D(d, { type: 'moveSensor', cm: Math.round(v * 10) / 10 }), 0.03);
    D(d, { type: 'moveSensor', cm });
    d.endPress();
    await settle(d);
  };

  const readLux = async (d: DemoDirectorF28) => {
    await autoRange(d);
    const id = d.c.readLight()?.id ?? '';
    await d.wait(0.5);
    return id;
  };

  const readSensorPos = async (d: DemoDirectorF28) => {
    await eyeLevel(d, 'ruler:sensor');
    const id = d.c.readRuler('sensor')?.id ?? '';
    await d.wait(0.5);
    lens(null);
    return id;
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
        d.station('A');
        await d.wait(0.8);
        for (const id of INSPECT_F28) {
          await d.press(id, undefined, 0.2);
          D(d, { type: 'inspect', target: id });
        }
        d.endPress();
        d.station('C');
        lens('solar01');
        await d.wait(1.4);
        lens(null);
      },
    },
    {
      part: 'B', key: 'prepare',
      run: async (d) => {
        if (d.w.rail.supplyOn) await tap(d, 'supply01', { type: 'supplyPower', on: false });
        d.station('B');
        await d.wait(1);
        if (Math.abs(d.w.spectro.tableDeg) > 0.05) {
          await tap(d, 'grating01', { type: 'lockTable', on: false });
          await tap(d, 'grating01', { type: 'rotateTable', deg: 0 }, 0.5);
          await tap(d, 'grating01', { type: 'lockTable', on: true });
        }
        await tap(d, 'slit01', { type: 'setSlit', um: ROUTE_HG_F28.slitUm });
        D(d, { type: 'plugDetector', on: true });
        await tap(d, 'readout01', { type: 'detectorPower', on: true });
        if (d.w.spectro.gain !== 1) await tap(d, 'readout01', { type: 'setGain', gain: 1 });
        await tap(d, 'slit01', { type: 'slitShutter', closed: true });
        await settle(d);
        await tap(d, 'readout01', { type: 'zeroDark' }, 0.4);
        await tap(d, 'slit01', { type: 'slitShutter', closed: false });
        d.station('D');
        await d.wait(0.8);
        await tap(d, 'lights01', { type: 'roomLights', on: false }, 0.4);
        if (Math.abs(d.w.rail.headDeg) > 0.05) await tap(d, 'luxhead01', { type: 'rotateHead', deg: 0 }, 0.4);
        D(d, { type: 'plugLux', on: true });
        await tap(d, 'lux01', { type: 'luxPower', on: true });
        await tap(d, 'lux01', { type: 'setLuxMode', mode: 'lux' });
        await tap(d, 'cap01', { type: 'placeCap', on: true }, 0.4);
        await settle(d);
        await tap(d, 'lux01', { type: 'zeroLux' }, 0.4);
        await tap(d, 'cap01', { type: 'placeCap', on: false }, 0.4);
        await settle(d);
      },
    },
    {
      part: 'B', key: 'hg',
      run: async (d) => {
        d.station('B');
        await d.wait(0.8);
        if (d.w.solar.fiberSeated) await tap(d, 'fiber01', { type: 'placeSource', which: 'fiber', on: false });
        await tap(d, 'hglamp01', { type: 'placeSource', which: 'hg', on: true }, 0.5);
        await tap(d, 'hglamp01', { type: 'hgPower', on: true }, 0.4);
        await d.fast(10, () => worldWait(d, ROUTE_HG_F28.warmS));
        await armTo(d, 0);
        await settle(d);
        await center(d, 0, 'max', 0.1);
        await tap(d, 'readout01', { type: 'zeroAngle' }, 0.4);
        const th = gratingAngle(HG_GREEN_NM * 1e-9, d.w.spectro.d, 1, d.w.spectro.tableDeg);
        for (let i = 0; i < ROUTE_HG_F28.repeats; i++) {
          await armTo(d, th - 1.5 + i * 0.7);
          await settle(d);
          await center(d, th, 'max');
          lens('readout01');
          ids.hgPlus.push(d.c.readAngle()?.id ?? '');
          await d.wait(0.8);
        }
        const thm = gratingAngle(HG_GREEN_NM * 1e-9, d.w.spectro.d, -1, d.w.spectro.tableDeg);
        await armTo(d, thm);
        await settle(d);
        await center(d, thm, 'max');
        ids.hgMinus = d.c.readAngle()?.id ?? '';
        await d.wait(1);
        lens(null);
      },
    },
    {
      part: 'C', key: 'solar',
      run: async (d) => {
        d.station('B');
        await tap(d, 'hglamp01', { type: 'hgPower', on: false });
        await tap(d, 'hglamp01', { type: 'placeSource', which: 'hg', on: false }, 0.4);
        d.station('C');
        await d.wait(0.8);
        await tap(d, 'fiber01', { type: 'placeSource', which: 'fiber', on: true }, 0.5);
        await tap(d, 'solar01', { type: 'setProfile', profile: ROUTE_SOLAR_F28.profile });
        await tap(d, 'solar01', { type: 'solarLamp', on: true });
        await tap(d, 'readout01', { type: 'setGain', gain: ROUTE_SOLAR_F28.gain });
        await tap(d, 'slit01', { type: 'slitShutter', closed: true });
        await settle(d);
        await tap(d, 'readout01', { type: 'zeroDark' });
        await tap(d, 'slit01', { type: 'slitShutter', closed: false });
        await tap(d, 'solar01', { type: 'solarShutter', open: true }, 0.4);
        d.station('B');
        for (const ln of ROUTE_SOLAR_F28.lines) {
          const th = gratingAngle(LINE_TABLE[ln] * 1e-9, d.w.spectro.d, 1, d.w.spectro.tableDeg);
          await armTo(d, th);
          await settle(d);
          await center(d, th, 'min', 0.05);
          lens('readout01');
          ids.lines.push(d.c.readAngle()?.id ?? '');
          await d.wait(0.9);
        }
        lens(null);
        await tap(d, 'solar01', { type: 'solarShutter', open: false });
        await tap(d, 'solar01', { type: 'solarLamp', on: false });
        await armTo(d, 0, 2);
      },
    },
    {
      part: 'D', key: 'distance',
      run: async (d) => {
        const R = ROUTE_RAIL_F28;
        d.station('D');
        await d.wait(0.8);
        await slide(d, R.irrCm);
        lens('lux01');
        ids.bg = await readLux(d);
        await eyeLevel(d, 'ruler:filament');
        ids.origin = d.c.readRuler('filament')?.id ?? '';
        await d.wait(0.6);
        lens(null);
        d.station('D');
        await tap(d, 'supply01', { type: 'setVolts', v: R.volts });
        await tap(d, 'supply01', { type: 'supplyPower', on: true });
        await worldWait(d, 2);
        for (const c of R.distCm) {
          d.station('D');
          await slide(d, c);
          await autoRange(d);
          ids.distX.push(await readSensorPos(d));
          lens('lux01');
          ids.distE.push(await readLux(d));
          lens(null);
        }
        d.station('D');
        await slide(d, R.irrCm);
        await tap(d, 'lux01', { type: 'setLuxMode', mode: 'irr' });
        await settle(d);
        lens('lux01');
        ids.irrEe = d.c.readLight()?.id ?? '';
        await d.wait(0.6);
        await tap(d, 'lux01', { type: 'setLuxMode', mode: 'lux' });
        await settle(d);
        ids.irrLx = await readLux(d);
        lens(null);
      },
    },
    {
      part: 'D', key: 'panel',
      run: async (d) => {
        d.station('D');
        await tap(d, 'supply01', { type: 'supplyPower', on: false });
        await worldWait(d, 1);
        await tap(d, 'panel01', { type: 'swapRailSource' }, 0.6);
        await tap(d, 'supply01', { type: 'supplyPower', on: true });
        await worldWait(d, 1.5);
        for (const c of ROUTE_RAIL_F28.panelCm) {
          d.station('D');
          await slide(d, c);
          await autoRange(d);
          ids.panelX.push(await readSensorPos(d));
          lens('lux01');
          ids.panelE.push(await readLux(d));
          lens(null);
        }
        d.station('D');
        await tap(d, 'supply01', { type: 'supplyPower', on: false });
        await worldWait(d, 1);
        await tap(d, 'bulb01', { type: 'swapRailSource' }, 0.6);
        await tap(d, 'supply01', { type: 'supplyPower', on: true });
        await worldWait(d, 2);
      },
    },
    {
      part: 'E', key: 'optics',
      run: async (d) => {
        const O = ROUTE_OPTICS_F28;
        d.station('E');
        await d.wait(0.8);
        await slide(d, O.sensorCm);
        D(d, { type: 'rotatePolarizer', id: 'pol1', deg: 0 });
        await tap(d, 'pol1', { type: 'placeOptic', id: 'pol1', seat: 'p1' }, 0.5);
        await tap(d, 'pol2', { type: 'placeOptic', id: 'pol2', seat: 'p2' }, 0.5);
        for (const a of O.angles) {
          await d.press('pol2', undefined, 0.2);
          await d.steps01(d.w.pols.pol2.deg, a, 5, (v) => void D(d, { type: 'rotatePolarizer', id: 'pol2', deg: Math.round(v * 10) / 10 }), 0.04);
          D(d, { type: 'rotatePolarizer', id: 'pol2', deg: a });
          d.endPress();
          await settle(d);
          await autoRange(d);
          ids.ring.push(d.c.readRing('pol2')?.id ?? '');
          await d.wait(0.5);
          lens('lux01');
          ids.malus.push(await readLux(d));
          lens(null);
        }
        await tap(d, 'pol2', { type: 'placeOptic', id: 'pol2', seat: null }, 0.4);
        await tap(d, 'pol1', { type: 'placeOptic', id: 'pol1', seat: null }, 0.4);
        await tap(d, 'filter01', { type: 'placeOptic', id: 'filter01', seat: 'f' }, 0.5);
        for (const c of O.filters) {
          await tap(d, 'filter01', { type: 'setFilter', color: c }, 0.4);
          await settle(d);
          lens('lux01');
          ids.filters.push(await readLux(d));
          lens(null);
        }
        await tap(d, 'filter01', { type: 'placeOptic', id: 'filter01', seat: null }, 0.4);
      },
    },
    {
      part: 'F', key: 'notebook',
      run: async (d) => {
        d.station('F');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF28(d.w, ids, nb);
        });
        for (const tab of ['setup', 'calib', 'distance', 'optics', 'calc', 'analysis']) {
          ui.notebook(true, tab);
          await d.wait(1.2);
        }
        ui.notebook(false);
      },
    },
    {
      part: 'F', key: 'close',
      run: async (d) => {
        d.station('D');
        if (d.w.safety.block) {
          D(d, { type: 'solarShutter', open: false });
          D(d, { type: 'acknowledge' });
        }
        D(d, { type: 'solarShutter', open: false });
        D(d, { type: 'solarLamp', on: false });
        D(d, { type: 'hgPower', on: false });
        await tap(d, 'supply01', { type: 'supplyPower', on: false });
        for (const id of ['pol1', 'pol2', 'filter01'] as const) D(d, { type: 'placeOptic', id, seat: null });
        await slide(d, 50);
        await tap(d, 'cap01', { type: 'placeCap', on: true });
        await tap(d, 'readout01', { type: 'detectorPower', on: false });
        await tap(d, 'lux01', { type: 'luxPower', on: false });
        await tap(d, 'lights01', { type: 'roomLights', on: true });
        await worldWait(d, 0.5);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
