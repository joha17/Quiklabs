/**
 * Geometría física de F13 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física, las colisiones y el dibujo: la escena 3D lee estas MISMAS
 * medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A (x ≈ 150): soporte de 120 cm con base de 26 × 24 cm, varilla, brazo y gancho con pestillo; el resorte cuelga del
 *   gancho a 109 cm y el portamasas (con discos ranurados y la aleta) cuelga del resorte.
 * - B: debajo de la masa, el gato elevador con el detector de movimiento (cara hacia arriba), la protección metálica
 *   (anillo que ataja la masa) y la placa de referencia vertical en su varilla; el registrador detrás, a la derecha.
 * - D: soporte de masas (discos, portamasas y aleta) y balanza de 0,01 g.
 * - C (x ≈ 300): soporte de péndulo con pivote a 159 cm, transportador, balín de acero en su hilo, regla vertical en la
 *   base y fotopuerta en U en una pinza que corre por la varilla.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f13-contacts`).
 */
import type { F13World, GuardPos, RefPos } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF13 = {
  /** Soporte del resorte: base, varilla, nuez, brazo y gancho. */
  stand: { x: 150, y: 28, w: 26, d: 24, h: 2, rodY: 37, rodR: 0.7, rodTop: 122 },
  /** Eje del resorte y punto de enganche (cm). */
  axisX: 150,
  axisY: 26,
  hookZ: 109,
  /** Resorte: radio de la hélice y del alambre (cm). */
  coilR: 1.1,
  wireR: 0.12,
  /** Portamasas: lazo, varilla y base (cm); discos ranurados (Ø, espesor) y aleta (Ø, espesor). */
  hanger: { loop: 1.5, rod: 8, rodR: 0.25, baseR: 2.5, base: 0.6 },
  disk: { r: 2.3, h: 0.5 },
  vane: { r: 7, h: 0.15 },
  /** Gato elevador (huella 10 × 10 cm, plegado 3 cm, hasta 55 cm) y sensor (Ø 6 cm, 4 cm de alto). */
  jack: { w: 10, h0: 3, max: 55 },
  sensor: { r: 3, h: 4 },
  /** Protección: anillo Ø 9 cm con boca Ø 4,6 cm a 3 cm sobre la cara del sensor; postes a 4 cm del eje. */
  guard: { rOut: 4.5, rIn: 2.3, above: 3, ring: 0.3, postR: 0.15, postAt: 4, offX: 182, offY: 10 },
  /** Placa de referencia: pie, varilla de 70 cm y placa Ø 8 cm a 25 o 50 cm de la cara del sensor. */
  reference: { x: 174, y: 26, footR: 3, rodR: 0.5, rodTop: 71, plateR: 4, plate: 0.4, near: 25, far: 50, asideZ: 40 },
  logger: { x: 205, y: 50, w: 18, d: 10, h: 7 },
  balance: { x: 240, y: 16, w: 16, d: 18, h: 4.5, panR: 5.5, pan: 0.5 },
  rack: { x: 211, y: 16, w: 18, d: 12, h: 1.2, pegX: 206, pegY: 16, pegTop: 8, postX: 213, postY: 16, postTop: 16, hangX: 216.5, vaneX: 208, vaneY: 20.5 },
  /** Soporte del péndulo: base 30 × 24 cm, varilla de 165 cm, brazo y pivote. */
  pstand: { x: 300, y: 50, w: 30, d: 24, h: 2.5, rodR: 0.7, rodTop: 165 },
  pivot: { x: 300, y: 28, z: 159 },
  protractor: { r: 12, y: 29.4, t: 0.2 },
  /** Regla vertical de la base (cero a la altura del pivote, crece hacia abajo). */
  scale: { x: 306, y: 46, w: 3, t: 0.6, z0: 2.5, z1: 158 },
  /** Fotopuerta en U: brazos a ±4,5 cm del plano del hilo (boca de 7 cm), 4 cm de largo; base 1 cm bajo los brazos. */
  gate: { halfGap: 3.5, arm: 1, len: 4, up: 2.5, down: 2.5, bar: 1, zMin: 7, zMax: 135 },
  /** Largo natural del resorte (cm). */
  L0: 15,
  /** Largo del portamasas entero (lazo + varilla + base). */
  hangerLen: 1.5 + 8 + 0.6,
};

const G = GEOF13;

// ─────────────────────────── Posiciones derivadas del estado ───────────────────────────

/** Cara superior del sensor (z). */
export const sensorFaceZ = (jackCm: number) => G.stand.h + G.jack.h0 + jackCm + G.sensor.h;
/** Plataforma del gato (z). */
export const jackTopZ = (jackCm: number) => G.stand.h + G.jack.h0 + jackCm;
/** Cara superior del anillo de protección montado. */
export const guardTopZ = (jackCm: number) => sensorFaceZ(jackCm) + G.guard.above;
/** Altura de la placa de referencia (cara inferior) según su posición. */
export function plateZ(jackCm: number, pos: RefPos): number {
  if (pos === 'aside') return G.reference.asideZ;
  return sensorFaceZ(jackCm) + (pos === 'near' ? G.reference.near : G.reference.far);
}

/** Lo más alto que hay bajo la masa colgada: la placa de referencia, el anillo de protección o la cara del sensor. */
export function obstacleTopZ(jackCm: number, guard: GuardPos, ref: RefPos): number {
  if (ref !== 'aside') return plateZ(jackCm, ref) + G.reference.plate;
  return guard === 'off' ? sensorFaceZ(jackCm) : guardTopZ(jackCm);
}

/** Extremo inferior del resorte (z) para una elongación x (m). */
export const springBottomZ = (xM: number, driftCm = 0) => G.hookZ - driftCm - G.L0 - xM * 100;
/** Cara inferior del portamasas colgado (z). */
export const massBottomZ = (xM: number, driftCm = 0) => springBottomZ(xM, driftCm) - G.hangerLen;

/** Centro del balín (cm de la sala) para L (m) y ángulos (rad). */
export function bobCenter(L: number, theta: number, phi: number, driftCm = 0): { x: number; y: number; z: number } {
  const r = L * 100 + driftCm;
  return { x: G.pivot.x + r * Math.sin(theta) * Math.cos(phi), y: G.pivot.y + r * Math.sin(phi), z: G.pivot.z - r * Math.cos(theta) * Math.cos(phi) };
}

/** Centro del balín en reposo (z). */
export const bobRestZ = (L: number) => G.pivot.z - L * 100;

/** Una fotopuerta a altura `z` ¿deja pasar el balín (que cuelga con su centro en `zc`, radio r)? La base de la U debe
 *  quedar por debajo del balín: si no, el balín o el hilo chocan con ella. */
export const gateClears = (gateZ: number, zc: number, r: number) => zc - r >= gateZ - G.gate.down - 1e-9;

/** Medio ancho de la cuerda del balín que corta el haz (cm; 0 si el haz no lo toca). */
export function chordHalf(gateZ: number, zc: number, r: number): number {
  const dz = gateZ - zc;
  return Math.abs(dz) >= r ? 0 : Math.sqrt(r * r - dz * dz);
}

// ─────────────────────────── Cajas de colisión ───────────────────────────

const box = (cx: number, cy: number, z0: number, w: number, d: number, h: number): Box => [cx - w / 2, cx + w / 2, cy - d / 2, cy + d / 2, z0, z0 + h];
const cyl = (cx: number, cy: number, z0: number, r: number, h: number): Box => [cx - r, cx + r, cy - r, cy + r, z0, z0 + h];

/** Dónde está el portamasas: en el resorte, en la balanza o en el soporte de masas. */
export function hangerAt(w: F13World): 'spring' | 'balance' | 'rack' {
  if (w.spring.hanger) return 'spring';
  if (w.balance.item === 'hanger') return 'balance';
  return 'rack';
}

/** Base del portamasas (z de su cara inferior) y eje (x, y) según dónde esté. */
export function hangerBase(w: F13World): { x: number; y: number; z: number } {
  const at = hangerAt(w);
  const s = w.spring;
  if (at === 'spring') {
    if (s.fallen) return { x: G.axisX, y: G.axisY, z: obstacleTopZ(w.sensor.jackCm, w.sensor.guard, 'aside') };
    const sway = Math.sin(s.sway) * (G.L0 + s.x * 100 + G.hangerLen);
    return { x: G.axisX + sway, y: G.axisY, z: massBottomZ(s.x, s.driftCm) };
  }
  if (at === 'balance') return { x: G.balance.x, y: G.balance.y, z: G.balance.h + G.balance.pan };
  const R = G.rack;
  return { x: R.hangX, y: R.postY, z: R.postTop - 0.5 - G.hangerLen };
}

/** Partes rígidas del montaje en el estado actual. */
export function solidsF13(w: F13World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const S = G.stand;
  // Soporte del resorte.
  add('stand01', 'base', box(S.x, S.y, 0, S.w, S.d, S.h));
  add('stand01', 'rod', cyl(G.axisX, S.rodY, S.h, S.rodR, S.rodTop - S.h));
  add('stand01', 'boss', box(G.axisX, S.rodY, 110.5, 2.8, 2.8, 3.5));
  add('stand01', 'arm', [G.axisX - 0.6, G.axisX + 0.6, G.axisY, S.rodY - 1.4, 111.6, 112.8]);
  const sp = w.spring;
  const drift = sp.driftCm;
  add('stand01', 'hook', [G.axisX - 0.2, G.axisX + 0.2, G.axisY - 0.4, G.axisY + 0.4, G.hookZ - drift, 111.6]);
  // Resorte: colgado (hélice entre el gancho y su extremo) o caído sobre la base.
  if (sp.onHook) {
    const zb = springBottomZ(sp.x, drift);
    add('spring01', 'top', cyl(G.axisX, G.axisY, G.hookZ - drift - 0.8, G.coilR + G.wireR, 0.8));
    add('spring01', 'coil', cyl(G.axisX, G.axisY, zb + 0.8, G.coilR + G.wireR, G.hookZ - drift - 0.8 - (zb + 0.8)));
    add('spring01', 'bottom', cyl(G.axisX, G.axisY, zb, G.coilR + G.wireR, 0.8));
  } else add('spring01', 'lying', [138, 138 + G.L0, 16.6, 19, S.h, S.h + 2.4]);
  // Portamasas, discos y aleta.
  const hb = hangerBase(w);
  const H = G.hanger;
  add('hanger01', 'base', cyl(hb.x, hb.y, hb.z, H.baseR, H.base));
  add('hanger01', 'rod', cyl(hb.x, hb.y, hb.z + H.base, H.rodR, H.rod));
  add('hanger01', 'loop', cyl(hb.x, hb.y, hb.z + H.base + H.rod, 0.6, H.loop));
  const onHanger = hangerAt(w) === 'spring' ? sp.disks : 0;
  for (let i = 0; i < onHanger; i++) add('disk', `d${i + 1}`, cyl(hb.x + sp.offsetCm, hb.y, hb.z + H.base + i * G.disk.h, G.disk.r, G.disk.h));
  if (sp.vane && hangerAt(w) === 'spring') add('vane01', 'vane', cyl(hb.x, hb.y, hb.z + H.base + onHanger * G.disk.h, G.vane.r, G.vane.h));
  const R = G.rack;
  add('rack01', 'base', box(R.x, R.y, 0, R.w, R.d, R.h));
  add('rack01', 'peg', cyl(R.pegX, R.pegY, R.h, 0.5, R.pegTop - R.h));
  add('rack01', 'post', cyl(R.postX, R.postY, R.h, 0.4, R.postTop - R.h));
  add('rack01', 'hook', [R.postX, R.hangX + 0.3, R.postY - 0.2, R.postY + 0.2, R.postTop - 0.5, R.postTop]);
  add('rack01', 'slot', box(R.vaneX, R.vaneY, R.h, 4, 1.2, 1));
  const onRack = 4 - onHanger - (w.balance.item === 'disks' ? 4 : 0);
  for (let i = 0; i < onRack; i++) add('disk', `r${i + 1}`, cyl(R.pegX, R.pegY, R.h + i * G.disk.h, G.disk.r, G.disk.h));
  if (!sp.vane) add('vane01', 'vane', [R.vaneX - G.vane.r, R.vaneX + G.vane.r, R.vaneY - G.vane.h / 2, R.vaneY + G.vane.h / 2, R.h + 0.4, R.h + 0.4 + 2 * G.vane.r]);
  // Balanza (y lo que tenga en el plato).
  const B = G.balance;
  add('balance01', 'body', box(B.x, B.y, 0, B.w, B.d, B.h));
  add('balance01', 'pan', cyl(B.x, B.y, B.h, B.panR, B.pan));
  if (w.balance.item === 'disks') for (let i = 0; i < 4; i++) add('disk', `b${i + 1}`, cyl(B.x, B.y, B.h + B.pan + i * G.disk.h, G.disk.r, G.disk.h));
  // Gato, sensor y protección.
  const jk = w.sensor.jackCm;
  add('jack01', 'body', box(G.axisX, G.axisY, S.h, G.jack.w, G.jack.w, G.jack.h0 + jk));
  const face = sensorFaceZ(jk);
  const tilt = (Math.abs(w.sensor.tiltDeg) * Math.PI) / 180;
  const grow = G.sensor.r * Math.sin(tilt);
  add('sensor01', 'body', [G.axisX - G.sensor.r, G.axisX + G.sensor.r, G.axisY - G.sensor.r - grow, G.axisY + G.sensor.r + grow, jackTopZ(jk), face + grow]);
  const Gd = G.guard;
  const guardAt = w.sensor.guard === 'off' ? { x: Gd.offX, y: Gd.offY, z0: 0 } : { x: G.axisX, y: G.axisY, z0: jackTopZ(jk) };
  const ringZ = w.sensor.guard === 'off' ? G.sensor.h + Gd.above : face + Gd.above - Gd.ring - jackTopZ(jk);
  add('guard01', 'ring', cyl(guardAt.x, guardAt.y, guardAt.z0 + ringZ, Gd.rOut, Gd.ring));
  for (const a of [90, 210, 330]) {
    const px = guardAt.x + Gd.postAt * Math.cos((a * Math.PI) / 180);
    const py = guardAt.y + Gd.postAt * Math.sin((a * Math.PI) / 180);
    add('guard01', `post${a}`, cyl(px, py, guardAt.z0, Gd.postR, ringZ));
  }
  // Placa de referencia.
  const Rf = G.reference;
  add('ref01', 'foot', cyl(Rf.x, Rf.y, 0, Rf.footR, 1));
  add('ref01', 'rod', cyl(Rf.x, Rf.y, 1, Rf.rodR, Rf.rodTop - 1));
  const pz = plateZ(jk, w.reference);
  add('ref01', 'slider', box(Rf.x, Rf.y, pz - 1, 2.4, 2.4, 2.4));
  if (w.reference === 'aside') {
    add('ref01', 'arm', [Rf.x - 0.4, Rf.x + 0.4, Rf.y + 1.2, Rf.y + 20, pz, pz + 0.6]);
    add('ref01', 'plate', cyl(Rf.x, Rf.y + 20 + Rf.plateR, pz, Rf.plateR, Rf.plate));
  } else {
    add('ref01', 'arm', [G.axisX, Rf.x - 1.2, Rf.y - 0.4, Rf.y + 0.4, pz + Rf.plate, pz + Rf.plate + 0.6]);
    add('ref01', 'plate', cyl(G.axisX, G.axisY, pz, Rf.plateR, Rf.plate));
  }
  // Registrador.
  const Lg = G.logger;
  add('logger01', 'body', box(Lg.x, Lg.y, 0, Lg.w, Lg.d, Lg.h));
  // Soporte del péndulo.
  const P = G.pstand;
  const pdrift = w.pendulum.driftCm;
  add('pstand01', 'base', box(P.x, P.y, 0, P.w, P.d, P.h));
  add('pstand01', 'rod', cyl(P.x, P.y, P.h, P.rodR, P.rodTop - P.h));
  add('pstand01', 'boss', box(P.x, P.y, 160.5, 2.8, 2.8, 4));
  add('pstand01', 'arm', [P.x - 0.6, P.x + 0.6, G.pivot.y, P.y - 1.4, 161.6, 162.8]);
  add('pivot01', 'block', [P.x - 1.2, P.x + 1.2, G.pivot.y - 1.4, G.pivot.y + 1.4, G.pivot.z - pdrift * 0, 161.6]);
  const Pr = G.protractor;
  add('protractor01', 'plate', [G.pivot.x - Pr.r, G.pivot.x + Pr.r, Pr.y, Pr.y + Pr.t, G.pivot.z - Pr.r, G.pivot.z]);
  const Sc = G.scale;
  add('scale01', 'stick', [Sc.x - Sc.w / 2, Sc.x + Sc.w / 2, Sc.y - Sc.t / 2, Sc.y + Sc.t / 2, Sc.z0, Sc.z1]);
  // Balín (el hilo es delgado: lo vigila la regla de la fotopuerta).
  const pe = w.pendulum;
  const r = w.params.bobRcm;
  const c = bobCenter(pe.L, pe.theta, pe.phi, pdrift);
  add('bob01', 'ball', [c.x - r, c.x + r, c.y - r, c.y + r, c.z - r, c.z + r]);
  // Fotopuerta en U con su pinza en la varilla.
  out.push(...gateSolids(w.gate.z));
  return out;
}

/** Cajas de la fotopuerta a la altura de haz `z`. */
export function gateSolids(z: number): Solid[] {
  const Gt = G.gate;
  const x = G.pivot.x;
  const y = G.pivot.y;
  const yb0 = y - Gt.halfGap - Gt.arm;
  const yb1 = y + Gt.halfGap + Gt.arm;
  const P = G.pstand;
  return [
    { obj: 'gate01', part: 'bar', b: [x - Gt.len / 2, x + Gt.len / 2, yb0, yb1, z - Gt.down - Gt.bar, z - Gt.down] },
    { obj: 'gate01', part: 'armF', b: [x - Gt.len / 2, x + Gt.len / 2, yb0, y - Gt.halfGap, z - Gt.down, z + Gt.up] },
    { obj: 'gate01', part: 'armB', b: [x - Gt.len / 2, x + Gt.len / 2, y + Gt.halfGap, yb1, z - Gt.down, z + Gt.up] },
    { obj: 'gate01', part: 'holder', b: [x - 0.6, x + 0.6, yb1, P.y - 1.6, z - Gt.down - Gt.bar, z - Gt.down] },
    { obj: 'gate01', part: 'clamp', b: [x - 1.4, x + 1.4, P.y - 1.6, P.y + 1.6, z - Gt.down - 2, z - Gt.down + 1] },
  ];
}

/** Encajes y contactos explícitos (§6): piezas que se tocan o se enhebran por diseño. */
const ALLOWED = new Set([
  'stand01:hook|spring01:top', 'spring01:bottom|hanger01:loop', 'hanger01:rod|disk:*', 'hanger01:rod|vane01:vane', 'rack01:peg|disk:*', 'rack01:hook|hanger01:loop',
  'rack01:slot|vane01:vane', 'gate01:clamp|pstand01:rod', 'jack01:body|stand01:base', 'pivot01:block|protractor01:plate',
]);

const key = (a: Solid, b: Solid) => `${a.obj}:${a.part}|${b.obj}:${b.part}`;
const wild = (a: Solid, b: Solid) => `${a.obj}:${a.part}|${b.obj}:*`;
export const allowedContact = (a: Solid, b: Solid) => ALLOWED.has(key(a, b)) || ALLOWED.has(key(b, a)) || ALLOWED.has(wild(a, b)) || ALLOWED.has(wild(b, a));

/** Penetración (cm) entre dos cajas: la menor superposición por eje, o 0 si no se tocan. */
export function penetration(a: Box, b: Box): number {
  const ox = Math.min(a[1], b[1]) - Math.max(a[0], b[0]);
  const oy = Math.min(a[3], b[3]) - Math.max(a[2], b[2]);
  const oz = Math.min(a[5], b[5]) - Math.max(a[4], b[4]);
  return ox > 0 && oy > 0 && oz > 0 ? Math.min(ox, oy, oz) : 0;
}

/** Interpenetraciones no autorizadas mayores que `tol` (cm) entre piezas de objetos distintos. */
export function overlapsF13(w: F13World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF13(w);
  const out: Array<{ a: string; b: string; depth: number }> = [];
  for (let i = 0; i < s.length; i++) {
    for (let j = i + 1; j < s.length; j++) {
      if (s[i].obj === s[j].obj || allowedContact(s[i], s[j])) continue;
      const d = penetration(s[i].b, s[j].b);
      if (d > tol) out.push({ a: `${s[i].obj}:${s[i].part}`, b: `${s[j].obj}:${s[j].part}`, depth: Math.round(d * 1000) / 1000 });
    }
  }
  return out;
}

/** El hilo (del pivote al balín) ¿atraviesa alguna caja de la fotopuerta? */
export function stringHitsGate(w: F13World): boolean {
  const pe = w.pendulum;
  const r = w.params.bobRcm;
  const c = bobCenter(pe.L, pe.theta, pe.phi, pe.driftCm);
  const len = Math.hypot(c.x - G.pivot.x, c.y - G.pivot.y, c.z - G.pivot.z);
  const k = (len - r) / len;
  const end = { x: G.pivot.x + (c.x - G.pivot.x) * k, y: G.pivot.y + (c.y - G.pivot.y) * k, z: G.pivot.z + (c.z - G.pivot.z) * k };
  for (const s of gateSolids(w.gate.z)) if (segmentHitsBox(G.pivot, end, s.b)) return true;
  return false;
}

/** Segmento contra caja (método de las placas). */
export function segmentHitsBox(p: { x: number; y: number; z: number }, q: { x: number; y: number; z: number }, b: Box): boolean {
  let t0 = 0;
  let t1 = 1;
  const d = [q.x - p.x, q.y - p.y, q.z - p.z];
  const o = [p.x, p.y, p.z];
  for (let i = 0; i < 3; i++) {
    const lo = b[2 * i];
    const hi = b[2 * i + 1];
    if (Math.abs(d[i]) < 1e-12) {
      if (o[i] <= lo || o[i] >= hi) return false;
      continue;
    }
    let a = (lo - o[i]) / d[i];
    let c = (hi - o[i]) / d[i];
    if (a > c) [a, c] = [c, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, c);
    if (t0 >= t1) return false;
  }
  return true;
}
