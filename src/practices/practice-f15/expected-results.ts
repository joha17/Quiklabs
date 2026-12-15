/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (su tensión, su muestra, sus llegadas, sus modos, sus retardos y su envolvente), su
 * incertidumbre y el modo activo, nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia.
 */
import type { F15World, ReadingF15, WaveRun } from '../../simulation/f15-world/types';
import { soundSpeedLinear, waveSpeed } from '../../simulation/models/f15/equations';
import { uMu, uRatio, uSqrtSpeed } from '../../simulation/models/f15/uncertainty';
import { parseNum, type BeatsRow, type Entry, type F15Notebook, type PulseRow, type SoundRow, type StandRow } from './notebook';

export const readingsOfF15 = (w: F15World): ReadingF15[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF15, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF15 = (w: F15World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF15(w: F15World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_TENSION = ['UNSTABLE', 'MOVING', 'NO_ZERO', 'CLIPPED', 'SLACK', 'DRIFT'];
export const BAD_MASS = ['NO_ZERO', 'UNSTABLE'];
export const BAD_RULER = ['PARALLAX'];
/** Llegadas: lo que deforma el pulso, cambia el ensayo o deja el tiempo sin origen. */
export const BAD_ARRIVAL = [
  'UNPLUGGED', 'LOW_RATE', 'NO_TRIGGER', 'CLIPPED', 'OCCLUDED', 'SLACK', 'T_CHANGED', 'RESIDUAL', 'DRIFT', 'CONFIG_CHANGED', 'NEAR_SOURCE', 'OUTSIDE_TUBE', 'TUBE_CLOSED', 'SENSOR_MOVED',
];
export const BAD_AMPLITUDE = ['UNPLUGGED', 'CLIPPED', 'OCCLUDED', 'TILTED', 'UNCALIBRATED', 'POST_IMPACT', 'SLACK', 'T_CHANGED', 'DRIFT', 'CONFIG_CHANGED', 'FREQ_CHANGED', 'SENSOR_MOVED', 'TRANSIENT'];
export const BAD_TEMPERATURE = ['UNPLUGGED', 'UNSTABLE'];
export const BAD_FREQUENCY = ['UNPLUGGED', 'CLIPPED', 'ALIASED', 'CONFIG_CHANGED', 'BEATS'];
export const BAD_ENVELOPE = ['UNPLUGGED', 'CLIPPED', 'ALIASED', 'CONFIG_CHANGED', 'NO_BEATS', 'ONE_SOURCE'];

const valid = (w: F15World, kind: ReadingF15['kind'], flags: string[]) => readingsOfF15(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validTensions = (w: F15World) => valid(w, 'tension', BAD_TENSION);
export const validMasses = (w: F15World) => valid(w, 'mass', BAD_MASS);
export const validRulers = (w: F15World, target?: string) => valid(w, 'ruler', BAD_RULER).filter((r) => !target || r.target === target);
export const validArrivals = (w: F15World) => valid(w, 'arrival', BAD_ARRIVAL);
export const validAmplitudes = (w: F15World) => valid(w, 'amplitude', BAD_AMPLITUDE);
export const validTemperatures = (w: F15World) => valid(w, 'temperature', BAD_TEMPERATURE);
export const validFrequencies = (w: F15World) => valid(w, 'frequency', BAD_FREQUENCY);
export const validEnvelopes = (w: F15World) => valid(w, 'envelope', BAD_ENVELOPE);

export const runOfF15 = (w: F15World, r: ReadingF15 | null): WaveRun | null => (r && r.run !== undefined ? (w.runs[r.run] ?? null) : null);

/** Registros de pulso con llegada a los dos sensores y un reflejo (índice ≥ 2), todo válido. */
export function pulseRunsF15(w: F15World): number[] {
  const by = new Map<number, ReadingF15[]>();
  for (const r of validArrivals(w)) {
    if (r.target !== 'string' || r.run === undefined) continue;
    by.set(r.run, [...(by.get(r.run) ?? []), r]);
  }
  return [...by.entries()]
    .filter(([, rs]) => rs.some((r) => r.channel === 's1' && r.index === 1) && rs.some((r) => r.channel === 's2' && r.index === 1) && rs.some((r) => (r.index ?? 0) >= 2))
    .map(([id]) => id);
}

/** Frecuencias distintas (0,5 Hz) con una amplitud estacionaria válida de al menos 1 mm (modo resonante). */
export function modeSetF15(w: F15World): number[] {
  const set = new Set<number>();
  for (const r of validAmplitudes(w)) if (r.value >= 1 && r.setup?.freqHz) set.add(Math.round(r.setup.freqHz * 2));
  return [...set].map((k) => k / 2);
}

/** Pares de llegadas del clic (micrófono a ≥ 30 cm de distancia entre sí) a la misma temperatura (±0,5 °C). */
export function soundPairsF15(w: F15World): Array<{ airC: number; a: ReadingF15; b: ReadingF15 }> {
  const arr = validArrivals(w).filter((r) => r.target === 'tube' && r.index === 1);
  const out: Array<{ airC: number; a: ReadingF15; b: ReadingF15 }> = [];
  for (let i = 0; i < arr.length; i++) {
    for (let j = i + 1; j < arr.length; j++) {
      const a = arr[i].setup;
      const b = arr[j].setup;
      if (!a || !b || Math.abs((a.airC ?? 0) - (b.airC ?? 0)) > 0.5 || Math.abs((a.micCm ?? 0) - (b.micCm ?? 0)) < 30 || a.speakerCm !== b.speakerCm) continue;
      out.push({ airC: a.airC ?? NaN, a: arr[i], b: arr[j] });
    }
  }
  return out;
}

/** Temperaturas distintas (≥ 3 °C) con par de llegadas válido y una lectura de termómetro estable. */
export function soundTempsF15(w: F15World): number[] {
  const temps = validTemperatures(w).map((r) => r.value);
  const out: number[] = [];
  for (const p of soundPairsF15(w)) {
    if (!temps.some((t) => Math.abs(t - p.airC) < 1.5)) continue;
    if (!out.some((t) => Math.abs(t - p.airC) < 3)) out.push(p.airC);
  }
  return out;
}

/** Diapasones medidos solos y registros de los dos con al menos dos máximos de la envolvente. */
export function beatsSetF15(w: F15World) {
  const fr = validFrequencies(w);
  const env = new Map<number, number>();
  for (const r of validEnvelopes(w)) if (r.run !== undefined) env.set(r.run, (env.get(r.run) ?? 0) + 1);
  return { fork1: fr.some((r) => r.target === 'fork1'), fork2: fr.some((r) => r.target === 'fork2'), envelope: [...env.values()].some((n) => n >= 2) };
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F15World, id: string | null, kind: ReadingF15['kind']) => {
  const r = rdF15(w, id);
  return r && r.kind === kind ? r : null;
};

/** Montaje: largo de la muestra (m) y del tubo (m) escritos. */
export const setupF15 = (w: F15World, nb: F15Notebook) => ({ ell: cellValueF15(w, nb.setup.ell), tubeL: cellValueF15(w, nb.setup.tubeL) });

/** μ = m/ℓ, v = √(T/μ) y f₁ = v/2L predichas con las lecturas de la calibración. */
export function expectedCalibF15(w: F15World, nb: F15Notebook) {
  const p = w.params;
  const c = nb.calib;
  const t = rv(w, c.tId, 'tension');
  const m = rv(w, c.mId, 'mass');
  const l = rv(w, c.lId, 'ruler');
  const { ell } = setupF15(w, nb);
  const T = t ? t.value : NaN;
  const mG = m ? m.value : NaN;
  const L = l ? l.value / 100 : NaN;
  const mu = Number.isFinite(mG) && ell > 0 ? mG / 1000 / ell : NaN;
  const v = waveSpeed(T, mu);
  const uM = uMu(mu, mG, p.uB.massG, ell, 0.0005);
  return {
    T, mG, L, mu, v, f1: v / (2 * L), uMu: uM, uV: uSqrtSpeed(v, T, p.uB.dynN, mu, uM),
    /** Variante: la μ nominal de la otra cuerda (no medida). */
    muOther: m?.setup?.stringType === 'B' ? p.muA : p.muB,
    type: m?.setup?.stringType ?? t?.setup?.stringType ?? null,
  };
}

/** Rapidez del pulso entre los dos sensores, polaridad del reflejo y si todo es del mismo registro. */
export function expectedPulseF15(w: F15World, row: PulseRow) {
  const p = w.params;
  const x1 = rv(w, row.x1Id, 'ruler');
  const x2 = rv(w, row.x2Id, 'ruler');
  const a = rv(w, row.aId, 'arrival');
  const b = rv(w, row.bId, 'arrival');
  const r = rv(w, row.rId, 'arrival');
  const dt = a && b ? b.value - a.value : NaN;
  const dx = x1 && x2 ? (x2.value - x1.value) / 100 : NaN;
  const v = dx / dt;
  const run = runOfF15(w, a);
  const ut = run ? Math.SQRT2 / (run.rateHz * Math.sqrt(12)) : NaN;
  const sign = a && r ? (r.aux ?? 0) * (a.aux ?? 0) : 0;
  return {
    dt, dx, v, uV: uRatio(v, dx, Math.SQRT2 * p.uB.rulerCm / 100, dt, ut),
    reflection: sign < 0 ? 'inverted' : sign > 0 ? 'upright' : '',
    sameRun: !!a && !!b && a.run === b.run && (!r || r.run === a.run),
    /** Las posiciones de la regla corresponden a los sensores del registro. */
    samePlace: !!a && !!x1 && !!x2 && Math.abs(x1.value - (a.setup?.s1Cm ?? NaN)) < 1 && Math.abs(x2.value - (a.setup?.s2Cm ?? NaN)) < 1,
    channelsOk: !!a && !!b && a.channel === 's1' && b.channel === 's2',
  };
}

/** Modo de una fila: n según f/f₁ predicha, λ = 2L/n (fijo) o 4L/(2n − 1) (libre) y v = λ f. */
export function expectedStandF15(w: F15World, nb: F15Notebook, row: StandRow) {
  const cal = expectedCalibF15(w, nb);
  const f = rv(w, row.fId, 'drive');
  const a = rv(w, row.aId, 'amplitude');
  const b = rv(w, row.bId, 'amplitude');
  const free = a?.setup?.farEnd === 'free';
  const fr = f ? f.value : NaN;
  const L = Number.isFinite(cal.L) ? cal.L : w.params.L;
  const ratio = fr / cal.f1;
  const n = free ? Math.round((ratio + 1) / 2) : Math.round(ratio);
  const lambda = n >= 1 ? (free ? (4 * L) / (2 * n - 1) : (2 * L) / n) : NaN;
  return {
    f: fr, n, lambda, v: lambda * fr, lambdaHalf: lambda / 2, A: a ? a.value : NaN, B: b ? b.value : NaN,
    /** Vientre y nodo del mismo registro, con la frecuencia del generador de ese registro. */
    sameRun: !!a && !!b && a.run === b.run && (!f || Math.abs((a.setup?.freqHz ?? NaN) - fr) < 0.05),
    gain: a && b ? a.value / Math.max(b.value, 0.01) : NaN,
  };
}

/** c de una fila del tubo, c predicha por la temperatura leída y coherencia de la fila. */
export function expectedSoundF15(w: F15World, row: SoundRow) {
  const p = w.params;
  const T = rv(w, row.tempId, 'temperature');
  const d1 = rv(w, row.d1Id, 'ruler');
  const d2 = rv(w, row.d2Id, 'ruler');
  const t1 = rv(w, row.t1Id, 'arrival');
  const t2 = rv(w, row.t2Id, 'arrival');
  const dd = d1 && d2 ? (d2.value - d1.value) / 100 : NaN;
  const dt = t1 && t2 ? t2.value - t1.value : NaN;
  const c = dd / dt;
  const run = runOfF15(w, t1);
  const ut = run ? Math.SQRT2 / (run.rateHz * Math.sqrt(12)) : NaN;
  const tc = T ? T.value : NaN;
  const air = [t1?.setup?.airC, t2?.setup?.airC].filter((x): x is number => Number.isFinite(x));
  return {
    T: tc, c, dd, dt, cPred: soundSpeedLinear(tc), cPred20: soundSpeedLinear(20), uC: uRatio(c, dd, Math.SQRT2 * p.uB.rulerCm / 100, dt, ut),
    sameSetup: !!t1 && !!t2 && t1.run !== t2.run && Math.abs((t1.setup?.airC ?? 0) - (t2.setup?.airC ?? 0)) <= 0.5 && (!T || air.every((x) => Math.abs(x - tc) < 1.5))
      && (!d1 || Math.abs(d1.value - (t1.setup?.micCm ?? NaN)) < 1) && (!d2 || Math.abs(d2.value - (t2.setup?.micCm ?? NaN)) < 1),
    speakerMoved: !!t1 && !!t2 && t1.setup?.speakerCm !== t2.setup?.speakerCm,
  };
}

/** f_p de dos máximos de la envolvente, diferencia y suma de las frecuencias medidas, cociente de energía. */
export function expectedBeatsF15(w: F15World, row: BeatsRow) {
  const f1 = rv(w, row.f1Id, 'frequency');
  const f2 = rv(w, row.f2Id, 'frequency');
  const a = rv(w, row.aId, 'envelope');
  const b = rv(w, row.bId, 'envelope');
  const N = a && b ? (b.index ?? 0) - (a.index ?? 0) : NaN;
  const dt = a && b ? b.value - a.value : NaN;
  const fBeat = N / dt;
  const ue = a ? a.uncertainty : NaN;
  return {
    N, dt, fBeat, uF: Math.abs(fBeat) * (Math.SQRT2 * ue) / Math.abs(dt), diff: f1 && f2 ? Math.abs(f1.value - f2.value) : NaN, sum: f1 && f2 ? f1.value + f2.value : NaN,
    eRatio: a && b ? ((b.aux ?? NaN) / (a.aux ?? NaN)) ** 2 : NaN,
    sameRun: !!a && !!b && a.run === b.run,
  };
}

/** μ, v del pulso, v media de los modos, c ambiente, dc/dT, fundamental del tubo tapado, f_p y cociente de energía. */
export function expectedCalcF15(w: F15World, nb: F15Notebook) {
  const cal = expectedCalibF15(w, nb);
  const pu = expectedPulseF15(w, nb.pulse);
  const st = nb.standRows.map((r) => expectedStandF15(w, nb, r)).filter((e) => Number.isFinite(e.v));
  const s1 = expectedSoundF15(w, nb.soundRows[0]);
  const s2 = expectedSoundF15(w, nb.soundRows[1]);
  const be = expectedBeatsF15(w, nb.beats);
  const { tubeL } = setupF15(w, nb);
  return {
    mu: cal.mu, uMu: cal.uMu, v: pu.v, uV: pu.uV, vPred: cal.v, uVPred: cal.uV, vStand: st.length ? st.reduce((s, e) => s + e.v, 0) / st.length : NaN, nStand: st.length,
    c: s1.c, uC: s1.uC, dcdT: (s2.c - s1.c) / (s2.T - s1.T), fTube: s1.c / (4 * tubeL), fTubeOpen: s1.c / (2 * tubeL),
    fBeat: be.fBeat, uFBeat: be.uF, eRatio: be.eRatio, muOther: cal.muOther,
  };
}
