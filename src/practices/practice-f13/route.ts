/**
 * Ruta ideal de F13 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F13Command, F13DispatchResult } from '../../simulation/f13-world/commands';
import type { F13World } from '../../simulation/f13-world/types';
import { SF13, bobZF13, springMovingF13, swingingF13 } from '../../simulation/f13-world/world';
import { ROUTE_DISKS_F13, ROUTE_PENDULUM_F13, ROUTE_RUN_F13 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF13 {
  mH: string;
  m4: string;
  /** Equilibrio con 1, 2 y 3 discos. */
  eq: string[];
  /** Crestas A y B de los registros con 1, 2 y 3 discos. */
  ca: string[];
  cb: string[];
  /** Crestas del registro con la aleta. */
  vane: string[];
  /** Péndulo: regla arriba y abajo, ángulo y periodo por fila. */
  top: string[];
  bot: string[];
  angle: string[];
  period: string[];
}

export const emptyRouteIdsF13 = (): RouteIdsF13 => ({ mH: '', m4: '', eq: [], ca: [], cb: [], vane: [], top: [], bot: [], angle: [], period: [] });

export const INSPECT_F13 = [
  'stand01', 'spring01', 'hanger01', 'rack01', 'vane01', 'jack01', 'sensor01', 'guard01', 'ref01', 'logger01', 'balance01', 'pstand01', 'pivot01', 'bob01', 'protractor01',
  'scale01', 'gate01',
];

type Cmd = (c: F13Command) => F13DispatchResult;
type Run = (s: number) => void;

/** Detiene la masa (o la deja quieta) y espera que el detector esté estable. */
export function settle(w: () => F13World, cmd: Cmd, run: Run) {
  if (springMovingF13(w())) cmd({ type: 'stopMass' });
  for (let i = 0; i < 40 && w().timeS < w().sensor.settleUntil; i++) run(0.1);
  run(0.2);
}

/** Deja n discos en el portamasas (con la masa quieta) y la pila centrada. */
export function setDisks(w: () => F13World, cmd: Cmd, n: number) {
  if (springMovingF13(w())) cmd({ type: 'stopMass' });
  if (w().spring.vane) cmd({ type: 'fitVane', on: false });
  for (let i = 0; i < 6 && w().spring.disks < n; i++) cmd({ type: 'addDisk', offsetCm: 0 });
  for (let i = 0; i < 6 && w().spring.disks > n; i++) cmd({ type: 'removeDisk' });
  if (w().spring.disks > 0 && Math.abs(w().spring.offsetCm) > 0) cmd({ type: 'centerLoad' });
}

/** Un registro: bajar la masa, soltarla sin impulso, esperar, registrar y leer dos crestas. */
export function recordRun(_w: () => F13World, cmd: Cmd, run: Run, crestB: number = ROUTE_RUN_F13.crestB): [string, string] {
  cmd({ type: 'pullMass', dzCm: ROUTE_RUN_F13.pullCm });
  cmd({ type: 'releaseMass', vCmS: 0 });
  run(ROUTE_RUN_F13.waitS);
  cmd({ type: 'startRecording' });
  run(ROUTE_RUN_F13.recordS);
  cmd({ type: 'stopRecording' });
  const a = cmd({ type: 'readCrest', n: ROUTE_RUN_F13.crestA }).id ?? '';
  const b = cmd({ type: 'readCrest', n: crestB }).id ?? '';
  cmd({ type: 'stopMass' });
  return [a, b];
}

/** Etapa 0 — montaje: bases aseguradas, resorte con pestillo, protección, detector en rango y tasa, cero y escala. */
export function prepareRoute(w: () => F13World, cmd: Cmd, run: Run) {
  // El péndulo puede haber quedado oscilando: se detiene antes de tocar su base.
  if (swingingF13(w())) cmd({ type: 'stopBob' });
  cmd({ type: 'secureBase', stand: 'spring', on: true });
  cmd({ type: 'secureBase', stand: 'pendulum', on: true });
  cmd({ type: 'hangSpring', on: true });
  cmd({ type: 'latchHook', on: true });
  if (springMovingF13(w())) cmd({ type: 'stopMass' });
  cmd({ type: 'setJack', cm: 0 });
  cmd({ type: 'tiltSensor', deg: 0 });
  cmd({ type: 'setGuard', pos: 'ring' });
  cmd({ type: 'connectSensor', on: true });
  cmd({ type: 'setRange', idx: 1 });
  cmd({ type: 'setRate', hz: 50 });
  cmd({ type: 'placeReference', pos: 'near' });
  settle(w, cmd, run);
  cmd({ type: 'zeroSensor' });
  cmd({ type: 'placeReference', pos: 'far' });
  run(0.2);
  cmd({ type: 'calibrateSensor' });
  cmd({ type: 'placeReference', pos: 'aside' });
}

/** Etapa 1 — calibrar el equilibrio: pesar portamasas y discos con la balanza tarada; equilibrio con 1, 2 y 3 discos. */
export function equilibriumRoute(w: () => F13World, cmd: Cmd, run: Run, ids: RouteIdsF13) {
  // Lo que haya colgado vuelve al soporte de masas para pesarlo.
  if (w().spring.hanger) {
    setDisks(w, cmd, 0);
    cmd({ type: 'attachHanger', on: false });
  }
  cmd({ type: 'placeOnBalance', item: null });
  cmd({ type: 'tareBalance' });
  cmd({ type: 'placeOnBalance', item: 'hanger' });
  ids.mH = cmd({ type: 'readBalance' }).id ?? '';
  cmd({ type: 'placeOnBalance', item: null });
  cmd({ type: 'placeOnBalance', item: 'disks' });
  ids.m4 = cmd({ type: 'readBalance' }).id ?? '';
  cmd({ type: 'placeOnBalance', item: null });
  cmd({ type: 'attachHanger', on: true });
  for (const n of ROUTE_DISKS_F13) {
    setDisks(w, cmd, n);
    settle(w, cmd, run);
    ids.eq.push(cmd({ type: 'readEquilibrium' }).id ?? '');
  }
}

/** Etapas 2 y 3 — oscilación pequeña con 100 g y luego 150 y 200 g; registro amortiguado con la aleta. */
export function oscillationRoute(w: () => F13World, cmd: Cmd, run: Run, ids: RouteIdsF13) {
  for (const n of ROUTE_DISKS_F13) {
    setDisks(w, cmd, n);
    settle(w, cmd, run);
    const [a, b] = recordRun(w, cmd, run);
    ids.ca.push(a);
    ids.cb.push(b);
  }
  cmd({ type: 'fitVane', on: true });
  const [a, b] = recordRun(w, cmd, run, 6);
  ids.vane.push(a, b);
  cmd({ type: 'fitVane', on: false });
}

/** Etapa 4 — péndulo: dos longitudes, cada una a 5° y 60°, con la fotopuerta a la altura del centro del balín. */
export function pendulumRoute(w: () => F13World, cmd: Cmd, run: Run, ids: RouteIdsF13) {
  cmd({ type: 'stopBob' });
  cmd({ type: 'connectGate', on: true });
  const lateral = w().scenarios.includes(SF13.MISALIGNED) ? -1.5 : 0;
  for (const row of ROUTE_PENDULUM_F13) {
    if (swingingF13(w())) cmd({ type: 'stopBob' });
    cmd({ type: 'setLength', cm: row.cm });
    cmd({ type: 'setGateHeight', cm: Math.round(bobZF13(w()) * 10) / 10 });
    ids.top.push(cmd({ type: 'readScale', target: 'top', viewDeg: 0 }).id ?? '');
    ids.bot.push(cmd({ type: 'readScale', target: 'bottom', viewDeg: 0 }).id ?? '');
    cmd({ type: 'pullBob', angleDeg: row.deg, lateralDeg: lateral });
    ids.angle.push(cmd({ type: 'readAngle', viewDeg: 0 }).id ?? '');
    cmd({ type: 'releaseBob', vDegS: 0 });
    run(3.2);
    ids.period.push(cmd({ type: 'readGatePeriod' }).id ?? '');
    cmd({ type: 'stopBob' });
  }
}

/** Cierre: masa y balín quietos, registro detenido, placa a un costado. */
export function closeRoute(w: () => F13World, cmd: Cmd, run: Run) {
  if (w().recording !== null) cmd({ type: 'stopRecording' });
  if (w().safety.block) {
    if (w().spring.fallen) cmd({ type: 'attachHanger', on: false });
    cmd({ type: 'acknowledge' });
  }
  if (springMovingF13(w())) cmd({ type: 'stopMass' });
  if (swingingF13(w())) cmd({ type: 'stopBob' });
  cmd({ type: 'placeReference', pos: 'aside' });
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; montaje con bases aseguradas, pestillo, protección, detector en el rango de
 * 1,2 m a 50 Hz con cero y escala sobre la placa; masas en la balanza tarada y equilibrio con tres cargas; registros
 * con 100, 150 y 200 g y con la aleta; péndulo de 1,00 m y 0,50 m a 5° y 60°; cierre seguro.
 */
export function idealRouteCommandsF13(w: () => F13World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF13 {
  const ids = emptyRouteIdsF13();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F13) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  equilibriumRoute(w, cmd, run, ids);
  oscillationRoute(w, cmd, run, ids);
  pendulumRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
