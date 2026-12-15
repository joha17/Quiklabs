/**
 * Geometría visual de F26 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF26`): los módulos en sus zócalos o en la bandeja, las puntas en sus bornes o
 * en su gancho y la pinza de corriente cerrada sobre su bucle.
 */
import type { F26World } from '../../simulation/f26-world/types';
import { GEOF26, partSpot, probeSpot, SLOT_IDS, tipPostX } from '../../simulation/f26-world/geometry';
import { buildObjectsF26 } from '../../practices/practice-f26/definition';

export const DEG = Math.PI / 180;
const G = GEOF26;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF26().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: 180, y: 12, z: 0 };

/** Lo que se lee de frente: pantallas del osciloscopio, del multímetro y de la fuente. */
export type EyeKeyF26 = 'scope01' | 'dmm01' | 'supply01';

/** Punto que se mira de frente para leer cada pantalla. */
export function eyePoint(_w: F26World, target: EyeKeyF26 | string): P3 {
  switch (target) {
    case 'scope01':
      return { x: (G.scope.x0 + G.scope.x1) / 2 - 6, y: G.scope.y0, z: G.scope.h * 0.58 };
    case 'dmm01':
      return { x: (G.dmm.x0 + G.dmm.x1) / 2, y: G.dmm.y0 + 6, z: G.dmm.h };
    case 'supply01':
      return { x: (G.supply.x0 + G.supply.x1) / 2, y: G.supply.y0, z: G.supply.h * 0.62 };
    default:
      return { x: 100, y: 15, z: 2 };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F26World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  if (id in w.caps || id in w.inds) {
    const [x, y] = partSpot(w, id);
    const on = SLOT_IDS.some((s) => w.slots[s] === id);
    return { x, y, z: on ? G.board.h : 0 };
  }
  switch (id) {
    case 'probes01': {
      const sp = w.meter.probes === 'short' ? null : probeSpot(w.meter.probes);
      return sp
        ? { x: sp[0], y: sp[1], z: G.board.h + (w.meter.probes === 'S' ? G.postH : 0.2) }
        : { x: (G.probesHome.x0 + G.probesHome.x1) / 2, y: (G.probesHome.y0 + G.probesHome.y1) / 2, z: 0 };
    }
    case 'ch1p':
    case 'gnd01': {
      const at = id === 'ch1p' ? w.scope.ch1.tip : w.scope.ground;
      const px = tipPostX(at);
      if (px === null) return { x: G.hooks[id][0], y: G.hooks[id][1], z: 0 };
      return { x: px, y: (G.postY[0] + G.postY[1]) / 2, z: G.board.h + G.postH };
    }
    case 'clamp01': {
      if (w.clamp.at === 'none') return { x: G.hooks.clamp01[0], y: G.hooks.clamp01[1], z: 0 };
      const [x, y] = G.loops[w.clamp.at];
      return { x, y, z: G.board.h + 3.6 };
    }
    case 'switch01':
      return { x: (G.sw.x0 + G.sw.x1) / 2, y: (G.sw.y0 + G.sw.y1) / 2, z: G.board.h };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
