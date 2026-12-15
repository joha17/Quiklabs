/**
 * F18 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, la fuente-generador y el
 * osciloscopio detrás del tablero de conexiones con el conmutador, la llave de descarga y los módulos enchufables; a su
 * derecha, la bandeja de repuestos y el multímetro con sus puntas. Más a la derecha, el capacitor de placas sobre su
 * riel con el vernier, la lámina dieléctrica y la galga, y al final la batería y el electrómetro con el patrón.
 * A: circuito y osciloscopio · B: placas · C: multímetro · D: conmutador · E: electrómetro y vernier · F: análisis.
 */
import type { F18Object, F18ObjKind, Pose } from '../../simulation/f18-world/types';
import { GEOF18 } from '../../simulation/f18-world/geometry';

export type F18Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F18 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F18Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF18;

export const F18_STATIONS: F18Station[] = [
  { id: 'A', target: [92, 28, 8], dist: 150, elevation: 0.6 },
  { id: 'B', target: [298, 22, 8], dist: 75, elevation: 0.5, azimuth: 0.35 },
  { id: 'C', target: [186, 34, 4], dist: 90, elevation: 0.75 },
  { id: 'D', target: [62, 16, 3], dist: 60, elevation: 0.85 },
  { id: 'E', target: [370, 34, 6], dist: 110, elevation: 0.55, azimuth: -0.15 },
  { id: 'F', target: [220, 30, 8], dist: 400, elevation: 0.5 },
];

type ObjSpec = { id: string; kind: F18ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F18Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

const mid = (a: number, b: number) => (a + b) / 2;

export function buildObjectsF18(): F18Object[] {
  const T = G.tray;
  const Pl = G.plates;
  return [
    O({ id: 'supply01', kind: 'supply', pose: P(mid(G.supply.x0, G.supply.x1), mid(G.supply.y0, G.supply.y1)) }),
    O({ id: 'scope01', kind: 'scope', pose: P(mid(G.scope.x0, G.scope.x1), mid(G.scope.y0, G.scope.y1)) }),
    O({ id: 'board01', kind: 'board', pose: P(mid(G.board.x0, G.board.x1), mid(G.board.y0, G.board.y1)) }),
    O({ id: 'switch01', kind: 'switch', pose: P(mid(G.sw.x0, G.sw.x1), mid(G.sw.y0, G.sw.y1), G.board.h), support: 'board01' }),
    O({ id: 'r56k', kind: 'resistor', pose: P(T.r56k[0], T.r56k[1]), movable: true }),
    O({ id: 'r100k', kind: 'resistor', pose: P(T.r100k[0], T.r100k[1]), movable: true }),
    O({ id: 'r1k', kind: 'resistor', pose: P(T.r1k[0], T.r1k[1]), movable: true }),
    O({ id: 'jumper01', kind: 'jumper', pose: P(T.jumper01[0], T.jumper01[1]), movable: true }),
    O({ id: 'c10u', kind: 'capacitor', pose: P(T.c10u[0], T.c10u[1]), movable: true }),
    O({ id: 'c100n', kind: 'capacitor', pose: P(T.c100n[0], T.c100n[1]), movable: true }),
    O({ id: 'dmm01', kind: 'multimeter', pose: P(mid(G.dmm.x0, G.dmm.x1), mid(G.dmm.y0, G.dmm.y1)) }),
    O({ id: 'probes01', kind: 'probes', pose: P(mid(G.probesHome.x0, G.probesHome.x1), mid(G.probesHome.y0, G.probesHome.y1)), movable: true }),
    O({ id: 'ch1p', kind: 'scopeProbe', pose: P(G.scopeProbes.ch1p[0], G.scopeProbes.ch1p[1]), movable: true }),
    O({ id: 'ch2p', kind: 'scopeProbe', pose: P(G.scopeProbes.ch2p[0], G.scopeProbes.ch2p[1]), movable: true }),
    O({ id: 'gnd01', kind: 'groundClip', pose: P(G.scopeProbes.gnd01[0], G.scopeProbes.gnd01[1]), movable: true }),
    O({ id: 'plates01', kind: 'plates', pose: P(mid(Pl.railX0, Pl.railX1), mid(Pl.railY0, Pl.railY1)) }),
    O({ id: 'slab01', kind: 'slab', pose: P(Pl.fixedX + 0.2, Pl.py0 - 6), support: 'plates01', movable: true }),
    O({ id: 'battery01', kind: 'battery', pose: P(mid(G.battery.x0, G.battery.x1), mid(G.battery.y0, G.battery.y1)) }),
    O({ id: 'elec01', kind: 'electrometer', pose: P(mid(G.elec.x0, G.elec.x1), mid(G.elec.y0, G.elec.y1)) }),
    O({ id: 'cref01', kind: 'refcap', pose: P(G.cref.home[0] + G.cref.w / 2, G.cref.home[1] + G.cref.d / 2), movable: true }),
    O({ id: 'feeler01', kind: 'feeler', pose: P(mid(G.feelerHome.x0, G.feelerHome.x1), mid(G.feelerHome.y0, G.feelerHome.y1)), movable: true }),
  ];
}
