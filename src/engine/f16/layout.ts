/**
 * Geometría visual de F16 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF16`): la pinza sostiene el bloque por arriba, las sondas bajan a su
 * recipiente, el vaso va de la camisa al platillo, la fuente corre por su riel y los termopares se prenden a la barra.
 */
import type { F16World, ProbeId, TcId } from '../../simulation/f16-world/types';
import { GEOF16, barX, blockBase, blockSideCm, cupBase, probeTip, sourceY } from '../../simulation/f16-world/geometry';
import { buildObjectsF16 } from '../../practices/practice-f16/definition';

export const DEG = Math.PI / 180;
const G = GEOF16;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF16().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: 0, y: 0, z: 0 };

/** Lo que se lee de frente: el termómetro (a la altura de la columna), la probeta (menisco), la regla en cada termopar y las pantallas. */
export type EyeKeyF16 = 'thermo01' | 'cyl01' | 'ruler:tc1' | 'ruler:tc2' | 'ruler:tc3' | 'balance01' | 'meter01' | 'logger01';

/** z de la columna del termómetro para una temperatura (escala de 0 a 100 °C entre z0 + 1 y z1 − 1). */
export const thermoZ = (c: number) => G.thermo.z0 + 1 + (Math.max(-5, Math.min(105, c)) / 100) * (G.thermo.z1 - G.thermo.z0 - 2);
/** z del menisco de la probeta. */
export const cylZ = (ml: number) => G.cylinder.base + (Math.max(0, ml) / 250) * (G.cylinder.h - G.cylinder.base - 2);

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(w: F16World, target: EyeKeyF16 | string): P3 {
  switch (target) {
    case 'thermo01':
      return { x: G.thermo.x, y: G.thermo.y - 0.4, z: thermoZ(w.bath.T) };
    case 'cyl01':
      return { x: G.cylinder.x, y: G.cylinder.y - G.cylinder.r, z: cylZ(w.cylinder.ml) };
    case 'ruler:tc1':
    case 'ruler:tc2':
    case 'ruler:tc3': {
      const tc = w.tcs[target.slice(6) as TcId];
      return { x: barX(tc?.xCm ?? 15), y: G.ruler[2], z: G.ruler[5] };
    }
    case 'balance01':
      return { x: (G.balance.body[0] + G.balance.body[1]) / 2, y: G.balance.body[2], z: G.balance.body[5] * 0.5 };
    case 'meter01':
      return { x: (G.meter[0] + G.meter[1]) / 2, y: G.meter[2], z: G.meter[5] * 0.6 };
    case 'logger01':
      return { x: (G.logger[0] + G.logger[1]) / 2, y: G.logger[2], z: G.logger[5] * 0.62 };
    default:
      return { x: 250, y: 30, z: 10 };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F16World, id: string, logical = false): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand' && !logical) return o.pose;
  switch (id) {
    case 'blockAl':
    case 'blockCu':
      return blockBase(w, id);
    case 'probe1':
    case 'probe2':
      return probeTip(w, id as ProbeId);
    case 'cup01':
      return cupBase(w);
    case 'lid01':
      return w.cup.lid ? { x: G.cal.x, y: G.cal.y, z: G.cal.h } : { x: G.cal.lidAside[0], y: G.cal.lidAside[1], z: 0 };
    case 'tongs01': {
      if (w.holding && w.blocks[w.holding].place === 'tongs') {
        const p = blockBase(w, w.holding);
        return { x: p.x, y: p.y, z: p.z + blockSideCm(w, w.holding) };
      }
      return { x: (G.tongs[0] + G.tongs[1]) / 2, y: (G.tongs[2] + G.tongs[3]) / 2, z: 0 };
    }
    case 'source01':
      return { x: G.bars.x0 - G.source.jaw - G.source.w / 2, y: sourceY(w), z: G.source.z0 };
    case 'tc1':
    case 'tc2':
    case 'tc3': {
      const tc = w.tcs[id];
      if (tc.bar) return { x: barX(tc.xCm), y: G.bars.y[tc.bar], z: G.bars.z + G.bars.r };
      return { x: G.tcPark.x[Number(id.slice(2)) - 1], y: G.tcPark.y, z: G.tcPark.z };
    }
    case 'barAl':
    case 'barCu':
      return { x: G.bars.x0 + G.bars.len / 2, y: G.bars.y[id], z: 0 };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
