/**
 * Geometría visual de F24 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF24`): el eje del rotor, el cárter, los imanes, las escobillas, la manivela y
 * los instrumentos se dibujan donde el dominio los ubica.
 */
import type { F24World } from '../../simulation/f24-world/types';
import { GEOF24, magnetShift } from '../../simulation/f24-world/geometry';
import { buildObjectsF24 } from '../../practices/practice-f24/definition';

export const DEG = Math.PI / 180;
const G = GEOF24;
const mid = (a: number, b: number) => (a + b) / 2;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF24().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: mid(G.rack.x0, G.rack.x1), y: mid(G.rack.y0, G.rack.y1), z: G.rack.h };

/** Lo que se lee de frente: el voltímetro, el tacómetro, el torquímetro y la pantalla del analizador. */
export type EyeKeyF24 = 'vm01' | 'tacho01' | 'torque01' | 'scope01';

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(_w: F24World, target: EyeKeyF24 | string): P3 {
  switch (target) {
    case 'vm01':
      return { x: mid(G.voltmeter.x0, G.voltmeter.x1), y: G.voltmeter.y0, z: G.voltmeter.h * 0.7 };
    case 'tacho01':
      return { x: mid(G.tacho.x0, G.tacho.x1), y: G.tacho.y0, z: G.plate.h + G.tacho.h * 0.45 };
    case 'torque01':
      return { x: mid(G.torque.x0, G.torque.x1), y: G.axisY - G.torque.r, z: G.axisZ + G.torque.r + 1 };
    case 'scope01':
      return { x: mid(G.scope.x0, G.scope.x1), y: G.scope.y0, z: G.scope.h * 0.6 };
    default:
      return { x: mid(G.guard.x0, G.guard.x1), y: G.axisY, z: G.axisZ };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F24World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  return restRoom(w, id);
}

/** Lugar lógico de un objeto según el dominio (aunque esté en la mano): de ahí se toma y ahí vuelve. */
export function restRoom(w: F24World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  const R = G.rack;
  switch (id) {
    case 'crank01':
      return { x: mid(G.crank.handleX0, G.crank.handleX1), y: G.crank.axisY, z: G.plate.h };
    case 'magnets01':
      return { x: mid(G.magnets.x0, G.magnets.x1), y: G.axisY - G.magnets.inner - G.magnets.t - magnetShift(w), z: G.magnets.z0 };
    case 'brushes01':
      return { x: mid(G.brushes.x0, G.brushes.x1), y: mid(G.brushes.y0, G.brushes.y1), z: G.brushes.downZ0 + (w.circuit.brushes === 'up' ? G.brushes.upLift : 0) };
    case 'pin01':
      return w.pinIn ? { x: mid(G.pin.holder.x0, G.pin.holder.x1), y: G.pin.holder.y0, z: G.pin.z - G.pin.r } : { x: mid(G.pin.aside.x0, G.pin.aside.x1), y: mid(G.pin.aside.y0, G.pin.aside.y1), z: 0 };
    case 'cart50':
    case 'cart100':
    case 'cart200': {
      const n = Number(id.slice(4)) as 50 | 100 | 200;
      if (w.rotor.n === n) return { x: mid(G.coil.x0, G.coil.x1), y: G.axisY, z: G.axisZ - G.coil.r };
      return { x: mid(R.cx0, R.cx1), y: R.seats[n], z: R.h };
    }
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
