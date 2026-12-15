/**
 * F24 — estaciones e instrumental sobre la mesada de 560 × 64 cm. En el centro, la placa base con el generador: la
 * manivela y su engranaje a la izquierda, el torquímetro en el eje, el cárter transparente con el rotor, los imanes,
 * los anillos rozantes, las escobillas, el freno y el pasador; a su derecha el tacómetro, la bornera y la pinza de
 * corriente. Más a la derecha, la caja de carga, el multímetro y, al fondo, el analizador. A la izquierda, el soporte
 * de cartuchos de repuesto.
 * A: seguridad · B: módulo rotacional · C: accionamiento · D: circuito · E: análisis · F: libreta.
 */
import type { F24Object, F24ObjKind, Pose } from '../../simulation/f24-world/types';
import { GEOF24 } from '../../simulation/f24-world/geometry';

export type F24Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F24 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F24Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF24;
const mid = (a: number, b: number) => (a + b) / 2;

export const F24_STATIONS: F24Station[] = [
  { id: 'A', target: [mid(G.guard.x0, G.guard.x1), G.axisY, 12], dist: 120, elevation: 0.55 },
  { id: 'B', target: [mid(G.magnets.x0, G.rings.x1), G.axisY, 16], dist: 60, elevation: 0.75 },
  { id: 'C', target: [192, G.crank.axisY, 14], dist: 70, elevation: 0.45, azimuth: -0.35 },
  { id: 'D', target: [320, 30, 10], dist: 120, elevation: 0.55 },
  { id: 'E', target: [mid(G.scope.x0, G.scope.x1), G.scope.y0, 20], dist: 95, elevation: 0.3 },
  { id: 'F', target: [280, 30, 8], dist: 360, elevation: 0.55 },
];

type ObjSpec = { id: string; kind: F24ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F24Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

export function buildObjectsF24(): F24Object[] {
  const R = G.rack;
  const cx = mid(R.cx0, R.cx1);
  return [
    O({ id: 'base01', kind: 'base', pose: P(mid(G.plate.x0, G.plate.x1), mid(G.plate.y0, G.plate.y1), 0) }),
    O({ id: 'crank01', kind: 'crank', pose: P(mid(G.crank.shaftX0, G.crank.shaftX1), G.crank.axisY, G.plate.h) }),
    O({ id: 'torque01', kind: 'torque', pose: P(mid(G.torque.x0, G.torque.x1), G.axisY, G.plate.h) }),
    O({ id: 'guard01', kind: 'guard', pose: P(mid(G.guard.x0, G.guard.x1), mid(G.guard.y0, G.guard.y1), G.plate.h) }),
    O({ id: 'rotor01', kind: 'rotor', pose: P(mid(G.coil.x0, G.coil.x1), G.axisY, G.axisZ) }),
    O({ id: 'magnets01', kind: 'magnets', pose: P(mid(G.magnets.x0, G.magnets.x1), G.axisY, G.plate.h) }),
    O({ id: 'brushes01', kind: 'brushes', pose: P(mid(G.brushes.x0, G.brushes.x1), mid(G.brushes.y0, G.brushes.y1), G.brushes.downZ0) }),
    O({ id: 'brake01', kind: 'brake', pose: P(mid(G.brake.x0, G.brake.x1), G.axisY, G.axisZ) }),
    O({ id: 'pin01', kind: 'pin', pose: P(mid(G.pin.holder.x0, G.pin.holder.x1), mid(G.pin.holder.y0, G.pin.holder.y1), G.pin.z), support: 'guard01', movable: true }),
    O({ id: 'tacho01', kind: 'tacho', pose: P(mid(G.tacho.x0, G.tacho.x1), mid(G.tacho.y0, G.tacho.y1), G.plate.h) }),
    O({ id: 'terminals01', kind: 'terminals', pose: P(mid(G.terminals.x0, G.terminals.x1), mid(G.terminals.y0, G.terminals.y1), G.plate.h) }),
    O({ id: 'probe01', kind: 'probe', pose: P(mid(G.probe.x0, G.probe.x1), mid(G.probe.y0, G.probe.y1), G.plate.h) }),
    O({ id: 'load01', kind: 'load', pose: P(mid(G.load.x0, G.load.x1), mid(G.load.y0, G.load.y1), 0) }),
    O({ id: 'vm01', kind: 'voltmeter', pose: P(mid(G.voltmeter.x0, G.voltmeter.x1), mid(G.voltmeter.y0, G.voltmeter.y1), 0) }),
    O({ id: 'scope01', kind: 'scope', pose: P(mid(G.scope.x0, G.scope.x1), mid(G.scope.y0, G.scope.y1), 0) }),
    O({ id: 'rack01', kind: 'rack', pose: P(mid(R.x0, R.x1), mid(R.y0, R.y1), 0) }),
    O({ id: 'cart50', kind: 'cartridge', pose: P(cx, R.seats[50], R.h), support: 'rack01', movable: true }),
    O({ id: 'cart100', kind: 'cartridge', pose: P(mid(G.coil.x0, G.coil.x1), G.axisY, G.axisZ), support: 'rotor01', movable: true }),
    O({ id: 'cart200', kind: 'cartridge', pose: P(cx, R.seats[200], R.h), support: 'rack01', movable: true }),
  ];
}
