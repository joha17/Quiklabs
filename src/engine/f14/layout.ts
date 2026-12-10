/**
 * Geometría visual de F14 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF14`): el carro corre por la guía, el resorte va del sensor de fuerza al
 * carro, el émbolo del carro a su montaje y la excéntrica mueve el anclaje.
 */
import type { F14World } from '../../simulation/f14-world/types';
import { GEOF14, anchorCX, anchorXdCm, gliderCX } from '../../simulation/f14-world/geometry';
import { buildObjectsF14 } from '../../practices/practice-f14/definition';

export const DEG = Math.PI / 180;
const G = GEOF14;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF14().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: G.card.asideX + 10, y: G.card.asideY + 8, z: 0 };

/** Dial del émbolo: cara graduada en el frente del cuerpo (se lee de frente). */
export function dialFace(w: F14World): P3 {
  const D = G.damper;
  const cx = (D.x0 + D.x1) / 2;
  if (w.damper.attached && w.glider.onRail && !w.glider.crashed) return { x: cx, y: G.axisY - D.r - 0.05, z: G.axisZ };
  return { x: cx, y: D.parkY - D.r - 0.05, z: D.r };
}

/** Lo que se lee de frente para evitar paralaje. */
export type EyeKeyF14 = 'dial' | 'logger01' | 'motor01';

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(w: F14World, target: EyeKeyF14 | string): P3 {
  switch (target) {
    case 'dial':
      return dialFace(w);
    case 'logger01':
      return { x: G.logger.x, y: G.logger.y - G.logger.d / 2, z: G.logger.h * 0.6 };
    case 'motor01':
      return { x: (G.motor.x0 + G.motor.x1) / 2, y: G.motor.y0, z: G.motor.z1 - 4 };
    default:
      return { x: G.eqX, y: G.axisY, z: 12 };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F14World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  const g = w.glider;
  const onRail = g.onRail && !g.crashed;
  switch (id) {
    case 'glider01':
      return onRail ? { x: gliderCX(g.x), y: G.axisY, z: G.glider.z0 } : { x: 255, y: 9, z: 0 };
    case 'accel01':
      return onRail ? { x: gliderCX(g.x), y: G.axisY, z: G.glider.z1 } : { x: 255, y: 9, z: G.glider.z1 - G.glider.z0 };
    case 'spring01':
      if (w.springAttached && onRail) {
        const x0 = anchorCX(anchorXdCm(w)) + G.anchor.w / 2 + G.forceLen;
        return { x: (x0 + gliderCX(g.x) - G.glider.half) / 2, y: G.axisY, z: G.axisZ - G.coilR };
      }
      return { x: 319, y: 59, z: 0 };
    case 'damper01':
      return w.damper.attached && onRail
        ? { x: (G.damper.x0 + G.damper.x1) / 2, y: G.axisY, z: G.axisZ - G.damper.r }
        : { x: (G.damper.x0 + G.damper.x1) / 2, y: G.damper.parkY, z: 0 };
    case 'ecc01':
      return { x: G.ecc.cx, y: G.ecc.y0, z: G.ecc.cz - G.ecc.r };
    case 'force01':
      return { x: anchorCX(anchorXdCm(w)) + G.anchor.w / 2 + G.forceLen / 2, y: G.axisY, z: G.axisZ - 1.2 };
    case 'stops01':
      return w.stops.mounted ? { x: G.eqX, y: (G.stops.y0 + G.stops.y1) / 2, z: G.base.h } : { x: G.stops.stowX + 3.5, y: G.stops.stowY, z: 0 };
    case 'cover01':
      return w.coverClosed ? { x: (G.cover.x0 + G.cover.x1) / 2, y: (G.cover.y0 + G.cover.y1) / 2, z: 0 } : { x: (G.cover.x0 + G.cover.x1) / 2, y: 45, z: 0 };
    case 'card01':
      return w.camera.card ? { x: (G.card.x0 + G.card.x1) / 2, y: G.card.y, z: G.base.h } : { x: G.card.asideX + 10, y: G.card.asideY + 8, z: 0 };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
