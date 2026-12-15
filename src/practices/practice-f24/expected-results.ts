/**
 * Resultados que corresponden a las lecturas REALES del intento (§8, interpretación): la libreta se corrige con los
 * datos del propio estudiante (sus rpm, sus capturas, sus pares y sus potencias), su incertidumbre y el modo activo,
 * nunca contra la tabla ideal. También selecciona qué lecturas cuentan como evidencia de cada etapa.
 */
import type { F24World, ReadingF24 } from '../../simulation/f24-world/types';
import { emfPeak, linearFit, omegaFromRpm, terminalVoltage } from '../../simulation/models/f24/equations';
import { uQuotient } from '../../simulation/models/f24/uncertainty';
import { parseNum, type CompareRow, type Entry, type EnergyRow, type F24Notebook, type LoadRow, type SpeedRow } from './notebook';

export const readingsOfF24 = (w: F24World): ReadingF24[] => w.readingOrder.map((id) => w.readings[id]);
const bad = (r: ReadingF24, flags: string[]) => r.qualityFlags.some((f) => flags.includes(f));
export const rdF24 = (w: F24World, id: string | null) => (id ? (w.readings[id] ?? null) : null);

/** Valor de una celda: el de la lectura importada si la hay; si no, lo escrito. */
export function cellValueF24(w: F24World, e: Entry): number {
  if (e.readingId && w.readings[e.readingId]) return w.readings[e.readingId].value;
  return parseNum(e.value);
}

// ─────────────────────────── Selección de lecturas ───────────────────────────

export const BAD_VOLT = ['NO_POWER', 'UNPLUGGED', 'RANGE_CHANGED', 'UNSTABLE', 'NO_CONTACT', 'TRIPPED', 'INTERMITTENT', 'DC_MODE', 'OVERLOAD'];
/** UNCALIBRATED (S12) no invalida: el tacómetro sin certificado se contrasta con la frecuencia del analizador (F24-10). */
export const BAD_SPEED = ['NO_POWER', 'UNSTABLE'];
/** Banderas de captura que invalidan cualquier magnitud que afecten (ya filtradas por magnitud en el mundo). */
export const BAD_RUN = [
  'TRANSIENT', 'CLIPPED', 'CONFIG_CHANGED', 'NO_CONTACT', 'INTERMITTENT', 'NO_ROTATION', 'TRIPPED', 'UNZEROED', 'OPEN_CIRCUIT', 'UNPLUGGED', 'PROBE_INVERTED', 'NEGATIVE',
];

const valid = (w: F24World, kind: ReadingF24['kind'], flags: string[]) => readingsOfF24(w).filter((r) => r.kind === kind && Number.isFinite(r.value) && r.valid !== false && !bad(r, flags));
export const validRms = (w: F24World) => valid(w, 'vrms', BAD_VOLT);
export const validSpeeds = (w: F24World) => valid(w, 'speed', BAD_SPEED);
export const validPeaks = (w: F24World) => valid(w, 'peak', BAD_RUN).filter((r) => !r.setup?.flipped);
export const validFreqs = (w: F24World) => valid(w, 'freq', BAD_RUN);
export const validTorques = (w: F24World) => valid(w, 'torque', BAD_RUN);
export const validPin = (w: F24World) => valid(w, 'pin', BAD_RUN);
export const validPout = (w: F24World) => valid(w, 'pout', BAD_RUN);
export const validCurrents = (w: F24World) => valid(w, 'current', BAD_RUN);

/** Montaje de referencia de la etapa 3: rotor de 100 vueltas, entrehierro angosto, circuito abierto, polaridad correcta. */
const isBase = (r: ReadingF24) => r.setup?.n === 100 && !r.setup.gapWide && !r.setup.closed && !r.setup.flipped;

/** Rapideces distintas (≥ 0,8 Hz) con pico y frecuencia válidos de la misma captura abierta y una lectura de rpm cercana. */
export function speedSetF24(w: F24World): number[] {
  const fr = validFreqs(w).filter(isBase);
  const sp = validSpeeds(w).filter(isBase);
  const out: number[] = [];
  for (const p of validPeaks(w).filter(isBase)) {
    const f = fr.find((x) => x.run === p.run);
    if (!f) continue;
    if (!sp.some((s) => Math.abs(s.value / 60 - f.value) <= 0.05 * f.value)) continue;
    if (!out.some((x) => Math.abs(x - f.value) < 0.8)) out.push(f.value);
  }
  return out.sort((a, b) => a - b);
}

/** Comparaciones: pico válido con otro rotor, con el entrehierro ancho, y par con carga mayor que sin carga a igual rapidez. */
export function compareSetF24(w: F24World) {
  const peaks = validPeaks(w).filter((r) => !r.setup?.closed);
  const tq = validTorques(w);
  const open = tq.filter((r) => !r.setup?.closed);
  const loaded = tq.filter((r) => r.setup?.closed);
  const opposition = loaded.some((l) => open.some((o) => {
    const wl = Math.abs(l.aux ?? NaN);
    const wo = Math.abs(o.aux ?? NaN);
    return o.setup?.n === l.setup?.n && o.setup?.gapWide === l.setup?.gapWide && Math.abs(wl - wo) <= 0.05 * wo && l.value - o.value > 2 * Math.hypot(l.uncertainty, o.uncertainty);
  }));
  return {
    otherN: peaks.some((r) => r.setup?.n !== 100 && !r.setup?.gapWide),
    wide: peaks.some((r) => r.setup?.n === 100 && r.setup.gapWide),
    opposition,
  };
}

/** Capturas con carga con P_entrada y P_salida válidas (ambas positivas). */
export function energyRunsF24(w: F24World): number[] {
  const out = validPout(w).filter((r) => r.setup?.closed && r.value > 0);
  const pin = validPin(w).filter((r) => r.value > 0);
  return [...new Set(out.filter((o) => pin.some((p) => p.run === o.run)).map((o) => o.run as number))];
}

// ─────────────────────────── Valores esperados ───────────────────────────

const rv = (w: F24World, id: string | null, kind: ReadingF24['kind'] | ReadingF24['kind'][]) => {
  const r = rdF24(w, id);
  const ks = Array.isArray(kind) ? kind : [kind];
  return r && ks.includes(r.kind) ? r : null;
};
const fin = (x: number, d: number) => (Number.isFinite(x) ? x : d);

/** Montaje escrito: N, A (m²), B (T), R de la bobina y de la carga (Ω); por omisión, lo rotulado. */
export function setupF24(w: F24World, nb: F24Notebook) {
  const p = w.params;
  return {
    n: fin(cellValueF24(w, nb.setup.n), 100),
    area: fin(cellValueF24(w, nb.setup.area), p.areaM2),
    b: fin(cellValueF24(w, nb.setup.b), p.bNarrow),
    rc: fin(cellValueF24(w, nb.setup.rc), 100 * p.rPerTurn),
    rl: fin(cellValueF24(w, nb.setup.rl), (p.loads[3] as number) ?? 10),
  };
}

/** Mismo montaje (rotor, entrehierro, polaridad, circuito y rapidez de la manivela) en todas las lecturas dadas. */
function sameSetup(rs: Array<ReadingF24 | null>): boolean {
  const xs = rs.filter((r): r is ReadingF24 => !!r);
  if (xs.length < 2) return true;
  const s0 = xs[0].setup ?? {};
  return xs.every((r) => {
    const s = r.setup ?? {};
    return s.n === s0.n && s.gapWide === s0.gapWide && s.flipped === s0.flipped && s.closed === s0.closed && (s.loadOhm ?? null) === (s0.loadOhm ?? null) && s.rps === s0.rps;
  });
}

/** Fila de rapidez: ω (rad/s) desde las rpm, fem predicha N·B·A·ω, pico medido, V_rms y su cociente. */
export function expectedSpeedF24(w: F24World, nb: F24Notebook, row: SpeedRow) {
  const s = setupF24(w, nb);
  const t = rv(w, row.tachId, 'speed');
  const f = rv(w, row.freqId, 'freq');
  const pk = rv(w, row.peakId, 'peak');
  const rm = rv(w, row.rmsId, 'vrms');
  const rpm = t ? t.value : NaN;
  const omega = omegaFromRpm(rpm);
  const peak = pk ? pk.value : NaN;
  const rms = rm ? rm.value : NaN;
  return {
    rpm, omega, hz: f ? f.value : NaN, peak, rms, ratio: rms / peak, epsPred: emfPeak(s.n, s.b, s.area, omega),
    /** ω con otras escalas (errores de conversión). */
    omegaRpmAsRad: rpm, omegaNo60: rpm * 2 * Math.PI, omegaNo2pi: rpm / 60,
    sameSetup: sameSetup([t, f, pk, rm]) && (!f || !pk || f.run === pk.run),
    readings: [t, f, pk, rm],
  };
}

/** Fila de comparación: fem predicha con N y B escritos y la ω de las rpm, frente al pico medido. */
export function expectedCompareF24(w: F24World, nb: F24Notebook, row: CompareRow) {
  const s = setupF24(w, nb);
  const t = rv(w, row.tachId, 'speed');
  const pk = rv(w, row.peakId, 'peak');
  const omega = omegaFromRpm(t ? t.value : NaN);
  const n = parseNum(row.n);
  const b = parseNum(row.b);
  return {
    omega, peak: pk ? pk.value : NaN, epsPred: emfPeak(n, b, s.area, omega), n: pk?.setup?.n ?? NaN, gapWide: !!pk?.setup?.gapWide,
    bLabel: pk?.setup?.gapWide ? w.params.bWide : w.params.bNarrow, sameSetup: sameSetup([t, pk]), readings: [t, pk],
  };
}

/** Carga: tensión en bornes predicha V_abierta·R_L/(R_L + R_bobina) y diferencia de par con carga − sin carga. */
export function expectedLoadF24(w: F24World, nb: F24Notebook, row: LoadRow) {
  const s = setupF24(w, nb);
  const t = rv(w, row.tachId, 'speed');
  const po = rv(w, row.peakOpenId, 'peak');
  const pl = rv(w, row.peakLoadId, 'peak');
  const to = rv(w, row.tauOpenId, 'torque');
  const tl = rv(w, row.tauLoadId, 'torque');
  const vOpen = po ? po.value : NaN;
  const rl = pl?.setup?.loadOhm ?? s.rl;
  const near = (a: ReadingF24 | null, b: ReadingF24 | null) => !a || !b || Math.abs(Math.abs(a.aux ?? 0) - Math.abs(b.aux ?? 0)) <= 0.05 * Math.max(Math.abs(b.aux ?? 0), 1);
  return {
    vOpen, vLoad: pl ? pl.value : NaN, vPred: terminalVoltage(vOpen, s.rc, rl), dTau: tl && to ? tl.value - to.value : NaN,
    openIsOpen: (!po || !po.setup?.closed) && (!to || !to.setup?.closed),
    /** La «tensión con carga» importada es en realidad de una captura a circuito abierto (F24-E39). */
    loadIsOpen: !!pl && !pl.setup?.closed,
    loadedIsLoaded: (!pl || !!pl.setup?.closed) && (!tl || !!tl.setup?.closed),
    sameSpeed: near(po, pl) && near(to, tl) && near(po, to),
    sameRotor: [po, pl, to, tl].filter(Boolean).every((r) => r!.setup?.n === (po ?? pl ?? to ?? tl)!.setup?.n && r!.setup?.gapWide === (po ?? pl ?? to ?? tl)!.setup?.gapWide),
    readings: [t, po, pl, to, tl],
  };
}

/** Balance: P_cobre = I²·R_bobina, P_rozamiento = P_entrada − P_salida − P_cobre y η = P_salida/P_entrada. */
export function expectedEnergyF24(w: F24World, nb: F24Notebook, row: EnergyRow) {
  const s = setupF24(w, nb);
  const pi = rv(w, row.pinId, 'pin');
  const po = rv(w, row.poutId, 'pout');
  const ir = rv(w, row.irmsId, 'current');
  const t = rv(w, row.tachId, 'speed');
  const pin = pi ? pi.value : NaN;
  const pout = po ? po.value : NaN;
  const irms = ir ? ir.value : NaN;
  const pcu = irms * irms * s.rc;
  const eta = pout / pin;
  return {
    pin, pout, irms, pcu, pfric: pin - pout - pcu, eta, etaNoFriction: pout / (pout + pcu),
    uEta: uQuotient(eta, pout, po?.uncertainty ?? NaN, pin, pi?.uncertainty ?? NaN),
    sameRun: !!pi && !!po && pi.run === po.run && (!ir || ir.run === po.run) && sameSetup([pi, po, ir, t]),
    readings: [pi, po, ir, t],
  };
}

/** k = N·B·A escrito, pendiente de V_pico(ω) de las filas, V_rms/V_pico medio, eficiencia y pérdida por rozamiento. */
export function expectedCalcF24(w: F24World, nb: F24Notebook) {
  const p = w.params;
  const s = setupF24(w, nb);
  const rows = nb.speedRows.map((r) => expectedSpeedF24(w, nb, r)).filter((e) => Number.isFinite(e.omega) && Number.isFinite(e.peak));
  const fit = linearFit(rows.map((e) => e.omega), rows.map((e) => e.peak));
  // Recta por el origen (V_pico = k·ω) con su u, que es el modelo: menos sensible a pocos puntos.
  const sxx = rows.reduce((a, e) => a + e.omega * e.omega, 0);
  const sxy = rows.reduce((a, e) => a + e.omega * e.peak, 0);
  const slope0 = rows.length ? sxy / sxx : NaN;
  const res = rows.map((e) => e.peak - slope0 * e.omega);
  const uSlope0 = rows.length >= 2 ? Math.sqrt(res.reduce((a, r) => a + r * r, 0) / (rows.length - 1) / sxx) : NaN;
  const ratios = nb.speedRows.map((r) => expectedSpeedF24(w, nb, r).ratio).filter(Number.isFinite);
  const en = expectedEnergyF24(w, nb, nb.energyRow);
  const k = s.n * s.b * s.area;
  return {
    k, uK: k * Math.hypot(p.bSpread / Math.sqrt(3), 0.01), slope: slope0, uSlope: Math.max(uSlope0, 0), slopeFree: fit?.b ?? NaN, nRows: rows.length,
    ratio: ratios.length ? ratios.reduce((a, x) => a + x, 0) / ratios.length : NaN, eta: en.eta, uEta: en.uEta, pfric: en.pfric, etaNoFriction: en.etaNoFriction,
  };
}
