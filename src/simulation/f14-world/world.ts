/**
 * Mundo de F14 — energía de oscilaciones, disipación y resonancia. Paso fijo determinista de 0,05 s con 10 subpasos de
 * 5 ms (§6); la escena solo dibuja este estado y envía hechos geométricos.
 *
 * - Oscilador horizontal (RK4): m x¨ = −k (x − x_d(t)) − b x˙, con x_d = a·r·cos(φ) el desplazamiento del anclaje que
 *   mueve la excéntrica (F_ext = k x_d, F₀ = k a). b = aire + émbolo (dial × escala; cuarta parte si la articulación
 *   está invertida). El libro de energía lleva el trabajo del motor, el calor del émbolo y del aire y lo perdido en los
 *   golpes (`energy`, `thermal`).
 * - Topes: la aleta del carro choca con los postes (restitución 0,5); un golpe rápido los afloja. Sin topes, el carro
 *   rápido choca contra el extremo de la guía y sale despedido (accidente, puesto bloqueado).
 * - Motor: fase φ̇ = 2πf; el embrague arranca la excéntrica con una rampa; por encima de 4 Hz la protección dispara; la
 *   cubierta abierta impide arrancar. Tres golpes contra los topes con el motor forzando lo detienen (bloqueo).
 * - Cámara de posición: x mostrado = escala·(x + deriva)/cos α + cero, con ruido, resolución, campo (satura) y tiempo
 *   de estabilización; la tarjeta de calibración delante del carro lo tapa. El registrador toma muestras a 10–100 Hz y
 *   guarda la fase de la excéntrica (codificador) para la respuesta estacionaria por demodulación.
 * - Sensor de fuerza en el anclaje: F = k (x − x_d) con cero propio.
 */
import type { F14Command, F14DispatchResult, PpeItem } from './commands';
import type { F14Object, F14Params, F14Setup, F14World, MotionRun, Pose, ReadingF14 } from './types';
import { hashRandom } from '../core/rng';
import { bumpF14, emitF14, errF14, flagF14, gaussF14, rearmErrF14 } from './events';
import { conservedTotalsF14, damperBF14, energyResidualF14, mechEnergyF14, totalBF14, totalMassF14 } from './conservation';
import { GEOF14, anchorXdCm, railLimitM, stopLimitM } from './geometry';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF14, latchF14, rearmF14, bumpF14, flagF14, errF14 } from './events';
export { conservedTotalsF14, damperBF14, totalBF14, mechEnergyF14, energyResidualF14, totalMassF14 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const TWO_PI = 2 * Math.PI;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const G = GEOF14;

/** Velocidad (m/s) y desplazamiento (m) bajo los cuales el carro se considera en reposo. */
const REST_V = 0.003;
const REST_X = 0.0008;
/** Desplazamiento máximo con la mano (m). */
const PULL_MAX = 0.15;
/** Velocidad (m/s) desde la cual el carro sin topes sale despedido al llegar al extremo de la guía. */
const CRASH_V = 0.15;
/** Muestras máximas por registro y registros guardados. */
const MAX_SAMPLES = 900;
const MAX_RUNS = 16;
/** Giro máximo de la cámara (°). */
const TILT_MAX = 10;

/** Escenarios docentes (§10). */
export const SF14 = {
  LOSSLESS: 'F14-S01_lossless',
  UNDER: 'F14-S02_underdamped',
  NEAR_CRITICAL: 'F14-S03_near_critical',
  OVER: 'F14-S04_overdamped',
  RESONANT: 'F14-S05_forced_resonant',
  SLOW_MOTOR: 'F14-S06_slow_motor',
  FAST_MOTOR: 'F14-S07_fast_motor',
  WEAK_DAMPER: 'F14-S08_weak_damper',
  STRONG_DAMPER: 'F14-S09_strong_damper',
  SHORT_STOPS: 'F14-S10_short_stops',
  SATURATED: 'F14-S11_saturated_sensor',
  PHASE_OFFSET: 'F14-S12_force_out_of_phase',
} as const;

export interface F14WorldSpec {
  objects: F14Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF14World(spec: F14WorldSpec, seed: number, params: F14Params): F14World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F14Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const sign = (k: string) => (h(k) > 0 ? 1 : -1);
  const realistic = params.scientificMode === 'REALISTIC';
  // Parámetros de la estación (copias: los escenarios no tocan el objeto compartido).
  const p: F14Params = {
    ...params, camera: { ...params.camera, ranges: [...params.camera.ranges], resM: [...params.camera.resM] }, force: { ...params.force }, uB: { ...params.uB },
    calibration: { ...params.calibration }, rates: [...params.rates],
  };
  if (realistic) p.k = r4(params.k * (1 + 0.05 * h('k')));
  if (has(SF14.LOSSLESS)) p.bAir = 0;
  if (has(SF14.SLOW_MOTOR)) p.rampS = 3;
  if (has(SF14.SHORT_STOPS)) p.travel = 0.12;
  if (has(SF14.PHASE_OFFSET)) p.encoderOffsetDeg = 25;
  const dialScale = has(SF14.WEAK_DAMPER) ? 0.7 : has(SF14.STRONG_DAMPER) ? 1.3 : realistic ? r4(1 + 2 * p.dialSpread * h('ds')) : 1;
  const preDial = has(SF14.UNDER) ? 0.12 : has(SF14.NEAR_CRITICAL) ? 3.8 : has(SF14.OVER) ? 6 : -1;
  const cam = p.camera;
  const w: F14World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    glider: { onRail: true, x: 0, v: 0, held: false, hold: 0, crashed: false, releaseAmp: 0, releaseV: 0, releaseT: -10 },
    springAttached: preDial >= 0 || has(SF14.RESONANT),
    damper: { attached: preDial >= 0, inverted: false, dial: preDial >= 0 ? preDial : 0.4, scale: dialScale },
    driver: {
      coupled: has(SF14.RESONANT), ampCm: has(SF14.RESONANT) ? 1 : 0, freqHz: has(SF14.FAST_MOTOR) ? 3.5 : has(SF14.RESONANT) ? 1.6 : 1, clutch: false, on: false,
      phase: 0, drive: 0, changedT: 0, drivenImpacts: 0,
    },
    stops: { mounted: false, travel: p.travel, loose: false },
    coverClosed: false,
    baseSecured: false,
    driftCm: 0,
    camera: {
      connected: false, tiltDeg: 0,
      offset: realistic ? r6(sign('co') * cam.offsetM * (0.5 + (h('coo') + 0.5) * 0.5)) : 0,
      scale: realistic ? r6(1 + sign('cs') * (cam.uncalScale - 1) * (0.5 + (h('css') + 0.5) * 0.5)) : 1,
      zeroed: false, calibrated: false, rangeIdx: 0, rateHz: has(SF14.SATURATED) ? p.rates[0] : (p.rates[1] ?? 25), settleUntil: 0, card: false,
    },
    force: { connected: false, zeroed: false, offsetN: realistic ? r4(sign('fo') * p.force.offsetN * (0.5 + (h('foo') + 0.5) * 0.5)) : 0, settleUntil: 0 },
    accelConnected: false,
    recording: null, runs: {}, runOrder: [],
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { e0: 0, motorWork: 0, damperHeat: 0, airHeat: 0, impactLoss: 0 },
    thermal: { damper: 0, air: 0, impact: 0 },
    initialTotals: { massKg: 0 },
  };
  w.initialTotals = { massKg: totalMassF14(w) };
  return w;
}

// ─────────────────────────── Consultas ───────────────────────────

/** El oscilador está armado: carro en la guía con el resorte. */
const armed = (w: F14World) => w.glider.onRail && !w.glider.crashed && w.springAttached;

/** Desplazamiento del anclaje (m). */
export const xdF14 = (w: F14World) => anchorXdCm(w) / 100;

/** La excéntrica está forzando (motor encendido, embrague y biela). */
export const drivingF14 = (w: F14World) => w.driver.on && w.driver.clutch && w.driver.coupled;

/** Amplitud actual respecto del anclaje (m): √(Δx² + (v/ω₀)²). */
export function gliderAmpF14(w: F14World): number {
  const g = w.glider;
  if (!armed(w)) return 0;
  const om = Math.sqrt(w.params.k / w.params.m);
  return Math.hypot(g.x - xdF14(w), g.v / om);
}

export const gliderMovingF14 = (w: F14World) => {
  const g = w.glider;
  if (!g.onRail || g.crashed) return false;
  return g.held || Math.abs(g.v) > REST_V || (w.springAttached && Math.abs(g.x - xdF14(w)) > REST_X) || drivingF14(w);
};

export const rangeMF14 = (w: F14World) => w.params.camera.ranges[w.camera.rangeIdx];
export const recordingF14 = (w: F14World) => (w.recording !== null ? w.runs[w.recording] ?? null : null);
/** Límite de carrera actual (m): topes o extremo de la guía. */
export const travelLimitF14 = (w: F14World) => (w.stops.mounted ? stopLimitM(w.stops.travel, w.stops.loose) : railLimitM());

/** Posición mostrada por la cámara (m) y sus banderas. `noisy` agrega ruido (consume el generador). */
export function cameraDisplayF14(w: F14World, noisy: boolean, x: number = w.glider.x, noiseScale = 1): { d: number; truth: number; flags: string[] } {
  const c = w.camera;
  const p = w.params;
  const flags: string[] = [];
  if (!c.connected) return { d: NaN, truth: NaN, flags: ['UNPLUGGED'] };
  if (w.glider.crashed || !w.glider.onRail) return { d: NaN, truth: NaN, flags: ['NO_TARGET'] };
  const truth = x + w.driftCm / 100;
  let shown: number;
  if (c.card) {
    // La tarjeta tapa el carro: la cámara sigue su marca central (fija).
    flags.push('OCCLUDED');
    shown = c.offset;
  } else shown = (c.scale * truth) / Math.cos(c.tiltDeg * DEG) + c.offset;
  if (Math.abs(c.tiltDeg) >= 2) flags.push('TILTED');
  if (!c.zeroed) flags.push('NO_ZERO');
  if (!c.calibrated) flags.push('UNCALIBRATED');
  if (w.timeS < c.settleUntil) flags.push('UNSTABLE');
  if (w.driftCm > 0.05 && !w.baseSecured) flags.push('DRIFT');
  if (w.stops.loose) flags.push('POST_IMPACT');
  if (noisy) shown += gaussF14(w) * p.camera.noiseM * p.noiseFactor * noiseScale;
  const range = rangeMF14(w);
  if (Math.abs(shown) > range) {
    flags.push('CLIPPED');
    shown = Math.sign(shown) * range;
  }
  return { d: quantizeReading(shown, p.camera.resM[c.rangeIdx] ?? p.camera.resM[0]), truth, flags };
}

/** Fuerza verdadera en el resorte (N, tracción positiva). */
export const springForceF14 = (w: F14World) => (armed(w) ? w.params.k * (w.glider.x - xdF14(w)) : 0);

/** Fuerza mostrada por el sensor del anclaje (N) y sus banderas. */
export function forceDisplayF14(w: F14World, noisy: boolean, noiseScale = 1): { f: number; truth: number; flags: string[] } {
  const s = w.force;
  const p = w.params;
  if (!s.connected) return { f: NaN, truth: NaN, flags: ['UNPLUGGED'] };
  const flags: string[] = [];
  const truth = springForceF14(w);
  let f = truth + s.offsetN;
  if (!s.zeroed) flags.push('NO_ZERO');
  if (w.timeS < s.settleUntil) flags.push('UNSTABLE');
  if (noisy) f += gaussF14(w) * p.force.noiseN * p.noiseFactor * noiseScale;
  if (Math.abs(f) > p.force.rangeN) {
    flags.push('CLIPPED');
    f = Math.sign(f) * p.force.rangeN;
  }
  return { f: quantizeReading(f, p.force.resN), truth, flags };
}

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F14Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F14Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'seatGlider', 'stopGlider', 'motorPower', 'setClutch', 'coupleDriver', 'stopRecording', 'mountStops', 'secureBase',
]);
/** Comandos que cambian la configuración de la cámara (F14-E32 si hay un registro en curso). */
const CONFIG = new Set<F14Command['type']>(['connectCamera', 'setRange', 'setRate', 'zeroCamera', 'calibrateCamera', 'tiltCamera', 'placeCard']);

export function dispatchF14(w: F14World, cmd: F14Command): F14DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && cmd.type === 'motorPower' && cmd.on) return { ok: false, code: 'BLOCKED' };
  const before = w.configVersion;
  const snap = configSnap(w);
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type) && configSnap(w) !== snap) {
    if (w.configVersion === before) w.configVersion++;
    const run = recordingF14(w);
    if (run && !run.flags.includes('CONFIG_CHANGED')) {
      run.flags.push('CONFIG_CHANGED');
      errF14(w, 'E32', 'CONFIG_DURING_RUN', 'WARN', { cmd: cmd.type });
    }
  }
  return res;
}

const configSnap = (w: F14World) => {
  const c = w.camera;
  return `${c.connected}|${c.rangeIdx}|${c.rateHz}|${c.offset}|${c.scale}|${c.tiltDeg}|${c.card}`;
};

function route(w: F14World, cmd: F14Command): F14DispatchResult {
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
    case 'secureBase':
      return secureBase(w, !!cmd.on);
    // A — oscilador
    case 'seatGlider':
      return seatGlider(w, !!cmd.on);
    case 'attachSpring':
      return attachSpring(w, !!cmd.on);
    case 'pullGlider':
      return pullGlider(w, num(cmd.dxCm));
    case 'releaseGlider':
      return releaseGlider(w, num(cmd.vCmS));
    case 'stopGlider':
      return stopGlider(w);
    // B — amortiguador
    case 'attachDamper':
      return attachDamper(w, !!cmd.on, !!cmd.inverted);
    case 'setDamping':
      return setDamping(w, num(cmd.b, w.damper.dial));
    case 'readDial':
      return readDial(w, num(cmd.viewDeg));
    // C — forzador
    case 'coupleDriver':
      return coupleDriver(w, !!cmd.on);
    case 'setDriveAmp': {
      const d = w.driver;
      if (d.on) return { ok: false, code: 'MOTOR_ON' };
      const a = Math.round(clamp(cmd.cm, 0, p.ampMaxCm) * 10) / 10;
      if (a === d.ampCm) return { ok: true, value: a };
      d.ampCm = a;
      w.trial++;
      emitF14(w, 'DRIVE_AMP_SET', 'INFO', { cm: a });
      return { ok: true, value: a };
    }
    case 'setFrequency':
      return setFrequency(w, num(cmd.hz, w.driver.freqHz));
    case 'setClutch': {
      const d = w.driver;
      if (d.clutch === !!cmd.on) return { ok: true };
      d.clutch = !!cmd.on;
      d.changedT = w.timeS;
      emitF14(w, d.clutch ? 'CLUTCH_ENGAGED' : 'CLUTCH_RELEASED', 'INFO');
      return { ok: true };
    }
    case 'motorPower':
      return motorPower(w, !!cmd.on);
    // E — protección
    case 'mountStops':
      return mountStops(w, !!cmd.on);
    case 'setCover': {
      if (w.coverClosed === !!cmd.closed) return { ok: true };
      w.coverClosed = !!cmd.closed;
      if (!w.coverClosed && w.driver.on) {
        // Interbloqueo: abrir la cubierta corta el motor.
        motorOff(w);
        emitF14(w, 'INTERLOCK_TRIP', 'WARN');
      }
      emitF14(w, w.coverClosed ? 'COVER_CLOSED' : 'COVER_OPENED', 'INFO');
      return { ok: true };
    }
    // D — sensores
    case 'connectCamera': {
      const c = w.camera;
      if (c.connected === !!cmd.on) return { ok: true };
      c.connected = !!cmd.on;
      if (c.connected) {
        c.settleUntil = r6(w.timeS + p.camera.settleS);
        rearmErrF14(w, 'E23');
      }
      emitF14(w, c.connected ? 'CAMERA_CONNECTED' : 'CAMERA_DISCONNECTED', 'INFO');
      return { ok: true };
    }
    case 'connectForce': {
      const s = w.force;
      if (s.connected === !!cmd.on) return { ok: true };
      s.connected = !!cmd.on;
      if (s.connected) {
        s.settleUntil = r6(w.timeS + p.force.settleS);
        rearmErrF14(w, 'E23');
      }
      emitF14(w, s.connected ? 'FORCE_CONNECTED' : 'FORCE_DISCONNECTED', 'INFO');
      return { ok: true };
    }
    case 'connectAccel':
      if (w.accelConnected === !!cmd.on) return { ok: true };
      w.accelConnected = !!cmd.on;
      emitF14(w, w.accelConnected ? 'ACCEL_CONNECTED' : 'ACCEL_DISCONNECTED', 'INFO');
      return { ok: true };
    case 'setRange': {
      const i = Math.round(clamp(cmd.idx, 0, p.camera.ranges.length - 1));
      if (i === w.camera.rangeIdx) return { ok: true, value: p.camera.ranges[i] };
      w.camera.rangeIdx = i;
      w.camera.settleUntil = r6(w.timeS + p.camera.settleS);
      if (i === p.camera.ranges.length - 1) rearmErrF14(w, 'E22');
      emitF14(w, 'RANGE_SET', 'INFO', { cm: r2(p.camera.ranges[i] * 100) });
      return { ok: true, value: p.camera.ranges[i] };
    }
    case 'setRate': {
      const hz = Math.round(num(cmd.hz));
      if (!p.rates.includes(hz)) return { ok: false, code: 'BAD_RATE' };
      if (recordingF14(w)) return { ok: false, code: 'RECORDING' };
      w.camera.rateHz = hz;
      if (hz >= 25) rearmErrF14(w, 'E24');
      emitF14(w, 'RATE_SET', 'INFO', { hz });
      return { ok: true, value: hz };
    }
    case 'tiltCamera': {
      const d = Math.round(clamp(cmd.deg, -TILT_MAX, TILT_MAX) * 10) / 10;
      if (d === w.camera.tiltDeg) return { ok: true, value: d };
      w.camera.tiltDeg = d;
      w.camera.settleUntil = r6(w.timeS + p.camera.settleS);
      if (Math.abs(d) < 2) rearmErrF14(w, 'E26');
      return { ok: true, value: d };
    }
    case 'placeCard': {
      const on = !!cmd.on;
      if (w.camera.card === on) return { ok: true };
      if (on && gliderMovingF14(w)) return { ok: false, code: 'MOVING' };
      w.camera.card = on;
      if (!on) rearmErrF14(w, 'E25');
      emitF14(w, on ? 'CARD_PLACED' : 'CARD_REMOVED', 'INFO');
      return { ok: true };
    }
    case 'calibrateCamera':
      return calibrateCamera(w);
    case 'zeroCamera':
      return zeroCamera(w);
    case 'zeroForce':
      return zeroForce(w);
    case 'startRecording':
      return startRecording(w);
    case 'stopRecording':
      return stopRecording(w);
    case 'readPosition':
      return readPosition(w);
    case 'readForce':
      return readForce(w);
    case 'readPeak':
      return readPeak(w, Math.round(num(cmd.n, 1)), cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    case 'readSpeed':
      return readSpeed(w, Math.round(num(cmd.n, 1)), cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    case 'readSettle':
      return readSettle(w, cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    case 'readSteady':
      return readSteady(w, cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    // Cierre y seguridad
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) {
        if (w.recording !== null) stopRecording(w);
        if (w.driver.on) motorOff(w);
      }
      emitF14(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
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

function startWork(w: F14World): F14DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF14(w, `err:${PPE_ERR[k][0]}`);
      emitF14(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF14(w, 'ppe');
  emitF14(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F14World, target: string): F14DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF14(w, `inspected:${target}`);
  const p = w.params;
  const ok = (good: boolean, a: string, b: string, params?: Record<string, number | string>) => emitF14(w, good ? a : b, good ? 'INFO' : 'WARN', params);
  switch (o.kind) {
    case 'base':
      ok(w.baseSecured, 'INSPECT_BASE', 'INSPECT_BASE_LOOSE', { kg: 18 });
      break;
    case 'rail':
      emitF14(w, 'INSPECT_RAIL', 'INFO', { cm: G.rail.x1 - G.rail.x0 });
      break;
    case 'glider':
      emitF14(w, 'INSPECT_GLIDER', 'INFO', { kg: p.m });
      break;
    case 'spring':
      emitF14(w, 'INSPECT_SPRING', 'INFO', { k: 20 });
      break;
    case 'damper':
      ok(!w.damper.inverted, 'INSPECT_DAMPER', 'INSPECT_DAMPER_INVERTED', { max: p.dialMax });
      break;
    case 'motor':
      ok(w.driver.freqHz <= p.freqSafe, 'INSPECT_MOTOR', 'INSPECT_MOTOR_FAST', { safe: p.freqSafe, hz: w.driver.freqHz });
      break;
    case 'eccentric':
      emitF14(w, 'INSPECT_ECCENTRIC', 'INFO', { max: p.ampMaxCm });
      break;
    case 'stops':
      ok(w.stops.mounted && !w.stops.loose, 'INSPECT_STOPS', w.stops.loose ? 'INSPECT_STOPS_LOOSE' : 'INSPECT_STOPS_OFF', { cm: r2(w.stops.travel * 100) });
      break;
    case 'cover':
      ok(w.coverClosed, 'INSPECT_COVER', 'INSPECT_COVER_OPEN');
      break;
    case 'camera':
      emitF14(w, 'INSPECT_CAMERA', 'INFO', { a: p.camera.ranges[0] * 100, b: p.camera.ranges[p.camera.ranges.length - 1] * 100 });
      break;
    case 'card':
      emitF14(w, 'INSPECT_CARD', 'INFO', { cm: 10 });
      break;
    case 'accel':
      emitF14(w, 'INSPECT_ACCEL', 'INFO');
      break;
    case 'force':
      emitF14(w, 'INSPECT_FORCE', 'INFO', { n: p.force.rangeN });
      break;
    case 'logger':
      ok(w.camera.rateHz >= 25, 'INSPECT_LOGGER', 'INSPECT_LOGGER_LOW', { hz: w.camera.rateHz });
      break;
    default:
      emitF14(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

function setPose(w: F14World, id: string, pose: Pose, support?: string): F14DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

function secureBase(w: F14World, on: boolean): F14DispatchResult {
  if (w.baseSecured === on) return { ok: true };
  if (on) {
    // Asegurar la base la vuelve a asentar en su marca: la deriva se anula.
    if (gliderMovingF14(w)) return { ok: false, code: 'MOVING' };
    w.driftCm = 0;
    rearmErrF14(w, 'E28');
  }
  w.baseSecured = on;
  w.trial++;
  emitF14(w, on ? 'BASE_SECURED' : 'BASE_RELEASED', 'INFO');
  return { ok: true };
}

/** Desmontar con movimiento o el motor andando deja energía en el sistema (F14-E40). */
const unsafe = (w: F14World) => (gliderMovingF14(w) && gliderAmpF14(w) > 0.002) || w.driver.on;

function unsafeDismantle(w: F14World, what: string): F14DispatchResult {
  errF14(w, 'E40', 'UNSAFE_DISMANTLE', 'CRITICAL', { what });
  bumpF14(w, 'unsafeDismantle');
  return { ok: false, code: 'MOVING' };
}

function resetLedger(w: F14World) {
  w.energy = { e0: mechEnergyF14(w), motorWork: 0, damperHeat: 0, airHeat: 0, impactLoss: 0 };
}

// ─────────────────────────── A — oscilador ───────────────────────────

function seatGlider(w: F14World, on: boolean): F14DispatchResult {
  const g = w.glider;
  if (on) {
    if (g.onRail && !g.crashed) return { ok: true };
    if (w.driver.on) return { ok: false, code: 'MOTOR_ON' };
    // Recuperación: levantar el carro y volver a calzarlo en la guía, en su marca.
    g.onRail = true;
    g.crashed = false;
    g.x = 0;
    g.v = 0;
    g.held = false;
    w.trial++;
    resetLedger(w);
    emitF14(w, 'GLIDER_SEATED', 'INFO');
    return { ok: true };
  }
  if (!g.onRail) return { ok: true };
  if (unsafe(w)) return unsafeDismantle(w, 'glider');
  if (w.springAttached || w.damper.attached) return { ok: false, code: 'ATTACHED' };
  g.onRail = false;
  emitF14(w, 'GLIDER_REMOVED', 'INFO');
  return { ok: true };
}

function attachSpring(w: F14World, on: boolean): F14DispatchResult {
  const g = w.glider;
  if (w.springAttached === on) return { ok: true };
  if (on) {
    if (!g.onRail || g.crashed) return { ok: false, code: 'NO_GLIDER' };
    w.springAttached = true;
    // La mano acompaña el carro hasta su marca: queda en reposo.
    g.x = xdF14(w);
    g.v = 0;
    g.held = false;
    w.trial++;
    resetLedger(w);
    emitF14(w, 'SPRING_ATTACHED', 'INFO');
    return { ok: true };
  }
  if (unsafe(w)) return unsafeDismantle(w, 'spring');
  w.springAttached = false;
  w.trial++;
  emitF14(w, 'SPRING_DETACHED', 'INFO');
  return { ok: true };
}

function pullGlider(w: F14World, dxCm: number): F14DispatchResult {
  const g = w.glider;
  if (!armed(w)) return { ok: false, code: 'NO_SPRING' };
  const target = clamp(dxCm, -PULL_MAX * 100, PULL_MAX * 100) / 100;
  const lim = w.stops.mounted ? stopLimitM(w.stops.travel, w.stops.loose) : railLimitM() - 0.005;
  const x = Math.max(-lim, Math.min(lim, target));
  if (!g.held) {
    g.held = true;
    g.hold++;
  }
  g.x = x;
  g.v = 0;
  // Pedir más amplitud que el recorrido: la aleta queda contra el tope (F14-E03).
  if (w.stops.mounted && Math.abs(target) > lim + 1e-9) errF14(w, 'E03', 'AMPLITUDE_OVER_TRAVEL', 'WARN', { cm: r2(target * 100), max: r2(lim * 100) });
  return { ok: true, value: r2(x * 100) };
}

function releaseGlider(w: F14World, vCmS: number): F14DispatchResult {
  const g = w.glider;
  if (!g.held) return { ok: false, code: 'NOT_HELD' };
  g.held = false;
  g.v = clamp(vCmS, -100, 100) / 100;
  g.releaseAmp = g.x - xdF14(w);
  g.releaseV = g.v;
  g.releaseT = w.timeS;
  w.trial++;
  resetLedger(w);
  const run = recordingF14(w);
  if (run && run.releaseT === null) {
    run.releaseAmp = r6(g.releaseAmp);
    run.releaseT = r6(w.timeS - run.t0);
  }
  if (drivingF14(w) && w.driver.drive > 0.05) {
    // Soltar con el motor ya forzando: la condición inicial no es la de una suelta controlada (F14-E14).
    if (run && !run.flags.includes('FORCED_START')) run.flags.push('FORCED_START');
    errF14(w, 'E14', 'RELEASE_WHILE_DRIVEN', 'WARN');
  } else rearmErrF14(w, 'E14');
  if (Math.abs(g.releaseAmp) < travelLimitF14(w) - 0.002) rearmErrF14(w, 'E03');
  emitF14(w, 'GLIDER_RELEASED', 'INFO', { cm: r2(g.releaseAmp * 100) });
  return { ok: true };
}

function stopGlider(w: F14World): F14DispatchResult {
  const g = w.glider;
  if (!g.onRail || g.crashed) return { ok: false, code: 'NO_GLIDER' };
  g.held = false;
  g.x = w.springAttached ? xdF14(w) : g.x;
  g.v = 0;
  g.releaseV = 0;
  resetLedger(w);
  emitF14(w, 'GLIDER_STOPPED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── B — amortiguador ───────────────────────────

function attachDamper(w: F14World, on: boolean, inverted: boolean): F14DispatchResult {
  const d = w.damper;
  if (on) {
    if (d.attached && d.inverted === inverted) return { ok: true };
    if (!w.glider.onRail || w.glider.crashed) return { ok: false, code: 'NO_GLIDER' };
    if (gliderMovingF14(w)) return { ok: false, code: 'MOVING' };
    d.attached = true;
    d.inverted = inverted;
    w.trial++;
    if (inverted) errF14(w, 'E01', 'DAMPER_INVERTED', 'WARN');
    else rearmErrF14(w, 'E01');
    emitF14(w, 'DAMPER_ATTACHED', 'INFO', { b: d.dial });
    return { ok: true };
  }
  if (!d.attached) return { ok: true };
  if (unsafe(w)) return unsafeDismantle(w, 'damper');
  d.attached = false;
  d.inverted = false;
  rearmErrF14(w, 'E01');
  w.trial++;
  emitF14(w, 'DAMPER_DETACHED', 'INFO');
  return { ok: true };
}

function setDamping(w: F14World, b: number): F14DispatchResult {
  const p = w.params;
  const d = w.damper;
  const v = Math.round(clamp(b, 0, p.dialMax) / p.dialStep) * p.dialStep;
  const val = Math.round(v * 100) / 100;
  if (Math.abs(val - d.dial) < 1e-9) return { ok: true, value: val };
  const moving = gliderMovingF14(w) && !w.glider.held;
  d.dial = val;
  w.trial++;
  if (d.attached && moving) {
    // Girar el dial con el carro oscilando: el modelo del ensayo cambia a mitad (F14-E06).
    const run = recordingF14(w);
    if (run && !run.flags.includes('B_CHANGED')) run.flags.push('B_CHANGED');
    errF14(w, 'E06', 'DAMPING_CHANGED_MOVING', 'WARN', { b: val });
  } else rearmErrF14(w, 'E06');
  emitF14(w, 'DAMPING_SET', 'INFO', { b: val });
  return { ok: true, value: val };
}

// ─────────────────────────── C — forzador ───────────────────────────

function coupleDriver(w: F14World, on: boolean): F14DispatchResult {
  const d = w.driver;
  if (d.coupled === on) return { ok: true };
  if (!on && (d.on || (gliderMovingF14(w) && gliderAmpF14(w) > 0.002))) return unsafeDismantle(w, 'driver');
  if (on && gliderMovingF14(w)) return { ok: false, code: 'MOVING' };
  d.coupled = on;
  w.trial++;
  emitF14(w, on ? 'DRIVER_COUPLED' : 'DRIVER_DECOUPLED', 'INFO');
  return { ok: true };
}

function motorOff(w: F14World) {
  const d = w.driver;
  d.on = false;
  d.changedT = w.timeS;
}

function setFrequency(w: F14World, hz: number): F14DispatchResult {
  const p = w.params;
  const d = w.driver;
  const f = Math.round(clamp(hz, 0.2, p.freqMax) * 100) / 100;
  if (Math.abs(f - d.freqHz) < 1e-9) return { ok: true, value: f };
  const jump = d.on && d.clutch && d.coupled;
  d.freqHz = f;
  d.changedT = w.timeS;
  if (jump) {
    // Girar la perilla con el engranaje embragado: cambio brusco de frecuencia (F14-E16).
    const run = recordingF14(w);
    if (run && !run.flags.includes('FREQ_JUMP')) run.flags.push('FREQ_JUMP');
    errF14(w, 'E16', 'FREQ_CHANGED_ENGAGED', 'WARN', { hz: f });
  } else rearmErrF14(w, 'E16');
  if (d.on && f > p.freqSafe) {
    motorOff(w);
    errF14(w, 'E08', 'MOTOR_OVERSPEED', 'CRITICAL', { hz: f, safe: p.freqSafe });
  } else if (f <= p.freqSafe) rearmErrF14(w, 'E08');
  emitF14(w, 'FREQUENCY_SET', 'INFO', { hz: f });
  return { ok: true, value: f };
}

function motorPower(w: F14World, on: boolean): F14DispatchResult {
  const p = w.params;
  const d = w.driver;
  if (d.on === on) return { ok: true };
  if (!on) {
    motorOff(w);
    emitF14(w, 'MOTOR_OFF', 'INFO');
    return { ok: true };
  }
  if (!w.coverClosed) return { ok: false, code: 'COVER_OPEN' };
  if (!d.coupled || !armed(w)) {
    // Arrancar con la biela suelta o sin el oscilador armado: la excéntrica sacude el soporte (F14-E07).
    errF14(w, 'E07', 'MOTOR_UNCOUPLED', 'CRITICAL');
    if (!w.safety.block) w.safety.block = { code: 'SUPPORT_SHAKE', since: w.timeS };
    return { ok: false, code: 'NOT_COUPLED' };
  }
  if (d.freqHz > p.freqSafe) {
    errF14(w, 'E08', 'MOTOR_OVERSPEED', 'CRITICAL', { hz: d.freqHz, safe: p.freqSafe });
    return { ok: false, code: 'OVERSPEED' };
  }
  d.on = true;
  d.changedT = w.timeS;
  d.drivenImpacts = 0;
  emitF14(w, 'MOTOR_ON', 'INFO', { hz: d.freqHz });
  return { ok: true };
}

// ─────────────────────────── E — protección ───────────────────────────

function mountStops(w: F14World, on: boolean): F14DispatchResult {
  const s = w.stops;
  if (on) {
    if (s.mounted && !s.loose) return { ok: true };
    if (gliderMovingF14(w) && gliderAmpF14(w) > 0.002) return { ok: false, code: 'MOVING' };
    if (Math.abs(w.glider.x) > stopLimitM(s.travel, false)) return { ok: false, code: 'GLIDER_IN_WAY' };
    const retighten = s.mounted && s.loose;
    s.mounted = true;
    s.loose = false;
    rearmErrF14(w, 'E39');
    emitF14(w, retighten ? 'STOPS_RETIGHTENED' : 'STOPS_MOUNTED', 'INFO', { cm: r2(s.travel * 100) });
    return { ok: true };
  }
  if (!s.mounted) return { ok: true };
  if (unsafe(w)) return unsafeDismantle(w, 'stops');
  s.mounted = false;
  s.loose = false;
  emitF14(w, 'STOPS_REMOVED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── D — sensores ───────────────────────────

function calibrateCamera(w: F14World): F14DispatchResult {
  const c = w.camera;
  if (!c.connected) return { ok: false, code: 'NOT_CONNECTED' };
  if (!c.card) return { ok: false, code: 'NO_CARD' };
  const unstable = w.timeS < c.settleUntil;
  // Las marcas de la tarjeta están a 10 cm en el plano del carro: la pendiente entre ellas fija la escala (con el giro).
  const k = Math.cos(c.tiltDeg * DEG) / c.scale;
  c.scale = r6(c.scale * k * (unstable ? 1.01 : 1));
  c.calibrated = !unstable;
  if (!unstable) {
    rearmErrF14(w, 'E27');
    flagF14(w, 'cameraCalibrated');
  }
  emitF14(w, unstable ? 'CALIBRATED_UNSTABLE' : 'CAMERA_CALIBRATED', unstable ? 'WARN' : 'INFO');
  return { ok: true };
}

function zeroCamera(w: F14World): F14DispatchResult {
  const c = w.camera;
  if (!c.connected) return { ok: false, code: 'NOT_CONNECTED' };
  if (c.card) return { ok: false, code: 'CARD_IN_VIEW' };
  if (!w.glider.onRail || w.glider.crashed) return { ok: false, code: 'NO_GLIDER' };
  const bad = w.timeS < c.settleUntil || gliderMovingF14(w);
  // Cero con el carro quieto en su marca: el corrimiento propio queda absorbido.
  const truth = w.glider.x + w.driftCm / 100;
  c.offset = r6(-(c.scale * truth) / Math.cos(c.tiltDeg * DEG) + (bad ? 0.004 : 0));
  c.zeroed = !bad;
  if (!bad) {
    rearmErrF14(w, 'E21');
    flagF14(w, 'cameraZeroed');
  }
  emitF14(w, bad ? 'ZEROED_UNSTABLE' : 'CAMERA_ZEROED', bad ? 'WARN' : 'INFO');
  return { ok: true };
}

function zeroForce(w: F14World): F14DispatchResult {
  const s = w.force;
  if (!s.connected) return { ok: false, code: 'NOT_CONNECTED' };
  const bad = w.timeS < s.settleUntil || w.glider.held || (gliderMovingF14(w) && !w.glider.held);
  s.offsetN = r6(-springForceF14(w) + (bad ? 0.03 : 0));
  s.zeroed = !bad;
  if (!bad) {
    rearmErrF14(w, 'E21');
    flagF14(w, 'forceZeroed');
  }
  emitF14(w, bad ? 'FORCE_ZEROED_UNSTABLE' : 'FORCE_ZEROED', bad ? 'WARN' : 'INFO');
  return { ok: true };
}

function startRecording(w: F14World): F14DispatchResult {
  if (w.recording !== null) return { ok: true, value: w.recording };
  const c = w.camera;
  const id = (w.runOrder[w.runOrder.length - 1] ?? 0) + 1;
  const flags: string[] = [];
  if (!c.connected) flags.push('UNPLUGGED');
  if (c.rateHz < 25) flags.push('LOW_RATE');
  if (w.damper.attached) flags.push('DAMPED');
  if (w.damper.inverted) flags.push('DAMPER_INVERTED');
  const driven = drivingF14(w);
  if (driven) flags.push('DRIVEN');
  const run: MotionRun = {
    id, t0: w.timeS, t1: w.timeS, rateHz: c.rateHz, rangeIdx: c.rangeIdx, samples: [], flags, releaseAmp: null, releaseT: null, sub: 0, trial: w.trial,
    damper: w.damper.attached, dial: w.damper.dial, driven, freqHz: w.driver.freqHz, ampCm: w.driver.ampCm,
  };
  w.runs[id] = run;
  w.runOrder.push(id);
  while (w.runOrder.length > MAX_RUNS) delete w.runs[w.runOrder.shift() as number];
  w.recording = id;
  takeSample(w, run);
  emitF14(w, 'RECORDING_STARTED', 'INFO', { run: id, hz: c.rateHz });
  return { ok: true, value: id };
}

function stopRecording(w: F14World): F14DispatchResult {
  const run = recordingF14(w);
  if (!run) return { ok: true };
  run.t1 = w.timeS;
  w.recording = null;
  emitF14(w, 'RECORDING_STOPPED', 'INFO', { run: run.id, n: run.samples.length });
  return { ok: true, value: run.id };
}

const RUN_FLAGS = ['CLIPPED', 'OCCLUDED', 'TILTED', 'UNCALIBRATED', 'NO_ZERO', 'UNSTABLE', 'POST_IMPACT', 'DRIFT', 'NO_TARGET'];

function takeSample(w: F14World, run: MotionRun) {
  const view = cameraDisplayF14(w, true);
  for (const f of view.flags) if (RUN_FLAGS.includes(f) && !run.flags.includes(f)) run.flags.push(f);
  if (drivingF14(w)) {
    if (!run.flags.includes('DRIVEN')) run.flags.push('DRIVEN');
    if (run.rateHz < 6 * w.driver.freqHz && !run.flags.includes('ALIASED')) run.flags.push('ALIASED');
  }
  if (!Number.isFinite(view.d)) return;
  run.samples.push({ t: r6(w.timeS - run.t0), x: view.d, ph: r6(w.driver.phase) });
  if (run.samples.length >= MAX_SAMPLES) {
    stopRecording(w);
    emitF14(w, 'RECORDING_FULL', 'WARN', { run: run.id });
  }
}

/** Crestas (máximos positivos) de un registro después de la suelta. */
export function crestsF14(run: MotionRun): Array<{ t: number; x: number }> {
  const t0 = (run.releaseT ?? 0) + 0.05;
  const xs = run.samples.filter((s) => s.t >= t0);
  if (xs.length < 4) return [];
  const m = xs.reduce((a, s) => a + s.x, 0) / xs.length;
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of xs) {
    lo = Math.min(lo, s.x);
    hi = Math.max(hi, s.x);
  }
  const band = Math.max(0.0006, 0.02 * (hi - lo));
  if (hi - lo < 3 * band) return [];
  const out: Array<{ t: number; x: number }> = [];
  // Una cresta es un máximo completo: la señal sube desde abajo, pasa el máximo y vuelve a bajar. El tramo alto con
  // que empieza el registro (el carro recién soltado desde la cresta de partida) no cuenta: es el borde del registro.
  let state: 'low' | 'high' | 'edge' = xs[0].x > m + band ? 'edge' : 'low';
  let best: { t: number; x: number } | null = null;
  for (const s of xs) {
    if (s.x > m + band) {
      if (state === 'edge') continue;
      if (state !== 'high') best = null;
      state = 'high';
      if (!best || s.x > best.x) best = { t: s.t, x: s.x };
    } else if (s.x < m - band) {
      if (state === 'high' && best) out.push(best);
      state = 'low';
      best = null;
    }
  }
  return out;
}

/** Cruces por la posición media después de la suelta: instante interpolado y |v| derivada de las muestras vecinas. */
export function crossingsF14(run: MotionRun): Array<{ t: number; v: number }> {
  const t0 = (run.releaseT ?? 0) + 0.01;
  const xs = run.samples.filter((s) => s.t >= t0);
  if (xs.length < 6) return [];
  const tail = xs.slice(Math.floor(xs.length * 0.5));
  const m = tail.reduce((a, s) => a + s.x, 0) / tail.length;
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of xs) {
    lo = Math.min(lo, s.x);
    hi = Math.max(hi, s.x);
  }
  const band = Math.max(0.0006, 0.02 * (hi - lo));
  const out: Array<{ t: number; v: number }> = [];
  let side = Math.sign(xs[0].x - m);
  for (let i = 1; i < xs.length - 1; i++) {
    const d = xs[i].x - m;
    if (Math.abs(d) < band) continue;
    const s = Math.sign(d);
    if (side !== 0 && s !== side) {
      // El cruce está entre la última muestra del otro lado y esta: velocidad por diferencia central en torno al cruce.
      let j = i - 1;
      while (j > 0 && Math.sign(xs[j].x - m) === s) j--;
      const a = xs[Math.max(0, j)];
      const b = xs[Math.min(xs.length - 1, j + 1)];
      const dt = b.t - a.t;
      const tc = Math.abs(b.x - a.x) > 1e-12 ? a.t + ((m - a.x) / (b.x - a.x)) * dt : a.t;
      const ka = Math.max(0, j - 1);
      const kb = Math.min(xs.length - 1, j + 2);
      const v = Math.abs((xs[kb].x - xs[ka].x) / Math.max(1e-6, xs[kb].t - xs[ka].t));
      out.push({ t: r6(tc), v });
    }
    side = s;
  }
  return out;
}

/** Asentamiento de una suelta: último instante fuera de ±5 % de la amplitud inicial y cruces de la posición final. */
export function settleF14(run: MotionRun): { t: number; crossings: number; settled: boolean } {
  const tr = run.releaseT;
  if (tr === null) return { t: NaN, crossings: 0, settled: false };
  // La primera muestra tras la suelta (la del mismo instante puede ser previa al desplazamiento).
  const xs = run.samples.filter((s) => s.t > tr + 1e-9);
  if (xs.length < 6) return { t: NaN, crossings: 0, settled: false };
  const tail = xs.slice(Math.floor(xs.length * 0.8));
  const base = tail.reduce((a, s) => a + s.x, 0) / tail.length;
  const A0 = Math.abs(xs[0].x - base);
  if (A0 < 0.002) return { t: NaN, crossings: 0, settled: false };
  const band = 0.05 * A0;
  const hyst = Math.max(0.0006, 0.02 * A0);
  let last = xs[0].t;
  let crossings = 0;
  let side = Math.sign(xs[0].x - base);
  for (const s of xs) {
    const d = s.x - base;
    if (Math.abs(d) > band) last = s.t;
    if (Math.abs(d) > hyst) {
      const sg = Math.sign(d);
      if (sg !== side) crossings++;
      side = sg;
    }
  }
  const end = xs[xs.length - 1].t;
  return { t: last - tr, crossings, settled: end - last > 0.3 };
}

/** Respuesta estacionaria de un registro forzado por demodulación con la fase de la excéntrica: amplitud y desfase de
 *  los dos últimos ciclos completos, y la amplitud de cada uno (para ver si todavía hay transitorio). */
export function steadyF14(run: MotionRun): { X: number; deltaDeg: number; X1: number; X2: number; cycles: number } | null {
  const s = run.samples;
  if (s.length < 8) return null;
  const phEnd = s[s.length - 1].ph;
  const cycles = Math.floor((phEnd - s[0].ph) / TWO_PI);
  if (cycles < 2) return null;
  const lock = (from: number, to: number) => {
    const xs = s.filter((q) => q.ph > from && q.ph <= to);
    if (xs.length < 4) return null;
    // Ajuste por mínimos cuadrados x ≈ m + C·cos φ + S·sin φ (robusto a muestreo no entero por ciclo).
    const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
    const r = [0, 0, 0];
    for (const q of xs) {
      const v = [1, Math.cos(q.ph), Math.sin(q.ph)];
      for (let i = 0; i < 3; i++) {
        r[i] += v[i] * q.x;
        for (let j = 0; j < 3; j++) M[i][j] += v[i] * v[j];
      }
    }
    const det3 = (A: number[][]) =>
      A[0][0] * (A[1][1] * A[2][2] - A[1][2] * A[2][1]) - A[0][1] * (A[1][0] * A[2][2] - A[1][2] * A[2][0]) + A[0][2] * (A[1][0] * A[2][1] - A[1][1] * A[2][0]);
    const D = det3(M);
    if (!(Math.abs(D) > 1e-12)) return null;
    const col = (k: number) => M.map((row, i) => row.map((v, j) => (j === k ? r[i] : v)));
    const C = det3(col(1)) / D;
    const S = det3(col(2)) / D;
    return { X: Math.hypot(C, S), d: Math.atan2(S, C) };
  };
  const all = lock(phEnd - 2 * TWO_PI, phEnd);
  const a = lock(phEnd - 2 * TWO_PI, phEnd - TWO_PI);
  const b = lock(phEnd - TWO_PI, phEnd);
  if (!all || !a || !b) return null;
  return { X: all.X, deltaDeg: all.d / DEG, X1: a.X, X2: b.X, cycles };
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF14['kind'], string> = { position: 'x', force: 'f', peak: 'c', speed: 'v', settle: 's', steady: 'r', dial: 'b' };

function addReading(w: F14World, r: Omit<ReadingF14, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number }): ReadingF14 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF14 = { ...r, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  for (const k of ['aux', 'freq', 'phase', 'dial'] as const) {
    const v = reading[k];
    if (v !== undefined && v !== null && !Number.isFinite(v)) reading[k] = null;
  }
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const quant = quantizeReading;

const FLAG_ERR: Record<string, [string, string]> = {
  DAMPER_INVERTED: ['E01', 'DAMPER_INVERTED'],
  B_CHANGED: ['E06', 'DAMPING_CHANGED_MOVING'],
  TRANSIENT: ['E10', 'NOT_STEADY'],
  FORCED_START: ['E14', 'RELEASE_WHILE_DRIVEN'],
  IMPACT: ['E15', 'READ_DURING_IMPACTS'],
  FREQ_JUMP: ['E16', 'FREQ_CHANGED_ENGAGED'],
  NO_ZERO: ['E21', 'NOT_ZEROED'],
  CLIPPED: ['E22', 'SENSOR_SATURATED'],
  UNPLUGGED: ['E23', 'NO_SIGNAL'],
  LOW_RATE: ['E24', 'LOW_RATE'],
  ALIASED: ['E24', 'LOW_RATE'],
  OCCLUDED: ['E25', 'VIEW_OCCLUDED'],
  TILTED: ['E26', 'CAMERA_TILTED'],
  UNCALIBRATED: ['E27', 'CAMERA_UNCALIBRATED'],
  DRIFT: ['E28', 'BASE_DRIFT'],
  PARALLAX: ['E29', 'DIAL_PARALLAX'],
  UNSTABLE: ['E30', 'READ_BEFORE_STABLE'],
  MOVING: ['E30', 'READ_BEFORE_STABLE'],
  CONFIG_CHANGED: ['E32', 'CONFIG_DURING_RUN'],
  POST_IMPACT: ['E39', 'READ_AFTER_IMPACT'],
};
export const FLAG_ERR_F14 = FLAG_ERR;

const raiseFlags = (w: F14World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF14(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF14(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

function setupOf(w: F14World, run?: MotionRun): F14Setup {
  return {
    damper: run ? run.damper : w.damper.attached, dial: run ? run.dial : w.damper.dial, driven: run ? run.driven : drivingF14(w), freqHz: run ? run.freqHz : w.driver.freqHz,
    ampCm: run ? run.ampCm : w.driver.ampCm, rateHz: run ? run.rateHz : w.camera.rateHz, range: w.params.camera.ranges[run ? run.rangeIdx : w.camera.rangeIdx], run: run?.id ?? 0,
    trueB: r6(totalBF14(w)), trueK: w.params.k, trueM: w.params.m,
  };
}

const runFor = (w: F14World, runId?: number) => {
  const id = runId ?? w.runOrder[w.runOrder.length - 1];
  return id !== undefined ? w.runs[id] : undefined;
};

const resM = (w: F14World, idx = w.camera.rangeIdx) => w.params.camera.resM[idx] ?? w.params.camera.resM[0];

function readPosition(w: F14World): F14DispatchResult {
  const p = w.params;
  // El registrador promedia medio segundo de muestras: el ruido baja con √(muestras).
  const view = cameraDisplayF14(w, true, w.glider.x, 1 / Math.sqrt(Math.max(1, w.camera.rateHz / 2)));
  const flags = [...view.flags];
  if (gliderMovingF14(w) && !w.glider.held) flags.push('MOVING');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'camera01');
  const r = addReading(w, {
    kind: 'position', instrumentId: 'camera01', value: view.d, unit: 'm', resolution: resM(w), uncertainty: p.uB.cameraM, sourceObjectIds: ['camera01', 'glider01', 'logger01'],
    qualityFlags: qf, trueValue: view.truth, target: 'static', hold: w.glider.held ? w.glider.hold : null, aux: null, damper: w.damper.attached, dial: w.damper.dial, setup: setupOf(w),
  });
  emitF14(w, 'POSITION_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { m: view.d });
  return { ok: true, id: r.id, value: view.d };
}

function readForce(w: F14World): F14DispatchResult {
  const p = w.params;
  const view = forceDisplayF14(w, true, 0.5);
  const flags = [...view.flags];
  if (gliderMovingF14(w) && !w.glider.held) flags.push('MOVING');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'force01');
  const r = addReading(w, {
    kind: 'force', instrumentId: 'force01', value: view.f, unit: 'N', resolution: p.force.resN, uncertainty: p.uB.forceN, sourceObjectIds: ['force01', 'spring01', 'logger01'],
    qualityFlags: qf, trueValue: view.truth, target: 'static', hold: w.glider.held ? w.glider.hold : null, aux: null, setup: setupOf(w),
  });
  emitF14(w, 'FORCE_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { N: view.f });
  return { ok: true, id: r.id, value: view.f };
}

/** Banderas de un registro que pasan a sus lecturas. */
function runReadFlags(run: MotionRun): string[] {
  return run.flags.filter((f) => f !== 'DAMPED' && f !== 'DRIVEN');
}

function noSignal(w: F14World, run: MotionRun, kind: ReadingF14['kind'], unit: ReadingF14['unit'], index?: number) {
  const qf = [...new Set(runReadFlags(run))];
  raiseFlags(w, qf, 'logger01');
  const r = addReading(w, {
    kind, instrumentId: 'logger01', value: NaN, unit, resolution: resM(w, run.rangeIdx), uncertainty: w.params.uB.cameraM, sourceObjectIds: ['logger01'], qualityFlags: qf, trueValue: 0,
    target: kind, index, aux: null, run: run.id, damper: run.damper, dial: run.dial, setup: setupOf(w, run),
  });
  return { ok: true, id: r.id, value: NaN };
}

function readPeak(w: F14World, n: number, runId?: number): F14DispatchResult {
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.flags.includes('UNPLUGGED') && !run.samples.length) return noSignal(w, run, 'peak', 'm', n);
  const cr = crestsF14(run);
  if (n < 1 || n > cr.length) return { ok: false, code: 'NO_CREST', value: cr.length };
  const c = cr[n - 1];
  const qf = [...new Set(runReadFlags(run))];
  raiseFlags(w, qf, 'logger01');
  const r = addReading(w, {
    kind: 'peak', instrumentId: 'logger01', value: c.x, unit: 'm', resolution: resM(w, run.rangeIdx), uncertainty: w.params.uB.cameraM, sourceObjectIds: ['logger01', 'camera01'],
    qualityFlags: qf, trueValue: c.x, target: 'peak', index: n, aux: c.t, run: run.id, damper: run.damper, dial: run.dial, setup: setupOf(w, run),
  });
  emitF14(w, 'PEAK_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { n, m: c.x });
  return { ok: true, id: r.id, value: c.x };
}

function readSpeed(w: F14World, n: number, runId?: number): F14DispatchResult {
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.flags.includes('UNPLUGGED') && !run.samples.length) return noSignal(w, run, 'speed', 'm/s', n);
  const cr = crossingsF14(run);
  if (n < 1 || n > cr.length) return { ok: false, code: 'NO_CROSSING', value: cr.length };
  const c = cr[n - 1];
  const qf = [...new Set(runReadFlags(run))];
  raiseFlags(w, qf, 'logger01');
  const v = quant(c.v, 0.001);
  const r = addReading(w, {
    kind: 'speed', instrumentId: 'logger01', value: v, unit: 'm/s', resolution: 0.001, uncertainty: (Math.SQRT2 * w.params.uB.cameraM * run.rateHz) / 3, sourceObjectIds: ['logger01', 'camera01'],
    qualityFlags: qf, trueValue: c.v, target: 'speed', index: n, aux: c.t, run: run.id, damper: run.damper, dial: run.dial, setup: setupOf(w, run),
  });
  emitF14(w, 'SPEED_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { n, v });
  return { ok: true, id: r.id, value: v };
}

function readSettle(w: F14World, runId?: number): F14DispatchResult {
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.releaseT === null) return { ok: false, code: 'NO_RELEASE' };
  if (run.flags.includes('UNPLUGGED') && !run.samples.length) return noSignal(w, run, 'settle', 's');
  const st = settleF14(run);
  const flags = runReadFlags(run);
  if (!st.settled) flags.push('NOT_SETTLED');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'logger01');
  const value = st.settled ? quant(st.t, 1 / run.rateHz) : NaN;
  const r = addReading(w, {
    kind: 'settle', instrumentId: 'logger01', value, unit: 's', resolution: 1 / run.rateHz, uncertainty: 1 / run.rateHz / Math.sqrt(12), sourceObjectIds: ['logger01', 'camera01'],
    qualityFlags: qf, trueValue: st.t, target: 'settle', aux: st.crossings, run: run.id, damper: run.damper, dial: run.dial, setup: setupOf(w, run),
  });
  emitF14(w, 'SETTLE_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { s: value, n: st.crossings });
  return { ok: true, id: r.id, value };
}

function readSteady(w: F14World, runId?: number): F14DispatchResult {
  const p = w.params;
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (!run.flags.includes('DRIVEN')) return { ok: false, code: 'NOT_DRIVEN' };
  if (run.flags.includes('UNPLUGGED') && !run.samples.length) return noSignal(w, run, 'steady', 'm');
  const st = steadyF14(run);
  if (!st) return { ok: false, code: 'NO_CYCLES' };
  const flags = runReadFlags(run);
  // Amplitud de los dos últimos ciclos distinta: todavía hay transitorio (F14-E10).
  if (Math.abs(st.X2 - st.X1) > 0.03 * Math.max(st.X1, st.X2, 1e-6)) flags.push('TRANSIENT');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'logger01');
  const X = quant(st.X, resM(w, run.rangeIdx) / 2);
  const freq = quant(run.freqHz, 0.01);
  let d = st.deltaDeg + p.encoderOffsetDeg;
  d = ((((d + 180) % 360) + 360) % 360) - 180;
  const phase = quant(d, 0.5);
  const wv = TWO_PI * run.freqHz;
  const bTrue = totalBF14(w);
  const Xtrue = (p.k * run.ampCm) / 100 / Math.hypot(p.k - p.m * wv * wv, bTrue * wv);
  const r = addReading(w, {
    kind: 'steady', instrumentId: 'logger01', value: X, unit: 'm', resolution: resM(w, run.rangeIdx) / 2, uncertainty: p.uB.cameraM, sourceObjectIds: ['logger01', 'camera01', 'motor01'],
    qualityFlags: qf, trueValue: Xtrue, target: 'steady', aux: null, run: run.id, freq, phase, damper: run.damper, dial: run.dial, setup: setupOf(w, run),
  });
  emitF14(w, 'STEADY_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { m: X, hz: freq, deg: phase });
  return { ok: true, id: r.id, value: X };
}

function readDial(w: F14World, viewDeg: number): F14DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 5) {
    // La aguja va 0,6 cm sobre la escala: mirada de costado se proyecta sobre otra marca.
    flags.push('PARALLAX');
    shift = (p.dialGapCm * Math.tan(view * DEG)) / p.dialArcCm;
  }
  const value = quant(w.damper.dial + shift, p.dialResKgS);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'damper01');
  const r = addReading(w, {
    kind: 'dial', instrumentId: 'damper01', value, unit: 'kg/s', resolution: p.dialResKgS, uncertainty: p.uB.dialKgS, sourceObjectIds: ['damper01'], qualityFlags: qf,
    trueValue: w.damper.dial * w.damper.scale, target: 'dial', aux: null, dial: w.damper.dial, damper: w.damper.attached, setup: setupOf(w),
  });
  emitF14(w, 'DIAL_READ', qf.length ? 'WARN' : 'INFO', { b: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F14World): F14DispatchResult {
  if (w.driver.on) {
    // Cerrar con el motor encendido (F14-E20): la masa sigue forzada y no se puede desmontar.
    errF14(w, 'E20', 'CLOSE_MOTOR_ON', 'WARN');
    return { ok: false, code: 'MOTOR_ON' };
  }
  if (gliderMovingF14(w) && gliderAmpF14(w) > 0.002) {
    errF14(w, 'E20', 'CLOSE_MOTOR_ON', 'WARN');
    return { ok: false, code: 'MOVING' };
  }
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (w.camera.card) return { ok: false, code: 'CARD_IN_VIEW' };
  rearmErrF14(w, 'E20');
  flagF14(w, 'stationClosed');
  emitF14(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F14World): F14DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (w.glider.crashed) return { ok: false, code: 'SECURE_FIRST' };
  if (w.driver.on) return { ok: false, code: 'MOTOR_ON' };
  if (b.code === 'SUPPORT_SHAKE' && !w.driver.coupled) return { ok: false, code: 'NOT_COUPLED' };
  w.safety.block = null;
  emitF14(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

function impact(w: F14World, vin: number, limit: 'stop' | 'rail') {
  const g = w.glider;
  const p = w.params;
  const run = recordingF14(w);
  if (run && !run.flags.includes('IMPACT')) run.flags.push('IMPACT');
  if (limit === 'rail' && Math.abs(vin) > CRASH_V) {
    // Sin topes, el carro rápido llega al extremo de la guía y sale despedido: accidente.
    const e = 0.5 * p.m * vin * vin;
    w.energy.impactLoss += e;
    w.thermal.impact += e;
    g.crashed = true;
    g.v = 0;
    g.held = false;
    motorOff(w);
    bumpF14(w, 'crash');
    emitF14(w, 'GLIDER_CRASHED', 'CRITICAL', { ms: r2(Math.abs(vin)) });
    if (!w.safety.block) w.safety.block = { code: 'GLIDER_CRASH', since: w.timeS };
    return;
  }
  const e = limit === 'stop' ? p.restitution : 0.3;
  g.v = -e * vin;
  const lost = 0.5 * p.m * (vin * vin - g.v * g.v);
  w.energy.impactLoss += lost;
  w.thermal.impact += lost;
  if (!w.evidence['latch:stopHit']) {
    w.evidence['latch:stopHit'] = 1;
    emitF14(w, limit === 'stop' ? 'GLIDER_HIT_STOP' : 'GLIDER_HIT_END', 'WARN', { ms: r2(Math.abs(vin)) });
  }
  if (limit === 'stop' && Math.abs(vin) > p.hardImpactV && !w.stops.loose) {
    w.stops.loose = true;
    bumpF14(w, 'hardImpact');
    emitF14(w, 'STOPS_LOOSENED', 'WARN');
  }
  if (drivingF14(w)) {
    w.driver.drivenImpacts++;
    if (w.driver.drivenImpacts >= 3) {
      // Protección de carrera: tres golpes con el motor forzando cortan el motor y bloquean el puesto.
      motorOff(w);
      emitF14(w, 'MOTOR_TRIPPED_IMPACTS', 'CRITICAL');
      if (!w.safety.block) w.safety.block = { code: 'STOP_IMPACTS', since: w.timeS };
    }
  } else if (limit === 'stop') errF14(w, 'E03', 'AMPLITUDE_OVER_TRAVEL', 'WARN', { cm: r2(g.x * 100), max: r2(travelLimitF14(w) * 100) });
}

function stepGlider(w: F14World, h: number) {
  const g = w.glider;
  const p = w.params;
  const d = w.driver;
  // Excéntrica: rampa del embrague y fase (el motor gira aunque el carro esté sujeto).
  const target = d.on && d.clutch && d.coupled ? 1 : 0;
  const d0 = d.drive;
  if (d.drive < target) d.drive = Math.min(1, d.drive + h / p.rampS);
  else if (d.drive > target) d.drive = Math.max(0, d.drive - h / p.rampS);
  const wd = d.on ? TWO_PI * d.freqHz : 0;
  const ph0 = d.phase;
  if (d.on) d.phase = ph0 + wd * h;
  if (!g.onRail || g.crashed) {
    g.v = 0;
    return;
  }
  if (g.held) {
    g.v = 0;
    return;
  }
  const a = d.coupled ? d.ampCm / 100 : 0;
  const xd = (tau: number) => a * (d0 + ((d.drive - d0) * tau) / h) * Math.cos(ph0 + wd * tau);
  const K = w.springAttached ? p.k : 0;
  const bD = damperBF14(w);
  const bA = p.bAir;
  const b = bA + bD;
  const m = p.m;
  const acc = (x: number, v: number, tau: number) => (-K * (x - xd(tau)) - b * v) / m;
  const x0 = g.x;
  const v0 = g.v;
  const k1x = v0;
  const k1v = acc(x0, v0, 0);
  const k2x = v0 + 0.5 * h * k1v;
  const k2v = acc(x0 + 0.5 * h * k1x, v0 + 0.5 * h * k1v, h / 2);
  const k3x = v0 + 0.5 * h * k2v;
  const k3v = acc(x0 + 0.5 * h * k2x, v0 + 0.5 * h * k2v, h / 2);
  const k4x = v0 + h * k3v;
  const k4v = acc(x0 + h * k3x, v0 + h * k3v, h);
  g.x = x0 + (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
  g.v = v0 + (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  // Libro de energía con la misma cuadratura de RK4 (velocidades de cada etapa).
  const v2 = (h / 6) * (k1x * k1x + 2 * k2x * k2x + 2 * k3x * k3x + k4x * k4x);
  const pw = (h / 6) * K * (xd(0) * k1x + 2 * xd(h / 2) * k2x + 2 * xd(h / 2) * k3x + xd(h) * k4x);
  w.energy.motorWork += pw;
  w.energy.damperHeat += bD * v2;
  w.energy.airHeat += bA * v2;
  w.thermal.damper += bD * v2;
  w.thermal.air += bA * v2;
  // Topes (o el extremo de la guía): la aleta no atraviesa el poste.
  const lim = travelLimitF14(w);
  if (Math.abs(g.x) > lim) {
    const s = Math.sign(g.x);
    g.x = s * lim;
    if (g.v * s > 0) impact(w, g.v, w.stops.mounted ? 'stop' : 'rail');
  } else if (Math.abs(g.x) < lim - 0.005) w.evidence['latch:stopHit'] = 0;
  // Base sin asegurar: la reacción la hace deslizar bajo la cámara (F14-E28).
  if (!w.baseSecured && Math.abs(g.v) > 0.05 && w.driftCm < p.driftMaxCm) {
    w.driftCm = Math.min(p.driftMaxCm, w.driftCm + 0.4 * Math.abs(g.v) * h);
    if (w.driftCm > 0.05 && !w.evidence['latch:baseDrift']) {
      w.evidence['latch:baseDrift'] = 1;
      emitF14(w, 'BASE_DRIFTING', 'WARN');
    }
  }
}

export function stepF14World(w: F14World): void {
  const dt = w.params.dtS;
  const n = Math.max(1, w.params.subSteps);
  const hh = dt / n;
  const tStart = w.timeS;
  w.tick++;
  for (let i = 0; i < n; i++) {
    const t = tStart + i * hh;
    stepGlider(w, hh);
    const run = recordingF14(w);
    if (run) {
      run.sub++;
      const every = Math.max(1, Math.round(1 / (run.rateHz * hh)));
      if (run.sub % every === 0) {
        w.timeS = r6(t + hh);
        takeSample(w, run);
      }
    }
  }
  w.timeS = r6(tStart + dt);
  // La fase se guarda redondeada: el estado serializado y el vivo deben coincidir en la repetición.
  w.driver.phase = r6(w.driver.phase);
}

export function runF14For(w: F14World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF14World(w);
}

export function f14Summary(w: F14World) {
  return {
    x: r4(w.glider.x),
    v: r4(w.glider.v),
    ph: r2(w.driver.phase),
    on: w.driver.on,
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}
