/**
 * Ruta ideal de F22 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F22Command, F22DispatchResult } from '../../simulation/f22-world/commands';
import type { F22World, PlateId } from '../../simulation/f22-world/types';
import { ARM_CENTER } from '../../simulation/f22-world/geometry';
import { armAbovePoles, balanceSettledF22, currentOnF22, emTransientF22, sourceTransientF22, teslaDisplayF22 } from '../../simulation/f22-world/world';
import { ROUTE_CURRENTS_F22, ROUTE_I_F22, ROUTE_LOOP_F22, ROUTE_MAGNETS_F22, ROUTE_PLATES_F22, ROUTE_ROD_F22 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF22 {
  /** Calibración: B del entrehierro y largo de la placa de 3 cm. */
  bGap: string;
  lCal: string;
  /** F contra I (la última fila con la corriente invertida). */
  curI: string[];
  curM: string[];
  /** F contra L. */
  lenL: string[];
  lenI: string[];
  lenM: string[];
  /** F contra B. */
  fldB: string[];
  fldI: string[];
  fldM: string[];
  /** Varilla. */
  rodB: string;
  rodA: string[];
  rodI: string[];
  rodF: string[];
  /** Espira. */
  loopB: string;
  loopA: string[];
  loopI: string[];
  loopT: string[];
}

export const emptyRouteIdsF22 = (): RouteIdsF22 => ({
  bGap: '', lCal: '', curI: [], curM: [], lenL: [], lenI: [], lenM: [], fldB: [], fldI: [], fldM: [], rodB: '', rodA: [], rodI: [], rodF: [], loopB: '', loopA: [], loopI: [], loopT: [],
});

export const INSPECT_F22 = [
  'source01', 'ammeter01', 'leads01', 'balance01', 'magnets01', 'stand01', 'plate01', 'rack01', 'magbox01', 'ruler01', 'tesla01', 'probe01', 'thermo01', 'em01', 'fieldctl01',
  'stage01', 'fsensor01', 'rod01', 'loop01', 'mountrack01',
];

type Cmd = (c: F22Command) => F22DispatchResult;
type Run = (s: number) => void;

/** Brazo con la placa fuera del entrehierro y en el centro de la región uniforme (cm). */
export const ARM_UP_F22 = Math.ceil(armAbovePoles() + 1);
export const ARM_DOWN_F22 = Math.round(ARM_CENTER * 100) / 100;

/** Espera hasta que `ok` se cumpla (tope en tiempo del mundo) y deja un margen. */
function until(w: () => F22World, run: Run, ok: () => boolean, maxS = 40) {
  const t0 = w().timeS;
  while (!ok() && w().timeS - t0 < maxS) run(0.1);
  run(0.2);
}

/** Espera a que se estabilicen la fuente, la balanza, la sonda, el sensor y el campo. */
export function settle(w: () => F22World, run: Run) {
  until(w, run, () => {
    const x = w();
    return !sourceTransientF22(x) && !emTransientF22(x) && balanceSettledF22(x) && x.timeS >= Math.max(x.probe.settleUntil, x.fsensor.settleUntil) && Math.abs(x.stage.omega) < 0.5;
  });
}

/** Salida apagada y corriente extinguida (para tocar cables, placas o piezas). */
export function deenergize(w: () => F22World, cmd: Cmd, run: Run) {
  if (w().source.output) cmd({ type: 'sourceOutput', on: false });
  until(w, run, () => !currentOnF22(w()), 5);
}

/** Lleva el circuito a la carga indicada (con la salida apagada) y aprieta los conectores. */
function wire(w: () => F22World, cmd: Cmd, run: Run, load: 'holder' | 'stage' | null) {
  deenergize(w, cmd, run);
  cmd({ type: 'connectLead', lead: 'red', to: load ? 'ammeter' : null });
  cmd({ type: 'connectLead', lead: 'black', to: load });
  cmd({ type: 'connectLead', lead: 'blue', to: load });
  for (const lead of ['red', 'black', 'blue'] as const) if (!w().leads[lead].tight) cmd({ type: 'tightenLead', lead });
}

/** Sonda a un lugar, con el rango que no se sale. */
function probeAt(w: () => F22World, cmd: Cmd, run: Run, at: 'rest' | 'gap' | 'em') {
  cmd({ type: 'placeProbe', at });
  run(0.3);
  if (at !== 'rest' && teslaDisplayF22(w()).over) cmd({ type: 'setProbeRange', idx: 1 });
}

/** Cambia la placa con el brazo arriba y la salida apagada, la traba y la baja al centro del entrehierro. */
function plate(w: () => F22World, cmd: Cmd, run: Run, p: PlateId) {
  deenergize(w, cmd, run);
  cmd({ type: 'setArm', z: ARM_UP_F22 });
  if (w().stand.plate !== p) cmd({ type: 'mountPlate', plate: p });
  cmd({ type: 'clampPlate', on: true });
  cmd({ type: 'setArm', z: ARM_DOWN_F22 });
}

/** Tara sin corriente con el montaje quieto. */
function tare(w: () => F22World, cmd: Cmd, run: Run) {
  deenergize(w, cmd, run);
  settle(w, run);
  cmd({ type: 'tareBalance' });
  settle(w, run);
}

/** Enciende con la corriente pedida, espera el estacionario y lee el amperímetro y la balanza. */
function measureMass(w: () => F22World, cmd: Cmd, run: Run, a: number): [string, string] {
  cmd({ type: 'setCurrent', a });
  if (!w().source.output) cmd({ type: 'sourceOutput', on: true });
  settle(w, run);
  const i = cmd({ type: 'readCurrent' }).id ?? '';
  const m = cmd({ type: 'readMass' }).id ?? '';
  return [i, m];
}

/** Etapa 0 — montaje: fuente apagada, circuito a la placa de 3 cm trabada en el entrehierro, amperímetro en 10 A, sonda y sensor en cero, balanza tarada. */
export function prepareRoute(w: () => F22World, cmd: Cmd, run: Run) {
  deenergize(w, cmd, run);
  if (w().em.on) cmd({ type: 'emPower', on: false });
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'setPolarity', p: 1 });
  cmd({ type: 'setCurrent', a: 0 });
  cmd({ type: 'setArm', z: ARM_UP_F22 });
  if (w().stand.dy !== 0) cmd({ type: 'alignStand', dy: 0 });
  wire(w, cmd, run, 'holder');
  cmd({ type: 'setAmmeterRange', idx: 1 });
  cmd({ type: 'connectProbe', on: true });
  probeAt(w, cmd, run, 'rest');
  if (w().probe.flipped) cmd({ type: 'flipProbe' });
  cmd({ type: 'setProbeRange', idx: 0 });
  settle(w, run);
  cmd({ type: 'zeroProbe' });
  cmd({ type: 'connectSensor', on: true });
  settle(w, run);
  cmd({ type: 'zeroSensor' });
  if (w().magnets.flipped) cmd({ type: 'flipMagnets' });
  cmd({ type: 'setMagnets', n: 5 });
  plate(w, cmd, run, 'p3');
  tare(w, cmd, run);
}

/** Etapa 1 — calibración: B del entrehierro con la sonda (placa arriba) y largo de la placa con la regla de frente. */
export function calibrateRoute(w: () => F22World, cmd: Cmd, run: Run, ids: RouteIdsF22) {
  deenergize(w, cmd, run);
  cmd({ type: 'setArm', z: ARM_UP_F22 });
  probeAt(w, cmd, run, 'gap');
  settle(w, run);
  ids.bGap = cmd({ type: 'readField' }).id ?? '';
  probeAt(w, cmd, run, 'rest');
  ids.lCal = cmd({ type: 'readRuler', viewDeg: 0 }).id ?? '';
  cmd({ type: 'setArm', z: ARM_DOWN_F22 });
  tare(w, cmd, run);
}

/** Etapa 2 — F contra I con la placa de 3 cm y cinco pares; la última fila con la polaridad invertida. */
export function currentRoute(w: () => F22World, cmd: Cmd, run: Run, ids: RouteIdsF22) {
  for (const a of ROUTE_CURRENTS_F22) {
    const [i, m] = measureMass(w, cmd, run, a);
    ids.curI.push(i);
    ids.curM.push(m);
  }
  deenergize(w, cmd, run);
  cmd({ type: 'setPolarity', p: -1 });
  const [i, m] = measureMass(w, cmd, run, ROUTE_I_F22);
  ids.curI.push(i);
  ids.curM.push(m);
  deenergize(w, cmd, run);
  cmd({ type: 'setPolarity', p: 1 });
}

/** Etapa 3 — F contra L a 2 A con las placas de 1, 2, 3 y 4 cm (cada una medida con la regla). */
export function lengthRoute(w: () => F22World, cmd: Cmd, run: Run, ids: RouteIdsF22) {
  for (const p of ROUTE_PLATES_F22) {
    plate(w, cmd, run, p);
    ids.lenL.push(cmd({ type: 'readRuler', viewDeg: 0 }).id ?? '');
    tare(w, cmd, run);
    const [i, m] = measureMass(w, cmd, run, ROUTE_I_F22);
    ids.lenI.push(i);
    ids.lenM.push(m);
  }
  plate(w, cmd, run, 'p3');
}

/** Etapa 4 — F contra B a 2 A con 2, 3, 4 y 5 pares: B medido con la sonda (placa arriba) y nueva tara en cada fila. */
export function fieldRoute(w: () => F22World, cmd: Cmd, run: Run, ids: RouteIdsF22) {
  for (const n of ROUTE_MAGNETS_F22) {
    deenergize(w, cmd, run);
    cmd({ type: 'setArm', z: ARM_UP_F22 });
    cmd({ type: 'setMagnets', n });
    probeAt(w, cmd, run, 'gap');
    settle(w, run);
    ids.fldB.push(cmd({ type: 'readField' }).id ?? '');
    probeAt(w, cmd, run, 'rest');
    cmd({ type: 'setArm', z: ARM_DOWN_F22 });
    tare(w, cmd, run);
    const [i, m] = measureMass(w, cmd, run, ROUTE_I_F22);
    ids.fldI.push(i);
    ids.fldM.push(m);
  }
  deenergize(w, cmd, run);
}

/** Gira el goniómetro (destrabar, girar, trabar). */
function turn(cmd: Cmd, deg: number) {
  cmd({ type: 'lockStage', on: false });
  cmd({ type: 'setAngle', deg });
  cmd({ type: 'lockStage', on: true });
}

/** Etapa 5 — varilla en el electroimán a 0,30 T y 2 A, a 0°, 30°, 60°, 90° y 120°. */
export function rodRoute(w: () => F22World, cmd: Cmd, run: Run, ids: RouteIdsF22) {
  deenergize(w, cmd, run);
  cmd({ type: 'setArm', z: ARM_UP_F22 });
  wire(w, cmd, run, 'stage');
  cmd({ type: 'mountStage', mount: 'rod' });
  cmd({ type: 'emPower', on: true });
  cmd({ type: 'setField', t: ROUTE_ROD_F22.b });
  probeAt(w, cmd, run, 'em');
  cmd({ type: 'setProbeRange', idx: 1 });
  settle(w, run);
  ids.rodB = cmd({ type: 'readField' }).id ?? '';
  cmd({ type: 'zeroSensor' });
  cmd({ type: 'setCurrent', a: ROUTE_ROD_F22.i });
  cmd({ type: 'sourceOutput', on: true });
  for (const deg of ROUTE_ROD_F22.angles) {
    turn(cmd, deg);
    settle(w, run);
    ids.rodA.push(cmd({ type: 'readAngle' }).id ?? '');
    ids.rodI.push(cmd({ type: 'readCurrent' }).id ?? '');
    ids.rodF.push(cmd({ type: 'readForce' }).id ?? '');
  }
  deenergize(w, cmd, run);
}

/** Etapa 6 — espira a 0,20 T y 0,5 A a 30°, 60° y 90°: la salida se apaga antes de destrabar cada vez. */
export function loopRoute(w: () => F22World, cmd: Cmd, run: Run, ids: RouteIdsF22) {
  deenergize(w, cmd, run);
  cmd({ type: 'mountStage', mount: 'loop' });
  cmd({ type: 'emPower', on: true });
  cmd({ type: 'setField', t: ROUTE_LOOP_F22.b });
  settle(w, run);
  ids.loopB = cmd({ type: 'readField' }).id ?? '';
  cmd({ type: 'zeroSensor' });
  cmd({ type: 'setCurrent', a: ROUTE_LOOP_F22.i });
  for (const deg of ROUTE_LOOP_F22.angles) {
    deenergize(w, cmd, run);
    turn(cmd, deg);
    cmd({ type: 'sourceOutput', on: true });
    settle(w, run);
    ids.loopA.push(cmd({ type: 'readAngle' }).id ?? '');
    ids.loopI.push(cmd({ type: 'readCurrent' }).id ?? '');
    ids.loopT.push(cmd({ type: 'readTorque' }).id ?? '');
  }
  deenergize(w, cmd, run);
}

/** Cierre: salida y electroimán apagados, perillas a cero, campo extinguido, cables quitados, sonda en su pinza. */
export function closeRoute(w: () => F22World, cmd: Cmd, run: Run) {
  deenergize(w, cmd, run);
  if (w().safety.block) cmd({ type: 'acknowledge' });
  cmd({ type: 'setCurrent', a: 0 });
  cmd({ type: 'emPower', on: false });
  cmd({ type: 'setField', t: 0 });
  until(w, run, () => Math.abs(w().em.b) < 0.001 && w().thermal.loop <= w().params.thermal.safeC, 120);
  wire(w, cmd, run, null);
  probeAt(w, cmd, run, 'rest');
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; montaje; calibración de B y L; F contra I (con la corriente invertida), contra
 * L y contra B en la balanza; varilla a cinco ángulos y espira a tres en el electroimán; cierre seguro.
 */
export function idealRouteCommandsF22(w: () => F22World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF22 {
  const ids = emptyRouteIdsF22();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F22) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  calibrateRoute(w, cmd, run, ids);
  currentRoute(w, cmd, run, ids);
  lengthRoute(w, cmd, run, ids);
  fieldRoute(w, cmd, run, ids);
  rodRoute(w, cmd, run, ids);
  loopRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
