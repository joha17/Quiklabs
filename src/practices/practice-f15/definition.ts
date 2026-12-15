/**
 * F15 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, la cuerda de 2,00 m con el
 * excitador, el riel de sensores, el tensor con dinamómetro y la regla; detrás, el generador y el registrador; en el
 * centro, la balanza con la muestra; a la derecha, el tubo acústico con altavoz, micrófono, tapa, termómetro y manga
 * calefactora, y delante los dos diapasones con el micrófono 2 y el mazo.
 * A: cuerda · B: tensión y μ · C: tubo · D: diapasones · E: sensores · F: análisis.
 */
import type { F15Object, F15ObjKind, Pose } from '../../simulation/f15-world/types';
import { GEOF15 } from '../../simulation/f15-world/geometry';

export type F15Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F15 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F15Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF15;

export const F15_STATIONS: F15Station[] = [
  { id: 'A', target: [140, 20, 10], dist: 250, elevation: 0.55 },
  { id: 'B', target: [236, 26, 10], dist: 120, elevation: 0.5, azimuth: 0.35 },
  { id: 'C', target: [366, 44, 10], dist: 175, elevation: 0.62 },
  { id: 'D', target: [340, 12, 12], dist: 115, elevation: 0.5 },
  { id: 'E', target: [100, 44, 14], dist: 120, elevation: 0.6, azimuth: -0.15 },
  { id: 'F', target: [250, 32, 10], dist: 400, elevation: 0.5 },
];

type ObjSpec = { id: string; kind: F15ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F15Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

export function buildObjectsF15(): F15Object[] {
  const E = G.exciter;
  const F = G.far;
  const T = G.tube;
  return [
    O({ id: 'exciter01', kind: 'exciter', pose: P((E.x0 + E.x1) / 2, (E.y0 + E.y1) / 2, 0) }),
    O({ id: 'string01', kind: 'string', pose: P(G.x0 + G.len / 2, G.axisY, G.axisZ), support: 'exciter01' }),
    O({ id: 'support01', kind: 'support', pose: P((F.post.x0 + F.post.x1) / 2, (F.post.y0 + F.post.y1) / 2, 0) }),
    O({ id: 'dyn01', kind: 'dynamometer', pose: P((F.dyn0 + F.dyn1) / 2, G.axisY, G.axisZ), support: 'string01' }),
    O({ id: 'ruler01', kind: 'ruler', pose: P((G.ruler.x0 + G.ruler.x1) / 2, (G.ruler.y0 + G.ruler.y1) / 2, 0) }),
    O({ id: 'sens1', kind: 'sensor', pose: P(G.x0 + 70, G.axisY, G.axisZ + G.sensor.gap), support: 'rail' }),
    O({ id: 'sens2', kind: 'sensor', pose: P(G.x0 + 130, G.axisY, G.axisZ + G.sensor.gap), support: 'rail' }),
    O({ id: 'gauge01', kind: 'gauge', pose: P(G.gauge.asideX, G.gauge.asideY, 0), movable: true }),
    O({ id: 'balance01', kind: 'balance', pose: P((G.balance.x0 + G.balance.x1) / 2, (G.balance.y0 + G.balance.y1) / 2, 0) }),
    O({ id: 'spool01', kind: 'spool', pose: P(G.spool.x, G.spool.y, 0), movable: true }),
    O({ id: 'generator01', kind: 'generator', pose: P((G.generator.x0 + G.generator.x1) / 2, (G.generator.y0 + G.generator.y1) / 2, 0) }),
    O({ id: 'logger01', kind: 'logger', pose: P((G.logger.x0 + G.logger.x1) / 2, (G.logger.y0 + G.logger.y1) / 2, 0) }),
    O({ id: 'tube01', kind: 'tube', pose: P((T.x0 + T.x1) / 2, T.y, T.z) }),
    O({ id: 'speaker01', kind: 'speaker', pose: P(T.x0 - G.speaker.w / 2, T.y, 0) }),
    O({ id: 'mic01', kind: 'mic', pose: P(T.x0 + 75, T.y, T.z), support: 'tube01' }),
    O({ id: 'cap01', kind: 'cap', pose: P(G.cap.asideX, G.cap.asideY, 0), movable: true }),
    O({ id: 'thermo01', kind: 'thermometer', pose: P((G.thermo.x0 + G.thermo.x1) / 2, (G.thermo.y0 + G.thermo.y1) / 2, 0) }),
    O({ id: 'heater01', kind: 'heater', pose: P((G.heater.x0 + G.heater.x1) / 2, T.y, T.z), support: 'tube01' }),
    O({ id: 'fork1', kind: 'fork', pose: P((G.forks.box[0][0] + G.forks.box[0][1]) / 2, G.forks.y, 0) }),
    O({ id: 'fork2', kind: 'fork', pose: P((G.forks.box[1][0] + G.forks.box[1][1]) / 2, G.forks.y, 0) }),
    O({ id: 'mic02', kind: 'mic', pose: P(G.mic2.x, G.mic2.y, 0) }),
    O({ id: 'mallet01', kind: 'mallet', pose: P((G.mallet.x0 + G.mallet.x1) / 2, (G.mallet.y0 + G.mallet.y1) / 2, 0), movable: true }),
  ];
}
