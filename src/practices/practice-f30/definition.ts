/**
 * F30 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, el carril óptico con el láser y el
 * portamuestras; el carro de la pantalla con la platina y el fotodiodo corre sobre el carril; a la derecha, el
 * fotómetro con el controlador de barrido, el estuche de los módulos y el interruptor de las luces; delante, la cinta.
 * A: fuente · B: rendija simple · C: doble rendija · D: carril y pantalla · E: fotómetro · F: general.
 */
import type { F30Object, F30ObjKind, Pose } from '../../simulation/f30-world/types';
import { GEOF30 } from '../../simulation/f30-world/geometry';

export type F30Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F30 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F30Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF30;

export const F30_STATIONS: F30Station[] = [
  { id: 'A', target: [38, 28, 20], dist: 95, elevation: 0.42, azimuth: -0.45 },
  { id: 'B', target: [62, 28, 20], dist: 70, elevation: 0.45, azimuth: 0.35 },
  { id: 'C', target: [62, 26, 22], dist: 42, elevation: 0.2, azimuth: 0.15 },
  { id: 'D', target: [262, 30, 18], dist: 115, elevation: 0.35, azimuth: -0.35 },
  { id: 'E', target: [420, 51, 10], dist: 75, elevation: 0.45 },
  { id: 'F', target: [190, 34, 8], dist: 480, elevation: 0.7 },
];

type ObjSpec = { id: string; kind: F30ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F30Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

export function buildObjectsF30(): F30Object[] {
  const L = G.laser;
  const C = G.case;
  return [
    O({ id: 'rail01', kind: 'rail', pose: P((G.rail.x0 + G.rail.x1) / 2, G.axisY, 0) }),
    O({ id: 'laser01', kind: 'laser', pose: P((L.body.x0 + L.body.x1) / 2, G.axisY, G.axisZ), support: 'rail01' }),
    O({ id: 'holder01', kind: 'holder', pose: P(G.slitX, G.axisY, G.axisZ), support: 'rail01' }),
    O({ id: 'single01', kind: 'single', pose: P(C.x0 + 10, C.y0 + 5, C.h), support: 'case01', movable: true }),
    O({ id: 'double01', kind: 'double', pose: P(C.x0 + 28, C.y0 + 6, C.h), support: 'case01', movable: true }),
    O({ id: 'screen01', kind: 'screen', pose: P(G.slitX + 200, G.axisY, 0), support: 'rail01' }),
    O({ id: 'det01', kind: 'detector', pose: P(G.slitX + 200, G.axisY, G.axisZ), support: 'screen01' }),
    O({ id: 'meter01', kind: 'meter', pose: P((G.meter.x0 + G.meter.x1) / 2, (G.meter.y0 + G.meter.y1) / 2, 0) }),
    O({ id: 'case01', kind: 'case', pose: P((C.x0 + C.x1) / 2, (C.y0 + C.y1) / 2, 0) }),
    O({ id: 'lights01', kind: 'lights', pose: P((G.lights.x0 + G.lights.x1) / 2, (G.lights.y0 + G.lights.y1) / 2, 0) }),
    O({ id: 'tape01', kind: 'tape', pose: P((G.tape.x0 + G.tape.x1) / 2, (G.tape.y0 + G.tape.y1) / 2, 0), movable: true }),
  ];
}
