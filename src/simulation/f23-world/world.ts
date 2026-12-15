/**
 * Mundo de F23 — inducción electromagnética con imán móvil y bobina. Paso lógico fijo de 0,05 s (§6) con subpasos de
 * 1 ms mientras algo se mueve o circula corriente; la escena solo dibuja este estado y envía hechos del gesto.
 *
 * - Flujo (§3): Λ(s) de una cadena de dipolos por el devanado real (`models/f23/flux.ts`); la fem es ε = −dΛ/dt =
 *   −(dΛ/ds)·(v_imán − v_bobina). El signo sale de la orientación del imán (N hacia ±x) y de la normal de la bobina.
 * - Circuito (§3): L di/dt + (R_b + R_c) i = ε, resuelto exacto por subpaso (exponencial con ε constante en el
 *   subpaso). Con la carga abierta i = 0 y el voltímetro (10 MΩ) ve la fem; con carga ve R_c·i; en corto casi nada.
 * - Dinámica (§3): el carro con el imán rueda con rozamiento de rodadura; la fuerza magnética F = i·dΛ/ds se opone al
 *   movimiento (Lenz) y frena el carro cuando la bobina está cerrada. La mano lleva el carro cinemáticamente hacia
 *   donde está el puntero, con rapidez limitada; los topes devuelven el carro con restitución.
 * - Balance (§6): ΔK + ½Li² + Q_Joule + Q_roce + Q_golpes − W_mano = 0 (`energy`).
 * - Registrador: voltímetro diferencial (rangos, conversor de 16 bits, cero, ruido sembrado, retardo opcional) y
 *   codificador de posición, muestreados en los instantes exactos de su reloj (no del paso lógico).
 */
import type { F23Command, F23DispatchResult, PpeItem } from './commands';
import type {
  CoilId, F23Object, F23Params, F23Setup, F23World, InductionRun, LoadSetting, Pose, ProbeId, ReadingF23, SeatId,
} from './types';
import { hashRandom } from '../core/rng';
import { bumpF23, emitF23, errF23, flagF23, gaussF23, rearmErrF23 } from './events';
import { CART_MAX, CART_MIN, GEOF23, coilAt, encoderCm } from './geometry';
import { linkage, type FluxGeometry } from '../models/f23/flux';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF23, latchF23, rearmF23, bumpF23, flagF23, errF23 } from './events';

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const r2 = (x: number) => Math.round(x * 100) / 100;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const G = GEOF23;
const COILS: CoilId[] = ['coilA', 'coilB', 'coilC'];
const S12 = Math.sqrt(12);

/** Muestras máximas por canal y registros guardados. */
const MAX_SAMPLES = 8000;
const MAX_RUNS = 14;
/** Distancia (cm) a la bobina dentro de la cual un cambio de sentido cuenta como pasada invertida (F23-E22). */
const REVERSAL_ZONE_CM = 14;
/** Distancia mínima (cm) imán–bobina por encima de la cual la pasada se considera lejana (F23-E34). */
const FAR_CM = 25;
/** Distancia (cm) de las marcas de entrada y salida al centro de la bobina. */
export const GATE_CM = 20;
/** Por debajo de esta rapidez (m/s) la mano deja el carro en reposo al soltarlo. */
const HAND_REST_V = 0.01;
/** Media ventana (cm) del ajuste lineal de la rapidez. */
const SPEED_WIN_CM = 2;

/** Escenarios docentes (§10). */
export const SF23 = {
  NOMINAL: 'F23-S01_nominal',
  ZERO_OFFSET: 'F23-S02_zero_offset',
  SHORT_RANGE: 'F23-S03_reduced_range',
  TOLERANCE: 'F23-S04_geometric_tolerance',
  LAG: 'F23-S05_sensor_lag',
  ENC_INVERTED: 'F23-S06_encoder_inverted',
  MISALIGNED: 'F23-S07_misaligned_setup',
  MATERIALS: 'F23-S08_materials_in_range',
  IDEAL: 'F23-S09_ideal_parameters',
  LOSSES: 'F23-S10_calibrated_losses',
  RESUMED: 'F23-S11_interrupted_resume',
  UNCALIBRATED: 'F23-S12_uncalibrated_instrument',
} as const;

export interface F23WorldSpec {
  objects: F23Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF23World(spec: F23WorldSpec, seed: number, params: F23Params): F23World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F23Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const p: F23Params = structuredClone(params);
  if (has(SF23.IDEAL)) {
    p.scientificMode = 'CURRICULAR';
    p.noiseFactor = 0;
    p.cart.muRoll = 0;
    p.volt.offsetV = 0;
    p.volt.gainSpread = 0;
    p.ohm.spread = 0;
  }
  if (has(SF23.SHORT_RANGE)) p.volt.ranges = [0.2, 2];
  if (has(SF23.LOSSES)) {
    p.cart.muRoll *= 3;
    for (const c of COILS) p.coils[c].R = r4(p.coils[c].R * 1.1);
  }
  if (has(SF23.MATERIALS)) {
    p.magnet.m = r4(p.magnet.m * 0.92);
    p.cart.massKg = 0.4;
  }
  if (has(SF23.ZERO_OFFSET)) p.volt.offsetV = 0.03;
  const realistic = p.scientificMode === 'REALISTIC';
  const rTrue = Object.fromEntries(COILS.map((c) => [c, realistic ? r4(1 + 2 * p.ohm.spread * h(`r${c}`)) : 1])) as Record<CoilId, number>;
  const coil = () => ({ at: 'rack' as const, reversed: false, offsetCm: 0, targetCm: 0, v: 0 });
  const w: F23World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    cart: { xCm: CART_MIN, v: 0, held: false, targetCm: CART_MIN, clip: true, lastHit: 0, pushCm: 0 },
    magnet: { on: 'cart', flipped: false, keeper: true, chip: 1 },
    coils: { coilA: coil(), coilB: coil(), coilC: coil() },
    seats: { mid: { screwed: false }, end: { screwed: false } },
    current: 0, emf: 0, vTerm: 0,
    probes: { red: { coil: null, term: 'p' }, black: { coil: null, term: 'n' } },
    load: { coil: null, setting: 'open' },
    ohm: { nulled: false, leadOhm: p.ohm.leadOhm, settleUntil: 0 },
    encoder: { connected: false, dir: has(SF23.ENC_INVERTED) ? -1 : 1 },
    logger: {
      on: false, rateHz: p.rates.includes(1000) ? 1000 : p.rates[0], rangeIdx: has(SF23.SHORT_RANGE) ? 0 : Math.min(1, p.volt.ranges.length - 1), zeroed: false,
      offsetV: realistic || has(SF23.ZERO_OFFSET) ? r6((h('off') > 0 ? 1 : -1) * p.volt.offsetV * (0.6 + 0.4 * (h('offm') + 0.5))) : 0,
      gain: has(SF23.UNCALIBRATED) ? 1.03 : realistic ? r6(1 + 2 * p.volt.gainSpread * h('gain')) : 1,
      lagS: has(SF23.LAG) ? 0.004 : 0, lagV: 0, settleUntil: 0,
    },
    rTrue,
    recording: null, runs: {}, runOrder: [],
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { e0: 0, hand: 0, joule: 0, friction: 0, impact: 0 },
    initialTotals: { massKg: 0 },
  };
  if (has(SF23.MISALIGNED)) {
    w.coils.coilA.at = 'mid';
    w.coils.coilA.offsetCm = 12;
    w.coils.coilA.targetCm = 12;
  }
  if (has(SF23.TOLERANCE)) {
    w.coils.coilA.at = 'mid';
    w.coils.coilA.offsetCm = 0.02;
    w.coils.coilA.targetCm = 0.02;
  }
  if (has(SF23.UNCALIBRATED)) p.calibration.logger01 = 'pending';
  w.initialTotals = { massKg: totalMassF23(w) };
  return w;
}

// ─────────────────────────── Consultas ───────────────────────────

/** Masa del carro con lo que lleva (kg). */
export const cartMassF23 = (w: F23World) => w.params.cart.massKg + (w.magnet.on === 'cart' ? w.params.magnet.massKg : 0);

/** Masa total del instrumental móvil (kg): no cambia. */
export function totalMassF23(w: F23World): number {
  return w.params.cart.massKg + w.params.magnet.massKg + COILS.reduce((s, c) => s + coilMassKg(w, c), 0);
}
/** Masa de cobre de una bobina (kg) a partir de su resistencia, vueltas y radio medio (ρ_Cu, densidad). */
export const coilMassKg = (w: F23World, c: CoilId) => {
  const s = w.params.coils[c];
  const len = s.N * 2 * Math.PI * ((s.r1 + s.r2) / 2);
  return r4(((1.72e-8 * len * len) / s.R) * 8960);
};
export const conservedTotalsF23 = (w: F23World) => ({ massKg: totalMassF23(w) });

/** Geometría de flujo de una bobina con el imán actual. */
export function fluxGeometry(w: F23World, c: CoilId): FluxGeometry {
  const p = w.params;
  const s = p.coils[c];
  return { m: p.magnet.m, magnetLen: p.magnet.len, dipoles: p.magnet.dipoles, N: s.N, r1: s.r1, r2: s.r2, len: s.len, radialNodes: p.radialNodes, mu0: p.mu0 };
}

/** Momento efectivo relativo (guarda puesta, astillado) y signo (imán invertido × bobina invertida). */
function couplingSign(w: F23World, c: CoilId): number {
  if (w.magnet.on !== 'cart') return 0;
  const k = (w.magnet.keeper ? w.params.magnet.keeperFactor : 1) * w.magnet.chip;
  return k * (w.magnet.flipped ? -1 : 1) * (w.coils[c].reversed ? -1 : 1);
}

/** Λ (Wb) y dΛ/ds (Wb/m) de una bobina montada con el imán en `xCm`. */
export function linkageF23(w: F23World, c: CoilId, xCm = w.cart.xCm): { lambda: number; dlds: number } {
  const st = w.coils[c];
  if (st.at !== 'mid' && st.at !== 'end') return { lambda: 0, dlds: 0 };
  const k = couplingSign(w, c);
  if (!k) return { lambda: 0, dlds: 0 };
  const s = (xCm - (G.seats[st.at].x + st.offsetCm)) / 100;
  const l = linkage(fluxGeometry(w, c), s);
  return { lambda: k * l.lambda, dlds: k * l.dlds };
}

/** Distancia (cm) del imán al centro de una bobina montada (Infinity si no lo está). */
export function magnetDistanceCm(w: F23World, c: CoilId): number {
  const st = w.coils[c];
  if (st.at !== 'mid' && st.at !== 'end') return Infinity;
  return Math.abs(w.cart.xCm - (G.seats[st.at].x + st.offsetCm));
}

/** Resistencia de la carga (Ω) o Infinity si está abierta o no conectada a esa bobina. */
export function loadOhmF23(w: F23World, c: CoilId): number {
  if (w.load.coil !== c || w.load.setting === 'open') return Infinity;
  return w.load.setting === 0 ? w.params.shortOhm : w.load.setting;
}

export const coilROhm = (w: F23World, c: CoilId) => w.params.coils[c].R * w.rTrue[c];

/** Las puntas: conectadas bien, invertidas o abiertas, y a qué bobina. */
export function probeStateF23(w: F23World): { coil: CoilId | null; sign: number; state: 'ok' | 'swapped' | 'open' } {
  const r = w.probes.red;
  const b = w.probes.black;
  if (!r.coil || !b.coil || r.coil !== b.coil || r.term === b.term) return { coil: null, sign: 0, state: 'open' };
  return r.term === 'p' ? { coil: r.coil, sign: 1, state: 'ok' } : { coil: r.coil, sign: -1, state: 'swapped' };
}

/** Bobina con el circuito cerrado (carga conectada y no abierta) o null. */
export const loadedCoilF23 = (w: F23World): CoilId | null => (w.load.coil && w.load.setting !== 'open' && isMounted(w, w.load.coil) ? w.load.coil : null);

const isMounted = (w: F23World, c: CoilId) => w.coils[c].at === 'mid' || w.coils[c].at === 'end';

/** Fem (V) de una bobina con la velocidad relativa actual. */
export function emfOfF23(w: F23World, c: CoilId): number {
  if (!isMounted(w, c)) return 0;
  return -linkageF23(w, c).dlds * (w.cart.v - w.coils[c].v);
}

/** Tensión en bornes (V) de una bobina: la fem si está abierta; R_carga·i si la carga la cierra. */
export function terminalVF23(w: F23World, c: CoilId): number {
  if (loadedCoilF23(w) === c) return loadOhmF23(w, c) * w.current;
  return emfOfF23(w, c);
}

/** ¿El carro o una bobina se mueven, o circula corriente? */
export function movingF23(w: F23World): boolean {
  if (Math.abs(w.cart.v) > 1e-5 || Math.abs(w.current) > 1e-7) return true;
  if (w.cart.held && Math.abs(w.cart.targetCm - w.cart.xCm) > 1e-4) return true;
  return COILS.some((c) => Math.abs(w.coils[c].v) > 1e-6 || Math.abs(w.coils[c].targetCm - w.coils[c].offsetCm) > 1e-4);
}

/** El carro se mueve de verdad (para la seguridad del cierre). */
export const cartMovingF23 = (w: F23World) => Math.abs(w.cart.v) > 1e-3 || w.cart.held;

export const recordingF23 = (w: F23World) => (w.recording !== null ? w.runs[w.recording] ?? null : null);

const vRange = (w: F23World) => w.params.volt.ranges[w.logger.rangeIdx] ?? w.params.volt.ranges[0];
const vLsb = (w: F23World) => (2 * vRange(w)) / 2 ** w.params.volt.bits;

/** Lo que muestra el voltímetro ahora (V), sin ruido (para la pantalla en vivo). */
export function voltDisplayF23(w: F23World): number {
  if (!w.logger.on) return NaN;
  const pr = probeStateF23(w);
  if (pr.state === 'open') return 0;
  const raw = w.logger.lagS > 0 ? w.logger.lagV : pr.sign * terminalVF23(w, pr.coil!);
  const v = raw * w.logger.gain + (w.logger.zeroed ? 0 : w.logger.offsetV);
  const R = vRange(w);
  return Math.max(-R, Math.min(R, quantizeReading(v, vLsb(w))));
}

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F23Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F23Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'liftMagnet', 'placeMagnet', 'setClip', 'setKeeper', 'dragCart', 'releaseCart', 'stopRecording', 'loggerPower',
]);
/** Comandos que cambian la configuración del registro (versión de configuración). */
const CONFIG = new Set<F23Command['type']>(['setRange', 'setRate', 'zeroVoltmeter', 'connectProbe', 'connectEncoder', 'setEncoderDir', 'setLoad', 'connectLoad', 'mountCoil', 'unmountCoil', 'placeMagnet']);

export function dispatchF23(w: F23World, cmd: F23Command): F23DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  const snap = configSnap(w);
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type) && configSnap(w) !== snap) w.configVersion++;
  return res;
}

const configSnap = (w: F23World) => {
  const l = w.logger;
  return `${l.rangeIdx}|${l.rateHz}|${l.zeroed}|${w.probes.red.coil}${w.probes.red.term}|${w.probes.black.coil}${w.probes.black.term}|${w.encoder.connected}|${w.encoder.dir}|${w.load.coil}|${w.load.setting}|${COILS.map((c) => `${w.coils[c].at}${w.coils[c].reversed}`).join()}|${w.magnet.flipped}`;
};

/** Marca el registro en curso (una vez) y cuenta el error de técnica. */
function markRun(w: F23World, flag: string, code: string, event: string, params?: Record<string, number | string>) {
  const run = recordingF23(w);
  if (!run) return;
  if (!run.flags.includes(flag)) run.flags.push(flag);
  errF23(w, code, event, 'WARN', params);
}

function route(w: F23World, cmd: F23Command): F23DispatchResult {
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
    // Bobinas y soporte
    case 'mountCoil':
      return mountCoil(w, cmd.coil, cmd.seat, !!cmd.reversed);
    case 'unmountCoil':
      return unmountCoil(w, cmd.coil);
    case 'dropCoil':
      return dropCoil(w, cmd.coil, num(cmd.heightCm));
    case 'setScrew': {
      if (!(cmd.seat in w.seats)) return { ok: false, code: 'UNKNOWN' };
      w.seats[cmd.seat].screwed = !!cmd.on;
      emitF23(w, cmd.on ? 'SCREW_TIGHT' : 'SCREW_LOOSE', 'INFO', { seat: cmd.seat });
      return { ok: true };
    }
    case 'slideCoil':
      return slideCoil(w, num(cmd.cm));
    // Carro e imán
    case 'dragCart':
      return dragCart(w, num(cmd.xCm, w.cart.xCm));
    case 'releaseCart':
      if (!w.cart.held) return { ok: true };
      w.cart.held = false;
      w.cart.pushCm = 0;
      if (Math.abs(w.cart.v) < HAND_REST_V) {
        // La mano deja el carro casi quieto: queda en reposo (el resto de energía cinética lo absorbe la mano).
        w.energy.hand -= 0.5 * cartMassF23(w) * w.cart.v * w.cart.v;
        w.cart.v = 0;
      }
      return { ok: true };
    case 'setClip':
      if (w.magnet.on !== 'cart') return { ok: false, code: 'NO_MAGNET' };
      w.cart.clip = !!cmd.on;
      return { ok: true };
    case 'liftMagnet':
      return liftMagnet(w);
    case 'placeMagnet':
      return placeMagnet(w, !!cmd.flipped, num(cmd.dropCm));
    case 'setKeeper':
      return setKeeper(w, !!cmd.on);
    // Circuito
    case 'connectProbe':
      return connectProbe(w, cmd.probe, cmd.coil, cmd.term);
    case 'connectLoad':
      return connectLoad(w, cmd.coil);
    case 'setLoad':
      return setLoad(w, cmd.setting);
    case 'connectEncoder':
      w.encoder.connected = !!cmd.on;
      if (!cmd.on) markRun(w, 'PROBE_REMOVED', 'E02', 'LEAD_REMOVED_DURING_RUN', { what: 'encoder' });
      return { ok: true };
    case 'setEncoderDir':
      if (cmd.dir !== 1 && cmd.dir !== -1) return { ok: false, code: 'UNKNOWN' };
      if (w.recording !== null) return { ok: false, code: 'RECORDING' };
      w.encoder.dir = cmd.dir;
      return { ok: true };
    case 'loggerPower':
      return loggerPower(w, !!cmd.on);
    case 'zeroVoltmeter':
      return zeroVoltmeter(w);
    case 'setRange': {
      const idx = Math.round(num(cmd.idx));
      if (idx < 0 || idx >= w.params.volt.ranges.length) return { ok: false, code: 'BAD_RANGE' };
      if (idx !== w.logger.rangeIdx) markRun(w, 'RANGE_CHANGED', 'E07', 'RANGE_CHANGED_DURING_RUN');
      w.logger.rangeIdx = idx;
      return { ok: true };
    }
    case 'setRate': {
      const hz = Math.round(num(cmd.hz));
      if (!w.params.rates.includes(hz)) return { ok: false, code: 'BAD_RATE' };
      if (w.recording !== null) return { ok: false, code: 'RECORDING' };
      w.logger.rateHz = hz;
      return { ok: true };
    }
    case 'startRecording':
      return startRecording(w);
    case 'stopRecording':
      return stopRecording(w);
    case 'nullOhmmeter':
      w.ohm.nulled = true;
      w.ohm.settleUntil = r6(w.timeS + w.params.ohm.settleS);
      emitF23(w, 'OHM_NULLED', 'INFO');
      return { ok: true };
    case 'measureResistance':
      return measureResistance(w, cmd.coil);
    // Lecturas
    case 'readPeak':
      return readPeak(w, cmd.sign === -1 ? -1 : 1, cmd.run);
    case 'readArea':
      return readArea(w, cmd.lobe === 2 ? 2 : 1, cmd.run);
    case 'readSpeed':
      return readSpeed(w, cmd.at === 'in' || cmd.at === 'out' ? cmd.at : 'coil', cmd.run);
    case 'readEnergy':
      return readEnergy(w, cmd.run);
    // Cierre
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) {
        if (w.recording !== null) stopRecording(w);
        w.cart.held = false;
      }
      emitF23(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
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

function startWork(w: F23World): F23DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF23(w, `err:${PPE_ERR[k][0]}`);
      emitF23(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF23(w, 'ppe');
  emitF23(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F23World, target: string): F23DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF23(w, `inspected:${target}`);
  const p = w.params;
  switch (o.kind) {
    case 'rail':
      emitF23(w, 'INSPECT_RAIL', 'INFO', { cm: G.rail.x1 - G.rail.x0 });
      break;
    case 'cart':
      emitF23(w, 'INSPECT_CART', 'INFO', { g: r2(p.cart.massKg * 1000), gm: r2(p.magnet.massKg * 1000) });
      break;
    case 'magnet':
      emitF23(w, w.magnet.keeper ? 'INSPECT_MAGNET' : 'INSPECT_MAGNET_OPEN', 'INFO', { pole: w.magnet.flipped ? 'S' : 'N' });
      break;
    case 'coil': {
      const c = p.coils[o.id as CoilId];
      emitF23(w, c.solid ? 'INSPECT_COIL_SOLID' : 'INSPECT_COIL', 'INFO', { n: c.N, id: o.id.slice(-1) });
      break;
    }
    case 'stand':
      emitF23(w, 'INSPECT_STAND', 'INFO', { seat: o.id === 'stand_mid' ? 'central' : 'del extremo' });
      break;
    case 'logger':
      emitF23(w, 'INSPECT_LOGGER', 'INFO', { v: p.volt.ranges.join(' / '), hz: p.rates[p.rates.length - 1] });
      break;
    case 'probes':
      emitF23(w, 'INSPECT_PROBES', 'INFO');
      break;
    case 'load':
      emitF23(w, 'INSPECT_LOAD', 'INFO');
      break;
    case 'ohmmeter':
      emitF23(w, 'INSPECT_OHM', 'INFO', { res: p.ohm.resOhm });
      break;
    case 'encoder':
      emitF23(w, 'INSPECT_ENCODER', 'INFO', { mm: p.encoder.resCm * 10 });
      break;
    case 'rack':
      emitF23(w, 'INSPECT_RACK', 'INFO');
      break;
    default:
      emitF23(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand', 'rack01']);

function setPose(w: F23World, id: string, pose: Pose, support?: string): F23DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (pose.z < -0.02) {
    // Un sólido no atraviesa la mesada (F23-E15): el movimiento se detiene en el contacto.
    errF23(w, 'E15', 'THROUGH_BENCH', 'WARN', { id });
    return { ok: false, code: 'COLLISION' };
  }
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  const coil = id in w.coils ? w.coils[id as CoilId] : null;
  // Una bobina montada sale de su asiento con unmountCoil; aquí solo va de la mano al portabobinas y viceversa.
  if (coil && (coil.at === 'mid' || coil.at === 'end')) return { ok: false, code: 'MOUNTED' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  if (coil && support) coil.at = support === 'hand' ? 'hand' : 'rack';
  return { ok: true };
}

function resetLedger(w: F23World) {
  w.energy = { e0: mechEnergyF23(w), hand: 0, joule: 0, friction: 0, impact: 0 };
}

/** Energía cinética del carro + magnética de la bobina cerrada (J). */
export function mechEnergyF23(w: F23World): number {
  const c = loadedCoilF23(w);
  const L = c ? w.params.coils[c].L : 0;
  return 0.5 * cartMassF23(w) * w.cart.v * w.cart.v + 0.5 * L * w.current * w.current;
}

/** Desbalance del libro de energía (J). */
export function energyResidualF23(w: F23World): number {
  const e = w.energy;
  return mechEnergyF23(w) + e.joule + e.friction + e.impact - e.hand - e.e0;
}

// ─────────────────────────── Bobinas ───────────────────────────

function mountCoil(w: F23World, c: CoilId, seat: SeatId, reversed: boolean): F23DispatchResult {
  if (!(c in w.coils) || !(seat in w.seats)) return { ok: false, code: 'UNKNOWN' };
  const st = w.coils[c];
  if (st.at === seat) {
    if (st.reversed === reversed) return { ok: true };
    if (w.seats[seat].screwed) {
      errF23(w, 'E14', 'FORCED_SCREWED', 'WARN', { id: c });
      return { ok: false, code: 'SCREWED' };
    }
  } else {
    if (st.at === 'mid' || st.at === 'end') {
      if (w.seats[st.at].screwed) {
        errF23(w, 'E14', 'FORCED_SCREWED', 'WARN', { id: c });
        return { ok: false, code: 'SCREWED' };
      }
    }
    const other = coilAt(w, seat);
    if (other && other !== c) {
      // Dos sólidos en el mismo asiento (F23-E16): el encaje se rechaza.
      errF23(w, 'E16', 'SEAT_OCCUPIED', 'WARN', { seat });
      return { ok: false, code: 'OCCUPIED' };
    }
    if (seat === 'mid' && w.params.coils[c].solid) {
      // La bobina maciza no deja pasar el carril (F23-E16).
      errF23(w, 'E16', 'NO_BORE', 'WARN', { id: c });
      return { ok: false, code: 'NO_BORE' };
    }
    if (seat === 'mid' && Math.abs(w.cart.xCm - G.seats.mid.x) < G.coil.len / 2 + G.cart.half + 1) return { ok: false, code: 'CART_IN_WAY' };
  }
  if (w.recording !== null) markRun(w, 'MIXED', 'E35', 'SERIES_MIXED', { id: c });
  st.at = seat;
  st.reversed = reversed;
  st.offsetCm = 0;
  st.targetCm = 0;
  st.v = 0;
  const o = w.objects[c];
  if (o) o.support = `stand_${seat}`;
  emitF23(w, reversed ? 'COIL_MOUNTED_REVERSED' : 'COIL_MOUNTED', 'INFO', { id: c.slice(-1), seat });
  return { ok: true };
}

function unmountCoil(w: F23World, c: CoilId): F23DispatchResult {
  if (!(c in w.coils)) return { ok: false, code: 'UNKNOWN' };
  const st = w.coils[c];
  if (st.at === 'rack') return { ok: true };
  if ((st.at === 'mid' || st.at === 'end') && w.seats[st.at].screwed) {
    errF23(w, 'E14', 'FORCED_SCREWED', 'WARN', { id: c });
    return { ok: false, code: 'SCREWED' };
  }
  if (st.at === 'mid' && cartMovingF23(w) && magnetDistanceCm(w, c) < 30) {
    errF23(w, 'E19', 'UNSAFE_DISMANTLE', 'CRITICAL', { what: c });
    return { ok: false, code: 'MOVING' };
  }
  if (w.recording !== null) markRun(w, 'MIXED', 'E35', 'SERIES_MIXED', { id: c });
  detachLeads(w, c);
  st.at = 'rack';
  st.reversed = false;
  st.offsetCm = 0;
  st.targetCm = 0;
  st.v = 0;
  const o = w.objects[c];
  if (o) o.support = 'rack01';
  if (loadedCoilF23(w) === null) w.current = 0;
  emitF23(w, 'COIL_UNMOUNTED', 'INFO', { id: c.slice(-1) });
  return { ok: true };
}

/** Al sacar una bobina, las pinzas enganchadas a sus bornes quedan sueltas. */
function detachLeads(w: F23World, c: CoilId) {
  for (const pid of ['red', 'black'] as ProbeId[]) if (w.probes[pid].coil === c) w.probes[pid].coil = null;
  if (w.load.coil === c) w.load.coil = null;
}

/** Soltar una bobina en el aire, fuera de un asiento (F23-E13): cae, golpea la mesada y vuelve al portabobinas. */
function dropCoil(w: F23World, c: CoilId, heightCm: number): F23DispatchResult {
  if (!(c in w.coils)) return { ok: false, code: 'UNKNOWN' };
  if (w.coils[c].at === 'mid' || w.coils[c].at === 'end') return { ok: false, code: 'MOUNTED' };
  if (heightCm > 2) {
    errF23(w, 'E13', 'COIL_DROPPED', 'WARN', { id: c.slice(-1), cm: r2(heightCm) });
    bumpF23(w, 'drops');
  }
  w.coils[c].at = 'rack';
  const o = w.objects[c];
  if (o) {
    o.support = 'rack01';
    o.pose = { x: G.rack.slots[c], y: G.rack.y, z: G.rack.h, rotationRad: 0 };
  }
  return { ok: true };
}

function slideCoil(w: F23World, cm: number): F23DispatchResult {
  const c = coilAt(w, 'mid');
  if (!c) return { ok: false, code: 'NO_COIL' };
  if (w.seats.mid.screwed) {
    errF23(w, 'E14', 'FORCED_SCREWED', 'WARN', { id: c });
    return { ok: false, code: 'SCREWED' };
  }
  const lim = G.seats.mid.slide;
  w.coils[c].targetCm = r4(clamp(cm, -lim, lim));
  return { ok: true };
}

// ─────────────────────────── Carro e imán ───────────────────────────

function dragCart(w: F23World, xCm: number): F23DispatchResult {
  if (w.magnet.on === 'hand') return { ok: false, code: 'MAGNET_IN_HAND' };
  if (!w.cart.held) {
    w.cart.held = true;
    resetLedger(w);
  }
  w.cart.targetCm = r4(clamp(xCm, CART_MIN - 10, CART_MAX + 10));
  return { ok: true };
}

function liftMagnet(w: F23World): F23DispatchResult {
  if (w.magnet.on === 'hand') return { ok: true };
  if (w.magnet.on === 'cart' && cartMovingF23(w)) return { ok: false, code: 'MOVING' };
  if (!w.magnet.keeper) {
    // Un imán de NdFeB sin su guarda salta hacia el acero cercano y pellizca (F23-E18): se rechaza.
    errF23(w, 'E18', 'MAGNET_UNGUARDED', 'CRITICAL');
    bumpF23(w, 'pinch');
    return { ok: false, code: 'KEEPER_FIRST' };
  }
  if (w.magnet.on === 'cart' && w.cart.clip) return { ok: false, code: 'CLIP_ON' };
  if (w.recording !== null) markRun(w, 'MIXED', 'E35', 'SERIES_MIXED', { id: 'magnet' });
  w.magnet.on = 'hand';
  w.current = 0;
  resetLedger(w);
  const o = w.objects.magnet01;
  if (o) o.support = 'hand';
  return { ok: true };
}

function placeMagnet(w: F23World, flipped: boolean, dropCm: number): F23DispatchResult {
  if (w.magnet.on !== 'hand' && w.magnet.on !== 'bench') return { ok: false, code: 'NOT_HELD' };
  if (cartMovingF23(w)) return { ok: false, code: 'MOVING' };
  if (dropCm > 2) {
    // Soltarlo desde arriba: golpea la cuna y se astilla (pierde momento; F23-E32).
    errF23(w, 'E32', 'MAGNET_DROPPED', 'WARN', { cm: r2(dropCm) });
    if (w.magnet.chip >= 1) w.magnet.chip = r4(1 - w.params.magnet.chipLoss);
    markRun(w, 'DROP', 'E32', 'MAGNET_DROPPED', { cm: r2(dropCm) });
  }
  w.magnet.on = 'cart';
  w.magnet.flipped = flipped;
  const o = w.objects.magnet01;
  if (o) {
    o.support = 'cart01';
    o.pose = { x: w.cart.xCm, y: G.axisY, z: G.axisZ - G.magnet.r, rotationRad: 0 };
  }
  resetLedger(w);
  emitF23(w, flipped ? 'MAGNET_PLACED_FLIPPED' : 'MAGNET_PLACED', 'INFO');
  return { ok: true };
}

function setKeeper(w: F23World, on: boolean): F23DispatchResult {
  if (w.magnet.on === 'hand' && !on) {
    errF23(w, 'E18', 'MAGNET_UNGUARDED', 'CRITICAL');
    return { ok: false, code: 'KEEPER_FIRST' };
  }
  if (w.magnet.keeper === on) return { ok: true };
  if (cartMovingF23(w)) return { ok: false, code: 'MOVING' };
  w.magnet.keeper = on;
  if (w.recording !== null) markRun(w, 'MIXED', 'E35', 'SERIES_MIXED', { id: 'keeper' });
  return { ok: true };
}

// ─────────────────────────── Circuito ───────────────────────────

function connectProbe(w: F23World, probe: ProbeId, coil: CoilId | null, term: 'p' | 'n'): F23DispatchResult {
  if (probe !== 'red' && probe !== 'black') return { ok: false, code: 'UNKNOWN' };
  if (coil !== null && !(coil in w.coils)) return { ok: false, code: 'UNKNOWN' };
  if (term !== 'p' && term !== 'n') return { ok: false, code: 'UNKNOWN' };
  const pr = w.probes[probe];
  if (!coil && pr.coil) markRun(w, 'PROBE_REMOVED', 'E02', 'LEAD_REMOVED_DURING_RUN', { what: probe });
  pr.coil = coil;
  pr.term = term;
  w.logger.settleUntil = r6(w.timeS + w.params.volt.settleS);
  w.logger.zeroed = false;
  return { ok: true };
}

function connectLoad(w: F23World, coil: CoilId | null): F23DispatchResult {
  if (coil !== null && !(coil in w.coils)) return { ok: false, code: 'UNKNOWN' };
  if (w.load.coil !== coil && w.load.setting !== 'open') markRun(w, 'LOAD_CHANGED', 'E37', 'LOAD_CHANGED_DURING_RUN');
  w.load.coil = coil;
  if (!loadedCoilF23(w)) w.current = 0;
  resetLedger(w);
  return { ok: true };
}

const LOADS: LoadSetting[] = ['open', 10, 1, 0];

function setLoad(w: F23World, setting: LoadSetting): F23DispatchResult {
  if (!LOADS.includes(setting)) return { ok: false, code: 'UNKNOWN' };
  if (setting !== w.load.setting && w.load.coil) markRun(w, 'LOAD_CHANGED', 'E37', 'LOAD_CHANGED_DURING_RUN');
  w.load.setting = setting;
  if (!loadedCoilF23(w)) w.current = 0;
  resetLedger(w);
  return { ok: true };
}

function loggerPower(w: F23World, on: boolean): F23DispatchResult {
  if (!on && w.recording !== null) {
    // Apagar con el registro en marcha: no hay lecturas nuevas (F23-E01).
    errF23(w, 'E01', 'LOGGER_OFF_DURING_RUN', 'WARN');
    stopRecording(w);
  }
  w.logger.on = on;
  if (on) {
    w.logger.settleUntil = r6(w.timeS + w.params.volt.settleS);
    w.logger.zeroed = false;
  }
  return { ok: true };
}

function zeroVoltmeter(w: F23World): F23DispatchResult {
  if (!w.logger.on) {
    errF23(w, 'E01', 'LOGGER_OFF', 'WARN');
    return { ok: false, code: 'LOGGER_OFF' };
  }
  if (probeStateF23(w).state === 'open') return { ok: false, code: 'PROBES_OPEN' };
  if (movingF23(w)) return { ok: false, code: 'MOVING' };
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  w.logger.zeroed = true;
  w.logger.settleUntil = r6(w.timeS + w.params.volt.settleS);
  flagF23(w, 'voltZeroed');
  emitF23(w, 'VOLT_ZEROED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── Registros ───────────────────────────

function setupOf(w: F23World): F23Setup {
  const pr = probeStateF23(w);
  const c = pr.coil ?? coilAt(w, 'mid') ?? coilAt(w, 'end');
  const st = c ? w.coils[c] : null;
  return {
    coil: c, seat: st && (st.at === 'mid' || st.at === 'end') ? st.at : null, reversed: !!st?.reversed, flipped: w.magnet.flipped, keeper: w.magnet.keeper,
    load: w.load.coil && w.load.coil === c ? w.load.setting : 'none', probes: pr.state, encoder: w.encoder.connected, encoderDir: w.encoder.dir,
    rateHz: w.logger.rateHz, rangeV: vRange(w), zeroed: w.logger.zeroed, run: w.trial,
    N: c ? w.params.coils[c].N : 0, R: c ? r6(coilROhm(w, c)) : 0, L: c ? w.params.coils[c].L : 0,
  };
}

/** Centro (cm de la mesada) de la bobina de un registro. */
const runCoilX = (_w: F23World, run: InductionRun) => {
  const c = run.setup.coil;
  if (!c || !run.setup.seat) return NaN;
  return G.seats[run.setup.seat].x + ((run as InductionRun & { coilOffset?: number }).coilOffset ?? 0);
};

function startRecording(w: F23World): F23DispatchResult {
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (!w.logger.on) {
    errF23(w, 'E01', 'LOGGER_OFF', 'WARN');
    return { ok: false, code: 'LOGGER_OFF' };
  }
  if (w.runOrder.length >= MAX_RUNS) {
    const old = w.runOrder.shift()!;
    delete w.runs[old];
  }
  w.trial++;
  const id = w.trial;
  const flags: string[] = [];
  const setup = setupOf(w);
  if (setup.probes === 'open') flags.push('UNPLUGGED');
  if (setup.probes === 'swapped') flags.push('PROBES_SWAPPED');
  if (!setup.encoder) flags.push('NO_ENCODER');
  if (setup.encoderDir === -1) flags.push('ENC_INVERTED');
  if (!setup.zeroed) flags.push('NO_ZERO');
  if (w.timeS < w.logger.settleUntil) flags.push('UNSTABLE');
  if (setup.reversed) flags.push('COIL_REVERSED');
  if (setup.keeper) flags.push('KEEPER_ON');
  if (setup.load === 0) flags.push('SHORTED');
  // Evidencia del montaje al grabar (§5, etapas 1 y 2): queda fijada aunque luego se desmonte.
  if (setup.coil === 'coilA' && setup.seat === 'mid' && !setup.reversed && w.seats.mid.screwed && !setup.flipped && !setup.keeper && w.cart.clip) flagF23(w, 'setup:orient');
  if (setup.probes === 'ok' && setup.seat === 'mid' && setup.encoder && setup.encoderDir === 1 && setup.zeroed) flagF23(w, 'setup:circuit');
  const c = setup.coil;
  const run: InductionRun & { coilOffset?: number } = {
    id, t0: w.timeS, tEnd: w.timeS, rateHz: w.logger.rateHz, ch: { V: [], x: [] }, lsb: { V: vLsb(w), x: w.params.encoder.resCm }, rangeV: vRange(w), flags,
    trial: id, setup, truth: { lambdaMax: 0, vMax: 0, epsMax: 0, epsMin: 0, minDistCm: c ? magnetDistanceCm(w, c) : Infinity, moved: false, reversals: 0 },
  };
  run.coilOffset = c ? w.coils[c].offsetCm : 0;
  if (!Number.isFinite(run.truth.minDistCm)) run.truth.minDistCm = 9999;
  w.runs[id] = run;
  w.runOrder.push(id);
  w.recording = id;
  // Primera muestra en t = 0.
  sampleAt(w, run, w.timeS, sampleState(w));
  emitF23(w, 'RECORDING_STARTED', 'INFO', { run: id, hz: run.rateHz });
  return { ok: true, value: id };
}

function stopRecording(w: F23World): F23DispatchResult {
  const run = recordingF23(w);
  if (!run) return { ok: false, code: 'NOT_RECORDING' };
  run.tEnd = w.timeS;
  w.recording = null;
  emitF23(w, 'RECORDING_STOPPED', 'INFO', { run: run.id, n: run.ch.V.length });
  return { ok: true, value: run.id };
}

/** Estado instantáneo para el muestreo: tensión verdadera que ve el voltímetro (V, antes del retardo) y posición (cm). */
interface SampleState {
  v: number;
  x: number;
}

function sampleState(w: F23World): SampleState {
  const pr = probeStateF23(w);
  let v = 0;
  if (pr.state !== 'open') v = pr.sign * terminalVF23(w, pr.coil!);
  return { v, x: w.cart.xCm };
}

/** Agrega las muestras con instante en (tPrev, tNow], interpolando entre los dos estados. */
function sampleBetween(w: F23World, run: InductionRun, tPrev: number, a: SampleState, tNow: number, b: SampleState) {
  const n = run.ch.V.length;
  if (n >= MAX_SAMPLES) return;
  let k = n;
  while (k < MAX_SAMPLES) {
    const ts = run.t0 + k / run.rateHz;
    if (ts > tNow + 1e-12) break;
    const f = tNow > tPrev ? Math.max(0, Math.min(1, (ts - tPrev) / (tNow - tPrev))) : 1;
    sampleAt(w, run, ts, { v: a.v + (b.v - a.v) * f, x: a.x + (b.x - a.x) * f });
    k++;
  }
}

function sampleAt(w: F23World, run: InductionRun, _t: number, s: SampleState) {
  const p = w.params;
  const L = w.logger;
  const noise = p.volt.noiseV * p.noiseFactor;
  let v: number;
  if (run.setup.probes === 'open' || w.probes.red.coil === null || w.probes.black.coil === null || probeStateF23(w).state === 'open') {
    // Entrada flotante: ruido de la sala, sin señal.
    v = gaussF23(w) * noise * 6;
  } else {
    const raw = L.lagS > 0 ? L.lagV : s.v;
    v = raw * L.gain + (L.zeroed ? 0 : L.offsetV) + gaussF23(w) * noise;
  }
  const R = run.rangeV;
  if (Math.abs(v) > R) {
    v = Math.sign(v) * R;
    if (!run.flags.includes('CLIPPED')) run.flags.push('CLIPPED');
  }
  run.ch.V.push(Math.round(v / run.lsb.V));
  const xEnc = w.encoder.connected ? encoderCm(w, s.x) : 0;
  run.ch.x.push(Math.round(xEnc / run.lsb.x));
}

// ─────────────────────────── Paso de simulación ───────────────────────────

function stepCoils(w: F23World, h: number) {
  const p = w.params;
  for (const c of COILS) {
    const st = w.coils[c];
    const d = st.targetCm - st.offsetCm;
    if (Math.abs(d) < 1e-6) {
      st.v = 0;
      continue;
    }
    const vDes = clamp(d / 100 / p.cart.handTauS, -0.5, 0.5);
    let dx = vDes * h * 100;
    if (Math.abs(dx) > Math.abs(d)) dx = d;
    st.offsetCm = st.offsetCm + dx;
    st.v = dx / 100 / h;
    const run = recordingF23(w);
    if (run && Math.abs(st.v) > 0.005 && !run.flags.includes('COIL_MOVED')) run.flags.push('COIL_MOVED');
  }
}

/** Un subpaso de h segundos: mano o dinámica libre, topes, circuito, libro de energía. */
function substep(w: F23World, h: number) {
  const p = w.params;
  const ca = w.cart;
  const m = cartMassF23(w);
  const coil = loadedCoilF23(w);
  const Rtot = coil ? coilROhm(w, coil) + loadOhmF23(w, coil) : Infinity;
  const Lc = coil ? p.coils[coil].L : 0;
  stepCoils(w, h);
  // Fuerza magnética con la corriente actual (Lenz).
  const l0 = coil ? linkageF23(w, coil) : { lambda: 0, dlds: 0 };
  const Fmag = coil ? l0.dlds * w.current : 0;
  const x0 = ca.xCm;
  const v0 = ca.v;
  const k0 = 0.5 * m * v0 * v0;
  let fricW = 0;
  if (ca.held) {
    const vDes = clamp((ca.targetCm - ca.xCm) / 100 / p.cart.handTauS, -p.cart.handVmax, p.cart.handVmax);
    ca.v = vDes;
  } else if (w.magnet.on !== 'hand') {
    let a = Fmag / m;
    const fr = p.cart.muRoll * p.gSI;
    if (Math.abs(ca.v) > 1e-9) {
      const dv = (a - Math.sign(ca.v) * fr) * h;
      // El rozamiento no invierte el sentido: detiene el carro.
      if (Math.sign(ca.v + dv) !== Math.sign(ca.v) && Math.abs(a) < fr) ca.v = 0;
      else ca.v += dv;
    } else if (Math.abs(a) > fr) {
      a -= Math.sign(a) * fr;
      ca.v += a * h;
    } else ca.v = 0;
  }
  let x1 = ca.xCm + ca.v * h * 100;
  // Topes (amortiguador): el carro no los atraviesa; la mano empuja contra ellos.
  if (x1 > CART_MAX || x1 < CART_MIN) {
    const lim = x1 > CART_MAX ? CART_MAX : CART_MIN;
    if (ca.held) {
      ca.pushCm = Math.abs(ca.targetCm - lim);
      x1 = lim;
      ca.v = (x1 - x0) / 100 / h;
    } else {
      const vHit = Math.abs(ca.v);
      x1 = lim;
      const kBefore = 0.5 * m * ca.v * ca.v;
      ca.v = -ca.v * p.cart.restitution;
      w.energy.impact += kBefore - 0.5 * m * ca.v * ca.v;
      if (vHit > ca.lastHit) ca.lastHit = vHit;
      if (vHit > 0.05) hitStop(w, vHit);
    }
  } else ca.pushCm = 0;
  const dx = (x1 - x0) / 100;
  if (!ca.held) fricW = p.cart.muRoll * p.gSI * m * Math.abs(dx);
  ca.xCm = x1;
  // Circuito: fem con la velocidad media del subpaso; corriente exacta con ε constante.
  let epsC = 0;
  if (coil) {
    const l1 = linkageF23(w, coil);
    const vrel = dx / h - w.coils[coil].v;
    epsC = -((l0.dlds + l1.dlds) / 2) * vrel;
    const iInf = epsC / Rtot;
    const tau = Lc / Rtot;
    const i0 = w.current;
    const i1 = tau > 0 ? iInf + (i0 - iInf) * Math.exp(-h / tau) : iInf;
    // Joule exacto de la exponencial: ∫R i² dt con i(t) = iInf + (i0 − iInf)e^{−t/τ}.
    const d = i0 - iInf;
    const e1 = tau > 0 ? Math.exp(-h / tau) : 0;
    const q = tau > 0 ? Rtot * (iInf * iInf * h + 2 * iInf * d * tau * (1 - e1) + ((d * d * tau) / 2) * (1 - e1 * e1)) : Rtot * iInf * iInf * h;
    w.energy.joule += q;
    w.current = Math.abs(i1) < 1e-12 ? 0 : i1;
  } else w.current = 0;
  w.emf = epsC;
  // Trabajo de la mano: lo que falta para el cambio de energía cinética (cinemático) contra la fuerza magnética y el roce.
  const k1 = 0.5 * m * ca.v * ca.v;
  if (ca.held) w.energy.hand += k1 - k0 - Fmag * dx + p.cart.muRoll * p.gSI * m * Math.abs(dx);
  if (ca.held) w.energy.friction += p.cart.muRoll * p.gSI * m * Math.abs(dx);
  else w.energy.friction += fricW;
  // Trabajo de la fuerza magnética sobre el carro libre: queda en el circuito (ε i); se descuenta de la energía cinética.
}

/** El carro golpea un tope a vHit (m/s). */
function hitStop(w: F23World, vHit: number) {
  const p = w.params;
  const run = recordingF23(w);
  if (vHit > p.cart.hitSafe) {
    errF23(w, 'E17', 'HARD_HIT', 'WARN', { v: r2(vHit) });
    bumpF23(w, 'hardHits');
    if (run && !run.flags.includes('HIT')) run.flags.push('HIT');
  }
  if (vHit > p.cart.hitDanger && !w.cart.clip && w.magnet.on === 'cart') {
    // Sin el clip, el imán sale despedido del carro y cae sobre la mesada: accidente, puesto bloqueado.
    w.magnet.on = 'bench';
    w.magnet.chip = r4(Math.min(w.magnet.chip, 1 - p.magnet.chipLoss));
    w.current = 0;
    w.safety.block = { code: 'MAGNET_THROWN', since: w.timeS };
    bumpF23(w, 'accident');
    emitF23(w, 'MAGNET_THROWN', 'CRITICAL', { v: r2(vHit) });
    if (run && !run.flags.includes('HIT')) run.flags.push('HIT');
  }
}

export function stepF23World(w: F23World): void {
  const p = w.params;
  const dt = p.dtS;
  const tStart = w.timeS;
  w.tick++;
  const run = recordingF23(w);
  const active = movingF23(w) || (w.logger.lagS > 0 && Math.abs(w.logger.lagV) > 1e-9);
  const n = active ? Math.max(1, p.subSteps) : 1;
  const h = dt / n;
  ca_hit_reset(w);
  for (let k = 0; k < n; k++) {
    const t0 = tStart + k * h;
    const a = sampleState(w);
    if (active) substep(w, h);
    const b = sampleState(w);
    // Retardo del sensor (S05): filtro de primer orden sobre la tensión que ve el voltímetro.
    if (w.logger.lagS > 0) w.logger.lagV += (b.v - w.logger.lagV) * (1 - Math.exp(-h / w.logger.lagS));
    if (run) {
      noteTruth(w, run);
      sampleBetween(w, run, t0, a, t0 + h, b);
    }
  }
  w.timeS = r6(tStart + dt);
  w.cart.xCm = r6(w.cart.xCm);
  if (Math.abs(w.cart.v) < 1e-7 && !w.cart.held) w.cart.v = 0;
  // Empujar el carro contra el tope con una bobina en el asiento del extremo (F23-E31): la colisión lo detiene.
  if (w.cart.held && w.cart.pushCm > 1 && w.cart.targetCm > CART_MAX && coilAt(w, 'end')) {
    errF23(w, 'E31', 'FORCED_INTO_COIL', 'WARN', { cm: r2(w.cart.pushCm) });
    if (run && !run.flags.includes('FORCED')) run.flags.push('FORCED');
  }
  if (run) {
    run.tEnd = w.timeS;
    if (run.ch.V.length >= MAX_SAMPLES) {
      stopRecording(w);
      emitF23(w, 'RECORDING_FULL', 'WARN', { run: run.id });
    }
  }
}

function ca_hit_reset(w: F23World) {
  w.cart.lastHit = 0;
}

/** Verdad física del registro (solo docente) y banderas de movimiento. */
function noteTruth(w: F23World, run: InductionRun) {
  const c = run.setup.coil;
  const tr = run.truth;
  const v = w.cart.v;
  if (Math.abs(v) > 0.01) tr.moved = true;
  if (Math.abs(v) > Math.abs(tr.vMax)) tr.vMax = r6(v);
  if (c && isMounted(w, c)) {
    const d = magnetDistanceCm(w, c);
    if (d < tr.minDistCm) tr.minDistCm = r4(d);
    const lam = Math.abs(linkageF23(w, c).lambda);
    if (lam > tr.lambdaMax) tr.lambdaMax = r6(lam);
    const e = w.emf || emfOfF23(w, c);
    if (e > tr.epsMax) tr.epsMax = r6(e);
    if (e < tr.epsMin) tr.epsMin = r6(e);
    // Cambio de sentido cerca de la bobina: dos pasadas superpuestas (F23-E22).
    const key = `__dir${run.id}`;
    const s = Math.abs(v) > 0.02 ? Math.sign(v) : 0;
    const prev = w.evidence[key] ?? 0;
    if (s && prev && s !== prev && d < REVERSAL_ZONE_CM) {
      tr.reversals++;
      if (!run.flags.includes('REVERSED')) run.flags.push('REVERSED');
    }
    if (s) w.evidence[key] = s;
  }
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF23['kind'], string> = { peak: 'ε', area: 'Λ', speed: 'v', energy: 'E', resistance: 'R' };

function addReading(w: F23World, r: Omit<ReadingF23, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number }): ReadingF23 {
  const n = w.readingOrder.filter((id) => w.readings[id].kind === r.kind).length + 1;
  const id = `${PREFIX[r.kind]}${n}`;
  const full: ReadingF23 = { ...r, id, t: w.timeS, tick: w.tick, trialId: `T${w.trial}`, configVersion: r.configVersion ?? w.configVersion };
  w.readings[id] = full;
  w.readingOrder.push(id);
  return full;
}

/** Bandera de calidad → error de técnica `F23-Exx` y su evento. */
const FLAG_ERR: Record<string, [string, string]> = {
  UNPLUGGED: ['E27', 'NO_SIGNAL'],
  NO_ENCODER: ['E27', 'NO_ENCODER'],
  PROBE_REMOVED: ['E02', 'LEAD_REMOVED_DURING_RUN'],
  NO_ZERO: ['E03', 'NO_ZERO'],
  ENC_INVERTED: ['E04', 'ENCODER_INVERTED'],
  CLIPPED: ['E05', 'CLIPPED'],
  UNSTABLE: ['E06', 'READ_UNSTABLE'],
  RANGE_CHANGED: ['E07', 'RANGE_CHANGED_DURING_RUN'],
  NO_MOTION: ['E21', 'NO_MOTION'],
  REVERSED: ['E22', 'MOTION_REVERSED'],
  SHORTED: ['E26', 'SHORTED_READING'],
  PROBES_SWAPPED: ['E28', 'PROBES_SWAPPED'],
  COIL_REVERSED: ['E29', 'COIL_REVERSED'],
  FORCED: ['E31', 'FORCED_INTO_COIL'],
  DROP: ['E32', 'MAGNET_DROPPED'],
  HIT: ['E17', 'HARD_HIT'],
  FAR: ['E34', 'FAR_PASS'],
  KEEPER_ON: ['E34', 'KEEPER_ON'],
  MIXED: ['E35', 'SERIES_MIXED'],
  COIL_MOVED: ['E36', 'COIL_MOVED'],
  LOAD_CHANGED: ['E37', 'LOAD_CHANGED_DURING_RUN'],
  PARALLEL: ['E37', 'OHM_PARALLEL'],
  LOW_RATE: ['E39', 'LOW_RATE'],
};
export const FLAG_ERR_F23 = FLAG_ERR;

const raiseFlags = (w: F23World, qf: string[]) => {
  for (const f of qf) {
    const e = FLAG_ERR[f];
    if (e) errF23(w, e[0], e[1], 'WARN');
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

const runFor = (w: F23World, runId?: number) => {
  const id = runId ?? w.runOrder[w.runOrder.length - 1];
  return id !== undefined ? (w.runs[id] ?? null) : null;
};

/** Canales en unidades físicas: t (s desde el inicio), V (V), x (cm del codificador). */
export function channelsF23(run: InductionRun): { t: number[]; V: number[]; x: number[] } {
  const n = run.ch.V.length;
  const t = new Array<number>(n);
  const V = new Array<number>(n);
  const x = new Array<number>(n);
  for (let k = 0; k < n; k++) {
    t[k] = k / run.rateHz;
    V[k] = run.ch.V[k] * run.lsb.V;
    x[k] = run.ch.x[k] * run.lsb.x;
  }
  return { t, V, x };
}

/** Lóbulos de la señal: tramos de un mismo signo alrededor de cada extremo (inicio, fin, índice del extremo). */
/** Lóbulos de la fem: `core` cuenta las muestras por encima del 10 % del pico (ancho de banda del muestreo). */
export function lobesF23(run: InductionRun): Array<{ i0: number; i1: number; k: number; sign: number; area: number; peak: number; core: number }> {
  const { V } = channelsF23(run);
  if (V.length < 3) return [];
  let iMax = 0;
  let iMin = 0;
  for (let k = 1; k < V.length; k++) {
    if (V[k] > V[iMax]) iMax = k;
    if (V[k] < V[iMin]) iMin = k;
  }
  const big = Math.max(Math.abs(V[iMax]), Math.abs(V[iMin]));
  if (big <= 0) return [];
  const thr = 0.03 * big;
  // Un lóbulo va de un cruce por cero al siguiente (o al borde del registro): su área es el cambio de Λ entero. Un
  // corrimiento sin cero del mismo signo lo alarga y suma su integral (efecto real de F23-E03).
  const lobe = (k: number) => {
    const s = Math.sign(V[k]) || 1;
    let i0 = k;
    while (i0 > 0 && s * V[i0 - 1] > 0) i0--;
    let i1 = k;
    while (i1 < V.length - 1 && s * V[i1 + 1] > 0) i1++;
    let area = 0;
    let core = 0;
    for (let j = i0; j < i1; j++) area += ((V[j] + V[j + 1]) / 2) / run.rateHz;
    for (let j = i0; j <= i1; j++) if (s * V[j] > 0.1 * Math.abs(V[k])) core++;
    return { i0, i1, k, sign: s, area, peak: V[k], core };
  };
  const out = [lobe(iMax), lobe(iMin)].filter((l) => Math.abs(l.peak) > thr * 2);
  return out.sort((a, b) => a.k - b.k);
}

/** Banderas del registro relevantes para una lectura (más las calculadas desde la señal). */
function runFlags(w: F23World, run: InductionRun, kind: ReadingF23['kind']): string[] {
  const f = [...run.flags];
  if (!run.truth.moved && !f.some((x) => x === 'COIL_MOVED')) f.push('NO_MOTION');
  if (run.truth.minDistCm > FAR_CM) f.push('FAR');
  const lobes = lobesF23(run);
  if (lobes.length && lobes.some((l) => l.core < w.params.minSamplesPerLobe)) f.push('LOW_RATE');
  const relevant: Record<ReadingF23['kind'], string[]> = {
    peak: ['UNPLUGGED', 'PROBE_REMOVED', 'NO_ZERO', 'CLIPPED', 'UNSTABLE', 'RANGE_CHANGED', 'NO_MOTION', 'REVERSED', 'SHORTED', 'PROBES_SWAPPED', 'COIL_REVERSED', 'FORCED', 'DROP', 'HIT', 'FAR', 'KEEPER_ON', 'MIXED', 'COIL_MOVED', 'LOAD_CHANGED', 'LOW_RATE'],
    area: ['UNPLUGGED', 'PROBE_REMOVED', 'NO_ZERO', 'CLIPPED', 'RANGE_CHANGED', 'NO_MOTION', 'REVERSED', 'SHORTED', 'PROBES_SWAPPED', 'COIL_REVERSED', 'FAR', 'KEEPER_ON', 'MIXED', 'COIL_MOVED', 'LOAD_CHANGED', 'LOW_RATE'],
    speed: ['NO_ENCODER', 'ENC_INVERTED', 'NO_MOTION', 'REVERSED', 'COIL_MOVED', 'HIT', 'FORCED'],
    energy: ['UNPLUGGED', 'PROBE_REMOVED', 'NO_ZERO', 'CLIPPED', 'RANGE_CHANGED', 'NO_MOTION', 'REVERSED', 'PROBES_SWAPPED', 'MIXED', 'LOAD_CHANGED', 'NO_ENCODER', 'HIT', 'LOW_RATE'],
    resistance: [],
  };
  return [...new Set(f.filter((x) => relevant[kind].includes(x)))];
}

function noRun(w: F23World): F23DispatchResult {
  return { ok: false, code: w.recording !== null ? 'RECORDING' : 'NO_RUN' };
}

function readPeak(w: F23World, sign: 1 | -1, runId?: number): F23DispatchResult {
  const run = runFor(w, runId);
  if (!run || run.id === w.recording) return noRun(w);
  const { t, V } = channelsF23(run);
  if (!V.length) return { ok: false, code: 'EMPTY' };
  let k = 0;
  for (let j = 1; j < V.length; j++) if (sign * V[j] > sign * V[k]) k = j;
  const qf = runFlags(w, run, 'peak');
  raiseFlags(w, qf);
  const p = w.params;
  const value = Number(V[k].toFixed(6));
  const r = addReading(w, {
    kind: 'peak', instrumentId: 'logger01', value, unit: 'V', resolution: run.lsb.V,
    uncertainty: Math.hypot(run.lsb.V / S12, p.volt.noiseV * p.noiseFactor, 0.005 * Math.abs(value)),
    sourceObjectIds: ['logger01', 'probes01'], qualityFlags: qf, trueValue: sign > 0 ? run.truth.epsMax : run.truth.epsMin,
    sign, aux: r6(t[k]), run: run.id, setup: run.setup, target: run.setup.coil ?? undefined, valid: !qf.includes('UNPLUGGED'),
  });
  emitF23(w, 'READ_PEAK', warnIf(qf), { id: r.id, v: r4(value), run: run.id });
  return { ok: true, id: r.id, value };
}

function readArea(w: F23World, lobe: 1 | 2, runId?: number): F23DispatchResult {
  const run = runFor(w, runId);
  if (!run || run.id === w.recording) return noRun(w);
  const lobes = lobesF23(run);
  const L = lobes[lobe - 1];
  const qf = runFlags(w, run, 'area');
  raiseFlags(w, qf);
  const p = w.params;
  const value = L ? Number(L.area.toFixed(7)) : NaN;
  const nS = L ? L.i1 - L.i0 + 1 : 0;
  const r = addReading(w, {
    kind: 'area', instrumentId: 'logger01', value, unit: 'V·s', resolution: run.lsb.V / run.rateHz,
    uncertainty: L ? Math.hypot((p.volt.noiseV * p.noiseFactor * Math.sqrt(nS)) / run.rateHz, 0.006 * Math.abs(value)) : NaN,
    sourceObjectIds: ['logger01'], qualityFlags: qf, trueValue: (lobe === 1 ? -1 : 1) * run.truth.lambdaMax * (run.setup.flipped !== run.setup.reversed ? -1 : 1),
    lobe, aux: L ? r6(L.k / run.rateHz) : null, run: run.id, setup: run.setup, target: run.setup.coil ?? undefined, valid: !!L && !qf.includes('UNPLUGGED'),
  });
  emitF23(w, L ? 'READ_AREA' : 'READ_AREA_NONE', warnIf(qf), { id: r.id, v: Number.isFinite(value) ? r6(value) : '—', run: run.id });
  return { ok: true, id: r.id, value };
}

/** Instante (índice fraccionario) en que el codificador pasa por `xEnc` (cm), primera vez. */
function crossing(x: number[], xEnc: number, from = 0): number {
  for (let k = Math.max(1, from); k < x.length; k++) {
    const a = x[k - 1] - xEnc;
    const b = x[k] - xEnc;
    if (a === 0) return k - 1;
    if ((a < 0 && b >= 0) || (a > 0 && b <= 0)) return k - 1 + a / (a - b);
  }
  return NaN;
}

/** Rapidez del codificador (m/s, con signo del eje declarado) ajustando x(t) en ±2 cm alrededor de `xEnc`. */
function speedAt(run: InductionRun, xEnc: number): { v: number; k: number } {
  const { t, x } = channelsF23(run);
  const kc = crossing(x, xEnc);
  if (!Number.isFinite(kc)) return { v: NaN, k: NaN };
  const k0 = Math.floor(kc);
  let a = k0;
  let b = k0 + 1;
  while (a > 0 && Math.abs(x[a - 1] - xEnc) <= SPEED_WIN_CM) a--;
  while (b < x.length - 1 && Math.abs(x[b + 1] - xEnc) <= SPEED_WIN_CM) b++;
  if (b - a < 1) return { v: NaN, k: kc };
  let st = 0, sx = 0, stt = 0, stx = 0;
  const n = b - a + 1;
  for (let j = a; j <= b; j++) {
    st += t[j];
    sx += x[j];
    stt += t[j] * t[j];
    stx += t[j] * x[j];
  }
  const den = n * stt - st * st;
  const slope = den > 0 ? (n * stx - st * sx) / den : NaN;
  return { v: slope / 100, k: kc };
}

/** Lectura del codificador para la posición de la sala `xRoom`. */
const encOf = (run: InductionRun, xRoom: number) => (xRoom - CART_MIN) * run.setup.encoderDir;

/** Dirección de la primera pasada por la bobina (+1 hacia +x, −1 hacia −x, 0 si no pasó). */
function passDirection(w: F23World, run: InductionRun): number {
  const xc = runCoilX(w, run);
  if (!Number.isFinite(xc)) return 0;
  const { x } = channelsF23(run);
  const kc = crossing(x, encOf(run, xc));
  if (!Number.isFinite(kc)) return 0;
  const k = Math.min(x.length - 1, Math.floor(kc) + 1);
  return Math.sign(x[k] - x[Math.max(0, Math.floor(kc))]) * run.setup.encoderDir || 0;
}

function readSpeed(w: F23World, at: 'coil' | 'in' | 'out', runId?: number): F23DispatchResult {
  const run = runFor(w, runId);
  if (!run || run.id === w.recording) return noRun(w);
  const qf = runFlags(w, run, 'speed');
  raiseFlags(w, qf);
  const xc = runCoilX(w, run);
  const dir = passDirection(w, run) || 1;
  const xRoom = at === 'coil' ? xc : xc + (at === 'in' ? -1 : 1) * dir * GATE_CM;
  const s = run.setup.encoder && Number.isFinite(xRoom) ? speedAt(run, encOf(run, xRoom)) : { v: NaN, k: NaN };
  const value = Number.isFinite(s.v) ? Number(s.v.toFixed(5)) : NaN;
  const p = w.params;
  const r = addReading(w, {
    kind: 'speed', instrumentId: 'encoder01', value, unit: 'm/s', resolution: p.encoder.resCm / 100,
    uncertainty: Number.isFinite(value) ? Math.hypot(p.uB.v, 0.002 * Math.abs(value)) : NaN,
    sourceObjectIds: ['encoder01', 'logger01'], qualityFlags: qf, trueValue: run.truth.vMax, at, aux: Number.isFinite(s.k) ? r6(s.k / run.rateHz) : null,
    run: run.id, setup: run.setup, target: run.setup.coil ?? undefined, valid: Number.isFinite(value),
  });
  emitF23(w, Number.isFinite(value) ? 'READ_SPEED' : 'READ_SPEED_NONE', warnIf(qf), { id: r.id, v: Number.isFinite(value) ? r4(value) : '—', at, run: run.id });
  return { ok: true, id: r.id, value };
}

/** ∫V² dt entre las marcas de entrada y salida de la primera pasada (V²·s). */
function readEnergy(w: F23World, runId?: number): F23DispatchResult {
  const run = runFor(w, runId);
  if (!run || run.id === w.recording) return noRun(w);
  const qf = runFlags(w, run, 'energy');
  raiseFlags(w, qf);
  const xc = runCoilX(w, run);
  const dir = passDirection(w, run) || 1;
  const { V, x } = channelsF23(run);
  const ka = run.setup.encoder && Number.isFinite(xc) ? crossing(x, encOf(run, xc - dir * GATE_CM)) : NaN;
  const kb = Number.isFinite(ka) ? crossing(x, encOf(run, xc + dir * GATE_CM), Math.floor(ka) + 1) : NaN;
  let value = NaN;
  if (Number.isFinite(ka) && Number.isFinite(kb)) {
    value = 0;
    for (let j = Math.ceil(ka); j < Math.floor(kb); j++) value += ((V[j] * V[j] + V[j + 1] * V[j + 1]) / 2) / run.rateHz;
    value = Number(value.toPrecision(6));
  }
  const r = addReading(w, {
    kind: 'energy', instrumentId: 'logger01', value, unit: 'V²·s', resolution: (run.lsb.V * run.lsb.V) / run.rateHz,
    uncertainty: Number.isFinite(value) ? 0.01 * Math.abs(value) + 1e-7 : NaN,
    sourceObjectIds: ['logger01', 'load01'], qualityFlags: qf, trueValue: NaN, run: run.id, setup: run.setup, target: run.setup.coil ?? undefined, valid: Number.isFinite(value),
  });
  r.trueValue = Number.isFinite(value) ? value : 0;
  emitF23(w, Number.isFinite(value) ? 'READ_ENERGY' : 'READ_ENERGY_NONE', warnIf(qf), { id: r.id, v: Number.isFinite(value) ? Number(value.toPrecision(4)) : '—', run: run.id });
  return { ok: true, id: r.id, value };
}

function measureResistance(w: F23World, c: CoilId): F23DispatchResult {
  if (!(c in w.coils)) return { ok: false, code: 'UNKNOWN' };
  if (movingF23(w) && isMounted(w, c)) return { ok: false, code: 'MOVING' };
  const p = w.params;
  const qf: string[] = [];
  let R = coilROhm(w, c);
  if (w.load.coil === c && w.load.setting !== 'open') {
    const RL = loadOhmF23(w, c);
    R = (R * RL) / (R + RL);
    qf.push('PARALLEL');
  }
  if (!w.ohm.nulled) qf.push('NO_ZERO');
  if (w.timeS < w.ohm.settleUntil) qf.push('UNSTABLE');
  const shown = R + (w.ohm.nulled ? 0 : w.ohm.leadOhm);
  const value = quantizeReading(shown, p.ohm.resOhm);
  raiseFlags(w, qf);
  const r = addReading(w, {
    kind: 'resistance', instrumentId: 'ohm01', value, unit: 'Ω', resolution: p.ohm.resOhm, uncertainty: Math.hypot(p.ohm.resOhm / S12, p.uB.ohm, 0.005 * value),
    sourceObjectIds: ['ohm01', c], qualityFlags: qf, trueValue: r6(coilROhm(w, c)), target: c, valid: true,
  });
  w.ohm.settleUntil = Math.max(w.ohm.settleUntil, w.timeS);
  emitF23(w, 'READ_RESISTANCE', warnIf(qf), { id: r.id, v: value, coil: c.slice(-1) });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F23World): F23DispatchResult {
  if (cartMovingF23(w) || w.recording !== null) {
    // Cerrar con el carro en movimiento o registrando (F23-E19): se rechaza.
    errF23(w, 'E19', 'UNSAFE_DISMANTLE', 'CRITICAL', { what: 'station' });
    return { ok: false, code: w.recording !== null ? 'RECORDING' : 'MOVING' };
  }
  if (w.logger.on) return { ok: false, code: 'LOGGER_ON' };
  if (w.probes.red.coil || w.probes.black.coil || w.load.coil) return { ok: false, code: 'LEADS_ON' };
  if (!w.magnet.keeper || w.magnet.on === 'hand') return { ok: false, code: 'KEEPER_OFF' };
  if (COILS.some((c) => w.coils[c].at !== 'rack')) return { ok: false, code: 'COILS_MOUNTED' };
  rearmErrF23(w, 'E19');
  flagF23(w, 'stationClosed');
  emitF23(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F23World): F23DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (b.code === 'MAGNET_THROWN' && (w.magnet.on !== 'cart' || !w.cart.clip)) return { ok: false, code: 'SECURE_FIRST' };
  w.safety.block = null;
  emitF23(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

export function runF23For(w: F23World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF23World(w);
}

export function f23Summary(w: F23World) {
  return {
    x: r4(w.cart.xCm),
    v: r4(w.cart.v),
    i: r6(w.current),
    held: w.cart.held,
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}
