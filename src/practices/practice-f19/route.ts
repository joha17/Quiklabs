/**
 * Ruta ideal de F19 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F19Command, F19DispatchResult } from '../../simulation/f19-world/commands';
import { COMP_IDS, TIP_IDS, type CompId, type F19World, type MeterId } from '../../simulation/f19-world/types';
import { traySocket } from '../../simulation/f19-world/geometry';
import { HOT_CLOSE_F19 } from '../../simulation/f19-world/world';
import { ROUTE_F19 } from './index';
import { INSPECT_REQUIRED_F19 } from './evidence';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF19 {
  cont: string;
  bus: string;
  r0: Record<CompId, string>;
  curve: { v: string[]; i: string[] };
  second: { v: string[]; i: string[] };
  lamp: { v: string[]; i: string[] };
  temp: string;
}

export const emptyRouteIdsF19 = (): RouteIdsF19 => ({
  cont: '', bus: '', r0: { r10: '', r50: '', r100: '', lamp: '' }, curve: { v: [], i: [] }, second: { v: [], i: [] }, lamp: { v: [], i: [] }, temp: '',
});

export const INSPECT_F19 = INSPECT_REQUIRED_F19;

type Cmd = (c: F19Command) => F19DispatchResult;
type Run = (s: number) => void;

/** Lugares del circuito de la ruta: fuente al bus, amperímetro del bus + a la tira del componente, puente al bus −. */
export const CIRCUIT_F19 = {
  psP: '+3', psN: '-3', m2R: '+5', m2K: 'a8', j1a: 'a12', j1b: '-12', m1R: 'e8', m1K: 'e12',
  /** Puntas del óhmetro para la continuidad de una tira y de un bus; amperímetro en reposo para su REL. */
  strip: ['a3', 'e3'], bus: ['+5', '+20'], idleA: ['j20', 'j22'],
} as const;

/** Espera hasta que todos los componentes estén por debajo de `maxC` (como mucho `limitS`). */
export function coolDown(w: () => F19World, run: Run, maxC = HOT_CLOSE_F19 - 3, limitS = 120) {
  for (let t = 0; t < limitS && COMP_IDS.some((c) => w().comps[c].tC > maxC); t += 1) run(1);
}

/** Apaga la salida y deja la tensión en cero. */
export function powerOff(w: () => F19World, cmd: Cmd) {
  if (w().supply.out) cmd({ type: 'supplyOutput', on: false });
  cmd({ type: 'setVoltage', v: 0 });
}

/** Etapa 0 — montaje: protoboard trabada y vacía, fuente con límite de 0,5 A, termopar encendido, multímetros calibrados con el patrón. */
export function prepareRoute(w: () => F19World, cmd: Cmd, run: Run) {
  powerOff(w, cmd);
  cmd({ type: 'secureBoard', on: true });
  cmd({ type: 'tiltSupply', on: false });
  cmd({ type: 'setCurrentLimit', a: 0.5 });
  for (const t of TIP_IDS) if (w().tips[t]) cmd({ type: 'plug', tip: t, at: null });
  coolDown(w, run);
  for (const c of COMP_IDS) if (w().comps[c].at) cmd({ type: 'remove', comp: c });
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'thermoPower', on: true });
  cmd({ type: 'clipThermo', comp: null });
  for (const m of ['m1', 'm2'] as const) calibrateRoute(cmd, run, m);
}

/** Calibración de un multímetro con el patrón de 1 V (rango de 2 V, rojo al +). */
export function calibrateRoute(cmd: Cmd, run: Run, m: MeterId) {
  cmd({ type: 'setDial', meter: m, pos: 'V2' });
  cmd({ type: 'setMeterRate', meter: m, rate: 'fast' });
  cmd({ type: 'plug', tip: `${m}R`, at: 'REF+' });
  cmd({ type: 'plug', tip: `${m}K`, at: 'REF-' });
  run(0.5);
  cmd({ type: 'calibrateMeter', meter: m });
  cmd({ type: 'plug', tip: `${m}R`, at: null });
  cmd({ type: 'plug', tip: `${m}K`, at: null });
}

/** Etapa 1 — examinar: REL del óhmetro con las puntas en la misma tira, continuidad de una tira y de un bus, R de cada componente en su pinza; REL del amperímetro sin corriente. */
export function examineRoute(w: () => F19World, cmd: Cmd, run: Run, ids: RouteIdsF19) {
  const C = CIRCUIT_F19;
  cmd({ type: 'setDial', meter: 'm1', pos: 'Ω200' });
  cmd({ type: 'plug', tip: 'm1R', at: C.strip[0] });
  cmd({ type: 'plug', tip: 'm1K', at: C.strip[1] });
  run(0.3);
  cmd({ type: 'meterRel', meter: 'm1' });
  run(ROUTE_F19.settleS);
  ids.cont = cmd({ type: 'readMeter', meter: 'm1' }).id ?? '';
  cmd({ type: 'plug', tip: 'm1R', at: C.bus[0] });
  cmd({ type: 'plug', tip: 'm1K', at: C.bus[1] });
  run(ROUTE_F19.settleS);
  ids.bus = cmd({ type: 'readMeter', meter: 'm1' }).id ?? '';
  for (const c of COMP_IDS) {
    if (w().comps[c].at) continue;
    cmd({ type: 'plug', tip: 'm1R', at: traySocket(c, 'a') });
    cmd({ type: 'plug', tip: 'm1K', at: traySocket(c, 'b') });
    run(ROUTE_F19.settleS);
    ids.r0[c] = cmd({ type: 'readMeter', meter: 'm1' }).id ?? '';
  }
  cmd({ type: 'plug', tip: 'm1R', at: null });
  cmd({ type: 'plug', tip: 'm1K', at: null });
  cmd({ type: 'setDial', meter: 'm2', pos: 'mA200' });
  cmd({ type: 'plug', tip: 'm2R', at: C.idleA[0] });
  cmd({ type: 'plug', tip: 'm2K', at: C.idleA[1] });
  run(0.3);
  cmd({ type: 'meterRel', meter: 'm2' });
  cmd({ type: 'plug', tip: 'm2R', at: null });
  cmd({ type: 'plug', tip: 'm2K', at: null });
}

/** Etapa 2 — construir con la salida apagada: fuente a los buses, amperímetro en serie, componente, puente al bus −, voltímetro sobre el componente. */
export function buildRoute(w: () => F19World, cmd: Cmd, comp: CompId) {
  const C = CIRCUIT_F19;
  const L = ROUTE_F19.legs;
  powerOff(w, cmd);
  cmd({ type: 'plug', tip: 'psP', at: C.psP });
  cmd({ type: 'plug', tip: 'psN', at: C.psN });
  cmd({ type: 'setDial', meter: 'm2', pos: 'mA200' });
  cmd({ type: 'plug', tip: 'm2R', at: C.m2R });
  cmd({ type: 'plug', tip: 'm2K', at: C.m2K });
  cmd({ type: 'insert', comp, a: L.a, b: L.b });
  cmd({ type: 'plug', tip: 'j1a', at: C.j1a });
  cmd({ type: 'plug', tip: 'j1b', at: C.j1b });
  cmd({ type: 'setDial', meter: 'm1', pos: 'V20' });
  cmd({ type: 'plug', tip: 'm1R', at: C.m1R });
  cmd({ type: 'plug', tip: 'm1K', at: C.m1K });
}

/** Cambia el componente del circuito con la salida apagada (espera a que se enfríe para tomarlo). */
export function swapRoute(w: () => F19World, cmd: Cmd, run: Run, from: CompId, to: CompId) {
  powerOff(w, cmd);
  if (w().thermo.clip) cmd({ type: 'clipThermo', comp: null });
  coolDown(w, run, 65);
  cmd({ type: 'remove', comp: from });
  cmd({ type: 'insert', comp: to, a: ROUTE_F19.legs.a, b: ROUTE_F19.legs.b });
}

/** Barrido de tensiones: para cada una, esperar la pantalla y leer V (multímetro 1) e I (multímetro 2). */
export function sweepRoute(w: () => F19World, cmd: Cmd, run: Run, volts: readonly number[], out: { v: string[]; i: string[] }, settleS: number) {
  cmd({ type: 'setVoltage', v: volts[0] });
  if (!w().supply.out) cmd({ type: 'supplyOutput', on: true });
  for (const v of volts) {
    cmd({ type: 'setVoltage', v });
    run(settleS);
    out.v.push(cmd({ type: 'readMeter', meter: 'm1' }).id ?? '');
    out.i.push(cmd({ type: 'readMeter', meter: 'm2' }).id ?? '');
  }
}

/** Etapa 3 — curva del primer resistor y su temperatura a la tensión mayor. */
export function curveRoute(w: () => F19World, cmd: Cmd, run: Run, ids: RouteIdsF19) {
  const R = ROUTE_F19.curve;
  buildRoute(w, cmd, R.comp);
  sweepRoute(w, cmd, run, R.volts, ids.curve, ROUTE_F19.settleS);
  cmd({ type: 'clipThermo', comp: R.comp, spot: 'body' });
  run(ROUTE_F19.heatS);
  ids.temp = cmd({ type: 'readTemperature' }).id ?? '';
  powerOff(w, cmd);
}

/** Etapa 4 — segundo resistor y lámpara. */
export function compareRoute(w: () => F19World, cmd: Cmd, run: Run, ids: RouteIdsF19) {
  swapRoute(w, cmd, run, ROUTE_F19.curve.comp, ROUTE_F19.second.comp);
  sweepRoute(w, cmd, run, ROUTE_F19.second.volts, ids.second, ROUTE_F19.settleS);
  powerOff(w, cmd);
  swapRoute(w, cmd, run, ROUTE_F19.second.comp, 'lamp');
  sweepRoute(w, cmd, run, ROUTE_F19.lamp.volts, ids.lamp, ROUTE_F19.lampSettleS);
  powerOff(w, cmd);
}

/** Cierre: salida apagada, componentes fríos, termopar y multímetros apagados. */
export function closeRoute(w: () => F19World, cmd: Cmd, run: Run) {
  powerOff(w, cmd);
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'clipThermo', comp: null });
  coolDown(w, run);
  cmd({ type: 'thermoPower', on: false });
  cmd({ type: 'setDial', meter: 'm1', pos: 'OFF' });
  cmd({ type: 'setDial', meter: 'm2', pos: 'OFF' });
  run(0.2);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; montaje y calibración con el patrón; examen de conexiones y componentes;
 * curva de 100 Ω (1–5 V) con su temperatura; curva de 50 Ω; lámpara de 1,5 a 6 V; cierre seguro.
 */
export function idealRouteCommandsF19(w: () => F19World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF19 {
  const ids = emptyRouteIdsF19();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F19) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  examineRoute(w, cmd, run, ids);
  curveRoute(w, cmd, run, ids);
  compareRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
