/**
 * Geometría visual de F19 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF19`): agujeros de la protoboard, bornes, pinzas de la bandeja, perillas y
 * agujas de la fuente, selectores y pantallas de los multímetros.
 */
import type { F19World } from '../../simulation/f19-world/types';
import { GEOF19, legsOf, tipPlace } from '../../simulation/f19-world/geometry';
import { buildObjectsF19 } from '../../practices/practice-f19/definition';

export const DEG = Math.PI / 180;
const G = GEOF19;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF19().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: 200, y: 20, z: 0 };

/** Lo que se lee de frente: las agujas de la fuente, la pantalla de cada multímetro y la del termopar. */
export type EyeKeyF19 = 'needleV' | 'needleA' | 'mm1' | 'mm2' | 'thermo01' | 'board01';

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(_w: F19World, target: EyeKeyF19 | string): P3 {
  const S = G.supply;
  const M = G.meters;
  switch (target) {
    case 'needleV':
      return { x: (S.needleV.x0 + S.needleV.x1) / 2, y: S.y0, z: (S.needleV.z0 + S.needleV.z1) / 2 };
    case 'needleA':
      return { x: (S.needleA.x0 + S.needleA.x1) / 2, y: S.y0, z: (S.needleA.z0 + S.needleA.z1) / 2 };
    case 'mm1':
      return { x: (M.m1.x0 + M.m1.x1) / 2, y: M.y0, z: (M.lcd[0] + M.lcd[1]) / 2 };
    case 'mm2':
      return { x: (M.m2.x0 + M.m2.x1) / 2, y: M.y0, z: (M.lcd[0] + M.lcd[1]) / 2 };
    case 'thermo01':
      return { x: (G.thermo.x0 + G.thermo.x1) / 2, y: G.thermo.y0, z: G.thermo.h * 0.6 };
    default:
      return { x: (G.board.x0 + G.board.x1) / 2, y: (G.board.y0 + G.board.y1) / 2, z: G.board.h };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F19World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  if (id === 'r10' || id === 'r50' || id === 'r100' || id === 'lamp') {
    const l = legsOf(w, id);
    return { x: (l.a.x + l.b.x) / 2, y: (l.a.y + l.b.y) / 2, z: l.z };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}

/** Punta de un cable (para el cursor de la demostración y el dibujo del cable). */
export function tipRoom(w: F19World, t: Parameters<typeof tipPlace>[1]): P3 {
  const p = tipPlace(w, t);
  return { x: p.x, y: p.y, z: p.z };
}
