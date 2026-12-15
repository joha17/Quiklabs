/**
 * Mundo de F18 — capacitancia, dieléctricos y transitorios RC. Paso fijo determinista de 0,05 s (§6); la escena solo
 * dibuja este estado y envía hechos geométricos.
 *
 * - Circuito (§3, red lineal con un capacitor): análisis nodal de los nodos S, N1 y N2 con la tensión del capacitor
 *   como dato; la corriente que entra al capacitor es afín en su tensión, así que cada tramo con la red fija se resuelve
 *   EXACTO con la exponencial (no hay integración numérica que pueda divergir). Los tramos se cortan en cada flanco de la
 *   onda cuadrada, en cada muestra del osciloscopio y cada 5 ms con la fuente en continua (límite de corriente). Las
 *   integrales de potencia también son exactas: el libro de energía cierra con la fuente y el calor de cada resistor.
 * - Instrumentos que cargan el circuito en modo realista: voltímetro de 10 MΩ, amperímetro de 10 Ω, puntas de 10 MΩ;
 *   la pinza de masa en N2 y el amperímetro en paralelo son cortocircuitos reales.
 * - Placas: C = ε₀A[(1 − f)/d + f/(d − t + t/εr)] con el giro de la placa y el borde (modo realista); con la batería la
 *   tensión es fija y con la batería desconectada la carga es fija. La lámina y la galga chocan con la placa móvil.
 * - Electrómetro con cero, escala hasta calibrar con el capacitor patrón y capacitancia parásita de los cables;
 *   vernier con cero ajustable con la galga y paralaje.
 */
import type { F18Command, F18DispatchResult, PpeItem } from './commands';
import type {
  F18Object, F18Params, F18Setup, F18World, MeterMode, NodeId, Pose, ProbeAt, ReadingF18, ScopeRun, SlotId, TipAt,
} from './types';
import { hashRandom } from '../core/rng';
import { bumpF18, emitF18, errF18, flagF18, gaussF18, rearmErrF18 } from './events';
import { circuitEnergyF18, conservedTotalsF18, energyResidualF18, plateEnergyOf } from './conservation';
import { quantizeReading } from '../instruments/force-sensor';
import { EPS0, edgeFactor } from '../models/f18/equations';

export { emitF18, latchF18, rearmF18, bumpF18, flagF18, errF18 } from './events';
export { conservedTotalsF18, energyResidualF18, circuitEnergyF18 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const sig = (x: number, n = 6) => (x === 0 || !Number.isFinite(x) ? 0 : Number(x.toPrecision(n)));

/** Muestras máximas por canal y registros guardados. */
const MAX_SAMPLES = 1000;
const MAX_RUNS = 16;
/** Tensión del capacitor bajo la cual se considera descargado (V) y tensión que hace peligroso tocarlo (V). */
const DISCHARGED_V = 0.05;
const TOUCH_V = 2;
/** Conductancia mínima a masa de cada nodo (S): evita sistemas singulares con nodos flotantes. */
const GMIN = 1e-12;
/** Tramo máximo con la fuente encendida en continua (s): resolución del límite de corriente. */
const H_DC = 0.005;
/** Área relativa y permitividad de la galga (plástico) cuando queda entre las placas. */
const FEELER_AREA = 0.48;
const FEELER_ER = 3;

/** Escenarios docentes (§10). */
export const SF18 = {
  BASE: 'F18-S01_rc_base',
  SHORT_R: 'F18-S02_short_r',
  LONG_R: 'F18-S03_long_r',
  LOW_C: 'F18-S04_low_c',
  HIGH_C: 'F18-S05_high_c',
  AIR: 'F18-S06_air_plates',
  PARTIAL: 'F18-S07_partial_dielectric',
  FULL: 'F18-S08_full_dielectric',
  FIXED_V: 'F18-S09_fixed_v',
  FIXED_Q: 'F18-S10_fixed_q',
  LEAK: 'F18-S11_small_leak',
  POLARITY: 'F18-S12_polarized_cap',
} as const;

export interface F18WorldSpec {
  objects: F18Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF18World(spec: F18WorldSpec, seed: number, params: F18Params): F18World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F18Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const realistic = params.scientificMode === 'REALISTIC';
  const p: F18Params = structuredClone(params);
  const P = p.parts;
  // Escenarios del circuito: cambian el valor de las piezas del kit (el rótulo dice la verdad del escenario).
  const nom = {
    r56k: has(SF18.SHORT_R) ? 22e3 : P.r56k,
    r100k: has(SF18.LONG_R) ? 220e3 : P.r100k,
    c10u: has(SF18.LOW_C) ? 4.7e-6 : has(SF18.HIGH_C) ? 22e-6 : P.c10u,
  };
  const dev = (k: string, tol: number) => (realistic ? 1 + 2 * tol * 0.8 * h(k) : 1);
  const res = (id: string, n: number, tol: number) => ({ nominal: n, R: sig(n * dev(id, tol)) });
  const resistors = {
    r56k: res('r56k', nom.r56k, p.tolR),
    r100k: res('r100k', nom.r100k, p.tolR),
    r1k: res('r1k', P.r1k, p.tolR),
    jumper01: { nominal: P.jumper, R: P.jumper },
  };
  const leak = has(SF18.LEAK) ? 2e6 : realistic ? p.capLeakR : 1e15;
  const caps = {
    c10u: { nominal: nom.c10u, C: sig(nom.c10u * dev('c10u', p.tolC)), v: 0, leakR: leak, polarized: true, damaged: false },
    c100n: { nominal: P.c100n, C: sig(P.c100n * dev('c100n', p.tolCn)), v: 0, leakR: realistic ? 1e11 : 1e15, polarized: false, damaged: false },
  };
  const pl = p.plates;
  const slabF = has(SF18.FULL) ? 1 : has(SF18.PARTIAL) ? 0.5 : 0;
  const d0 = has(SF18.FULL) || has(SF18.PARTIAL) ? pl.slabT : has(SF18.AIR) ? 0.006 : 0.008;
  const w: F18World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    resistors, caps,
    slots: { rs: null, rp: null, c: has(SF18.POLARITY) ? 'c10u' : null },
    capReversed: has(SF18.POLARITY),
    supply: { on: false, mode: 'dc', setV: 5, freqHz: 1000, limited: false, phaseT0: 0 },
    sw: { pos: 'open', key: false, changedT: 0 },
    meter: { mode: 'off', probes: 'none', fuseOk: true, settleUntil: 0 },
    scope: { ch1: { tip: 'none', vdiv: 2 }, ch2: { tip: 'none', vdiv: 2 }, tdiv: 0.5, trigger: 'off', armed: false, ground: 'none', lastCh1: 0 },
    plates: {
      d: d0, locked: false, tiltDeg: 0, slabF, battery: has(SF18.FIXED_V), Q: 0, feeler: false,
      zeroM: realistic ? r3((pl.zeroM * (1 + h('zero'))) * 1e4) / 1e4 : 0, zeroed: false, settleUntil: 0,
    },
    elec: {
      connected: false, zeroed: false, offsetQ: realistic ? sig(p.elec.offsetQ * (0.6 + (h('eq') + 0.5) * 0.8)) : 0,
      scale: realistic ? sig(1 + (p.elec.uncalScale - 1) * (0.7 + (h('es') + 0.5) * 0.6)) : 1, calibrated: false, refOn: false, settleUntil: 0,
    },
    recording: null, runs: {}, runOrder: [],
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { u0: 0, source: 0, heat: 0 },
    plateEnergy: { u0: 0, battery: 0, hand: 0, heat: 0 },
    live: { vS: 0, vN1: 0, vN2: 0, iS: 0, iLoop: 0 },
    initialTotals: { chargeC: 0 },
  };
  if (realistic) p.battery.V = r3(p.battery.V * (1 + 0.01 * h('bat')));
  // Placas: con la batería conectada desde el inicio (S09) quedan cargadas; con carga fija (S10), cargadas y desconectadas.
  if (has(SF18.FIXED_V) || has(SF18.FIXED_Q)) w.plates.Q = plateCapF18(w) * p.battery.V;
  // S12: el electrolítico viene enchufado al revés (aún sin tensión).
  w.energy.u0 = circuitEnergyF18(w);
  w.plateEnergy.u0 = plateEnergyOf(plateCapF18(w), w.plates.Q);
  w.initialTotals = { chargeC: 0 };
  solveLive(w);
  return w;
}

// ─────────────────────────── Placas ───────────────────────────

/** Capacitancia verdadera de las placas (F): lámina o galga, giro y borde (realista). */
export function plateCapF18(w: F18World, d: number = w.plates.d, slabF: number = w.plates.slabF): number {
  const p = w.params.plates;
  const A = p.a * p.a;
  const t = Math.min(p.slabT, d);
  let C: number;
  if (w.plates.feeler) {
    const tf = Math.min(p.feeler, d);
    C = EPS0 * A * ((1 - FEELER_AREA) / d + FEELER_AREA / (d - tf + tf / FEELER_ER));
  } else C = EPS0 * A * ((1 - slabF) / d + slabF / (d - t + t / p.er));
  // Placa girada: la separación varía linealmente a lo ancho; ⟨1/d⟩ = ln((d + δ)/(d − δ))/(2δ), con δ = (a/2)·tan θ.
  const dl = (p.a / 2) * Math.tan(Math.abs(w.plates.tiltDeg) * DEG);
  if (dl > 1e-9) C *= (d / (2 * dl)) * Math.log((d + dl) / (d - dl));
  if (p.edge) C *= edgeFactor(p.a, d);
  return C;
}

/** Tensión verdadera entre las placas (V). */
export function plateVoltageF18(w: F18World): number {
  const C = plateCapF18(w);
  return C > 0 ? w.plates.Q / C : 0;
}

/** Separación mínima que permiten lo que está entre las placas (m). */
function gapStop(w: F18World): number {
  const p = w.params.plates;
  if (w.plates.feeler) return p.feeler;
  if (w.plates.slabF > 0) return p.slabT;
  return p.dMin;
}

/** Giro máximo que admite la separación actual (°). */
const tiltMax = (w: F18World, d = w.plates.d) => Math.min(3, (Math.atan((2 * (d - 0.0005)) / w.params.plates.a) / DEG));

/** Aplica un cambio de las placas y lleva el libro de energía (batería, mano, descarga). */
function changePlates(w: F18World, fn: () => void) {
  const C1 = plateCapF18(w);
  const U1 = plateEnergyOf(C1, w.plates.Q);
  fn();
  const C2 = plateCapF18(w);
  const L = w.plateEnergy;
  if (w.plates.battery) {
    const V = w.params.battery.V;
    const Q2 = C2 * V;
    const dQ = Q2 - w.plates.Q;
    w.plates.Q = Q2;
    const U2 = plateEnergyOf(C2, Q2);
    // A tensión fija la batería entrega V·ΔQ; si la carga cambió de golpe (al conectar) la diferencia es calor del cable.
    L.battery += V * dQ;
    const dU = U2 - U1;
    if (Math.abs(C2 - C1) > 1e-18) L.hand += dU - V * dQ;
    else L.heat += V * dQ - dU;
  } else L.hand += plateEnergyOf(C2, w.plates.Q) - U1;
  w.plates.settleUntil = w.timeS + w.params.plates.settleS;
  w.elec.settleUntil = Math.max(w.elec.settleUntil, w.timeS + w.params.elec.settleS);
}

// ─────────────────────────── Circuito ───────────────────────────

interface El {
  a: NodeId;
  b: NodeId;
  g: number;
  tag: string;
}

interface Net {
  els: El[];
  /** Fuente: tensión ideal e interna, o corriente limitada. */
  src: { on: boolean; V: number; r: number; limitI: number | null };
  /** Capacitor en el zócalo: C y signo (N2 = signo · v). */
  cap: { id: string; C: number; s: number } | null;
}

const UNKNOWN: NodeId[] = ['S', 'N1', 'N2'];

/** Tensión ideal de la fuente en el instante t (V). */
export function sourceVoltageF18(w: F18World, t: number = w.timeS): number {
  const s = w.supply;
  if (!s.on) return 0;
  if (s.mode === 'dc') return s.setV;
  const k = Math.floor((t - s.phaseT0) * 2 * s.freqHz + 1e-9);
  return k % 2 === 0 ? s.setV : -s.setV;
}

/** Elementos de la red con la configuración actual. */
function buildNet(w: F18World, t: number): Net {
  const p = w.params;
  const real = p.scientificMode === 'REALISTIC';
  const els: El[] = [];
  const add = (a: NodeId, b: NodeId, R: number, tag: string) => {
    if (Number.isFinite(R) && R > 0) els.push({ a, b, g: 1 / R, tag });
  };
  // Conmutador.
  if (w.sw.pos === 'charge') add('S', 'N1', p.rSwitch, 'switch');
  else if (w.sw.pos === 'discharge') add('N1', 'GND', p.rSwitch, 'switch');
  // Rama serie N1–N2: resistor (o puente) más el multímetro si está intercalado.
  const rsId = w.slots.rs;
  let rSeries = rsId ? w.resistors[rsId]?.R ?? NaN : NaN;
  if (w.meter.probes === 'series') {
    const m = w.meter.mode;
    const rm = m === 'A' ? (w.meter.fuseOk ? p.dmm.rA : NaN) : m === 'V' ? p.dmm.rV : NaN;
    rSeries = Number.isFinite(rm) ? rSeries + rm : NaN;
  }
  add('N1', 'N2', rSeries, 'series');
  // Resistor en paralelo con el capacitor (F18-E01) y llave de descarga.
  const rpId = w.slots.rp;
  if (rpId) add('N2', 'GND', w.resistors[rpId]?.R ?? NaN, 'parallel');
  if (w.sw.key) add('N2', 'GND', p.rKey, 'key');
  // Fuga del capacitor enchufado.
  const cid = w.slots.c;
  const c = cid ? w.caps[cid] : null;
  if (c) add('N2', 'GND', c.damaged ? 2000 : c.leakR, 'leak');
  // Multímetro en paralelo: voltímetro (10 MΩ) o amperímetro (cortocircuito de 10 Ω).
  const pair: Record<ProbeAt, [NodeId, NodeId] | null> = { C: ['N2', 'GND'], R: ['N1', 'N2'], source: ['S', 'GND'], series: null, none: null };
  const mp = pair[w.meter.probes];
  if (mp && w.meter.mode === 'V' && real) add(mp[0], mp[1], p.dmm.rV, 'voltmeter');
  if (mp && w.meter.mode === 'A' && w.meter.fuseOk) add(mp[0], mp[1], p.dmm.rA, 'ammeter');
  // Puntas del osciloscopio (10 MΩ a masa) y pinza de masa.
  if (w.scope.ground === 'GND' || w.scope.ground === 'N2') {
    for (const ch of [w.scope.ch1, w.scope.ch2]) if (ch.tip !== 'none' && real) add(ch.tip as NodeId, w.scope.ground === 'N2' ? 'N2' : 'GND', p.scope.rIn, 'probe');
  }
  if (w.scope.ground === 'N2') add('N2', 'GND', 0.05, 'groundClip');
  return {
    els,
    src: { on: w.supply.on, V: sourceVoltageF18(w, t), r: p.supply.rInt, limitI: null },
    cap: c && cid ? { id: cid, C: c.C, s: w.capReversed ? -1 : 1 } : null,
  };
}

/** Resuelve las tensiones de los nodos con la tensión de N2 dada (o libre si no hay capacitor). */
function solveNodes(net: Net, uN2: number | null): Record<NodeId, number> {
  const idx = new Map<NodeId, number>();
  const unk = UNKNOWN.filter((n) => !(n === 'N2' && uN2 !== null));
  unk.forEach((n, i) => idx.set(n, i));
  const k = unk.length;
  const A = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b = new Array<number>(k).fill(0);
  const known = (n: NodeId) => (n === 'GND' ? 0 : n === 'N2' && uN2 !== null ? uN2 : null);
  for (let i = 0; i < k; i++) A[i][i] += GMIN;
  const stamp = (a: NodeId, bn: NodeId, g: number) => {
    const ia = idx.get(a);
    const ib = idx.get(bn);
    if (ia !== undefined) {
      A[ia][ia] += g;
      if (ib !== undefined) A[ia][ib] -= g;
      else b[ia] += g * (known(bn) ?? 0);
    }
    if (ib !== undefined) {
      A[ib][ib] += g;
      if (ia !== undefined) A[ib][ia] -= g;
      else b[ib] += g * (known(a) ?? 0);
    }
  };
  for (const e of net.els) stamp(e.a, e.b, e.g);
  const iS = idx.get('S')!;
  if (net.src.on) {
    if (net.src.limitI !== null) b[iS] += net.src.limitI;
    else {
      A[iS][iS] += 1 / net.src.r;
      b[iS] += net.src.V / net.src.r;
    }
  }
  // Eliminación gaussiana con pivoteo parcial (k ≤ 3).
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    [b[c], b[piv]] = [b[piv], b[c]];
    for (let r = c + 1; r < k; r++) {
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let q = c; q < k; q++) A[r][q] -= f * A[c][q];
      b[r] -= f * b[c];
    }
  }
  const x = new Array<number>(k).fill(0);
  for (let r = k - 1; r >= 0; r--) {
    let s = b[r];
    for (let q = r + 1; q < k; q++) s -= A[r][q] * x[q];
    x[r] = s / A[r][r];
  }
  const out = { S: 0, N1: 0, N2: 0, GND: 0 } as Record<NodeId, number>;
  for (const n of UNKNOWN) out[n] = idx.has(n) ? x[idx.get(n)!] : (known(n) ?? 0);
  return out;
}

/** Corriente que la fuente entrega (A) con las tensiones resueltas. */
const sourceCurrent = (net: Net, V: Record<NodeId, number>) => (!net.src.on ? 0 : net.src.limitI !== null ? net.src.limitI : (net.src.V - V.S) / net.src.r);

/** Corriente que entra a N2 desde la red (A). */
function intoN2(net: Net, V: Record<NodeId, number>): number {
  let i = 0;
  for (const e of net.els) {
    if (e.a === 'N2') i += e.g * (V[e.b] - V.N2);
    else if (e.b === 'N2') i += e.g * (V[e.a] - V.N2);
  }
  return i;
}

/** Modelo afín de un tramo: tensiones de nodo = n0 + n1·u (u = tensión de N2) y corriente al capacitor a − b·u. */
interface Affine {
  n0: Record<NodeId, number>;
  n1: Record<NodeId, number>;
  a: number;
  b: number;
}

function affineOf(net: Net): Affine {
  const V0 = solveNodes(net, 0);
  const V1 = solveNodes(net, 1);
  const i0 = intoN2(net, V0);
  const i1 = intoN2(net, V1);
  const n1 = { S: V1.S - V0.S, N1: V1.N1 - V0.N1, N2: 1, GND: 0 } as Record<NodeId, number>;
  return { n0: V0, n1, a: i0, b: i0 - i1 };
}

/** Decide si la fuente entra en límite de corriente a la tensión u y devuelve la red del tramo. */
function netFor(w: F18World, t: number, u: number): Net {
  const net = buildNet(w, t);
  if (!net.src.on) return net;
  const V = solveNodes(net, net.cap ? u : null);
  const I = sourceCurrent(net, V);
  if (Math.abs(I) > w.params.supply.iLim) net.src.limitI = Math.sign(I) * w.params.supply.iLim;
  return net;
}

/** Integrales exactas ∫u dt y ∫u² dt sobre un tramo de duración h con u(t) = u∞ + (u₀ − u∞)e^{−t/τ} (o lineal si b = 0). */
function integrals(u0: number, a: number, b: number, C: number, h: number): { u1: number; I1: number; I2: number } {
  if (b * h < 1e-12 * C || !Number.isFinite(b) || b <= 0) {
    const k = a / C;
    const u1 = u0 + k * h;
    return { u1, I1: u0 * h + (k * h * h) / 2, I2: u0 * u0 * h + u0 * k * h * h + (k * k * h * h * h) / 3 };
  }
  const tau = C / b;
  const ui = a / b;
  const A0 = u0 - ui;
  const e1 = Math.exp(-h / tau);
  const E1 = tau * (1 - e1);
  const E2 = (tau / 2) * (1 - e1 * e1);
  return { u1: ui + A0 * e1, I1: ui * h + A0 * E1, I2: ui * ui * h + 2 * ui * A0 * E1 + A0 * A0 * E2 };
}

/** Avanza el circuito un tramo de duración h con la red fija: tensión del capacitor y libro de energía exactos. */
function advanceSegment(w: F18World, net: Net, h: number) {
  const L = w.energy;
  const cap = net.cap;
  if (!cap) {
    // Sin capacitor: red resistiva en régimen; la potencia de la fuente se disipa toda.
    const V = solveNodes(net, null);
    const I = sourceCurrent(net, V);
    const Pin = net.src.limitI !== null ? V.S * I : net.src.V * I;
    L.source += Pin * h;
    L.heat += Pin * h;
    return;
  }
  const c = w.caps[cap.id];
  const af = affineOf(net);
  const u0 = cap.s * c.v;
  const { u1, I1, I2 } = integrals(u0, af.a, af.b, cap.C, h);
  // Calor de cada elemento: g ∫ (p + q u)² dt.
  for (const e of net.els) {
    const p = af.n0[e.a] - af.n0[e.b];
    const q = af.n1[e.a] - af.n1[e.b];
    L.heat += e.g * (p * p * h + 2 * p * q * I1 + q * q * I2);
  }
  if (net.src.on) {
    const pS = af.n0.S;
    const qS = af.n1.S;
    if (net.src.limitI !== null) L.source += net.src.limitI * (pS * h + qS * I1);
    else {
      // I = (V − V_S)/r = α + β u: trabajo V∫I dt y calor r∫I² dt de la resistencia interna.
      const al = (net.src.V - pS) / net.src.r;
      const be = -qS / net.src.r;
      L.source += net.src.V * (al * h + be * I1);
      L.heat += net.src.r * (al * al * h + 2 * al * be * I1 + be * be * I2);
    }
  }
  c.v = cap.s * u1;
}

/** Nodos y corrientes en el instante actual (para lecturas en vivo y la escena). */
function solveLive(w: F18World) {
  const cid = w.slots.c;
  const u = cid ? (w.capReversed ? -1 : 1) * w.caps[cid].v : 0;
  const net = netFor(w, w.timeS, u);
  const V = solveNodes(net, net.cap ? u : null);
  const series = net.els.find((e) => e.tag === 'series');
  w.live = { vS: V.S, vN1: V.N1, vN2: V.N2, iS: sourceCurrent(net, V), iLoop: series ? series.g * (V.N1 - V.N2) : 0 };
  return { net, V };
}

/** Tensión verdadera de un nodo ahora (V). */
export function nodeVoltageF18(w: F18World, n: NodeId | TipAt): number {
  if (n === 'none' || n === 'GND') return 0;
  return w.live[n === 'S' ? 'vS' : n === 'N1' ? 'vN1' : 'vN2'];
}

/** τ verdadera del circuito armado con la fuente conectada (s), o NaN. */
export function trueTauF18(w: F18World): number {
  const cid = w.slots.c;
  if (!cid) return NaN;
  const net = buildNet(w, w.timeS);
  const af = affineOf(net);
  return af.b > 0 ? w.caps[cid].C / af.b : NaN;
}

/** Valor del resistor en serie y del capacitor enchufado (verdaderos). */
const trueRC = (w: F18World) => ({ R: w.slots.rs ? w.resistors[w.slots.rs].R : NaN, C: w.slots.c ? w.caps[w.slots.c].C : NaN });

// ─────────────────────────── Instrumentos ───────────────────────────

const PAIR: Record<ProbeAt, [NodeId, NodeId] | null> = { C: ['N2', 'GND'], R: ['N1', 'N2'], source: ['S', 'GND'], series: null, none: null };

/** Resistencia vista entre dos nodos con las fuentes anuladas y los capacitores abiertos (Ω); Infinity si no hay camino. */
function ohmsBetween(w: F18World, a: NodeId, b: NodeId): number {
  const net = buildNet(w, w.timeS);
  // El óhmetro inyecta 1 µA entre a y b; la fuente encendida queda como su resistencia interna y su tensión contamina.
  const els = net.els.filter((e) => !['voltmeter', 'probe'].includes(e.tag));
  if (net.src.on) els.push({ a: 'S', b: 'GND', g: 1 / net.src.r, tag: 'source' });
  const idx = new Map<NodeId, number>();
  const unk = (['S', 'N1', 'N2'] as NodeId[]).filter((n) => n !== b);
  if (b !== 'GND') unk.push('GND');
  unk.forEach((n, i) => idx.set(n, i));
  const k = unk.length;
  const A = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const rhs = new Array<number>(k).fill(0);
  for (let i = 0; i < k; i++) A[i][i] += 1e-15;
  for (const e of els) {
    const ia = idx.get(e.a);
    const ib = idx.get(e.b);
    if (ia !== undefined) A[ia][ia] += e.g;
    if (ib !== undefined) A[ib][ib] += e.g;
    if (ia !== undefined && ib !== undefined) {
      A[ia][ib] -= e.g;
      A[ib][ia] -= e.g;
    }
  }
  const ia = idx.get(a)!;
  rhs[ia] = 1e-6;
  for (let c = 0; c < k; c++) {
    let piv = c;
    for (let r = c + 1; r < k; r++) if (Math.abs(A[r][c]) > Math.abs(A[piv][c])) piv = r;
    [A[c], A[piv]] = [A[piv], A[c]];
    [rhs[c], rhs[piv]] = [rhs[piv], rhs[c]];
    for (let r = c + 1; r < k; r++) {
      const f = A[r][c] / A[c][c];
      if (!f) continue;
      for (let q = c; q < k; q++) A[r][q] -= f * A[c][q];
      rhs[r] -= f * rhs[c];
    }
  }
  const x = new Array<number>(k).fill(0);
  for (let r = k - 1; r >= 0; r--) {
    let s = rhs[r];
    for (let q = r + 1; q < k; q++) s -= A[r][q] * x[q];
    x[r] = s / A[r][r];
  }
  const R = x[ia] / 1e-6;
  return R > w.params.dmm.olOhm ? Infinity : R;
}

/** El circuito tiene la fuente aplicada (la fuente encendida y el conmutador en carga). */
export const poweredF18 = (w: F18World) => w.supply.on && w.sw.pos === 'charge';

/** Lo que muestra el multímetro (unidad del modo) y sus banderas, a partir del estado verdadero. */
export function meterDisplayF18(w: F18World): { v: number; unit: 'V' | 'µA' | 'kΩ' | ''; flags: string[] } {
  const m = w.meter;
  const p = w.params.dmm;
  const flags: string[] = [];
  if (m.mode === 'off') return { v: NaN, unit: '', flags: ['METER_OFF'] };
  if (m.probes === 'none') return { v: NaN, unit: m.mode === 'V' ? 'V' : m.mode === 'A' ? 'µA' : 'kΩ', flags: ['NO_PROBES'] };
  const pair = PAIR[m.probes];
  if (m.mode === 'V') {
    if (m.probes === 'series') {
      flags.push('SERIES_V');
      return { v: quantizeReading(w.live.iLoop * p.rV, p.vRes), unit: 'V', flags };
    }
    const v = nodeVoltageF18(w, pair![0]) - nodeVoltageF18(w, pair![1]);
    return { v: quantizeReading(v, p.vRes), unit: 'V', flags };
  }
  if (m.mode === 'A') {
    if (!m.fuseOk) return { v: 0, unit: 'µA', flags: ['FUSE'] };
    if (m.probes === 'series') return { v: quantizeReading(w.live.iLoop * 1e6, p.aRes * 1e6), unit: 'µA', flags };
    flags.push('SHORT');
    const v = nodeVoltageF18(w, pair![0]) - nodeVoltageF18(w, pair![1]);
    return { v: quantizeReading((v / p.rA) * 1e6, p.aRes * 1e6), unit: 'µA', flags };
  }
  // Óhmetro.
  if (m.probes === 'series') return { v: NaN, unit: 'kΩ', flags: ['OL'] };
  if (poweredF18(w)) flags.push('POWERED');
  const R = ohmsBetween(w, pair![0], pair![1]);
  if (!Number.isFinite(R)) return { v: NaN, unit: 'kΩ', flags: [...flags, 'OL'] };
  // Con la fuente aplicada la tensión del circuito se suma a la del óhmetro: la lectura sale contaminada.
  const bias = flags.includes('POWERED') ? (nodeVoltageF18(w, pair![0]) - nodeVoltageF18(w, pair![1])) / 1e-6 : 0;
  return { v: quantizeReading((R + bias) / 1000, p.ohmRes / 1000), unit: 'kΩ', flags };
}

/** Lo que muestra el electrómetro: carga (nC) y tensión (V) con sus banderas. */
export function electrometerDisplayF18(w: F18World): { q: number; v: number; flags: string[] } {
  const e = w.elec;
  const p = w.params.elec;
  if (!e.connected) return { q: NaN, v: NaN, flags: ['UNPLUGGED'] };
  const V = plateVoltageF18(w);
  const Cm = plateCapF18(w) + (p.cStray) + (e.refOn ? p.cRef : 0);
  const q = (Cm * V * e.scale + (e.zeroed ? 0 : e.offsetQ)) * 1e9;
  return { q: quantizeReading(q, p.qRes * 1e9), v: quantizeReading(V, p.vRes), flags: [] };
}

/** Lectura del vernier del carro (mm): caras internas o externas, con el cero del carro. */
export function vernierF18(w: F18World, faces: 'inner' | 'outer' = 'inner'): number {
  const p = w.params.plates;
  const d = w.plates.d + w.plates.zeroM + (faces === 'outer' ? 2 * p.thick : 0);
  return d * 1000;
}

export const recordingF18 = (w: F18World) => (w.recording !== null ? w.runs[w.recording] ?? null : null);

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F18Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F18Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'supplyPower', 'setSwitch', 'setGround', 'replacePart', 'placePart', 'dischargeKey', 'stopScope',
  'setMeterMode', 'placeProbes', 'replaceFuse', 'flipCap',
]);
/** Comandos que cambian la configuración del osciloscopio o de la fuente (F18-E32 si hay un registro en curso). */
const CONFIG = new Set<F18Command['type']>(['setTip', 'setGround', 'setVdiv', 'setTdiv', 'setTrigger', 'setSupplyV', 'setSupplyMode', 'setSupplyFreq']);

export function dispatchF18(w: F18World, cmd: F18Command): F18DispatchResult {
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
    markRun(w, 'CONFIG_CHANGED', 'E32', 'CONFIG_DURING_RUN', { cmd: cmd.type });
  }
  if (res.ok) {
    solveLive(w);
    afterChange(w);
  }
  return res;
}

const configSnap = (w: F18World) => {
  const s = w.scope;
  const u = w.supply;
  return `${s.ch1.tip}|${s.ch2.tip}|${s.ch1.vdiv}|${s.ch2.vdiv}|${s.tdiv}|${s.trigger}|${s.ground}|${u.mode}|${u.setV}|${u.freqHz}`;
};

/** Marca el registro en curso (una vez) y cuenta el error de técnica. */
function markRun(w: F18World, flag: string, code: string, event: string, params?: Record<string, number | string>) {
  const run = recordingF18(w);
  if (!run) return;
  if (!run.flags.includes(flag)) run.flags.push(flag);
  errF18(w, code, event, 'WARN', params);
}

/** Consecuencias inmediatas de una configuración (cortos, pinza de masa, tensión inversa). */
function afterChange(w: F18World) {
  // Pinza de masa en N2 con la fuente encendida: el capacitor queda en cortocircuito por la tierra del osciloscopio.
  if (w.scope.ground === 'N2' && w.supply.on && !w.safety.block) {
    errF18(w, 'E43', 'GROUND_LOOP', 'ALERT');
    w.safety.block = { code: 'GROUND_LOOP', since: w.timeS };
    bumpF18(w, 'groundLoop');
  }
  checkReverse(w);
}

/** Electrolítico al revés con más de la tensión inversa permitida: se daña (F18-E06, accidente). */
function checkReverse(w: F18World) {
  const cid = w.slots.c;
  if (!cid) return;
  const c = w.caps[cid];
  if (!c.polarized || c.damaged) return;
  if (c.v < -w.params.capReverseV) {
    c.damaged = true;
    errF18(w, 'E06', 'CAP_DAMAGED', 'CRITICAL', { v: r2(c.v) });
    bumpF18(w, 'damage');
    if (!w.safety.block) w.safety.block = { code: 'CAP_DAMAGED', since: w.timeS };
    markRun(w, 'POST_DAMAGE', 'E39', 'RUN_DAMAGED');
  }
}

function route(w: F18World, cmd: F18Command): F18DispatchResult {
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
    // A — protoboard y fuente
    case 'placePart':
      return placePart(w, String(cmd.id), cmd.slot ?? null, !!cmd.reversed);
    case 'flipCap':
      return flipCap(w);
    case 'touchCap':
      return touchCap(w, cmd.id ?? w.slots.c ?? '');
    case 'replacePart':
      return replacePart(w, String(cmd.id));
    case 'supplyPower':
      return supplyPower(w, !!cmd.on);
    case 'setSupplyV':
      w.supply.setV = r2(clamp(cmd.v, 0, p.supply.vMax));
      return { ok: true };
    case 'setSupplyMode':
      if (cmd.mode !== 'dc' && cmd.mode !== 'square') return { ok: false, code: 'UNKNOWN' };
      w.supply.mode = cmd.mode;
      w.supply.phaseT0 = w.timeS;
      emitF18(w, cmd.mode === 'dc' ? 'MODE_DC' : 'MODE_SQUARE', 'INFO');
      return { ok: true };
    case 'setSupplyFreq':
      w.supply.freqHz = Math.round(clamp(cmd.hz, p.supply.freqMin, p.supply.freqMax));
      return { ok: true };
    // D — conmutador y llave
    case 'setSwitch':
      return setSwitch(w, cmd.pos);
    case 'dischargeKey':
      return dischargeKey(w, !!cmd.on);
    // C — multímetro
    case 'setMeterMode':
      return setMeterMode(w, cmd.mode);
    case 'placeProbes':
      return placeProbes(w, cmd.at);
    case 'replaceFuse':
      if (w.meter.fuseOk) return { ok: false, code: 'FUSE_OK' };
      if (w.meter.mode !== 'off') return { ok: false, code: 'METER_ON' };
      w.meter.fuseOk = true;
      emitF18(w, 'FUSE_REPLACED', 'INFO');
      return { ok: true };
    case 'readMeter':
      return readMeter(w);
    // Osciloscopio
    case 'setTip':
      if (cmd.ch !== 'ch1' && cmd.ch !== 'ch2') return { ok: false, code: 'UNKNOWN' };
      if (!['none', 'S', 'N1', 'N2'].includes(cmd.at)) return { ok: false, code: 'UNKNOWN' };
      w.scope[cmd.ch].tip = cmd.at;
      if (cmd.ch === 'ch1') w.scope.lastCh1 = nodeVoltageF18(w, cmd.at);
      return { ok: true };
    case 'setGround':
      if (!['GND', 'N2', 'none'].includes(cmd.at)) return { ok: false, code: 'UNKNOWN' };
      w.scope.ground = cmd.at;
      if (cmd.at !== 'N2') rearmErrF18(w, 'E43');
      return { ok: true };
    case 'setVdiv': {
      if (cmd.ch !== 'ch1' && cmd.ch !== 'ch2') return { ok: false, code: 'UNKNOWN' };
      const v = p.scope.vdivs.find((x) => Math.abs(x - num(cmd.v)) < 1e-9);
      if (v === undefined) return { ok: false, code: 'BAD_SCALE' };
      w.scope[cmd.ch].vdiv = v;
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
    case 'armScope':
      return armScope(w);
    case 'stopScope':
      return stopScope(w);
    case 'readCursor':
      return readCursor(w, cmd.ch, num(cmd.tS, 0), cmd.run);
    case 'readCrossing':
      return readCrossing(w, cmd.ch, num(cmd.levelV, 0), cmd.run);
    // B / E — placas
    case 'setGap':
      return setGap(w, num(cmd.mm, vernierF18(w)));
    case 'lockCarriage':
      w.plates.locked = !!cmd.on;
      if (cmd.on) rearmErrF18(w, 'E28');
      emitF18(w, cmd.on ? 'CARRIAGE_LOCKED' : 'CARRIAGE_FREE', 'INFO');
      return { ok: true };
    case 'setTilt': {
      const t = clamp(cmd.deg, -tiltMax(w), tiltMax(w));
      changePlates(w, () => { w.plates.tiltDeg = Math.round(t * 10) / 10; });
      if (Math.abs(w.plates.tiltDeg) < 0.5) rearmErrF18(w, 'E26');
      return { ok: true };
    }
    case 'setSlab':
      return setSlab(w, clamp(cmd.f, 0, 1));
    case 'connectBattery':
      changePlates(w, () => { w.plates.battery = !!cmd.on; });
      emitF18(w, cmd.on ? 'BATTERY_ON' : 'BATTERY_OFF', 'INFO');
      return { ok: true };
    case 'placeFeeler':
      return placeFeeler(w, !!cmd.on);
    case 'zeroVernier':
      return zeroVernier(w);
    case 'readGap':
      return readGap(w, cmd.faces === 'outer' ? 'outer' : 'inner', num(cmd.viewDeg, 0));
    case 'connectElectrometer':
      w.elec.connected = !!cmd.on;
      w.elec.settleUntil = w.timeS + p.elec.settleS;
      return { ok: true };
    case 'zeroElectrometer':
      return zeroElectrometer(w);
    case 'placeRef':
      w.elec.refOn = !!cmd.on;
      w.elec.settleUntil = w.timeS + p.elec.settleS;
      return { ok: true };
    case 'calibrateElectrometer':
      return calibrateElectrometer(w);
    case 'readElectrometer':
      return readElectrometer(w, cmd.qty === 'V' ? 'V' : 'Q');
    case 'groundPlates':
      if (w.plates.battery) return { ok: false, code: 'BATTERY_CONNECTED' };
      changePlates(w, () => undefined);
      w.plateEnergy.heat += plateEnergyOf(plateCapF18(w), w.plates.Q);
      w.plates.Q = 0;
      emitF18(w, 'PLATES_GROUNDED', 'INFO');
      return { ok: true };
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

function startWork(w: F18World): F18DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      const [ev, code] = PPE_ERR[k];
      bumpF18(w, `err:${ev}`);
      emitF18(w, code, 'WARN');
    }
    return { ok: false, code: 'PPE' };
  }
  w.ppe = true;
  emitF18(w, 'WORK_STARTED', 'INFO');
  return { ok: true };
}

function inspect(w: F18World, target: string): F18DispatchResult {
  if (!w.objects[target]) return { ok: false, code: 'UNKNOWN' };
  w.evidence[`inspected:${target}`] = 1;
  const o = w.objects[target];
  const p = w.params;
  let params: Record<string, string | number> = {};
  if (o.kind === 'resistor' || o.kind === 'jumper') params = { nominal: o.kind === 'jumper' ? '0' : `${r3(w.resistors[target].nominal / 1000)} kΩ`, tol: `${Math.round(p.tolR * 100)} %` };
  if (o.kind === 'capacitor') {
    const c = w.caps[target];
    params = { nominal: c.nominal >= 1e-6 ? `${r3(c.nominal * 1e6)} µF` : `${r3(c.nominal * 1e9)} nF`, tol: `${Math.round((c.polarized ? p.tolC : p.tolCn) * 100)} %`, vmax: c.polarized ? `${p.capVmax} V` : '50 V', pol: c.polarized ? 'sí' : 'no' };
  }
  emitF18(w, `INSPECT_${o.kind.toUpperCase()}`, 'INFO', params);
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

function setPose(w: F18World, id: string, pose: Pose, support?: string): F18DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'UNKNOWN' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (support !== undefined && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'UNKNOWN' };
  o.pose = { x: num(pose?.x, o.pose.x), y: num(pose?.y, o.pose.y), z: num(pose?.z, o.pose.z), rotationRad: num(pose?.rotationRad, 0) };
  if (support !== undefined) o.support = support;
  return { ok: true };
}

/** Hay energía peligrosa en el puesto: fuente encendida o capacitor cargado. */
const capCharged = (w: F18World, id: string) => Math.abs(w.caps[id]?.v ?? 0) > 0.5;

function unsafe(w: F18World, what: string): F18DispatchResult {
  errF18(w, 'E40', 'UNSAFE_DISMANTLE', 'ALERT', { what });
  return { ok: false, code: 'UNSAFE' };
}

// ─────────────────────────── Protoboard ───────────────────────────

const SLOT_KIND: Record<SlotId, 'R' | 'C'> = { rs: 'R', rp: 'R', c: 'C' };

function placePart(w: F18World, id: string, slot: SlotId | null, reversed: boolean): F18DispatchResult {
  const isR = id in w.resistors;
  const isC = id in w.caps;
  if (!isR && !isC) return { ok: false, code: 'UNKNOWN' };
  if (slot !== null && !(slot in SLOT_KIND)) return { ok: false, code: 'UNKNOWN' };
  if (slot && SLOT_KIND[slot] !== (isC ? 'C' : 'R')) return { ok: false, code: 'WRONG_SLOT' };
  const from = (Object.keys(w.slots) as SlotId[]).find((s) => w.slots[s] === id) ?? null;
  if (slot && w.slots[slot] && w.slots[slot] !== id) return { ok: false, code: 'SLOT_TAKEN' };
  // Sacar un capacitor cargado o con la fuente aplicada no es un estado seguro (F18-E40).
  if (isC && from === 'c' && slot !== 'c' && (capCharged(w, id) || poweredF18(w))) return unsafe(w, id);
  if (from) w.slots[from] = null;
  if (slot) w.slots[slot] = id;
  if (isC && slot === 'c') w.capReversed = reversed;
  w.objects[id].support = slot ? 'board01' : 'bench';
  // Cambiar el resistor en serie con el circuito energizado o durante un registro (F18-E07).
  if (isR && (slot === 'rs' || from === 'rs') && (poweredF18(w) || recordingF18(w))) {
    errF18(w, 'E07', 'R_SWAPPED_LIVE', 'WARN');
    const run = recordingF18(w);
    if (run && !run.flags.includes('R_CHANGED')) run.flags.push('R_CHANGED');
  }
  // Resistor (o puente) en paralelo con el capacitor (F18-E01).
  if (isR && slot === 'rp') errF18(w, 'E01', 'BRIDGED_CAP', 'WARN');
  if (isR && from === 'rp') rearmErrF18(w, 'E01');
  // Puente en serie: sin resistor que limite la corriente (F18-E02 al energizar).
  emitF18(w, slot ? 'PART_PLACED' : 'PART_REMOVED', 'INFO', { id, slot: slot ?? '—' });
  w.configVersion++;
  if (w.recording !== null && isC) markRun(w, 'C_CHANGED', 'E07', 'R_SWAPPED_LIVE');
  return { ok: true };
}

function flipCap(w: F18World): F18DispatchResult {
  const id = w.slots.c;
  if (!id) return { ok: false, code: 'NO_CAP' };
  if (capCharged(w, id) || poweredF18(w)) return unsafe(w, id);
  w.capReversed = !w.capReversed;
  emitF18(w, w.capReversed ? 'CAP_REVERSED' : 'CAP_FORWARD', w.capReversed && w.caps[id].polarized ? 'WARN' : 'INFO');
  w.configVersion++;
  return { ok: true };
}

/** Tocar los terminales del capacitor con los dedos (F18-E05): con tensión peligrosa la seguridad lo impide. */
function touchCap(w: F18World, id: string): F18DispatchResult {
  const c = w.caps[id];
  if (!c) return { ok: false, code: 'UNKNOWN' };
  if (Math.abs(c.v) > TOUCH_V || (w.slots.c === id && poweredF18(w))) {
    errF18(w, 'E05', 'TOUCH_BLOCKED', 'ALERT', { v: r2(Math.abs(c.v)) });
    return { ok: false, code: 'CHARGED_CAP' };
  }
  // Por debajo de la tensión peligrosa, los dedos (≈ 100 kΩ) lo descargan del todo.
  w.energy.heat += 0.5 * c.C * c.v * c.v;
  c.v = 0;
  return { ok: true };
}

function replacePart(w: F18World, id: string): F18DispatchResult {
  const c = w.caps[id];
  if (!c) return { ok: false, code: 'UNKNOWN' };
  if (!c.damaged) return { ok: false, code: 'NOT_DAMAGED' };
  if (w.supply.on) return { ok: false, code: 'SUPPLY_ON' };
  // El repuesto llega descargado; la energía que tuviera el dañado se cuenta como calor (se descarta).
  w.energy.heat += 0.5 * c.C * c.v * c.v;
  c.v = 0;
  c.damaged = false;
  c.leakR = w.params.scientificMode === 'REALISTIC' ? w.params.capLeakR : 1e15;
  if (w.slots.c === id) w.capReversed = false;
  emitF18(w, 'PART_REPLACED', 'INFO', { id });
  w.configVersion++;
  return { ok: true };
}

function supplyPower(w: F18World, on: boolean): F18DispatchResult {
  w.supply.on = on;
  w.supply.phaseT0 = w.timeS;
  emitF18(w, on ? 'SUPPLY_ON' : 'SUPPLY_OFF', 'INFO');
  if (!on) rearmErrF18(w, 'E02');
  return { ok: true };
}

function setSwitch(w: F18World, pos: string): F18DispatchResult {
  if (pos !== 'charge' && pos !== 'open' && pos !== 'discharge') return { ok: false, code: 'UNKNOWN' };
  if (w.sw.pos === pos) return { ok: true };
  w.sw.pos = pos;
  w.sw.changedT = w.timeS;
  emitF18(w, pos === 'charge' ? 'SWITCH_CHARGE' : pos === 'discharge' ? 'SWITCH_DISCHARGE' : 'SWITCH_OPEN', 'INFO');
  // Ensayo de carga con carga residual del anterior (F18-E15).
  const cid = w.slots.c;
  if (pos === 'charge' && cid && w.supply.on && w.supply.mode === 'dc') {
    const v = Math.abs(w.caps[cid].v);
    if (v > DISCHARGED_V + 0.02 * w.supply.setV) {
      errF18(w, 'E15', 'RESIDUAL_CHARGE', 'WARN', { v: r2(v) });
      w.evidence.residualAt = w.timeS + 1e-6;
    } else rearmErrF18(w, 'E15');
  }
  if (pos === 'charge' && w.sw.key && w.supply.on) keyWhileCharging(w);
  return { ok: true };
}

function keyWhileCharging(w: F18World) {
  errF18(w, 'E19', 'KEY_WHILE_CHARGING', 'WARN');
  const run = recordingF18(w);
  if (run && !run.flags.includes('DIVIDER')) run.flags.push('DIVIDER');
}

function dischargeKey(w: F18World, on: boolean): F18DispatchResult {
  w.sw.key = on;
  emitF18(w, on ? 'KEY_DOWN' : 'KEY_UP', 'INFO');
  if (on && poweredF18(w)) keyWhileCharging(w);
  if (!on) rearmErrF18(w, 'E19');
  return { ok: true };
}

// ─────────────────────────── Multímetro ───────────────────────────

function meterChecks(w: F18World) {
  const m = w.meter;
  // Voltímetro en serie: el lazo queda abierto por sus 10 MΩ (F18-E03).
  if (m.mode === 'V' && m.probes === 'series') errF18(w, 'E03', 'VOLTMETER_SERIES', 'WARN');
  else rearmErrF18(w, 'E03');
  // Amperímetro en paralelo: cortocircuito protegido (F18-E04).
  if (m.mode === 'A' && ['C', 'R', 'source'].includes(m.probes)) {
    errF18(w, 'E04', 'AMMETER_PARALLEL', 'ALERT');
    const pair = PAIR[m.probes]!;
    const dv = Math.abs(nodeVoltageF18(w, pair[0]) - nodeVoltageF18(w, pair[1]));
    const cid = w.slots.c;
    const vc = cid && m.probes === 'C' ? Math.abs(w.caps[cid].v) : 0;
    if (m.fuseOk && Math.max(dv, vc) / w.params.dmm.rA > w.params.dmm.fuseA) {
      m.fuseOk = false;
      bumpF18(w, 'fuse');
      emitF18(w, 'FUSE_BLOWN', 'ALERT');
    }
  } else rearmErrF18(w, 'E04');
  m.settleUntil = w.timeS + w.params.dmm.settleS;
}

function setMeterMode(w: F18World, mode: MeterMode): F18DispatchResult {
  if (!['off', 'V', 'A', 'ohm'].includes(mode)) return { ok: false, code: 'UNKNOWN' };
  w.meter.mode = mode;
  meterChecks(w);
  return { ok: true };
}

function placeProbes(w: F18World, at: ProbeAt): F18DispatchResult {
  if (!['none', 'C', 'R', 'series', 'source'].includes(at)) return { ok: false, code: 'UNKNOWN' };
  w.meter.probes = at;
  w.objects.probes01.support = at === 'none' ? 'bench' : 'board01';
  meterChecks(w);
  w.configVersion++;
  return { ok: true };
}

// ─────────────────────────── Placas, vernier y electrómetro ───────────────────────────

function setGap(w: F18World, mm: number): F18DispatchResult {
  const p = w.params.plates;
  // El tornillo mueve la escala: la separación verdadera es la escala menos el cero del carro.
  const want = mm / 1000 - w.plates.zeroM;
  const stop = gapStop(w);
  let d = clamp(want, stop, p.dMax);
  if (want < stop - 1e-6 && !w.plates.feeler) {
    // Tope geométrico: la placa no atraviesa la lámina ni a la otra placa (F18-E13). Contra la galga el tornillo tiene
    // embrague: cerrar sobre ella es justamente cómo se ajusta el cero, no un error.
    errF18(w, 'E13', 'GAP_STOP', 'WARN', { mm: r2(stop * 1000) });
    d = stop;
  } else rearmErrF18(w, 'E13');
  // Con la placa girada, la separación mínima la impone el borde que se acerca.
  const tm = tiltMax(w, d);
  changePlates(w, () => {
    w.plates.d = Math.round(d * 1e7) / 1e7;
    if (Math.abs(w.plates.tiltDeg) > tm) w.plates.tiltDeg = Math.sign(w.plates.tiltDeg) * Math.floor(tm * 10) / 10;
  });
  return { ok: true };
}

function setSlab(w: F18World, f: number): F18DispatchResult {
  const p = w.params.plates;
  if (f > 0 && w.plates.feeler) return { ok: false, code: 'FEELER_IN' };
  if (f > 0 && w.plates.d < p.slabT - 1e-7) {
    errF18(w, 'E13', 'GAP_STOP', 'WARN', { mm: r2(p.slabT * 1000) });
    return { ok: false, code: 'SLAB_BLOCKED' };
  }
  changePlates(w, () => { w.plates.slabF = Math.round(f * 1000) / 1000; });
  if (w.plates.slabF <= 0.02 || w.plates.slabF >= 0.98) rearmErrF18(w, 'E12');
  return { ok: true };
}

function placeFeeler(w: F18World, on: boolean): F18DispatchResult {
  const p = w.params.plates;
  if (on) {
    if (w.plates.slabF > 0) return { ok: false, code: 'SLAB_IN' };
    if (w.plates.d < p.feeler - 1e-7) return { ok: false, code: 'GAP_TOO_SMALL' };
  }
  changePlates(w, () => { w.plates.feeler = on; });
  w.objects.feeler01.support = on ? 'plates01' : 'bench';
  if (!on) rearmErrF18(w, 'E25');
  return { ok: true };
}

/** Cero del vernier: con la galga apretada entre las placas, la escala se ajusta a 4,00 mm. */
function zeroVernier(w: F18World): F18DispatchResult {
  const p = w.params.plates;
  if (!w.plates.feeler || Math.abs(w.plates.d - p.feeler) > 1e-6) return { ok: false, code: 'NEED_FEELER' };
  w.plates.zeroM = 0;
  w.plates.zeroed = true;
  rearmErrF18(w, 'E21');
  flagF18(w, 'vernierZeroed');
  emitF18(w, 'VERNIER_ZEROED', 'INFO');
  return { ok: true };
}

function zeroElectrometer(w: F18World): F18DispatchResult {
  if (!w.elec.connected) return { ok: false, code: 'UNPLUGGED' };
  if (Math.abs(w.plates.Q) > 1e-13 || w.plates.battery) return { ok: false, code: 'PLATES_CHARGED' };
  const bad = w.timeS < w.elec.settleUntil;
  w.elec.zeroed = !bad;
  if (!bad) {
    w.elec.offsetQ = 0;
    rearmErrF18(w, 'E21');
    flagF18(w, 'elecZeroed');
  }
  emitF18(w, bad ? 'ZEROED_UNSTABLE' : 'ELEC_ZEROED', bad ? 'WARN' : 'INFO');
  return { ok: true };
}

/** Calibración de la escala de carga con el capacitor patrón de 100 pF cargado por la batería. */
function calibrateElectrometer(w: F18World): F18DispatchResult {
  if (!w.elec.connected) return { ok: false, code: 'UNPLUGGED' };
  if (!w.elec.refOn) return { ok: false, code: 'NEED_REF' };
  if (!w.elec.zeroed) return { ok: false, code: 'NEED_ZERO' };
  w.elec.scale = 1;
  w.elec.calibrated = true;
  rearmErrF18(w, 'E27');
  flagF18(w, 'elecCalibrated');
  emitF18(w, 'ELEC_CALIBRATED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── Cierre ───────────────────────────

function closeStation(w: F18World): F18DispatchResult {
  if (w.recording !== null) stopScope(w);
  const charged = Object.keys(w.caps).filter((id) => capCharged(w, id));
  if (w.supply.on || charged.length || w.plates.battery || Math.abs(plateVoltageF18(w)) > 0.5) return unsafe(w, w.supply.on ? 'supply01' : charged[0] ?? 'plates01');
  if (w.safety.block) return { ok: false, code: 'BLOCKED' };
  w.evidence.stationClosed = Math.max(0.01, w.timeS);
  emitF18(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F18World): F18DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (b.code === 'GROUND_LOOP' && w.scope.ground === 'N2') return { ok: false, code: 'GROUND_STILL_N2' };
  if (b.code === 'CAP_DAMAGED') {
    const cid = w.slots.c;
    if (cid && w.caps[cid].damaged) return { ok: false, code: 'CAP_STILL_DAMAGED' };
  }
  w.safety.block = null;
  emitF18(w, 'BLOCK_CLEARED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── Osciloscopio ───────────────────────────

/** Montaje actual (o el del registro). */
export function setupOfF18(w: F18World, run?: ScopeRun): F18Setup {
  if (run) return run.setup;
  const { R, C } = trueRC(w);
  return {
    rs: w.slots.rs, rp: w.slots.rp, cap: w.slots.c, capReversed: w.capReversed, switchPos: w.sw.pos, key: w.sw.key,
    supplyOn: w.supply.on, supplyMode: w.supply.mode, supplyV: w.supply.setV, freqHz: w.supply.freqHz,
    d: sig(w.plates.d), slabF: w.plates.slabF, battery: w.plates.battery, tiltDeg: w.plates.tiltDeg, feeler: w.plates.feeler, refOn: w.elec.refOn, run: 0,
    trueR: Number.isFinite(R) ? sig(R) : 0, trueC: Number.isFinite(C) ? sig(C) : 0, trueTau: sig(num(trueTauF18(w))), trueCp: sig(plateCapF18(w)),
  };
}

const rateOf = (w: F18World, tdiv = w.scope.tdiv) => w.params.scope.ptsPerDiv / tdiv;

/** Tensión que ve un canal con las tensiones de nodo dadas (V), respecto de la pinza de masa. */
function channelVolt(w: F18World, tip: TipAt, V: Record<NodeId, number>): number {
  if (tip === 'none' || w.scope.ground === 'none') return 0;
  return V[tip] - (w.scope.ground === 'N2' ? V.N2 : 0);
}

function newRun(w: F18World, t: number, triggered: boolean): ScopeRun {
  const id = (w.runOrder[w.runOrder.length - 1] ?? 0) + 1;
  const s = w.scope;
  const p = w.params.scope;
  const rate = rateOf(w);
  const setup = { ...setupOfF18(w), run: id };
  const flags: string[] = [];
  for (const ch of ['ch1', 'ch2'] as const) if (s[ch].tip === 'none' || s.ground === 'none') flags.push(`${ch}:UNPLUGGED`);
  if (!triggered) flags.push('NO_TRIGGER');
  const tau = setup.trueTau;
  if (tau > 0) {
    if (tau * rate < 10) flags.push('LOW_RATE');
    if (p.divsT * s.tdiv < 3 * tau) flags.push('SHORT_WINDOW');
  }
  if (w.slots.rp) flags.push('BRIDGED');
  if (w.sw.key && poweredF18(w)) flags.push('DIVIDER');
  const cid = w.slots.c;
  if (cid && w.caps[cid].damaged) flags.push('POST_DAMAGE');
  if (triggered && s.trigger === 'rise' && cid && w.supply.mode === 'dc' && Math.abs(w.caps[cid].v) > DISCHARGED_V + 0.02 * w.supply.setV) flags.push('RESIDUAL');
  w.trial++;
  const run: ScopeRun = {
    id, t0: t, tEnd: t, tdiv: s.tdiv, rateHz: rate, nPlanned: p.divsT * p.ptsPerDiv + 1, triggered, trigger: s.trigger,
    tips: { ch1: s.ch1.tip, ch2: s.ch2.tip }, vdiv: { ch1: s.ch1.vdiv, ch2: s.ch2.vdiv },
    ch: { ch1: [], ch2: [] },
    lsb: { ch1: (s.ch1.vdiv * p.divsV) / 1024, ch2: (s.ch2.vdiv * p.divsV) / 1024 },
    flags, trial: w.trial, setup, done: false,
  };
  w.runs[id] = run;
  w.runOrder.push(id);
  while (w.runOrder.length > MAX_RUNS) delete w.runs[w.runOrder.shift() as number];
  w.recording = id;
  s.armed = false;
  return run;
}

function armScope(w: F18World): F18DispatchResult {
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (w.scope.trigger === 'off') {
    const run = newRun(w, w.timeS, false);
    emitF18(w, 'SCOPE_RUNNING', 'INFO', { run: run.id });
    return { ok: true, value: run.id };
  }
  w.scope.armed = true;
  w.scope.lastCh1 = channelVolt(w, w.scope.ch1.tip, { S: w.live.vS, N1: w.live.vN1, N2: w.live.vN2, GND: 0 });
  emitF18(w, 'SCOPE_ARMED', 'INFO');
  return { ok: true };
}

function stopScope(w: F18World): F18DispatchResult {
  w.scope.armed = false;
  const run = recordingF18(w);
  if (!run) return { ok: true };
  finishRun(w, run);
  return { ok: true, value: run.id };
}

function finishRun(w: F18World, run: ScopeRun) {
  run.done = true;
  run.tEnd = w.timeS;
  w.recording = null;
  emitF18(w, 'SCOPE_STOPPED', 'INFO', { run: run.id, n: run.ch.ch1.length });
}

/** Guarda una muestra de un canal en cuentas del conversor, con su recorte. */
function pushSample(w: F18World, run: ScopeRun, ch: 'ch1' | 'ch2', v: number) {
  const p = w.params;
  const range = (run.vdiv[ch] * p.scope.divsV) / 2;
  let x = v;
  if (p.scientificMode === 'REALISTIC') x += gaussF18(w) * (0.003 + 0.5 * run.lsb[ch]) * p.noiseFactor;
  if (Math.abs(x) > range) {
    x = Math.sign(x) * range;
    const f = `${ch}:CLIPPED`;
    if (!run.flags.includes(f)) run.flags.push(f);
  }
  run.ch[ch].push(Math.round(x / run.lsb[ch]));
}

/** Señal de un canal (V) con sus instantes (s, desde t = 0 del registro). */
export function channelF18(run: ScopeRun, ch: 'ch1' | 'ch2'): { t: number[]; x: number[] } {
  const a = run.ch[ch] ?? [];
  return { t: a.map((_, k) => k / run.rateHz), x: a.map((v) => v * run.lsb[ch]) };
}

/** Primer cruce del nivel en un canal (s desde t = 0), interpolado entre muestras; NaN si no cruza. */
export function crossingF18(run: ScopeRun, ch: 'ch1' | 'ch2', level: number): number {
  const { t, x } = channelF18(run, ch);
  for (let k = 1; k < x.length; k++) {
    const a = x[k - 1] - level;
    const b = x[k] - level;
    if (a === 0) return t[k - 1];
    if (a * b < 0 || b === 0) return t[k - 1] + (t[k] - t[k - 1]) * (a / (a - b));
  }
  return NaN;
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF18['kind'], string> = { volt: 'V', amp: 'I', ohm: 'R', trace: 'v', crossing: 't', gap: 'd', charge: 'q', potential: 'u' };

function addReading(w: F18World, r: Omit<ReadingF18, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number; trial?: number }): ReadingF18 {
  const n = w.readingOrder.length + 1;
  const { trial, ...rest } = r;
  const reading: ReadingF18 = { ...rest, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${trial ?? w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (!Number.isFinite(reading.uncertainty)) reading.uncertainty = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const FLAG_ERR: Record<string, [string, string]> = {
  BRIDGED: ['E01', 'BRIDGED_CAP'],
  CURRENT_LIMIT: ['E02', 'CURRENT_LIMIT'],
  SERIES_V: ['E03', 'VOLTMETER_SERIES'],
  SHORT: ['E04', 'AMMETER_PARALLEL'],
  R_CHANGED: ['E07', 'R_SWAPPED_LIVE'],
  C_CHANGED: ['E07', 'R_SWAPPED_LIVE'],
  TRANSIENT: ['E08', 'METER_TRANSIENT'],
  PARTIAL: ['E12', 'SLAB_PARTIAL'],
  OUTER: ['E14', 'OUTER_FACES'],
  RESIDUAL: ['E15', 'RESIDUAL_CHARGE'],
  EDGE: ['E17', 'EDGE_EFFECT'],
  POWERED: ['E18', 'OHM_POWERED'],
  DIVIDER: ['E19', 'KEY_WHILE_CHARGING'],
  NO_ZERO: ['E21', 'NOT_ZEROED'],
  CLIPPED: ['E22', 'SCOPE_CLIPPED'],
  UNPLUGGED: ['E23', 'NO_SIGNAL'],
  LOW_RATE: ['E24', 'LOW_RATE'],
  OBSTRUCTED: ['E25', 'FEELER_LEFT'],
  CREF: ['E25', 'FEELER_LEFT'],
  TILTED: ['E26', 'PLATES_TILTED'],
  UNCALIBRATED: ['E27', 'ELEC_UNCALIBRATED'],
  DRIFT: ['E28', 'CARRIAGE_DRIFT'],
  PARALLAX: ['E29', 'VERNIER_PARALLAX'],
  UNSTABLE: ['E30', 'READ_BEFORE_STABLE'],
  CONFIG_CHANGED: ['E32', 'CONFIG_DURING_RUN'],
  POST_DAMAGE: ['E39', 'RUN_DAMAGED'],
  SHORT_WINDOW: ['E41', 'BAD_WINDOW'],
  NO_TRIGGER: ['E41', 'BAD_WINDOW'],
  NOT_CAPACITOR: ['E42', 'NOT_CAPACITOR'],
};
export const FLAG_ERR_F18 = FLAG_ERR;

const raiseFlags = (w: F18World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF18(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF18(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

const KIND_OF: Record<Exclude<MeterMode, 'off'>, ReadingF18['kind']> = { V: 'volt', A: 'amp', ohm: 'ohm' };

function readMeter(w: F18World): F18DispatchResult {
  const m = w.meter;
  const p = w.params;
  if (m.mode === 'off') return { ok: false, code: 'METER_OFF' };
  if (m.probes === 'none') return { ok: false, code: 'NO_PROBES' };
  const d = meterDisplayF18(w);
  const qf = d.flags.filter((f) => f !== 'OL');
  if (w.timeS < m.settleUntil) qf.push('UNSTABLE');
  const cid = w.slots.c;
  if (m.mode === 'V' && cid && (m.probes === 'C' || m.probes === 'R') && (Math.abs(w.live.iLoop) * 1) / w.caps[cid].C > 0.01) qf.push('TRANSIENT');
  raiseFlags(w, qf, 'dmm01');
  const pair = PAIR[m.probes];
  const kind = KIND_OF[m.mode];
  const res = m.mode === 'V' ? p.dmm.vRes : m.mode === 'A' ? p.dmm.aRes * 1e6 : p.dmm.ohmRes / 1000;
  let trueValue = 0;
  if (m.mode === 'V') trueValue = pair ? nodeVoltageF18(w, pair[0]) - nodeVoltageF18(w, pair[1]) : 0;
  else if (m.mode === 'A') trueValue = w.live.iLoop * 1e6;
  else if (m.probes === 'R' && w.slots.rs) trueValue = w.resistors[w.slots.rs].R / 1000;
  const u = m.mode === 'V' ? Math.max(p.uB.volt, res / Math.sqrt(3)) : m.mode === 'A' ? Math.max(p.uB.amp, res / Math.sqrt(3)) : Math.abs(d.v) * p.uB.ohmRel + res / Math.sqrt(3);
  const r = addReading(w, {
    kind, instrumentId: 'dmm01', value: d.v, unit: d.unit === '' ? 'V' : d.unit, resolution: res, uncertainty: sig(u, 4), sourceObjectIds: ['dmm01', 'probes01'],
    qualityFlags: [...qf, ...(d.flags.includes('OL') ? ['OL'] : [])], trueValue: sig(trueValue), target: m.probes, aux: null, setup: setupOfF18(w),
  });
  emitF18(w, 'METER_READ', warnIf(qf), { v: d.v, unit: d.unit });
  return { ok: true, id: r.id, value: d.v };
}

const runFor = (w: F18World, runId?: number) => {
  const id = runId ?? w.runOrder[w.runOrder.length - 1];
  return id !== undefined ? w.runs[id] : undefined;
};

const CURSOR_FLAGS = ['CLIPPED', 'UNPLUGGED', 'CONFIG_CHANGED', 'R_CHANGED', 'C_CHANGED', 'POST_DAMAGE', 'DIVIDER', 'BRIDGED', 'RESIDUAL', 'CURRENT_LIMIT'];
const CROSS_FLAGS = [...CURSOR_FLAGS, 'LOW_RATE', 'SHORT_WINDOW', 'NO_TRIGGER', 'NOT_CAPACITOR'];

function runFlags(run: ScopeRun, ch: 'ch1' | 'ch2', relevant: string[]): string[] {
  const all = [...run.flags.filter((f) => !f.includes(':')), ...run.flags.filter((f) => f.startsWith(`${ch}:`)).map((f) => f.slice(4))];
  if (run.tips[ch] !== 'N2') all.push('NOT_CAPACITOR');
  return [...new Set(all.filter((f) => relevant.includes(f)))];
}

function scopeRead(w: F18World, ch: string, runId: number | undefined): ScopeRun | F18DispatchResult {
  if (ch !== 'ch1' && ch !== 'ch2') return { ok: false, code: 'UNKNOWN' };
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.ch[ch].length < 2) return { ok: false, code: 'NO_DATA' };
  return run;
}

function readCursor(w: F18World, ch: 'ch1' | 'ch2', tS: number, runId?: number): F18DispatchResult {
  const got = scopeRead(w, ch, runId);
  if (!('id' in got) || !('ch' in got)) return got as F18DispatchResult;
  const run = got;
  const n = run.ch[ch].length;
  const k = Math.max(0, Math.min(n - 1, Math.round(tS * run.rateHz)));
  const qf = runFlags(run, ch, CURSOR_FLAGS);
  raiseFlags(w, qf, 'scope01');
  const value = sig(run.ch[ch][k] * run.lsb[ch], 6);
  const tk = sig(k / run.rateHz, 6);
  const r = addReading(w, {
    kind: 'trace', instrumentId: 'scope01', value, unit: 'V', resolution: run.lsb[ch], uncertainty: sig(Math.max(w.params.uB.volt, run.lsb[ch] / Math.sqrt(3)) + 0.02 * run.vdiv[ch], 4),
    sourceObjectIds: ['scope01', ch === 'ch1' ? 'ch1p' : 'ch2p'], qualityFlags: qf, trueValue: value, channel: ch, target: run.tips[ch], aux: tk, run: run.id, setup: setupOfF18(w, run), trial: run.trial,
  });
  emitF18(w, 'CURSOR_READ', warnIf(qf), { v: value, s: tk });
  return { ok: true, id: r.id, value };
}

function readCrossing(w: F18World, ch: 'ch1' | 'ch2', level: number, runId?: number): F18DispatchResult {
  const got = scopeRead(w, ch, runId);
  if (!('id' in got) || !('ch' in got)) return got as F18DispatchResult;
  const run = got;
  const tc = crossingF18(run, ch, level);
  if (!Number.isFinite(tc)) return { ok: false, code: 'NO_CROSSING' };
  const qf = runFlags(run, ch, CROSS_FLAGS);
  raiseFlags(w, qf, 'scope01');
  const res = 1 / run.rateHz;
  const value = sig(quantizeReading(tc, res / 10), 6);
  const r = addReading(w, {
    kind: 'crossing', instrumentId: 'scope01', value, unit: 's', resolution: res, uncertainty: sig(res / Math.sqrt(6) + 0.01 * value, 4),
    sourceObjectIds: ['scope01', ch === 'ch1' ? 'ch1p' : 'ch2p'], qualityFlags: qf, trueValue: value, channel: ch, target: run.tips[ch], aux: r3(level), run: run.id, setup: setupOfF18(w, run), trial: run.trial,
  });
  emitF18(w, 'CROSSING_READ', warnIf(qf), { s: value, v: r3(level) });
  return { ok: true, id: r.id, value };
}

/** Banderas comunes de las placas al leer. */
function plateFlags(w: F18World): string[] {
  const qf: string[] = [];
  const pl = w.plates;
  if (Math.abs(pl.tiltDeg) >= 1) qf.push('TILTED');
  if (!pl.locked) qf.push('DRIFT');
  if (pl.slabF > 0.02 && pl.slabF < 0.98) qf.push('PARTIAL');
  if (pl.feeler) qf.push('OBSTRUCTED');
  return qf;
}

function readGap(w: F18World, faces: 'inner' | 'outer', viewDeg: number): F18DispatchResult {
  const p = w.params.plates;
  const qf = plateFlags(w).filter((f) => f !== 'OBSTRUCTED' && f !== 'PARTIAL');
  if (faces === 'outer') qf.push('OUTER');
  if (!w.plates.zeroed) qf.push('NO_ZERO');
  const par = Math.abs(viewDeg) > 10 ? Math.sign(viewDeg) * Math.min(0.2, Math.abs(viewDeg) * 0.004) : 0;
  if (par) qf.push('PARALLAX');
  raiseFlags(w, qf, 'vernier01');
  const value = sig(quantizeReading(vernierF18(w, faces) + par, p.vernierResMm), 6);
  const r = addReading(w, {
    kind: 'gap', instrumentId: 'vernier01', value, unit: 'mm', resolution: p.vernierResMm, uncertainty: sig(Math.max(w.params.uB.gapMm, p.vernierResMm / Math.sqrt(3)), 4),
    sourceObjectIds: ['plates01'], qualityFlags: qf, trueValue: sig(w.plates.d * 1000), target: faces, aux: r2(viewDeg), setup: setupOfF18(w),
  });
  emitF18(w, 'GAP_READ', warnIf(qf), { mm: value });
  return { ok: true, id: r.id, value };
}

function readElectrometer(w: F18World, qty: 'Q' | 'V'): F18DispatchResult {
  const e = w.elec;
  const p = w.params;
  const d = electrometerDisplayF18(w);
  const qf = [...d.flags, ...plateFlags(w)];
  if (e.connected) {
    if (!e.zeroed) qf.push('NO_ZERO');
    if (qty === 'Q' && !e.calibrated) qf.push('UNCALIBRATED');
    if (e.refOn) qf.push('CREF');
    if (w.plates.d > 0.008 + 1e-7) qf.push('EDGE');
    if (w.timeS < e.settleUntil) qf.push('UNSTABLE');
  }
  raiseFlags(w, qf, 'elec01');
  const value = qty === 'Q' ? d.q : d.v;
  const res = qty === 'Q' ? p.elec.qRes * 1e9 : p.elec.vRes;
  const trueValue = qty === 'Q' ? w.plates.Q * 1e9 : plateVoltageF18(w);
  const u = qty === 'Q' ? Math.max(p.uB.chargeNc, res / Math.sqrt(3)) + 0.01 * Math.abs(num(value)) : Math.max(p.uB.potV, res / Math.sqrt(3));
  const r = addReading(w, {
    kind: qty === 'Q' ? 'charge' : 'potential', instrumentId: 'elec01', value, unit: qty === 'Q' ? 'nC' : 'V', resolution: res, uncertainty: sig(u, 4),
    sourceObjectIds: ['elec01', 'plates01'], qualityFlags: qf, trueValue: sig(trueValue), target: w.plates.battery ? 'battery' : 'isolated', aux: null, setup: setupOfF18(w),
  });
  emitF18(w, qty === 'Q' ? 'CHARGE_READ' : 'POTENTIAL_READ', warnIf(qf), { v: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Paso ───────────────────────────

const capU = (w: F18World) => {
  const cid = w.slots.c;
  return cid ? (w.capReversed ? -1 : 1) * w.caps[cid].v : 0;
};

/** Próximo flanco de la cuadrada después de t (s), o Infinity. */
function nextEdge(w: F18World, t: number): number {
  const s = w.supply;
  if (!s.on || s.mode !== 'square') return Infinity;
  const half = 1 / (2 * s.freqHz);
  const k = Math.floor((t - s.phaseT0) / half + 1e-9) + 1;
  return s.phaseT0 + k * half;
}

export function stepF18World(w: F18World): void {
  const p = w.params;
  const dt = p.dtS;
  const tStart = w.timeS;
  const tEnd = tStart + dt;
  w.tick++;
  w.supply.limited = false;
  let t = tStart;
  let guard = 0;
  while (t < tEnd - 1e-12 && guard++ < 20000) {
    const u = capU(w);
    const net = netFor(w, t, u);
    const V = solveNodes(net, net.cap ? u : null);
    if (net.src.limitI !== null) {
      w.supply.limited = true;
      errF18(w, 'E02', 'CURRENT_LIMIT', 'WARN');
      const r = recordingF18(w);
      if (r && !r.flags.includes('CURRENT_LIMIT')) r.flags.push('CURRENT_LIMIT');
    }
    // Disparo: flanco del CH1 a través del nivel.
    const s = w.scope;
    if (s.armed && w.recording === null) {
      const v = channelVolt(w, s.ch1.tip, V);
      const L = p.scope.trigLevel;
      const fire = s.trigger === 'rise' ? s.lastCh1 < L && v >= L : s.trigger === 'fall' ? s.lastCh1 > L && v <= L : false;
      s.lastCh1 = v;
      if (fire) {
        const run = newRun(w, t, true);
        emitF18(w, 'SCOPE_TRIGGERED', 'INFO', { run: run.id });
      }
    }
    // Muestras que caen en este instante.
    const run = recordingF18(w);
    let tNext = Math.min(tEnd, nextEdge(w, t));
    if (run) {
      let k = run.ch.ch1.length;
      while (k < run.nPlanned && run.t0 + k / run.rateHz <= t + 1e-12) {
        pushSample(w, run, 'ch1', channelVolt(w, run.tips.ch1, V));
        pushSample(w, run, 'ch2', channelVolt(w, run.tips.ch2, V));
        k++;
      }
      if (k >= run.nPlanned || k >= MAX_SAMPLES) {
        w.timeS = t;
        finishRun(w, run);
      } else tNext = Math.min(tNext, run.t0 + k / run.rateHz);
    } else if (s.armed) tNext = Math.min(tNext, t + 1 / rateOf(w));
    if (w.supply.on && w.supply.mode === 'dc') tNext = Math.min(tNext, t + H_DC);
    if (tNext <= t) tNext = Math.min(tEnd, t + 1e-9);
    advanceSegment(w, net, tNext - t);
    t = tNext;
  }
  w.timeS = r6(tEnd);
  checkReverse(w);
  if (!w.supply.limited) rearmErrF18(w, 'E02');
  stepPlates(w, dt);
  solveLive(w);
}

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

/** Placas: el carro sin trabar se acerca por la atracción; la carga aislada se fuga lentamente. */
function stepPlates(w: F18World, dt: number) {
  const p = w.params.plates;
  const pl = w.plates;
  const V = plateVoltageF18(w);
  if (!pl.locked && Math.abs(V) > 0.5 && pl.d > gapStop(w) + 1e-7) {
    const step = Math.min(pl.d - gapStop(w), p.driftMps * dt);
    changePlates(w, () => { pl.d = sig(pl.d - step, 9); });
    flagF18(w, 'carriageDrift');
  }
  if (!pl.battery && pl.Q !== 0 && w.params.scientificMode === 'REALISTIC' && p.leakTauS > 0) {
    const C = plateCapF18(w);
    const U1 = plateEnergyOf(C, pl.Q);
    pl.Q = pl.Q * Math.exp(-dt / p.leakTauS);
    w.plateEnergy.heat += U1 - plateEnergyOf(C, pl.Q);
  }
}

/** Desbalance del libro de energía de las placas (J). */
export function plateResidualF18(w: F18World): number {
  const L = w.plateEnergy;
  return plateEnergyOf(plateCapF18(w), w.plates.Q) - L.u0 - L.battery - L.hand + L.heat;
}

export function runF18For(w: F18World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF18World(w);
}

export function f18Summary(w: F18World) {
  const cid = w.slots.c;
  return {
    vc: cid ? r3(w.caps[cid].v) : 0,
    on: w.supply.on,
    sw: w.sw.pos,
    d: sig(w.plates.d * 1000, 4),
    q: sig(w.plates.Q * 1e9, 4),
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}
