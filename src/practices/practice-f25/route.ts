/**
 * Ruta ideal de F25 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F25Command, F25DispatchResult } from '../../simulation/f25-world/commands';
import type { F25World } from '../../simulation/f25-world/types';
import { ROUTE_PLATES_F25, ROUTE_RC_F25, ROUTE_SQUARE_F25 } from './index';
import { INSPECT_REQUIRED_F25 } from './evidence';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF25 {
  /** Óhmetro: r100k y r56k; voltímetro sobre el capacitor recién enchufado. */
  r1: string;
  r2: string;
  v0: string;
  /** Carga (R = 100 kΩ): cuatro cursores, la asíntota y el cruce de 0,632·V∞. */
  pts: string[];
  inf: string;
  cross: string;
  /** Descargas (100 kΩ y 56 kΩ): cursor en t = 0 y cruce de 0,368·V₀. */
  disV0: string[];
  disCross: string[];
  /** Onda cuadrada (1 kΩ, 100 nF): mesetas y cruce de cero. */
  sqHi: string;
  sqLo: string;
  sqCross: string;
  /** Placas: separación y, por condición (aire con batería, lámina con batería, aire aislada), Q y V. */
  gap: string;
  q: string[];
  v: string[];
}

export const emptyRouteIdsF25 = (): RouteIdsF25 => ({
  r1: '', r2: '', v0: '', pts: [], inf: '', cross: '', disV0: [], disCross: [], sqHi: '', sqLo: '', sqCross: '', gap: '', q: [], v: [],
});

export const INSPECT_F25 = INSPECT_REQUIRED_F25;
/** Instantes de los cuatro cursores de la carga, como fracción de la ventana. */
export const CHARGE_CURSORS_F25 = [0.05, 0.1, 0.2, 0.3];

type Cmd = (c: F25Command) => F25DispatchResult;
type Run = (s: number) => void;

/** Espera a que se estabilicen el multímetro, el electrómetro y las placas. */
export function settle(w: () => F25World, run: Run) {
  const x = w();
  const until = () => Math.max(x.meter.settleUntil, x.elec.settleUntil, x.plates.settleUntil);
  for (let i = 0; i < 60 && w().timeS < until(); i++) run(0.1);
  run(0.2);
}

/** Espera a que el registro en curso o armado termine (con tope). */
export function waitRun(w: () => F25World, run: Run, maxS: number) {
  for (let i = 0; i < Math.ceil(maxS / 0.5) && (w().recording !== null || w().scope.armed); i++) run(0.5);
}

/** Etapa 0 — preparación: masa del osciloscopio en GND, cero del vernier con la galga, electrómetro en cero y calibrado con el patrón. */
export function prepareRoute(w: () => F25World, cmd: Cmd, run: Run) {
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'setGround', at: 'GND' });
  cmd({ type: 'connectBattery', on: false });
  cmd({ type: 'setSlab', f: 0 });
  cmd({ type: 'setTilt', deg: 0 });
  cmd({ type: 'setGap', mm: 5 });
  cmd({ type: 'placeFeeler', on: true });
  cmd({ type: 'setGap', mm: 3 });
  cmd({ type: 'zeroVernier' });
  cmd({ type: 'placeFeeler', on: false });
  if (Math.abs(w().plates.Q) > 0) cmd({ type: 'groundPlates' });
  cmd({ type: 'connectElectrometer', on: true });
  settle(w, run);
  cmd({ type: 'zeroElectrometer' });
  cmd({ type: 'placeRef', on: true });
  cmd({ type: 'calibrateElectrometer' });
  cmd({ type: 'placeRef', on: false });
}

/** Óhmetro sobre el zócalo en serie con el resistor indicado. */
function ohm(w: () => F25World, cmd: Cmd, run: Run, id: string): string {
  if (w().slots.rs && w().slots.rs !== id) cmd({ type: 'placePart', id: w().slots.rs as string, slot: null });
  cmd({ type: 'placePart', id, slot: 'rs' });
  cmd({ type: 'setMeterMode', mode: 'ohm' });
  cmd({ type: 'placeProbes', at: 'R' });
  settle(w, run);
  return cmd({ type: 'readMeter' }).id ?? '';
}

/** Etapa 1 — componentes: R de 56 kΩ y 100 kΩ con el óhmetro; el capacitor de 10 µF enchufado y comprobado descargado. */
export function componentsRoute(w: () => F25World, cmd: Cmd, run: Run, ids: RouteIdsF25) {
  cmd({ type: 'supplyPower', on: false });
  cmd({ type: 'setSwitch', pos: 'open' });
  if (w().slots.rp) cmd({ type: 'placePart', id: w().slots.rp as string, slot: null });
  ids.r2 = ohm(w, cmd, run, 'r56k');
  ids.r1 = ohm(w, cmd, run, 'r100k');
  if (w().slots.c !== 'c10u') {
    if (w().slots.c) cmd({ type: 'placePart', id: w().slots.c as string, slot: null });
    cmd({ type: 'placePart', id: 'c10u', slot: 'c', reversed: false });
  } else if (w().capReversed) cmd({ type: 'flipCap' });
  cmd({ type: 'setMeterMode', mode: 'V' });
  cmd({ type: 'placeProbes', at: 'C' });
  settle(w, run);
  ids.v0 = cmd({ type: 'readMeter' }).id ?? '';
  cmd({ type: 'placeProbes', at: 'none' });
  cmd({ type: 'setMeterMode', mode: 'off' });
}

/** Etapa 2 — armar: puntas CH1 en N1 y CH2 en N2 (2 V/div), fuente en continua a 5 V encendida. */
export function buildRoute(w: () => F25World, cmd: Cmd) {
  cmd({ type: 'setTip', ch: 'ch1', at: 'N1' });
  cmd({ type: 'setTip', ch: 'ch2', at: 'N2' });
  cmd({ type: 'setVdiv', ch: 'ch1', v: ROUTE_RC_F25.vdiv });
  cmd({ type: 'setVdiv', ch: 'ch2', v: ROUTE_RC_F25.vdiv });
  cmd({ type: 'setSupplyMode', mode: 'dc' });
  cmd({ type: 'setSupplyV', v: ROUTE_RC_F25.V });
  cmd({ type: 'supplyPower', on: true });
  void w;
}

/** Un registro con disparo: armar, mover el conmutador y esperar la ventana completa. */
function capture(w: () => F25World, cmd: Cmd, run: Run, trigger: 'rise' | 'fall', pos: 'charge' | 'discharge') {
  cmd({ type: 'setTrigger', mode: trigger });
  cmd({ type: 'armScope' });
  run(0.2);
  cmd({ type: 'setSwitch', pos });
  waitRun(w, run, 10 * w().scope.tdiv + 2);
}

/** Etapa 3 — carga con R = 100 kΩ (1 s/div): cuatro cursores, la asíntota y el cruce de 0,632·V∞. */
export function chargeRoute(w: () => F25World, cmd: Cmd, run: Run, ids: RouteIdsF25) {
  cmd({ type: 'setTdiv', s: ROUTE_RC_F25.tdivLong });
  capture(w, cmd, run, 'rise', 'charge');
  const win = 10 * w().scope.tdiv;
  for (const f of CHARGE_CURSORS_F25) ids.pts.push(cmd({ type: 'readCursor', ch: 'ch2', tS: f * win }).id ?? '');
  const inf = cmd({ type: 'readCursor', ch: 'ch2', tS: win });
  ids.inf = inf.id ?? '';
  ids.cross = cmd({ type: 'readCrossing', ch: 'ch2', levelV: Math.round(0.632 * (inf.value ?? 0) * 1000) / 1000 }).id ?? '';
}

/** Una descarga: disparo en el flanco de bajada del CH1, cursor en t = 0 y cruce de 0,368·V₀. */
function dischargeOnce(w: () => F25World, cmd: Cmd, run: Run, ids: RouteIdsF25) {
  capture(w, cmd, run, 'fall', 'discharge');
  const v0 = cmd({ type: 'readCursor', ch: 'ch2', tS: 0 });
  ids.disV0.push(v0.id ?? '');
  ids.disCross.push(cmd({ type: 'readCrossing', ch: 'ch2', levelV: Math.round(0.368 * (v0.value ?? 0) * 1000) / 1000 }).id ?? '');
}

/** Etapa 4 — descargas con 100 kΩ y, tras cargar otra vez, con 56 kΩ (0,5 s/div). */
export function dischargeRoute(w: () => F25World, cmd: Cmd, run: Run, ids: RouteIdsF25) {
  dischargeOnce(w, cmd, run, ids);
  cmd({ type: 'setSwitch', pos: 'open' });
  cmd({ type: 'placePart', id: 'r100k', slot: null });
  cmd({ type: 'placePart', id: 'r56k', slot: 'rs' });
  cmd({ type: 'setTdiv', s: ROUTE_RC_F25.tdivShort });
  capture(w, cmd, run, 'rise', 'charge');
  dischargeOnce(w, cmd, run, ids);
  cmd({ type: 'setSwitch', pos: 'open' });
}

/** Suplementaria — onda cuadrada de ±2 V a 1 kHz sobre 1 kΩ y 100 nF (100 µs/div): mesetas y cruce de cero. */
export function squareRoute(w: () => F25World, cmd: Cmd, run: Run, ids: RouteIdsF25) {
  const S = ROUTE_SQUARE_F25;
  cmd({ type: 'supplyPower', on: false });
  cmd({ type: 'setSwitch', pos: 'open' });
  cmd({ type: 'placePart', id: 'c10u', slot: null });
  cmd({ type: 'placePart', id: 'c100n', slot: 'c' });
  cmd({ type: 'placePart', id: 'r56k', slot: null });
  cmd({ type: 'placePart', id: 'r1k', slot: 'rs' });
  cmd({ type: 'setSupplyMode', mode: 'square' });
  cmd({ type: 'setSupplyV', v: S.A });
  cmd({ type: 'setSupplyFreq', hz: S.hz });
  cmd({ type: 'setVdiv', ch: 'ch1', v: S.vdiv });
  cmd({ type: 'setVdiv', ch: 'ch2', v: S.vdiv });
  cmd({ type: 'setTdiv', s: S.tdiv });
  cmd({ type: 'supplyPower', on: true });
  cmd({ type: 'setSwitch', pos: 'charge' });
  run(0.5);
  cmd({ type: 'setTrigger', mode: 'rise' });
  cmd({ type: 'armScope' });
  waitRun(w, run, 1);
  const half = 1 / (2 * S.hz);
  ids.sqLo = cmd({ type: 'readCursor', ch: 'ch2', tS: 0 }).id ?? '';
  ids.sqHi = cmd({ type: 'readCursor', ch: 'ch2', tS: half * 0.96 }).id ?? '';
  ids.sqCross = cmd({ type: 'readCrossing', ch: 'ch2', levelV: 0 }).id ?? '';
  cmd({ type: 'supplyPower', on: false });
  cmd({ type: 'setSwitch', pos: 'discharge' });
  run(0.2);
  cmd({ type: 'setSwitch', pos: 'open' });
  cmd({ type: 'setSupplyMode', mode: 'dc' });
}

/** Una condición de las placas: esperar y leer carga y tensión. */
function plateRead(w: () => F25World, cmd: Cmd, run: Run, ids: RouteIdsF25) {
  run(ROUTE_PLATES_F25.waitS);
  settle(w, run);
  ids.q.push(cmd({ type: 'readElectrometer', qty: 'Q' }).id ?? '');
  ids.v.push(cmd({ type: 'readElectrometer', qty: 'V' }).id ?? '');
}

/** Etapa 5 — placas a 4,00 mm (carro trabado): aire con la batería, lámina con la batería, y aire con la batería desconectada. */
export function platesRoute(w: () => F25World, cmd: Cmd, run: Run, ids: RouteIdsF25) {
  cmd({ type: 'setSlab', f: 0 });
  cmd({ type: 'setGap', mm: ROUTE_PLATES_F25.gapMm });
  cmd({ type: 'lockCarriage', on: true });
  ids.gap = cmd({ type: 'readGap', faces: 'inner', viewDeg: 0 }).id ?? '';
  cmd({ type: 'connectBattery', on: true });
  plateRead(w, cmd, run, ids);
  cmd({ type: 'setSlab', f: 1 });
  plateRead(w, cmd, run, ids);
  cmd({ type: 'connectBattery', on: false });
  cmd({ type: 'setSlab', f: 0 });
  plateRead(w, cmd, run, ids);
}

/** Cierre: fuente apagada, capacitor descargado, batería desconectada, placas a tierra, instrumentos guardados. */
export function closeRoute(w: () => F25World, cmd: Cmd, run: Run) {
  cmd({ type: 'stopScope' });
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'supplyPower', on: false });
  cmd({ type: 'setSwitch', pos: 'discharge' });
  cmd({ type: 'dischargeKey', on: true });
  run(1);
  cmd({ type: 'dischargeKey', on: false });
  cmd({ type: 'setSwitch', pos: 'open' });
  cmd({ type: 'connectBattery', on: false });
  cmd({ type: 'groundPlates' });
  cmd({ type: 'placeProbes', at: 'none' });
  cmd({ type: 'setMeterMode', mode: 'off' });
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; preparación; componentes; armado; carga con 100 kΩ; descargas con 100 kΩ y
 * 56 kΩ; onda cuadrada; placas con aire, lámina y carga aislada; cierre seguro.
 */
export function idealRouteCommandsF25(w: () => F25World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF25 {
  const ids = emptyRouteIdsF25();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F25) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  componentsRoute(w, cmd, run, ids);
  buildRoute(w, cmd);
  chargeRoute(w, cmd, run, ids);
  dischargeRoute(w, cmd, run, ids);
  squareRoute(w, cmd, run, ids);
  platesRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
