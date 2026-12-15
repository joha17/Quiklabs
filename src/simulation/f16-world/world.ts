/**
 * Mundo de F16 — calorimetría, equilibrio y conducción térmica. Paso fijo determinista de 0,05 s (§6); la escena solo
 * dibuja este estado y envía hechos geométricos.
 *
 * Modelo de parámetros concentrados: cada cuerpo (agua del baño, bloques, dos zonas del agua del calorímetro, vaso,
 * fuente y cada nodo de 1 cm de las barras) tiene capacidad C (J/K) y temperatura; cada contacto, una conductancia G
 * (W/K). En cada paso se calculan todos los flujos con las temperaturas del inicio del paso y se aplican en pares
 * (lo que sale de uno entra al otro), así la energía del sistema más la del entorno cierra al redondeo (`energy`).
 * - Baño: plancha con termostato (potencia limitada) y pérdida al ambiente; los bloques en la canasta se calientan.
 * - Calorímetro: el bloque entrega calor a la zona inferior del agua; la zona inferior y la superior se mezclan poco
 *   sin agitar y mucho al agitar; el vaso se lleva su parte (C_cal); la tapa abierta multiplica la pérdida.
 * - Barras (ley de Fourier discreta): conducción entre nodos kA/Δx, pérdida lateral hPΔx, fuente acoplada por su
 *   mordaza al primer nodo. Estable: G·Δt/C ≪ ½ en todos los nodos.
 * - Sondas con constante de tiempo, cero y pendiente (se corrigen con el hielo y el baño de referencia), rango y
 *   resolución; termopares con resolución y cero; balanza con tara; probeta, termómetro y regla con paralaje.
 */
import type { F16Command, F16DispatchResult, PpeItem } from './commands';
import type {
  BarId, BlockId, BlockState, CondRun, F16Object, F16Params, F16World, Metal, Pose, ProbeId, ProbePlace, ReadingF16, TcId,
} from './types';
import { hashRandom } from '../core/rng';
import { bumpF16, emitF16, errF16, flagF16, gaussF16, rearmErrF16 } from './events';
import { blockBase, blockVolMl, waterHeightCm } from './geometry';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF16, latchF16, rearmF16, bumpF16, flagF16, errF16 } from './events';

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const quant = quantizeReading;

export const BLOCKS: BlockId[] = ['blockAl', 'blockCu'];
export const PROBES: ProbeId[] = ['probe1', 'probe2'];
export const TCS: TcId[] = ['tc1', 'tc2', 'tc3'];
export const BARS: BarId[] = ['barAl', 'barCu'];
export const METAL_OF_BAR: Record<BarId, Metal> = { barAl: 'al', barCu: 'cu' };

/** Fracción del agua del calorímetro en la zona inferior (la que toca el bloque). */
const LOW = 0.4;
/** Muestras máximas por canal y registros guardados. */
const MAX_SAMPLES = 4000;
const MAX_RUNS = 12;
/** Subida (K) que define el retardo de un termopar. */
export const DELAY_RISE_K = 5;
/** Tolerancias de estabilidad: punta de sonda frente al medio (K), |dT/dt| del medio (K/s), estratificación (K), bloque frente al baño (K). */
const PROBE_SETTLED_K = 0.05;
const TRANSIENT_KS = 0.01;
const MIXED_K = 0.1;
const SOAKED_K = 0.3;
/** Interválo de muestreo (s) sobre el cual el registro pierde los transitorios (F16-E24). */
const LOW_RATE_S = 5;
/** Giro de la pinza del termopar (°) desde el cual pierde contacto. */
const TILT_BAD = 10;

/** Escenarios docentes (§10). */
export const SF16 = {
  IDEAL_CAL: 'F16-S01_ideal_calorimeter',
  HEAVY_CUP: 'F16-S02_cup_capacity',
  LID_LOSS: 'F16-S03_lid_losses',
  COLD_WATER: 'F16-S04_cold_water',
  HOT_METAL: 'F16-S05_hot_metal',
  CU_BAR: 'F16-S06_copper_bar',
  AL_BAR: 'F16-S07_aluminium_bar',
  SHALLOW_PROBE: 'F16-S08_shallow_probe',
  POOR_STIR: 'F16-S09_poor_stirring',
  HOT_AIR: 'F16-S10_hot_air',
  TC_OFFSET: 'F16-S11_tc_offset',
  POOR_CONTACT: 'F16-S12_poor_contact',
} as const;

export interface F16WorldSpec {
  objects: F16Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

/** Nodos de una barra (1 cm cada uno). */
export const barNodes = (p: F16Params) => Math.round(p.bar.lenCm);

export function createF16World(spec: F16WorldSpec, seed: number, params: F16Params): F16World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F16Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const sign = (k: string) => (h(k) > 0 ? 1 : -1);
  const realistic = params.scientificMode === 'REALISTIC';
  const p: F16Params = structuredClone(params);
  if (has(SF16.LID_LOSS)) p.g.lidOn = 0.4;
  if (has(SF16.POOR_STIR)) p.g.mixStir = 3;
  if (has(SF16.POOR_CONTACT)) p.source.contact = 0.25;
  if (has(SF16.IDEAL_CAL)) {
    // Calorímetro ideal = adiabático: sin fugas por la camisa, la tapa ni el traslado (el vaso conserva su C_cal).
    p.g.blockAir = { al: 0, cu: 0 };
    p.g.jacket = 0;
    p.g.lidOn = 0;
    p.g.open = 0;
  }
  if (has(SF16.HEAVY_CUP)) p.cup.m = 0.089;
  const room = has(SF16.HOT_AIR) ? 35 : p.roomC;
  const jug = has(SF16.COLD_WATER) ? 10 : has(SF16.HOT_AIR) ? 35 : p.jugC;
  const spread = (k: string, a: number) => (realistic ? r6(sign(k) * a * (0.5 + (h(`${k}m`) + 0.5) * 0.5)) : 0);
  const block = (metal: Metal): BlockState => ({
    metal,
    m: r6(p.blocks[metal].m * (1 + (realistic ? 2 * p.spread * h(`m${metal}`) : 0))),
    c: r6(p.blocks[metal].c * (1 + (realistic ? 0.02 * h(`c${metal}`) : 0))),
    T: room, place: 'rack', leftBathAt: -1,
  });
  const probe = (id: ProbeId) => ({
    connected: false, place: 'rack' as const, tipCm: has(SF16.SHALLOW_PROBE) && id === 'probe1' ? 6 : 2.5, Tp: room,
    offsetC: spread(`o${id}`, p.probe.offsetC), scale: realistic ? r6(1 + sign(`k${id}`) * (p.probe.scale - 1) * (0.6 + (h(`k${id}m`) + 0.5) * 0.4)) : 1,
    zeroed: false, spanned: false, range: 'low' as const, since: 0,
  });
  const N = barNodes(p);
  const cupM = p.cup.m;
  const hot = has(SF16.HOT_METAL);
  const w: F16World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    bath: { on: hot, setpointC: hot ? 88 : 80, T: hot ? 88 : room, m: p.bath.m, dTdt: 0 },
    blocks: { blockAl: block('al'), blockCu: block('cu') },
    holding: null,
    probes: { probe1: probe('probe1'), probe2: probe('probe2') },
    cup: { place: 'jacket', m: cupM, C: r6(cupM * p.cup.c), T: room, water: 0, Tlow: room, Tup: room, lid: true, stirUntil: 0, strokes: 0 },
    mix: { trial: 0, metal: null, inAt: -1, transferS: 0, lidOffS: 0, spilledKg: 0, weighedKg: -1, cfg: -1, flags: [] },
    balance: { tared: false, tareKg: 0, offsetG: spread('bal', p.balance.offsetG), settleUntil: 0 },
    cylinder: { ml: 0 },
    bars: {
      barAl: { metal: 'al', T: Array.from({ length: N }, () => room), locked: false, driftCm: 0 },
      barCu: { metal: 'cu', T: Array.from({ length: N }, () => room), locked: false, driftCm: 0 },
    },
    source: { on: false, setpointC: p.source.setpointC, T: room, bar: has(SF16.CU_BAR) ? 'barCu' : has(SF16.AL_BAR) ? 'barAl' : null, end: 'metal', coupledAt: 0, tripped: false, idleSince: -1 },
    tcs: {
      tc1: { connected: false, bar: null, xCm: 5, tiltDeg: 0 },
      tc2: { connected: false, bar: null, xCm: 12, tiltDeg: 0 },
      tc3: { connected: false, bar: null, xCm: 20, tiltDeg: 0 },
    },
    logger: { intervalS: 5 },
    recording: null, runs: {}, runOrder: [],
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { u0: 0, qIn: 0, qOut: 0 },
    roomC: room,
    jugC: jug,
    initialTotals: { waterKg: 0, metalKg: 0 },
  };
  // Cero de los termopares (corrimiento propio por canal, hipotético).
  w.evidence.__tcOff1 = spread('tc1', 0.3);
  w.evidence.__tcOff2 = has(SF16.TC_OFFSET) ? 1.5 : spread('tc2', 0.3);
  w.evidence.__tcOff3 = spread('tc3', 0.3);
  w.evidence.__tcZero = 0;
  w.energy.u0 = internalEnergyF16(w);
  w.initialTotals = { waterKg: r6(w.bath.m + w.cup.water), metalKg: r6(w.blocks.blockAl.m + w.blocks.blockCu.m) };
  return w;
}

// ─────────────────────────── Energía ───────────────────────────

/** Capacidad calorífica de un nodo de barra (J/K) y conductancias axial y lateral (W/K). */
export function barConstants(p: F16Params, metal: Metal) {
  const A = Math.PI * p.bar.r ** 2;
  const dx = 0.01;
  return { A, C: p.bar.rho[metal] * p.bar.c[metal] * A * dx, Gk: (p.bar.k[metal] * A) / dx, Gs: p.bar.h * 2 * Math.PI * p.bar.r * dx };
}

const waterC = (w: F16World) => w.cup.water * w.params.cWater;

/** Energía interna (J, referida a 0 °C) de todo lo que guarda calor en el puesto. */
export function internalEnergyF16(w: F16World): number {
  const p = w.params;
  let U = w.bath.m * p.cWater * w.bath.T;
  for (const id of BLOCKS) U += w.blocks[id].m * w.blocks[id].c * w.blocks[id].T;
  const Cw = waterC(w);
  U += Cw * (LOW * w.cup.Tlow + (1 - LOW) * w.cup.Tup) + w.cup.C * w.cup.T;
  U += p.source.C * w.source.T;
  for (const b of BARS) {
    const { C } = barConstants(p, w.bars[b].metal);
    for (const T of w.bars[b].T) U += C * T;
  }
  return U;
}

/** Desbalance del libro de energía (J): U − U₀ − Q_entrada + Q_salida (debería ser 0 al redondeo). */
export const energyResidualF16 = (w: F16World) => internalEnergyF16(w) - w.energy.u0 - w.energy.qIn + w.energy.qOut;

// ─────────────────────────── Consultas ───────────────────────────

export const recordingF16 = (w: F16World) => (w.recording !== null ? w.runs[w.recording] ?? null : null);
const meanWater = (w: F16World) => LOW * w.cup.Tlow + (1 - LOW) * w.cup.Tup;
export const blocksIn = (w: F16World, place: BlockState['place']) => BLOCKS.filter((b) => w.blocks[b].place === place);

/** Medio en que está la punta de una sonda: su temperatura verdadera (°C) y qué es. */
export function probeMedium(w: F16World, id: ProbeId): { T: number; what: 'ice' | 'bath' | 'water' | 'air' | 'cupAir'; dTdt: number } {
  const pr = w.probes[id];
  switch (pr.place) {
    case 'ice':
      return { T: 0, what: 'ice', dTdt: 0 };
    case 'bath':
      return { T: w.bath.T, what: 'bath', dTdt: w.bath.dTdt };
    case 'cal': {
      const hw = waterHeightCm(w);
      if (w.cup.water <= 1e-6 || pr.tipCm > hw - 0.2) return { T: (meanWater(w) + w.roomC) / 2, what: 'cupAir', dTdt: 0 };
      const low = pr.tipCm < hw * LOW;
      return { T: low ? w.cup.Tlow : w.cup.Tup, what: 'water', dTdt: num(w.evidence.__dTdtCup) };
    }
    default:
      return { T: w.roomC, what: 'air', dTdt: 0 };
  }
}

/** Lo que muestra una sonda en el medidor (°C) sin ruido, con sus banderas de instrumento. */
export function probeDisplayF16(w: F16World, id: ProbeId): { v: number; flags: string[] } {
  const pr = w.probes[id];
  if (!pr.connected) return { v: NaN, flags: ['UNPLUGGED'] };
  const [lo, hi, res] = pr.range === 'low' ? w.params.probe.low : w.params.probe.high;
  const flags: string[] = [];
  let v = pr.scale * pr.Tp + pr.offsetC;
  if (v > hi || v < lo) {
    flags.push('CLIPPED');
    v = clamp(v, lo, hi);
  }
  return { v: quant(v, res), flags };
}

/** Masa en el platillo (kg) verdadera. */
function panKg(w: F16World): number {
  let m = 0;
  if (w.cup.place === 'balance') {
    m += w.cup.m + w.cup.water;
    for (const b of blocksIn(w, 'cal')) m += w.blocks[b].m;
  }
  for (const b of blocksIn(w, 'balance')) m += w.blocks[b].m;
  return m;
}

/** Lo que muestra la balanza (g). */
export function balanceDisplayF16(w: F16World): number {
  const g = (panKg(w) - w.balance.tareKg) * 1000 + (w.balance.tared ? 0 : w.balance.offsetG);
  return quant(g, w.params.balance.resG);
}

/** Lo que muestra el termómetro de vidrio (°C) leído de frente. */
export const thermoDisplayF16 = (w: F16World) => quant(w.bath.T, w.params.thermo.resC);

/** Temperatura verdadera de la barra en `xCm` (°C), interpolada entre nodos (centro del nodo i en i + 0,5 cm). */
export function barTAt(w: F16World, bar: BarId, xCm: number): number {
  const T = w.bars[bar].T;
  const u = clamp(xCm - 0.5, 0, T.length - 1);
  const i = Math.min(T.length - 2, Math.floor(u));
  const f = u - i;
  return T[i] * (1 - f) + T[i + 1] * f;
}

/** Lo que mide un termopar (°C) sin ruido ni cuantización: contacto, mango aislante y cero. */
export function tcTrueF16(w: F16World, id: TcId): number {
  const tc = w.tcs[id];
  if (!tc.bar) return w.roomC + tcOffset(w, id);
  let T = barTAt(w, tc.bar, tc.xCm);
  // Sobre el mango de plástico la pinza mide la superficie del aislante, casi a la temperatura de la sala.
  if (tc.xCm > w.params.bar.lenCm - w.params.bar.handleCm) T = w.roomC + 0.15 * (T - w.roomC);
  // Pinza girada: contacto parcial, la lectura se arrastra hacia el aire.
  const f = Math.cos(Math.min(90, Math.abs(tc.tiltDeg)) * DEG) ** 6;
  T = f * T + (1 - f) * w.roomC;
  return T + tcOffset(w, id);
}
const tcOffset = (w: F16World, id: TcId) => (w.evidence.__tcZero ? 0 : num(w.evidence[`__tcOff${id.slice(2)}`]));

export function tcDisplayF16(w: F16World, id: TcId): number {
  return w.tcs[id].connected ? quant(tcTrueF16(w, id), w.params.tc.resC) : NaN;
}

/** Instrumento estable: punta igual al medio y medio sin transitorio. */
const probeSettled = (w: F16World, id: ProbeId) => Math.abs(w.probes[id].Tp - probeMedium(w, id).T) < PROBE_SETTLED_K;

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F16Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F16Command['type']>(['acknowledge', 'teacherStop', 'inspect', 'setPose', 'hotplatePower', 'sourcePower', 'stopRecording', 'placeBlock']);
/** Comandos que cambian la configuración de las sondas o del registrador (F16-E32 si hay un ensayo o registro en curso). */
const PROBE_CONFIG = new Set<F16Command['type']>(['zeroProbe', 'spanProbe', 'setProbeRange']);
const LOGGER_CONFIG = new Set<F16Command['type']>(['setInterval', 'clipTc', 'moveTc', 'tiltTc', 'connectTc', 'zeroTcs']);

export function dispatchF16(w: F16World, cmd: F16Command): F16DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && (cmd.type === 'hotplatePower' || cmd.type === 'sourcePower') && cmd.on) return { ok: false, code: 'BLOCKED' };
  const res = route(w, cmd);
  if (res.ok && res.code !== 'SAME' && PROBE_CONFIG.has(cmd.type)) {
    w.configVersion++;
    // Cambiar el cero, la pendiente o el rango a mitad de un ensayo de mezcla ya leído (F16-E32).
    if (w.mix.cfg >= 0 && w.cup.water > 0) markMix(w, 'CONFIG_CHANGED', 'E32', 'CONFIG_DURING_RUN', { cmd: cmd.type });
  }
  if (res.ok && LOGGER_CONFIG.has(cmd.type)) {
    const run = recordingF16(w);
    if (run) {
      w.configVersion++;
      if (!run.flags.includes('CONFIG_CHANGED')) run.flags.push('CONFIG_CHANGED');
      errF16(w, 'E32', 'CONFIG_DURING_RUN', 'WARN', { cmd: cmd.type });
    }
  }
  return res;
}

/** Marca el ensayo de mezcla en curso (una vez) y cuenta el error de técnica. */
function markMix(w: F16World, flag: string, code: string, event: string, params?: Record<string, number | string>) {
  if (!w.mix.flags.includes(flag)) w.mix.flags.push(flag);
  errF16(w, code, event, 'WARN', params);
}

function route(w: F16World, cmd: F16Command): F16DispatchResult {
  const p = w.params;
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
    // A
    case 'hotplatePower':
      if (w.bath.on === !!cmd.on) return { ok: true };
      w.bath.on = !!cmd.on;
      emitF16(w, cmd.on ? 'HOTPLATE_ON' : 'HOTPLATE_OFF', 'INFO', { c: w.bath.setpointC });
      return { ok: true };
    case 'setBathSetpoint': {
      const c = clamp(cmd.c, 25, p.bath.maxC);
      if (num(cmd.c, 0) > p.bath.maxC + 1e-9) emitF16(w, 'SETPOINT_LIMIT', 'WARN', { c: p.bath.maxC });
      w.bath.setpointC = Math.round(c * 2) / 2;
      emitF16(w, 'SETPOINT_SET', 'INFO', { c: w.bath.setpointC });
      return { ok: true, value: w.bath.setpointC };
    }
    case 'readThermometer':
      return readThermometer(w, num(cmd.viewDeg));
    // Sondas
    case 'connectProbe': {
      const pr = w.probes[cmd.id];
      if (!pr) return { ok: false, code: 'NO_OBJECT' };
      pr.connected = !!cmd.on;
      emitF16(w, cmd.on ? 'PROBE_CONNECTED' : 'PROBE_UNPLUGGED', 'INFO', { inst: cmd.id });
      return { ok: true };
    }
    case 'placeProbe':
      return placeProbe(w, cmd.id, cmd.place);
    case 'setProbeTip': {
      const pr = w.probes[cmd.id];
      if (!pr) return { ok: false, code: 'NO_OBJECT' };
      pr.tipCm = Math.round(clamp(cmd.cm, 0.3, 7) * 10) / 10;
      return { ok: true, value: pr.tipCm };
    }
    case 'setProbeRange': {
      const pr = w.probes[cmd.id];
      if (!pr) return { ok: false, code: 'NO_OBJECT' };
      if (cmd.range !== 'low' && cmd.range !== 'high') return { ok: false, code: 'UNKNOWN' };
      if (pr.range === cmd.range) return { ok: true, code: 'SAME' };
      pr.range = cmd.range;
      emitF16(w, 'RANGE_SET', 'INFO', { inst: cmd.id, range: cmd.range === 'low' ? '−10…50 °C' : '−10…120 °C' });
      return { ok: true };
    }
    case 'zeroProbe':
      return zeroProbe(w, cmd.id);
    case 'spanProbe':
      return spanProbe(w, cmd.id);
    case 'readProbe':
      return readProbe(w, cmd.id);
    // B/C
    case 'tareBalance':
      w.balance.tared = true;
      w.balance.tareKg = panKg(w);
      w.balance.settleUntil = w.timeS + p.balance.settleS;
      flagF16(w, 'balanceTared');
      emitF16(w, 'BALANCE_TARED', 'INFO', { g: r2(w.balance.tareKg * 1000) });
      return { ok: true };
    case 'moveCup':
      return moveCup(w, cmd.to);
    case 'readMass':
      return readMass(w);
    case 'fillCylinder': {
      const ml = Math.round(clamp(cmd.ml, 0, 250));
      w.cylinder.ml = ml;
      emitF16(w, 'CYLINDER_FILLED', 'INFO', { ml });
      return { ok: true, value: ml };
    }
    case 'readCylinder':
      return readCylinder(w, num(cmd.viewDeg));
    case 'pourCylinder':
      return pourCylinder(w);
    case 'emptyCup':
      return emptyCup(w);
    case 'setLid':
      if (w.cup.lid === !!cmd.on) return { ok: true };
      if (cmd.on && w.cup.place !== 'jacket') return { ok: false, code: 'CUP_NOT_IN_JACKET' };
      w.cup.lid = !!cmd.on;
      emitF16(w, cmd.on ? 'LID_ON' : 'LID_OFF', 'INFO');
      return { ok: true };
    case 'stir': {
      if (w.cup.place !== 'jacket') return { ok: false, code: 'CUP_NOT_IN_JACKET' };
      if (w.cup.water <= 1e-6) return { ok: false, code: 'NO_WATER' };
      const n = Math.round(clamp(cmd.strokes, 1, 40));
      w.cup.stirUntil = Math.max(w.cup.stirUntil, w.timeS) + n * p.stirS;
      w.cup.strokes += n;
      emitF16(w, 'STIRRED', 'INFO', { n });
      return { ok: true };
    }
    // D
    case 'grabBlock':
      return grabBlock(w, cmd.id, cmd.tool);
    case 'placeBlock':
      return placeBlock(w, cmd.id, cmd.place, num(cmd.dropCm, 1));
    // E
    case 'sourcePower':
      return sourcePower(w, !!cmd.on);
    case 'coupleSource':
      return coupleSource(w, cmd.bar, cmd.end === 'plastic' ? 'plastic' : 'metal');
    case 'lockStand': {
      const b = w.bars[cmd.bar];
      if (!b) return { ok: false, code: 'NO_OBJECT' };
      b.locked = !!cmd.on;
      if (cmd.on) b.driftCm = 0;
      emitF16(w, cmd.on ? 'STAND_LOCKED' : 'STAND_RELEASED', 'INFO', { inst: cmd.bar });
      return { ok: true };
    }
    case 'clipTc': {
      const tc = w.tcs[cmd.id];
      if (!tc) return { ok: false, code: 'NO_OBJECT' };
      if (cmd.bar !== null && !w.bars[cmd.bar]) return { ok: false, code: 'NO_OBJECT' };
      tc.bar = cmd.bar;
      if (cmd.xCm !== undefined) tc.xCm = Math.round(clamp(cmd.xCm, 1, p.bar.lenCm - 0.5) * 10) / 10;
      markTcMoved(w);
      emitF16(w, cmd.bar ? 'TC_CLIPPED' : 'TC_PARKED', 'INFO', { inst: cmd.id, target: cmd.bar ?? 'logger01', cm: tc.xCm });
      return { ok: true };
    }
    case 'moveTc': {
      const tc = w.tcs[cmd.id];
      if (!tc) return { ok: false, code: 'NO_OBJECT' };
      if (!tc.bar) return { ok: false, code: 'TC_NOT_CLIPPED' };
      tc.xCm = Math.round(clamp(cmd.xCm, 1, p.bar.lenCm - 0.5) * 10) / 10;
      markTcMoved(w);
      return { ok: true, value: tc.xCm };
    }
    case 'tiltTc': {
      const tc = w.tcs[cmd.id];
      if (!tc) return { ok: false, code: 'NO_OBJECT' };
      const was = Math.abs(tc.tiltDeg) >= TILT_BAD;
      tc.tiltDeg = Math.round(clamp(cmd.deg, -45, 45) * 10) / 10;
      if (!was && Math.abs(tc.tiltDeg) >= TILT_BAD) emitF16(w, 'TC_TILTED', 'WARN', { inst: cmd.id });
      return { ok: true };
    }
    case 'connectTc': {
      const tc = w.tcs[cmd.id];
      if (!tc) return { ok: false, code: 'NO_OBJECT' };
      tc.connected = !!cmd.on;
      emitF16(w, cmd.on ? 'TC_CONNECTED' : 'TC_UNPLUGGED', 'INFO', { inst: cmd.id });
      return { ok: true };
    }
    case 'zeroTcs': {
      if (!TCS.every((id) => w.tcs[id].connected)) return { ok: false, code: 'UNPLUGGED' };
      // El cero se hace con las tres puntas a la temperatura de la sala (barras frías o colgadas del registrador).
      if (TCS.some((id) => { const tc = w.tcs[id]; return tc.bar !== null && Math.abs(barTAt(w, tc.bar, tc.xCm) - w.roomC) > 0.5; })) return { ok: false, code: 'BARS_WARM' };
      w.evidence.__tcZero = 1;
      flagF16(w, 'tcZeroed');
      emitF16(w, 'TC_ZEROED', 'INFO');
      return { ok: true };
    }
    case 'setInterval': {
      const s = p.intervals.reduce((a, b) => (Math.abs(b - num(cmd.s, 2)) < Math.abs(a - num(cmd.s, 2)) ? b : a), p.intervals[0]);
      if (w.logger.intervalS === s) return { ok: true };
      w.logger.intervalS = s;
      emitF16(w, 'INTERVAL_SET', 'INFO', { s });
      return { ok: true, value: s };
    }
    case 'startRecording':
      return startRecording(w);
    case 'stopRecording':
      return stopRecording(w);
    case 'readRuler':
      return readRuler(w, cmd.target, num(cmd.viewDeg));
    case 'readDelay':
      return readDelay(w, cmd.channel, cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    case 'readBarTemp':
      return readBarTemp(w, cmd.channel, cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    // Cierre y seguridad
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) {
        if (w.recording !== null) stopRecording(w);
        w.bath.on = false;
        w.source.on = false;
      }
      emitF16(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
      return { ok: true };
  }
  return { ok: false, code: 'UNKNOWN' };
}

/** Termopar movido, girado o desconectado con un registro en curso. */
function markTcMoved(w: F16World) {
  const run = recordingF16(w);
  if (run && !run.flags.includes('TC_MOVED')) run.flags.push('TC_MOVED');
}

// ─────────────────────────── Seguridad y reconocimiento ───────────────────────────

const PPE_ERR: Record<PpeItem, [string, string]> = {
  goggles: ['ppe_goggles', 'PPE_GOGGLES_MISSING'],
  coat: ['ppe_coat', 'PPE_COAT_MISSING'],
  shoes: ['ppe_shoes', 'PPE_SHOES_MISSING'],
  hair: ['hair_untied', 'HAIR_UNTIED'],
};

function startWork(w: F16World): F16DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF16(w, `err:${PPE_ERR[k][0]}`);
      emitF16(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF16(w, 'ppe');
  emitF16(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F16World, target: string): F16DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF16(w, `inspected:${target}`);
  const p = w.params;
  switch (o.kind) {
    case 'hotplate':
      emitF16(w, 'INSPECT_HOTPLATE', 'INFO', { c: p.bath.maxC });
      break;
    case 'bath':
      emitF16(w, 'INSPECT_BATH', 'INFO', { g: Math.round(w.bath.m * 1000) });
      break;
    case 'thermometer':
      emitF16(w, 'INSPECT_THERMO', 'INFO', { res: p.thermo.resC });
      break;
    case 'icebath':
      emitF16(w, 'INSPECT_ICE', 'INFO');
      break;
    case 'tongs':
      emitF16(w, 'INSPECT_TONGS', 'INFO', { c: p.burnC });
      break;
    case 'rack':
      emitF16(w, 'INSPECT_RACK', 'INFO');
      break;
    case 'probe':
      emitF16(w, 'INSPECT_PROBE', 'INFO', { inst: target });
      break;
    case 'meter':
      emitF16(w, 'INSPECT_METER', 'INFO');
      break;
    case 'calorimeter':
      emitF16(w, 'INSPECT_CAL', 'INFO');
      break;
    case 'cup':
      emitF16(w, 'INSPECT_CUP', 'INFO', { ml: p.cup.capacityMl });
      break;
    case 'lid':
      emitF16(w, w.cup.lid ? 'INSPECT_LID' : 'INSPECT_LID_OFF', 'INFO');
      break;
    case 'stirrer':
      emitF16(w, 'INSPECT_STIRRER', 'INFO');
      break;
    case 'balance':
      emitF16(w, 'INSPECT_BALANCE', 'INFO', { g: p.balance.resG });
      break;
    case 'cylinder':
      emitF16(w, 'INSPECT_CYLINDER', 'INFO', { ml: p.cyl.resMl });
      break;
    case 'jug':
      emitF16(w, 'INSPECT_JUG', 'INFO');
      break;
    case 'waste':
      emitF16(w, 'INSPECT_WASTE', 'INFO');
      break;
    case 'block':
      emitF16(w, 'INSPECT_BLOCK', 'INFO', { target });
      break;
    case 'blockRack':
      emitF16(w, 'INSPECT_BLOCK_RACK', 'INFO');
      break;
    case 'bar':
      emitF16(w, w.bars[target as BarId]?.locked ? 'INSPECT_BAR' : 'INSPECT_BAR_LOOSE', w.bars[target as BarId]?.locked ? 'INFO' : 'WARN', { target, cm: p.bar.lenCm });
      break;
    case 'source':
      emitF16(w, 'INSPECT_SOURCE', 'INFO', { c: p.source.setpointC });
      break;
    case 'tc':
      emitF16(w, 'INSPECT_TC', 'INFO', { inst: target });
      break;
    case 'logger':
      emitF16(w, 'INSPECT_LOGGER', 'INFO', { s: w.logger.intervalS });
      break;
    case 'ruler':
      emitF16(w, 'INSPECT_RULER', 'INFO', { cm: p.bar.lenCm });
      break;
    default:
      emitF16(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

function setPose(w: F16World, id: string, pose: Pose, support?: string): F16DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

// ─────────────────────────── Sondas ───────────────────────────

function placeProbe(w: F16World, id: ProbeId, place: ProbePlace): F16DispatchResult {
  const pr = w.probes[id];
  if (!pr) return { ok: false, code: 'NO_OBJECT' };
  if (!['rack', 'ice', 'bath', 'cal'].includes(place)) return { ok: false, code: 'NO_SEAT' };
  if (place === 'cal' && w.cup.place !== 'jacket') return { ok: false, code: 'CUP_NOT_IN_JACKET' };
  if (pr.place === place) return { ok: true };
  pr.place = place;
  pr.since = w.timeS;
  emitF16(w, 'PROBE_PLACED', 'INFO', { inst: id, target: place });
  return { ok: true };
}

function zeroProbe(w: F16World, id: ProbeId): F16DispatchResult {
  const pr = w.probes[id];
  if (!pr) return { ok: false, code: 'NO_OBJECT' };
  if (!pr.connected) return { ok: false, code: 'UNPLUGGED' };
  if (pr.place !== 'ice') return { ok: false, code: 'NOT_IN_ICE' };
  // El cero se toma con lo que la punta mide AHORA: sin esperar, queda corrido (F16-E30).
  if (!probeSettled(w, id)) {
    errF16(w, 'E30', 'READ_BEFORE_STABLE', 'WARN', { inst: id });
    bumpF16(w, `inst:${id}:E30`);
  }
  pr.offsetC = r6(pr.offsetC - (pr.scale * pr.Tp + pr.offsetC));
  pr.zeroed = true;
  flagF16(w, `zero:${id}`);
  emitF16(w, 'PROBE_ZEROED', 'INFO', { inst: id });
  return { ok: true };
}

function spanProbe(w: F16World, id: ProbeId): F16DispatchResult {
  const pr = w.probes[id];
  if (!pr) return { ok: false, code: 'NO_OBJECT' };
  if (!pr.connected) return { ok: false, code: 'UNPLUGGED' };
  if (pr.place !== 'bath') return { ok: false, code: 'NOT_IN_BATH' };
  if (!pr.zeroed) return { ok: false, code: 'ZERO_FIRST' };
  if (w.bath.T < 40) return { ok: false, code: 'BATH_COLD' };
  if (!probeSettled(w, id) || Math.abs(w.bath.dTdt) > TRANSIENT_KS) {
    errF16(w, 'E30', 'READ_BEFORE_STABLE', 'WARN', { inst: id });
    bumpF16(w, `inst:${id}:E30`);
  }
  // Pendiente: la sonda debe marcar lo mismo que el termómetro de referencia (verificado) en el baño.
  const ref = w.bath.T;
  if (Math.abs(pr.Tp) > 1) pr.scale = r6((ref - pr.offsetC) / pr.Tp);
  pr.spanned = true;
  flagF16(w, `span:${id}`);
  emitF16(w, 'PROBE_SPANNED', 'INFO', { inst: id, c: r2(ref) });
  return { ok: true };
}

// ─────────────────────────── Calorímetro, balanza y probeta ───────────────────────────

function moveCup(w: F16World, to: 'jacket' | 'balance'): F16DispatchResult {
  if (to !== 'jacket' && to !== 'balance') return { ok: false, code: 'NO_SEAT' };
  if (w.cup.place === to) return { ok: true };
  if (w.cup.lid) return { ok: false, code: 'LID_ON' };
  if (PROBES.some((id) => w.probes[id].place === 'cal')) return { ok: false, code: 'PROBE_IN' };
  if (blocksIn(w, 'cal').length) return { ok: false, code: 'BLOCK_IN' };
  if (to === 'balance' && blocksIn(w, 'balance').length) return { ok: false, code: 'PAN_BUSY' };
  w.cup.place = to;
  w.balance.settleUntil = w.timeS + w.params.balance.settleS;
  emitF16(w, to === 'jacket' ? 'CUP_IN_JACKET' : 'CUP_ON_BALANCE', 'INFO');
  return { ok: true };
}

/** Agua que entra (kg, a `T` °C): se mezcla con la del vaso; la energía que trae es un flujo de entrada. */
function addWater(w: F16World, kg: number, T: number) {
  const c = w.params.cWater;
  const old = w.cup.water;
  const Tm = old > 1e-9 ? meanWater(w) : T;
  const Tnew = (old * Tm + kg * T) / (old + kg);
  w.cup.water = r6(old + kg);
  // Al volcar se mezcla: las dos zonas quedan a la temperatura media (la energía se conserva).
  w.cup.Tlow = Tnew;
  w.cup.Tup = Tnew;
  w.energy.qIn += kg * c * T;
}

/** Agua que sale (kg) a la temperatura media del vaso: flujo de salida. */
function removeWater(w: F16World, kg: number) {
  const k = Math.min(kg, w.cup.water);
  if (k <= 0) return 0;
  w.energy.qOut += k * w.params.cWater * meanWater(w);
  w.cup.water = r6(w.cup.water - k);
  if (w.cup.water <= 1e-9) {
    w.cup.water = 0;
    w.cup.Tlow = w.cup.T;
    w.cup.Tup = w.cup.T;
  }
  return k;
}

/** Volumen ocupado en el vaso (mL): agua más bloques sumergidos. */
const cupFillMl = (w: F16World) => (w.cup.water * 1000) / w.params.rhoWater + blocksIn(w, 'cal').reduce((s, b) => s + blockVolMl(w, b), 0);

/** Derrame por sobrellenado (F16-E13): lo que pasa del borde se pierde. */
function overflow(w: F16World) {
  const extra = cupFillMl(w) - w.params.cup.capacityMl;
  if (extra <= 0.05) return;
  const kg = removeWater(w, (extra * w.params.rhoWater) / 1000);
  if (w.mix.weighedKg >= 0) w.mix.spilledKg = r6(w.mix.spilledKg + kg);
  markMix(w, 'SPILLED', 'E13', 'CUP_OVERFLOW', { g: r2(kg * 1000) });
}

function pourCylinder(w: F16World): F16DispatchResult {
  const ml = w.cylinder.ml;
  if (ml <= 0) return { ok: false, code: 'CYL_EMPTY' };
  if (w.cup.lid && w.cup.place === 'jacket') return { ok: false, code: 'LID_ON' };
  if (w.cup.water <= 1e-9 && !blocksIn(w, 'cal').length) {
    // Vaso vacío: empieza un ensayo de mezcla nuevo.
    w.trial++;
    w.mix = { trial: w.trial, metal: null, inAt: -1, transferS: 0, lidOffS: 0, spilledKg: 0, weighedKg: -1, cfg: -1, flags: [] };
  }
  addWater(w, (ml * w.params.rhoWater) / 1000, w.jugC);
  w.cylinder.ml = 0;
  w.balance.settleUntil = w.timeS + w.params.balance.settleS;
  emitF16(w, 'WATER_POURED', 'INFO', { ml });
  overflow(w);
  return { ok: true };
}

function emptyCup(w: F16World): F16DispatchResult {
  if (w.cup.lid && w.cup.place === 'jacket') return { ok: false, code: 'LID_ON' };
  if (blocksIn(w, 'cal').length) return { ok: false, code: 'BLOCK_IN' };
  if (PROBES.some((id) => w.probes[id].place === 'cal')) return { ok: false, code: 'PROBE_IN' };
  removeWater(w, w.cup.water);
  w.mix = { ...w.mix, inAt: -1, metal: null };
  w.balance.settleUntil = w.timeS + w.params.balance.settleS;
  emitF16(w, 'CUP_EMPTIED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── Bloques ───────────────────────────

function grabBlock(w: F16World, id: BlockId, tool: 'tongs' | 'hand'): F16DispatchResult {
  const b = w.blocks[id];
  if (!b) return { ok: false, code: 'NO_OBJECT' };
  if (w.holding && w.holding !== id) return { ok: false, code: 'HANDS_BUSY' };
  if (b.place === 'tongs' || b.place === 'hand') return { ok: true };
  if (tool === 'hand' && b.T > w.params.burnC) {
    // Tocar el metal caliente sin pinza: quemadura (accidente) y bloqueo hasta atender la mano (F16-E04).
    errF16(w, 'E04', 'HAND_BURN', 'CRITICAL', { c: Math.round(b.T) });
    bumpF16(w, 'burn');
    w.safety.block = { code: 'BURN', since: w.timeS };
    return { ok: false, code: 'BURN' };
  }
  if (b.place === 'cal' && w.cup.lid) return { ok: false, code: 'LID_ON' };
  // La pinza (o la mano) levanta el bloque 6 cm desde donde estaba: la escena lo dibuja en esa pose.
  const o = w.objects[id];
  if (o) {
    const p = blockBase(w, id);
    o.pose = { x: p.x, y: p.y, z: p.z + 6, rotationRad: 0 };
  }
  if (b.place === 'bath') b.leftBathAt = w.timeS;
  if (b.place === 'cal') w.mix.inAt = -1;
  b.place = tool === 'tongs' ? 'tongs' : 'hand';
  w.holding = id;
  w.balance.settleUntil = w.timeS + w.params.balance.settleS;
  emitF16(w, tool === 'tongs' ? 'BLOCK_TONGS' : 'BLOCK_HAND', 'INFO', { target: id });
  return { ok: true };
}

function placeBlock(w: F16World, id: BlockId, place: 'rack' | 'bath' | 'cal' | 'balance', dropCm: number): F16DispatchResult {
  const b = w.blocks[id];
  if (!b) return { ok: false, code: 'NO_OBJECT' };
  if (w.holding !== id) return { ok: false, code: 'NOT_HELD' };
  if (!['rack', 'bath', 'cal', 'balance'].includes(place)) return { ok: false, code: 'NO_SEAT' };
  if (place === 'cal') {
    if (w.cup.place !== 'jacket') return { ok: false, code: 'CUP_NOT_IN_JACKET' };
    if (w.cup.lid) return { ok: false, code: 'LID_ON' };
    if (blocksIn(w, 'cal').length) return { ok: false, code: 'CUP_BUSY' };
  }
  if (place === 'balance' && (w.cup.place === 'balance' || blocksIn(w, 'balance').length)) return { ok: false, code: 'PAN_BUSY' };
  const fromBath = b.leftBathAt >= 0;
  b.place = place;
  w.holding = null;
  w.balance.settleUntil = w.timeS + w.params.balance.settleS;
  if (place === 'cal') {
    const m = w.mix;
    m.metal = b.metal;
    m.inAt = w.timeS;
    m.lidOffS = 0;
    m.transferS = fromBath ? r2(w.timeS - b.leftBathAt) : 0;
    if (w.cup.water <= 1e-6) markMix(w, 'DRY_CONTACT', 'E06', 'BLOCK_DRY');
    if (fromBath && m.transferS > w.params.slowTransferS) markMix(w, 'SLOW_TRANSFER', 'E05', 'SLOW_TRANSFER', { s: m.transferS });
    // Soltar desde arriba: salpica (pierde agua) y golpea el vaso (F16-E39).
    const drop = clamp(dropCm, 0, 30);
    if (drop > w.params.dropCm && w.cup.water > 0) {
      const g = Math.min(8, 2 + (drop - w.params.dropCm) * 0.5);
      const kg = removeWater(w, g / 1000);
      if (m.weighedKg >= 0) m.spilledKg = r6(m.spilledKg + kg);
      markMix(w, 'POST_IMPACT', 'E39', 'BLOCK_SPLASH', { g: r2(kg * 1000) });
    }
    overflow(w);
    emitF16(w, 'BLOCK_IN_CAL', 'INFO', { target: id, s: m.transferS });
  } else emitF16(w, 'BLOCK_PLACED', 'INFO', { target: id, inst: place });
  b.leftBathAt = -1;
  return { ok: true };
}

// ─────────────────────────── Conducción ───────────────────────────

function sourcePower(w: F16World, on: boolean): F16DispatchResult {
  const s = w.source;
  if (s.on === on) return { ok: true };
  if (on && s.tripped) return { ok: false, code: 'TRIPPED' };
  s.on = on;
  if (!on) {
    s.idleSince = -1;
    rearmErrF16(w, 'E20');
  }
  emitF16(w, on ? 'SOURCE_ON' : 'SOURCE_OFF', 'INFO', { c: s.setpointC });
  return { ok: true };
}

function coupleSource(w: F16World, bar: BarId | null, end: 'metal' | 'plastic'): F16DispatchResult {
  const s = w.source;
  if (bar !== null && !w.bars[bar]) return { ok: false, code: 'NO_OBJECT' };
  if (s.bar === bar && (bar === null || s.end === end)) return { ok: true };
  if (s.bar && s.on) {
    // Desacoplar con la fuente encendida: la mordaza caliente queda suelta (F16-E40).
    errF16(w, 'E40', 'UNSAFE_DISMANTLE', 'CRITICAL', { what: 'source' });
    bumpF16(w, 'unsafeDismantle');
    return { ok: false, code: 'SOURCE_ON' };
  }
  s.bar = bar;
  s.end = end;
  s.coupledAt = w.timeS;
  s.idleSince = -1;
  if (!bar) {
    s.tripped = false;
    emitF16(w, 'SOURCE_PARKED', 'INFO');
    return { ok: true };
  }
  if (end === 'plastic') {
    // La mordaza sobre el mango de plástico: la protección detecta sobretemperatura y corta (F16-E16).
    s.tripped = true;
    s.on = false;
    errF16(w, 'E16', 'SOURCE_ON_PLASTIC', 'ALERT');
    return { ok: true };
  }
  const run = recordingF16(w);
  if (run && run.tCouple === null && run.bar === null) {
    run.bar = bar;
    run.tCouple = r2(w.timeS - run.t0);
  }
  emitF16(w, 'SOURCE_COUPLED', 'INFO', { target: bar });
  return { ok: true };
}

function startRecording(w: F16World): F16DispatchResult {
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (!TCS.some((id) => w.tcs[id].connected)) return { ok: false, code: 'NO_CHANNEL' };
  const id = (w.runOrder[w.runOrder.length - 1] ?? 0) + 1;
  const flags: string[] = [];
  if (w.logger.intervalS > LOW_RATE_S) {
    flags.push('LOW_RATE');
    errF16(w, 'E24', 'LOW_RATE', 'WARN', { s: w.logger.intervalS });
  }
  if (!w.evidence.__tcZero) flags.push('NO_ZERO');
  const coupled = w.source.bar && w.source.end === 'metal' ? w.source.bar : null;
  const run: CondRun = {
    id, t0: w.timeS, tEnd: w.timeS, intervalS: w.logger.intervalS, bar: coupled, tCouple: null,
    ch: { tc1: [], tc2: [], tc3: [] },
    where: Object.fromEntries(TCS.map((k) => [k, { bar: w.tcs[k].bar, xCm: w.tcs[k].xCm, tiltDeg: w.tcs[k].tiltDeg, connected: w.tcs[k].connected }])) as CondRun['where'],
    flags,
  };
  // Si la barra ya estaba acoplada (y caliente), el registro no tiene el instante del acople: no hay origen de tiempos.
  if (coupled) flags.push('NO_ORIGIN');
  w.runs[id] = run;
  w.runOrder.push(id);
  while (w.runOrder.length > MAX_RUNS) delete w.runs[w.runOrder.shift()!];
  w.recording = id;
  w.trial++;
  sampleRun(w, run);
  emitF16(w, 'RECORDING_STARTED', 'INFO', { run: id, s: run.intervalS });
  return { ok: true, value: id };
}

function stopRecording(w: F16World): F16DispatchResult {
  const run = recordingF16(w);
  if (!run) return { ok: false, code: 'NOT_RECORDING' };
  run.tEnd = w.timeS;
  w.recording = null;
  if (w.source.on && w.source.bar) w.source.idleSince = w.timeS;
  emitF16(w, 'RECORDING_STOPPED', 'INFO', { run: run.id, s: r2(run.tEnd - run.t0) });
  return { ok: true, value: run.id };
}

function sampleRun(w: F16World, run: CondRun) {
  for (const id of TCS) {
    const a = run.ch[id];
    if (!w.tcs[id].connected) continue;
    if (a.length >= MAX_SAMPLES) continue;
    const v = tcTrueF16(w, id) + gaussF16(w) * w.params.tc.noiseC * w.params.noiseFactor;
    a.push(Math.round(v / w.params.tc.resC));
  }
}

/** Señal de un canal (°C) con sus instantes relativos al inicio del registro (s). */
export function channelF16(run: CondRun, c: TcId, res = 0.1): { t: number[]; x: number[] } {
  const a = run.ch[c] ?? [];
  return { t: a.map((_, k) => k * run.intervalS), x: a.map((v) => r6(v * res)) };
}

/** Retardo del canal: tiempo desde el acople hasta subir DELAY_RISE_K sobre su valor inicial (s), interpolado. */
export function delayOfF16(run: CondRun, c: TcId, res = 0.1): number {
  if (run.tCouple === null) return NaN;
  const d = channelF16(run, c, res);
  if (d.x.length < 2) return NaN;
  const base = d.x[0];
  for (let k = 1; k < d.x.length; k++) {
    if (d.x[k] >= base + DELAY_RISE_K) {
      const a = d.x[k - 1];
      const f = (base + DELAY_RISE_K - a) / (d.x[k] - a || 1);
      return d.t[k - 1] + f * (d.t[k] - d.t[k - 1]) - run.tCouple;
    }
  }
  return NaN;
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF16['kind'], string> = { mass: 'm', volume: 'V', temperature: 'T', ruler: 'x', delay: 'd' };

function addReading(w: F16World, r: Omit<ReadingF16, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number; trial?: number }): ReadingF16 {
  const n = w.readingOrder.length + 1;
  const { trial, ...rest } = r;
  const reading: ReadingF16 = { ...rest, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${trial ?? w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const FLAG_ERR: Record<string, [string, string]> = {
  CUP_NOT_TARED: ['E01', 'CUP_NOT_TARED'],
  LID_OFF: ['E02', 'LID_OPEN'],
  NOT_SOAKED: ['E03', 'METAL_NOT_SOAKED'],
  SLOW_TRANSFER: ['E05', 'SLOW_TRANSFER'],
  DRY_CONTACT: ['E06', 'BLOCK_DRY'],
  NOT_MIXED: ['E07', 'NOT_MIXED'],
  IN_AIR: ['E08', 'PROBE_IN_AIR'],
  SPILLED: ['E13', 'CUP_OVERFLOW'],
  WRONG_BAR: ['E14', 'TC_WRONG_BAR'],
  TRANSIENT: ['E17', 'EQ_TRANSIENT'],
  SOURCE_LEFT_ON: ['E20', 'SOURCE_LEFT_ON'],
  NO_ZERO: ['E21', 'NOT_ZEROED'],
  CLIPPED: ['E22', 'SENSOR_SATURATED'],
  UNPLUGGED: ['E23', 'NO_SIGNAL'],
  LOW_RATE: ['E24', 'LOW_RATE'],
  OCCLUDED: ['E25', 'TC_ON_HANDLE'],
  TILTED: ['E26', 'TC_TILTED_READ'],
  UNCALIBRATED: ['E27', 'PROBE_UNCALIBRATED'],
  DRIFT: ['E28', 'STAND_DRIFT'],
  PARALLAX: ['E29', 'PARALLAX'],
  UNSTABLE: ['E30', 'READ_BEFORE_STABLE'],
  CONFIG_CHANGED: ['E32', 'CONFIG_DURING_RUN'],
  TC_MOVED: ['E32', 'CONFIG_DURING_RUN'],
  POST_IMPACT: ['E39', 'READ_AFTER_IMPACT'],
};
export const FLAG_ERR_F16 = FLAG_ERR;

const raiseFlags = (w: F16World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF16(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF16(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};
const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

function readProbe(w: F16World, id: ProbeId): F16DispatchResult {
  const p = w.params;
  const pr = w.probes[id];
  if (!pr) return { ok: false, code: 'NO_OBJECT' };
  const med = probeMedium(w, id);
  const flags: string[] = [];
  if (!pr.connected) flags.push('UNPLUGGED');
  if (!pr.zeroed) flags.push('NO_ZERO');
  if (!pr.spanned) flags.push('UNCALIBRATED');
  if (!probeSettled(w, id)) flags.push('UNSTABLE');
  let target: string;
  const inCal = pr.place === 'cal';
  switch (pr.place) {
    case 'ice':
      target = 'ice';
      break;
    case 'bath':
      target = blocksIn(w, 'bath').length ? 'metal' : 'bath';
      if (blocksIn(w, 'bath').some((b) => Math.abs(w.blocks[b].T - w.bath.T) > SOAKED_K)) flags.push('NOT_SOAKED');
      if (Math.abs(w.bath.dTdt) > TRANSIENT_KS) flags.push('UNSTABLE');
      break;
    case 'cal':
      target = w.mix.inAt >= 0 ? 'mix' : 'water0';
      if (med.what === 'cupAir') flags.push('IN_AIR');
      else if (Math.abs(w.cup.Tup - w.cup.Tlow) > MIXED_K) flags.push('NOT_MIXED');
      if (Math.abs(med.dTdt) > TRANSIENT_KS) flags.push('TRANSIENT');
      for (const f of w.mix.flags) flags.push(f);
      break;
    default:
      target = 'air';
  }
  const disp = probeDisplayF16(w, id);
  for (const f of disp.flags) flags.push(f);
  const [, , res] = pr.range === 'low' ? p.probe.low : p.probe.high;
  const value = pr.connected ? quant(disp.v + gaussF16(w) * 0.01 * p.noiseFactor, res) : NaN;
  // Configuración de las sondas en el ensayo de mezcla: la primera lectura la fija.
  if (inCal && w.mix.cfg < 0) w.mix.cfg = w.configVersion;
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, id);
  const blocks = pr.place === 'bath' ? blocksIn(w, 'bath') : blocksIn(w, 'cal');
  const r = addReading(w, {
    kind: 'temperature', instrumentId: id, value, unit: '°C', resolution: res, uncertainty: p.uB.probeC, sourceObjectIds: [id, 'meter01', ...blocks], qualityFlags: qf,
    trueValue: med.T, target, trial: inCal ? w.mix.trial : w.trial, setup: { trial: w.mix.trial, metal: inCal ? w.mix.metal : blocks.length === 1 ? w.blocks[blocks[0]].metal : null, probe: id },
  });
  emitF16(w, 'PROBE_READ', warnIf(qf), { inst: id, c: value });
  return { ok: true, id: r.id, value };
}

function readThermometer(w: F16World, viewDeg: number): F16DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 5) {
    flags.push('PARALLAX');
    // Escala de 100 °C en 28 cm: cada cm de corrimiento del ojo sobre la escala son 3,6 °C.
    shift = p.thermo.gapCm * Math.tan(view * DEG) * 3.6;
  }
  if (Math.abs(w.bath.dTdt) > TRANSIENT_KS) flags.push('UNSTABLE');
  const value = quant(w.bath.T + shift, p.thermo.resC);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'thermo01');
  const r = addReading(w, {
    kind: 'temperature', instrumentId: 'thermo01', value, unit: '°C', resolution: p.thermo.resC, uncertainty: p.uB.thermoC, sourceObjectIds: ['thermo01', 'bath01'], qualityFlags: qf,
    trueValue: w.bath.T, target: 'ref',
  });
  emitF16(w, 'THERMO_READ', warnIf(qf), { c: value });
  return { ok: true, id: r.id, value };
}

function readMass(w: F16World): F16DispatchResult {
  const p = w.params;
  const kg = panKg(w);
  if (kg <= 1e-9) return { ok: false, code: 'EMPTY_PAN' };
  const flags: string[] = [];
  if (!w.balance.tared) flags.push('NO_ZERO');
  if (w.timeS < w.balance.settleUntil) flags.push('UNSTABLE');
  let target: string;
  const onPan = blocksIn(w, 'balance');
  if (onPan.length) target = `block_${w.blocks[onPan[0]].metal}`;
  else if (w.cup.water <= 1e-9) target = 'cup';
  else if (w.balance.tared && Math.abs(w.balance.tareKg - w.cup.m) < 0.0005) target = 'water';
  else {
    target = 'cupWater';
    flags.push('CUP_NOT_TARED');
  }
  const truth = (kg - w.balance.tareKg) * 1000;
  const value = quant(truth + (w.balance.tared ? 0 : w.balance.offsetG) + gaussF16(w) * 0.003 * p.noiseFactor, p.balance.resG);
  if ((target === 'water' || target === 'cupWater') && w.cup.place === 'balance') w.mix.weighedKg = w.cup.water;
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'balance01');
  const r = addReading(w, {
    kind: 'mass', instrumentId: 'balance01', value, unit: 'g', resolution: p.balance.resG, uncertainty: p.uB.massG, sourceObjectIds: ['balance01', ...(onPan.length ? onPan : ['cup01'])], qualityFlags: qf,
    trueValue: truth, target, trial: target === 'water' || target === 'cupWater' ? w.mix.trial : w.trial,
    setup: { trial: w.mix.trial, metal: onPan.length ? w.blocks[onPan[0]].metal : null },
  });
  emitF16(w, 'MASS_READ', warnIf(qf), { g: value });
  return { ok: true, id: r.id, value };
}

function readCylinder(w: F16World, viewDeg: number): F16DispatchResult {
  const p = w.params;
  if (w.cylinder.ml <= 0) return { ok: false, code: 'CYL_EMPTY' };
  const flags: string[] = [];
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 5) {
    flags.push('PARALLAX');
    shift = p.cyl.parallaxMl * Math.tan(view * DEG);
  }
  const value = quant(w.cylinder.ml + shift, p.cyl.resMl);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'cyl01');
  const r = addReading(w, {
    kind: 'volume', instrumentId: 'cyl01', value, unit: 'mL', resolution: p.cyl.resMl, uncertainty: p.uB.volMl, sourceObjectIds: ['cyl01', 'jug01'], qualityFlags: qf,
    trueValue: w.cylinder.ml, target: 'water',
  });
  emitF16(w, 'CYLINDER_READ', warnIf(qf), { ml: value });
  return { ok: true, id: r.id, value };
}

function readRuler(w: F16World, target: TcId, viewDeg: number): F16DispatchResult {
  const p = w.params;
  const tc = w.tcs[target];
  if (!tc) return { ok: false, code: 'NO_OBJECT' };
  if (!tc.bar) return { ok: false, code: 'TC_NOT_CLIPPED' };
  const flags: string[] = [];
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 5) {
    flags.push('PARALLAX');
    shift = p.rulerGapCm * Math.tan(view * DEG);
  }
  const value = quant(tc.xCm + shift, p.rulerResCm);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'ruler01');
  const r = addReading(w, {
    kind: 'ruler', instrumentId: 'ruler01', value, unit: 'cm', resolution: p.rulerResCm, uncertainty: p.uB.rulerCm, sourceObjectIds: ['ruler01', target, tc.bar], qualityFlags: qf,
    trueValue: tc.xCm, target, channel: target, setup: { bar: tc.bar, xCm: tc.xCm },
  });
  emitF16(w, 'RULER_READ', warnIf(qf), { cm: value });
  return { ok: true, id: r.id, value };
}

const runFor = (w: F16World, runId?: number) => {
  const id = runId ?? w.runOrder[w.runOrder.length - 1];
  return id !== undefined ? w.runs[id] : undefined;
};

/** Banderas de un canal del registro: las del registro y las de su termopar al empezar. */
function runFlags(w: F16World, run: CondRun, c: TcId): string[] {
  const f = [...run.flags];
  const wh = run.where[c];
  if (!wh.connected || !run.ch[c].length) f.push('UNPLUGGED');
  if (wh.bar && run.bar && wh.bar !== run.bar) f.push('WRONG_BAR');
  if (wh.bar && wh.xCm > w.params.bar.lenCm - w.params.bar.handleCm) f.push('OCCLUDED');
  if (Math.abs(wh.tiltDeg) >= TILT_BAD) f.push('TILTED');
  if (!wh.bar) f.push('UNPLUGGED');
  return [...new Set(f)];
}

function readDelay(w: F16World, c: TcId, runId?: number): F16DispatchResult {
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (!TCS.includes(c)) return { ok: false, code: 'NO_CHANNEL' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  const flags = runFlags(w, run, c);
  const value = flags.includes('NO_ORIGIN') ? NaN : delayOfF16(run, c, w.params.tc.resC);
  if (!Number.isFinite(value) && !flags.includes('NO_ORIGIN')) flags.push('NO_RISE');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'logger01');
  const wh = run.where[c];
  const r = addReading(w, {
    kind: 'delay', instrumentId: 'logger01', value: Number.isFinite(value) ? Math.round(value * 100) / 100 : NaN, unit: 's', resolution: run.intervalS, uncertainty: run.intervalS / Math.sqrt(12),
    sourceObjectIds: ['logger01', c, ...(wh.bar ? [wh.bar] : [])], qualityFlags: qf, trueValue: Number.isFinite(value) ? value : 0, target: 'delay', channel: c, run: run.id,
    setup: { bar: wh.bar, xCm: wh.xCm },
  });
  emitF16(w, 'DELAY_READ', warnIf(qf), { inst: c, s: r.value });
  return { ok: true, id: r.id, value: r.value };
}

function readBarTemp(w: F16World, c: TcId, runId?: number): F16DispatchResult {
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (!TCS.includes(c)) return { ok: false, code: 'NO_CHANNEL' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  const flags = runFlags(w, run, c).filter((f) => f !== 'NO_ORIGIN');
  const d = channelF16(run, c, w.params.tc.resC);
  const value = d.x.length ? d.x[d.x.length - 1] : NaN;
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'logger01');
  const wh = run.where[c];
  const r = addReading(w, {
    kind: 'temperature', instrumentId: 'logger01', value, unit: '°C', resolution: w.params.tc.resC, uncertainty: w.params.uB.tcC, sourceObjectIds: ['logger01', c, ...(wh.bar ? [wh.bar] : [])],
    qualityFlags: qf, trueValue: Number.isFinite(value) ? value : 0, target: 'bar', channel: c, run: run.id, setup: { bar: wh.bar, xCm: wh.xCm },
  });
  emitF16(w, 'BAR_TEMP_READ', warnIf(qf), { inst: c, c: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F16World): F16DispatchResult {
  if (w.bath.on || w.source.on) {
    // Cerrar con la plancha o la fuente encendidas: queda energía entrando al puesto (F16-E40).
    errF16(w, 'E40', 'UNSAFE_DISMANTLE', 'CRITICAL', { what: 'station' });
    bumpF16(w, 'unsafeDismantle');
    return { ok: false, code: w.bath.on ? 'HOTPLATE_ON' : 'SOURCE_ON' };
  }
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (w.holding) return { ok: false, code: 'HANDS_BUSY' };
  if (PROBES.some((id) => w.probes[id].place !== 'rack')) return { ok: false, code: 'PROBES_OUT' };
  rearmErrF16(w, 'E40');
  flagF16(w, 'stationClosed');
  emitF16(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F16World): F16DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (b.code === 'BURN' && w.holding && w.blocks[w.holding].place === 'hand') return { ok: false, code: 'SECURE_FIRST' };
  w.safety.block = null;
  emitF16(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

/** Calor (J) de `a` hacia `b` en el paso con conductancia G (W/K). */
const heat = (G: number, Ta: number, Tb: number, dt: number) => G * (Ta - Tb) * dt;

export function stepF16World(w: F16World): void {
  const p = w.params;
  const g = p.g;
  const dt = p.dtS;
  const t = w.timeS;
  w.tick++;
  const room = w.roomC;
  const E = w.energy;
  // ── Baño: termostato con potencia limitada, pérdida al ambiente y bloques en la canasta.
  const Cb = w.bath.m * p.cWater;
  let dBath = 0;
  if (w.bath.on) {
    const P = Math.max(0, Math.min(p.bath.pMax, p.bath.gain * (w.bath.setpointC - w.bath.T)));
    dBath += P * dt;
    E.qIn += P * dt;
  }
  const lossB = heat(p.bath.loss, w.bath.T, room, dt);
  dBath -= lossB;
  E.qOut += lossB;
  // ── Bloques: según dónde están.
  const dBlock: Record<BlockId, number> = { blockAl: 0, blockCu: 0 };
  const cup = w.cup;
  const Cw = waterC(w);
  let dLow = 0;
  let dUp = 0;
  let dCup = 0;
  const wet = Cw > 1e-9;
  for (const id of BLOCKS) {
    const b = w.blocks[id];
    if (b.place === 'bath') {
      const q = heat(g.blockBath[b.metal], w.bath.T, b.T, dt);
      dBath -= q;
      dBlock[id] += q;
    } else if (b.place === 'cal') {
      if (wet) {
        const q = heat(g.blockWater[b.metal], b.T, cup.Tlow, dt);
        dBlock[id] -= q;
        dLow += q;
      } else if (cup.C > 0) {
        const q = heat(g.blockDry, b.T, cup.T, dt);
        dBlock[id] -= q;
        dCup += q;
      }
    } else {
      // En el aire (soporte, platillo, pinza o mano): convección y evaporación.
      const q = heat(g.blockAir[b.metal], b.T, room, dt);
      dBlock[id] -= q;
      E.qOut += q;
    }
  }
  // ── Calorímetro: zonas del agua, vaso, superficie y camisa.
  const inJacket = cup.place === 'jacket';
  if (wet) {
    const stir = t < cup.stirUntil;
    const qMix = heat(stir ? g.mixStir : g.mixStill, cup.Tlow, cup.Tup, dt);
    dLow -= qMix;
    dUp += qMix;
    if (cup.C > 0) {
      const qcl = heat(g.waterCup * LOW, cup.Tlow, cup.T, dt);
      const qcu = heat(g.waterCup * (1 - LOW), cup.Tup, cup.T, dt);
      dLow -= qcl;
      dUp -= qcu;
      dCup += qcl + qcu;
    }
    const gs = inJacket ? (cup.lid ? g.lidOn : g.lidOff) : g.lidOff;
    const qs = heat(gs, cup.Tup, room, dt);
    dUp -= qs;
    E.qOut += qs;
    if (cup.C <= 0) {
      // Calorímetro ideal sin vaso: la camisa toca el agua directamente.
      const qj = heat(inJacket ? g.jacket : g.open, cup.Tup, room, dt);
      dUp -= qj;
      E.qOut += qj;
    }
  }
  if (cup.C > 0) {
    const qj = heat(inJacket ? g.jacket : g.open, cup.T, room, dt);
    dCup -= qj;
    E.qOut += qj;
  }
  // ── Fuente y barras (Fourier discreto).
  const s = w.source;
  let dSrc = 0;
  if (s.on) {
    const P = Math.max(0, Math.min(p.source.pMax, p.source.gain * (s.setpointC - s.T)));
    dSrc += P * dt;
    E.qIn += P * dt;
  }
  const qsl = heat(p.source.loss, s.T, room, dt);
  dSrc -= qsl;
  E.qOut += qsl;
  const dBar: Record<BarId, number[]> = { barAl: [], barCu: [] };
  for (const id of BARS) {
    const bar = w.bars[id];
    const T = bar.T;
    const N = T.length;
    const { Gk, Gs, C } = barConstants(p, bar.metal);
    const d = new Array<number>(N).fill(0);
    for (let i = 0; i < N - 1; i++) {
      const q = heat(Gk, T[i], T[i + 1], dt);
      d[i] -= q;
      d[i + 1] += q;
    }
    const handle0 = N - Math.round(p.bar.handleCm);
    for (let i = 0; i < N; i++) {
      // Bajo el mango la pérdida lateral es un quinto (aislante); el extremo lejano pierde además por su cara.
      const gl = i >= handle0 ? Gs * 0.2 : Gs;
      const q = heat(gl, T[i], room, dt);
      d[i] -= q;
      E.qOut += q;
    }
    if (s.bar === id && s.end === 'metal' && !s.tripped) {
      // Sin trabar, la reacción de la mordaza corre la barra y el contacto empeora (F16-E28).
      if (!bar.locked && s.on) {
        bar.driftCm = r6(Math.min(1, bar.driftCm + 0.01 * dt));
        const run = recordingF16(w);
        if (bar.driftCm > 0.05) {
          if (run && !run.flags.includes('DRIFT')) run.flags.push('DRIFT');
          if (!w.evidence['latch:drift']) {
            w.evidence['latch:drift'] = 1;
            emitF16(w, 'STAND_DRIFTING', 'WARN', { target: id });
          }
        }
      }
      const Gc = p.source.contact * Math.exp(-bar.driftCm / 0.3);
      const q = heat(Gc, s.T, T[0], dt);
      dSrc -= q;
      d[0] += q;
    }
    dBar[id] = d.map((x) => x / C);
  }
  // ── Aplicación de los flujos.
  const Tb0 = w.bath.T;
  w.bath.T += dBath / Cb;
  w.bath.dTdt = (w.bath.T - Tb0) / dt;
  for (const id of BLOCKS) w.blocks[id].T += dBlock[id] / (w.blocks[id].m * w.blocks[id].c);
  if (wet) {
    const Tm0 = meanWater(w);
    cup.Tlow += dLow / (Cw * LOW);
    cup.Tup += dUp / (Cw * (1 - LOW));
    w.evidence.__dTdtCup = (meanWater(w) - Tm0) / dt;
  } else w.evidence.__dTdtCup = 0;
  if (cup.C > 0) cup.T += dCup / cup.C;
  else cup.T = wet ? meanWater(w) : room;
  if (!wet) {
    cup.Tlow = cup.T;
    cup.Tup = cup.T;
  }
  s.T += dSrc / p.source.C;
  for (const id of BARS) {
    const T = w.bars[id].T;
    const d = dBar[id];
    for (let i = 0; i < T.length; i++) T[i] += d[i];
  }
  // ── Sondas: la punta sigue a su medio con su constante de tiempo (sin capacidad apreciable).
  const k = 1 - Math.exp(-dt / p.probe.tauS);
  for (const id of PROBES) {
    const pr = w.probes[id];
    pr.Tp += (probeMedium(w, id).T - pr.Tp) * k;
  }
  // ── Ensayo de mezcla: tapa abierta con el bloque dentro (F16-E02).
  if (w.mix.inAt >= 0 && blocksIn(w, 'cal').length && !cup.lid) {
    w.mix.lidOffS = r2(w.mix.lidOffS + dt);
    if (w.mix.lidOffS > 5) markMix(w, 'LID_OFF', 'E02', 'LID_OPEN');
  }
  // ── Fuente encendida y acoplada mucho después del último registro (F16-E20).
  if (s.on && s.bar && w.recording === null && s.idleSince >= 0 && t - s.idleSince > p.source.idleS) {
    errF16(w, 'E20', 'SOURCE_LEFT_ON', 'WARN');
    w.evidence.sourceLeftOn = 1;
  }
  w.timeS = r6(t + dt);
  // ── Registrador.
  const run = recordingF16(w);
  if (run) {
    const k2 = Math.round((w.timeS - run.t0) / run.intervalS);
    const want = k2 + 1;
    if (Math.abs(w.timeS - run.t0 - k2 * run.intervalS) < dt / 2 && TCS.some((c) => w.tcs[c].connected && run.ch[c].length < want)) sampleRun(w, run);
    run.tEnd = w.timeS;
  }
}

export function runF16For(w: F16World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF16World(w);
}

export function f16Summary(w: F16World) {
  return {
    bath: r2(w.bath.T),
    cup: r2(meanWater(w)),
    water: r6(w.cup.water),
    src: r2(w.source.T),
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

/** Masa de agua y de metal del puesto (kg) para los balances de masa. */
export function conservedTotalsF16(w: F16World): Record<string, number> {
  return { metalKg: r6(w.blocks.blockAl.m + w.blocks.blockCu.m) };
}

export const meanWaterF16 = meanWater;
export const probeSettledF16 = probeSettled;
