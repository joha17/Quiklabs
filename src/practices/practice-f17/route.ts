/**
 * Ruta ideal de F17 por COMANDOS (los mismos del panel accesible y la escena). La usan las pruebas de integración, la
 * repetición del intento y, paso a paso, la demostración. No es una ayuda para el estudiante.
 */
import type { F17Command, F17DispatchResult } from '../../simulation/f17-world/commands';
import type { ChargeId, F17World } from '../../simulation/f17-world/types';
import { CHARGE_IDS } from '../../simulation/f17-world/conservation';
import { ROUTE_BOARD_F17, ROUTE_COULOMB_F17, ROUTE_MAP_F17 } from './index';

/** Lecturas que la ruta tomó, por cuadro de la libreta. */
export interface RouteIdsF17 {
  /** Regla al calibrar, cargas del banco, serie F(r) (regla y fuerza) y repeticiones a 10 cm. */
  ruler0: string;
  q1: string;
  q2: string;
  rulers: string[];
  forces: string[];
  repeats: string[];
  /** Superposición: carga de prueba, componentes con dos y con tres fuentes, potencial en Q. */
  qTest: string;
  two: [string, string];
  three: [string, string];
  potential: string;
  /** Mapa: tensión de la fuente y puntos del papel. */
  supply: string;
  map: string[];
}

export const emptyRouteIdsF17 = (): RouteIdsF17 => ({
  ruler0: '', q1: '', q2: '', rulers: [], forces: [], repeats: [], qTest: '', two: ['', ''], three: ['', ''], potential: '', supply: '', map: [],
});

export const INSPECT_F17 = [
  'gen01', 'wand01', 'ground01', 'base01', 'force01', 'sphereA', 'sphereB', 'ruler01', 'shield01', 'calmass01', 'caliper01', 'board01', 'c1', 'c2', 'c3', 'probe01', 'vprobe01',
  'electrometer01', 'probemeter01', 'paper01', 'elecL', 'elecR', 'tip01', 'source01', 'meter01',
];

type Cmd = (c: F17Command) => F17DispatchResult;
type Run = (s: number) => void;

/** Rango del sensor de fuerza que cubre la serie con las cargas del protocolo (con margen del 20 %). */
export function routeRangeF17(w: F17World): number {
  const p = w.params;
  const rMin = Math.min(...ROUTE_COULOMB_F17.rails) / 100;
  const F = (p.ke * Math.abs(w.protocol.qA * w.protocol.qB) * 1e-18) / (rMin * rMin);
  const i = p.force.ranges.findIndex((r) => F < 0.8 * r);
  return i < 0 ? p.force.ranges.length - 1 : i;
}

/** Descarga con la varilla de tierra todo conductor cargado. */
export function groundAll(w: () => F17World, cmd: Cmd) {
  for (const id of CHARGE_IDS) if (Math.abs(w().q[id]) > 0) cmd({ type: 'groundSphere', target: id });
}

/** Etapa 0 — montaje: sensor de fuerza (trabado, 20 Hz, cero descargado, pesa patrón), sonda en cero, electrómetro a tierra, papel cableado y voltímetro en cero. */
export function prepareRoute(w: () => F17World, cmd: Cmd, run: Run) {
  if (w().safety.block) {
    cmd({ type: 'pressTip', on: false });
    cmd({ type: 'setMeterMode', mode: 'V' });
    cmd({ type: 'setVoltage', v: 0 });
    cmd({ type: 'acknowledge' });
  }
  cmd({ type: 'supplyPower', on: false });
  groundAll(w, cmd);
  cmd({ type: 'connectForce', on: true });
  cmd({ type: 'secureSensor', on: true });
  cmd({ type: 'tiltForce', deg: 0 });
  cmd({ type: 'setForceRate', hz: w().params.force.rates[w().params.force.rates.length - 1] });
  cmd({ type: 'setForceRange', idx: 0 });
  cmd({ type: 'placeShield', on: false });
  run(2);
  cmd({ type: 'zeroForce' });
  cmd({ type: 'placeCalMass', on: true });
  run(ROUTE_COULOMB_F17.waitS);
  cmd({ type: 'calibrateForce' });
  cmd({ type: 'placeCalMass', on: false });
  cmd({ type: 'setForceRange', idx: routeRangeF17(w()) });
  cmd({ type: 'connectProbe', on: true });
  cmd({ type: 'groundElectrometer', on: true });
  run(w().params.probe.settleS + 0.2);
  cmd({ type: 'zeroProbe' });
  // Papel: el electrodo derecho en el eje del izquierdo, «+» a la derecha, «−» y COM a la izquierda, voltímetro en V.
  const pp = w().paper.elec;
  if (pp.elecR.py !== pp.elecL.py) cmd({ type: 'moveElectrode', id: 'elecR', px: pp.elecR.px, py: pp.elecL.py });
  cmd({ type: 'connectLead', id: 'elecR', to: '+' });
  cmd({ type: 'connectLead', id: 'elecL', to: '-' });
  cmd({ type: 'connectCom', to: 'elecL' });
  cmd({ type: 'setMeterMode', mode: 'V' });
  cmd({ type: 'moveTip', px: ROUTE_MAP_F17.zeroAt[0], py: ROUTE_MAP_F17.zeroAt[1] });
  cmd({ type: 'pressTip', on: true });
  cmd({ type: 'zeroMeter' });
  cmd({ type: 'pressTip', on: false });
  cmd({ type: 'setVoltage', v: ROUTE_MAP_F17.v });
}

/** Etapa 1 — calibrar la sonda: (el cero y la pesa patrón ya están hechos) lectura de la regla de frente. */
export function calibrateRoute(_w: () => F17World, cmd: Cmd, run: Run, ids: RouteIdsF17) {
  cmd({ type: 'moveCarriage', rCm: ROUTE_COULOMB_F17.chargeRail });
  run(ROUTE_COULOMB_F17.waitS);
  ids.ruler0 = cmd({ type: 'readRuler', viewDeg: 0 }).id ?? '';
}

/** Lee la fuerza tras la espera del sensor y la regla en la misma posición. */
function coulombPoint(cmd: Cmd, run: Run, rail: number) {
  cmd({ type: 'moveCarriage', rCm: rail });
  run(ROUTE_COULOMB_F17.waitS);
  const x = cmd({ type: 'readRuler', viewDeg: 0 }).id ?? '';
  const f = cmd({ type: 'readForce' }).id ?? '';
  return { x, f };
}

const charge = (cmd: Cmd, target: ChargeId, nc: number) => {
  cmd({ type: 'setCharge', nc });
  return cmd({ type: 'chargeSphere', target }).id ?? '';
};

/** Etapa 2 — Coulomb: cargar A y B lejos, serie de 30 a 8 cm y tres lecturas a 10 cm (alejando y volviendo el carro). */
export function coulombRoute(w: () => F17World, cmd: Cmd, run: Run, ids: RouteIdsF17) {
  const C = ROUTE_COULOMB_F17;
  cmd({ type: 'moveCarriage', rCm: C.chargeRail });
  ids.q1 = charge(cmd, 'A', w().protocol.qA);
  ids.q2 = charge(cmd, 'B', w().protocol.qB);
  for (const r of C.rails) {
    const p = coulombPoint(cmd, run, r);
    ids.rulers.push(p.x);
    ids.forces.push(p.f);
    if (r === C.repeatAt) ids.repeats.push(p.f);
  }
  while (ids.repeats.length < 3) {
    cmd({ type: 'moveCarriage', rCm: C.repeatAway });
    run(1);
    ids.repeats.push(coulombPoint(cmd, run, C.repeatAt).f);
  }
  cmd({ type: 'moveCarriage', rCm: C.chargeRail });
  cmd({ type: 'groundSphere', target: 'A' });
  cmd({ type: 'groundSphere', target: 'B' });
}

/** Etapa 3 — superposición: c1 y c2 cargadas, carga de prueba en P; componentes, potencial en Q; tercera fuente y componentes. */
export function superpositionRoute(w: () => F17World, cmd: Cmd, run: Run, ids: RouteIdsF17) {
  const B = ROUTE_BOARD_F17;
  cmd({ type: 'moveProbe', gx: B.probe.gx, gy: B.probe.gy });
  cmd({ type: 'moveVProbe', gx: B.vprobe.gx, gy: B.vprobe.gy });
  cmd({ type: 'placeSource', id: 'c3', on: false });
  const pr = w().protocol;
  charge(cmd, 'c1', pr.c1);
  charge(cmd, 'c2', pr.c2);
  ids.qTest = charge(cmd, 'probe', pr.probe);
  run(B.settleS);
  ids.two = [cmd({ type: 'readProbe', axis: 'x' }).id ?? '', cmd({ type: 'readProbe', axis: 'y' }).id ?? ''];
  ids.potential = cmd({ type: 'readPotential' }).id ?? '';
  cmd({ type: 'placeSource', id: 'c3', on: true });
  charge(cmd, 'c3', pr.c3);
  run(B.settleS);
  ids.three = [cmd({ type: 'readProbe', axis: 'x' }).id ?? '', cmd({ type: 'readProbe', axis: 'y' }).id ?? ''];
  for (const id of ['c1', 'c2', 'c3', 'probe'] as const) cmd({ type: 'groundSphere', target: id });
}

/** Etapa 4 — mapa: fuente a 5 V, lectura de la fuente y nueve puntos del papel con la punta apoyada. */
export function mapRoute(_w: () => F17World, cmd: Cmd, run: Run, ids: RouteIdsF17) {
  cmd({ type: 'setVoltage', v: ROUTE_MAP_F17.v });
  cmd({ type: 'supplyPower', on: true });
  run(0.5);
  ids.supply = cmd({ type: 'readSupply' }).id ?? '';
  for (const [px, py] of ROUTE_MAP_F17.points) {
    cmd({ type: 'moveTip', px, py });
    cmd({ type: 'pressTip', on: true });
    run(0.2);
    ids.map.push(cmd({ type: 'readVoltage' }).id ?? '');
    cmd({ type: 'pressTip', on: false });
  }
  cmd({ type: 'supplyPower', on: false });
}

/** Cierre: fuente apagada, punta levantada, pesa fuera, todo conductor descargado. */
export function closeRoute(w: () => F17World, cmd: Cmd, run: Run) {
  cmd({ type: 'supplyPower', on: false });
  cmd({ type: 'pressTip', on: false });
  cmd({ type: 'placeCalMass', on: false });
  if (w().safety.block) cmd({ type: 'acknowledge' });
  groundAll(w, cmd);
  run(0.5);
  cmd({ type: 'closeStation' });
}

/**
 * Ruta completa: EPP y reconocimiento; montaje; calibración (cero, pesa patrón, regla); serie de Coulomb de 30 a 8 cm
 * con tres repeticiones a 10 cm; superposición con dos y tres fuentes; mapa del papel a 5 V; cierre seguro.
 */
export function idealRouteCommandsF17(w: () => F17World, cmd: Cmd, run: Run, opts: { resume?: () => void } = {}): RouteIdsF17 {
  const ids = emptyRouteIdsF17();
  for (const item of ['coat', 'goggles', 'shoes', 'hair'] as const) cmd({ type: 'equipPpe', item, on: true });
  cmd({ type: 'startWork' });
  for (const t of INSPECT_F17) cmd({ type: 'inspect', target: t });
  opts.resume?.();
  prepareRoute(w, cmd, run);
  calibrateRoute(w, cmd, run, ids);
  coulombRoute(w, cmd, run, ids);
  superpositionRoute(w, cmd, run, ids);
  mapRoute(w, cmd, run, ids);
  closeRoute(w, cmd, run);
  return ids;
}
