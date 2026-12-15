/**
 * F23 — estaciones e instrumental sobre la mesada de 560 × 64 cm. Delante, el carril con el carro y el imán, el asiento
 * central de la bobina (el carril pasa por dentro) y el asiento del extremo; detrás, el registrador con el voltímetro
 * diferencial, la caja de carga, el óhmetro y el portabobinas con las tres bobinas y el estuche del imán.
 * A: seguridad · B: bobina · C: desplazamiento · D: registro eléctrico · E: análisis · F: vista general y entrega.
 */
import type { F23Object, F23ObjKind, Pose } from '../../simulation/f23-world/types';
import { CART_MIN, GEOF23 } from '../../simulation/f23-world/geometry';

export type F23Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F23 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F23Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF23;

export const F23_STATIONS: F23Station[] = [
  { id: 'A', target: [190, 24, 10], dist: 300, elevation: 0.5 },
  { id: 'B', target: [215, 30, 10], dist: 125, elevation: 0.45, azimuth: 0.2 },
  { id: 'C', target: [110, 20, 12], dist: 95, elevation: 0.42, azimuth: -0.25 },
  { id: 'D', target: [112, 46, 10], dist: 120, elevation: 0.5 },
  { id: 'E', target: [80, 38, 14], dist: 70, elevation: 0.25 },
  { id: 'F', target: [200, 32, 10], dist: 420, elevation: 0.55 },
];

type ObjSpec = { id: string; kind: F23ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F23Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });

export function buildObjectsF23(): F23Object[] {
  const R = G.rail;
  const Rk = G.rack;
  const Mc = G.magnetCase;
  const cx = (b: { x0: number; x1: number }) => (b.x0 + b.x1) / 2;
  const cy = (b: { y0: number; y1: number }) => (b.y0 + b.y1) / 2;
  return [
    O({ id: 'rail01', kind: 'rail', pose: P((R.x0 + R.x1) / 2, G.axisY, 0) }),
    O({ id: 'encoder01', kind: 'encoder', pose: P((R.x0 + R.x1) / 2, R.y1, R.z0), support: 'rail01' }),
    O({ id: 'cart01', kind: 'cart', pose: P(CART_MIN, G.axisY, G.cart.z0), support: 'rail01', movable: true }),
    O({ id: 'magnet01', kind: 'magnet', pose: P(CART_MIN, G.axisY, G.axisZ - G.magnet.r), support: 'cart01', movable: true }),
    O({ id: 'stand_mid', kind: 'stand', pose: P(G.seats.mid.x, G.axisY, 0) }),
    O({ id: 'stand_end', kind: 'stand', pose: P(G.seats.end.x, G.axisY, 0) }),
    O({ id: 'coilA', kind: 'coil', pose: P(Rk.slots.coilA, Rk.y, Rk.h), support: 'rack01', movable: true }),
    O({ id: 'coilB', kind: 'coil', pose: P(Rk.slots.coilB, Rk.y, Rk.h), support: 'rack01', movable: true }),
    O({ id: 'coilC', kind: 'coil', pose: P(Rk.slots.coilC, Rk.y, Rk.h), support: 'rack01', movable: true }),
    O({ id: 'rack01', kind: 'rack', pose: P((Rk.x0 + Mc.x1) / 2, Rk.y, 0) }),
    O({ id: 'logger01', kind: 'logger', pose: P(cx(G.logger), cy(G.logger), 0) }),
    O({ id: 'probes01', kind: 'probes', pose: P(106, 31.5, 0) }),
    O({ id: 'load01', kind: 'load', pose: P(cx(G.load), cy(G.load), 0) }),
    O({ id: 'ohm01', kind: 'ohmmeter', pose: P(cx(G.ohmmeter), cy(G.ohmmeter), 0) }),
  ];
}
