/**
 * Geometría física de F15 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física, las colisiones y el dibujo: la escena 3D lee estas MISMAS
 * medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A: excitador mecánico a la izquierda con la abrazadera de la cuerda en x = 40; cuerda de 2,00 m (x 40–240) a 14 cm
 *   de la mesada; en el extremo lejano, la abrazadera fija (o el anillo sobre la varilla lisa), el dinamómetro en línea,
 *   el tornillo del tensor y el poste con su traba de base. Delante, la regla longitudinal (cero en la abrazadera).
 * - E: riel de los sensores detrás de la cuerda con dos carros; cada cabezal óptico mira la cuerda desde 2,5 cm arriba y
 *   baja un índice hasta la regla. Dos asientos del bloque patrón: junto al excitador (sensor 1) y junto al tensor (sensor 2).
 * - B: balanza con la muestra de 1,000 m de cuerda y el carrete de repuesto (cuerdas A y B).
 * - C: tubo acústico de 1,50 m sobre dos cunas (eje a 10 cm), altavoz en su riel a la izquierda, micrófono 1 en una
 *   varilla que entra por la boca derecha, tapa, termómetro y manga calefactora.
 * - D: dos diapasones sobre cajas de resonancia, micrófono 2 entre ambos y el mazo.
 * - Generador y osciloscopio-registrador atrás a la izquierda.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f15-contacts`).
 */
import type { F15World, SensorId } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF15 = {
  /** Abrazadera del excitador (cero de la regla), largo entre abrazaderas, eje de la cuerda. */
  x0: 40,
  len: 200,
  axisY: 14,
  axisZ: 14,
  wire: 0.05,
  exciter: { x0: 14, x1: 34, y0: 8, y1: 20, h: 18, lever: { x0: 20, x1: 28, y0: 12, y1: 16, z1: 22 }, arm: { x0: 34, x1: 38 } },
  /** Extremo lejano: abrazadera fija o varilla del anillo, dinamómetro en línea, tornillo, poste, base y traba. */
  far: { clampW: 1, rodZ0: 4, rodZ1: 24, rodW: 0.6, dyn0: 241, dyn1: 253, dynR: 1.5, screw1: 256, post: { x0: 256, x1: 264, y0: 8, y1: 20, h: 22 }, knob: { x0: 264, x1: 268, r: 2.5 }, base: { x0: 250, x1: 270, y0: 5, y1: 22, h: 1.5 }, lock: { x0: 258, x1: 262, y0: 2, y1: 5, h: 2 } },
  ruler: { x0: 37, x1: 244, y0: 6, y1: 10, h: 0.6 },
  /** Riel de los sensores (postes y viga), carro, brazo y cabezal; holgura del cabezal sobre la cuerda (cm). */
  rail: { x0: 44, x1: 236, y0: 23, y1: 25, z0: 20, z1: 22 },
  sensor: { half: 2.5, carY0: 22.5, carY1: 25.5, carZ1: 24.5, armY0: 16.8, headHalf: 1.8, headY0: 11, headY1: 17, gap: 2.5, headZ1: 23.5, ptrY0: 9.6, ptrY1: 10.6, ptrZ0: 0.8, min: 10, max: 190, sep: 5.2 },
  /** Asiento del bloque patrón (x de la cuerda, cm) y bloque puesto / guardado. */
  gauge: { s: 12, seats: [12, 188], half: 2, y0: 11.5, y1: 19, z0: 14.6, t: 0.5, postY0: 17.5, asideX: 470, asideY: 8 },
  balance: { x0: 196, x1: 220, y0: 38, y1: 56, h: 7, panR: 6, panH: 0.5, sampleAsideX: 196, sampleAsideY: 58 },
  spool: { x: 230, y: 46, r: 5.5, h: 6 },
  generator: { x0: 50, x1: 82, y0: 36, y1: 58, h: 26 },
  logger: { x0: 92, x1: 128, y0: 38, y1: 60, h: 28 },
  /** Tubo (boca izquierda en x = 290), cunas, riel y caja del altavoz, varilla del micrófono y su soporte. */
  tube: { x0: 290, x1: 440, y: 46, z: 10, r: 4.5, cradle: [300, 424], cradleW: 6 },
  speaker: { w: 14, d: 14, z0: 2, h: 14, railX0: 262, railX1: 290, railH: 2, maxBack: 10 },
  mic1: { r: 1, len: 2, rodR: 0.3, holder: { x0: 452, x1: 460, y0: 43, y1: 49, h: 12 }, min: 2, max: 160 },
  cap: { t: 1.5, asideX: 444, asideY: 55 },
  heater: { x0: 320, x1: 400, t: 0.5, box: { x0: 380, x1: 392, y0: 56, y1: 62, h: 6 } },
  thermo: { x0: 360, x1: 370, y0: 43, y1: 49, h: 5 },
  forks: { box: [[300, 320], [360, 380]] as Array<[number, number]>, y0: 6, y1: 16, boxH: 9, prongH: 18, prongHalf: 2, y: 11 },
  mic2: { x: 340, y: 11, w: 6, h: 14, capH: 2 },
  mallet: { x0: 392, x1: 408, y0: 6, y1: 10, h: 2.5 },
};

const G = GEOF15;

// ─────────────────────────── Posiciones derivadas del estado ───────────────────────────

/** x de la sala (cm) de un punto de la cuerda a `sCm` de la abrazadera del excitador. */
export const stringX = (sCm: number) => G.x0 + sCm;
/** x de la sala del centro de un sensor. */
export const sensorX = (w: F15World, id: SensorId) => stringX(w.sensors[id].xCm);
/** x de la sala de la cápsula del micrófono 1 (cm): cero de la varilla en la boca izquierda del tubo. */
export const micX = (w: F15World) => G.tube.x0 + w.tube.micCm;
/** Cara del altavoz (x de la sala, cm). */
export const speakerFaceX = (w: F15World) => G.tube.x0 - w.tube.speakerCm;
/** Distancia verdadera altavoz–micrófono (m). */
export const micDistanceM = (w: F15World) => (micX(w) - speakerFaceX(w)) / 100;

/** Asiento del bloque patrón en uso (cm desde la abrazadera del excitador): junto al excitador o junto al tensor. */
export const gaugeS = (w: F15World) => G.gauge.seats[w.gaugeSeat] ?? G.gauge.s;

/** Desplazamiento del extremo del excitador (m). */
export function exciterY(w: F15World, t: number = w.timeS): number {
  const e = w.exciter;
  let y = 0;
  if (e.on || e.drive > 0) y += (e.ampMm / 1000) * e.drive * Math.sin(e.phase);
  if (e.pulseT0 >= 0) {
    const u = (t - e.pulseT0) / e.pulseW;
    if (u > 0 && u < 1) y += e.pulseA * Math.sin(Math.PI * u) ** 2;
  }
  return y;
}

/** Frecuencia verdadera del diapasón 2 (Hz) con el jinete a `mm`. */
export const fork2Hz = (w: F15World) => w.params.forks.f2Base - w.params.forks.riderHzPerMm * w.forks.riderMm;

// ─────────────────────────── Cajas de colisión ───────────────────────────

const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];

/** Partes rígidas del montaje en el estado actual (la cuerda, un tramo por segmento del solucionador). */
export function solidsF15(w: F15World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const E = G.exciter;
  const s = w.string;
  // Excitador: cuerpo, palanca del pulso y brazo con la abrazadera (se mueve con el desplazamiento del extremo).
  add('exciter01', 'body', [E.x0, E.x1, E.y0, E.y1, 0, E.h]);
  add('exciter01', 'lever', [E.lever.x0, E.lever.x1, E.lever.y0, E.lever.y1, E.h, E.lever.z1]);
  const y0 = exciterY(w) * 100;
  add('exciter01', 'arm', [E.arm.x0, E.arm.x1, G.axisY - 1, G.axisY + 1, G.axisZ - 1 + y0, G.axisZ + 1 + y0]);
  add('exciter01', 'clamp', [E.arm.x1, G.x0, G.axisY - 1, G.axisY + 1, G.axisZ - 1 + y0, G.axisZ + 1 + y0]);
  // Cuerda: un tramo por segmento (o enrollada en el carrete si se desmontó o se cortó).
  if (s.mounted && !s.snapped) {
    const N = s.y.length - 1;
    const dx = G.len / N;
    for (let i = 0; i < N; i++) {
      const a = s.y[i] * 100;
      const b = s.y[i + 1] * 100;
      add('string01', `seg${i}`, [G.x0 + i * dx, G.x0 + (i + 1) * dx, G.axisY - G.wire, G.axisY + G.wire, G.axisZ + Math.min(a, b) - G.wire, G.axisZ + Math.max(a, b) + G.wire]);
    }
  } else add('string01', 'coil', [G.spool.x - 3, G.spool.x + 3, G.spool.y - G.spool.r - 3, G.spool.y - G.spool.r - 0.5, 0, 1]);
  // Extremo lejano, dinamómetro, tornillo del tensor, poste, perilla, base y traba.
  const F = G.far;
  const xEnd = G.x0 + G.len;
  if (s.farEnd === 'fixed') add('support01', 'clamp', [xEnd, xEnd + F.clampW, G.axisY - 1, G.axisY + 1, G.axisZ - 1, G.axisZ + 1]);
  else add('support01', 'rod', [xEnd, xEnd + F.rodW, G.axisY - F.rodW / 2, G.axisY + F.rodW / 2, F.rodZ0, F.rodZ1]);
  add('dyn01', 'body', [F.dyn0, F.dyn1, G.axisY - F.dynR, G.axisY + F.dynR, G.axisZ - F.dynR, G.axisZ + F.dynR]);
  add('support01', 'screw', [F.dyn1, F.screw1, G.axisY - 0.8, G.axisY + 0.8, G.axisZ - 0.8, G.axisZ + 0.8]);
  add('support01', 'post', [F.post.x0, F.post.x1, F.post.y0, F.post.y1, F.base.h, F.post.h]);
  add('support01', 'knob', [F.knob.x0, F.knob.x1, G.axisY - F.knob.r, G.axisY + F.knob.r, G.axisZ - F.knob.r, G.axisZ + F.knob.r]);
  add('support01', 'base', [F.base.x0, F.base.x1, F.base.y0, F.base.y1, 0, F.base.h]);
  add('support01', 'lock', [F.lock.x0, F.lock.x1, F.lock.y0, F.lock.y1, 0, F.lock.h]);
  // Regla y riel de los sensores (postes y viga).
  const R = G.ruler;
  add('ruler01', 'scale', [R.x0, R.x1, R.y0, R.y1, 0, R.h]);
  const Rl = G.rail;
  add('ruler01', 'railBeam', [Rl.x0, Rl.x1, Rl.y0, Rl.y1, Rl.z0, Rl.z1]);
  add('ruler01', 'postL', [Rl.x0, Rl.x0 + 2, Rl.y0, Rl.y1, 0, Rl.z0]);
  add('ruler01', 'postR', [Rl.x1 - 2, Rl.x1, Rl.y0, Rl.y1, 0, Rl.z0]);
  // Sensores: carro sobre la viga, brazo, cabezal sobre la cuerda e índice que baja a la regla.
  const S = G.sensor;
  for (const id of ['s1', 's2'] as const) {
    const obj = id === 's1' ? 'sens1' : 'sens2';
    const cx = sensorX(w, id);
    add(obj, 'carriage', [cx - S.half, cx + S.half, S.carY0, S.carY1, Rl.z1, S.carZ1]);
    add(obj, 'arm', [cx - 0.8, cx + 0.8, S.armY0, S.carY0, Rl.z1, Rl.z1 + 1.5]);
    add(obj, 'head', [cx - S.headHalf, cx + S.headHalf, S.headY0, S.headY1, G.axisZ + S.gap, S.headZ1]);
    add(obj, 'index', [cx - 0.15, cx + 0.15, S.ptrY0, S.ptrY1, S.ptrZ0, G.axisZ - 3]);
  }
  // Bloque patrón: en su asiento (sobre la cuerda, bajo el cabezal) o a un lado.
  const Ga = G.gauge;
  if (w.gaugeIn) {
    const gx = stringX(gaugeS(w));
    add('gauge01', 'block', [gx - Ga.half, gx + Ga.half, Ga.y0, Ga.y1, Ga.z0, Ga.z0 + Ga.t]);
    add('gauge01', 'post', [gx - 1, gx + 1, Ga.postY0, Ga.y1, 0, Ga.z0]);
  } else {
    add('gauge01', 'block', [Ga.asideX, Ga.asideX + 2 * Ga.half, Ga.asideY, Ga.asideY + Ga.y1 - Ga.y0, 0, Ga.t]);
    add('gauge01', 'post', [Ga.asideX + 5, Ga.asideX + 7, Ga.asideY, Ga.asideY + Ga.z0, 0, 1]);
  }
  // Balanza, muestra y carrete.
  const B = G.balance;
  add('balance01', 'body', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  const pcx = (B.x0 + B.x1) / 2;
  const pcy = (B.y0 + B.y1) / 2;
  add('balance01', 'pan', [pcx - B.panR, pcx + B.panR, pcy - B.panR, pcy + B.panR, B.h, B.h + B.panH]);
  if (w.balance.sampleOn) add('spool01', 'sample', [pcx - 4, pcx + 4, pcy - 4, pcy + 4, B.h + B.panH, B.h + B.panH + 1.2]);
  else add('spool01', 'sample', [B.sampleAsideX, B.sampleAsideX + 8, B.sampleAsideY, B.sampleAsideY + 5, 0, 1.2]);
  const Sp = G.spool;
  add('spool01', 'reel', [Sp.x - Sp.r, Sp.x + Sp.r, Sp.y - Sp.r, Sp.y + Sp.r, 0, Sp.h]);
  // Generador y registrador.
  add('generator01', 'body', [G.generator.x0, G.generator.x1, G.generator.y0, G.generator.y1, 0, G.generator.h]);
  add('logger01', 'body', [G.logger.x0, G.logger.x1, G.logger.y0, G.logger.y1, 0, G.logger.h]);
  // Tubo con sus cunas, altavoz en su riel, micrófono con la varilla y su soporte, tapa, manga, termómetro.
  const T = G.tube;
  add('tube01', 'body', [T.x0, T.x1, T.y - T.r, T.y + T.r, T.z - T.r, T.z + T.r]);
  for (const cx of T.cradle) add('tube01', `cradle${cx}`, [cx, cx + T.cradleW, T.y - T.r - 0.5, T.y + T.r + 0.5, 0, T.z - T.r]);
  const Sk = G.speaker;
  add('speaker01', 'rail', [Sk.railX0, Sk.railX1, T.y - 4, T.y + 4, 0, Sk.railH]);
  const fx = speakerFaceX(w);
  add('speaker01', 'box', [fx - Sk.w, fx, T.y - Sk.d / 2, T.y + Sk.d / 2, Sk.z0, Sk.z0 + Sk.h]);
  const M = G.mic1;
  const mx = micX(w);
  add('mic01', 'capsule', [mx - M.len / 2, mx + M.len / 2, T.y - M.r, T.y + M.r, T.z - M.r, T.z + M.r]);
  add('mic01', 'rod', [mx + M.len / 2, M.holder.x0, T.y - M.rodR, T.y + M.rodR, T.z - M.rodR, T.z + M.rodR]);
  add('mic01', 'holder', [M.holder.x0, M.holder.x1, M.holder.y0, M.holder.y1, 0, M.holder.h]);
  const Cp = G.cap;
  if (w.tube.capped) add('cap01', 'cap', [T.x1, T.x1 + Cp.t, T.y - T.r, T.y + T.r, T.z - T.r, T.z + T.r]);
  else add('cap01', 'cap', [Cp.asideX, Cp.asideX + 2 * T.r, Cp.asideY, Cp.asideY + 2 * T.r - 1, 0, Cp.t]);
  const H = G.heater;
  add('heater01', 'sleeve', [H.x0, H.x1, T.y - T.r - H.t, T.y + T.r + H.t, T.z - T.r - H.t, T.z + T.r + H.t]);
  add('heater01', 'box', [H.box.x0, H.box.x1, H.box.y0, H.box.y1, 0, H.box.h]);
  const Th = G.thermo;
  add('thermo01', 'display', [Th.x0, Th.x1, Th.y0, Th.y1, T.z + T.r + H.t + 0.1, T.z + T.r + H.t + 0.1 + Th.h]);
  // Diapasones sobre sus cajas, micrófono 2 y mazo.
  const Fk = G.forks;
  Fk.box.forEach(([a, b], i) => {
    const obj = i === 0 ? 'fork1' : 'fork2';
    add(obj, 'box', [a, b, Fk.y0, Fk.y1, 0, Fk.boxH]);
    const cx = (a + b) / 2;
    add(obj, 'prongs', [cx - Fk.prongHalf, cx + Fk.prongHalf, Fk.y - 1.2, Fk.y + 1.2, Fk.boxH, Fk.boxH + Fk.prongH]);
  });
  const M2 = G.mic2;
  add('mic02', 'stand', box(M2.x, M2.y, 0, M2.w, M2.w, M2.h));
  add('mic02', 'capsule', box(M2.x, M2.y, M2.h, 2.4, 2.4, M2.capH));
  const Ml = G.mallet;
  add('mallet01', 'body', [Ml.x0, Ml.x1, Ml.y0, Ml.y1, 0, Ml.h]);
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enhebran por diseño. */
const ALLOWED = new Set<string>([
  'mic01:capsule|tube01:body', 'mic01:rod|tube01:body', 'mic01:rod|cap01:cap', 'heater01:sleeve|tube01:body',
  'heater01:sleeve|mic01:rod', 'heater01:sleeve|mic01:capsule',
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
export function overlapsF15(w: F15World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF15(w).sort((p, q) => p.b[0] - q.b[0]);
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
