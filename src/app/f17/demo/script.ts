/**
 * Guion de la demostración de F17: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; sensor de fuerza conectado, trabado, en cero y calibrado con la pesa patrón; sonda en cero y
 * electrómetro a tierra; papel cableado y voltímetro en cero; esferas A y B cargadas con la varilla y serie F(r) de 30 a
 * 8 cm leída de frente, con tres repeticiones a 10 cm; superposición con dos y tres fuentes y potencial en Q; mapa del
 * papel a 5 V; libreta y cierre con todo descargado). Usa la misma ruta que las pruebas de integración (route.ts), en
 * el mismo orden. No genera nota.
 */
import type { DemoDirectorF17, DemoStepF17 } from './director';
import type { F17Notebook } from '../../../practices/practice-f17/notebook';
import type { F17Command } from '../../../simulation/f17-world/commands';
import type { ChargeId } from '../../../simulation/f17-world/types';
import type { EyeTargetF17 } from '../../../engine/f17/F17Lab3D';
import { fillNotebookF17 } from '../../../practices/practice-f17/notebook-fill';
import { INSPECT_F17, emptyRouteIdsF17, routeRangeF17 } from '../../../practices/practice-f17/route';
import { ROUTE_BOARD_F17, ROUTE_COULOMB_F17, ROUTE_MAP_F17 } from '../../../practices/practice-f17';
import { CHARGE_IDS } from '../../../simulation/f17-world/conservation';
import { useF17 } from '../store';

export interface DemoUiHooksF17 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F17Notebook) => void): void;
}

const CONDUCTOR: Record<ChargeId, string> = { A: 'sphereA', B: 'sphereB', c1: 'c1', c2: 'c2', c3: 'c3', probe: 'probe01' };

export function buildDemoScriptF17(ui: DemoUiHooksF17): DemoStepF17[] {
  const ids = emptyRouteIdsF17();
  const D = (d: DemoDirectorF17, c: F17Command) => d.dispatch(c);
  const lens = (target: string | null) => useF17.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO. */
  const worldUntil = async (d: DemoDirectorF17, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF17, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (de frente y a la altura de la escala) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF17, target: EyeTargetF17) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(3);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF17, id: string, c: F17Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  /** Fija la carga en el generador, toca el borne con la varilla y luego el conductor. */
  const charge = async (d: DemoDirectorF17, target: ChargeId, nc: number) => {
    await tap(d, 'gen01', { type: 'setCharge', nc }, 0.3);
    await d.press('wand01', undefined, 0.2);
    d.endPress();
    return (await tap(d, CONDUCTOR[target], { type: 'chargeSphere', target }, 0.4)).id ?? '';
  };

  const ground = async (d: DemoDirectorF17, target: ChargeId) => {
    await d.press('ground01', undefined, 0.15);
    d.endPress();
    await tap(d, CONDUCTOR[target], { type: 'groundSphere', target }, 0.3);
  };

  /** Mueve el carro de B a pasos (como girar el tornillo del riel). */
  const carriage = async (d: DemoDirectorF17, cm: number) => {
    await d.press('sphereB', undefined, 0.2);
    await d.steps01(d.w.coulomb.railCm, cm, 2, (v) => void D(d, { type: 'moveCarriage', rCm: Math.round(v * 10) / 10 }), 0.04);
    D(d, { type: 'moveCarriage', rCm: cm });
    d.endPress();
  };

  /** Lee la regla y la fuerza tras la espera del sensor, cada una desde su vista de frente. */
  const coulombPoint = async (d: DemoDirectorF17, rail: number) => {
    await carriage(d, rail);
    await d.fast(3, () => worldWait(d, ROUTE_COULOMB_F17.waitS));
    await eyeLevel(d, 'ruler');
    const x = d.c.readRuler()?.id ?? '';
    await d.wait(0.5);
    await eyeLevel(d, 'force01');
    const f = d.c.readForce()?.id ?? '';
    await d.wait(0.6);
    lens(null);
    d.station('B');
    return { x, f };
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
        for (const id of INSPECT_F17) {
          await d.press(id, undefined, 0.15);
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
        if (d.w.safety.block) {
          D(d, { type: 'pressTip', on: false });
          D(d, { type: 'setMeterMode', mode: 'V' });
          D(d, { type: 'setVoltage', v: 0 });
          D(d, { type: 'acknowledge' });
        }
        if (d.w.supply.on) await tap(d, 'source01', { type: 'supplyPower', on: false });
        for (const id of CHARGE_IDS) if (Math.abs(d.w.q[id]) > 0) await ground(d, id);
        d.station('B');
        await d.wait(0.8);
        await tap(d, 'force01', { type: 'connectForce', on: true });
        await tap(d, 'force01', { type: 'secureSensor', on: true });
        D(d, { type: 'tiltForce', deg: 0 });
        await tap(d, 'force01', { type: 'setForceRate', hz: d.w.params.force.rates[d.w.params.force.rates.length - 1] });
        await tap(d, 'force01', { type: 'setForceRange', idx: 0 });
        if (d.w.coulomb.shieldIn) await tap(d, 'shield01', { type: 'placeShield', on: false });
      },
    },
    {
      part: 'A', key: 'calib',
      run: async (d) => {
        d.station('B');
        await worldWait(d, 2);
        await tap(d, 'force01', { type: 'zeroForce' }, 0.4);
        await tap(d, 'calmass01', { type: 'placeCalMass', on: true }, 0.5);
        await d.fast(3, () => worldWait(d, ROUTE_COULOMB_F17.waitS));
        await tap(d, 'force01', { type: 'calibrateForce' }, 0.4);
        await tap(d, 'calmass01', { type: 'placeCalMass', on: false }, 0.4);
        await tap(d, 'force01', { type: 'setForceRange', idx: routeRangeF17(d.w) });
        d.station('D');
        await d.wait(0.8);
        await tap(d, 'probemeter01', { type: 'connectProbe', on: true });
        await tap(d, 'electrometer01', { type: 'groundElectrometer', on: true });
        await worldWait(d, d.w.params.probe.settleS + 0.2);
        await tap(d, 'probemeter01', { type: 'zeroProbe' }, 0.4);
        d.station('E');
        await d.wait(0.8);
        const pp = d.w.paper.elec;
        if (pp.elecR.py !== pp.elecL.py) await tap(d, 'elecR', { type: 'moveElectrode', id: 'elecR', px: pp.elecR.px, py: pp.elecL.py });
        await tap(d, 'elecR', { type: 'connectLead', id: 'elecR', to: '+' });
        await tap(d, 'elecL', { type: 'connectLead', id: 'elecL', to: '-' });
        await tap(d, 'meter01', { type: 'connectCom', to: 'elecL' });
        await tap(d, 'meter01', { type: 'setMeterMode', mode: 'V' });
        await tap(d, 'tip01', { type: 'moveTip', px: ROUTE_MAP_F17.zeroAt[0], py: ROUTE_MAP_F17.zeroAt[1] });
        D(d, { type: 'pressTip', on: true });
        await tap(d, 'meter01', { type: 'zeroMeter' }, 0.4);
        D(d, { type: 'pressTip', on: false });
        await tap(d, 'source01', { type: 'setVoltage', v: ROUTE_MAP_F17.v });
        d.station('B');
        await carriage(d, ROUTE_COULOMB_F17.chargeRail);
        await d.fast(3, () => worldWait(d, ROUTE_COULOMB_F17.waitS));
        await eyeLevel(d, 'ruler');
        ids.ruler0 = d.c.readRuler()?.id ?? '';
        await d.wait(0.6);
        lens(null);
      },
    },
    {
      part: 'B', key: 'coulomb',
      run: async (d) => {
        const C = ROUTE_COULOMB_F17;
        d.station('B');
        await d.wait(0.8);
        await carriage(d, C.chargeRail);
        ids.q1 = await charge(d, 'A', d.w.protocol.qA);
        ids.q2 = await charge(d, 'B', d.w.protocol.qB);
        for (const r of C.rails) {
          const p = await coulombPoint(d, r);
          ids.rulers.push(p.x);
          ids.forces.push(p.f);
          if (r === C.repeatAt) ids.repeats.push(p.f);
        }
        while (ids.repeats.length < 3) {
          await carriage(d, C.repeatAway);
          await worldWait(d, 1);
          ids.repeats.push((await coulombPoint(d, C.repeatAt)).f);
        }
        await carriage(d, C.chargeRail);
        await ground(d, 'A');
        await ground(d, 'B');
      },
    },
    {
      part: 'C', key: 'superposition',
      run: async (d) => {
        const B = ROUTE_BOARD_F17;
        d.station('C');
        await d.wait(1);
        await tap(d, 'probe01', { type: 'moveProbe', gx: B.probe.gx, gy: B.probe.gy });
        await tap(d, 'vprobe01', { type: 'moveVProbe', gx: B.vprobe.gx, gy: B.vprobe.gy });
        if (d.w.board.sources.c3.on) await tap(d, 'c3', { type: 'placeSource', id: 'c3', on: false });
        const pr = d.w.protocol;
        await charge(d, 'c1', pr.c1);
        await charge(d, 'c2', pr.c2);
        ids.qTest = await charge(d, 'probe', pr.probe);
        await worldWait(d, B.settleS);
        d.station('D');
        await eyeLevel(d, 'probemeter01');
        ids.two = [d.c.readProbe('x')?.id ?? '', d.c.readProbe('y')?.id ?? ''];
        await d.wait(0.8);
        await eyeLevel(d, 'electrometer01');
        ids.potential = d.c.readPotential()?.id ?? '';
        await d.wait(0.8);
        lens(null);
        d.station('C');
        await tap(d, 'c3', { type: 'placeSource', id: 'c3', on: true }, 0.5);
        await charge(d, 'c3', pr.c3);
        await worldWait(d, B.settleS);
        d.station('D');
        await eyeLevel(d, 'probemeter01');
        ids.three = [d.c.readProbe('x')?.id ?? '', d.c.readProbe('y')?.id ?? ''];
        await d.wait(0.8);
        lens(null);
        d.station('C');
        for (const id of ['c1', 'c2', 'c3', 'probe'] as const) await ground(d, id);
      },
    },
    {
      part: 'E', key: 'map',
      run: async (d) => {
        d.station('E');
        await d.wait(1);
        await tap(d, 'source01', { type: 'setVoltage', v: ROUTE_MAP_F17.v });
        await tap(d, 'source01', { type: 'supplyPower', on: true }, 0.4);
        await worldWait(d, 0.5);
        await eyeLevel(d, 'source01');
        ids.supply = d.c.readSupply()?.id ?? '';
        await d.wait(0.6);
        d.station('E');
        for (const [px, py] of ROUTE_MAP_F17.points) {
          await tap(d, 'tip01', { type: 'moveTip', px, py }, 0.2);
          D(d, { type: 'pressTip', on: true });
          await worldWait(d, 0.2);
          ids.map.push(d.c.readVoltage()?.id ?? '');
          await d.wait(0.4);
          D(d, { type: 'pressTip', on: false });
        }
        lens(null);
        await tap(d, 'source01', { type: 'supplyPower', on: false });
      },
    },
    {
      part: 'F', key: 'notebook',
      run: async (d) => {
        d.station('F');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF17(d.w, ids, nb);
        });
        for (const tab of ['setup', 'coulomb', 'superposition', 'map', 'calc', 'analysis']) {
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
        if (d.w.supply.on) await tap(d, 'source01', { type: 'supplyPower', on: false });
        if (d.w.tip.pressed) D(d, { type: 'pressTip', on: false });
        if (d.w.coulomb.calIn) await tap(d, 'calmass01', { type: 'placeCalMass', on: false });
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        d.station('C');
        for (const id of CHARGE_IDS) if (Math.abs(d.w.q[id]) > 0) await ground(d, id);
        await worldWait(d, 0.5);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
