/**
 * Ruta ideal de F26 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F26Command, F26DispatchResult } from '../../simulation/f26-world/commands';
import type { F26World } from '../../simulation/f26-world/types';
import { ROUTE_F26 } from './index';
import { INSPECT_REQUIRED_F26 } from './evidence';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF26 {
  /** Multímetro LCR: C del capacitor, L y R de la bobina, y la tensión de carga V₀. */
  c: string;
  l: string;
  r: string;
  v0: string;
  /** Tres ensayos: período (CH1) y primer pico de v_C (CH1) y de la corriente (CH2). */
  trials: Array<{ T: string; vpk: string; ipk: string }>;
  /** Cuatro picos sucesivos de v_C del primer ensayo. */
  decay: string[];
  /** Cuarto de período después del primer pico: v_C (CH1) y corriente (CH2). */
  qv: string;
  qi: string;
}

export const emptyRouteIdsF26 = (): RouteIdsF26 => ({ c: '', l: '', r: '', v0: '', trials: [], decay: [], qv: '', qi: '' });

export const INSPECT_F26 = INSPECT_REQUIRED_F26;

type Cmd = (c: F26Command) => F26DispatchResult;
type Run = (s: number) => void;

/** Espera a que se estabilice el multímetro. */
export function settle(w: () => F26World, run: Run) {
  for (let i = 0; i < 60 && w().timeS < w().meter.settleUntil; i++) run(0.1);
  run(0.2);
}

/** Espera a que el registro en curso o armado termine (con tope). */
export function waitRun(w: () => F26World, run: Run, maxS: number) {
  for (let i = 0; i < Math.ceil(maxS / 0.1) && (w().recording !== null || w().scope.armed); i++) run(0.1);
}

/**
 * Abre S2 solo con la corriente ya extinguida: espera un segundo y, si el lazo sigue oscilando (LC casi ideal, S09),
 * mantiene la barrera de descarga (100 Ω en paralelo) hasta que la corriente cae bajo el umbral de la protección.
 */
export function openLoopRoute(w: () => F26World, cmd: Cmd, run: Run) {
  run(1);
  if (Math.abs(w().iL) > w().params.flybackI / 2) {
    cmd({ type: 'dischargeKey', on: true });
    for (let i = 0; i < 100 && Math.abs(w().iL) > w().params.flybackI / 2; i++) run(0.05);
    cmd({ type: 'dischargeKey', on: false });
  }
  cmd({ type: 'setS2', on: false });
}

/** Lectura del multímetro en un modo y un punto, ya estabilizada. */
function meter(w: () => F26World, cmd: Cmd, run: Run, mode: 'V' | 'ohm' | 'C' | 'L', at: 'C' | 'L'): string {
  cmd({ type: 'setMeterMode', mode });
  cmd({ type: 'placeProbes', at });
  settle(w, run);
  return cmd({ type: 'readMeter' }).id ?? '';
}

/** Descarga el nodo del capacitor con la barrera (100 Ω): la llave abajo medio segundo. */
export function dischargeRoute(w: () => F26World, cmd: Cmd, run: Run) {
  cmd({ type: 'dischargeKey', on: true });
  run(0.5);
  cmd({ type: 'dischargeKey', on: false });
  void w;
}

/** Etapa 0 — preparación: osciloscopio encendido con la masa en GND, pinza en cero con la flecha bien, puntas anuladas. */
export function prepareRoute(w: () => F26World, cmd: Cmd, run: Run) {
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'supplyPower', on: false });
  cmd({ type: 'setS1', on: false });
  // Restaurado con el lazo cerrado: esperar a que la corriente se extinga antes de abrir S2.
  if (w().sw.s2) openLoopRoute(w, cmd, run);
  cmd({ type: 'scopePower', on: true });
  cmd({ type: 'setGround', at: 'GND' });
  cmd({ type: 'placeClamp', at: 'none' });
  if (w().clamp.dir !== 1) cmd({ type: 'flipClamp' });
  cmd({ type: 'zeroClamp' });
  cmd({ type: 'setMeterMode', mode: 'ohm' });
  cmd({ type: 'placeProbes', at: 'short' });
  settle(w, run);
  cmd({ type: 'nullMeter' });
  cmd({ type: 'placeProbes', at: 'none' });
}

/** Coloca un capacitor en el zócalo principal (con presillas) y una bobina (atornillada), quitando lo que sobre. */
export function mountRoute(w: () => F26World, cmd: Cmd, run: Run, cap: string, ind: string) {
  dischargeRoute(w, cmd, run);
  if (w().slots.cp) cmd({ type: 'placePart', id: w().slots.cp as string, slot: null });
  if (w().slots.c !== cap) {
    cmd({ type: 'setClips', on: false });
    if (w().slots.c) cmd({ type: 'placePart', id: w().slots.c as string, slot: null });
    if (Math.abs(w().caps[cap]?.v ?? 0) > w().params.safeV) cmd({ type: 'touchCap', id: cap });
    cmd({ type: 'placePart', id: cap, slot: 'c', reversed: false });
  }
  cmd({ type: 'setClips', on: true });
  if (w().slots.l !== ind) {
    cmd({ type: 'setScrews', on: false });
    if (w().slots.l) cmd({ type: 'placePart', id: w().slots.l as string, slot: null });
    cmd({ type: 'placePart', id: ind, slot: 'l' });
  }
  cmd({ type: 'setScrews', on: true });
}

/** Etapa 1 — verificar: C, L y R de la bobina con el multímetro LCR (S2 abierto) y el capacitor descargado (V ≈ 0). */
export function verifyRoute(w: () => F26World, cmd: Cmd, run: Run, ids: RouteIdsF26) {
  const t0 = ROUTE_F26.trials[0];
  mountRoute(w, cmd, run, t0.cap, t0.ind);
  ids.c = meter(w, cmd, run, 'C', 'C');
  ids.l = meter(w, cmd, run, 'L', 'L');
  ids.r = meter(w, cmd, run, 'ohm', 'L');
  dischargeRoute(w, cmd, run);
  meter(w, cmd, run, 'V', 'C');
  cmd({ type: 'placeProbes', at: 'none' });
}

/**
 * Escala del CH1 y tensión de carga: 2 V/div y 5 V; si el osciloscopio no llega a 2 V/div (S03), la mayor escala
 * disponible y una tensión que quepa en ±4 div con margen (1 V/div → 3 V).
 */
export function routeScaleF26(w: F26World): { vdiv1: number; V: number } {
  const R = ROUTE_F26;
  const vdiv1 = Math.max(...w.params.scope.vdivs.filter((v) => v <= R.vdiv1));
  const V = Math.min(R.V, Math.floor(0.8 * vdiv1 * w.params.scope.divsV / 2));
  return { vdiv1, V };
}

/** Etapa 2 — armar: punta del CH1 en C, pinza en la rama de la bobina, escalas y disparo en bajada al 80 % de V. */
export function buildRoute(w: () => F26World, cmd: Cmd) {
  const R = ROUTE_F26;
  const { vdiv1, V } = routeScaleF26(w());
  cmd({ type: 'setTip', at: 'C' });
  cmd({ type: 'placeClamp', at: 'L' });
  cmd({ type: 'setVdiv', ch: 'ch1', v: vdiv1 });
  cmd({ type: 'setVdiv', ch: 'ch2', v: R.vdiv2 });
  cmd({ type: 'setTdiv', s: R.trials[0].tdiv });
  cmd({ type: 'setTrigger', mode: 'fall' });
  cmd({ type: 'setTrigLevel', v: 0.8 * V });
  cmd({ type: 'setSupplyV', v: V });
}

/** Carga a través de 220 Ω: S1 cerrado medio segundo con la fuente encendida; opcionalmente mide V₀; S1 abierto. */
export function chargeRoute(w: () => F26World, cmd: Cmd, run: Run, ids?: RouteIdsF26) {
  cmd({ type: 'supplyPower', on: true });
  cmd({ type: 'setS1', on: true });
  run(0.5);
  if (ids) {
    ids.v0 = meter(w, cmd, run, 'V', 'C');
    cmd({ type: 'placeProbes', at: 'none' });
    cmd({ type: 'setMeterMode', mode: 'off' });
  }
  cmd({ type: 'setS1', on: false });
}

/** Un ensayo: armar, cerrar S2, esperar la ventana, leer período y primeros picos; luego abrir S2 ya sin corriente. */
export function trialRoute(w: () => F26World, cmd: Cmd, run: Run, ids: RouteIdsF26, k: number) {
  const t = ROUTE_F26.trials[k];
  cmd({ type: 'setTdiv', s: t.tdiv });
  cmd({ type: 'armScope' });
  run(0.1);
  cmd({ type: 'setS2', on: true });
  waitRun(w, run, 10 * t.tdiv + 1);
  const T = cmd({ type: 'readPeriod', ch: 'ch1', cycles: t.cycles });
  const vpk = cmd({ type: 'readPeak', ch: 'ch1', n: 1 });
  ids.trials.push({ T: T.id ?? '', vpk: vpk.id ?? '', ipk: cmd({ type: 'readPeak', ch: 'ch2', n: 1 }).id ?? '' });
  if (k === 0) {
    ids.decay.push(vpk.id ?? '');
    for (let n = 2; n <= 4; n++) ids.decay.push(cmd({ type: 'readPeak', ch: 'ch1', n }).id ?? '');
    const tp = vpk.id ? (w().readings[vpk.id]?.aux ?? 0) : 0;
    const tq = tp + (T.value ?? 0) / 4;
    ids.qv = cmd({ type: 'readCursor', ch: 'ch1', tS: tq }).id ?? '';
    ids.qi = cmd({ type: 'readCursor', ch: 'ch2', tS: tq }).id ?? '';
  }
  openLoopRoute(w, cmd, run);
}

/** Etapas 3 a 5 — cargar, oscilar y balance: tres ensayos con dos configuraciones L·C. */
export function oscillateRoute(w: () => F26World, cmd: Cmd, run: Run, ids: RouteIdsF26) {
  ROUTE_F26.trials.forEach((t, k) => {
    if (k > 0) {
      cmd({ type: 'supplyPower', on: false });
      mountRoute(w, cmd, run, t.cap, t.ind);
    }
    chargeRoute(w, cmd, run, k === 0 ? ids : undefined);
    trialRoute(w, cmd, run, ids, k);
  });
}

/** Cierre: fuente apagada, S1 y S2 abiertos, capacitor descargado con la barrera, multímetro apagado. */
export function closeRoute(w: () => F26World, cmd: Cmd, run: Run) {
  cmd({ type: 'stopScope' });
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'supplyPower', on: false });
  cmd({ type: 'setS1', on: false });
  if (w().sw.s2) openLoopRoute(w, cmd, run);
  dischargeRoute(w, cmd, run);
  cmd({ type: 'placeProbes', at: 'none' });
  cmd({ type: 'setMeterMode', mode: 'off' });
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; preparación; verificación de C, L y R; armado; carga y tres ensayos (100 µF con
 * 100 mH, 47 µF con 100 mH y 100 µF con 220 mH) con el balance de energía en el primero; cierre seguro.
 */
export function idealRouteCommandsF26(w: () => F26World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF26 {
  const ids = emptyRouteIdsF26();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F26) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  verifyRoute(w, cmd, run, ids);
  buildRoute(w, cmd);
  oscillateRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
