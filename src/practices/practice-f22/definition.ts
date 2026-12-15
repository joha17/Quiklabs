/**
 * F22 — estaciones e instrumental sobre la mesada de 560 × 64 cm. A la izquierda, la fuente y el amperímetro con los
 * cables; en el centro izquierdo, la balanza con el portaimanes, el soporte en T con el portaplacas, la gradilla de
 * placas, la caja de imanes y la regla; luego el teslámetro con la sonda y el termómetro IR; a la derecha, el
 * electroimán con el goniómetro, el sensor de fuerza y torque, el control del campo, su pantalla y el soporte de piezas.
 * A: banco seguro · B: balanza · C: varilla y ángulo · D: espira · E: registro · F: análisis.
 */
import type { F22Object, F22ObjKind, Pose } from '../../simulation/f22-world/types';
import { GEOF22 } from '../../simulation/f22-world/geometry';

export type F22Mode = 'PRACTICE' | 'GUIDED' | 'EVALUATION' | 'DEBUG';

export const BENCH_F22 = { length: 560, depth: 64 };

const P = (x: number, y: number, z = 0, rotationRad = 0): Pose => ({ x, y, z, rotationRad });

export interface F22Station {
  id: string;
  target: [number, number, number];
  dist: number;
  elevation: number;
  azimuth?: number;
}

const G = GEOF22;

export const F22_STATIONS: F22Station[] = [
  { id: 'A', target: [52, 40, 8], dist: 105, elevation: 0.55 },
  { id: 'B', target: [126, 30, 12], dist: 62, elevation: 0.32, azimuth: 0.25 },
  { id: 'C', target: [300, 32, 14], dist: 85, elevation: 0.5 },
  { id: 'D', target: [300, 34, 14], dist: 70, elevation: 0.95 },
  { id: 'E', target: [280, 46, 8], dist: 230, elevation: 0.42 },
  { id: 'F', target: [210, 32, 10], dist: 430, elevation: 0.5 },
];

type ObjSpec = { id: string; kind: F22ObjKind; pose: Pose; support?: string; movable?: boolean };
const O = (s: ObjSpec): F22Object => ({ id: s.id, kind: s.kind, pose: s.pose, support: s.support ?? 'bench', movable: s.movable ?? false });
const mid = (a: number, b: number) => (a + b) / 2;

export function buildObjectsF22(): F22Object[] {
  const E = G.em;
  return [
    O({ id: 'source01', kind: 'source', pose: P(mid(G.source.x0, G.source.x1), mid(G.source.y0, G.source.y1)) }),
    O({ id: 'ammeter01', kind: 'ammeter', pose: P(mid(G.ammeter.x0, G.ammeter.x1), mid(G.ammeter.y0, G.ammeter.y1)) }),
    O({ id: 'leads01', kind: 'leads', pose: P(90, 50) }),
    O({ id: 'balance01', kind: 'balance', pose: P(mid(G.balance.x0, G.balance.x1), mid(G.balance.y0, G.balance.y1)) }),
    O({ id: 'magnets01', kind: 'magnets', pose: P(G.gap.x, G.gap.y, G.yoke.z0), support: 'balance01' }),
    O({ id: 'stand01', kind: 'stand', pose: P(mid(G.stand.x0, G.stand.x1), mid(G.stand.y0, G.stand.y1)) }),
    O({ id: 'plate01', kind: 'plate', pose: P(mid(G.rack.x0, G.rack.x1), mid(G.rack.y0, G.rack.y1), G.rack.h), support: 'rack01' }),
    O({ id: 'rack01', kind: 'rack', pose: P(mid(G.rack.x0, G.rack.x1), mid(G.rack.y0, G.rack.y1)) }),
    O({ id: 'magbox01', kind: 'magbox', pose: P(mid(G.magbox.x0, G.magbox.x1), mid(G.magbox.y0, G.magbox.y1)) }),
    O({ id: 'ruler01', kind: 'ruler', pose: P(mid(G.ruler.x0, G.ruler.x1), mid(G.ruler.y0, G.ruler.y1)) }),
    O({ id: 'tesla01', kind: 'teslameter', pose: P(mid(G.tesla.x0, G.tesla.x1), mid(G.tesla.y0, G.tesla.y1)) }),
    O({ id: 'probe01', kind: 'probe', pose: P(mid(G.tesla.x0, G.tesla.x1), G.tesla.y0 + 7, G.tesla.h), support: 'tesla01' }),
    O({ id: 'thermo01', kind: 'thermometer', pose: P(mid(G.thermo.x0, G.thermo.x1), mid(G.thermo.y0, G.thermo.y1)), movable: true }),
    O({ id: 'em01', kind: 'electromagnet', pose: P(mid(E.base[0], E.base[1]), mid(E.base[2], E.base[3])) }),
    O({ id: 'fieldctl01', kind: 'fieldctl', pose: P(mid(G.fieldctl.x0, G.fieldctl.x1), mid(G.fieldctl.y0, G.fieldctl.y1)) }),
    O({ id: 'stage01', kind: 'goniometer', pose: P(G.emGap.x, G.emGap.y, 2), support: 'em01' }),
    O({ id: 'fsensor01', kind: 'fsensor', pose: P(mid(G.fdisp.x0, G.fdisp.x1), mid(G.fdisp.y0, G.fdisp.y1)) }),
    O({ id: 'rod01', kind: 'rod', pose: P(G.mountrack.x0 + 7, G.mountrack.y0 + 3.3, G.mountrack.h), support: 'mountrack01' }),
    O({ id: 'loop01', kind: 'loop', pose: P(G.mountrack.x0 + 20, G.mountrack.y0 + 7, G.mountrack.h), support: 'mountrack01' }),
    O({ id: 'mountrack01', kind: 'mountrack', pose: P(mid(G.mountrack.x0, G.mountrack.x1), mid(G.mountrack.y0, G.mountrack.y1)) }),
  ];
}
