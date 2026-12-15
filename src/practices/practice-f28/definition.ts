/**
 * F28 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, el espectrómetro de red (asiento de la
 * fuente, rendija, colimador, mesa de la red y brazo del detector) con su lector; en el centro, al fondo, el simulador
 * solar con su fibra; a la derecha, el riel óptico con la lámpara de filamento (o el panel difusor), el carro del
 * luxómetro-radiómetro y los asientos de los polarizadores y el filtro; detrás, la fuente de alimentación, la unidad del
 * luxómetro, la bandeja de los elementos ópticos y el interruptor de las luces de la sala.
 * A: seguridad · B: espectrómetro · C: simulador solar · D: ley de la distancia · E: polarizadores y filtros · F: análisis.
 */
import type { F28Object, F28ObjKind, Pose } from '../../simulation/f28-world/types';
import { GEOF28 } from '../../simulation/f28-world/geometry';

export type F28Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F28 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F28Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF28;

export const F28_STATIONS: F28Station[] = [
  { id: 'A', target: [150, 32, 10], dist: 270, elevation: 0.55 },
  { id: 'B', target: [100, 30, 12], dist: 115, elevation: 0.75 },
  { id: 'C', target: [196, 38, 14], dist: 120, elevation: 0.45, azimuth: -0.25 },
  { id: 'D', target: [330, 30, 10], dist: 175, elevation: 0.5 },
  { id: 'E', target: [292, 24, 14], dist: 80, elevation: 0.4 },
  { id: 'F', target: [250, 32, 10], dist: 400, elevation: 0.5 },
];

type ObjSpec = { id: string; kind: F28ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F28Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });
const mid = (a: number, b: number) => (a + b) / 2;

export function buildObjectsF28(): F28Object[] {
  const H = G.hg.aside;
  const K = G.fiber.hook;
  const R = G.readout;
  const S = G.solar;
  const Rl = G.rail;
  const Su = G.supply;
  const Lx = G.luxmeter;
  const Li = G.lights;
  const C = G.cap.aside;
  const Tr = G.tray;
  return [
    O({ id: 'hglamp01', kind: 'hglamp', pose: P(mid(H[0], H[1]), mid(H[2], H[3]), 0), movable: true }),
    O({ id: 'slit01', kind: 'slit', pose: P(mid(G.slit.x0, G.slit.x1), G.axisY, 0) }),
    O({ id: 'collimator01', kind: 'collimator', pose: P(mid(G.collimator.x0, G.collimator.x1), G.axisY, G.axisZ) }),
    O({ id: 'grating01', kind: 'grating', pose: P(G.table.cx, G.table.cy, 0) }),
    O({ id: 'arm01', kind: 'arm', pose: P(G.table.cx + G.arm.head.r0, G.table.cy, 0), support: 'grating01' }),
    O({ id: 'readout01', kind: 'readout', pose: P(mid(R.x0, R.x1), mid(R.y0, R.y1), 0) }),
    O({ id: 'solar01', kind: 'solar', pose: P(mid(S.x0, S.x1), mid(S.y0, S.y1), 0) }),
    O({ id: 'fiber01', kind: 'fiber', pose: P(mid(K[0], K[1]), mid(K[2], K[3]), 0), movable: true }),
    O({ id: 'rail01', kind: 'rail', pose: P(mid(Rl.x0, Rl.x1), Rl.y, 0) }),
    O({ id: 'bulb01', kind: 'bulb', pose: P(Rl.zero, Rl.y, Rl.h), support: 'rail01' }),
    O({ id: 'panel01', kind: 'panel', pose: P(mid(G.panel.aside[0], G.panel.aside[1]), mid(G.panel.aside[2], G.panel.aside[3]), 0) }),
    O({ id: 'supply01', kind: 'supply', pose: P(mid(Su.x0, Su.x1), mid(Su.y0, Su.y1), 0) }),
    O({ id: 'luxhead01', kind: 'luxhead', pose: P(Rl.zero + 50, Rl.y, Rl.h), support: 'rail01' }),
    O({ id: 'lux01', kind: 'luxmeter', pose: P(mid(Lx.x0, Lx.x1), mid(Lx.y0, Lx.y1), 0) }),
    O({ id: 'cap01', kind: 'cap', pose: P(mid(C[0], C[1]), mid(C[2], C[3]), 0), movable: true }),
    O({ id: 'pol1', kind: 'polarizer', pose: P(Tr.slots.pol1, mid(Tr.y0, Tr.y1), Tr.h), support: 'tray01', movable: true }),
    O({ id: 'pol2', kind: 'polarizer', pose: P(Tr.slots.pol2, mid(Tr.y0, Tr.y1), Tr.h), support: 'tray01', movable: true }),
    O({ id: 'filter01', kind: 'filter', pose: P(Tr.slots.filter01, mid(Tr.y0, Tr.y1), Tr.h), support: 'tray01', movable: true }),
    O({ id: 'lights01', kind: 'lights', pose: P(mid(Li.x0, Li.x1), mid(Li.y0, Li.y1), 0) }),
  ];
}
