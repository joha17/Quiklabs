/**
 * F29 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, la mesa de rayos: fuente con rendija,
 * filtro y tornillo de puntería; plataforma giratoria con el disco transportador y su traba; fotómetro en un brazo
 * alrededor del disco con su lector; bandeja con el espejo plano y el bloque semicircular. A la derecha, el banco de
 * espejos de 220 cm con su regla, el carro del espejo (aro y diafragma), la media pantalla y el objeto luminoso, y el
 * estuche con la lente y el espejo que no está montado.
 * A: seguridad · B: reflexión · C: refracción · D: espejos esféricos · E: análisis.
 */
import type { F29Object, F29ObjKind, Pose } from '../../simulation/f29-world/types';
import { GEOF29, carriageX } from '../../simulation/f29-world/geometry';

export type F29Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F29 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F29Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF29;

export const F29_STATIONS: F29Station[] = [
  { id: 'A', target: [300, 30, 0], dist: 440, elevation: 1.0 },
  { id: 'B', target: [G.P.x - 6, G.P.y, 3], dist: 75, elevation: 1.0 },
  { id: 'C', target: [G.P.x, G.P.y, 3], dist: 55, elevation: 1.1, azimuth: 0.15 },
  { id: 'D', target: [carriageX(60), G.bench.axisY, G.bench.axisZ - 2], dist: 150, elevation: 0.4, azimuth: 0.1 },
  { id: 'E', target: [(G.meter.x0 + G.meter.x1) / 2, (G.meter.y0 + G.meter.y1) / 2 - 6, 6], dist: 70, elevation: 0.55 },
];

type ObjSpec = { id: string; kind: F29ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F29Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });
const mid = (r: [number, number, number, number]) => [(r[0] + r[1]) / 2, (r[2] + r[3]) / 2] as const;

export function buildObjectsF29(): F29Object[] {
  const L = G.lamp;
  const B = G.bench;
  const [mx, my] = mid(G.mirrorAside);
  const [bx, by] = mid(G.blockAside);
  const [lx, ly] = mid(G.lensAside);
  const S = G.spareMirror;
  return [
    O({ id: 'lamp01', kind: 'lamp', pose: P((L.x0 + L.x1) / 2, (L.y0 + L.y1) / 2, 0), movable: true }),
    O({ id: 'platform01', kind: 'platform', pose: P(G.P.x, G.P.y, 0) }),
    O({ id: 'mirror01', kind: 'planeMirror', pose: P(mx, my, 0), support: 'case01', movable: true }),
    O({ id: 'block01', kind: 'block', pose: P(bx, by, 0), support: 'case01', movable: true }),
    O({ id: 'detector01', kind: 'detector', pose: P(G.P.x + G.detector.r, G.P.y, 0), support: 'platform01' }),
    O({ id: 'meter01', kind: 'meter', pose: P((G.meter.x0 + G.meter.x1) / 2, (G.meter.y0 + G.meter.y1) / 2, 0) }),
    O({ id: 'case01', kind: 'case', pose: P((G.case1.x0 + G.case1.x1) / 2, (G.case1.y0 + G.case1.y1) / 2, 0) }),
    O({ id: 'bench01', kind: 'bench', pose: P((B.x0 + B.x1) / 2, B.axisY, 0) }),
    O({ id: 'holder01', kind: 'mirrorHolder', pose: P(carriageX(10), B.axisY, 0), support: 'bench01' }),
    O({ id: 'screen01', kind: 'screen', pose: P(carriageX(120), B.axisY, 0), support: 'bench01' }),
    O({ id: 'objlamp01', kind: 'objectLamp', pose: P(carriageX(170), B.axisY, 0), support: 'bench01' }),
    O({ id: 'case02', kind: 'case', pose: P((G.case2.x0 + G.case2.x1) / 2, (G.case2.y0 + G.case2.y1) / 2, 0) }),
    O({ id: 'lens01', kind: 'lens', pose: P(lx, ly, 0), support: 'case02', movable: true }),
    O({ id: 'concave01', kind: 'sphericalMirror', pose: P((S[0] + S[1]) / 2 + 12, (S[2] + S[3]) / 2, 0), support: 'case02', movable: true }),
    O({ id: 'convex01', kind: 'sphericalMirror', pose: P((S[0] + S[1]) / 2, (S[2] + S[3]) / 2, 0), support: 'case02', movable: true }),
  ];
}
