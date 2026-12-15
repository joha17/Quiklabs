/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus corrientes, sus masas, sus campos, sus ángulos), su incertidumbre y el modo activo,
 * nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F22World, ReadingF22 } from '../../simulation/f22-world/types';
import { forceFromMass, originFit } from '../../simulation/models/f22/equations';
import { uFieldFromSlope, uForceFromMass } from '../../simulation/models/f22/uncertainty';
import { parseNum, type AngleRow, type CurrentRow, type Entry, type F22Notebook, type FieldRow, type LengthRow, type TorqueRow } from './notebook';

export const readingsOfF22 = (w: F22World): ReadingF22[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF22, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF22 = (w: F22World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF22(w: F22World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

const CIRCUIT = ['OPEN_CIRCUIT', 'LOOSE_CONTACT', 'CV', 'TRANSIENT'];
export const BAD_CURRENT = [...CIRCUIT, 'OVERRANGE'];
export const BAD_MASS = ['NO_TARE', 'TARED_LIVE', 'UNSTABLE', 'LOOSE', 'CONTACT', 'OUT_OF_GAP', 'OVERRANGE', ...CIRCUIT];
export const BAD_FIELD = ['UNPLUGGED', 'NO_ZERO', 'ZERO_IN_FIELD', 'PROBE_FLIPPED', 'UNSTABLE', 'TRANSIENT', 'OVERRANGE'];
export const BAD_SENSOR = ['UNPLUGGED', 'NO_ZERO', 'ZERO_LOADED', 'UNLOCKED', 'UNSTABLE', 'OVERRANGE', ...CIRCUIT];
export const BAD_RULER = ['PARALLAX'];
export const BAD_ANGLE = ['UNSTABLE'];

const valid = (w: F22World, kind: ReadingF22['kind'], flags: string[]) => readingsOfF22(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validCurrents = (w: F22World) => valid(w, 'current', BAD_CURRENT);
export const validMasses = (w: F22World) => valid(w, 'mass', BAD_MASS);
export const validFields = (w: F22World) => valid(w, 'field', BAD_FIELD);
export const validForces = (w: F22World) => valid(w, 'force', BAD_SENSOR);
export const validTorques = (w: F22World) => valid(w, 'torque', BAD_SENSOR);
export const validRulers = (w: F22World) => valid(w, 'length', BAD_RULER);
export const validAngles = (w: F22World) => valid(w, 'angle', BAD_ANGLE);

/** Masas válidas con corriente circulando por la placa. */
const liveMasses = (w: F22World) => validMasses(w).filter((r) => Math.abs(r.setup.i) > 0.05 && r.setup.load === 'holder');
const distinct = (xs: number[], step: number) => new Set(xs.map((x) => Math.round(x / step))).size;

/** F contra I: corrientes distintas con la misma placa y los mismos imanes, y si hubo una invertida. */
export function currentSetF22(w: F22World) {
  const by = new Map<string, ReadingF22[]>();
  for (const r of liveMasses(w)) {
    const k = `${r.setup.plate}|${r.setup.n}|${r.setup.magFlip}`;
    by.set(k, [...(by.get(k) ?? []), r]);
  }
  let best = { n: 0, reversed: false };
  for (const rs of by.values()) {
    const n = distinct(rs.filter((r) => r.setup.polarity > 0).map((r) => Math.abs(r.setup.i)), 0.1);
    const reversed = rs.some((r) => r.setup.polarity < 0);
    if (n + (reversed ? 1 : 0) > best.n + (best.reversed ? 1 : 0)) best = { n, reversed };
  }
  return best;
}

/** F contra L: placas distintas dentro de los polos (≤ 5 cm). */
export const lengthSetF22 = (w: F22World) => distinct(liveMasses(w).filter((r) => r.setup.plateCm <= 5.05).map((r) => r.setup.plateCm), 0.5);

/** F contra B: números de pares de imanes distintos con masa válida y con su campo medido con la sonda. */
export function fieldSetF22(w: F22World) {
  const masses = new Set(liveMasses(w).map((r) => r.setup.n));
  const fields = new Set(validFields(w).filter((r) => r.target === 'gap' && !r.setup.magFlip).map((r) => r.setup.n));
  return [...masses].filter((n) => fields.has(n)).length;
}

/** Varilla: ángulos distintos con fuerza válida y corriente. */
export const angleSetF22 = (w: F22World) =>
  distinct(validForces(w).filter((r) => r.setup.mount === 'rod' && Math.abs(r.setup.i) > 0.05 && Math.abs(r.setup.bEm) > 0.05).map((r) => r.setup.theta), 5);

/** Espira: ángulos distintos con torque válido y corriente. */
export const torqueSetF22 = (w: F22World) =>
  distinct(validTorques(w).filter((r) => r.setup.mount === 'loop' && Math.abs(r.setup.i) > 0.05 && Math.abs(r.setup.bEm) > 0.05).map((r) => r.setup.theta), 5);

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F22World, id: string | null, kind: ReadingF22['kind']) => {
  const r = rdF22(w, id);
  return r && r.kind === kind ? r : null;
};

/** Dos lecturas corresponden al mismo montaje (misma corriente, placa, imanes, pieza y ángulo). */
export function sameSetupF22(a: ReadingF22 | null, b: ReadingF22 | null): boolean {
  if (!a || !b) return true;
  const s = a.setup;
  const t = b.setup;
  return Math.abs(s.i - t.i) < 0.02 && s.plate === t.plate && s.n === t.n && s.magFlip === t.magFlip && s.mount === t.mount && Math.abs(s.theta - t.theta) < 0.5
    && Math.abs(s.bEm - t.bEm) < 0.003 && s.polarity === t.polarity;
}

/** Montaje: largo de la varilla (m), vueltas y área de la espira (m²) escritos. */
export const setupF22 = (w: F22World, nb: F22Notebook) => ({ rodL: cellValueF22(w, nb.setup.rodL), loopN: cellValueF22(w, nb.setup.loopN), loopA: cellValueF22(w, nb.setup.loopA) });

const g = (w: F22World) => w.params.g;

/** F de una lectura de la balanza tarada sin corriente (N). */
export const forceOfMass = (w: F22World, r: ReadingF22 | null) => (r ? forceFromMass(r.value, g(w)) : NaN);

export function expectedCurrentRowF22(w: F22World, row: CurrentRow) {
  const i = rv(w, row.iId, 'current');
  const m = rv(w, row.mId, 'mass');
  const F = forceOfMass(w, m);
  return { I: i ? i.value : NaN, dm: m ? m.value : NaN, F, same: sameSetupF22(i, m) };
}

export function expectedLengthRowF22(w: F22World, row: LengthRow) {
  const l = rv(w, row.lId, 'length');
  const i = rv(w, row.iId, 'current');
  const m = rv(w, row.mId, 'mass');
  return {
    L: l ? l.value / 100 : NaN, I: i ? i.value : NaN, dm: m ? m.value : NaN, F: forceOfMass(w, m),
    same: sameSetupF22(i, m) && (!l || !m || l.target === m.setup.plate),
    plateCm: m ? m.setup.plateCm : l ? w.plates[l.target as keyof F22World['plates']] ?? NaN : NaN,
  };
}

export function expectedFieldRowF22(w: F22World, row: FieldRow) {
  const b = rv(w, row.bId, 'field');
  const i = rv(w, row.iId, 'current');
  const m = rv(w, row.mId, 'mass');
  return {
    B: b ? b.value : NaN, I: i ? i.value : NaN, dm: m ? m.value : NaN, F: forceOfMass(w, m),
    same: sameSetupF22(i, m) && (!b || !m || (b.setup.n === m.setup.n && b.setup.magFlip === m.setup.magFlip)),
    measuredB: !!b && b.target === 'gap',
  };
}

const sinDegs = (d: number) => Math.sin((d * Math.PI) / 180);

/** Varilla: sen θ del ángulo leído y F = I·L·B·sen θ con la corriente y el campo leídos y el largo escrito. */
export function expectedAngleRowF22(w: F22World, nb: F22Notebook, row: AngleRow) {
  const a = rv(w, row.aId, 'angle');
  const i = rv(w, row.iId, 'current');
  const f = rv(w, row.fId, 'force');
  const b = rv(w, nb.rodB, 'field');
  const { rodL } = setupF22(w, nb);
  const th = a ? a.value : NaN;
  const L = Number.isFinite(rodL) && rodL > 0 ? rodL : w.params.rod.L;
  const I = i ? i.value : NaN;
  const B = b ? b.value : NaN;
  return {
    theta: th, sin: sinDegs(th), cos: Math.cos((th * Math.PI) / 180), I, B, F: f ? f.value : NaN, Fpred: I * L * B * sinDegs(th),
    same: sameSetupF22(i, f) && (!a || !f || Math.abs(a.setup.theta - f.setup.theta) < 0.5),
  };
}

/** Espira: τ = N·I·A·B·sen θ con la corriente y el campo leídos y N, A escritos. */
export function expectedTorqueRowF22(w: F22World, nb: F22Notebook, row: TorqueRow) {
  const a = rv(w, row.aId, 'angle');
  const i = rv(w, row.iId, 'current');
  const t = rv(w, row.tId, 'torque');
  const b = rv(w, nb.loopB, 'field');
  const s = setupF22(w, nb);
  const N = Number.isFinite(s.loopN) && s.loopN > 0 ? s.loopN : w.params.loop.N;
  const A = Number.isFinite(s.loopA) && s.loopA > 0 ? s.loopA : w.params.loop.A;
  const th = a ? a.value : NaN;
  const I = i ? i.value : NaN;
  const B = b ? b.value : NaN;
  return {
    theta: th, sin: sinDegs(th), cos: Math.cos((th * Math.PI) / 180), I, B, tau: t ? t.value : NaN, tPred: N * I * A * B * sinDegs(th),
    same: sameSetupF22(i, t) && (!a || !t || Math.abs(a.setup.theta - t.setup.theta) < 0.5),
  };
}

/** Pendiente por el origen con su incertidumbre: la del ajuste combinada con la de los instrumentos en el punto mayor. */
function slope(xs: number[], ys: number[], ux: number, uy: number) {
  const fit = originFit(xs, ys);
  if (!fit) return { k: NaN, u: NaN, n: 0 };
  const pts = xs.map((x, i) => [x, ys[i]] as const).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  const [xm, ym] = pts.reduce((m, p) => (Math.abs(p[0]) > Math.abs(m[0]) ? p : m), pts[0]);
  const rel = Math.hypot(ux / (xm || 1), uy / (ym || 1));
  return { k: fit.k, u: Math.hypot(fit.uk, Math.abs(fit.k) * rel), n: fit.n };
}

/** kFI = F/I, B = kFI/L, kFL = F/L, kFB = F/B, kRod (F contra sen θ) y kLoop (τ contra sen θ). */
export function expectedCalcF22(w: F22World, nb: F22Notebook) {
  const p = w.params;
  const uF = uForceFromMass(p.uB.massG, p.g);
  const cur = nb.currentRows.map((r) => expectedCurrentRowF22(w, r));
  const kFI = slope(cur.map((c) => c.I), cur.map((c) => c.F), p.uB.currentA, uF);
  const l = rv(w, nb.calib.lId, 'length');
  const Lc = l ? l.value / 100 : NaN;
  const Bbal = kFI.k / Lc;
  const len = nb.lengthRows.map((r) => expectedLengthRowF22(w, r));
  const kFL = slope(len.map((c) => c.L), len.map((c) => c.F), p.uB.rulerCm / 100, uF);
  const fld = nb.fieldRows.map((r) => expectedFieldRowF22(w, r));
  const kFB = slope(fld.map((c) => c.B), fld.map((c) => c.F), p.uB.fieldT, uF);
  const ang = nb.angleRows.map((r) => expectedAngleRowF22(w, nb, r));
  const kRod = slope(ang.map((c) => c.sin), ang.map((c) => c.F), 0.01, p.uB.forceN);
  const tor = nb.torqueRows.map((r) => expectedTorqueRowF22(w, nb, r));
  const kLoop = slope(tor.map((c) => c.sin), tor.map((c) => c.tau), 0.01, p.uB.torqueNm);
  const b = rv(w, nb.calib.bId, 'field');
  return {
    kFI: kFI.k, uKFI: kFI.u, nFI: kFI.n, Bbal, uBbal: uFieldFromSlope(Bbal, kFI.k, kFI.u, Lc, p.uB.rulerCm / 100), Lc, Bprobe: b ? b.value : NaN,
    kFL: kFL.k, nFL: kFL.n, kFB: kFB.k, nFB: kFB.n, kRod: kRod.k, uKRod: kRod.u, nRod: kRod.n, kLoop: kLoop.k, uKLoop: kLoop.u, nLoop: kLoop.n,
  };
}
