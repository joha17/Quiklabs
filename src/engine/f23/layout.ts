/**
 * Geometría visual de F23 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF23`): el carro corre por el carril, la bobina hueca rodea el carril en el
 * asiento central, el registrador, la caja de carga y el óhmetro quedan atrás a la izquierda.
 */
import type { CoilId, F23World } from '../../simulation/f23-world/types';
import { GEOF23, coilCenter } from '../../simulation/f23-world/geometry';
import { buildObjectsF23 } from '../../practices/practice-f23/definition';

export const DEG = Math.PI / 180;
const G = GEOF23;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF23().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: G.rack.slots.coilA, y: G.rack.y, z: G.rack.h };

/** Lo que se lee de frente: la pantalla del registrador, la del óhmetro, el selector de la carga y la regla del carril. */
export type EyeKeyF23 = 'logger01' | 'ohm01' | 'load01' | 'cart01' | 'stand_mid';

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(w: F23World, target: EyeKeyF23 | string): P3 {
  switch (target) {
    case 'logger01':
      return { x: (G.logger.x0 + G.logger.x1) / 2, y: G.logger.y0, z: G.logger.h * 0.62 };
    case 'ohm01':
      return { x: (G.ohmmeter.x0 + G.ohmmeter.x1) / 2, y: G.ohmmeter.y0, z: G.ohmmeter.h + 1 };
    case 'load01':
      return { x: (G.load.x0 + G.load.x1) / 2, y: G.load.y0, z: G.load.h * 0.6 };
    case 'cart01':
      return { x: w.cart.xCm, y: G.axisY - 2, z: G.axisZ };
    case 'stand_mid':
      return { x: G.seats.mid.x, y: G.seats.mid.plate.y0, z: G.seats.mid.plate.h };
    default:
      return { x: (G.rail.x0 + G.rail.x1) / 2, y: G.axisY, z: G.axisZ };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F23World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  switch (id) {
    case 'cart01':
      return { x: w.cart.xCm, y: G.axisY, z: G.cart.z0 };
    case 'magnet01':
      if (w.magnet.on === 'cart') return { x: w.cart.xCm, y: G.axisY, z: G.axisZ - G.magnet.r };
      if (w.magnet.on === 'bench') return { x: (G.magnetCase.x0 + G.magnetCase.x1) / 2, y: (G.magnetCase.y0 + G.magnetCase.y1) / 2, z: G.magnetCase.h };
      return o.pose;
    case 'coilA':
    case 'coilB':
    case 'coilC': {
      const c = coilCenter(w, id as CoilId);
      return { x: c.x, y: c.y, z: c.z - G.coil.r2 - G.coil.foot.h };
    }
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}

/** Las tres bobinas del portabobinas. */
export const COIL_IDS: CoilId[] = ['coilA', 'coilB', 'coilC'];
