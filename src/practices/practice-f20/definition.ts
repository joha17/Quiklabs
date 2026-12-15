/**
 * F20 — estaciones e instrumental sobre la mesada de 560 × 64 cm. En el centro, la protoboard de 840 puntos sujeta
 * con su pinza y, detrás, la lámina con los esquemas serie, paralelo y mixto; a la izquierda, la bandeja de
 * componentes y, detrás, la fuente con límite de corriente; a la derecha, el multímetro de pie y los dos sensores de
 * corriente con sus pantallas.
 * A: protoboard · B: componentes · C: fuente · D: medición · E: circuitos comparativos · F: análisis.
 */
import type { F20Object, F20ObjKind, PartKind, Pose } from '../../simulation/f20-world/types';
import { GEOF20, TRAY_SLOTS } from '../../simulation/f20-world/geometry';

export type F20Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F20 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F20Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF20;
const BC = { x: (G.board.x0 + G.board.x1) / 2, y: (G.board.y0 + G.board.y1) / 2 };

export const F20_STATIONS: F20Station[] = [
  { id: 'A', target: [BC.x, BC.y, 1], dist: 30, elevation: 1.0 },
  { id: 'B', target: [(G.tray.x0 + G.tray.x1) / 2, (G.tray.y0 + G.tray.y1) / 2, 1], dist: 46, elevation: 0.95 },
  { id: 'C', target: [(G.supply.x0 + G.supply.x1) / 2, G.supply.y0, 8], dist: 70, elevation: 0.35 },
  { id: 'D', target: [194, 26, 13], dist: 92, elevation: 0.42 },
  { id: 'E', target: [BC.x, 30, 1], dist: 62, elevation: 0.95 },
  { id: 'F', target: [140, 30, 6], dist: 190, elevation: 0.6 },
];

type ObjSpec = { id: string; kind: F20ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F20Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

/** Piezas de dos terminales: kit de la estación B, la red R1…R8 de la fuente, puentes, interruptor, bombillo y sensores. */
export const PARTS_F20: Array<{ id: string; kind: PartKind; nominal: number; spares?: number }> = [
  { id: 'rc', kind: 'resistor', nominal: 50 },
  { id: 'ra', kind: 'resistor', nominal: 100 },
  { id: 'rb', kind: 'resistor', nominal: 200 },
  { id: 'rd', kind: 'resistor', nominal: 220 },
  { id: 'r1', kind: 'resistor', nominal: 100 },
  { id: 'r2', kind: 'resistor', nominal: 1000 },
  { id: 'r3', kind: 'resistor', nominal: 2000 },
  { id: 'r4', kind: 'resistor', nominal: 3000 },
  { id: 'r5', kind: 'resistor', nominal: 100 },
  { id: 'r6', kind: 'resistor', nominal: 330 },
  { id: 'r7', kind: 'resistor', nominal: 2000 },
  { id: 'r8', kind: 'resistor', nominal: 1000 },
  { id: 'j1', kind: 'jumper', nominal: 0 },
  { id: 'j2', kind: 'jumper', nominal: 0 },
  { id: 'j3', kind: 'jumper', nominal: 0 },
  { id: 'j4', kind: 'jumper', nominal: 0 },
  { id: 'j5', kind: 'jumper', nominal: 0 },
  { id: 'j6', kind: 'jumper', nominal: 0 },
  { id: 'sw1', kind: 'switch', nominal: 0 },
  { id: 'bulb1', kind: 'bulb', nominal: 10 },
  { id: 'cs1', kind: 'sensor', nominal: 0.1 },
  { id: 'cs2', kind: 'sensor', nominal: 0.1 },
];

export function buildObjectsF20(): F20Object[] {
  const B = G.board;
  const S = G.supply;
  const M = G.meter;
  const out: F20Object[] = [
    O({ id: 'board01', kind: 'board', pose: P((B.x0 + B.x1) / 2, (B.y0 + B.y1) / 2, 0) }),
    O({ id: 'tray01', kind: 'tray', pose: P((G.tray.x0 + G.tray.x1) / 2, (G.tray.y0 + G.tray.y1) / 2, 0) }),
    O({ id: 'sheet01', kind: 'sheet', pose: P((G.sheet.x0 + G.sheet.x1) / 2, (G.sheet.y0 + G.sheet.y1) / 2, 0) }),
    O({ id: 'supply01', kind: 'supply', pose: P((S.x0 + S.x1) / 2, (S.y0 + S.y1) / 2, 0) }),
    O({ id: 'meter01', kind: 'meter', pose: P((M.x0 + M.x1) / 2, (M.y0 + M.y1) / 2, 0) }),
  ];
  for (const p of PARTS_F20) {
    if (p.kind === 'sensor') {
      const c = G.sensors[p.id as 'cs1' | 'cs2'];
      out.push(O({ id: p.id, kind: 'sensor', pose: P((c.x0 + c.x1) / 2, (c.y0 + c.y1) / 2, 0) }));
      continue;
    }
    const s = TRAY_SLOTS[p.id];
    out.push(O({ id: p.id, kind: p.kind === 'resistor' ? 'resistor' : p.kind === 'jumper' ? 'jumper' : p.kind === 'switch' ? 'switch' : 'bulb', pose: P(s.x, s.y, G.tray.h), support: 'tray', movable: true }));
  }
  return out;
}
