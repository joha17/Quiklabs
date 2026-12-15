/**
 * F21 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, la brújula y la bandeja de imanes;
 * luego el tablero con la cuadrícula de 40 × 40 cm y el pórtico X/Y de la sonda Hall 1; el teslámetro y el
 * inclinómetro con el selector de sitio; a la derecha, el marco cuadrado de la bobina con la sonda 2 en su eje, el
 * carrete, el termopar, el amperímetro, el inversor y la fuente.
 * A: mesa y seguridad · B: banco de campo · C: mapa vectorial · D: campo terrestre · E: bobina · F: registro.
 */
import type { F21Object, F21ObjKind, Pose } from '../../simulation/f21-world/types';
import { GEOF21, gridTop } from '../../simulation/f21-world/geometry';

export type F21Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F21 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F21Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF21;

export const F21_STATIONS: F21Station[] = [
  { id: 'A', target: [48, 32, 3], dist: 95, elevation: 0.75 },
  { id: 'B', target: [170, 32, 8], dist: 135, elevation: 0.62 },
  { id: 'C', target: [170, 32, 5], dist: 95, elevation: 1.1 },
  { id: 'D', target: [262, 38, 8], dist: 110, elevation: 0.5 },
  { id: 'E', target: [420, 34, 12], dist: 150, elevation: 0.45 },
  { id: 'F', target: [280, 32, 10], dist: 420, elevation: 0.5 },
];

type ObjSpec = { id: string; kind: F21ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F21Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });
const mid = (a: number, b: number) => (a + b) / 2;

export function buildObjectsF21(): F21Object[] {
  const F = G.frame;
  return [
    O({ id: 'compass01', kind: 'compass', pose: P(G.compass.homeX, G.compass.homeY, 0), movable: true }),
    O({ id: 'tray01', kind: 'tray', pose: P(mid(G.tray.x0, G.tray.x1), mid(G.tray.y0, G.tray.y1), 0) }),
    O({ id: 'magnet01', kind: 'magnet', pose: P(G.tray.slotX, G.tray.slotY, G.tray.h), support: 'tray', movable: true }),
    O({ id: 'grid01', kind: 'grid', pose: P(G.grid.cx, G.grid.cy, 0) }),
    O({ id: 'probe1', kind: 'probe', pose: P(G.grid.cx - 18, G.grid.cy - 18, gridTop), support: 'grid01' }),
    O({ id: 'iron01', kind: 'iron', pose: P(G.iron.homeX, G.iron.homeY, 0), movable: true }),
    O({ id: 'teslameter01', kind: 'teslameter', pose: P(mid(G.tesla.x0, G.tesla.x1), mid(G.tesla.y0, G.tesla.y1), 0) }),
    O({ id: 'dip01', kind: 'dip', pose: P(G.dip.x, G.dip.y, 0) }),
    O({ id: 'frame01', kind: 'frame', pose: P(F.cx, F.cy, 0) }),
    O({ id: 'probe2', kind: 'probe', pose: P(F.cx, F.cy + G.probe2.sMin, F.cz), support: 'frame01' }),
    O({ id: 'spool01', kind: 'spool', pose: P(G.spool.x, G.spool.y, 0) }),
    O({ id: 'thermo01', kind: 'thermo', pose: P(mid(G.thermo.x0, G.thermo.x1), mid(G.thermo.y0, G.thermo.y1), 0) }),
    O({ id: 'ammeter01', kind: 'ammeter', pose: P(mid(G.ammeter.x0, G.ammeter.x1), mid(G.ammeter.y0, G.ammeter.y1), 0) }),
    O({ id: 'reverser01', kind: 'reverser', pose: P(mid(G.reverser.x0, G.reverser.x1), mid(G.reverser.y0, G.reverser.y1), 0) }),
    O({ id: 'supply01', kind: 'supply', pose: P(mid(G.supply.x0, G.supply.x1), mid(G.supply.y0, G.supply.y1), 0) }),
  ];
}
