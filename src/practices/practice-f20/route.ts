/**
 * Ruta ideal de F20 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 *
 * Montajes (agujeros de la protoboard; T = franja de arriba a–e, B = de abajo f–j):
 * - Serie (5 V): j1 P5→a5, Ra b5→b9, Rb c9→c13, sensor 1 d13→a17, sensor 2 c17→c21; primero el multímetro en A
 *   (a21 → N21) para calibrar los dos sensores con la misma corriente, después j2 a21→N21.
 * - Paralelo (5 V): sensor 1 P5→a5 (total), Ra b5→b9, sensor 2 c9→c13 y j2 a13→N13 (rama A); Rb d5→h5, j4 i5→i10 y
 *   j3 j10→N10 (rama B). Después el sensor 2 pasa a la rama B (i5→i10) y j4 ocupa su lugar en la rama A.
 * - Red mixta (10 V): `MIXED_LAYOUT_F20`, sensor 1 P12→a12 (total) y sensor 2 i28→e28 (rama R7–R8).
 */
import type { F20Command, F20DispatchResult } from '../../simulation/f20-world/commands';
import type { F20World, HoleId, SensorId } from '../../simulation/f20-world/types';
import { MIXED_LAYOUT_F20, NETWORK_IDS_F20, meterDisplayF20 } from '../../simulation/f20-world/world';
import { ROUTE_V_F20 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF20 {
  strip: string;
  gap: string;
  rail: string;
  /** Serie: Ra y Rb aisladas, corriente en dos puntos, caídas y fuente. */
  ra: string;
  rb: string;
  sI1: string;
  sI2: string;
  sV1: string;
  sV2: string;
  sVs: string;
  /** Paralelo: total, rama A, rama B y tensión. */
  pIt: string;
  pI1: string;
  pI2: string;
  pV: string;
  /** Red mixta. */
  r: Record<string, string>;
  mIt: string;
  mI78: string;
  mVs: string;
  mV1: string;
  mV234: string;
  mV5: string;
  mV678: string;
  mR3In: string;
  mReq: string;
  /** Falla (rama R7–R8 abierta) y recuperación. */
  fIt: string;
  fI78: string;
  fV678: string;
  fItRec: string;
  fI78Rec: string;
}

export const emptyRouteIdsF20 = (): RouteIdsF20 => ({
  strip: '', gap: '', rail: '', ra: '', rb: '', sI1: '', sI2: '', sV1: '', sV2: '', sVs: '', pIt: '', pI1: '', pI2: '', pV: '',
  r: {}, mIt: '', mI78: '', mVs: '', mV1: '', mV234: '', mV5: '', mV678: '', mR3In: '', mReq: '', fIt: '', fI78: '', fV678: '', fItRec: '', fI78Rec: '',
});

export const INSPECT_F20 = ['board01', 'tray01', 'sheet01', 'supply01', 'meter01', 'cs1', 'cs2', 'ra', 'rb', 'r1', 'j1'];

type Cmd = (c: F20Command) => F20DispatchResult;
type Run = (s: number) => void;
type Get = () => F20World;

/** Rango del óhmetro para una resistencia nominal (200 Ω, 2 kΩ o 20 kΩ). */
export const ohmRangeF20 = (nominal: number) => (nominal < 150 ? 0 : nominal < 1500 ? 1 : 2);

/** Espera a que se estabilicen el multímetro y los sensores (y una muestra nueva a 20 Hz). */
export function settleF20(w: Get, run: Run) {
  const x = w();
  const until = () => Math.max(x.meter.settleUntil, x.sensors.cs1.settleUntil, x.sensors.cs2.settleUntil);
  for (let i = 0; i < 40 && w().timeS < until(); i++) run(0.1);
  run(0.2);
}

/** Espera a que los resistores lleguen a su temperatura de régimen (sin THERMAL). */
export function warmF20(w: Get, run: Run, maxS = 40) {
  run(1);
  for (let i = 0; i < maxS; i++) {
    const x = w();
    const moving = Object.values(x.parts).some((p) => {
      if (p.kind !== 'resistor' || !p.a.hole || !p.b.hole || p.burnt) return false;
      const I = x.circuit.i[p.id] ?? 0;
      const target = x.params.ambientC + Math.abs(I * I * (p.rTrue * (1 + x.params.resistor.tempco * (p.tempC - 25)))) * x.params.resistor.rthKW * (0.25 / Math.max(0.05, p.ratingW));
      return Math.abs(target - p.tempC) > 2;
    });
    if (!moving) break;
    run(1);
  }
  settleF20(w, run);
}

const read = (cmd: Cmd) => cmd({ type: 'readMeter' }).id ?? '';

/** Voltímetro con el rango adecuado: 2 V si la pantalla en 20 V marca menos de 1,9 V (más resolución). */
function readV(w: Get, cmd: Cmd, run: Run, red: string, black: string): string {
  if (w().meter.mode !== 'V') cmd({ type: 'meterMode', mode: 'V' });
  cmd({ type: 'meterRange', idx: 1 });
  probes(w, cmd, run, red, black);
  if (Math.abs(meterDisplayF20(w()).value) < 1.9) {
    cmd({ type: 'meterRange', idx: 0 });
    settleF20(w, run);
  }
  return read(cmd);
}
const readS = (cmd: Cmd, id: SensorId) => cmd({ type: 'readSensor', id }).id ?? '';

function probes(w: Get, cmd: Cmd, run: Run, red: string | null, black: string | null) {
  cmd({ type: 'probe', which: 'red', at: null });
  cmd({ type: 'probe', which: 'black', at: null });
  if (red) cmd({ type: 'probe', which: 'red', at: red as HoleId });
  if (black) cmd({ type: 'probe', which: 'black', at: black as HoleId });
  settleF20(w, run);
}

function power(cmd: Cmd, on: boolean) {
  cmd({ type: 'supplyOutput', on });
}

/** Saca todo de la placa (con la fuente apagada): piezas a la bandeja, puntas enfundadas, bornes colgados. */
export function clearBoardF20(w: Get, cmd: Cmd) {
  power(cmd, false);
  cmd({ type: 'probe', which: 'red', at: null });
  cmd({ type: 'probe', which: 'black', at: null });
  for (const p of Object.values(w().parts)) if (p.a.hole || p.b.hole) cmd({ type: 'place', id: p.id, a: null, b: null });
}

const put = (cmd: Cmd, id: string, a: HoleId, b: HoleId) => cmd({ type: 'place', id, a, b });

/** Resistencia aislada de una pieza en la bandeja (rango según su valor nominal). */
function isolated(w: Get, cmd: Cmd, run: Run, id: string): string {
  if (w().meter.mode !== 'OHM') cmd({ type: 'meterMode', mode: 'OHM' });
  cmd({ type: 'meterRange', idx: ohmRangeF20(w().parts[id].nominal) });
  probes(w, cmd, run, `${id}:a`, `${id}:b`);
  return read(cmd);
}

/** Etapa 0 — preparar: fuente apagada, placa vacía y sujeta, límite 0,5 A, REL de las puntas, sensores a 20 Hz y en cero. */
export function prepareRouteF20(w: Get, cmd: Cmd, run: Run) {
  clearBoardF20(w, cmd);
  for (const p of Object.values(w().parts)) if (p.burnt) cmd({ type: 'replacePart', id: p.id });
  if (w().safety.block) cmd({ type: 'acknowledge' });
  if (!w().meter.fuseOk) {
    cmd({ type: 'meterMode', mode: 'OFF' });
    cmd({ type: 'replaceFuse' });
  }
  cmd({ type: 'secureBoard', on: true });
  cmd({ type: 'setLimit', a: ROUTE_V_F20.limit });
  cmd({ type: 'setVoltage', v: ROUTE_V_F20.low });
  cmd({ type: 'supplyLead', which: 'pos', hole: 'P1' });
  cmd({ type: 'supplyLead', which: 'neg', hole: 'N1' });
  cmd({ type: 'meterMode', mode: 'OHM' });
  cmd({ type: 'meterRange', idx: 0 });
  probes(w, cmd, run, 'P3', 'P4');
  cmd({ type: 'meterRel' });
  for (const id of ['cs1', 'cs2'] as const) {
    cmd({ type: 'sensorRate', id, hz: 20 });
    cmd({ type: 'zeroSensor', id });
  }
}

/** Etapa 1 — mapa de la placa: continuidad en una franja, abierto a través del canal y a lo largo del bus. */
export function boardRouteF20(w: Get, cmd: Cmd, run: Run, ids: RouteIdsF20) {
  if (w().meter.mode !== 'OHM') cmd({ type: 'meterMode', mode: 'OHM' });
  cmd({ type: 'meterRange', idx: 0 });
  probes(w, cmd, run, 'a40', 'e40');
  ids.strip = read(cmd);
  probes(w, cmd, run, 'e40', 'f40');
  ids.gap = read(cmd);
  probes(w, cmd, run, 'P3', 'P57');
  ids.rail = read(cmd);
  probes(w, cmd, run, null, null);
}

/** Etapa 2 — serie (5 V): Ra y Rb aisladas; armado; sensores calibrados contra el multímetro en serie; dos corrientes y tres tensiones. */
export function seriesRouteF20(w: Get, cmd: Cmd, run: Run, ids: RouteIdsF20) {
  clearBoardF20(w, cmd);
  ids.ra = isolated(w, cmd, run, 'ra');
  ids.rb = isolated(w, cmd, run, 'rb');
  probes(w, cmd, run, null, null);
  put(cmd, 'j1', 'P5', 'a5');
  put(cmd, 'ra', 'b5', 'b9');
  put(cmd, 'rb', 'c9', 'c13');
  put(cmd, 'cs1', 'd13', 'a17');
  put(cmd, 'cs2', 'c17', 'c21');
  // Multímetro en A en serie, al final de la cadena: la misma corriente que los dos sensores.
  cmd({ type: 'meterMode', mode: 'A' });
  cmd({ type: 'meterRange', idx: 1 });
  probes(w, cmd, run, 'a21', 'N21');
  cmd({ type: 'setVoltage', v: ROUTE_V_F20.low });
  power(cmd, true);
  settleF20(w, run);
  cmd({ type: 'calibrateSensor', id: 'cs1' });
  cmd({ type: 'calibrateSensor', id: 'cs2' });
  power(cmd, false);
  probes(w, cmd, run, null, null);
  put(cmd, 'j2', 'a21', 'N21');
  cmd({ type: 'meterMode', mode: 'V' });
  cmd({ type: 'meterRange', idx: 1 });
  power(cmd, true);
  warmF20(w, run);
  ids.sI1 = readS(cmd, 'cs1');
  ids.sI2 = readS(cmd, 'cs2');
  ids.sV1 = readV(w, cmd, run, 'ra:a', 'ra:b');
  ids.sV2 = readV(w, cmd, run, 'rb:a', 'rb:b');
  ids.sVs = readV(w, cmd, run, 'P2', 'N2');
  power(cmd, false);
  probes(w, cmd, run, null, null);
}

/** Etapa 3 — paralelo (5 V): corriente total, rama A con el sensor 2, tensión; el sensor 2 pasa a la rama B. */
export function parallelRouteF20(w: Get, cmd: Cmd, run: Run, ids: RouteIdsF20) {
  clearBoardF20(w, cmd);
  put(cmd, 'cs1', 'P5', 'a5');
  put(cmd, 'ra', 'b5', 'b9');
  put(cmd, 'cs2', 'c9', 'c13');
  put(cmd, 'j2', 'a13', 'N13');
  put(cmd, 'rb', 'd5', 'h5');
  put(cmd, 'j4', 'i5', 'i10');
  put(cmd, 'j3', 'j10', 'N10');
  if (w().meter.mode !== 'V') cmd({ type: 'meterMode', mode: 'V' });
  cmd({ type: 'meterRange', idx: 1 });
  cmd({ type: 'setVoltage', v: ROUTE_V_F20.low });
  power(cmd, true);
  warmF20(w, run);
  ids.pIt = readS(cmd, 'cs1');
  ids.pI1 = readS(cmd, 'cs2');
  ids.pV = readV(w, cmd, run, 'ra:a', 'ra:b');
  power(cmd, false);
  probes(w, cmd, run, null, null);
  // El sensor 2 pasa a la rama B; el puente j4 cierra la rama A en su lugar.
  cmd({ type: 'place', id: 'j4', a: null, b: null });
  cmd({ type: 'place', id: 'cs2', a: null, b: null });
  put(cmd, 'cs2', 'i5', 'i10');
  put(cmd, 'j4', 'c9', 'c13');
  power(cmd, true);
  warmF20(w, run);
  ids.pI2 = readS(cmd, 'cs2');
  power(cmd, false);
}

/** Etapa 4 — red mixta (10 V): R1…R8 aisladas, armado, corrientes y caídas; R3 en el circuito y R_eq con la fuente retirada. */
export function mixedRouteF20(w: Get, cmd: Cmd, run: Run, ids: RouteIdsF20) {
  clearBoardF20(w, cmd);
  for (const id of NETWORK_IDS_F20) ids.r[id] = isolated(w, cmd, run, id);
  probes(w, cmd, run, null, null);
  for (const [id, a, b] of MIXED_LAYOUT_F20) put(cmd, id, a, b);
  put(cmd, 'cs1', 'P12', 'a12');
  put(cmd, 'cs2', 'i28', 'e28');
  cmd({ type: 'meterMode', mode: 'V' });
  cmd({ type: 'meterRange', idx: 1 });
  cmd({ type: 'setVoltage', v: ROUTE_V_F20.mixed });
  power(cmd, true);
  warmF20(w, run);
  ids.mIt = readS(cmd, 'cs1');
  ids.mI78 = readS(cmd, 'cs2');
  ids.mVs = readV(w, cmd, run, 'P2', 'N2');
  ids.mV1 = readV(w, cmd, run, 'r1:a', 'r1:b');
  ids.mV234 = readV(w, cmd, run, 'r2:a', 'r2:b');
  ids.mV5 = readV(w, cmd, run, 'r5:a', 'r5:b');
  ids.mV678 = readV(w, cmd, run, 'r6:a', 'r6:b');
  power(cmd, false);
  probes(w, cmd, run, null, null);
  cmd({ type: 'meterMode', mode: 'OHM' });
  cmd({ type: 'meterRange', idx: 1 });
  probes(w, cmd, run, 'r3:a', 'r3:b');
  ids.mR3In = read(cmd);
  probes(w, cmd, run, null, null);
  cmd({ type: 'supplyLead', which: 'pos', hole: null });
  cmd({ type: 'supplyLead', which: 'neg', hole: null });
  probes(w, cmd, run, 'P2', 'N2');
  ids.mReq = read(cmd);
  probes(w, cmd, run, null, null);
  cmd({ type: 'supplyLead', which: 'pos', hole: 'P1' });
  cmd({ type: 'supplyLead', which: 'neg', hole: 'N1' });
}

/** Etapa 5 — falla: R8 fuera (rama R7–R8 abierta) con la fuente apagada; lecturas; R8 de vuelta y lecturas recuperadas. */
export function faultRouteF20(w: Get, cmd: Cmd, run: Run, ids: RouteIdsF20) {
  power(cmd, false);
  cmd({ type: 'place', id: 'r8', a: null, b: null });
  cmd({ type: 'meterMode', mode: 'V' });
  cmd({ type: 'meterRange', idx: 1 });
  power(cmd, true);
  warmF20(w, run);
  ids.fIt = readS(cmd, 'cs1');
  ids.fI78 = readS(cmd, 'cs2');
  ids.fV678 = readV(w, cmd, run, 'r6:a', 'r6:b');
  power(cmd, false);
  probes(w, cmd, run, null, null);
  const r8 = MIXED_LAYOUT_F20.find(([id]) => id === 'r8')!;
  put(cmd, 'r8', r8[1], r8[2]);
  power(cmd, true);
  warmF20(w, run);
  ids.fItRec = readS(cmd, 'cs1');
  ids.fI78Rec = readS(cmd, 'cs2');
  power(cmd, false);
}

/** Cierre: fuente apagada, bornes colgados, puntas enfundadas, multímetro apagado y piezas frías. */
export function closeRouteF20(w: Get, cmd: Cmd, run: Run) {
  power(cmd, false);
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'probe', which: 'red', at: null });
  cmd({ type: 'probe', which: 'black', at: null });
  cmd({ type: 'meterMode', mode: 'OFF' });
  cmd({ type: 'supplyLead', which: 'pos', hole: null });
  cmd({ type: 'supplyLead', which: 'neg', hole: null });
  for (let i = 0; i < 120 && Object.values(w().parts).some((p) => p.tempC > w().params.ambientC + 15); i++) run(1);
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; preparar; mapa de la placa; serie 100 Ω + 200 Ω a 5 V; paralelo a 5 V; red
 * mixta de ocho resistores a 10 V; rama R7–R8 abierta y recuperada; cierre seguro.
 */
export function idealRouteCommandsF20(w: Get, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF20 {
  const ids = emptyRouteIdsF20();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F20) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRouteF20(w, cmd, run);
  boardRouteF20(w, cmd, run, ids);
  seriesRouteF20(w, cmd, run, ids);
  parallelRouteF20(w, cmd, run, ids);
  mixedRouteF20(w, cmd, run, ids);
  faultRouteF20(w, cmd, run, ids);
  closeRouteF20(w, cmd, run);
  return ids;
}
