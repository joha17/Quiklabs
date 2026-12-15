/**
 * Geometría física de F30 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física, las colisiones y el dibujo: la escena 3D lee estas MISMAS
 * medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - Carril óptico de 3,60 m (x 20–380) con el eje del haz a y = 30, z = 22.
 * - A: láser sobre su carro (x 22–44, salida del haz en x = 44) con obturador en la salida, llave arriba, torreta
 *   de longitudes de onda al frente y los dos tornillos de alineación (lateral y de inclinación).
 * - B/C: portamuestras fijo (plano de las rendijas en x = 62) con la ranura donde entra la rendija simple con su
 *   micrómetro o la diapositiva de doble rendija (tres pares cada 10 mm, se desliza en y). El índice del carro del
 *   portamuestras está 3,0 cm aguas arriba del plano de las rendijas.
 * - D: carro de la pantalla a x = 62 + D con traba, platina lateral de ±40 mm con su micrómetro, cabezal del
 *   fotodiodo (abertura de 0,1 mm) y tarjeta blanca con escala 6 cm detrás.
 * - E: fotómetro con controlador de barrido; estuche de los módulos; interruptor de las luces; cinta métrica delante.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f30-contacts`).
 */
import type { F30World } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF30 = {
  axisY: 30,
  axisZ: 22,
  rail: { x0: 20, x1: 380, y0: 26, y1: 34, h: 4 },
  laser: {
    car: { x0: 22, x1: 44, y0: 24, y1: 36, h: 3 },
    post: { x0: 30, x1: 38, y0: 28, y1: 32 },
    body: { x0: 24, x1: 44, y0: 26, y1: 34, z0: 17, z1: 27 },
    shutter: { x0: 44, x1: 45, y0: 27, y1: 33, z0: 19, z1: 25 },
    key: { x0: 28, x1: 32, y0: 28, y1: 32, h: 2 },
    turret: { x0: 26, x1: 36, y0: 22, y1: 26, z0: 18, z1: 26 },
    lateral: { x0: 38, x1: 42, y0: 23, y1: 26, z0: 20, z1: 24 },
    tilt: { x0: 38, x1: 42, y0: 29, y1: 33, z0: 27, z1: 30 },
  },
  /** Plano de las rendijas e índice de su carro (cm). */
  slitX: 62,
  holder: {
    car: { x0: 54, x1: 70, y0: 24, y1: 36, h: 3 },
    post: { x0: 60, x1: 64, y0: 28, y1: 32, z1: 14 },
    frame: { x0: 60.5, x1: 63.5, y0: 23, y1: 37, z0: 14, z1: 15 },
    side: { w: 1, z1: 30 },
  },
  single: { x0: 61.2, x1: 62.8, y0: 25, y1: 35, z0: 15, z1: 29, drum: { x0: 61, x1: 63, y0: 19, y1: 23, z0: 20, z1: 24 } },
  double: { x0: 61.4, x1: 62.6, half: 1, z0: 15, z1: 29, sMin: -10, sMax: 30 },
  screen: { back: 12, front: 10, y0: 24, y1: 36, h: 3, stageX: 6, stageY0: 22, stageY1: 38, stageH: 14, headW: 3, headZ0: 19, headZ1: 25, cardDx: 6, cardY0: 18, cardY1: 42, cardZ0: 12, cardZ1: 34 },
  meter: { x0: 400, x1: 440, y0: 42, y1: 60, h: 16 },
  case: { x0: 450, x1: 490, y0: 40, y1: 60, h: 8 },
  lights: { x0: 520, x1: 532, y0: 52, y1: 58, h: 12 },
  tape: { x0: 140, x1: 156, y0: 4, y1: 12, h: 4 },
};

const G = GEOF30;

/** x de la sala del plano del detector (cm). */
export const detX = (w: F30World) => G.slitX + w.screen.dCm;
/** y de la sala del cabezal del fotodiodo (cm): la platina corre en y. */
export const headY = (w: F30World) => G.axisY + w.det.yMm / 10;

/** Partes rígidas del montaje en el estado actual. */
export function solidsF30(w: F30World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const R = G.rail;
  const rz = R.h;
  add('rail01', 'beam', [R.x0, R.x1, R.y0, R.y1, 0, R.h]);
  // Láser.
  const L = G.laser;
  add('laser01', 'carriage', [L.car.x0, L.car.x1, L.car.y0, L.car.y1, rz, rz + L.car.h]);
  add('laser01', 'post', [L.post.x0, L.post.x1, L.post.y0, L.post.y1, rz + L.car.h, L.body.z0]);
  add('laser01', 'body', [L.body.x0, L.body.x1, L.body.y0, L.body.y1, L.body.z0, L.body.z1]);
  add('laser01', 'shutter', [L.shutter.x0, L.shutter.x1, L.shutter.y0, L.shutter.y1, L.shutter.z0, L.shutter.z1]);
  add('laser01', 'key', [L.key.x0, L.key.x1, L.key.y0, L.key.y1, L.body.z1, L.body.z1 + L.key.h]);
  add('laser01', 'turret', [L.turret.x0, L.turret.x1, L.turret.y0, L.turret.y1, L.turret.z0, L.turret.z1]);
  add('laser01', 'lateralScrew', [L.lateral.x0, L.lateral.x1, L.lateral.y0, L.lateral.y1, L.lateral.z0, L.lateral.z1]);
  add('laser01', 'tiltScrew', [L.tilt.x0, L.tilt.x1, L.tilt.y0, L.tilt.y1, L.body.z1, L.tilt.z1]);
  // Portamuestras: carro, poste, marco y laterales de la ranura.
  const H = G.holder;
  add('holder01', 'carriage', [H.car.x0, H.car.x1, H.car.y0, H.car.y1, rz, rz + H.car.h]);
  add('holder01', 'post', [H.post.x0, H.post.x1, H.post.y0, H.post.y1, rz + H.car.h, H.post.z1]);
  add('holder01', 'frame', [H.frame.x0, H.frame.x1, H.frame.y0, H.frame.y1, H.frame.z0, H.frame.z1]);
  add('holder01', 'sideL', [H.frame.x0, H.frame.x1, H.frame.y0, H.frame.y0 + H.side.w, H.frame.z1, H.side.z1]);
  add('holder01', 'sideR', [H.frame.x0, H.frame.x1, H.frame.y1 - H.side.w, H.frame.y1, H.frame.z1, H.side.z1]);
  // Módulos: en la ranura o en el estuche.
  const C = G.case;
  add('case01', 'box', [C.x0, C.x1, C.y0, C.y1, 0, C.h]);
  const S = G.single;
  if (w.single.place === 'holder') {
    add('single01', 'plate', [S.x0, S.x1, S.y0, S.y1, S.z0, S.z1]);
    add('single01', 'drum', [S.drum.x0, S.drum.x1, S.drum.y0, S.drum.y1, S.drum.z0, S.drum.z1]);
  } else add('single01', 'plate', [C.x0 + 3, C.x0 + 17, C.y0 + 3, C.y0 + 7, C.h, C.h + 1.6]);
  const D = G.double;
  if (w.double.place === 'holder') {
    const yc = G.axisY - w.double.posMm / 10;
    add('double01', 'slide', [D.x0, D.x1, yc + D.sMin / 10 - D.half, yc + D.sMax / 10 + D.half, D.z0, D.z1]);
  } else add('double01', 'slide', [C.x0 + 20, C.x0 + 37, C.y0 + 3, C.y0 + 9, C.h, C.h + 1.2]);
  // Carro de la pantalla, platina, cabezal, tarjeta y traba.
  const Sc = G.screen;
  const x = detX(w);
  add('screen01', 'carriage', [x - Sc.back, x + Sc.front, Sc.y0, Sc.y1, rz, rz + Sc.h]);
  add('screen01', 'lock', [x + 2, x + 5, Sc.y0 - 2, Sc.y0, rz, rz + Sc.h]);
  add('screen01', 'stage', [x + 0.5, x + Sc.stageX, Sc.stageY0, Sc.stageY1, rz + Sc.h, Sc.stageH]);
  const hy = headY(w);
  add('det01', 'head', [x, x + Sc.headW, hy - 1, hy + 1, Sc.headZ0, Sc.headZ1]);
  add('det01', 'mast', [x + 0.5, x + Sc.headW, hy - 0.5, hy + 0.5, Sc.stageH, Sc.headZ0]);
  add('screen01', 'card', [x + Sc.cardDx, x + Sc.cardDx + 1, Sc.cardY0, Sc.cardY1, Sc.cardZ0, Sc.cardZ1]);
  add('screen01', 'cardPost', [x + Sc.cardDx, x + Sc.cardDx + 1, 29, 31, rz + Sc.h, Sc.cardZ0]);
  // Fotómetro, interruptor de las luces y cinta.
  const M = G.meter;
  add('meter01', 'body', [M.x0, M.x1, M.y0, M.y1, 0, M.h]);
  const Li = G.lights;
  add('lights01', 'switch', [Li.x0, Li.x1, Li.y0, Li.y1, 0, Li.h]);
  const T = G.tape;
  add('tape01', 'case', [T.x0, T.x1, T.y0, T.y1, 0, T.h]);
  return out;
}

/** Encajes explícitos (§6): los módulos entran en la ranura del portamuestras o descansan en el estuche. */
const ALLOWED = new Set<string>([
  'single01:plate|case01:box', 'double01:slide|case01:box',
  'single01:plate|holder01:frame', 'double01:slide|holder01:frame', 'single01:drum|holder01:sideL',
  'single01:plate|holder01:sideL', 'single01:plate|holder01:sideR', 'double01:slide|holder01:sideL', 'double01:slide|holder01:sideR',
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

/** Interpenetraciones no autorizadas mayores que `tol` (cm) entre piezas de objetos distintos (barrido en x). */
export function overlapsF30(w: F30World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF30(w).sort((p, q) => p.b[0] - q.b[0]);
  const out: Array<{ a: string; b: string; depth: number }> = [];
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length && s[j].b[0] < s[i].b[1]; j++) {
      if (s[i].obj === s[j].obj || allowedContact(s[i], s[j])) continue;
      const d = penetration(s[i].b, s[j].b);
      if (d > tol) out.push({ a: `${s[i].obj}:${s[i].part}`, b: `${s[j].obj}:${s[j].part}`, depth: Math.round(d * 1000) / 1000 });
    }
  }
  return out;
}
