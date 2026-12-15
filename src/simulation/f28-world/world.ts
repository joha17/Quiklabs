/**
 * Mundo de F28 — espectro solar e intensidad de luz. Paso fijo determinista de 0,05 s (§6); la escena solo dibuja este
 * estado y envía hechos geométricos.
 *
 * - Espectrómetro de red: la rendija (ancho w) se proyecta con el colimador; la red de paso d, girada α respecto del haz,
 *   envía cada λ al ángulo θ con d(sen(θ − α) + sen α) = mλ (órdenes −3…3). El detector del brazo integra lo que cae en
 *   su rendija: picos gaussianos de ancho √(w² + w_det²)/(2,355 f) para las líneas del Hg y, con la fibra del simulador
 *   solar, el continuo sintético con sus líneas de Fraunhofer ensanchadas por el instrumento. Los órdenes se superponen
 *   cuando corresponde (λ₁ = 2λ₂ en el mismo ángulo). Cuentas = ganancia × señal + oscuridad + ruido, recortadas a 4095.
 * - Codificador del brazo con corrimiento de fábrica: el cero se fija donde esté el brazo al pulsar (si no es el máximo
 *   del orden 0, todas las lecturas quedan corridas).
 * - Riel: lámpara de filamento (T y potencia desde la tensión, con su inercia térmica) como fuente puntual isótropa
 *   E = P/(4πr²), o panel difusor (disco lambertiano, E = I₀/(r² + a²)); sensor con respuesta coseno; luz ambiente de la
 *   sala; polarizadores reales (k₁, k₂) y filtros con T(λ) integrados con V(λ) (luxómetro) o en potencia (radiómetro).
 */
import type { F28Command, F28DispatchResult, PpeItem } from './commands';
import type {
  F28Object, F28Params, F28Setup, F28World, OpticalBudget, Pose, PolarizerState, RailSeat, ReadingF28,
} from './types';
import { hashRandom } from '../core/rng';
import { bumpF28, emitF28, errF28, flagF28, gaussF28, rearmErrF28 } from './events';
import { conservedTotalsF28, totalMassF28, budgetResidualF28 } from './conservation';
import { GEOF28, sensorLimits } from './geometry';
import { quantizeReading } from '../instruments/force-sensor';
import { gratingAngle, gratingLambda } from '../models/f28/equations';
import {
  FRAUNHOFER, HG_LINES, blackbodyEfficacy, filterRadiantT, filterVisualT, lineGroup, siliconResponse, solarRelative, type FilterColor,
} from '../models/f28/spectra';

export { emitF28, latchF28, rearmF28, bumpF28, flagF28, errF28 } from './events';
export { conservedTotalsF28, totalMassF28, budgetResidualF28 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const G = GEOF28;
const quant = quantizeReading;

/** Muestras máximas del barrido del detector. */
const MAX_SCAN = 600;
/** Respuesta del silicio en la verde del Hg y a 550 nm (normalizaciones). */
const R546 = siliconResponse(546.074);
const R550 = siliconResponse(550);
/** Temperatura de un filamento frío (K). */
const COLD_K = 300;
/** Elementos ópticos movibles a mano. */
const OPTICS = ['pol1', 'pol2', 'filter01'] as const;
type OpticId = (typeof OPTICS)[number];

/** Escenarios docentes (§10). */
export const SF28 = {
  NOMINAL: 'F28-S01_nominal_calibrated',
  ZERO_SHIFT: 'F28-S02_zero_shift',
  SHORT_RANGE: 'F28-S03_reduced_range',
  TOL_LIMIT: 'F28-S04_tolerance_limit',
  SENSOR_DELAY: 'F28-S05_sensor_delay',
  HEAD_REVERSED: 'F28-S06_head_reversed',
  MISALIGNED: 'F28-S07_misaligned_grating',
  OTHER_GRATING: 'F28-S08_other_grating',
  IDEAL: 'F28-S09_ideal_documented',
  LOSSES: 'F28-S10_calibrated_losses',
  INTERRUPTED: 'F28-S11_interrupted_resume',
  UNCERTIFIED: 'F28-S12_uncertified_instrument',
} as const;

export interface F28WorldSpec {
  objects: F28Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF28World(spec: F28WorldSpec, seed: number, params: F28Params): F28World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F28Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const sign = (k: string) => (h(k) > 0 ? 1 : -1);
  const p: F28Params = structuredClone(params);
  if (has(SF28.IDEAL)) {
    p.noiseFactor = 0;
    p.det = { ...p.det, noise: 0, dark: 0 };
    p.lux = { ...p.lux, noiseRel: 0, offsetLx: 0, offsetW: 0 };
    p.ambient = { ...p.ambient, offLx: 0, offW: 0 };
    p.enc = { ...p.enc, offsetDeg: 0 };
  }
  if (has(SF28.ZERO_SHIFT)) {
    p.enc = { ...p.enc, offsetDeg: 2 };
    p.lux = { ...p.lux, offsetLx: 5, offsetW: 0.2 };
  }
  if (has(SF28.SHORT_RANGE)) p.lux = { ...p.lux, ranges: p.lux.ranges.slice(0, 2), res: p.lux.res.slice(0, 2) };
  if (has(SF28.SENSOR_DELAY)) p.lux = { ...p.lux, settleS: 3, moveS: 1.5 };
  if (has(SF28.OTHER_GRATING)) p.linesPerMm = 500;
  if (has(SF28.LOSSES)) {
    p.pol = { ...p.pol, k1: 0.72, k2: 0.03 };
    p.filterPeak = 0.85;
  }
  if (has(SF28.UNCERTIFIED)) {
    p.pitchSpread = 0.02;
    for (const k of Object.keys(p.calibration)) p.calibration[k] = 'pending';
  }
  const realistic = p.scientificMode === 'REALISTIC';
  const d0 = 1e-3 / p.linesPerMm;
  const d = realistic || has(SF28.UNCERTIFIED) ? d0 * (1 + 2 * p.pitchSpread * h('pitch')) : d0;
  const nominal = has(SF28.NOMINAL);
  const encOffset = r3(sign('enc') * p.enc.offsetDeg * (realistic ? 0.8 + 0.4 * (h('encm') + 0.5) : 1));
  const tableDeg = has(SF28.MISALIGNED) ? 4 : has(SF28.TOL_LIMIT) ? 0.45 : 0;
  const interrupted = has(SF28.INTERRUPTED);
  const w: F28World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    spectro: {
      source: interrupted ? 'hg' : null, slitUm: 100, shutter: false, armDeg: 0, tableDeg, tableLocked: true, d: r6(d * 1e9) / 1e9,
      encOffset, encZeroed: nominal, encZero: nominal ? encOffset : 0, power: false, plugged: true, gain: 1, darkZeroed: nominal,
      darkCounts: realistic ? r2(p.det.dark * (0.8 + 0.4 * (h('dark') + 0.5))) : p.det.dark, settleUntil: 0, moves: 0, scan: [],
    },
    hg: { on: interrupted, warm: interrupted ? 1 : 0, seated: interrupted },
    solar: { shutter: false, profile: 'AM0', fiberSeated: false, lampOn: false },
    rail: {
      source: 'bulb', supplyOn: interrupted, volts: interrupted ? 6 : 0, filamentK: COLD_K, panelOut: 0, changedT: 0, sensorCm: 50,
      headDeg: has(SF28.HEAD_REVERSED) ? 180 : 0, movedT: -10, roomLights: true,
    },
    lux: {
      power: false, plugged: true, mode: 'lux', rangeIdx: 1, zeroed: nominal,
      offsetLx: nominal ? 0 : realistic ? r2(sign('lx') * p.lux.offsetLx * (0.7 + 0.6 * (h('lxm') + 0.5))) : p.lux.offsetLx,
      offsetW: nominal ? 0 : realistic ? r3(p.lux.offsetW * (0.7 + 0.6 * (h('wm') + 0.5))) : p.lux.offsetW, capOn: false, settleUntil: 0,
    },
    pols: { pol1: { seat: null, deg: 0, damaged: false }, pol2: { seat: null, deg: 0, damaged: false } },
    filter: { seat: null, color: 'green', damaged: false },
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    budget: { incident: 0, transmitted: 0, lost: 0 },
    initialTotals: { massKg: 0 },
  };
  if (interrupted) w.rail.filamentK = bulbTargetK(w);
  w.initialTotals = { massKg: totalMassF28(w) };
  return w;
}

// ─────────────────────────── Consultas: espectrómetro ───────────────────────────

/** Ancho gaussiano del instrumento en ángulo (rad): rendija y rendija del detector proyectadas por el colimador. */
export function sigmaThetaF28(w: F28World): number {
  const p = w.params;
  return Math.hypot(w.spectro.slitUm, p.detSlitUm) * 1e-6 / (2.355 * p.focalM);
}

const orderEff = (w: F28World, m: number) => w.params.orderEff[Math.min(3, Math.abs(m))] ?? 0;

/** La rendija recibe la luz de la lámpara de Hg. */
const hgLit = (w: F28World) => w.spectro.source === 'hg' && w.hg.seated && w.hg.on && !w.spectro.shutter;
/** La rendija recibe la luz del simulador solar por la fibra. */
const solarLit = (w: F28World) => w.spectro.source === 'fiber' && w.solar.fiberSeated && w.solar.lampOn && w.solar.shutter && !w.spectro.shutter;

/** Señal verdadera del detector (cuentas con ganancia 1, sin oscuridad ni ruido) con el brazo a `armDeg` (°). */
export function spectroSignalTrueF28(w: F28World, armDeg: number = w.spectro.armDeg): number {
  const sp = w.spectro;
  const p = w.params;
  const sth = sigmaThetaF28(w);
  const sdeg = sth / DEG;
  const peakK = Math.min(sp.slitUm, p.detSlitUm) / p.detSlitUm;
  let s = 0;
  if (hgLit(w)) {
    const a = p.det.hgCounts * w.hg.warm * peakK;
    let total = 0;
    for (const ln of HG_LINES) {
      const rr = siliconResponse(ln.nm) / R546;
      total += ln.k * rr;
      for (const m of [-3, -2, -1, 1, 2, 3]) {
        const th = gratingAngle(ln.nm * 1e-9, sp.d, m, sp.tableDeg);
        if (!Number.isFinite(th)) continue;
        const u = (armDeg - th) / sdeg;
        if (Math.abs(u) < 8) s += a * ln.k * rr * (orderEff(w, m) / orderEff(w, 1)) * Math.exp(-0.5 * u * u);
      }
    }
    const u0 = armDeg / sdeg;
    if (Math.abs(u0) < 8) s += a * total * (orderEff(w, 0) / orderEff(w, 1)) * Math.exp(-0.5 * u0 * u0);
  }
  if (solarLit(w)) {
    const a = p.det.solarCounts * (sp.slitUm / 100);
    for (const m of [-3, -2, -1, 1, 2, 3]) {
      const lam = gratingLambda(armDeg, sp.d, m, sp.tableDeg) * 1e9;
      if (!(lam > 300 && lam < 1100)) continue;
      const sl = (sp.d * Math.cos((armDeg - sp.tableDeg) * DEG) / Math.abs(m)) * sth * 1e9;
      s += a * (orderEff(w, m) / orderEff(w, 1)) * (siliconResponse(lam) / R550) * solarRelative(lam, w.solar.profile, sl);
    }
    const u0 = armDeg / sdeg;
    if (Math.abs(u0) < 8) s += a * 6 * (orderEff(w, 0) / orderEff(w, 1)) * peakK * Math.exp(-0.5 * u0 * u0);
  }
  return s;
}

/** Ángulo que muestra el codificador (°) para el brazo verdadero. */
export function encoderDisplayF28(w: F28World, armDeg: number = w.spectro.armDeg): number {
  const sp = w.spectro;
  const raw = armDeg + sp.encOffset;
  return quant(sp.encZeroed ? raw - sp.encZero : raw, w.params.enc.resDeg);
}

/** Cuentas que muestra el lector (sin ruido), o NaN sin energía o sin cable. */
export function countsDisplayF28(w: F28World, armDeg: number = w.spectro.armDeg): number {
  const sp = w.spectro;
  if (!sp.power || !sp.plugged) return NaN;
  const raw = sp.gain * spectroSignalTrueF28(w, armDeg) + sp.darkCounts;
  const shown = raw - (sp.darkZeroed ? w.evidence.__darkRef ?? sp.darkCounts : 0);
  return Math.round(Math.min(w.params.det.maxCounts, Math.max(-w.params.det.maxCounts, shown)));
}

/** Línea (grupo) y orden en que está centrado el detector, si hay una a menos de 2 σ (solo docente). */
export function lineAtF28(w: F28World, armDeg: number = w.spectro.armDeg): { line: string; order: number } | null {
  const sp = w.spectro;
  const sth = sigmaThetaF28(w);
  let best: { line: string; order: number; u: number } | null = null;
  if (hgLit(w)) {
    for (const ln of HG_LINES) {
      for (const m of [-3, -2, -1, 1, 2, 3]) {
        const th = gratingAngle(ln.nm * 1e-9, sp.d, m, sp.tableDeg);
        if (!Number.isFinite(th)) continue;
        const u = Math.abs(armDeg - th) / (sth / DEG);
        if (u < 2 && (!best || u < best.u)) best = { line: ln.id, order: m, u };
      }
    }
  }
  if (solarLit(w)) {
    for (const m of [-3, -2, -1, 1, 2, 3]) {
      const lam = gratingLambda(armDeg, sp.d, m, sp.tableDeg) * 1e9;
      if (!(lam > 300 && lam < 1100)) continue;
      const sl = (sp.d * Math.cos((armDeg - sp.tableDeg) * DEG) / Math.abs(m)) * sth * 1e9;
      for (const ln of FRAUNHOFER) {
        if (ln.tell && w.solar.profile === 'AM0') continue;
        const u = Math.abs(lam - ln.nm) / Math.hypot(sl, ln.sigma ?? 0.1);
        if (u < 2 && (!best || u < best.u)) best = { line: lineGroup(ln.id), order: m, u };
      }
    }
  }
  return best ? { line: best.line, order: best.order } : null;
}

// ─────────────────────────── Consultas: riel ───────────────────────────

/** La lámpara del riel está energizada (fuente encendida con tensión). */
export const railLampOnF28 = (w: F28World) => w.rail.supplyOn && w.rail.volts > 0.05;

/** Temperatura de régimen del filamento a la tensión actual (K). */
function bulbTargetK(w: F28World): number {
  const b = w.params.bulb;
  if (w.rail.source !== 'bulb' || !railLampOnF28(w)) return COLD_K;
  return Math.max(COLD_K, b.T0 * (w.rail.volts / b.V0) ** 0.42);
}

/** Potencia radiante del filamento (W) a su temperatura actual (por debajo de ~900 K no emite en el visible). */
export function bulbRadiantF28(w: F28World): number {
  const b = w.params.bulb;
  const T = w.rail.filamentK;
  if (T <= 900) return 0;
  const v = b.V0 * (T / b.T0) ** (1 / 0.42);
  return b.radFrac * v * b.I0 * (v / b.V0) ** 0.55;
}

/** Potencia eléctrica entregada por la fuente (W). */
export function supplyPowerF28(w: F28World): number {
  const b = w.params.bulb;
  if (!railLampOnF28(w)) return 0;
  if (w.rail.source === 'panel') return (w.params.panel.I0cd * Math.PI) / w.params.panel.efficacy * (w.rail.volts / b.V0) / 0.35;
  return w.rail.volts * b.I0 * (w.rail.volts / b.V0) ** 0.55;
}

const effCache = new Map<number, number>();
/** Eficacia luminosa de la radiación del filamento a T (lm/W), con caché por kelvin. */
function efficacy(T: number): number {
  const k = Math.round(T);
  let v = effCache.get(k);
  if (v === undefined) {
    v = blackbodyEfficacy(k);
    effCache.set(k, v);
  }
  return v;
}
const fCache = new Map<string, number>();
function filterFactor(color: FilterColor, T: number, peak: number, visual: boolean): number {
  const k = `${color}|${Math.round(T / 10)}|${peak}|${visual}`;
  let v = fCache.get(k);
  if (v === undefined) {
    v = visual ? filterVisualT(color, Math.round(T / 10) * 10, peak) : filterRadiantT(color, Math.round(T / 10) * 10, peak);
    fCache.set(k, v);
  }
  return v;
}

/** Elementos ópticos entre la fuente y el sensor (asientos delante del índice). */
function opticsInBeam(w: F28World): { pols: PolarizerState[]; filter: FilterColor | null } {
  const s = w.rail.sensorCm;
  const pols = (['pol1', 'pol2'] as const).map((id) => w.pols[id]).filter((q) => q.seat && G.seats[q.seat] < s);
  const filter = w.filter.seat && G.seats[w.filter.seat] < s ? w.filter.color : null;
  return { pols, filter };
}

/** Transmitancia del par de polarizadores (o de uno) sobre luz no polarizada. */
export function polarizerTransmissionF28(w: F28World, pols: PolarizerState[] = opticsInBeam(w).pols): number {
  const p = w.params.pol;
  const k = (q: PolarizerState) => [p.k1, q.damaged ? p.k2Damaged : p.k2] as const;
  if (pols.length === 0) return 1;
  if (pols.length === 1) {
    const [a, b] = k(pols[0]);
    return (a + b) / 2;
  }
  const [a1, b1] = k(pols[0]);
  const [a2, b2] = k(pols[1]);
  const th = (pols[1].deg - pols[0].deg) * DEG;
  const c2 = Math.cos(th) ** 2;
  return 0.5 * ((a1 * a2 + b1 * b2) * c2 + (a1 * b2 + b1 * a2) * (1 - c2));
}

/** Respuesta coseno del cabezal (0 si mira hacia otro lado). */
const headCos = (w: F28World) => Math.max(0, Math.cos(w.rail.headDeg * DEG));

/** Distancia (m) del filamento (o de la cara del panel) al índice del sensor. */
export const sensorDistanceM = (w: F28World) => w.rail.sensorCm / 100;

/**
 * Iluminancia (lx) e irradiancia (W/m²) verdaderas sobre el cabezal: directa de la fuente (con coseno, elementos del
 * riel y distancia) más el ambiente de la sala. La tapa de oscuridad deja todo en cero.
 */
export function railLightF28(w: F28World): { lux: number; irr: number; direct: number; directW: number } {
  if (w.lux.capOn) return { lux: 0, irr: 0, direct: 0, directW: 0 };
  const p = w.params;
  const r = sensorDistanceM(w);
  const { pols, filter } = opticsInBeam(w);
  const tp = polarizerTransmissionF28(w, pols);
  let direct: number;
  let directW: number;
  if (w.rail.source === 'bulb') {
    const P = bulbRadiantF28(w) * p.bulb.glassT;
    const T = w.rail.filamentK;
    const Ee = P / (4 * Math.PI * r * r);
    const tvis = filter ? filterFactor(filter, T, p.filterPeak * (w.filter.damaged ? 0.9 : 1), true) : 1;
    const trad = filter ? filterFactor(filter, T, p.filterPeak * (w.filter.damaged ? 0.9 : 1), false) : 1;
    direct = Ee * (T > 900 ? efficacy(T) : 0) * tvis * tp * headCos(w);
    directW = Ee * trad * tp * headCos(w);
  } else {
    const a = p.panel.radiusM;
    const Ev = (p.panel.I0cd * w.rail.panelOut) / (r * r + a * a);
    const tvis = filter ? filterFactor(filter, 4000, p.filterPeak, true) : 1;
    direct = Ev * tvis * tp * headCos(w);
    directW = (Ev / p.panel.efficacy) * tvis * tp * headCos(w);
  }
  const amb = w.rail.roomLights ? p.ambient.onLx : p.ambient.offLx;
  const ambW = w.rail.roomLights ? p.ambient.onW : p.ambient.offW;
  return { lux: direct + amb, irr: directW + ambW, direct, directW };
}

/** Rango actual del luxómetro (lx) y su resolución, o los del radiómetro. */
export function luxRangeF28(w: F28World): { range: number; res: number; unit: 'lx' | 'W/m²' } {
  const p = w.params.lux;
  if (w.lux.mode === 'irr') return { range: p.irrRange, res: p.irrRes, unit: 'W/m²' };
  const i = Math.min(w.lux.rangeIdx, p.ranges.length - 1);
  return { range: p.ranges[i], res: p.res[i], unit: 'lx' };
}

/** Lo que muestra el luxómetro (sin ruido): valor o NaN (apagado, sin cable, fuera de rango). */
export function luxDisplayF28(w: F28World): { v: number; over: boolean } {
  if (!w.lux.power || !w.lux.plugged) return { v: NaN, over: false };
  const L = railLightF28(w);
  const { range, res } = luxRangeF28(w);
  const raw = w.lux.mode === 'irr' ? L.irr + (w.lux.zeroed ? 0 : w.lux.offsetW) : L.lux + (w.lux.zeroed ? 0 : w.lux.offsetLx);
  if (raw > range * 1.0) return { v: NaN, over: true };
  return { v: quant(raw, res), over: false };
}

/** Libro óptico del riel (W): potencia que llega a la apertura del primer elemento, transmitida y perdida. */
export function opticalBudgetF28(w: F28World): OpticalBudget {
  const r = Math.max(0.01, sensorDistanceM(w));
  const area = 0.0004; // apertura del sensor: 2 cm × 2 cm
  const inc = w.rail.source === 'bulb' ? (bulbRadiantF28(w) * w.params.bulb.glassT * area) / (4 * Math.PI * r * r) : 0;
  const { pols, filter } = opticsInBeam(w);
  const t = polarizerTransmissionF28(w, pols) * (filter ? filterFactor(filter, w.rail.filamentK, w.params.filterPeak, false) : 1);
  const tr = inc * Math.max(0, Math.min(1, t));
  return { incident: inc, transmitted: tr, lost: inc - tr };
}

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F28Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F28Command['type']>(['acknowledge', 'teacherStop', 'inspect', 'setPose', 'solarShutter', 'solarLamp', 'hgPower', 'supplyPower']);
/** Comandos que cambian la configuración de un instrumento (nueva versión de configuración). */
const CONFIG = new Set<F28Command['type']>(['setGain', 'zeroDark', 'zeroAngle', 'setLuxMode', 'setLuxRange', 'zeroLux', 'setSlit', 'rotateTable', 'setProfile']);

export function dispatchF28(w: F28World, cmd: F28Command): F28DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && ((cmd.type === 'solarShutter' && cmd.open) || (cmd.type === 'solarLamp' && cmd.on) || (cmd.type === 'hgPower' && cmd.on))) return { ok: false, code: 'BLOCKED' };
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type)) w.configVersion++;
  return res;
}

function route(w: F28World, cmd: F28Command): F28DispatchResult {
  const p = w.params;
  const sp = w.spectro;
  switch (cmd.type) {
    case 'equipPpe':
      if (!(cmd.item in w.safety.ppe)) return { ok: false, code: 'UNKNOWN' };
      w.safety.ppe[cmd.item] = !!cmd.on;
      return { ok: true };
    case 'startWork':
      return startWork(w);
    case 'inspect':
      return inspect(w, String(cmd.target));
    case 'setPose':
      return setPose(w, cmd.id, cmd.pose, cmd.support);
    case 'dropItem':
      return dropItem(w, String(cmd.id), num(cmd.heightCm));
    case 'eyeExposure':
      return eyeExposure(w, cmd.source === 'hg' ? 'hg' : 'solar');
    // Espectrómetro
    case 'placeSource':
      return placeSource(w, cmd.which === 'fiber' ? 'fiber' : 'hg', !!cmd.on);
    case 'hgPower':
      if (w.hg.on === !!cmd.on) return { ok: true };
      w.hg.on = !!cmd.on;
      w.trial++;
      emitF28(w, w.hg.on ? 'HG_ON' : 'HG_OFF', 'INFO');
      return { ok: true };
    case 'setSlit': {
      const um = Math.round(clamp(cmd.um, p.slitMinUm, p.slitMaxUm));
      if (um === sp.slitUm) return { ok: true, value: um };
      sp.slitUm = um;
      sp.settleUntil = r6(w.timeS + p.det.settleS);
      if (um <= p.slitWideUm) rearmErrF28(w, 'E24');
      emitF28(w, 'SLIT_SET', 'INFO', { um });
      return { ok: true, value: um };
    }
    case 'slitShutter':
      if (sp.shutter === !!cmd.closed) return { ok: true };
      sp.shutter = !!cmd.closed;
      sp.settleUntil = r6(w.timeS + p.det.settleS);
      emitF28(w, sp.shutter ? 'SLIT_CLOSED' : 'SLIT_OPEN', 'INFO');
      return { ok: true };
    case 'rotateArm':
      return rotateArm(w, num(cmd.deg, sp.armDeg));
    case 'rotateTable': {
      if (sp.tableLocked) {
        errF28(w, 'E14', 'FORCED_LOCKED_TABLE', 'WARN');
        return { ok: false, code: 'LOCKED' };
      }
      const d = Math.round(clamp(cmd.deg, -p.tableMaxDeg, p.tableMaxDeg) * 100) / 100;
      if (d === sp.tableDeg) return { ok: true, value: d };
      sp.tableDeg = d;
      sp.settleUntil = r6(w.timeS + p.det.settleS);
      w.trial++;
      if (Math.abs(d) <= p.tableTolDeg) rearmErrF28(w, 'E25');
      return { ok: true, value: d };
    }
    case 'lockTable':
      if (sp.tableLocked === !!cmd.on) return { ok: true };
      sp.tableLocked = !!cmd.on;
      if (!sp.tableLocked) rearmErrF28(w, 'E14');
      emitF28(w, sp.tableLocked ? 'TABLE_LOCKED' : 'TABLE_UNLOCKED', 'INFO');
      return { ok: true };
    case 'detectorPower':
      if (sp.power === !!cmd.on) return { ok: true };
      sp.power = !!cmd.on;
      if (sp.power) {
        sp.settleUntil = r6(w.timeS + 1);
        rearmErrF28(w, 'E01');
      }
      emitF28(w, sp.power ? 'DETECTOR_ON' : 'DETECTOR_OFF', 'INFO');
      return { ok: true };
    case 'plugDetector':
      if (sp.plugged === !!cmd.on) return { ok: true };
      sp.plugged = !!cmd.on;
      if (sp.plugged) rearmErrF28(w, 'E02');
      emitF28(w, sp.plugged ? 'DETECTOR_PLUGGED' : 'DETECTOR_UNPLUGGED', 'INFO');
      return { ok: true };
    case 'setGain': {
      const g = Math.round(num(cmd.gain));
      if (!p.det.gains.includes(g)) return { ok: false, code: 'BAD_GAIN' };
      if (g === sp.gain) return { ok: true, value: g };
      // Cambiar la ganancia cambia el cero de oscuridad: hay que volver a hacerlo.
      sp.gain = g;
      sp.settleUntil = r6(w.timeS + p.det.settleS);
      emitF28(w, 'GAIN_SET', 'INFO', { g });
      return { ok: true, value: g };
    }
    case 'zeroDark':
      return zeroDark(w);
    case 'zeroAngle':
      return zeroAngle(w);
    case 'readAngle':
      return readAngle(w);
    // Simulador solar
    case 'solarLamp':
      if (w.solar.lampOn === !!cmd.on) return { ok: true };
      w.solar.lampOn = !!cmd.on;
      w.trial++;
      emitF28(w, w.solar.lampOn ? 'SOLAR_ON' : 'SOLAR_OFF', 'INFO');
      return { ok: true };
    case 'solarShutter':
      if (w.solar.shutter === !!cmd.open) return { ok: true };
      w.solar.shutter = !!cmd.open;
      w.trial++;
      emitF28(w, w.solar.shutter ? 'SOLAR_SHUTTER_OPEN' : 'SOLAR_SHUTTER_CLOSED', 'INFO');
      return { ok: true };
    case 'setProfile': {
      const pr = cmd.profile === 'AM15' || cmd.profile === 'X' ? cmd.profile : 'AM0';
      if (pr === w.solar.profile) return { ok: true };
      w.solar.profile = pr;
      w.trial++;
      sp.scan = [];
      if (pr !== 'X') rearmErrF28(w, 'E38');
      emitF28(w, 'PROFILE_SET', 'INFO', { profile: pr });
      return { ok: true };
    }
    // Riel
    case 'swapRailSource': {
      if (railLampOnF28(w)) {
        errF28(w, 'E18', 'TOUCHED_HOT', 'ALERT', { what: 'rail' });
        return { ok: false, code: 'HOT' };
      }
      w.rail.source = w.rail.source === 'bulb' ? 'panel' : 'bulb';
      const lim = sensorLimits(w);
      if (w.rail.sensorCm < lim.min) w.rail.sensorCm = lim.min;
      w.trial++;
      emitF28(w, 'RAIL_SOURCE_SET', 'INFO', { src: w.rail.source });
      return { ok: true };
    }
    case 'supplyPower':
      if (w.rail.supplyOn === !!cmd.on) return { ok: true };
      w.rail.supplyOn = !!cmd.on;
      w.rail.changedT = w.timeS;
      emitF28(w, w.rail.supplyOn ? 'SUPPLY_ON' : 'SUPPLY_OFF', 'INFO');
      return { ok: true };
    case 'setVolts': {
      const v = Math.round(clamp(cmd.v, 0, p.supplyMaxV) * 10) / 10;
      if (v === w.rail.volts) return { ok: true, value: v };
      w.rail.volts = v;
      w.rail.changedT = w.timeS;
      if (v > p.bulb.V0 + 0.05) emitF28(w, 'OVERVOLT', 'WARN', { v });
      return { ok: true, value: v };
    }
    case 'moveSensor':
      return moveSensor(w, num(cmd.cm, w.rail.sensorCm));
    case 'rotateHead': {
      let d = Math.round(num(cmd.deg, w.rail.headDeg) * 10) / 10;
      d = ((((d + 180) % 360) + 360) % 360) - 180;
      if (d === -180) d = 180;
      if (d === w.rail.headDeg) return { ok: true, value: d };
      w.rail.headDeg = d;
      w.rail.movedT = w.timeS;
      if (Math.abs(d) < 3) rearmErrF28(w, 'E04');
      return { ok: true, value: d };
    }
    case 'placeCap': {
      const on = !!cmd.on;
      if (w.lux.capOn === on) return { ok: true };
      if (on) {
        // La tapa va delante del cabezal: necesita lugar entre el cabezal y lo que tenga delante.
        w.lux.capOn = true;
        const lim = sensorLimits(w);
        if (w.rail.sensorCm < lim.min) {
          w.lux.capOn = false;
          return { ok: false, code: 'NO_ROOM' };
        }
      } else w.lux.capOn = false;
      w.lux.settleUntil = r6(w.timeS + p.lux.settleS / 2);
      emitF28(w, on ? 'CAP_ON' : 'CAP_OFF', 'INFO');
      return { ok: true };
    }
    case 'luxPower':
      if (w.lux.power === !!cmd.on) return { ok: true };
      w.lux.power = !!cmd.on;
      if (w.lux.power) {
        w.lux.settleUntil = r6(w.timeS + p.lux.settleS);
        rearmErrF28(w, 'E01');
      }
      emitF28(w, w.lux.power ? 'LUX_ON' : 'LUX_OFF', 'INFO');
      return { ok: true };
    case 'plugLux':
      if (w.lux.plugged === !!cmd.on) return { ok: true };
      w.lux.plugged = !!cmd.on;
      if (w.lux.plugged) rearmErrF28(w, 'E02');
      emitF28(w, w.lux.plugged ? 'LUX_PLUGGED' : 'LUX_UNPLUGGED', 'INFO');
      return { ok: true };
    case 'setLuxMode': {
      const m = cmd.mode === 'irr' ? 'irr' : 'lux';
      if (m === w.lux.mode) return { ok: true };
      w.lux.mode = m;
      w.lux.settleUntil = r6(w.timeS + p.lux.settleS);
      emitF28(w, 'LUX_MODE_SET', 'INFO', { mode: m });
      return { ok: true };
    }
    case 'setLuxRange': {
      const i = Math.round(clamp(cmd.idx, 0, p.lux.ranges.length - 1));
      if (i === w.lux.rangeIdx) return { ok: true, value: p.lux.ranges[i] };
      w.lux.rangeIdx = i;
      w.lux.settleUntil = r6(w.timeS + p.lux.settleS / 2);
      rearmErrF28(w, 'E05');
      emitF28(w, 'LUX_RANGE_SET', 'INFO', { lx: p.lux.ranges[i] });
      return { ok: true, value: p.lux.ranges[i] };
    }
    case 'zeroLux':
      return zeroLux(w);
    case 'readLight':
      return readLight(w);
    case 'readRuler':
      return readRuler(w, cmd.target === 'filament' || cmd.target === 'housing' ? cmd.target : 'sensor', num(cmd.viewDeg));
    case 'roomLights':
      if (w.rail.roomLights === !!cmd.on) return { ok: true };
      w.rail.roomLights = !!cmd.on;
      w.lux.settleUntil = r6(w.timeS + 0.5);
      if (!w.rail.roomLights) rearmErrF28(w, 'E29');
      emitF28(w, w.rail.roomLights ? 'LIGHTS_ON' : 'LIGHTS_OFF', 'INFO');
      return { ok: true };
    // Polarizadores y filtro
    case 'placeOptic':
      return placeOptic(w, cmd.id === 'pol2' ? 'pol2' : cmd.id === 'filter01' ? 'filter01' : 'pol1', cmd.seat === 'p1' || cmd.seat === 'p2' || cmd.seat === 'f' ? cmd.seat : null);
    case 'rotatePolarizer': {
      const q = w.pols[cmd.id === 'pol2' ? 'pol2' : 'pol1'];
      const d = Math.round(((((num(cmd.deg, q.deg) % 360) + 360) % 360)) * 10) / 10;
      if (d === q.deg) return { ok: true, value: d };
      q.deg = d === 360 ? 0 : d;
      w.rail.movedT = w.timeS;
      return { ok: true, value: q.deg };
    }
    case 'readRing':
      return readRing(w, cmd.id === 'pol2' ? 'pol2' : 'pol1');
    case 'setFilter': {
      const c: FilterColor = cmd.color === 'red' || cmd.color === 'blue' ? cmd.color : 'green';
      if (c === w.filter.color) return { ok: true };
      w.filter.color = c;
      w.rail.movedT = w.timeS;
      emitF28(w, 'FILTER_SET', 'INFO', { color: c });
      return { ok: true };
    }
    // Cierre y seguridad
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) {
        w.solar.shutter = false;
        w.hg.on = false;
        w.rail.supplyOn = false;
      }
      emitF28(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
      return { ok: true };
  }
  return { ok: false, code: 'UNKNOWN' };
}

// ─────────────────────────── Seguridad y reconocimiento ───────────────────────────

const PPE_ERR: Record<PpeItem, [string, string]> = {
  goggles: ['ppe_goggles', 'PPE_GOGGLES_MISSING'],
  coat: ['ppe_coat', 'PPE_COAT_MISSING'],
  shoes: ['ppe_shoes', 'PPE_SHOES_MISSING'],
  hair: ['hair_untied', 'HAIR_UNTIED'],
};

function startWork(w: F28World): F28DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF28(w, `err:${PPE_ERR[k][0]}`);
      emitF28(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF28(w, 'ppe');
  emitF28(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F28World, target: string): F28DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF28(w, `inspected:${target}`);
  const p = w.params;
  switch (o.kind) {
    case 'hglamp':
      emitF28(w, 'INSPECT_HG', 'INFO');
      break;
    case 'slit':
      emitF28(w, 'INSPECT_SLIT', 'INFO', { um: w.spectro.slitUm });
      break;
    case 'collimator':
      emitF28(w, 'INSPECT_COLLIMATOR', 'INFO', { cm: Math.round(p.focalM * 1000) / 10 });
      break;
    case 'grating':
      emitF28(w, w.spectro.tableLocked ? 'INSPECT_GRATING' : 'INSPECT_GRATING_LOOSE', w.spectro.tableLocked ? 'INFO' : 'WARN', { n: p.linesPerMm });
      break;
    case 'arm':
      emitF28(w, 'INSPECT_ARM', 'INFO', { max: p.armMaxDeg });
      break;
    case 'readout':
      emitF28(w, 'INSPECT_READOUT', 'INFO', { res: p.enc.resDeg });
      break;
    case 'solar':
      // La etiqueta de procedencia del espectro: modelo, versión y estado de calibración.
      flagF28(w, 'solarLabel');
      emitF28(w, 'INSPECT_SOLAR', 'INFO');
      break;
    case 'fiber':
      emitF28(w, 'INSPECT_FIBER', 'INFO');
      break;
    case 'rail':
      emitF28(w, 'INSPECT_RAIL', 'INFO', { cm: p.rail.lenCm });
      break;
    case 'bulb':
      emitF28(w, 'INSPECT_BULB', 'INFO', { v: p.bulb.V0, cm: p.bulb.housingCm });
      break;
    case 'panel':
      emitF28(w, 'INSPECT_PANEL', 'INFO', { cm: p.panel.radiusM * 200 });
      break;
    case 'supply':
      emitF28(w, 'INSPECT_SUPPLY', 'INFO', { v: p.bulb.V0 });
      break;
    case 'luxhead':
      emitF28(w, 'INSPECT_HEAD', 'INFO');
      break;
    case 'luxmeter':
      emitF28(w, 'INSPECT_LUX', 'INFO', { lx: p.lux.ranges[p.lux.ranges.length - 1] });
      break;
    case 'cap':
      emitF28(w, 'INSPECT_CAP', 'INFO');
      break;
    case 'polarizer':
      emitF28(w, w.pols[o.id as 'pol1' | 'pol2']?.damaged ? 'INSPECT_POL_DAMAGED' : 'INSPECT_POL', w.pols[o.id as 'pol1' | 'pol2']?.damaged ? 'WARN' : 'INFO');
      break;
    case 'filter':
      emitF28(w, 'INSPECT_FILTER', 'INFO');
      break;
    case 'lights':
      emitF28(w, 'INSPECT_LIGHTS', 'INFO');
      break;
    default:
      emitF28(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

function setPose(w: F28World, id: string, pose: Pose, support?: string): F28DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  if (pose.z < -0.2) {
    // Lo rígido no atraviesa el tablero (F28-E15): el movimiento se detiene en el contacto.
    errF28(w, 'E15', 'THROUGH_BENCH', 'WARN', { what: id });
    o.pose = { x: pose.x, y: pose.y, z: 0, rotationRad: num(pose.rotationRad) };
    return { ok: false, code: 'COLLISION' };
  }
  rearmErrF28(w, 'E15');
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

/** Una pieza soltada fuera de su asiento cae a la mesada (F28-E13) y un elemento de vidrio se raya desde más alto (E17). */
function dropItem(w: F28World, id: string, heightCm: number): F28DispatchResult {
  const o = w.objects[id];
  if (!o || !o.movable) return { ok: false, code: 'NO_OBJECT' };
  const p = w.params;
  o.support = 'bench';
  if (heightCm < p.dropCm) return { ok: true };
  errF28(w, 'E13', 'DROPPED', 'WARN', { what: id });
  rearmErrF28(w, 'E13');
  bumpF28(w, 'drops');
  if (heightCm >= p.damageCm) {
    if (id === 'pol1' || id === 'pol2') w.pols[id].damaged = true;
    if (id === 'filter01') w.filter.damaged = true;
    errF28(w, 'E17', 'IMPACT_DAMAGE', 'ALERT', { what: id });
    rearmErrF28(w, 'E17');
    bumpF28(w, 'damage');
  }
  return { ok: true };
}

/** Mirar una fuente intensa abierta: interbloqueo ocular (F28-E23). */
function eyeExposure(w: F28World, source: 'solar' | 'hg'): F28DispatchResult {
  const open = source === 'solar' ? w.solar.lampOn && w.solar.shutter : w.hg.on;
  if (!open) return { ok: true };
  errF28(w, 'E23', 'EYE_EXPOSURE', 'CRITICAL', { src: source });
  bumpF28(w, 'eyeExposure');
  if (!w.safety.block) w.safety.block = { code: 'EYE_EXPOSURE', since: w.timeS };
  return { ok: false, code: 'EYE_EXPOSURE' };
}

// ─────────────────────────── Espectrómetro ───────────────────────────

function placeSource(w: F28World, which: 'hg' | 'fiber', on: boolean): F28DispatchResult {
  const sp = w.spectro;
  if (which === 'hg') {
    if (w.hg.seated === on) return { ok: true };
    if (w.hg.on) {
      // La lámpara de Hg encendida está caliente y emite UV: no se toma con la mano (F28-E18).
      errF28(w, 'E18', 'TOUCHED_HOT', 'ALERT', { what: 'hg' });
      return { ok: false, code: 'HOT' };
    }
    if (on && w.solar.fiberSeated) {
      errF28(w, 'E16', 'SEAT_TAKEN', 'WARN', { what: 'hg' });
      return { ok: false, code: 'SEAT_TAKEN' };
    }
    w.hg.seated = on;
  } else {
    if (w.solar.fiberSeated === on) return { ok: true };
    if (on && w.hg.seated) {
      errF28(w, 'E16', 'SEAT_TAKEN', 'WARN', { what: 'fiber' });
      return { ok: false, code: 'SEAT_TAKEN' };
    }
    w.solar.fiberSeated = on;
  }
  rearmErrF28(w, 'E16');
  sp.source = w.hg.seated ? 'hg' : w.solar.fiberSeated ? 'fiber' : null;
  sp.scan = [];
  sp.settleUntil = r6(w.timeS + w.params.det.settleS);
  w.trial++;
  emitF28(w, on ? 'SOURCE_PLACED' : 'SOURCE_REMOVED', 'INFO', { what: which });
  return { ok: true };
}

function rotateArm(w: F28World, deg: number): F28DispatchResult {
  const sp = w.spectro;
  const p = w.params;
  const max = p.armMaxDeg;
  let d = Math.round(deg * 1000) / 1000;
  let hit = false;
  if (Math.abs(d) > max) {
    // El brazo llega al tope mecánico: se detiene ahí (F28-E39 si se fuerza contra él).
    d = Math.sign(d) * max;
    hit = true;
  }
  if (d !== sp.armDeg) {
    sp.armDeg = d;
    sp.moves++;
    sp.settleUntil = r6(w.timeS + p.det.settleS);
  }
  if (hit) {
    errF28(w, 'E39', 'ARM_AT_STOP', 'WARN');
    return { ok: false, code: 'COLLISION', value: d };
  }
  if (Math.abs(d) < max - 1) rearmErrF28(w, 'E39');
  return { ok: true, value: d };
}

function zeroDark(w: F28World): F28DispatchResult {
  const sp = w.spectro;
  if (!sp.power) return { ok: false, code: 'NO_POWER' };
  if (!sp.plugged) return { ok: false, code: 'UNPLUGGED' };
  // El cero resta lo que llega en ese momento: con luz en la rendija, resta también la luz (F28-E03).
  const light = sp.gain * spectroSignalTrueF28(w);
  w.evidence.__darkRef = r2(sp.darkCounts + light);
  sp.darkZeroed = true;
  const bad = light > w.params.det.noLight;
  w.evidence.__darkBad = bad ? 1 : 0;
  w.evidence.__darkGain = sp.gain;
  if (!bad) {
    rearmErrF28(w, 'E03');
    flagF28(w, 'darkZeroed');
  }
  emitF28(w, bad ? 'DARK_WITH_LIGHT' : 'DARK_ZEROED', bad ? 'WARN' : 'INFO');
  return { ok: true };
}

function zeroAngle(w: F28World): F28DispatchResult {
  const sp = w.spectro;
  if (!sp.power) return { ok: false, code: 'NO_POWER' };
  if (!sp.plugged) return { ok: false, code: 'UNPLUGGED' };
  if (!hgLit(w) && !solarLit(w)) return { ok: false, code: 'NO_LIGHT' };
  sp.encZero = r3(sp.armDeg + sp.encOffset);
  sp.encZeroed = true;
  rearmErrF28(w, 'E40');
  flagF28(w, 'angleZeroed');
  emitF28(w, 'ANGLE_ZEROED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── Riel ───────────────────────────

function moveSensor(w: F28World, cm: number): F28DispatchResult {
  const lim = sensorLimits(w);
  const want = Math.round(cm * 10) / 10;
  const c = Math.round(clamp(want, lim.min, lim.max) * 10) / 10;
  const blocked = want < lim.min - 0.05 && !!lim.blocker;
  if (c !== w.rail.sensorCm) {
    w.rail.sensorCm = c;
    w.rail.movedT = w.timeS;
  }
  if (blocked) {
    // El carro choca con el soporte de un elemento óptico y se detiene (F28-E34).
    errF28(w, 'E34', 'SENSOR_HIT_HOLDER', 'WARN', { what: lim.blocker ?? '' });
    return { ok: false, code: 'COLLISION', value: c };
  }
  if (c > lim.min + 1) rearmErrF28(w, 'E34');
  return { ok: true, value: c };
}

function zeroLux(w: F28World): F28DispatchResult {
  const l = w.lux;
  if (!l.power) return { ok: false, code: 'NO_POWER' };
  if (!l.plugged) return { ok: false, code: 'UNPLUGGED' };
  // Sin la tapa, el cero se hace con la luz presente: resta luz verdadera (F28-E03).
  const L = railLightF28(w);
  const bad = !l.capOn && L.lux > 0.05;
  l.offsetLx = bad ? -L.lux : 0;
  l.offsetW = bad ? -L.irr : 0;
  l.zeroed = true;
  w.evidence.__luxBadZero = bad ? 1 : 0;
  if (!bad) {
    rearmErrF28(w, 'E03');
    flagF28(w, 'luxZeroed');
  }
  emitF28(w, bad ? 'LUX_ZERO_WITH_LIGHT' : 'LUX_ZEROED', bad ? 'WARN' : 'INFO');
  return { ok: true };
}

function placeOptic(w: F28World, id: OpticId, seat: RailSeat | null): F28DispatchResult {
  const cur = id === 'filter01' ? w.filter.seat : w.pols[id].seat;
  if (cur === seat) return { ok: true };
  if (seat) {
    const taken = OPTICS.some((o) => o !== id && (o === 'filter01' ? w.filter.seat : w.pols[o].seat) === seat);
    if (taken) {
      errF28(w, 'E16', 'SEAT_TAKEN', 'WARN', { what: id });
      return { ok: false, code: 'SEAT_TAKEN' };
    }
    const need = G.seats[seat] + G.optic.baseHalf + G.sensor.carBack + 0.2;
    if (w.rail.sensorCm < need) return { ok: false, code: 'SENSOR_IN_WAY' };
  }
  if (id === 'filter01') w.filter.seat = seat;
  else w.pols[id].seat = seat;
  rearmErrF28(w, 'E16');
  w.rail.movedT = w.timeS;
  w.trial++;
  emitF28(w, seat ? 'OPTIC_PLACED' : 'OPTIC_REMOVED', 'INFO', { what: id });
  return { ok: true };
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF28['kind'], string> = { angle: 'a', light: 'L', ruler: 'x', ring: 'p' };

function addReading(w: F28World, r: Omit<ReadingF28, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'>): ReadingF28 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF28 = { ...r, configVersion: w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

/** Bandera de calidad → error de técnica (código y evento). */
const FLAG_ERR: Record<string, [string, string]> = {
  NO_POWER: ['E01', 'INSTRUMENT_OFF'],
  UNPLUGGED: ['E02', 'NO_SIGNAL'],
  NO_ZERO: ['E03', 'NOT_ZEROED'],
  BAD_ZERO: ['E03', 'NOT_ZEROED'],
  TILTED: ['E04', 'HEAD_TILTED'],
  REVERSED: ['E04', 'HEAD_TILTED'],
  OVER: ['E05', 'OVER_RANGE'],
  UNSTABLE: ['E06', 'READ_DURING_ADJUST'],
  MOVING: ['E06', 'READ_DURING_ADJUST'],
  WIDE_SLIT: ['E24', 'SLIT_TOO_WIDE'],
  GRATING_TILTED: ['E25', 'GRATING_TILTED'],
  NO_LIGHT: ['E27', 'NO_BAND'],
  AMBIENT: ['E29', 'ROOM_LIGHTS_ON'],
  SATURATED: ['E31', 'DETECTOR_SATURATED'],
  UNLABELED_PROFILE: ['E38', 'UNLABELED_PROFILE'],
  NO_ZERO_ANGLE: ['E40', 'ANGLE_NOT_ZEROED'],
};
export const FLAG_ERR_F28 = FLAG_ERR;

const raiseFlags = (w: F28World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF28(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF28(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

/** Configuración del montaje al leer (va con cada lectura). */
function setupOf(w: F28World): F28Setup {
  const pols = (['pol1', 'pol2'] as const).filter((id) => w.pols[id].seat && G.seats[w.pols[id].seat!] < w.rail.sensorCm);
  const { lux } = railLightF28(w);
  return {
    source: w.spectro.source, profile: w.solar.profile, slitUm: w.spectro.slitUm, tableDeg: w.spectro.tableDeg, gain: w.spectro.gain,
    railSource: w.rail.source, volts: w.rail.volts, sensorCm: w.rail.sensorCm, headDeg: w.rail.headDeg, lampOn: railLampOnF28(w), roomLights: w.rail.roomLights,
    mode: w.lux.mode, rangeLx: luxRangeF28(w).range, pols: pols.length, analyzerDeg: pols.length === 2 ? r2((((w.pols.pol2.deg - w.pols.pol1.deg) % 360) + 360) % 360) : null,
    filter: w.filter.seat && G.seats[w.filter.seat] < w.rail.sensorCm ? w.filter.color : null, trueD: w.spectro.d, trueE: r6(lux),
  };
}

function readAngle(w: F28World): F28DispatchResult {
  const sp = w.spectro;
  const p = w.params;
  const flags: string[] = [];
  if (!sp.power) flags.push('NO_POWER');
  if (!sp.plugged) flags.push('UNPLUGGED');
  if (!sp.darkZeroed || (w.evidence.__darkGain ?? sp.gain) !== sp.gain) flags.push('NO_ZERO');
  if (w.evidence.__darkBad) flags.push('BAD_ZERO');
  if (w.timeS < sp.settleUntil) flags.push('MOVING');
  if (sp.source === 'hg' && w.hg.on && w.hg.warm < 0.98) flags.push('UNSTABLE');
  if (!sp.encZeroed) flags.push('NO_ZERO_ANGLE');
  if (sp.slitUm > p.slitWideUm) flags.push('WIDE_SLIT');
  if (Math.abs(sp.tableDeg) > p.tableTolDeg) flags.push('GRATING_TILTED');
  if (sp.source === 'fiber' && w.solar.profile === 'X') flags.push('UNLABELED_PROFILE');
  const enc = sp.power ? encoderDisplayF28(w) : NaN;
  const sig = spectroSignalTrueF28(w);
  let counts = countsDisplayF28(w);
  if (Number.isFinite(counts)) {
    counts = Math.round(counts + gaussF28(w) * (p.det.noise + 0.02 * Math.sqrt(Math.max(0, sp.gain * sig))) * p.noiseFactor);
    if (sp.gain * sig + sp.darkCounts >= p.det.maxCounts) {
      flags.push('SATURATED');
      counts = p.det.maxCounts;
    }
    if (sp.gain * sig < p.det.noLight) flags.push('NO_LIGHT');
  }
  const at = lineAtF28(w);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'readout01');
  const value = sp.plugged ? enc : NaN;
  const r = addReading(w, {
    kind: 'angle', instrumentId: 'readout01', value, unit: '°', resolution: p.enc.resDeg, uncertainty: p.uB.encDeg, sourceObjectIds: ['arm01', 'grating01', 'readout01'],
    qualityFlags: qf, trueValue: sp.armDeg, target: sp.source ?? 'none', aux: Number.isFinite(counts) ? counts : null, line: at?.line ?? null, order: at?.order ?? null,
    move: sp.moves, setup: setupOf(w),
  });
  emitF28(w, 'ANGLE_READ', warnIf(qf), { deg: value, n: Number.isFinite(counts) ? counts : '—' });
  return { ok: true, id: r.id, value };
}

function readLight(w: F28World): F28DispatchResult {
  const l = w.lux;
  const p = w.params;
  const flags: string[] = [];
  if (!l.power) flags.push('NO_POWER');
  if (!l.plugged) flags.push('UNPLUGGED');
  if (!l.zeroed) flags.push('NO_ZERO');
  if (w.evidence.__luxBadZero) flags.push('BAD_ZERO');
  if (w.timeS < l.settleUntil) flags.push('UNSTABLE');
  if (w.timeS - w.rail.movedT < p.lux.moveS) flags.push('MOVING');
  // La lámpara todavía no llegó a su régimen (filamento o panel recién encendidos o con la tensión cambiada).
  if (w.timeS - w.rail.changedT < 1) flags.push('UNSTABLE');
  const hd = Math.abs(w.rail.headDeg);
  if (hd >= 90) flags.push('REVERSED');
  else if (hd >= 3) flags.push('TILTED');
  if (w.rail.roomLights) flags.push('AMBIENT');
  if (l.capOn) flags.push('CAPPED');
  if (!railLampOnF28(w)) flags.push('LAMP_OFF');
  const { pols, filter } = opticsInBeam(w);
  if (filter) flags.push('FILTER_IN');
  if (pols.length) flags.push('POLARIZER_IN');
  if (w.rail.source === 'panel' && sensorDistanceM(w) < 3 * p.panel.radiusM) flags.push('NEAR_FIELD');
  const disp = luxDisplayF28(w);
  const { range, res, unit } = luxRangeF28(w);
  let value = disp.v;
  if (disp.over) flags.push('OVER');
  if (Number.isFinite(value)) value = quant(Math.max(0, value * (1 + gaussF28(w) * p.lux.noiseRel * p.noiseFactor)), res);
  const L = railLightF28(w);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'lux01');
  const r = addReading(w, {
    kind: 'light', instrumentId: 'lux01', value, unit, resolution: res, uncertainty: Number.isFinite(value) ? Math.max(res / Math.sqrt(12), value * (unit === 'lx' ? p.uB.luxRel : p.uB.irrRel)) : res,
    sourceObjectIds: ['luxhead01', 'lux01', w.rail.source === 'bulb' ? 'bulb01' : 'panel01'], qualityFlags: qf, trueValue: unit === 'lx' ? L.lux : L.irr,
    target: w.rail.source, aux: range, setup: setupOf(w),
  });
  emitF28(w, 'LIGHT_READ', warnIf(qf), { v: Number.isFinite(value) ? value : '—', u: unit });
  return { ok: true, id: r.id, value };
}

function readRuler(w: F28World, target: 'sensor' | 'filament' | 'housing', viewDeg: number): F28DispatchResult {
  const p = w.params;
  const truth = target === 'sensor' ? w.rail.sensorCm : target === 'housing' && w.rail.source === 'bulb' ? p.bulb.housingCm : 0;
  const flags: string[] = [];
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 5) {
    // El índice va separado de la escala: mirado de costado se proyecta sobre otra marca.
    flags.push('PARALLAX');
    bumpF28(w, 'parallax');
    shift = 0.5 * Math.tan(view * DEG);
  }
  const value = quant(truth + shift, p.rail.resCm);
  const qf = [...new Set(flags)];
  const r = addReading(w, {
    kind: 'ruler', instrumentId: 'rail01', value, unit: 'cm', resolution: p.rail.resCm, uncertainty: p.uB.rulerCm, sourceObjectIds: ['rail01'], qualityFlags: qf,
    trueValue: truth, target, aux: null, setup: setupOf(w),
  });
  emitF28(w, 'RULER_READ', qf.length ? 'WARN' : 'INFO', { cm: value });
  return { ok: true, id: r.id, value };
}

function readRing(w: F28World, id: 'pol1' | 'pol2'): F28DispatchResult {
  const p = w.params;
  const q = w.pols[id];
  const value = quant(q.deg, p.pol.ringResDeg) % 360;
  const r = addReading(w, {
    kind: 'ring', instrumentId: id, value, unit: '°', resolution: p.pol.ringResDeg, uncertainty: p.uB.ringDeg, sourceObjectIds: [id], qualityFlags: q.seat ? [] : ['OFF_RAIL'],
    trueValue: q.deg, target: id, aux: null, setup: setupOf(w),
  });
  emitF28(w, 'RING_READ', 'INFO', { deg: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

/** Fuentes o instrumentos que siguen energizados (impiden cerrar el puesto). */
export function energizedF28(w: F28World): string[] {
  const out: string[] = [];
  if (w.hg.on) out.push('hg');
  if (w.solar.lampOn || w.solar.shutter) out.push('solar');
  if (w.rail.supplyOn) out.push('supply');
  if (w.spectro.power) out.push('detector');
  if (w.lux.power) out.push('lux');
  return out;
}

function closeStation(w: F28World): F28DispatchResult {
  const on = energizedF28(w);
  if (on.length) {
    // Cerrar con fuentes encendidas o el obturador abierto deja energía en el puesto (F28-E19).
    errF28(w, 'E19', 'UNSAFE_CLOSE', 'CRITICAL', { what: on.join(', ') });
    return { ok: false, code: 'ENERGIZED' };
  }
  if (OPTICS.some((id) => (id === 'filter01' ? w.filter.seat : w.pols[id].seat))) return { ok: false, code: 'OPTICS_ON_RAIL' };
  if (!w.lux.capOn) return { ok: false, code: 'CAP_OFF' };
  rearmErrF28(w, 'E19');
  flagF28(w, 'stationClosed');
  emitF28(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F28World): F28DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (b.code === 'EYE_EXPOSURE' && ((w.solar.lampOn && w.solar.shutter) || (w.hg.on && w.hg.seated && false))) return { ok: false, code: 'SOURCE_OPEN' };
  w.safety.block = null;
  rearmErrF28(w, 'E23');
  emitF28(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

export function stepF28World(w: F28World): void {
  const p = w.params;
  const dt = p.dtS;
  w.tick++;
  // Lámpara de Hg: calentamiento y enfriamiento.
  const hgT = w.hg.on ? 1 : 0;
  const tau = w.hg.on ? p.hgWarmS : p.hgWarmS / 4;
  w.hg.warm = r6(w.hg.warm + (hgT - w.hg.warm) * (1 - Math.exp(-dt / tau)));
  // Filamento: inercia térmica hacia la temperatura de la tensión; panel: respuesta del excitador.
  const tK = bulbTargetK(w);
  w.rail.filamentK = r3(w.rail.filamentK + (tK - w.rail.filamentK) * (1 - Math.exp(-dt / p.bulb.tauS)));
  if (Math.abs(w.rail.filamentK - tK) < 0.05) w.rail.filamentK = tK;
  const pT = w.rail.source === 'panel' && railLampOnF28(w) ? Math.min(1.1, w.rail.volts / p.bulb.V0) : 0;
  w.rail.panelOut = r6(w.rail.panelOut + (pT - w.rail.panelOut) * (1 - Math.exp(-dt / p.panel.tauS)));
  if (Math.abs(w.rail.panelOut - pT) < 1e-5) w.rail.panelOut = pT;
  // Barrido: lo que muestra el lector cuando el brazo se movió.
  const sp = w.spectro;
  if (sp.power && sp.plugged) {
    const a = encoderDisplayF28(w);
    const last = sp.scan[sp.scan.length - 1];
    if (!last || Math.abs(last[0] - a) >= 0.005) {
      const c = countsDisplayF28(w);
      sp.scan.push([a, Number.isFinite(c) ? c : 0]);
      if (sp.scan.length > MAX_SCAN) sp.scan.splice(0, sp.scan.length - MAX_SCAN);
    }
  }
  w.budget = opticalBudgetF28(w);
  w.timeS = r6(w.timeS + dt);
}

export function runF28For(w: F28World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF28World(w);
}

export function f28Summary(w: F28World) {
  return {
    arm: w.spectro.armDeg,
    table: w.spectro.tableDeg,
    src: w.spectro.source,
    s: w.rail.sensorCm,
    v: w.rail.volts,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}
