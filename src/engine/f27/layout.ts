/**
 * Geometría visual de F27 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF27`): los módulos en sus zócalos, en el LCR o en la bandeja, la ficha del
 * cable en el jack de su fila y las puntas en sus bornes o en su gancho.
 */
import type { F27World } from '../../simulation/f27-world/types';
import { GEOF27, leadsSpot, partSpot, postX } from '../../simulation/f27-world/geometry';
import { buildObjectsF27 } from '../../practices/practice-f27/definition';

export const DEG = Math.PI / 180;
const G = GEOF27;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF27().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: 176, y: 12, z: 0 };

/** Lo que se lee de frente: pantallas del generador, del osciloscopio, del medidor LCR y del multímetro. */
export type EyeKeyF27 = 'gen01' | 'scope01' | 'lcr01' | 'dmm01';

/** Panel frontal de los aparatos: la cara y = y0 (el frente) con la pantalla arriba. */
export function eyePoint(_w: F27World, target: EyeKeyF27 | string): P3 {
  switch (target) {
    case 'gen01':
      return { x: (G.gen.x0 + G.gen.x1) / 2, y: G.gen.y0, z: G.gen.h * 0.6 };
    case 'scope01':
      return { x: (G.scope.x0 + G.scope.x1) / 2 - 6, y: G.scope.y0, z: G.scope.h * 0.58 };
    case 'lcr01':
      return { x: (G.lcr.x0 + G.lcr.x1) / 2, y: G.lcr.y0, z: G.lcr.h * 0.62 };
    case 'dmm01':
      return { x: (G.dmm.x0 + G.dmm.x1) / 2, y: G.dmm.y0, z: G.dmm.h * 0.62 };
    default:
      return { x: 90, y: 15, z: 2 };
  }
}

const onBoard = (w: F27World, id: string) => (Object.keys(w.slots) as Array<keyof F27World['slots']>).some((s) => w.slots[s] === id);

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F27World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  if (id in w.parts) {
    const [x, y] = partSpot(w, id);
    return { x, y, z: onBoard(w, id) ? G.board.h : w.lcr.part === id ? G.lcrSocket.h : 0 };
  }
  switch (id) {
    case 'lead01':
      return { x: G.rows[w.lead], y: (G.jackY[0] + G.jackY[1]) / 2, z: G.board.h };
    case 'leads01': {
      const sp = leadsSpot(w.meter.leads);
      return sp ? { x: sp[0], y: sp[1], z: w.meter.leads === 'gen' ? 0 : G.board.h + 2.2 } : { x: (G.leadsHome.x0 + G.leadsHome.x1) / 2, y: (G.leadsHome.y0 + G.leadsHome.y1) / 2, z: 0 };
    }
    case 'ch1p':
    case 'ch2p':
    case 'gnd01': {
      const at = id === 'ch1p' ? w.scope.ch1.tip : id === 'ch2p' ? w.scope.ch2.tip : w.scope.ground;
      const px = postX(at);
      if (px === null) return { x: G.scopeProbes[id][0], y: G.scopeProbes[id][1], z: 0 };
      const dx = id === 'ch1p' ? -0.9 : id === 'ch2p' ? 0.9 : 0;
      return { x: px + dx, y: (G.postY[0] + G.postY[1]) / 2, z: G.board.h + G.postH + (id === 'gnd01' ? 3.1 : 0) };
    }
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
