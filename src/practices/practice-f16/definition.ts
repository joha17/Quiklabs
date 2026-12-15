/**
 * F16 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, el área de calentamiento cerrada
 * (plancha con el baño y el termómetro de referencia), el baño de hielo, la pinza y el soporte de las sondas; luego el
 * soporte de los bloques, el calorímetro con su medidor, la balanza, la probeta, la jarra y el desecho; a la derecha,
 * las dos barras con la fuente caliente, los termopares, la regla y el registrador.
 * A: seguridad térmica · B: calorímetro · C: medición · D: muestras · E: conducción · F: libreta.
 */
import type { F16Object, F16ObjKind, Pose } from '../../simulation/f16-world/types';
import { GEOF16 } from '../../simulation/f16-world/geometry';

export type F16Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F16 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F16Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF16;

export const F16_STATIONS: F16Station[] = [
  { id: 'A', target: [65, 34, 14], dist: 170, elevation: 0.5 },
  { id: 'B', target: [200, 32, 6], dist: 85, elevation: 0.55 },
  { id: 'C', target: [278, 40, 8], dist: 120, elevation: 0.5 },
  { id: 'D', target: [150, 18, 4], dist: 95, elevation: 0.6 },
  { id: 'E', target: [425, 32, 8], dist: 130, elevation: 0.6 },
  { id: 'F', target: [270, 32, 10], dist: 420, elevation: 0.5 },
];

type ObjSpec = { id: string; kind: F16ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F16Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });
const mid = (b: number[]) => P((b[0] + b[1]) / 2, (b[2] + b[3]) / 2, b[4]);

export function buildObjectsF16(): F16Object[] {
  return [
    O({ id: 'hotplate01', kind: 'hotplate', pose: mid(G.hotplate.body) }),
    O({ id: 'bath01', kind: 'bath', pose: P(G.bath.x, G.bath.y, G.bath.z0), support: 'hotplate01' }),
    O({ id: 'thermo01', kind: 'thermometer', pose: P(G.thermo.x, G.thermo.y, G.thermo.z0), support: 'bath01' }),
    O({ id: 'ice01', kind: 'icebath', pose: P(G.ice.x, G.ice.y, 0) }),
    O({ id: 'tongs01', kind: 'tongs', pose: mid(G.tongs), movable: true }),
    O({ id: 'rack01', kind: 'rack', pose: mid(G.rack.base) }),
    O({ id: 'probe1', kind: 'probe', pose: P(108, 51, 6), support: 'rack01', movable: true }),
    O({ id: 'probe2', kind: 'probe', pose: P(124, 51, 6), support: 'rack01', movable: true }),
    O({ id: 'blockRack01', kind: 'blockRack', pose: mid(G.blockRack.box) }),
    O({ id: 'blockAl', kind: 'block', pose: P(G.blockRack.seat.blockAl[0], G.blockRack.seat.blockAl[1], G.blockRack.box[5]), support: 'blockRack01', movable: true }),
    O({ id: 'blockCu', kind: 'block', pose: P(G.blockRack.seat.blockCu[0], G.blockRack.seat.blockCu[1], G.blockRack.box[5]), support: 'blockRack01', movable: true }),
    O({ id: 'cal01', kind: 'calorimeter', pose: P(G.cal.x, G.cal.y, 0) }),
    O({ id: 'cup01', kind: 'cup', pose: P(G.cal.x, G.cal.y, G.cal.cupZ0), support: 'cal01', movable: true }),
    O({ id: 'lid01', kind: 'lid', pose: P(G.cal.x, G.cal.y, G.cal.h), support: 'cal01', movable: true }),
    O({ id: 'stirrer01', kind: 'stirrer', pose: P(G.cal.x, G.cal.stirY, G.cal.cupZ0), support: 'lid01' }),
    O({ id: 'meter01', kind: 'meter', pose: mid(G.meter) }),
    O({ id: 'balance01', kind: 'balance', pose: mid(G.balance.body) }),
    O({ id: 'cyl01', kind: 'cylinder', pose: P(G.cylinder.x, G.cylinder.y, 0), movable: true }),
    O({ id: 'jug01', kind: 'jug', pose: P(G.jug.x, G.jug.y, 0) }),
    O({ id: 'waste01', kind: 'waste', pose: P(G.waste.x, G.waste.y, 0) }),
    O({ id: 'barAl', kind: 'bar', pose: P(G.bars.x0 + G.bars.len / 2, G.bars.y.barAl, G.bars.z) }),
    O({ id: 'barCu', kind: 'bar', pose: P(G.bars.x0 + G.bars.len / 2, G.bars.y.barCu, G.bars.z) }),
    O({ id: 'source01', kind: 'source', pose: P(392, G.source.parkY, G.source.z0), movable: true }),
    O({ id: 'tc1', kind: 'tc', pose: P(G.tcPark.x[0], G.tcPark.y, G.tcPark.z), support: 'logger01', movable: true }),
    O({ id: 'tc2', kind: 'tc', pose: P(G.tcPark.x[1], G.tcPark.y, G.tcPark.z), support: 'logger01', movable: true }),
    O({ id: 'tc3', kind: 'tc', pose: P(G.tcPark.x[2], G.tcPark.y, G.tcPark.z), support: 'logger01', movable: true }),
    O({ id: 'ruler01', kind: 'ruler', pose: mid(G.ruler) }),
    O({ id: 'logger01', kind: 'logger', pose: mid(G.logger) }),
  ];
}
