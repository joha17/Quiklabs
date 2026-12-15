/**
 * Guion de la demostración de F26: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; masa del osciloscopio, cero del vernier con la galga, electrómetro en cero y calibrado con el
 * patrón; resistores medidos con el óhmetro y capacitor comprobado descargado; circuito armado con las puntas en N1 y
 * N2; carga con 100 kΩ; descargas con 100 kΩ y 56 kΩ; onda cuadrada sobre 1 kΩ y 100 nF; placas a 4 mm con aire,
 * lámina y carga aislada; libreta y cierre seguro). Usa la misma ruta que las pruebas de integración (route.ts), en el
 * mismo orden. No genera nota.
 */
import type { DemoDirectorF26, DemoStepF26 } from './director';
import type { F26Notebook } from '../../../practices/practice-f26/notebook';
import type { F26Command } from '../../../simulation/f26-world/commands';
import type { EyeTargetF26 } from '../../../engine/f26/F26Lab3D';
import { fillNotebookF26 } from '../../../practices/practice-f26/notebook-fill';
import { CHARGE_CURSORS_F26, INSPECT_F26, emptyRouteIdsF26 } from '../../../practices/practice-f26/route';
import { ROUTE_PLATES_F26, ROUTE_RC_F26, ROUTE_SQUARE_F26 } from '../../../practices/practice-f26';
import { vernierF26 } from '../../../simulation/f26-world/world';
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

  /** La cámara llega a la vista de lectura (de frente y a la altura de la pantalla o la escala) antes de leer. */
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

  /** Espera a que se estabilicen el multímetro, el electrómetro y las placas (tiempo del mundo). */
  const settle = async (d: DemoDirectorF26) => {
    const w = () => d.w;
    const until = () => Math.max(w().meter.settleUntil, w().elec.settleUntil, w().plates.settleUntil);
    await d.fast(3, () => worldUntil(d, () => w().timeS >= until(), 6));
    await worldWait(d, 0.2);
  };

  /** Espera a que termine el registro armado o en curso. */
  const waitRun = async (d: DemoDirectorF26, maxS: number) => {
    await d.fast(4, () => worldUntil(d, () => d.w.recording === null && !d.w.scope.armed, maxS));
  };

  /** Gira el tornillo del carro a pasos hasta la escala pedida. */
  const screw = async (d: DemoDirectorF26, mm: number) => {
    await d.press('plates01', undefined, 0.2);
    await d.steps01(vernierF26(d.w), mm, 0.2, (v) => void D(d, { type: 'setGap', mm: Math.round(v * 50) / 50 }), 0.03);
    D(d, { type: 'setGap', mm });
    d.endPress();
  };

  /** Desliza la lámina entre las placas (o la saca) a pasos. */
  const slab = async (d: DemoDirectorF26, f: number) => {
    await d.press('slab01', undefined, 0.2);
    await d.steps01(d.w.plates.slabF, f, 0.1, (v) => void D(d, { type: 'setSlab', f: Math.round(v * 100) / 100 }), 0.04);
    D(d, { type: 'setSlab', f });
    d.endPress();
  };

  /** Óhmetro sobre el zócalo en serie con el resistor indicado. */
  const ohm = async (d: DemoDirectorF26, id: string) => {
    d.station('A');
    if (d.w.slots.rs && d.w.slots.rs !== id) await tap(d, d.w.slots.rs, { type: 'placePart', id: d.w.slots.rs, slot: null });
    await tap(d, id, { type: 'placePart', id, slot: 'rs' }, 0.5);
    d.station('C');
    await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'ohm' });
    await tap(d, 'probes01', { type: 'placeProbes', at: 'R' }, 0.5);
    await settle(d);
    await eyeLevel(d, 'dmm01');
    const r = d.c.readMeter()?.id ?? '';
    await d.wait(0.8);
    lens(null);
    return r;
  };

  /** Un registro con disparo: armar, mover el conmutador y esperar la ventana completa. */
  const capture = async (d: DemoDirectorF26, trigger: 'rise' | 'fall', pos: 'charge' | 'discharge') => {
    d.station('A');
    await tap(d, 'scope01', { type: 'setTrigger', mode: trigger });
    await tap(d, 'scope01', { type: 'armScope' });
    await worldWait(d, 0.2);
    d.station('D');
    await d.wait(0.6);
    await tap(d, 'switch01', { type: 'setSwitch', pos }, 0.4);
    await waitRun(d, 10 * d.w.scope.tdiv + 2);
  };

  const dischargeOnce = async (d: DemoDirectorF26) => {
    await capture(d, 'fall', 'discharge');
    await eyeLevel(d, 'scope01');
    lens('scope01');
    await d.wait(0.6);
    const v0 = d.c.readCursor('ch2', 0);
    ids.disV0.push(v0?.id ?? '');
    await d.wait(0.6);
    ids.disCross.push(d.c.readCrossing('ch2', Math.round(0.368 * (v0?.value ?? 0) * 1000) / 1000)?.id ?? '');
    await d.wait(1);
    lens(null);
  };

  const plateRead = async (d: DemoDirectorF26) => {
    await d.fast(3, () => worldWait(d, ROUTE_PLATES_F26.waitS));
    await settle(d);
    await eyeLevel(d, 'elec01');
    ids.q.push(d.c.readElectrometer('Q')?.id ?? '');
    await d.wait(0.6);
    ids.v.push(d.c.readElectrometer('V')?.id ?? '');
    await d.wait(0.8);
    lens(null);
    d.station('B');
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
      part: 'B', key: 'prepare',
      run: async (d) => {
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        d.station('A');
        await d.wait(0.8);
        await tap(d, 'gnd01', { type: 'setGround', at: 'GND' }, 0.5);
        d.station('B');
        await d.wait(1);
        if (d.w.plates.battery) await tap(d, 'battery01', { type: 'connectBattery', on: false });
        if (d.w.plates.slabF > 0) await slab(d, 0);
        if (d.w.plates.tiltDeg !== 0) await tap(d, 'plates01', { type: 'setTilt', deg: 0 });
        await screw(d, 5);
        await tap(d, 'feeler01', { type: 'placeFeeler', on: true }, 0.5);
        await screw(d, 3);
        await tap(d, 'plates01', { type: 'zeroVernier' }, 0.4);
        await tap(d, 'feeler01', { type: 'placeFeeler', on: false }, 0.4);
        if (Math.abs(d.w.plates.Q) > 0) await tap(d, 'plates01', { type: 'groundPlates' });
        d.station('E');
        await d.wait(1);
        await tap(d, 'elec01', { type: 'connectElectrometer', on: true });
        await settle(d);
        await tap(d, 'elec01', { type: 'zeroElectrometer' }, 0.4);
        await tap(d, 'cref01', { type: 'placeRef', on: true }, 0.5);
        await tap(d, 'elec01', { type: 'calibrateElectrometer' }, 0.4);
        await tap(d, 'cref01', { type: 'placeRef', on: false }, 0.4);
      },
    },
    {
      part: 'C', key: 'components',
      run: async (d) => {
        d.station('A');
        await d.wait(0.8);
        if (d.w.supply.on) await tap(d, 'supply01', { type: 'supplyPower', on: false });
        await tap(d, 'switch01', { type: 'setSwitch', pos: 'open' });
        if (d.w.slots.rp) await tap(d, d.w.slots.rp, { type: 'placePart', id: d.w.slots.rp, slot: null });
        ids.r2 = await ohm(d, 'r56k');
        ids.r1 = await ohm(d, 'r100k');
        d.station('A');
        if (d.w.slots.c !== 'c10u') {
          if (d.w.slots.c) await tap(d, d.w.slots.c, { type: 'placePart', id: d.w.slots.c, slot: null });
          await tap(d, 'c10u', { type: 'placePart', id: 'c10u', slot: 'c', reversed: false }, 0.6);
        } else if (d.w.capReversed) await tap(d, 'c10u', { type: 'flipCap' });
        d.station('C');
        await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'V' });
        await tap(d, 'probes01', { type: 'placeProbes', at: 'C' }, 0.5);
        await settle(d);
        await eyeLevel(d, 'dmm01');
        ids.v0 = d.c.readMeter()?.id ?? '';
        await d.wait(0.8);
        lens(null);
        d.station('C');
        await tap(d, 'probes01', { type: 'placeProbes', at: 'none' });
        await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'off' });
      },
    },
    {
      part: 'A', key: 'build',
      run: async (d) => {
        d.station('A');
        await d.wait(0.8);
        await tap(d, 'ch1p', { type: 'setTip', ch: 'ch1', at: 'N1' }, 0.5);
        await tap(d, 'ch2p', { type: 'setTip', ch: 'ch2', at: 'N2' }, 0.5);
        await tap(d, 'scope01', { type: 'setVdiv', ch: 'ch1', v: ROUTE_RC_F26.vdiv });
        await tap(d, 'scope01', { type: 'setVdiv', ch: 'ch2', v: ROUTE_RC_F26.vdiv });
        await tap(d, 'supply01', { type: 'setSupplyMode', mode: 'dc' });
        await d.press('supply01', undefined, 0.2);
        await d.steps01(d.w.supply.setV, ROUTE_RC_F26.V, 0.5, (v) => void D(d, { type: 'setSupplyV', v: Math.round(v * 10) / 10 }), 0.05);
        D(d, { type: 'setSupplyV', v: ROUTE_RC_F26.V });
        d.endPress();
        await tap(d, 'supply01', { type: 'supplyPower', on: true }, 0.4);
      },
    },
    {
      part: 'A', key: 'charge',
      run: async (d) => {
        d.station('A');
        await tap(d, 'scope01', { type: 'setTdiv', s: ROUTE_RC_F26.tdivLong });
        await capture(d, 'rise', 'charge');
        await eyeLevel(d, 'scope01');
        lens('scope01');
        await d.wait(0.8);
        const win = 10 * d.w.scope.tdiv;
        for (const f of CHARGE_CURSORS_F26) {
          ids.pts.push(d.c.readCursor('ch2', f * win)?.id ?? '');
          await d.wait(0.4);
        }
        const inf = d.c.readCursor('ch2', win);
        ids.inf = inf?.id ?? '';
        await d.wait(0.5);
        ids.cross = d.c.readCrossing('ch2', Math.round(0.632 * (inf?.value ?? 0) * 1000) / 1000)?.id ?? '';
        await d.wait(1);
        lens(null);
      },
    },
    {
      part: 'A', key: 'discharge',
      run: async (d) => {
        await dischargeOnce(d);
        d.station('D');
        await tap(d, 'switch01', { type: 'setSwitch', pos: 'open' });
        d.station('A');
        await tap(d, 'r100k', { type: 'placePart', id: 'r100k', slot: null }, 0.5);
        await tap(d, 'r56k', { type: 'placePart', id: 'r56k', slot: 'rs' }, 0.5);
        await tap(d, 'scope01', { type: 'setTdiv', s: ROUTE_RC_F26.tdivShort });
        await capture(d, 'rise', 'charge');
        await dischargeOnce(d);
        d.station('D');
        await tap(d, 'switch01', { type: 'setSwitch', pos: 'open' });
      },
    },
    {
      part: 'A', key: 'square',
      run: async (d) => {
        const S = ROUTE_SQUARE_F26;
        d.station('A');
        await d.wait(0.6);
        await tap(d, 'supply01', { type: 'supplyPower', on: false });
        await tap(d, 'switch01', { type: 'setSwitch', pos: 'open' });
        await tap(d, 'c10u', { type: 'placePart', id: 'c10u', slot: null }, 0.5);
        await tap(d, 'c100n', { type: 'placePart', id: 'c100n', slot: 'c' }, 0.5);
        await tap(d, 'r56k', { type: 'placePart', id: 'r56k', slot: null }, 0.5);
        await tap(d, 'r1k', { type: 'placePart', id: 'r1k', slot: 'rs' }, 0.5);
        await tap(d, 'supply01', { type: 'setSupplyMode', mode: 'square' });
        await tap(d, 'supply01', { type: 'setSupplyV', v: S.A });
        await tap(d, 'supply01', { type: 'setSupplyFreq', hz: S.hz });
        await tap(d, 'scope01', { type: 'setVdiv', ch: 'ch1', v: S.vdiv });
        await tap(d, 'scope01', { type: 'setVdiv', ch: 'ch2', v: S.vdiv });
        await tap(d, 'scope01', { type: 'setTdiv', s: S.tdiv });
        await tap(d, 'supply01', { type: 'supplyPower', on: true });
        await tap(d, 'switch01', { type: 'setSwitch', pos: 'charge' });
        await worldWait(d, 0.5);
        await tap(d, 'scope01', { type: 'setTrigger', mode: 'rise' });
        await tap(d, 'scope01', { type: 'armScope' });
        await waitRun(d, 1);
        await eyeLevel(d, 'scope01');
        lens('scope01');
        await d.wait(0.8);
        const half = 1 / (2 * S.hz);
        ids.sqLo = d.c.readCursor('ch2', 0)?.id ?? '';
        await d.wait(0.5);
        ids.sqHi = d.c.readCursor('ch2', half * 0.96)?.id ?? '';
        await d.wait(0.5);
        ids.sqCross = d.c.readCrossing('ch2', 0)?.id ?? '';
        await d.wait(1);
        lens(null);
        d.station('A');
        await tap(d, 'supply01', { type: 'supplyPower', on: false });
        await tap(d, 'switch01', { type: 'setSwitch', pos: 'discharge' });
        await worldWait(d, 0.2);
        await tap(d, 'switch01', { type: 'setSwitch', pos: 'open' });
        await tap(d, 'supply01', { type: 'setSupplyMode', mode: 'dc' });
      },
    },
    {
      part: 'B', key: 'plates',
      run: async (d) => {
        d.station('B');
        await d.wait(1);
        if (d.w.plates.slabF > 0) await slab(d, 0);
        await screw(d, ROUTE_PLATES_F26.gapMm);
        await tap(d, 'plates01', { type: 'lockCarriage', on: true }, 0.4);
        await eyeLevel(d, 'vernier');
        ids.gap = d.c.readGap('inner')?.id ?? '';
        await d.wait(1);
        lens(null);
        d.station('B');
        await tap(d, 'battery01', { type: 'connectBattery', on: true }, 0.5);
        await plateRead(d);
        await slab(d, 1);
        await plateRead(d);
        await tap(d, 'battery01', { type: 'connectBattery', on: false }, 0.5);
        await slab(d, 0);
        await plateRead(d);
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
        for (const tab of ['setup', 'comp', 'charge', 'discharge', 'square', 'plates', 'calc', 'analysis']) {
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
        if (d.w.recording !== null || d.w.scope.armed) D(d, { type: 'stopScope' });
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        await tap(d, 'supply01', { type: 'supplyPower', on: false });
        d.station('D');
        await d.wait(0.6);
        await tap(d, 'switch01', { type: 'setSwitch', pos: 'discharge' });
        D(d, { type: 'dischargeKey', on: true });
        await d.press('switch01', undefined, 0.2);
        await worldWait(d, 1);
        D(d, { type: 'dischargeKey', on: false });
        d.endPress();
        await tap(d, 'switch01', { type: 'setSwitch', pos: 'open' });
        d.station('B');
        await tap(d, 'battery01', { type: 'connectBattery', on: false });
        await tap(d, 'plates01', { type: 'groundPlates' }, 0.4);
        d.station('C');
        await tap(d, 'probes01', { type: 'placeProbes', at: 'none' });
        await tap(d, 'dmm01', { type: 'setMeterMode', mode: 'off' });
        await worldWait(d, 0.5);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
