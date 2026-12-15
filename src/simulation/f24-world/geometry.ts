/**
 * Geometría física de F24 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna las colisiones y el dibujo: la escena 3D lee estas MISMAS medidas y
 * la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - Placa base atornillada (x 180–300) con el eje del rotor a lo largo de x a 17 cm de la mesada (y = 25).
 * - C: manivela a la izquierda sobre su propio eje (y = 17,8), engranaje de 5:1 con el piñón del rotor, pilar de la
 *   manivela; torquímetro en línea en el eje del rotor, justo antes del cárter.
 * - A/B: cárter transparente (x 205–258) con su tapa abisagrada atrás; dentro, dos rodamientos, los imanes del
 *   entrehierro (delante y detrás del rotor, sobre su yugo), el cartucho de la espira, los anillos rozantes, las
 *   escobillas con su palanca, el disco del freno con su pinza y perilla, y el pasador que entra por el frente.
 * - El extremo del eje sale del cárter hacia el tacómetro óptico; la bornera y la pinza de corriente van sobre la placa.
 * - D: caja de carga con selector, interruptor, lámpara indicadora y dos prensas; voltímetro de banco detrás.
 * - E: analizador de cuatro canales al fondo a la derecha. B: soporte de cartuchos de repuesto a la izquierda.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f24-contacts`).
 */
import type { F24World, TurnsN } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF24 = {
  /** Eje del rotor: y, z (cm) y su extensión en x. */
  axisY: 25,
  axisZ: 17,
  shaft: { x0: 199.5, x1: 262, r: 0.4 },
  plate: { x0: 180, x1: 300, y0: 8, y1: 42, h: 1.5 },
  /** Manivela: eje (y, z), radio del brazo y largo de la empuñadura. */
  crank: { axisY: 17.8, shaftX0: 186, shaftX1: 201.5, r: 0.5, armX0: 186, armX1: 187.5, armR: 7, handleX0: 181, handleX1: 186, handleR: 0.9, pillar: { x0: 193, x1: 196, w: 4 } },
  /** Engranaje de la manivela (radio 6) y piñón del rotor (radio 1,2): relación 5:1. */
  gear: { x0: 200, x1: 201.5, R: 6, r: 1.2 },
  torque: { x0: 201.8, x1: 204.6, r: 1.8 },
  bearings: [[212, 215], [240, 243]] as Array<[number, number]>,
  bearing: { y0: 22, y1: 28 },
  /** Imanes (delante y detrás del rotor) y su yugo; con el entrehierro ancho cada imán se retira 1,5 cm. */
  magnets: { x0: 222, x1: 238, t: 3, inner: 3, z0: 11, z1: 23, yoke: { z0: 1.5, z1: 9 }, wideShift: 1.5 },
  /** Cartucho de la espira (5 × 4 cm: área 20 cm²). */
  coil: { x0: 224, x1: 236, r: 2.4, len: 5, w: 4 },
  rings: { x0: 245, x1: 249, r: 1.3 },
  brushes: { x0: 244.5, x1: 249.5, y0: 27.5, y1: 31, downZ0: 15, upLift: 5, h: 5, post: { y0: 31, y1: 33, z1: 22 }, lever: { x0: 246, x1: 248, y0: 28, y1: 30, h: 4 } },
  brake: { x0: 252, x1: 253, R: 4.5, caliper: { x0: 251, x1: 254, y0: 23, y1: 27, z0: 21.7, z1: 25 }, knob: { x0: 251.5, x1: 253.5, y0: 24, y1: 26, z1: 28.5 } },
  /** Pasador: soporte en el frente del cárter y vástago que entra en el agujero del disco (a 3,5 cm del eje). */
  pin: { holder: { x0: 251.5, x1: 253.5, y0: 13, y1: 15.5, z0: 12.5, z1: 14.5 }, r: 0.4, yIn0: 13, yIn1: 24, z: 13.5, aside: { x0: 256, x1: 262, y0: 3, y1: 4.2 } },
  guard: { x0: 205, x1: 258, y0: 15.5, y1: 34.5, z1: 26, t: 0.5, lidOpenZ1: 45 },
  tacho: { x0: 264, x1: 270, y0: 21, y1: 29, h: 12, head: { x0: 263.5, x1: 270, y0: 22, y1: 28, z0: 14, z1: 20 } },
  terminals: { x0: 272, x1: 284, y0: 30, y1: 38, h: 3.5, posts: [275, 281], postR: 0.8, postH: 3 },
  probe: { x0: 288, x1: 296, y0: 30, y1: 36, h: 3.5 },
  load: { x0: 310, x1: 340, y0: 16, y1: 34, h: 8, knob: { x: 318, y: 25, r: 2.5, h: 2.5 }, sw: { x0: 326.5, x1: 329.5, y0: 19.5, y1: 22.5, h: 3 }, lamp: { x: 334, y: 28, r: 1.6, h: 4 }, clampW: 5, clampY0: 22, clampY1: 28, clampH: 9 },
  voltmeter: { x0: 350, x1: 372, y0: 30, y1: 42, h: 14 },
  scope: { x0: 380, x1: 440, y0: 40, y1: 60, h: 32 },
  /** Soporte de cartuchos de repuesto: un asiento por número de vueltas (centro en y). */
  rack: { x0: 140, x1: 170, y0: 16, y1: 38, h: 5, cx0: 146, cx1: 158, seats: { 50: 20.4, 100: 27, 200: 33.6 } as Record<TurnsN, number> },
};

const G = GEOF24;

const cylBoxX = (x0: number, x1: number, y: number, z: number, r: number): Box => [x0, x1, y - r, y + r, z - r, z + r];

/** Caja de un segmento de radio `r` en el plano y–z entre dos puntos, de x0 a x1. */
function segBox(x0: number, x1: number, a: [number, number], b: [number, number], r: number): Box {
  return [x0, x1, Math.min(a[0], b[0]) - r, Math.max(a[0], b[0]) + r, Math.min(a[1], b[1]) - r, Math.max(a[1], b[1]) + r];
}

/** Punta de la manivela (y, z) para su ángulo. */
export function crankTip(w: F24World): [number, number] {
  const C = G.crank;
  return [C.axisY + C.armR * Math.cos(w.rotor.crank), G.axisZ + C.armR * Math.sin(w.rotor.crank)];
}

/** Desplazamiento en y de cada imán (cm) según el entrehierro. */
export const magnetShift = (w: F24World) => (w.magnets.gapWide ? G.magnets.wideShift : 0);

/** Partes rígidas del montaje en el estado actual. */
export function solidsF24(w: F24World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const Y = G.axisY;
  const Z = G.axisZ;
  const P = G.plate;
  add('base01', 'plate', [P.x0, P.x1, P.y0, P.y1, 0, P.h]);
  // Manivela: eje, pilar, brazo y empuñadura (giran con el ángulo de la manivela).
  const C = G.crank;
  add('crank01', 'shaft', cylBoxX(C.shaftX0, C.shaftX1, C.axisY, Z, C.r));
  add('crank01', 'pillar', [C.pillar.x0, C.pillar.x1, C.axisY - C.pillar.w / 2, C.axisY + C.pillar.w / 2, P.h, Z - C.r]);
  const tip = crankTip(w);
  add('crank01', 'arm', segBox(C.armX0, C.armX1, [C.axisY, Z], tip, 0.6));
  add('crank01', 'handle', cylBoxX(C.handleX0, C.handleX1, tip[0], tip[1], C.handleR));
  add('crank01', 'gear', [G.gear.x0, G.gear.x1, C.axisY - G.gear.R, C.axisY + G.gear.R, Z - G.gear.R, Z + G.gear.R]);
  // Eje del rotor, piñón y torquímetro en línea.
  add('rotor01', 'shaft', cylBoxX(G.shaft.x0, G.shaft.x1, Y, Z, G.shaft.r));
  add('rotor01', 'pinion', cylBoxX(G.gear.x0, G.gear.x1, Y, Z, G.gear.r));
  add('torque01', 'body', cylBoxX(G.torque.x0, G.torque.x1, Y, Z, G.torque.r));
  // Rodamientos.
  G.bearings.forEach(([a, b], i) => add('base01', `bearing${i}`, [a, b, G.bearing.y0, G.bearing.y1, P.h, Z + 2]));
  // Imanes y yugo.
  const M = G.magnets;
  const s = magnetShift(w);
  add('magnets01', 'front', [M.x0, M.x1, Y - M.inner - M.t - s, Y - M.inner - s, M.z0, M.z1]);
  add('magnets01', 'back', [M.x0, M.x1, Y + M.inner + s, Y + M.inner + M.t + s, M.z0, M.z1]);
  add('magnets01', 'yoke', [M.x0, M.x1, Y - M.inner - M.t - M.wideShift, Y + M.inner + M.t + M.wideShift, M.yoke.z0, M.yoke.z1]);
  // Cartucho de la espira montado.
  add('rotor01', 'coil', cylBoxX(G.coil.x0, G.coil.x1, Y, Z, G.coil.r));
  // Anillos y escobillas (portaescobillas, poste y palanca).
  add('rotor01', 'rings', cylBoxX(G.rings.x0, G.rings.x1, Y, Z, G.rings.r));
  const B = G.brushes;
  const lift = w.circuit.brushes === 'up' ? B.upLift : 0;
  add('brushes01', 'holder', [B.x0, B.x1, B.y0, B.y1, B.downZ0 + lift, B.downZ0 + lift + B.h]);
  add('brushes01', 'post', [B.x0, B.x1, B.post.y0, B.post.y1, P.h, B.post.z1]);
  add('brushes01', 'lever', [B.lever.x0, B.lever.x1, B.lever.y0, B.lever.y1, B.downZ0 + lift + B.h, B.downZ0 + lift + B.h + B.lever.h]);
  // Freno: disco, pinza y perilla.
  const K = G.brake;
  add('brake01', 'disc', [K.x0, K.x1, Y - K.R, Y + K.R, Z - K.R, Z + K.R]);
  add('brake01', 'caliper', [K.caliper.x0, K.caliper.x1, K.caliper.y0, K.caliper.y1, K.caliper.z0, K.caliper.z1]);
  add('brake01', 'knob', [K.knob.x0, K.knob.x1, K.knob.y0, K.knob.y1, K.caliper.z1, K.knob.z1]);
  // Pasador: soporte fijo en el frente; vástago dentro del disco o apoyado en la mesada.
  const Pn = G.pin;
  add('guard01', 'pinHolder', [Pn.holder.x0, Pn.holder.x1, Pn.holder.y0, Pn.holder.y1, Pn.holder.z0, Pn.holder.z1]);
  const px = (K.x0 + K.x1) / 2;
  if (w.pinIn) add('pin01', 'rod', [px - Pn.r, px + Pn.r, Pn.yIn0, Pn.yIn1, Pn.z - Pn.r, Pn.z + Pn.r]);
  else add('pin01', 'rod', [Pn.aside.x0, Pn.aside.x1, Pn.aside.y0, Pn.aside.y1, 0, 2 * Pn.r]);
  // Cárter: paredes y tapa (cerrada arriba o abierta hacia atrás).
  const Gd = G.guard;
  add('guard01', 'front', [Gd.x0, Gd.x1, Gd.y0, Gd.y0 + Gd.t, P.h, Gd.z1]);
  add('guard01', 'back', [Gd.x0, Gd.x1, Gd.y1 - Gd.t, Gd.y1, P.h, Gd.z1]);
  add('guard01', 'left', [Gd.x0, Gd.x0 + Gd.t, Gd.y0 + Gd.t, Gd.y1 - Gd.t, P.h, Gd.z1]);
  add('guard01', 'right', [Gd.x1 - Gd.t, Gd.x1, Gd.y0 + Gd.t, Gd.y1 - Gd.t, P.h, Gd.z1]);
  if (w.guard.closed) add('guard01', 'lid', [Gd.x0, Gd.x1, Gd.y0, Gd.y1, Gd.z1, Gd.z1 + Gd.t]);
  else add('guard01', 'lid', [Gd.x0, Gd.x1, Gd.y1, Gd.y1 + Gd.t, Gd.z1, Gd.lidOpenZ1]);
  // Tacómetro óptico frente al extremo del eje.
  const T = G.tacho;
  add('tacho01', 'stand', [T.x0, T.x1, T.y0, T.y1, P.h, T.h]);
  add('tacho01', 'head', [T.head.x0, T.head.x1, T.head.y0, T.head.y1, T.head.z0, T.head.z1]);
  // Bornera con sus dos bornes y pinza de corriente.
  const Tb = G.terminals;
  add('terminals01', 'block', [Tb.x0, Tb.x1, Tb.y0, Tb.y1, P.h, P.h + Tb.h]);
  Tb.posts.forEach((x, i) => add('terminals01', i === 0 ? 'postRed' : 'postBlack', [x - Tb.postR, x + Tb.postR, (Tb.y0 + Tb.y1) / 2 - Tb.postR, (Tb.y0 + Tb.y1) / 2 + Tb.postR, P.h + Tb.h, P.h + Tb.h + Tb.postH]));
  const Pr = G.probe;
  add('probe01', 'body', [Pr.x0, Pr.x1, Pr.y0, Pr.y1, P.h, P.h + Pr.h]);
  // Caja de carga con selector, interruptor, lámpara y prensas.
  const L = G.load;
  add('load01', 'box', [L.x0, L.x1, L.y0, L.y1, 0, L.h]);
  add('load01', 'knob', [L.knob.x - L.knob.r, L.knob.x + L.knob.r, L.knob.y - L.knob.r, L.knob.y + L.knob.r, L.h, L.h + L.knob.h]);
  add('load01', 'switch', [L.sw.x0, L.sw.x1, L.sw.y0, L.sw.y1, L.h, L.h + L.sw.h]);
  add('load01', 'lamp', [L.lamp.x - L.lamp.r, L.lamp.x + L.lamp.r, L.lamp.y - L.lamp.r, L.lamp.y + L.lamp.r, L.h, L.h + L.lamp.h]);
  add('load01', 'clampL', [L.x0 - L.clampW, L.x0, L.clampY0, L.clampY1, 0, L.clampH]);
  add('load01', 'clampR', [L.x1, L.x1 + L.clampW, L.clampY0, L.clampY1, 0, L.clampH]);
  const V = G.voltmeter;
  add('vm01', 'body', [V.x0, V.x1, V.y0, V.y1, 0, V.h]);
  const Sc = G.scope;
  add('scope01', 'body', [Sc.x0, Sc.x1, Sc.y0, Sc.y1, 0, Sc.h]);
  // Soporte y cartuchos de repuesto (el montado no está en el soporte).
  const R = G.rack;
  add('rack01', 'base', [R.x0, R.x1, R.y0, R.y1, 0, R.h]);
  for (const n of [50, 100, 200] as TurnsN[]) {
    if (!w.rack[n]) continue;
    const cy = R.seats[n];
    add(`cart${n}`, 'body', cylBoxX(R.cx0, R.cx1, cy, R.h + G.coil.r, G.coil.r));
  }
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enhebran por diseño. */
const ALLOWED = new Set<string>([
  'crank01:shaft|crank01:pillar', 'crank01:shaft|base01:plate', 'crank01:gear|rotor01:pinion', 'crank01:pillar|base01:plate',
  'rotor01:shaft|torque01:body', 'rotor01:shaft|base01:bearing0', 'rotor01:shaft|base01:bearing1', 'rotor01:shaft|guard01:left', 'rotor01:shaft|guard01:right',
  'rotor01:shaft|brake01:disc', 'rotor01:shaft|crank01:gear', 'rotor01:pinion|rotor01:shaft', 'rotor01:shaft|tacho01:head',
  'rotor01:rings|brushes01:holder', 'brake01:disc|brake01:caliper', 'brake01:knob|guard01:lid', 'brushes01:lever|guard01:lid',
  'pin01:rod|brake01:disc', 'pin01:rod|guard01:front', 'pin01:rod|guard01:pinHolder', 'guard01:pinHolder|guard01:front',
  'magnets01:front|magnets01:yoke', 'magnets01:back|magnets01:yoke',
]);

const key = (a: Solid, b: Solid) => `${a.obj}:${a.part}|${b.obj}:${b.part}`;
export const allowedContact = (a: Solid, b: Solid) => ALLOWED.has(key(a, b)) || ALLOWED.has(key(b, a));

/** Penetración (cm) entre dos cajas: la menor superposición por eje, o 0 si no se tocan. */
export function penetration(a: Box, b: Box): number {
  const ox = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  const oy = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  const oz = Math.min(a[5], b[5]) - Math.max(a[4], b[4]);
  return ox > 0 && oy > 0 && oz > 0 ? Math.min(ox, oy, oz) : 0;
}

/** Interpenetraciones no autorizadas mayores que `tol` (cm) entre piezas distintas (barrido en x). */
export function overlapsF24(w: F24World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF24(w).sort((p, q) => p.b[0] - q.b[0]);
  const out: Array<{ a: string; b: string; depth: number }> = [];
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length && s[j].b[0] < s[i].b[1]; j++) {
      if ((s[i].obj === s[j].obj && s[i].part === s[j].part) || allowedContact(s[i], s[j])) continue;
      if (s[i].obj === s[j].obj && SAME_OBJ_OK.has(s[i].obj)) continue;
      const d = penetration(s[i].b, s[j].b);
      if (d > tol) out.push({ a: `${s[i].obj}:${s[i].part}`, b: `${s[j].obj}:${s[j].part}`, depth: Math.round(d * 1000) / 1000 });
    }
  }
  return out;
}

/** Objetos cuyas partes se ensamblan entre sí por diseño (bastidor de una sola pieza). */
const SAME_OBJ_OK = new Set(['guard01', 'load01', 'tacho01', 'terminals01', 'brake01', 'brushes01', 'crank01', 'magnets01', 'rotor01', 'base01']);
