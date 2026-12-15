/**
 * F27 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, el generador de funciones y el
 * osciloscopio al fondo, con el protoboard delante (filas IN, S, N1, N2 y GND, cuatro zócalos en serie, el zócalo `p`
 * y la llave de descarga); a su derecha, la bandeja de módulos, el medidor LCR y el multímetro con sus puntas.
 * A: seguridad (generador, llave y tablero) · B: circuito · C: generador · D: osciloscopio · E: LCR y multímetro · F: registro.
 */
import type { F27Object, F27ObjKind, Pose } from '../../simulation/f27-world/types';
import { GEOF27 } from '../../simulation/f27-world/geometry';

export type F27Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F27 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F27Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF27;

export const F27_STATIONS: F27Station[] = [
  { id: 'A', target: [60, 26, 6], dist: 140, elevation: 0.6 },
  { id: 'B', target: [90, 15, 2], dist: 85, elevation: 0.85 },
  { id: 'C', target: [35, 34, 9], dist: 60, elevation: 0.35 },
  { id: 'D', target: [100, 36, 12], dist: 85, elevation: 0.35 },
  { id: 'E', target: [268, 32, 5], dist: 90, elevation: 0.55 },
  { id: 'F', target: [160, 30, 8], dist: 330, elevation: 0.5 },
];

type ObjSpec = { id: string; kind: F27ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F27Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

const mid = (a: number, b: number) => (a + b) / 2;

/** Módulos del kit (id → tipo). */
export const PARTS_F27: Array<[string, F27ObjKind]> = [
  ['r10', 'resistor'], ['r100', 'resistor'], ['r680', 'resistor'], ['r2k2', 'resistor'], ['jw1', 'jumper'],
  ['l100m', 'inductor'], ['c100n', 'capacitor'], ['c220n', 'capacitor'], ['c10u', 'capacitor'], ['jw2', 'jumper'],
];

export function buildObjectsF27(): F27Object[] {
  return [
    O({ id: 'gen01', kind: 'generator', pose: P(mid(G.gen.x0, G.gen.x1), mid(G.gen.y0, G.gen.y1)) }),
    O({ id: 'scope01', kind: 'scope', pose: P(mid(G.scope.x0, G.scope.x1), mid(G.scope.y0, G.scope.y1)) }),
    O({ id: 'board01', kind: 'board', pose: P(mid(G.board.x0, G.board.x1), mid(G.board.y0, G.board.y1)) }),
    O({ id: 'lead01', kind: 'lead', pose: P(G.rows.IN, mid(G.jackY[0], G.jackY[1]), G.board.h), support: 'board01', movable: true }),
    O({ id: 'key01', kind: 'key', pose: P(mid(G.key.x0, G.key.x1), mid(G.key.y0, G.key.y1), G.board.h), support: 'board01' }),
    ...PARTS_F27.map(([id, kind]) => O({ id, kind, pose: P(G.tray[id][0], G.tray[id][1]), movable: true })),
    O({ id: 'lcr01', kind: 'lcr', pose: P(mid(G.lcr.x0, G.lcr.x1), mid(G.lcr.y0, G.lcr.y1)) }),
    O({ id: 'dmm01', kind: 'multimeter', pose: P(mid(G.dmm.x0, G.dmm.x1), mid(G.dmm.y0, G.dmm.y1)) }),
    O({ id: 'leads01', kind: 'leads', pose: P(mid(G.leadsHome.x0, G.leadsHome.x1), mid(G.leadsHome.y0, G.leadsHome.y1)), movable: true }),
    O({ id: 'ch1p', kind: 'scopeProbe', pose: P(G.scopeProbes.ch1p[0], G.scopeProbes.ch1p[1]), movable: true }),
    O({ id: 'ch2p', kind: 'scopeProbe', pose: P(G.scopeProbes.ch2p[0], G.scopeProbes.ch2p[1]), movable: true }),
    O({ id: 'gnd01', kind: 'groundClip', pose: P(G.scopeProbes.gnd01[0], G.scopeProbes.gnd01[1]), movable: true }),
  ];
}
