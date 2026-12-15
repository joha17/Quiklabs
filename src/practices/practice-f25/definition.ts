/**
 * F25 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, la fuente y el osciloscopio detrás
 * del tablero de conexiones con el conmutador y los cuatro zócalos (sonda de corriente, resistor, bobina y diodo); a
 * su derecha, la bandeja de módulos de repuesto y el multímetro con sus puntas.
 * A: fuente y seguridad · B: tablero · C: conmutador · D: medición (multímetro y sondas) · E: osciloscopio · F: general.
 */
import type { F25Object, F25ObjKind, Pose } from '../../simulation/f25-world/types';
import { GEOF25 } from '../../simulation/f25-world/geometry';

export type F25Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F25 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F25Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF25;

export const F25_STATIONS: F25Station[] = [
  { id: 'A', target: [36, 40, 10], dist: 85, elevation: 0.45, azimuth: 0.2 },
  { id: 'B', target: [124, 14, 3], dist: 125, elevation: 0.9 },
  { id: 'C', target: [52, 14, 4], dist: 50, elevation: 0.8, azimuth: 0.15 },
  { id: 'D', target: [250, 28, 4], dist: 120, elevation: 0.7 },
  { id: 'E', target: [93, 36, 14], dist: 75, elevation: 0.3 },
  { id: 'F', target: [170, 30, 6], dist: 300, elevation: 0.55 },
];

type ObjSpec = { id: string; kind: F25ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F25Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

const mid = (a: number, b: number) => (a + b) / 2;

export function buildObjectsF25(): F25Object[] {
  const T = G.tray;
  const mod = (id: string, kind: F25ObjKind) => O({ id, kind, pose: P(T[id][0], T[id][1]), movable: true });
  return [
    O({ id: 'supply01', kind: 'supply', pose: P(mid(G.supply.x0, G.supply.x1), mid(G.supply.y0, G.supply.y1)) }),
    O({ id: 'scope01', kind: 'scope', pose: P(mid(G.scope.x0, G.scope.x1), mid(G.scope.y0, G.scope.y1)) }),
    O({ id: 'board01', kind: 'board', pose: P(mid(G.board.x0, G.board.x1), mid(G.board.y0, G.board.y1)) }),
    O({ id: 'switch01', kind: 'switch', pose: P(mid(G.sw.x0, G.sw.x1), mid(G.sw.y0, G.sw.y1), G.board.h), support: 'board01' }),
    mod('r1', 'resistor'),
    mod('r5', 'resistor'),
    mod('r10', 'resistor'),
    mod('jumper01', 'jumper'),
    mod('cs01', 'sensor'),
    mod('l300', 'inductor'),
    mod('l150', 'inductor'),
    mod('lsat', 'inductor'),
    mod('d01', 'diode'),
    O({ id: 'dmm01', kind: 'multimeter', pose: P(mid(G.dmm.x0, G.dmm.x1), mid(G.dmm.y0, G.dmm.y1)) }),
    O({ id: 'probes01', kind: 'probes', pose: P(mid(G.probesHome.x0, G.probesHome.x1), mid(G.probesHome.y0, G.probesHome.y1)), movable: true }),
    O({ id: 'ch1p', kind: 'diffProbe', pose: P(G.leads.ch1p[0], G.leads.ch1p[1]), movable: true }),
    O({ id: 'ch2c', kind: 'currentLead', pose: P(G.leads.ch2c[0], G.leads.ch2c[1]), movable: true }),
  ];
}
