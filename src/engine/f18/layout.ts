/**
 * Geometría visual de F18 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF18`): los módulos en sus zócalos o en la bandeja, las puntas en sus bornes o
 * en su gancho, la placa móvil a la separación verdadera y la lámina en la fracción insertada.
 */
import type { F18World } from '../../simulation/f18-world/types';
import { GEOF18, movableFaceX, partSpot, plateThickCm, probeSpot, tipPostX } from '../../simulation/f18-world/geometry';
import { buildObjectsF18 } from '../../practices/practice-f18/definition';

export const DEG = Math.PI / 180;
const G = GEOF18;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF18().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: 176, y: 12, z: 0 };

/** Lo que se lee de frente: pantallas del osciloscopio, multímetro, electrómetro y fuente, y la escala del vernier. */
export type EyeKeyF18 = 'scope01' | 'dmm01' | 'elec01' | 'supply01' | 'vernier';

/** Índice del vernier (x de la sala) en el carro de la placa móvil. */
export const vernierIndexX = (w: F18World) => movableFaceX(w) + plateThickCm(w) + 1.9;

/** Punto que se mira de frente para leer cada pantalla o escala. */
export function eyePoint(w: F18World, target: EyeKeyF18 | string): P3 {
  switch (target) {
    case 'scope01':
      return { x: (G.scope.x0 + G.scope.x1) / 2 - 6, y: G.scope.y0, z: 14 };
    case 'dmm01':
      return { x: (G.dmm.x0 + G.dmm.x1) / 2, y: G.dmm.y0, z: G.dmm.h * 0.62 };
    case 'elec01':
      return { x: (G.elec.x0 + G.elec.x1) / 2, y: G.elec.y0, z: G.elec.h * 0.62 };
    case 'supply01':
      return { x: (G.supply.x0 + G.supply.x1) / 2, y: G.supply.y0, z: G.supply.h * 0.62 };
    case 'vernier':
      return { x: vernierIndexX(w), y: G.vernier.y0, z: G.vernier.h };
    default:
      return { x: 100, y: 15, z: 2 };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F18World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  if (id in w.resistors || id in w.caps) {
    const [x, y] = partSpot(w, id);
    const on = (['rs', 'c', 'rp'] as const).some((s) => w.slots[s] === id);
    return { x, y, z: on ? G.board.h : 0 };
  }
  switch (id) {
    case 'probes01': {
      const sp = probeSpot(w.meter.probes);
      return sp ? { x: sp[0], y: sp[1], z: G.board.h + 2.6 } : { x: (G.probesHome.x0 + G.probesHome.x1) / 2, y: (G.probesHome.y0 + G.probesHome.y1) / 2, z: 0 };
    }
    case 'ch1p':
    case 'ch2p':
    case 'gnd01': {
      const at = id === 'ch1p' ? w.scope.ch1.tip : id === 'ch2p' ? w.scope.ch2.tip : w.scope.ground;
      const px = tipPostX(at);
      if (px === null) return { x: G.scopeProbes[id][0], y: G.scopeProbes[id][1], z: 0 };
      return { x: px, y: (G.postY[0] + G.postY[1]) / 2, z: G.board.h + G.postH };
    }
    case 'slab01':
      return { x: G.plates.fixedX + 0.2, y: G.plates.py0 + 11 * w.plates.slabF - 6, z: G.plates.railH };
    case 'feeler01':
      return w.plates.feeler ? { x: G.plates.fixedX + 0.2, y: 25, z: 6 } : { x: (G.feelerHome.x0 + G.feelerHome.x1) / 2, y: (G.feelerHome.y0 + G.feelerHome.y1) / 2, z: 0 };
    case 'cref01':
      return w.elec.refOn ? { x: 402, y: 42, z: G.elec.h + 1.5 } : { x: G.cref.home[0] + G.cref.w / 2, y: G.cref.home[1] + G.cref.d / 2, z: 0 };
    case 'plates01':
      return { x: (G.plates.fixedX + movableFaceX(w)) / 2, y: 25, z: G.plates.pz0 };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
