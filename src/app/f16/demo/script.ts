/**
 * Guion de la demostración de F16: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; sondas conectadas en el hielo con su cero, barras trabadas, termopares en cero, balanza
 * tarada; bloques pesados y al baño a 80 °C; vaso vacío y agua pesados; termómetro de referencia leído de frente y
 * pendiente de las sondas; mezcla con aluminio y con cobre: agua, metal, traspaso rápido con la pinza, tapa y
 * agitado hasta el equilibrio; conducción en la barra de aluminio y en la de cobre con tres termopares; libreta y
 * cierre). Usa la misma ruta que las pruebas de integración (route.ts), en el mismo orden. No genera nota.
 */
import type { DemoDirectorF16, DemoStepF16 } from './director';
import type { F16Notebook } from '../../../practices/practice-f16/notebook';
import type { F16Command } from '../../../simulation/f16-world/commands';
import type { BarId, BlockId, Metal, ProbeId, TcId } from '../../../simulation/f16-world/types';
import type { EyeTargetF16 } from '../../../engine/f16/F16Lab3D';
import { fillNotebookF16 } from '../../../practices/practice-f16/notebook-fill';
import { BLOCK_OF_METAL, INSPECT_F16, TCS_F16, emptyRouteIdsF16 } from '../../../practices/practice-f16/route';
import { ROUTE_COND_F16, ROUTE_MIX_F16 } from '../../../practices/practice-f16';
import { meanWaterF16, probeSettledF16 } from '../../../simulation/f16-world/world';
import { useF16 } from '../store';

export interface DemoUiHooksF16 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F16Notebook) => void): void;
}

export function buildDemoScriptF16(ui: DemoUiHooksF16): DemoStepF16[] {
  const ids = emptyRouteIdsF16();
  const D = (d: DemoDirectorF16, c: F16Command) => d.dispatch(c);
  const lens = (target: string | null) => useF16.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO. */
  const worldUntil = async (d: DemoDirectorF16, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF16, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (de frente y a la altura de la escala) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF16, target: EyeTargetF16) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(3);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF16, id: string, c: F16Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  const settledProbes = (d: DemoDirectorF16, ps: ProbeId[]) => ps.every((p) => probeSettledF16(d.w, p));
  const bathReady = (d: DemoDirectorF16) => {
    const w = d.w;
    return w.bath.T > ROUTE_MIX_F16.bathC - 0.6 && Math.abs(w.bath.dTdt) < 0.005
      && (['blockAl', 'blockCu'] as const).every((b) => w.blocks[b].place !== 'bath' || Math.abs(w.blocks[b].T - w.bath.T) < 0.2);
  };
  const cupStable = (d: DemoDirectorF16) => {
    const w = d.w;
    return Math.abs(w.cup.Tup - w.cup.Tlow) < 0.05 && Math.abs(w.evidence.__dTdtCup ?? 0) < 0.004 && probeSettledF16(w, 'probe1');
  };

  /** Espera la balanza (tiempo del mundo). */
  const settleBalance = async (d: DemoDirectorF16) => {
    await worldUntil(d, () => d.w.timeS >= d.w.balance.settleUntil, 5);
    await worldWait(d, 0.2);
  };

  /** Bloque con la pinza: del lugar donde está a `place`. */
  const move = async (d: DemoDirectorF16, id: BlockId, place: 'rack' | 'bath' | 'cal' | 'balance', pause = 0.4) => {
    await tap(d, 'tongs01', { type: 'grabBlock', id, tool: 'tongs' }, pause);
    await d.press(id, undefined, 0.4);
    D(d, { type: 'placeBlock', id, place, dropCm: 1 });
    d.endPress();
  };

  /** Pesa un bloque en el platillo y lo deja en `to`. */
  const weighBlock = async (d: DemoDirectorF16, id: BlockId, to: 'bath' | 'rack') => {
    d.station('D');
    await d.wait(0.8);
    await move(d, id, 'balance');
    await settleBalance(d);
    await eyeLevel(d, 'balance01');
    const r = d.c.readMass()?.id ?? '';
    await d.wait(0.6);
    lens(null);
    d.station('D');
    await move(d, id, to);
    return r;
  };

  /** Agua del ensayo: vaso vacío al platillo (se lee y se tara), probeta, volcado, masa del agua y vuelta a la camisa. */
  const fillCup = async (d: DemoDirectorF16, weighCup: boolean) => {
    d.station('C');
    await d.wait(0.8);
    if (d.w.cup.lid) await tap(d, 'lid01', { type: 'setLid', on: false });
    await tap(d, 'cup01', { type: 'moveCup', to: 'balance' }, 0.5);
    await settleBalance(d);
    if (weighCup) {
      await eyeLevel(d, 'balance01');
      ids.cup = d.c.readMass()?.id ?? '';
      await d.wait(0.6);
      lens(null);
      d.station('C');
    }
    await tap(d, 'balance01', { type: 'tareBalance' });
    await tap(d, 'jug01', { type: 'fillCylinder', ml: ROUTE_MIX_F16.waterMl }, 0.5);
    await eyeLevel(d, 'cyl01');
    ids.vol.push(d.c.readCylinder()?.id ?? '');
    await d.wait(0.6);
    lens(null);
    d.station('C');
    await tap(d, 'cyl01', { type: 'pourCylinder' }, 0.5);
    await settleBalance(d);
    await eyeLevel(d, 'balance01');
    ids.mw.push(d.c.readMass()?.id ?? '');
    await d.wait(0.6);
    lens(null);
    d.station('B');
    await tap(d, 'cup01', { type: 'moveCup', to: 'jacket' }, 0.5);
  };

  /** Agita de a 6 golpes cada 5 s hasta que se cumpla `ok` (plazo en tiempo del mundo). */
  const stirUntil = async (d: DemoDirectorF16, ok: () => boolean, maxS: number) => {
    const t0 = d.w.timeS;
    await d.fast(6, async () => {
      while (!ok() && d.w.timeS - t0 < maxS) {
        await tap(d, 'stirrer01', { type: 'stir', strokes: ROUTE_MIX_F16.strokes }, 0.1);
        await worldWait(d, 5);
      }
    });
  };

  /** Una mezcla (fila k): agua y metal leídos, traspaso con la pinza, tapa, agitado y T de equilibrio. */
  const mix = async (d: DemoDirectorF16, metal: Metal, k: number) => {
    const id = BLOCK_OF_METAL[metal];
    if (k > 0) {
      d.station('B');
      await d.wait(0.8);
      await tap(d, 'lid01', { type: 'setLid', on: false });
      for (const b of ['blockAl', 'blockCu'] as const) if (d.w.blocks[b].place === 'cal') await move(d, b, 'rack');
      await tap(d, 'probe1', { type: 'placeProbe', id: 'probe1', place: 'rack' });
      await tap(d, 'waste01', { type: 'emptyCup' }, 0.5);
      await fillCup(d, false);
    }
    d.station('B');
    await d.wait(0.8);
    if (d.w.probes.probe1.range !== 'low') await tap(d, 'meter01', { type: 'setProbeRange', id: 'probe1', range: 'low' });
    if (d.w.cup.lid) await tap(d, 'lid01', { type: 'setLid', on: false });
    await tap(d, 'probe1', { type: 'placeProbe', id: 'probe1', place: 'cal' }, 0.5);
    D(d, { type: 'setProbeTip', id: 'probe1', cm: ROUTE_MIX_F16.tipCm });
    await tap(d, 'lid01', { type: 'setLid', on: true });
    if (d.w.blocks[id].place !== 'bath') await move(d, id, 'bath');
    if (d.w.probes.probe2.place !== 'bath') await tap(d, 'probe2', { type: 'placeProbe', id: 'probe2', place: 'bath' });
    await stirUntil(d, () => cupStable(d) && bathReady(d) && probeSettledF16(d.w, 'probe2'), ROUTE_MIX_F16.maxWaitS);
    lens('meter01');
    ids.tw0[k] = d.c.readProbe('probe1')?.id ?? '';
    await d.wait(0.6);
    ids.tm0[k] = d.c.readProbe('probe2')?.id ?? '';
    await d.wait(0.6);
    lens(null);
    // Traspaso: tapa fuera, pinza, bloque al vaso desde poca altura, tapa puesta.
    d.station('A');
    await tap(d, 'lid01', { type: 'setLid', on: false }, 0.1);
    await tap(d, 'tongs01', { type: 'grabBlock', id, tool: 'tongs' }, 0.2);
    await worldWait(d, 2);
    d.station('B');
    await d.press('cup01', undefined, 0.3);
    D(d, { type: 'placeBlock', id, place: 'cal', dropCm: 1 });
    d.endPress();
    await tap(d, 'lid01', { type: 'setLid', on: true }, 0.1);
    const tIn = d.w.timeS;
    await stirUntil(d, () => d.w.timeS - tIn > 60 && cupStable(d) && Math.abs(meanWaterF16(d.w) - d.w.blocks[id].T) < 0.1, ROUTE_MIX_F16.maxWaitS);
    lens('meter01');
    ids.teq[k] = d.c.readProbe('probe1')?.id ?? '';
    await d.wait(1);
    lens(null);
  };

  /** Una barra (fila k): termopares, regla, registro, acople, retardos y T finales. */
  const conduction = async (d: DemoDirectorF16, bar: BarId, k: number) => {
    d.station('E');
    await d.wait(0.8);
    if (d.w.source.bar) {
      await tap(d, 'source01', { type: 'sourcePower', on: false });
      await tap(d, 'source01', { type: 'coupleSource', bar: null });
    }
    await tap(d, 'logger01', { type: 'setInterval', s: ROUTE_COND_F16.intervalS });
    for (const [i, tc] of TCS_F16.entries()) {
      await tap(d, tc, { type: 'clipTc', id: tc, bar, xCm: ROUTE_COND_F16.xs[i] }, 0.4);
      D(d, { type: 'tiltTc', id: tc, deg: 0 });
    }
    ids.x[k] = [];
    for (const tc of TCS_F16) {
      await eyeLevel(d, `ruler:${tc}` as EyeTargetF16);
      ids.x[k].push(d.c.readRuler(tc as TcId)?.id ?? '');
      await d.wait(0.5);
    }
    lens(null);
    d.station('E');
    await tap(d, 'source01', { type: 'sourcePower', on: true });
    await d.fast(8, () => worldUntil(d, () => d.w.source.T > d.w.params.source.setpointC - 0.6, 400));
    await tap(d, 'logger01', { type: 'startRecording' });
    await worldWait(d, 1);
    await tap(d, 'source01', { type: 'coupleSource', bar, end: 'metal' }, 0.3);
    lens('logger01');
    await d.fast(10, () => worldWait(d, ROUTE_COND_F16.recordS));
    await tap(d, 'logger01', { type: 'stopRecording' });
    await tap(d, 'source01', { type: 'sourcePower', on: false });
    await tap(d, 'source01', { type: 'coupleSource', bar: null });
    await d.wait(0.6);
    ids.d[k] = TCS_F16.map((tc) => d.c.readDelay(tc)?.id ?? '');
    await d.wait(0.6);
    ids.tEnd[k] = TCS_F16.map((tc) => d.c.readBarTemp(tc)?.id ?? '');
    await d.wait(1);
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
        for (const id of INSPECT_F16) {
          await d.press(id, undefined, 0.2);
          D(d, { type: 'inspect', target: id });
        }
        d.endPress();
      },
    },
    {
      part: 'A', key: 'prepare',
      run: async (d) => {
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        d.station('A');
        await d.wait(1);
        for (const id of ['probe1', 'probe2'] as const) {
          await tap(d, 'meter01', { type: 'connectProbe', id, on: true });
          if (d.w.probes[id].range !== 'high') D(d, { type: 'setProbeRange', id, range: 'high' });
          await tap(d, id, { type: 'placeProbe', id, place: 'ice' }, 0.5);
        }
        d.station('E');
        await d.wait(0.8);
        await tap(d, 'barAl', { type: 'lockStand', bar: 'barAl', on: true });
        await tap(d, 'barCu', { type: 'lockStand', bar: 'barCu', on: true });
        for (const id of TCS_F16) await tap(d, 'logger01', { type: 'connectTc', id, on: true }, 0.2);
        await tap(d, 'logger01', { type: 'zeroTcs' });
        d.station('C');
        await d.wait(0.6);
        if (d.w.cup.place === 'balance') {
          D(d, { type: 'setLid', on: false });
          D(d, { type: 'moveCup', to: 'jacket' });
        }
        await tap(d, 'balance01', { type: 'tareBalance' });
        d.station('E');
        await tap(d, 'source01', { type: 'sourcePower', on: true });
        d.station('A');
        await d.fast(3, () => worldUntil(d, () => settledProbes(d, ['probe1', 'probe2']), 40));
        await worldWait(d, 2);
        await tap(d, 'meter01', { type: 'zeroProbe', id: 'probe1' });
        await tap(d, 'meter01', { type: 'zeroProbe', id: 'probe2' });
      },
    },
    {
      part: 'A', key: 'calib',
      run: async (d) => {
        d.station('A');
        await tap(d, 'hotplate01', { type: 'setBathSetpoint', c: ROUTE_MIX_F16.bathC });
        await tap(d, 'hotplate01', { type: 'hotplatePower', on: true }, 0.5);
        ids.mm[0] = await weighBlock(d, 'blockAl', 'bath');
        ids.mm[1] = await weighBlock(d, 'blockCu', 'bath');
        await fillCup(d, true);
        await tap(d, 'lid01', { type: 'setLid', on: true });
        d.station('A');
        await d.fast(12, () => worldUntil(d, () => bathReady(d), 900));
        await tap(d, 'probe1', { type: 'placeProbe', id: 'probe1', place: 'bath' });
        await tap(d, 'probe2', { type: 'placeProbe', id: 'probe2', place: 'bath' });
        await d.fast(3, () => worldUntil(d, () => settledProbes(d, ['probe1', 'probe2']), 40));
        await worldWait(d, 2);
        await eyeLevel(d, 'thermo01');
        ids.ref = d.c.readThermometer()?.id ?? '';
        await d.wait(0.8);
        lens(null);
        d.station('A');
        await tap(d, 'meter01', { type: 'spanProbe', id: 'probe1' });
        await tap(d, 'meter01', { type: 'spanProbe', id: 'probe2' });
        ids.probeRef = d.c.readProbe('probe1')?.id ?? '';
        await d.wait(0.6);
        await tap(d, 'probe1', { type: 'placeProbe', id: 'probe1', place: 'ice' });
        await d.fast(3, () => worldUntil(d, () => settledProbes(d, ['probe1']), 40));
        await worldWait(d, 2);
        ids.ice = d.c.readProbe('probe1')?.id ?? '';
        await d.wait(0.8);
        lens(null);
      },
    },
    { part: 'B', key: 'mixAl', run: (d) => mix(d, 'al', 0) },
    { part: 'B', key: 'mixCu', run: (d) => mix(d, 'cu', 1) },
    { part: 'E', key: 'condAl', run: (d) => conduction(d, 'barAl', 0) },
    { part: 'E', key: 'condCu', run: (d) => conduction(d, 'barCu', 1) },
    {
      part: 'F', key: 'close',
      run: async (d) => {
        d.station('A');
        if (d.w.recording !== null) D(d, { type: 'stopRecording' });
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        await tap(d, 'hotplate01', { type: 'hotplatePower', on: false });
        if (d.w.source.on) await tap(d, 'source01', { type: 'sourcePower', on: false });
        if (d.w.holding) D(d, { type: 'placeBlock', id: d.w.holding, place: 'rack' });
        d.station('B');
        if (d.w.cup.lid) await tap(d, 'lid01', { type: 'setLid', on: false });
        for (const b of ['blockAl', 'blockCu'] as const) if (d.w.blocks[b].place !== 'rack') await move(d, b, 'rack');
        await tap(d, 'probe1', { type: 'placeProbe', id: 'probe1', place: 'rack' });
        await tap(d, 'probe2', { type: 'placeProbe', id: 'probe2', place: 'rack' });
        await worldWait(d, 0.5);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
    {
      part: 'F', key: 'notebook',
      run: async (d) => {
        d.station('F');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF16(d.w, ids, nb);
        });
        for (const tab of ['setup', 'calib', 'mix', 'cond', 'calc', 'analysis']) {
          ui.notebook(true, tab);
          await d.wait(1.2);
        }
        ui.notebook(false);
      },
    },
  ];
}
