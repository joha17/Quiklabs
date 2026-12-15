/**
 * Guion de la demostración de F29: la MANO VIRTUAL recorre la práctica con los mismos comandos que el estudiante
 * (EPP y reconocimiento; rendija simple y filtro verde con la fuente apagada, disco trabado en 0°, fotómetro en cero;
 * espejo plano centrado, alineado y atornillado con los pares incidente–reflejado a 20°, 40° y 60°; bloque con la cara
 * plana hacia la fuente con los pares incidente–refractado, la pérdida de Fresnel a 40° y el ángulo crítico con la cara
 * curva; espejo cóncavo con diafragma chico a tres distancias con la pantalla en el mejor foco, el convexo observado;
 * libreta y cierre). Usa la misma ruta que las pruebas de integración (route.ts), en el mismo orden. No genera nota.
 */
import type { DemoDirectorF29, DemoStepF29 } from './director';
import type { F29Notebook } from '../../../practices/practice-f29/notebook';
import type { F29Command } from '../../../simulation/f29-world/commands';
import type { CarriageId } from '../../../simulation/f29-world/types';
import type { EyeTargetF29 } from '../../../engine/f29/F29Lab3D';
import { fillNotebookF29 } from '../../../practices/practice-f29/notebook-fill';
import { INSPECT_F29, emptyRouteIdsF29 } from '../../../practices/practice-f29/route';
import { ROUTE_BENCH_F29, ROUTE_FRESNEL_F29, ROUTE_REFLECT_F29, ROUTE_REFRACT_F29 } from '../../../practices/practice-f29';
import { GEOF29 } from '../../../simulation/f29-world/geometry';
import { beamPsiF29, bestFocusF29, poleSF29, traceF29 } from '../../../simulation/f29-world/world';
import { homeOf } from '../../../engine/f29/layout';
import { useF29 } from '../store';

export interface DemoUiHooksF29 {
  notebook(open: boolean, tab?: string): void;
  edit(fn: (nb: F29Notebook) => void): void;
}

const G = GEOF29;
const CAR_OBJ: Record<CarriageId, string> = { mirror: 'holder01', screen: 'screen01', object: 'objlamp01' };

export function buildDemoScriptF29(ui: DemoUiHooksF29): DemoStepF29[] {
  const ids = emptyRouteIdsF29();
  const D = (d: DemoDirectorF29, c: F29Command) => d.dispatch(c);
  const lens = (target: string | null) => useF29.getState().setSettings({ lens: target });

  /** Espera una condición del mundo con plazo en tiempo DEL MUNDO. */
  const worldUntil = async (d: DemoDirectorF29, check: () => boolean, s: number) => {
    const t0 = d.w.timeS;
    await d.until(() => check() || d.w.timeS - t0 >= s, 900);
  };
  const worldWait = (d: DemoDirectorF29, s: number) => worldUntil(d, () => false, s);

  /** La cámara llega a la vista de lectura (desde arriba o de frente) antes de leer. */
  const eyeLevel = async (d: DemoDirectorF29, target: EyeTargetF29) => {
    d.lab.camera?.eyeLevel(target);
    await d.wait(3);
    d.lab.camera?.settle();
    await d.wait(0.2);
  };

  /** Clic de la mano sobre un objeto y el comando que produce. */
  const tap = async (d: DemoDirectorF29, id: string, c: F29Command, pauseS = 0.3) => {
    await d.press(id, undefined, pauseS);
    const r = D(d, c);
    d.endPress();
    return r;
  };

  /** Espera a que el disco, el fotómetro y el banco se asienten (tiempo del mundo). */
  const settle = async (d: DemoDirectorF29) => {
    const w = () => d.w;
    const until = () => Math.max(w().platform.settleUntil, w().detector.settleUntil, w().bench.settleUntil, w().bench.vibUntil);
    await d.fast(3, () => worldUntil(d, () => w().timeS >= until(), 8));
    await worldWait(d, 0.2);
  };

  /** Gira el disco: suelta la traba, gira de a poco y la vuelve a trabar. */
  const turnTo = async (d: DemoDirectorF29, deg: number) => {
    if (d.w.platform.locked) await tap(d, 'platform01', { type: 'lockPlatform', on: false }, 0.2);
    await d.press('platform01', { x: G.P.x - G.discVisR, y: G.P.y, z: G.discTop + 1 }, 0.2);
    await d.steps01(d.w.platform.angleDeg, deg, 2, (v) => void D(d, { type: 'rotatePlatform', deg: Math.round(v * 2) / 2 }), 0.03);
    D(d, { type: 'rotatePlatform', deg });
    d.endPress();
    await tap(d, 'platform01', { type: 'lockPlatform', on: true }, 0.2);
  };

  const unmountElement = async (d: DemoDirectorF29) => {
    const it = d.w.platform.item;
    if (it === 'none') return;
    await tap(d, 'platform01', { type: 'screwElement', on: false }, 0.2);
    await tap(d, it === 'mirror' ? 'mirror01' : 'block01', { type: 'placeElement', item: it, on: false }, 0.3);
  };

  /** Elemento sobre el disco: centrar, alinear mirando desde arriba y atornillar (los ajustes del controlador). */
  const mountElement = async (d: DemoDirectorF29, item: 'mirror' | 'block') => {
    if (d.w.platform.item !== 'none' && d.w.platform.item !== item) await unmountElement(d);
    const id = item === 'mirror' ? 'mirror01' : 'block01';
    if (d.w.platform.item === 'none') await tap(d, id, { type: 'placeElement', item, on: true }, 0.6);
    await tap(d, 'platform01', { type: 'screwElement', on: false }, 0.2);
    await eyeLevel(d, 'disc');
    await d.press(id, undefined, 0.3);
    d.c.centerAndAlign();
    d.endPress();
    await tap(d, 'platform01', { type: 'screwElement', on: true }, 0.3);
  };

  /** Lleva un carro a `s` en tramos cortos (sin golpes), como arrastrarlo por el riel. */
  const slide = async (d: DemoDirectorF29, id: CarriageId, s: number) => {
    const obj = CAR_OBJ[id];
    if (d.w.bench.carriages[id].clamped) await tap(d, obj, { type: 'clampCarriage', id, on: false }, 0.2);
    await d.press(obj, undefined, 0.2);
    for (let k = 0; k < 20; k++) {
      const cur = d.w.bench.carriages[id].s;
      if (Math.abs(cur - s) < 0.005) break;
      const next = Math.abs(s - cur) > 20 ? cur + Math.sign(s - cur) * 20 : s;
      await d.steps01(cur, next, 4, (v) => void D(d, { type: 'moveCarriage', id, cm: Math.round(v * 100) / 100 }), 0.03);
      D(d, { type: 'moveCarriage', id, cm: Math.round(next * 100) / 100 });
      await worldWait(d, 0.2);
    }
    d.endPress();
  };

  /** Lecturas de un par sobre el disco (desde arriba, con la vista real). */
  const readPair = async (d: DemoDirectorF29, second: 'reflected' | 'refracted', iList: string[], oList: string[]) => {
    await eyeLevel(d, 'disc');
    iList.push(d.c.readAngle('incident')?.id ?? '');
    await d.wait(0.6);
    oList.push(d.c.readAngle(second)?.id ?? '');
    await d.wait(0.8);
    lens(null);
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
        for (const id of INSPECT_F29) {
          await d.press(id, undefined, 0.2);
          D(d, { type: 'inspect', target: id });
        }
        d.endPress();
      },
    },
    {
      part: 'B', key: 'align',
      run: async (d) => {
        d.station('B');
        await d.wait(1);
        if (d.w.safety.block) {
          D(d, { type: 'lampPower', on: false });
          D(d, { type: 'setPose', id: 'lamp01', pose: { ...homeOf('lamp01'), rotationRad: 0 }, support: 'bench' });
          D(d, { type: 'acknowledge' });
        }
        if (d.w.lamp.on) await tap(d, 'lamp01', { type: 'lampPower', on: false });
        await tap(d, 'lamp01', { type: 'setSlit', slit: 'single' });
        await tap(d, 'lamp01', { type: 'setFilter', filter: 'green' });
        await tap(d, 'lamp01', { type: 'setAim', cm: 0 });
        await unmountElement(d);
        await turnTo(d, 0);
        d.station('E');
        await d.wait(1);
        await tap(d, 'meter01', { type: 'detectorPower', on: true });
        await tap(d, 'meter01', { type: 'connectDetector', on: true });
        if (d.w.detector.reversed) await tap(d, 'detector01', { type: 'flipDetector' });
        await tap(d, 'meter01', { type: 'setRange', range: 'high' });
        await d.press('detector01', undefined, 0.2);
        await d.steps01(d.w.detector.psiDeg > 180 ? d.w.detector.psiDeg - 360 : d.w.detector.psiDeg, 0, 3, (v) => void D(d, { type: 'moveDetector', deg: Math.round(v * 2) / 2 }), 0.03);
        D(d, { type: 'moveDetector', deg: 0 });
        d.endPress();
        await settle(d);
        await tap(d, 'meter01', { type: 'zeroDetector' }, 0.4);
        d.station('B');
        await tap(d, 'lamp01', { type: 'lampPower', on: true }, 0.5);
        await settle(d);
        await eyeLevel(d, 'disc');
        ids.align = d.c.readAngle('incident')?.id ?? '';
        await d.wait(0.6);
        await eyeLevel(d, 'meter01');
        ids.i0 = d.c.readIntensity()?.id ?? '';
        await d.wait(1);
        lens(null);
      },
    },
    {
      part: 'B', key: 'reflect',
      run: async (d) => {
        d.station('B');
        await turnTo(d, 0);
        await mountElement(d, 'mirror');
        for (const phi of ROUTE_REFLECT_F29) {
          d.station('B');
          await turnTo(d, phi);
          await settle(d);
          await readPair(d, 'reflected', ids.reflI, ids.reflR);
        }
      },
    },
    {
      part: 'C', key: 'refract',
      run: async (d) => {
        d.station('C');
        await turnTo(d, 0);
        await unmountElement(d);
        await mountElement(d, 'block');
        for (const phi of ROUTE_REFRACT_F29) {
          d.station('C');
          await turnTo(d, phi);
          await settle(d);
          await readPair(d, 'refracted', ids.refrI, ids.refrT);
        }
      },
    },
    {
      part: 'C', key: 'fresnel',
      run: async (d) => {
        d.station('C');
        await turnTo(d, ROUTE_FRESNEL_F29);
        for (const beam of ['reflected', 'refracted'] as const) {
          d.station('E');
          const psi = Math.round(beamPsiF29(d.w, beam) * 2) / 2;
          await d.press('detector01', undefined, 0.2);
          let from = d.w.detector.psiDeg;
          if (from - psi > 180) from -= 360;
          if (psi - from > 180) from += 360;
          await d.steps01(from, psi, 3, (v) => void D(d, { type: 'moveDetector', deg: Math.round(v * 2) / 2 }), 0.03);
          D(d, { type: 'moveDetector', deg: psi });
          d.endPress();
          await settle(d);
          await eyeLevel(d, 'meter01');
          const id = d.c.readIntensity()?.id ?? '';
          if (beam === 'reflected') ids.ir = id;
          else ids.it = id;
          await d.wait(0.8);
          lens(null);
        }
      },
    },
    {
      part: 'C', key: 'critical',
      run: async (d) => {
        d.station('C');
        await turnTo(d, 30);
        await tap(d, 'platform01', { type: 'screwElement', on: false }, 0.2);
        await tap(d, 'block01', { type: 'flipBlock', orient: 'curved' }, 0.5);
        await tap(d, 'platform01', { type: 'screwElement', on: true }, 0.2);
        await d.wait(0.6);
        let phi = 30;
        while (phi < 60 && !traceF29(d.w).tir) {
          phi += 0.5;
          if (d.w.platform.locked) D(d, { type: 'lockPlatform', on: false });
          D(d, { type: 'rotatePlatform', deg: phi });
          D(d, { type: 'lockPlatform', on: true });
          await d.wait(0.12);
        }
        await settle(d);
        await eyeLevel(d, 'disc');
        ids.crit = d.c.readCritical()?.id ?? '';
        await d.wait(1);
        lens(null);
        d.station('C');
        await tap(d, 'lamp01', { type: 'lampPower', on: false });
        await turnTo(d, 0);
        await unmountElement(d);
      },
    },
    {
      part: 'D', key: 'concave',
      run: async (d) => {
        d.station('D');
        await d.wait(1);
        if (d.w.bench.mounted !== 'concave') {
          if (d.w.bench.objLampOn) await tap(d, 'objlamp01', { type: 'objectLamp', on: false });
          if (d.w.bench.mounted !== 'none') await tap(d, 'holder01', { type: 'mountMirror', which: 'none' });
          await tap(d, 'concave01', { type: 'mountMirror', which: 'concave' }, 0.6);
        }
        await tap(d, 'holder01', { type: 'setAperture', size: 'small' });
        await slide(d, 'mirror', ROUTE_BENCH_F29.mirrorS);
        await tap(d, 'holder01', { type: 'clampCarriage', id: 'mirror', on: true });
        await tap(d, 'objlamp01', { type: 'objectLamp', on: true });
        for (const dist of ROUTE_BENCH_F29.doCm) {
          d.station('D');
          const sObj = Math.round((poleSF29(d.w) + dist) * 100) / 100;
          const pole = poleSF29(d.w);
          const guess = pole + (dist * 15) / (dist - 15);
          if (d.w.bench.carriages.screen.s > sObj - G.extent.object[1]) await slide(d, 'screen', Math.round(guess * 10) / 10);
          await slide(d, 'object', sObj);
          await slide(d, 'screen', bestFocusF29(d.w).s);
          for (const id of ['object', 'screen'] as const) await tap(d, CAR_OBJ[id], { type: 'clampCarriage', id, on: true }, 0.2);
          await settle(d);
          for (const id of ['object', 'mirror', 'screen'] as const) {
            await eyeLevel(d, `rail:${id}` as EyeTargetF29);
            const r = d.c.readRail(id)?.id ?? '';
            (id === 'object' ? ids.railO : id === 'mirror' ? ids.railM : ids.railS).push(r);
            await d.wait(0.5);
          }
          lens(null);
          await eyeLevel(d, 'screen01');
          ids.img.push(d.c.readImage()?.id ?? '');
          await d.wait(1);
          lens(null);
        }
      },
    },
    {
      part: 'D', key: 'convex',
      run: async (d) => {
        d.station('D');
        await tap(d, 'objlamp01', { type: 'objectLamp', on: false });
        await tap(d, 'holder01', { type: 'mountMirror', which: 'none' });
        await tap(d, 'convex01', { type: 'mountMirror', which: 'convex' }, 0.6);
        await tap(d, 'objlamp01', { type: 'objectLamp', on: true });
        await eyeLevel(d, 'screen01');
        await worldWait(d, 1);
        await d.wait(1.5);
        d.station('D');
        await tap(d, 'objlamp01', { type: 'objectLamp', on: false });
        await tap(d, 'holder01', { type: 'mountMirror', which: 'none' });
      },
    },
    {
      part: 'E', key: 'notebook',
      run: async (d) => {
        d.station('E');
        ui.notebook(true, 'readings');
        await d.wait(1.6);
        ui.edit((nb) => {
          fillNotebookF29(d.w, ids, nb);
        });
        for (const tab of ['setup', 'refl', 'refr', 'crit', 'mirror', 'calc', 'analysis']) {
          ui.notebook(true, tab);
          await d.wait(1.2);
        }
        ui.notebook(false);
      },
    },
    {
      part: 'E', key: 'close',
      run: async (d) => {
        d.station('E');
        if (d.w.safety.block) D(d, { type: 'acknowledge' });
        if (d.w.lamp.on) await tap(d, 'lamp01', { type: 'lampPower', on: false });
        if (d.w.bench.objLampOn) await tap(d, 'objlamp01', { type: 'objectLamp', on: false });
        await unmountElement(d);
        if (d.w.bench.mounted !== 'none') await tap(d, 'holder01', { type: 'mountMirror', which: 'none' });
        await tap(d, 'meter01', { type: 'detectorPower', on: false });
        await worldWait(d, 0.5);
        D(d, { type: 'closeStation' });
        await d.wait(1);
      },
    },
  ];
}
