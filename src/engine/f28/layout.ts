/**
 * Geometría visual de F28 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF28`): el brazo gira alrededor del centro de la mesa de la red, el carro del
 * sensor corre por el riel y los elementos ópticos van en sus asientos o en la bandeja.
 */
import type { F28World } from '../../simulation/f28-world/types';
import { GEOF28, armPoint, opticBoxes, railX, sensorX } from '../../simulation/f28-world/geometry';
import { buildObjectsF28 } from '../../practices/practice-f28/definition';

export const DEG = Math.PI / 180;
const G = GEOF28;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF28().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: G.tray.x0, y: G.tray.y0, z: 0 };

/** Lo que se lee de frente: el lector, el luxómetro, la fuente, la regla del riel (índice o filamento) y el aro del analizador. */
export type EyeKeyF28 = 'readout01' | 'lux01' | 'supply01' | 'ruler:sensor' | 'ruler:filament' | 'ring:pol2' | 'solar01';

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(w: F28World, target: EyeKeyF28 | string): P3 {
  switch (target) {
    case 'readout01':
      return { x: (G.readout.x0 + G.readout.x1) / 2, y: G.readout.y0, z: G.readout.h * 0.7 };
    case 'lux01':
      return { x: (G.luxmeter.x0 + G.luxmeter.x1) / 2, y: G.luxmeter.y0, z: G.luxmeter.h * 0.7 };
    case 'supply01':
      return { x: (G.supply.x0 + G.supply.x1) / 2, y: G.supply.y0, z: G.supply.h * 0.7 };
    case 'ruler:sensor':
      return { x: sensorX(w), y: G.rail.y0, z: G.rail.h };
    case 'ruler:filament':
      return { x: railX(0), y: G.rail.y0, z: G.rail.h };
    case 'ring:pol2': {
      const b = opticBoxes(w, 'pol2').frame;
      return { x: (b[0] + b[1]) / 2, y: b[2], z: (b[4] + b[5]) / 2 };
    }
    case 'solar01':
      return { x: G.solar.aperture.x + 14, y: G.solar.y0, z: G.solar.h * 0.75 };
    default:
      return { x: G.table.cx, y: G.table.cy, z: G.axisZ };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F28World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  switch (id) {
    case 'hglamp01': {
      const H = w.hg.seated ? G.hg.seat : G.hg.aside;
      return { x: (H[0] + H[1]) / 2, y: (H[2] + H[3]) / 2, z: 0 };
    }
    case 'fiber01': {
      const F = w.solar.fiberSeated ? G.fiber.seat : G.fiber.hook;
      return { x: (F[0] + F[1]) / 2, y: (F[2] + F[3]) / 2, z: 0 };
    }
    case 'arm01': {
      const p = armPoint(w, G.arm.head.r0 + 3);
      return { x: p.x, y: p.y, z: 0 };
    }
    case 'luxhead01':
      return { x: sensorX(w), y: G.rail.y, z: G.rail.h };
    case 'bulb01': {
      const B = w.rail.source === 'bulb' ? G.bulb.housing : G.bulb.aside;
      return { x: (B[0] + B[1]) / 2, y: (B[2] + B[3]) / 2, z: w.rail.source === 'bulb' ? G.rail.h : 0 };
    }
    case 'panel01': {
      const B = w.rail.source === 'panel' ? G.panel.housing : G.panel.aside;
      return { x: (B[0] + B[1]) / 2, y: (B[2] + B[3]) / 2, z: w.rail.source === 'panel' ? G.rail.h : 0 };
    }
    case 'cap01':
      return w.lux.capOn ? { x: sensorX(w) - G.sensor.capT, y: G.rail.y, z: G.sensor.z0 } : { x: (G.cap.aside[0] + G.cap.aside[1]) / 2, y: (G.cap.aside[2] + G.cap.aside[3]) / 2, z: 0 };
    case 'pol1':
    case 'pol2':
    case 'filter01': {
      const b = opticBoxes(w, id).base;
      return { x: (b[0] + b[1]) / 2, y: (b[2] + b[3]) / 2, z: b[4] };
    }
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
