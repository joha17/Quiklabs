/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus resistores, sus registros, sus cruces, su separación y sus cargas), su
 * incertidumbre y el modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F18World, ReadingF18, ScopeRun } from '../../simulation/f18-world/types';
import { EPS0, tauFromCharge, tauFromDischarge } from '../../simulation/models/f18/equations';
import { uProd } from '../../simulation/models/f18/uncertainty';
import { parseNum, type ChargeRow, type DischargeRow, type Entry, type F18Notebook, type PlateRow, type SquareRow } from './notebook';

export const readingsOfF18 = (w: F18World): ReadingF18[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF18, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF18 = (w: F18World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF18(w: F18World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_OHM = ['POWERED', 'UNSTABLE', 'OL'];
export const BAD_VOLT = ['UNSTABLE', 'TRANSIENT', 'SERIES_V', 'SHORT'];
/** Cursores: lo que deforma la curva o cambia el ensayo a mitad del registro. */
export const BAD_TRACE = ['CLIPPED', 'UNPLUGGED', 'CONFIG_CHANGED', 'R_CHANGED', 'C_CHANGED', 'POST_DAMAGE', 'DIVIDER', 'BRIDGED', 'RESIDUAL', 'CURRENT_LIMIT'];
/** Cruces: además, lo que deja el tiempo sin origen, sin resolución o fuera del capacitor. */
export const BAD_CROSS = [...BAD_TRACE, 'LOW_RATE', 'SHORT_WINDOW', 'NO_TRIGGER', 'NOT_CAPACITOR'];
export const BAD_GAP = ['OUTER', 'NO_ZERO', 'PARALLAX', 'TILTED', 'DRIFT'];
export const BAD_PLATE = ['UNPLUGGED', 'NO_ZERO', 'UNCALIBRATED', 'CREF', 'OBSTRUCTED', 'PARTIAL', 'TILTED', 'DRIFT', 'EDGE', 'UNSTABLE'];

const valid = (w: F18World, kind: ReadingF18['kind'], flags: string[]) => readingsOfF18(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
/** Resistencias leídas sobre el zócalo en serie (el resistor es el del montaje de la lectura). */
export const validOhmsF18 = (w: F18World) => valid(w, 'ohm', BAD_OHM).filter((r) => r.target === 'R' && !!r.setup?.rs);
export const validVoltsF18 = (w: F18World) => valid(w, 'volt', BAD_VOLT);
export const validTracesF18 = (w: F18World) => valid(w, 'trace', BAD_TRACE).filter((r) => r.target === 'N2');
export const validCrossingsF18 = (w: F18World) => valid(w, 'crossing', BAD_CROSS);
export const validGapsF18 = (w: F18World) => valid(w, 'gap', BAD_GAP);
export const validChargesF18 = (w: F18World) => valid(w, 'charge', BAD_PLATE);
export const validPotentialsF18 = (w: F18World) => valid(w, 'potential', BAD_PLATE);

export const runOfF18 = (w: F18World, r: ReadingF18 | null): ScopeRun | null => (r && r.run !== undefined ? (w.runs[r.run] ?? null) : null);

/** Resistores medidos con el óhmetro (ids de los módulos). */
export const ohmedPartsF18 = (w: F18World) => [...new Set(validOhmsF18(w).map((r) => r.setup!.rs as string))];

/** Capacitor enchufado y descargado comprobado con el voltímetro (|v| < 50 mV). */
export const capCheckedF18 = (w: F18World) => validVoltsF18(w).some((r) => r.target === 'C' && !!r.setup?.cap && Math.abs(r.value) < 0.05);

const isCharge = (r: ReadingF18) => r.setup?.switchPos === 'charge' && r.setup?.supplyMode === 'dc';
const isDischarge = (r: ReadingF18) => r.setup?.switchPos === 'discharge';
const isSquare = (r: ReadingF18) => r.setup?.supplyMode === 'square';

/** Registros de carga con al menos cuatro cursores y un cruce válidos sobre v_C. */
export function chargeRunsF18(w: F18World): number[] {
  const cross = new Set(validCrossingsF18(w).filter(isCharge).map((r) => r.run));
  const pts = new Map<number, number>();
  for (const r of validTracesF18(w).filter(isCharge)) if (r.run !== undefined) pts.set(r.run, (pts.get(r.run) ?? 0) + 1);
  return [...pts.entries()].filter(([id, n]) => n >= 4 && cross.has(id)).map(([id]) => id);
}

/** Configuraciones R·C distintas (por resistor y capacitor) con un cruce de descarga válido. */
export function dischargeConfigsF18(w: F18World): string[] {
  return [...new Set(validCrossingsF18(w).filter(isDischarge).map((r) => `${r.setup?.rs}|${r.setup?.cap}`))];
}

/** Cruce válido en un registro de onda cuadrada. */
export const squareDoneF18 = (w: F18World) => validCrossingsF18(w).some(isSquare);

/** Condiciones de las placas medidas con carga y tensión válidas: aire y lámina a V fija, y una con la batería desconectada. */
export function plateSetF18(w: F18World) {
  const has = (pred: (r: ReadingF18) => boolean) => validChargesF18(w).some(pred) && validPotentialsF18(w).some(pred);
  return {
    gap: validGapsF18(w).some((r) => r.target === 'inner'),
    airV: has((r) => !!r.setup?.battery && (r.setup?.slabF ?? 0) < 0.02),
    slabV: has((r) => !!r.setup?.battery && (r.setup?.slabF ?? 0) > 0.98),
    isolated: has((r) => r.setup?.battery === false),
  };
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F18World, id: string | null, kind: ReadingF18['kind']) => {
  const r = rdF18(w, id);
  return r && r.kind === kind ? r : null;
};

/** Montaje: lado de las placas (m) y espesor de la lámina (m) escritos. */
export const setupF18 = (w: F18World, nb: F18Notebook) => ({ side: cellValueF18(w, nb.setup.side), slabT: cellValueF18(w, nb.setup.slabT) });

/** C nominal del capacitor (F): la escrita o, si falta, la del módulo usado. */
export function cNominalF18(w: F18World, nb: F18Notebook, capId?: string | null): number {
  const c = parseNum(nb.comp.cNom);
  if (Number.isFinite(c) && c > 0) return c;
  const id = capId ?? 'c10u';
  return w.caps[id]?.nominal ?? NaN;
}

/** τ de la carga con el cruce del nivel L: τ = t / −ln(1 − L/V∞). */
export function expectedChargeF18(w: F18World, row: ChargeRow) {
  const inf = rv(w, row.infId, 'trace');
  const cr = rv(w, row.crossId, 'crossing');
  const pts = row.pIds.map((id) => rv(w, id, 'trace'));
  const vInf = inf ? inf.value : NaN;
  const t = cr ? cr.value : NaN;
  const level = cr?.aux ?? NaN;
  const frac = level / vInf;
  const k = -Math.log(1 - frac);
  const tau = tauFromCharge(t, frac);
  const runs = new Set([inf?.run, cr?.run, ...pts.map((p) => p?.run)].filter((x) => x !== undefined));
  return {
    vInf, t, level, tau, uTau: cr ? cr.uncertainty / k : NaN,
    /** Tiempo de carga «completa» (5τ) que se confunde con τ. */
    full: 5 * tau,
    sameRun: runs.size === 1 && !!inf && !!cr,
    points: pts.filter(Boolean).length,
  };
}

/** τ de una descarga con el cruce del nivel L: τ = t / −ln(L/V₀), y RC con la R medida y la C nominal. */
export function expectedDischargeF18(w: F18World, nb: F18Notebook, row: DischargeRow) {
  const v0 = rv(w, row.v0Id, 'trace');
  const cr = rv(w, row.crossId, 'crossing');
  const rr = rv(w, row.rId, 'ohm');
  const V0 = v0 ? v0.value : NaN;
  const t = cr ? cr.value : NaN;
  const level = cr?.aux ?? NaN;
  const tau = tauFromDischarge(t, level / V0);
  const R = rr ? rr.value * 1000 : NaN;
  const C = cNominalF18(w, nb, cr?.setup?.cap ?? null);
  return {
    V0, t, level, tau, R, C, rc: R * C,
    sameRun: !!v0 && !!cr && v0.run === cr.run,
    /** La R medida es la del resistor del registro. */
    rMatch: !!rr && !!cr && rr.setup?.rs === cr.setup?.rs,
    config: cr ? `${cr.setup?.rs}|${cr.setup?.cap}` : '',
  };
}

/** Vpp de v_C entre las mesetas y τ del cruce tras el flanco de subida: τ = t / −ln((A − L)/(A − V_bajo)). */
export function expectedSquareF18(w: F18World, row: SquareRow) {
  const hi = rv(w, row.hiId, 'trace');
  const lo = rv(w, row.loId, 'trace');
  const cr = rv(w, row.crossId, 'crossing');
  const A = cr?.setup?.supplyV ?? hi?.setup?.supplyV ?? NaN;
  const vpp = hi && lo ? hi.value - lo.value : NaN;
  const L = cr?.aux ?? NaN;
  const vl = lo ? lo.value : NaN;
  const tau = cr ? cr.value / -Math.log((A - L) / (A - vl)) : NaN;
  return { A, vpp, half: vpp / 2, tau, sameRun: !!hi && !!lo && !!cr && hi.run === lo.run && lo.run === cr.run };
}

/** C (pF) = Q/V y U (nJ) = ½QV de una fila de las placas, y la condición que corresponde a la batería. */
export function expectedPlateF18(w: F18World, row: PlateRow) {
  const g = rv(w, row.gapId, 'gap');
  const q = rv(w, row.qId, 'charge');
  const v = rv(w, row.vId, 'potential');
  const Q = q ? q.value : NaN;
  const V = v ? v.value : NaN;
  const C = (Q / V) * 1000;
  const same = (a: ReadingF18 | null, b: ReadingF18 | null) =>
    !!a && !!b && Math.abs((a.setup?.d ?? 0) - (b.setup?.d ?? 0)) < 2e-5 && a.setup?.slabF === b.setup?.slabF && a.setup?.battery === b.setup?.battery;
  return {
    d: g ? g.value / 1000 : NaN, Q, V, C, U: 0.5 * Q * V,
    uC: q && v ? uProd(C, Q, q.uncertainty, V, v.uncertainty) : NaN,
    cond: v?.setup ? (v.setup.battery ? 'V' : 'Q') : '',
    slab: (q?.setup?.slabF ?? 0) > 0.98,
    battery: !!q?.setup?.battery,
    sameSetup: same(q, v) && (!g || Math.abs((g.setup?.d ?? 0) - (q?.setup?.d ?? 0)) < 2e-5),
  };
}

/** Filas de aire y de lámina a V fija (por su montaje; si falta, la primera y la segunda). */
export function plateRowsByRoleF18(w: F18World, nb: F18Notebook) {
  const ex = nb.plateRows.map((r) => expectedPlateF18(w, r));
  const air = ex.findIndex((e) => e.battery && !e.slab && Number.isFinite(e.C));
  const slab = ex.findIndex((e) => e.battery && e.slab && Number.isFinite(e.C));
  return { ex, air: air >= 0 ? air : 0, slab: slab >= 0 ? slab : 1 };
}

/** τ de la carga, RC de la primera descarga, Q = C·V∞, C del aire predicha y medida, εr y cociente de energías a V fija. */
export function expectedCalcF18(w: F18World, nb: F18Notebook) {
  const ch = expectedChargeF18(w, nb.charge);
  const d0 = expectedDischargeF18(w, nb, nb.dischargeRows[0]);
  const { ex, air, slab } = plateRowsByRoleF18(w, nb);
  const a = ex[air];
  const s = ex[slab];
  const { side } = setupF18(w, nb);
  const L = Number.isFinite(side) && side > 0 ? side : w.params.plates.a;
  const g = rdF18(w, nb.plateRows[air]?.gapId ?? null);
  const d = a.d;
  const cAirPred = ((EPS0 * L * L) / d) * 1e12;
  const cr = rdF18(w, nb.charge.crossId);
  const Cn = cNominalF18(w, nb, cr?.setup?.cap ?? null);
  return {
    tau: ch.tau, uTau: ch.uTau, rc: d0.rc, q: Cn * ch.vInf * 1e6, Cn,
    cAirPred, uCAirPred: g ? cAirPred * Math.hypot(g.uncertainty / g.value, (2 * 0.0005) / L) : NaN,
    cAir: a.C, uCAir: a.uC, er: s.C / a.C, uEr: uProd(s.C / a.C, s.C, s.uC, a.C, a.uC), uRatio: s.U / a.U,
  };
}
