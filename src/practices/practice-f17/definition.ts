/**
 * F17 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, el generador de carga con sus dos
 * varillas; luego el banco de Coulomb (riel aislante, sensor de fuerza con la esfera A, carro con la esfera B, regla,
 * pantalla, pesa patrón y calibre); en el centro, el tablero de campo con las fuentes, la carga de prueba sobre la sonda,
 * el lápiz del electrómetro y sus dos instrumentos; a la derecha, el papel conductor con los electrodos y la punta, y la
 * fuente de baja tensión con el multímetro.
 * A: banco electrostático · B: separación y fuerza · C: campo · D: papel conductor · E: fuente · F: libreta.
 */
import type { F17Object, F17ObjKind, Pose } from '../../simulation/f17-world/types';
import { GEOF17 } from '../../simulation/f17-world/geometry';

export type F17Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F17 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F17Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF17;

export const F17_STATIONS: F17Station[] = [
  { id: 'A', target: [32, 34, 10], dist: 120, elevation: 0.55 },
  { id: 'B', target: [105, 15, 15], dist: 110, elevation: 0.4 },
  { id: 'C', target: [215, 32, 6], dist: 120, elevation: 0.75 },
  { id: 'D', target: [218, 54, 10], dist: 85, elevation: 0.6 },
  { id: 'E', target: [322, 32, 4], dist: 165, elevation: 0.7 },
  { id: 'F', target: [200, 30, 10], dist: 330, elevation: 0.5 },
];

type ObjSpec = { id: string; kind: F17ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F17Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });
const mid = (a: number, b: number) => (a + b) / 2;

export function buildObjectsF17(): F17Object[] {
  const B = G.board;
  const Pp = G.paper;
  return [
    O({ id: 'gen01', kind: 'generator', pose: P(mid(G.gen.x0, G.gen.x1), mid(G.gen.y0, G.gen.y1)) }),
    O({ id: 'wand01', kind: 'wand', pose: P(mid(G.wand.x0, G.wand.x1), mid(G.wand.y0, G.wand.y1)), movable: true }),
    O({ id: 'ground01', kind: 'ground', pose: P(mid(G.groundW.x0, G.groundW.x1), mid(G.groundW.y0, G.groundW.y1)), movable: true }),
    O({ id: 'base01', kind: 'base', pose: P(mid(G.base.x0, G.base.x1), mid(G.base.y0, G.base.y1)) }),
    O({ id: 'force01', kind: 'forceSensor', pose: P(mid(G.sensor.x0, G.sensor.x1), G.axisY, G.base.h), support: 'base01' }),
    O({ id: 'sphereA', kind: 'sphere', pose: P(G.xA0, G.axisY, G.axisZ), support: 'force01' }),
    O({ id: 'sphereB', kind: 'carriage', pose: P(G.xA0 + 20, G.axisY, G.base.h), support: 'base01' }),
    O({ id: 'ruler01', kind: 'ruler', pose: P(mid(G.ruler.x0, G.ruler.x1), mid(G.ruler.y0, G.ruler.y1)) }),
    O({ id: 'shield01', kind: 'shield', pose: P(mid(G.shield.aside.x0, G.shield.aside.x1), mid(G.shield.aside.y0, G.shield.aside.y1)) }),
    O({ id: 'calmass01', kind: 'calMass', pose: P(G.calMass.aside.x + 1.5, G.calMass.aside.y + 1.5) }),
    O({ id: 'caliper01', kind: 'caliper', pose: P(mid(G.caliper.x0, G.caliper.x1), mid(G.caliper.y0, G.caliper.y1)) }),
    O({ id: 'board01', kind: 'board', pose: P(mid(B.x0, B.x1), mid(B.y0, B.y1)) }),
    O({ id: 'c1', kind: 'bead', pose: P(B.x0 + 12, B.y0 + 18, B.h), support: 'board01' }),
    O({ id: 'c2', kind: 'bead', pose: P(B.x0 + 38, B.y0 + 18, B.h), support: 'board01' }),
    O({ id: 'c3', kind: 'bead', pose: P(B.rackX, B.rackY[2], 0) }),
    O({ id: 'probe01', kind: 'probe', pose: P(B.x0 + 25, B.y0 + 8, B.h), support: 'board01' }),
    O({ id: 'vprobe01', kind: 'vprobe', pose: P(B.x0 + 45, B.y0 + 32, B.h), support: 'board01' }),
    O({ id: 'electrometer01', kind: 'electrometer', pose: P(mid(G.electrometer.x0, G.electrometer.x1), mid(G.electrometer.y0, G.electrometer.y1)) }),
    O({ id: 'probemeter01', kind: 'probeMeter', pose: P(mid(G.probeMeter.x0, G.probeMeter.x1), mid(G.probeMeter.y0, G.probeMeter.y1)) }),
    O({ id: 'paper01', kind: 'paper', pose: P(mid(G.paperBoard.x0, G.paperBoard.x1), mid(G.paperBoard.y0, G.paperBoard.y1)) }),
    O({ id: 'elecL', kind: 'electrode', pose: P(Pp.x0 + 12, Pp.y0 + 17.5, G.paperBoard.h), support: 'paper01' }),
    O({ id: 'elecR', kind: 'electrode', pose: P(Pp.x0 + 38, Pp.y0 + 17.5, G.paperBoard.h), support: 'paper01' }),
    O({ id: 'tip01', kind: 'tip', pose: P(Pp.x0 + 25, Pp.y0 + 2, G.paperBoard.h), support: 'paper01' }),
    O({ id: 'source01', kind: 'supply', pose: P(mid(G.supply.x0, G.supply.x1), mid(G.supply.y0, G.supply.y1)) }),
    O({ id: 'meter01', kind: 'meter', pose: P(mid(G.meter.x0, G.meter.x1), mid(G.meter.y0, G.meter.y1)) }),
  ];
}

/** Objetos que la libreta puede citar como instrumentos (§5). */
export const F17_INSTRUMENTS = ['gen01', 'force01', 'ruler01', 'caliper01', 'probemeter01', 'electrometer01', 'source01', 'meter01'] as const;
