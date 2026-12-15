/**
 * Geometría visual de F25 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF25`): los módulos en sus zócalos o en la bandeja, las puntas del multímetro,
 * la sonda diferencial y el cable de la sonda de corriente en sus lugares o en su gancho.
 */
import type { F25World } from '../../simulation/f25-world/types';
import { GEOF25, baseOf, diffSpot, jackSpot, partSpot, probeSpot, slotOf } from '../../simulation/f25-world/geometry';
import { buildObjectsF25 } from '../../practices/practice-f25/definition';

export const DEG = Math.PI / 180;
const G = GEOF25;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF25().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: 214, y: 11, z: 0 };

/** Lo que se lee de frente: pantalla del osciloscopio, del multímetro y de la fuente. */
export type EyeKeyF25 = 'scope01' | 'dmm01' | 'supply01';

/** Punto que se mira de frente para leer cada pantalla. */
export function eyePoint(_w: F25World, target: EyeKeyF25 | string): P3 {
  switch (target) {
    case 'scope01':
      return { x: (G.scope.x0 + G.scope.x1) / 2 - 6, y: G.scope.y0, z: 15 };
    case 'dmm01':
      return { x: (G.dmm.x0 + G.dmm.x1) / 2, y: G.dmm.y0, z: G.dmm.h * 0.62 };
    case 'supply01':
      return { x: (G.supply.x0 + G.supply.x1) / 2, y: G.supply.y0, z: G.supply.h * 0.62 };
    default:
      return { x: 100, y: 15, z: 2 };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F25World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  if (id in w.resistors || id in w.coils || o.kind === 'jumper' || o.kind === 'diode' || o.kind === 'sensor') {
    const [x, y] = partSpot(w, id);
    return { x, y, z: slotOf(w, id) ? G.board.h : 0 };
  }
  switch (id) {
    case 'probes01': {
      const sp = probeSpot(w.meter.probes);
      return sp ? { x: sp[0], y: sp[1], z: G.board.h + 2.6 } : { x: (G.probesHome.x0 + G.probesHome.x1) / 2, y: (G.probesHome.y0 + G.probesHome.y1) / 2, z: 0 };
    }
    case 'ch1p': {
      const sp = diffSpot(w.scope.ch1.at);
      return sp ? { x: sp[0], y: sp[1], z: G.board.h + (w.scope.ch1.at === 'S' ? G.postH : 0.4) } : { x: G.leads.ch1p[0], y: G.leads.ch1p[1], z: 0 };
    }
    case 'ch2c': {
      const on = w.scope.ch2.plugged && !!w.slots.sense;
      if (on) {
        const [x, y] = jackSpot();
        return { x, y, z: G.board.h + G.module.h + 1.4 };
      }
      return { x: G.leads.ch2c[0], y: G.leads.ch2c[1], z: 0 };
    }
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}

/** Altura de la parte más alta de un módulo (para la etiqueta y el cursor). */
export const moduleTopZ = (w: F25World, id: string) => (id in w.coils ? baseOf(w, id).h + G.coil.h + 1.4 : G.module.h + 2.6);
