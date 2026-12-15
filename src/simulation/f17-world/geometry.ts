/**
 * Geometría física de F17 (cm de la mesada: x a lo largo, y en profundidad con 0 en el canto frontal, z altura con 0 en
 * la cara de la mesada). Un único perfil gobierna la física, las colisiones y el dibujo: la escena 3D lee estas MISMAS
 * medidas y la prueba de contactos recorre estas cajas (§4, regla dimensional).
 *
 * - A: generador de carga de baja energía (consigna en nC) con la varilla de carga y la varilla de descarga a tierra.
 * - B: riel aislante con el sensor de fuerza y su esfera A (eje a 20 cm), el carro con la esfera B, la regla con el cero
 *   en el centro de A y el índice del carro a 0,5 cm sobre la escala; ranura de la pantalla a 10 cm de A, gancho de la
 *   pesa patrón, calibre.
 * - C: tablero aislante de 50 × 36 cm con tres fuentes en clavijas, la carga de prueba sobre la sonda de dos ejes, el
 *   lápiz del electrómetro; detrás, el electrómetro y la interfaz de la sonda.
 * - D: papel conductor de 50 × 35 cm sobre su tabla, dos electrodos en pinzas y la punta del voltímetro.
 * - E: fuente de baja tensión y multímetro.
 * Ninguna pieza se superpone a otra al crear el mundo (prueba `f17-contacts`).
 */
import type { ElectrodeId, F17World, SourceId } from './types';

export type Box = [number, number, number, number, number, number];
export interface Solid {
  obj: string;
  part: string;
  b: Box;
}

export const GEOF17 = {
  gen: { x0: 16, x1: 46, y0: 36, y1: 58, h: 20 },
  wand: { x0: 18, x1: 42, y0: 24, y1: 27, h: 2 },
  groundW: { x0: 18, x1: 42, y0: 29, y1: 32, h: 2 },
  /** Riel aislante del banco de Coulomb y eje de las esferas. */
  base: { x0: 62, x1: 150, y0: 10, y1: 22, h: 4 },
  axisY: 16,
  axisZ: 20,
  /** Centro de la esfera A en reposo (cero de la regla). */
  xA0: 88,
  sensor: { x0: 64, x1: 76, y0: 11, y1: 21, z1: 24, lock: { x0: 64, x1: 70, y0: 7, y1: 10, h: 5 }, hook: { x0: 62, x1: 64, y0: 15, y1: 17, z0: 17, z1: 19 } },
  calMass: { x0: 62.3, x1: 63.7, y0: 15.3, y1: 16.7, z0: 10, z1: 12.5, aside: { x: 176, y: 26 } },
  carriage: { half: 3, y0: 10.5, y1: 21.5, h: 3, postR: 0.4 },
  ruler: { x0: 84, x1: 140, y0: 3, y1: 9, h: 1, tipY0: 7, tipY1: 7.6 },
  shield: { x: 98, t: 0.2, y0: 11, y1: 21, h: 13, minR: 13.5, aside: { x0: 156, x1: 168, y0: 30, y1: 40 } },
  caliper: { x0: 152, x1: 172, y0: 24, y1: 27, h: 1 },
  /** Tablero de campo (origen de la grilla en x0, y0) y lugares de las fuentes fuera del tablero. */
  board: { x0: 190, x1: 240, y0: 14, y1: 50, h: 1, w: 50, d: 36, rackX: 245, rackY: [20, 30, 40] as number[] },
  bead: { postR: 0.4, z: 10 },
  probe: { half: 2, baseH: 1, mastR: 0.3, z: 10 },
  vprobe: { r: 0.4, h: 13 },
  electrometer: { x0: 196, x1: 220, y0: 52, y1: 62, h: 14 },
  probeMeter: { x0: 224, x1: 240, y0: 52, y1: 62, h: 12 },
  /** Tabla del papel y papel (origen del papel en x0, y0). */
  paperBoard: { x0: 262, x1: 318, y0: 8, y1: 47, h: 1.5 },
  paper: { x0: 265, y0: 10, w: 50, h: 35 },
  electrode: { pointHalf: 1, pinH: 3, barHalfW: 0.5, barHalfL: 10, barH: 2 },
  tip: { r: 0.3, h: 11, lift: 1.5 },
  supply: { x0: 330, x1: 360, y0: 30, y1: 54, h: 16 },
  meter: { x0: 366, x1: 388, y0: 32, y1: 54, h: 7 },
};

const G = GEOF17;

// ─────────────────────────── Posiciones derivadas del estado ───────────────────────────

/** x de la sala del centro de la esfera A (corre con el soporte sin trabar). */
export const sphereAX = (w: F17World) => G.xA0 + w.coulomb.driftCm;
/** x de la sala del centro de la esfera B (el carro sobre la regla). */
export const sphereBX = (w: F17World) => G.xA0 + w.coulomb.railCm;
/** Separación verdadera de centros (cm). */
export const separationCm = (w: F17World) => w.coulomb.railCm - w.coulomb.driftCm;

/** Coordenadas de la sala de un punto del tablero (cm). */
export const boardX = (gx: number) => G.board.x0 + gx;
export const boardY = (gy: number) => G.board.y0 + gy;
/** Lugar de una fuente: su clavija en el tablero o su lugar en el soporte de al lado. */
export function sourceRoom(w: F17World, id: SourceId): { x: number; y: number; z0: number } {
  const s = w.board.sources[id];
  if (s.on) return { x: boardX(s.gx), y: boardY(s.gy), z0: G.board.h };
  const k = id === 'c1' ? 0 : id === 'c2' ? 1 : 2;
  return { x: G.board.rackX, y: G.board.rackY[k], z0: 0 };
}

/** Coordenadas de la sala de un punto del papel (cm). */
export const paperX = (px: number) => G.paper.x0 + px;
export const paperY = (py: number) => G.paper.y0 + py;
export const onPaper = (px: number, py: number) => px >= 0 && px <= G.paper.w && py >= 0 && py <= G.paper.h;

/** Caja de un electrodo (puntual o barra) en la sala. */
export function electrodeBox(w: F17World, id: ElectrodeId): Box {
  const e = w.paper.elec[id];
  const x = paperX(e.px);
  const y = paperY(e.py);
  const E = G.electrode;
  const z0 = G.paperBoard.h;
  return w.paper.kind === 'point' ? [x - E.pointHalf, x + E.pointHalf, y - E.pointHalf, y + E.pointHalf, z0, z0 + E.pinH] : [x - E.barHalfW, x + E.barHalfW, y - E.barHalfL, y + E.barHalfL, z0, z0 + E.barH];
}

/** Caja de la punta del voltímetro (apoyada sobre el papel o levantada). */
export function tipBox(w: F17World): Box {
  const t = w.tip;
  const x = paperX(t.px);
  const y = paperY(t.py);
  const z0 = G.paperBoard.h + (t.pressed ? 0 : G.tip.lift);
  return [x - G.tip.r, x + G.tip.r, y - G.tip.r, y + G.tip.r, z0, z0 + G.tip.h];
}

/** Caja de la base de la sonda de campo en el tablero. */
export function probeBox(gx: number, gy: number): Box {
  const x = boardX(gx);
  const y = boardY(gy);
  const P = G.probe;
  return [x - P.half, x + P.half, y - P.half, y + P.half, G.board.h, G.board.h + P.baseH];
}

// ─────────────────────────── Cajas de colisión ───────────────────────────

/** Partes rígidas del montaje en el estado actual. */
export function solidsF17(w: F17World): Solid[] {
  const out: Solid[] = [];
  const add = (obj: string, part: string, b: Box) => out.push({ obj, part, b });
  const R = w.params.sphereR * 100;
  // A — generador y varillas.
  add('gen01', 'body', [G.gen.x0, G.gen.x1, G.gen.y0, G.gen.y1, 0, G.gen.h]);
  add('wand01', 'rod', [G.wand.x0, G.wand.x1, G.wand.y0, G.wand.y1, 0, G.wand.h]);
  add('ground01', 'rod', [G.groundW.x0, G.groundW.x1, G.groundW.y0, G.groundW.y1, 0, G.groundW.h]);
  // B — riel, sensor (corre con el soporte), esfera A, carro con la esfera B, regla, pantalla, pesa, calibre.
  add('base01', 'rail', [G.base.x0, G.base.x1, G.base.y0, G.base.y1, 0, G.base.h]);
  const d = w.coulomb.driftCm;
  const S = G.sensor;
  add('force01', 'body', [S.x0 + d, S.x1 + d, S.y0, S.y1, G.base.h, S.z1]);
  add('force01', 'lock', [S.lock.x0, S.lock.x1, S.lock.y0, S.lock.y1, 0, S.lock.h]);
  add('force01', 'hook', [S.hook.x0 + d, S.hook.x1 + d, S.hook.y0, S.hook.y1, S.hook.z0, S.hook.z1]);
  const xa = sphereAX(w);
  add('force01', 'rod', [S.x1 + d, xa - R, G.axisY - 0.4, G.axisY + 0.4, G.axisZ - 0.4, G.axisZ + 0.4]);
  add('sphereA', 'ball', [xa - R, xa + R, G.axisY - R, G.axisY + R, G.axisZ - R, G.axisZ + R]);
  const xb = sphereBX(w);
  const C = G.carriage;
  add('sphereB', 'carriage', [xb - C.half, xb + C.half, C.y0, C.y1, G.base.h, G.base.h + C.h]);
  add('sphereB', 'post', [xb - C.postR, xb + C.postR, G.axisY - C.postR, G.axisY + C.postR, G.base.h + C.h, G.axisZ - R]);
  add('sphereB', 'ball', [xb - R, xb + R, G.axisY - R, G.axisY + R, G.axisZ - R, G.axisZ + R]);
  add('sphereB', 'arm', [xb - 0.15, xb + 0.15, G.ruler.tipY0, C.y0, 6.2, 6.8]);
  add('sphereB', 'index', [xb - 0.15, xb + 0.15, G.ruler.tipY0, G.ruler.tipY1, G.ruler.h + w.params.rulerGapCm, 6.2]);
  add('ruler01', 'scale', [G.ruler.x0, G.ruler.x1, G.ruler.y0, G.ruler.y1, 0, G.ruler.h]);
  const Sh = G.shield;
  if (w.coulomb.shieldIn) add('shield01', 'plate', [Sh.x - Sh.t / 2, Sh.x + Sh.t / 2, Sh.y0, Sh.y1, G.base.h, G.base.h + Sh.h]);
  else add('shield01', 'plate', [Sh.aside.x0, Sh.aside.x1, Sh.aside.y0, Sh.aside.y1, 0, Sh.t]);
  const M = G.calMass;
  if (w.coulomb.calIn) add('calmass01', 'mass', [M.x0 + d, M.x1 + d, M.y0, M.y1, M.z0, M.z1]);
  else add('calmass01', 'mass', [M.aside.x, M.aside.x + 3, M.aside.y, M.aside.y + 3, 0, 2.5]);
  add('caliper01', 'body', [G.caliper.x0, G.caliper.x1, G.caliper.y0, G.caliper.y1, 0, G.caliper.h]);
  // C — tablero, fuentes, sonda, lápiz del electrómetro, electrómetro e interfaz de la sonda.
  const B = G.board;
  add('board01', 'plate', [B.x0, B.x1, B.y0, B.y1, 0, B.h]);
  const rb = w.params.beadR * 100;
  for (const id of ['c1', 'c2', 'c3'] as const) {
    const p = sourceRoom(w, id);
    add(id, 'post', [p.x - G.bead.postR, p.x + G.bead.postR, p.y - G.bead.postR, p.y + G.bead.postR, p.z0, G.bead.z - rb]);
    add(id, 'ball', [p.x - rb, p.x + rb, p.y - rb, p.y + rb, G.bead.z - rb, G.bead.z + rb]);
  }
  const pr = w.params.probeR * 100;
  const pb = probeBox(w.board.probe.gx, w.board.probe.gy);
  const px = boardX(w.board.probe.gx);
  const py = boardY(w.board.probe.gy);
  add('probe01', 'base', pb);
  add('probe01', 'mast', [px - G.probe.mastR, px + G.probe.mastR, py - G.probe.mastR, py + G.probe.mastR, pb[5], G.probe.z - pr]);
  add('probe01', 'ball', [px - pr, px + pr, py - pr, py + pr, G.probe.z - pr, G.probe.z + pr]);
  const vx = boardX(w.board.vprobe.gx);
  const vy = boardY(w.board.vprobe.gy);
  add('vprobe01', 'pen', [vx - G.vprobe.r, vx + G.vprobe.r, vy - G.vprobe.r, vy + G.vprobe.r, B.h, B.h + G.vprobe.h]);
  add('electrometer01', 'body', [G.electrometer.x0, G.electrometer.x1, G.electrometer.y0, G.electrometer.y1, 0, G.electrometer.h]);
  add('probemeter01', 'body', [G.probeMeter.x0, G.probeMeter.x1, G.probeMeter.y0, G.probeMeter.y1, 0, G.probeMeter.h]);
  // D — tabla y papel, electrodos, punta.
  const PB = G.paperBoard;
  add('paper01', 'board', [PB.x0, PB.x1, PB.y0, PB.y1, 0, PB.h]);
  add('elecL', 'pin', electrodeBox(w, 'elecL'));
  add('elecR', 'pin', electrodeBox(w, 'elecR'));
  add('tip01', 'pen', tipBox(w));
  // E — fuente y multímetro.
  add('source01', 'body', [G.supply.x0, G.supply.x1, G.supply.y0, G.supply.y1, 0, G.supply.h]);
  add('meter01', 'body', [G.meter.x0, G.meter.x1, G.meter.y0, G.meter.y1, 0, G.meter.h]);
  return out;
}

/** Encajes y contactos explícitos (§6): piezas que se tocan por diseño (la pesa cuelga del gancho por un hilo). */
const ALLOWED = new Set<string>(['calmass01:mass|force01:hook']);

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
export function overlapsF17(w: F17World, tol = 0.02): Array<{ a: string; b: string; depth: number }> {
  const s = solidsF17(w).sort((p, q) => p.b[0] - q.b[0]);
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

/** ¿Choca una caja con alguna pieza de otros objetos? (lo usan el carro, la sonda, el lápiz, la punta y los electrodos). */
export function collidesF17(w: F17World, obj: string, b: Box, tol = 0.02, ignore: string[] = []): string | null {
  for (const s of solidsF17(w)) {
    if (s.obj === obj || ignore.includes(s.obj)) continue;
    if (penetration(s.b, b) > tol) return s.obj;
  }
  return null;
}
