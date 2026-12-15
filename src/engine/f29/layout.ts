/**
 * Geometría visual de F29 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF29`): el disco gira alrededor de P, el elemento se dibuja en su marco, el
 * brazo del fotómetro corre a 15,5 cm del centro y los carros del banco están donde dice la regla.
 */
import type { CarriageId, F29World } from '../../simulation/f29-world/types';
import { GEOF29, carriageX, detectorXY } from '../../simulation/f29-world/geometry';
import { buildObjectsF29 } from '../../practices/practice-f29/definition';

export const DEG = Math.PI / 180;
const G = GEOF29;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF29().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: G.P.x, y: G.P.y, z: 0 };

/** Lo que se lee de frente: el disco desde arriba, el índice de cada carro sobre la regla, la pantalla y el lector. */
export type EyeKeyF29 = 'disc' | 'rail:object' | 'rail:mirror' | 'rail:screen' | 'screen01' | 'meter01';

/** Altura del índice de los carros (cara frontal del carro, sobre la regla). */
export const RAIL_INDEX_Z = G.carriage.h1;

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(w: F29World, target: EyeKeyF29 | string): P3 {
  switch (target) {
    case 'disc':
      return { x: G.P.x, y: G.P.y, z: G.discTop };
    case 'rail:object':
    case 'rail:mirror':
    case 'rail:screen': {
      const id = target.slice(5) as CarriageId;
      return { x: carriageX(w.bench.carriages[id].s), y: G.bench.y0 - 1, z: RAIL_INDEX_Z - 1 };
    }
    case 'screen01':
      return { x: carriageX(w.bench.carriages.screen.s), y: G.bench.axisY, z: (G.screen.z0 + G.bench.axisZ) / 2 };
    case 'meter01':
      return { x: (G.meter.x0 + G.meter.x1) / 2, y: G.meter.y0, z: G.meter.h * 0.6 };
    default:
      return { x: G.P.x, y: G.P.y, z: G.discTop };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F29World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  const B = G.bench;
  switch (id) {
    case 'lamp01':
      return { x: (G.lamp.x0 + G.lamp.x1) / 2, y: (G.lamp.y0 + G.lamp.y1) / 2, z: 0 };
    case 'mirror01':
    case 'block01':
      if (o.support === 'platform01') return { x: G.P.x, y: G.P.y, z: G.discTop };
      {
        const r = id === 'mirror01' ? G.mirrorAside : G.blockAside;
        return { x: (r[0] + r[1]) / 2, y: (r[2] + r[3]) / 2, z: G.case1.h };
      }
    case 'detector01': {
      const [x, y] = detectorXY(w);
      return { x, y, z: 0 };
    }
    case 'holder01':
      return { x: carriageX(w.bench.carriages.mirror.s), y: B.axisY, z: G.carriage.h0 };
    case 'screen01':
      return { x: carriageX(w.bench.carriages.screen.s), y: B.axisY, z: G.carriage.h0 };
    case 'objlamp01':
      return { x: carriageX(w.bench.carriages.object.s) + 2, y: B.axisY, z: G.carriage.h0 };
    case 'concave01':
    case 'convex01':
      if (o.support === 'holder01') return { x: carriageX(w.bench.carriages.mirror.s) + 1, y: B.axisY, z: B.axisZ - 5 };
      {
        const r = G.spareMirror;
        const off = id === 'convex01' ? 0 : 12;
        return { x: (r[0] + r[1]) / 2 + off, y: (r[2] + r[3]) / 2, z: G.case2.h };
      }
    case 'lens01':
      return { x: (G.lensAside[0] + G.lensAside[1]) / 2, y: (G.lensAside[2] + G.lensAside[3]) / 2, z: G.case2.h };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
