/**
 * Geometría visual de F22 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF22`): la placa cuelga del portaplacas a la altura del brazo, la sonda está en
 * su pinza o en uno de los entrehierros, la varilla y la espira giran con el goniómetro.
 */
import type { F22World } from '../../simulation/f22-world/types';
import { GEOF22, plateBottom } from '../../simulation/f22-world/geometry';
import { buildObjectsF22 } from '../../practices/practice-f22/definition';

export const DEG = Math.PI / 180;
const G = GEOF22;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF22().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: G.gap.x, y: G.gap.y, z: 0 };

/** Lo que se lee de frente: la regla bajo la placa y las pantallas. */
export type EyeKeyF22 = 'ruler:plate' | 'source01' | 'ammeter01' | 'balance01' | 'tesla01' | 'fsensor01' | 'stage01' | 'fieldctl01';

const mid = (a: number, b: number) => (a + b) / 2;

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(_w: F22World, target: EyeKeyF22 | string): P3 {
  switch (target) {
    case 'ruler:plate':
      return { x: G.gap.x, y: G.ruler.y0, z: G.ruler.h };
    case 'source01':
      return { x: mid(G.source.x0, G.source.x1), y: G.source.y0, z: G.source.h * 0.62 };
    case 'ammeter01':
      return { x: mid(G.ammeter.x0, G.ammeter.x1), y: G.ammeter.y0, z: G.ammeter.h * 0.62 };
    case 'balance01':
      return { x: mid(G.balance.x0, G.balance.x1), y: G.balance.y0, z: G.balance.h * 0.5 };
    case 'tesla01':
      return { x: mid(G.tesla.x0, G.tesla.x1), y: G.tesla.y0, z: G.tesla.h * 0.6 };
    case 'fsensor01':
      return { x: mid(G.fdisp.x0, G.fdisp.x1), y: G.fdisp.y0, z: G.fdisp.h * 0.6 };
    case 'fieldctl01':
      return { x: mid(G.fieldctl.x0, G.fieldctl.x1), y: G.fieldctl.y0, z: G.fieldctl.h * 0.6 };
    case 'stage01':
      return { x: G.emGap.x, y: G.stage.dial[2], z: G.stage.dial[5] };
    default:
      return { x: G.gap.x, y: G.gap.y, z: G.gap.z };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F22World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  switch (id) {
    case 'plate01':
      return w.stand.plate ? { x: G.gap.x, y: G.gap.y + w.stand.dy, z: plateBottom(w) } : { x: mid(G.rack.x0, G.rack.x1), y: mid(G.rack.y0, G.rack.y1), z: G.rack.h };
    case 'probe01':
      return w.probe.at === 'gap' ? { x: G.gap.x + 8, y: G.gap.y, z: G.gap.z - 0.5 } : w.probe.at === 'em' ? { x: G.emGap.x, y: G.emGap.y - 14, z: G.emGap.z - 0.4 } : o.pose;
    case 'rod01':
      return w.stage.mount === 'rod' ? { x: G.emGap.x, y: G.emGap.y, z: G.emGap.z - 0.3 } : o.pose;
    case 'loop01':
      return w.stage.mount === 'loop' ? { x: G.emGap.x, y: G.emGap.y, z: G.emGap.z - G.loop.half } : o.pose;
    case 'stand01':
      return { x: o.pose.x, y: o.pose.y + w.stand.dy, z: 0 };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
