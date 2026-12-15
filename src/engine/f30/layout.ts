/**
 * Geometría visual de F30 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF30`): el carro de la pantalla corre por el carril, la platina mueve el
 * fotodiodo en y, la diapositiva se desliza dentro del portamuestras.
 */
import type { F30World } from '../../simulation/f30-world/types';
import { GEOF30, detX, headY } from '../../simulation/f30-world/geometry';
import { buildObjectsF30 } from '../../practices/practice-f30/definition';

export const DEG = Math.PI / 180;
const G = GEOF30;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF30().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: G.case.x0, y: G.case.y0, z: 0 };

/** Lo que se lee de frente: la pantalla del fotómetro, la escala de la tarjeta, el tambor del micrómetro, la etiqueta de la diapositiva, la cinta y la torreta. */
export type EyeKeyF30 = 'meter01' | 'card' | 'micrometer' | 'slide' | 'tape' | 'laser01';

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(w: F30World, target: EyeKeyF30 | string): P3 {
  const x = detX(w);
  switch (target) {
    case 'meter01':
      return { x: (G.meter.x0 + G.meter.x1) / 2, y: G.meter.y0, z: G.meter.h * 0.62 };
    case 'card':
      return { x: x + G.screen.cardDx, y: G.axisY, z: G.axisZ };
    case 'micrometer':
      return { x: G.slitX, y: G.single.drum.y0, z: (G.single.drum.z0 + G.single.drum.z1) / 2 };
    case 'slide':
      return { x: G.slitX, y: G.axisY, z: G.double.z1 - 2 };
    case 'tape':
      return { x: (G.slitX + x) / 2, y: G.rail.y0, z: G.rail.h };
    case 'laser01':
      return { x: (G.laser.turret.x0 + G.laser.turret.x1) / 2, y: G.laser.turret.y0, z: (G.laser.turret.z0 + G.laser.turret.z1) / 2 };
    default:
      return { x: G.slitX, y: G.axisY, z: G.axisZ };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F30World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  const C = G.case;
  switch (id) {
    case 'screen01':
      return { x: detX(w), y: G.axisY, z: G.rail.h };
    case 'det01':
      return { x: detX(w) + 1.5, y: headY(w), z: G.screen.headZ0 };
    case 'single01':
      return w.single.place === 'holder' ? { x: G.slitX, y: G.axisY, z: G.single.z0 } : { x: C.x0 + 10, y: C.y0 + 5, z: C.h };
    case 'double01':
      return w.double.place === 'holder' ? { x: G.slitX, y: G.axisY - w.double.posMm / 10, z: G.double.z0 } : { x: C.x0 + 28, y: C.y0 + 6, z: C.h };
    case 'holder01':
      return { x: G.slitX, y: G.axisY, z: G.rail.h };
    case 'laser01':
      return { x: (G.laser.body.x0 + G.laser.body.x1) / 2, y: G.axisY, z: G.rail.h };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
