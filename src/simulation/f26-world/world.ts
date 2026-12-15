/**
 * Mundo de F26 — oscilaciones eléctricas en un circuito LC. Paso fijo determinista de 0,05 s (§6); la escena solo
 * dibuja este estado y envía hechos geométricos.
 *
 * - Circuito (§3): el nodo C (capacitores enchufados y la capacitancia del tablero) recibe la fuente a través de S1 y
 *   220 Ω, las fugas, la barrera de descarga y la carga de los instrumentos; S2 lo une con la bobina (L y su
 *   resistencia). Con S2 cerrado el estado (v, i) obedece un sistema lineal 2 × 2 que se resuelve EXACTO en cada paso
 *   con la exponencial de la matriz (§6: «nunca Euler 0,05 s a un ciclo más corto que ese período»); con S2 abierto,
 *   el nodo es un RC de primer orden, también exacto. Las muestras del osciloscopio (hasta 25 por división) se evalúan
 *   sobre la misma solución cerrada, no sobre una interpolación del paso de 50 ms.
 * - Energía: W_fuente exacto, calor por cuadratura de Gauss–Legendre (o exacto en primer orden); el residuo se audita.
 * - Instrumentos: multímetro LCR (V, Ω con REL, C y L a 1 kHz), osciloscopio de dos canales (punta en un borne y
 *   pinza de corriente de 1 V/A con sentido, cero y retardo), interferencia de red en entradas flotantes.
 * - Seguridad: S1 y S2 independientes (cerrar ambos excita el lazo con la fuente, E23), sobretensión inductiva al abrir
 *   S2 con corriente (E29), protección por sobretensión de la fuente (E22), enclavamientos de zócalo, presillas y
 *   tornillos, barrera de descarga y cierre solo sin energía.
 */
import type { F26Command, F26DispatchResult, PpeItem } from './commands';
import type {
  ClampAt, F26Object, F26Params, F26Setup, F26World, MeterMode, NodeId, Pose, ProbeAt, ReadingF26, ScopeRun, SlotId, TipAt,
} from './types';
import { hashRandom } from '../core/rng';
import { bumpF26, emitF26, errF26, flagF26, gaussF26, rearmErrF26 } from './events';
import { conservedTotalsF26, energyResidualF26, nodeCapF26, storedEnergyF26 } from './conservation';
import { quantizeReading } from '../instruments/force-sensor';
import { equilibrium2, expm2, type M2, type V2 } from '../models/f26/equations';
import { SLOT_IDS } from './geometry';

export { emitF26, latchF26, rearmF26, bumpF26, flagF26, errF26 } from './events';
export { conservedTotalsF26, energyResidualF26, storedEnergyF26, nodeCapF26 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const sig = (x: number, n = 6) => (x === 0 || !Number.isFinite(x) ? 0 : Number(x.toPrecision(n)));

const MAX_SAMPLES = 1000;
const MAX_RUNS = 16;
/** Conductancia mínima del nodo C (S). */
const GMIN = 1e-12;
/** Corriente por debajo de la cual la bobina se considera sin energía (A). */
const I_ZERO = 1e-3;

/** Escenarios docentes (§10). */
export const SF26 = {
  BASE: 'F26-S01_nominal',
  OFFSET: 'F26-S02_zero_offset',
  RANGE: 'F26-S03_reduced_range',
  TOLERANCE: 'F26-S04_geometry_tolerance',
  DELAY: 'F26-S05_sensor_delay',
  INVERTED: 'F26-S06_inverted_probe',
  MISPLACED: 'F26-S07_misplaced_setup',
  EXTREMES: 'F26-S08_part_extremes',
  IDEAL: 'F26-S09_ideal_lc',
  LOSSES: 'F26-S10_calibrated_losses',
  RESUME: 'F26-S11_interrupted_resume',
  UNCAL: 'F26-S12_uncertified_meter',
} as const;

export interface F26WorldSpec {
  objects: F26Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF26World(spec: F26WorldSpec, seed: number, params: F26Params): F26World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F26Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const realistic = params.scientificMode === 'REALISTIC';
  const p: F26Params = structuredClone(params);
  const P = p.parts;
  if (has(SF26.IDEAL)) {
    p.rSwitch = 0;
    p.dmm.leadR = 0;
    p.noiseFactor = 0;
    p.clamp.offset = 0;
  }
  if (has(SF26.OFFSET)) {
    p.clamp.offset = 0.035;
    p.dmm.leadR = 0.6;
  }
  if (has(SF26.DELAY)) p.clamp.delayS = 4e-4;
  if (has(SF26.RANGE)) p.scope.vdivs = p.scope.vdivs.filter((v) => v <= 1);
  if (has(SF26.UNCAL)) p.dmm.scaleLC = 1.03;
  // Tolerancias: desvío reproducible por semilla (modo realista) o los extremos del rango (S08).
  const dev = (k: string, tol: number, extreme: number) => (has(SF26.EXTREMES) ? 1 + extreme * tol : realistic ? 1 + 2 * tol * 0.8 * h(k) : 1);
  const leak = has(SF26.IDEAL) || !realistic ? 1e15 : p.capLeakR;
  const cap = (id: string, n: number, polarized: boolean) => ({ nominal: n, C: sig(n * dev(id, p.tolC, 1)), v: 0, leakR: leak, polarized, vMax: p.capVmax, damaged: false });
  const caps = { c100u: cap('c100u', P.c100u, false), c47u: cap('c47u', P.c47u, false), ce100: cap('ce100', P.ce100, true) };
  const rMul = has(SF26.IDEAL) ? 0 : has(SF26.LOSSES) ? 2.5 : 1;
  const ind = (id: string, n: number, R: number) => ({
    nominal: n, L: sig(n * dev(id, p.tolL, -1)), R: sig(R * rMul * (realistic && !has(SF26.IDEAL) ? 1 + 2 * p.tolRL * 0.8 * h(`r${id}`) : 1)), damaged: false,
  });
  const inds = { l100m: ind('l100m', P.l100m, P.rl100m), l220m: ind('l220m', P.l220m, P.rl220m), lhr: ind('lhr', P.lhr, P.rlhr) };
  const w: F26World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects, caps, inds,
    slots: { c: null, cp: has(SF26.MISPLACED) ? 'c47u' : null, l: null },
    capReversed: false, clips: false, screws: false,
    vNode: 0, iL: 0,
    supply: { on: false, setV: 0, ovp: false },
    sw: { s1: false, s2: false, key: false, changedT: 0 },
    meter: { mode: 'off', probes: 'none', nulled: false, settleUntil: 0 },
    scope: { on: false, ch1: { tip: 'none', vdiv: 1 }, ch2: { vdiv: 0.1 }, tdiv: 0.01, trigger: 'off', trigLevel: 1, armed: false, ground: 'none', lastCh1: 0 },
    clamp: { at: 'none', dir: has(SF26.INVERTED) ? -1 : 1, zeroed: false, offset: realistic ? sig(p.clamp.offset * (0.7 + (h('clamp') + 0.5) * 0.6), 4) : 0 },
    humPhase: (h('hum') + 0.5) * 2 * Math.PI,
    recording: null, runs: {}, runOrder: [], trial: 0, configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { u0: 0, source: 0, heat: 0 },
    live: { vS: 0, vC: 0, vK: 0, iL: 0, iS: 0 },
    initialTotals: { parts: 0 },
  };
  if (has(SF26.MISPLACED)) objects.c47u.support = 'board01';
  // S11: el intento anterior quedó con el capacitor de 100 µF enchufado y cargado a 3 V.
  if (has(SF26.RESUME)) {
    w.slots.c = 'c100u';
    w.clips = true;
    objects.c100u.support = 'board01';
    w.vNode = 3;
    w.caps.c100u.v = 3;
  }
  syncCaps(w);
  w.energy.u0 = storedEnergyF26(w);
  w.initialTotals = conservedTotalsF26(w) as { parts: number };
  solveLive(w);
  return w;
}

// ─────────────────────────── Circuito ───────────────────────────

/** Los capacitores enchufados comparten la tensión del nodo C. */
function syncCaps(w: F26World) {
  for (const s of ['c', 'cp'] as const) {
    const id = w.slots[s];
    if (id) w.caps[id].v = w.vNode;
  }
}

/** Capacitor polarizado enchufado al revés en el zócalo principal. */
const reversedPolar = (w: F26World) => !!w.slots.c && w.caps[w.slots.c].polarized && w.capReversed;

/** La fuente entrega tensión: encendida, sin protección disparada y sin el enclavamiento de polaridad. */
export const supplyLiveF26 = (w: F26World) => w.supply.on && !w.supply.ovp && !reversedPolar(w);

/** La fuente está aplicada al capacitor (encendida y S1 cerrado). */
export const poweredF26 = (w: F26World) => supplyLiveF26(w) && w.sw.s1;

/** Bobina enchufada y sana. */
const coil = (w: F26World) => (w.slots.l && !w.inds[w.slots.l].damaged ? w.inds[w.slots.l] : null);

/** El lazo LC está cerrado (S2 y una bobina). */
export const lcActiveF26 = (w: F26World) => w.sw.s2 && !!coil(w);

interface Net {
  C: number;
  /** Conductancia de pérdidas del nodo C (S) y de la rama de la fuente. */
  G: number;
  Gs: number;
  Vs: number;
  lc: boolean;
  L: number;
  R: number;
}

/** Conductancia que los instrumentos y la barrera agregan al nodo C. */
function nodeLoad(w: F26World): number {
  const p = w.params;
  const real = p.scientificMode === 'REALISTIC';
  let g = GMIN;
  for (const s of ['c', 'cp'] as const) {
    const id = w.slots[s];
    if (id) g += w.caps[id].damaged ? 1 / 2000 : 1 / w.caps[id].leakR;
  }
  if (w.sw.key) g += 1 / p.rKey;
  const m = w.meter;
  const onNode = m.probes === 'C' || (m.probes === 'L' && w.sw.s2);
  if (onNode) {
    if (m.mode === 'V' && real) g += 1 / p.dmm.rV;
    if (m.mode === 'ohm' || m.mode === 'C' || m.mode === 'L') g += 1 / p.dmm.rTest;
  }
  const t = w.scope.ch1.tip;
  if (real && w.scope.ground === 'GND' && (t === 'C' || (t === 'K' && w.sw.s2))) g += 1 / p.scope.rIn;
  return g;
}

function buildNet(w: F26World): Net {
  const p = w.params;
  const l = coil(w);
  const lc = w.sw.s2 && !!l;
  return {
    C: nodeCapF26(w),
    G: nodeLoad(w),
    Gs: poweredF26(w) ? 1 / (p.rCharge + p.supply.rInt) : 0,
    Vs: w.supply.setV,
    lc,
    L: l ? l.L : 1,
    R: l ? l.R + p.rSwitch : 0,
  };
}

/** Matriz y término independiente del lazo con la fuente (Norton) y las pérdidas del nodo. */
const sysOf = (n: Net): { A: M2; b: V2 } => ({ A: [-(n.G + n.Gs) / n.C, -1 / n.C, 1 / n.L, -n.R / n.L], b: [(n.Gs * n.Vs) / n.C, 0] });

/** Solución en un tramo con la red fija: evalúa (v, i) a τ del inicio. */
interface Seg {
  net: Net;
  v0: number;
  i0: number;
  at(tau: number): { v: number; i: number };
}

function segment(net: Net, v0: number, i0: number): Seg {
  if (net.lc) {
    const { A, b } = sysOf(net);
    const xe = equilibrium2(A, b);
    const d0: V2 = [v0 - xe[0], i0 - xe[1]];
    return {
      net, v0, i0,
      at(tau) {
        const E = expm2(A, tau);
        return { v: xe[0] + E[0] * d0[0] + E[1] * d0[1], i: xe[1] + E[2] * d0[0] + E[3] * d0[1] };
      },
    };
  }
  const k = (net.G + net.Gs) / net.C;
  const vInf = (net.Gs * net.Vs) / (net.G + net.Gs);
  return { net, v0, i0: 0, at: (tau) => ({ v: vInf + (v0 - vInf) * Math.exp(-k * tau), i: 0 }) };
}

/** Nodos 4 puntos de Gauss–Legendre en [0, 1] y sus pesos. */
const GL_X = [0.0694318442029737, 0.3300094782075719, 0.6699905217924281, 0.9305681557970263];
const GL_W = [0.1739274225337269, 0.3260725774662731, 0.3260725774662731, 0.1739274225337269];

/** Avanza el circuito h segundos con la red fija y lleva el libro de energía. */
function advance(w: F26World, seg: Seg, h: number) {
  const n = seg.net;
  const U0 = storedEnergyF26(w);
  const end = seg.at(h);
  // Trabajo de la fuente: V_s·G_s·∫(V_s − v) dt con ∫v dt exacto.
  let intV: number;
  if (n.lc) {
    const { A, b } = sysOf(n);
    const det = A[0] * A[3] - A[1] * A[2];
    const r0 = end.v - seg.v0 - b[0] * h;
    const r1 = end.i - seg.i0 - b[1] * h;
    intV = (A[3] * r0 - A[1] * r1) / det;
  } else {
    const k = (n.G + n.Gs) / n.C;
    const vInf = (n.Gs * n.Vs) / (n.G + n.Gs);
    const E1 = k * h < 1e-9 ? h : -Math.expm1(-k * h) / k;
    intV = vInf * h + (seg.v0 - vInf) * E1;
  }
  const W = n.Gs > 0 ? n.Vs * n.Gs * (n.Vs * h - intV) : 0;
  w.vNode = end.v;
  w.iL = n.lc ? end.i : 0;
  syncCaps(w);
  const U1 = storedEnergyF26(w);
  // Calor: exacto en primer orden; cuadratura en el lazo (o balance si el sistema es demasiado rígido para muestrearlo).
  let Q: number;
  if (!n.lc) {
    const k = (n.G + n.Gs) / n.C;
    const a = (n.Gs * n.Vs) / (n.G + n.Gs);
    const c = seg.v0 - a;
    const E1 = k * h < 1e-9 ? h : -Math.expm1(-k * h) / k;
    const E2 = 2 * k * h < 1e-9 ? h : -Math.expm1(-2 * k * h) / (2 * k);
    const iv2 = a * a * h + 2 * a * c * E1 + c * c * E2;
    const a2 = n.Vs - a;
    const isv2 = a2 * a2 * h - 2 * a2 * c * E1 + c * c * E2;
    Q = n.G * iv2 + n.Gs * isv2;
  } else {
    const { A } = sysOf(n);
    const s = (A[0] + A[3]) / 2;
    const det = A[0] * A[3] - A[1] * A[2];
    const disc = s * s - det;
    const fastest = Math.abs(s) + Math.sqrt(Math.abs(disc));
    const sub = Math.min(disc < 0 ? (2 * Math.PI) / Math.sqrt(-disc) / 16 : Infinity, 0.25 / Math.max(fastest, 1e-9));
    const m = Math.ceil(h / sub);
    if (m > 4000) Q = U0 + W - U1;
    else {
      Q = 0;
      const dh = h / m;
      for (let j = 0; j < m; j++) {
        for (let q = 0; q < 4; q++) {
          const x = seg.at((j + GL_X[q]) * dh);
          const dv = n.Vs - x.v;
          Q += GL_W[q] * dh * (n.G * x.v * x.v + n.Gs * dv * dv + n.R * x.i * x.i);
        }
      }
    }
  }
  w.energy.source += W;
  w.energy.heat += Q;
}

/** Tensiones y corrientes en el instante actual (para lecturas en vivo y la escena). */
function solveLive(w: F26World) {
  const p = w.params;
  const live = supplyLiveF26(w);
  const iS = poweredF26(w) ? (w.supply.setV - w.vNode) / (p.rCharge + p.supply.rInt) : 0;
  w.live = {
    vS: live ? w.supply.setV - p.supply.rInt * iS : 0,
    vC: w.vNode,
    vK: lcActiveF26(w) ? w.vNode - w.iL * p.rSwitch : 0,
    iL: w.iL,
    iS,
  };
}

/** Tensión verdadera de un borne ahora (V). AUX no está conectado a nada. */
export function nodeVoltageF26(w: F26World, n: NodeId | TipAt): number {
  switch (n) {
    case 'S': return w.live.vS;
    case 'C': return w.live.vC;
    case 'K': return w.live.vK;
    default: return 0;
  }
}

/** Parámetros verdaderos del lazo armado (para el docente y las banderas): C total, L, R, f amortiguada y ζ. */
export function trueLoopF26(w: F26World): { C: number; L: number; R: number; f: number; zeta: number } {
  const l = w.slots.l ? w.inds[w.slots.l] : null;
  const C = nodeCapF26(w);
  if (!l) return { C, L: NaN, R: NaN, f: NaN, zeta: NaN };
  const R = l.R + w.params.rSwitch;
  const G = nodeLoad(w);
  const a = R / (2 * l.L) + G / (2 * C);
  const w0sq = (1 + G * R) / (l.L * C);
  const zeta = a / Math.sqrt(w0sq);
  const wd = w0sq > a * a ? Math.sqrt(w0sq - a * a) : NaN;
  return { C, L: l.L, R, f: wd / (2 * Math.PI), zeta };
}

// ─────────────────────────── Instrumentos ───────────────────────────

/** Tensión mínima nominal de los capacitores del tablero (protección de la fuente). */
function ratedV(w: F26World): number {
  const ids = (['c', 'cp'] as const).map((s) => w.slots[s]).filter((x): x is string => !!x);
  return ids.length ? Math.min(...ids.map((id) => w.caps[id].vMax)) : Infinity;
}

const ROMEGA = (w: F26World) => 2 * Math.PI * w.params.dmm.testHz;

/** Lo que muestra el multímetro (unidad del modo) y sus banderas, a partir del estado verdadero. */
export function meterDisplayF26(w: F26World): { v: number; unit: ReadingF26['unit'] | ''; flags: string[] } {
  const m = w.meter;
  const p = w.params.dmm;
  const flags: string[] = [];
  if (m.mode === 'off') return { v: NaN, unit: '', flags: ['METER_OFF'] };
  const unit = ({ V: 'V', ohm: 'Ω', C: 'µF', L: 'mH' } as const)[m.mode];
  if (m.probes === 'none') return { v: NaN, unit, flags: ['NO_PROBES'] };
  const lc = lcActiveF26(w);
  const energized = poweredF26(w) || (m.probes === 'C' || (m.probes === 'L' && w.sw.s2) ? Math.abs(w.vNode) > 0.1 : false);
  if (m.mode === 'V') {
    const at: Record<ProbeAt, number> = { C: w.live.vC, L: w.live.vK, S: w.live.vS, short: 0, none: 0 };
    return { v: quantizeReading(at[m.probes], p.vRes), unit, flags };
  }
  if (energized) flags.push('POWERED');
  if (w.params.dmm.scaleLC !== 1 && (m.mode === 'C' || m.mode === 'L')) flags.push('UNCALIBRATED');
  const lead = m.nulled ? 0 : p.leadR;
  if (!m.nulled && m.mode === 'ohm') flags.push('NO_ZERO');
  const l = w.slots.l ? w.inds[w.slots.l] : null;
  const capOnly = (['c', 'cp'] as const).reduce((s, k) => s + (w.slots[k] ? w.caps[w.slots[k] as string].C : 0), 0);
  const om2 = ROMEGA(w) ** 2;
  if (m.mode === 'ohm') {
    if (m.probes === 'short') return { v: quantizeReading(lead, p.ohmRes), unit, flags };
    if (m.probes === 'L' && l) {
      if (w.sw.s2) flags.push('IN_CIRCUIT');
      return { v: quantizeReading((l.damaged ? 1e9 : l.R) + lead, p.ohmRes), unit, flags: l.damaged ? [...flags, 'OL'] : flags };
    }
    return { v: NaN, unit, flags: [...flags, 'OL'] };
  }
  if (m.mode === 'C') {
    if (m.probes !== 'C' || capOnly <= 0) return { v: NaN, unit, flags: [...flags, 'OL'] };
    let C = capOnly;
    if (lc && l) {
      flags.push('IN_CIRCUIT');
      C = capOnly * (1 - 1 / (om2 * l.L * capOnly));
    }
    if (w.slots.cp) flags.push('EXTRA_C');
    return { v: quantizeReading(C * p.scaleLC * 1e6, p.cRes), unit, flags };
  }
  // Inductancia.
  if (m.probes !== 'L' || !l) return { v: NaN, unit, flags: [...flags, 'OL'] };
  let L = l.L;
  if (w.sw.s2 && capOnly > 0) {
    flags.push('IN_CIRCUIT');
    L = l.L / (1 - om2 * l.L * capOnly);
  }
  return { v: quantizeReading(L * p.scaleLC * 1000, p.lRes), unit, flags };
}

export const recordingF26 = (w: F26World) => (w.recording !== null ? w.runs[w.recording] ?? null : null);

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F26Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F26Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'supplyPower', 'setS1', 'setS2', 'placePart', 'flipCap', 'setClips', 'setScrews', 'dischargeKey',
  'stopScope', 'setMeterMode', 'placeProbes', 'replacePart', 'touchCap', 'dropPart',
]);
/** Comandos que cambian la configuración del osciloscopio (F26-E07 si hay un registro en curso). */
const CONFIG = new Set<F26Command['type']>(['setTip', 'setGround', 'placeClamp', 'flipClamp', 'setVdiv', 'setTdiv', 'setTrigger', 'setTrigLevel']);

export function dispatchF26(w: F26World, cmd: F26Command): F26DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && cmd.type === 'supplyPower' && cmd.on) return { ok: false, code: 'BLOCKED' };
  const before = w.configVersion;
  const snap = configSnap(w);
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type) && configSnap(w) !== snap) {
    if (w.configVersion === before) w.configVersion++;
    const run = recordingF26(w);
    if (run) {
      if (!run.flags.includes('CONFIG_CHANGED')) run.flags.push('CONFIG_CHANGED');
      errF26(w, 'E07', 'CONFIG_DURING_RUN', 'WARN', { cmd: cmd.type });
      // Una punta o la pinza que se suelta a mitad del registro deja el canal sin señal (F26-E02).
      if (['setTip', 'setGround', 'placeClamp'].includes(cmd.type)) unplugCheck(w, run);
    }
  }
  if (res.ok) {
    afterChange(w);
    solveLive(w);
  }
  return res;
}

const configSnap = (w: F26World) => {
  const s = w.scope;
  return `${s.ch1.tip}|${s.ground}|${w.clamp.at}|${w.clamp.dir}|${s.ch1.vdiv}|${s.ch2.vdiv}|${s.tdiv}|${s.trigger}|${s.trigLevel}`;
};

function unplugCheck(w: F26World, run: ScopeRun) {
  if (w.scope.ch1.tip === 'none' || w.scope.ground === 'none') {
    if (!run.flags.includes('ch1:UNPLUGGED')) run.flags.push('ch1:UNPLUGGED');
    errF26(w, 'E02', 'CABLE_OFF', 'WARN');
  }
  if (w.clamp.at === 'none') {
    if (!run.flags.includes('ch2:UNPLUGGED')) run.flags.push('ch2:UNPLUGGED');
    errF26(w, 'E02', 'CABLE_OFF', 'WARN');
  }
}

/** Marca el registro en curso (una vez) y cuenta el error de técnica. */
function markRun(w: F26World, flag: string, code: string, event: string, params?: Record<string, number | string>) {
  const run = recordingF26(w);
  if (run && !run.flags.includes(flag)) run.flags.push(flag);
  errF26(w, code, event, 'WARN', params);
}

/** Consecuencias inmediatas de una configuración: protección de la fuente, polaridad y fuente sobre el lazo. */
function afterChange(w: F26World) {
  // Protección por sobretensión: la consigna supera la tensión nominal de un capacitor del tablero (F26-E22).
  if (w.supply.on && !w.supply.ovp && w.supply.setV > ratedV(w) + 1e-9) {
    w.supply.ovp = true;
    errF26(w, 'E22', 'OVP_TRIPPED', 'ALERT', { v: w.supply.setV, max: ratedV(w) });
  }
  // Electrolítico al revés con la fuente encendida y S1 cerrado: el enclavamiento corta la salida (F26-E21).
  if (w.supply.on && w.sw.s1 && reversedPolar(w) && !w.safety.block) {
    errF26(w, 'E21', 'REVERSED_CAP', 'ALERT');
    w.safety.block = { code: 'REVERSED_CAP', since: w.timeS };
  }
  // S1 y S2 cerrados a la vez con la fuente: el lazo queda excitado por la fuente (F26-E23).
  if (poweredF26(w) && lcActiveF26(w)) markRun(w, 'DRIVEN', 'E23', 'SOURCE_ON_LOOP');
  else rearmErrF26(w, 'E23');
  checkReverse(w);
}

/** Electrolítico enchufado con más tensión inversa que la permitida: se daña (accidente, F26-E21). */
function checkReverse(w: F26World) {
  const cid = w.slots.c;
  if (!cid) return;
  const c = w.caps[cid];
  if (!c.polarized || c.damaged) return;
  const v = w.capReversed ? -w.vNode : w.vNode;
  if (v < -w.params.capReverseV) {
    c.damaged = true;
    errF26(w, 'E21', 'CAP_DAMAGED', 'CRITICAL', { v: r2(v) });
    bumpF26(w, 'damage');
    if (!w.safety.block) w.safety.block = { code: 'CAP_DAMAGED', since: w.timeS };
    const run = recordingF26(w);
    if (run && !run.flags.includes('POST_DAMAGE')) run.flags.push('POST_DAMAGE');
  }
}

function route(w: F26World, cmd: F26Command): F26DispatchResult {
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
    case 'dropPart':
      return dropPart(w, String(cmd.id), num(cmd.heightCm, 0));
    case 'placePart':
      return placePart(w, String(cmd.id), cmd.slot ?? null, !!cmd.reversed);
    case 'flipCap':
      return flipCap(w);
    case 'setClips':
      return setClips(w, !!cmd.on);
    case 'setScrews':
      return setScrews(w, !!cmd.on);
    case 'touchCap':
      return touchCap(w, cmd.id ?? w.slots.c ?? '');
    case 'replacePart':
      return replacePart(w, String(cmd.id));
    case 'supplyPower':
      w.supply.on = !!cmd.on;
      if (!cmd.on) {
        w.supply.ovp = false;
        rearmErrF26(w, 'E22');
      }
      emitF26(w, cmd.on ? 'SUPPLY_ON' : 'SUPPLY_OFF', 'INFO');
      return { ok: true };
    case 'setSupplyV':
      w.supply.setV = r2(clamp(cmd.v, 0, p.supply.vMax));
      return { ok: true };
    case 'setS1':
      return setS1(w, !!cmd.on);
    case 'setS2':
      return setS2(w, !!cmd.on);
    case 'dischargeKey':
      w.sw.key = !!cmd.on;
      emitF26(w, cmd.on ? 'KEY_DOWN' : 'KEY_UP', 'INFO');
      return { ok: true };
    case 'setMeterMode':
      if (!['off', 'V', 'ohm', 'C', 'L'].includes(cmd.mode)) return { ok: false, code: 'UNKNOWN' };
      w.meter.mode = cmd.mode;
      meterMoved(w);
      return { ok: true };
    case 'placeProbes':
      if (!['none', 'C', 'L', 'S', 'short'].includes(cmd.at)) return { ok: false, code: 'UNKNOWN' };
      w.meter.probes = cmd.at;
      w.objects.probes01.support = cmd.at === 'none' || cmd.at === 'short' ? 'bench' : 'board01';
      meterMoved(w);
      return { ok: true };
    case 'nullMeter':
      if (w.meter.mode !== 'ohm' || w.meter.probes !== 'short') return { ok: false, code: 'NEED_SHORT' };
      w.meter.nulled = true;
      rearmErrF26(w, 'E03');
      flagF26(w, 'meterNulled');
      emitF26(w, 'METER_NULLED', 'INFO');
      return { ok: true };
    case 'readMeter':
      return readMeter(w);
    case 'scopePower':
      w.scope.on = !!cmd.on;
      if (!cmd.on) stopScope(w);
      emitF26(w, cmd.on ? 'SCOPE_ON' : 'SCOPE_OFF', 'INFO');
      return { ok: true };
    case 'setTip':
      if (!['none', 'S', 'C', 'K', 'AUX'].includes(cmd.at)) return { ok: false, code: 'UNKNOWN' };
      w.scope.ch1.tip = cmd.at;
      w.objects.ch1p.support = cmd.at === 'none' ? 'bench' : 'board01';
      if (cmd.at !== 'AUX') rearmErrF26(w, 'E37');
      return { ok: true };
    case 'setGround':
      if (cmd.at !== 'GND' && cmd.at !== 'none') return { ok: false, code: 'UNKNOWN' };
      w.scope.ground = cmd.at;
      w.objects.gnd01.support = cmd.at === 'none' ? 'bench' : 'board01';
      return { ok: true };
    case 'placeClamp':
      return placeClamp(w, cmd.at);
    case 'flipClamp':
      w.clamp.dir = w.clamp.dir === 1 ? -1 : 1;
      if (w.clamp.dir === 1) rearmErrF26(w, 'E04');
      emitF26(w, 'CLAMP_FLIPPED', 'INFO', { dir: w.clamp.dir });
      return { ok: true };
    case 'zeroClamp':
      if (w.clamp.at !== 'none') return { ok: false, code: 'CLAMP_ON_WIRE' };
      w.clamp.zeroed = true;
      w.clamp.offset = 0;
      rearmErrF26(w, 'E32');
      flagF26(w, 'clampZeroed');
      emitF26(w, 'CLAMP_ZEROED', 'INFO');
      return { ok: true };
    case 'setVdiv': {
      if (cmd.ch !== 'ch1' && cmd.ch !== 'ch2') return { ok: false, code: 'UNKNOWN' };
      const list = cmd.ch === 'ch1' ? p.scope.vdivs : p.scope.vdivs2;
      const v = list.find((x) => Math.abs(x - num(cmd.v)) < x * 1e-6);
      if (v === undefined) return { ok: false, code: 'BAD_SCALE' };
      if (cmd.ch === 'ch1') w.scope.ch1.vdiv = v;
      else w.scope.ch2.vdiv = v;
      return { ok: true };
    }
    case 'setTdiv': {
      const s = p.scope.tdivs.find((x) => Math.abs(x - num(cmd.s)) < x * 1e-6);
      if (s === undefined) return { ok: false, code: 'BAD_SCALE' };
      w.scope.tdiv = s;
      return { ok: true };
    }
    case 'setTrigger':
      if (!['off', 'rise', 'fall'].includes(cmd.mode)) return { ok: false, code: 'UNKNOWN' };
      w.scope.trigger = cmd.mode;
      return { ok: true };
    case 'setTrigLevel':
      w.scope.trigLevel = Math.round(clamp(cmd.v, -20, 20) * 10) / 10;
      return { ok: true };
    case 'armScope':
      return armScope(w);
    case 'stopScope':
      return stopScope(w);
    case 'readCursor':
      return readCursor(w, cmd.ch, num(cmd.tS, 0), cmd.run);
    case 'readPeriod':
      return readPeriod(w, cmd.ch, Math.round(clamp(cmd.cycles, 1, 20)), cmd.run);
    case 'readPeak':
      return readPeak(w, cmd.ch, Math.round(clamp(cmd.n, 1, 30)), cmd.run);
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      return { ok: true };
    default:
      return { ok: false, code: 'UNKNOWN' };
  }
}

// ─────────────────────────── Seguridad y reconocimiento ───────────────────────────

const PPE_ERR: Record<PpeItem, [string, string]> = {
  goggles: ['ppe_goggles', 'PPE_GOGGLES'],
  coat: ['ppe_coat', 'PPE_COAT'],
  shoes: ['ppe_shoes', 'PPE_SHOES'],
  hair: ['hair_untied', 'PPE_HAIR'],
};

function startWork(w: F26World): F26DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      const [ev, code] = PPE_ERR[k];
      bumpF26(w, `err:${ev}`);
      emitF26(w, code, 'WARN');
    }
    return { ok: false, code: 'PPE' };
  }
  w.ppe = true;
  emitF26(w, 'WORK_STARTED', 'INFO');
  return { ok: true };
}

const fmtF = (c: number) => (c >= 1e-6 ? `${r3(c * 1e6)} µF` : `${r3(c * 1e9)} nF`);

function inspect(w: F26World, target: string): F26DispatchResult {
  if (!w.objects[target]) return { ok: false, code: 'UNKNOWN' };
  w.evidence[`inspected:${target}`] = 1;
  const o = w.objects[target];
  const p = w.params;
  let params: Record<string, string | number> = {};
  if (o.kind === 'capacitor') {
    const c = w.caps[target];
    params = { nominal: fmtF(c.nominal), tol: `${Math.round(p.tolC * 100)} %`, vmax: `${c.vMax} V`, pol: c.polarized ? 'sí' : 'no (bipolar)' };
  }
  if (o.kind === 'inductor') {
    const l = w.inds[target];
    params = { nominal: `${r3(l.nominal * 1000)} mH`, tol: `${Math.round(p.tolL * 100)} %` };
  }
  emitF26(w, `INSPECT_${o.kind.toUpperCase()}`, 'INFO', params);
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

function setPose(w: F26World, id: string, pose: Pose, support?: string): F26DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'UNKNOWN' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (support !== undefined && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'UNKNOWN' };
  // La mesada es sólida: un objeto rígido no la atraviesa (F26-E15); el movimiento se detiene en el contacto.
  if (num(pose?.z, 0) < -w.params.geometryTolCm * 10) {
    errF26(w, 'E15', 'TABLE_COLLISION', 'WARN');
    return { ok: false, code: 'COLLISION' };
  }
  o.pose = { x: num(pose?.x, o.pose.x), y: num(pose?.y, o.pose.y), z: Math.max(0, num(pose?.z, o.pose.z)), rotationRad: num(pose?.rotationRad, 0) };
  if (support !== undefined) o.support = support;
  return { ok: true };
}

/** Pieza soltada en el aire: cae a la mesada (E13); desde muy alto se golpea y se daña (E17). Vuelve a su lugar. */
function dropPart(w: F26World, id: string, heightCm: number): F26DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'UNKNOWN' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (SLOT_IDS.some((s) => w.slots[s] === id)) return { ok: false, code: 'IN_SLOT' };
  const p = w.params;
  o.support = 'bench';
  if (heightCm < p.dropCm) return { ok: true };
  errF26(w, 'E13', 'PART_DROPPED', 'WARN', { cm: Math.round(heightCm) });
  rearmErrF26(w, 'E13');
  if (heightCm >= p.impactCm && (id in w.caps || id in w.inds)) {
    errF26(w, 'E17', 'PART_IMPACT', 'ALERT', { cm: Math.round(heightCm) });
    rearmErrF26(w, 'E17');
    if (id in w.caps) w.caps[id].damaged = true;
    else w.inds[id].damaged = true;
    emitF26(w, 'PART_DAMAGED', 'ALERT', { id });
  }
  return { ok: true, code: heightCm >= p.impactCm ? 'IMPACT' : 'DROPPED' };
}

/** Hay energía en el capacitor (tensión por encima del umbral seguro). */
const capCharged = (w: F26World, id: string) => {
  const onBoard = w.slots.c === id || w.slots.cp === id;
  return Math.abs(onBoard ? w.vNode : (w.caps[id]?.v ?? 0)) > w.params.safeV;
};

// ─────────────────────────── Tablero ───────────────────────────

function placePart(w: F26World, id: string, slot: SlotId | null, reversed: boolean): F26DispatchResult {
  const isC = id in w.caps;
  const isL = id in w.inds;
  if (!isC && !isL) return { ok: false, code: 'UNKNOWN' };
  if (slot !== null && !SLOT_IDS.includes(slot)) return { ok: false, code: 'UNKNOWN' };
  if (slot && (slot === 'l') !== isL) return { ok: false, code: 'WRONG_SLOT' };
  const from = SLOT_IDS.find((s) => w.slots[s] === id) ?? null;
  if (from === slot) return { ok: true };
  // Superposición: dos piezas en el mismo hueco (F26-E16).
  if (slot && w.slots[slot]) {
    errF26(w, 'E16', 'SLOT_OVERLAP', 'WARN', { slot });
    rearmErrF26(w, 'E16');
    return { ok: false, code: 'SLOT_TAKEN' };
  }
  const touches = (s: SlotId | null) => s === 'l' || s === 'c';
  // Enclavamiento: con el lazo cerrado no se toca la bobina ni el capacitor principal (F26-E34).
  if (w.sw.s2 && (touches(from) || touches(slot))) {
    errF26(w, 'E34', 'LOOP_INTERLOCK', 'WARN');
    rearmErrF26(w, 'E34');
    return { ok: false, code: 'INTERLOCK' };
  }
  if (from) {
    // Tablero energizado: retirar una pieza con la fuente aplicada es manipular en tensión (F26-E18).
    if (poweredF26(w)) {
      errF26(w, 'E18', 'ENERGIZED_TOUCH', 'ALERT');
      rearmErrF26(w, 'E18');
      return { ok: false, code: 'ENERGIZED' };
    }
    if (isC && from === 'c' && w.clips) {
      errF26(w, 'E35', 'CLIPS_CLOSED', 'WARN');
      rearmErrF26(w, 'E35');
      return { ok: false, code: 'CLIPS' };
    }
    if (isL && w.screws) {
      errF26(w, 'E14', 'SCREWED', 'WARN');
      rearmErrF26(w, 'E14');
      return { ok: false, code: 'SCREWED' };
    }
    // Retirar un capacitor cargado: hay que descargarlo antes de tocarlo (F26-E24).
    if (isC && capCharged(w, id)) {
      errF26(w, 'E24', 'CHARGED_REMOVAL', 'ALERT', { v: r2(Math.abs(w.vNode)) });
      rearmErrF26(w, 'E24');
      return { ok: false, code: 'CHARGED_CAP' };
    }
  }
  if (slot && poweredF26(w)) {
    errF26(w, 'E18', 'ENERGIZED_TOUCH', 'ALERT');
    rearmErrF26(w, 'E18');
    return { ok: false, code: 'ENERGIZED' };
  }
  if (from) {
    w.slots[from] = null;
    if (isC) w.caps[id].v = w.vNode;
    if (isL) w.iL = 0;
  }
  if (slot) {
    if (isC) {
      // Reparto de carga con lo que ya está en el nodo: la energía que se pierde va al calor de las patas.
      const c = w.caps[id];
      const Cn = nodeCapF26(w);
      const U1 = 0.5 * Cn * w.vNode * w.vNode + 0.5 * c.C * c.v * c.v;
      const v = (Cn * w.vNode + c.C * c.v) / (Cn + c.C);
      w.slots[slot] = id;
      w.vNode = v;
      syncCaps(w);
      w.energy.heat += U1 - 0.5 * (Cn + c.C) * v * v;
      if (slot === 'c') w.capReversed = reversed && c.polarized;
    } else {
      w.slots[slot] = id;
      w.iL = 0;
    }
  }
  w.objects[id].support = slot ? 'board01' : 'bench';
  if (slot === 'cp') errF26(w, 'E30', 'EXTRA_CAP', 'WARN');
  if (from === 'cp') rearmErrF26(w, 'E30');
  emitF26(w, slot ? 'PART_PLACED' : 'PART_REMOVED', 'INFO', { id, slot: slot ?? '—' });
  w.configVersion++;
  return { ok: true };
}

function flipCap(w: F26World): F26DispatchResult {
  const id = w.slots.c;
  if (!id) return { ok: false, code: 'NO_CAP' };
  if (w.clips) return { ok: false, code: 'CLIPS' };
  if (capCharged(w, id) || poweredF26(w)) {
    errF26(w, 'E24', 'CHARGED_REMOVAL', 'ALERT', { v: r2(Math.abs(w.vNode)) });
    rearmErrF26(w, 'E24');
    return { ok: false, code: 'CHARGED_CAP' };
  }
  if (!w.caps[id].polarized) return { ok: true };
  w.capReversed = !w.capReversed;
  emitF26(w, w.capReversed ? 'CAP_REVERSED' : 'CAP_FORWARD', w.capReversed ? 'WARN' : 'INFO');
  w.configVersion++;
  return { ok: true };
}

function setClips(w: F26World, on: boolean): F26DispatchResult {
  if (w.clips === on) return { ok: true };
  if (w.sw.s2) {
    errF26(w, 'E34', 'LOOP_INTERLOCK', 'WARN');
    rearmErrF26(w, 'E34');
    return { ok: false, code: 'INTERLOCK' };
  }
  w.clips = on;
  emitF26(w, on ? 'CLIPS_CLOSED_OK' : 'CLIPS_OPEN', 'INFO');
  return { ok: true };
}

function setScrews(w: F26World, on: boolean): F26DispatchResult {
  if (w.screws === on) return { ok: true };
  if (w.sw.s2) {
    errF26(w, 'E34', 'LOOP_INTERLOCK', 'WARN');
    rearmErrF26(w, 'E34');
    return { ok: false, code: 'INTERLOCK' };
  }
  w.screws = on;
  emitF26(w, on ? 'SCREWS_TIGHT' : 'SCREWS_LOOSE', 'INFO');
  return { ok: true };
}

/** Tocar los terminales del capacitor con los dedos: con tensión peligrosa o fuente aplicada, el enclavamiento lo impide (E18). */
function touchCap(w: F26World, id: string): F26DispatchResult {
  const c = w.caps[id];
  if (!c) return { ok: false, code: 'UNKNOWN' };
  const onBoard = w.slots.c === id || w.slots.cp === id;
  const v = onBoard ? w.vNode : c.v;
  if (Math.abs(v) > w.params.touchV || (onBoard && poweredF26(w))) {
    errF26(w, 'E18', 'ENERGIZED_TOUCH', 'ALERT', { v: r2(Math.abs(v)) });
    rearmErrF26(w, 'E18');
    return { ok: false, code: 'ENERGIZED' };
  }
  // Por debajo de la tensión peligrosa, los dedos descargan el capacitor (y el nodo, si está enchufado).
  if (onBoard) {
    w.energy.heat += 0.5 * nodeCapF26(w) * w.vNode * w.vNode;
    w.vNode = 0;
    syncCaps(w);
  } else {
    w.energy.heat += 0.5 * c.C * c.v * c.v;
    c.v = 0;
  }
  return { ok: true };
}

function replacePart(w: F26World, id: string): F26DispatchResult {
  const c = w.caps[id];
  const l = w.inds[id];
  if (!c && !l) return { ok: false, code: 'UNKNOWN' };
  if (!(c?.damaged || l?.damaged)) return { ok: false, code: 'NOT_DAMAGED' };
  if (SLOT_IDS.some((s) => w.slots[s] === id)) return { ok: false, code: 'IN_SLOT' };
  if (c) {
    w.energy.heat += 0.5 * c.C * c.v * c.v;
    c.v = 0;
    c.damaged = false;
  } else l.damaged = false;
  emitF26(w, 'PART_REPLACED', 'INFO', { id });
  w.configVersion++;
  return { ok: true };
}

function setS1(w: F26World, on: boolean): F26DispatchResult {
  if (w.sw.s1 === on) return { ok: true };
  w.sw.s1 = on;
  w.sw.changedT = w.timeS;
  emitF26(w, on ? 'S1_CLOSED' : 'S1_OPEN', 'INFO');
  return { ok: true };
}

function setS2(w: F26World, on: boolean): F26DispatchResult {
  if (w.sw.s2 === on) return { ok: true };
  if (!on) {
    // Abrir el lazo con corriente en la bobina: sobretensión inductiva que el diodo de protección recorta (F26-E29).
    const l = coil(w);
    const i = w.iL;
    if (l && Math.abs(i) > w.params.flybackI) {
      errF26(w, 'E29', 'INDUCTIVE_KICK', 'ALERT', { a: r3(Math.abs(i)) });
      rearmErrF26(w, 'E29');
      const run = recordingF26(w);
      if (run && !run.flags.includes('FLYBACK')) run.flags.push('FLYBACK');
    }
    if (l) w.energy.heat += 0.5 * l.L * i * i;
    w.iL = 0;
  }
  w.sw.s2 = on;
  w.sw.changedT = w.timeS;
  emitF26(w, on ? 'S2_CLOSED' : 'S2_OPEN', 'INFO');
  if (on) {
    const run = recordingF26(w);
    if (run && coil(w)) run.lcSeen = true;
  }
  return { ok: true };
}

// ─────────────────────────── Multímetro ───────────────────────────

function meterMoved(w: F26World) {
  const m = w.meter;
  m.settleUntil = w.timeS + (m.mode === 'V' ? w.params.dmm.settleV : w.params.dmm.settleLC);
  // Ω, C o L sobre el capacitor con el lazo o la fuente activos: la fuente de prueba de 1 kΩ carga el circuito (E27).
  const onNode = m.probes === 'C' || (m.probes === 'L' && w.sw.s2);
  if (onNode && (m.mode === 'ohm' || m.mode === 'C' || m.mode === 'L') && (poweredF26(w) || lcActiveF26(w) || recordingF26(w))) {
    markRun(w, 'LOADED', 'E27', 'METER_LOADS');
  } else rearmErrF26(w, 'E27');
  w.configVersion++;
}

// ─────────────────────────── Pinza de corriente ───────────────────────────

function placeClamp(w: F26World, at: ClampAt | 'cap'): F26DispatchResult {
  // El cuerpo del capacitor no es un cable: la mordaza no puede cerrarse a su alrededor (F26-E39).
  if (at === 'cap') {
    errF26(w, 'E39', 'CABLE_COLLISION', 'WARN');
    rearmErrF26(w, 'E39');
    return { ok: false, code: 'COLLISION' };
  }
  if (!['none', 'L', 'S'].includes(at)) return { ok: false, code: 'UNKNOWN' };
  w.clamp.at = at;
  w.objects.clamp01.support = at === 'none' ? 'bench' : 'board01';
  return { ok: true };
}

// ─────────────────────────── Cierre ───────────────────────────

function closeStation(w: F26World): F26DispatchResult {
  if (w.recording !== null) stopScope(w);
  const charged = Object.keys(w.caps).filter((id) => capCharged(w, id));
  if (w.supply.on || w.sw.s1 || Math.abs(w.iL) > I_ZERO || charged.length) {
    errF26(w, 'E19', 'UNSAFE_CLOSE', 'ALERT', { what: w.supply.on ? 'supply01' : charged[0] ?? 'switch01' });
    rearmErrF26(w, 'E19');
    return { ok: false, code: 'UNSAFE' };
  }
  if (w.safety.block) return { ok: false, code: 'BLOCKED' };
  w.evidence.stationClosed = Math.max(0.01, w.timeS);
  emitF26(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F26World): F26DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (b.code === 'REVERSED_CAP' && reversedPolar(w)) return { ok: false, code: 'CAP_STILL_REVERSED' };
  if (b.code === 'CAP_DAMAGED') {
    const cid = w.slots.c;
    if (cid && w.caps[cid].damaged) return { ok: false, code: 'CAP_STILL_DAMAGED' };
  }
  w.safety.block = null;
  emitF26(w, 'BLOCK_CLEARED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── Osciloscopio ───────────────────────────

/** Montaje actual (o el del registro). */
export function setupOfF26(w: F26World, run?: ScopeRun): F26Setup {
  if (run) return run.setup;
  const t = trueLoopF26(w);
  return {
    cap: w.slots.c, capAux: w.slots.cp, ind: w.slots.l, capReversed: w.capReversed, s1: w.sw.s1, s2: w.sw.s2, key: w.sw.key,
    supplyOn: w.supply.on, supplyV: w.supply.setV, clampAt: w.clamp.at, clampDir: w.clamp.dir, clampZeroed: w.clamp.zeroed,
    meterMode: w.meter.mode, meterAt: w.meter.probes, run: 0,
    trueC: sig(t.C), trueL: sig(num(t.L)), trueR: sig(num(t.R)), trueF: sig(num(t.f)), trueZeta: sig(num(t.zeta)),
  };
}

const rateOf = (w: F26World, tdiv = w.scope.tdiv) => w.params.scope.ptsPerDiv / tdiv;

/** Interferencia de red (60 Hz) que capta una entrada sin referencia. */
const hum = (w: F26World, t: number) => w.params.scope.humV * Math.sin(2 * Math.PI * w.params.scope.humHz * t + w.humPhase);

/** Tensión que ve el CH1 con el estado (v, i) del lazo en el instante t. */
function ch1Volt(w: F26World, tip: TipAt, ground: 'GND' | 'none', net: Net, x: { v: number; i: number }, t: number): number {
  if (tip === 'none') return 0;
  const p = w.params;
  let v = 0;
  if (tip === 'C') v = x.v;
  else if (tip === 'K') v = net.lc ? x.v - x.i * p.rSwitch : 0;
  else if (tip === 'S') v = supplyLiveF26(w) ? net.Vs - p.supply.rInt * net.Gs * (net.Vs - x.v) : 0;
  // AUX no está conectado a nada y una punta sin masa no tiene referencia: ambas captan la red.
  if (tip === 'AUX') return hum(w, t);
  return ground === 'none' ? v + hum(w, t) : v;
}

/** Tensión que entrega la pinza de corriente al CH2 (1 V/A) con el estado del lazo. */
function ch2Volt(w: F26World, at: ClampAt, net: Net, x: { v: number; i: number }): number {
  const c = w.clamp;
  const s = w.params.clamp.sens;
  const off = c.zeroed ? 0 : c.offset;
  if (at === 'L') return c.dir * s * x.i + off;
  if (at === 'S') return c.dir * s * net.Gs * (net.Vs - x.v) + off;
  return off;
}

function newRun(w: F26World, t: number, triggered: boolean): ScopeRun {
  const id = (w.runOrder[w.runOrder.length - 1] ?? 0) + 1;
  const s = w.scope;
  const p = w.params.scope;
  const rate = rateOf(w);
  const setup = { ...setupOfF26(w), run: id };
  const flags: string[] = [];
  if (s.ch1.tip === 'none' || s.ground === 'none') flags.push('ch1:UNPLUGGED');
  if (s.ch1.tip === 'AUX') flags.push('ch1:FLOATING');
  if (w.clamp.at === 'none') flags.push('ch2:UNPLUGGED');
  if (w.clamp.dir === -1) flags.push('ch2:INVERTED');
  if (!w.clamp.zeroed && w.params.scientificMode === 'REALISTIC') flags.push('ch2:NO_ZERO');
  if (!triggered) flags.push('NO_TRIGGER');
  if (w.slots.cp) flags.push('EXTRA_C');
  const m = w.meter;
  if ((m.probes === 'C' || (m.probes === 'L' && w.sw.s2)) && ['ohm', 'C', 'L'].includes(m.mode)) flags.push('LOADED');
  if (poweredF26(w) && lcActiveF26(w)) flags.push('DRIVEN');
  if (w.slots.c && w.caps[w.slots.c].damaged) flags.push('POST_DAMAGE');
  w.trial++;
  const run: ScopeRun = {
    id, t0: t, tEnd: t, tdiv: s.tdiv, rateHz: rate, nPlanned: p.divsT * p.ptsPerDiv + 1, triggered, trigger: s.trigger, trigLevel: s.trigLevel,
    tips: { ch1: s.ch1.tip, ch2: w.clamp.at }, vdiv: { ch1: s.ch1.vdiv, ch2: s.ch2.vdiv },
    ch: { ch1: [], ch2: [] },
    lsb: { ch1: (s.ch1.vdiv * p.divsV) / 1024, ch2: (s.ch2.vdiv * p.divsV) / 1024 },
    flags, lcSeen: lcActiveF26(w), trial: w.trial, setup, done: false,
  };
  for (const f of flags) runFlagErr(w, f);
  w.runs[id] = run;
  w.runOrder.push(id);
  while (w.runOrder.length > MAX_RUNS) delete w.runs[w.runOrder.shift() as number];
  w.recording = id;
  s.armed = false;
  return run;
}

/** Errores que se cometen al registrar con una condición (se cuentan al registrar, no solo al leer). */
const RUN_ERR: Record<string, [string, string]> = {
  UNPLUGGED: ['E02', 'CABLE_OFF'],
  FLOATING: ['E37', 'FLOATING_INPUT'],
  INVERTED: ['E04', 'CLAMP_INVERTED'],
  NO_ZERO: ['E32', 'CLAMP_NOT_ZEROED'],
  EXTRA_C: ['E30', 'EXTRA_CAP'],
  LOADED: ['E27', 'METER_LOADS'],
  ALIAS: ['E26', 'ALIASING'],
  HIGH_R: ['E28', 'HIGH_R_COIL'],
  NO_LC: ['E40', 'NO_LOOP'],
};

function runFlagErr(w: F26World, f: string) {
  const k = f.split(':').pop() as string;
  if (RUN_ERR[k]) errF26(w, RUN_ERR[k][0], RUN_ERR[k][1], 'WARN');
}

function armScope(w: F26World): F26DispatchResult {
  if (!w.scope.on) {
    errF26(w, 'E01', 'INSTRUMENT_OFF', 'WARN', { inst: 'scope01' });
    rearmErrF26(w, 'E01');
    return { ok: false, code: 'SCOPE_OFF' };
  }
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (w.scope.trigger === 'off') {
    const run = newRun(w, w.timeS, false);
    emitF26(w, 'SCOPE_RUNNING', 'INFO', { run: run.id });
    return { ok: true, value: run.id };
  }
  w.scope.armed = true;
  const net = buildNet(w);
  w.scope.lastCh1 = ch1Volt(w, w.scope.ch1.tip, w.scope.ground, net, { v: w.vNode, i: w.iL }, w.timeS);
  emitF26(w, 'SCOPE_ARMED', 'INFO');
  return { ok: true };
}

function stopScope(w: F26World): F26DispatchResult {
  w.scope.armed = false;
  const run = recordingF26(w);
  if (!run) return { ok: true };
  finishRun(w, run);
  return { ok: true, value: run.id };
}

function finishRun(w: F26World, run: ScopeRun) {
  run.done = true;
  run.tEnd = w.timeS;
  w.recording = null;
  // Sin lazo cerrado durante el registro no hay intercambio de energía: la curva queda plana (F26-E40).
  if (!run.lcSeen && !run.flags.includes('NO_LC')) run.flags.push('NO_LC');
  const f = run.setup.trueF;
  if (run.lcSeen && f > 0 && run.rateHz < 2.5 * f && !run.flags.includes('ALIAS')) run.flags.push('ALIAS');
  if (run.lcSeen && run.setup.trueZeta > 0.3 && !run.flags.includes('HIGH_R')) run.flags.push('HIGH_R');
  for (const fl of ['NO_LC', 'ALIAS', 'HIGH_R']) if (run.flags.includes(fl)) runFlagErr(w, fl);
  emitF26(w, 'SCOPE_STOPPED', 'INFO', { run: run.id, n: run.ch.ch1.length });
}

/** Guarda una muestra de un canal en cuentas del conversor, con su recorte. */
function pushSample(w: F26World, run: ScopeRun, ch: 'ch1' | 'ch2', v: number) {
  const p = w.params;
  const range = (run.vdiv[ch] * p.scope.divsV) / 2;
  let x = v;
  if (p.scientificMode === 'REALISTIC') x += gaussF26(w) * ((ch === 'ch1' ? 0.002 : 0.0004) + 0.5 * run.lsb[ch]) * p.noiseFactor;
  if (Math.abs(x) > range) {
    x = Math.sign(x) * range;
    const f = `${ch}:CLIPPED`;
    if (!run.flags.includes(f)) run.flags.push(f);
  }
  run.ch[ch].push(Math.round(x / run.lsb[ch]));
}

/** Señal de un canal (V) con sus instantes (s, desde t = 0 del registro). */
export function channelF26(run: ScopeRun, ch: 'ch1' | 'ch2'): { t: number[]; x: number[] } {
  const a = run.ch[ch] ?? [];
  return { t: a.map((_, k) => k / run.rateHz), x: a.map((v) => v * run.lsb[ch]) };
}

/** Cruces de nivel con histéresis: instantes interpolados de subida y de bajada. */
export function crossingsF26(run: ScopeRun, ch: 'ch1' | 'ch2', level = 0): { up: number[]; down: number[] } {
  const { t, x } = channelF26(run, ch);
  const hyst = Math.max(4 * run.lsb[ch], 0.02 * run.vdiv[ch]);
  const up: number[] = [];
  const down: number[] = [];
  let state: 0 | 1 | -1 = 0;
  for (let k = 0; k < x.length; k++) {
    const d = x[k] - level;
    if (state !== 1 && d > hyst) {
      if (state === -1) up.push(interpCross(t, x, k, level));
      state = 1;
    } else if (state !== -1 && d < -hyst) {
      if (state === 1) down.push(interpCross(t, x, k, level));
      state = -1;
    }
  }
  return { up, down };
}

/** Instante del cruce del nivel justo antes de la muestra k (interpolación lineal entre las muestras que lo encierran). */
function interpCross(t: number[], x: number[], k: number, level: number): number {
  for (let j = k; j > 0; j--) {
    const a = x[j - 1] - level;
    const b = x[j] - level;
    if (a === 0) return t[j - 1];
    if (a * b < 0) return t[j - 1] + (t[j] - t[j - 1]) * (a / (a - b));
  }
  return t[k];
}

/** Período desde cruces de bajada por cero: (t_{n+1} − t_1)/n; NaN si no hay suficientes cruces. */
export function periodF26(run: ScopeRun, ch: 'ch1' | 'ch2', cycles: number): number {
  const { down } = crossingsF26(run, ch, 0);
  if (down.length < cycles + 1) return NaN;
  return (down[cycles] - down[0]) / cycles;
}

/** Máximo del n-ésimo lóbulo positivo COMPLETO (entre un cruce de subida y uno de bajada), con interpolación parabólica. */
export function peakF26(run: ScopeRun, ch: 'ch1' | 'ch2', n: number): { v: number; t: number } {
  const { t, x } = channelF26(run, ch);
  const { up, down } = crossingsF26(run, ch, 0);
  let count = 0;
  for (const tu of up) {
    const td = down.find((d) => d > tu);
    if (td === undefined) break;
    count++;
    if (count !== n) continue;
    let kb = -1;
    for (let k = 0; k < x.length; k++) if (t[k] >= tu && t[k] <= td && (kb < 0 || x[k] > x[kb])) kb = k;
    if (kb <= 0 || kb >= x.length - 1) return { v: kb >= 0 ? x[kb] : NaN, t: kb >= 0 ? t[kb] : NaN };
    const a = x[kb - 1];
    const b = x[kb];
    const c = x[kb + 1];
    const den = a - 2 * b + c;
    const dk = den !== 0 ? Math.max(-0.5, Math.min(0.5, (0.5 * (a - c)) / den)) : 0;
    return { v: b - 0.25 * (a - c) * dk, t: t[kb] + dk / run.rateHz };
  }
  return { v: NaN, t: NaN };
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF26['kind'], string> = { volt: 'V', ohm: 'R', cap: 'C', ind: 'L', trace: 'v', period: 'T', peak: 'p' };

function addReading(w: F26World, r: Omit<ReadingF26, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number; trial?: number }): ReadingF26 {
  const n = w.readingOrder.length + 1;
  const { trial, ...rest } = r;
  const reading: ReadingF26 = { ...rest, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${trial ?? w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (!Number.isFinite(reading.uncertainty)) reading.uncertainty = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const FLAG_ERR: Record<string, [string, string]> = {
  UNPLUGGED: ['E02', 'CABLE_OFF'],
  NO_ZERO: ['E03', 'METER_NOT_NULLED'],
  INVERTED: ['E04', 'CLAMP_INVERTED'],
  CLIPPED: ['E05', 'OUT_OF_RANGE'],
  UNSTABLE: ['E06', 'READ_WHILE_SETTLING'],
  TRANSIENT: ['E06', 'READ_WHILE_SETTLING'],
  CONFIG_CHANGED: ['E07', 'CONFIG_DURING_RUN'],
  DRIVEN: ['E23', 'SOURCE_ON_LOOP'],
  ALIAS: ['E26', 'ALIASING'],
  POWERED: ['E27', 'METER_LOADS'],
  LOADED: ['E27', 'METER_LOADS'],
  HIGH_R: ['E28', 'HIGH_R_COIL'],
  FLYBACK: ['E29', 'INDUCTIVE_KICK'],
  EXTRA_C: ['E30', 'EXTRA_CAP'],
  CLAMP_NO_ZERO: ['E32', 'CLAMP_NOT_ZEROED'],
  FLOATING: ['E37', 'FLOATING_INPUT'],
  NO_LC: ['E40', 'NO_LOOP'],
};
export const FLAG_ERR_F26 = FLAG_ERR;

const raiseFlags = (w: F26World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF26(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF26(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

const KIND_OF: Record<Exclude<MeterMode, 'off'>, ReadingF26['kind']> = { V: 'volt', ohm: 'ohm', C: 'cap', L: 'ind' };

function readMeter(w: F26World): F26DispatchResult {
  const m = w.meter;
  const p = w.params;
  if (m.mode === 'off') {
    // Pedir un registro a un instrumento apagado: no hay lectura nueva (F26-E01).
    errF26(w, 'E01', 'INSTRUMENT_OFF', 'WARN', { inst: 'dmm01' });
    rearmErrF26(w, 'E01');
    return { ok: false, code: 'METER_OFF' };
  }
  if (m.probes === 'none') return { ok: false, code: 'NO_PROBES' };
  const d = meterDisplayF26(w);
  const qf = d.flags.filter((f) => f !== 'OL');
  if (w.timeS < m.settleUntil) qf.push('UNSTABLE');
  // La tensión del capacitor cambia mientras se lee (oscila o se está cargando).
  if (m.mode === 'V' && (m.probes === 'C' || m.probes === 'L') && (Math.abs(w.iL) > I_ZERO || (poweredF26(w) && Math.abs(w.live.iS) > 1e-4))) qf.push('TRANSIENT');
  raiseFlags(w, qf, 'dmm01');
  const kind = KIND_OF[m.mode];
  const res = { V: p.dmm.vRes, ohm: p.dmm.ohmRes, C: p.dmm.cRes, L: p.dmm.lRes }[m.mode];
  const l = w.slots.l ? w.inds[w.slots.l] : null;
  let trueValue: number;
  if (m.mode === 'V') trueValue = m.probes === 'C' ? w.live.vC : m.probes === 'L' ? w.live.vK : m.probes === 'S' ? w.live.vS : 0;
  else if (m.mode === 'ohm') trueValue = m.probes === 'L' && l ? l.R : 0;
  else if (m.mode === 'C') trueValue = (['c', 'cp'] as const).reduce((s, k) => s + (w.slots[k] ? w.caps[w.slots[k] as string].C : 0), 0) * 1e6;
  else trueValue = l ? l.L * 1000 : 0;
  const rel = { V: p.uB.volt, ohm: p.uB.ohmRel, C: p.uB.capRel, L: p.uB.indRel }[m.mode];
  const u = Math.abs(num(d.v)) * rel + (m.mode === 'V' ? 2 : 1) * res / Math.sqrt(3);
  const r = addReading(w, {
    kind, instrumentId: 'dmm01', value: d.v, unit: d.unit === '' ? 'V' : d.unit, resolution: res, uncertainty: sig(u, 4), sourceObjectIds: ['dmm01', 'probes01'],
    qualityFlags: [...qf, ...(d.flags.includes('OL') ? ['OL'] : [])], trueValue: sig(trueValue), target: m.probes, aux: null, setup: setupOfF26(w),
  });
  emitF26(w, 'METER_READ', warnIf(qf), { v: d.v, unit: d.unit });
  return { ok: true, id: r.id, value: d.v };
}

const runFor = (w: F26World, runId?: number) => {
  const id = runId ?? w.runOrder[w.runOrder.length - 1];
  return id !== undefined ? w.runs[id] : undefined;
};

const CURSOR_FLAGS = ['CLIPPED', 'UNPLUGGED', 'FLOATING', 'CONFIG_CHANGED', 'POST_DAMAGE', 'DRIVEN', 'LOADED', 'EXTRA_C', 'FLYBACK', 'INVERTED', 'NO_ZERO', 'NO_LC', 'ALIAS'];
const PERIOD_FLAGS = [...CURSOR_FLAGS, 'HIGH_R'];

/** Banderas del registro que valen para un canal (las de la pinza sin cero se nombran aparte de las del multímetro). */
function runFlags(run: ScopeRun, ch: 'ch1' | 'ch2', relevant: string[]): string[] {
  const all = [...run.flags.filter((f) => !f.includes(':')), ...run.flags.filter((f) => f.startsWith(`${ch}:`)).map((f) => f.slice(4))];
  return [...new Set(all.filter((f) => relevant.includes(f)).map((f) => (f === 'NO_ZERO' ? 'CLAMP_NO_ZERO' : f)))];
}

function scopeRead(w: F26World, ch: string, runId: number | undefined): ScopeRun | F26DispatchResult {
  if (ch !== 'ch1' && ch !== 'ch2') return { ok: false, code: 'UNKNOWN' };
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.ch[ch].length < 3) return { ok: false, code: 'NO_DATA' };
  return run;
}

const isRun = (x: ScopeRun | F26DispatchResult): x is ScopeRun => 'ch' in x && 'id' in x;
const sourceOf = (ch: 'ch1' | 'ch2') => ['scope01', ch === 'ch1' ? 'ch1p' : 'clamp01'];

function readCursor(w: F26World, ch: 'ch1' | 'ch2', tS: number, runId?: number): F26DispatchResult {
  const got = scopeRead(w, ch, runId);
  if (!isRun(got)) return got;
  const run = got;
  const n = run.ch[ch].length;
  const k = Math.max(0, Math.min(n - 1, Math.round(tS * run.rateHz)));
  const qf = runFlags(run, ch, CURSOR_FLAGS);
  raiseFlags(w, qf, 'scope01');
  const value = sig(run.ch[ch][k] * run.lsb[ch], 6);
  const tk = sig(k / run.rateHz, 6);
  const r = addReading(w, {
    kind: 'trace', instrumentId: 'scope01', value, unit: 'V', resolution: run.lsb[ch],
    uncertainty: sig(run.lsb[ch] / Math.sqrt(3) + w.params.uB.scopeRel * Math.abs(value) + 0.004 * run.vdiv[ch], 4),
    sourceObjectIds: sourceOf(ch), qualityFlags: qf, trueValue: value, channel: ch, target: run.tips[ch], aux: tk, run: run.id, setup: setupOfF26(w, run), trial: run.trial,
  });
  emitF26(w, 'CURSOR_READ', warnIf(qf), { v: value, s: tk });
  return { ok: true, id: r.id, value };
}

function readPeriod(w: F26World, ch: 'ch1' | 'ch2', cycles: number, runId?: number): F26DispatchResult {
  const got = scopeRead(w, ch, runId);
  if (!isRun(got)) return got;
  const run = got;
  const T = periodF26(run, ch, cycles);
  if (!Number.isFinite(T)) {
    // Una oscilación sobreamortiguada no cruza cero: no hay período (F26-E28 si la bobina es la de R alta).
    if (run.flags.includes('HIGH_R')) raiseFlags(w, ['HIGH_R'], 'scope01');
    return { ok: false, code: 'NO_CROSSING' };
  }
  const qf = runFlags(run, ch, PERIOD_FLAGS);
  raiseFlags(w, qf, 'scope01');
  const res = 1 / run.rateHz;
  const value = sig(T, 6);
  const r = addReading(w, {
    kind: 'period', instrumentId: 'scope01', value, unit: 's', resolution: res / cycles, uncertainty: sig((res * Math.SQRT2) / Math.sqrt(12) / cycles + 1e-4 * value, 4),
    sourceObjectIds: sourceOf(ch), qualityFlags: qf, trueValue: sig(num(1 / run.setup.trueF)), channel: ch, target: run.tips[ch], aux: cycles, run: run.id, setup: setupOfF26(w, run), trial: run.trial,
  });
  emitF26(w, 'PERIOD_READ', warnIf(qf), { s: value, n: cycles });
  return { ok: true, id: r.id, value };
}

function readPeak(w: F26World, ch: 'ch1' | 'ch2', n: number, runId?: number): F26DispatchResult {
  const got = scopeRead(w, ch, runId);
  if (!isRun(got)) return got;
  const run = got;
  const pk = peakF26(run, ch, n);
  if (!Number.isFinite(pk.v)) return { ok: false, code: 'NO_PEAK' };
  const qf = runFlags(run, ch, PERIOD_FLAGS);
  raiseFlags(w, qf, 'scope01');
  const value = sig(pk.v, 6);
  const r = addReading(w, {
    kind: 'peak', instrumentId: 'scope01', value, unit: 'V', resolution: run.lsb[ch],
    uncertainty: sig(run.lsb[ch] / Math.sqrt(3) + w.params.uB.scopeRel * Math.abs(value) + 0.004 * run.vdiv[ch], 4),
    sourceObjectIds: sourceOf(ch), qualityFlags: qf, trueValue: value, channel: ch, target: run.tips[ch], aux: sig(pk.t, 6), run: run.id, setup: setupOfF26(w, run), trial: run.trial,
  });
  emitF26(w, 'PEAK_READ', warnIf(qf), { v: value, n });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Paso ───────────────────────────

export function stepF26World(w: F26World): void {
  const p = w.params;
  const dt = p.dtS;
  const tStart = w.timeS;
  w.tick++;
  const net = buildNet(w);
  const seg = segment(net, w.vNode, w.iL);
  const s = w.scope;
  // Disparo: el CH1 se evalúa en la grilla de muestreo del registro que se armaría.
  if (s.armed && w.recording === null) {
    const rate = rateOf(w);
    const n = Math.max(1, Math.round(dt * rate));
    const L = s.trigLevel;
    for (let k = 1; k <= n; k++) {
      const tau = (k * dt) / n;
      const v = ch1Volt(w, s.ch1.tip, s.ground, net, seg.at(tau), tStart + tau);
      const fire = s.trigger === 'rise' ? s.lastCh1 < L && v >= L : s.trigger === 'fall' ? s.lastCh1 > L && v <= L : false;
      s.lastCh1 = v;
      if (fire) {
        const run = newRun(w, tStart + tau, true);
        emitF26(w, 'SCOPE_TRIGGERED', 'INFO', { run: run.id });
        break;
      }
    }
  }
  // Muestras del registro que caen en este paso, sobre la solución cerrada.
  const run = recordingF26(w);
  if (run) {
    if (net.lc) run.lcSeen = true;
    if (poweredF26(w) && net.lc && !run.flags.includes('DRIVEN')) run.flags.push('DRIVEN');
    const delay = p.clamp.delayS;
    let k = run.ch.ch1.length;
    while (k < run.nPlanned && k < MAX_SAMPLES) {
      const tk = run.t0 + k / run.rateHz;
      if (tk > tStart + dt + 1e-12) break;
      const tau = Math.max(0, tk - tStart);
      const x = seg.at(tau);
      pushSample(w, run, 'ch1', ch1Volt(w, run.tips.ch1, s.ground, net, x, tk));
      pushSample(w, run, 'ch2', ch2Volt(w, run.tips.ch2, net, delay > 0 ? seg.at(tau - delay) : x));
      k++;
    }
    if (k >= run.nPlanned || k >= MAX_SAMPLES) {
      w.timeS = r6(tStart + dt);
      advance(w, seg, dt);
      finishRun(w, run);
      checkReverse(w);
      solveLive(w);
      return;
    }
  }
  advance(w, seg, dt);
  w.timeS = r6(tStart + dt);
  checkReverse(w);
  solveLive(w);
}

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

export function runF26For(w: F26World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF26World(w);
}

export function f26Summary(w: F26World) {
  return {
    vc: r3(w.vNode),
    i: r3(w.iL * 1000),
    on: w.supply.on,
    s1: w.sw.s1,
    s2: w.sw.s2,
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}
