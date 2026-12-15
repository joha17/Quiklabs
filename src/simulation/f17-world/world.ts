/**
 * Mundo de F17 — cargas, fuerza de Coulomb y campo eléctrico. Paso fijo determinista de 0,05 s (§6); la escena solo
 * dibuja este estado y envía hechos geométricos.
 *
 * - Cargas: cada conductor (esferas A y B del banco, fuentes c1–c3 del tablero, carga de prueba) guarda su carga en C.
 *   La varilla del generador deja en el conductor que toca la carga de la consigna (con el error de entrega del
 *   generador en el modo realista); la varilla de tierra la descarga. Si las esferas se tocan, se reparten la carga. En el
 *   modo realista la humedad la fuga con una constante de tiempo. El libro de carga cierra exacto (`conservation.ts`).
 * - Banco de Coulomb: la fuerza sobre A sale de las cargas y de la separación verdadera de centros: carga puntual
 *   (curricular) o esferas conductoras con la inducción de primer orden (realista); con la pantalla a tierra en medio, A
 *   solo siente su imagen. El sensor es un voladizo de segundo orden (3 Hz) que se muestrea a su tasa: la lectura es la
 *   media del último segundo, con cero, escala, proyección por inclinación, rango, resolución y ruido. El soporte sin
 *   trabar corre con la fuerza (cambia r); el carro que golpea la esfera A deja el voladizo corrido.
 * - Tablero de campo: fuerza sobre la carga de prueba = q·ΣE⃗ᵢ más la atracción por los dipolos que induce en las
 *   fuentes (sesgo de una carga de prueba grande); potencial del electrómetro = Σke·qᵢ/rᵢ, con un potencial flotante si
 *   no tiene el cable de tierra.
 * - Papel conductor: ∇·(σ∇V) = 0 con los electrodos como frontera (`models/f17/paper.ts`); la fuente fija los
 *   electrodos según su cableado y el voltímetro mide la punta respecto de su COM.
 */
import type { F17Command, F17DispatchResult, PpeItem } from './commands';
import type {
  ChargeId, ElectrodeId, F17Object, F17Params, F17Setup, F17World, Pose, ReadingF17, SourceId, Terminal,
} from './types';
import { hashRandom } from '../core/rng';
import { bumpF17, emitF17, errF17, flagF17, gaussF17, rearmErrF17 } from './events';
import { CHARGE_IDS, chargeResidualF17, conservedTotalsF17, totalChargeF17 } from './conservation';
import { GEOF17, collidesF17, electrodeBox, onPaper, probeBox, separationCm, sourceRoom, sphereAX } from './geometry';
import { quantizeReading } from '../instruments/force-sensor';
import { coulombForce, imageForce, sphereForce } from '../models/f17/equations';
import { phiAt, solvePaper } from '../models/f17/paper';

export { emitF17, latchF17, rearmF17, bumpF17, flagF17, errF17 } from './events';
export { conservedTotalsF17, chargeResidualF17, totalChargeF17 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const half = (x: number) => Math.round(x * 2) / 2;
const G = GEOF17;
const quant = quantizeReading;

/** Subpasos del voladizo del sensor por paso de 0,05 s. */
const SUBSTEPS = 10;
/** Ventana de la media del sensor de fuerza (s) e instante tras mover el carro en que la lectura incorpora el movimiento (s). */
const WINDOW_S = 1;
const MOVING_S = 0.5;
/** Un acercamiento de más de 1 cm en un solo gesto hasta el contacto es un golpe (F17-E39). */
const SLAM_CM = 1;
/** Carga (C) bajo la cual un conductor se considera descargado. */
const NEUTRAL_C = 0.5e-9;

/** Escenarios docentes (§10). */
export const SF17 = {
  OPPOSITE: 'F17-S01_opposite_charges',
  EQUAL: 'F17-S02_equal_charges',
  THIRD: 'F17-S03_third_charge',
  DIPOLE: 'F17-S04_paper_dipole',
  PLATES: 'F17-S05_paper_plates',
  REVERSED: 'F17-S06_source_reversed',
  CLOSE: 'F17-S07_close_separation',
  FAR: 'F17-S08_far_separation',
  PROBE_OFFSET: 'F17-S09_probe_offset',
  ELECTRODE_OFF: 'F17-S10_electrode_misplaced',
  NONUNIFORM: 'F17-S11_nonuniform_paper',
  WEAK_TEST: 'F17-S12_weak_test_charge',
} as const;

export interface F17WorldSpec {
  objects: F17Object[];
  scenarios: string[];
  mode: string;
}

/** Posiciones de protocolo de las fuentes del tablero, de la sonda y del lápiz (cm del tablero). */
export const SOURCE_HOME: Record<SourceId, { gx: number; gy: number }> = { c1: { gx: 12, gy: 18 }, c2: { gx: 38, gy: 18 }, c3: { gx: 25, gy: 30 } };
export const PROBE_HOME = { gx: 25, gy: 8 };
export const VPROBE_HOME = { gx: 45, gy: 32 };
/** Electrodos de protocolo (cm del papel). */
export const ELECTRODES_HOME = { point: { elecL: { px: 12, py: 17.5 }, elecR: { px: 38, py: 17.5 } }, bar: { elecL: { px: 10, py: 17.5 }, elecR: { px: 40, py: 17.5 } } };

// ─────────────────────────── Creación ───────────────────────────

export function createF17World(spec: F17WorldSpec, seed: number, params: F17Params): F17World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F17Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const sign = (k: string) => (h(k) > 0 ? 1 : -1);
  const realistic = params.scientificMode === 'REALISTIC';
  const p: F17Params = structuredClone(params);
  /** Magnitud entre 50 % y 100 % del máximo, con signo, solo en el modo realista. */
  const span = (k: string, a: number) => (realistic ? r6(sign(k) * a * (0.5 + (h(`${k}m`) + 0.5) * 0.5)) : 0);
  const protocol = {
    qA: has(SF17.EQUAL) ? 20 : 10,
    qB: has(SF17.EQUAL) ? 20 : -20,
    c1: 10,
    c2: -10,
    c3: has(SF17.THIRD) ? -15 : 15,
    probe: has(SF17.WEAK_TEST) ? 0.5 : 2,
  };
  const kind: 'point' | 'bar' = has(SF17.PLATES) ? 'bar' : 'point';
  const elec = structuredClone(ELECTRODES_HOME[kind]);
  if (has(SF17.DIPOLE)) {
    elec.elecL.px = 8;
    elec.elecR.px = 42;
  }
  if (has(SF17.ELECTRODE_OFF)) elec.elecR.py = 21.5;
  const sources = {
    c1: { ...SOURCE_HOME.c1, on: true },
    c2: { ...SOURCE_HOME.c2, on: true },
    c3: { ...(has(SF17.THIRD) ? { gx: 16, gy: 30 } : SOURCE_HOME.c3), on: false },
  };
  const w: F17World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    q: { A: 0, B: 0, c1: 0, c2: 0, c3: 0, probe: 0 },
    ledger: { delivered: 0, grounded: 0, leaked: 0 },
    protocol,
    chargeVersion: 1,
    gen: { setNc: 0, bias: realistic ? r6(2 * p.gen.biasMax * h('gen')) : 0 },
    coulomb: { railCm: has(SF17.CLOSE) ? 5 : has(SF17.FAR) ? 40 : 20, driftCm: 0, movedT: -10, shieldIn: false, calIn: false },
    force: {
      connected: false, secured: false, zeroed: false, zeroLoaded: false, offsetN: span('fo', p.force.offsetN),
      scale: realistic ? r6(1 + sign('fk') * (p.force.uncalScale - 1) * (0.6 + (h('fkm') + 0.5) * 0.4)) : 1,
      calibrated: false, tiltDeg: 0, rangeIdx: 0, rateHz: p.force.rates[p.force.rates.length - 1] ?? 20, knocked: false, u: 0, du: 0, samples: [], nextSampleT: 0,
    },
    board: { sources, probe: { ...PROBE_HOME }, vprobe: { ...VPROBE_HOME, on: true }, version: 1 },
    probeSensor: { connected: false, zeroed: false, zeroLoaded: false, offsetX: span('px', p.probe.offsetN), offsetY: span('py', p.probe.offsetN), settleUntil: 0 },
    electrometer: { grounded: false, floatV: realistic ? r1(sign('fv') * p.electrometer.floatV * (0.75 + (h('fvm') + 0.5) * 0.5)) : p.electrometer.floatV, settleUntil: 0 },
    paper: { kind, elec, sigmaGrad: has(SF17.NONUNIFORM) ? 1.5 : 0, version: 1, changedT: -10 },
    supply: { on: false, setV: 0, wires: has(SF17.REVERSED) ? { elecL: '+', elecR: '-' } : { elecL: null, elecR: null } },
    meter: { mode: 'V', com: null, zeroed: false, offsetV: has(SF17.PROBE_OFFSET) ? 0.15 : span('mo', p.meter.offsetV) },
    tip: { px: 25, py: 2, pressed: false },
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    initialTotals: { chargeC: 0 },
  };
  w.initialTotals = { chargeC: totalChargeF17(w) };
  return w;
}

// ─────────────────────────── Consultas ───────────────────────────

const realisticOf = (w: F17World) => w.params.scientificMode === 'REALISTIC';

/** Fuerza verdadera sobre la esfera A a lo largo del eje del banco (N, + repulsión: aleja A de B). */
export function coulombTrueF17(w: F17World): number {
  const p = w.params;
  const qA = w.q.A;
  const qB = w.q.B;
  if (w.coulomb.shieldIn) {
    // La pantalla a tierra corta la acción de B: A solo siente su imagen en el plano (atracción hacia la pantalla, −).
    const d = (G.shield.x - sphereAX(w)) / 100;
    return -imageForce(qA, d, p.ke);
  }
  const r = separationCm(w) / 100;
  const f = realisticOf(w) ? sphereForce(qA, qB, Math.max(r, 2 * p.sphereR + 1e-6), p.sphereR, p.ke) : coulombForce(qA, qB, r, p.ke);
  return Number.isFinite(f) ? f : 0;
}

/** Entrada mecánica del voladizo (N): la fuerza de Coulomb más la pesa patrón colgada del gancho. */
const forceInput = (w: F17World) => coulombTrueF17(w) + (w.coulomb.calIn ? w.params.calMassKg * w.params.g : 0);

/** Indicación instantánea del sensor (N, sin cuantizar ni recortar). */
const forceShown = (w: F17World, u = w.force.u) => u * Math.cos(w.force.tiltDeg * DEG) * w.force.scale + w.force.offsetN;

const forceRange = (w: F17World) => w.params.force.ranges[w.force.rangeIdx] ?? w.params.force.ranges[0];
const forceRes = (w: F17World) => w.params.force.res[w.force.rangeIdx] ?? w.params.force.res[0];

/** Lo que muestra la pantalla del sensor ahora (N, cuantizado y recortado; NaN sin conectar). */
export function forceDisplayF17(w: F17World): number {
  if (!w.force.connected) return NaN;
  const lim = forceRange(w);
  const last = w.force.samples.length ? w.force.samples[w.force.samples.length - 1][1] : forceShown(w);
  return quant(clamp(last, -lim, lim), forceRes(w));
}

/** ¿Las esferas se tocan? */
export const spheresTouchF17 = (w: F17World) => separationCm(w) <= w.params.rMinCm + 1e-6;

/** Conductores del tablero con su posición (m) y carga (C): las fuentes en sus clavijas. */
function boardCharges(w: F17World): Array<{ id: SourceId; q: number; x: number; y: number }> {
  return (['c1', 'c2', 'c3'] as const).filter((id) => w.board.sources[id].on).map((id) => ({ id, q: w.q[id], x: w.board.sources[id].gx / 100, y: w.board.sources[id].gy / 100 }));
}

/** Fuerza verdadera sobre la carga de prueba (N, ejes del tablero): q·ΣE más la atracción de los dipolos inducidos en las fuentes. */
export function probeTrueF17(w: F17World): { fx: number; fy: number } {
  const p = w.params;
  const qt = w.q.probe;
  const x = w.board.probe.gx / 100;
  const y = w.board.probe.gy / 100;
  let fx = 0;
  let fy = 0;
  for (const c of boardCharges(w)) {
    const dx = x - c.x;
    const dy = y - c.y;
    const d = Math.hypot(dx, dy);
    if (d <= 0) continue;
    const kq = (p.ke * c.q * qt) / (d * d * d);
    // Dipolo inducido en la fuente (radio R) por la carga de prueba: atracción 2ke·R³q²/d⁵ hacia la fuente.
    const img = (2 * p.ke * p.beadR ** 3 * qt * qt) / d ** 6;
    fx += kq * dx - img * dx;
    fy += kq * dy - img * dy;
  }
  return { fx, fy };
}

/** Potencial verdadero en el lápiz del electrómetro (V respecto del infinito). */
export function potentialTrueF17(w: F17World): number {
  const p = w.params;
  const x = w.board.vprobe.gx / 100;
  const y = w.board.vprobe.gy / 100;
  let v = 0;
  const all = [...boardCharges(w), { q: w.q.probe, x: w.board.probe.gx / 100, y: w.board.probe.gy / 100 }];
  for (const c of all) {
    const d = Math.max(Math.hypot(x - c.x, y - c.y), 1e-3);
    v += (p.ke * c.q) / d;
  }
  return v;
}

/** Potencial de un electrodo respecto del borne «−» (V), o null si su cable está suelto. */
export function electrodeVF17(w: F17World, id: ElectrodeId): number | null {
  const t = w.supply.wires[id];
  if (t === '+') return w.supply.on ? w.supply.setV : 0;
  if (t === '-') return 0;
  return null;
}

/** Potencial verdadero del papel en (px, py) respecto del borne «−» (V); NaN fuera del papel. */
export function paperVF17(w: F17World, px: number, py: number): number {
  if (!onPaper(px, py)) return NaN;
  const vl = electrodeVF17(w, 'elecL');
  const vr = electrodeVF17(w, 'elecR');
  if (vl === null && vr === null) return 0;
  if (vl === null) return vr!;
  if (vr === null || vl === vr) return vl;
  const pp = w.params.paper;
  const sol = solvePaper({ kind: w.paper.kind, L: w.paper.elec.elecL, R: w.paper.elec.elecR, sigmaGrad: w.paper.sigmaGrad, w: pp.w, h: pp.h, step: pp.step });
  return vl + (vr - vl) * phiAt(sol, px, py);
}

/** Potencial del electrodo del COM (V respecto de «−»): si el electrodo está suelto, el del papel (flotante). */
function comV(w: F17World): number {
  const c = w.meter.com;
  if (!c) return NaN;
  const v = electrodeVF17(w, c);
  if (v !== null) return v;
  const e = w.paper.elec[c];
  return paperVF17(w, e.px, e.py);
}

/** Lo que muestra el voltímetro ahora (V; NaN si no hay contacto o el COM está suelto). */
export function meterDisplayF17(w: F17World): number {
  const m = w.meter;
  if (m.mode !== 'V' || !m.com || !w.tip.pressed || !onPaper(w.tip.px, w.tip.py)) return NaN;
  return quant(paperVF17(w, w.tip.px, w.tip.py) - comV(w) + m.offsetV, w.params.meter.resV);
}

/** Lo que muestra la fuente (V). */
export const supplyDisplayF17 = (w: F17World) => (w.supply.on ? quant(w.supply.setV, w.params.supply.resV) : 0);

/** Lo que muestra el electrómetro (V). */
export function electrometerDisplayF17(w: F17World): number {
  const v = potentialTrueF17(w) + (w.electrometer.grounded ? 0 : w.electrometer.floatV);
  const lim = w.params.electrometer.rangeV;
  return quant(clamp(v, -lim, lim), w.params.electrometer.resV);
}

/** Lo que muestra la interfaz de la sonda de campo (N por eje; NaN sin conectar). */
export function probeDisplayF17(w: F17World): { fx: number; fy: number } {
  if (!w.probeSensor.connected) return { fx: NaN, fy: NaN };
  const f = probeTrueF17(w);
  const lim = w.params.probe.rangeN;
  const res = w.params.probe.resN;
  return { fx: quant(clamp(f.fx + w.probeSensor.offsetX, -lim, lim), res), fy: quant(clamp(f.fy + w.probeSensor.offsetY, -lim, lim), res) };
}

/** ¿El sensor de fuerza oscila todavía (deflexión lejos de la fuerza aplicada)? */
export const forceRingingF17 = (w: F17World) => w.force.connected && Math.abs(w.force.u - forceInput(w)) > 5 * forceRes(w);

/** ¿Hay energía en el puesto (fuente encendida o algún conductor cargado)? */
export const energizedF17 = (w: F17World) => w.supply.on || CHARGE_IDS.some((k) => Math.abs(w.q[k]) > NEUTRAL_C);

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F17Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F17Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'supplyPower', 'setVoltage', 'setMeterMode', 'pressTip', 'groundSphere', 'connectLead', 'connectCom',
]);
/** Comandos que cambian la configuración de los instrumentos (nueva versión de configuración). */
const CONFIG = new Set<F17Command['type']>(['connectForce', 'zeroForce', 'calibrateForce', 'tiltForce', 'setForceRange', 'setForceRate', 'connectProbe', 'zeroProbe', 'groundElectrometer', 'setMeterMode', 'zeroMeter', 'connectCom']);

export function dispatchF17(w: F17World, cmd: F17Command): F17DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && cmd.type === 'supplyPower' && cmd.on) return { ok: false, code: 'BLOCKED' };
  const snap = configSnap(w);
  const versions = `${w.chargeVersion}|${w.board.version}|${w.paper.version}`;
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type) && configSnap(w) !== snap) w.configVersion++;
  if (`${w.chargeVersion}|${w.board.version}|${w.paper.version}` !== versions) w.trial++;
  return res;
}

const configSnap = (w: F17World) => {
  const f = w.force;
  return `${f.connected}|${f.offsetN}|${f.scale}|${f.tiltDeg}|${f.rangeIdx}|${f.rateHz}|${w.probeSensor.connected}|${w.probeSensor.offsetX}|${w.electrometer.grounded}|${w.meter.mode}|${w.meter.offsetV}|${w.meter.com}`;
};

function route(w: F17World, cmd: F17Command): F17DispatchResult {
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
    // A — generador y varillas
    case 'setCharge':
      w.gen.setNc = r1(clamp(num(cmd.nc), -p.gen.maxNc, p.gen.maxNc));
      emitF17(w, 'CHARGE_SET', 'INFO', { nc: w.gen.setNc });
      return { ok: true };
    case 'chargeSphere':
      return chargeSphere(w, cmd.target);
    case 'groundSphere':
      return groundSphere(w, cmd.target);
    // B — banco de Coulomb
    case 'moveCarriage':
      return moveCarriage(w, num(cmd.rCm, w.coulomb.railCm));
    case 'connectForce': {
      const f = w.force;
      f.connected = !!cmd.on;
      f.samples = [];
      f.nextSampleT = w.timeS;
      emitF17(w, cmd.on ? 'FORCE_CONNECTED' : 'FORCE_DISCONNECTED', 'INFO');
      return { ok: true };
    }
    case 'secureSensor':
      w.force.secured = !!cmd.on;
      if (cmd.on) rearmErrF17(w, 'E28');
      emitF17(w, cmd.on ? 'SENSOR_SECURED' : 'SENSOR_RELEASED', 'INFO');
      return { ok: true };
    case 'zeroForce':
      return zeroForce(w);
    case 'placeCalMass': {
      if (cmd.on && w.coulomb.calIn) return { ok: true };
      w.coulomb.calIn = !!cmd.on;
      emitF17(w, cmd.on ? 'CALMASS_ON' : 'CALMASS_OFF', 'INFO', { mg: r1(p.calMassKg * 1e6) });
      return { ok: true };
    }
    case 'calibrateForce':
      return calibrateForce(w);
    case 'tiltForce': {
      const deg = r1(clamp(num(cmd.deg), -p.force.tiltMax, p.force.tiltMax));
      w.force.tiltDeg = deg;
      if (Math.abs(deg) < 0.05) rearmErrF17(w, 'E26');
      return { ok: true };
    }
    case 'setForceRange': {
      const i = Math.round(num(cmd.idx));
      if (i < 0 || i >= p.force.ranges.length) return { ok: false, code: 'BAD_RANGE' };
      w.force.rangeIdx = i;
      emitF17(w, 'FORCE_RANGE_SET', 'INFO', { mn: r2(p.force.ranges[i] * 1000) });
      return { ok: true };
    }
    case 'setForceRate': {
      const hz = Math.round(num(cmd.hz));
      if (!p.force.rates.includes(hz)) return { ok: false, code: 'BAD_RATE' };
      w.force.rateHz = hz;
      w.force.samples = [];
      w.force.nextSampleT = w.timeS;
      emitF17(w, 'FORCE_RATE_SET', 'INFO', { hz });
      return { ok: true };
    }
    case 'placeShield':
      return placeShield(w, !!cmd.on);
    case 'readForce':
      return readForce(w);
    case 'readRuler':
      return readRuler(w, num(cmd.viewDeg));
    case 'readGap':
      return readGap(w);
    // C — tablero de campo
    case 'placeSource':
      return placeSource(w, cmd.id, !!cmd.on);
    case 'moveSource':
      return moveSource(w, cmd.id, num(cmd.gx, NaN), num(cmd.gy, NaN));
    case 'moveProbe':
      return moveProbe(w, num(cmd.gx, NaN), num(cmd.gy, NaN));
    case 'connectProbe':
      w.probeSensor.connected = !!cmd.on;
      w.probeSensor.settleUntil = w.timeS + p.probe.settleS;
      emitF17(w, cmd.on ? 'PROBE_CONNECTED' : 'PROBE_DISCONNECTED', 'INFO');
      return { ok: true };
    case 'zeroProbe':
      return zeroProbe(w);
    case 'readProbe':
      return readProbe(w, cmd.axis === 'y' ? 'y' : 'x');
    case 'moveVProbe':
      return moveVProbe(w, num(cmd.gx, NaN), num(cmd.gy, NaN));
    case 'groundElectrometer':
      w.electrometer.grounded = !!cmd.on;
      w.electrometer.settleUntil = w.timeS + p.electrometer.settleS;
      if (cmd.on) rearmErrF17(w, 'E13');
      emitF17(w, cmd.on ? 'ELECTROMETER_GROUNDED' : 'ELECTROMETER_FLOATING', 'INFO');
      return { ok: true };
    case 'readPotential':
      return readPotential(w);
    // D/E — papel, fuente y voltímetro
    case 'moveElectrode':
      return moveElectrode(w, cmd.id, num(cmd.px, NaN), num(cmd.py, NaN));
    case 'connectLead':
      return connectLead(w, cmd.id, cmd.to);
    case 'connectCom': {
      const to = cmd.to === 'elecL' || cmd.to === 'elecR' ? cmd.to : null;
      w.meter.com = to;
      emitF17(w, to ? 'COM_CONNECTED' : 'COM_DISCONNECTED', 'INFO', to ? { target: to } : undefined);
      return { ok: true };
    }
    case 'supplyPower':
      return supplyPower(w, !!cmd.on);
    case 'setVoltage':
      return setVoltage(w, num(cmd.v, w.supply.setV));
    case 'readSupply':
      return readSupply(w);
    case 'setMeterMode': {
      w.meter.mode = cmd.mode === 'A' ? 'A' : 'V';
      emitF17(w, 'METER_MODE_SET', 'INFO', { mode: w.meter.mode });
      checkShort(w);
      return { ok: true };
    }
    case 'zeroMeter':
      return zeroMeter(w);
    case 'moveTip':
      return moveTip(w, num(cmd.px, NaN), num(cmd.py, NaN));
    case 'pressTip':
      return pressTip(w, !!cmd.on);
    case 'readVoltage':
      return readVoltage(w);
    // Cierre y seguridad
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on && w.supply.on) {
        w.supply.on = false;
        paperChanged(w, false);
      }
      emitF17(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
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

function startWork(w: F17World): F17DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF17(w, `err:${PPE_ERR[k][0]}`);
      emitF17(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF17(w, 'ppe');
  emitF17(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F17World, target: string): F17DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF17(w, `inspected:${target}`);
  const p = w.params;
  switch (o.kind) {
    case 'generator':
      emitF17(w, 'INSPECT_GENERATOR', 'INFO', { nc: p.gen.maxNc });
      break;
    case 'wand':
      emitF17(w, 'INSPECT_WAND', 'INFO');
      break;
    case 'ground':
      emitF17(w, 'INSPECT_GROUND', 'INFO');
      break;
    case 'base':
      emitF17(w, 'INSPECT_BASE', 'INFO', { min: p.rMinCm, max: p.rMaxCm });
      break;
    case 'forceSensor':
      emitF17(w, w.force.secured ? 'INSPECT_FORCE' : 'INSPECT_FORCE_LOOSE', w.force.secured ? 'INFO' : 'WARN', { mn: r2(p.force.ranges[0] * 1000) });
      break;
    case 'sphere':
    case 'carriage':
      emitF17(w, 'INSPECT_SPHERE', 'INFO', { mm: r1(p.sphereR * 2000) });
      break;
    case 'ruler':
      emitF17(w, 'INSPECT_RULER', 'INFO', { cm: p.rulerResCm });
      break;
    case 'caliper':
      emitF17(w, 'INSPECT_CALIPER', 'INFO', { cm: p.caliperResCm });
      break;
    case 'shield':
      emitF17(w, 'INSPECT_SHIELD', 'INFO');
      break;
    case 'calMass':
      emitF17(w, 'INSPECT_CALMASS', 'INFO', { mg: r1(p.calMassKg * 1e6) });
      break;
    case 'board':
      emitF17(w, 'INSPECT_BOARD', 'INFO');
      break;
    case 'bead':
      emitF17(w, 'INSPECT_BEAD', 'INFO', { mm: r1(p.beadR * 2000) });
      break;
    case 'probe':
      emitF17(w, 'INSPECT_PROBE', 'INFO', { mm: r1(p.probeR * 2000) });
      break;
    case 'vprobe':
      emitF17(w, 'INSPECT_VPROBE', 'INFO');
      break;
    case 'electrometer':
      emitF17(w, w.electrometer.grounded ? 'INSPECT_ELECTROMETER' : 'INSPECT_ELECTROMETER_FLOAT', w.electrometer.grounded ? 'INFO' : 'WARN');
      break;
    case 'probeMeter':
      emitF17(w, 'INSPECT_PROBEMETER', 'INFO');
      break;
    case 'paper':
      emitF17(w, 'INSPECT_PAPER', 'INFO', { cm: `${p.paper.w} × ${p.paper.h}` });
      break;
    case 'electrode':
      emitF17(w, 'INSPECT_ELECTRODE', 'INFO');
      break;
    case 'tip':
      emitF17(w, 'INSPECT_TIP', 'INFO');
      break;
    case 'supply':
      emitF17(w, 'INSPECT_SUPPLY', 'INFO', { v: p.supply.safeV });
      break;
    case 'meter':
      emitF17(w, 'INSPECT_METER', 'INFO');
      break;
    default:
      emitF17(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

function setPose(w: F17World, id: string, pose: Pose, support?: string): F17DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

// ─────────────────────────── A — cargas ───────────────────────────

const CHARGE_TARGETS = new Set<ChargeId>(CHARGE_IDS);
const isBench = (t: ChargeId) => t === 'A' || t === 'B';

function chargeChanged(w: F17World, t: ChargeId) {
  if (isBench(t)) w.chargeVersion++;
  else {
    w.board.version++;
    w.probeSensor.settleUntil = Math.max(w.probeSensor.settleUntil, w.timeS + w.params.probe.settleS);
    w.electrometer.settleUntil = Math.max(w.electrometer.settleUntil, w.timeS + w.params.electrometer.settleS);
  }
}

/** La varilla del generador deja en el conductor la carga de la consigna (la diferencia la aporta o la absorbe el generador). */
function chargeSphere(w: F17World, t: ChargeId): F17DispatchResult {
  if (!CHARGE_TARGETS.has(t)) return { ok: false, code: 'NO_OBJECT' };
  const p = w.params;
  const set = w.gen.setNc;
  const q = r6(set * (1 + w.gen.bias) * 1e3) * 1e-12;
  w.ledger.delivered += q - w.q[t];
  w.q[t] = q;
  chargeChanged(w, t);
  if (isBench(t) && spheresTouchF17(w)) shareCharge(w);
  const obj = chargeObj(t);
  const r = addReading(w, {
    kind: 'charge', instrumentId: 'gen01', value: quant(set, p.gen.resNc), unit: 'nC', resolution: p.gen.resNc, uncertainty: p.uB.chargeNc, sourceObjectIds: ['gen01', 'wand01', obj],
    qualityFlags: [], trueValue: q * 1e9, target: t,
  });
  emitF17(w, 'SPHERE_CHARGED', 'INFO', { nc: set, target: obj });
  return { ok: true, id: r.id, value: r.value };
}

export const chargeObj = (t: ChargeId) => (t === 'A' ? 'sphereA' : t === 'B' ? 'sphereB' : t === 'probe' ? 'probe01' : t);

function groundSphere(w: F17World, t: ChargeId): F17DispatchResult {
  if (!CHARGE_TARGETS.has(t)) return { ok: false, code: 'NO_OBJECT' };
  w.ledger.grounded += w.q[t];
  const had = Math.abs(w.q[t]) > NEUTRAL_C;
  w.q[t] = 0;
  chargeChanged(w, t);
  if (isBench(t) && spheresTouchF17(w)) shareCharge(w);
  emitF17(w, 'SPHERE_GROUNDED', 'INFO', { target: chargeObj(t) });
  return { ok: true, value: had ? 1 : 0 };
}

/** Dos esferas iguales en contacto se reparten la carga total (F17-E03). */
function shareCharge(w: F17World) {
  const m = (w.q.A + w.q.B) / 2;
  if (Math.abs(w.q.A - m) < 1e-15 && Math.abs(w.q.B - m) < 1e-15) return;
  w.q.A = m;
  w.q.B = m;
  w.chargeVersion++;
  emitF17(w, 'CHARGE_SHARED', 'WARN', { nc: r2(m * 1e9) });
}

// ─────────────────────────── B — banco de Coulomb ───────────────────────────

function moveCarriage(w: F17World, rail: number): F17DispatchResult {
  const p = w.params;
  const c = w.coulomb;
  const contact = c.driftCm + p.rMinCm;
  let target = r2(clamp(rail, contact, p.rMaxCm));
  let code: string | undefined;
  // La pantalla en su ranura detiene el carro.
  if (c.shieldIn && target < G.shield.minR) {
    target = G.shield.minR;
    code = 'SHIELD_IN';
  }
  const before = c.railCm;
  if (Math.abs(target - before) < 1e-9) return code ? { ok: false, code } : { ok: true };
  c.railCm = target;
  c.movedT = w.timeS;
  if (target <= contact + 1e-6) {
    // Contacto: la carga puntual deja de valer y las esferas se reparten la carga.
    errF17(w, 'E03', 'SPHERES_TOUCH', 'WARN');
    shareCharge(w);
    if (before - target > SLAM_CM) {
      // Golpe del carro contra la esfera A: el voladizo recibe el impulso y queda corrido.
      w.force.du -= 0.05;
      w.force.offsetN += p.force.knockN;
      w.force.knocked = true;
      emitF17(w, 'CARRIAGE_IMPACT', 'WARN');
    }
    if (target < rail - 1e-6 || rail < contact) code = 'CONTACT';
  } else rearmErrF17(w, 'E03');
  return code ? { ok: false, code } : { ok: true };
}

function zeroForce(w: F17World): F17DispatchResult {
  const f = w.force;
  if (!f.connected) return { ok: false, code: 'UNPLUGGED' };
  const res = forceRes(w);
  const shown = f.samples.length ? mean(f.samples.map((s) => s[1])) : forceShown(w);
  f.offsetN -= shown;
  f.zeroed = true;
  // Cero con fuerza aplicada (cargas o pesa): la fuerza del momento queda como sesgo de todas las lecturas.
  f.zeroLoaded = Math.abs(forceInput(w)) > 3 * res || forceRingingF17(w);
  f.knocked = false;
  f.samples = [];
  f.nextSampleT = w.timeS;
  rearmErrF17(w, 'E11');
  rearmErrF17(w, 'E39');
  if (!f.zeroLoaded) flagF17(w, 'forceZeroed');
  emitF17(w, f.zeroLoaded ? 'FORCE_ZEROED_LOADED' : 'FORCE_ZEROED', f.zeroLoaded ? 'WARN' : 'INFO');
  return { ok: true };
}

function calibrateForce(w: F17World): F17DispatchResult {
  const f = w.force;
  const p = w.params;
  if (!f.connected) return { ok: false, code: 'UNPLUGGED' };
  if (!w.coulomb.calIn) return { ok: false, code: 'NO_CALMASS' };
  if (!f.zeroed) return { ok: false, code: 'ZERO_FIRST' };
  if (forceRingingF17(w)) return { ok: false, code: 'UNSTABLE' };
  // El sensor iguala su indicación al peso de la pesa: si hay otra fuerza aplicada, la escala queda sesgada.
  const shown = f.samples.length ? mean(f.samples.map((s) => s[1])) : forceShown(w);
  const ref = p.calMassKg * p.g;
  const raw = shown - f.offsetN;
  if (Math.abs(raw) < ref * 0.2) return { ok: false, code: 'NO_SIGNAL' };
  f.scale = r6(f.scale * (ref / raw));
  f.calibrated = true;
  f.samples = [];
  f.nextSampleT = w.timeS;
  rearmErrF17(w, 'E27');
  flagF17(w, 'forceCalibrated');
  emitF17(w, 'FORCE_CALIBRATED', 'INFO', { mn: r2(ref * 1000 * 1000) / 1000 });
  return { ok: true };
}

function placeShield(w: F17World, on: boolean): F17DispatchResult {
  const c = w.coulomb;
  if (on === c.shieldIn) return { ok: true };
  if (on && separationCm(w) + c.driftCm < G.shield.minR) return { ok: false, code: 'NO_ROOM' };
  c.shieldIn = on;
  c.movedT = w.timeS;
  w.chargeVersion++;
  emitF17(w, on ? 'SHIELD_IN' : 'SHIELD_OUT', 'INFO');
  return { ok: true };
}

const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / Math.max(1, a.length);

// ─────────────────────────── C — tablero ───────────────────────────

const onBoard = (gx: number, gy: number) => gx >= 2 && gx <= G.board.w - 2 && gy >= 2 && gy <= G.board.d - 2;

function placeSource(w: F17World, id: SourceId, on: boolean): F17DispatchResult {
  const s = w.board.sources[id];
  if (!s) return { ok: false, code: 'NO_OBJECT' };
  if (s.on === on) return { ok: true };
  if (on) {
    const prev = { ...s };
    s.on = true;
    if (blockedSource(w, id)) {
      Object.assign(s, prev);
      return { ok: false, code: 'OCCUPIED' };
    }
  } else s.on = false;
  w.board.version++;
  w.probeSensor.settleUntil = Math.max(w.probeSensor.settleUntil, w.timeS + w.params.probe.settleS);
  w.electrometer.settleUntil = Math.max(w.electrometer.settleUntil, w.timeS + w.params.electrometer.settleS);
  emitF17(w, on ? 'SOURCE_PLACED' : 'SOURCE_REMOVED', 'INFO', { target: id });
  return { ok: true };
}

/** ¿La fuente choca con la sonda, el lápiz u otra fuente? */
function blockedSource(w: F17World, id: SourceId): boolean {
  const p = sourceRoom(w, id);
  const r = w.params.beadR * 100;
  return !!collidesF17(w, id, [p.x - r, p.x + r, p.y - r, p.y + r, G.bead.z - r, G.bead.z + r]) || !!collidesF17(w, id, [p.x - 0.4, p.x + 0.4, p.y - 0.4, p.y + 0.4, p.z0, G.bead.z - r]);
}

function moveSource(w: F17World, id: SourceId, gx: number, gy: number): F17DispatchResult {
  const s = w.board.sources[id];
  if (!s) return { ok: false, code: 'NO_OBJECT' };
  if (!s.on) return { ok: false, code: 'NOT_ON_BOARD' };
  if (!Number.isFinite(gx) || !Number.isFinite(gy) || !onBoard(gx, gy)) return { ok: false, code: 'OFF_BOARD' };
  const prev = { gx: s.gx, gy: s.gy };
  s.gx = half(gx);
  s.gy = half(gy);
  if (blockedSource(w, id)) {
    Object.assign(s, prev);
    return { ok: false, code: 'OCCUPIED' };
  }
  if (s.gx !== prev.gx || s.gy !== prev.gy) {
    w.board.version++;
    w.probeSensor.settleUntil = Math.max(w.probeSensor.settleUntil, w.timeS + w.params.probe.settleS);
  }
  return { ok: true };
}

function moveProbe(w: F17World, gx: number, gy: number): F17DispatchResult {
  if (!Number.isFinite(gx) || !Number.isFinite(gy)) return { ok: false, code: 'BAD_POSE' };
  const nx = half(clamp(gx, 2, G.board.w - 2));
  const ny = half(clamp(gy, 2, G.board.d - 2));
  const b = probeBox(nx, ny);
  const pr = w.params.probeR * 100;
  const x = (b[0] + b[1]) / 2;
  const y = (b[2] + b[3]) / 2;
  if (collidesF17(w, 'probe01', b) || collidesF17(w, 'probe01', [x - pr, x + pr, y - pr, y + pr, G.probe.z - pr, G.probe.z + pr])) return { ok: false, code: 'OCCUPIED' };
  const pb = w.board.probe;
  if (pb.gx === nx && pb.gy === ny) return { ok: true };
  pb.gx = nx;
  pb.gy = ny;
  w.board.version++;
  w.probeSensor.settleUntil = w.timeS + w.params.probe.settleS;
  return nx !== gx || ny !== gy ? { ok: false, code: 'EDGE' } : { ok: true };
}

function moveVProbe(w: F17World, gx: number, gy: number): F17DispatchResult {
  if (!Number.isFinite(gx) || !Number.isFinite(gy)) return { ok: false, code: 'BAD_POSE' };
  const nx = half(clamp(gx, 1, G.board.w - 1));
  const ny = half(clamp(gy, 1, G.board.d - 1));
  const x = G.board.x0 + nx;
  const y = G.board.y0 + ny;
  const r = G.vprobe.r;
  if (collidesF17(w, 'vprobe01', [x - r, x + r, y - r, y + r, G.board.h, G.board.h + G.vprobe.h])) return { ok: false, code: 'OCCUPIED' };
  w.board.vprobe.gx = nx;
  w.board.vprobe.gy = ny;
  w.electrometer.settleUntil = w.timeS + w.params.electrometer.settleS;
  return { ok: true };
}

function zeroProbe(w: F17World): F17DispatchResult {
  const s = w.probeSensor;
  if (!s.connected) return { ok: false, code: 'UNPLUGGED' };
  const f = probeTrueF17(w);
  s.offsetX = -f.fx;
  s.offsetY = -f.fy;
  s.zeroed = true;
  s.zeroLoaded = Math.hypot(f.fx, f.fy) > 3 * w.params.probe.resN;
  rearmErrF17(w, 'E21');
  if (!s.zeroLoaded) flagF17(w, 'probeZeroed');
  emitF17(w, s.zeroLoaded ? 'PROBE_ZEROED_LOADED' : 'PROBE_ZEROED', s.zeroLoaded ? 'WARN' : 'INFO');
  return { ok: true };
}

// ─────────────────────────── D/E — papel, fuente y voltímetro ───────────────────────────

/** Cambio de frontera del papel: nueva versión; con la fuente encendida, transitorio y mapa no comparable (F17-E07). */
function paperChanged(w: F17World, boundary: boolean) {
  w.paper.version++;
  if (boundary && w.supply.on) {
    w.paper.changedT = w.timeS;
    errF17(w, 'E07', 'BOUNDARY_CHANGED_LIVE', 'WARN');
  }
}

function moveElectrode(w: F17World, id: ElectrodeId, px: number, py: number): F17DispatchResult {
  const e = w.paper.elec[id];
  if (!e) return { ok: false, code: 'NO_OBJECT' };
  if (!Number.isFinite(px) || !Number.isFinite(py)) return { ok: false, code: 'BAD_POSE' };
  const nx = half(clamp(px, 1, G.paper.w - 1));
  const ny = half(clamp(py, w.paper.kind === 'bar' ? G.electrode.barHalfL : 1, G.paper.h - (w.paper.kind === 'bar' ? G.electrode.barHalfL : 1)));
  if (nx === e.px && ny === e.py) return { ok: true };
  const prev = { ...e };
  e.px = nx;
  e.py = ny;
  if (collidesF17(w, id, electrodeBox(w, id))) {
    Object.assign(e, prev);
    return { ok: false, code: 'OCCUPIED' };
  }
  paperChanged(w, true);
  if (!w.supply.on) rearmErrF17(w, 'E07');
  return { ok: true };
}

function connectLead(w: F17World, id: ElectrodeId, to: Terminal | null): F17DispatchResult {
  if (id !== 'elecL' && id !== 'elecR') return { ok: false, code: 'NO_OBJECT' };
  const t = to === '+' || to === '-' ? to : null;
  if (w.supply.wires[id] === t) return { ok: true };
  w.supply.wires[id] = t;
  paperChanged(w, true);
  emitF17(w, t ? 'LEAD_CONNECTED' : 'LEAD_DISCONNECTED', 'INFO', { target: id, terminal: t ?? '—' });
  checkShort(w);
  return { ok: true };
}

function supplyPower(w: F17World, on: boolean): F17DispatchResult {
  const s = w.supply;
  if (s.on === on) return { ok: true };
  s.on = on;
  paperChanged(w, false);
  if (!on) rearmErrF17(w, 'E07');
  emitF17(w, on ? 'SUPPLY_ON' : 'SUPPLY_OFF', 'INFO', { v: s.setV });
  if (on && s.setV > w.params.supply.safeV + 1e-9) return trip(w, 'OVERVOLTAGE');
  checkShort(w);
  return { ok: true };
}

function setVoltage(w: F17World, v: number): F17DispatchResult {
  const p = w.params;
  const nv = r2(clamp(v, 0, p.supply.maxV));
  if (nv === w.supply.setV) return { ok: true };
  w.supply.setV = nv;
  if (w.supply.on) paperChanged(w, false);
  if (w.supply.on && nv > p.supply.safeV + 1e-9) return trip(w, 'OVERVOLTAGE');
  return { ok: true };
}

/** Disyuntor de la fuente: apaga la salida y bloquea el puesto hasta corregir y reconocer. */
function trip(w: F17World, code: 'OVERVOLTAGE' | 'METER_SHORT'): F17DispatchResult {
  w.supply.on = false;
  paperChanged(w, false);
  w.safety.block = { code, since: w.timeS };
  if (code === 'OVERVOLTAGE') errF17(w, 'E18', 'SUPPLY_OVERVOLTAGE', 'CRITICAL', { v: w.supply.setV });
  else errF17(w, 'E04', 'METER_SHORT', 'CRITICAL');
  bumpF17(w, code === 'OVERVOLTAGE' ? 'overvoltage' : 'short');
  return { ok: false, code };
}

/** Amperímetro con la punta sobre el papel energizado: cortocircuito entre la punta y el COM (F17-E04). */
function checkShort(w: F17World) {
  if (w.meter.mode === 'A' && w.tip.pressed && onPaper(w.tip.px, w.tip.py) && w.meter.com && w.supply.on && !w.safety.block) {
    const vl = electrodeVF17(w, 'elecL');
    const vr = electrodeVF17(w, 'elecR');
    if (vl !== null || vr !== null) trip(w, 'METER_SHORT');
  }
}

function zeroMeter(w: F17World): F17DispatchResult {
  const m = w.meter;
  if (m.mode !== 'V') return { ok: false, code: 'METER_MODE' };
  if (!m.com) return { ok: false, code: 'UNPLUGGED' };
  if (!w.tip.pressed || !onPaper(w.tip.px, w.tip.py)) return { ok: false, code: 'NO_CONTACT' };
  // Con la fuente apagada todo el papel está al potencial del COM: lo que muestra es el corrimiento propio.
  const shown = paperVF17(w, w.tip.px, w.tip.py) - comV(w);
  m.offsetV = -shown;
  m.zeroed = true;
  const loaded = Math.abs(shown) > 2 * w.params.meter.resV;
  if (loaded) emitF17(w, 'METER_ZEROED_LOADED', 'WARN');
  else {
    rearmErrF17(w, 'E21');
    flagF17(w, 'meterZeroed');
    emitF17(w, 'METER_ZEROED', 'INFO');
  }
  if (loaded) w.evidence.meterZeroLoaded = 1;
  else delete w.evidence.meterZeroLoaded;
  return { ok: true };
}

function moveTip(w: F17World, px: number, py: number): F17DispatchResult {
  if (!Number.isFinite(px) || !Number.isFinite(py)) return { ok: false, code: 'BAD_POSE' };
  const nx = half(clamp(px, -4, G.paper.w + 2));
  const ny = half(clamp(py, -1, G.paper.h + 1));
  const prev = { px: w.tip.px, py: w.tip.py };
  w.tip.px = nx;
  w.tip.py = ny;
  const hit = collidesF17(w, 'tip01', [paperX0(nx) - G.tip.r, paperX0(nx) + G.tip.r, paperY0(ny) - G.tip.r, paperY0(ny) + G.tip.r, G.paperBoard.h, G.paperBoard.h + G.tip.h], 0.02, ['paper01']);
  if (hit) {
    Object.assign(w.tip, prev);
    return { ok: false, code: 'OCCUPIED' };
  }
  checkShort(w);
  return { ok: true };
}

const paperX0 = (px: number) => G.paper.x0 + px;
const paperY0 = (py: number) => G.paper.y0 + py;

function pressTip(w: F17World, on: boolean): F17DispatchResult {
  if (w.tip.pressed === on) return { ok: true };
  w.tip.pressed = on;
  if (on && !onPaper(w.tip.px, w.tip.py)) emitF17(w, 'TIP_OFF_PAPER', 'WARN');
  checkShort(w);
  return { ok: true };
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF17['kind'], string> = { charge: 'q', ruler: 'x', gap: 'g', force: 'F', probeForce: 'P', potential: 'V', voltage: 'U', supply: 'S' };

function setupOf(w: F17World): F17Setup {
  const s = w.board.sources;
  return {
    rCm: r6(separationCm(w)),
    railCm: w.coulomb.railCm,
    chargeVersion: w.chargeVersion,
    sources: (['c1', 'c2', 'c3'] as const).filter((k) => s[k].on).join('+'),
    probeGx: w.board.probe.gx,
    probeGy: w.board.probe.gy,
    boardVersion: w.board.version,
    paperVersion: w.paper.version,
    supplyV: w.supply.on ? w.supply.setV : 0,
    qA: r6(w.q.A * 1e9),
    qB: r6(w.q.B * 1e9),
  };
}

function addReading(w: F17World, r: Omit<ReadingF17, 'id' | 't' | 'tick' | 'trialId' | 'configVersion' | 'setup'> & { configVersion?: number }): ReadingF17 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF17 = {
    ...r, setup: setupOf(w), configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`,
    trialId: `T${w.chargeVersion}.${w.board.version}.${w.paper.version}`, t: w.timeS, tick: w.tick,
  };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  for (const k of ['px', 'py'] as const) if (reading[k] !== undefined && reading[k] !== null && !Number.isFinite(reading[k]!)) reading[k] = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

/** Bandera de calidad → error de técnica que la explica. */
const FLAG_ERR: Record<string, [string, string]> = {
  CONTACT: ['E03', 'SPHERES_TOUCH'],
  REVERSED: ['E05', 'POLARITY_REVERSED'],
  NO_ZERO: ['E11', 'NOT_ZEROED'],
  ZERO_LOADED: ['E11', 'NOT_ZEROED'],
  PERTURBING: ['E12', 'TEST_CHARGE_LARGE'],
  NO_REF: ['E13', 'NO_REFERENCE'],
  SAME_NET: ['E15', 'SAME_NET'],
  NO_CONTACT: ['E16', 'TIP_NOT_PRESSED'],
  MOVING: ['E17', 'READ_WHILE_MOVING'],
  PROBE_NO_ZERO: ['E21', 'PROBE_NOT_ZEROED'],
  METER_NO_ZERO: ['E21', 'PROBE_NOT_ZEROED'],
  CAL_MASS_ON: ['E21', 'PROBE_NOT_ZEROED'],
  CLIPPED: ['E22', 'SENSOR_SATURATED'],
  UNPLUGGED: ['E23', 'NO_SIGNAL'],
  OPEN_CIRCUIT: ['E23', 'NO_SIGNAL'],
  LOW_RATE: ['E24', 'LOW_RATE'],
  SHIELDED: ['E25', 'VIEW_OCCLUDED'],
  TILTED: ['E26', 'SENSOR_TILTED'],
  UNCALIBRATED: ['E27', 'SENSOR_UNCALIBRATED'],
  DRIFT: ['E28', 'SUPPORT_DRIFT'],
  PARALLAX: ['E29', 'RULER_PARALLAX'],
  UNSTABLE: ['E30', 'READ_BEFORE_STABLE'],
  TRANSIENT: ['E30', 'READ_BEFORE_STABLE'],
  POST_IMPACT: ['E39', 'READ_AFTER_IMPACT'],
};
export const FLAG_ERR_F17 = FLAG_ERR;

const raiseFlags = (w: F17World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF17(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF17(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

function readForce(w: F17World): F17DispatchResult {
  const p = w.params;
  const f = w.force;
  const flags: string[] = [];
  const res = forceRes(w);
  const lim = forceRange(w);
  const truth = coulombTrueF17(w);
  let value = NaN;
  if (!f.connected) flags.push('UNPLUGGED');
  else {
    const win = f.samples.length ? f.samples.map((s) => s[1]) : [forceShown(w)];
    const clipped = win.some((v) => Math.abs(v) > lim);
    const vals = win.map((v) => clamp(v, -lim, lim));
    value = quant(mean(vals) * 1000, res * 1000);
    if (clipped) flags.push('CLIPPED');
    const spread = Math.max(...vals) - Math.min(...vals);
    const ringing = Math.abs(f.u - forceInput(w)) > 3 * res;
    if (f.rateHz < 2 * p.force.f0 && ringing) flags.push('LOW_RATE');
    else if (spread > 6 * res || (f.rateHz >= 2 * p.force.f0 && Math.abs(f.u - forceInput(w)) > 5 * res)) flags.push('UNSTABLE');
    if (!f.zeroed) flags.push('NO_ZERO');
    else if (f.zeroLoaded) flags.push('ZERO_LOADED');
    if (!f.calibrated) flags.push('UNCALIBRATED');
    if (Math.abs(f.tiltDeg) >= 0.5) flags.push('TILTED');
    if (f.knocked) flags.push('POST_IMPACT');
    if (w.coulomb.calIn) flags.push('CAL_MASS_ON');
  }
  if (w.timeS - w.coulomb.movedT < MOVING_S) flags.push('MOVING');
  if (w.coulomb.shieldIn) flags.push('SHIELDED');
  if (!f.secured && Math.abs(w.coulomb.driftCm) > 0.02) flags.push('DRIFT');
  if (spheresTouchF17(w)) flags.push('CONTACT');
  else if (separationCm(w) < 5) flags.push('NEAR_FIELD');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'force01');
  const r = addReading(w, {
    kind: 'force', instrumentId: 'force01', value, unit: 'mN', resolution: res * 1000, uncertainty: p.uB.forceMn, sourceObjectIds: ['force01', 'sphereA', 'sphereB'], qualityFlags: qf,
    trueValue: truth * 1000, target: 'A',
  });
  emitF17(w, 'FORCE_READ', warnIf(qf), { mn: value });
  return { ok: true, id: r.id, value };
}

function readRuler(w: F17World, viewDeg: number): F17DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 5) {
    // El índice del carro va separado de la escala: mirado de costado se proyecta sobre otra marca.
    flags.push('PARALLAX');
    shift = p.rulerGapCm * Math.tan(view * DEG);
  }
  const value = quant(w.coulomb.railCm + shift, p.rulerResCm);
  if (!w.force.secured && Math.abs(w.coulomb.driftCm) > 0.02) flags.push('DRIFT');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'ruler01');
  const r = addReading(w, {
    kind: 'ruler', instrumentId: 'ruler01', value, unit: 'cm', resolution: p.rulerResCm, uncertainty: p.uB.rulerCm, sourceObjectIds: ['ruler01', 'sphereB'], qualityFlags: qf,
    trueValue: separationCm(w), target: 'center',
  });
  emitF17(w, 'RULER_READ', warnIf(qf), { cm: value });
  return { ok: true, id: r.id, value };
}

function readGap(w: F17World): F17DispatchResult {
  const p = w.params;
  const truth = separationCm(w) - 2 * p.sphereR * 100;
  const value = quant(truth, p.caliperResCm);
  const r = addReading(w, {
    kind: 'gap', instrumentId: 'caliper01', value, unit: 'cm', resolution: p.caliperResCm, uncertainty: p.caliperResCm / Math.sqrt(12), sourceObjectIds: ['caliper01', 'sphereA', 'sphereB'],
    qualityFlags: [], trueValue: truth, target: 'gap',
  });
  emitF17(w, 'GAP_READ', 'INFO', { cm: value });
  return { ok: true, id: r.id, value };
}

function readProbe(w: F17World, axis: 'x' | 'y'): F17DispatchResult {
  const p = w.params;
  const s = w.probeSensor;
  const flags: string[] = [];
  const truth = probeTrueF17(w);
  let value = NaN;
  if (!s.connected) flags.push('UNPLUGGED');
  else {
    const raw = (axis === 'x' ? truth.fx + s.offsetX : truth.fy + s.offsetY) + gaussF17(w) * p.probe.noiseN * p.noiseFactor;
    if (Math.abs(raw) > p.probe.rangeN) flags.push('CLIPPED');
    value = quant(clamp(raw, -p.probe.rangeN, p.probe.rangeN) * 1000, p.probe.resN * 1000);
    if (!s.zeroed) flags.push('PROBE_NO_ZERO');
    else if (s.zeroLoaded) flags.push('ZERO_LOADED');
    if (w.timeS < s.settleUntil) flags.push('UNSTABLE');
  }
  // Una carga de prueba grande frente a las fuentes induce dipolos que no están en el modelo ideal (F17-E12).
  const qs = boardCharges(w).map((c) => Math.abs(c.q)).filter((q) => q > NEUTRAL_C);
  const qt = Math.abs(w.q.probe);
  if (qt > 10e-9 || (qs.length && qt > 0.5 * Math.min(...qs))) flags.push('PERTURBING');
  if (qt <= NEUTRAL_C / 5) flags.push('NO_TEST_CHARGE');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'probe01');
  const r = addReading(w, {
    kind: 'probeForce', instrumentId: 'probemeter01', value, unit: 'mN', resolution: p.probe.resN * 1000, uncertainty: p.uB.probeMn, sourceObjectIds: ['probe01', 'probemeter01'], qualityFlags: qf,
    trueValue: (axis === 'x' ? truth.fx : truth.fy) * 1000, target: axis, px: w.board.probe.gx, py: w.board.probe.gy,
  });
  emitF17(w, 'PROBE_READ', warnIf(qf), { mn: value, axis });
  return { ok: true, id: r.id, value };
}

function readPotential(w: F17World): F17DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  if (!w.electrometer.grounded) flags.push('NO_REF');
  if (w.timeS < w.electrometer.settleUntil) flags.push('UNSTABLE');
  const raw = potentialTrueF17(w) + (w.electrometer.grounded ? 0 : w.electrometer.floatV);
  if (Math.abs(raw) > p.electrometer.rangeV) flags.push('CLIPPED');
  const value = electrometerDisplayF17(w);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'electrometer01');
  const r = addReading(w, {
    kind: 'potential', instrumentId: 'electrometer01', value, unit: 'V', resolution: p.electrometer.resV, uncertainty: p.uB.potentialV, sourceObjectIds: ['electrometer01', 'vprobe01'],
    qualityFlags: qf, trueValue: potentialTrueF17(w), target: 'vprobe', px: w.board.vprobe.gx, py: w.board.vprobe.gy,
  });
  emitF17(w, 'POTENTIAL_READ', warnIf(qf), { v: value });
  return { ok: true, id: r.id, value };
}

function readSupply(w: F17World): F17DispatchResult {
  const p = w.params;
  const value = supplyDisplayF17(w);
  const flags = w.supply.on ? [] : ['SUPPLY_OFF'];
  const r = addReading(w, {
    kind: 'supply', instrumentId: 'source01', value, unit: 'V', resolution: p.supply.resV, uncertainty: p.uB.supplyV, sourceObjectIds: ['source01'], qualityFlags: flags,
    trueValue: w.supply.on ? w.supply.setV : 0, target: 'output',
  });
  emitF17(w, 'SUPPLY_READ', 'INFO', { v: value });
  return { ok: true, id: r.id, value };
}

function readVoltage(w: F17World): F17DispatchResult {
  const p = w.params;
  const m = w.meter;
  const t = w.tip;
  if (m.mode !== 'V') return { ok: false, code: 'METER_MODE' };
  if (t.pressed && !onPaper(t.px, t.py)) {
    // Fuera del papel la punta no toca la lámina: no hay potencial que registrar (F17-E06).
    errF17(w, 'E06', 'TIP_OFF_PAPER', 'WARN');
    return { ok: false, code: 'OFF_PAPER' };
  }
  const flags: string[] = [];
  if (!m.com) flags.push('UNPLUGGED');
  if (!t.pressed) flags.push('NO_CONTACT');
  const wl = w.supply.wires.elecL;
  const wr = w.supply.wires.elecR;
  if (!wl || !wr) flags.push('OPEN_CIRCUIT');
  else if (wl === wr) flags.push('SAME_NET');
  else if (m.com && w.supply.wires[m.com] === '+') flags.push('REVERSED');
  if (!w.supply.on) flags.push('SUPPLY_OFF');
  if (!m.zeroed) flags.push('METER_NO_ZERO');
  else if (w.evidence.meterZeroLoaded) flags.push('ZERO_LOADED');
  if (w.timeS - w.paper.changedT < p.meter.transientS) flags.push('TRANSIENT');
  const truth = onPaper(t.px, t.py) && m.com ? paperVF17(w, t.px, t.py) - comV(w) : NaN;
  const value = !flags.includes('UNPLUGGED') && !flags.includes('NO_CONTACT')
    ? quant(truth + m.offsetV + gaussF17(w) * p.meter.noiseV * p.noiseFactor + (flags.includes('TRANSIENT') ? 0.4 * Math.exp(-(w.timeS - w.paper.changedT) / 0.5) : 0), p.meter.resV)
    : NaN;
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'meter01');
  const r = addReading(w, {
    kind: 'voltage', instrumentId: 'meter01', value, unit: 'V', resolution: p.meter.resV, uncertainty: p.uB.voltageV, sourceObjectIds: ['meter01', 'tip01', 'paper01'], qualityFlags: qf,
    trueValue: truth, target: 'tip', px: t.px, py: t.py,
  });
  emitF17(w, 'VOLTAGE_READ', warnIf(qf), { v: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F17World): F17DispatchResult {
  if (w.supply.on) {
    // Cerrar con la fuente encendida deja energía en el puesto (F17-E40).
    errF17(w, 'E40', 'UNSAFE_DISMANTLE', 'CRITICAL', { what: 'supply' });
    return { ok: false, code: 'SUPPLY_ON' };
  }
  const charged = CHARGE_IDS.filter((k) => Math.abs(w.q[k]) > NEUTRAL_C);
  if (charged.length) {
    errF17(w, 'E40', 'UNSAFE_DISMANTLE', 'CRITICAL', { what: chargeObj(charged[0]) });
    return { ok: false, code: 'CHARGED' };
  }
  if (w.tip.pressed) return { ok: false, code: 'TIP_DOWN' };
  if (w.coulomb.calIn) return { ok: false, code: 'CALMASS_ON' };
  rearmErrF17(w, 'E40');
  flagF17(w, 'stationClosed');
  emitF17(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F17World): F17DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (b.code === 'OVERVOLTAGE' && w.supply.setV > w.params.supply.safeV + 1e-9) return { ok: false, code: 'SECURE_FIRST' };
  if (b.code === 'METER_SHORT' && w.meter.mode === 'A' && w.tip.pressed) return { ok: false, code: 'SECURE_FIRST' };
  w.safety.block = null;
  emitF17(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

/** Avanza el voladizo del sensor con subpasos fijos y lo muestrea a su tasa. */
function stepSensor(w: F17World, tStart: number) {
  const p = w.params;
  const f = w.force;
  const h = p.dtS / SUBSTEPS;
  const om = 2 * Math.PI * p.force.f0;
  const z = p.force.zeta;
  const fin = forceInput(w);
  const dtS = 1 / f.rateHz;
  for (let k = 1; k <= SUBSTEPS; k++) {
    f.du += h * (-2 * z * om * f.du - om * om * (f.u - fin));
    f.u += h * f.du;
    const t = tStart + k * h;
    if (!f.connected) continue;
    while (f.nextSampleT <= t + 1e-9) {
      f.samples.push([r6(f.nextSampleT), forceShown(w) + gaussF17(w) * p.force.noiseN * p.noiseFactor]);
      f.nextSampleT = r6(f.nextSampleT + dtS);
    }
  }
  const tEnd = tStart + p.dtS;
  while (f.samples.length && f.samples[0][0] <= tEnd - WINDOW_S + 1e-9) f.samples.shift();
  if (!f.connected) f.nextSampleT = tEnd;
  // Sin energía mecánica apreciable, el voladizo queda exactamente en su equilibrio (estado limpio para el JSON).
  if (Math.abs(f.u - fin) < 1e-15 && Math.abs(f.du) < 1e-12) {
    f.u = fin;
    f.du = 0;
  }
}

/** Soporte sin trabar: la fuerza de Coulomb lo corre (hacia B si atrae, lejos si repele) y cambia r (F17-E28). */
function stepDrift(w: F17World) {
  const p = w.params;
  const c = w.coulomb;
  if (w.force.secured) return;
  const F = coulombTrueF17(w);
  if (Math.abs(F) < 5e-6) return;
  const v = -Math.sign(F) * p.driftRate * (Math.abs(F) / 1e-4);
  let d = clamp(c.driftCm + v * p.dtS, -p.driftMax, p.driftMax);
  // No puede atravesar la esfera B: llega al contacto.
  d = Math.min(d, c.railCm - p.rMinCm);
  if (Math.abs(d - c.driftCm) < 1e-9) return;
  c.driftCm = r6(d);
  if (Math.abs(c.driftCm) > 0.02 && !w.evidence['latch:drift']) {
    w.evidence['latch:drift'] = 1;
    emitF17(w, 'SUPPORT_DRIFTING', 'WARN');
  }
  if (spheresTouchF17(w)) {
    errF17(w, 'E03', 'SPHERES_TOUCH', 'WARN');
    shareCharge(w);
  }
}

/** Fuga de carga al aire húmedo (modo realista): exponencial con su constante de tiempo, contabilizada en el libro. */
function stepLeak(w: F17World) {
  const tau = w.params.leakTauS;
  if (!(tau > 0)) return;
  const k = 1 - Math.exp(-w.params.dtS / tau);
  for (const id of CHARGE_IDS) {
    const q = w.q[id];
    if (q === 0) continue;
    const dq = q * k;
    w.q[id] = q - dq;
    w.ledger.leaked += dq;
  }
}

export function stepF17World(w: F17World): void {
  const tStart = w.timeS;
  w.tick++;
  stepLeak(w);
  stepDrift(w);
  stepSensor(w, tStart);
  w.timeS = r6(tStart + w.params.dtS);
}

export function runF17For(w: F17World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF17World(w);
}

export function f17Summary(w: F17World) {
  return {
    r: r2(separationCm(w)),
    qA: r2(w.q.A * 1e9),
    qB: r2(w.q.B * 1e9),
    on: w.supply.on,
    v: w.supply.setV,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

export { separationCm };
