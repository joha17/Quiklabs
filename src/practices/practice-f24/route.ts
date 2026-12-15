/**
 * Ruta ideal de F24 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 *
 * 1. Inspección con el rotor bloqueado y la carga desconectada; cárter cerrado y trabado.
 * 2. Carga de 10 Ω cableada y sujeta (interruptor abierto), voltímetro en CA 2 V, pinza orientada, cero del par,
 *    tacómetro y analizador encendidos con el rotor declarado.
 * 3. Manivela a 0,5, 1,0 y 1,5 rev/s (rotor a 2,5, 5 y 7,5 Hz): V_rms, rpm, captura, pico y frecuencia.
 * 4. A 1,0 rev/s: carga cerrada (par, pico, corriente y potencias), rotor de 200 vueltas y entrehierro ancho.
 * 5. Rotor detenido sin frenar a mano, pasador puesto, carga e instrumentos apagados y puesto cerrado.
 */
import type { F24Command, F24DispatchResult } from '../../simulation/f24-world/commands';
import type { F24World, TurnsN } from '../../simulation/f24-world/types';
import { stoppedF24 } from '../../simulation/f24-world/world';
import { ROUTE_F24 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF24 {
  /** Rapideces: V_rms (voltímetro), rpm, pico y frecuencia (analizador) y par sin carga de cada captura. */
  rms: string[];
  tach: string[];
  peak: string[];
  freq: string[];
  tauOpen: string[];
  /** Carga de 10 Ω a 1,0 rev/s: rpm, pico, par, corriente y potencias. */
  loadTach: string;
  peakLoad: string;
  tauLoad: string;
  iLoad: string;
  pin: string;
  pout: string;
  /** Rotor de 200 vueltas y entrehierro ancho a 1,0 rev/s. */
  nTach: string;
  nPeak: string;
  bTach: string;
  bPeak: string;
}

export const emptyRouteIdsF24 = (): RouteIdsF24 => ({
  rms: [], tach: [], peak: [], freq: [], tauOpen: [], loadTach: '', peakLoad: '', tauLoad: '', iLoad: '', pin: '', pout: '', nTach: '', nPeak: '', bTach: '', bPeak: '',
});

export const INSPECT_F24 = [
  'base01', 'crank01', 'torque01', 'guard01', 'rotor01', 'magnets01', 'brushes01', 'brake01', 'pin01', 'tacho01', 'terminals01', 'probe01', 'load01', 'vm01', 'scope01', 'rack01',
];

type Cmd = (c: F24Command) => F24DispatchResult;
type Run = (s: number) => void;
type Get = () => F24World;

/** Suelta la manivela y espera a que el rotor se detenga solo (sin el pasador). */
export function stopRotorF24(w: Get, cmd: Cmd, run: Run) {
  if (w().hand.rps !== 0) cmd({ type: 'turnCrank', rps: 0 });
  if (w().hand.grip) cmd({ type: 'gripCrank', on: false });
  for (let i = 0; i < 60 && !stoppedF24(w()); i++) run(0.5);
}

/** Espera a que termine la captura en curso. */
export function waitCaptureF24(w: Get, run: Run) {
  for (let i = 0; i < 40 && w().recording !== null; i++) run(0.25);
}

/** Abre el cárter (destrabado) con el rotor quieto y el pasador puesto. */
export function openGuardF24(w: Get, cmd: Cmd) {
  if (!w().pinIn) cmd({ type: 'setPin', on: true });
  if (w().guard.latched) cmd({ type: 'latchGuard', on: false });
  if (w().guard.closed) cmd({ type: 'setGuard', closed: false });
}

export function closeGuardF24(w: Get, cmd: Cmd) {
  if (!w().guard.closed) cmd({ type: 'setGuard', closed: true });
  if (!w().guard.latched) cmd({ type: 'latchGuard', on: true });
}

/** Cambia el cartucho del rotor: escobillas arriba, cambio, escobillas abajo y rotor declarado en el analizador. */
export function swapRotorF24(w: Get, cmd: Cmd, n: TurnsN) {
  openGuardF24(w, cmd);
  cmd({ type: 'setBrushes', down: false });
  cmd({ type: 'swapRotor', n });
  cmd({ type: 'setBrushes', down: true });
  cmd({ type: 'setRotorSetting', n });
}

/** Gira la manivela a `rps` (sin el pasador, con la mano), espera el régimen y toma rpm, captura, pico y frecuencia. */
export function spinAndCaptureF24(w: Get, cmd: Cmd, run: Run, rps: number) {
  closeGuardF24(w, cmd);
  if (w().pinIn) cmd({ type: 'setPin', on: false });
  if (!w().hand.grip) cmd({ type: 'gripCrank', on: true });
  cmd({ type: 'turnCrank', rps });
  run(ROUTE_F24.settleS);
  const rms = cmd({ type: 'readVoltmeter' }).id ?? '';
  const tach = cmd({ type: 'readTacho' }).id ?? '';
  const runId = cmd({ type: 'capture' }).value;
  waitCaptureF24(w, run);
  const peak = cmd({ type: 'readPeak', run: runId }).id ?? '';
  const freq = cmd({ type: 'readFreq', run: runId }).id ?? '';
  return { rms, tach, peak, freq, run: runId };
}

/** Etapa 2 — montaje: arregla el estado del puesto (escenarios) y deja la carga y los instrumentos listos. */
export function prepareRouteF24(w: Get, cmd: Cmd, run: Run) {
  if (w().safety.block) {
    stopRotorF24(w, cmd, run);
    cmd({ type: 'acknowledge' });
  }
  stopRotorF24(w, cmd, run);
  if (!w().pinIn) cmd({ type: 'setPin', on: true });
  if (w().magnets.flipped) {
    openGuardF24(w, cmd);
    cmd({ type: 'flipMagnets' });
  }
  if (w().magnets.gapWide) {
    openGuardF24(w, cmd);
    cmd({ type: 'setGap', wide: false });
  }
  if (w().circuit.brushes === 'up') cmd({ type: 'setBrushes', down: true });
  if (w().circuit.tripped) cmd({ type: 'resetBreaker' });
  closeGuardF24(w, cmd);
  cmd({ type: 'setBrake', level: 0 });
  cmd({ type: 'loadSwitch', on: false });
  cmd({ type: 'setLoad', idx: ROUTE_F24.loadIdx });
  cmd({ type: 'wireLoad', on: true });
  cmd({ type: 'clampLoad', on: true });
  cmd({ type: 'voltmeterPower', on: true });
  cmd({ type: 'voltmeterLeads', on: true });
  cmd({ type: 'voltmeterMode', mode: 'AC' });
  cmd({ type: 'voltmeterRange', idx: 1 });
  cmd({ type: 'clampProbe', on: true });
  if (w().probe.dir < 0) cmd({ type: 'flipProbe' });
  cmd({ type: 'zeroTorque' });
  cmd({ type: 'tachoPower', on: true });
  cmd({ type: 'scopePower', on: true });
  cmd({ type: 'setVRange', idx: 1 });
  cmd({ type: 'setRotorSetting', n: w().rotor.n });
}

/** Etapa 3 — tres rapideces con el circuito abierto. */
export function spinRouteF24(w: Get, cmd: Cmd, run: Run, ids: RouteIdsF24) {
  for (const rps of ROUTE_F24.speeds) {
    const r = spinAndCaptureF24(w, cmd, run, rps);
    ids.rms.push(r.rms);
    ids.tach.push(r.tach);
    ids.peak.push(r.peak);
    ids.freq.push(r.freq);
    ids.tauOpen.push(cmd({ type: 'readTorque', run: r.run }).id ?? '');
  }
}

/** Etapa 4 — carga cerrada a 1,0 rev/s, rotor de 200 vueltas y entrehierro ancho. */
export function compareRouteF24(w: Get, cmd: Cmd, run: Run, ids: RouteIdsF24) {
  cmd({ type: 'turnCrank', rps: ROUTE_F24.compare });
  cmd({ type: 'loadSwitch', on: true });
  const r = spinAndCaptureF24(w, cmd, run, ROUTE_F24.compare);
  ids.loadTach = r.tach;
  ids.peakLoad = r.peak;
  ids.tauLoad = cmd({ type: 'readTorque', run: r.run }).id ?? '';
  ids.iLoad = cmd({ type: 'readCurrent', run: r.run }).id ?? '';
  ids.pin = cmd({ type: 'readPowerIn', run: r.run }).id ?? '';
  ids.pout = cmd({ type: 'readPowerOut', run: r.run }).id ?? '';
  cmd({ type: 'loadSwitch', on: false });
  // Otro rotor: 200 vueltas.
  stopRotorF24(w, cmd, run);
  swapRotorF24(w, cmd, 200);
  const n = spinAndCaptureF24(w, cmd, run, ROUTE_F24.compare);
  ids.nTach = n.tach;
  ids.nPeak = n.peak;
  // Otro campo: rotor de 100 vueltas con el entrehierro ancho.
  stopRotorF24(w, cmd, run);
  swapRotorF24(w, cmd, 100);
  cmd({ type: 'setGap', wide: true });
  const b = spinAndCaptureF24(w, cmd, run, ROUTE_F24.compare);
  ids.bTach = b.tach;
  ids.bPeak = b.peak;
}

/** Etapa 5 — cierre: rotor detenido solo, pasador, carga abierta, instrumentos apagados y puesto cerrado. */
export function closeRouteF24(w: Get, cmd: Cmd, run: Run) {
  waitCaptureF24(w, run);
  stopRotorF24(w, cmd, run);
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'setPin', on: true });
  cmd({ type: 'loadSwitch', on: false });
  cmd({ type: 'voltmeterPower', on: false });
  cmd({ type: 'tachoPower', on: false });
  cmd({ type: 'scopePower', on: false });
  closeGuardF24(w, cmd);
  cmd({ type: 'closeStation' });
}

/** Ruta completa: EPP, inspección, montaje, tres rapideces, comparación (carga, N y B) y cierre seguro. */
export function idealRouteCommandsF24(w: Get, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF24 {
  const ids = emptyRouteIdsF24();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F24) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRouteF24(w, cmd, run);
  spinRouteF24(w, cmd, run, ids);
  compareRouteF24(w, cmd, run, ids);
  closeRouteF24(w, cmd, run);
  return ids;
}
