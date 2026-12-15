/**
 * Geometría visual de F19 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF19`): la cuerda va de la abrazadera del excitador a la del tensor, los
 * cabezales corren por el riel, la varilla del micrófono entra por la boca derecha del tubo.
 */
import type { F19World } from '../../simulation/f19-world/types';
import { GEOF19, gaugeS, micX, sensorX, speakerFaceX, stringX } from '../../simulation/f19-world/geometry';
import { buildObjectsF19 } from '../../practices/practice-f19/definition';

export const DEG = Math.PI / 180;
const G = GEOF19;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF19().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: G.gauge.asideX, y: G.gauge.asideY, z: 0 };

/** Lo que se lee de frente: la regla (en cada sensor, en el extremo o en la varilla del micrófono) y las pantallas. */
export type EyeKeyF19 = 'ruler:s1' | 'ruler:s2' | 'ruler:length' | 'ruler:mic' | 'generator01' | 'logger01' | 'dyn01' | 'balance01' | 'thermo01';

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(w: F19World, target: EyeKeyF19 | string): P3 {
  switch (target) {
    case 'ruler:s1':
      return { x: sensorX(w, 's1'), y: G.ruler.y0, z: G.ruler.h };
    case 'ruler:s2':
      return { x: sensorX(w, 's2'), y: G.ruler.y0, z: G.ruler.h };
    case 'ruler:length':
      return { x: stringX(G.len), y: G.ruler.y0, z: G.ruler.h };
    case 'ruler:mic':
      return { x: G.tube.x1 + 2, y: G.tube.y - 1, z: G.tube.z };
    case 'generator01':
      return { x: (G.generator.x0 + G.generator.x1) / 2, y: G.generator.y0, z: 19.5 };
    case 'logger01':
      return { x: (G.logger.x0 + G.logger.x1) / 2, y: G.logger.y0, z: 21.7 };
    case 'dyn01':
      return { x: (G.far.dyn0 + G.far.dyn1) / 2, y: G.axisY - G.far.dynR, z: G.axisZ };
    case 'balance01':
      return { x: (G.balance.x0 + G.balance.x1) / 2, y: G.balance.y0, z: G.balance.h * 0.5 };
    case 'thermo01':
      return { x: (G.thermo.x0 + G.thermo.x1) / 2, y: G.thermo.y0, z: G.tube.z + G.tube.r + 3 };
    default:
      return { x: G.x0 + G.len / 2, y: G.axisY, z: G.axisZ };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F19World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  switch (id) {
    case 'sens1':
      return { x: sensorX(w, 's1'), y: G.axisY, z: G.axisZ + G.sensor.gap };
    case 'sens2':
      return { x: sensorX(w, 's2'), y: G.axisY, z: G.axisZ + G.sensor.gap };
    case 'gauge01':
      return w.gaugeIn ? { x: stringX(gaugeS(w)), y: G.gauge.y0 + 3, z: G.gauge.z0 } : { x: G.gauge.asideX + 2, y: G.gauge.asideY + 3, z: 0 };
    case 'spool01':
      return w.balance.sampleOn ? { x: (G.balance.x0 + G.balance.x1) / 2, y: (G.balance.y0 + G.balance.y1) / 2, z: G.balance.h } : { x: G.spool.x, y: G.spool.y, z: 0 };
    case 'speaker01':
      return { x: speakerFaceX(w) - G.speaker.w / 2, y: G.tube.y, z: G.speaker.z0 };
    case 'mic01':
      return { x: micX(w), y: G.tube.y, z: G.tube.z - G.mic1.r };
    case 'cap01':
      return w.tube.capped ? { x: G.tube.x1, y: G.tube.y, z: G.tube.z - G.tube.r } : { x: G.cap.asideX + G.tube.r, y: G.cap.asideY + G.tube.r, z: 0 };
    case 'string01':
      return { x: G.x0 + G.len / 2, y: G.axisY, z: G.axisZ };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
