/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (su C, su L, sus períodos, sus picos), su incertidumbre y el modo activo, nunca contra la
 * tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F26World, ReadingF26, ScopeRun } from '../../simulation/f26-world/types';
import { f0LC, logDecrement, rFromDecrement } from '../../simulation/models/f26/equations';
import { uEnergy, uF0 } from '../../simulation/models/f26/uncertainty';
import { parseNum, CALC_UNITS_F26, type CalcFieldF26, type Entry, type F26Notebook, type TrialRow } from './notebook';

export const readingsOfF26 = (w: F26World): ReadingF26[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF26, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF26 = (w: F26World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor SI de una celda de cálculo: número × factor de su unidad (NaN sin unidad válida). */
export function cellSiF26(field: CalcFieldF26, e: Entry): number {
  const x = parseNum(e.value);
  const k = CALC_UNITS_F26[field][e.unit];
  return Number.isFinite(x) && k !== undefined ? x * k : NaN;
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_METER = ['UNSTABLE', 'TRANSIENT', 'POWERED', 'OL', 'IN_CIRCUIT'];
export const BAD_SCOPE = ['CLIPPED', 'UNPLUGGED', 'FLOATING', 'CONFIG_CHANGED', 'POST_DAMAGE', 'DRIVEN', 'LOADED', 'EXTRA_C', 'FLYBACK', 'NO_LC', 'ALIAS', 'HIGH_R'];
/** La corriente además exige la pinza en cero y con la flecha en el sentido del lazo. */
export const BAD_CURRENT = [...BAD_SCOPE, 'INVERTED', 'CLAMP_NO_ZERO'];

const valid = (w: F26World, kind: ReadingF26['kind'], flags: string[]) => readingsOfF26(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validCapsF26 = (w: F26World) => valid(w, 'cap', [...BAD_METER, 'EXTRA_C']).filter((r) => r.target === 'C');
export const validIndsF26 = (w: F26World) => valid(w, 'ind', BAD_METER).filter((r) => r.target === 'L');
export const validOhmsF26 = (w: F26World) => valid(w, 'ohm', [...BAD_METER, 'NO_ZERO']).filter((r) => r.target === 'L');
export const validVoltsF26 = (w: F26World) => valid(w, 'volt', BAD_METER).filter((r) => r.target === 'C');
const scopeOk = (r: ReadingF26) => !bad(r, r.channel === 'ch2' ? BAD_CURRENT : BAD_SCOPE);
export const validPeriodsF26 = (w: F26World) => readingsOfF26(w).filter((r) => r.kind === 'period' && Number.isFinite(r.value) && scopeOk(r));
export const validPeaksF26 = (w: F26World) => readingsOfF26(w).filter((r) => r.kind === 'peak' && Number.isFinite(r.value) && scopeOk(r));
export const validTracesF26 = (w: F26World) => readingsOfF26(w).filter((r) => r.kind === 'trace' && Number.isFinite(r.value) && scopeOk(r));

export const runOfF26 = (w: F26World, r: ReadingF26 | null): ScopeRun | null => (r && r.run !== undefined ? (w.runs[r.run] ?? null) : null);

/** Configuración L·C de una lectura del osciloscopio. */
export const configOf = (r: ReadingF26 | null) => (r?.setup ? `${r.setup.cap}|${r.setup.ind}` : '');

/** Capacitor enchufado y comprobado descargado con el voltímetro (|v| < 50 mV). */
export const capCheckedF26 = (w: F26World) => validVoltsF26(w).some((r) => !!r.setup?.cap && Math.abs(r.value) < 0.05);

/** Tensión de carga medida: voltímetro sobre C con S1 cerrado y la fuente encendida. */
export const chargeReadingsF26 = (w: F26World) => validVoltsF26(w).filter((r) => r.setup?.s1 && r.setup?.supplyOn && Math.abs(r.value) > 1);

/** Ensayos válidos: registros distintos con período del lazo; y cuántas configuraciones L·C distintas. */
export function trialsF26(w: F26World): { runs: number[]; configs: string[] } {
  const ps = validPeriodsF26(w);
  return { runs: [...new Set(ps.map((r) => r.run as number))], configs: [...new Set(ps.map(configOf))] };
}

/** Registro con cuatro picos de v_C válidos y los dos cursores del cuarto de período. */
export function balanceDoneF26(w: F26World): boolean {
  const pk = new Map<number, Set<number>>();
  for (const r of validPeaksF26(w).filter((x) => x.channel === 'ch1')) {
    const s = pk.get(r.run as number) ?? new Set<number>();
    s.add(r.aux ?? 0);
    pk.set(r.run as number, s);
  }
  const tr = validTracesF26(w);
  return [...pk.entries()].some(([run, s]) => s.size >= 4 && tr.some((r) => r.run === run && r.channel === 'ch1') && tr.some((r) => r.run === run && r.channel === 'ch2'));
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F26World, id: string | null, kind: ReadingF26['kind']) => {
  const r = rdF26(w, id);
  return r && r.kind === kind ? r : null;
};

/** Sensibilidad de la pinza (V/A). */
const sensOf = (w: F26World) => w.params.clamp.sens;

/** Componentes medidos en SI: C (F), L (H), R (Ω) y V₀ (V), con sus u. */
export function componentsF26(w: F26World, nb: F26Notebook) {
  const c = rv(w, nb.comp.cId, 'cap');
  const l = rv(w, nb.comp.lId, 'ind');
  const r = rv(w, nb.comp.rId, 'ohm');
  const v = rv(w, nb.comp.v0Id, 'volt');
  return {
    C: c ? c.value * 1e-6 : NaN, uC: c ? c.uncertainty * 1e-6 : NaN,
    L: l ? l.value * 1e-3 : NaN, uL: l ? l.uncertainty * 1e-3 : NaN,
    R: r ? r.value : NaN, V0: v ? v.value : NaN, uV0: v ? v.uncertainty : NaN,
  };
}

/** Un ensayo: f = 1/T (Hz) e I = V_pico/sensibilidad (A). */
export function expectedTrialF26(w: F26World, row: TrialRow) {
  const T = rv(w, row.periodId, 'period');
  const vp = rv(w, row.vpkId, 'peak');
  const ip = rv(w, row.ipkId, 'peak');
  const runs = new Set([T?.run, vp?.run, ip?.run].filter((x) => x !== undefined));
  return {
    T: T ? T.value : NaN, uT: T ? T.uncertainty : NaN, f: T ? 1 / T.value : NaN, I: ip ? ip.value / sensOf(w) : NaN,
    sameRun: !!T && runs.size === 1,
    config: configOf(T),
    /** El pico de v_C viene del CH1 y el de corriente del CH2. */
    channelsOk: (!vp || vp.channel === 'ch1') && (!ip || ip.channel === 'ch2'),
  };
}

/** Picos del decaimiento: tensiones, energías y decremento logarítmico. */
export function expectedDecayF26(w: F26World, nb: F26Notebook) {
  const pks = nb.decay.pkIds.map((id) => rv(w, id, 'peak'));
  const v = pks.map((r) => (r ? r.value : NaN));
  const n = pks.filter(Boolean).length;
  const runs = new Set(pks.filter(Boolean).map((r) => r!.run));
  const delta = logDecrement(v[0], v[n - 1], n - 1);
  return { v, n, delta, sameRun: runs.size === 1, run: pks[0]?.run };
}

/** Cuarto de período: U_C = ½Cv² y U_L = ½L(i)² (mJ) con la C y la L medidas. */
export function expectedQuarterF26(w: F26World, nb: F26Notebook) {
  const { C, L } = componentsF26(w, nb);
  const v = rv(w, nb.quarter.vId, 'trace');
  const i = rv(w, nb.quarter.iId, 'trace');
  const I = i ? i.value / sensOf(w) : NaN;
  return {
    v: v ? v.value : NaN, I, UC: 0.5 * C * (v?.value ?? NaN) ** 2 * 1000, UL: 0.5 * L * I * I * 1000,
    sameRun: !!v && !!i && v.run === i.run, channelsOk: (!v || v.channel === 'ch1') && (!i || i.channel === 'ch2'),
  };
}

/** Cálculos (en SI): f₀ predicha, f medida (ensayo 1), diferencia (%), U₀ (J), U_L a T/4 (J) y R efectiva (Ω). */
export function expectedCalcF26(w: F26World, nb: F26Notebook) {
  const { C, uC, L, uL, V0, uV0 } = componentsF26(w, nb);
  const f0pred = f0LC(L, C);
  const t1 = expectedTrialF26(w, nb.trials[0]);
  const fMeas = t1.f;
  const q = expectedQuarterF26(w, nb);
  const d = expectedDecayF26(w, nb);
  const Treal = t1.T;
  const Reff = rFromDecrement(L, d.delta, Treal);
  const U0 = 0.5 * C * V0 * V0;
  return {
    f0pred, uF0pred: uF0(f0pred, L, uL, C, uC),
    fMeas, uFMeas: fMeas * (t1.uT / t1.T),
    diff: ((fMeas - f0pred) / f0pred) * 100,
    U0, uU0: uEnergy(U0, C, uC, V0, uV0),
    ULq: q.UL / 1000,
    Reff, uReff: Number.isFinite(Reff) ? Math.max(Math.abs(Reff) * 0.08, 0.05) : NaN,
    C, L, V0,
  };
}
