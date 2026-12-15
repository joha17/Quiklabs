/**
 * Ruta ideal de F30 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F30Command, F30DispatchResult } from '../../simulation/f30-world/commands';
import type { F30World } from '../../simulation/f30-world/types';
import { scanningF30 } from '../../simulation/f30-world/world';
import { ROUTE_ALIGN_F30, ROUTE_DISTANCE_F30, ROUTE_DOUBLE_F30, ROUTE_SCAN_F30, ROUTE_SINGLE_F30 } from './index';

/** Lecturas de una fila de rasgos: distancia, λ, rasgo +k y −k (y el ancho o la etiqueta). */
export interface RouteRowF30 {
  src: string;
  d: string;
  l: string;
  plus: string;
  minus: string;
}

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF30 {
  spotNear: string;
  spotFar: string;
  single: RouteRowF30[];
  double: RouteRowF30[];
  dist: RouteRowF30[];
}

export const emptyRouteIdsF30 = (): RouteIdsF30 => ({ spotNear: '', spotFar: '', single: [], double: [], dist: [] });

export const INSPECT_F30 = ['rail01', 'laser01', 'holder01', 'single01', 'double01', 'screen01', 'det01', 'meter01', 'case01', 'lights01', 'tape01'];

type Cmd = (c: F30Command) => F30DispatchResult;
type Run = (s: number) => void;

/** Lleva el carro de la pantalla a `dCm`: destrabar, mover despacio y volver a trabar. */
export function placeScreen(w: () => F30World, cmd: Cmd, dCm: number) {
  if (Math.abs(w().screen.dCm - dCm) < 1e-6 && w().screen.locked) return;
  cmd({ type: 'lockScreen', on: false });
  cmd({ type: 'moveScreen', dCm, speedCmS: 10 });
  cmd({ type: 'lockScreen', on: true });
}

/** Cierra el obturador antes de tocar un módulo (nunca se cambia la máscara con el haz saliendo). */
function swapModule(w: () => F30World, cmd: Cmd, to: 'single01' | 'double01' | null) {
  const open = w().source.shutterOpen;
  if (open) cmd({ type: 'setShutter', open: false });
  if (w().single.place === 'holder' && to !== 'single01') cmd({ type: 'removeModule', id: 'single01' });
  if (w().double.place === 'holder' && to !== 'double01') cmd({ type: 'removeModule', id: 'double01' });
  if (to) cmd({ type: 'insertModule', id: to });
  if (open) cmd({ type: 'setShutter', open: true });
}

/** Ganancia: subir desde 10⁴ V/A mientras el máximo central quede por debajo del 9 % del fondo (sin pasar el 90 %). */
export function autoGain(w: () => F30World, cmd: Cmd, run: Run) {
  const fs = w().params.meter.fsMv;
  const n = w().params.meter.gains.length;
  cmd({ type: 'moveStage', mm: 0 });
  // Espera cinco constantes de tiempo del fotómetro (la ficha del instrumento la declara) antes de cada lectura.
  const settleS = Math.max(0.3, 5 * w().params.meter.tauS);
  for (let idx = 0; idx < n; idx++) {
    cmd({ type: 'setGain', idx });
    run(settleS);
    const v = cmd({ type: 'readIntensity' }).value ?? NaN;
    if (!Number.isFinite(v) || v >= 0.9 * fs) {
      cmd({ type: 'setGain', idx: Math.max(0, idx - 1) });
      run(settleS);
      return;
    }
    if (v * 10 > 0.9 * fs) return;
  }
}

/** Barrido completo de la platina (paso y alcance de la ruta) hasta que termine. */
export function scan(w: () => F30World, cmd: Cmd, run: Run): number {
  cmd({ type: 'setStep', mm: ROUTE_SCAN_F30.stepMm });
  cmd({ type: 'setRange', mm: ROUTE_SCAN_F30.rangeMm });
  cmd({ type: 'setSlow', on: w().params.meter.tauS * 3 > w().params.dtS });
  const id = Number(cmd({ type: 'startScan' }).id ?? NaN);
  for (let i = 0; i < 4000 && scanningF30(w()); i++) run(1);
  return id;
}

/** Etapa 0 — montaje: módulos fuera, obturador cerrado, carro trabado, fotodiodo conectado y al derecho, luces apagadas, cero a oscuras. */
export function prepareRoute(w: () => F30World, cmd: Cmd, run: Run) {
  if (w().source.shutterOpen) cmd({ type: 'setShutter', open: false });
  if (w().safety.block) cmd({ type: 'acknowledge' });
  swapModule(w, cmd, null);
  cmd({ type: 'lockScreen', on: true });
  cmd({ type: 'connectDetector', on: true });
  if (w().det.reversed) cmd({ type: 'flipDetector' });
  if (w().det.bumpMm !== 0) cmd({ type: 'inspect', target: 'screen01' });
  cmd({ type: 'meterPower', on: true });
  cmd({ type: 'roomLights', on: false });
  cmd({ type: 'selectModule', module: 'red' });
  run(0.5);
  cmd({ type: 'zeroMeter' });
  cmd({ type: 'laserPower', on: true });
}

/** Etapa 1 — alineación con el portamuestras vacío: punto del haz cerca y lejos; tornillos hasta que ambos marquen 0. */
export function alignRoute(w: () => F30World, cmd: Cmd, run: Run, ids: RouteIdsF30) {
  const p = w().params;
  swapModule(w, cmd, null);
  cmd({ type: 'setShutter', open: true });
  const { near, far, maxIter } = ROUTE_ALIGN_F30;
  for (let i = 0; i < maxIter; i++) {
    placeScreen(w, cmd, near);
    const a = cmd({ type: 'readSpot' });
    placeScreen(w, cmd, far);
    const b = cmd({ type: 'readSpot' });
    ids.spotNear = a.id ?? '';
    ids.spotFar = b.id ?? '';
    const y1 = a.value ?? NaN;
    const y2 = b.value ?? NaN;
    if (!Number.isFinite(y1) || !Number.isFinite(y2)) return;
    if (y1 === 0 && y2 === 0) break;
    // y = desplazamiento + giro·D (mm, mrad, m): dos lecturas dan las dos correcciones.
    const tilt = (y2 - y1) / ((far - near) / 100);
    const off = y1 - tilt * (near / 100);
    cmd({ type: 'turnScrew', screw: 'tilt', delta: -tilt / p.misalign.screwMrad });
    cmd({ type: 'turnScrew', screw: 'lateral', delta: -off / p.misalign.screwMm });
  }
  run(0.2);
}

/** Lee los rasgos ±k de un barrido. */
function readPair(cmd: Cmd, feature: 'min' | 'max', k: number, runId?: number) {
  return { plus: cmd({ type: 'readFeature', feature, order: k, run: runId }).id ?? '', minus: cmd({ type: 'readFeature', feature, order: -k, run: runId }).id ?? '' };
}

/** Etapa 2 — rendija simple de 0,10 y 0,05 mm a 2 m: barrido, mínimos ±m, tambor, cinta y certificado. */
export function singleRoute(w: () => F30World, cmd: Cmd, run: Run, ids: RouteIdsF30) {
  placeScreen(w, cmd, ROUTE_SINGLE_F30.dCm);
  swapModule(w, cmd, 'single01');
  ROUTE_SINGLE_F30.widths.forEach((mm, i) => {
    cmd({ type: 'setMicrometer', mm });
    autoGain(w, cmd, run);
    scan(w, cmd, run);
    const orders = ROUTE_SINGLE_F30.orders[i] ?? [1];
    let last = { plus: '', minus: '' };
    for (const k of orders) last = readPair(cmd, 'min', k);
    const src = cmd({ type: 'readMicrometer' }).id ?? '';
    const d = cmd({ type: 'readDistance', from: 'slit' }).id ?? '';
    const l = cmd({ type: 'readWavelength' }).id ?? '';
    ids.single.push({ src, d, l, ...last });
  });
}

/** Una configuración de la doble rendija: par bajo el haz, fuente, ganancia, barrido, máximos ±n y lecturas. */
function doubleConfig(w: () => F30World, cmd: Cmd, run: Run, pair: number, source: 'red' | 'green'): RouteRowF30 {
  cmd({ type: 'selectModule', module: source });
  cmd({ type: 'setSlide', mm: pair * w().params.slide.pitchMm });
  autoGain(w, cmd, run);
  scan(w, cmd, run);
  const pr = readPair(cmd, 'max', ROUTE_DOUBLE_F30.order);
  const src = cmd({ type: 'readSlideLabel' }).id ?? '';
  const d = cmd({ type: 'readDistance', from: 'slit' }).id ?? '';
  const l = cmd({ type: 'readWavelength' }).id ?? '';
  return { src, d, l, ...pr };
}

/** Etapa 3 — doble rendija a 2 m: P1 rojo, P2 rojo y P1 verde. */
export function doubleRoute(w: () => F30World, cmd: Cmd, run: Run, ids: RouteIdsF30) {
  placeScreen(w, cmd, ROUTE_DOUBLE_F30.dCm);
  swapModule(w, cmd, 'double01');
  for (const c of ROUTE_DOUBLE_F30.configs) ids.double.push(doubleConfig(w, cmd, run, c.pair, c.source));
}

/** Etapa 4 — serie en distancia con P1 y el rojo: 200, 100, 150 y 250 cm. */
export function distanceRoute(w: () => F30World, cmd: Cmd, run: Run, ids: RouteIdsF30) {
  swapModule(w, cmd, 'double01');
  for (const dCm of [ROUTE_DOUBLE_F30.dCm, ...ROUTE_DISTANCE_F30.dCm]) {
    placeScreen(w, cmd, dCm);
    ids.dist.push(doubleConfig(w, cmd, run, 0, 'red'));
  }
}

/** Cierre: obturador cerrado, módulos al estuche, láser apagado, carro trabado y luces encendidas. */
export function closeRoute(w: () => F30World, cmd: Cmd, run: Run) {
  if (w().scanning !== null) cmd({ type: 'stopScan' });
  cmd({ type: 'setShutter', open: false });
  if (w().safety.block) cmd({ type: 'acknowledge' });
  swapModule(w, cmd, null);
  cmd({ type: 'laserPower', on: false });
  cmd({ type: 'lockScreen', on: true });
  cmd({ type: 'roomLights', on: true });
  run(0.2);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; montaje y cero a oscuras; alineación; rendija simple (dos anchos); doble
 * rendija (dos pares y dos λ); serie en distancia; cierre seguro.
 */
export function idealRouteCommandsF30(w: () => F30World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF30 {
  const ids = emptyRouteIdsF30();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F30) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  alignRoute(w, cmd, run, ids);
  singleRoute(w, cmd, run, ids);
  doubleRoute(w, cmd, run, ids);
  distanceRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
