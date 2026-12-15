/**
 * Guion de la demostración de F22: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; circuito fuente → amperímetro → placa → fuente con la salida apagada; sonda y sensor en cero;
 * placa de 3 cm trabada en el entrehierro y balanza tarada sin corriente; B del entrehierro con la sonda y largo de la
 * placa con la regla de frente; F contra I con una fila invertida, contra L y contra B; varilla y espira en el
 * electroimán a varios ángulos; libreta y cierre seguro). Sigue la ruta de las pruebas (route.ts) en el mismo orden.
 * No genera nota.
 */
import type { DemoDirectorF22, DemoStepF22 } from './director';
import type { F22Notebook } from '../../../practices/practice-f22/notebook';
import type { F22Command } from '../../../simulation/f22-world/commands';
import type { F22World, PlateId } from '../../../simulation/f22-world/types';
import type { EyeTargetF22 } from '../../../engine/f22/F22Lab3D';
import { fillNotebookF22 } from '../../../practices/practice-f22/notebook-fill';
import { ARM_DOWN_F22, ARM_UP_F22, INSPECT_F22, emptyRouteIdsF22 } from '../../../practices/practice-f22/route';
import { ROUTE_CURRENTS_F22, ROUTE_I_F22, ROUTE_LOOP_F22, ROUTE_MAGNETS_F22, ROUTE_PLATES_F22, ROUTE_ROD_F22 } from '../../../practices/practice-f22';
import { balanceSettledF22, currentOnF22, emTransientF22, sourceTransientF22, teslaDisplayF22 } from '../../../simulation/f22-world/world';
import { useF22 } from '../store';

export interface DemoUiHooksF22 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F22Notebook) => void): void;
}

export function buildDemoScriptF22(ui: DemoUiHooksF22): DemoStepF22[] {
  const ids = emptyRouteIdsF22();
  const D = (d: DemoDirectorF22, c: F22Command) => d.dispatch(c);
  const lens = (target: string | null) => useF22.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO. */
  const worldUntil = async (d: DemoDirectorF22, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF22, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (de frente y a la altura de la pantalla) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF22, target: EyeTargetF22) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(3);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF22, id: string, c: F22Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  /** Espera a que se estabilicen la fuente, la balanza, la sonda, el sensor y el campo (como route.settle). */
  const settle = async (d: DemoDirectorF22) => {
    const ok = (x: F22World) => !sourceTransientF22(x) && !emTransientF22(x) && balanceSettledF22(x) && x.timeS >= Math.max(x.probe.settleUntil, x.fsensor.settleUntil) && Math.abs(x.stage.omega) < 0.5;
    await d.fast(3, () => worldUntil(d, () => ok(d.w), 40));
    await worldWait(d, 0.2);
  };

  const deenergize = async (d: DemoDirectorF22) => {
    if (d.w.source.output) await tap(d, 'source01', { type: 'sourceOutput', on: false });
    await worldUntil(d, () => !currentOnF22(d.w), 5);
  };

  const wire = async (d: DemoDirectorF22, load: 'holder' | 'stage' | null) => {
    await deenergize(d);
    await tap(d, 'leads01', { type: 'connectLead', lead: 'red', to: load ? 'ammeter' : null }, 0.25);
    await tap(d, 'leads01', { type: 'connectLead', lead: 'black', to: load }, 0.25);
    await tap(d, 'leads01', { type: 'connectLead', lead: 'blue', to: load }, 0.25);
    for (const lead of ['red', 'black', 'blue'] as const) if (!d.w.leads[lead].tight) await tap(d, 'leads01', { type: 'tightenLead', lead }, 0.2);
  };

  const probeAt = async (d: DemoDirectorF22, at: 'rest' | 'gap' | 'em') => {
    await tap(d, 'probe01', { type: 'placeProbe', at }, 0.3);
    await worldWait(d, 0.3);
    if (at !== 'rest' && teslaDisplayF22(d.w).over) D(d, { type: 'setProbeRange', idx: 1 });
  };

  const arm = async (d: DemoDirectorF22, z: number) => {
    await d.press('stand01', undefined, 0.2);
    await d.steps01(d.w.stand.armZ, z, 5, (v) => void D(d, { type: 'setArm', z: Math.round(v * 100) / 100 }), 0.03);
    D(d, { type: 'setArm', z });
    d.endPress();
  };

  const plate = async (d: DemoDirectorF22, p: PlateId) => {
    await deenergize(d);
    await arm(d, ARM_UP_F22);
    if (d.w.stand.plate !== p) await tap(d, 'plate01', { type: 'mountPlate', plate: p }, 0.4);
    await tap(d, 'stand01', { type: 'clampPlate', on: true }, 0.3);
    await arm(d, ARM_DOWN_F22);
  };

  const tare = async (d: DemoDirectorF22) => {
    await deenergize(d);
    await settle(d);
    await tap(d, 'balance01', { type: 'tareBalance' }, 0.3);
    await settle(d);
  };

  const readI = async (d: DemoDirectorF22) => {
    await eyeLevel(d, 'ammeter01');
    const id = d.c.readCurrent()?.id ?? '';
    await d.wait(0.6);
    lens(null);
    return id;
  };

  const measureMass = async (d: DemoDirectorF22, a: number): Promise<[string, string]> => {
    d.station('A');
    D(d, { type: 'setCurrent', a });
    if (!d.w.source.output) await tap(d, 'source01', { type: 'sourceOutput', on: true });
    await settle(d);
    const i = await readI(d);
    await eyeLevel(d, 'balance01');
    const m = d.c.readMass()?.id ?? '';
    await d.wait(0.6);
    lens(null);
    return [i, m];
  };

  const readField = async (d: DemoDirectorF22) => {
    await eyeLevel(d, 'tesla01');
    const id = d.c.readField()?.id ?? '';
    await d.wait(0.6);
    lens(null);
    return id;
  };

  const readRuler = async (d: DemoDirectorF22) => {
    await eyeLevel(d, 'ruler:plate');
    const id = d.c.readRuler()?.id ?? '';
    await d.wait(0.6);
    lens(null);
    return id;
  };

  const turn = async (d: DemoDirectorF22, deg: number) => {
    await tap(d, 'stage01', { type: 'lockStage', on: false }, 0.2);
    await d.press('stage01', undefined, 0.2);
    await d.steps01(d.w.stage.theta, deg, 10, (v) => void D(d, { type: 'setAngle', deg: Math.round(v) }), 0.03);
    D(d, { type: 'setAngle', deg });
    d.endPress();
    await tap(d, 'stage01', { type: 'lockStage', on: true }, 0.2);
  };

  const readStage = async (d: DemoDirectorF22, what: 'force' | 'torque'): Promise<[string, string, string]> => {
    await eyeLevel(d, 'stage01');
    const a = d.c.readAngle()?.id ?? '';
    await d.wait(0.4);
    const i = await readI(d);
    await eyeLevel(d, 'fsensor01');
    const f = (what === 'force' ? d.c.readForce() : d.c.readTorque())?.id ?? '';
    await d.wait(0.6);
    lens(null);
    d.station('C');
    return [a, i, f];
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
        for (const id of INSPECT_F22) {
          await d.press(id, undefined, 0.2);
          D(d, { type: 'inspect', target: id });
        }
        d.endPress();
      },
    },
    {
      part: 'A', key: 'wire',
      run: async (d) => {
        d.station('A');
        await d.wait(0.8);
        await deenergize(d);
        if (d.w.em.on) D(d, { type: 'emPower', on: false });
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        D(d, { type: 'setPolarity', p: 1 });
        D(d, { type: 'setCurrent', a: 0 });
        d.station('B');
        await arm(d, ARM_UP_F22);
        if (d.w.stand.dy !== 0) D(d, { type: 'alignStand', dy: 0 });
        d.station('A');
        await wire(d, 'holder');
        await tap(d, 'ammeter01', { type: 'setAmmeterRange', idx: 1 });
      },
    },
    {
      part: 'B', key: 'zero',
      run: async (d) => {
        d.station('B');
        await tap(d, 'probe01', { type: 'connectProbe', on: true });
        await probeAt(d, 'rest');
        if (d.w.probe.flipped) D(d, { type: 'flipProbe' });
        D(d, { type: 'setProbeRange', idx: 0 });
        await settle(d);
        await tap(d, 'tesla01', { type: 'zeroProbe' });
        await tap(d, 'fsensor01', { type: 'connectSensor', on: true });
        await settle(d);
        await tap(d, 'fsensor01', { type: 'zeroSensor' });
        d.station('B');
        if (d.w.magnets.flipped) D(d, { type: 'flipMagnets' });
        await tap(d, 'magnets01', { type: 'setMagnets', n: 5 }, 0.3);
        await plate(d, 'p3');
        await tare(d);
      },
    },
    {
      part: 'B', key: 'calibrate',
      run: async (d) => {
        d.station('B');
        await deenergize(d);
        await arm(d, ARM_UP_F22);
        await probeAt(d, 'gap');
        await settle(d);
        ids.bGap = await readField(d);
        d.station('B');
        await probeAt(d, 'rest');
        ids.lCal = await readRuler(d);
        d.station('B');
        await arm(d, ARM_DOWN_F22);
        await tare(d);
      },
    },
    {
      part: 'B', key: 'current',
      run: async (d) => {
        for (const a of ROUTE_CURRENTS_F22) {
          const [i, m] = await measureMass(d, a);
          ids.curI.push(i);
          ids.curM.push(m);
        }
        await deenergize(d);
        await tap(d, 'source01', { type: 'setPolarity', p: -1 });
        const [i, m] = await measureMass(d, ROUTE_I_F22);
        ids.curI.push(i);
        ids.curM.push(m);
        await deenergize(d);
        await tap(d, 'source01', { type: 'setPolarity', p: 1 });
      },
    },
    {
      part: 'B', key: 'length',
      run: async (d) => {
        for (const p of ROUTE_PLATES_F22) {
          d.station('B');
          await plate(d, p);
          ids.lenL.push(await readRuler(d));
          d.station('B');
          await tare(d);
          const [i, m] = await measureMass(d, ROUTE_I_F22);
          ids.lenI.push(i);
          ids.lenM.push(m);
        }
        d.station('B');
        await plate(d, 'p3');
      },
    },
    {
      part: 'B', key: 'field',
      run: async (d) => {
        for (const n of ROUTE_MAGNETS_F22) {
          d.station('B');
          await deenergize(d);
          await arm(d, ARM_UP_F22);
          await tap(d, 'magnets01', { type: 'setMagnets', n }, 0.3);
          await probeAt(d, 'gap');
          await settle(d);
          ids.fldB.push(await readField(d));
          d.station('B');
          await probeAt(d, 'rest');
          await arm(d, ARM_DOWN_F22);
          await tare(d);
          const [i, m] = await measureMass(d, ROUTE_I_F22);
          ids.fldI.push(i);
          ids.fldM.push(m);
        }
        await deenergize(d);
      },
    },
    {
      part: 'C', key: 'rod',
      run: async (d) => {
        await deenergize(d);
        d.station('B');
        await arm(d, ARM_UP_F22);
        d.station('E');
        await wire(d, 'stage');
        d.station('C');
        await tap(d, 'rod01', { type: 'mountStage', mount: 'rod' }, 0.4);
        await tap(d, 'fieldctl01', { type: 'emPower', on: true });
        D(d, { type: 'setField', t: ROUTE_ROD_F22.b });
        await probeAt(d, 'em');
        D(d, { type: 'setProbeRange', idx: 1 });
        await settle(d);
        ids.rodB = await readField(d);
        d.station('C');
        await tap(d, 'fsensor01', { type: 'zeroSensor' });
        D(d, { type: 'setCurrent', a: ROUTE_ROD_F22.i });
        await tap(d, 'source01', { type: 'sourceOutput', on: true });
        d.station('C');
        for (const deg of ROUTE_ROD_F22.angles) {
          await turn(d, deg);
          await settle(d);
          const [a, i, f] = await readStage(d, 'force');
          ids.rodA.push(a);
          ids.rodI.push(i);
          ids.rodF.push(f);
        }
        await deenergize(d);
      },
    },
    {
      part: 'D', key: 'loop',
      run: async (d) => {
        await deenergize(d);
        d.station('D');
        await tap(d, 'loop01', { type: 'mountStage', mount: 'loop' }, 0.4);
        await tap(d, 'fieldctl01', { type: 'emPower', on: true });
        D(d, { type: 'setField', t: ROUTE_LOOP_F22.b });
        await settle(d);
        ids.loopB = await readField(d);
        d.station('D');
        await tap(d, 'fsensor01', { type: 'zeroSensor' });
        D(d, { type: 'setCurrent', a: ROUTE_LOOP_F22.i });
        for (const deg of ROUTE_LOOP_F22.angles) {
          await deenergize(d);
          await turn(d, deg);
          await tap(d, 'source01', { type: 'sourceOutput', on: true });
          await settle(d);
          const [a, i, tq] = await readStage(d, 'torque');
          ids.loopA.push(a);
          ids.loopI.push(i);
          ids.loopT.push(tq);
        }
        await deenergize(d);
      },
    },
    {
      part: 'F', key: 'notebook',
      run: async (d) => {
        d.station('F');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF22(d.w, ids, nb);
        });
        for (const tab of ['setup', 'calib', 'current', 'length', 'field', 'rod', 'loop', 'calc', 'analysis']) {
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
        await deenergize(d);
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        D(d, { type: 'setCurrent', a: 0 });
        await tap(d, 'fieldctl01', { type: 'emPower', on: false });
        D(d, { type: 'setField', t: 0 });
        await d.fast(4, () => worldUntil(d, () => Math.abs(d.w.em.b) < 0.001 && d.w.thermal.loop <= d.w.params.thermal.safeC, 120));
        await wire(d, null);
        await probeAt(d, 'rest');
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
