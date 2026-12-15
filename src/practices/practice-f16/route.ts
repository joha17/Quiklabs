/**
 * Ruta ideal de F16 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F16Command, F16DispatchResult } from '../../simulation/f16-world/commands';
import type { BarId, BlockId, F16World, Metal, TcId } from '../../simulation/f16-world/types';
import { meanWaterF16, probeSettledF16 } from '../../simulation/f16-world/world';
import { ROUTE_COND_F16, ROUTE_MIX_F16 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF16 {
  /** Calibración: sonda 1 en el hielo (después del cero y la pendiente), termómetro y sonda 1 en el baño, vaso vacío. */
  ice: string;
  ref: string;
  probeRef: string;
  cup: string;
  /** Mezclas (fila 0 aluminio, fila 1 cobre): masa del bloque, volumen y masa del agua, T del agua, del metal y de equilibrio. */
  mm: string[];
  vol: string[];
  mw: string[];
  tw0: string[];
  tm0: string[];
  teq: string[];
  /** Conducción (fila 0 aluminio, fila 1 cobre): por termopar tc1, tc2 y tc3, posición, T final y retardo. */
  x: string[][];
  tEnd: string[][];
  d: string[][];
}

export const emptyRouteIdsF16 = (): RouteIdsF16 => ({ ice: '', ref: '', probeRef: '', cup: '', mm: [], vol: [], mw: [], tw0: [], tm0: [], teq: [], x: [], tEnd: [], d: [] });

export const INSPECT_F16 = [
  'hotplate01', 'bath01', 'thermo01', 'ice01', 'tongs01', 'rack01', 'probe1', 'probe2', 'blockRack01', 'blockAl', 'blockCu', 'cal01', 'cup01', 'lid01', 'stirrer01', 'meter01',
  'balance01', 'cyl01', 'jug01', 'waste01', 'barAl', 'barCu', 'source01', 'tc1', 'tc2', 'tc3', 'ruler01', 'logger01',
];

export const TCS_F16: TcId[] = ['tc1', 'tc2', 'tc3'];
export const BLOCK_OF_METAL: Record<Metal, BlockId> = { al: 'blockAl', cu: 'blockCu' };

type Cmd = (c: F16Command) => F16DispatchResult;
type Run = (s: number) => void;

/** Corre de a `step` s hasta que se cumpla `ok` o pasen `maxS` s de mundo. */
export function runUntil(w: () => F16World, run: Run, ok: () => boolean, maxS: number, step = 1) {
  const t0 = w().timeS;
  while (!ok() && w().timeS - t0 < maxS) run(step);
}

/** Espera a que la balanza se estabilice. */
export function settleBalance(w: () => F16World, run: Run) {
  runUntil(w, run, () => w().timeS >= w().balance.settleUntil, 5, 0.1);
  run(0.2);
}

const bathReady = (w: F16World) =>
  w.bath.T > ROUTE_MIX_F16.bathC - 0.6 && Math.abs(w.bath.dTdt) < 0.005 && (['blockAl', 'blockCu'] as const).every((b) => w.blocks[b].place !== 'bath' || Math.abs(w.blocks[b].T - w.bath.T) < 0.2);
const cupStable = (w: F16World) => Math.abs(w.cup.Tup - w.cup.Tlow) < 0.05 && Math.abs(w.evidence.__dTdtCup ?? 0) < 0.004 && probeSettledF16(w, 'probe1');

/** Etapa 0 — montaje: sondas conectadas en el hielo (rango alto) con su cero, barras trabadas, termopares en cero, balanza tarada, fuente calentando. */
export function prepareRoute(w: () => F16World, cmd: Cmd, run: Run) {
  if (w().safety.block) cmd({ type: 'acknowledge' });
  for (const id of ['probe1', 'probe2'] as const) {
    cmd({ type: 'connectProbe', id, on: true });
    if (w().probes[id].range !== 'high') cmd({ type: 'setProbeRange', id, range: 'high' });
    cmd({ type: 'placeProbe', id, place: 'ice' });
  }
  cmd({ type: 'lockStand', bar: 'barAl', on: true });
  cmd({ type: 'lockStand', bar: 'barCu', on: true });
  for (const id of TCS_F16) cmd({ type: 'connectTc', id, on: true });
  cmd({ type: 'zeroTcs' });
  if (w().cup.place === 'balance') {
    cmd({ type: 'setLid', on: false });
    cmd({ type: 'moveCup', to: 'jacket' });
  }
  cmd({ type: 'tareBalance' });
  cmd({ type: 'sourcePower', on: true });
  runUntil(w, run, () => probeSettledF16(w(), 'probe1') && probeSettledF16(w(), 'probe2'), 40);
  run(2);
  cmd({ type: 'zeroProbe', id: 'probe1' });
  cmd({ type: 'zeroProbe', id: 'probe2' });
}

/** Pesa un bloque en la balanza (con la pinza) y lo deja en `to`. */
function weighBlock(w: () => F16World, cmd: Cmd, run: Run, id: BlockId, to: 'bath' | 'rack'): string {
  cmd({ type: 'grabBlock', id, tool: 'tongs' });
  cmd({ type: 'placeBlock', id, place: 'balance' });
  settleBalance(w, run);
  const r = cmd({ type: 'readMass' }).id ?? '';
  cmd({ type: 'grabBlock', id, tool: 'tongs' });
  cmd({ type: 'placeBlock', id, place: to });
  return r;
}

/** Agua de un ensayo: el vaso vacío en la balanza (se tara con él), 200 mL de la probeta, masa del agua y vuelta a la camisa. */
function fillCup(w: () => F16World, cmd: Cmd, run: Run, ids: RouteIdsF16, weighCup: boolean) {
  cmd({ type: 'setLid', on: false });
  cmd({ type: 'moveCup', to: 'balance' });
  settleBalance(w, run);
  if (weighCup) ids.cup = cmd({ type: 'readMass' }).id ?? '';
  cmd({ type: 'tareBalance' });
  cmd({ type: 'fillCylinder', ml: ROUTE_MIX_F16.waterMl });
  ids.vol.push(cmd({ type: 'readCylinder', viewDeg: 0 }).id ?? '');
  cmd({ type: 'pourCylinder' });
  settleBalance(w, run);
  ids.mw.push(cmd({ type: 'readMass' }).id ?? '');
  cmd({ type: 'moveCup', to: 'jacket' });
}

/** Etapa 1 — calibración: masas de los bloques, bloques al baño a 80 °C, vaso y agua pesados, pendiente de las sondas con el termómetro y verificación en el hielo. */
export function calibrateRoute(w: () => F16World, cmd: Cmd, run: Run, ids: RouteIdsF16) {
  cmd({ type: 'setBathSetpoint', c: ROUTE_MIX_F16.bathC });
  cmd({ type: 'hotplatePower', on: true });
  ids.mm[0] = weighBlock(w, cmd, run, 'blockAl', 'bath');
  ids.mm[1] = weighBlock(w, cmd, run, 'blockCu', 'bath');
  fillCup(w, cmd, run, ids, true);
  cmd({ type: 'setLid', on: true });
  runUntil(w, run, () => bathReady(w()), 900, 5);
  cmd({ type: 'placeProbe', id: 'probe1', place: 'bath' });
  cmd({ type: 'placeProbe', id: 'probe2', place: 'bath' });
  runUntil(w, run, () => probeSettledF16(w(), 'probe1') && probeSettledF16(w(), 'probe2'), 40);
  run(2);
  ids.ref = cmd({ type: 'readThermometer', viewDeg: 0 }).id ?? '';
  cmd({ type: 'spanProbe', id: 'probe1' });
  cmd({ type: 'spanProbe', id: 'probe2' });
  ids.probeRef = cmd({ type: 'readProbe', id: 'probe1' }).id ?? '';
  cmd({ type: 'placeProbe', id: 'probe1', place: 'ice' });
  runUntil(w, run, () => probeSettledF16(w(), 'probe1'), 40);
  run(2);
  ids.ice = cmd({ type: 'readProbe', id: 'probe1' }).id ?? '';
}

/** Una mezcla (fila `k`): sonda 1 en el agua (rango bajo), T inicial; sonda 2 en el baño, T del metal; traspaso rápido con la pinza, tapa y agitado hasta el equilibrio. */
export function mixRoute(w: () => F16World, cmd: Cmd, run: Run, ids: RouteIdsF16, metal: Metal, k: number) {
  const id = BLOCK_OF_METAL[metal];
  if (k > 0) {
    // Vaciar el ensayo anterior: bloque al soporte, sonda fuera, agua al desecho; agua nueva pesada.
    cmd({ type: 'setLid', on: false });
    for (const b of ['blockAl', 'blockCu'] as const) {
      if (w().blocks[b].place !== 'cal') continue;
      cmd({ type: 'grabBlock', id: b, tool: 'tongs' });
      cmd({ type: 'placeBlock', id: b, place: 'rack' });
    }
    cmd({ type: 'placeProbe', id: 'probe1', place: 'rack' });
    cmd({ type: 'emptyCup' });
    fillCup(w, cmd, run, ids, false);
  }
  if (w().probes.probe1.range !== 'low') cmd({ type: 'setProbeRange', id: 'probe1', range: 'low' });
  cmd({ type: 'setLid', on: false });
  cmd({ type: 'placeProbe', id: 'probe1', place: 'cal' });
  cmd({ type: 'setProbeTip', id: 'probe1', cm: ROUTE_MIX_F16.tipCm });
  cmd({ type: 'setLid', on: true });
  if (w().blocks[id].place !== 'bath') {
    cmd({ type: 'grabBlock', id, tool: 'tongs' });
    cmd({ type: 'placeBlock', id, place: 'bath' });
  }
  if (w().probes.probe2.place !== 'bath') cmd({ type: 'placeProbe', id: 'probe2', place: 'bath' });
  // Agua quieta y pareja; el bloque, empapado en el baño estable.
  const stirWait = (ok: () => boolean, maxS: number) => {
    const t0 = w().timeS;
    while (!ok() && w().timeS - t0 < maxS) {
      cmd({ type: 'stir', strokes: ROUTE_MIX_F16.strokes });
      run(5);
    }
  };
  stirWait(() => cupStable(w()) && bathReady(w()) && probeSettledF16(w(), 'probe2'), ROUTE_MIX_F16.maxWaitS);
  ids.tw0[k] = cmd({ type: 'readProbe', id: 'probe1' }).id ?? '';
  ids.tm0[k] = cmd({ type: 'readProbe', id: 'probe2' }).id ?? '';
  cmd({ type: 'setLid', on: false });
  cmd({ type: 'grabBlock', id, tool: 'tongs' });
  run(2);
  cmd({ type: 'placeBlock', id, place: 'cal', dropCm: 1 });
  cmd({ type: 'setLid', on: true });
  const tIn = w().timeS;
  stirWait(() => w().timeS - tIn > 60 && cupStable(w()) && Math.abs(meanWaterF16(w()) - w().blocks[id].T) < 0.1, ROUTE_MIX_F16.maxWaitS);
  ids.teq[k] = cmd({ type: 'readProbe', id: 'probe1' }).id ?? '';
}

/** Una barra (fila `k`): termopares a 5, 12 y 20 cm, posiciones con la regla, registro a 1 s, acople de la fuente caliente, retardos y T finales. */
export function conductionRoute(w: () => F16World, cmd: Cmd, run: Run, ids: RouteIdsF16, bar: BarId, k: number) {
  if (w().source.bar) {
    cmd({ type: 'sourcePower', on: false });
    cmd({ type: 'coupleSource', bar: null });
  }
  cmd({ type: 'setInterval', s: ROUTE_COND_F16.intervalS });
  TCS_F16.forEach((tc, i) => {
    cmd({ type: 'clipTc', id: tc, bar, xCm: ROUTE_COND_F16.xs[i] });
    cmd({ type: 'tiltTc', id: tc, deg: 0 });
  });
  ids.x[k] = TCS_F16.map((tc) => cmd({ type: 'readRuler', target: tc, viewDeg: 0 }).id ?? '');
  cmd({ type: 'sourcePower', on: true });
  runUntil(w, run, () => w().source.T > w().params.source.setpointC - 0.6, 400, 2);
  cmd({ type: 'startRecording' });
  run(1);
  cmd({ type: 'coupleSource', bar, end: 'metal' });
  run(ROUTE_COND_F16.recordS);
  cmd({ type: 'stopRecording' });
  cmd({ type: 'sourcePower', on: false });
  cmd({ type: 'coupleSource', bar: null });
  ids.d[k] = TCS_F16.map((tc) => cmd({ type: 'readDelay', channel: tc }).id ?? '');
  ids.tEnd[k] = TCS_F16.map((tc) => cmd({ type: 'readBarTemp', channel: tc }).id ?? '');
}

/** Cierre: plancha y fuente apagadas, registro cerrado, bloque fuera del vaso, sondas al soporte. */
export function closeRoute(w: () => F16World, cmd: Cmd, run: Run) {
  if (w().recording !== null) cmd({ type: 'stopRecording' });
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'hotplatePower', on: false });
  cmd({ type: 'sourcePower', on: false });
  if (w().holding) cmd({ type: 'placeBlock', id: w().holding!, place: 'rack' });
  cmd({ type: 'setLid', on: false });
  for (const b of ['blockAl', 'blockCu'] as const) {
    if (w().blocks[b].place === 'rack') continue;
    cmd({ type: 'grabBlock', id: b, tool: 'tongs' });
    cmd({ type: 'placeBlock', id: b, place: 'rack' });
  }
  cmd({ type: 'placeProbe', id: 'probe1', place: 'rack' });
  cmd({ type: 'placeProbe', id: 'probe2', place: 'rack' });
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; montaje; calibración (sondas, vaso, agua, baño a 80 °C); mezcla con aluminio y
 * con cobre; conducción en la barra de aluminio y en la de cobre; cierre seguro.
 */
export function idealRouteCommandsF16(w: () => F16World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF16 {
  const ids = emptyRouteIdsF16();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F16) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  calibrateRoute(w, cmd, run, ids);
  mixRoute(w, cmd, run, ids, 'al', 0);
  mixRoute(w, cmd, run, ids, 'cu', 1);
  conductionRoute(w, cmd, run, ids, 'barAl', 0);
  conductionRoute(w, cmd, run, ids, 'barCu', 1);
  closeRoute(w, cmd, run);
  return ids;
}
