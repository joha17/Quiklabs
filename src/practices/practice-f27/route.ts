/**
 * Ruta ideal de F27 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F27Command, F27DispatchResult } from '../../simulation/f27-world/commands';
import type { F27World, SlotId } from '../../simulation/f27-world/types';
import { channelF27 } from '../../simulation/f27-world/world';
import { resonanceHz } from '../../simulation/models/f27/equations';
import { ROUTE_STEP_F27, ROUTE_SWEEP_F27 } from './index';
import { INSPECT_REQUIRED_F27 } from './evidence';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF27 {
  r: string;
  l: string;
  c: string;
  /** Barrido: por fila, frecuencia (osciloscopio), Vpp de entrada y del resistor, y fase. */
  f: string[];
  vin: string[];
  vr: string[];
  ph: string[];
  /** Tres repeticiones de V_R en la f₀ predicha. */
  res: string[];
  /** Tres cursores sobre los picos del timbre. */
  peaks: string[];
  /** V_R en f₀ con L y C intercambiados. */
  swap: string;
}

export const emptyRouteIdsF27 = (): RouteIdsF27 => ({ r: '', l: '', c: '', f: [], vin: [], vr: [], ph: [], res: [], peaks: [], swap: '' });

export const INSPECT_F27 = INSPECT_REQUIRED_F27;

type Cmd = (c: F27Command) => F27DispatchResult;
type Run = (s: number) => void;

/** Espera a que el registro en curso o armado termine (con tope). */
export function waitRun(w: () => F27World, run: Run, maxS: number) {
  for (let i = 0; i < Math.ceil(maxS / 0.05) + 2 && (w().recording !== null || w().scope.armed); i++) run(0.05);
}

/** Base de tiempo más rápida que muestra al menos 2,5 períodos en la pantalla. */
export function tdivFor(w: F27World, hz: number): number {
  const need = 2.5 / hz / w.params.scope.divsT;
  return w.params.scope.tdivs.find((t) => t >= need) ?? w.params.scope.tdivs[w.params.scope.tdivs.length - 1];
}

/** Escala más chica de la lista (o la menor disponible) que deja la señal dentro de ±`fill` divisiones. */
export const vdivAtLeast = (w: F27World, v: number) => w.params.scope.vdivs.find((x) => x >= v - 1e-12) ?? w.params.scope.vdivs[w.params.scope.vdivs.length - 1];

/** Lleva un módulo a la bandeja si estaba en otro lado. */
const toTray = (w: () => F27World, cmd: Cmd, id: string) => {
  const W = w();
  if (Object.values(W.slots).includes(id) || W.lcr.part === id) cmd({ type: 'placePart', id, slot: null });
};

/** Descarga controlada: con el generador apagado, la llave cierra el lazo por 10 Ω y el capacitor se descarga oscilando. */
export function dischargeRoute(_w: () => F27World, cmd: Cmd, run: Run) {
  cmd({ type: 'genPower', on: false });
  cmd({ type: 'dischargeKey', on: true });
  run(0.3);
  cmd({ type: 'dischargeKey', on: false });
}

/** Arma un lazo de descarga con un capacitor cargado que esté fuera del tablero (escenario interrumpido). */
function dischargeLoose(w: () => F27World, cmd: Cmd, run: Run) {
  const charged = Object.keys(w().parts).filter((id) => w().parts[id].kind === 'C' && Math.abs(w().parts[id].v) > 0.4);
  for (const id of charged) {
    const W = w();
    if (Object.values(W.slots).includes(id)) continue;
    // Lazo IN → puente → puente → capacitor → resistor → GND, cerrado por la llave.
    const plan: Array<[SlotId, string]> = [['in', 'jw1'], ['s1', 'jw2'], ['s2', id], ['s3', 'r100']];
    for (const [slot, part] of plan) if (W.slots[slot] !== part) cmd({ type: 'placePart', id: part, slot });
    dischargeRoute(w, cmd, run);
  }
}

/** Preparación: masa en GND, cable en IN, CH2 sin invertir, puntas en ×1, LCR compensado, tablero vacío y sin carga. */
export function prepareRoute(w: () => F27World, cmd: Cmd, run: Run) {
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'genPower', on: false });
  cmd({ type: 'setGround', at: 'GND' });
  if (w().lead !== 'IN') cmd({ type: 'setLead', row: 'IN' });
  if (w().scope.inv) cmd({ type: 'setInvert', on: false });
  for (const ch of ['ch1', 'ch2'] as const) if (w().scope[ch].x10) cmd({ type: 'setProbeX10', ch, on: false });
  // Un montaje heredado puede tener capacitores cargados: se descargan antes de tocar nada.
  if (Object.values(w().slots).some((id) => id && w().parts[id].kind === 'C')) dischargeRoute(w, cmd, run);
  dischargeLoose(w, cmd, run);
  for (const s of Object.keys(w().slots) as SlotId[]) {
    const id = w().slots[s];
    if (id) cmd({ type: 'placePart', id, slot: null });
  }
  if (w().lcr.part) cmd({ type: 'placePart', id: w().lcr.part as string, slot: null });
  cmd({ type: 'zeroLcr' });
}

function lcrRead(w: () => F27World, cmd: Cmd, run: Run, id: string): string {
  cmd({ type: 'placePart', id, slot: 'lcr' });
  while (w().timeS < w().lcr.settleUntil) run(0.1);
  run(0.1);
  const r = cmd({ type: 'readLcr' }).id ?? '';
  cmd({ type: 'placePart', id, slot: null });
  return r;
}

/** Etapa 1 — predecir: R, L (con su resistencia) y C con el medidor LCR. */
export function predictRoute(w: () => F27World, cmd: Cmd, run: Run, ids: RouteIdsF27) {
  ids.r = lcrRead(w, cmd, run, 'r100');
  ids.l = lcrRead(w, cmd, run, 'l100m');
  ids.c = lcrRead(w, cmd, run, 'c100n');
}

/** f₀ predicha con las lecturas del LCR (Hz). */
export function predictedF0(w: F27World, ids: RouteIdsF27): number {
  const L = w.readings[ids.l]?.value / 1000;
  const c = w.readings[ids.c];
  return resonanceHz(L, c ? c.value * (c.unit === 'µF' ? 1e-6 : 1e-9) : NaN);
}

/** Etapa 2 — montar con el generador apagado: puente, L, C y R en serie; CH1 en IN, CH2 en N2. */
export function buildRoute(w: () => F27World, cmd: Cmd, order: 'LC' | 'CL' = 'LC') {
  cmd({ type: 'genPower', on: false });
  const want: Array<[SlotId, string]> = [['in', 'jw1'], ['s1', order === 'LC' ? 'l100m' : 'c100n'], ['s2', order === 'LC' ? 'c100n' : 'l100m'], ['s3', 'r100']];
  for (const [, part] of want) toTray(w, cmd, part);
  for (const [slot, part] of want) cmd({ type: 'placePart', id: part, slot });
  cmd({ type: 'setTip', ch: 'ch1', at: 'IN' });
  cmd({ type: 'setTip', ch: 'ch2', at: 'N2' });
  cmd({ type: 'setGenMode', mode: 'sine' });
  cmd({ type: 'setGenAmp', vpp: ROUTE_SWEEP_F27.vpp });
  cmd({ type: 'setVdiv', ch: 'ch1', v: vdivAtLeast(w(), ROUTE_SWEEP_F27.vdiv1) });
  cmd({ type: 'setVdiv', ch: 'ch2', v: vdivAtLeast(w(), ROUTE_SWEEP_F27.vdiv2) });
  cmd({ type: 'setTrigger', mode: 'rise' });
}

/** Un registro a la frecuencia dada, esperando antes el régimen estacionario. */
function captureAt(w: () => F27World, cmd: Cmd, run: Run, hz: number) {
  cmd({ type: 'setGenFreq', hz });
  if (!w().gen.on) cmd({ type: 'genPower', on: true });
  cmd({ type: 'setTdiv', s: tdivFor(w(), hz) });
  run(0.3);
  cmd({ type: 'armScope' });
  waitRun(w, run, 10 * w().scope.tdiv + 0.2);
}

/** Etapa 3 — barrido alrededor de la f₀ predicha: Vpp de entrada y del resistor, fase y frecuencia; tres repeticiones en f₀. */
export function sweepRoute(w: () => F27World, cmd: Cmd, run: Run, ids: RouteIdsF27) {
  const f0 = predictedF0(w(), ids);
  for (const k of ROUTE_SWEEP_F27.fractions) {
    captureAt(w, cmd, run, Math.round(f0 * k));
    ids.f.push(cmd({ type: 'measure', ch: 'ch1', qty: 'freq' }).id ?? '');
    ids.vin.push(cmd({ type: 'measure', ch: 'ch1', qty: 'vpp' }).id ?? '');
    ids.vr.push(cmd({ type: 'measure', ch: 'ch2', qty: 'vpp' }).id ?? '');
    ids.ph.push(cmd({ type: 'measure', ch: 'ch2', qty: 'phase' }).id ?? '');
  }
  cmd({ type: 'setGenFreq', hz: Math.round(f0) });
  run(0.3);
  for (let i = 0; i < 3; i++) {
    cmd({ type: 'armScope' });
    waitRun(w, run, 10 * w().scope.tdiv + 0.2);
    ids.res.push(cmd({ type: 'measure', ch: 'ch2', qty: 'vpp' }).id ?? '');
  }
}

/** Instantes de los tres primeros picos alternados (máx, mín, máx) de un canal del último registro. */
export function ringPeaks(w: F27World, ch: 'ch1' | 'ch2' = 'ch2'): number[] {
  const run = w.runs[w.runOrder[w.runOrder.length - 1]];
  if (!run) return [];
  const { t, x } = channelF27(run, ch);
  const out: number[] = [];
  let want = 1;
  // Se salta el primer 2 % de la ventana (el flanco) y se buscan extremos locales con signo alternado.
  for (let k = 3; k < x.length - 3 && out.length < 3; k++) {
    const win = x.slice(k - 3, k + 4);
    const v = x[k];
    if (want > 0 && v > 0.02 && v === Math.max(...win) && v > x[k - 1]) {
      out.push(t[k]);
      want = -1;
    } else if (want < 0 && v < -0.02 && v === Math.min(...win) && v < x[k - 1]) {
      out.push(t[k]);
      want = 1;
    }
  }
  return out;
}

/** Etapa 4 — transitorio: cuadrada de 50 Hz, disparo en el flanco de subida y cursores en tres picos del timbre de V_R. */
export function transientRoute(w: () => F27World, cmd: Cmd, run: Run, ids: RouteIdsF27) {
  const S = ROUTE_STEP_F27;
  cmd({ type: 'setGenMode', mode: 'square' });
  cmd({ type: 'setGenFreq', hz: S.hz });
  cmd({ type: 'setGenAmp', vpp: S.vpp });
  cmd({ type: 'setTdiv', s: S.tdiv });
  cmd({ type: 'setVdiv', ch: 'ch2', v: vdivAtLeast(w(), S.vdiv) });
  if (!w().gen.on) cmd({ type: 'genPower', on: true });
  run(0.2);
  cmd({ type: 'armScope' });
  waitRun(w, run, 1);
  for (const t of ringPeaks(w())) ids.peaks.push(cmd({ type: 'readCursor', ch: 'ch2', tS: t }).id ?? '');
}

/** Etapa 5 — permutación: L y C intercambiados (con el capacitor descargado) y V_R en la f₀ predicha. */
export function swapRoute(w: () => F27World, cmd: Cmd, run: Run, ids: RouteIdsF27) {
  dischargeRoute(w, cmd, run);
  cmd({ type: 'placePart', id: 'l100m', slot: null });
  cmd({ type: 'placePart', id: 'c100n', slot: null });
  cmd({ type: 'placePart', id: 'c100n', slot: 's1' });
  cmd({ type: 'placePart', id: 'l100m', slot: 's2' });
  cmd({ type: 'setGenMode', mode: 'sine' });
  cmd({ type: 'setGenAmp', vpp: ROUTE_SWEEP_F27.vpp });
  cmd({ type: 'setVdiv', ch: 'ch2', v: vdivAtLeast(w(), ROUTE_SWEEP_F27.vdiv2) });
  captureAt(w, cmd, run, Math.round(predictedF0(w(), ids)));
  ids.swap = cmd({ type: 'measure', ch: 'ch2', qty: 'vpp' }).id ?? '';
}

/** Cierre: generador apagado, capacitor descargado con la llave, multímetro apagado, puesto cerrado. */
export function closeRoute(w: () => F27World, cmd: Cmd, run: Run) {
  cmd({ type: 'stopScope' });
  if (w().safety.block) cmd({ type: 'acknowledge' });
  dischargeRoute(w, cmd, run);
  cmd({ type: 'placeLeads', at: 'none' });
  cmd({ type: 'setMeterMode', mode: 'off' });
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; preparación; componentes con el LCR; montaje; barrido con tres repeticiones en
 * f₀; transitorio con la cuadrada; permutación de L y C; cierre seguro.
 */
export function idealRouteCommandsF27(w: () => F27World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF27 {
  const ids = emptyRouteIdsF27();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F27) cmd({ type: 'inspect', target: t });
  prepareRoute(w, cmd, run);
  predictRoute(w, cmd, run, ids);
  buildRoute(w, cmd);
  opts.resume?.();
  sweepRoute(w, cmd, run, ids);
  transientRoute(w, cmd, run, ids);
  swapRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
