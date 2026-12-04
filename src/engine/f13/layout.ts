/**
 * Geometría visual de F13 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF13`): el resorte cuelga del gancho, el portamasas de su extremo, el balín del
 * pivote y la fotopuerta corre por la varilla del soporte del péndulo.
 */
import type { F13World } from '../../simulation/f13-world/types';
import { GEOF13, bobCenter, hangerBase, sensorFaceZ } from '../../simulation/f13-world/geometry';
import { buildObjectsF13 } from '../../practices/practice-f13/definition';

export const DEG = Math.PI / 180;
const G = GEOF13;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF13().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: G.guard.offX, y: G.guard.offY, z: 0 };

/** Centro del balín en la sala. */
export const bobRoom = (w: F13World): P3 => bobCenter(w.pendulum.L, w.pendulum.theta, w.pendulum.phi, w.pendulum.driftCm);

/** Lo que se lee de frente para evitar paralaje. */
export type EyeKeyF13 = 'scaleTop' | 'scaleBottom' | 'protractor01' | 'logger01' | 'balance01' | 'gate01';

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(w: F13World, target: EyeKeyF13 | string): P3 {
  const r = w.params.bobRcm;
  const zc = G.pivot.z - (w.pendulum.L * 100 + w.pendulum.driftCm);
  switch (target) {
    case 'scaleTop':
      return { x: G.scale.x, y: G.pivot.y, z: zc + r };
    case 'scaleBottom':
      return { x: G.scale.x, y: G.pivot.y, z: zc - r };
    case 'protractor01':
      return { x: G.pivot.x, y: G.protractor.y, z: G.pivot.z - G.protractor.r * 0.8 };
    case 'logger01':
      return { x: G.logger.x, y: G.logger.y - G.logger.d / 2, z: G.logger.h * 0.75 };
    case 'balance01':
      return { x: G.balance.x, y: G.balance.y - G.balance.d / 2, z: G.balance.h * 0.6 };
    case 'gate01':
      return { x: G.pivot.x, y: G.pivot.y, z: w.gate.z };
    default:
      return { x: G.axisX, y: G.axisY, z: 60 };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración. */
export function objRoom(w: F13World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  switch (id) {
    case 'spring01':
      return w.spring.onHook ? { x: G.axisX, y: G.axisY, z: G.hookZ - w.spring.driftCm - G.L0 - w.spring.x * 100 } : { x: 145, y: 17.8, z: G.stand.h };
    case 'hanger01':
    case 'vane01': {
      if (id === 'vane01' && !w.spring.vane) return { x: G.rack.vaneX, y: G.rack.vaneY, z: G.rack.h };
      return hangerBase(w);
    }
    case 'jack01':
      return { x: G.axisX, y: G.axisY, z: G.stand.h };
    case 'sensor01':
      return { x: G.axisX, y: G.axisY, z: sensorFaceZ(w.sensor.jackCm) - G.sensor.h };
    case 'guard01':
      return w.sensor.guard === 'off' ? { x: G.guard.offX, y: G.guard.offY, z: 0 } : { x: G.axisX, y: G.axisY, z: sensorFaceZ(w.sensor.jackCm) };
    case 'bob01':
      return bobRoom(w);
    case 'gate01':
      return { x: G.pivot.x, y: G.pivot.y, z: w.gate.z - G.gate.down - G.gate.bar };
    case 'pivot01':
      return { x: G.pivot.x, y: G.pivot.y, z: G.pivot.z - w.pendulum.driftCm };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
