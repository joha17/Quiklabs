/**
 * Geometría visual de F21 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF21`): el carro corre sobre la cuadrícula, la brújula y el imán se apoyan en
 * el tablero, la sonda 2 corre por el eje de la bobina.
 */
import type { F21World } from '../../simulation/f21-world/types';
import { GEOF21, compassPoint, dipPoint, gridTop, ironPoint, magnetPose, probePoint } from '../../simulation/f21-world/geometry';
import { buildObjectsF21 } from '../../practices/practice-f21/definition';

export const DEG = Math.PI / 180;
const G = GEOF21;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF21().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: G.compass.homeX, y: G.compass.homeY, z: 0 };

/** Lo que se lee de frente: la brújula (desde arriba), el inclinómetro (normal a su anillo) y las pantallas. */
export type EyeKeyF21 = 'compass01' | 'dip01' | 'teslameter01' | 'ammeter01' | 'thermo01' | 'supply01' | 'frame01';

/** Normal del limbo del inclinómetro (horizontal, perpendicular al plano del anillo), hacia el frente de la mesada. */
export function dipNormal(w: F21World): P3 {
  const b = w.dip.betaDeg * DEG;
  const n = { x: Math.cos(b), y: -Math.sin(b), z: 0 };
  return n.y <= 0 ? n : { x: -n.x, y: -n.y, z: 0 };
}

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(w: F21World, target: EyeKeyF21 | string): P3 {
  switch (target) {
    case 'compass01':
      return compassPoint(w);
    case 'dip01':
      return dipPoint();
    case 'teslameter01':
      return { x: (G.tesla.x0 + G.tesla.x1) / 2, y: G.tesla.y0, z: G.tesla.h * 0.62 };
    case 'ammeter01':
      return { x: (G.ammeter.x0 + G.ammeter.x1) / 2, y: G.ammeter.y0, z: G.ammeter.h * 0.6 };
    case 'thermo01':
      return { x: (G.thermo.x0 + G.thermo.x1) / 2, y: G.thermo.y0, z: G.thermo.h * 0.6 };
    case 'supply01':
      return { x: (G.supply.x0 + G.supply.x1) / 2, y: G.supply.y0, z: G.supply.h * 0.62 };
    case 'frame01':
      return { x: (G.frame.base.x0 + G.frame.terms[0]) / 2 + 6, y: G.frame.base.y0, z: G.frame.base.h * 0.5 };
    default:
      return { x: G.grid.cx, y: G.grid.cy, z: gridTop };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F21World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  switch (id) {
    case 'compass01': {
      const c = compassPoint(w);
      return { x: c.x, y: c.y, z: w.compass.onGrid ? gridTop : 0 };
    }
    case 'magnet01': {
      const m = magnetPose(w);
      return { x: m.x, y: m.y, z: m.z - G.magnet.h / 2 };
    }
    case 'iron01': {
      const p = ironPoint(w);
      return { x: p.x, y: p.y, z: 0 };
    }
    case 'probe1': {
      const p = probePoint(w, 'p1');
      return { x: p.x, y: p.y, z: gridTop };
    }
    case 'probe2': {
      const p = probePoint(w, 'p2');
      return { x: p.x, y: p.y - G.probe2.stick, z: G.probe2.railH };
    }
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
