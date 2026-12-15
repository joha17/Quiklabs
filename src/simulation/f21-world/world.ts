/**
 * Mundo de F21 — cartografía de campos magnéticos: imán, campo terrestre y bobina cuadrada. Paso fijo determinista de
 * 0,05 s (§6); la escena solo dibuja este estado y envía hechos geométricos.
 *
 * - Campo total (§3): B = B_Tierra (sitio del docente) + B_imán (modelo de dos polos suavizados) + B_bobina
 *   (Biot–Savart de cada tramo recto del alambre REALMENTE enrollado) + B_hierro (dipolo inducido en el bloque de acero
 *   por el campo de las otras fuentes). Nada se anima: cada lectura sale de este campo en el punto del instrumento.
 * - Sondas Hall uniaxiales: muestran dot(B, eje)·escala·signo con retardo de primer orden + corrimiento propio +
 *   compensación del cero (absoluto con la funda de mu-metal, relativo en el aire). Rango, resolución y saturación.
 * - Brújula y aguja del inclinómetro: τ = m × B con inercia, amortiguamiento y fricción del pivote (subpasos de 5 ms;
 *   el período natural en el campo terrestre es de unos 4 s, de modo que 0,05 s nunca se aplica a un ciclo).
 * - Circuito serie: fuente CC/CV con arranque suave, inversor de doble polo, amperímetro y la bobina con R(T) del cobre;
 *   el alambre se calienta con I²R y cede calor a la sala; corte térmico a 75 °C.
 */
import type { F21Command, F21DispatchResult, PpeItem } from './commands';
import type { F21Object, F21Params, F21Setup, F21World, NeedleState, Pose, ProbeId, ReadingF21 } from './types';
import { hashRandom } from '../core/rng';
import { bumpF21, emitF21, errF21, flagF21, gaussF21, rearmErrF21 } from './events';
import { conservedTotalsF21, energyResidualF21, heatCapF21, storedHeatF21, totalMassF21, wireAreaF21, wireLengthF21 } from './conservation';
import {
  GEOF21, coilSegments, collides, compassPoint, dipPoint, gridToRoom, gridTop, insideMagnet, ironPoint, magnetPose, mapZ, probePoint, rotatedAabb, type Box,
} from './geometry';
import { MU0, add, barMagnetField, copperResistance, dipoleField, dot, norm, scale, segmentField, sub, type V3 } from '../models/f21/equations';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF21, latchF21, rearmF21, bumpF21, flagF21, errF21 } from './events';
export { conservedTotalsF21, energyResidualF21, storedHeatF21, totalMassF21 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const norm360 = (d: number) => ((num(d) % 360) + 360) % 360;
const G = GEOF21;

/** Distancia (cm) a la que la brújula «toca» el imán y la aguja satura (F21-E04). */
const TOO_CLOSE_CM = 6;
/** Velocidad angular que recibe la aguja al apoyar la brújula (°/s). */
const NEEDLE_KICK_DPS = 60;
/** Distancia (cm) del imán o del hierro bajo la cual un cero relativo de la sonda 1 queda sesgado (F21-E24). */
const BIAS_CM = 30;
/** Distancia (cm) del bloque de acero a la sonda bajo la cual perturba el mapa (F21-E06). */
const IRON_CM = 20;
/** Velocidad de la aguja (°/s) sobre la cual se considera en movimiento. */
const MOVING_DPS = 0.3;
/** Corriente (A) sobre la cual el circuito se considera energizado. */
const LIVE_A = 0.01;
/** Subpasos de las agujas por paso de 0,05 s. */
const NEEDLE_SUB = 10;

/** Escenarios docentes (§10). */
export const SF21 = {
  NOMINAL: 'F21-S01_nominal',
  OFFSET: 'F21-S02_zero_offset',
  RANGE: 'F21-S03_reduced_range',
  TILT: 'F21-S04_grid_tilted',
  DELAY: 'F21-S05_sensor_delay',
  REVERSED: 'F21-S06_probe_reversed',
  IRON: 'F21-S07_iron_nearby',
  STRONG: 'F21-S08_strong_magnet',
  IDEAL: 'F21-S09_ideal',
  HOT: 'F21-S10_poor_cooling',
  RESUME: 'F21-S11_interrupted',
  UNCERT: 'F21-S12_uncertified',
} as const;

export interface F21WorldSpec {
  objects: F21Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF21World(spec: F21WorldSpec, seed: number, params: F21Params): F21World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F21Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const p: F21Params = structuredClone(params);
  if (has(SF21.IDEAL)) {
    p.scientificMode = 'CURRICULAR';
    p.noiseFactor = 0;
    p.tesla.offset = 0;
    p.needle.frictionDeg = 0;
    p.tesla.tauS = 0.05;
  }
  if (has(SF21.OFFSET)) p.tesla.offset *= 8;
  if (has(SF21.RANGE)) {
    p.tesla.ranges = [100];
    p.tesla.res = [0.1];
  }
  if (has(SF21.DELAY)) p.tesla.tauS = 2;
  if (has(SF21.STRONG)) p.magnet.m = 2;
  if (has(SF21.HOT)) p.heat.hPerM *= 0.5;
  const realistic = p.scientificMode === 'REALISTIC';
  const nR = p.tesla.ranges.length;
  const probe = (id: ProbeId) => ({
    connected: false, yawDeg: id === 'p1' ? 0 : 90, pitchDeg: 0, sleeve: false,
    offset: Array.from({ length: nR }, (_, i) => (realistic || has(SF21.OFFSET) ? r2(2 * p.tesla.offset * h(`off${id}${i}`) * (1 + 0.5 * i)) : 0)),
    comp: Array.from({ length: nR }, () => null), zeroMode: Array.from({ length: nR }, () => null), zeroBiased: Array.from({ length: nR }, () => false),
    sign: id === 'p2' && has(SF21.REVERSED) ? -1 : 1,
    scale: has(SF21.UNCERT) ? 1.03 : realistic ? r6(1 + 0.004 * h(`k${id}`)) : 1,
    lag: 0, settledFrom: 0,
  });
  const resume = has(SF21.RESUME);
  const w: F21World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    gridLevel: !has(SF21.TILT),
    compass: { onGrid: false, gx: 0, gy: 0, needle: { angle: 0, omega: 0 } },
    dip: { betaDeg: 60, needle: { angle: 0, omega: 0 } },
    magnet: resume ? { onGrid: true, gx: 0, gy: 0, deg: 0 } : { onGrid: false, gx: 0, gy: 0, deg: 0 },
    iron: has(SF21.IRON) ? { x: G.grid.cx - G.grid.half - G.iron.len / 2 - 1, y: G.grid.cy + 14 } : { x: G.iron.homeX, y: G.iron.homeY },
    carriage: { gx: -18, gy: -18 },
    probe2S: G.probe2.sMin,
    probes: { p1: probe('p1'), p2: probe('p2') },
    tesla: { on: false, rangeIdx: Math.min(1, nR - 1) },
    supply: resume ? { on: true, iSet: 1, vSet: 6, iOut: 1, changedT: 0 } : { on: false, iSet: 0, vSet: 6, iOut: 0, changedT: 0 },
    coil: resume ? { sides: 40, leadA: true, leadB: true, polarity: 1, tempC: 22, roomC: 22 } : { sides: 0, leadA: false, leadB: false, polarity: 0, tempC: 22, roomC: 22 },
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { u0: 0, work: 0, lost: 0 },
    initialTotals: { massKg: 0 },
  };
  // Agujas en reposo en su equilibrio (la brújula y el inclinómetro llegan quietos a la mesa).
  w.compass.needle.angle = r6(needleEq(w, 'compass').eq);
  w.dip.needle.angle = r6(needleEq(w, 'dip').eq);
  for (const id of ['p1', 'p2'] as const) w.probes[id].lag = r6(probeTarget(w, id));
  w.initialTotals = { massKg: totalMassF21(w) };
  w.energy = { u0: storedHeatF21(w), work: 0, lost: 0 };
  return w;
}

// ─────────────────────────── Campo magnético ───────────────────────────

const cmToM = (p: { x: number; y: number; z: number }): V3 => [p.x / 100, p.y / 100, p.z / 100];

export const siteOfF21 = (w: F21World) => w.params.sites[w.params.site] ?? Object.values(w.params.sites)[0];

/** Campo terrestre (T): componente horizontal hacia el norte magnético (+y girado la declinación) y vertical. */
export function earthFieldF21(w: F21World): V3 {
  const s = siteOfF21(w);
  return [s.bh * 1e-6 * Math.sin(s.decl * DEG), s.bh * 1e-6 * Math.cos(s.decl * DEG), -s.bDown * 1e-6];
}

/** Campo del imán (T) en un punto (m). En la bandeja, la armadura cierra su circuito: sin campo exterior. */
export function magnetFieldF21(w: F21World, P: V3): V3 {
  if (!w.magnet.onGrid) return [0, 0, 0];
  const m = magnetPose(w);
  const p = w.params.magnet;
  const axis: V3 = [Math.cos(m.deg * DEG), Math.sin(m.deg * DEG), 0];
  return barMagnetField(cmToM(m), axis, p.m, (p.len * p.poleFrac) / 100, p.epsCm / 100, P);
}

/** Corriente verdadera por la bobina (A, con el signo del inversor). */
export const coilCurrentF21 = (w: F21World) => w.supply.iOut;

/** Campo de la bobina (T) en un punto (m): Biot–Savart del alambre enrollado. */
export function coilFieldF21(w: F21World, P: V3): V3 {
  const I = coilCurrentF21(w);
  if (Math.abs(I) < 1e-12 || w.coil.sides <= 0) return [0, 0, 0];
  let B: V3 = [0, 0, 0];
  for (const [a, b] of coilSegments(w.coil.sides, w.params.coil.a, w.params.coil.pitchMm / 1000)) B = add(B, segmentField(a, b, I, P));
  return B;
}

/** Dipolo inducido en el bloque de acero (A·m²) por el campo de las demás fuentes en su centro. */
export function ironMomentF21(w: F21World): V3 {
  const P = cmToM(ironPoint(w));
  const B = add(add(earthFieldF21(w), magnetFieldF21(w, P)), coilFieldF21(w, P));
  return scale(B, (w.params.iron.chiEff * w.params.iron.volM3) / MU0);
}

/** Campo total (T) en un punto de la sala (cm). */
export function fieldAtF21(w: F21World, pCm: { x: number; y: number; z: number }): V3 {
  const P = cmToM(pCm);
  let B = add(add(earthFieldF21(w), magnetFieldF21(w, P)), coilFieldF21(w, P));
  const ir = sub(P, cmToM(ironPoint(w)));
  if (norm(ir) > 0.03) B = add(B, dipoleField(ironMomentF21(w), ir));
  return B;
}

/** Eje sensible de una sonda (vector unitario de la sala). */
export function probeAxisF21(w: F21World, id: ProbeId): V3 {
  const pr = w.probes[id];
  const c = Math.cos(pr.pitchDeg * DEG);
  return [c * Math.cos(pr.yawDeg * DEG), c * Math.sin(pr.yawDeg * DEG), Math.sin(pr.pitchDeg * DEG)];
}

/** Lo que «ve» el elemento Hall (µT): proyección con su signo de montaje, escala y la funda si está puesta. */
function probeTarget(w: F21World, id: ProbeId): number {
  const pr = w.probes[id];
  const B = fieldAtF21(w, probePoint(w, id));
  const v = pr.sign * pr.scale * dot(B, probeAxisF21(w, id)) * 1e6;
  return pr.sleeve ? v * w.params.tesla.shield : v;
}

/** Campo verdadero proyectado en el eje declarado de la sonda (µT, sin retardo ni corrimientos). */
export const probeTrueF21 = (w: F21World, id: ProbeId) => dot(fieldAtF21(w, probePoint(w, id)), probeAxisF21(w, id)) * 1e6;

const rangeOf = (w: F21World) => w.params.tesla.ranges[w.tesla.rangeIdx] ?? w.params.tesla.ranges[0];
const resOf = (w: F21World) => w.params.tesla.res[w.tesla.rangeIdx] ?? w.params.tesla.res[0];

/** Lectura en pantalla de una sonda (µT, sin ruido) y sus banderas. */
export function teslaDisplayF21(w: F21World, id: ProbeId): { v: number; flags: string[] } {
  const pr = w.probes[id];
  if (!w.tesla.on) return { v: NaN, flags: ['OFF'] };
  if (!pr.connected) return { v: NaN, flags: ['UNPLUGGED'] };
  const r = w.tesla.rangeIdx;
  let v = pr.lag + pr.offset[r] + (pr.comp[r] ?? 0);
  const flags = probeFlags(w, id);
  const R = rangeOf(w);
  if (Math.abs(v) > R) {
    flags.push('CLIPPED');
    v = Math.sign(v) * R;
  }
  return { v: quantizeReading(v, resOf(w)), flags };
}

function probeFlags(w: F21World, id: ProbeId): string[] {
  const pr = w.probes[id];
  const r = w.tesla.rangeIdx;
  const f: string[] = [];
  if (pr.sleeve) f.push('SHIELDED');
  if (pr.comp[r] === null) f.push(pr.comp.some((c) => c !== null) ? 'RANGE_CHANGED' : 'NO_ZERO');
  else if (pr.zeroMode[r] === 'rel') f.push('REL_ZERO');
  if (pr.zeroBiased[r]) f.push('BAD_ZERO');
  if (Math.abs(probeTarget(w, id) - pr.lag) > Math.max(resOf(w), 0.5)) f.push('UNSETTLED');
  if (id === 'p2') {
    const ax = pr.sign * probeAxisF21(w, 'p2')[1];
    if (ax < -0.9) f.push('REVERSED');
    else if (Math.abs(ax) < Math.cos(20 * DEG)) f.push('AXIS_OFF');
    if (supplyTransient(w)) f.push('TRANSIENT');
    if (w.supply.on && !circuitClosedF21(w)) f.push('OPEN_CIRCUIT');
  } else {
    const yaw = norm360(pr.yawDeg);
    if (Math.abs(pr.pitchDeg) < 20 && (Math.abs(yaw - 180) < 20 || Math.abs(yaw - 270) < 20)) f.push('REVERSED');
    const mp = magnetPose(w);
    const pp = probePoint(w, 'p1');
    if (w.magnet.onGrid && Math.hypot(pp.x - mp.x, pp.y - mp.y) < 2.5 * w.params.magnet.len - 1e-9) f.push('NEAR_FIELD');
    const ip = ironPoint(w);
    if (Math.hypot(pp.x - ip.x, pp.y - ip.y) < IRON_CM) f.push('IRON_NEAR');
  }
  return f;
}

// ─────────────────────────── Agujas ───────────────────────────

/** Equilibrio de una aguja (°) y la componente del campo que la orienta (T). */
function needleEq(w: F21World, which: 'compass' | 'dip'): { eq: number; b: number } {
  if (which === 'compass') {
    const B = fieldAtF21(w, compassPoint(w));
    const b = Math.hypot(B[0], B[1]);
    return { eq: b > 0 ? norm360(Math.atan2(B[0], B[1]) / DEG) : 0, b };
  }
  const B = fieldAtF21(w, dipPoint());
  const u: V3 = [Math.sin(w.dip.betaDeg * DEG), Math.cos(w.dip.betaDeg * DEG), 0];
  const bu = dot(B, u);
  const bDown = -B[2];
  return { eq: Math.atan2(bDown, bu) / DEG, b: Math.hypot(bu, bDown) };
}

/** Diferencia angular con signo a − b en (−180, 180]. */
const dAng = (a: number, b: number) => {
  const d = (((a - b) % 360) + 540) % 360 - 180;
  return d === -180 ? 180 : d;
};

/** Fricción del pivote (°) de una aguja: mayor si la brújula está sobre el tablero sin nivelar. */
const frictionOf = (w: F21World, which: 'compass' | 'dip') =>
  which === 'compass' && w.compass.onGrid && !w.gridLevel ? w.params.needle.tiltFrictionDeg : w.params.needle.frictionDeg;

function stepNeedle(w: F21World, which: 'compass' | 'dip') {
  const n: NeedleState = which === 'compass' ? w.compass.needle : w.dip.needle;
  const { eq, b } = needleEq(w, which);
  const p = w.params.needle;
  const k = p.kPerT * Math.min(b, 0.02);
  const w0 = Math.sqrt(k);
  const mu = k * Math.sin(frictionOf(w, which) * DEG);
  const h = w.params.dtS / NEEDLE_SUB;
  let th = n.angle * DEG;
  let om = n.omega * DEG;
  for (let i = 0; i < NEEDLE_SUB; i++) {
    const torque = k * Math.sin(dAng(eq, th / DEG) * DEG);
    if (Math.abs(om) < 1e-3 && Math.abs(torque) <= mu) {
      om = 0;
      continue;
    }
    const fr = om !== 0 ? Math.sign(om) * mu : Math.sign(torque) * mu * 0;
    om += (torque - fr - 2 * p.zeta * w0 * om) * h;
    th += om * h;
  }
  n.angle = r6(which === 'compass' ? norm360(th / DEG) : th / DEG);
  n.omega = r6(om / DEG);
}

export const needleMovingF21 = (w: F21World, which: 'compass' | 'dip') => Math.abs((which === 'compass' ? w.compass.needle : w.dip.needle).omega) > MOVING_DPS;

/** Rumbo que indica la aguja de la brújula (°, 0 = +y, 90 = +x). */
export const compassHeadingF21 = (w: F21World) => w.compass.needle.angle;

/** Declinación local del campo horizontal en el inclinómetro (°): el meridiano magnético. */
export function localMeridianF21(w: F21World): number {
  const B = fieldAtF21(w, dipPoint());
  return norm360(Math.atan2(B[0], B[1]) / DEG);
}

// ─────────────────────────── Circuito y calor ───────────────────────────

export const circuitClosedF21 = (w: F21World) => w.coil.leadA && w.coil.leadB && w.coil.polarity !== 0 && w.coil.sides > 0;

/** Resistencia del alambre enrollado a su temperatura (Ω). */
export const coilResistanceF21 = (w: F21World) => (w.coil.sides > 0 ? copperResistance(wireLengthF21(w), wireAreaF21(w), w.coil.tempC, w.params.coil.rho20, w.params.coil.alpha) : 0);

/** Corriente que pide el circuito (A, con signo): límite de corriente o tensión / R, lo que sea menor. */
export function supplyTargetF21(w: F21World): number {
  const s = w.supply;
  if (!s.on || !circuitClosedF21(w)) return 0;
  const R = coilResistanceF21(w) + w.params.coil.rExtra;
  return w.coil.polarity * Math.min(s.iSet, s.vSet / R);
}

const supplyTransient = (w: F21World) => Math.abs(supplyTargetF21(w) - w.supply.iOut) > 0.005;

export const energizedF21 = (w: F21World) => Math.abs(w.supply.iOut) > LIVE_A;

/** Tensión en bornes de la fuente (V). */
export const supplyVoltageF21 = (w: F21World) => Math.abs(w.supply.iOut) * (coilResistanceF21(w) + w.params.coil.rExtra);

function stepCircuit(w: F21World) {
  const p = w.params;
  const dt = p.dtS;
  const s = w.supply;
  const target = supplyTargetF21(w);
  const d = target - s.iOut;
  const maxD = p.supply.slewAps * dt;
  s.iOut = r6(Math.abs(d) <= maxD ? target : s.iOut + Math.sign(d) * maxD);
  // Calor del alambre (actualización explícita consistente con el libro: dU = (P − pérdida)·dt exactamente).
  const len = wireLengthF21(w);
  if (len <= 0) return;
  const C = heatCapF21(w);
  const hh = p.heat.hPerM * len;
  const P = s.iOut * s.iOut * coilResistanceF21(w);
  const loss = hh * (w.coil.tempC - w.coil.roomC);
  w.coil.tempC = w.coil.tempC + ((P - loss) * dt) / C;
  w.energy.work += P * dt;
  w.energy.lost += loss * dt;
  if (w.coil.tempC > p.heat.tripC && s.on) {
    // Corte térmico: la fuente se apaga y el puesto queda bloqueado hasta que el alambre se enfríe (F21-E17).
    s.on = false;
    s.iOut = 0;
    s.changedT = w.timeS;
    bumpF21(w, 'overheat');
    errF21(w, 'E17', 'OVERHEAT_TRIP', 'CRITICAL', { c: r1(w.coil.tempC) });
    if (!w.safety.block) w.safety.block = { code: 'OVERHEAT', since: w.timeS };
  }
}

function resetLedger(w: F21World) {
  w.energy = { u0: storedHeatF21(w), work: 0, lost: 0 };
}

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F21Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F21Command['type']>(['acknowledge', 'teacherStop', 'inspect', 'setPose', 'supplyPower', 'setCurrent', 'readTemperature']);
/** Comandos que cambian la configuración del teslámetro (nueva versión de configuración). */
const CONFIG = new Set<F21Command['type']>(['setRange', 'connectProbe', 'teslaPower', 'zeroProbe', 'setSite']);

export function dispatchF21(w: F21World, cmd: F21Command): F21DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && cmd.type === 'supplyPower' && cmd.on) return { ok: false, code: 'BLOCKED' };
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type)) w.configVersion++;
  return res;
}

function route(w: F21World, cmd: F21Command): F21DispatchResult {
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
    case 'levelGrid':
      if (w.gridLevel === !!cmd.on) return { ok: true };
      w.gridLevel = !!cmd.on;
      w.trial++;
      if (w.gridLevel) rearmErrF21(w, 'E05');
      emitF21(w, w.gridLevel ? 'GRID_LEVELED' : 'GRID_UNLEVELED', 'INFO');
      return { ok: true };
    // Brújulas y sitio
    case 'placeCompass':
      return placeCompass(w, !!cmd.onGrid, num(cmd.gx), num(cmd.gy));
    case 'readCompass':
      return readCompass(w, num(cmd.viewDeg));
    case 'rotateDip': {
      const b = r1(norm360(num(cmd.deg)));
      if (b === w.dip.betaDeg) return { ok: true, value: b };
      w.dip.betaDeg = b;
      return { ok: true, value: b };
    }
    case 'readDip':
      return readDip(w, num(cmd.viewDeg));
    case 'setSite': {
      const s = String(cmd.site);
      if (!p.sites[s]) return { ok: false, code: 'NO_SITE' };
      if (s === p.site) return { ok: true };
      // Cambiar el sitio con datos tomados: la serie mezcla dos campos terrestres (F21-E11).
      if (w.readingOrder.some((id) => ['field', 'heading', 'dip'].includes(w.readings[id].kind))) errF21(w, 'E11', 'SITE_CHANGED_WITH_DATA', 'WARN', { site: s });
      p.site = s;
      w.trial++;
      emitF21(w, 'SITE_SET', 'INFO', { site: s });
      return { ok: true };
    }
    // Imán, hierro, carro y sondas
    case 'placeMagnet':
      return placeMagnet(w, !!cmd.onGrid, num(cmd.gx), num(cmd.gy), num(cmd.deg));
    case 'moveIron':
      return moveIron(w, num(cmd.x, w.iron.x), num(cmd.y, w.iron.y));
    case 'moveCarriage':
      return moveCarriage(w, num(cmd.gx, w.carriage.gx), num(cmd.gy, w.carriage.gy));
    case 'moveProbe2': {
      const s = r1(clamp(cmd.s, G.probe2.sMin, G.probe2.sMax));
      if (s === w.probe2S) return { ok: true, value: s };
      w.probe2S = s;
      w.probes.p2.settledFrom = w.timeS;
      return { ok: true, value: s };
    }
    case 'rotateProbe': {
      const pr = w.probes[cmd.id === 'p2' ? 'p2' : 'p1'];
      const y = r1(norm360(num(cmd.yawDeg)));
      if (y === pr.yawDeg) return { ok: true, value: y };
      pr.yawDeg = y;
      pr.settledFrom = w.timeS;
      return { ok: true, value: y };
    }
    case 'tiltProbe': {
      const pr = w.probes[cmd.id === 'p2' ? 'p2' : 'p1'];
      const t = r1(clamp(cmd.pitchDeg, -90, 90));
      if (t === pr.pitchDeg) return { ok: true, value: t };
      pr.pitchDeg = t;
      pr.settledFrom = w.timeS;
      return { ok: true, value: t };
    }
    case 'sleeveProbe': {
      const id = cmd.id === 'p2' ? 'p2' : 'p1';
      const pr = w.probes[id];
      if (pr.sleeve === !!cmd.on) return { ok: true };
      pr.sleeve = !!cmd.on;
      pr.settledFrom = w.timeS;
      if (!pr.sleeve) rearmErrF21(w, 'E28');
      emitF21(w, pr.sleeve ? 'SLEEVE_ON' : 'SLEEVE_OFF', 'INFO', { id: id === 'p1' ? 1 : 2 });
      return { ok: true };
    }
    case 'connectProbe': {
      const id = cmd.id === 'p2' ? 'p2' : 'p1';
      const pr = w.probes[id];
      if (pr.connected === !!cmd.on) return { ok: true };
      pr.connected = !!cmd.on;
      if (pr.connected) rearmErrF21(w, 'E22');
      emitF21(w, pr.connected ? 'PROBE_CONNECTED' : 'PROBE_DISCONNECTED', 'INFO', { id: id === 'p1' ? 1 : 2 });
      return { ok: true };
    }
    case 'teslaPower':
      if (w.tesla.on === !!cmd.on) return { ok: true };
      w.tesla.on = !!cmd.on;
      if (w.tesla.on) rearmErrF21(w, 'E21');
      emitF21(w, w.tesla.on ? 'TESLA_ON' : 'TESLA_OFF', 'INFO');
      return { ok: true };
    case 'setRange': {
      const i = Math.round(clamp(cmd.idx, 0, p.tesla.ranges.length - 1));
      if (i === w.tesla.rangeIdx) return { ok: true, value: p.tesla.ranges[i] };
      w.tesla.rangeIdx = i;
      emitF21(w, 'RANGE_SET', 'INFO', { ut: p.tesla.ranges[i] });
      return { ok: true, value: p.tesla.ranges[i] };
    }
    case 'zeroProbe':
      return zeroProbe(w, cmd.id === 'p2' ? 'p2' : 'p1');
    case 'readField':
      return readField(w, cmd.id === 'p2' ? 'p2' : 'p1');
    // Bobina y circuito
    case 'windSide':
      return windSide(w, cmd.dir === -1 ? -1 : 1);
    case 'connectLead':
      return connectLead(w, cmd.end === 'b' ? 'b' : 'a', !!cmd.on);
    case 'setPolarity': {
      const s = cmd.sign === -1 ? -1 : cmd.sign === 1 ? 1 : 0;
      if (s === w.coil.polarity) return { ok: true };
      if (energizedF21(w)) {
        // Mover el inversor con corriente: arco entre las cuchillas (F21-E18).
        errF21(w, 'E18', 'ARC_UNDER_LOAD', 'CRITICAL', { what: 'reverser' });
        bumpF21(w, 'arc');
        return { ok: false, code: 'POWERED' };
      }
      w.coil.polarity = s;
      w.supply.changedT = w.timeS;
      w.trial++;
      emitF21(w, 'POLARITY_SET', 'INFO', { sign: s });
      return { ok: true };
    }
    case 'supplyPower': {
      const on = !!cmd.on;
      if (w.supply.on === on) return { ok: true };
      w.supply.on = on;
      w.supply.changedT = w.timeS;
      emitF21(w, on ? 'SUPPLY_ON' : 'SUPPLY_OFF', 'INFO', { a: w.supply.iSet });
      return { ok: true };
    }
    case 'setCurrent': {
      const a = r2(clamp(cmd.a, 0, p.supply.iMax));
      if (a === w.supply.iSet) return { ok: true, value: a };
      w.supply.iSet = a;
      w.supply.changedT = w.timeS;
      emitF21(w, 'CURRENT_SET', 'INFO', { a });
      return { ok: true, value: a };
    }
    case 'setVoltage': {
      const v = r1(clamp(cmd.v, 0, p.supply.vMax));
      if (v === w.supply.vSet) return { ok: true, value: v };
      w.supply.vSet = v;
      w.supply.changedT = w.timeS;
      emitF21(w, 'VOLTAGE_SET', 'INFO', { v });
      return { ok: true, value: v };
    }
    case 'readCurrent':
      return readCurrent(w);
    case 'readTurns':
      return readTurns(w);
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
        w.supply.on = false;
        w.supply.iOut = 0;
      }
      emitF21(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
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

function startWork(w: F21World): F21DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF21(w, `err:${PPE_ERR[k][0]}`);
      emitF21(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF21(w, 'ppe');
  emitF21(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F21World, target: string): F21DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF21(w, `inspected:${target}`);
  const p = w.params;
  const s = siteOfF21(w);
  const ok = (good: boolean, a: string, b: string, params?: Record<string, number | string>) => emitF21(w, good ? a : b, good ? 'INFO' : 'WARN', params);
  switch (o.kind) {
    case 'compass':
      emitF21(w, 'INSPECT_COMPASS', 'INFO', { res: p.needle.resDeg });
      break;
    case 'dip':
      emitF21(w, 'INSPECT_DIP', 'INFO', { site: p.site, bh: s.bh, bz: s.bDown });
      break;
    case 'grid':
      ok(w.gridLevel, 'INSPECT_GRID', 'INSPECT_GRID_TILTED', { cm: 2 * G.grid.lim });
      break;
    case 'probe':
      emitF21(w, 'INSPECT_PROBE', 'INFO', { id: o.id === 'probe1' ? 1 : 2 });
      break;
    case 'magnet':
      emitF21(w, 'INSPECT_MAGNET', 'INFO', { cm: p.magnet.len });
      break;
    case 'tray':
      emitF21(w, 'INSPECT_TRAY', 'INFO');
      break;
    case 'iron': {
      const near = Math.hypot(w.iron.x - G.grid.cx, w.iron.y - G.grid.cy) < G.grid.half + IRON_CM;
      ok(!near, 'INSPECT_IRON', 'INSPECT_IRON_NEAR');
      break;
    }
    case 'teslameter':
      emitF21(w, 'INSPECT_TESLA', 'INFO', { ut: p.tesla.ranges[p.tesla.ranges.length - 1] });
      break;
    case 'frame':
      emitF21(w, 'INSPECT_FRAME', 'INFO', { cm: r1(p.coil.a * 100), max: p.coil.maxSides / 4 });
      break;
    case 'spool':
      emitF21(w, 'INSPECT_SPOOL', 'INFO', { mm: p.coil.wireMm });
      break;
    case 'supply':
      emitF21(w, 'INSPECT_SUPPLY', 'INFO', { a: p.supply.iMax, v: p.supply.vMax });
      break;
    case 'ammeter':
      emitF21(w, 'INSPECT_AMMETER', 'INFO', { res: p.ammeterRes });
      break;
    case 'reverser':
      emitF21(w, 'INSPECT_REVERSER', 'INFO');
      break;
    case 'thermo':
      emitF21(w, 'INSPECT_THERMO', 'INFO', { trip: p.heat.tripC });
      break;
    default:
      emitF21(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand', 'grid', 'tray']);

function setPose(w: F21World, id: string, pose: Pose, support?: string): F21DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  // El imán no puede pasar por debajo del tablero ni atravesar la mesada (F21-E10).
  const Gr = G.grid;
  const overBoard = Math.abs(pose.x - Gr.cx) < Gr.half && Math.abs(pose.y - Gr.cy) < Gr.half;
  if (id === 'magnet01' && (pose.z < -0.01 || (overBoard && pose.z < gridTop - 0.01 && pose.z > -0.01))) {
    errF21(w, 'E10', 'MAGNET_THROUGH_BOARD', 'WARN');
    return { ok: false, code: 'COLLISION' };
  }
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

// ─────────────────────────── Brújula, imán, hierro y carro ───────────────────────────

const limG = () => G.grid.lim;
const stemBox = (w: F21World, gx: number, gy: number): Box => {
  const r = gridToRoom(gx, gy);
  const P = G.probe;
  const half = w.probes.p1.sleeve ? P.sleeveR : P.half;
  return [r.x - half, r.x + half, r.y - half, r.y + half, gridTop + P.tipGap, G.gantry.bridgeZ0];
};

function placeCompass(w: F21World, onGrid: boolean, gx: number, gy: number): F21DispatchResult {
  const c = w.compass;
  if (!onGrid) {
    if (!c.onGrid) return { ok: true };
    c.onGrid = false;
    // Llevar la brújula de un lugar a otro deja la aguja oscilando (F21-E03 si se lee enseguida).
    c.needle.omega += NEEDLE_KICK_DPS;
    w.trial++;
    emitF21(w, 'COMPASS_HOME', 'INFO');
    return { ok: true };
  }
  const x = r1(clamp(gx, -limG(), limG()));
  const y = r1(clamp(gy, -limG(), limG()));
  const r = gridToRoom(x, y);
  const b: Box = [r.x - G.compass.w / 2, r.x + G.compass.w / 2, r.y - G.compass.w / 2, r.y + G.compass.w / 2, gridTop, gridTop + G.compass.h];
  const hit = collides(w, b, ['compass01', 'grid01']);
  if (hit) return { ok: false, code: 'COLLISION' };
  c.onGrid = true;
  c.gx = x;
  c.gy = y;
  c.needle.omega += NEEDLE_KICK_DPS;
  w.trial++;
  emitF21(w, 'COMPASS_PLACED', 'INFO', { x, y });
  return { ok: true };
}

function placeMagnet(w: F21World, onGrid: boolean, gx: number, gy: number, deg: number): F21DispatchResult {
  const m = w.magnet;
  if (!onGrid) {
    if (!m.onGrid) return { ok: true };
    m.onGrid = false;
    w.trial++;
    rearmErrF21(w, 'E24');
    emitF21(w, 'MAGNET_STORED', 'INFO');
    return { ok: true };
  }
  const x = r1(clamp(gx, -limG(), limG()));
  const y = r1(clamp(gy, -limG(), limG()));
  const d = r1(norm360(deg));
  const r = gridToRoom(x, y);
  const M = G.magnet;
  const hit = collides(w, rotatedAabb(r.x, r.y, M.len, M.w, d, gridTop, gridTop + M.h), ['magnet01', 'grid01', 'tray01']);
  if (hit) {
    if (hit === 'probe1') errF21(w, 'E09', 'PROBE_IN_MAGNET', 'WARN');
    return { ok: false, code: 'COLLISION' };
  }
  const moved = m.onGrid && (m.gx !== x || m.gy !== y || m.deg !== d);
  m.onGrid = true;
  m.gx = x;
  m.gy = y;
  m.deg = d;
  w.trial++;
  emitF21(w, moved ? 'MAGNET_MOVED' : 'MAGNET_PLACED', 'INFO', { x, y, deg: d });
  return { ok: true };
}

function moveIron(w: F21World, x: number, y: number): F21DispatchResult {
  const nx = r1(clamp(x, G.iron.len / 2 + 2, 558 - G.iron.len / 2));
  const ny = r1(clamp(y, G.iron.w / 2 + 1, 63 - G.iron.w / 2));
  const b: Box = [nx - G.iron.len / 2, nx + G.iron.len / 2, ny - G.iron.w / 2, ny + G.iron.w / 2, 0, G.iron.h];
  if (collides(w, b, ['iron01'])) return { ok: false, code: 'COLLISION' };
  w.iron.x = nx;
  w.iron.y = ny;
  w.trial++;
  return { ok: true };
}

function moveCarriage(w: F21World, gx: number, gy: number): F21DispatchResult {
  const x = r1(clamp(gx, -limG(), limG()));
  const y = r1(clamp(gy, -limG(), limG()));
  if (x === w.carriage.gx && y === w.carriage.gy) return { ok: true };
  const b = stemBox(w, x, y);
  // La punta no entra en el imán (F21-E09) ni atraviesa la brújula o el acero: el carro se detiene antes.
  const r = gridToRoom(x, y);
  if (insideMagnet(w, r.x, r.y, (w.probes.p1.sleeve ? G.probe.sleeveR : G.probe.half) + 0.05)) {
    errF21(w, 'E09', 'PROBE_IN_MAGNET', 'WARN');
    return { ok: false, code: 'COLLISION' };
  }
  const hit = collides(w, b, ['probe1', 'grid01', 'magnet01']);
  if (hit) return { ok: false, code: 'COLLISION' };
  w.carriage.gx = x;
  w.carriage.gy = y;
  w.probes.p1.settledFrom = w.timeS;
  return { ok: true };
}

// ─────────────────────────── Teslámetro ───────────────────────────

function zeroProbe(w: F21World, id: ProbeId): F21DispatchResult {
  const pr = w.probes[id];
  if (!w.tesla.on) return { ok: false, code: 'TESLA_OFF' };
  if (!pr.connected) return { ok: false, code: 'UNPLUGGED' };
  const r = w.tesla.rangeIdx;
  pr.comp[r] = r6(-(pr.lag + pr.offset[r]));
  pr.zeroMode[r] = pr.sleeve ? 'abs' : 'rel';
  let biased = false;
  if (!pr.sleeve) {
    if (id === 'p1') {
      const mp = magnetPose(w);
      const pp = probePoint(w, 'p1');
      biased = w.magnet.onGrid && Math.hypot(pp.x - mp.x, pp.y - mp.y) < BIAS_CM;
      // Cero relativo con el imán cerca: el «cero» se lleva el campo del imán (F21-E24).
      if (biased) errF21(w, 'E24', 'ZERO_NEAR_MAGNET', 'WARN');
    } else if (energizedF21(w)) {
      // Cero con la bobina energizada: resta el campo de la bobina de toda la serie (F21-E14).
      biased = true;
      errF21(w, 'E14', 'ZERO_COIL_ENERGIZED', 'WARN', { a: r2(w.supply.iOut) });
    }
  }
  pr.zeroBiased[r] = biased;
  if (!biased) {
    rearmErrF21(w, 'E23');
    rearmErrF21(w, 'E27');
  }
  if (pr.sleeve && !biased) flagF21(w, `zeroAbs:${id}`);
  emitF21(w, pr.sleeve ? 'PROBE_ZEROED_ABS' : 'PROBE_ZEROED_REL', biased ? 'WARN' : 'INFO', { id: id === 'p1' ? 1 : 2, ut: r1(-pr.comp[r]!) });
  return { ok: true };
}

// ─────────────────────────── Bobina ───────────────────────────

function windSide(w: F21World, dir: 1 | -1): F21DispatchResult {
  const c = w.coil;
  if (w.supply.on || energizedF21(w)) {
    // Cambiar las vueltas con la fuente encendida: el marco lo bloquea hasta desenergizar (F21-E16).
    errF21(w, 'E16', 'WIND_POWERED', 'WARN');
    return { ok: false, code: 'POWERED' };
  }
  if (c.leadB) return { ok: false, code: 'LEAD_B_ON' };
  const n = c.sides + dir;
  if (n < 0) return { ok: false, code: 'EMPTY' };
  if (n > w.params.coil.maxSides) return { ok: false, code: 'FULL' };
  c.sides = n;
  w.trial++;
  resetLedger(w);
  if (n % 4 === 0) emitF21(w, 'TURN_DONE', 'INFO', { n: n / 4 });
  return { ok: true, value: n };
}

function connectLead(w: F21World, end: 'a' | 'b', on: boolean): F21DispatchResult {
  const c = w.coil;
  const cur = end === 'a' ? c.leadA : c.leadB;
  if (cur === on) return { ok: true };
  if (!on && energizedF21(w)) {
    // Soltar un cable con corriente: arco y riesgo de quemadura con el alambre caliente (F21-E18).
    errF21(w, 'E18', 'ARC_UNDER_LOAD', 'CRITICAL', { what: end });
    bumpF21(w, 'arc');
    return { ok: false, code: 'POWERED' };
  }
  if (on && end === 'b' && (c.sides <= 0 || c.sides % 4 !== 0)) return { ok: false, code: 'WIRE_NOT_AT_TERMINAL' };
  if (end === 'a') c.leadA = on;
  else c.leadB = on;
  w.supply.changedT = w.timeS;
  w.trial++;
  if (on && c.leadA && c.leadB) rearmErrF21(w, 'E13');
  emitF21(w, on ? 'LEAD_CONNECTED' : 'LEAD_DISCONNECTED', 'INFO', { end: end.toUpperCase() });
  return { ok: true };
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF21['kind'], string> = { heading: 'h', dip: 'd', field: 'B', current: 'I', turns: 'N', temperature: 'θ' };

function addReading(w: F21World, r: Omit<ReadingF21, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'>): ReadingF21 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF21 = { ...r, configVersion: w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const FLAG_ERR: Record<string, [string, string]> = {
  MOVING: ['E03', 'NEEDLE_MOVING'],
  TOO_CLOSE: ['E04', 'COMPASS_ON_MAGNET'],
  TILTED: ['E05', 'GRID_NOT_LEVEL'],
  IRON_NEAR: ['E06', 'IRON_NEAR_MAP'],
  OPEN_CIRCUIT: ['E13', 'OPEN_CIRCUIT'],
  AXIS_OFF: ['E15', 'PROBE_AXIS_OFF'],
  TRANSIENT: ['E19', 'READ_DURING_RAMP'],
  OFF: ['E21', 'TESLA_OFF'],
  UNPLUGGED: ['E22', 'NO_SIGNAL'],
  NO_ZERO: ['E23', 'NOT_ZEROED'],
  BAD_ZERO: ['E24', 'ZERO_BIASED'],
  REVERSED: ['E25', 'PROBE_REVERSED'],
  CLIPPED: ['E26', 'PROBE_SATURATED'],
  RANGE_CHANGED: ['E27', 'RANGE_NOT_ZEROED'],
  SHIELDED: ['E28', 'READ_WITH_SLEEVE'],
  UNSETTLED: ['E29', 'READ_BEFORE_SETTLED'],
  PARALLAX: ['E30', 'DIAL_PARALLAX'],
};
export const FLAG_ERR_F21 = FLAG_ERR;

const raiseFlags = (w: F21World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF21(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF21(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

/** Montaje al tomar una lectura (lo que la libreta usa para saber si dos lecturas son del mismo ensayo). */
export function setupOfF21(w: F21World, id?: ProbeId): F21Setup {
  const pr = id ? w.probes[id] : null;
  const pp = id ? probePoint(w, id) : null;
  return {
    site: w.params.site, magnetOn: w.magnet.onGrid, mx: w.magnet.gx, my: w.magnet.gy, mDeg: w.magnet.deg,
    px: id === 'p1' ? w.carriage.gx : 0, py: id === 'p1' ? w.carriage.gy : 0, s: id === 'p2' ? w.probe2S : 0,
    yaw: pr ? pr.yawDeg : 0, pitch: pr ? pr.pitchDeg : 0, rangeIdx: w.tesla.rangeIdx, zeroMode: pr ? (pr.zeroMode[w.tesla.rangeIdx] ?? 'none') : 'none',
    cOnGrid: w.compass.onGrid, cx: w.compass.gx, cy: w.compass.gy,
    N: Math.floor(w.coil.sides / 4), polarity: w.coil.polarity, I: r6(w.supply.iOut), ironX: w.iron.x, ironY: w.iron.y,
    trueB: pp ? r6(norm(fieldAtF21(w, pp)) * 1e6) : 0, tempC: r6(w.coil.tempC),
  };
}

function readDial(w: F21World, which: 'compass' | 'dip', viewDeg: number) {
  const p = w.params.needle;
  const n = which === 'compass' ? w.compass.needle : w.dip.needle;
  const flags: string[] = [];
  if (needleMovingF21(w, which)) flags.push('MOVING');
  let shift = 0;
  const view = clamp(viewDeg, -80, 80);
  if (Math.abs(view) > 10) {
    // La aguja va separada del limbo: mirada de costado, se proyecta sobre otra marca.
    flags.push('PARALLAX');
    shift = (Math.atan((p.dialGapMm * Math.tan(view * DEG)) / 30) / DEG);
  }
  return { raw: n.angle + shift, flags };
}

function readCompass(w: F21World, viewDeg: number): F21DispatchResult {
  const p = w.params.needle;
  const d = readDial(w, 'compass', viewDeg);
  const flags = d.flags;
  if (w.compass.onGrid && !w.gridLevel) flags.push('TILTED');
  const mp = magnetPose(w);
  const cp = compassPoint(w);
  if (w.magnet.onGrid && w.compass.onGrid && Math.hypot(cp.x - mp.x, cp.y - mp.y) < TOO_CLOSE_CM) flags.push('TOO_CLOSE');
  const value = norm360(quantizeReading(d.raw, p.resDeg));
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'compass01');
  const eq = needleEq(w, 'compass');
  const r = addReading(w, {
    kind: 'heading', instrumentId: 'compass01', value, unit: '°', resolution: p.resDeg, uncertainty: w.params.uB.deg, sourceObjectIds: ['compass01'], qualityFlags: qf,
    trueValue: eq.eq, target: w.compass.onGrid ? 'grid' : 'bench', aux: null, setup: setupOfF21(w),
  });
  emitF21(w, 'COMPASS_READ', warnIf(qf), { deg: value });
  return { ok: true, id: r.id, value };
}

function readDip(w: F21World, viewDeg: number): F21DispatchResult {
  const p = w.params.needle;
  const d = readDial(w, 'dip', viewDeg);
  const flags = d.flags;
  if (Math.abs(dAng(w.dip.betaDeg, localMeridianF21(w))) > 5) flags.push('OFF_MERIDIAN');
  const value = quantizeReading(d.raw, p.resDeg);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'dip01');
  const r = addReading(w, {
    kind: 'dip', instrumentId: 'dip01', value, unit: '°', resolution: p.resDeg, uncertainty: w.params.uB.deg, sourceObjectIds: ['dip01'], qualityFlags: qf,
    trueValue: needleEq(w, 'dip').eq, target: 'dip', aux: w.dip.betaDeg, setup: setupOfF21(w),
  });
  emitF21(w, 'DIP_READ', warnIf(qf), { deg: value });
  return { ok: true, id: r.id, value };
}

function readField(w: F21World, id: ProbeId): F21DispatchResult {
  const p = w.params;
  const d = teslaDisplayF21(w, id);
  const flags = [...d.flags];
  if (id === 'p2' && w.supply.on && !circuitClosedF21(w)) errF21(w, 'E13', 'OPEN_CIRCUIT', 'WARN');
  const res = resOf(w);
  let value = d.v;
  if (Number.isFinite(value) && !flags.includes('CLIPPED')) value = quantizeReading(value + gaussF21(w) * p.tesla.noise * p.noiseFactor, res);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, id === 'p1' ? 'probe1' : 'probe2');
  const r = addReading(w, {
    kind: 'field', instrumentId: id === 'p1' ? 'probe1' : 'probe2', value, unit: 'µT', resolution: res, uncertainty: Math.hypot(res / Math.sqrt(12), p.uB.fieldUT),
    sourceObjectIds: ['teslameter01', id === 'p1' ? 'probe1' : 'probe2'], qualityFlags: qf, trueValue: probeTrueF21(w, id), target: id, aux: null, setup: setupOfF21(w, id),
  });
  emitF21(w, 'FIELD_READ', warnIf(qf), { id: id === 'p1' ? 1 : 2, ut: Number.isFinite(value) ? value : '—' });
  return { ok: true, id: r.id, value };
}

function readCurrent(w: F21World): F21DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  if (supplyTransient(w)) flags.push('TRANSIENT');
  if (w.supply.on && !circuitClosedF21(w)) {
    flags.push('OPEN_CIRCUIT');
  }
  const value = quantizeReading(w.supply.iOut + (energizedF21(w) ? gaussF21(w) * 0.002 * p.noiseFactor : 0), p.ammeterRes);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'ammeter01');
  const r = addReading(w, {
    kind: 'current', instrumentId: 'ammeter01', value, unit: 'A', resolution: p.ammeterRes, uncertainty: p.uB.amp, sourceObjectIds: ['ammeter01', 'supply01'], qualityFlags: qf,
    trueValue: w.supply.iOut, target: 'coil', aux: null, setup: setupOfF21(w, 'p2'),
  });
  emitF21(w, 'CURRENT_READ', warnIf(qf), { a: value });
  return { ok: true, id: r.id, value };
}

function readTurns(w: F21World): F21DispatchResult {
  const N = Math.floor(w.coil.sides / 4);
  const r = addReading(w, {
    kind: 'turns', instrumentId: 'frame01', value: N, unit: '—', resolution: 1, uncertainty: 0, sourceObjectIds: ['frame01'], qualityFlags: w.coil.sides % 4 ? ['PARTIAL'] : [],
    trueValue: N, target: 'coil', aux: w.coil.sides, setup: setupOfF21(w, 'p2'),
  });
  emitF21(w, 'TURNS_READ', 'INFO', { n: N });
  return { ok: true, id: r.id, value: N };
}

function readTemperature(w: F21World): F21DispatchResult {
  const p = w.params;
  const value = quantizeReading(w.coil.tempC + gaussF21(w) * 0.05 * p.noiseFactor, p.thermoRes);
  const r = addReading(w, {
    kind: 'temperature', instrumentId: 'thermo01', value, unit: '°C', resolution: p.thermoRes, uncertainty: p.uB.tempC, sourceObjectIds: ['thermo01', 'frame01'], qualityFlags: [],
    trueValue: w.coil.tempC, target: 'coil', aux: null, setup: setupOfF21(w, 'p2'),
  });
  emitF21(w, 'TEMPERATURE_READ', 'INFO', { c: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F21World): F21DispatchResult {
  if (w.supply.on || energizedF21(w)) {
    // Cerrar con la fuente encendida: queda energía en el circuito (F21-E39).
    errF21(w, 'E39', 'UNSAFE_CLOSE', 'CRITICAL', { what: 'station' });
    return { ok: false, code: 'POWERED' };
  }
  if (w.magnet.onGrid) return { ok: false, code: 'MAGNET_OUT' };
  if (w.compass.onGrid) return { ok: false, code: 'COMPASS_OUT' };
  if (w.coil.tempC > w.coil.roomC + 15) return { ok: false, code: 'HOT' };
  rearmErrF21(w, 'E39');
  flagF21(w, 'stationClosed');
  emitF21(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F21World): F21DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (w.supply.on) return { ok: false, code: 'SUPPLY_ON' };
  if (b.code === 'OVERHEAT' && w.coil.tempC > w.params.heat.resetC) return { ok: false, code: 'HOT' };
  w.safety.block = null;
  rearmErrF21(w, 'E17');
  emitF21(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

export function stepF21World(w: F21World): void {
  const p = w.params;
  const dt = p.dtS;
  w.tick++;
  stepCircuit(w);
  stepNeedle(w, 'compass');
  stepNeedle(w, 'dip');
  // Sondas Hall: respuesta de primer orden con su constante de tiempo.
  const k = 1 - Math.exp(-dt / Math.max(1e-3, p.tesla.tauS));
  for (const id of ['p1', 'p2'] as const) {
    const pr = w.probes[id];
    pr.lag = r6(pr.lag + (probeTarget(w, id) - pr.lag) * k);
  }
  w.timeS = r6(w.timeS + dt);
}

export function runF21For(w: F21World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF21World(w);
}

export function f21Summary(w: F21World) {
  return {
    I: r6(w.supply.iOut),
    N: Math.floor(w.coil.sides / 4),
    T: r2(w.coil.tempC),
    heading: r1(w.compass.needle.angle),
    magnet: w.magnet.onGrid,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

/** Campo en el centro de la bobina (µT, componente y) con la corriente actual (para el docente y las pruebas). */
export const coilCenterUTF21 = (w: F21World) => coilFieldF21(w, [G.frame.cx / 100, G.frame.cy / 100, G.frame.cz / 100])[1] * 1e6;

export { mapZ, needleEq as needleEqF21 };
