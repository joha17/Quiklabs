/**
 * Mundo de F24 — generador eléctrico de espira giratoria. Paso lógico fijo de 0,05 s (§6) con 200 subpasos
 * deterministas de 0,25 ms para el rotor y el circuito (la fem a 7,5 Hz tiene un período de 133 ms: nunca se integra un
 * ciclo con Euler de 0,05 s). La escena solo dibuja este estado y envía hechos del gesto.
 *
 * - Rotor (§3): J·dω/dt = τ_mano + τ_em − b·ω − τ_seco (rodamientos, escobillas y freno, con adherencia en ω = 0).
 *   La mano agarra la manivela y la lleva a la rapidez que informa el gesto con un agarre de rigidez y par máximo
 *   finitos (una carga más pesada la frena un poco: ω cae). El pasador bloquea el rotor.
 * - Flujo y fem: Φ = s·N·B·A·cos θ y ε = s·N·B·A·ω·sin θ (s = ±1 según la polaridad de los imanes). El circuito es
 *   resistivo (bobina + dos escobillas + carga): i = ε/R_total; en bornes v = i·R_carga, o v = ε con la carga abierta
 *   (voltímetro de alta impedancia). La inductancia del bobinado (≈ 1 mH, τ_L ≈ 0,2 ms ≪ 133 ms) se desprecia
 *   (decisión F24-4).
 * - Par electromagnético: τ_em = −s·N·B·A·i·sin θ, de modo que τ_em·ω = −ε·i: la potencia eléctrica sale del eje.
 * - Libro de energía exacto por subpaso (`conservation.ts`); protección térmica de las escobillas (I²t sobre umbral).
 * - Instrumentos: voltímetro de verdadero valor eficaz (ventana de 1 s), tacómetro óptico (ventana de 0,5 s),
 *   torquímetro en el eje (cero), pinza de corriente orientable y analizador de cuatro canales con disparo por el
 *   índice del rotor (θ = 0), rangos, tasa y rotor declarado para el término de inercia.
 */
import type { F24Command, F24DispatchResult, PpeItem } from './commands';
import type { F24Object, F24Params, F24Setup, F24World, ReadingF24, ScopeRun, TurnsN } from './types';
import { hashRandom, rand } from '../core/rng';
import { bumpF24, emitF24, errF24, flagF24, gaussF24, rearmErrF24 } from './events';
import { conservedTotalsF24, energyResidualF24, kineticF24, totalMassF24 } from './conservation';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF24, latchF24, rearmF24, bumpF24, flagF24, errF24 } from './events';
export { conservedTotalsF24, energyResidualF24, kineticF24, totalMassF24 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const TWO_PI = 2 * Math.PI;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

/** |ω| (rad/s) bajo el cual el rotor se considera detenido y sobre el cual se considera girando. */
const STOPPED = 0.1;
const SPINNING = 2;
/** Registros guardados. */
const MAX_RUNS = 8;
/** Largo del historial por paso lógico (pasos). */
const HIST = 40;
/** Capturas: espera máxima del índice (s). */
const INDEX_WAIT = 0.6;

/** Escenarios docentes (§10). */
export const SF24 = {
  NOMINAL: 'F24-S01_nominal',
  ZERO_OFFSET: 'F24-S02_zero_offset',
  LOW_RANGE: 'F24-S03_low_range',
  WORN_BRUSHES: 'F24-S04_worn_brushes',
  PROBE_DELAY: 'F24-S05_probe_delay',
  PROBE_INVERTED: 'F24-S06_probe_inverted',
  MISALIGNED: 'F24-S07_misaligned',
  HEAVY_ROTOR: 'F24-S08_heavy_rotor',
  IDEAL: 'F24-S09_ideal',
  LOSSY: 'F24-S10_lossy',
  RESUMED: 'F24-S11_resumed',
  UNCERTIFIED: 'F24-S12_uncertified_tacho',
} as const;

export interface F24WorldSpec {
  objects: F24Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

const zeros = (n: number) => Array.from({ length: n }, () => 0);

/** Momento de inercia total reflejado al eje del rotor con el cartucho `n` (kg·m²). */
export const inertiaF24 = (p: F24Params, n: TurnsN, heavy = false) => r6((p.jRotor[String(n)] ?? p.jRotor['100']) + p.jCrank + (heavy ? 3e-4 : 0));

export function createF24World(spec: F24WorldSpec, seed: number, params: F24Params): F24World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F24Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  let p: F24Params = structuredClone(params);
  if (has(SF24.IDEAL)) {
    p = { ...p, frictionC: 0.0008, frictionB: 2e-6, brushFriction: 0.0004, rBrush: 0.02, bSpread: 0, noiseFactor: 0, handJitter: 0, torque: { offset: 0 } };
  }
  if (has(SF24.LOSSY)) p = { ...p, frictionC: p.frictionC * 2, frictionB: p.frictionB * 3, brushFriction: p.brushFriction * 2 };
  if (has(SF24.PROBE_DELAY)) p = { ...p, scope: { ...p.scope, iDelayS: 0.003 } };
  const realistic = p.scientificMode === 'REALISTIC';
  const bTrue = {
    narrow: realistic ? r6(p.bNarrow * (1 + 2 * p.bSpread * h('bN'))) : p.bNarrow,
    wide: realistic ? r6(p.bWide * (1 + 2 * p.bSpread * h('bW'))) : p.bWide,
  };
  const n: TurnsN = 100;
  const resumed = has(SF24.RESUMED);
  const w: F24World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    rotor: { n, nEff: n, theta: 0, omega: 0, crank: 0, J: inertiaF24(p, n, has(SF24.HEAVY_ROTOR)), rCoil: r6(n * p.rPerTurn) },
    bTrue,
    magnets: { gapWide: false, flipped: has(SF24.MISALIGNED) },
    guard: { closed: !resumed, latched: false },
    pinIn: true,
    brake: 0,
    hand: { grip: false, rps: 0, changedT: -10, jitterPh: r6((h('jit') + 0.5) * TWO_PI) },
    circuit: {
      brushes: resumed ? 'up' : 'down', rBrush: has(SF24.WORN_BRUSHES) ? 0.5 : p.rBrush, tripped: false, heat: 0, loadWired: false, loadOn: false, loadIdx: 0,
      clamped: false, looseOpen: false, i: 0, v: 0, emf: 0,
    },
    voltmeter: { on: false, leads: false, mode: 'AC', rangeIdx: has(SF24.LOW_RANGE) ? 0 : 1, rangeChangedT: -10 },
    probe: { clamped: false, dir: has(SF24.PROBE_INVERTED) ? -1 : 1 },
    tacho: { on: false, scale: has(SF24.UNCERTIFIED) ? 1.03 : 1 },
    torque: { zeroed: false, offset: has(SF24.ZERO_OFFSET) ? 0.012 : r6(p.torque.offset * (realistic ? 1 + h('tq') : 1)) },
    scope: { on: false, rateHz: p.scope.rates[1] ?? 1000, vRangeIdx: has(SF24.LOW_RANGE) ? 0 : 1, rotorN: 100 },
    rack: { 50: true, 200: true },
    damage: {},
    hist: { v2: zeros(HIST), v1: zeros(HIST), w: zeros(HIST) },
    recording: null, runs: {}, runOrder: [],
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { e0: 0, hand: 0, friction: 0, brake: 0, coil: 0, brush: 0, load: 0 },
    initialTotals: { massKg: 0 },
  };
  w.initialTotals = { massKg: totalMassF24(w) };
  return w;
}

// ─────────────────────────── Consultas ───────────────────────────

/** Campo verdadero del entrehierro (T) y polaridad de los imanes. */
export const fieldF24 = (w: F24World) => (w.magnets.gapWide ? w.bTrue.wide : w.bTrue.narrow);
const polarity = (w: F24World) => (w.magnets.flipped ? -1 : 1);

/** N·B·A verdadero (Wb) con las vueltas efectivas del cartucho montado. */
export const kF24 = (w: F24World) => w.rotor.nEff * fieldF24(w) * w.params.areaM2;

/** Resistencia de la carga conectada (Ω) o null si el circuito de salida está abierto. */
export function loadOhmF24(w: F24World): number | null {
  const c = w.circuit;
  if (!c.loadWired || !c.loadOn) return null;
  return w.params.loads[c.loadIdx] ?? null;
}

/** El circuito de salida está cerrado (escobillas apoyadas, protección armada, carga conectada y sin contacto suelto). */
export function circuitClosedF24(w: F24World): boolean {
  const c = w.circuit;
  return c.brushes === 'down' && !c.tripped && !c.looseOpen && loadOhmF24(w) !== null;
}

/** Resistencia interna (bobina y dos escobillas) y total del circuito (Ω; Infinity abierto). */
export const rInternalF24 = (w: F24World) => w.rotor.rCoil + 2 * w.circuit.rBrush;
export const rTotalF24 = (w: F24World) => (circuitClosedF24(w) ? rInternalF24(w) + (loadOhmF24(w) as number) : Infinity);

export const spinningF24 = (w: F24World) => Math.abs(w.rotor.omega) > SPINNING;
export const stoppedF24 = (w: F24World) => Math.abs(w.rotor.omega) < STOPPED;
export const recordingF24 = (w: F24World) => (w.recording !== null ? w.runs[w.recording] ?? null : null);

/** Rapidez objetivo de la mano en el eje del rotor (rad/s) en el instante `t`. */
function handTarget(w: F24World, t: number): number {
  const hd = w.hand;
  const base = TWO_PI * hd.rps * w.params.gear;
  return base * (1 + w.params.handJitter * Math.sin(TWO_PI * 0.7 * t + hd.jitterPh));
}

/** La mano puede llevar la manivela (agarre, cárter cerrado y trabado, sin pasador). */
const handDrives = (w: F24World) => w.hand.grip && !w.pinIn && w.guard.closed && w.guard.latched && !w.safety.block;

/** Media de las últimas `n` entradas de un historial. */
function histMean(a: number[], n: number): number {
  const k = Math.max(1, Math.min(a.length, n));
  let s = 0;
  for (let i = a.length - k; i < a.length; i++) s += a[i];
  return s / k;
}

const histSpan = (w: F24World, s: number) => Math.max(1, Math.round(s / w.params.dtS));

/** Lo que muestra el voltímetro (V; NaN apagado; Infinity fuera de rango). */
export function voltmeterDisplayF24(w: F24World): number {
  const vm = w.voltmeter;
  const p = w.params;
  if (!vm.on) return NaN;
  if (!vm.leads) return 0;
  const n = histSpan(w, p.voltmeter.windowS);
  const v = vm.mode === 'AC' ? Math.sqrt(Math.max(0, histMean(w.hist.v2, n))) : histMean(w.hist.v1, n);
  const R = p.voltmeter.ranges[vm.rangeIdx] ?? p.voltmeter.ranges[1];
  if (Math.abs(v) > R * 1.0) return Infinity;
  return quantizeReading(v, R * p.voltmeter.resRel);
}

/** Lo que muestra el tacómetro (rpm; NaN apagado). */
export function tachoDisplayF24(w: F24World): number {
  if (!w.tacho.on) return NaN;
  const n = histSpan(w, w.params.tacho.windowS);
  return quantizeReading(Math.abs(histMean(w.hist.w, n)) * (60 / TWO_PI) * w.tacho.scale, w.params.tacho.resRpm);
}

/** Par que muestra el torquímetro (N·m) en vivo. */
export function torqueDisplayF24(w: F24World): number {
  return quantizeReading(lastHandTorque(w) + (w.torque.zeroed ? 0 : w.torque.offset), w.params.scope.tauRes * 10);
}

let handTorqueCache = new WeakMap<F24World, number>();
const lastHandTorque = (w: F24World) => handTorqueCache.get(w) ?? 0;

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F24Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F24Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'gripCrank', 'setBrake', 'setGuard', 'latchGuard', 'loadSwitch', 'voltmeterPower', 'scopePower', 'tachoPower',
]);
/** Comandos que cambian la configuración del analizador o del circuito (F24-E07 si hay una captura en curso). */
const CONFIG = new Set<F24Command['type']>(['setRate', 'setVRange', 'setRotorSetting', 'setLoad', 'loadSwitch', 'flipProbe', 'clampProbe', 'zeroTorque', 'setBrushes', 'setGap', 'flipMagnets']);

export function dispatchF24(w: F24World, cmd: F24Command): F24DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  const before = w.configVersion;
  const snap = configSnap(w);
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type) && configSnap(w) !== snap) {
    if (w.configVersion === before) w.configVersion++;
    markRun(w, 'CONFIG_CHANGED', 'E07', 'CONFIG_DURING_RUN', { cmd: cmd.type });
  }
  return res;
}

const configSnap = (w: F24World) => {
  const s = w.scope;
  const c = w.circuit;
  return `${s.rateHz}|${s.vRangeIdx}|${s.rotorN}|${c.loadIdx}|${c.loadOn}|${c.brushes}|${w.probe.dir}|${w.probe.clamped}|${w.torque.zeroed}|${w.magnets.gapWide}|${w.magnets.flipped}`;
};

/** Marca la captura en curso (una vez) y cuenta el error de técnica. */
function markRun(w: F24World, flag: string, code: string, event: string, params?: Record<string, number | string>) {
  const run = recordingF24(w);
  if (!run) return;
  if (!run.flags.includes(flag)) run.flags.push(flag);
  errF24(w, code, event, 'WARN', params);
}

function route(w: F24World, cmd: F24Command): F24DispatchResult {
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
    // A — cárter, pasador y freno
    case 'setGuard':
      return setGuard(w, !!cmd.closed);
    case 'latchGuard': {
      const on = !!cmd.on;
      if (w.guard.latched === on) return { ok: true };
      if (on && !w.guard.closed) return { ok: false, code: 'GUARD_OPEN' };
      w.guard.latched = on;
      if (on) rearmErrF24(w, 'E31');
      emitF24(w, on ? 'GUARD_LATCHED' : 'GUARD_UNLATCHED', 'INFO');
      return { ok: true };
    }
    case 'setPin':
      return setPin(w, !!cmd.on);
    case 'setBrake': {
      const lv = Math.round(clamp(cmd.level, 0, 1) * 20) / 20;
      if (lv === w.brake) return { ok: true, value: lv };
      w.brake = lv;
      return { ok: true, value: lv };
    }
    // B — rotor e imanes
    case 'swapRotor':
      return swapRotor(w, cmd.n === 50 || cmd.n === 200 ? cmd.n : 100);
    case 'dropObject':
      return dropObject(w, String(cmd.id), num(cmd.heightCm), num(cmd.speedCmS), cmd.seat);
    case 'forceFixed': {
      const o = w.objects[String(cmd.id)];
      if (!o) return { ok: false, code: 'NO_OBJECT' };
      errF24(w, 'E14', 'FORCED_FIXED', 'WARN', { target: o.id });
      return { ok: false, code: 'FIXED' };
    }
    case 'setGap':
      return magnetsWork(w, () => {
        if (w.magnets.gapWide === !!cmd.wide) return false;
        w.magnets.gapWide = !!cmd.wide;
        emitF24(w, 'GAP_SET', 'INFO', { b: w.magnets.gapWide ? p.bWide : p.bNarrow });
        return true;
      });
    case 'flipMagnets':
      return magnetsWork(w, () => {
        w.magnets.flipped = !w.magnets.flipped;
        if (!w.magnets.flipped) rearmErrF24(w, 'E27');
        emitF24(w, 'MAGNETS_FLIPPED', 'INFO', { pol: w.magnets.flipped ? 'S–N' : 'N–S' });
        return true;
      });
    // C — accionamiento
    case 'gripCrank': {
      const on = !!cmd.on;
      if (w.hand.grip === on && (on || w.hand.rps === 0)) return { ok: true };
      w.hand.grip = on;
      if (!on && w.hand.rps !== 0) {
        w.hand.rps = 0;
        w.hand.changedT = w.timeS;
      }
      if (on) rearmErrF24(w, 'E36');
      emitF24(w, on ? 'CRANK_GRIPPED' : 'CRANK_RELEASED', 'INFO');
      return { ok: true };
    }
    case 'turnCrank':
      return turnCrank(w, num(cmd.rps));
    // D — circuito
    case 'setBrushes': {
      const st = cmd.down ? 'down' : 'up';
      if (w.circuit.brushes === st) return { ok: true };
      w.circuit.brushes = st;
      w.trial++;
      if (st === 'down') rearmErrF24(w, 'E25');
      emitF24(w, st === 'down' ? 'BRUSHES_DOWN' : 'BRUSHES_UP', 'INFO');
      return { ok: true };
    }
    case 'resetBreaker':
      if (!w.circuit.tripped) return { ok: true };
      w.circuit.tripped = false;
      w.circuit.heat = 0;
      rearmErrF24(w, 'E35');
      emitF24(w, 'BREAKER_RESET', 'INFO');
      return { ok: true };
    case 'wireLoad': {
      const on = !!cmd.on;
      if (w.circuit.loadWired === on) return { ok: true };
      if (!on && spinningF24(w) && w.circuit.brushes === 'down') {
        // Tocar los bornes con el generador girando: zona energizada (interbloqueo).
        energized(w, 'terminals01');
        return { ok: false, code: 'ENERGIZED' };
      }
      w.circuit.loadWired = on;
      w.trial++;
      emitF24(w, on ? 'LOAD_WIRED' : 'LOAD_UNWIRED', 'INFO');
      return { ok: true };
    }
    case 'clampLoad': {
      const on = !!cmd.on;
      if (w.circuit.clamped === on) return { ok: true };
      w.circuit.clamped = on;
      if (on) {
        w.circuit.looseOpen = false;
        rearmErrF24(w, 'E32');
      }
      emitF24(w, on ? 'LOAD_CLAMPED' : 'LOAD_UNCLAMPED', 'INFO');
      return { ok: true };
    }
    case 'setLoad': {
      const i = Math.round(clamp(cmd.idx, 0, p.loads.length - 1));
      if (i === w.circuit.loadIdx) return { ok: true, value: i };
      w.circuit.loadIdx = i;
      w.trial++;
      const r = p.loads[i];
      if (r === null || r === undefined || r > 2) rearmErrF24(w, 'E23');
      emitF24(w, 'LOAD_SET', 'INFO', { ohm: r ?? '∞' });
      return { ok: true, value: i };
    }
    case 'loadSwitch': {
      const on = !!cmd.on;
      if (w.circuit.loadOn === on) return { ok: true };
      w.circuit.loadOn = on;
      w.trial++;
      if (on) rearmErrF24(w, 'E22');
      emitF24(w, on ? 'LOAD_ON' : 'LOAD_OFF', 'INFO');
      return { ok: true };
    }
    case 'voltmeterPower': {
      const on = !!cmd.on;
      if (w.voltmeter.on === on) return { ok: true };
      w.voltmeter.on = on;
      if (on) rearmErrF24(w, 'E01');
      emitF24(w, on ? 'VM_ON' : 'VM_OFF', 'INFO');
      return { ok: true };
    }
    case 'voltmeterLeads': {
      const on = !!cmd.on;
      if (w.voltmeter.leads === on) return { ok: true };
      w.voltmeter.leads = on;
      if (on) rearmErrF24(w, 'E02');
      emitF24(w, on ? 'LEADS_ON' : 'LEADS_OFF', 'INFO');
      return { ok: true };
    }
    case 'voltmeterMode': {
      const m = cmd.mode === 'DC' ? 'DC' : 'AC';
      if (w.voltmeter.mode === m) return { ok: true };
      w.voltmeter.mode = m;
      w.voltmeter.rangeChangedT = w.timeS;
      emitF24(w, 'VM_MODE', 'INFO', { mode: m });
      return { ok: true };
    }
    case 'voltmeterRange': {
      const i = Math.round(clamp(cmd.idx, 0, p.voltmeter.ranges.length - 1));
      if (i === w.voltmeter.rangeIdx) return { ok: true, value: p.voltmeter.ranges[i] };
      w.voltmeter.rangeIdx = i;
      w.voltmeter.rangeChangedT = w.timeS;
      if (i > 0) rearmErrF24(w, 'E05');
      emitF24(w, 'VM_RANGE', 'INFO', { v: p.voltmeter.ranges[i] });
      return { ok: true, value: p.voltmeter.ranges[i] };
    }
    case 'readVoltmeter':
      return readVoltmeter(w);
    case 'clampProbe': {
      const on = !!cmd.on;
      if (w.probe.clamped === on) return { ok: true };
      w.probe.clamped = on;
      if (on) rearmErrF24(w, 'E02');
      emitF24(w, on ? 'PROBE_CLAMPED' : 'PROBE_UNCLAMPED', 'INFO');
      return { ok: true };
    }
    case 'flipProbe':
      w.probe.dir = w.probe.dir === 1 ? -1 : 1;
      if (w.probe.dir === 1) rearmErrF24(w, 'E04');
      emitF24(w, 'PROBE_FLIPPED', 'INFO', { dir: w.probe.dir === 1 ? '→' : '←' });
      return { ok: true };
    case 'tachoPower': {
      const on = !!cmd.on;
      if (w.tacho.on === on) return { ok: true };
      w.tacho.on = on;
      if (on) rearmErrF24(w, 'E01');
      emitF24(w, on ? 'TACHO_ON' : 'TACHO_OFF', 'INFO');
      return { ok: true };
    }
    case 'readTacho':
      return readTacho(w);
    case 'zeroTorque': {
      // El cero vale con el eje quieto y sin la mano (par nulo); si no, queda corrido.
      const bad = !stoppedF24(w) || w.hand.grip;
      w.torque.zeroed = !bad;
      if (!bad) {
        w.torque.offset = 0;
        rearmErrF24(w, 'E03');
        flagF24(w, 'torqueZeroed');
      } else w.torque.offset = r6(w.torque.offset + 0.002);
      emitF24(w, bad ? 'ZEROED_UNSTABLE' : 'TORQUE_ZEROED', bad ? 'WARN' : 'INFO');
      return { ok: true };
    }
    // E — analizador
    case 'scopePower': {
      const on = !!cmd.on;
      if (w.scope.on === on) return { ok: true };
      if (!on && w.recording !== null) endRun(w, recordingF24(w)!);
      w.scope.on = on;
      emitF24(w, on ? 'SCOPE_ON' : 'SCOPE_OFF', 'INFO');
      return { ok: true };
    }
    case 'setRate': {
      const hz = Math.round(num(cmd.hz));
      if (!p.scope.rates.includes(hz)) return { ok: false, code: 'BAD_RATE' };
      if (w.recording !== null) return { ok: false, code: 'RECORDING' };
      w.scope.rateHz = hz;
      emitF24(w, 'RATE_SET', 'INFO', { hz });
      return { ok: true, value: hz };
    }
    case 'setVRange': {
      const i = Math.round(clamp(cmd.idx, 0, p.scope.vRanges.length - 1));
      if (i === w.scope.vRangeIdx) return { ok: true, value: p.scope.vRanges[i] };
      w.scope.vRangeIdx = i;
      if (i > 0) rearmErrF24(w, 'E05');
      emitF24(w, 'VRANGE_SET', 'INFO', { v: p.scope.vRanges[i] });
      return { ok: true, value: p.scope.vRanges[i] };
    }
    case 'setRotorSetting': {
      const n: TurnsN = cmd.n === 50 || cmd.n === 200 ? cmd.n : 100;
      if (w.scope.rotorN === n) return { ok: true };
      w.scope.rotorN = n;
      if (n === w.rotor.n) rearmErrF24(w, 'E26');
      emitF24(w, 'ROTOR_SETTING', 'INFO', { n });
      return { ok: true };
    }
    case 'capture':
      return capture(w);
    case 'readPeak':
      return readFromRun(w, 'peak', cmd.run);
    case 'readFreq':
      return readFromRun(w, 'freq', cmd.run);
    case 'readCurrent':
      return readFromRun(w, 'current', cmd.run);
    case 'readTorque':
      return readFromRun(w, 'torque', cmd.run);
    case 'readPowerIn':
      return readFromRun(w, 'pin', cmd.run);
    case 'readPowerOut':
      return readFromRun(w, 'pout', cmd.run);
    // Cierre y seguridad
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) {
        if (w.recording !== null) endRun(w, recordingF24(w)!);
        releaseHand(w);
      }
      emitF24(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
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

function startWork(w: F24World): F24DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF24(w, `err:${PPE_ERR[k][0]}`);
      emitF24(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF24(w, 'ppe');
  emitF24(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F24World, target: string): F24DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF24(w, `inspected:${target}`);
  const p = w.params;
  // Etapa 1: el eje y las escobillas se verifican con el rotor bloqueado y la carga desconectada (§5).
  if ((o.kind === 'rotor' || o.kind === 'brushes') && w.pinIn && !w.circuit.loadOn && stoppedF24(w)) flagF24(w, `lockedInspect:${target}`);
  const ok = (good: boolean, a: string, b: string, params?: Record<string, number | string>) => emitF24(w, good ? a : b, good ? 'INFO' : 'WARN', params);
  switch (o.kind) {
    case 'base':
      emitF24(w, 'INSPECT_BASE', 'INFO', { gear: p.gear });
      break;
    case 'rotor':
      ok(w.pinIn, 'INSPECT_ROTOR', 'INSPECT_ROTOR_FREE', { n: w.rotor.n, a: r2(p.areaM2 * 1e4), r: r2(w.rotor.rCoil) });
      break;
    case 'magnets':
      ok(!w.magnets.flipped, 'INSPECT_MAGNETS', 'INSPECT_MAGNETS_FLIPPED', { b: w.magnets.gapWide ? p.bWide : p.bNarrow });
      break;
    case 'guard':
      ok(w.guard.closed && w.guard.latched, 'INSPECT_GUARD', 'INSPECT_GUARD_OPEN');
      break;
    case 'crank':
      emitF24(w, 'INSPECT_CRANK', 'INFO', { gear: p.gear });
      break;
    case 'brake':
      emitF24(w, 'INSPECT_BRAKE', 'INFO');
      break;
    case 'pin':
      ok(w.pinIn, 'INSPECT_PIN', 'INSPECT_PIN_OUT');
      break;
    case 'brushes':
      ok(w.circuit.brushes === 'down', 'INSPECT_BRUSHES', 'INSPECT_BRUSHES_UP', { a: p.tripA });
      break;
    case 'terminals':
      emitF24(w, 'INSPECT_TERMINALS', 'INFO');
      break;
    case 'load':
      ok(w.circuit.clamped, 'INSPECT_LOAD', 'INSPECT_LOAD_LOOSE');
      break;
    case 'voltmeter':
      emitF24(w, 'INSPECT_VM', 'INFO', { v: p.voltmeter.ranges[p.voltmeter.ranges.length - 1] });
      break;
    case 'probe':
      emitF24(w, 'INSPECT_PROBE', 'INFO');
      break;
    case 'tacho':
      ok(w.tacho.scale === 1, 'INSPECT_TACHO', 'INSPECT_TACHO_UNCAL');
      break;
    case 'torque':
      emitF24(w, 'INSPECT_TORQUE', 'INFO');
      break;
    case 'scope':
      emitF24(w, 'INSPECT_SCOPE', 'INFO', { hz: p.scope.rates[p.scope.rates.length - 1] });
      break;
    case 'rack':
    case 'cartridge':
      emitF24(w, 'INSPECT_RACK', 'INFO');
      break;
    default:
      emitF24(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand', 'rack01']);

function setPose(w: F24World, id: string, pose: F24Object['pose'], support?: string): F24DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (pose.z < -0.2) {
    // Llevar la pieza a través del tablero: el contacto detiene el movimiento (F24-E15).
    errF24(w, 'E15', 'THROUGH_BENCH', 'WARN', { target: id });
    return { ok: false, code: 'COLLISION' };
  }
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

/** Manipulación de una zona energizada (bornes o rotor girando con el cárter abierto): interbloqueo (F24-E18). */
function energized(w: F24World, what: string) {
  errF24(w, 'E18', 'ENERGIZED_TOUCH', 'CRITICAL', { target: what });
  bumpF24(w, 'interlock');
  releaseHand(w);
  if (!w.safety.block) w.safety.block = { code: 'INTERLOCK', since: w.timeS };
}

function releaseHand(w: F24World) {
  if (w.hand.grip || w.hand.rps !== 0) {
    w.hand.grip = false;
    w.hand.rps = 0;
    w.hand.changedT = w.timeS;
  }
}

function setGuard(w: F24World, closed: boolean): F24DispatchResult {
  const g = w.guard;
  if (g.closed === closed) return { ok: true };
  if (!closed) {
    if (g.latched) return { ok: false, code: 'LATCHED' };
    if (spinningF24(w)) {
      // Abrir el cárter con el rotor girando: zona peligrosa activa.
      energized(w, 'guard01');
      return { ok: false, code: 'ROTATING' };
    }
  }
  g.closed = closed;
  emitF24(w, closed ? 'GUARD_CLOSED' : 'GUARD_OPENED', 'INFO');
  return { ok: true };
}

function setPin(w: F24World, on: boolean): F24DispatchResult {
  if (w.pinIn === on) return { ok: true };
  if (on && !stoppedF24(w)) {
    // Bloquear el rotor girando: el pasador golpea el disco (transitorio de par) y se rechaza (F24-E40).
    errF24(w, 'E40', 'PIN_IMPACT', 'CRITICAL', { w: r2(Math.abs(w.rotor.omega)) });
    bumpF24(w, 'pinImpact');
    return { ok: false, code: 'ROTATING' };
  }
  w.pinIn = on;
  if (on) {
    w.rotor.omega = 0;
    rearmErrF24(w, 'E21');
  }
  emitF24(w, on ? 'PIN_IN' : 'PIN_OUT', 'INFO');
  return { ok: true };
}

function magnetsWork(w: F24World, fn: () => boolean): F24DispatchResult {
  if (w.guard.closed) return { ok: false, code: 'GUARD_CLOSED' };
  if (!stoppedF24(w)) return { ok: false, code: 'ROTATING' };
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (fn()) w.trial++;
  return { ok: true };
}

function swapRotor(w: F24World, n: TurnsN): F24DispatchResult {
  const r = w.rotor;
  if (r.n === n) return { ok: true };
  if (w.guard.closed) return { ok: false, code: 'GUARD_CLOSED' };
  if (!stoppedF24(w)) return { ok: false, code: 'ROTATING' };
  if (w.circuit.brushes === 'down') return { ok: false, code: 'BRUSHES_DOWN' };
  if (!w.rack[n]) return { ok: false, code: 'NOT_IN_RACK' };
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  w.rack[r.n] = true;
  w.rack[n] = false;
  r.n = n;
  r.nEff = r6(n - (w.damage[String(n)] ?? 0));
  r.J = inertiaF24(w.params, n, w.scenarios.includes(SF24.HEAVY_ROTOR));
  r.rCoil = r6(n * w.params.rPerTurn);
  r.omega = 0;
  w.trial++;
  emitF24(w, 'ROTOR_SWAPPED', 'INFO', { n });
  return { ok: true };
}

/** Un cartucho (o el pasador) soltado: sin soporte cae a la mesada; un golpe fuerte daña el bobinado (F24-E13/E17). */
function dropObject(w: F24World, id: string, heightCm: number, speedCmS: number, seat?: TurnsN): F24DispatchResult {
  const o = w.objects[id];
  if (!o || !o.movable) return { ok: false, code: 'NO_OBJECT' };
  const n = o.kind === 'cartridge' ? (Number(id.replace('cart', '')) as TurnsN) : null;
  if (n !== null && seat !== undefined) {
    if (seat !== n && w.rack[seat]) {
      // Dos cartuchos en el mismo asiento: el encaje se rechaza (F24-E16).
      errF24(w, 'E16', 'SEAT_OCCUPIED', 'WARN', { n: seat });
      return { ok: false, code: 'OCCUPIED' };
    }
    return { ok: true };
  }
  const h = clamp(heightCm, 0, 200);
  const v = clamp(speedCmS, 0, 2000);
  let hit = false;
  if (h > 3) {
    errF24(w, 'E13', 'DROPPED', 'WARN', { target: id, cm: Math.round(h) });
    hit = true;
  }
  if (v > 150) {
    errF24(w, 'E17', 'IMPACT', 'WARN', { target: id, v: Math.round(v) });
    hit = true;
  }
  if (hit && n !== null) {
    // Espiras en cortocircuito: el cartucho pierde un 6 % de sus vueltas efectivas.
    const lost = r6((w.damage[String(n)] ?? 0) + 0.06 * n);
    w.damage[String(n)] = Math.min(lost, 0.3 * n);
    bumpF24(w, 'cartridgeDamaged');
    emitF24(w, 'CARTRIDGE_DAMAGED', 'WARN', { n });
  }
  return { ok: true };
}

// ─────────────────────────── C — manivela ───────────────────────────

function turnCrank(w: F24World, rps: number): F24DispatchResult {
  const hd = w.hand;
  const p = w.params;
  if (!hd.grip) {
    // Girar sin la mano sobre la manivela: el comando no tiene efecto (F24-E36).
    errF24(w, 'E36', 'NO_HAND', 'WARN');
    return { ok: false, code: 'NO_GRIP' };
  }
  const r = Math.round(clamp(rps, -p.rpsMax, p.rpsMax) * 100) / 100;
  if (r !== 0) {
    if (w.pinIn) {
      // El pasador traba el disco: la manivela llega al tope y no gira (F24-E21).
      errF24(w, 'E21', 'ROTOR_LOCKED', 'WARN');
      return { ok: false, code: 'LOCKED' };
    }
    if (!w.guard.closed || !w.guard.latched) {
      // Con el cárter abierto o sin trabar, la leva del interbloqueo frena el engranaje (F24-E31).
      errF24(w, 'E31', 'CRANK_COLLISION', 'WARN');
      return { ok: false, code: 'GUARD_OPEN' };
    }
  }
  if (r < 0) errF24(w, 'E24', 'REVERSED', 'WARN');
  else if (r > 0) rearmErrF24(w, 'E24');
  if (Math.abs(r - hd.rps) < 0.005) return { ok: true, value: r };
  hd.rps = r;
  hd.changedT = w.timeS;
  return { ok: true, value: r };
}

// ─────────────────────────── Instrumentos en vivo ───────────────────────────

const PREFIX: Record<ReadingF24['kind'], string> = { vrms: 'V', vdc: 'U', speed: 'n', peak: 'P', freq: 'f', current: 'I', torque: 'T', pin: 'W', pout: 'E' };

function addReading(w: F24World, r: Omit<ReadingF24, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number }): ReadingF24 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF24 = { ...r, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const quant = quantizeReading;

/** Bandera → error de técnica (código y evento). TRANSIENT depende de la magnitud (fem: E06; potencias: E37). */
const FLAG_ERR: Record<string, [string, string]> = {
  NO_POWER: ['E01', 'INSTRUMENT_OFF'],
  UNPLUGGED: ['E02', 'LEAD_OFF'],
  UNZEROED: ['E03', 'NOT_ZEROED'],
  PROBE_INVERTED: ['E04', 'PROBE_INVERTED'],
  OVERLOAD: ['E05', 'OUT_OF_RANGE'],
  CLIPPED: ['E05', 'OUT_OF_RANGE'],
  UNSTABLE: ['E06', 'READ_WHILE_ADJUSTING'],
  RANGE_CHANGED: ['E07', 'CONFIG_DURING_RUN'],
  CONFIG_CHANGED: ['E07', 'CONFIG_DURING_RUN'],
  OPEN_CIRCUIT: ['E22', 'OPEN_OUTPUT'],
  NO_CONTACT: ['E25', 'BRUSH_LIFTED'],
  MAGNET_FLIPPED: ['E27', 'MAGNET_INVERTED'],
  NO_ROTATION: ['E28', 'ROTOR_STOPPED_READ'],
  INTERMITTENT: ['E32', 'LOAD_LOOSE'],
  TRIPPED: ['E35', 'BREAKER_OPEN'],
};
export const FLAG_ERR_F24 = FLAG_ERR;

function raiseFlags(w: F24World, qf: string[], inst: string, kind: ReadingF24['kind']) {
  for (const f of qf) {
    let e = FLAG_ERR[f];
    if (f === 'TRANSIENT') e = kind === 'pin' || kind === 'pout' || kind === 'torque' || kind === 'current' ? ['E37', 'TRANSIENT_POWER'] : ['E06', 'READ_WHILE_ADJUSTING'];
    if (!e) continue;
    errF24(w, e[0], e[1], 'WARN', { inst });
    bumpF24(w, `inst:${inst}:${e[0]}`);
  }
}

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f] || f === 'TRANSIENT') ? 'WARN' : 'INFO');

/** Montaje actual (para las lecturas). */
function setupOf(w: F24World, run?: ScopeRun): F24Setup {
  if (run) return run.setup;
  const R = loadOhmF24(w);
  return {
    n: w.rotor.n, gapWide: w.magnets.gapWide, flipped: w.magnets.flipped, loadOhm: R, closed: circuitClosedF24(w), brushes: w.circuit.brushes, rps: w.hand.rps,
    rotorSetting: w.scope.rotorN, run: 0, trueB: fieldF24(w), trueN: w.rotor.nEff, trueW: r4(w.rotor.omega), trueR: Number.isFinite(rTotalF24(w)) ? r4(rTotalF24(w)) : 0,
  };
}

/** ¿Cambió la mano o varió ω más de un 3 % en los últimos `s` segundos? */
function unsteady(w: F24World, s: number): boolean {
  if (w.timeS - w.hand.changedT < s + 1e-9) return true;
  const n = histSpan(w, s);
  const a = w.hist.w.slice(-n);
  const lo = Math.min(...a);
  const hi = Math.max(...a);
  const m = Math.max(Math.abs(lo), Math.abs(hi));
  return m > SPINNING && (hi - lo) / m > 0.03;
}

function readVoltmeter(w: F24World): F24DispatchResult {
  const p = w.params;
  const vm = w.voltmeter;
  const flags: string[] = [];
  if (!vm.on) flags.push('NO_POWER');
  else if (!vm.leads) flags.push('UNPLUGGED');
  if (w.timeS - vm.rangeChangedT < p.voltmeter.windowS) flags.push('RANGE_CHANGED');
  if (unsteady(w, p.voltmeter.windowS)) flags.push('UNSTABLE');
  if (spinningF24(w) && w.circuit.brushes === 'up') flags.push('NO_CONTACT');
  if (spinningF24(w) && w.circuit.tripped) flags.push('TRIPPED');
  if (w.circuit.loadWired && w.circuit.loadOn && !w.circuit.clamped && spinningF24(w)) flags.push('INTERMITTENT');
  if (vm.mode === 'DC') flags.push('DC_MODE');
  let value = voltmeterDisplayF24(w);
  if (value === Infinity) {
    flags.push('OVERLOAD');
    value = NaN;
  }
  const R = p.voltmeter.ranges[vm.rangeIdx] ?? p.voltmeter.ranges[1];
  const res = R * p.voltmeter.resRel;
  const n = histSpan(w, p.voltmeter.windowS);
  const truth = vm.mode === 'AC' ? Math.sqrt(Math.max(0, histMean(w.hist.v2, n))) : histMean(w.hist.v1, n);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'vm01', 'vrms');
  const r = addReading(w, {
    kind: vm.mode === 'AC' ? 'vrms' : 'vdc', instrumentId: 'vm01', value, unit: 'V', resolution: res, uncertainty: (Math.abs(num(value)) * p.voltmeter.acc + 2 * res) / Math.sqrt(3),
    sourceObjectIds: ['vm01', 'terminals01'], qualityFlags: qf, trueValue: truth, target: vm.mode, aux: r4(histMean(w.hist.w, n)), setup: setupOf(w),
  });
  emitF24(w, 'VM_READ', warnIf(qf), { v: value });
  return { ok: true, id: r.id, value };
}

function readTacho(w: F24World): F24DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  if (!w.tacho.on) flags.push('NO_POWER');
  if (unsteady(w, p.tacho.windowS)) flags.push('UNSTABLE');
  if (w.tacho.scale !== 1) flags.push('UNCALIBRATED');
  const value = tachoDisplayF24(w);
  const n = histSpan(w, p.tacho.windowS);
  const truth = Math.abs(histMean(w.hist.w, n)) * (60 / TWO_PI);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'tacho01', 'speed');
  const r = addReading(w, {
    kind: 'speed', instrumentId: 'tacho01', value, unit: 'rpm', resolution: p.tacho.resRpm, uncertainty: p.uB.rpm + Math.abs(num(value)) * 0.001,
    sourceObjectIds: ['tacho01', 'rotor01'], qualityFlags: qf, trueValue: truth, target: 'rotor', aux: r4(histMean(w.hist.w, n)), setup: setupOf(w),
  });
  emitF24(w, 'TACHO_READ', warnIf(qf), { rpm: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Analizador ───────────────────────────

function capture(w: F24World): F24DispatchResult {
  const p = w.params;
  if (!w.scope.on) {
    errF24(w, 'E01', 'INSTRUMENT_OFF', 'WARN', { inst: 'scope01' });
    return { ok: false, code: 'NO_POWER' };
  }
  if (w.recording !== null) return { ok: true, value: w.recording };
  const id = (w.runOrder[w.runOrder.length - 1] ?? 0) + 1;
  const rate = w.scope.rateHz;
  const vR = p.scope.vRanges[w.scope.vRangeIdx] ?? 2;
  const run: ScopeRun = {
    id, t0: -1, rateHz: rate, window: p.scope.windowS, done: false,
    ch: { v: [], i: [], tau: [], w: [] }, lsb: { v: vR / 2048, i: p.scope.iRes, tau: p.scope.tauRes, w: p.scope.wRes },
    flags: [], trial: w.trial, setup: { ...setupOf(w), run: id }, w0: r6(w.rotor.omega), w1: r6(w.rotor.omega),
  };
  // Disparo por el índice del rotor: la captura empieza cuando θ pasa por 0 (o enseguida si el rotor está quieto,
  // alineada con el final del primer subpaso para que la primera muestra caiga en la grilla).
  if (!spinningF24(w)) run.t0 = r6(w.timeS + p.dtS / p.substeps);
  w.runs[id] = run;
  w.runOrder.push(id);
  while (w.runOrder.length > MAX_RUNS) delete w.runs[w.runOrder.shift() as number];
  w.recording = id;
  w.evidence[`runArm:${id}`] = w.timeS;
  emitF24(w, 'CAPTURE_ARMED', 'INFO', { run: id, hz: rate });
  return { ok: true, value: id };
}

/** Banderas de una captura al empezar (montaje) — se completan al terminar. */
function startFlags(w: F24World, run: ScopeRun) {
  const f = run.flags;
  const add = (x: string) => {
    if (!f.includes(x)) f.push(x);
  };
  if (w.timeS - w.hand.changedT < 1) add('TRANSIENT');
  if (spinningF24(w) && w.circuit.brushes === 'up') add('NO_CONTACT');
  if (w.magnets.flipped) add('MAGNET_FLIPPED');
  if (w.rotor.omega < -SPINNING) add('REVERSED');
  if (!w.torque.zeroed) add('UNZEROED');
  if (!w.probe.clamped) add('UNPLUGGED');
  else if (w.probe.dir < 0) add('PROBE_INVERTED');
  if (!circuitClosedF24(w) && !w.circuit.looseOpen && !w.circuit.tripped) add('OPEN_CIRCUIT');
  if (w.circuit.tripped) add('TRIPPED');
}

function endRun(w: F24World, run: ScopeRun) {
  run.done = true;
  run.w1 = r6(w.rotor.omega);
  if (run.t0 < 0) run.t0 = w.timeS;
  const mean = (a: number[], lsb: number) => (a.length ? (a.reduce((s, x) => s + x, 0) / a.length) * lsb : 0);
  const wm = mean(run.ch.w, run.lsb.w);
  if (Math.abs(wm) < 1) run.flags.push('NO_ROTATION');
  const m = Math.max(Math.abs(run.w0), Math.abs(run.w1), 1);
  if (Math.abs(run.w1 - run.w0) / m > 0.03 || w.hand.changedT > run.t0) if (!run.flags.includes('TRANSIENT')) run.flags.push('TRANSIENT');
  run.flags = [...new Set(run.flags)];
  if (w.recording === run.id) w.recording = null;
  for (const f of ['MAGNET_FLIPPED', 'REVERSED'] as const) {
    if (!run.flags.includes(f) || run.flags.includes('NO_ROTATION')) continue;
    if (f === 'MAGNET_FLIPPED') errF24(w, 'E27', 'MAGNET_INVERTED', 'WARN');
  }
  emitF24(w, 'CAPTURE_DONE', 'INFO', { run: run.id, n: run.ch.v.length });
}

/** Señal de un canal (unidades del canal) con sus instantes (s desde el disparo). */
export function channelF24(run: ScopeRun, c: 'v' | 'i' | 'tau' | 'w'): { t: number[]; x: number[] } {
  const a = run.ch[c] ?? [];
  const lsb = run.lsb[c] ?? 1;
  return { t: a.map((_, k) => k / run.rateHz), x: a.map((v) => v * lsb) };
}

/** Frecuencia por cruces ascendentes por cero con histéresis (Hz) y sus instantes. */
export function zeroCrossF24(run: ScopeRun): { f: number; ups: number[] } {
  const { t, x } = channelF24(run, 'v');
  if (x.length < 8) return { f: NaN, ups: [] };
  const mean = x.reduce((s, v) => s + v, 0) / x.length;
  const peak = x.reduce((m, v) => Math.max(m, Math.abs(v - mean)), 0);
  if (!(peak > 0.01)) return { f: NaN, ups: [] };
  const hy = 0.1 * peak;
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
  return { f: ups.length >= 2 ? (ups.length - 1) / (ups[ups.length - 1] - ups[0]) : NaN, ups };
}

/** Amplitud (V) de la componente a la frecuencia `f` por mínimos cuadrados x ≈ m + C cos ωt + S sin ωt. */
export function fitAmplitudeF24(t: number[], x: number[], f: number): number {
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

/** Lo que calcula el analizador sobre una captura (sin redondear). */
export function runStatsF24(w: F24World, run: ScopeRun) {
  const v = channelF24(run, 'v');
  const i = channelF24(run, 'i');
  const tau = channelF24(run, 'tau');
  const om = channelF24(run, 'w');
  const n = v.x.length;
  const zc = zeroCrossF24(run);
  // Pico: ajuste sinusoidal a la frecuencia medida sobre los ciclos completos (o el máximo absoluto si no hay ciclos).
  let peak = NaN;
  if (Number.isFinite(zc.f) && zc.ups.length >= 2) {
    const a = zc.ups[0];
    const b = zc.ups[zc.ups.length - 1];
    const idx = v.t.map((tt, k) => (tt >= a && tt <= b ? k : -1)).filter((k) => k >= 0);
    peak = fitAmplitudeF24(idx.map((k) => v.t[k]), idx.map((k) => v.x[k]), zc.f);
  } else if (n) peak = v.x.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
  const mean = (a: number[]) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
  const rms = (a: number[]) => (a.length ? Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length) : NaN);
  // Promedios de potencia y par sobre ciclos completos (de la primera a la última subida), si los hay.
  const span = (arr: { t: number[]; x: number[] }) => {
    if (!(zc.ups.length >= 2)) return arr.x;
    const a = zc.ups[0];
    const b = zc.ups[zc.ups.length - 1];
    return arr.x.filter((_, k) => arr.t[k] >= a && arr.t[k] < b);
  };
  const pin = mean(span({ t: tau.t, x: tau.x.map((x, k) => x * (om.x[k] ?? 0)) }));
  const pout = mean(span({ t: v.t, x: v.x.map((x, k) => x * (i.x[k] ?? 0)) }));
  const T = n / run.rateHz;
  const J = inertiaF24(w.params, run.setup.rotorSetting, w.scenarios.includes(SF24.HEAVY_ROTOR));
  return {
    peak, freq: zc.f, current: rms(span(i)), torque: mean(span(tau)), pin, pout, wMean: mean(om.x),
    dU: T > 0 ? (0.5 * J * (run.w1 * run.w1 - run.w0 * run.w0)) / T : NaN,
  };
}

/** Banderas de una captura que pasan a una lectura de `kind` (solo las que cambian ESA magnitud). */
const RELEVANT: Record<'peak' | 'freq' | 'current' | 'torque' | 'pin' | 'pout', string[]> = {
  peak: ['TRANSIENT', 'CLIPPED', 'CONFIG_CHANGED', 'NO_CONTACT', 'INTERMITTENT', 'NO_ROTATION', 'TRIPPED'],
  freq: ['TRANSIENT', 'CONFIG_CHANGED', 'NO_ROTATION', 'NO_CONTACT'],
  current: ['TRANSIENT', 'CONFIG_CHANGED', 'OPEN_CIRCUIT', 'INTERMITTENT', 'NO_CONTACT', 'TRIPPED', 'UNPLUGGED', 'NO_ROTATION'],
  torque: ['TRANSIENT', 'UNZEROED', 'CONFIG_CHANGED', 'NO_ROTATION'],
  pin: ['TRANSIENT', 'UNZEROED', 'CONFIG_CHANGED', 'NO_ROTATION'],
  pout: ['TRANSIENT', 'OPEN_CIRCUIT', 'INTERMITTENT', 'NO_CONTACT', 'TRIPPED', 'UNPLUGGED', 'PROBE_INVERTED', 'CONFIG_CHANGED', 'NO_ROTATION'],
};

const UNIT: Record<keyof typeof RELEVANT, ReadingF24['unit']> = { peak: 'V', freq: 'Hz', current: 'A', torque: 'N·m', pin: 'W', pout: 'W' };

function readFromRun(w: F24World, kind: keyof typeof RELEVANT, runId?: number): F24DispatchResult {
  const id = runId === undefined ? w.runOrder[w.runOrder.length - 1] : Math.round(num(runId));
  const run = id !== undefined ? w.runs[id] : undefined;
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (!run.done) return { ok: false, code: 'RECORDING' };
  const p = w.params;
  const st = runStatsF24(w, run);
  if (kind === 'pin' && run.setup.rotorSetting !== run.setup.n) {
    // El rotor declarado en el analizador no es el montado: el término ½Jω² no corresponde y se rechaza (F24-E26).
    errF24(w, 'E26', 'ROTOR_MISMATCH', 'WARN', { n: run.setup.rotorSetting, m: run.setup.n });
    return { ok: false, code: 'ROTOR_MISMATCH' };
  }
  const qf = run.flags.filter((f) => RELEVANT[kind].includes(f));
  if ((kind === 'pout' || kind === 'current') && run.flags.includes('UNPLUGGED')) {
    raiseFlags(w, qf, 'scope01', kind);
    const r = addReading(w, {
      kind, instrumentId: 'scope01', value: NaN, unit: UNIT[kind], resolution: p.scope.iRes, uncertainty: p.scope.iRes, sourceObjectIds: ['scope01', 'probe01'], qualityFlags: qf, trueValue: 0,
      target: kind, run: run.id, aux: null, setup: setupOf(w, run),
    });
    emitF24(w, 'RUN_READ', 'WARN', { kind, v: NaN });
    return { ok: true, id: r.id, value: NaN };
  }
  let value: number;
  let res: number;
  let u: number;
  let truth: number;
  let aux: number | null = r4(st.wMean);
  const k = run.setup.trueN * run.setup.trueB * p.areaM2;
  switch (kind) {
    case 'peak':
      res = run.lsb.v;
      value = quant(st.peak, res / 4);
      u = res / Math.sqrt(3) + Math.abs(value) * 0.005;
      truth = k * Math.abs(st.wMean) * (run.setup.closed ? (run.setup.loadOhm ?? 0) / Math.max(1e-9, run.setup.trueR) : 1);
      break;
    case 'freq':
      res = 0.001;
      value = quant(st.freq, res);
      u = 1 / (run.window * run.rateHz) + 0.002;
      truth = Math.abs(st.wMean) / TWO_PI;
      if (!Number.isFinite(value)) qf.push('NO_ROTATION');
      break;
    case 'current':
      res = p.scope.iRes;
      value = quant(st.current, res / 10);
      u = res / Math.sqrt(3) + Math.abs(value) * 0.01;
      truth = st.current;
      break;
    case 'torque':
      res = p.scope.tauRes;
      value = quant(st.torque, res);
      u = res / Math.sqrt(3) + p.uB.torque;
      truth = st.torque - (run.flags.includes('UNZEROED') ? w.torque.offset : 0);
      break;
    case 'pin':
      res = 1e-4;
      value = quant(st.pin, res);
      u = Math.abs(value) * 0.02 + p.uB.torque * Math.abs(st.wMean);
      truth = value;
      aux = r6(st.dU);
      break;
    default:
      res = 1e-5;
      value = quant(st.pout, res);
      u = Math.abs(value) * 0.02 + res;
      truth = value;
      break;
  }
  const flags = [...new Set(qf)];
  if (kind === 'pout' && value < 0 && !flags.includes('PROBE_INVERTED')) flags.push('NEGATIVE');
  raiseFlags(w, flags, 'scope01', kind);
  if (flags.includes('NO_ROTATION') && (kind === 'peak' || kind === 'freq')) errF24(w, 'E28', 'ROTOR_STOPPED_READ', 'WARN');
  const r = addReading(w, {
    kind, instrumentId: 'scope01', value, unit: UNIT[kind], resolution: res, uncertainty: u, sourceObjectIds: ['scope01', kind === 'pout' || kind === 'current' ? 'probe01' : kind === 'torque' || kind === 'pin' ? 'torque01' : 'terminals01'],
    qualityFlags: flags, trueValue: truth, target: kind, run: run.id, aux, setup: setupOf(w, run),
  });
  emitF24(w, 'RUN_READ', warnIf(flags), { kind, v: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F24World): F24DispatchResult {
  if (!stoppedF24(w) || (w.hand.grip && w.hand.rps !== 0)) {
    // Cerrar con el rotor girando: queda energía cinética en el conjunto (F24-E19).
    errF24(w, 'E19', 'UNSAFE_CLOSE', 'CRITICAL', { w: r2(Math.abs(w.rotor.omega)) });
    return { ok: false, code: 'ROTATING' };
  }
  if (w.hand.grip) return { ok: false, code: 'GRIPPED' };
  if (!w.pinIn) return { ok: false, code: 'PIN_OUT' };
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (w.circuit.loadOn) return { ok: false, code: 'LOAD_ON' };
  if (w.voltmeter.on || w.tacho.on || w.scope.on) return { ok: false, code: 'INSTRUMENTS_ON' };
  if (!w.guard.closed) return { ok: false, code: 'GUARD_OPEN' };
  rearmErrF24(w, 'E19');
  flagF24(w, 'stationClosed');
  emitF24(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F24World): F24DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (!stoppedF24(w)) return { ok: false, code: 'ROTATING' };
  w.safety.block = null;
  emitF24(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

/** Avanza el rotor y el circuito un paso lógico con `substeps` subpasos; muestrea la captura en curso. */
export function stepF24World(w: F24World): void {
  const p = w.params;
  const dt = p.dtS;
  const nSub = Math.max(1, Math.round(p.substeps));
  const h = dt / nSub;
  const tStart = w.timeS;
  w.tick++;
  const r = w.rotor;
  const c = w.circuit;
  const run = recordingF24(w);
  // Contacto suelto de la carga sin prensas por la vibración del rotor rápido (F24-E32).
  const loose = c.loadWired && c.loadOn && !c.clamped && Math.abs(r.omega) > 15;
  c.looseOpen = loose ? rand(w) < 0.35 : false;
  if (loose) {
    if (!w.evidence['latch:loose']) {
      w.evidence['latch:loose'] = 1;
      emitF24(w, 'LOAD_RATTLING', 'WARN');
    }
    if (run && !run.done) {
      if (!run.flags.includes('INTERMITTENT')) run.flags.push('INTERMITTENT');
      errF24(w, 'E32', 'LOAD_LOOSE', 'WARN');
    }
  }
  // Carga muy baja con el rotor girando: más par y calor (F24-E23).
  const RL = loadOhmF24(w);
  if (RL !== null && RL <= 1.5 && c.brushes === 'down' && Math.abs(r.omega) > 10) errF24(w, 'E23', 'LOW_LOAD', 'WARN', { ohm: RL });
  // Interbloqueo: con el bloqueo activo el freno actúa a fondo.
  const brakeLv = w.safety.block ? 1 : w.brake;
  const drives = handDrives(w);
  const closed = circuitClosedF24(w);
  const rInt = rInternalF24(w);
  const Rtot = closed ? rInt + (RL as number) : Infinity;
  const s = polarity(w);
  const k = kF24(w);
  const tauC = (p.frictionC + (c.brushes === 'down' ? p.brushFriction : 0) + brakeLv * p.brakeMax);
  const brakeShare = tauC > 0 ? (brakeLv * p.brakeMax) / tauC : 0;
  const delay = p.scope.iDelayS;
  let v2 = 0;
  let v1 = 0;
  let wsum = 0;
  let tauHand = 0;
  const stride = run && !run.done ? Math.max(1, Math.round(nSub / (dt * run.rateHz))) : 0;
  for (let j = 0; j < nSub; j++) {
    const t = tStart + j * h;
    const om = r.omega;
    const th = r.theta;
    // Fem y corriente al comienzo del subpaso.
    const emf = s * k * om * Math.sin(th);
    const i = closed ? emf / Rtot : 0;
    const tauEm = -s * k * i * Math.sin(th);
    const tauH = drives ? clamp(p.handK * (handTarget(w, t) - om), -p.handMax, p.handMax) : 0;
    const tauDrive = tauH + tauEm - p.frictionB * om;
    let omN: number;
    if (w.pinIn) omN = 0;
    else if (om === 0) {
      omN = Math.abs(tauDrive) <= tauC ? 0 : om + ((tauDrive - Math.sign(tauDrive) * tauC) * h) / r.J;
    } else {
      omN = om + ((tauDrive - Math.sign(om) * tauC) * h) / r.J;
      if (Math.sign(omN) !== Math.sign(om) && Math.abs(tauDrive) <= tauC) omN = 0;
    }
    if (Math.abs(omN) < 1e-9) omN = 0;
    const omMid = (om + omN) / 2;
    // Libro de energía: cada par trabaja con la velocidad media del subpaso (cierra exacto con ΔE_cin).
    if (!w.pinIn) {
      const tauNet = (r.J * (omN - om)) / h;
      const tauCEff = tauNet - tauDrive;
      const wHand = tauH * omMid * h;
      const qEl = -tauEm * omMid * h;
      const qFr = -(tauCEff - p.frictionB * om) * omMid * h;
      w.energy.hand += wHand;
      if (closed) {
        w.energy.coil += (qEl * r.rCoil) / Rtot;
        w.energy.brush += (qEl * 2 * c.rBrush) / Rtot;
        w.energy.load += (qEl * (RL as number)) / Rtot;
      } else w.energy.friction += qEl;
      w.energy.brake += qFr * brakeShare;
      w.energy.friction += qFr * (1 - brakeShare);
    }
    r.theta += omMid * h;
    if (r.theta >= TWO_PI || r.theta < 0) {
      const wrapped = r.theta >= TWO_PI;
      r.theta = ((r.theta % TWO_PI) + TWO_PI) % TWO_PI;
      // Índice del rotor: dispara la captura armada.
      if (run && !run.done && run.t0 < 0 && wrapped === r.omega >= 0) {
        run.t0 = r6(t + h);
        run.w0 = r6(omN);
        startFlags(w, run);
      }
    }
    r.crank = ((r.crank - (omMid * h) / p.gear) % TWO_PI + TWO_PI) % TWO_PI;
    r.omega = omN;
    // Tensión en bornes al final del subpaso.
    const emfN = s * k * omN * Math.sin(r.theta);
    const iN = closed ? emfN / Rtot : 0;
    const vN = c.brushes === 'up' || c.tripped ? 0 : closed ? iN * (RL as number) : emfN;
    // Protección térmica de las escobillas (I²t sobre el umbral).
    if (closed) {
      c.heat = Math.max(0, c.heat + (iN * iN - p.tripA * p.tripA) * h);
      if (c.heat > p.tripHeat && !c.tripped) {
        c.tripped = true;
        errF24(w, 'E35', 'BREAKER_TRIPPED', 'WARN', { a: r2(Math.abs(iN)) });
        bumpF24(w, 'tripped');
        if (run && !run.done && !run.flags.includes('TRIPPED')) run.flags.push('TRIPPED');
      }
    }
    v2 += vN * vN;
    v1 += vN;
    wsum += omN;
    tauHand = tauH;
    // Captura: una muestra cada `stride` subpasos desde el disparo.
    if (run && !run.done && run.t0 >= 0 && stride > 0 && (t + h) >= run.t0 - 1e-12) {
      const kSamp = Math.round(((t + h) - run.t0) * run.rateHz);
      if (Math.abs((t + h) - run.t0 - kSamp / run.rateHz) < h / 2 && kSamp === run.ch.v.length) {
        if (kSamp === 0) startFlags(w, run);
        const nf = p.noiseFactor;
        const vR = p.scope.vRanges[w.scope.vRangeIdx] ?? 2;
        let vv = vN + gaussF24(w) * p.scope.vNoise * nf;
        if (Math.abs(vv) > vR) {
          vv = Math.sign(vv) * vR;
          if (!run.flags.includes('CLIPPED')) run.flags.push('CLIPPED');
        }
        const emfD = delay > 0 ? s * k * omN * Math.sin(r.theta - omN * delay) : emfN;
        const iD = closed ? emfD / Rtot : 0;
        const ii = w.probe.clamped ? w.probe.dir * iD + gaussF24(w) * p.scope.iNoise * nf : 0;
        const tt = tauH + (w.torque.zeroed ? 0 : w.torque.offset) + gaussF24(w) * p.scope.tauNoise * nf;
        run.ch.v.push(Math.round(vv / run.lsb.v));
        run.ch.i.push(Math.round(ii / run.lsb.i));
        run.ch.tau.push(Math.round(tt / run.lsb.tau));
        run.ch.w.push(Math.round(omN / run.lsb.w));
        if (run.ch.v.length >= Math.round(run.window * run.rateHz)) endRun(w, run);
      }
    }
  }
  c.emf = r6(s * k * r.omega * Math.sin(r.theta));
  c.i = r6(closed ? c.emf / Rtot : 0);
  c.v = r6(c.brushes === 'up' || c.tripped ? 0 : closed ? c.i * (RL as number) : c.emf);
  handTorqueCache.set(w, tauHand);
  const H = w.hist;
  H.v2.push(v2 / nSub);
  H.v1.push(v1 / nSub);
  H.w.push(wsum / nSub);
  for (const a of [H.v2, H.v1, H.w]) while (a.length > HIST) a.shift();
  // Captura armada que no encuentra el índice: empieza igual (rotor quieto o muy lento).
  if (run && !run.done && run.t0 < 0 && w.timeS + dt - (w.evidence[`runArm:${run.id}`] ?? 0) > INDEX_WAIT) {
    run.t0 = r6(tStart + dt + dt / p.substeps);
    run.w0 = r6(r.omega);
    startFlags(w, run);
  }
  w.timeS = r6(tStart + dt);
}

export function runF24For(w: F24World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF24World(w);
}

export function f24Summary(w: F24World) {
  return {
    w: r4(w.rotor.omega),
    n: w.rotor.n,
    rps: w.hand.rps,
    pin: w.pinIn,
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

/** Reinicio del caché del par de la mano (pruebas). */
export const resetCachesF24 = () => {
  handTorqueCache = new WeakMap();
};
