/**
 * Geometría visual de F17 (cm de la sala, z = 0 en la cara de la mesada). La escena, la cámara y el controlador leen
 * las MISMAS medidas que el dominio (`GEOF17`): las esferas sobre el eje del banco, el carro sobre la regla, las fuentes
 * y la sonda en la grilla del tablero, los electrodos y la punta sobre el papel.
 */
import type { F17World } from '../../simulation/f17-world/types';
import { GEOF17, boardX, boardY, paperX, paperY, sourceRoom, sphereAX, sphereBX } from '../../simulation/f17-world/geometry';
import { buildObjectsF17 } from '../../practices/practice-f17/definition';

export const DEG = Math.PI / 180;
const G = GEOF17;

export type P3 = { x: number; y: number; z: number };

/** Poses de partida (lugar de cada pieza). */
const HOME: Record<string, P3> = Object.fromEntries(buildObjectsF17().map((o) => [o.id, { x: o.pose.x, y: o.pose.y, z: o.pose.z }]));
export const homeOf = (id: string): P3 => HOME[id] ?? { x: 200, y: 30, z: 0 };

/** Lo que se lee de frente: la regla en el índice del carro y las pantallas de los instrumentos. */
export type EyeKeyF17 = 'ruler' | 'gen01' | 'force01' | 'probemeter01' | 'electrometer01' | 'source01' | 'meter01';

const mid = (a: number, b: number) => (a + b) / 2;

/** Punto que se mira de frente para leer cada escala o pantalla. */
export function eyePoint(w: F17World, target: EyeKeyF17 | string): P3 {
  switch (target) {
    case 'ruler':
      return { x: sphereBX(w), y: G.ruler.y0, z: G.ruler.h };
    case 'gen01':
      return { x: mid(G.gen.x0, G.gen.x1), y: G.gen.y0, z: G.gen.h * 0.7 };
    case 'force01':
      return { x: mid(G.sensor.x0, G.sensor.x1) + w.coulomb.driftCm, y: G.sensor.y0, z: G.sensor.z1 - 4 };
    case 'probemeter01':
      return { x: mid(G.probeMeter.x0, G.probeMeter.x1), y: G.probeMeter.y0, z: G.probeMeter.h * 0.65 };
    case 'electrometer01':
      return { x: mid(G.electrometer.x0, G.electrometer.x1), y: G.electrometer.y0, z: G.electrometer.h * 0.65 };
    case 'source01':
      return { x: mid(G.supply.x0, G.supply.x1), y: G.supply.y0, z: G.supply.h * 0.65 };
    case 'meter01':
      return { x: mid(G.meter.x0, G.meter.x1), y: G.meter.y0, z: G.meter.h };
    default:
      return { x: G.xA0 + 20, y: G.axisY, z: G.axisZ };
  }
}

/** Lugar de cada objeto para la cámara, las etiquetas y el cursor de la demostración (base del objeto). */
export function objRoom(w: F17World, id: string): P3 {
  const o = w.objects[id];
  if (!o) return { x: 0, y: 0, z: 0 };
  if (o.support === 'hand') return o.pose;
  switch (id) {
    case 'sphereA':
      return { x: sphereAX(w), y: G.axisY, z: G.axisZ - w.params.sphereR * 100 };
    case 'sphereB':
      return { x: sphereBX(w), y: G.axisY, z: G.base.h };
    case 'force01':
      return { x: mid(G.sensor.x0, G.sensor.x1) + w.coulomb.driftCm, y: G.axisY, z: G.base.h };
    case 'shield01':
      return w.coulomb.shieldIn ? { x: G.shield.x, y: G.axisY, z: G.base.h } : { x: mid(G.shield.aside.x0, G.shield.aside.x1), y: mid(G.shield.aside.y0, G.shield.aside.y1), z: 0 };
    case 'calmass01':
      return w.coulomb.calIn ? { x: mid(G.calMass.x0, G.calMass.x1) + w.coulomb.driftCm, y: G.axisY, z: G.calMass.z0 } : { x: G.calMass.aside.x + 1.5, y: G.calMass.aside.y + 1.5, z: 0 };
    case 'c1':
    case 'c2':
    case 'c3': {
      const p = sourceRoom(w, id);
      return { x: p.x, y: p.y, z: p.z0 };
    }
    case 'probe01':
      return { x: boardX(w.board.probe.gx), y: boardY(w.board.probe.gy), z: G.board.h };
    case 'vprobe01':
      return { x: boardX(w.board.vprobe.gx), y: boardY(w.board.vprobe.gy), z: G.board.h };
    case 'elecL':
    case 'elecR': {
      const e = w.paper.elec[id];
      return { x: paperX(e.px), y: paperY(e.py), z: G.paperBoard.h };
    }
    case 'tip01':
      return { x: paperX(w.tip.px), y: paperY(w.tip.py), z: G.paperBoard.h + (w.tip.pressed ? 0 : G.tip.lift) };
  }
  return { x: o.pose.x, y: o.pose.y, z: o.pose.z };
}
