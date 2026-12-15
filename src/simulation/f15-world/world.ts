/**
 * Mundo de F15 — ondas mecánicas, rapidez del sonido y pulsaciones. Paso fijo determinista de 0,05 s (§6); la escena
 * solo dibuja este estado y envía hechos geométricos.
 *
 * - Cuerda (§3, onda 1D): y_tt + 2γ y_t = (T/μ) y_xx en N = 100 segmentos con salto de rana; el subpaso se elige para que
 *   el número de Courant v·h/Δx quede ≤ 1 (CFL) y lo más cerca posible de 1 (casi sin dispersión). El nodo 0 lo impone
 *   el excitador (senoidal del vibrador o pulso sin² de la palanca); el extremo lejano es fijo (y = 0) o libre (anillo
 *   sobre varilla lisa: ∂y/∂x = 0). La reflexión invierte el pulso en el fijo y no en el libre: sale del solucionador,
 *   no de una animación. El libro de energía discreto cierra exacto con el trabajo del excitador y el calor (`energy`).
 * - Sensores ópticos sobre la cuerda: y mostrado = escala·y/cos α + cero, con ruido, rango y resolución; el bloque patrón
 *   los tapa; la cuerda que llega al cabezal lo golpea (queda corrido hasta el cero).
 * - Tubo: clic del altavoz con latencia; llega al micrófono en latencia + d/c con c(T) del aire; el eco del extremo
 *   lejano vuelve invertido con la boca abierta y derecho con la tapa. c = 331,3 + 0,606·T (curricular) o
 *   331,3·√(1 + T/273,15) (realista). La manga calefactora lleva el aire hacia su consigna con constante de tiempo.
 * - Diapasones: senoidales amortiguadas desde el golpe; el micrófono 2 suma ambos (superposición lineal) y el
 *   registrador muestrea a su frecuencia: por debajo de Nyquist aparece el alias.
 * - Dinamómetro en línea con el tensor, balanza con la muestra de 1,000 m, regla con paralaje y termómetro.
 */
import type { F15Command, F15DispatchResult, PpeItem } from './commands';
import type {
  F15Object, F15Params, F15Setup, F15World, ForkState, LoggerInput, Pose, ReadingF15, SensorId, StringType, WaveRun,
} from './types';
import { hashRandom, rand } from '../core/rng';
import { bumpF15, emitF15, errF15, flagF15, gaussF15, rearmErrF15 } from './events';
import { conservedTotalsF15, energyResidualF15, nodeWeight, stringEnergyF15, totalMassF15 } from './conservation';
import { GEOF15, exciterY, fork2Hz, gaugeS, micDistanceM } from './geometry';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF15, latchF15, rearmF15, bumpF15, flagF15, errF15 } from './events';
export { conservedTotalsF15, energyResidualF15, stringEnergyF15, totalMassF15 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const TWO_PI = 2 * Math.PI;
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const G = GEOF15;

/** Desplazamiento (m) bajo el cual la cuerda se considera quieta y sobre el cual queda vibración residual (F15-E15). */
const MOVING_M = 2e-4;
const RESIDUAL_M = 5e-4;
/** Muestras máximas por canal y registros guardados. */
const MAX_SAMPLES = 12000;
const MAX_RUNS = 16;
/** Ventana de captura con disparo (s) por entrada. */
const WINDOW: Record<LoggerInput, number> = { string: 0.08, tube: 0.015, forks: 0 };
/** Giro máximo de un sensor (°), distancia mínima micrófono–altavoz sin saturar (m). */
const TILT_MAX = 10;
const NEAR_M = 0.12;
/** Corrimiento de un sensor golpeado por la cuerda (m). */
const KNOCK_M = 0.003;
/** Superficie del bloque patrón sobre la cuerda vista por el sensor (m) y alcance lateral de su sombra (cm). */
const GAUGE_TOP_M = 0.006;
const GAUGE_REACH_CM = 3;
/** Amplitud (Pa) bajo la cual un diapasón se considera callado. */
const FORK_QUIET = 0.02;

/** Escenarios docentes (§10). */
export const SF15 = {
  TIGHT: 'F15-S01_tight_string',
  SLACK: 'F15-S02_slack_string',
  MODE1: 'F15-S03_mode_1',
  MODE2: 'F15-S04_mode_2',
  FIXED_END: 'F15-S05_fixed_end',
  FREE_END: 'F15-S06_free_end',
  COLD: 'F15-S07_cold_air',
  WARM: 'F15-S08_warm_air',
  EQUAL_FORKS: 'F15-S09_equal_forks',
  DETUNED: 'F15-S10_detuned_forks',
  SATURATED: 'F15-S11_mic_saturation',
  DAMPED: 'F15-S12_damped_pulse',
} as const;

export interface F15WorldSpec {
  objects: F15Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

const zeros = (n: number) => Array.from({ length: n }, () => 0);

export function createF15World(spec: F15WorldSpec, seed: number, params: F15Params): F15World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F15Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const sign = (k: string) => (h(k) > 0 ? 1 : -1);
  const realistic = params.scientificMode === 'REALISTIC';
  const p: F15Params = structuredClone(params);
  if (has(SF15.DAMPED)) p.gamma = 5;
  const muTrue = {
    A: realistic ? r6(p.muA * (1 + 2 * p.muSpread * h('muA'))) : p.muA,
    B: realistic ? r6(p.muB * (1 + 2 * p.muSpread * h('muB'))) : p.muB,
  };
  if (realistic) p.forks.f2Base = r4(p.forks.f2Base + 0.4 * h('f2'));
  const N = p.segments;
  const tension = has(SF15.TIGHT) ? 45 : has(SF15.SLACK) ? 3 : has(SF15.FIXED_END) ? 20 : 0;
  const vNom = Math.sqrt(20 / muTrue.A);
  const f1 = r1(vNom / (2 * p.L));
  const air = has(SF15.COLD) ? 10 : has(SF15.WARM) ? 32 : 20;
  const span = (k: string, a: number) => (realistic ? r6(sign(k) * a * (0.5 + (h(`${k}m`) + 0.5) * 0.5)) : 0);
  const sens = (id: SensorId, x: number) => ({
    connected: false, xCm: x, tiltDeg: 0, offsetM: span(`o${id}`, p.sensor.offsetM), scale: realistic ? r6(1 + sign(`k${id}`) * (p.sensor.uncalScale - 1) * (0.6 + (h(`k${id}m`) + 0.5) * 0.4)) : 1,
    zeroed: false, calibrated: false, knocked: false, settleUntil: 0,
  });
  const w: F15World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    string: { mounted: true, type: 'A', mu: muTrue.A, tension, snapped: false, farEnd: has(SF15.FREE_END) ? 'free' : 'fixed', y: zeros(N + 1), yp: zeros(N + 1), env: zeros(N + 1), gamma: p.gamma, h: p.dtS, rest: true },
    exciter: { on: false, freqHz: has(SF15.MODE1) ? f1 : has(SF15.MODE2) ? r1(2 * f1) : 20, ampMm: 0.3, drive: 0, phase: 0, pulseT0: -1, pulseA: 0, pulseW: p.pulseW, changedT: 0 },
    support: { secured: has(SF15.FIXED_END), driftCm: 0 },
    dyn: { zeroed: false, offsetN: span('dyn', p.dyn.offsetN), settleUntil: 0 },
    balance: { tared: false, offsetG: span('bal', p.balance.offsetG), sampleOn: false, settleUntil: 0 },
    sensors: { s1: sens('s1', 70), s2: sens('s2', 130) },
    gaugeIn: false,
    gaugeSeat: 0,
    muTrue,
    tube: { capped: false, micCm: 75, speakerCm: 0, airC: air, heaterOn: false, setpointC: air, roomC: air },
    forks: {
      fork1: { f: p.forks.f1, A0: 0, t0: 0, ph0: 0 },
      fork2: { f: 0, A0: 0, t0: 0, ph0: 0 },
      riderMm: has(SF15.EQUAL_FORKS) ? p.forks.riderMaxMm : has(SF15.DETUNED) ? 1 : 5,
    },
    mics: { mic1: { connected: false, settleUntil: 0 }, mic2: { connected: false, settleUntil: 0 } },
    thermo: { connected: false, offsetC: span('th', p.thermo.offsetC), settleUntil: 0 },
    logger: { input: 'string', rateHz: p.rates[1] ?? 2000, trigger: false, rangeIdx: 0, gain: has(SF15.SATURATED) ? 'high' : 'low' },
    recording: null, runs: {}, runOrder: [],
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { e0: 0, work: 0, heat: 0 },
    thermal: 0,
    initialTotals: { massKg: 0 },
  };
  w.forks.fork2.f = fork2Hz(w);
  w.initialTotals = { massKg: totalMassF15(w) };
  return w;
}

// ─────────────────────────── Consultas ───────────────────────────

/** Rapidez verdadera de la onda en la cuerda montada (m/s). */
export const waveSpeedF15 = (w: F15World) => (w.string.mounted && !w.string.snapped && w.string.tension > 0 ? Math.sqrt(w.string.tension / w.string.mu) : 0);

/** Rapidez del sonido en el aire a `c` °C (m/s): lineal en el modo curricular, con √T absoluta en el realista. */
export function soundSpeedF15(w: F15World, tc: number = w.tube.airC): number {
  return w.params.scientificMode === 'CURRICULAR' ? 331.3 + 0.606 * tc : 331.3 * Math.sqrt(1 + tc / 273.15);
}

/** Frecuencia verdadera del modo `n` de la cuerda (Hz): n·v/2L con el extremo fijo y (2n−1)·v/4L con el libre. */
export function modeHzF15(w: F15World, n: number): number {
  const v = waveSpeedF15(w);
  return w.string.farEnd === 'fixed' ? (n * v) / (2 * w.params.L) : ((2 * n - 1) * v) / (4 * w.params.L);
}

const maxAbs = (a: number[]) => a.reduce((m, x) => Math.max(m, Math.abs(x)), 0);

const pulseActive = (w: F15World) => w.exciter.pulseT0 >= 0 && w.timeS < w.exciter.pulseT0 + w.exciter.pulseW + 1e-9;

/** La cuerda vibra (o el excitador la está moviendo). */
export function stringMovingF15(w: F15World): boolean {
  const s = w.string;
  if (!s.mounted || s.snapped) return false;
  return w.exciter.on || w.exciter.drive > 0 || pulseActive(w) || (!s.rest && maxAbs(s.y) > MOVING_M);
}

/** Algún diapasón suena. */
export const forksRingingF15 = (w: F15World) => forkAmp(w, w.forks.fork1) > FORK_QUIET || forkAmp(w, w.forks.fork2) > FORK_QUIET;

function forkAmp(w: F15World, f: ForkState, t = w.timeS): number {
  if (f.A0 <= 0) return 0;
  return f.A0 * Math.exp(-(t - f.t0) / w.params.forks.tauS);
}

export const recordingF15 = (w: F15World) => (w.recording !== null ? w.runs[w.recording] ?? null : null);

/** Desplazamiento verdadero de la cuerda (m) a `sCm` de la abrazadera del excitador. */
export function stringYAt(w: F15World, sCm: number, y: number[] = w.string.y): number {
  const N = y.length - 1;
  const u = clamp((sCm / 100 / w.params.L) * N, 0, N);
  const i = Math.min(N - 1, Math.floor(u));
  const f = u - i;
  return y[i] * (1 - f) + y[i + 1] * f;
}

/** Bandera de tapado por el bloque patrón. */
const occluded = (w: F15World, id: SensorId) => w.gaugeIn && Math.abs(w.sensors[id].xCm - gaugeS(w)) < GAUGE_REACH_CM;

/** Lo que mide un sensor óptico (m) sin ruido ni recorte, a partir del desplazamiento verdadero. */
function sensorRaw(w: F15World, id: SensorId, y: number): number {
  const s = w.sensors[id];
  if (occluded(w, id)) return GAUGE_TOP_M + s.offsetM;
  return (s.scale * y) / Math.cos(s.tiltDeg * DEG) + s.offsetM + (s.knocked ? KNOCK_M : 0);
}

const sensorRange = (w: F15World) => w.params.sensor.ranges[w.logger.rangeIdx] ?? w.params.sensor.ranges[0];
const micRange = (w: F15World) => (w.logger.gain === 'high' ? w.params.mic.rangeHigh : w.params.mic.rangeLow);
const micRes = (w: F15World) => (w.logger.gain === 'high' ? w.params.mic.resHigh : w.params.mic.resLow);

/** Lectura en vivo de un sensor (m) y sus banderas (la escena la muestra sin ruido). */
export function sensorDisplayF15(w: F15World, id: SensorId): { d: number; flags: string[] } {
  const s = w.sensors[id];
  if (!s.connected) return { d: NaN, flags: ['UNPLUGGED'] };
  const flags = sensorFlags(w, id);
  let d = sensorRaw(w, id, stringYAt(w, s.xCm));
  const R = sensorRange(w);
  if (Math.abs(d) > R) {
    flags.push('CLIPPED');
    d = Math.sign(d) * R;
  }
  return { d: quantizeReading(d, w.params.sensor.resM), flags };
}

function sensorFlags(w: F15World, id: SensorId): string[] {
  const s = w.sensors[id];
  const f: string[] = [];
  if (occluded(w, id)) f.push('OCCLUDED');
  if (Math.abs(s.tiltDeg) >= 2) f.push('TILTED');
  if (!s.calibrated) f.push('UNCALIBRATED');
  if (!s.zeroed) f.push('NO_ZERO');
  if (s.knocked) f.push('POST_IMPACT');
  return f;
}

/** Tensión mostrada por el dinamómetro (N). */
export function dynDisplayF15(w: F15World): number {
  const T = w.string.mounted && !w.string.snapped ? w.string.tension : 0;
  return quantizeReading(Math.min(w.params.dyn.rangeN, T + (w.dyn.zeroed ? 0 : w.dyn.offsetN)), w.params.dyn.resN);
}

/** Masa mostrada por la balanza (g). */
export function balanceDisplayF15(w: F15World): number {
  const m = w.balance.sampleOn ? w.string.mu * w.params.balance.sampleM * 1000 : 0;
  const bm = w.balance.sampleOn ? w.muTrue[w.string.type] * w.params.balance.sampleM * 1000 : 0;
  void m;
  return quantizeReading(bm + (w.balance.tared ? 0 : w.balance.offsetG), w.params.balance.resG);
}

/** Temperatura mostrada por el termómetro (°C). */
export const thermoDisplayF15 = (w: F15World) => quantizeReading(w.tube.airC + w.thermo.offsetC, w.params.thermo.resC);

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F15Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F15Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'vibratorPower', 'mountString', 'setTension', 'muteString', 'stopRecording', 'secureSupport', 'dampFork', 'heaterPower',
]);
/** Comandos que cambian la configuración del registrador o de los sensores (F15-E32 si hay un registro en curso). */
const CONFIG = new Set<F15Command['type']>(['setInput', 'setRate', 'setTrigger', 'setRange', 'setGain', 'zeroSensors', 'calibrateSensor', 'tiltSensor', 'connectSensor', 'connectMic']);

export function dispatchF15(w: F15World, cmd: F15Command): F15DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && cmd.type === 'vibratorPower' && cmd.on) return { ok: false, code: 'BLOCKED' };
  const before = w.configVersion;
  const snap = configSnap(w);
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type) && configSnap(w) !== snap) {
    if (w.configVersion === before) w.configVersion++;
    markRun(w, 'CONFIG_CHANGED', 'E32', 'CONFIG_DURING_RUN', { cmd: cmd.type });
  }
  return res;
}

const configSnap = (w: F15World) => {
  const l = w.logger;
  const s = w.sensors;
  return `${l.input}|${l.rateHz}|${l.trigger}|${l.rangeIdx}|${l.gain}|${s.s1.offsetM}|${s.s1.scale}|${s.s1.tiltDeg}|${s.s2.offsetM}|${s.s2.scale}|${s.s2.tiltDeg}|${s.s1.connected}|${s.s2.connected}|${w.mics.mic1.connected}|${w.mics.mic2.connected}`;
};

/** Marca el registro en curso (una vez) y cuenta el error de técnica. */
function markRun(w: F15World, flag: string, code: string, event: string, params?: Record<string, number | string>) {
  const run = recordingF15(w);
  if (!run) return;
  if (!run.flags.includes(flag)) run.flags.push(flag);
  errF15(w, code, event, 'WARN', params);
}

function route(w: F15World, cmd: F15Command): F15DispatchResult {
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
    // A — cuerda
    case 'mountString':
      return mountString(w, !!cmd.on);
    case 'swapString':
      return swapString(w, cmd.to === 'B' ? 'B' : 'A');
    case 'secureSupport':
      return secureSupport(w, !!cmd.on);
    case 'setFarEnd':
      return setFarEnd(w, cmd.end === 'free' ? 'free' : 'fixed');
    case 'flickExciter':
      return flickExciter(w, num(cmd.mm, 6));
    case 'pluckString':
      return pluckString(w, num(cmd.xCm, 100), num(cmd.mm, 5));
    case 'muteString':
      return muteString(w);
    // B — tensión y masa lineal
    case 'setTension':
      return setTension(w, num(cmd.n, w.string.tension));
    case 'zeroDynamometer': {
      if (!w.string.mounted || w.string.snapped || w.string.tension > 0.2) return { ok: false, code: 'LOADED' };
      const bad = w.timeS < w.dyn.settleUntil;
      w.dyn.zeroed = !bad;
      if (!bad) {
        w.dyn.offsetN = 0;
        rearmErrF15(w, 'E21');
        flagF15(w, 'dynZeroed');
      }
      emitF15(w, bad ? 'ZEROED_UNSTABLE' : 'DYN_ZEROED', bad ? 'WARN' : 'INFO');
      return { ok: true };
    }
    case 'readTension':
      return readTension(w);
    case 'tareBalance': {
      if (w.balance.sampleOn) return { ok: false, code: 'SAMPLE_ON' };
      const bad = w.timeS < w.balance.settleUntil;
      w.balance.tared = !bad;
      if (!bad) {
        w.balance.offsetG = 0;
        rearmErrF15(w, 'E21');
        flagF15(w, 'balanceTared');
      }
      emitF15(w, bad ? 'ZEROED_UNSTABLE' : 'BALANCE_TARED', bad ? 'WARN' : 'INFO');
      return { ok: true };
    }
    case 'placeSample': {
      const on = !!cmd.on;
      if (w.balance.sampleOn === on) return { ok: true };
      w.balance.sampleOn = on;
      w.balance.settleUntil = r6(w.timeS + p.balance.settleS);
      emitF15(w, on ? 'SAMPLE_ON' : 'SAMPLE_OFF', 'INFO');
      return { ok: true };
    }
    case 'readMass':
      return readMass(w);
    case 'readRuler':
      return readRuler(w, cmd.target, num(cmd.viewDeg));
    // Vibrador
    case 'vibratorPower':
      return vibratorPower(w, !!cmd.on);
    case 'setFrequency': {
      const e = w.exciter;
      const f = Math.round(clamp(cmd.hz, 1, p.freqMax) * 10) / 10;
      if (Math.abs(f - e.freqHz) < 1e-9) return { ok: true, value: f };
      e.freqHz = f;
      e.changedT = w.timeS;
      if (e.on) markRun(w, 'FREQ_CHANGED', 'E32', 'CONFIG_DURING_RUN', { cmd: 'setFrequency' });
      emitF15(w, 'FREQUENCY_SET', 'INFO', { hz: f });
      return { ok: true, value: f };
    }
    case 'setDriveAmp': {
      const a = Math.round(clamp(cmd.mm, 0, p.ampMaxMm) * 100) / 100;
      if (a === w.exciter.ampMm) return { ok: true, value: a };
      w.exciter.ampMm = a;
      if (w.exciter.on) markRun(w, 'FREQ_CHANGED', 'E32', 'CONFIG_DURING_RUN', { cmd: 'setDriveAmp' });
      emitF15(w, 'DRIVE_AMP_SET', 'INFO', { mm: a });
      return { ok: true, value: a };
    }
    case 'readDrive':
      return readDrive(w);
    // Sensores ópticos
    case 'connectSensor': {
      const s = w.sensors[cmd.id === 's2' ? 's2' : 's1'];
      if (s.connected === !!cmd.on) return { ok: true };
      s.connected = !!cmd.on;
      if (s.connected) {
        s.settleUntil = r6(w.timeS + p.sensor.settleS);
        rearmErrF15(w, 'E23');
      }
      emitF15(w, s.connected ? 'SENSOR_CONNECTED' : 'SENSOR_DISCONNECTED', 'INFO', { id: cmd.id });
      return { ok: true };
    }
    case 'moveSensor':
      return moveSensor(w, cmd.id === 's2' ? 's2' : 's1', num(cmd.xCm));
    case 'tiltSensor': {
      const s = w.sensors[cmd.id === 's2' ? 's2' : 's1'];
      const d = Math.round(clamp(cmd.deg, -TILT_MAX, TILT_MAX) * 10) / 10;
      if (d === s.tiltDeg) return { ok: true, value: d };
      s.tiltDeg = d;
      if (Math.abs(d) < 2) rearmErrF15(w, 'E26');
      return { ok: true, value: d };
    }
    case 'placeGauge': {
      const on = !!cmd.on;
      const seat = cmd.seat === 1 ? 1 : 0;
      if (w.gaugeIn === on && (!on || w.gaugeSeat === seat)) return { ok: true };
      if (on && stringMovingF15(w)) return { ok: false, code: 'MOVING' };
      w.gaugeIn = on;
      if (on) w.gaugeSeat = seat;
      if (!on) rearmErrF15(w, 'E25');
      emitF15(w, on ? 'GAUGE_PLACED' : 'GAUGE_REMOVED', 'INFO');
      return { ok: true };
    }
    case 'calibrateSensor':
      return calibrateSensor(w, cmd.id === 's2' ? 's2' : 's1');
    case 'zeroSensors':
      return zeroSensors(w);
    // Tubo
    case 'setCap': {
      const on = !!cmd.on;
      if (w.tube.capped === on) return { ok: true };
      if (on && w.tube.micCm > G.mic1.max - 13) return { ok: false, code: 'MIC_IN_WAY' };
      w.tube.capped = on;
      w.trial++;
      if (!on) rearmErrF15(w, 'E14');
      emitF15(w, on ? 'CAP_ON' : 'CAP_OFF', 'INFO');
      return { ok: true };
    }
    case 'moveMic': {
      const max = w.tube.capped ? G.mic1.max - 13 : G.mic1.max;
      const cm = Math.round(clamp(cmd.cm, G.mic1.min, max) * 10) / 10;
      if (cm === w.tube.micCm) return { ok: true, value: cm };
      w.tube.micCm = cm;
      w.trial++;
      if (micDistanceM(w) >= NEAR_M) rearmErrF15(w, 'E07');
      if (cm <= p.tube.L * 100) rearmErrF15(w, 'E13');
      return { ok: true, value: cm };
    }
    case 'moveSpeaker': {
      const cm = Math.round(clamp(cmd.cm, 0, G.speaker.maxBack) * 10) / 10;
      if (cm === w.tube.speakerCm) return { ok: true, value: cm };
      w.tube.speakerCm = cm;
      w.trial++;
      emitF15(w, 'SPEAKER_MOVED', 'INFO', { cm });
      return { ok: true, value: cm };
    }
    case 'firePulse':
      return firePulse(w);
    case 'heaterPower':
      if (w.tube.heaterOn === !!cmd.on) return { ok: true };
      w.tube.heaterOn = !!cmd.on;
      emitF15(w, w.tube.heaterOn ? 'HEATER_ON' : 'HEATER_OFF', 'INFO', { c: w.tube.setpointC });
      return { ok: true };
    case 'setSetpoint': {
      const c = Math.round(clamp(cmd.c, p.thermo.minC, p.thermo.maxC) * 2) / 2;
      w.tube.setpointC = c;
      emitF15(w, 'SETPOINT_SET', 'INFO', { c });
      return { ok: true, value: c };
    }
    case 'connectThermo':
      if (w.thermo.connected === !!cmd.on) return { ok: true };
      w.thermo.connected = !!cmd.on;
      if (w.thermo.connected) {
        w.thermo.settleUntil = r6(w.timeS + p.thermo.settleS);
        rearmErrF15(w, 'E23');
      }
      emitF15(w, w.thermo.connected ? 'THERMO_CONNECTED' : 'THERMO_DISCONNECTED', 'INFO');
      return { ok: true };
    case 'readTemperature':
      return readTemperature(w);
    // Diapasones
    case 'strikeFork': {
      const f = cmd.id === 'fork2' ? w.forks.fork2 : w.forks.fork1;
      const k = clamp(cmd.strength, 0.2, 3);
      f.f = cmd.id === 'fork2' ? fork2Hz(w) : p.forks.f1;
      f.A0 = r6(p.forks.ampPa * k);
      f.t0 = w.timeS;
      f.ph0 = r6(rand(w) * TWO_PI);
      const run = recordingF15(w);
      if (run && run.input === 'forks') noteForks(w, run);
      emitF15(w, 'FORK_STRUCK', 'INFO', { id: cmd.id === 'fork2' ? 2 : 1 });
      return { ok: true };
    }
    case 'dampFork': {
      const f = cmd.id === 'fork2' ? w.forks.fork2 : w.forks.fork1;
      f.A0 = 0;
      emitF15(w, 'FORK_DAMPED', 'INFO', { id: cmd.id === 'fork2' ? 2 : 1 });
      return { ok: true };
    }
    case 'setRider': {
      const mm = Math.round(clamp(cmd.mm, 0, p.forks.riderMaxMm) * 10) / 10;
      if (mm === w.forks.riderMm) return { ok: true, value: mm };
      w.forks.riderMm = mm;
      // Mover el jinete con la mano calla el diapasón.
      w.forks.fork2.A0 = 0;
      w.forks.fork2.f = fork2Hz(w);
      w.trial++;
      emitF15(w, 'RIDER_SET', 'INFO', { mm });
      return { ok: true, value: mm };
    }
    // Micrófonos y registrador
    case 'connectMic': {
      const m = w.mics[cmd.id === 'mic2' ? 'mic2' : 'mic1'];
      if (m.connected === !!cmd.on) return { ok: true };
      m.connected = !!cmd.on;
      if (m.connected) {
        m.settleUntil = r6(w.timeS + p.mic.settleS);
        rearmErrF15(w, 'E23');
      }
      emitF15(w, m.connected ? 'MIC_CONNECTED' : 'MIC_DISCONNECTED', 'INFO', { id: cmd.id === 'mic2' ? 2 : 1 });
      return { ok: true };
    }
    case 'setInput': {
      const inp: LoggerInput = cmd.input === 'tube' || cmd.input === 'forks' ? cmd.input : 'string';
      if (recordingF15(w)) return { ok: false, code: 'RECORDING' };
      w.logger.input = inp;
      emitF15(w, 'INPUT_SET', 'INFO', { input: inp });
      return { ok: true };
    }
    case 'setRate': {
      const hz = Math.round(num(cmd.hz));
      if (!p.rates.includes(hz)) return { ok: false, code: 'BAD_RATE' };
      if (recordingF15(w)) return { ok: false, code: 'RECORDING' };
      w.logger.rateHz = hz;
      if (hz >= 4000) rearmErrF15(w, 'E24');
      emitF15(w, 'RATE_SET', 'INFO', { hz });
      return { ok: true, value: hz };
    }
    case 'setTrigger':
      if (w.logger.trigger === !!cmd.on) return { ok: true };
      w.logger.trigger = !!cmd.on;
      if (w.logger.trigger) rearmErrF15(w, 'E20');
      emitF15(w, w.logger.trigger ? 'TRIGGER_ARMED' : 'TRIGGER_OFF', 'INFO');
      return { ok: true };
    case 'setRange': {
      const i = Math.round(clamp(cmd.idx, 0, p.sensor.ranges.length - 1));
      if (i === w.logger.rangeIdx) return { ok: true, value: p.sensor.ranges[i] };
      w.logger.rangeIdx = i;
      if (i === p.sensor.ranges.length - 1) rearmErrF15(w, 'E22');
      emitF15(w, 'RANGE_SET', 'INFO', { mm: r2(p.sensor.ranges[i] * 1000) });
      return { ok: true, value: p.sensor.ranges[i] };
    }
    case 'setGain': {
      const g = cmd.gain === 'high' ? 'high' : 'low';
      if (g === w.logger.gain) return { ok: true };
      w.logger.gain = g;
      if (g === 'low') rearmErrF15(w, 'E22');
      emitF15(w, 'GAIN_SET', 'INFO', { pa: g === 'high' ? p.mic.rangeHigh : p.mic.rangeLow });
      return { ok: true };
    }
    case 'startRecording':
      return startRecording(w);
    case 'stopRecording':
      return stopRecording(w);
    case 'readArrival':
      return readArrival(w, String(cmd.channel), Math.round(num(cmd.n, 1)), cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    case 'readAmplitude':
      return readAmplitude(w, String(cmd.channel), cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    case 'readFrequency':
      return readFrequency(w, cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    case 'readEnvelope':
      return readEnvelope(w, Math.round(num(cmd.n, 1)), cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    // Cierre y seguridad
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) {
        if (w.recording !== null) stopRecording(w);
        if (w.exciter.on) vibratorOff(w);
        w.tube.heaterOn = false;
      }
      emitF15(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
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

function startWork(w: F15World): F15DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF15(w, `err:${PPE_ERR[k][0]}`);
      emitF15(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF15(w, 'ppe');
  emitF15(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F15World, target: string): F15DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF15(w, `inspected:${target}`);
  const p = w.params;
  const ok = (good: boolean, a: string, b: string, params?: Record<string, number | string>) => emitF15(w, good ? a : b, good ? 'INFO' : 'WARN', params);
  switch (o.kind) {
    case 'exciter':
      emitF15(w, 'INSPECT_EXCITER', 'INFO', { mm: p.ampMaxMm });
      break;
    case 'string':
      ok(w.string.mounted && !w.string.snapped, 'INSPECT_STRING', 'INSPECT_STRING_OFF', { cm: G.len, type: w.string.type });
      break;
    case 'support':
      ok(w.support.secured, 'INSPECT_SUPPORT', 'INSPECT_SUPPORT_LOOSE', { end: w.string.farEnd === 'fixed' ? 'fija' : 'libre' });
      break;
    case 'dynamometer':
      emitF15(w, 'INSPECT_DYN', 'INFO', { n: p.dyn.rangeN, max: p.tensionMax });
      break;
    case 'ruler':
      emitF15(w, 'INSPECT_RULER', 'INFO', { cm: G.len });
      break;
    case 'sensor':
      emitF15(w, 'INSPECT_SENSOR', 'INFO', { mm: r2(p.sensor.ranges[p.sensor.ranges.length - 1] * 1000), gap: G.sensor.gap * 10 });
      break;
    case 'gauge':
      emitF15(w, 'INSPECT_GAUGE', 'INFO', { mm: 5 });
      break;
    case 'balance':
      emitF15(w, 'INSPECT_BALANCE', 'INFO', { g: p.balance.resG });
      break;
    case 'spool':
      emitF15(w, 'INSPECT_SPOOL', 'INFO', { m: p.balance.sampleM });
      break;
    case 'generator':
      emitF15(w, 'INSPECT_GENERATOR', 'INFO', { hz: p.freqMax });
      break;
    case 'tube':
      emitF15(w, 'INSPECT_TUBE', 'INFO', { m: p.tube.L });
      break;
    case 'speaker':
      emitF15(w, 'INSPECT_SPEAKER', 'INFO');
      break;
    case 'mic':
      emitF15(w, 'INSPECT_MIC', 'INFO', { pa: p.mic.rangeLow });
      break;
    case 'cap':
      ok(!w.tube.capped, 'INSPECT_CAP', 'INSPECT_CAP_ON');
      break;
    case 'thermometer':
      emitF15(w, 'INSPECT_THERMO', 'INFO', { res: p.thermo.resC });
      break;
    case 'heater':
      emitF15(w, 'INSPECT_HEATER', 'INFO', { max: p.thermo.maxC });
      break;
    case 'fork':
      emitF15(w, 'INSPECT_FORK', 'INFO', { hz: o.id === 'fork2' ? r1(fork2Hz(w)) : p.forks.f1 });
      break;
    case 'mallet':
      emitF15(w, 'INSPECT_MALLET', 'INFO');
      break;
    case 'logger':
      ok(w.logger.rateHz >= 4000, 'INSPECT_LOGGER', 'INSPECT_LOGGER_LOW', { hz: w.logger.rateHz });
      break;
    default:
      emitF15(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

function setPose(w: F15World, id: string, pose: Pose, support?: string): F15DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

/** Desmontar o soltar con la cuerda vibrando o el vibrador encendido deja energía en el sistema (F15-E40). */
const unsafe = (w: F15World) => w.exciter.on || stringMovingF15(w);

function unsafeDismantle(w: F15World, what: string): F15DispatchResult {
  errF15(w, 'E40', 'UNSAFE_DISMANTLE', 'CRITICAL', { what });
  bumpF15(w, 'unsafeDismantle');
  return { ok: false, code: 'MOVING' };
}

/** Reinicia el libro de energía (la mano, el tensor o un golpe son trabajo externo). */
function resetLedger(w: F15World) {
  w.energy = { e0: stringEnergyF15(w), work: 0, heat: 0 };
}

function restString(w: F15World) {
  const s = w.string;
  for (let i = 0; i < s.y.length; i++) {
    s.y[i] = 0;
    s.yp[i] = 0;
    s.env[i] = 0;
  }
  s.rest = true;
  w.exciter.pulseT0 = -1;
  w.energy = { e0: 0, work: 0, heat: 0 };
}

// ─────────────────────────── A — cuerda ───────────────────────────

function mountString(w: F15World, on: boolean): F15DispatchResult {
  const s = w.string;
  if (on) {
    if (s.mounted && !s.snapped) return { ok: true };
    if (w.exciter.on) return { ok: false, code: 'VIBRATOR_ON' };
    // Recuperación: una cuerda nueva del carrete, montada floja.
    s.mounted = true;
    s.snapped = false;
    s.tension = 0;
    s.mu = w.muTrue[s.type];
    restString(w);
    w.dyn.settleUntil = r6(w.timeS + w.params.dyn.settleS);
    w.trial++;
    emitF15(w, 'STRING_MOUNTED', 'INFO', { type: s.type });
    return { ok: true };
  }
  if (!s.mounted) return { ok: true };
  if (unsafe(w)) return unsafeDismantle(w, 'string');
  if (s.tension > 1) return { ok: false, code: 'TENSIONED' };
  s.mounted = false;
  restString(w);
  w.trial++;
  emitF15(w, 'STRING_REMOVED', 'INFO');
  return { ok: true };
}

function swapString(w: F15World, to: StringType): F15DispatchResult {
  const s = w.string;
  if (s.type === to && s.mounted) return { ok: true };
  if (unsafe(w)) return unsafeDismantle(w, 'string');
  if (s.mounted && !s.snapped && s.tension > 1) return { ok: false, code: 'TENSIONED' };
  s.type = to;
  s.mu = w.muTrue[to];
  s.mounted = true;
  s.snapped = false;
  s.tension = 0;
  restString(w);
  w.trial++;
  emitF15(w, 'STRING_SWAPPED', 'INFO', { type: to });
  return { ok: true };
}

function secureSupport(w: F15World, on: boolean): F15DispatchResult {
  if (w.support.secured === on) return { ok: true };
  if (!on && unsafe(w)) return unsafeDismantle(w, 'support');
  w.support.secured = on;
  if (on) rearmErrF15(w, 'E28');
  w.trial++;
  emitF15(w, on ? 'SUPPORT_SECURED' : 'SUPPORT_RELEASED', 'INFO');
  return { ok: true };
}

function setFarEnd(w: F15World, end: 'fixed' | 'free'): F15DispatchResult {
  const s = w.string;
  if (s.farEnd === end) return { ok: true };
  if (unsafe(w)) {
    // Cambiar el extremo con la cuerda vibrando: la frontera cambia durante la propagación (F15-E04).
    errF15(w, 'E04', 'SUPPORT_CHANGED_MOVING', 'WARN');
    return { ok: false, code: 'MOVING' };
  }
  s.farEnd = end;
  restString(w);
  w.trial++;
  emitF15(w, 'FAR_END_SET', 'INFO', { end: end === 'fixed' ? 'fija' : 'libre' });
  return { ok: true };
}

/** Comprueba la tensión al excitar: floja (F15-E01) o con vibración residual (F15-E15). */
function excitationChecks(w: F15World): string[] {
  const flags: string[] = [];
  if (w.string.tension < w.params.tensionSlack) {
    flags.push('SLACK');
    errF15(w, 'E01', 'STRING_SLACK', 'WARN', { n: r1(w.string.tension) });
  } else rearmErrF15(w, 'E01');
  if (!w.string.rest && maxAbs(w.string.y) > RESIDUAL_M) {
    flags.push('RESIDUAL');
    errF15(w, 'E15', 'RESIDUAL_VIBRATION', 'WARN', { mm: r2(maxAbs(w.string.y) * 1000) });
  } else rearmErrF15(w, 'E15');
  return flags;
}

function flickExciter(w: F15World, mm: number): F15DispatchResult {
  const s = w.string;
  if (!s.mounted || s.snapped) return { ok: false, code: 'NO_STRING' };
  if (w.exciter.on || w.exciter.drive > 0) return { ok: false, code: 'VIBRATOR_ON' };
  if (pulseActive(w)) return { ok: true };
  const flags = excitationChecks(w);
  const e = w.exciter;
  e.pulseT0 = w.timeS;
  e.pulseA = clamp(mm, 1, 10) / 1000;
  e.pulseW = w.params.pulseW;
  if (s.rest) {
    s.rest = false;
    resetLedger(w);
  }
  w.trial++;
  capture(w, 'string', flags);
  emitF15(w, 'PULSE_SENT', 'INFO', { mm: r1(e.pulseA * 1000) });
  return { ok: true };
}

function pluckString(w: F15World, xCm: number, mm: number): F15DispatchResult {
  const s = w.string;
  if (!s.mounted || s.snapped) return { ok: false, code: 'NO_STRING' };
  if (w.exciter.on || w.exciter.drive > 0) return { ok: false, code: 'VIBRATOR_ON' };
  const flags = excitationChecks(w);
  const L = G.len;
  const xp = clamp(xCm, 5, L - 5);
  const A = clamp(mm, -30, 30) / 1000;
  const N = s.y.length - 1;
  for (let i = 0; i <= N; i++) {
    const x = (i / N) * L;
    let y = x <= xp ? (A * x) / xp : (A * (L - x)) / (L - xp);
    if (s.farEnd === 'free' && x > xp) y = A;
    s.y[i] = y;
    s.yp[i] = y;
  }
  s.y[0] = s.yp[0] = 0;
  s.rest = false;
  resetLedger(w);
  // Puntear sobre un nodo del modo 2 o 3 (centro o tercios): ese modo queda sin excitar (F15-E03).
  if (s.farEnd === 'fixed' && [L / 2, L / 3, (2 * L) / 3].some((n) => Math.abs(xp - n) < 2)) errF15(w, 'E03', 'PLUCK_AT_NODE', 'WARN', { cm: r1(xp) });
  else rearmErrF15(w, 'E03');
  w.trial++;
  capture(w, 'string', flags);
  emitF15(w, 'STRING_PLUCKED', 'INFO', { cm: r1(xp), mm: r1(A * 1000) });
  return { ok: true };
}

function muteString(w: F15World): F15DispatchResult {
  const s = w.string;
  if (!s.mounted || s.snapped) return { ok: false, code: 'NO_STRING' };
  if (w.exciter.on) return { ok: false, code: 'VIBRATOR_ON' };
  if (s.rest) return { ok: true };
  restString(w);
  w.exciter.drive = 0;
  emitF15(w, 'STRING_MUTED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── B — tensión ───────────────────────────

function setTension(w: F15World, n: number): F15DispatchResult {
  const s = w.string;
  const p = w.params;
  if (!s.mounted || s.snapped) return { ok: false, code: 'NO_STRING' };
  const T = Math.round(clamp(n, 0, p.tensionMax) * 10) / 10;
  if (Math.abs(T - s.tension) < 1e-9) return { ok: true, value: T };
  if (stringMovingF15(w)) {
    // Girar el tensor con la cuerda vibrando: cambia la rapidez durante el ensayo (F15-E04).
    markRun(w, 'T_CHANGED', 'E04', 'TENSION_CHANGED_MOVING', { n: T });
    errF15(w, 'E04', 'TENSION_CHANGED_MOVING', 'WARN', { n: T });
  } else rearmErrF15(w, 'E04');
  s.tension = T;
  w.support.driftCm = 0;
  w.dyn.settleUntil = r6(w.timeS + p.dyn.settleS);
  w.trial++;
  if (T > p.tensionBreak) {
    // Sobretensión: la cuerda se corta (accidente, puesto bloqueado hasta montar otra).
    s.snapped = true;
    s.tension = 0;
    restString(w);
    if (w.exciter.on) vibratorOff(w);
    bumpF15(w, 'snap');
    emitF15(w, 'STRING_SNAPPED', 'CRITICAL', { n: T });
    if (!w.safety.block) w.safety.block = { code: 'STRING_SNAP', since: w.timeS };
    return { ok: true, value: T };
  }
  if (T >= p.tensionSlack) rearmErrF15(w, 'E01');
  resetLedger(w);
  emitF15(w, 'TENSION_SET', 'INFO', { n: T });
  return { ok: true, value: T };
}

// ─────────────────────────── Vibrador ───────────────────────────

function vibratorOff(w: F15World) {
  w.exciter.on = false;
  w.exciter.changedT = w.timeS;
}

function vibratorPower(w: F15World, on: boolean): F15DispatchResult {
  const e = w.exciter;
  if (e.on === on) return { ok: true };
  if (!on) {
    vibratorOff(w);
    emitF15(w, 'VIBRATOR_OFF', 'INFO');
    return { ok: true };
  }
  const s = w.string;
  if (!s.mounted || s.snapped) {
    // Vibrador sin cuerda: el brazo golpea libre (bloqueo).
    emitF15(w, 'VIBRATOR_UNLOADED', 'CRITICAL');
    bumpF15(w, 'unloaded');
    if (!w.safety.block) w.safety.block = { code: 'VIBRATOR_UNLOADED', since: w.timeS };
    return { ok: false, code: 'NO_STRING' };
  }
  const flags = excitationChecks(w);
  e.on = true;
  e.changedT = w.timeS;
  if (s.rest) {
    s.rest = false;
    resetLedger(w);
  }
  for (const f of flags) markRun(w, f, f === 'SLACK' ? 'E01' : 'E15', f === 'SLACK' ? 'STRING_SLACK' : 'RESIDUAL_VIBRATION');
  emitF15(w, 'VIBRATOR_ON', 'INFO', { hz: e.freqHz });
  return { ok: true };
}

// ─────────────────────────── E — sensores ───────────────────────────

function moveSensor(w: F15World, id: SensorId, xCm: number): F15DispatchResult {
  const S = G.sensor;
  const s = w.sensors[id];
  const other = w.sensors[id === 's1' ? 's2' : 's1'];
  let x = Math.round(clamp(xCm, S.min, S.max) * 10) / 10;
  // Los carros no se atraviesan: el que se mueve queda contra el otro.
  if (Math.abs(x - other.xCm) < S.sep) {
    const side = s.xCm < other.xCm ? -1 : 1;
    x = Math.round((other.xCm + side * S.sep) * 10) / 10;
    if (x < S.min || x > S.max || Math.sign(x - other.xCm) !== side) return { ok: false, code: 'SENSOR_IN_WAY' };
  }
  if (x === s.xCm) return { ok: true, value: x };
  s.xCm = x;
  const run = recordingF15(w);
  if (run && run.input === 'string' && !run.flags.includes('SENSOR_MOVED')) run.flags.push('SENSOR_MOVED');
  if (!occluded(w, id)) rearmErrF15(w, 'E25');
  return { ok: true, value: x };
}

function calibrateSensor(w: F15World, id: SensorId): F15DispatchResult {
  const s = w.sensors[id];
  if (!s.connected) return { ok: false, code: 'NOT_CONNECTED' };
  if (!w.gaugeIn) return { ok: false, code: 'NO_GAUGE' };
  if (Math.abs(s.xCm - gaugeS(w)) > 1.5) return { ok: false, code: 'NOT_OVER_GAUGE' };
  const unstable = w.timeS < s.settleUntil;
  // El bloque mide 5,00 mm: la pendiente entre la cuerda y su cara fija la escala (con el giro).
  s.scale = r6(Math.cos(s.tiltDeg * DEG) * (unstable ? 1.012 : 1));
  s.calibrated = !unstable;
  if (!unstable) {
    rearmErrF15(w, 'E27');
    flagF15(w, `cal:${id}`);
  }
  emitF15(w, unstable ? 'CALIBRATED_UNSTABLE' : 'SENSOR_CALIBRATED', unstable ? 'WARN' : 'INFO', { id });
  return { ok: true };
}

function zeroSensors(w: F15World): F15DispatchResult {
  const ids = (['s1', 's2'] as const).filter((id) => w.sensors[id].connected);
  if (!ids.length) return { ok: false, code: 'NOT_CONNECTED' };
  let anyBad = false;
  for (const id of ids) {
    const s = w.sensors[id];
    const bad = w.timeS < s.settleUntil || stringMovingF15(w) || occluded(w, id);
    // Cero con la cuerda quieta bajo el cabezal: el corrimiento propio (y el del golpe) queda absorbido.
    s.offsetM = bad ? r6(s.offsetM - 0.0004) : 0;
    s.knocked = bad ? s.knocked : false;
    s.zeroed = !bad;
    anyBad ||= bad;
  }
  if (!anyBad) {
    rearmErrF15(w, 'E21');
    rearmErrF15(w, 'E39');
    flagF15(w, 'sensorsZeroed');
  }
  emitF15(w, anyBad ? 'ZEROED_UNSTABLE' : 'SENSORS_ZEROED', anyBad ? 'WARN' : 'INFO');
  return { ok: true };
}

// ─────────────────────────── Registros ───────────────────────────

/** Canales que registra cada entrada (solo los conectados). */
function channelsOf(w: F15World, input: LoggerInput): { ch: string[]; missing: boolean } {
  if (input === 'string') {
    const ch = (['s1', 's2'] as const).filter((id) => w.sensors[id].connected);
    return { ch, missing: ch.length < 2 };
  }
  if (input === 'tube') return { ch: w.mics.mic1.connected ? ['m1'] : [], missing: !w.mics.mic1.connected };
  return { ch: w.mics.mic2.connected ? ['m2'] : [], missing: !w.mics.mic2.connected };
}

function setupOf(w: F15World, run?: WaveRun): F15Setup {
  if (run) return run.setup;
  return {
    tension: r4(w.string.tension), stringType: w.string.type, farEnd: w.string.farEnd, driving: w.exciter.on, freqHz: w.exciter.freqHz,
    s1Cm: w.sensors.s1.xCm, s2Cm: w.sensors.s2.xCm, micCm: w.tube.micCm, speakerCm: w.tube.speakerCm, capped: w.tube.capped, airC: r4(w.tube.airC),
    forks: (['fork1', 'fork2'] as const).filter((k) => forkAmp(w, w.forks[k]) > FORK_QUIET), rateHz: w.logger.rateHz, run: 0,
    trueV: r4(waveSpeedF15(w)), trueC: r4(soundSpeedF15(w)), trueF1: w.forks.fork1.f, trueF2: r4(fork2Hz(w)),
  };
}

function newRun(w: F15World, input: LoggerInput, triggered: boolean, flags: string[]): WaveRun {
  const id = (w.runOrder[w.runOrder.length - 1] ?? 0) + 1;
  const l = w.logger;
  const { ch, missing } = channelsOf(w, input);
  const f = [...flags];
  if (missing) f.push('UNPLUGGED');
  if (input !== 'forks' && l.rateHz < 4000) f.push('LOW_RATE');
  if (!triggered && input !== 'forks') f.push('NO_TRIGGER');
  if (input === 'string') {
    if (w.string.tension < w.params.tensionSlack && !f.includes('SLACK')) f.push('SLACK');
    if (!w.support.secured) f.push('UNSECURED');
  }
  const lsb: Record<string, number> = {};
  for (const c of ch) lsb[c] = c === 's1' || c === 's2' ? w.params.sensor.resM : micRes(w);
  const run: WaveRun = {
    id, input, t0: w.timeS, tBegin: w.timeS, tEnd: w.timeS, window: triggered ? WINDOW[input] : 0, rateHz: l.rateHz, tStart: 0,
    ch: Object.fromEntries(ch.map((c) => [c, [] as number[]])), lsb, flags: [...new Set(f)], triggered, trial: w.trial, setup: { ...setupOf(w), run: id },
    clicks: [],
  };
  w.runs[id] = run;
  w.runOrder.push(id);
  while (w.runOrder.length > MAX_RUNS) delete w.runs[w.runOrder.shift() as number];
  w.recording = id;
  if (input === 'forks') noteForks(w, run);
  return run;
}

/** Diapasones que suenan durante un registro de la entrada de diapasones; alias si se muestrea por debajo de Nyquist. */
function noteForks(w: F15World, run: WaveRun) {
  for (const k of ['fork1', 'fork2'] as const) if (forkAmp(w, w.forks[k]) > FORK_QUIET && !run.setup.forks.includes(k)) run.setup.forks.push(k);
  const fmax = Math.max(0, ...run.setup.forks.map((k) => w.forks[k as 'fork1' | 'fork2'].f));
  if (fmax > 0 && run.rateHz < 2 * fmax && !run.flags.includes('ALIASED')) run.flags.push('ALIASED');
}

/** Captura con disparo: si el registrador está armado en esta entrada, el pulso abre un registro con t = 0 en él. */
function capture(w: F15World, input: LoggerInput, flags: string[]) {
  const run = recordingF15(w);
  if (run) {
    // Registro manual en curso: el pulso queda dentro, sin marca de inicio.
    if (run.input === input) for (const f of flags) if (!run.flags.includes(f)) run.flags.push(f);
    return run;
  }
  if (!w.logger.trigger || w.logger.input !== input) return null;
  const r = newRun(w, input, true, flags);
  emitF15(w, 'CAPTURE_TRIGGERED', 'INFO', { run: r.id, hz: r.rateHz });
  return r;
}

function startRecording(w: F15World): F15DispatchResult {
  if (w.recording !== null) return { ok: true, value: w.recording };
  if (w.logger.trigger && w.logger.input !== 'forks') return { ok: false, code: 'ARMED' };
  const run = newRun(w, w.logger.input, false, []);
  emitF15(w, 'RECORDING_STARTED', 'INFO', { run: run.id, hz: run.rateHz });
  return { ok: true, value: run.id };
}

function stopRecording(w: F15World): F15DispatchResult {
  const run = recordingF15(w);
  if (!run) return { ok: true };
  run.tEnd = w.timeS;
  w.recording = null;
  emitF15(w, 'RECORDING_STOPPED', 'INFO', { run: run.id, n: samplesOf(run) });
  return { ok: true, value: run.id };
}

const samplesOf = (run: WaveRun) => Math.max(0, ...Object.values(run.ch).map((a) => a.length));

/** Guarda una muestra (en cuentas del conversor) con su recorte. */
function push(run: WaveRun, c: string, v: number, range: number) {
  let x = v;
  if (Math.abs(x) > range) {
    x = Math.sign(x) * range;
    if (!run.flags.includes('CLIPPED')) run.flags.push('CLIPPED');
  }
  run.ch[c].push(Math.round(x / run.lsb[c]));
}

/** Instante absoluto de la muestra k del registro. */
const sampleT = (run: WaveRun, k: number) => run.t0 + run.tStart + k / run.rateHz;

function fireClick(w: F15World, run: WaveRun | null) {
  if (!run || run.input !== 'tube') return;
  const d = micDistanceM(w);
  run.clicks.push({ t: w.timeS, d: r6(d), s: w.tube.speakerCm / 100, c: r6(soundSpeedF15(w)), capped: w.tube.capped, outside: w.tube.micCm > w.params.tube.L * 100 });
  if (d < NEAR_M && !run.flags.includes('NEAR_SOURCE')) run.flags.push('NEAR_SOURCE');
  if (w.tube.micCm > w.params.tube.L * 100 && !run.flags.includes('OUTSIDE_TUBE')) run.flags.push('OUTSIDE_TUBE');
  if (w.tube.capped && !run.flags.includes('TUBE_CLOSED')) run.flags.push('TUBE_CLOSED');
}

function firePulse(w: F15World): F15DispatchResult {
  const run = capture(w, 'tube', []);
  fireClick(w, run);
  emitF15(w, 'CLICK_FIRED', 'INFO', { cm: r1(micDistanceM(w) * 100) });
  return { ok: true, value: run?.id };
}

/** Presión en el micrófono 1 (Pa) en el instante `t` por los clics del registro (sin ruido). */
function tubePressure(w: F15World, run: WaveRun, t: number): number {
  const p = w.params.tube;
  const Lt = p.L;
  let P = 0;
  for (const c of run.clicks) {
    const g = (path: number, amp: number) => {
      const u = t - c.t - p.latencyS - path / c.c;
      return Math.abs(u) > 6 * p.clickSigmaS ? 0 : amp * Math.exp(-(u * u) / (2 * p.clickSigmaS * p.clickSigmaS));
    };
    const direct = c.outside ? 0.5 : 1;
    P += g(c.d, (direct * p.clickPaM) / Math.max(0.02, c.d));
    // Eco del extremo lejano: invertido con la boca abierta, derecho con la tapa.
    const path = 2 * Lt + 2 * c.s - c.d;
    if (!c.outside && path > c.d) P += g(path, ((c.capped ? 1 : -0.85) * p.clickPaM) / path);
  }
  return P;
}

/** Presión en el micrófono 2 (Pa) por los diapasones. */
function forkPressure(w: F15World, t: number): number {
  let P = 0;
  for (const k of ['fork1', 'fork2'] as const) {
    const f = w.forks[k];
    if (f.A0 <= 0 || t < f.t0) continue;
    P += forkAmp(w, f, t) * Math.sin(TWO_PI * f.f * (t - f.t0) + f.ph0);
  }
  return P;
}

/** Muestras analíticas (tubo y diapasones) hasta `tUntil`. */
function sampleAnalytic(w: F15World, run: WaveRun, tUntil: number) {
  const p = w.params;
  const c = run.input === 'tube' ? 'm1' : 'm2';
  if (!run.ch[c]) return;
  const R = micRange(w);
  const arr = run.ch[c];
  const outside = run.input === 'tube' && w.tube.micCm > p.tube.L * 100;
  while (arr.length < MAX_SAMPLES) {
    const t = sampleT(run, arr.length);
    if (t > tUntil + 1e-12) break;
    let v = run.input === 'tube' ? tubePressure(w, run, t) : forkPressure(w, t);
    v += gaussF15(w) * (p.tube.noisePa + (outside ? p.tube.ambientPa : 0)) * p.noiseFactor;
    push(run, c, v, R);
  }
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF15['kind'], string> = { tension: 'T', mass: 'm', ruler: 'x', drive: 'g', arrival: 't', amplitude: 'a', temperature: 'θ', frequency: 'f', envelope: 'e' };

function addReading(w: F15World, r: Omit<ReadingF15, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number }): ReadingF15 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF15 = { ...r, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const quant = quantizeReading;

const FLAG_ERR: Record<string, [string, string]> = {
  SLACK: ['E01', 'STRING_SLACK'],
  T_CHANGED: ['E04', 'TENSION_CHANGED_MOVING'],
  NEAR_SOURCE: ['E07', 'MIC_TOO_CLOSE'],
  NO_BEATS: ['E10', 'EQUAL_FORKS'],
  ALIASED: ['E12', 'BELOW_NYQUIST'],
  OUTSIDE_TUBE: ['E13', 'MIC_OUTSIDE_TUBE'],
  TUBE_CLOSED: ['E14', 'TUBE_CAPPED'],
  RESIDUAL: ['E15', 'RESIDUAL_VIBRATION'],
  NO_TRIGGER: ['E20', 'NO_TRIGGER'],
  NO_ZERO: ['E21', 'NOT_ZEROED'],
  CLIPPED: ['E22', 'SENSOR_SATURATED'],
  UNPLUGGED: ['E23', 'NO_SIGNAL'],
  LOW_RATE: ['E24', 'LOW_RATE'],
  OCCLUDED: ['E25', 'VIEW_OCCLUDED'],
  TILTED: ['E26', 'SENSOR_TILTED'],
  UNCALIBRATED: ['E27', 'SENSOR_UNCALIBRATED'],
  DRIFT: ['E28', 'SUPPORT_DRIFT'],
  PARALLAX: ['E29', 'RULER_PARALLAX'],
  UNSTABLE: ['E30', 'READ_BEFORE_STABLE'],
  MOVING: ['E30', 'READ_BEFORE_STABLE'],
  TRANSIENT: ['E30', 'READ_BEFORE_STABLE'],
  CONFIG_CHANGED: ['E32', 'CONFIG_DURING_RUN'],
  FREQ_CHANGED: ['E32', 'CONFIG_DURING_RUN'],
  POST_IMPACT: ['E39', 'READ_AFTER_IMPACT'],
};
export const FLAG_ERR_F15 = FLAG_ERR;

const raiseFlags = (w: F15World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF15(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF15(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const runFor = (w: F15World, runId?: number) => {
  const id = runId ?? w.runOrder[w.runOrder.length - 1];
  return id !== undefined ? w.runs[id] : undefined;
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

function readTension(w: F15World): F15DispatchResult {
  const p = w.params;
  if (!w.string.mounted || w.string.snapped) return { ok: false, code: 'NO_STRING' };
  const flags: string[] = [];
  if (!w.dyn.zeroed) flags.push('NO_ZERO');
  if (w.timeS < w.dyn.settleUntil) flags.push('UNSTABLE');
  if (stringMovingF15(w)) flags.push('MOVING');
  if (w.string.tension < p.tensionSlack) flags.push('SLACK');
  if (!w.support.secured && w.support.driftCm > 0.02) flags.push('DRIFT');
  let v = w.string.tension + (w.dyn.zeroed ? 0 : w.dyn.offsetN) + gaussF15(w) * 0.03 * p.noiseFactor;
  if (v > p.dyn.rangeN) {
    flags.push('CLIPPED');
    v = p.dyn.rangeN;
  }
  const value = quant(v, p.dyn.resN);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'dyn01');
  const r = addReading(w, {
    kind: 'tension', instrumentId: 'dyn01', value, unit: 'N', resolution: p.dyn.resN, uncertainty: p.uB.dynN, sourceObjectIds: ['dyn01', 'string01'], qualityFlags: qf,
    trueValue: w.string.tension, target: 'tension', aux: null, setup: setupOf(w),
  });
  emitF15(w, 'TENSION_READ', warnIf(qf), { n: value });
  return { ok: true, id: r.id, value };
}

function readMass(w: F15World): F15DispatchResult {
  const p = w.params;
  if (!w.balance.sampleOn) return { ok: false, code: 'NO_SAMPLE' };
  const flags: string[] = [];
  if (!w.balance.tared) flags.push('NO_ZERO');
  if (w.timeS < w.balance.settleUntil) flags.push('UNSTABLE');
  const truth = w.muTrue[w.string.type] * p.balance.sampleM * 1000;
  const value = quant(truth + (w.balance.tared ? 0 : w.balance.offsetG) + gaussF15(w) * 0.004 * p.noiseFactor, p.balance.resG);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'balance01');
  const r = addReading(w, {
    kind: 'mass', instrumentId: 'balance01', value, unit: 'g', resolution: p.balance.resG, uncertainty: p.uB.massG, sourceObjectIds: ['balance01', 'spool01'], qualityFlags: qf,
    trueValue: truth, target: 'sample', aux: null, setup: setupOf(w),
  });
  emitF15(w, 'MASS_READ', warnIf(qf), { g: value });
  return { ok: true, id: r.id, value };
}

function readRuler(w: F15World, target: string, viewDeg: number): F15DispatchResult {
  const p = w.params;
  const t = target === 's1' || target === 's2' || target === 'mic' ? target : 'length';
  const truth = t === 'length' ? G.len : t === 'mic' ? w.tube.micCm : w.sensors[t].xCm;
  const flags: string[] = [];
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 5) {
    // El índice va separado de la escala: mirado de costado se proyecta sobre otra marca.
    flags.push('PARALLAX');
    shift = p.rulerGapCm * Math.tan(view * DEG);
  }
  const value = quant(truth + shift, p.rulerResCm);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'ruler01');
  const r = addReading(w, {
    kind: 'ruler', instrumentId: t === 'mic' ? 'mic01' : 'ruler01', value, unit: 'cm', resolution: p.rulerResCm, uncertainty: p.uB.rulerCm, sourceObjectIds: ['ruler01'], qualityFlags: qf,
    trueValue: truth, target: t, aux: null, setup: setupOf(w),
  });
  emitF15(w, 'RULER_READ', qf.length ? 'WARN' : 'INFO', { cm: value });
  return { ok: true, id: r.id, value };
}

function readDrive(w: F15World): F15DispatchResult {
  const e = w.exciter;
  const flags: string[] = [];
  if (e.on && w.timeS - e.changedT < 4 / Math.max(0.5, w.string.gamma)) flags.push('TRANSIENT');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'generator01');
  const r = addReading(w, {
    kind: 'drive', instrumentId: 'generator01', value: e.freqHz, unit: 'Hz', resolution: 0.1, uncertainty: 0.1 / Math.sqrt(12), sourceObjectIds: ['generator01', 'exciter01'], qualityFlags: qf,
    trueValue: e.freqHz, target: e.on ? 'on' : 'off', aux: null, setup: setupOf(w),
  });
  emitF15(w, 'DRIVE_READ', warnIf(qf), { hz: e.freqHz });
  return { ok: true, id: r.id, value: e.freqHz };
}

function readTemperature(w: F15World): F15DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  if (!w.thermo.connected) flags.push('UNPLUGGED');
  if (w.timeS < w.thermo.settleUntil) flags.push('UNSTABLE');
  const target = w.tube.heaterOn ? w.tube.setpointC : w.tube.roomC;
  const tau = w.tube.heaterOn ? p.thermo.tauHeatS : p.thermo.tauCoolS;
  if (Math.abs(target - w.tube.airC) / tau > 0.01) flags.push('UNSTABLE');
  const value = w.thermo.connected ? quant(w.tube.airC + w.thermo.offsetC + gaussF15(w) * 0.03 * p.noiseFactor, p.thermo.resC) : NaN;
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'thermo01');
  const r = addReading(w, {
    kind: 'temperature', instrumentId: 'thermo01', value, unit: '°C', resolution: p.thermo.resC, uncertainty: p.uB.thermoC, sourceObjectIds: ['thermo01', 'tube01'], qualityFlags: qf,
    trueValue: w.tube.airC, target: 'air', aux: null, setup: setupOf(w),
  });
  emitF15(w, 'TEMPERATURE_READ', warnIf(qf), { c: value });
  return { ok: true, id: r.id, value };
}

/** Banderas de un registro que pasan a una lectura de `kind` (solo las que cambian ESA magnitud). */
const RELEVANT: Record<'arrival' | 'amplitude' | 'frequency' | 'envelope', string[]> = {
  arrival: ['UNPLUGGED', 'LOW_RATE', 'NO_TRIGGER', 'CLIPPED', 'OCCLUDED', 'SLACK', 'T_CHANGED', 'RESIDUAL', 'DRIFT', 'CONFIG_CHANGED', 'NEAR_SOURCE', 'OUTSIDE_TUBE', 'TUBE_CLOSED', 'SENSOR_MOVED'],
  amplitude: ['UNPLUGGED', 'CLIPPED', 'OCCLUDED', 'TILTED', 'UNCALIBRATED', 'POST_IMPACT', 'SLACK', 'T_CHANGED', 'DRIFT', 'CONFIG_CHANGED', 'FREQ_CHANGED', 'SENSOR_MOVED'],
  frequency: ['UNPLUGGED', 'CLIPPED', 'ALIASED', 'CONFIG_CHANGED'],
  envelope: ['UNPLUGGED', 'CLIPPED', 'ALIASED', 'CONFIG_CHANGED'],
};

/** Banderas de un canal de sensor óptico al empezar (o durante) el registro. */
function channelFlags(run: WaveRun, c: string): string[] {
  if (c !== 's1' && c !== 's2') return [];
  return run.flags.filter((f) => f.startsWith(`${c}:`)).map((f) => f.slice(3));
}

function readFlags(run: WaveRun, kind: keyof typeof RELEVANT, c: string): string[] {
  return [...new Set([...run.flags, ...channelFlags(run, c)].filter((f) => RELEVANT[kind].includes(f)))];
}

function noSignal(w: F15World, run: WaveRun, kind: ReadingF15['kind'], unit: ReadingF15['unit'], c: string, index?: number) {
  const qf = [...new Set([...readFlags(run, kind as keyof typeof RELEVANT, c), 'UNPLUGGED'])];
  raiseFlags(w, qf, 'logger01');
  const r = addReading(w, {
    kind, instrumentId: 'logger01', value: NaN, unit, resolution: 1 / run.rateHz, uncertainty: 1 / run.rateHz, sourceObjectIds: ['logger01'], qualityFlags: qf, trueValue: 0,
    target: kind, channel: c, index, aux: null, run: run.id, setup: setupOf(w, run),
  });
  return { ok: true, id: r.id, value: NaN };
}

/** Señal de un canal en unidades del instrumento (m de los sensores, Pa de los micrófonos) con sus instantes (s, relativos a t0). */
export function channelF15(run: WaveRun, c: string): { t: number[]; x: number[] } {
  const a = run.ch[c] ?? [];
  const lsb = run.lsb[c] ?? 1;
  const t = a.map((_, k) => run.tStart + k / run.rateHz);
  return { t, x: a.map((v) => v * lsb) };
}

/**
 * Pulsos de un canal: tramos donde la señal se aparta de la línea de base más de un 30 % del máximo. Cada pulso da su
 * instante central (punto medio entre los cruces de media altura, interpolados) y su signo.
 */
export function pulsesF15(run: WaveRun, c: string): Array<{ t: number; v: number; sign: number }> {
  const { t, x } = channelF15(run, c);
  if (x.length < 8) return [];
  const nb = Math.max(4, Math.min(16, Math.floor(x.length * 0.05)));
  const base = x.slice(0, nb).reduce((s, v) => s + v, 0) / nb;
  const d = x.map((v) => v - base);
  const peak = d.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  const floor = c.startsWith('m') ? 0.05 : 3e-4;
  if (peak < floor) return [];
  const thr = Math.max(floor, 0.3 * peak);
  const out: Array<{ t: number; v: number; sign: number }> = [];
  let i = 0;
  while (i < d.length) {
    if (Math.abs(d[i]) <= thr) {
      i++;
      continue;
    }
    const sg = Math.sign(d[i]);
    let j = i;
    let k = i;
    while (j < d.length && Math.sign(d[j]) === sg && Math.abs(d[j]) > thr * 0.5) {
      if (Math.abs(d[j]) > Math.abs(d[k])) k = j;
      j++;
    }
    const half = Math.abs(d[k]) / 2;
    // Cruces de media altura a cada lado del extremo (interpolados).
    let a = k;
    while (a > 0 && Math.abs(d[a - 1]) * sg * sg > half && Math.sign(d[a - 1]) === sg) a--;
    let b = k;
    while (b < d.length - 1 && Math.abs(d[b + 1]) > half && Math.sign(d[b + 1]) === sg) b++;
    const lerp = (p: number, q: number) => {
      const vp = Math.abs(d[p]);
      const vq = Math.abs(d[q]);
      return Math.abs(vq - vp) > 1e-15 ? t[p] + ((half - vp) / (vq - vp)) * (t[q] - t[p]) : t[p];
    };
    const tr = a > 0 ? lerp(a - 1, a) : t[a];
    const tf = b < d.length - 1 ? lerp(b + 1, b) : t[b];
    if (j - i >= 1) out.push({ t: (tr + tf) / 2, v: d[k], sign: sg });
    i = Math.max(j, i + 1);
  }
  return out;
}

/** Amplitud (m) de la componente a la frecuencia `f` por mínimos cuadrados x ≈ m + C cos ωt + S sin ωt, en un tramo. */
function fitAmplitude(t: number[], x: number[], f: number): number {
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  const r = [0, 0, 0];
  for (let k = 0; k < x.length; k++) {
    const ph = TWO_PI * f * t[k];
    const v = [1, Math.cos(ph), Math.sin(ph)];
    for (let i = 0; i < 3; i++) {
      r[i] += v[i] * x[k];
      for (let j = 0; j < 3; j++) M[i][j] += v[i] * v[j];
    }
  }
  const det3 = (A: number[][]) =>
    A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
  const D = det3(M);
  if (!(Math.abs(D) > 1e-12)) return NaN;
  const col = (k: number) => M.map((row, i) => row.map((v, j) => (j === k ? r[i] : v)));
  return Math.hypot(det3(col(1)) / D, det3(col(2)) / D);
}

/** Amplitud estacionaria de un canal (m) y la de cada mitad del registro (para ver si todavía hay transitorio). */
export function amplitudeF15(run: WaveRun, c: string): { A: number; A1: number; A2: number; cycles: number } | null {
  const f = run.setup.freqHz;
  const { t, x } = channelF15(run, c);
  if (!run.setup.driving || x.length < 16 || !(f > 0)) return null;
  const dur = t[t.length - 1] - t[0];
  const cycles = Math.floor(dur * f);
  if (cycles < 4) return null;
  const h = Math.floor(x.length / 2);
  return { A: fitAmplitude(t, x, f), A1: fitAmplitude(t.slice(0, h), x.slice(0, h), f), A2: fitAmplitude(t.slice(h), x.slice(h), f), cycles };
}

/** Frecuencia por cruces ascendentes por cero con histéresis (Hz). */
export function zeroCrossFreqF15(run: WaveRun, c = 'm2'): number {
  const { t, x } = channelF15(run, c);
  if (x.length < 8) return NaN;
  const mean = x.reduce((s, v) => s + v, 0) / x.length;
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v - mean)), 0);
  const hy = 0.1 * peak;
  if (!(peak > 0.01)) return NaN;
  const ups: number[] = [];
  let armed = false;
  for (let k = 1; k < x.length; k++) {
    const a = x[k - 1] - mean;
    const b = x[k] - mean;
    if (a < -hy) armed = true;
    if (armed && a < 0 && b >= 0) {
      ups.push(t[k - 1] + (-a / (b - a)) * (t[k] - t[k - 1]));
      armed = false;
    }
  }
  return ups.length >= 3 ? (ups.length - 1) / (ups[ups.length - 1] - ups[0]) : NaN;
}

/**
 * Máximos de la envolvente del micrófono 2: |x| máximo en ventanas de 5 ms, suavizado, y máximos entre mínimos (la
 * envolvente debe caer por debajo de la mitad del último máximo para contar el siguiente). El tramo con que empieza el
 * registro (si arranca bajando) no cuenta.
 */
export function envelopeMaximaF15(run: WaveRun): Array<{ t: number; A: number }> {
  const { t, x } = channelF15(run, 'm2');
  if (x.length < 32) return [];
  const W = Math.max(2, Math.round(0.005 * run.rateHz));
  const et: number[] = [];
  const ev: number[] = [];
  for (let k = 0; k + W <= x.length; k += W) {
    let m = 0;
    for (let j = k; j < k + W; j++) m = Math.max(m, Math.abs(x[j]));
    et.push(t[k + Math.floor(W / 2)]);
    ev.push(m);
  }
  const e = ev.map((v, i) => (ev[Math.max(0, i - 1)] + 2 * v + ev[Math.min(ev.length - 1, i + 1)]) / 4);
  const out: Array<{ t: number; A: number }> = [];
  let mode: 'max' | 'min' = 'max';
  let best = 0;
  let lo = Infinity;
  let lastMax = 0;
  for (let i = 0; i < e.length; i++) {
    if (mode === 'max') {
      if (e[i] >= e[best]) best = i;
      if (e[i] < 0.5 * e[best]) {
        if (best > 1 && best < e.length - 2 && e[best] > 0.03) {
          // Refinamiento parabólico del máximo.
          const a = e[best - 1];
          const b = e[best];
          const c = e[best + 1];
          const den = a - 2 * b + c;
          const off = Math.abs(den) > 1e-15 ? (0.5 * (a - c)) / den : 0;
          out.push({ t: et[best] + off * (W / run.rateHz), A: b - 0.25 * (a - c) * off });
        }
        lastMax = e[best];
        mode = 'min';
        lo = e[i];
      }
    } else {
      lo = Math.min(lo, e[i]);
      if (e[i] > 0.5 * lastMax && e[i] > 1.5 * lo + 0.01) {
        mode = 'max';
        best = i;
      }
    }
  }
  return out;
}

function readArrival(w: F15World, c: string, n: number, runId?: number): F15DispatchResult {
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.input === 'forks') return { ok: false, code: 'WRONG_INPUT' };
  if (!run.ch[c]) return noSignal(w, run, 'arrival', 's', c, n);
  const ps = pulsesF15(run, c);
  if (n < 1 || n > ps.length) return { ok: false, code: 'NO_PULSE', value: ps.length };
  const pk = ps[n - 1];
  const qf = readFlags(run, 'arrival', c);
  raiseFlags(w, qf, 'logger01');
  const res = 1 / run.rateHz;
  const value = quant(pk.t, res / 10);
  const r = addReading(w, {
    kind: 'arrival', instrumentId: 'logger01', value, unit: 's', resolution: res, uncertainty: res / Math.sqrt(6), sourceObjectIds: ['logger01', run.input === 'tube' ? 'mic01' : c === 's2' ? 'sens2' : 'sens1'],
    qualityFlags: qf, trueValue: pk.t, target: run.input, channel: c, index: n, aux: pk.sign, run: run.id, setup: setupOf(w, run),
  });
  emitF15(w, 'ARRIVAL_READ', warnIf(qf), { n, s: value });
  return { ok: true, id: r.id, value };
}

function readAmplitude(w: F15World, c: string, runId?: number): F15DispatchResult {
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.input !== 'string') return { ok: false, code: 'WRONG_INPUT' };
  if (!run.setup.driving) return { ok: false, code: 'NOT_DRIVEN' };
  if (!run.ch[c]) return noSignal(w, run, 'amplitude', 'mm', c);
  const a = amplitudeF15(run, c);
  if (!a) return { ok: false, code: 'NO_CYCLES' };
  const qf = readFlags(run, 'amplitude', c);
  if (Math.abs(a.A2 - a.A1) > 0.04 * Math.max(a.A1, a.A2, 2e-4)) qf.push('TRANSIENT');
  const flags = [...new Set(qf)];
  raiseFlags(w, flags, 'logger01');
  const value = quant(a.A * 1000, 0.01);
  const xs = c === 's2' ? run.setup.s2Cm : run.setup.s1Cm;
  const r = addReading(w, {
    kind: 'amplitude', instrumentId: 'logger01', value, unit: 'mm', resolution: 0.01, uncertainty: 0.01 / Math.sqrt(12) + 0.02, sourceObjectIds: ['logger01', c === 's2' ? 'sens2' : 'sens1'],
    qualityFlags: flags, trueValue: a.A * 1000, target: 'amplitude', channel: c, aux: xs, run: run.id, setup: setupOf(w, run),
  });
  emitF15(w, 'AMPLITUDE_READ', warnIf(flags), { mm: value });
  return { ok: true, id: r.id, value };
}

function readFrequency(w: F15World, runId?: number): F15DispatchResult {
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.input !== 'forks') return { ok: false, code: 'WRONG_INPUT' };
  if (!run.ch.m2) return noSignal(w, run, 'frequency', 'Hz', 'm2');
  const f = zeroCrossFreqF15(run);
  if (!Number.isFinite(f)) return { ok: false, code: 'NO_SIGNAL' };
  const qf = readFlags(run, 'frequency', 'm2');
  if (run.setup.forks.length > 1) qf.push('BEATS');
  const flags = [...new Set(qf)];
  raiseFlags(w, flags, 'logger01');
  const value = quant(f, 0.01);
  const fk = run.setup.forks[0] as 'fork1' | 'fork2' | undefined;
  const r = addReading(w, {
    kind: 'frequency', instrumentId: 'logger01', value, unit: 'Hz', resolution: 0.01, uncertainty: w.params.uB.freqHz, sourceObjectIds: ['logger01', 'mic02', ...run.setup.forks],
    qualityFlags: flags, trueValue: fk ? (fk === 'fork1' ? run.setup.trueF1 : run.setup.trueF2) : f, target: run.setup.forks.join('+') || 'none', channel: 'm2', aux: null, run: run.id,
    setup: setupOf(w, run),
  });
  emitF15(w, 'FREQUENCY_READ', warnIf(flags), { hz: value });
  return { ok: true, id: r.id, value };
}

function readEnvelope(w: F15World, n: number, runId?: number): F15DispatchResult {
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.input !== 'forks') return { ok: false, code: 'WRONG_INPUT' };
  if (!run.ch.m2) return noSignal(w, run, 'envelope', 's', 'm2', n);
  const mx = envelopeMaximaF15(run);
  const both = run.setup.forks.length > 1;
  if (both && mx.length < 2 && Math.abs(run.setup.trueF1 - run.setup.trueF2) < 0.3) {
    // Dos diapasones iguales: la envolvente no late; leerla como «sin pulsaciones» es una conclusión falsa (F15-E10).
    const qf = [...new Set([...readFlags(run, 'envelope', 'm2'), 'NO_BEATS'])];
    raiseFlags(w, qf, 'logger01');
    const r = addReading(w, {
      kind: 'envelope', instrumentId: 'logger01', value: NaN, unit: 's', resolution: 0.005, uncertainty: 0.005, sourceObjectIds: ['logger01', 'mic02'], qualityFlags: qf, trueValue: 0,
      target: 'envelope', channel: 'm2', index: n, aux: null, run: run.id, setup: setupOf(w, run),
    });
    emitF15(w, 'ENVELOPE_READ', 'WARN', { n, s: NaN });
    return { ok: true, id: r.id, value: NaN };
  }
  if (n < 1 || n > mx.length) return { ok: false, code: 'NO_MAXIMUM', value: mx.length };
  const m = mx[n - 1];
  const qf = readFlags(run, 'envelope', 'm2');
  if (!both) qf.push('ONE_SOURCE');
  const flags = [...new Set(qf)];
  raiseFlags(w, flags, 'logger01');
  const res = 1 / run.rateHz;
  const value = quant(m.t, res / 10);
  const r = addReading(w, {
    kind: 'envelope', instrumentId: 'logger01', value, unit: 's', resolution: res, uncertainty: 0.005 / Math.sqrt(12), sourceObjectIds: ['logger01', 'mic02', ...run.setup.forks],
    qualityFlags: flags, trueValue: m.t, target: 'envelope', channel: 'm2', index: n, aux: r4(m.A), run: run.id, setup: setupOf(w, run),
  });
  emitF15(w, 'ENVELOPE_READ', warnIf(flags), { n, s: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F15World): F15DispatchResult {
  if (w.exciter.on || stringMovingF15(w)) {
    // Cerrar con el vibrador encendido o la cuerda vibrando: queda energía y movimiento (F15-E40).
    errF15(w, 'E40', 'UNSAFE_DISMANTLE', 'CRITICAL', { what: 'station' });
    return { ok: false, code: w.exciter.on ? 'VIBRATOR_ON' : 'MOVING' };
  }
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (w.gaugeIn) return { ok: false, code: 'GAUGE_IN' };
  if (w.tube.heaterOn) return { ok: false, code: 'HEATER_ON' };
  if (forksRingingF15(w)) return { ok: false, code: 'FORKS_RINGING' };
  if (w.string.mounted && !w.string.snapped && w.string.tension > 1) return { ok: false, code: 'TENSIONED' };
  rearmErrF15(w, 'E40');
  flagF15(w, 'stationClosed');
  emitF15(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F15World): F15DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (w.exciter.on) return { ok: false, code: 'VIBRATOR_ON' };
  if (b.code === 'STRING_SNAP' && (w.string.snapped || !w.string.mounted)) return { ok: false, code: 'SECURE_FIRST' };
  w.safety.block = null;
  emitF15(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

let scratch: number[] = [];

/** Obstáculos sobre la cuerda (rango de nodos y altura máxima en m): cabezales de los sensores y bloque patrón. */
function obstacles(w: F15World): Array<{ i0: number; i1: number; ymax: number; id: SensorId | 'gauge' }> {
  const s = w.string;
  const N = s.y.length - 1;
  const toI = (cm: number) => (cm / G.len) * N;
  const out: Array<{ i0: number; i1: number; ymax: number; id: SensorId | 'gauge' }> = [];
  for (const id of ['s1', 's2'] as const) {
    const x = w.sensors[id].xCm;
    out.push({ i0: Math.ceil(toI(x - G.sensor.headHalf)), i1: Math.floor(toI(x + G.sensor.headHalf)), ymax: (G.sensor.gap - G.wire) / 100, id });
  }
  if (w.gaugeIn) out.push({ i0: Math.ceil(toI(gaugeS(w) - G.gauge.half)), i1: Math.floor(toI(gaugeS(w) + G.gauge.half)), ymax: (G.gauge.z0 - G.axisZ - G.wire) / 100, id: 'gauge' });
  return out;
}

/** Valores verdaderos de la cuerda en los dos sensores. */
const sensorTruth = (w: F15World): Record<string, number> => ({ s1: stringYAt(w, w.sensors.s1.xCm), s2: stringYAt(w, w.sensors.s2.xCm) });

/** Avanza la cuerda un paso con subpasos CFL; muestrea el registro de la cuerda entre subpasos. */
function stepString(w: F15World, run: WaveRun | null) {
  const s = w.string;
  const e = w.exciter;
  const p = w.params;
  const dt = p.dtS;
  const N = s.y.length - 1;
  const dx = p.L / N;
  const tStart = w.timeS;
  for (let i = 0; i <= N; i++) s.env[i] = 0;
  const idle = !e.on && e.drive <= 0 && !(e.pulseT0 >= 0 && tStart < e.pulseT0 + e.pulseW);
  const strRun = run && run.input === 'string' ? run : null;
  if (!s.mounted || s.snapped || (s.rest && idle)) {
    if (strRun) sampleString(w, strRun, null, tStart + dt);
    e.phase = e.on ? r6((e.phase + TWO_PI * e.freqHz * dt) % TWO_PI) : e.phase;
    return;
  }
  const v = Math.sqrt(Math.max(0, s.tension) / s.mu);
  const n = Math.max(1, Math.ceil((dt * v) / (dx * p.courantMax)));
  const h = dt / n;
  if (Math.abs(h - s.h) > 1e-15) {
    s.h = h;
    resetLedger(w);
  }
  const r2c = ((v * h) / dx) ** 2;
  const gh = s.gamma * h;
  const a = 1 / (1 + gh);
  if (scratch.length !== N + 1) scratch = zeros(N + 1);
  const yn = scratch;
  const obs = obstacles(w);
  let impact: SensorId | 'gauge' | null = null;
  for (let k = 0; k < n; k++) {
    const t = tStart + k * h;
    const tn = t + h;
    // Excitador: rampa de arranque y fase del vibrador; el pulso termina solo.
    const target = e.on ? 1 : 0;
    if (e.drive < target) e.drive = Math.min(1, e.drive + h / p.rampS);
    else if (e.drive > target) e.drive = Math.max(0, e.drive - h / p.rampS);
    if (e.on || e.drive > 0) e.phase += TWO_PI * e.freqHz * h;
    const y = s.y;
    const yp = s.yp;
    yn[0] = exciterY(w, tn);
    for (let i = 1; i < N; i++) yn[i] = a * (2 * y[i] - (1 - gh) * yp[i] + r2c * (y[i + 1] - 2 * y[i] + y[i - 1]));
    yn[N] = s.farEnd === 'free' ? a * (2 * y[N] - (1 - gh) * yp[N] + 2 * r2c * (y[N - 1] - y[N])) : 0;
    // Libro de energía (identidad discreta exacta del esquema).
    w.energy.work += (-(s.tension / dx) * (y[1] - y[0]) * (yn[0] - yp[0])) / 2;
    let q = 0;
    for (let i = 1; i <= N; i++) {
      const wt = nodeWeight(w, i);
      if (!wt) continue;
      const vv = (yn[i] - yp[i]) / (2 * h);
      q += wt * vv * vv;
    }
    const dq = 2 * s.gamma * s.mu * dx * h * q;
    w.energy.heat += dq;
    w.thermal += dq;
    // Contactos: la cuerda no atraviesa los cabezales ni el bloque patrón (choque inelástico).
    for (const o of obs) {
      for (let i = Math.max(1, o.i0); i <= Math.min(N, o.i1); i++) {
        if (yn[i] > o.ymax) {
          yn[i] = o.ymax;
          impact = o.id;
        }
      }
    }
    const prev = strRun ? sensorTruth(w) : null;
    for (let i = 0; i <= N; i++) {
      yp[i] = y[i];
      y[i] = yn[i];
      const ab = Math.abs(yn[i]);
      if (ab > s.env[i]) s.env[i] = ab;
    }
    if (strRun) {
      w.timeS = tn;
      sampleString(w, strRun, { t: t, v: prev! }, tn);
    }
  }
  w.timeS = tStart;
  e.phase = r6(e.phase % TWO_PI);
  if (e.pulseT0 >= 0 && tStart + dt >= e.pulseT0 + e.pulseW) e.pulseT0 = -1;
  if (impact) {
    resetLedger(w);
    if (impact !== 'gauge' && !w.sensors[impact].knocked) {
      // La cuerda golpea el cabezal: el sensor queda corrido hasta volver a ponerlo en cero (F15-E39).
      w.sensors[impact].knocked = true;
      w.sensors[impact].zeroed = false;
      bumpF15(w, 'sensorHit');
      emitF15(w, 'STRING_HIT_SENSOR', 'WARN', { id: impact });
    }
    if (strRun && !strRun.flags.includes('IMPACT')) strRun.flags.push('IMPACT');
  }
  // Reposo: sin excitación y con la cuerda prácticamente quieta, se deja de integrar.
  if (!e.on && e.drive <= 0 && e.pulseT0 < 0 && maxAbs(s.y) < 1e-7 && s.y.every((y, i) => Math.abs(y - s.yp[i]) < 1e-9)) restString(w);
}

/** Muestras de los sensores ópticos para los instantes del registro en (`prev.t`, `tUntil`], interpoladas entre subpasos. */
function sampleString(w: F15World, run: WaveRun, prev: { t: number; v: Record<string, number> } | null, tUntil: number) {
  const cur = sensorTruth(w);
  const R = sensorRange(w);
  const noise = w.params.sensor.noiseM * w.params.noiseFactor;
  for (const c of Object.keys(run.ch)) {
    const arr = run.ch[c];
    const id = c as SensorId;
    while (arr.length < MAX_SAMPLES) {
      const ts = sampleT(run, arr.length);
      if (ts > tUntil + 1e-12) break;
      let y = cur[c];
      if (prev && ts < tUntil) {
        const f = (ts - prev.t) / Math.max(1e-12, tUntil - prev.t);
        y = prev.v[c] + (cur[c] - prev.v[c]) * Math.max(0, Math.min(1, f));
      }
      push(run, c, sensorRaw(w, id, y) + gaussF15(w) * noise, R);
    }
  }
}

/** Banderas de los sensores (por canal) al empezar un registro de la cuerda. */
function noteSensorFlags(w: F15World, run: WaveRun) {
  for (const c of Object.keys(run.ch)) for (const f of sensorFlags(w, c as SensorId)) if (!run.flags.includes(`${c}:${f}`)) run.flags.push(`${c}:${f}`);
}

export function stepF15World(w: F15World): void {
  const p = w.params;
  const dt = p.dtS;
  const tStart = w.timeS;
  w.tick++;
  const run = recordingF15(w);
  if (run && run.input === 'string') noteSensorFlags(w, run);
  // Aire del tubo: hacia la consigna (calefactor) o hacia la sala, con su constante de tiempo.
  const tb = w.tube;
  const target = tb.heaterOn ? tb.setpointC : tb.roomC;
  const tau = tb.heaterOn ? p.thermo.tauHeatS : p.thermo.tauCoolS;
  tb.airC = r6(tb.airC + (target - tb.airC) * (1 - Math.exp(-dt / tau)));
  // Soporte sin asegurar: la reacción de la cuerda vibrando lo corre y la tensión cae (F15-E28).
  if (!w.support.secured && stringMovingF15(w) && w.string.tension > 1 && w.support.driftCm < 0.5) {
    const d = Math.min(0.5 - w.support.driftCm, 0.04 * dt);
    w.support.driftCm = r6(w.support.driftCm + d);
    w.string.tension = r4(Math.max(0, w.string.tension - 3 * d));
    if (run && run.input === 'string' && !run.flags.includes('DRIFT')) run.flags.push('DRIFT');
    if (w.support.driftCm > 0.02 && !w.evidence['latch:drift']) {
      w.evidence['latch:drift'] = 1;
      emitF15(w, 'SUPPORT_DRIFTING', 'WARN');
    }
  }
  stepString(w, run);
  if (run && run.input !== 'string') sampleAnalytic(w, run, tStart + dt);
  w.timeS = r6(tStart + dt);
  if (run) {
    if (run.input === 'forks') noteForks(w, run);
    const full = Object.values(run.ch).some((a) => a.length >= MAX_SAMPLES);
    if ((run.window > 0 && w.timeS >= run.t0 + run.window) || full) {
      stopRecording(w);
      if (full && run.window === 0) emitF15(w, 'RECORDING_FULL', 'WARN', { run: run.id });
    }
  }
}

export function runF15For(w: F15World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF15World(w);
}

export function f15Summary(w: F15World) {
  return {
    T: r4(w.string.tension),
    y: r6(maxAbs(w.string.y)),
    on: w.exciter.on,
    air: r2(w.tube.airC),
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

export { forkAmp as forkAmpF15 };
