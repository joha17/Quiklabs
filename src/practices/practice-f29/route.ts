/**
 * Ruta ideal de F29 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante: mira el trazado (dónde sale
 * cada haz, dónde empieza la reflexión total, dónde está el mejor foco) como lo haría quien observa la mesa.
 */
import type { F29Command, F29DispatchResult } from '../../simulation/f29-world/commands';
import type { CarriageId, F29World } from '../../simulation/f29-world/types';
import { GEOF29 } from '../../simulation/f29-world/geometry';
import { beamPsiF29, bestFocusF29, poleSF29, traceF29 } from '../../simulation/f29-world/world';
import { ROUTE_BENCH_F29, ROUTE_FRESNEL_F29, ROUTE_REFLECT_F29, ROUTE_REFRACT_F29 } from './index';
import { INSPECT_REQUIRED_F29 } from './evidence';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF29 {
  align: string;
  i0: string;
  reflI: string[];
  reflR: string[];
  refrI: string[];
  refrT: string[];
  ir: string;
  it: string;
  crit: string;
  railO: string[];
  railM: string[];
  railS: string[];
  img: string[];
}

export const emptyRouteIdsF29 = (): RouteIdsF29 => ({ align: '', i0: '', reflI: [], reflR: [], refrI: [], refrT: [], ir: '', it: '', crit: '', railO: [], railM: [], railS: [], img: [] });

export const INSPECT_F29 = [...INSPECT_REQUIRED_F29];

type Cmd = (c: F29Command) => F29DispatchResult;
type Run = (s: number) => void;

/** Espera a que el disco, el fotómetro y el banco se asienten (y a que pase una vibración). */
export function settle(w: () => F29World, run: Run) {
  const x = w();
  const until = () => Math.max(x.platform.settleUntil, x.detector.settleUntil, x.bench.settleUntil, x.bench.vibUntil);
  for (let i = 0; i < 80 && w().timeS < until(); i++) run(0.1);
  run(0.2);
}

/** Gira el disco: suelta la traba, gira y vuelve a trabar. */
export function turnTo(w: () => F29World, cmd: Cmd, deg: number) {
  if (w().platform.locked) cmd({ type: 'lockPlatform', on: false });
  cmd({ type: 'rotatePlatform', deg });
  cmd({ type: 'lockPlatform', on: true });
}

/** Coloca un elemento sobre el disco trabado: centrar, alinear mirando de frente y atornillar. */
export function mountElement(w: () => F29World, cmd: Cmd, item: 'mirror' | 'block') {
  if (w().platform.item !== 'none' && w().platform.item !== item) unmountElement(w, cmd);
  if (w().platform.item === 'none') cmd({ type: 'placeElement', item, on: true });
  cmd({ type: 'screwElement', on: false });
  cmd({ type: 'centerElement' });
  cmd({ type: 'alignElement', viewDeg: 0 });
  cmd({ type: 'screwElement', on: true });
}

export function unmountElement(w: () => F29World, cmd: Cmd) {
  const it = w().platform.item;
  if (it === 'none') return;
  cmd({ type: 'screwElement', on: false });
  cmd({ type: 'placeElement', item: it, on: false });
}

/** Lleva un carro a `s` en tramos cortos (sin golpes), sin cruzar a los vecinos. */
export function slide(w: () => F29World, cmd: Cmd, run: Run, id: CarriageId, s: number) {
  if (w().bench.carriages[id].clamped) cmd({ type: 'clampCarriage', id, on: false });
  for (let k = 0; k < 20; k++) {
    const cur = w().bench.carriages[id].s;
    if (Math.abs(cur - s) < 0.005) break;
    const next = Math.abs(s - cur) > 20 ? cur + Math.sign(s - cur) * 20 : s;
    cmd({ type: 'moveCarriage', id, cm: Math.round(next * 100) / 100 });
    run(0.2);
  }
}

/** Etapa 1 — alinear: rendija simple y filtro verde con la fuente apagada, puntería al centro, fotómetro en cero y disco trabado en 0°. */
export function alignRoute(w: () => F29World, cmd: Cmd, run: Run, ids: RouteIdsF29) {
  if (w().safety.block) {
    cmd({ type: 'lampPower', on: false });
    cmd({ type: 'setPose', id: 'lamp01', pose: { x: 124, y: 30, z: 0, rotationRad: 0 }, support: 'bench' });
    cmd({ type: 'acknowledge' });
  }
  if (w().lamp.on) cmd({ type: 'lampPower', on: false });
  cmd({ type: 'setSlit', slit: 'single' });
  cmd({ type: 'setFilter', filter: 'green' });
  cmd({ type: 'setAim', cm: 0 });
  unmountElement(w, cmd);
  turnTo(w, cmd, 0);
  cmd({ type: 'detectorPower', on: true });
  cmd({ type: 'connectDetector', on: true });
  if (w().detector.reversed) cmd({ type: 'flipDetector' });
  cmd({ type: 'setRange', range: 'high' });
  cmd({ type: 'moveDetector', deg: 0 });
  settle(w, run);
  cmd({ type: 'zeroDetector' });
  cmd({ type: 'lampPower', on: true });
  settle(w, run);
  ids.align = cmd({ type: 'readAngle', beam: 'incident', ref: 'normal', viewDeg: 0 }).id ?? '';
  ids.i0 = cmd({ type: 'readIntensity' }).id ?? '';
}

/** Etapa 2 — reflejar: espejo plano centrado y alineado; pares incidente–reflejado a 20°, 40° y 60°. */
export function reflectRoute(w: () => F29World, cmd: Cmd, run: Run, ids: RouteIdsF29) {
  turnTo(w, cmd, 0);
  mountElement(w, cmd, 'mirror');
  for (const phi of ROUTE_REFLECT_F29) {
    turnTo(w, cmd, phi);
    settle(w, run);
    ids.reflI.push(cmd({ type: 'readAngle', beam: 'incident', ref: 'normal', viewDeg: 0 }).id ?? '');
    ids.reflR.push(cmd({ type: 'readAngle', beam: 'reflected', ref: 'normal', viewDeg: 0 }).id ?? '');
  }
}

/** Etapa 3 — refractar: bloque con la cara plana hacia la fuente (pares a 20°, 40° y 60°), Fresnel a 40° y crítico con la cara curva. */
export function refractRoute(w: () => F29World, cmd: Cmd, run: Run, ids: RouteIdsF29) {
  turnTo(w, cmd, 0);
  unmountElement(w, cmd);
  mountElement(w, cmd, 'block');
  for (const phi of ROUTE_REFRACT_F29) {
    turnTo(w, cmd, phi);
    settle(w, run);
    ids.refrI.push(cmd({ type: 'readAngle', beam: 'incident', ref: 'normal', viewDeg: 0 }).id ?? '');
    ids.refrT.push(cmd({ type: 'readAngle', beam: 'refracted', ref: 'normal', viewDeg: 0 }).id ?? '');
  }
  // Fresnel: el brazo del fotómetro sobre el haz reflejado y luego sobre el transmitido.
  turnTo(w, cmd, ROUTE_FRESNEL_F29);
  for (const beam of ['reflected', 'refracted'] as const) {
    const psi = beamPsiF29(w(), beam);
    cmd({ type: 'moveDetector', deg: Math.round(psi * 2) / 2 });
    settle(w, run);
    const id = cmd({ type: 'readIntensity' }).id ?? '';
    if (beam === 'reflected') ids.ir = id;
    else ids.it = id;
  }
  // Ángulo crítico: la cara curva hacia la fuente; giro de medio grado hasta que desaparece el refractado.
  turnTo(w, cmd, 30);
  cmd({ type: 'screwElement', on: false });
  cmd({ type: 'flipBlock', orient: 'curved' });
  cmd({ type: 'screwElement', on: true });
  let phi = 30;
  while (phi < 60 && !traceF29(w()).tir) {
    phi += 0.5;
    turnTo(w, cmd, phi);
  }
  settle(w, run);
  ids.crit = cmd({ type: 'readCritical', viewDeg: 0 }).id ?? '';
  cmd({ type: 'lampPower', on: false });
  turnTo(w, cmd, 0);
  unmountElement(w, cmd);
}

/** Etapa 4 — imágenes: cóncavo con diafragma pequeño, tres distancias objeto–polo con la pantalla en el mejor foco; luego el convexo. */
export function imagesRoute(w: () => F29World, cmd: Cmd, run: Run, ids: RouteIdsF29) {
  if (w().bench.mounted !== 'concave') {
    cmd({ type: 'objectLamp', on: false });
    cmd({ type: 'mountMirror', which: 'none' });
    cmd({ type: 'mountMirror', which: 'concave' });
  }
  cmd({ type: 'setAperture', size: 'small' });
  slide(w, cmd, run, 'mirror', ROUTE_BENCH_F29.mirrorS);
  cmd({ type: 'clampCarriage', id: 'mirror', on: true });
  cmd({ type: 'objectLamp', on: true });
  for (const d of ROUTE_BENCH_F29.doCm) {
    const sObj = Math.round((poleSF29(w()) + d) * 100) / 100;
    // La pantalla primero hacia el espejo (deja lugar al objeto), después el objeto y el ajuste fino del foco.
    const pole = poleSF29(w());
    const guess = pole + (d * 15) / (d - 15);
    if (w().bench.carriages.screen.s > sObj - GEOF29.extent.object[1]) slide(w, cmd, run, 'screen', Math.round(guess * 10) / 10);
    slide(w, cmd, run, 'object', sObj);
    slide(w, cmd, run, 'screen', bestFocusF29(w()).s);
    for (const id of ['object', 'screen'] as const) cmd({ type: 'clampCarriage', id, on: true });
    settle(w, run);
    ids.railO.push(cmd({ type: 'readRail', target: 'object', viewDeg: 0 }).id ?? '');
    ids.railM.push(cmd({ type: 'readRail', target: 'mirror', viewDeg: 0 }).id ?? '');
    ids.railS.push(cmd({ type: 'readRail', target: 'screen', viewDeg: 0 }).id ?? '');
    ids.img.push(cmd({ type: 'readImage' }).id ?? '');
  }
  // Convexo: con el objeto encendido la pantalla no recoge imagen (se observa, no se lee).
  cmd({ type: 'objectLamp', on: false });
  cmd({ type: 'mountMirror', which: 'none' });
  cmd({ type: 'mountMirror', which: 'convex' });
  cmd({ type: 'objectLamp', on: true });
  run(1);
  cmd({ type: 'objectLamp', on: false });
  cmd({ type: 'mountMirror', which: 'none' });
}

/** Cierre: fuentes apagadas, fotómetro apagado, elementos en sus bandejas. */
export function closeRoute(w: () => F29World, cmd: Cmd, run: Run) {
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'lampPower', on: false });
  cmd({ type: 'objectLamp', on: false });
  unmountElement(w, cmd);
  cmd({ type: 'mountMirror', which: 'none' });
  cmd({ type: 'detectorPower', on: false });
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; alineación con I₀; reflexión a 20°, 40° y 60°; refracción a los mismos giros,
 * Fresnel a 40° y crítico; tres imágenes del cóncavo y el convexo; cierre seguro.
 */
export function idealRouteCommandsF29(w: () => F29World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF29 {
  const ids = emptyRouteIdsF29();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F29) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  alignRoute(w, cmd, run, ids);
  reflectRoute(w, cmd, run, ids);
  refractRoute(w, cmd, run, ids);
  imagesRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
