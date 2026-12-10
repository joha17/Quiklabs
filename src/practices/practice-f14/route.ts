/**
 * Ruta ideal de F14 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F14Command, F14DispatchResult } from '../../simulation/f14-world/commands';
import type { F14World } from '../../simulation/f14-world/types';
import { gliderMovingF14 } from '../../simulation/f14-world/world';
import { ROUTE_DIAL_F14, ROUTE_HOLDS_F14, ROUTE_REGIMES_F14, ROUTE_RUN_F14, ROUTE_SWEEP_F14 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF14 {
  /** Calibración estática: posición y fuerza por agarre. */
  pos: string[];
  force: string[];
  /** Oscilación libre: crestas A y B y velocidad en el primer cruce. */
  freeA: string;
  freeB: string;
  speed: string;
  /** Oscilación amortiguada: crestas A y B. */
  dampA: string;
  dampB: string;
  /** Regímenes: lectura del dial y asentamiento por fila. */
  dial: string[];
  settle: string[];
  /** Forzado: respuesta estacionaria por frecuencia. */
  steady: string[];
}

export const emptyRouteIdsF14 = (): RouteIdsF14 => ({ pos: [], force: [], freeA: '', freeB: '', speed: '', dampA: '', dampB: '', dial: [], settle: [], steady: [] });

export const INSPECT_F14 = ['base01', 'rail01', 'glider01', 'spring01', 'damper01', 'motor01', 'ecc01', 'stops01', 'cover01', 'camera01', 'card01', 'accel01', 'force01', 'logger01'];

type Cmd = (c: F14Command) => F14DispatchResult;
type Run = (s: number) => void;

/** Detiene el carro (si se mueve) y espera que los sensores estén estables. */
export function settle(w: () => F14World, cmd: Cmd, run: Run) {
  if (gliderMovingF14(w()) && !w().driver.on) cmd({ type: 'stopGlider' });
  const until = () => Math.max(w().camera.settleUntil, w().force.settleUntil);
  for (let i = 0; i < 40 && w().timeS < until(); i++) run(0.1);
  run(0.2);
}

/** Un registro con suelta: registrar, desplazar el carro, soltarlo sin impulso, esperar y cortar. */
export function releaseRun(cmd: Cmd, run: Run, seconds: number, pullCm: number = ROUTE_RUN_F14.pullCm) {
  cmd({ type: 'startRecording' });
  run(0.2);
  cmd({ type: 'pullGlider', dxCm: pullCm });
  run(0.1);
  cmd({ type: 'releaseGlider', vCmS: 0 });
  run(seconds);
  cmd({ type: 'stopRecording' });
}

/** Etapa 0 — montaje: base, resorte, topes, cubierta, cámara (campo de ±15 cm, 50 Hz, escala con la tarjeta y cero) y fuerza. */
export function prepareRoute(w: () => F14World, cmd: Cmd, run: Run) {
  if (w().driver.on) cmd({ type: 'motorPower', on: false });
  cmd({ type: 'setClutch', on: false });
  if (gliderMovingF14(w())) cmd({ type: 'stopGlider' });
  cmd({ type: 'secureBase', on: true });
  cmd({ type: 'seatGlider', on: true });
  cmd({ type: 'attachSpring', on: true });
  if (w().damper.attached) cmd({ type: 'attachDamper', on: false });
  cmd({ type: 'mountStops', on: true });
  cmd({ type: 'setCover', closed: true });
  cmd({ type: 'connectCamera', on: true });
  cmd({ type: 'connectForce', on: true });
  cmd({ type: 'connectAccel', on: true });
  cmd({ type: 'tiltCamera', deg: 0 });
  cmd({ type: 'setRange', idx: 1 });
  cmd({ type: 'setRate', hz: 50 });
  settle(w, cmd, run);
  cmd({ type: 'placeCard', on: true });
  cmd({ type: 'calibrateCamera' });
  cmd({ type: 'placeCard', on: false });
  cmd({ type: 'zeroCamera' });
  cmd({ type: 'zeroForce' });
}

/** Etapa 1 — sin pérdidas: tres agarres con posición y fuerza; suelta libre de 5 cm con crestas 1 y 11 y la velocidad del primer cruce. */
export function freeRoute(w: () => F14World, cmd: Cmd, run: Run, ids: RouteIdsF14) {
  for (const cm of ROUTE_HOLDS_F14) {
    cmd({ type: 'pullGlider', dxCm: cm });
    run(0.6);
    ids.pos.push(cmd({ type: 'readPosition' }).id ?? '');
    ids.force.push(cmd({ type: 'readForce' }).id ?? '');
    cmd({ type: 'stopGlider' });
  }
  settle(w, cmd, run);
  releaseRun(cmd, run, ROUTE_RUN_F14.freeS);
  ids.freeA = cmd({ type: 'readPeak', n: ROUTE_RUN_F14.crestA }).id ?? '';
  ids.freeB = cmd({ type: 'readPeak', n: ROUTE_RUN_F14.crestB }).id ?? '';
  ids.speed = cmd({ type: 'readSpeed', n: 1 }).id ?? '';
  cmd({ type: 'stopGlider' });
}

/** Etapa 2 — amortiguamiento: émbolo acoplado (articulación derecha) con el dial en 0,4 kg/s; crestas 1 y 3. */
export function dampedRoute(w: () => F14World, cmd: Cmd, run: Run, ids: RouteIdsF14) {
  if (gliderMovingF14(w())) cmd({ type: 'stopGlider' });
  cmd({ type: 'setDamping', b: ROUTE_DIAL_F14 });
  cmd({ type: 'attachDamper', on: true, inverted: false });
  run(0.3);
  releaseRun(cmd, run, ROUTE_RUN_F14.dampedS);
  ids.dampA = cmd({ type: 'readPeak', n: ROUTE_RUN_F14.crestA }).id ?? '';
  ids.dampB = cmd({ type: 'readPeak', n: ROUTE_RUN_F14.dampedB }).id ?? '';
  cmd({ type: 'stopGlider' });
}

/** Etapa 3 — regímenes: tres diales (sub, crítico, sobre) con su lectura de frente y el asentamiento de cada suelta. */
export function regimesRoute(w: () => F14World, cmd: Cmd, run: Run, ids: RouteIdsF14) {
  for (const b of ROUTE_REGIMES_F14) {
    if (gliderMovingF14(w())) cmd({ type: 'stopGlider' });
    cmd({ type: 'setDamping', b });
    ids.dial.push(cmd({ type: 'readDial', viewDeg: 0 }).id ?? '');
    run(0.2);
    releaseRun(cmd, run, ROUTE_RUN_F14.settleS);
    ids.settle.push(cmd({ type: 'readSettle' }).id ?? '');
    cmd({ type: 'stopGlider' });
  }
}

/** Etapa 4 — forzado: dial de vuelta en 0,4 kg/s, biela, excéntrica de 1 cm; por cada frecuencia, desembragar, girar el
 *  mando, embragar, esperar el régimen estacionario, registrar y leer. */
export function forcedRoute(w: () => F14World, cmd: Cmd, run: Run, ids: RouteIdsF14) {
  if (gliderMovingF14(w())) cmd({ type: 'stopGlider' });
  cmd({ type: 'setDamping', b: ROUTE_DIAL_F14 });
  cmd({ type: 'coupleDriver', on: true });
  cmd({ type: 'setDriveAmp', cm: ROUTE_SWEEP_F14.ampCm });
  cmd({ type: 'setClutch', on: false });
  cmd({ type: 'setFrequency', hz: ROUTE_SWEEP_F14.freqs[0] });
  cmd({ type: 'setCover', closed: true });
  cmd({ type: 'motorPower', on: true });
  for (const f of ROUTE_SWEEP_F14.freqs) {
    cmd({ type: 'setClutch', on: false });
    cmd({ type: 'setFrequency', hz: f });
    cmd({ type: 'setClutch', on: true });
    // La rampa del embrague se suma a la espera (el motor lento de S06 tarda más en llegar al régimen).
    run(ROUTE_SWEEP_F14.waitS + Math.max(0, w().params.rampS - 1));
    cmd({ type: 'startRecording' });
    run(ROUTE_SWEEP_F14.recordS);
    cmd({ type: 'stopRecording' });
    ids.steady.push(cmd({ type: 'readSteady' }).id ?? '');
  }
  cmd({ type: 'setClutch', on: false });
  cmd({ type: 'motorPower', on: false });
  run(1.2);
  cmd({ type: 'stopGlider' });
}

/** Cierre: motor apagado, carro quieto, registro cortado y tarjeta a un costado. */
export function closeRoute(w: () => F14World, cmd: Cmd, run: Run) {
  if (w().recording !== null) cmd({ type: 'stopRecording' });
  if (w().driver.on) cmd({ type: 'motorPower', on: false });
  if (w().safety.block) {
    if (w().glider.crashed) cmd({ type: 'seatGlider', on: true });
    cmd({ type: 'acknowledge' });
  }
  if (gliderMovingF14(w())) cmd({ type: 'stopGlider' });
  cmd({ type: 'placeCard', on: false });
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; montaje; calibración estática y suelta libre; émbolo a 0,4 kg/s; tres regímenes;
 * barrido de siete frecuencias con la excéntrica de 1 cm; cierre seguro.
 */
export function idealRouteCommandsF14(w: () => F14World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF14 {
  const ids = emptyRouteIdsF14();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F14) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  freeRoute(w, cmd, run, ids);
  dampedRoute(w, cmd, run, ids);
  regimesRoute(w, cmd, run, ids);
  forcedRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
