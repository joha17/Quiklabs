/**
 * Mundo de F13 — movimiento armónico simple: masa-resorte y péndulo. Paso fijo determinista de 0,05 s con 10 subpasos
 * de 5 ms (§6); la escena solo dibuja este estado y envía hechos geométricos.
 *
 * - Resorte vertical (RK4): m_ef·x¨ = −k(x − x_eq) − b·x˙, con x_eq = (m + m_r/2)g/k y m_ef = m + m_r/3. El aire y la
 *   aleta disipan b·v² (balance de energía en `energy`). La mano lo desplaza (pullMass) y lo suelta con la velocidad
 *   que traía (releaseMass); sin pestillo el resorte se zafa del gancho con carga (F13-E01).
 * - Detector de movimiento: distancia de la cara del sensor a lo primero que corta el haz (la base del portamasas, la
 *   placa de referencia o la protección mal puesta), con cero y escala propios, inclinación (d/cos α), mínimo,
 *   rango (satura), ruido, resolución y tiempo de estabilización. El registrador toma muestras a 5–50 Hz; las crestas
 *   salen de esas muestras (a baja tasa caen tarde).
 * - Péndulo (RK4): θ¨ = −(g/L) sen θ − c·θ˙ en el plano y φ¨ = −(g/L) sen φ − c·φ˙ transversal; la fotopuerta registra
 *   el comienzo de cada interrupción del haz por interpolación dentro del subpaso; con desvío lateral el balín golpea
 *   un brazo de la U (F13-E39). Cambiar L oscilando conserva L²ω (F13-E13).
 */
import type { F13Command, F13DispatchResult, PpeItem } from './commands';
import type { F13Object, F13Params, F13Setup, F13World, GuardPos, MotionRun, Pose, ReadingF13, RefPos, StandId } from './types';
import { hashRandom } from '../core/rng';
import { bumpF13, emitF13, errF13, flagF13, gaussF13, rearmErrF13 } from './events';
import { effMassF13, loadMassF13, pendulumEnergyF13, springEnergyF13, totalMassF13, xEqF13, conservedTotalsF13 } from './conservation';
import { GEOF13, bobCenter, chordHalf, gateClears, hangerBase, massBottomZ, obstacleTopZ, plateZ, sensorFaceZ, springBottomZ } from './geometry';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF13, latchF13, rearmF13, bumpF13, flagF13, errF13 } from './events';
export { conservedTotalsF13, loadMassF13, effMassF13, xEqF13, springEnergyF13, pendulumEnergyF13, totalMassF13 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const G = GEOF13;

/** Velocidad (m/s) y desplazamiento (m) bajo los cuales la masa se considera en reposo. */
const REST_V = 0.004;
const REST_X = 0.0008;
/** Velocidad de suelta (m/s) que ya cuenta como empujón (F13-E03). */
const PUSH_V = 0.03;
/** Ángulo transversal (rad) desde el cual el péndulo es cónico (F13-E11). */
const CONICAL = 0.5 * DEG;
/** Muestras máximas por registro y registros guardados. */
const MAX_SAMPLES = 600;
const MAX_RUNS = 16;
/** Longitudes admitidas del hilo (cm). */
export const L_MIN_CM = 30;
export const L_MAX_CM = 150;
/** Inclinación máxima del sensor sobre el gato (°) y límite del desvío transversal al separar el balín (°). */
const TILT_MAX = 10;
const LATERAL_MAX = 3;

/** Escenarios docentes (§10). */
export const SF13 = {
  IDEAL: 'F13-S01_ideal_spring',
  SPRING_MASS: 'F13-S02_spring_own_mass',
  DAMPED: 'F13-S03_light_damping',
  M100: 'F13-S04_mass_100g',
  M200: 'F13-S05_mass_200g',
  P5: 'F13-S06_pendulum_5deg',
  P60: 'F13-S07_pendulum_60deg',
  SATURATION: 'F13-S08_sensor_saturation',
  ECCENTRIC: 'F13-S09_eccentric_mass',
  MISALIGNED: 'F13-S10_misaligned_string',
  DISPLACED: 'F13-S11_displaced_support',
  UNCAL: 'F13-S12_uncalibrated_sensor',
} as const;

export interface F13WorldSpec {
  objects: F13Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF13World(spec: F13WorldSpec, seed: number, params: F13Params): F13World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F13Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const sign = (k: string) => (h(k) > 0 ? 1 : -1);
  const realistic = params.scientificMode === 'REALISTIC';
  // Parámetros de la estación (copias: los escenarios no tocan el objeto compartido).
  const p: F13Params = {
    ...params, diskKg: [...params.diskKg], sensor: { ...params.sensor }, balance: { ...params.balance }, uB: { ...params.uB }, calibration: { ...params.calibration },
  };
  if (realistic) {
    p.k = r4(params.k * (1 + 0.05 * h('k')));
    p.hangerKg = r6(params.hangerKg * (1 + 0.02 * h('mh')));
    p.diskKg = params.diskKg.map((m, i) => r6(m * (1 + 0.02 * h(`md${i}`))));
    p.vaneKg = r6(params.vaneKg * (1 + 0.04 * h('mv')));
  }
  if (has(SF13.IDEAL)) {
    p.springMass = 0;
    p.bAir = 0;
    p.cPend = 0;
  }
  if (has(SF13.SPRING_MASS)) p.springMass = 0.03;
  if (has(SF13.DAMPED)) p.bAir = 0.04;
  const sp = p.sensor;
  const preload = has(SF13.M200) ? 3 : has(SF13.M100) ? 1 : -1;
  const w: F13World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    spring: {
      onHook: preload >= 0, latched: preload >= 0, hanger: preload >= 0, disks: Math.max(0, preload), offsetCm: 0, vane: false, x: 0, v: 0, held: false,
      sway: 0, swayV: 0, fallen: false, driftCm: has(SF13.DISPLACED) ? 0.6 : 0, releaseAmp: 0, releaseV: 0, releaseT: -10, jolted: false,
    },
    sensor: {
      connected: false, jackCm: has(SF13.SATURATION) ? 47 : 0, tiltDeg: 0, guard: 'off',
      offset: realistic ? r4(sign('so') * sp.offsetM * (0.5 + (h('soo') + 0.5) * 0.5)) : 0,
      scale: has(SF13.UNCAL) ? 1.06 : realistic ? r4(1 + sign('ss') * (sp.uncalScale - 1) * (0.5 + (h('sss') + 0.5) * 0.5)) : 1,
      zeroed: false, calibrated: false, rangeIdx: 0, rateHz: p.rates[1] ?? 10, settleUntil: 0, damaged: false,
    },
    reference: 'aside',
    recording: null, runs: {}, runOrder: [],
    pendulum: {
      L: 1, theta: 0, omega: 0, phi: 0, phiDot: 0, held: false, releaseTheta: 0, releaseOmega: 0, releaseT: -10, releasePhi: 0, lengthChanged: false, impact: false,
      driftCm: has(SF13.DISPLACED) ? 0.6 : 0,
    },
    gate: { connected: false, z: 40, blocks: [], blocked: false, lastX: 0 },
    balance: { item: null, tared: false, offsetG: realistic ? r2(sign('bo') * p.balance.offsetG * (0.5 + (h('boo') + 0.5) * 0.5)) : p.balance.offsetG },
    secured: { spring: false, pendulum: false },
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { spring0: 0, springLost: 0, pend0: 0, pendLost: 0 },
    initialTotals: { massKg: 0 },
  };
  w.spring.x = restX(w);
  if (has(SF13.P5) || has(SF13.P60)) {
    // El péndulo de la mesa quedó oscilando (lo soltó el turno anterior).
    const a = (has(SF13.P60) ? 60 : 5) * DEG;
    w.pendulum.theta = a;
    w.pendulum.releaseTheta = a;
    w.pendulum.releaseT = 0;
    w.energy.pend0 = pendulumEnergyF13(w);
  }
  w.initialTotals = { massKg: totalMassF13(w) };
  return w;
}

/** Elongación de reposo del resorte con lo que cuelga (m). */
function restX(w: F13World): number {
  const s = w.spring;
  if (!s.onHook) return 0;
  return xEqF13(w);
}

// ─────────────────────────── Consultas ───────────────────────────

/** Amplitud actual del resorte respecto de su equilibrio (m): √(Δx² + (v/ω)²). */
export function springAmpF13(w: F13World): number {
  const s = w.spring;
  if (!s.hanger || !s.onHook || s.fallen) return 0;
  const om = Math.sqrt(w.params.k / effMassF13(w));
  return Math.hypot(s.x - xEqF13(w), s.v / om);
}
export const springMovingF13 = (w: F13World) => {
  const s = w.spring;
  if (!s.hanger || !s.onHook || s.fallen) return false;
  return s.held || Math.abs(s.v) > REST_V || Math.abs(s.x - xEqF13(w)) > REST_X;
};
/** Amplitud angular actual del péndulo (rad), por energía. */
export function pendulumAmpF13(w: F13World): number {
  const pe = w.pendulum;
  const L = pe.L + pe.driftCm / 100;
  const c = Math.cos(pe.theta) - (L * pe.omega * pe.omega) / (2 * w.params.g);
  return Math.acos(clamp(c, -1, 1));
}
export const swingingF13 = (w: F13World) => {
  const pe = w.pendulum;
  return pe.held || Math.abs(pe.theta) > 0.002 || Math.abs(pe.omega) > 0.005 || Math.abs(pe.phi) > 0.002 || Math.abs(pe.phiDot) > 0.005;
};
export const rangeMF13 = (w: F13World) => w.params.sensor.ranges[w.sensor.rangeIdx];
export const recordingF13 = (w: F13World) => (w.recording !== null ? w.runs[w.recording] ?? null : null);
/** Lo más alto que hay bajo la masa (z). */
export const obstacleZF13 = (w: F13World) => obstacleTopZ(w.sensor.jackCm, w.sensor.guard, w.reference);
/** Centro del balín en reposo (z) con la longitud actual. */
export const bobZF13 = (w: F13World) => G.pivot.z - (w.pendulum.L * 100 + w.pendulum.driftCm);
/** La fotopuerta corta el haz con el balín (su altura queda dentro de la cuerda del balín en reposo). */
export const gateAlignedF13 = (w: F13World) => chordHalf(w.gate.z, bobZF13(w), w.params.bobRcm) > 0.3 * w.params.bobRcm;

/** Lo que ve el detector ahora (sin ruido), o NaN si no hay blanco o conector. */
export function sensorTrueF13(w: F13World, x: number = w.spring.x): { d: number; target: 'plate' | 'mass' | 'none' } {
  const s = w.sensor;
  const face = sensorFaceZ(s.jackCm);
  if (w.reference !== 'aside') return { d: (plateZ(s.jackCm, w.reference) - face) / 100, target: 'plate' };
  const sp = w.spring;
  if (sp.hanger && sp.onHook && !sp.fallen) return { d: (massBottomZ(x, sp.driftCm) - face) / 100, target: 'mass' };
  if (sp.hanger && sp.fallen) return { d: (hangerBase(w).z - face) / 100, target: 'mass' };
  if (sp.onHook) return { d: (springBottomZ(x, sp.driftCm) - face) / 100, target: 'none' };
  return { d: NaN, target: 'none' };
}

/** Distancia mostrada por el detector y sus banderas. `noisy` agrega ruido y ecos falsos (consume el generador). */
export function sensorDisplayF13(w: F13World, noisy: boolean, x: number = w.spring.x, noiseScale = 1): { d: number; truth: number; flags: string[] } {
  const s = w.sensor;
  const p = w.params;
  const sp = p.sensor;
  const flags: string[] = [];
  if (!s.connected) return { d: NaN, truth: NaN, flags: ['UNPLUGGED'] };
  const view = sensorTrueF13(w, x);
  if (view.target === 'none') flags.push('NO_TARGET');
  if (view.target === 'plate') flags.push('OCCLUDED');
  let d = view.d;
  if (!Number.isFinite(d)) return { d: NaN, truth: NaN, flags: [...flags, 'NO_TARGET'] };
  const truth = d;
  if (s.guard === 'beam') {
    // La protección cruzada en el cono devuelve ecos a 3 cm de la cara: picos falsos.
    flags.push('FALSE_ECHO');
    if (noisy && hashRandom(w.rng + w.tick, `fe${w.timeS}`) < 0.25) d = G.guard.above / 100;
    else if (!noisy) d = Math.min(d, G.guard.above / 100);
  }
  if (Math.abs(s.tiltDeg) >= 2) flags.push('TILTED');
  if (!s.zeroed) flags.push('NO_ZERO');
  if (!s.calibrated) flags.push('UNCALIBRATED');
  if (w.timeS < s.settleUntil) flags.push('UNSTABLE');
  if (s.damaged) flags.push('POST_IMPACT');
  if (w.spring.driftCm > 0.05 && !w.secured.spring) flags.push('DRIFT');
  let shown: number;
  if (d < sp.minM) {
    flags.push('NEAR');
    shown = sp.minM;
  } else {
    shown = (s.scale * d) / Math.cos(s.tiltDeg * DEG) + s.offset + (s.damaged ? 0.02 : 0);
    if (noisy) shown += gaussF13(w) * sp.noiseM * p.noiseFactor * noiseScale;
  }
  const range = rangeMF13(w);
  if (shown > range) {
    flags.push('CLIPPED');
    shown = range;
  }
  return { d: quantizeReading(Math.max(0, shown), sp.resM), truth, flags };
}

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F13Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F13Command['type']>(['acknowledge', 'teacherStop', 'inspect', 'setPose', 'attachHanger', 'stopMass', 'stopBob', 'setGuard', 'stopRecording']);
/** Comandos que cambian la configuración del detector (F13-E32 si hay un registro en curso). */
const CONFIG = new Set<F13Command['type']>(['connectSensor', 'setRange', 'setRate', 'zeroSensor', 'calibrateSensor', 'tiltSensor', 'setGuard', 'setJack', 'placeReference']);

export function dispatchF13(w: F13World, cmd: F13Command): F13DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  const before = w.configVersion;
  const snap = configSnap(w);
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type) && configSnap(w) !== snap) {
    if (w.configVersion === before) w.configVersion++;
    const run = recordingF13(w);
    if (run && !run.flags.includes('CONFIG_CHANGED')) {
      run.flags.push('CONFIG_CHANGED');
      errF13(w, 'E32', 'CONFIG_DURING_RUN', 'WARN', { cmd: cmd.type });
    }
  }
  return res;
}

const configSnap = (w: F13World) => {
  const s = w.sensor;
  return `${s.connected}|${s.rangeIdx}|${s.rateHz}|${s.offset}|${s.scale}|${s.tiltDeg}|${s.guard}|${s.jackCm}|${w.reference}`;
};

function route(w: F13World, cmd: F13Command): F13DispatchResult {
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
      return secureBase(w, cmd.stand, !!cmd.on);
    // A — resorte
    case 'hangSpring':
      return hangSpring(w, !!cmd.on);
    case 'latchHook': {
      const s = w.spring;
      if (!s.onHook) return { ok: false, code: 'NO_SPRING' };
      if (s.latched === !!cmd.on) return { ok: true };
      s.latched = !!cmd.on;
      emitF13(w, cmd.on ? 'HOOK_LATCHED' : 'HOOK_UNLATCHED', 'INFO');
      return { ok: true };
    }
    case 'attachHanger':
      return attachHanger(w, !!cmd.on);
    case 'addDisk':
      return changeLoad(w, 'add', num(cmd.offsetCm));
    case 'removeDisk':
      return changeLoad(w, 'remove', 0);
    case 'centerLoad': {
      const s = w.spring;
      if (!s.hanger || s.disks === 0) return { ok: false, code: 'NO_DISKS' };
      if (Math.abs(s.offsetCm) < 1e-9) return { ok: true };
      s.offsetCm = 0;
      rearmErrF13(w, 'E17');
      emitF13(w, 'LOAD_CENTERED', 'INFO');
      return { ok: true };
    }
    case 'fitVane':
      return changeLoad(w, cmd.on ? 'vaneOn' : 'vaneOff', 0);
    case 'pullMass':
      return pullMass(w, num(cmd.dzCm));
    case 'releaseMass':
      return releaseMass(w, num(cmd.vCmS));
    case 'stopMass': {
      const s = w.spring;
      if (!s.hanger || !s.onHook || s.fallen) return { ok: false, code: 'NO_MASS' };
      s.held = false;
      s.x = xEqF13(w);
      s.v = 0;
      s.sway = 0;
      s.swayV = 0;
      s.releaseV = 0;
      s.jolted = false;
      w.energy.spring0 = 0;
      w.energy.springLost = 0;
      emitF13(w, 'MASS_STOPPED', 'INFO');
      return { ok: true };
    }
    // B — detector y registrador
    case 'connectSensor': {
      const s = w.sensor;
      if (s.connected === !!cmd.on) return { ok: true };
      s.connected = !!cmd.on;
      if (s.connected) {
        s.settleUntil = r6(w.timeS + p.sensor.settleS);
        rearmErrF13(w, 'E23');
      }
      emitF13(w, s.connected ? 'SENSOR_CONNECTED' : 'SENSOR_DISCONNECTED', 'INFO');
      return { ok: true };
    }
    case 'setJack':
      return setJack(w, num(cmd.cm));
    case 'tiltSensor': {
      const d = Math.round(clamp(cmd.deg, -TILT_MAX, TILT_MAX) * 10) / 10;
      if (d === w.sensor.tiltDeg) return { ok: true, value: d };
      w.sensor.tiltDeg = d;
      w.sensor.settleUntil = r6(w.timeS + p.sensor.settleS);
      if (Math.abs(d) < 2) rearmErrF13(w, 'E26');
      return { ok: true, value: d };
    }
    case 'setGuard':
      return setGuard(w, cmd.pos);
    case 'setRange': {
      const i = Math.round(clamp(cmd.idx, 0, p.sensor.ranges.length - 1));
      if (i === w.sensor.rangeIdx) return { ok: true, value: p.sensor.ranges[i] };
      w.sensor.rangeIdx = i;
      w.sensor.settleUntil = r6(w.timeS + p.sensor.settleS);
      if (i === p.sensor.ranges.length - 1) rearmErrF13(w, 'E22');
      emitF13(w, 'RANGE_SET', 'INFO', { m: p.sensor.ranges[i] });
      return { ok: true, value: p.sensor.ranges[i] };
    }
    case 'setRate': {
      const hz = Math.round(num(cmd.hz));
      if (!p.rates.includes(hz)) return { ok: false, code: 'BAD_RATE' };
      if (recordingF13(w)) return { ok: false, code: 'RECORDING' };
      w.sensor.rateHz = hz;
      if (hz >= 25) rearmErrF13(w, 'E24');
      emitF13(w, 'RATE_SET', 'INFO', { hz });
      return { ok: true, value: hz };
    }
    case 'placeReference':
      return placeReference(w, cmd.pos);
    case 'zeroSensor':
      return zeroSensor(w);
    case 'calibrateSensor':
      return calibrateSensor(w);
    case 'startRecording':
      return startRecording(w);
    case 'stopRecording':
      return stopRecording(w);
    case 'readEquilibrium':
      return readEquilibrium(w);
    case 'readCrest':
      return readCrest(w, Math.round(num(cmd.n, 1)), cmd.run === undefined ? undefined : Math.round(num(cmd.run)));
    // C — péndulo
    case 'setLength':
      return setLength(w, num(cmd.cm, 100));
    case 'connectGate': {
      const g = w.gate;
      if (g.connected === !!cmd.on) return { ok: true };
      g.connected = !!cmd.on;
      g.blocks = [];
      g.blocked = false;
      if (g.connected) rearmErrF13(w, 'E23');
      emitF13(w, g.connected ? 'GATE_CONNECTED' : 'GATE_DISCONNECTED', 'INFO');
      return { ok: true };
    }
    case 'setGateHeight':
      return setGateHeight(w, num(cmd.cm, w.gate.z));
    case 'pullBob':
      return pullBob(w, num(cmd.angleDeg), num(cmd.lateralDeg));
    case 'releaseBob':
      return releaseBob(w, num(cmd.vDegS));
    case 'stopBob': {
      const pe = w.pendulum;
      pe.theta = 0;
      pe.omega = 0;
      pe.phi = 0;
      pe.phiDot = 0;
      pe.held = false;
      pe.impact = false;
      pe.lengthChanged = false;
      w.gate.blocks = [];
      w.energy.pend0 = 0;
      w.energy.pendLost = 0;
      rearmErrF13(w, 'E13');
      rearmErrF13(w, 'E39');
      emitF13(w, 'BOB_STOPPED', 'INFO');
      return { ok: true };
    }
    case 'readAngle':
      return readAngle(w, num(cmd.viewDeg));
    case 'readGatePeriod':
      return readGatePeriod(w);
    case 'readScale':
      return readScale(w, cmd.target, num(cmd.viewDeg));
    // D — balanza
    case 'placeOnBalance':
      return placeOnBalance(w, cmd.item);
    case 'tareBalance': {
      const b = w.balance;
      if (b.item) return { ok: false, code: 'PAN_NOT_EMPTY' };
      b.offsetG = 0;
      b.tared = true;
      rearmErrF13(w, 'E21');
      flagF13(w, 'balanceTared');
      emitF13(w, 'BALANCE_TARED', 'INFO');
      return { ok: true };
    }
    case 'readBalance':
      return readBalance(w);
    // Cierre y seguridad
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on && w.recording !== null) stopRecording(w);
      emitF13(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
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

function startWork(w: F13World): F13DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF13(w, `err:${PPE_ERR[k][0]}`);
      emitF13(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF13(w, 'ppe');
  emitF13(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F13World, target: string): F13DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF13(w, `inspected:${target}`);
  const p = w.params;
  const ok = (good: boolean, a: string, b: string, params?: Record<string, number | string>) => emitF13(w, good ? a : b, good ? 'INFO' : 'WARN', params);
  switch (o.kind) {
    case 'stand':
      ok(w.secured.spring, 'INSPECT_STAND', 'INSPECT_STAND_LOOSE', { cm: 120 });
      break;
    case 'spring':
      emitF13(w, 'INSPECT_SPRING', 'INFO', { L0: G.L0, k: 40 });
      break;
    case 'hanger':
      emitF13(w, 'INSPECT_HANGER', 'INFO', { g: 50 });
      break;
    case 'rack':
      emitF13(w, 'INSPECT_RACK', w.scenarios.includes(SF13.ECCENTRIC) ? 'WARN' : 'INFO', { n: 4, ecc: w.scenarios.includes(SF13.ECCENTRIC) ? 1 : 0 });
      break;
    case 'vane':
      emitF13(w, 'INSPECT_VANE', 'INFO', { cm: G.vane.r * 2 });
      break;
    case 'jack':
      emitF13(w, 'INSPECT_JACK', 'INFO', { cm: r2(w.sensor.jackCm) });
      break;
    case 'sensor':
      emitF13(w, 'INSPECT_SENSOR', w.sensor.damaged ? 'WARN' : 'INFO', { min: p.sensor.minM, max: p.sensor.ranges[p.sensor.ranges.length - 1], mm: p.sensor.resM * 1000 });
      break;
    case 'guard':
      ok(w.sensor.guard === 'ring', 'INSPECT_GUARD', w.sensor.guard === 'beam' ? 'INSPECT_GUARD_IN_BEAM' : 'INSPECT_GUARD_OFF');
      break;
    case 'reference':
      emitF13(w, 'INSPECT_REFERENCE', 'INFO', { near: G.reference.near, far: G.reference.far });
      break;
    case 'logger':
      ok(w.sensor.rateHz >= 25, 'INSPECT_LOGGER', 'INSPECT_LOGGER_LOW', { hz: w.sensor.rateHz });
      break;
    case 'balance':
      emitF13(w, 'INSPECT_BALANCE', 'INFO', { res: p.balance.resG });
      break;
    case 'pstand':
      ok(w.secured.pendulum, 'INSPECT_PSTAND', 'INSPECT_STAND_LOOSE', { cm: 165 });
      break;
    case 'pivot':
      emitF13(w, 'INSPECT_PIVOT', 'INFO');
      break;
    case 'bob':
      emitF13(w, 'INSPECT_BOB', 'INFO', { mm: p.bobRcm * 20, g: Math.round(p.bobKg * 1000) });
      break;
    case 'protractor':
      if (w.scenarios.includes(SF13.MISALIGNED)) emitF13(w, 'INSPECT_STRING_MISALIGNED', 'WARN', { deg: 1.5 });
      else emitF13(w, 'INSPECT_PROTRACTOR', 'INFO', { res: p.protractorResDeg });
      break;
    case 'scale':
      emitF13(w, 'INSPECT_SCALE', 'INFO', { mm: p.scaleResCm * 10 });
      break;
    case 'gate':
      emitF13(w, 'INSPECT_GATE', 'INFO', { res: p.gateResS * 1000 });
      break;
    default:
      emitF13(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

function setPose(w: F13World, id: string, pose: Pose, support?: string): F13DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

function secureBase(w: F13World, stand: StandId, on: boolean): F13DispatchResult {
  if (stand !== 'spring' && stand !== 'pendulum') return { ok: false, code: 'UNKNOWN' };
  if (w.secured[stand] === on) return { ok: true };
  if (on) {
    // Asegurar la base la vuelve a asentar en su marca: el gancho o el pivote recuperan su altura.
    if (stand === 'spring' && springMovingF13(w)) return { ok: false, code: 'MOVING' };
    if (stand === 'pendulum' && swingingF13(w)) return { ok: false, code: 'MOVING' };
    if (stand === 'spring') w.spring.driftCm = 0;
    else w.pendulum.driftCm = 0;
    rearmErrF13(w, 'E28');
  }
  w.secured[stand] = on;
  w.trial++;
  emitF13(w, on ? 'BASE_SECURED' : 'BASE_RELEASED', 'INFO', { stand });
  return { ok: true };
}

// ─────────────────────────── Resorte ───────────────────────────

/** ¿Hay movimiento o mano en el resorte? Desmontar así deja energía (F13-E40). */
const unsafeSpring = (w: F13World) => springMovingF13(w) && springAmpF13(w) > 0.002;

function hangSpring(w: F13World, on: boolean): F13DispatchResult {
  const s = w.spring;
  if (s.onHook === on) return { ok: true };
  if (on) {
    s.onHook = true;
    s.x = restX(w);
    s.v = 0;
    emitF13(w, 'SPRING_HUNG', 'INFO');
    return { ok: true };
  }
  if (s.hanger && !s.fallen) {
    if (unsafeSpring(w)) return unsafeDismantle(w, 'spring');
    return { ok: false, code: 'LOADED' };
  }
  s.onHook = false;
  s.latched = false;
  s.x = 0;
  s.v = 0;
  emitF13(w, 'SPRING_REMOVED', 'INFO');
  return { ok: true };
}

function unsafeDismantle(w: F13World, what: string): F13DispatchResult {
  errF13(w, 'E40', 'UNSAFE_DISMANTLE', 'CRITICAL', { what });
  bumpF13(w, 'unsafeDismantle');
  return { ok: false, code: 'MOVING' };
}

function attachHanger(w: F13World, on: boolean): F13DispatchResult {
  const s = w.spring;
  if (on) {
    if (s.hanger) return { ok: true };
    if (!s.onHook) return { ok: false, code: 'NO_SPRING' };
    if (w.balance.item === 'hanger') return { ok: false, code: 'ON_BALANCE' };
    s.hanger = true;
    // La mano lo acompaña hasta el reposo: queda colgado en su equilibrio.
    s.x = xEqF13(w);
    s.v = 0;
    s.held = false;
    w.trial++;
    emitF13(w, 'HANGER_ATTACHED', 'INFO');
    return { ok: true };
  }
  if (!s.hanger) return { ok: true };
  if (s.fallen) {
    // Recuperación: levantar el portamasas caído y devolver todo al soporte de masas.
    s.hanger = false;
    s.disks = 0;
    s.vane = false;
    s.offsetCm = 0;
    s.fallen = false;
    s.x = restX(w);
    s.v = 0;
    w.trial++;
    emitF13(w, 'HANGER_RECOVERED', 'INFO');
    return { ok: true };
  }
  if (unsafeSpring(w)) return unsafeDismantle(w, 'hanger');
  if (s.disks > 0 || s.vane) return { ok: false, code: 'LOADED' };
  s.hanger = false;
  s.held = false;
  s.x = restX(w);
  s.v = 0;
  w.trial++;
  emitF13(w, 'HANGER_REMOVED', 'INFO');
  return { ok: true };
}

/** Cambiar la carga: con la masa moviéndose o en la mano agrega un impulso (F13-E06). */
function changeLoad(w: F13World, op: 'add' | 'remove' | 'vaneOn' | 'vaneOff', offsetCm: number): F13DispatchResult {
  const s = w.spring;
  if (!s.hanger || !s.onHook || s.fallen) return { ok: false, code: 'NO_HANGER' };
  if (op === 'add') {
    if (w.balance.item === 'disks') return { ok: false, code: 'ON_BALANCE' };
    if (s.disks >= 4) return { ok: false, code: 'NO_DISKS' };
    if (s.vane) return { ok: false, code: 'VANE_ON' };
  }
  if (op === 'remove' && (s.disks <= 0 || s.vane)) return { ok: false, code: s.vane ? 'VANE_ON' : 'NO_DISKS' };
  if ((op === 'vaneOn' && s.vane) || (op === 'vaneOff' && !s.vane)) return { ok: true };
  const moving = springMovingF13(w);
  if (op === 'add') {
    s.disks++;
    const off = w.scenarios.includes(SF13.ECCENTRIC) ? 1.2 : clamp(offsetCm, -1.5, 1.5);
    // La excentricidad de la pila es el promedio de lo que se apoyó (cm).
    s.offsetCm = r3((s.offsetCm * (s.disks - 1) + off) / s.disks);
  } else if (op === 'remove') {
    s.disks--;
    if (s.disks === 0) s.offsetCm = 0;
  } else s.vane = op === 'vaneOn';
  if (Math.abs(s.offsetCm) < 0.2) rearmErrF13(w, 'E17');
  w.trial++;
  if (moving) {
    // La mano tironea la masa en movimiento: impulso extra y equilibrio nuevo a mitad del ensayo.
    s.held = false;
    s.v += (op === 'add' || op === 'vaneOn' ? 1 : -1) * 0.12;
    s.jolted = true;
    const run = recordingF13(w);
    if (run && !run.flags.includes('JOLT')) run.flags.push('JOLT');
    errF13(w, 'E06', 'LOAD_CHANGED_MOVING', 'WARN', { op });
  } else {
    s.x = xEqF13(w);
    s.v = 0;
    s.jolted = false;
    rearmErrF13(w, 'E06');
  }
  emitF13(w, op === 'add' ? 'DISK_ADDED' : op === 'remove' ? 'DISK_REMOVED' : op === 'vaneOn' ? 'VANE_FITTED' : 'VANE_REMOVED', 'INFO', { n: s.disks });
  return { ok: true, value: s.disks };
}

/** Elongación máxima (m) que deja 0,5 cm sobre lo que hay debajo y no pasa el límite elástico. */
function xLimit(w: F13World): number {
  const s = w.spring;
  const free = (G.hookZ - s.driftCm - G.L0 - G.hangerLen - obstacleZF13(w) - 0.5) / 100;
  return Math.min(w.params.xMax, free);
}

function pullMass(w: F13World, dzCm: number): F13DispatchResult {
  const s = w.spring;
  if (!s.hanger || !s.onHook || s.fallen) return { ok: false, code: 'NO_MASS' };
  const eq = xEqF13(w);
  const target = eq + clamp(dzCm, -5, 10) / 100;
  const x = Math.max(0.002, Math.min(xLimit(w), target));
  s.held = true;
  s.x = x;
  s.v = 0;
  const dz = r2((x - eq) * 100);
  if (!s.latched && loadMassF13(w) >= 0.099 && x - eq > 0.03) return slip(w, dz);
  return { ok: true, value: dz };
}

function releaseMass(w: F13World, vCmS: number): F13DispatchResult {
  const s = w.spring;
  if (!s.held) return { ok: false, code: 'NOT_HELD' };
  s.held = false;
  s.v = clamp(vCmS, -100, 100) / 100;
  s.releaseAmp = s.x - xEqF13(w);
  s.releaseV = s.v;
  s.releaseT = w.timeS;
  s.jolted = false;
  w.trial++;
  const pushed = Math.abs(s.v) > PUSH_V;
  if (Math.abs(s.offsetCm) >= 0.2) {
    // La pila descentrada tuerce el portamasas: balanceo lateral acoplado (F13-E17).
    s.sway = 0.02 * s.offsetCm * Math.min(2, Math.abs(s.releaseAmp) / 0.04 + 0.2);
    s.swayV = 0;
  }
  w.energy.spring0 = springEnergyF13(w);
  w.energy.springLost = 0;
  const run = recordingF13(w);
  if (run && run.releaseT === null) {
    run.releaseAmp = r6(s.releaseAmp);
    run.releaseT = r6(w.timeS - run.t0);
  }
  if (run && pushed) run.pushed = true;
  if (pushed) errF13(w, 'E03', 'RELEASE_PUSHED', 'WARN', { cms: r2(s.v * 100) });
  else rearmErrF13(w, 'E03');
  emitF13(w, 'MASS_RELEASED', 'INFO', { cm: r2(s.releaseAmp * 100) });
  return { ok: true };
}

/** El resorte sin pestillo se zafa del gancho: cae con la carga sobre la protección o el sensor (F13-E01). */
function slip(w: F13World, value?: number): F13DispatchResult {
  const s = w.spring;
  s.onHook = false;
  s.latched = false;
  s.fallen = true;
  s.held = false;
  s.x = 0;
  s.v = 0;
  s.sway = 0;
  s.swayV = 0;
  w.energy.spring0 = 0;
  w.energy.springLost = 0;
  errF13(w, 'E01', 'SPRING_SLIPPED', 'CRITICAL');
  bumpF13(w, 'massFell');
  if (w.sensor.guard === 'off' && !w.sensor.damaged) {
    w.sensor.damaged = true;
    emitF13(w, 'SENSOR_HIT', 'CRITICAL');
  }
  if (!w.safety.block) w.safety.block = { code: 'MASS_FELL', since: w.timeS };
  return { ok: false, code: 'SLIPPED', value };
}

// ─────────────────────────── Detector ───────────────────────────

function setJack(w: F13World, cm: number): F13DispatchResult {
  const s = w.sensor;
  // La protección o la placa no pueden subir hasta la masa: el gato se detiene antes (con la amplitud actual).
  const sp = w.spring;
  let maxJ = G.jack.max;
  const above = (j: number) => obstacleTopZ(j, s.guard, w.reference) + 0.5;
  const low = sp.hanger && sp.onHook && !sp.fallen ? massBottomZ(sp.held ? sp.x : xEqF13(w) + springAmpF13(w), sp.driftCm) : sp.onHook ? springBottomZ(sp.x, sp.driftCm) : 200;
  while (maxJ > 0 && above(maxJ) > low) maxJ = Math.max(0, maxJ - 0.5);
  const j = Math.round(clamp(cm, 0, maxJ) * 10) / 10;
  if (j === s.jackCm) return { ok: true, value: j };
  s.jackCm = j;
  s.settleUntil = r6(w.timeS + w.params.sensor.settleS);
  return { ok: true, value: j };
}

function setGuard(w: F13World, pos: GuardPos): F13DispatchResult {
  if (pos !== 'off' && pos !== 'ring' && pos !== 'beam') return { ok: false, code: 'UNKNOWN' };
  const s = w.sensor;
  if (s.guard === pos) return { ok: true };
  if (pos !== 'off') {
    const sp = w.spring;
    const top = obstacleTopZ(s.jackCm, pos, w.reference);
    if (sp.hanger && sp.onHook && !sp.fallen && massBottomZ(sp.x, sp.driftCm) < top + 0.5) return { ok: false, code: 'MASS_IN_WAY' };
    if (sp.fallen) return { ok: false, code: 'MASS_IN_WAY' };
  }
  s.guard = pos;
  if (pos !== 'beam') rearmErrF13(w, 'E05');
  emitF13(w, pos === 'ring' ? 'GUARD_RING' : pos === 'beam' ? 'GUARD_IN_BEAM' : 'GUARD_OFF', pos === 'off' ? 'INFO' : pos === 'beam' ? 'WARN' : 'INFO');
  return { ok: true };
}

function placeReference(w: F13World, pos: RefPos): F13DispatchResult {
  if (pos !== 'aside' && pos !== 'near' && pos !== 'far') return { ok: false, code: 'UNKNOWN' };
  if (w.reference === pos) return { ok: true };
  if (pos !== 'aside') {
    const sp = w.spring;
    const top = plateZ(w.sensor.jackCm, pos) + G.reference.plate + 0.6;
    if (sp.fallen) return { ok: false, code: 'MASS_IN_WAY' };
    const low = sp.hanger && sp.onHook ? massBottomZ(sp.held ? sp.x : xEqF13(w) + springAmpF13(w), sp.driftCm) : sp.onHook ? springBottomZ(sp.x, sp.driftCm) : 200;
    if (top + 0.5 > low) return { ok: false, code: 'MASS_IN_WAY' };
    if (top + 1 > G.reference.rodTop) return { ok: false, code: 'OUT_OF_RANGE' };
  }
  w.reference = pos;
  if (pos === 'aside') rearmErrF13(w, 'E25');
  emitF13(w, pos === 'aside' ? 'REFERENCE_ASIDE' : pos === 'near' ? 'REFERENCE_NEAR' : 'REFERENCE_FAR', 'INFO', { cm: pos === 'near' ? G.reference.near : pos === 'far' ? G.reference.far : 0 });
  return { ok: true };
}

function zeroSensor(w: F13World): F13DispatchResult {
  const s = w.sensor;
  if (!s.connected) return { ok: false, code: 'NOT_CONNECTED' };
  if (w.reference !== 'near') return { ok: false, code: 'NO_REFERENCE' };
  const unstable = w.timeS < s.settleUntil;
  // Cero sobre la placa a 0,25 m: el corrimiento propio (y el de un golpe) queda absorbido.
  const d = sensorTrueF13(w).d;
  const raw = (s.scale * d) / Math.cos(s.tiltDeg * DEG) + (s.damaged ? 0.02 : 0);
  s.offset = r6(G.reference.near / 100 - raw + (unstable ? 0.006 : 0));
  if (s.damaged) {
    s.damaged = false;
    s.offset = r6(s.offset + 0.02);
    rearmErrF13(w, 'E39');
    emitF13(w, 'SENSOR_REZEROED', 'INFO');
  }
  s.zeroed = !unstable;
  if (!unstable) {
    rearmErrF13(w, 'E21');
    flagF13(w, 'sensorZeroed');
  }
  emitF13(w, unstable ? 'ZEROED_UNSTABLE' : 'SENSOR_ZEROED', unstable ? 'WARN' : 'INFO');
  return { ok: true };
}

function calibrateSensor(w: F13World): F13DispatchResult {
  const s = w.sensor;
  if (!s.connected) return { ok: false, code: 'NOT_CONNECTED' };
  if (w.reference !== 'far') return { ok: false, code: 'NO_REFERENCE' };
  if (!s.zeroed) return { ok: false, code: 'NOT_ZEROED' };
  const unstable = w.timeS < s.settleUntil;
  // Segunda marca a 0,50 m: la pendiente entre las dos marcas fija la escala; el cero se recalcula con ella.
  const c = Math.cos(s.tiltDeg * DEG);
  const dn = G.reference.near / 100;
  const df = G.reference.far / 100;
  const shownN = (s.scale * dn) / c + s.offset;
  const shownF = (s.scale * df) / c + s.offset + (unstable ? 0.006 : 0);
  const k = (df - dn) / (shownF - shownN);
  s.scale = r6(s.scale * k);
  s.offset = r6(dn - (s.scale * dn) / c);
  s.calibrated = !unstable;
  if (!unstable) {
    rearmErrF13(w, 'E27');
    flagF13(w, 'sensorCalibrated');
  }
  emitF13(w, unstable ? 'CALIBRATED_UNSTABLE' : 'SENSOR_CALIBRATED', unstable ? 'WARN' : 'INFO');
  return { ok: true };
}

function startRecording(w: F13World): F13DispatchResult {
  if (w.recording !== null) return { ok: true, value: w.recording };
  const s = w.sensor;
  const id = (w.runOrder[w.runOrder.length - 1] ?? 0) + 1;
  const flags: string[] = [];
  if (!s.connected) flags.push('UNPLUGGED');
  if (s.rateHz < 25) flags.push('LOW_RATE');
  if (w.spring.vane) flags.push('DAMPED');
  const run: MotionRun = {
    id, t0: w.timeS, t1: w.timeS, rateHz: s.rateHz, rangeIdx: s.rangeIdx, disks: w.spring.disks, vane: w.spring.vane, massKg: r6(loadMassF13(w)),
    samples: [], flags, releaseAmp: null, releaseT: null, pushed: false, trial: w.trial, sub: 0,
  };
  // Si la masa ya oscila desde una suelta con empujón, el registro hereda esa condición inicial (F13-E03).
  if (springMovingF13(w) && !w.spring.held && Math.abs(w.spring.releaseV) > PUSH_V) run.pushed = true;
  w.runs[id] = run;
  w.runOrder.push(id);
  while (w.runOrder.length > MAX_RUNS) delete w.runs[w.runOrder.shift() as number];
  w.recording = id;
  takeSample(w, run);
  emitF13(w, 'RECORDING_STARTED', 'INFO', { run: id, hz: s.rateHz });
  return { ok: true, value: id };
}

function stopRecording(w: F13World): F13DispatchResult {
  const run = recordingF13(w);
  if (!run) return { ok: true };
  run.t1 = w.timeS;
  w.recording = null;
  emitF13(w, 'RECORDING_STOPPED', 'INFO', { run: run.id, n: run.samples.length });
  return { ok: true, value: run.id };
}

const RUN_FLAGS = ['CLIPPED', 'NEAR', 'FALSE_ECHO', 'OCCLUDED', 'TILTED', 'UNCALIBRATED', 'NO_ZERO', 'UNSTABLE', 'POST_IMPACT', 'DRIFT', 'NO_TARGET'];

function takeSample(w: F13World, run: MotionRun) {
  const view = sensorDisplayF13(w, true);
  for (const f of view.flags) if (RUN_FLAGS.includes(f) && !run.flags.includes(f)) run.flags.push(f);
  if (Math.abs(w.spring.sway) > 0.004 && !run.flags.includes('SWAY')) run.flags.push('SWAY');
  if (!Number.isFinite(view.d)) return;
  run.samples.push({ t: r6(w.timeS - run.t0), d: view.d });
  if (run.samples.length >= MAX_SAMPLES) {
    stopRecording(w);
    emitF13(w, 'RECORDING_FULL', 'WARN', { run: run.id });
  }
}

/** Crestas (máximos de la distancia mostrada) de un registro, después de la suelta. */
export function crestsF13(run: MotionRun): Array<{ t: number; d: number }> {
  const t0 = (run.releaseT ?? 0) + 0.05;
  const xs = run.samples.filter((s) => s.t >= t0);
  if (xs.length < 4) return [];
  const m = xs.reduce((a, s) => a + s.d, 0) / xs.length;
  let lo = Infinity;
  let hi = -Infinity;
  for (const s of xs) {
    lo = Math.min(lo, s.d);
    hi = Math.max(hi, s.d);
  }
  const band = Math.max(0.002, 0.05 * (hi - lo));
  if (hi - lo < 3 * band) return [];
  const out: Array<{ t: number; d: number }> = [];
  let state: 'low' | 'high' | 'none' = 'none';
  let best: { t: number; d: number } | null = null;
  for (const s of xs) {
    if (s.d > m + band) {
      if (state !== 'high') best = null;
      state = 'high';
      if (!best || s.d > best.d) best = { t: s.t, d: s.d };
    } else if (s.d < m - band) {
      // Una cresta cuenta cuando la señal volvió a bajar después de ella (no la del borde del registro).
      if (state === 'high' && best) out.push(best);
      state = 'low';
      best = null;
    }
  }
  return out;
}

// ─────────────────────────── Péndulo ───────────────────────────

function setLength(w: F13World, cm: number): F13DispatchResult {
  const pe = w.pendulum;
  const L = Math.round(clamp(cm, L_MIN_CM, L_MAX_CM) * 10) / 1000;
  if (Math.abs(L - pe.L) < 1e-9) return { ok: true, value: r2(L * 100) };
  const zc = G.pivot.z - (L * 100 + pe.driftCm);
  if (!gateClears(w.gate.z, zc, w.params.bobRcm)) return { ok: false, code: 'GATE_IN_PATH' };
  if (swingingF13(w) && !pe.held) {
    // Tirar del hilo con el balín oscilando: se conserva L²ω y se hace trabajo sobre el sistema (F13-E13).
    const k = (pe.L / L) ** 2;
    pe.omega *= k;
    pe.phiDot *= k;
    pe.lengthChanged = true;
    errF13(w, 'E13', 'LENGTH_CHANGED_SWINGING', 'WARN');
    w.energy.pend0 = 0;
  }
  pe.L = L;
  w.gate.blocks = [];
  w.trial++;
  emitF13(w, 'LENGTH_SET', 'INFO', { cm: r2(L * 100) });
  return { ok: true, value: r2(L * 100) };
}

function setGateHeight(w: F13World, cm: number): F13DispatchResult {
  const z = Math.round(clamp(cm, G.gate.zMin, G.gate.zMax) * 10) / 10;
  if (z === w.gate.z) return { ok: true, value: z };
  if (!gateClears(z, bobZF13(w), w.params.bobRcm)) return { ok: false, code: 'BOB_IN_PATH' };
  w.gate.z = z;
  w.gate.blocks = [];
  w.gate.blocked = false;
  return { ok: true, value: z };
}

function pullBob(w: F13World, angleDeg: number, lateralDeg: number): F13DispatchResult {
  const pe = w.pendulum;
  const misalign = w.scenarios.includes(SF13.MISALIGNED) ? 1.5 : 0;
  pe.held = true;
  pe.theta = clamp(angleDeg, -90, 90) * DEG;
  pe.phi = (clamp(lateralDeg, -LATERAL_MAX, LATERAL_MAX) + misalign) * DEG;
  pe.omega = 0;
  pe.phiDot = 0;
  return { ok: true, value: r2(pe.theta / DEG) };
}

function releaseBob(w: F13World, vDegS: number): F13DispatchResult {
  const pe = w.pendulum;
  if (!pe.held) return { ok: false, code: 'NOT_HELD' };
  pe.held = false;
  pe.omega = clamp(vDegS, -90, 90) * DEG;
  pe.releaseTheta = pe.theta;
  pe.releaseOmega = pe.omega;
  pe.releasePhi = pe.phi;
  pe.releaseT = w.timeS;
  pe.impact = false;
  pe.lengthChanged = false;
  w.gate.blocks = [];
  w.gate.blocked = false;
  w.trial++;
  w.energy.pend0 = pendulumEnergyF13(w);
  w.energy.pendLost = 0;
  rearmErrF13(w, 'E13');
  rearmErrF13(w, 'E39');
  if (Math.abs(pe.phi) < CONICAL) rearmErrF13(w, 'E11');
  emitF13(w, 'BOB_RELEASED', 'INFO', { deg: r2(pe.theta / DEG) });
  return { ok: true };
}

// ─────────────────────────── Balanza ───────────────────────────

function placeOnBalance(w: F13World, item: 'hanger' | 'disks' | null): F13DispatchResult {
  const b = w.balance;
  if (item !== null && item !== 'hanger' && item !== 'disks') return { ok: false, code: 'UNKNOWN' };
  if (b.item === item) return { ok: true };
  if (item === 'hanger' && w.spring.hanger) return { ok: false, code: 'ON_SPRING' };
  if (item === 'disks' && w.spring.disks > 0) return { ok: false, code: 'ON_SPRING' };
  if (item !== null && b.item !== null) return { ok: false, code: 'PAN_NOT_EMPTY' };
  b.item = item;
  emitF13(w, item ? 'BALANCE_LOADED' : 'BALANCE_CLEARED', 'INFO', { item: item ?? '—' });
  return { ok: true };
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF13['kind'], string> = { distance: 'd', crest: 'c', period: 'p', angle: 'a', length: 'l', mass: 'm' };

function addReading(w: F13World, r: Omit<ReadingF13, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number }): ReadingF13 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF13 = { ...r, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const quant = quantizeReading;

const FLAG_ERR: Record<string, [string, string]> = {
  MOVING: ['E02', 'READ_WHILE_MOVING'],
  PUSHED: ['E03', 'RELEASE_PUSHED'],
  NEAR: ['E04', 'SENSOR_TOO_CLOSE'],
  FALSE_ECHO: ['E05', 'GUARD_IN_BEAM'],
  JOLT: ['E06', 'LOAD_CHANGED_MOVING'],
  CONICAL: ['E11', 'CONICAL_SWING'],
  LENGTH_CHANGED: ['E13', 'LENGTH_CHANGED_SWINGING'],
  SWAY: ['E17', 'ECCENTRIC_SWAY'],
  NO_ZERO: ['E21', 'NOT_ZEROED'],
  CLIPPED: ['E22', 'SENSOR_SATURATED'],
  UNPLUGGED: ['E23', 'NO_SIGNAL'],
  LOW_RATE: ['E24', 'LOW_RATE'],
  OCCLUDED: ['E25', 'BEAM_OCCLUDED'],
  TILTED: ['E26', 'SENSOR_TILTED'],
  UNCALIBRATED: ['E27', 'SENSOR_UNCALIBRATED'],
  DRIFT: ['E28', 'STAND_DRIFT'],
  PARALLAX: ['E29', 'SCALE_PARALLAX'],
  UNSTABLE: ['E30', 'READ_BEFORE_STABLE'],
  CONFIG_CHANGED: ['E32', 'CONFIG_DURING_RUN'],
  POST_IMPACT: ['E39', 'READ_AFTER_IMPACT'],
};
export const FLAG_ERR_F13 = FLAG_ERR;

const raiseFlags = (w: F13World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF13(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF13(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

function setupOf(w: F13World, run = 0): F13Setup {
  return {
    disks: w.spring.disks, vane: w.spring.vane, rateHz: w.sensor.rateHz, range: rangeMF13(w), run, L: w.pendulum.L,
    trueM: r6(loadMassF13(w)), trueXeq: r6(xEqF13(w)), trueAmpDeg: r2(pendulumAmpF13(w) / DEG),
  };
}

function readEquilibrium(w: F13World): F13DispatchResult {
  const p = w.params;
  // El registrador promedia 1 s de muestras: el ruido baja con √(muestras).
  const view = sensorDisplayF13(w, true, w.spring.x, 1 / Math.sqrt(Math.max(1, w.sensor.rateHz)));
  const flags = view.flags.filter((f) => f !== 'NO_TARGET' || !w.spring.hanger);
  if (springMovingF13(w)) flags.push('MOVING');
  if (Math.abs(w.spring.sway) > 0.004) flags.push('SWAY');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'sensor01');
  const truth = sensorTrueF13(w, xEqF13(w)).d;
  const r = addReading(w, {
    kind: 'distance', instrumentId: 'sensor01', value: view.d, unit: 'm', resolution: p.sensor.resM, uncertainty: p.uB.sensorM, sourceObjectIds: ['sensor01', 'logger01', 'hanger01'],
    qualityFlags: qf, trueValue: truth, target: 'eq', disks: w.spring.disks, vane: w.spring.vane, aux: null, setup: setupOf(w),
  });
  emitF13(w, 'EQUILIBRIUM_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { m: view.d });
  return { ok: true, id: r.id, value: view.d };
}

function readCrest(w: F13World, n: number, runId?: number): F13DispatchResult {
  const id = runId ?? w.runOrder[w.runOrder.length - 1];
  const run = id !== undefined ? w.runs[id] : undefined;
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  const flags = [...run.flags];
  if (run.pushed) flags.push('PUSHED');
  if (flags.includes('UNPLUGGED')) {
    const qf = [...new Set(flags)];
    raiseFlags(w, qf, 'logger01');
    const r = addReading(w, {
      kind: 'crest', instrumentId: 'logger01', value: NaN, unit: 's', resolution: 1 / run.rateHz, uncertainty: 1 / run.rateHz / Math.sqrt(12), sourceObjectIds: ['logger01'],
      qualityFlags: qf, trueValue: 0, target: 'crest', index: n, aux: null, run: run.id, disks: run.disks, vane: run.vane, setup: setupOf(w, run.id),
    });
    return { ok: true, id: r.id, value: NaN };
  }
  const cr = crestsF13(run);
  if (n < 1 || n > cr.length) return { ok: false, code: 'NO_CREST', value: cr.length };
  const c = cr[n - 1];
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'logger01');
  const r = addReading(w, {
    kind: 'crest', instrumentId: 'logger01', value: c.t, unit: 's', resolution: 1 / run.rateHz, uncertainty: 1 / run.rateHz / Math.sqrt(12), sourceObjectIds: ['logger01', 'sensor01'],
    qualityFlags: qf, trueValue: c.t, target: 'crest', index: n, aux: c.d, run: run.id, disks: run.disks, vane: run.vane,
    setup: { ...setupOf(w, run.id), disks: run.disks, vane: run.vane, rateHz: run.rateHz, trueM: run.massKg },
  });
  emitF13(w, 'CREST_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { n, s: c.t });
  return { ok: true, id: r.id, value: c.t };
}

function readGatePeriod(w: F13World): F13DispatchResult {
  const p = w.params;
  const g = w.gate;
  const pe = w.pendulum;
  const flags: string[] = [];
  if (!g.connected) flags.push('UNPLUGGED');
  else if (g.blocks.length < 3) return { ok: false, code: 'NO_PERIOD', value: g.blocks.length };
  if (Math.abs(pe.releasePhi) >= CONICAL) flags.push('CONICAL');
  if (pe.lengthChanged) flags.push('LENGTH_CHANGED');
  if (pe.impact) flags.push('POST_IMPACT');
  if (pe.driftCm > 0.05 && !w.secured.pendulum) flags.push('DRIFT');
  const n = g.blocks.length;
  const T = g.connected ? quant(g.blocks[n - 1] - g.blocks[n - 3], p.gateResS) : NaN;
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'gate01');
  const Le = pe.L + pe.driftCm / 100;
  const amp = pendulumAmpF13(w);
  const r = addReading(w, {
    kind: 'period', instrumentId: 'gate01', value: T, unit: 's', resolution: p.gateResS, uncertainty: p.uB.gateS, sourceObjectIds: ['gate01', 'bob01'], qualityFlags: qf,
    trueValue: exactPeriod(Le, p.g, amp), target: 'gate', L: pe.L, aux: null, setup: setupOf(w),
  });
  emitF13(w, 'PERIOD_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { s: T });
  return { ok: true, id: r.id, value: T };
}

/** Periodo exacto del péndulo (s) por la media aritmético-geométrica (solo docente). */
function exactPeriod(L: number, g: number, amp: number): number {
  const k = Math.sin(Math.abs(amp) / 2);
  let a = 1;
  let b = Math.sqrt(Math.max(0, 1 - k * k));
  for (let i = 0; i < 30 && Math.abs(a - b) > 1e-15; i++) {
    const an = (a + b) / 2;
    b = Math.sqrt(a * b);
    a = an;
  }
  return (2 * Math.PI * Math.sqrt(L / g)) / a;
}

function readAngle(w: F13World, viewDeg: number): F13DispatchResult {
  const p = w.params;
  const pe = w.pendulum;
  const flags: string[] = [];
  if (!pe.held && swingingF13(w)) flags.push('MOVING');
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 8) {
    // El hilo va 1,4 cm delante del transportador: mirado de costado se proyecta sobre otra marca.
    flags.push('PARALLAX');
    shift = Math.atan((p.protractorGapCm * Math.tan(view * DEG)) / p.protractorRcm) / DEG;
  }
  const deg = pe.theta / DEG;
  const value = quant(deg + shift, p.protractorResDeg);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'protractor01');
  const r = addReading(w, {
    kind: 'angle', instrumentId: 'protractor01', value, unit: '°', resolution: p.protractorResDeg, uncertainty: p.uB.protractorDeg, sourceObjectIds: ['protractor01', 'bob01'],
    qualityFlags: qf, trueValue: deg, target: 'release', L: pe.L, aux: null, setup: setupOf(w),
  });
  emitF13(w, 'ANGLE_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { deg: value });
  return { ok: true, id: r.id, value };
}

function readScale(w: F13World, target: 'top' | 'bottom', viewDeg: number): F13DispatchResult {
  if (target !== 'top' && target !== 'bottom') return { ok: false, code: 'UNKNOWN' };
  const p = w.params;
  const pe = w.pendulum;
  const flags: string[] = [];
  if (swingingF13(w)) flags.push('MOVING');
  if (pe.driftCm > 0.05 && !w.secured.pendulum) flags.push('DRIFT');
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 2) {
    // La regla está 18 cm detrás del hilo: la visual oblicua corta la regla en otra marca.
    flags.push('PARALLAX');
    shift = p.scaleGapCm * Math.tan(view * DEG);
  }
  const cm = pe.L * 100 + pe.driftCm + (target === 'top' ? -p.bobRcm : p.bobRcm);
  const value = quant(cm + shift, p.scaleResCm);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'scale01');
  const r = addReading(w, {
    kind: 'length', instrumentId: 'scale01', value, unit: 'cm', resolution: p.scaleResCm, uncertainty: p.uB.scaleCm, sourceObjectIds: ['scale01', 'bob01'],
    qualityFlags: qf, trueValue: cm, target, L: pe.L, aux: null, setup: setupOf(w),
  });
  emitF13(w, 'SCALE_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { cm: value });
  return { ok: true, id: r.id, value };
}

function readBalance(w: F13World): F13DispatchResult {
  const p = w.params;
  const b = w.balance;
  const flags: string[] = [];
  if (!b.tared) flags.push('NO_ZERO');
  const kg = b.item === 'hanger' ? p.hangerKg : b.item === 'disks' ? p.diskKg.slice(0, 4).reduce((s, m) => s + m, 0) : 0;
  const g = kg * 1000;
  const shown = quant(g + b.offsetG + gaussF13(w) * p.balance.resG * 0.3 * p.noiseFactor, p.balance.resG);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'balance01');
  const r = addReading(w, {
    kind: 'mass', instrumentId: 'balance01', value: shown, unit: 'g', resolution: p.balance.resG, uncertainty: p.uB.balanceG, sourceObjectIds: ['balance01'],
    qualityFlags: qf, trueValue: g, target: b.item ?? 'empty', aux: null, setup: setupOf(w),
  });
  emitF13(w, 'BALANCE_READ', qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO', { g: shown });
  return { ok: true, id: r.id, value: shown };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F13World): F13DispatchResult {
  if (springMovingF13(w) || (swingingF13(w) && pendulumAmpF13(w) > 0.004)) {
    // Cerrar con algo oscilando (F13-E20): al desmontar, la masa golpea el soporte o el balín la fotopuerta.
    errF13(w, 'E20', 'CLOSE_MOVING', 'WARN');
    return { ok: false, code: 'MOVING' };
  }
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (w.reference !== 'aside') return { ok: false, code: 'REFERENCE_IN_BEAM' };
  rearmErrF13(w, 'E20');
  flagF13(w, 'stationClosed');
  emitF13(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F13World): F13DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (w.spring.fallen) return { ok: false, code: 'SECURE_FIRST' };
  w.safety.block = null;
  emitF13(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

function stepSpring(w: F13World, h: number) {
  const s = w.spring;
  const p = w.params;
  if (!s.onHook || s.fallen) {
    s.x = 0;
    s.v = 0;
    return;
  }
  if (!s.hanger) {
    s.x = restX(w);
    s.v = 0;
    return;
  }
  if (s.held) {
    s.v = 0;
    return;
  }
  const m = effMassF13(w);
  const eq = xEqF13(w);
  const b = p.bAir + (s.vane ? p.bVane : 0);
  const k = p.k;
  const acc = (x: number, v: number) => (-k * (x - eq) - b * v) / m;
  const x0 = s.x;
  const v0 = s.v;
  const k1x = v0;
  const k1v = acc(x0, v0);
  const k2x = v0 + 0.5 * h * k1v;
  const k2v = acc(x0 + 0.5 * h * k1x, v0 + 0.5 * h * k1v);
  const k3x = v0 + 0.5 * h * k2v;
  const k3v = acc(x0 + 0.5 * h * k2x, v0 + 0.5 * h * k2v);
  const k4x = v0 + h * k3v;
  const k4v = acc(x0 + h * k3x, v0 + h * k3v);
  s.x = x0 + (h / 6) * (k1x + 2 * k2x + 2 * k3x + k4x);
  s.v = v0 + (h / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
  // Disipación ∫ b v² dt con la misma cuadratura de RK4 (las velocidades de cada etapa).
  w.energy.springLost += (h / 6) * b * (k1x * k1x + 2 * k2x * k2x + 2 * k3x * k3x + k4x * k4x);
  // Nada atraviesa lo que hay debajo: la base del portamasas rebota sobre la protección o la placa.
  const lim = (G.hookZ - s.driftCm - G.L0 - G.hangerLen - obstacleZF13(w)) / 100;
  if (s.x > lim) {
    s.x = lim;
    if (s.v > 0) s.v = -0.3 * s.v;
    w.energy.spring0 = 0;
    const run = recordingF13(w);
    if (run && !run.flags.includes('POST_IMPACT')) run.flags.push('POST_IMPACT');
    if (!w.evidence['latch:massHit']) {
      w.evidence['latch:massHit'] = 1;
      emitF13(w, 'MASS_HIT_BELOW', 'WARN');
    }
  } else if (s.x < lim - 0.01) w.evidence['latch:massHit'] = 0;
  // Balanceo lateral de la carga excéntrica (péndulo de largo resorte + portamasas), amortiguado.
  if (s.sway !== 0 || s.swayV !== 0) {
    const Ls = (G.L0 + s.x * 100 + G.hangerLen) / 100;
    const a = -(p.g / Ls) * Math.sin(s.sway) - 0.15 * s.swayV;
    s.swayV += a * h;
    s.sway += s.swayV * h;
    if (Math.abs(s.sway) < 1e-5 && Math.abs(s.swayV) < 1e-4) {
      s.sway = 0;
      s.swayV = 0;
    }
  }
  // Pestillo abierto con carga y oscilación: el resorte se zafa (F13-E01).
  if (!s.latched && loadMassF13(w) >= 0.099 && (Math.abs(s.x - eq) > 0.03 || Math.abs(s.v) > 0.3)) {
    slip(w);
    return;
  }
  // Base sin asegurar: la reacción la hace deslizar y el gancho baja (F13-E28).
  if (!w.secured.spring && Math.abs(s.v) > 0.02 && s.driftCm < p.driftMaxCm) {
    s.driftCm = Math.min(p.driftMaxCm, s.driftCm + 0.5 * Math.abs(s.v) * h);
    if (s.driftCm > 0.05 && !w.evidence['latch:standDrift']) {
      w.evidence['latch:standDrift'] = 1;
      emitF13(w, 'STAND_DRIFTING', 'WARN', { stand: 'spring' });
    }
  }
}

function stepPendulum(w: F13World, h: number, t: number) {
  const pe = w.pendulum;
  const p = w.params;
  const g = w.gate;
  if (pe.held) {
    pe.omega = 0;
    pe.phiDot = 0;
    g.lastX = (pe.L * 100 + pe.driftCm) * Math.sin(pe.theta) * Math.cos(pe.phi);
    return;
  }
  const L = pe.L + pe.driftCm / 100;
  const c = p.cPend;
  const acc = (th: number, om: number) => -(p.g / L) * Math.sin(th) - c * om;
  /** Un paso RK4; el tercer valor es ∫ ω² dt con la misma cuadratura (para la disipación). */
  const rk = (th: number, om: number): [number, number, number] => {
    const k1t = om;
    const k1o = acc(th, om);
    const k2t = om + 0.5 * h * k1o;
    const k2o = acc(th + 0.5 * h * k1t, om + 0.5 * h * k1o);
    const k3t = om + 0.5 * h * k2o;
    const k3o = acc(th + 0.5 * h * k2t, om + 0.5 * h * k2o);
    const k4t = om + h * k3o;
    const k4o = acc(th + h * k3t, om + h * k3o);
    return [th + (h / 6) * (k1t + 2 * k2t + 2 * k3t + k4t), om + (h / 6) * (k1o + 2 * k2o + 2 * k3o + k4o), (h / 6) * (k1t * k1t + 2 * k2t * k2t + 2 * k3t * k3t + k4t * k4t)];
  };
  const a = rk(pe.theta, pe.omega);
  const b = rk(pe.phi, pe.phiDot);
  [pe.theta, pe.omega] = a;
  [pe.phi, pe.phiDot] = b;
  w.energy.pendLost += c * p.bobKg * L * L * (a[2] + b[2]);
  if (Math.abs(pe.theta) < 1e-7 && Math.abs(pe.omega) < 1e-6) {
    pe.theta = 0;
    pe.omega = 0;
  }
  if (Math.abs(pe.phi) < 1e-7 && Math.abs(pe.phiDot) < 1e-6) {
    pe.phi = 0;
    pe.phiDot = 0;
  }
  const Lc = L * 100;
  const xb = Lc * Math.sin(pe.theta) * Math.cos(pe.phi);
  const yb = Lc * Math.sin(pe.phi);
  const zc = G.pivot.z - Lc * Math.cos(pe.theta) * Math.cos(pe.phi);
  const r = p.bobRcm;
  const Gt = G.gate;
  // Brazos de la U: si el balín pasa entre ellos desviado de lado, golpea uno (F13-E39).
  const inArms = Math.abs(xb) < Gt.len / 2 + r && zc + r > g.z - Gt.down && zc - r < g.z + Gt.up;
  if (inArms && Math.abs(yb) > Gt.halfGap - r && Math.abs(yb) < Gt.halfGap + Gt.arm + r) {
    const lim = Math.asin((Gt.halfGap - r - 0.01) / Lc);
    pe.phi = Math.sign(pe.phi) * Math.min(Math.abs(pe.phi), lim);
    pe.phiDot = -0.5 * pe.phiDot;
    pe.omega *= 0.6;
    w.energy.pend0 = 0;
    if (!pe.impact) {
      pe.impact = true;
      bumpF13(w, 'gateHit');
      emitF13(w, 'BOB_HIT_GATE', 'WARN');
    }
  }
  // Haz de la fotopuerta: registra el comienzo de cada interrupción, interpolado dentro del subpaso.
  const ch = chordHalf(g.z, zc, r);
  const inside = g.connected && ch > 0 && Math.abs(yb) < r && Math.abs(xb) < ch;
  const x0 = g.lastX;
  const crossed = g.connected && ch > 0 && Math.abs(yb) < r && !g.blocked && (inside || (Math.sign(x0) !== Math.sign(xb) && Math.abs(x0) > ch && Math.abs(xb) > ch));
  if (crossed) {
    const dx = Math.abs(x0 - xb);
    const frac = dx > 1e-12 ? clamp((Math.abs(x0) - ch) / dx, 0, 1) : 1;
    g.blocks.push(r6(t + frac * h));
    if (g.blocks.length > 64) g.blocks.splice(0, g.blocks.length - 64);
  }
  g.blocked = inside;
  g.lastX = xb;
  // Soporte sin asegurar: el pivote cede con la oscilación (F13-E28).
  if (!w.secured.pendulum && Math.abs(pe.omega) > 0.1 && pe.driftCm < p.driftMaxCm) {
    pe.driftCm = Math.min(p.driftMaxCm, pe.driftCm + 0.08 * Math.abs(pe.omega) * h);
    if (pe.driftCm > 0.05 && !w.evidence['latch:pstandDrift']) {
      w.evidence['latch:pstandDrift'] = 1;
      emitF13(w, 'STAND_DRIFTING', 'WARN', { stand: 'pendulum' });
    }
  }
}

export function stepF13World(w: F13World): void {
  const dt = w.params.dtS;
  const n = Math.max(1, w.params.subSteps);
  const hh = dt / n;
  const tStart = w.timeS;
  w.tick++;
  for (let i = 0; i < n; i++) {
    const t = tStart + i * hh;
    stepSpring(w, hh);
    stepPendulum(w, hh, t);
    const run = recordingF13(w);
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
}

export function runF13For(w: F13World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF13World(w);
}

export function f13Summary(w: F13World) {
  return {
    x: r4(w.spring.x),
    v: r4(w.spring.v),
    theta: r2(w.pendulum.theta / DEG),
    L: w.pendulum.L,
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

/** Energía mecánica actual más lo disipado, frente a la entregada al soltar (J): resorte y péndulo. */
export function energyBalanceF13(w: F13World): { spring: number; pendulum: number } {
  const e = w.energy;
  return {
    spring: e.spring0 > 0 ? springEnergyF13(w) + e.springLost - e.spring0 : 0,
    pendulum: e.pend0 > 0 ? pendulumEnergyF13(w) + e.pendLost - e.pend0 : 0,
  };
}

export { bobCenter };
