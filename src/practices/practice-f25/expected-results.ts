/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (su bobinado y su resistor medidos, sus ascensos, sus cruces, su régimen y sus
 * extinciones), su incertidumbre y el modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan
 * como evidencia.
 */
import type { F25World, ReadingF25, ScopeRun } from '../../simulation/f25-world/types';
import { tauFromDecay, tauFromRise } from '../../simulation/models/f25/equations';
import { mean, typeA, uProd } from '../../simulation/models/f25/uncertainty';
import { parseNum, type DecayRow, type F25Notebook, type RiseRow } from './notebook';

export const readingsOfF25 = (w: F25World): ReadingF25[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF25, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF25 = (w: F25World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_OHM = ['POWERED', 'UNSTABLE', 'OL'];
export const BAD_VOLT = ['UNSTABLE', 'TRANSIENT', 'SERIES_V', 'SHORT'];
/** Cursores: lo que deforma la curva o cambia el ensayo a mitad del registro. */
export const BAD_TRACE = ['CLIPPED', 'UNPLUGGED', 'NO_ZERO', 'BAD_ZERO', 'INVERTED', 'INVERTED_I', 'ADJUSTED', 'SCALE_CHANGED', 'R_CHANGED', 'INTERRUPTED', 'LIMITED', 'DIODE_REV', 'SERIES_V', 'SHORT', 'SATURATED', 'RESIDUAL', 'UNCERTIFIED'];
/** Cruces: además, lo que deja el tiempo sin origen o sin resolución. */
export const BAD_CROSS = [...BAD_TRACE, 'LOW_RATE', 'SHORT_WINDOW', 'NO_TRIGGER'];

const valid = (w: F25World, kind: ReadingF25['kind'], flags: string[]) => readingsOfF25(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
/** Resistencias leídas sobre la bobina o sobre el resistor (la pieza es la del montaje de la lectura). */
export const validOhmsF25 = (w: F25World) => valid(w, 'ohm', BAD_OHM).filter((r) => (r.target === 'L' && !!r.setup?.coil) || (r.target === 'R' && !!r.setup?.rs));
export const validVoltsF25 = (w: F25World) => valid(w, 'volt', BAD_VOLT);
export const validTracesF25 = (w: F25World) => valid(w, 'trace', BAD_TRACE);
export const validCrossingsF25 = (w: F25World) => valid(w, 'crossing', BAD_CROSS);

export const runOfF25 = (w: F25World, r: ReadingF25 | null): ScopeRun | null => (r && r.run !== undefined ? (w.runs[r.run] ?? null) : null);

/** Piezas medidas con el óhmetro (ids de la bobina y de los resistores). */
export const ohmedPartsF25 = (w: F25World) => [...new Set(validOhmsF25(w).map((r) => (r.target === 'L' ? r.setup!.coil : r.setup!.rs) as string))];

const isRise = (r: ReadingF25) => r.setup?.switchPos === 'charge' && r.setup?.supplyMode === 'dc';
const isDecay = (r: ReadingF25) => r.setup?.switchPos === 'discharge';
export const configOf = (r: ReadingF25 | null) => (r ? `${r.setup?.rs}|${r.setup?.coil}` : '');

/** Cruces de corriente válidos en ascensos (uno por registro). */
export function riseCrossingsF25(w: F25World): ReadingF25[] {
  const seen = new Set<number>();
  return validCrossingsF25(w).filter((r) => r.channel === 'ch2' && isRise(r) && r.run !== undefined && !seen.has(r.run) && (seen.add(r.run), true));
}

/** Configuraciones (resistor y bobina) con al menos tres ascensos válidos. */
export function riseConfigsF25(w: F25World): string[] {
  const n = new Map<string, number>();
  for (const r of riseCrossingsF25(w)) n.set(configOf(r), (n.get(configOf(r)) ?? 0) + 1);
  return [...n.entries()].filter(([, k]) => k >= 3).map(([c]) => c);
}

/** Configuraciones (resistor y bobina) con una extinción válida. */
export function decayConfigsF25(w: F25World): string[] {
  return [...new Set(validCrossingsF25(w).filter((r) => r.channel === 'ch2' && isDecay(r)).map(configOf))];
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F25World, id: string | null, kind: ReadingF25['kind']) => {
  const r = rdF25(w, id);
  return r && r.kind === kind ? r : null;
};

/** τ de un ascenso con el cruce del nivel L: τ = t / −ln(1 − L/I∞). */
export function expectedRiseF25(w: F25World, row: RiseRow) {
  const inf = rv(w, row.infId, 'trace');
  const cr = rv(w, row.crossId, 'crossing');
  const iInf = inf ? inf.value : NaN;
  const t = cr ? cr.value : NaN;
  const level = cr?.aux ?? NaN;
  const frac = level / iInf;
  const tau = tauFromRise(t, frac);
  return {
    iInf, t, level, tau, uTau: cr ? cr.uncertainty / -Math.log(1 - frac) : NaN, uI: inf ? inf.uncertainty : NaN,
    sameRun: !!inf && !!cr && inf.run === cr.run,
    run: cr?.run ?? -1,
    config: configOf(cr),
    V: cr?.setup?.supplyV ?? NaN,
  };
}

/** τ de una extinción con el cruce del nivel L: τ = t / −ln(L/I₀). */
export function expectedDecayF25(w: F25World, row: DecayRow) {
  const i0 = rv(w, row.i0Id, 'trace');
  const cr = rv(w, row.crossId, 'crossing');
  const rr = rv(w, row.rId, 'ohm');
  const I0 = i0 ? i0.value : NaN;
  const t = cr ? cr.value : NaN;
  const level = cr?.aux ?? NaN;
  return {
    I0, t, level, tau: tauFromDecay(t, level / I0), R: rr ? rr.value : NaN,
    sameRun: !!i0 && !!cr && i0.run === cr.run,
    /** La R medida es la del resistor del registro. */
    rMatch: !!rr && !!cr && rr.setup?.rs === cr.setup?.rs,
    config: configOf(cr),
  };
}

/** Componentes medidos: R_L, R, L nominal y R del sensor (escritas; si faltan, las impresas). */
export function componentsF25(w: F25World, nb: F25Notebook) {
  const rL = rv(w, nb.comp.rLId, 'ohm');
  const rR = rv(w, nb.comp.rId, 'ohm');
  const coil = rL?.setup?.coil ?? 'l300';
  const lw = parseNum(nb.comp.lNom);
  const sw = parseNum(nb.comp.rSense);
  return {
    RL: rL ? rL.value : NaN, uRL: rL ? rL.uncertainty : NaN, R: rR ? rR.value : NaN, uR: rR ? rR.uncertainty : NaN,
    L: Number.isFinite(lw) && lw > 0 ? lw : (w.coils[coil]?.nominal ?? NaN),
    Rs: Number.isFinite(sw) && sw >= 0 ? sw : w.params.sensor.R,
    rsTrue: w.params.sensor.R,
  };
}

/** Cálculos: R_tot, τ predicha, τ media de los ascensos con u, L = τ·R_tot con u, I∞ predicha y U = ½ L I∞² medida. */
export function expectedCalcF25(w: F25World, nb: F25Notebook) {
  const c = componentsF25(w, nb);
  const rises = nb.riseRows.map((r) => expectedRiseF25(w, r)).filter((e) => Number.isFinite(e.tau));
  const taus = rises.map((e) => e.tau);
  const tau = mean(taus);
  const uB = mean(rises.map((e) => e.uTau));
  const uTau = Math.hypot(taus.length >= 2 ? typeA(taus) : 0, uB);
  const rtot = c.R + c.RL + c.Rs;
  const uRtot = Math.hypot(c.uR, c.uRL);
  const L = tau * rtot;
  const uL = uProd(L, tau, uTau, rtot, uRtot);
  const iMeas = mean(rises.map((e) => e.iInf));
  const uI = mean(rises.map((e) => e.uI));
  const V = rises[0]?.V ?? NaN;
  const U = 0.5 * L * iMeas * iMeas;
  const uU = U * Math.hypot(uL / L, (2 * uI) / iMeas);
  return {
    rtot, tauPred: c.L / rtot, tau, uTau, L, uL, iInf: V / rtot, iMeas, U, uU,
    /** Versiones con errores típicos: sin R_L (E23, E30), sin el sensor (E37), con mA como A (E36). */
    tauNoRL: c.L / (c.R + c.Rs), lNoRL: tau * (c.R + c.Rs), rtotNoSense: c.R + c.RL, uMilli: 0.5 * L * (iMeas * 1000) ** 2,
    n: taus.length,
  };
}
