/**
 * F19 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, la fuente de laboratorio con sus
 * cables; delante, la bandeja con los tres resistores y la lámpara en sus pinzas de prueba; en el centro, la
 * protoboard didáctica y los puentes; a la derecha, los dos multímetros, el patrón de 1 V y el lector del termopar.
 * A: protoboard · B: fuente · C: componentes · D: multímetros y patrón · E: lámpara · F: análisis.
 */
import type { F19Object, F19ObjKind, Pose } from '../../simulation/f19-world/types';
import { GEOF19 } from '../../simulation/f19-world/geometry';

export type F19Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F19 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F19Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF19;

export const F19_STATIONS: F19Station[] = [
  { id: 'A', target: [216, 18, 2], dist: 80, elevation: 0.9 },
  { id: 'B', target: [132, 36, 10], dist: 70, elevation: 0.35 },
  { id: 'C', target: [162, 14, 2], dist: 60, elevation: 0.85 },
  { id: 'D', target: [280, 40, 11], dist: 80, elevation: 0.35 },
  { id: 'E', target: [212, 18, 4], dist: 55, elevation: 0.6 },
  { id: 'F', target: [220, 30, 8], dist: 260, elevation: 0.5 },
];

type ObjSpec = { id: string; kind: F19ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F19Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

const mid = (a: number, b: number) => (a + b) / 2;

export function buildObjectsF19(): F19Object[] {
  const B = G.board;
  const S = G.supply;
  const T = G.tray;
  const M = G.meters;
  return [
    O({ id: 'board01', kind: 'board', pose: P(mid(B.x0, B.x1), mid(B.y0, B.y1), 0) }),
    O({ id: 'ps01', kind: 'supply', pose: P(mid(S.x0, S.x1), mid(S.y0, S.y1), 0) }),
    O({ id: 'tray01', kind: 'tray', pose: P(mid(T.x0, T.x1), mid(T.y0, T.y1), 0) }),
    O({ id: 'r10', kind: 'resistor', pose: P(T.slots.r10, T.y, T.h), support: 'tray01' }),
    O({ id: 'r50', kind: 'resistor', pose: P(T.slots.r50, T.y, T.h), support: 'tray01' }),
    O({ id: 'r100', kind: 'resistor', pose: P(T.slots.r100, T.y, T.h), support: 'tray01' }),
    O({ id: 'lamp', kind: 'lamp', pose: P(T.slots.lamp, T.y, T.h), support: 'tray01' }),
    O({ id: 'mm1', kind: 'meter', pose: P(mid(M.m1.x0, M.m1.x1), mid(M.y0, M.y1), 0) }),
    O({ id: 'mm2', kind: 'meter', pose: P(mid(M.m2.x0, M.m2.x1), mid(M.y0, M.y1), 0) }),
    O({ id: 'ref01', kind: 'reference', pose: P(mid(G.ref.x0, G.ref.x1), mid(G.ref.y0, G.ref.y1), 0) }),
    O({ id: 'thermo01', kind: 'thermocouple', pose: P(mid(G.thermo.x0, G.thermo.x1), mid(G.thermo.y0, G.thermo.y1), 0) }),
    O({ id: 'leads', kind: 'lead', pose: P(149, 31, 0), support: 'ps01' }),
    O({ id: 'jumpers', kind: 'jumper', pose: P(241, 16, 0) }),
  ];
}
