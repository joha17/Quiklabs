/**
 * Ruta ideal de F25 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F25Command, F25DispatchResult } from '../../simulation/f25-world/commands';
import type { F25World } from '../../simulation/f25-world/types';
import { ROUTE_RL_F25 } from './index';
import { INSPECT_REQUIRED_F25 } from './evidence';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF25 {
  /** Óhmetro: bobinado de la bobina, resistor de 5 Ω y resistor de 10 Ω. */
  rL: string;
  r1: string;
  r2: string;
  /** Ascensos (5 Ω): corriente final y cruce del 63,2 %. */
  inf: string[];
  cross: string[];
  /** Régimen: v_L∞ (canal 1 sobre la bobina) y v_R (multímetro sobre el resistor). */
  vL: string;
  vR: string;
  /** Extinciones (5 Ω y 10 Ω): corriente inicial y cruce del 36,8 %. */
  i0: string[];
  dCross: string[];
}

export const emptyRouteIdsF25 = (): RouteIdsF25 => ({ rL: '', r1: '', r2: '', inf: [], cross: [], vL: '', vR: '', i0: [], dCross: [] });

export const INSPECT_F25 = INSPECT_REQUIRED_F25;

type Cmd = (c: F25Command) => F25DispatchResult;
type Run = (s: number) => void;

/** Espera a que se estabilice el multímetro. */
export function settle(w: () => F25World, run: Run) {
  const x = w();
  for (let i = 0; i < 60 && w().timeS < x.meter.settleUntil; i++) run(0.1);
  run(0.2);
}

/** Espera a que el registro en curso o armado termine (con tope). */
export function waitRun(w: () => F25World, run: Run, maxS: number) {
  for (let i = 0; i < Math.ceil(maxS / 0.1) && (w().recording !== null || w().scope.armed); i++) run(0.1);
}

/** Corriente de la bobina enchufada (A). */
const coilI = (w: F25World) => (w.slots.l ? w.coils[w.slots.l].i : 0);

/** Lleva el circuito a un estado sin energía: conmutador en descarga, fuente apagada y la corriente en cero. */
export function deenergize(w: () => F25World, cmd: Cmd, run: Run) {
  if (w().sw.pos === 'charge' || Math.abs(coilI(w())) > 0) cmd({ type: 'setSwitch', pos: 'discharge' });
  cmd({ type: 'supplyPower', on: false });
  for (let i = 0; i < 40 && Math.abs(coilI(w())) > 1e-3; i++) run(0.1);
  cmd({ type: 'setSwitch', pos: 'open' });
  if (w().safety.block) cmd({ type: 'acknowledge' });
}

/** Tensión de la ruta: la menor entre 10 V y la que deja la corriente final en el 75 % del rango del sensor. */
export const routeVoltageF25 = (w: F25World) => Math.min(ROUTE_RL_F25.V, Math.floor(0.75 * w.sensor.range * 6));
/** Escala del canal 2 (A/div) para que la corriente final ocupe menos de 4 divisiones. */
export const routeAdivF25 = (w: F25World) => (routeVoltageF25(w) / 6 > 1.8 ? 1 : routeVoltageF25(w) / 6 > 0.75 ? ROUTE_RL_F25.adiv : 0.2);

/** Pone un módulo en su zócalo en el sentido correcto (lo saca antes si está en otro lugar o al revés). */
function seat(w: () => F25World, cmd: Cmd, id: string, slot: 'sense' | 'rs' | 'l' | 'd') {
  const x = w();
  const rev = slot === 'sense' ? x.senseReversed : slot === 'd' ? x.diodeReversed : false;
  if (x.slots[slot] === id && !rev) return;
  if (x.slots[slot]) cmd({ type: 'placePart', id: x.slots[slot] as string, slot: null });
  cmd({ type: 'placePart', id, slot, reversed: false });
}

/** Etapa 0 — preparación: osciloscopio encendido, sensor de corriente en su zócalo, cable enchufado y cero sin corriente. */
export function prepareRoute(w: () => F25World, cmd: Cmd, run: Run) {
  if (w().safety.block) cmd({ type: 'acknowledge' });
  deenergize(w, cmd, run);
  cmd({ type: 'scopePower', on: true });
  seat(w, cmd, 'cs01', 'sense');
  cmd({ type: 'plugCurrent', on: true });
  cmd({ type: 'zeroProbe' });
}

/** Óhmetro sobre la bobina o sobre el resistor. */
function ohm(w: () => F25World, cmd: Cmd, run: Run, at: 'L' | 'R'): string {
  cmd({ type: 'setMeterMode', mode: 'ohm' });
  cmd({ type: 'placeProbes', at });
  settle(w, run);
  return cmd({ type: 'readMeter' }).id ?? '';
}

/** Etapa 1 — diseñar: bobina de 0,30 H, resistor de 5 Ω y diodo de supresión; bobinado y resistor medidos con el óhmetro. */
export function designRoute(w: () => F25World, cmd: Cmd, run: Run, ids: RouteIdsF25) {
  seat(w, cmd, 'l300', 'l');
  seat(w, cmd, 'r5', 'rs');
  seat(w, cmd, 'd01', 'd');
  ids.rL = ohm(w, cmd, run, 'L');
  ids.r1 = ohm(w, cmd, run, 'R');
  cmd({ type: 'placeProbes', at: 'none' });
  cmd({ type: 'setMeterMode', mode: 'off' });
}

/** Calibración de la sonda de corriente contra el amperímetro en serie (solo si el sensor no está certificado, S12). */
function calibrateRoute(w: () => F25World, cmd: Cmd, run: Run) {
  if (w().probeCalibrated) return;
  cmd({ type: 'setMeterMode', mode: 'A' });
  cmd({ type: 'placeProbes', at: 'series' });
  cmd({ type: 'supplyPower', on: true });
  cmd({ type: 'setSwitch', pos: 'charge' });
  run(1);
  cmd({ type: 'calibrateProbe' });
  cmd({ type: 'setSwitch', pos: 'discharge' });
  run(1);
  cmd({ type: 'supplyPower', on: false });
  cmd({ type: 'setSwitch', pos: 'open' });
  cmd({ type: 'placeProbes', at: 'none' });
  cmd({ type: 'setMeterMode', mode: 'off' });
}

/** Etapa 2 — conectar: sonda diferencial sobre la bobina (5 V/div), canal 2 a 0,5 A/div, 50 ms/div, fuente a 10 V. */
export function connectRoute(w: () => F25World, cmd: Cmd, run: Run) {
  const R = ROUTE_RL_F25;
  cmd({ type: 'setDiff', at: 'L', reversed: false });
  cmd({ type: 'setVdiv', v: R.vdiv });
  cmd({ type: 'setAdiv', a: routeAdivF25(w()) });
  cmd({ type: 'setTdiv', s: R.tdiv });
  cmd({ type: 'setSupplyMode', mode: 'dc' });
  cmd({ type: 'setSupplyV', v: routeVoltageF25(w()) });
  calibrateRoute(w, cmd, run);
  cmd({ type: 'supplyPower', on: true });
}

/** Un registro con disparo: armar, mover el conmutador y esperar la ventana completa. */
function capture(w: () => F25World, cmd: Cmd, run: Run, trigger: 'rise' | 'fall', pos: 'charge' | 'discharge') {
  cmd({ type: 'setTrigger', mode: trigger });
  cmd({ type: 'armScope' });
  run(0.2);
  cmd({ type: 'setSwitch', pos });
  waitRun(w, run, 10 * w().scope.tdiv + 1);
}

/** Lee la corriente final y el cruce del 63,2 % del último ascenso. */
function readRise(w: () => F25World, cmd: Cmd, ids: RouteIdsF25) {
  const win = 10 * w().scope.tdiv;
  const inf = cmd({ type: 'readCursor', ch: 'ch2', tS: win });
  ids.inf.push(inf.id ?? '');
  ids.cross.push(cmd({ type: 'readCrossing', ch: 'ch2', level: Math.round(0.632 * (inf.value ?? 0) * 1000) / 1000 }).id ?? '');
}

/** Lee la corriente inicial y el cruce del 36,8 % de la última extinción. */
function readDecay(cmd: Cmd, ids: RouteIdsF25) {
  const i0 = cmd({ type: 'readCursor', ch: 'ch2', tS: 0 });
  ids.i0.push(i0.id ?? '');
  ids.dCross.push(cmd({ type: 'readCrossing', ch: 'ch2', level: Math.round(0.368 * (i0.value ?? 0) * 1000) / 1000 }).id ?? '');
}

/**
 * Etapas 3 y 4 con 5 Ω — tres ascensos; tras el primero, el régimen (v_L∞ con el cursor y v_R con el multímetro) y la
 * extinción por el contacto de descarga; entre ensayos la corriente vuelve a cero en descarga.
 */
export function energizeRoute(w: () => F25World, cmd: Cmd, run: Run, ids: RouteIdsF25) {
  for (let k = 0; k < ROUTE_RL_F25.trials; k++) {
    capture(w, cmd, run, 'rise', 'charge');
    readRise(w, cmd, ids);
    if (k === 0) {
      ids.vL = cmd({ type: 'readCursor', ch: 'ch1', tS: 10 * w().scope.tdiv }).id ?? '';
      cmd({ type: 'setMeterMode', mode: 'V' });
      cmd({ type: 'placeProbes', at: 'R' });
      settle(w, run);
      ids.vR = cmd({ type: 'readMeter' }).id ?? '';
      cmd({ type: 'placeProbes', at: 'none' });
      cmd({ type: 'setMeterMode', mode: 'off' });
      capture(w, cmd, run, 'fall', 'discharge');
      readDecay(cmd, ids);
    } else cmd({ type: 'setSwitch', pos: 'discharge' });
    run(0.5);
  }
}

/** Etapa 4 con 10 Ω — sin energía se cambia el resistor y se mide; un ascenso y su extinción (20 ms/div). */
export function secondConfigRoute(w: () => F25World, cmd: Cmd, run: Run, ids: RouteIdsF25) {
  deenergize(w, cmd, run);
  seat(w, cmd, 'r10', 'rs');
  ids.r2 = ohm(w, cmd, run, 'R');
  cmd({ type: 'placeProbes', at: 'none' });
  cmd({ type: 'setMeterMode', mode: 'off' });
  cmd({ type: 'setTdiv', s: ROUTE_RL_F25.tdivShort });
  cmd({ type: 'supplyPower', on: true });
  capture(w, cmd, run, 'rise', 'charge');
  capture(w, cmd, run, 'fall', 'discharge');
  readDecay(cmd, ids);
}

/** Etapa 5 — cerrar: descarga, fuente apagada, corriente en cero, conmutador abierto e instrumentos guardados. */
export function closeRoute(w: () => F25World, cmd: Cmd, run: Run) {
  cmd({ type: 'stopScope' });
  deenergize(w, cmd, run);
  cmd({ type: 'placeProbes', at: 'none' });
  cmd({ type: 'setMeterMode', mode: 'off' });
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; preparación; diseño (bobina, resistor, diodo y óhmetro); conexión; tres
 * ascensos, régimen y extinción con 5 Ω; ascenso y extinción con 10 Ω; cierre seguro.
 */
export function idealRouteCommandsF25(w: () => F25World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF25 {
  const ids = emptyRouteIdsF25();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F25) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  designRoute(w, cmd, run, ids);
  connectRoute(w, cmd, run);
  energizeRoute(w, cmd, run, ids);
  secondConfigRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
