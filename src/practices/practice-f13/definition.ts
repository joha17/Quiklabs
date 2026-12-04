/**
 * F13 — estaciones e instrumental sobre la mesada de 560 × 64 cm. El soporte de 120 cm con el resorte, el gato con el
 * detector de movimiento, la protección y la placa de referencia a la izquierda; el registrador, el soporte de masas y
 * la balanza al centro; el soporte del péndulo con su transportador, la regla y la fotopuerta a la derecha (lejos del
 * resorte: el balín barre ±150 cm en x a 90°).
 * A: resorte · B: detector · C: péndulo · D: calibración · E: vista lateral · F: registro.
 */
import type { F13Object, F13ObjKind, Pose } from '../../simulation/f13-world/types';
import { GEOF13 } from '../../simulation/f13-world/geometry';

export type F13Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F13 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F13Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF13;

export const F13_STATIONS: F13Station[] = [
  { id: 'A', target: [160, 26, 60], dist: 230, elevation: 0.12, azimuth: 0.25 },
  { id: 'B', target: [155, 26, 14], dist: 72, elevation: 0.35 },
  { id: 'C', target: [298, 30, 96], dist: 290, elevation: 0.08 },
  { id: 'D', target: [222, 26, 8], dist: 85, elevation: 0.5 },
  { id: 'E', target: [150, 26, 78], dist: 150, elevation: 0.05, azimuth: Math.PI / 2 - 0.4 },
  { id: 'F', target: [230, 32, 70], dist: 420, elevation: 0.2 },
];

type ObjSpec = { id: string; kind: F13ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F13Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

export function buildObjectsF13(): F13Object[] {
  return [
    O({ id: 'stand01', kind: 'stand', pose: P(G.stand.x, G.stand.y, 0) }),
    O({ id: 'spring01', kind: 'spring', pose: P(G.axisX, G.axisY, G.hookZ), support: 'stand01' }),
    O({ id: 'hanger01', kind: 'hanger', pose: P(G.rack.hangX, G.rack.postY, 0), support: 'rack01', movable: true }),
    O({ id: 'rack01', kind: 'rack', pose: P(G.rack.x, G.rack.y, 0) }),
    O({ id: 'vane01', kind: 'vane', pose: P(G.rack.vaneX, G.rack.vaneY, 0), support: 'rack01', movable: true }),
    O({ id: 'jack01', kind: 'jack', pose: P(G.axisX, G.axisY, G.stand.h), support: 'stand01' }),
    O({ id: 'sensor01', kind: 'sensor', pose: P(G.axisX, G.axisY, G.stand.h + G.jack.h0), support: 'jack01' }),
    O({ id: 'guard01', kind: 'guard', pose: P(G.guard.offX, G.guard.offY, 0), movable: true }),
    O({ id: 'ref01', kind: 'reference', pose: P(G.reference.x, G.reference.y, 0) }),
    O({ id: 'logger01', kind: 'logger', pose: P(G.logger.x, G.logger.y, 0) }),
    O({ id: 'balance01', kind: 'balance', pose: P(G.balance.x, G.balance.y, 0) }),
    O({ id: 'pstand01', kind: 'pstand', pose: P(G.pstand.x, G.pstand.y, 0) }),
    O({ id: 'pivot01', kind: 'pivot', pose: P(G.pivot.x, G.pivot.y, G.pivot.z), support: 'pstand01' }),
    O({ id: 'bob01', kind: 'bob', pose: P(G.pivot.x, G.pivot.y, G.pivot.z - 100), support: 'pivot01', movable: true }),
    O({ id: 'protractor01', kind: 'protractor', pose: P(G.pivot.x, G.protractor.y, G.pivot.z), support: 'pstand01' }),
    O({ id: 'scale01', kind: 'scale', pose: P(G.scale.x, G.scale.y, G.scale.z0), support: 'pstand01' }),
    O({ id: 'gate01', kind: 'gate', pose: P(G.pivot.x, G.pivot.y, 40), support: 'pstand01', movable: true }),
  ];
}
