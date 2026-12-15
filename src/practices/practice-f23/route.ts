/**
 * Ruta ideal de F23 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F23Command, F23DispatchResult } from '../../simulation/f23-world/commands';
import type { CoilId, F23World } from '../../simulation/f23-world/types';
import { cartMovingF23 } from '../../simulation/f23-world/world';
import { coilAt } from '../../simulation/f23-world/geometry';
import { ROUTE_F23 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF23 {
  rA: string;
  rB: string;
  /** Ensayos nominales: rapidez en la bobina, picos y área del primer lóbulo. */
  nominal: Array<{ speed: string; max: string; min: string; area: string }>;
  compare: Record<'coilB' | 'speed' | 'polarity', { speed: string; max: string; min: string; area: string }>;
  lenz: { openIn: string; openOut: string; loadIn: string; loadOut: string; energy: string };
}

const trial = () => ({ speed: '', max: '', min: '', area: '' });
export const emptyRouteIdsF23 = (): RouteIdsF23 => ({
  rA: '', rB: '', nominal: [], compare: { coilB: trial(), speed: trial(), polarity: trial() }, lenz: { openIn: '', openOut: '', loadIn: '', loadOut: '', energy: '' },
});

export const INSPECT_F23 = [
  'rail01', 'encoder01', 'cart01', 'magnet01', 'stand_mid', 'stand_end', 'coilA', 'coilB', 'coilC', 'rack01', 'logger01', 'probes01', 'load01', 'ohm01',
];

type Cmd = (c: F23Command) => F23DispatchResult;
type Run = (s: number) => void;

const TICK = 0.05;

/** La mano lleva el carro hasta `x` a `step` cm por paso lógico y lo deja quieto ahí. */
export function dragTo(w: () => F23World, cmd: Cmd, run: Run, x: number, step = ROUTE_F23.stepDouble, release = true) {
  let cur = w().cart.held ? w().cart.targetCm : w().cart.xCm;
  const dir = Math.sign(x - cur);
  while (dir !== 0 && (x - cur) * dir > 1e-9) {
    cur = dir > 0 ? Math.min(x, cur + step) : Math.max(x, cur - step);
    cmd({ type: 'dragCart', xCm: Math.round(cur * 100) / 100 });
    run(TICK);
  }
  cmd({ type: 'dragCart', xCm: x });
  run(0.4);
  if (release) cmd({ type: 'releaseCart' });
}

/** Espera a que el carro quede quieto (la mano lo detiene si sigue rodando). */
export function stopCart(w: () => F23World, cmd: Cmd, run: Run) {
  if (!cartMovingF23(w())) return;
  cmd({ type: 'dragCart', xCm: w().cart.xCm });
  run(0.4);
  cmd({ type: 'releaseCart' });
  run(0.1);
}

/** Pasada sostenida por la mano a través de la bobina, registrada; devuelve las lecturas. */
export function passRoute(w: () => F23World, cmd: Cmd, run: Run, step: number) {
  stopCart(w, cmd, run);
  dragTo(w, cmd, run, ROUTE_F23.from);
  run(0.2);
  cmd({ type: 'startRecording' });
  run(0.2);
  dragTo(w, cmd, run, ROUTE_F23.to, step);
  run(0.1);
  cmd({ type: 'stopRecording' });
  return {
    speed: cmd({ type: 'readSpeed', at: 'coil' }).id ?? '',
    max: cmd({ type: 'readPeak', sign: 1 }).id ?? '',
    min: cmd({ type: 'readPeak', sign: -1 }).id ?? '',
    area: cmd({ type: 'readArea', lobe: 1 }).id ?? '',
  };
}

/** Pasada libre: la mano lanza el carro hasta la marca de suelta y lo deja rodar a través de la bobina. */
export function coastRoute(w: () => F23World, cmd: Cmd, run: Run) {
  stopCart(w, cmd, run);
  dragTo(w, cmd, run, ROUTE_F23.from);
  run(0.2);
  cmd({ type: 'startRecording' });
  run(0.2);
  let cur = ROUTE_F23.from;
  while (cur < ROUTE_F23.release) {
    cur = Math.min(ROUTE_F23.release, cur + ROUTE_F23.stepDouble);
    cmd({ type: 'dragCart', xCm: cur });
    run(TICK);
  }
  cmd({ type: 'releaseCart' });
  run(2.5);
  cmd({ type: 'stopRecording' });
  return {
    in: cmd({ type: 'readSpeed', at: 'in' }).id ?? '',
    out: cmd({ type: 'readSpeed', at: 'out' }).id ?? '',
  };
}

/** Lleva el imán al carro con el norte hacia +x (o invertido), con la guarda durante el traslado. */
export function setMagnet(w: () => F23World, cmd: Cmd, run: Run, flipped: boolean) {
  stopCart(w, cmd, run);
  if (w().magnet.on === 'cart' && w().magnet.flipped === flipped) {
    cmd({ type: 'setClip', on: true });
    cmd({ type: 'setKeeper', on: false });
    return;
  }
  cmd({ type: 'setKeeper', on: true });
  if (w().magnet.on === 'cart') {
    cmd({ type: 'setClip', on: false });
    cmd({ type: 'liftMagnet' });
  }
  cmd({ type: 'placeMagnet', flipped, dropCm: 0.5 });
  cmd({ type: 'setClip', on: true });
  cmd({ type: 'setKeeper', on: false });
}

/** Cambia la bobina del asiento central (aflojar, sacar, montar con la normal hacia +x, apretar) y la conecta. */
export function swapCoil(w: () => F23World, cmd: Cmd, run: Run, coil: CoilId) {
  stopCart(w, cmd, run);
  if (w().cart.xCm > 120) dragTo(w, cmd, run, ROUTE_F23.from);
  const cur = coilAt(w(), 'mid');
  if (cur !== coil) {
    cmd({ type: 'setScrew', seat: 'mid', on: false });
    if (cur) cmd({ type: 'unmountCoil', coil: cur });
    cmd({ type: 'mountCoil', coil, seat: 'mid', reversed: false });
  }
  cmd({ type: 'setScrew', seat: 'mid', on: true });
  cmd({ type: 'connectProbe', probe: 'red', coil, term: 'p' });
  cmd({ type: 'connectProbe', probe: 'black', coil, term: 'n' });
  run(0.7);
  cmd({ type: 'zeroVoltmeter' });
  run(0.7);
}

/** Etapa 1 — orientación: bobina A en el asiento central con la normal hacia +x, imán N hacia +x, clip y sin guarda. */
export function orientRoute(w: () => F23World, cmd: Cmd, run: Run) {
  if (w().safety.block) {
    stopCart(w, cmd, run);
    if (w().magnet.on !== 'cart') cmd({ type: 'placeMagnet', flipped: false, dropCm: 0.5 });
    cmd({ type: 'setClip', on: true });
    cmd({ type: 'acknowledge' });
  }
  stopCart(w, cmd, run);
  const cur = coilAt(w(), 'mid');
  if (cur !== 'coilA' || w().coils.coilA.reversed) {
    cmd({ type: 'setScrew', seat: 'mid', on: false });
    if (cur) cmd({ type: 'unmountCoil', coil: cur });
    cmd({ type: 'mountCoil', coil: 'coilA', seat: 'mid', reversed: false });
  }
  if (w().coils.coilA.offsetCm !== 0) {
    cmd({ type: 'setScrew', seat: 'mid', on: false });
    cmd({ type: 'slideCoil', cm: 0 });
    run(1);
  }
  cmd({ type: 'setScrew', seat: 'mid', on: true });
  setMagnet(w, cmd, run, false);
}

/** Etapa 2 — circuito: puntas, codificador (sentido +x), registrador (±2 V, 1 kHz) en cero; R de A y B. */
export function circuitRoute(_w: () => F23World, cmd: Cmd, run: Run, ids: RouteIdsF23) {
  cmd({ type: 'setLoad', setting: 'open' });
  cmd({ type: 'connectLoad', coil: null });
  cmd({ type: 'connectEncoder', on: true });
  cmd({ type: 'setEncoderDir', dir: 1 });
  cmd({ type: 'loggerPower', on: true });
  cmd({ type: 'setRange', idx: ROUTE_F23.rangeIdx });
  cmd({ type: 'setRate', hz: ROUTE_F23.rateHz });
  cmd({ type: 'connectProbe', probe: 'red', coil: 'coilA', term: 'p' });
  cmd({ type: 'connectProbe', probe: 'black', coil: 'coilA', term: 'n' });
  run(0.7);
  cmd({ type: 'zeroVoltmeter' });
  cmd({ type: 'nullOhmmeter' });
  run(1.2);
  ids.rA = cmd({ type: 'measureResistance', coil: 'coilA' }).id ?? '';
  ids.rB = cmd({ type: 'measureResistance', coil: 'coilB' }).id ?? '';
}

/** Etapa 3 — movimiento: tres pasadas sostenidas a 0,5 m/s con la bobina A. */
export function motionRoute(w: () => F23World, cmd: Cmd, run: Run, ids: RouteIdsF23) {
  for (let i = 0; i < 3; i++) ids.nominal.push(passRoute(w, cmd, run, ROUTE_F23.stepNominal));
}

/** Etapa 4 — comparación: doble rapidez, imán invertido y bobina B. */
export function compareRoute(w: () => F23World, cmd: Cmd, run: Run, ids: RouteIdsF23) {
  ids.compare.speed = passRoute(w, cmd, run, ROUTE_F23.stepDouble);
  setMagnet(w, cmd, run, true);
  ids.compare.polarity = passRoute(w, cmd, run, ROUTE_F23.stepNominal);
  setMagnet(w, cmd, run, false);
  swapCoil(w, cmd, run, 'coilB');
  ids.compare.coilB = passRoute(w, cmd, run, ROUTE_F23.stepNominal);
}

/** Etapa 5 — Lenz: pasada libre con la bobina B abierta y con la carga de 1 Ω; ∫V² entre las marcas. */
export function lenzRoute(w: () => F23World, cmd: Cmd, run: Run, ids: RouteIdsF23) {
  cmd({ type: 'setLoad', setting: 'open' });
  const open = coastRoute(w, cmd, run);
  ids.lenz.openIn = open.in;
  ids.lenz.openOut = open.out;
  stopCart(w, cmd, run);
  cmd({ type: 'connectLoad', coil: 'coilB' });
  cmd({ type: 'setLoad', setting: ROUTE_F23.lenzLoad });
  const load = coastRoute(w, cmd, run);
  ids.lenz.loadIn = load.in;
  ids.lenz.loadOut = load.out;
  ids.lenz.energy = cmd({ type: 'readEnergy' }).id ?? '';
  cmd({ type: 'readPeak', sign: 1 });
  stopCart(w, cmd, run);
  cmd({ type: 'setLoad', setting: 'open' });
  cmd({ type: 'connectLoad', coil: null });
}

/** Cierre: carro quieto, registrador apagado, cables sueltos, guarda puesta, bobinas al portabobinas. */
export function closeRoute(w: () => F23World, cmd: Cmd, run: Run) {
  if (w().recording !== null) cmd({ type: 'stopRecording' });
  stopCart(w, cmd, run);
  dragTo(w, cmd, run, ROUTE_F23.from);
  run(0.3);
  cmd({ type: 'loggerPower', on: false });
  cmd({ type: 'connectProbe', probe: 'red', coil: null, term: 'p' });
  cmd({ type: 'connectProbe', probe: 'black', coil: null, term: 'n' });
  cmd({ type: 'connectEncoder', on: false });
  cmd({ type: 'connectLoad', coil: null });
  cmd({ type: 'setKeeper', on: true });
  for (const seat of ['mid', 'end'] as const) {
    const c = coilAt(w(), seat);
    if (!c) continue;
    cmd({ type: 'setScrew', seat, on: false });
    cmd({ type: 'unmountCoil', coil: c });
  }
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; orientación; circuito y resistencias; tres pasadas nominales; doble rapidez,
 * imán invertido y bobina de 400 vueltas; Lenz con la bobina abierta y cerrada con 1 Ω; cierre seguro.
 */
export function idealRouteCommandsF23(w: () => F23World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF23 {
  const ids = emptyRouteIdsF23();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F23) cmd({ type: 'inspect', target: t });
  orientRoute(w, cmd, run);
  circuitRoute(w, cmd, run, ids);
  motionRoute(w, cmd, run, ids);
  opts.resume?.();
  compareRoute(w, cmd, run, ids);
  lenzRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
