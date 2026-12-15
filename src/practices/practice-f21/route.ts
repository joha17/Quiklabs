/**
 * Ruta ideal de F21 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F21Command, F21DispatchResult } from '../../simulation/f21-world/commands';
import type { F21World, ProbeId } from '../../simulation/f21-world/types';
import { energizedF21, needleMovingF21, supplyTargetF21, teslaDisplayF21 } from '../../simulation/f21-world/world';
import { GEOF21 } from '../../simulation/f21-world/geometry';
import { ROUTE_COIL_F21, ROUTE_EARTH_F21, ROUTE_MAP_F21, ROUTE_SUPER_F21 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF21 {
  heading: string;
  dip: string;
  ex: string;
  ey: string;
  ez: string;
  /** Mapa: Bx y By de cada punto. */
  mapX: string[];
  mapY: string[];
  /** Eje del imán: a r₁ y a r₂. */
  axA: string;
  axB: string;
  /** Superposición: rumbo con el imán y Bx en el mismo punto. */
  supH: string[];
  supB: string[];
  /** Tabla B: corriente, campo y temperatura. */
  iI: string[];
  iB: string[];
  iT: string[];
  /** Tabla C: vueltas, corriente y campo. */
  nN: string[];
  nI: string[];
  nB: string[];
}

export const emptyRouteIdsF21 = (): RouteIdsF21 => ({
  heading: '', dip: '', ex: '', ey: '', ez: '', mapX: [], mapY: [], axA: '', axB: '', supH: [], supB: [], iI: [], iB: [], iT: [], nN: [], nI: [], nB: [],
});

export const INSPECT_F21 = [
  'compass01', 'tray01', 'magnet01', 'grid01', 'probe1', 'iron01', 'teslameter01', 'dip01', 'frame01', 'probe2', 'spool01', 'thermo01', 'ammeter01', 'reverser01', 'supply01',
];

type Cmd = (c: F21Command) => F21DispatchResult;
type Run = (s: number) => void;

/** Espera a que la sonda se asiente (sin UNSETTLED), como mucho 20 s. */
export function settleProbe(w: () => F21World, run: Run, id: ProbeId) {
  for (let i = 0; i < 100 && teslaDisplayF21(w(), id).flags.includes('UNSETTLED'); i++) run(0.2);
  run(0.2);
}

/** Espera a que una aguja quede quieta dos veces seguidas, como mucho 80 s. */
export function settleNeedle(w: () => F21World, run: Run, which: 'compass' | 'dip') {
  let still = 0;
  for (let i = 0; i < 80 && still < 2; i++) {
    run(1);
    still = needleMovingF21(w(), which) ? 0 : still + 1;
  }
}

/** Espera a que la fuente llegue a su consigna. */
export function settleSupply(w: () => F21World, run: Run) {
  for (let i = 0; i < 60 && Math.abs(supplyTargetF21(w()) - w().supply.iOut) > 0.005; i++) run(0.1);
}

/** Apaga la fuente y espera a que la corriente sea cero. */
export function powerOff(w: () => F21World, cmd: Cmd, run: Run) {
  if (w().supply.on) cmd({ type: 'supplyPower', on: false });
  for (let i = 0; i < 60 && energizedF21(w()); i++) run(0.1);
  run(0.1);
}

/** Lleva la bobina a N vueltas: fuente apagada, extremo B suelto, enrollar o desenrollar lado por lado, extremo B al borne. */
export function windTo(w: () => F21World, cmd: Cmd, run: Run, N: number) {
  powerOff(w, cmd, run);
  if (w().coil.sides === 4 * N && w().coil.leadB) return;
  if (w().coil.leadB) cmd({ type: 'connectLead', end: 'b', on: false });
  for (let i = 0; i < 200 && w().coil.sides !== 4 * N; i++) cmd({ type: 'windSide', dir: w().coil.sides < 4 * N ? 1 : -1 });
  cmd({ type: 'connectLead', end: 'b', on: true });
}

/** Si la pantalla satura y hay un rango mayor, lo elige y hace su cero con la funda (el operador mira la pantalla). */
export function fitRange(w: () => F21World, cmd: Cmd, run: Run, id: ProbeId): boolean {
  if (!teslaDisplayF21(w(), id).flags.includes('CLIPPED')) return true;
  const n = w().params.tesla.ranges.length;
  while (teslaDisplayF21(w(), id).flags.includes('CLIPPED') && w().tesla.rangeIdx < n - 1) {
    cmd({ type: 'setRange', idx: w().tesla.rangeIdx + 1 });
    for (const p of ['p1', 'p2'] as const) {
      if (w().probes[p].comp[w().tesla.rangeIdx] !== null) continue;
      cmd({ type: 'sleeveProbe', id: p, on: true });
      settleProbe(w, run, p);
      cmd({ type: 'zeroProbe', id: p });
      cmd({ type: 'sleeveProbe', id: p, on: false });
    }
    settleProbe(w, run, id);
  }
  return !teslaDisplayF21(w(), id).flags.includes('CLIPPED');
}

/** Lee una componente con la sonda 1 en el eje pedido. */
function readP1(w: () => F21World, cmd: Cmd, run: Run, yaw: number, pitch = 0): string {
  cmd({ type: 'rotateProbe', id: 'p1', yawDeg: yaw });
  cmd({ type: 'tiltProbe', id: 'p1', pitchDeg: pitch });
  settleProbe(w, run, 'p1');
  fitRange(w, cmd, run, 'p1');
  return cmd({ type: 'readField', id: 'p1' }).id ?? '';
}

/** Etapa 0 — montaje: fuente apagada, acero lejos, tablero nivelado, sondas con cero absoluto (funda), bobina de 10 vueltas conectada. */
export function prepareRoute(w: () => F21World, cmd: Cmd, run: Run) {
  powerOff(w, cmd, run);
  if (w().safety.block) {
    for (let i = 0; i < 600 && w().coil.tempC > w().params.heat.resetC; i++) run(1);
    cmd({ type: 'acknowledge' });
  }
  cmd({ type: 'placeMagnet', onGrid: false });
  cmd({ type: 'placeCompass', onGrid: false });
  const G = GEOF21;
  if (Math.hypot(w().iron.x - G.grid.cx, w().iron.y - G.grid.cy) < 60) cmd({ type: 'moveIron', x: G.iron.homeX, y: G.iron.homeY });
  cmd({ type: 'levelGrid', on: true });
  cmd({ type: 'teslaPower', on: true });
  cmd({ type: 'connectProbe', id: 'p1', on: true });
  cmd({ type: 'connectProbe', id: 'p2', on: true });
  cmd({ type: 'setRange', idx: 0 });
  cmd({ type: 'moveCarriage', gx: ROUTE_EARTH_F21.gx, gy: ROUTE_EARTH_F21.gy });
  cmd({ type: 'moveProbe2', s: 0 });
  cmd({ type: 'rotateProbe', id: 'p2', yawDeg: 90 });
  for (const id of ['p1', 'p2'] as const) {
    cmd({ type: 'sleeveProbe', id, on: true });
    settleProbe(w, run, id);
    cmd({ type: 'zeroProbe', id });
    cmd({ type: 'sleeveProbe', id, on: false });
  }
  // La sonda 2 declara su eje hacia el fondo; si la pantalla avisa que está montada al revés, se gira media vuelta.
  if (teslaDisplayF21(w(), 'p2').flags.includes('REVERSED')) cmd({ type: 'rotateProbe', id: 'p2', yawDeg: 270 });
  windTo(w, cmd, run, ROUTE_COIL_F21.nI);
  cmd({ type: 'connectLead', end: 'a', on: true });
  cmd({ type: 'setPolarity', sign: 1 });
  cmd({ type: 'setVoltage', v: 6 });
  cmd({ type: 'setCurrent', a: 0 });
}

/** Etapa 1 — campo terrestre: rumbo de la brújula, inclinómetro en el meridiano y Bx, By, Bz con la sonda 1 en un rincón. */
export function earthRoute(w: () => F21World, cmd: Cmd, run: Run, ids: RouteIdsF21) {
  settleNeedle(w, run, 'compass');
  const h = cmd({ type: 'readCompass', viewDeg: 0 });
  ids.heading = h.id ?? '';
  cmd({ type: 'rotateDip', deg: h.value ?? 0 });
  settleNeedle(w, run, 'dip');
  ids.dip = cmd({ type: 'readDip', viewDeg: 0 }).id ?? '';
  cmd({ type: 'moveCarriage', gx: ROUTE_EARTH_F21.gx, gy: ROUTE_EARTH_F21.gy });
  ids.ex = readP1(w, cmd, run, 0);
  ids.ey = readP1(w, cmd, run, 90);
  ids.ez = readP1(w, cmd, run, 0, 90);
  cmd({ type: 'tiltProbe', id: 'p1', pitchDeg: 0 });
}

/** Etapa 2 — mapa: imán en el centro con el norte hacia +x; Bx y By en seis puntos; eje a r₁ y r₂. */
export function mapRoute(w: () => F21World, cmd: Cmd, run: Run, ids: RouteIdsF21) {
  cmd({ type: 'placeMagnet', onGrid: true, gx: 0, gy: 0, deg: 0 });
  for (const [x, y] of ROUTE_MAP_F21.points) {
    cmd({ type: 'moveCarriage', gx: x, gy: y });
    ids.mapX.push(readP1(w, cmd, run, 0));
    ids.mapY.push(readP1(w, cmd, run, 90));
  }
  // Punto axial cercano: si ningún rango lo alcanza (S03), se aleja de 1 en 1 cm antes de leer.
  let gxA = ROUTE_MAP_F21.axial[0];
  cmd({ type: 'moveCarriage', gx: gxA, gy: 0 });
  cmd({ type: 'rotateProbe', id: 'p1', yawDeg: 0 });
  cmd({ type: 'tiltProbe', id: 'p1', pitchDeg: 0 });
  settleProbe(w, run, 'p1');
  while (!fitRange(w, cmd, run, 'p1') && gxA < ROUTE_MAP_F21.axial[1] - 4) {
    gxA += 1;
    cmd({ type: 'moveCarriage', gx: gxA, gy: 0 });
    settleProbe(w, run, 'p1');
  }
  ids.axA = readP1(w, cmd, run, 0);
  cmd({ type: 'moveCarriage', gx: ROUTE_MAP_F21.axial[1], gy: 0 });
  ids.axB = readP1(w, cmd, run, 0);
}

/** Etapa 3 — superposición: brújula en el eje del imán a r; después la sonda en el mismo punto. */
export function superRoute(w: () => F21World, cmd: Cmd, run: Run, ids: RouteIdsF21) {
  for (const r of ROUTE_SUPER_F21.r) {
    cmd({ type: 'moveCarriage', gx: ROUTE_EARTH_F21.gx, gy: ROUTE_EARTH_F21.gy });
    cmd({ type: 'placeCompass', onGrid: true, gx: r, gy: 0 });
    settleNeedle(w, run, 'compass');
    ids.supH.push(cmd({ type: 'readCompass', viewDeg: 0 }).id ?? '');
    cmd({ type: 'placeCompass', onGrid: false });
    cmd({ type: 'moveCarriage', gx: r, gy: 0 });
    ids.supB.push(readP1(w, cmd, run, 0));
  }
  cmd({ type: 'moveCarriage', gx: ROUTE_EARTH_F21.gx, gy: ROUTE_EARTH_F21.gy });
  cmd({ type: 'placeMagnet', onGrid: false });
}

/** Un ensayo de la bobina: consigna, encender, esperar el estacionario, leer, apagar y dejar enfriar. */
function coilShot(w: () => F21World, cmd: Cmd, run: Run, a: number, temp: boolean) {
  cmd({ type: 'setCurrent', a });
  cmd({ type: 'supplyPower', on: true });
  run(0.2);
  settleSupply(w, run);
  settleProbe(w, run, 'p2');
  run(ROUTE_COIL_F21.settleS);
  const fits = fitRange(w, cmd, run, 'p2');
  const i = cmd({ type: 'readCurrent' }).id ?? '';
  const b = cmd({ type: 'readField', id: 'p2' }).id ?? '';
  const t = temp ? (cmd({ type: 'readTemperature' }).id ?? '') : '';
  powerOff(w, cmd, run);
  return { i, b, t, fits };
}

/** Etapa 4 — B contra I con N = 10: 0; 0,5; 1,0; 1,5; 2,0 A y −1,0 A con el inversor. */
/** Si el rango mayor del teslámetro no llega a ~150 µT (S03), las corrientes de la bobina se reducen a la mitad. */
export function coilScaleF21(w: F21World): number {
  return Math.max(...w.params.tesla.ranges) < 150 ? 0.5 : 1;
}

export function coilIRoute(w: () => F21World, cmd: Cmd, run: Run, ids: RouteIdsF21) {
  windTo(w, cmd, run, ROUTE_COIL_F21.nI);
  cmd({ type: 'setPolarity', sign: 1 });
  const k = coilScaleF21(w());
  for (const a0 of ROUTE_COIL_F21.currents) {
    const s = coilShot(w, cmd, run, a0 * k, true);
    ids.iI.push(s.i);
    ids.iB.push(s.b);
    ids.iT.push(s.t);
    run(5);
  }
  cmd({ type: 'setPolarity', sign: -1 });
  const s = coilShot(w, cmd, run, ROUTE_COIL_F21.reverse * k, true);
  ids.iI.push(s.i);
  ids.iB.push(s.b);
  ids.iT.push(s.t);
  cmd({ type: 'setPolarity', sign: 1 });
}

/** Etapa 5 — B contra N a corriente fija: 10, 5, 15 y 20 vueltas (contador del marco). */
export function coilNRoute(w: () => F21World, cmd: Cmd, run: Run, ids: RouteIdsF21) {
  const a = ROUTE_COIL_F21.iN * coilScaleF21(w());
  for (const N of [10, 5, 15, 20]) {
    windTo(w, cmd, run, N);
    ids.nN.push(cmd({ type: 'readTurns' }).id ?? '');
    const s = coilShot(w, cmd, run, a, false);
    ids.nI.push(s.i);
    ids.nB.push(s.b);
    run(5);
  }
}

/** Cierre: fuente apagada y en cero, imán en la bandeja con su armadura, brújula en su lugar, alambre frío. */
export function closeRoute(w: () => F21World, cmd: Cmd, run: Run) {
  powerOff(w, cmd, run);
  cmd({ type: 'setCurrent', a: 0 });
  cmd({ type: 'placeMagnet', onGrid: false });
  cmd({ type: 'placeCompass', onGrid: false });
  for (let i = 0; i < 600 && w().coil.tempC > w().coil.roomC + 15; i++) run(1);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; montaje; campo terrestre; mapa del imán y su eje; superposición con la brújula;
 * B contra I con la polaridad invertida; B contra N; cierre seguro.
 */
export function idealRouteCommandsF21(w: () => F21World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF21 {
  const ids = emptyRouteIdsF21();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F21) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  earthRoute(w, cmd, run, ids);
  mapRoute(w, cmd, run, ids);
  superRoute(w, cmd, run, ids);
  coilIRoute(w, cmd, run, ids);
  coilNRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
