/**
 * F14 — estaciones e instrumental sobre la mesada de 560 × 64 cm. La base pesada con la guía, el carro, el resorte,
 * el motor con la excéntrica y la cubierta, los topes y el émbolo viscoso ocupan el centro izquierdo (x 100–290); la
 * cámara de posición mira la guía desde atrás; el registrador está a la derecha.
 * A: oscilador · B: amortiguador · C: forzador · D: sensores · E: protección · F: análisis.
 */
import type { F14Object, F14ObjKind, Pose } from '../../simulation/f14-world/types';
import { GEOF14 } from '../../simulation/f14-world/geometry';

export type F14Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F14 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F14Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF14;

export const F14_STATIONS: F14Station[] = [
  { id: 'A', target: [196, 28, 8], dist: 95, elevation: 0.42 },
  { id: 'B', target: [246, 30, 9], dist: 70, elevation: 0.38, azimuth: 0.35 },
  { id: 'C', target: [134, 26, 12], dist: 100, elevation: 0.4, azimuth: -0.3 },
  { id: 'D', target: [218, 40, 14], dist: 120, elevation: 0.3, azimuth: 0.25 },
  { id: 'E', target: [200, 24, 6], dist: 55, elevation: 0.75 },
  { id: 'F', target: [270, 36, 14], dist: 260, elevation: 0.32 },
];

type ObjSpec = { id: string; kind: F14ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F14Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

export function buildObjectsF14(): F14Object[] {
  const B = G.base;
  return [
    O({ id: 'base01', kind: 'base', pose: P((B.x0 + B.x1) / 2, G.axisY, 0) }),
    O({ id: 'rail01', kind: 'rail', pose: P((G.rail.x0 + G.rail.x1) / 2, G.axisY, B.h), support: 'base01' }),
    O({ id: 'glider01', kind: 'glider', pose: P(G.eqX, G.axisY, G.glider.z0), support: 'rail01' }),
    O({ id: 'spring01', kind: 'spring', pose: P(319, 59, 0) }),
    O({ id: 'damper01', kind: 'damper', pose: P((G.damper.x0 + G.damper.x1) / 2, G.damper.parkY, 0) }),
    O({ id: 'motor01', kind: 'motor', pose: P((G.motor.x0 + G.motor.x1) / 2, G.axisY, B.h), support: 'base01' }),
    O({ id: 'ecc01', kind: 'eccentric', pose: P(G.ecc.cx, G.ecc.y0, G.ecc.cz), support: 'motor01' }),
    O({ id: 'stops01', kind: 'stops', pose: P(G.stops.stowX + 3.5, G.stops.stowY, 0) }),
    O({ id: 'cover01', kind: 'cover', pose: P((G.cover.x0 + G.cover.x1) / 2, 45, 0), movable: true }),
    O({ id: 'camera01', kind: 'camera', pose: P(G.camera.x, G.camera.y, 0) }),
    O({ id: 'card01', kind: 'card', pose: P(G.card.asideX + 10, G.card.asideY + 8, 0), movable: true }),
    O({ id: 'accel01', kind: 'accel', pose: P(G.eqX, G.axisY, G.glider.z1), support: 'glider01' }),
    O({ id: 'force01', kind: 'force', pose: P(G.anchor.x + 3.5, G.axisY, G.axisZ), support: 'ecc01' }),
    O({ id: 'logger01', kind: 'logger', pose: P(G.logger.x, G.logger.y, 0) }),
  ];
}
