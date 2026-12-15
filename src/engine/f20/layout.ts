/**
 * Geometría visual de F20 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF20`): cada pata va al centro de su agujero, las puntas del multímetro y los
 * bornes de la fuente se apoyan en el agujero o la pata que el dominio registró.
 */
import type { F20World } from '../../simulation/f20-world/types';
import { GEOF20, holeXY, terminalPos } from '../../simulation/f20-world/geometry';
import { buildObjectsF20 } from '../../practices/practice-f20/definition';

export const DEG = Math.PI / 180;
const G = GEOF20;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF20().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: (G.tray.x0 + G.tray.x1) / 2, y: (G.tray.y0 + G.tray.y1) / 2, z: G.tray.h };

/** Lo que se lee de frente: la pantalla del multímetro, la de cada sensor y los medidores de aguja de la fuente. */
export type EyeKeyF20 = 'meter01' | 'cs1' | 'cs2' | 'supply01';

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(_w: F20World, target: EyeKeyF20 | string): P3 {
  switch (target) {
    case 'meter01':
      return { x: (G.meter.x0 + G.meter.x1) / 2, y: G.meter.y0, z: G.meter.h * 0.72 };
    case 'cs1':
    case 'cs2': {
      const s = G.sensors[target];
      return { x: (s.x0 + s.x1) / 2, y: (s.y0 + s.y1) / 2, z: s.h };
    }
    case 'supply01':
      return { x: (G.supply.x0 + G.supply.x1) / 2 - 8, y: G.supply.y0, z: G.supply.h * 0.68 };
    default:
      return { x: (G.board.x0 + G.board.x1) / 2, y: (G.board.y0 + G.board.y1) / 2, z: G.board.h };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F20World, id: string): P3 {
  const o = w.objects[id];
  if (!o) {
    // Agujero de la placa o pata de una pieza («ra:a»).
    if (/^[a-jPNpn]\d{1,2}$/.test(id)) {
      const q = holeXY(id);
      return { x: q.x, y: q.y, z: G.board.h };
    }
    return { x: 0, y: 0, z: 0 };
  }
  if (o.support === 'hand') return o.pose;
  const p = w.parts[id];
  if (p && (p.a.hole || p.b.hole)) {
    const a = terminalPos(w, id, 'a');
    const b = terminalPos(w, id, 'b');
    if (p.kind === 'sensor') return { x: (G.sensors[id as 'cs1' | 'cs2'].x0 + G.sensors[id as 'cs1' | 'cs2'].x1) / 2, y: (G.sensors[id as 'cs1' | 'cs2'].y0 + G.sensors[id as 'cs1' | 'cs2'].y1) / 2, z: 0 };
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: G.board.h };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
