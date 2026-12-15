/**
 * F26 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, la fuente y el osciloscopio detrás
 * del tablero LC con las palancas S1 y S2, la barrera de descarga, los zócalos y los bornes; a su derecha, la bandeja
 * de capacitores y bobinas y el multímetro LCR con sus puntas.
 * A: seguridad (fuente y barrera) · B: módulo LC · C: conmutación · D: osciloscopio · E: análisis · F: libreta.
 */
import type { F26Object, F26ObjKind, Pose } from '../../simulation/f26-world/types';
import { GEOF26 } from '../../simulation/f26-world/geometry';

export type F26Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F26 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F26Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF26;

export const F26_STATIONS: F26Station[] = [
  { id: 'A', target: [46, 26, 8], dist: 95, elevation: 0.55, azimuth: 0.25 },
  { id: 'B', target: [118, 15, 2], dist: 80, elevation: 0.85 },
  { id: 'C', target: [52, 13, 3], dist: 50, elevation: 0.8 },
  { id: 'D', target: [100, 36, 12], dist: 105, elevation: 0.45 },
  { id: 'E', target: [86, 36, 15], dist: 70, elevation: 0.2 },
  { id: 'F', target: [150, 28, 6], dist: 240, elevation: 0.55 },
];

type ObjSpec = { id: string; kind: F26ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F26Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

const mid = (a: number, b: number) => (a + b) / 2;

export function buildObjectsF26(): F26Object[] {
  const T = G.tray;
  return [
    O({ id: 'supply01', kind: 'supply', pose: P(mid(G.supply.x0, G.supply.x1), mid(G.supply.y0, G.supply.y1)) }),
    O({ id: 'scope01', kind: 'scope', pose: P(mid(G.scope.x0, G.scope.x1), mid(G.scope.y0, G.scope.y1)) }),
    O({ id: 'board01', kind: 'board', pose: P(mid(G.board.x0, G.board.x1), mid(G.board.y0, G.board.y1)) }),
    O({ id: 'switch01', kind: 'switch', pose: P(mid(G.sw.x0, G.sw.x1), mid(G.sw.y0, G.sw.y1), G.board.h), support: 'board01' }),
    O({ id: 'c100u', kind: 'capacitor', pose: P(T.c100u[0], T.c100u[1]), movable: true }),
    O({ id: 'c47u', kind: 'capacitor', pose: P(T.c47u[0], T.c47u[1]), movable: true }),
    O({ id: 'ce100', kind: 'capacitor', pose: P(T.ce100[0], T.ce100[1]), movable: true }),
    O({ id: 'l100m', kind: 'inductor', pose: P(T.l100m[0], T.l100m[1]), movable: true }),
    O({ id: 'l220m', kind: 'inductor', pose: P(T.l220m[0], T.l220m[1]), movable: true }),
    O({ id: 'lhr', kind: 'inductor', pose: P(T.lhr[0], T.lhr[1]), movable: true }),
    O({ id: 'dmm01', kind: 'multimeter', pose: P(mid(G.dmm.x0, G.dmm.x1), mid(G.dmm.y0, G.dmm.y1)) }),
    O({ id: 'probes01', kind: 'probes', pose: P(mid(G.probesHome.x0, G.probesHome.x1), mid(G.probesHome.y0, G.probesHome.y1)), movable: true }),
    O({ id: 'ch1p', kind: 'scopeProbe', pose: P(G.hooks.ch1p[0], G.hooks.ch1p[1]), movable: true }),
    O({ id: 'gnd01', kind: 'groundClip', pose: P(G.hooks.gnd01[0], G.hooks.gnd01[1]), movable: true }),
    O({ id: 'clamp01', kind: 'clamp', pose: P(G.hooks.clamp01[0], G.hooks.clamp01[1]), movable: true }),
  ];
}
