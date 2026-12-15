/**
 * Mundo de F22 — fuerza magnética sobre conductores rectos y torque sobre una espira. Paso fijo determinista de 0,05 s
 * (§6); la escena solo dibuja este estado y envía hechos del gesto.
 *
 * - Circuito en serie: fuente (+) → cable rojo → amperímetro → cable negro → carga (placa en el portaplacas o pieza del
 *   goniómetro) → cable azul → fuente (−). La fuente regula corriente (CC) hasta su tensión máxima (CV) con una
 *   constante de tiempo; un contacto flojo suma resistencia e interrumpe a ratos; el negro directo al borne − es un
 *   cortocircuito que dispara la protección.
 * - Balanza magnética: el portaimanes está sobre el platillo y el conductor horizontal de la placa cruza el entrehierro.
 *   F = I·L_ef·B sobre el conductor (hacia arriba con la convención del montaje) y, por la tercera ley de Newton, −F sobre
 *   los imanes: la balanza marca Δm = +F/g. B depende de los pares de imanes con una leve saturación; L_ef es el largo
 *   del conductor dentro de los polos (los bordes del campo se modelan en el modo realista) y el perfil vertical baja
 *   fuera de la región uniforme.
 * - Electroimán: B a lo largo de x con su transitorio. Varilla de 10 cm horizontal a θ de B: F_z = I·L·B·sen θ en el
 *   sensor de fuerza. Espira de N vueltas y área A con su normal a θ de B: τ = N·I·A·B·sen θ en el sensor de torque;
 *   suelta, gira hacia θ = 0 y oscila amortiguada.
 * - Calor de Joule en los conductores con pérdida al aire (libro exacto en `conservation.ts`); la espira se calienta
 *   por encima de su corriente nominal.
 */
import type { F22Command, F22DispatchResult, PpeItem } from './commands';
import type { F22Object, F22Params, F22Setup, F22World, LeadId, LeadTarget, MountKind, PlateId, Pose, ProbeAt, ReadingF22 } from './types';
import { hashRandom, rand } from '../core/rng';
import { bumpF22, emitF22, errF22, flagF22, gaussF22, rearmErrF22 } from './events';
import { conservedTotalsF22, energyResidualF22, storedHeatF22, totalMassF22 } from './conservation';
import { ARM_CENTER, DY_FREE, DY_RUB, GEOF22, PLATE_CM, PLATE_IDS, armMin, plateBottom, plateInGap, wireZ } from './geometry';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF22, latchF22, rearmF22, bumpF22, flagF22, errF22 } from './events';
export { conservedTotalsF22, energyResidualF22, storedHeatF22, totalMassF22 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const r9 = (x: number) => Math.round(x * 1e9) / 1e9;
const quant = quantizeReading;
const G = GEOF22;

/** Corriente (A) bajo la cual se considera que no circula. */
const I_OFF = 0.005;
/** Masa espuria (g) que transmite la placa apoyada contra un polo, a pleno roce. */
const CONTACT_G = 0.45;
/** Corrimiento máximo de una placa sin trabar empujada por la fuerza (cm) y su velocidad (cm/s). */
const SLIP_MAX = 1.2;
const SLIP_RATE = 0.6;
/** Ángulo máximo del goniómetro (°). */
const THETA_MAX = 180;

/** Escenarios docentes (§10). */
export const SF22 = {
  NOMINAL: 'F22-S01_nominal_calibrated',
  OFFSETS: 'F22-S02_zero_offsets',
  RANGES: 'F22-S03_reduced_ranges',
  GAP_TOL: 'F22-S04_gap_tolerance',
  DELAY: 'F22-S05_sensor_delay',
  PROBE_FLIPPED: 'F22-S06_probe_flipped',
  MISALIGNED: 'F22-S07_misaligned_stand',
  MATERIALS: 'F22-S08_weak_magnets',
  IDEAL: 'F22-S09_ideal',
  LOSSES: 'F22-S10_losses',
  INTERRUPTED: 'F22-S11_interrupted_session',
  UNCALIBRATED: 'F22-S12_uncalibrated_probe',
} as const;

export interface F22WorldSpec {
  objects: F22Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF22World(spec: F22WorldSpec, seed: number, params: F22Params): F22World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F22Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const p: F22Params = structuredClone(params);
  const realistic = p.scientificMode === 'REALISTIC';
  const clean = has(SF22.IDEAL) || has(SF22.NOMINAL);
  // Ceros sin hacer: aleatorios en el realista, nulos en el curricular y en los escenarios calibrados.
  const span = (k: string, a: number) => (realistic && !clean ? r6(a * (h(k) > 0 ? 1 : -1) * (0.5 + (h(`${k}m`) + 0.5) * 0.5)) : 0);
  p.balance.offsetG = has(SF22.OFFSETS) ? 0.35 : span('bal', p.balance.offsetG);
  p.probe.offsetT = has(SF22.OFFSETS) ? 0.006 : span('probe', p.probe.offsetT);
  p.fsensor.offsetN = has(SF22.OFFSETS) ? 0.004 : span('fsN', p.fsensor.offsetN);
  p.fsensor.offsetNm = has(SF22.OFFSETS) ? 0.0004 : span('fsNm', p.fsensor.offsetNm);
  if (has(SF22.IDEAL)) {
    p.noiseFactor = 0;
    p.fringeCm = 0;
  }
  if (has(SF22.RANGES)) {
    p.probe.ranges = [0.1, 2];
    p.fsensor.rangeN = 0.1;
  }
  if (has(SF22.GAP_TOL)) p.uniformCm = 0.5;
  if (has(SF22.DELAY)) {
    p.balance.tauS *= 4;
    p.balance.settleS *= 3;
    p.probe.settleS *= 3;
  }
  if (has(SF22.LOSSES)) {
    p.thermal.hLoop *= 0.5;
    p.thermal.hRod *= 0.5;
  }
  const bPer = r6(p.magnets.bPer * (has(SF22.MATERIALS) ? 0.92 : 1) * (realistic && !has(SF22.IDEAL) ? 1 + 0.03 * h('bPer') : 1));
  const plates = Object.fromEntries(PLATE_IDS.map((id) => [id, realistic && !has(SF22.IDEAL) ? r4(PLATE_CM[id] + 0.04 * h(`L${id}`)) : PLATE_CM[id]])) as Record<PlateId, number>;
  const room = 20;
  const w: F22World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    leads: { red: { to: null, tight: true }, black: { to: null, tight: true }, blue: { to: null, tight: !has(SF22.LOSSES) } },
    source: { output: false, iSet: 0, polarity: 1, i: 0, v: 0, cv: false, tripped: false, shortS: 0, changedT: 0, openUntil: 0 },
    ammeter: { rangeIdx: 0 },
    balance: { disp: 0, tareG: 0, tarePan: 0, tared: false, taredLive: false, offsetG: p.balance.offsetG, settleUntil: 0 },
    magnets: { n: 5, flipped: false },
    stand: { armZ: G.stand.zMax - 6, dy: has(SF22.MISALIGNED) ? 0.5 : 0, plate: null, clamped: false, slip: 0 },
    probe: { connected: false, at: 'rest', flipped: has(SF22.PROBE_FLIPPED), rangeIdx: 0, offsetT: p.probe.offsetT, zeroed: false, zeroInField: false, scale: has(SF22.UNCALIBRATED) ? 1.05 : 1, settleUntil: 0 },
    em: { on: false, bSet: 0, b: 0, polarity: 1, changedT: 0 },
    stage: { mount: null, locked: true, theta: 0, omega: 0, changedT: 0 },
    fsensor: { connected: false, offsetN: p.fsensor.offsetN, offsetNm: p.fsensor.offsetNm, zeroed: false, zeroLoaded: false, settleUntil: 0 },
    thermal: { room, plate: room, rod: room, loop: room },
    plates,
    bPer,
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { joule: 0, toAir: 0, mech: 0, friction: 0 },
    initialTotals: { massG: 0 },
  };
  if (has(SF22.INTERRUPTED)) {
    // Sesión interrumpida: quedó la placa de 3 cm montada con la salida encendida a 1,2 A.
    w.leads.red.to = 'ammeter';
    w.leads.black.to = 'holder';
    w.leads.blue.to = 'holder';
    w.stand.plate = 'p3';
    w.stand.clamped = true;
    w.stand.armZ = r4(ARM_CENTER);
    w.ammeter.rangeIdx = 1;
    w.source.output = true;
    w.source.iSet = 1.2;
    w.source.i = 1.2;
  }
  w.balance.disp = panTarget(w);
  w.initialTotals = { massG: totalMassF22(w) };
  return w;
}

// ─────────────────────────── Consultas físicas ───────────────────────────

/** Campo verdadero en el entrehierro de la balanza (T, con el signo de la orientación de los imanes). */
export function bGapF22(w: F22World): number {
  const n = w.magnets.n;
  const m = w.params.magnets;
  const b = w.bPer * n * (1 - m.sat * (n - 1));
  return r9(w.magnets.flipped ? -b : b);
}

/** Largo efectivo (cm) de un conductor de `L` cm centrado entre los polos de 5 cm (trapecio de bordes en el realista). */
export function effLengthCm(w: F22World, L: number): number {
  const a = (G.yoke.poleX1 - G.yoke.poleX0) / 2;
  const f = w.params.scientificMode === 'REALISTIC' ? w.params.fringeCm : 0;
  const half = L / 2;
  if (f <= 0) return 2 * Math.min(half, a);
  // Perfil: 1 hasta a − f/2, baja lineal a 0 en a + f/2 (su integral es 2a para un conductor largo).
  const p0 = a - f / 2;
  const p1 = a + f / 2;
  const integ = (x: number) => {
    if (x <= p0) return x;
    if (x >= p1) return p0 + f / 2;
    const u = x - p0;
    return p0 + u - (u * u) / (2 * f);
  };
  return 2 * integ(half);
}

/** Fracción del campo a una altura `dz` (cm) del centro del entrehierro. */
export function verticalProfile(w: F22World, dz: number): number {
  const u = w.params.uniformCm;
  const edge = (G.yoke.poleZ1 - G.yoke.z1) / 2 + 1;
  const d = Math.abs(dz);
  if (d <= u) return 1;
  if (d >= edge) return 0;
  return 1 - (d - u) / (edge - u);
}

/** Altura del conductor de la placa respecto del centro del entrehierro (cm). */
export const wireDzF22 = (w: F22World) => r6(wireZ(w.stand.armZ) + w.stand.slip - G.gap.z);

/** Carga del circuito y su resistencia. */
export interface CircuitF22 {
  closed: boolean;
  short: boolean;
  load: 'holder' | 'stage' | null;
  r: number;
  loose: boolean;
}

export function circuitF22(w: F22World): CircuitF22 {
  const L = w.leads;
  const p = w.params.r;
  const red = L.red.to === 'ammeter';
  const short = red && L.black.to === 'srcMinus';
  if (short) return { closed: true, short: true, load: null, r: p.leads + p.short, loose: !L.red.tight || !L.black.tight };
  const load = L.black.to === 'holder' || L.black.to === 'stage' ? L.black.to : null;
  const hasLoad = load === 'holder' ? !!w.stand.plate : load === 'stage' ? !!w.stage.mount : false;
  const closed = red && !!load && L.blue.to === load && hasLoad;
  if (!closed) return { closed: false, short: false, load: null, r: Infinity, loose: false };
  let r = p.leads;
  if (load === 'holder') r += p.holder + p.platePerCm * w.plates[w.stand.plate as PlateId];
  else if (w.stage.mount === 'rod') r += p.rod;
  else r += p.loop * (1 + p.alpha * (w.thermal.loop - 20));
  const loose = !L.red.tight || !L.black.tight || !L.blue.tight;
  if (loose) r += p.loose;
  return { closed: true, short: false, load, r, loose };
}

/** Circula corriente apreciable. */
export const currentOnF22 = (w: F22World) => Math.abs(w.source.i) > I_OFF;
/** Corriente por la placa de la balanza (A). */
const plateI = (w: F22World) => (circuitF22(w).load === 'holder' ? w.source.i : 0);
/** Corriente por la pieza del goniómetro (A). */
const stageI = (w: F22World) => (circuitF22(w).load === 'stage' ? w.source.i : 0);

/** Fuerza verdadera sobre el conductor de la placa (N, + hacia arriba). */
export function plateForceF22(w: F22World): number {
  const s = w.stand;
  if (!s.plate) return 0;
  const i = plateI(w);
  if (i === 0) return 0;
  const L = effLengthCm(w, w.plates[s.plate]) / 100;
  return r9(i * L * bGapF22(w) * verticalProfile(w, wireDzF22(w)));
}

/** Corrimiento lateral con que la placa roza un polo (0 a 1). */
export function contactF22(w: F22World): number {
  if (!plateInGap(w)) return 0;
  const d = Math.abs(w.stand.dy);
  if (d <= DY_FREE + 1e-9) return 0;
  return Math.min(1, (d - DY_FREE) / (DY_RUB - DY_FREE));
}

/** Masa estática del platillo (g): portaimanes con sus pares. */
const panStatic = (w: F22World) => w.params.magnets.yokeG + w.magnets.n * w.params.magnets.pairG;

/** Masa que «siente» la balanza (g): estática + reacción magnética + roce de la placa contra un polo. */
function panTarget(w: F22World): number {
  const F = plateForceF22(w);
  return panStatic(w) + (F / w.params.g) * 1000 + CONTACT_G * contactF22(w);
}

/** La balanza ya muestra lo que siente el platillo (dentro de su resolución) y pasó su estabilización. */
export const balanceSettledF22 = (w: F22World) => w.timeS >= w.balance.settleUntil && Math.abs(w.balance.disp - panTarget(w)) <= w.params.balance.resG;

/** Campo del electroimán (T) con su signo. */
export const bEmF22 = (w: F22World) => w.em.b;

/** Fuerza vertical verdadera sobre la varilla (N). */
export function rodForceF22(w: F22World): number {
  if (w.stage.mount !== 'rod') return 0;
  return r9(stageI(w) * w.params.rod.L * w.em.b * Math.sin(w.stage.theta * DEG));
}

/** Torque verdadero sobre la espira (N·m) alrededor del eje vertical: N·I·A·B·sen θ. */
export function loopTorqueF22(w: F22World): number {
  if (w.stage.mount !== 'loop') return 0;
  const l = w.params.loop;
  return r9(l.N * stageI(w) * l.A * w.em.b * Math.sin(w.stage.theta * DEG));
}

/** Campo verdadero en la sonda Hall (T, con el signo de su orientación). */
export function bAtProbeF22(w: F22World): number {
  const at = w.probe.at;
  const b = at === 'gap' ? bGapF22(w) : at === 'em' ? w.em.b : 0;
  return w.probe.flipped ? -b : b;
}

/** Electroimán en transitorio. */
export const emTransientF22 = (w: F22World) => {
  const target = w.em.on ? w.em.bSet * w.em.polarity : 0;
  return Math.abs(w.em.b - target) > 0.0015 || w.timeS - w.em.changedT < 3 * w.params.em.tauS;
};

/** Corriente de la fuente en transitorio. */
export const sourceTransientF22 = (w: F22World) =>
  Math.abs(w.source.i - sourceTarget(w)) > 0.004 || w.timeS - w.source.changedT < 4 * w.params.source.tauS;

function sourceTarget(w: F22World): number {
  const s = w.source;
  if (!s.output || s.tripped || w.timeS < s.openUntil) return 0;
  const c = circuitF22(w);
  if (!c.closed) return 0;
  const imax = w.params.source.vMax / c.r;
  return s.polarity * Math.min(s.iSet, imax);
}

// ─────────────────────────── Pantallas (sin ruido) ───────────────────────────

const ammRange = (w: F22World) => w.params.ammeter.ranges[w.ammeter.rangeIdx] ?? w.params.ammeter.ranges[0];
const ammRes = (w: F22World) => w.params.ammeter.res[w.ammeter.rangeIdx] ?? w.params.ammeter.res[0];

/** Corriente mostrada por el amperímetro (A) y si está fuera de rango. */
export function ammeterDisplayF22(w: F22World): { a: number; over: boolean } {
  const i = w.leads.red.to === 'ammeter' ? w.source.i : 0;
  const R = ammRange(w);
  if (Math.abs(i) > R) return { a: Math.sign(i) * R, over: true };
  return { a: quant(i, ammRes(w)), over: false };
}

/** Masa mostrada por la balanza (g). */
export function balanceDisplayF22(w: F22World): { g: number; over: boolean } {
  const b = w.balance;
  const gross = b.disp + (b.tared ? 0 : b.offsetG);
  if (gross > w.params.balance.maxG) return { g: NaN, over: true };
  return { g: quant(b.tared ? b.disp - b.tareG : gross, w.params.balance.resG), over: false };
}

const probeRange = (w: F22World) => w.params.probe.ranges[w.probe.rangeIdx] ?? w.params.probe.ranges[0];
const probeRes = (w: F22World) => w.params.probe.res[w.probe.rangeIdx] ?? w.params.probe.res[0];

/** Campo mostrado por el teslámetro (T). */
export function teslaDisplayF22(w: F22World): { t: number; over: boolean } {
  if (!w.probe.connected) return { t: NaN, over: false };
  const v = w.probe.scale * bAtProbeF22(w) + w.probe.offsetT;
  const R = probeRange(w);
  if (Math.abs(v) > R) return { t: Math.sign(v) * R, over: true };
  return { t: quant(v, probeRes(w)), over: false };
}

/** Fuerza y torque mostrados por el sensor (N, N·m). */
export function sensorDisplayF22(w: F22World): { n: number; nm: number; overN: boolean; overNm: boolean } {
  const p = w.params.fsensor;
  if (!w.fsensor.connected) return { n: NaN, nm: NaN, overN: false, overNm: false };
  const n = rodForceF22(w) + w.fsensor.offsetN;
  const nm = loopTorqueF22(w) + w.fsensor.offsetNm;
  return {
    n: quant(clamp(n, -p.rangeN, p.rangeN), p.resN), nm: quant(clamp(nm, -p.rangeNm, p.rangeNm), p.resNm),
    overN: Math.abs(n) > p.rangeN, overNm: Math.abs(nm) > p.rangeNm,
  };
}

/** Tensión y corriente que muestra la fuente (V, A). */
export const sourceDisplayF22 = (w: F22World) => ({ v: r2(w.source.v), a: r2(Math.abs(w.source.i)), cv: w.source.cv });

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F22Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F22Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'sourceOutput', 'emPower', 'emergencyStop', 'connectLead', 'tightenLead', 'setArm', 'readTemperature', 'setCurrent',
]);
/** Comandos que cambian el montaje (cambio de configuración de las lecturas siguientes). */
const CONFIG = new Set<F22Command['type']>([
  'mountPlate', 'setMagnets', 'flipMagnets', 'mountStage', 'setPolarity', 'setEmPolarity', 'clampPlate', 'connectLead', 'tightenLead', 'alignStand',
]);

export function dispatchF22(w: F22World, cmd: F22Command): F22DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && ((cmd.type === 'sourceOutput' && cmd.on) || (cmd.type === 'emPower' && cmd.on))) return { ok: false, code: 'BLOCKED' };
  const before = w.configVersion;
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type) && w.configVersion === before) w.configVersion++;
  return res;
}

function route(w: F22World, cmd: F22Command): F22DispatchResult {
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
    // A — fuente, amperímetro y cables
    case 'connectLead':
      return connectLead(w, cmd.lead, cmd.to);
    case 'tightenLead': {
      const l = w.leads[cmd.lead];
      if (!l) return { ok: false, code: 'UNKNOWN' };
      if (energized(w)) return energizedErr(w, 'lead');
      l.tight = true;
      emitF22(w, 'LEAD_TIGHTENED', 'INFO', { lead: cmd.lead });
      return { ok: true };
    }
    case 'sourceOutput':
      return sourceOutput(w, !!cmd.on);
    case 'setCurrent': {
      const a = r4(clamp(cmd.a, 0, p.source.iMax));
      if (a === w.source.iSet) return { ok: true };
      w.source.iSet = a;
      w.source.changedT = w.timeS;
      return { ok: true };
    }
    case 'setPolarity': {
      const pol = cmd.p === -1 ? -1 : 1;
      if (pol === w.source.polarity) return { ok: true };
      if (w.source.output) return { ok: false, code: 'OUTPUT_ON' };
      w.source.polarity = pol;
      w.source.changedT = w.timeS;
      emitF22(w, 'POLARITY_SET', 'INFO', { p: pol });
      return { ok: true };
    }
    case 'emergencyStop':
      w.source.output = false;
      w.em.on = false;
      w.em.changedT = w.timeS;
      w.source.changedT = w.timeS;
      w.safety.block = { code: 'ESTOP', since: w.timeS };
      flagF22(w, 'estop');
      emitF22(w, 'EMERGENCY_STOP', 'CRITICAL');
      return { ok: true };
    case 'setAmmeterRange': {
      const idx = Math.round(num(cmd.idx));
      if (idx < 0 || idx >= p.ammeter.ranges.length) return { ok: false, code: 'BAD_RANGE' };
      if (idx === w.ammeter.rangeIdx) return { ok: true };
      // Cambiar el rango con corriente abre un instante el derivador (F22-E26).
      if (currentOnF22(w)) errF22(w, 'E26', 'RANGE_CHANGED_LIVE', 'WARN', { a: r2(Math.abs(w.source.i)) });
      w.ammeter.rangeIdx = idx;
      emitF22(w, 'AMMETER_RANGE', 'INFO', { a: p.ammeter.ranges[idx] });
      return { ok: true };
    }
    case 'readCurrent':
      return readCurrent(w);
    // B — balanza, imanes, soporte y placas
    case 'tareBalance':
      return tareBalance(w);
    case 'readMass':
      return readMass(w);
    case 'setMagnets':
      return setMagnets(w, Math.round(num(cmd.n, w.magnets.n)));
    case 'flipMagnets':
      if (plateInGap(w)) return swapInGap(w, 'magnets');
      w.magnets.flipped = !w.magnets.flipped;
      w.balance.settleUntil = w.timeS + p.balance.settleS;
      emitF22(w, 'MAGNETS_FLIPPED', 'INFO');
      return { ok: true };
    case 'setArm':
      return setArm(w, num(cmd.z, w.stand.armZ));
    case 'alignStand':
      return alignStand(w, num(cmd.dy, w.stand.dy));
    case 'mountPlate':
      return mountPlate(w, cmd.plate);
    case 'clampPlate':
      if (!w.stand.plate) return { ok: false, code: 'NO_PLATE' };
      if (energized(w) && w.leads.black.to === 'holder') return energizedErr(w, 'clamp');
      w.stand.clamped = !!cmd.on;
      if (cmd.on) w.stand.slip = 0;
      emitF22(w, cmd.on ? 'PLATE_CLAMPED' : 'PLATE_UNCLAMPED', 'INFO');
      return { ok: true };
    case 'readRuler':
      return readRuler(w, num(cmd.viewDeg));
    // Sonda Hall
    case 'connectProbe':
      w.probe.connected = !!cmd.on;
      w.probe.settleUntil = w.timeS + p.probe.settleS;
      emitF22(w, cmd.on ? 'PROBE_CONNECTED' : 'PROBE_DISCONNECTED', 'INFO');
      return { ok: true };
    case 'placeProbe':
      return placeProbe(w, cmd.at);
    case 'flipProbe':
      w.probe.flipped = !w.probe.flipped;
      w.probe.settleUntil = w.timeS + p.probe.settleS;
      emitF22(w, 'PROBE_FLIPPED_BY_HAND', 'INFO', { flipped: w.probe.flipped ? 1 : 0 });
      return { ok: true };
    case 'zeroProbe':
      return zeroProbe(w);
    case 'setProbeRange': {
      const idx = Math.round(num(cmd.idx));
      if (idx < 0 || idx >= p.probe.ranges.length) return { ok: false, code: 'BAD_RANGE' };
      w.probe.rangeIdx = idx;
      emitF22(w, 'PROBE_RANGE', 'INFO', { t: p.probe.ranges[idx] });
      return { ok: true };
    }
    case 'readField':
      return readField(w);
    // C/D — electroimán, goniómetro, varilla y espira
    case 'emPower':
      if (w.em.on === !!cmd.on) return { ok: true };
      w.em.on = !!cmd.on;
      w.em.changedT = w.timeS;
      emitF22(w, cmd.on ? 'EM_ON' : 'EM_OFF', 'INFO');
      return { ok: true };
    case 'setField': {
      const t = r4(clamp(cmd.t, 0, p.em.bMax));
      if (t === w.em.bSet) return { ok: true };
      w.em.bSet = t;
      w.em.changedT = w.timeS;
      return { ok: true };
    }
    case 'setEmPolarity': {
      const pol = cmd.p === -1 ? -1 : 1;
      if (pol === w.em.polarity) return { ok: true };
      w.em.polarity = pol;
      w.em.changedT = w.timeS;
      emitF22(w, 'EM_POLARITY', 'INFO', { p: pol });
      return { ok: true };
    }
    case 'mountStage':
      return mountStage(w, cmd.mount);
    case 'lockStage':
      w.stage.locked = !!cmd.on;
      if (cmd.on) w.stage.omega = 0;
      // Soltar la espira con corriente y campo: gira bruscamente hacia el campo (F22-E11).
      if (!cmd.on && w.stage.mount === 'loop' && currentOnF22(w) && Math.abs(w.em.b) > 0.005 && circuitF22(w).load === 'stage') {
        errF22(w, 'E11', 'LOOP_RELEASED_LIVE', 'WARN', { a: r2(Math.abs(w.source.i)) });
      }
      emitF22(w, cmd.on ? 'STAGE_LOCKED' : 'STAGE_UNLOCKED', 'INFO');
      return { ok: true };
    case 'setAngle': {
      if (!w.stage.mount) return { ok: false, code: 'NO_MOUNT' };
      if (w.stage.locked) {
        // Forzar el goniómetro trabado (F22-E13).
        errF22(w, 'E13', 'STAGE_FORCED_LOCKED', 'WARN');
        return { ok: false, code: 'LOCKED' };
      }
      w.stage.theta = r2(clamp(cmd.deg, -THETA_MAX, THETA_MAX));
      w.stage.omega = 0;
      w.stage.changedT = w.timeS;
      w.fsensor.settleUntil = w.timeS + p.fsensor.settleS;
      return { ok: true };
    }
    case 'readAngle':
      return readAngle(w);
    case 'connectSensor':
      w.fsensor.connected = !!cmd.on;
      w.fsensor.settleUntil = w.timeS + p.fsensor.settleS;
      emitF22(w, cmd.on ? 'SENSOR_CONNECTED' : 'SENSOR_DISCONNECTED', 'INFO');
      return { ok: true };
    case 'zeroSensor':
      return zeroSensor(w);
    case 'readForce':
      return readForce(w);
    case 'readTorque':
      return readTorque(w);
    case 'readTemperature':
      return readTemperature(w);
    // Cierre y seguridad
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) {
        w.source.output = false;
        w.em.on = false;
        w.source.changedT = w.timeS;
        w.em.changedT = w.timeS;
      }
      emitF22(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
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

function startWork(w: F22World): F22DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF22(w, `err:${PPE_ERR[k][0]}`);
      emitF22(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF22(w, 'ppe');
  emitF22(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F22World, target: string): F22DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF22(w, `inspected:${target}`);
  const p = w.params;
  const ok = (good: boolean, a: string, b: string, params?: Record<string, number | string>) => emitF22(w, good ? a : b, good ? 'INFO' : 'WARN', params);
  switch (o.kind) {
    case 'source':
      ok(!w.source.output, 'INSPECT_SOURCE', 'INSPECT_SOURCE_ON', { a: p.source.iMax, v: p.source.vMax });
      break;
    case 'ammeter':
      emitF22(w, 'INSPECT_AMMETER', 'INFO', { a: ammRange(w) });
      break;
    case 'leads': {
      const loose = (Object.keys(w.leads) as LeadId[]).filter((k) => !w.leads[k].tight);
      ok(!loose.length, 'INSPECT_LEADS', 'INSPECT_LEADS_LOOSE', { n: loose.length });
      break;
    }
    case 'balance':
      emitF22(w, 'INSPECT_BALANCE', 'INFO', { g: p.balance.resG, max: p.balance.maxG });
      break;
    case 'magnets':
      emitF22(w, 'INSPECT_MAGNETS', 'INFO', { n: w.magnets.n });
      break;
    case 'stand':
      ok(Math.abs(w.stand.dy) <= DY_FREE, 'INSPECT_STAND', 'INSPECT_STAND_MISALIGNED', { mm: r2(Math.abs(w.stand.dy) * 10) });
      break;
    case 'plate':
    case 'rack':
      emitF22(w, 'INSPECT_PLATES', 'INFO');
      break;
    case 'magbox':
      emitF22(w, 'INSPECT_MAGBOX', 'INFO', { n: p.magnets.nMax - w.magnets.n });
      break;
    case 'ruler':
      emitF22(w, 'INSPECT_RULER', 'INFO', { mm: p.rulerResCm * 10 });
      break;
    case 'teslameter':
    case 'probe':
      ok(!w.probe.flipped, 'INSPECT_PROBE', 'INSPECT_PROBE_FLIPPED', { t: probeRange(w) });
      break;
    case 'electromagnet':
    case 'fieldctl':
      emitF22(w, 'INSPECT_EM', 'INFO', { t: p.em.bMax });
      break;
    case 'goniometer':
      emitF22(w, 'INSPECT_STAGE', 'INFO', { locked: w.stage.locked ? 1 : 0 });
      break;
    case 'fsensor':
      emitF22(w, 'INSPECT_SENSOR', 'INFO', { n: p.fsensor.rangeN, nm: p.fsensor.rangeNm });
      break;
    case 'rod':
      emitF22(w, 'INSPECT_ROD', 'INFO', { cm: r2(p.rod.L * 100) });
      break;
    case 'loop':
      emitF22(w, 'INSPECT_LOOP', 'INFO', { n: p.loop.N, cm2: r2(p.loop.A * 1e4), a: p.loop.iRated });
      break;
    case 'thermometer':
      emitF22(w, 'INSPECT_THERMO', 'INFO', { res: p.thermoResC });
      break;
    default:
      emitF22(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

function setPose(w: F22World, id: string, pose: Pose, support?: string): F22DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

/** La salida está encendida (con o sin corriente): manipular cables o piezas del circuito es inseguro. */
const energized = (w: F22World) => w.source.output || currentOnF22(w);

/** Manipular cables o piezas con la salida encendida (F22-E37, seguridad). */
function energizedErr(w: F22World, what: string): F22DispatchResult {
  errF22(w, 'E37', 'HANDLED_ENERGIZED', 'CRITICAL', { what });
  bumpF22(w, 'energizedHandling');
  return { ok: false, code: 'ENERGIZED' };
}

/** Cambiar placa o imanes con la placa dentro del entrehierro (F22-E16). */
function swapInGap(w: F22World, what: string): F22DispatchResult {
  errF22(w, 'E16', 'SWAP_IN_GAP', 'WARN', { what });
  return { ok: false, code: 'IN_GAP' };
}

// ─────────────────────────── A — fuente y circuito ───────────────────────────

const LEAD_TARGETS: Record<LeadId, LeadTarget[]> = {
  red: ['ammeter', null],
  black: ['holder', 'stage', 'srcMinus', null],
  blue: ['holder', 'stage', null],
};

function connectLead(w: F22World, lead: LeadId, to: LeadTarget): F22DispatchResult {
  const l = w.leads[lead];
  if (!l) return { ok: false, code: 'UNKNOWN' };
  const target = to ?? null;
  if (!LEAD_TARGETS[lead].includes(target)) return { ok: false, code: 'NO_JACK' };
  if (l.to === target) return { ok: true };
  if (energized(w)) return energizedErr(w, 'lead');
  l.to = target;
  if (target === null) l.tight = true;
  emitF22(w, target ? 'LEAD_CONNECTED' : 'LEAD_REMOVED', 'INFO', { lead, to: target ?? '—' });
  return { ok: true };
}

function sourceOutput(w: F22World, on: boolean): F22DispatchResult {
  const s = w.source;
  if (s.output === on) return { ok: true };
  if (on && s.tripped) return { ok: false, code: 'TRIPPED' };
  s.output = on;
  s.changedT = w.timeS;
  if (!on) s.shortS = 0;
  emitF22(w, on ? 'OUTPUT_ON' : 'OUTPUT_OFF', 'INFO', { a: s.iSet });
  if (on && circuitF22(w).short) emitF22(w, 'SHORT_CIRCUIT', 'CRITICAL');
  return { ok: true };
}

// ─────────────────────────── B — balanza, imanes, soporte y placas ───────────────────────────

function tareBalance(w: F22World): F22DispatchResult {
  const b = w.balance;
  b.tareG = b.disp;
  b.tarePan = panStatic(w);
  b.tared = true;
  // Tarar con la fuerza magnética presente la mete en el cero (F22-E05).
  b.taredLive = Math.abs(plateForceF22(w)) > 1e-4;
  if (b.taredLive) errF22(w, 'E05', 'TARED_WITH_CURRENT', 'WARN', { a: r2(Math.abs(w.source.i)) });
  else rearmErrF22(w, 'E05');
  b.settleUntil = w.timeS + w.params.balance.settleS;
  flagF22(w, 'tared');
  emitF22(w, 'BALANCE_TARED', b.taredLive ? 'WARN' : 'INFO');
  return { ok: true };
}

function setMagnets(w: F22World, n: number): F22DispatchResult {
  const m = w.params.magnets;
  if (n < 1 || n > m.nMax) return { ok: false, code: 'BAD_MAGNETS' };
  if (n === w.magnets.n) return { ok: true };
  if (plateInGap(w)) return swapInGap(w, 'magnets');
  w.magnets.n = n;
  w.balance.settleUntil = w.timeS + w.params.balance.settleS;
  emitF22(w, 'MAGNETS_SET', 'INFO', { n });
  return { ok: true };
}

/** Altura del brazo con la que la placa queda justo sobre los polos (cm). */
export const armAbovePoles = () => G.yoke.poleZ1 + G.stand.holderH + G.plate.h;

function setArm(w: F22World, z: number): F22DispatchResult {
  const s = w.stand;
  let target = clamp(z, 0, G.stand.zMax);
  const min = armMin(w);
  if (target < min - 0.05) {
    // Bajar el brazo contra el portaimanes o un polo (F22-E14).
    errF22(w, 'E14', 'ARM_COLLISION', 'WARN', { cm: r2(min) });
    target = min;
  } else if (target < min) target = min;
  else rearmErrF22(w, 'E14');
  if (s.plate && w.probe.at === 'gap' && target < armAbovePoles()) {
    // La placa bajaría sobre la sonda que ocupa el entrehierro (F22-E15).
    errF22(w, 'E15', 'GAP_OCCUPIED', 'WARN');
    target = armAbovePoles();
  }
  s.armZ = r4(target);
  if (plateInGap(w) && contactF22(w) > 0) emitF22(w, 'PLATE_RUBS_POLE', 'WARN');
  w.balance.settleUntil = Math.max(w.balance.settleUntil, w.timeS + w.params.balance.settleS * 0.5);
  return { ok: true };
}

function alignStand(w: F22World, dy: number): F22DispatchResult {
  const s = w.stand;
  let d = clamp(dy, -G.stand.dyMax, G.stand.dyMax);
  // Con la placa en el entrehierro, el polo frena el corrimiento lateral.
  if (plateInGap(w)) d = clamp(d, -DY_RUB, DY_RUB);
  s.dy = r4(d);
  return { ok: true };
}

function mountPlate(w: F22World, plate: PlateId | null): F22DispatchResult {
  const s = w.stand;
  const next = plate && PLATE_IDS.includes(plate) ? plate : null;
  if (plate && !next) return { ok: false, code: 'NO_PLATE' };
  if (s.plate === next) return { ok: true };
  if (energized(w) && w.leads.black.to === 'holder') return energizedErr(w, 'plate');
  if (plateInGap(w)) return swapInGap(w, 'plate');
  if (next && w.probe.at === 'gap' && s.armZ < armAbovePoles()) {
    errF22(w, 'E15', 'GAP_OCCUPIED', 'WARN');
    return { ok: false, code: 'OCCUPIED' };
  }
  // Placa nueva: queda sin trabar; con el brazo demasiado bajo para ella, el brazo sube lo justo.
  s.plate = next;
  s.clamped = false;
  s.slip = 0;
  if (next) s.armZ = r4(Math.max(s.armZ, armMin(w)));
  w.balance.settleUntil = w.timeS + w.params.balance.settleS;
  emitF22(w, next ? 'PLATE_MOUNTED' : 'PLATE_REMOVED', 'INFO', { plate: next ?? '—' });
  return { ok: true };
}

// ─────────────────────────── Sonda Hall ───────────────────────────

function placeProbe(w: F22World, at: ProbeAt): F22DispatchResult {
  if (at !== 'rest' && at !== 'gap' && at !== 'em') return { ok: false, code: 'NO_SEAT' };
  if (w.probe.at === at) return { ok: true };
  if (at === 'gap' && plateInGap(w)) {
    // El entrehierro está ocupado por la placa (F22-E15).
    errF22(w, 'E15', 'GAP_OCCUPIED', 'WARN');
    return { ok: false, code: 'OCCUPIED' };
  }
  w.probe.at = at;
  w.probe.settleUntil = w.timeS + w.params.probe.settleS;
  emitF22(w, 'PROBE_PLACED', 'INFO', { at });
  return { ok: true };
}

function zeroProbe(w: F22World): F22DispatchResult {
  const pr = w.probe;
  if (!pr.connected) return { ok: false, code: 'UNPLUGGED' };
  const b = pr.scale * bAtProbeF22(w);
  pr.offsetT = r9(-b);
  pr.zeroed = true;
  // Poner en cero dentro de un campo lo mete en el cero (F22-E27).
  pr.zeroInField = Math.abs(b) > 0.002;
  if (pr.zeroInField) errF22(w, 'E27', 'ZERO_WITH_FIELD', 'WARN', { inst: 'tesla01' });
  pr.settleUntil = w.timeS + w.params.probe.settleS;
  flagF22(w, 'probeZeroed');
  emitF22(w, 'PROBE_ZEROED', pr.zeroInField ? 'WARN' : 'INFO');
  return { ok: true };
}

// ─────────────────────────── C/D — goniómetro y sensor ───────────────────────────

function mountStage(w: F22World, mount: MountKind): F22DispatchResult {
  const st = w.stage;
  const next = mount === 'rod' || mount === 'loop' ? mount : null;
  if (st.mount === next) return { ok: true };
  if (energized(w) && w.leads.black.to === 'stage') return energizedErr(w, 'mount');
  st.mount = next;
  st.theta = 90;
  st.omega = 0;
  st.locked = true;
  st.changedT = w.timeS;
  // Cambiar la pieza cambia la carga del sensor: su cero deja de valer.
  const f = w.fsensor;
  f.zeroed = false;
  f.zeroLoaded = false;
  f.offsetN = w.params.fsensor.offsetN;
  f.offsetNm = w.params.fsensor.offsetNm;
  f.settleUntil = w.timeS + w.params.fsensor.settleS;
  emitF22(w, next ? 'STAGE_MOUNTED' : 'STAGE_UNMOUNTED', 'INFO', { mount: next ?? '—' });
  return { ok: true };
}

function zeroSensor(w: F22World): F22DispatchResult {
  const f = w.fsensor;
  if (!f.connected) return { ok: false, code: 'UNPLUGGED' };
  const F = rodForceF22(w);
  const T = loopTorqueF22(w);
  f.offsetN = r9(-F);
  f.offsetNm = r9(-T);
  f.zeroed = true;
  f.zeroLoaded = Math.abs(F) > 2 * w.params.fsensor.resN || Math.abs(T) > 2 * w.params.fsensor.resNm;
  if (f.zeroLoaded) errF22(w, 'E27', 'ZERO_WITH_FIELD', 'WARN', { inst: 'fsensor01' });
  f.settleUntil = w.timeS + w.params.fsensor.settleS;
  flagF22(w, 'sensorZeroed');
  emitF22(w, 'SENSOR_ZEROED', f.zeroLoaded ? 'WARN' : 'INFO');
  return { ok: true };
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF22['kind'], string> = {
  current: 'I', mass: 'M', field: 'B', force: 'F', torque: 'T', angle: 'A', length: 'L', temperature: 'C',
};

export function setupOfF22(w: F22World): F22Setup {
  const s = w.stand;
  const c = circuitF22(w);
  return {
    i: r6(w.source.i), plate: s.plate, plateCm: s.plate ? w.plates[s.plate] : 0, n: w.magnets.n, magFlip: w.magnets.flipped, wireDz: wireDzF22(w),
    bEm: r6(w.em.b), mount: w.stage.mount, theta: w.stage.theta, locked: w.stage.locked,
    load: c.load ?? (c.short ? 'short' : 'none'), polarity: w.source.polarity,
    bBal: bGapF22(w), trueF: plateForceF22(w), probeAt: w.probe.at,
  };
}

function addReading(w: F22World, r: Omit<ReadingF22, 'id' | 't' | 'tick' | 'trialId' | 'configVersion' | 'setup'>): ReadingF22 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF22 = { ...r, setup: setupOfF22(w), configVersion: w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

/** Bandera de calidad → error de técnica y su evento. */
const FLAG_ERR: Record<string, [string, string]> = {
  LOOSE: ['E01', 'PLATE_LOOSE'],
  CONTACT: ['E02', 'PLATE_TOUCHES_POLE'],
  OUT_OF_GAP: ['E03', 'WIRE_OUT_OF_FIELD'],
  NO_TARE: ['E04', 'NOT_TARED'],
  TARED_LIVE: ['E05', 'TARED_WITH_CURRENT'],
  UNSTABLE: ['E06', 'READ_BEFORE_STABLE'],
  LOOSE_CONTACT: ['E07', 'LOOSE_CONTACT'],
  CV: ['E08', 'VOLTAGE_LIMITED'],
  UNLOCKED: ['E12', 'READ_UNLOCKED'],
  UNPLUGGED: ['E21', 'NO_SIGNAL'],
  OPEN_CIRCUIT: ['E22', 'OPEN_CIRCUIT'],
  NO_ZERO: ['E23', 'NOT_ZEROED'],
  PROBE_FLIPPED: ['E24', 'PROBE_FLIPPED'],
  OVERRANGE: ['E25', 'OVERRANGE'],
  ZERO_IN_FIELD: ['E27', 'ZERO_WITH_FIELD'],
  ZERO_LOADED: ['E27', 'ZERO_WITH_FIELD'],
  PARALLAX: ['E29', 'RULER_PARALLAX'],
  TRANSIENT: ['E39', 'READ_DURING_TRANSIENT'],
};
export const FLAG_ERR_F22 = FLAG_ERR;

const raiseFlags = (w: F22World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF22(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF22(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

/** Banderas del circuito comunes a las lecturas que dependen de la corriente. */
function circuitFlags(w: F22World, load: 'holder' | 'stage'): string[] {
  const f: string[] = [];
  const c = circuitF22(w);
  if (w.source.output && (!c.closed || c.load !== load) && !c.short) f.push('OPEN_CIRCUIT');
  if (c.closed && c.loose && c.load === load) f.push('LOOSE_CONTACT');
  if (w.source.output && c.load === load && w.source.cv) f.push('CV');
  if (c.load === load && sourceTransientF22(w)) f.push('TRANSIENT');
  return f;
}

function readCurrent(w: F22World): F22DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  const c = circuitF22(w);
  if (w.source.output && !c.closed) flags.push('OPEN_CIRCUIT');
  if (c.closed && c.loose) flags.push('LOOSE_CONTACT');
  if (w.source.output && w.source.cv) flags.push('CV');
  if (sourceTransientF22(w)) flags.push('TRANSIENT');
  const d = ammeterDisplayF22(w);
  if (d.over) flags.push('OVERRANGE');
  const res = ammRes(w);
  const i = w.leads.red.to === 'ammeter' ? w.source.i : 0;
  const value = d.over ? d.a : quant(i + (currentOnF22(w) ? gaussF22(w) * res * 0.6 * p.noiseFactor : 0), res);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'ammeter01');
  const r = addReading(w, {
    kind: 'current', instrumentId: 'ammeter01', value, unit: 'A', resolution: res, uncertainty: Math.max(p.uB.currentA, res / Math.sqrt(3)), sourceObjectIds: ['ammeter01', 'source01'], qualityFlags: qf,
    trueValue: w.source.i, target: c.load ?? 'none',
  });
  emitF22(w, 'CURRENT_READ', warnIf(qf), { a: value });
  return { ok: true, id: r.id, value };
}

function readMass(w: F22World): F22DispatchResult {
  const p = w.params;
  const b = w.balance;
  const s = w.stand;
  const flags: string[] = [];
  if (!b.tared || Math.abs(b.tarePan - panStatic(w)) > 1e-6) flags.push('NO_TARE');
  if (b.tared && b.taredLive) flags.push('TARED_LIVE');
  if (w.timeS < b.settleUntil || Math.abs(b.disp - panTarget(w)) > 2 * p.balance.resG) flags.push('UNSTABLE');
  if (s.plate && plateInGap(w)) {
    if (!s.clamped) flags.push('LOOSE');
    if (contactF22(w) > 0) flags.push('CONTACT');
    if (Math.abs(wireDzF22(w)) > p.uniformCm + 1e-6) flags.push('OUT_OF_GAP');
  } else if (s.plate && currentOnF22(w)) flags.push('OUT_OF_GAP');
  flags.push(...circuitFlags(w, 'holder'));
  const d = balanceDisplayF22(w);
  if (d.over) flags.push('OVERRANGE');
  const value = d.over ? NaN : quant(d.g + gaussF22(w) * p.balance.noiseG * p.noiseFactor, p.balance.resG);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'balance01');
  const truth = (plateForceF22(w) / p.g) * 1000;
  const r = addReading(w, {
    kind: 'mass', instrumentId: 'balance01', value, unit: 'g', resolution: p.balance.resG, uncertainty: p.uB.massG, sourceObjectIds: ['balance01', 'magnets01', 'plate01'], qualityFlags: qf,
    trueValue: truth, target: s.plate ?? 'none',
  });
  emitF22(w, 'MASS_READ', warnIf(qf), { g: value });
  return { ok: true, id: r.id, value };
}

function readRuler(w: F22World, viewDeg: number): F22DispatchResult {
  const p = w.params;
  const plate = w.stand.plate;
  if (!plate) return { ok: false, code: 'NO_PLATE' };
  const truth = w.plates[plate];
  const flags: string[] = [];
  const view = clamp(viewDeg, -80, 80);
  let shift = 0;
  if (Math.abs(view) > 5) {
    // La regla está separada de la placa: mirada de costado proyecta el borde sobre otra marca.
    flags.push('PARALLAX');
    shift = p.rulerGapCm * Math.tan(view * DEG);
  }
  const value = quant(truth + shift, p.rulerResCm);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'ruler01');
  const r = addReading(w, {
    kind: 'length', instrumentId: 'ruler01', value, unit: 'cm', resolution: p.rulerResCm, uncertainty: p.uB.rulerCm, sourceObjectIds: ['ruler01', 'plate01'], qualityFlags: qf,
    trueValue: truth, target: plate,
  });
  emitF22(w, 'RULER_READ', warnIf(qf), { cm: value });
  return { ok: true, id: r.id, value };
}

function readField(w: F22World): F22DispatchResult {
  const p = w.params;
  const pr = w.probe;
  const flags: string[] = [];
  if (!pr.connected) flags.push('UNPLUGGED');
  if (!pr.zeroed) flags.push('NO_ZERO');
  if (pr.zeroInField) flags.push('ZERO_IN_FIELD');
  if (pr.flipped) flags.push('PROBE_FLIPPED');
  if (w.timeS < pr.settleUntil) flags.push('UNSTABLE');
  if (pr.at === 'em' && emTransientF22(w)) flags.push('TRANSIENT');
  const d = teslaDisplayF22(w);
  if (d.over) flags.push('OVERRANGE');
  const res = probeRes(w);
  const value = !pr.connected ? NaN : d.over ? d.t : quant(d.t + gaussF22(w) * p.probe.noiseT * p.noiseFactor, res);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'tesla01');
  const truth = pr.at === 'gap' ? bGapF22(w) : pr.at === 'em' ? w.em.b : 0;
  const r = addReading(w, {
    kind: 'field', instrumentId: 'tesla01', value, unit: 'T', resolution: res, uncertainty: Math.max(p.uB.fieldT, res / Math.sqrt(3)), sourceObjectIds: ['tesla01', 'probe01'], qualityFlags: qf,
    trueValue: truth, target: pr.at,
  });
  emitF22(w, 'FIELD_READ', warnIf(qf), { t: value });
  return { ok: true, id: r.id, value };
}

function sensorFlags(w: F22World, kind: 'force' | 'torque'): string[] {
  const f = w.fsensor;
  const flags: string[] = [];
  if (!f.connected) flags.push('UNPLUGGED');
  if (!f.zeroed) flags.push('NO_ZERO');
  if (f.zeroLoaded) flags.push('ZERO_LOADED');
  if (!w.stage.locked) flags.push('UNLOCKED');
  if (w.timeS < f.settleUntil || Math.abs(w.stage.omega) > 0.5) flags.push('UNSTABLE');
  if (emTransientF22(w)) flags.push('TRANSIENT');
  flags.push(...circuitFlags(w, 'stage'));
  const d = sensorDisplayF22(w);
  if (kind === 'force' ? d.overN : d.overNm) flags.push('OVERRANGE');
  return flags;
}

function readForce(w: F22World): F22DispatchResult {
  const p = w.params.fsensor;
  if (!w.stage.mount) return { ok: false, code: 'NO_MOUNT' };
  const qf = [...new Set(sensorFlags(w, 'force'))];
  const d = sensorDisplayF22(w);
  const value = !w.fsensor.connected ? NaN : d.overN ? d.n : quant(d.n + gaussF22(w) * p.noiseN * w.params.noiseFactor, p.resN);
  raiseFlags(w, qf, 'fsensor01');
  const r = addReading(w, {
    kind: 'force', instrumentId: 'fsensor01', value, unit: 'N', resolution: p.resN, uncertainty: w.params.uB.forceN, sourceObjectIds: ['fsensor01', 'rod01'], qualityFlags: qf,
    trueValue: rodForceF22(w), target: w.stage.mount,
  });
  emitF22(w, 'FORCE_READ', warnIf(qf), { n: value });
  return { ok: true, id: r.id, value };
}

function readTorque(w: F22World): F22DispatchResult {
  const p = w.params.fsensor;
  if (!w.stage.mount) return { ok: false, code: 'NO_MOUNT' };
  const qf = [...new Set(sensorFlags(w, 'torque'))];
  const d = sensorDisplayF22(w);
  const value = !w.fsensor.connected ? NaN : d.overNm ? d.nm : quant(d.nm + gaussF22(w) * p.noiseNm * w.params.noiseFactor, p.resNm);
  raiseFlags(w, qf, 'fsensor01');
  const r = addReading(w, {
    kind: 'torque', instrumentId: 'fsensor01', value, unit: 'N·m', resolution: p.resNm, uncertainty: w.params.uB.torqueNm, sourceObjectIds: ['fsensor01', 'loop01'], qualityFlags: qf,
    trueValue: loopTorqueF22(w), target: w.stage.mount,
  });
  emitF22(w, 'TORQUE_READ', warnIf(qf), { nm: value });
  return { ok: true, id: r.id, value };
}

function readAngle(w: F22World): F22DispatchResult {
  const st = w.stage;
  if (!st.mount) return { ok: false, code: 'NO_MOUNT' };
  const flags: string[] = [];
  if (Math.abs(st.omega) > 0.5) flags.push('UNSTABLE');
  const value = quant(st.theta, 1);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'stage01');
  const r = addReading(w, {
    kind: 'angle', instrumentId: 'stage01', value, unit: '°', resolution: 1, uncertainty: w.params.uB.angleDeg, sourceObjectIds: ['stage01'], qualityFlags: qf,
    trueValue: st.theta, target: st.mount,
  });
  emitF22(w, 'ANGLE_READ', warnIf(qf), { deg: value });
  return { ok: true, id: r.id, value };
}

/** Conductor al que apunta el termómetro IR: la espira o la varilla montada, si no la placa. */
const hotTarget = (w: F22World): 'loop' | 'rod' | 'plate' => (w.stage.mount === 'loop' ? 'loop' : w.stage.mount === 'rod' ? 'rod' : 'plate');

function readTemperature(w: F22World): F22DispatchResult {
  const p = w.params;
  const t = hotTarget(w);
  const truth = w.thermal[t];
  const value = quant(truth + gaussF22(w) * 0.1 * p.noiseFactor, p.thermoResC);
  const r = addReading(w, {
    kind: 'temperature', instrumentId: 'thermo01', value, unit: '°C', resolution: p.thermoResC, uncertainty: p.thermoResC, sourceObjectIds: ['thermo01'], qualityFlags: [],
    trueValue: truth, target: t,
  });
  emitF22(w, 'TEMPERATURE_READ', truth > p.thermal.warnC ? 'WARN' : 'INFO', { c: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F22World): F22DispatchResult {
  if (w.source.output || w.em.on || currentOnF22(w)) {
    // Cerrar con la fuente o el electroimán energizados (F22-E38).
    errF22(w, 'E38', 'CLOSE_ENERGIZED', 'CRITICAL');
    return { ok: false, code: w.source.output ? 'OUTPUT_ON' : 'EM_ON' };
  }
  if (Math.abs(w.em.b) > 0.002) return { ok: false, code: 'FIELD_DECAYING' };
  if (w.thermal.loop > w.params.thermal.safeC) return { ok: false, code: 'HOT' };
  if ((Object.keys(w.leads) as LeadId[]).some((k) => w.leads[k].to !== null)) return { ok: false, code: 'LEADS_CONNECTED' };
  if (w.probe.at !== 'rest') return { ok: false, code: 'PROBE_OUT' };
  rearmErrF22(w, 'E38');
  flagF22(w, 'stationClosed');
  emitF22(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F22World): F22DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (w.source.output) return { ok: false, code: 'OUTPUT_ON' };
  if (b.code === 'SHORT_TRIP' && circuitF22(w).short) return { ok: false, code: 'SHORT' };
  if (b.code === 'OVERHEAT' && w.thermal.loop > w.params.thermal.warnC) return { ok: false, code: 'HOT' };
  w.safety.block = null;
  w.source.tripped = false;
  emitF22(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

function block(w: F22World, code: string) {
  w.source.output = false;
  w.source.changedT = w.timeS;
  if (!w.safety.block) {
    w.safety.block = { code, since: w.timeS };
    bumpF22(w, code === 'OVERHEAT' ? 'overheat' : 'blocks');
  }
}

// ─────────────────────────── Paso de simulación ───────────────────────────

export function stepF22World(w: F22World): void {
  const p = w.params;
  const dt = p.dtS;
  w.tick++;
  const t = r6(w.timeS + dt);
  // Fuente: contacto flojo intermitente y respuesta de primer orden hacia la corriente posible.
  const s = w.source;
  const c = circuitF22(w);
  if (s.output && c.closed && c.loose && !c.short && w.timeS >= s.openUntil && rand(w) < 0.04 * Math.max(p.noiseFactor, 0.5)) s.openUntil = r6(w.timeS + 0.15);
  const target = sourceTarget(w);
  s.cv = s.output && c.closed && s.iSet * c.r > p.source.vMax + 1e-9;
  s.i = r9(s.i + (target - s.i) * (1 - Math.exp(-dt / p.source.tauS)));
  if (Math.abs(s.i) < 1e-6) s.i = 0;
  s.v = r6(c.closed && s.output ? Math.min(p.source.vMax, Math.abs(s.i) * c.r) : 0);
  // Cortocircuito: la protección dispara (F22-E09, seguridad).
  if (s.output && c.short && s.iSet > 0) {
    s.shortS = r6(s.shortS + dt);
    if (s.shortS >= p.source.tripS) {
      s.tripped = true;
      errF22(w, 'E09', 'SHORT_TRIP', 'CRITICAL');
      bumpF22(w, 'shortTrips');
      block(w, 'SHORT_TRIP');
    }
  } else s.shortS = 0;
  // Electroimán.
  const em = w.em;
  const bT = em.on ? em.bSet * em.polarity : 0;
  em.b = r9(em.b + (bT - em.b) * (1 - Math.exp(-dt / p.em.tauS)));
  if (Math.abs(em.b) < 1e-7) em.b = 0;
  // Espira suelta: gira hacia el campo con amortiguamiento (subpasos semiimplícitos).
  const st = w.stage;
  if (!st.locked && st.mount === 'loop') {
    const l = p.loop;
    const iS = c.load === 'stage' ? s.i : 0;
    const k = l.N * iS * l.A * em.b;
    let th = st.theta * DEG;
    let om = st.omega * DEG;
    const n = 10;
    const h = dt / n;
    for (let j = 0; j < n; j++) {
      const tau = -k * Math.sin(th);
      const om1 = (om + (h * tau) / l.inertia) / (1 + (h * l.damping) / l.inertia);
      w.energy.mech += tau * om1 * h;
      w.energy.friction += l.damping * om1 * om1 * h;
      om = om1;
      th += om * h;
    }
    st.theta = r4(clamp(th / DEG, -THETA_MAX, THETA_MAX));
    st.omega = r4(Math.abs(om / DEG) < 0.05 ? 0 : om / DEG);
  } else st.omega = 0;
  // Placa sin trabar: la fuerza la corre en el portaplacas (F22-E01).
  const sd = w.stand;
  if (sd.plate && !sd.clamped) {
    const F = plateForceF22(w);
    const floor = G.yoke.z1 - (plateBottom(w) - sd.slip);
    const goal = Math.abs(F) > 0.002 ? clamp(Math.sign(F) * SLIP_MAX, floor, SLIP_MAX) : sd.slip;
    const step = SLIP_RATE * dt;
    sd.slip = r4(sd.slip + clamp(goal - sd.slip, -step, step));
  }
  // Calor de Joule (Euler explícito: el libro usa la misma potencia y la misma pérdida).
  const th = w.thermal;
  const pt = p.thermal;
  const iL = c.closed && !c.short ? s.i : 0;
  const R = p.r;
  const pw = {
    plate: c.load === 'holder' ? iL * iL * (R.holder + R.platePerCm * (sd.plate ? w.plates[sd.plate] : 0)) : 0,
    rod: c.load === 'stage' && st.mount === 'rod' ? iL * iL * R.rod : 0,
    loop: c.load === 'stage' && st.mount === 'loop' ? iL * iL * R.loop * (1 + R.alpha * (th.loop - 20)) : 0,
  };
  const heat = (key: 'plate' | 'rod' | 'loop', C: number, hh: number) => {
    const loss = hh * (th[key] - th.room);
    w.energy.joule += pw[key] * dt;
    w.energy.toAir += loss * dt;
    th[key] += (dt * (pw[key] - loss)) / C;
  };
  heat('plate', pt.cPlate, pt.hPlate);
  heat('rod', pt.cRod, pt.hRod);
  heat('loop', pt.cLoop, pt.hLoop);
  // La espira por encima de su corriente nominal (F22-E10) y su sobretemperatura (bloqueo).
  if (st.mount === 'loop' && c.load === 'stage' && Math.abs(s.i) > p.loop.iRated) errF22(w, 'E10', 'LOOP_OVERLOAD', 'WARN', { a: r2(Math.abs(s.i)) });
  if (th.loop > pt.warnC && !w.evidence['latch:hotLoop']) {
    w.evidence['latch:hotLoop'] = 1;
    emitF22(w, 'LOOP_HOT', 'WARN', { c: r2(th.loop) });
  }
  if (th.loop > pt.blockC) block(w, 'OVERHEAT');
  // Balanza: sigue lo que siente el platillo con su constante de tiempo.
  const b = w.balance;
  b.disp = r9(b.disp + (panTarget(w) - b.disp) * (1 - Math.exp(-dt / p.balance.tauS)));
  w.timeS = t;
}

export function runF22For(w: F22World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF22World(w);
}

export function f22Summary(w: F22World) {
  return {
    i: r4(w.source.i),
    out: w.source.output,
    b: r4(w.em.b),
    F: r6(plateForceF22(w)),
    m: r4(w.balance.disp),
    th: r2(w.stage.theta),
    T: r2(w.thermal.loop),
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

/** Altura del brazo con el conductor en el centro del entrehierro (cm). */
export { ARM_CENTER as ARM_CENTER_F22 };
