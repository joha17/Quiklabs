/**
 * Ruta ideal de F28 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante. Para centrar el brazo en
 * una línea, la ruta mira el lector (cuentas sin ruido) en pasos de 0,005° alrededor del ángulo esperado, como haría
 * quien gira la perilla fina mirando la pantalla.
 */
import type { F28Command, F28DispatchResult } from '../../simulation/f28-world/commands';
import type { F28World } from '../../simulation/f28-world/types';
import { countsDisplayF28, railLightF28 } from '../../simulation/f28-world/world';
import { gratingAngle } from '../../simulation/models/f28/equations';
import { HG_GREEN_NM, LINE_TABLE } from '../../simulation/models/f28/spectra';
import { ROUTE_HG_F28, ROUTE_OPTICS_F28, ROUTE_RAIL_F28, ROUTE_SOLAR_F28 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF28 {
  hgPlus: string[];
  hgMinus: string;
  lines: string[];
  bg: string;
  origin: string;
  distX: string[];
  distE: string[];
  irrEe: string;
  irrLx: string;
  ring: string[];
  malus: string[];
  filters: string[];
  panelX: string[];
  panelE: string[];
}

export const emptyRouteIdsF28 = (): RouteIdsF28 => ({
  hgPlus: [], hgMinus: '', lines: [], bg: '', origin: '', distX: [], distE: [], irrEe: '', irrLx: '', ring: [], malus: [], filters: [], panelX: [], panelE: [],
});

export const INSPECT_F28 = [
  'hglamp01', 'slit01', 'collimator01', 'grating01', 'arm01', 'readout01', 'solar01', 'fiber01', 'rail01', 'bulb01', 'panel01', 'supply01', 'luxhead01', 'lux01', 'cap01',
  'pol1', 'pol2', 'filter01', 'lights01',
];

type Cmd = (c: F28Command) => F28DispatchResult;
type Run = (s: number) => void;

/** Espera a que se estabilicen el detector, el luxómetro, el carro y la lámpara. */
export function settle(w: () => F28World, run: Run) {
  const x = () => w();
  const until = () => Math.max(x().spectro.settleUntil, x().lux.settleUntil, x().rail.movedT + x().params.lux.moveS, x().rail.changedT + 1);
  for (let i = 0; i < 80 && x().timeS < until(); i++) run(0.1);
  run(0.2);
}

/** Centra el brazo en el máximo (o el mínimo) de cuentas más cercano al ángulo esperado (°). */
export function centerArm(w: () => F28World, cmd: Cmd, run: Run, deg: number, kind: 'max' | 'min', span = 0.08) {
  const x = w();
  let best = deg;
  let bv = kind === 'max' ? -Infinity : Infinity;
  for (let a = deg - span; a <= deg + span + 1e-9; a += 0.005) {
    const c = countsDisplayF28(x, a);
    if ((kind === 'max' && c > bv) || (kind === 'min' && c < bv)) {
      bv = c;
      best = a;
    }
  }
  cmd({ type: 'rotateArm', deg: Math.round(best * 1000) / 1000 });
  settle(w, run);
}

/** Elige el rango más fino del luxómetro que no se pase (con 10 % de margen). */
export function autoRange(w: () => F28World, cmd: Cmd, run: Run) {
  const x = w();
  if (x.lux.mode !== 'lux') return;
  const L = railLightF28(x).lux + Math.max(0, x.lux.offsetLx);
  const rs = x.params.lux.ranges;
  let i = rs.findIndex((r) => L * 1.1 < r);
  if (i < 0) i = rs.length - 1;
  if (i !== x.lux.rangeIdx) {
    cmd({ type: 'setLuxRange', idx: i });
    settle(w, run);
  }
}

/** Etapa 0 — montaje: detector con cero de oscuridad (rendija tapada), red alineada y trabada, luces apagadas, luxómetro con cero bajo la tapa. */
export function prepareRoute(w: () => F28World, cmd: Cmd, run: Run) {
  if (w().safety.block) {
    cmd({ type: 'solarShutter', open: false });
    cmd({ type: 'acknowledge' });
  }
  if (w().rail.supplyOn) cmd({ type: 'supplyPower', on: false });
  const sp = w().spectro;
  if (Math.abs(sp.tableDeg) > 0.05) {
    cmd({ type: 'lockTable', on: false });
    cmd({ type: 'rotateTable', deg: 0 });
    cmd({ type: 'lockTable', on: true });
  }
  cmd({ type: 'setSlit', um: ROUTE_HG_F28.slitUm });
  cmd({ type: 'plugDetector', on: true });
  cmd({ type: 'detectorPower', on: true });
  if (w().spectro.gain !== 1) cmd({ type: 'setGain', gain: 1 });
  cmd({ type: 'slitShutter', closed: true });
  settle(w, run);
  cmd({ type: 'zeroDark' });
  cmd({ type: 'slitShutter', closed: false });
  cmd({ type: 'roomLights', on: false });
  if (Math.abs(w().rail.headDeg) > 0.05) cmd({ type: 'rotateHead', deg: 0 });
  cmd({ type: 'plugLux', on: true });
  cmd({ type: 'luxPower', on: true });
  cmd({ type: 'setLuxMode', mode: 'lux' });
  cmd({ type: 'placeCap', on: true });
  settle(w, run);
  cmd({ type: 'zeroLux' });
  cmd({ type: 'placeCap', on: false });
  settle(w, run);
}

/** Etapa 1 — calibración: lámpara de Hg caliente, cero del ángulo en el orden 0, verde en +1 tres veces y en −1. */
export function calibrateRoute(w: () => F28World, cmd: Cmd, run: Run, ids: RouteIdsF28) {
  if (w().solar.fiberSeated) cmd({ type: 'placeSource', which: 'fiber', on: false });
  cmd({ type: 'placeSource', which: 'hg', on: true });
  cmd({ type: 'hgPower', on: true });
  run(ROUTE_HG_F28.warmS);
  cmd({ type: 'rotateArm', deg: 0 });
  settle(w, run);
  centerArm(w, cmd, run, 0, 'max', 0.1);
  cmd({ type: 'zeroAngle' });
  const th = gratingAngle(HG_GREEN_NM * 1e-9, w().spectro.d, 1, w().spectro.tableDeg);
  for (let i = 0; i < ROUTE_HG_F28.repeats; i++) {
    cmd({ type: 'rotateArm', deg: Math.round((th - 1.5 + i * 0.7) * 1000) / 1000 });
    settle(w, run);
    centerArm(w, cmd, run, th, 'max');
    ids.hgPlus.push(cmd({ type: 'readAngle' }).id ?? '');
  }
  const thm = gratingAngle(HG_GREEN_NM * 1e-9, w().spectro.d, -1, w().spectro.tableDeg);
  cmd({ type: 'rotateArm', deg: Math.round(thm * 1000) / 1000 });
  settle(w, run);
  centerArm(w, cmd, run, thm, 'max');
  ids.hgMinus = cmd({ type: 'readAngle' }).id ?? '';
}

/** Etapa 2 — espectro solar: Hg apagada y retirada, fibra en el asiento, perfil AM1.5, ganancia 10 con su cero, tres líneas. */
export function spectrumRoute(w: () => F28World, cmd: Cmd, run: Run, ids: RouteIdsF28) {
  cmd({ type: 'hgPower', on: false });
  cmd({ type: 'placeSource', which: 'hg', on: false });
  cmd({ type: 'placeSource', which: 'fiber', on: true });
  cmd({ type: 'setProfile', profile: ROUTE_SOLAR_F28.profile });
  cmd({ type: 'solarLamp', on: true });
  cmd({ type: 'setGain', gain: ROUTE_SOLAR_F28.gain });
  cmd({ type: 'slitShutter', closed: true });
  settle(w, run);
  cmd({ type: 'zeroDark' });
  cmd({ type: 'slitShutter', closed: false });
  cmd({ type: 'solarShutter', open: true });
  for (const ln of ROUTE_SOLAR_F28.lines) {
    const th = gratingAngle(LINE_TABLE[ln] * 1e-9, w().spectro.d, 1, w().spectro.tableDeg);
    cmd({ type: 'rotateArm', deg: Math.round(th * 1000) / 1000 });
    settle(w, run);
    centerArm(w, cmd, run, th, 'min', 0.05);
    ids.lines.push(cmd({ type: 'readAngle' }).id ?? '');
  }
  cmd({ type: 'solarShutter', open: false });
  cmd({ type: 'solarLamp', on: false });
  cmd({ type: 'rotateArm', deg: 0 });
}

/** Etapa 3 — ley de la distancia: fondo con la lámpara apagada, origen en el filamento, cinco distancias a 6 V; radiómetro a 40 cm. */
export function distanceRoute(w: () => F28World, cmd: Cmd, run: Run, ids: RouteIdsF28) {
  const R = ROUTE_RAIL_F28;
  cmd({ type: 'moveSensor', cm: R.irrCm });
  settle(w, run);
  autoRange(w, cmd, run);
  ids.bg = cmd({ type: 'readLight' }).id ?? '';
  ids.origin = cmd({ type: 'readRuler', target: 'filament', viewDeg: 0 }).id ?? '';
  cmd({ type: 'setVolts', v: R.volts });
  cmd({ type: 'supplyPower', on: true });
  run(2);
  for (const c of R.distCm) {
    cmd({ type: 'moveSensor', cm: c });
    settle(w, run);
    autoRange(w, cmd, run);
    ids.distX.push(cmd({ type: 'readRuler', target: 'sensor', viewDeg: 0 }).id ?? '');
    ids.distE.push(cmd({ type: 'readLight' }).id ?? '');
  }
  cmd({ type: 'moveSensor', cm: R.irrCm });
  cmd({ type: 'setLuxMode', mode: 'irr' });
  settle(w, run);
  ids.irrEe = cmd({ type: 'readLight' }).id ?? '';
  cmd({ type: 'setLuxMode', mode: 'lux' });
  settle(w, run);
  autoRange(w, cmd, run);
  ids.irrLx = cmd({ type: 'readLight' }).id ?? '';
}

/** Etapa 4 — polarizadores (analizador a 0, 30, 60 y 90°) y filtros rojo, verde y azul, con el sensor a 40 cm. */
export function opticsRoute(w: () => F28World, cmd: Cmd, run: Run, ids: RouteIdsF28) {
  const O = ROUTE_OPTICS_F28;
  cmd({ type: 'moveSensor', cm: O.sensorCm });
  cmd({ type: 'rotatePolarizer', id: 'pol1', deg: 0 });
  cmd({ type: 'placeOptic', id: 'pol1', seat: 'p1' });
  cmd({ type: 'placeOptic', id: 'pol2', seat: 'p2' });
  for (const a of O.angles) {
    cmd({ type: 'rotatePolarizer', id: 'pol2', deg: a });
    settle(w, run);
    autoRange(w, cmd, run);
    ids.ring.push(cmd({ type: 'readRing', id: 'pol2' }).id ?? '');
    ids.malus.push(cmd({ type: 'readLight' }).id ?? '');
  }
  cmd({ type: 'placeOptic', id: 'pol2', seat: null });
  cmd({ type: 'placeOptic', id: 'pol1', seat: null });
  cmd({ type: 'placeOptic', id: 'filter01', seat: 'f' });
  for (const c of O.filters) {
    cmd({ type: 'setFilter', color: c });
    settle(w, run);
    autoRange(w, cmd, run);
    ids.filters.push(cmd({ type: 'readLight' }).id ?? '');
  }
  cmd({ type: 'placeOptic', id: 'filter01', seat: null });
}

/** Etapa 3b — panel difusor (fuente extendida) a 10 y 40 cm: se apaga la fuente antes de cambiarla y al final vuelve la lámpara. */
export function panelRoute(w: () => F28World, cmd: Cmd, run: Run, ids: RouteIdsF28) {
  cmd({ type: 'supplyPower', on: false });
  run(1);
  cmd({ type: 'swapRailSource' });
  cmd({ type: 'supplyPower', on: true });
  run(1.5);
  for (const c of ROUTE_RAIL_F28.panelCm) {
    cmd({ type: 'moveSensor', cm: c });
    settle(w, run);
    autoRange(w, cmd, run);
    ids.panelX.push(cmd({ type: 'readRuler', target: 'sensor', viewDeg: 0 }).id ?? '');
    ids.panelE.push(cmd({ type: 'readLight' }).id ?? '');
  }
  cmd({ type: 'supplyPower', on: false });
  run(1);
  cmd({ type: 'swapRailSource' });
  cmd({ type: 'supplyPower', on: true });
  run(2);
}

/** Cierre: fuentes apagadas, obturador cerrado, elementos en la bandeja, tapa puesta, instrumentos apagados. */
export function closeRoute(w: () => F28World, cmd: Cmd, run: Run) {
  if (w().safety.block) {
    cmd({ type: 'solarShutter', open: false });
    cmd({ type: 'acknowledge' });
  }
  cmd({ type: 'solarShutter', open: false });
  cmd({ type: 'solarLamp', on: false });
  cmd({ type: 'hgPower', on: false });
  cmd({ type: 'supplyPower', on: false });
  for (const id of ['pol1', 'pol2', 'filter01'] as const) cmd({ type: 'placeOptic', id, seat: null });
  cmd({ type: 'moveSensor', cm: 50 });
  cmd({ type: 'placeCap', on: true });
  cmd({ type: 'detectorPower', on: false });
  cmd({ type: 'luxPower', on: false });
  cmd({ type: 'roomLights', on: true });
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; montaje; calibración con la verde del Hg; tres líneas del Sol; ley de la
 * distancia con fondo y radiómetro; panel difusor; polarizadores y filtros; cierre seguro.
 */
export function idealRouteCommandsF28(w: () => F28World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF28 {
  const ids = emptyRouteIdsF28();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F28) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  calibrateRoute(w, cmd, run, ids);
  spectrumRoute(w, cmd, run, ids);
  distanceRoute(w, cmd, run, ids);
  panelRoute(w, cmd, run, ids);
  opticsRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
