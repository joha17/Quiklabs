/**
 * Mundo de F25 — inductancia: establecimiento y extinción de corriente en un circuito RL. Paso fijo determinista de
 * 0,05 s (§6); la escena solo dibuja este estado y envía hechos geométricos.
 *
 * - Circuito (§3, red lineal por tramos con una bobina): análisis nodal de S, N1, N2, N3 y el nodo interno de la bobina
 *   (entre su bobinado y la inductancia ideal) con la corriente de la bobina como dato; la tensión de la inductancia
 *   ideal es afín en esa corriente, así que cada tramo con la red fija se resuelve EXACTO con la exponencial (con
 *   τ = 50 ms y un paso lógico de 50 ms, un integrador explícito no serviría). Los tramos se cortan en cada muestra del
 *   osciloscopio, cada 2 ms con el circuito activo (límite de corriente de la fuente y diodo), cuando el diodo deja de
 *   conducir (corriente cero) y cuando la corriente cruza la saturación del núcleo (flujo lineal por tramos). Las
 *   integrales de potencia también son exactas: el libro de energía cierra con la fuente, el calor de cada resistor,
 *   la caída del diodo y las chispas.
 * - Abrir el lazo con corriente sin ruta de descarga (sobretensión > 300 V) hace saltar una chispa: toda la energía
 *   de la bobina se va en el arco (F25-E22, E33).
 * - Instrumentos que cargan el circuito en modo realista: voltímetro de 10 MΩ, amperímetro de 0,05 Ω, sensor de
 *   corriente de 0,10 Ω. El amperímetro en paralelo es un cortocircuito real con fusible.
 */
import type { F25Command, F25DispatchResult, PpeItem } from './commands';
import type {
  DiffAt, F25Object, F25Params, F25Setup, F25World, InductorState, MeterMode, NodeId, Pose, ProbeAt, ReadingF25, ScopeRun, SlotId,
} from './types';
import { hashRandom } from '../core/rng';
import { bumpF25, emitF25, errF25, flagF25, gaussF25, rearmErrF25 } from './events';
import { coilEnergyF25, conservedTotalsF25, energyResidualF25, magneticEnergyF25 } from './conservation';
import { quantizeReading } from '../instruments/force-sensor';
import { GEOF25, hitsAt, isModuleF25, moduleSolids, slotOf, SLOTS_F25, box } from './geometry';

export { emitF25, latchF25, rearmF25, bumpF25, flagF25, errF25 } from './events';
export { conservedTotalsF25, energyResidualF25, magneticEnergyF25, coilEnergyF25 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const sig = (x: number, n = 6) => (x === 0 || !Number.isFinite(x) ? 0 : Number(x.toPrecision(n)));

/** Muestras máximas por canal y registros guardados. */
const MAX_SAMPLES = 1000;
const MAX_RUNS = 16;
/** Corriente bajo la cual la bobina se considera sin energía (A) y corriente que hace peligroso tocar sus bornes (A). */
const OFF_I = 0.01;
const TOUCH_I = 0.05;
/** Conductancia mínima a masa de cada nodo (S): evita sistemas singulares con nodos flotantes. */
const GMIN = 1e-12;
/** Tramo máximo con el circuito activo (s): resolución del límite de corriente y del diodo. */
const H_ACTIVE = 0.002;
/** Sobretensión a la que el aire entre los contactos se perfora (V). */
const V_ARC = 300;
/** Rapidez a la que soltar una pieza es un golpe (cm/s). */
const IMPACT_CMS = 150;

/** Escenarios docentes (§10). */
export const SF25 = {
  BASE: 'F25-S01_nominal',
  ZERO: 'F25-S02_zero_offset',
  RANGE: 'F25-S03_reduced_range',
  TOL: 'F25-S04_tolerance_limit',
  LAG: 'F25-S05_sensor_lag',
  REVERSED: 'F25-S06_reversed_probe',
  MISPLACED: 'F25-S07_misplaced_diode',
  HIGH_L: 'F25-S08_high_l_core',
  IDEAL: 'F25-S09_ideal_parameters',
  LOSSY: 'F25-S10_lossy_coil',
  RESUME: 'F25-S11_resume_energized',
  UNCERT: 'F25-S12_uncertified_probe',
} as const;

export interface F25WorldSpec {
  objects: F25Object[];
  scenarios: string[];
  mode: string;
}

// ─────────────────────────── Creación ───────────────────────────

export function createF25World(spec: F25WorldSpec, seed: number, params: F25Params): F25World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F25Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const p: F25Params = structuredClone(params);
  const realistic = p.scientificMode === 'REALISTIC' && !has(SF25.IDEAL);
  if (has(SF25.IDEAL)) {
    p.supply.rInt = 1e-4;
    p.rSwitch = 1e-4;
    p.sensor = { ...p.sensor, R: 1e-4, offset: 0, lagS: 0 };
    p.noiseFactor = 0;
  }
  const P = p.parts;
  // Tolerancias: en el límite admisible (S04) o al azar dentro de ±80 % de la tolerancia declarada.
  const dev = (k: string, tol: number) => (!realistic ? 1 : has(SF25.TOL) ? 1 + tol : 1 + 2 * tol * 0.8 * h(k));
  const res = (id: string, n: number) => ({ nominal: n, R: sig(n * dev(id, p.tolR)) });
  const resistors = { r1: res('r1', P.r1), r5: res('r5', P.r5), r10: res('r10', P.r10), jumper01: { nominal: 0, R: P.jumper } };
  const l300n = has(SF25.HIGH_L) ? 0.45 : P.l300;
  const rL300n = has(SF25.LOSSY) ? 2.0 : P.rL300;
  const coil = (id: string, L: number, rL: number, iSat = Infinity, Lsat = L): InductorState => ({
    nominal: L, L: sig(L * dev(`L:${id}`, p.tolL)), rNominal: rL, R: sig(rL * dev(`R:${id}`, p.tolRL)), iSat, Lsat, i: 0,
  });
  const coils = {
    l300: coil('l300', l300n, rL300n),
    l150: coil('l150', P.l150, P.rL150),
    lsat: coil('lsat', P.lsat, P.rLsat, P.iSat, P.lSatInc),
  };
  const sensorOffset = realistic ? sig(p.sensor.offset * (has(SF25.ZERO) ? 4 : 0.6 + (h('off') + 0.5) * 0.8)) : 0;
  const w: F25World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    resistors, coils,
    diode: { ...p.diode },
    sensor: {
      R: p.sensor.R, range: has(SF25.RANGE) ? 1 : p.sensor.range, offset: sensorOffset,
      gain: has(SF25.UNCERT) ? 1.03 : 1, lagS: has(SF25.LAG) ? 0.002 : p.sensor.lagS,
    },
    slots: { sense: null, rs: null, l: null, d: null },
    senseReversed: false,
    diodeReversed: false,
    probeZeroed: false,
    probeCalibrated: !has(SF25.UNCERT),
    supply: { on: false, mode: 'dc', setV: 5, freqHz: 2, limited: false, phaseT0: 0 },
    sw: { pos: 'open', changedT: 0 },
    meter: { mode: 'off', probes: 'none', fuseOk: true, settleUntil: 0 },
    scope: { on: false, ch1: { at: 'none', reversed: false, vdiv: 2 }, ch2: { plugged: false, adiv: 0.5 }, tdiv: 0.05, trigger: 'off', armed: false, lastCh1: 0 },
    recording: null, runs: {}, runOrder: [],
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { u0: 0, source: 0, heat: 0, arc: 0 },
    live: { vS: 0, vN1: 0, vN2: 0, vN3: 0, iS: 0, iSense: 0, iL: 0, iDiode: 0, iMeter: 0 },
    initialTotals: { parts: 0 },
  };
  if (!realistic) w.sensor.offset = 0;
  const seat = (id: string, slot: SlotId) => {
    w.slots[slot] = id;
    w.objects[id].support = 'board01';
  };
  // S06: el sensor de corriente viene enchufado al revés; S07: el diodo viene enchufado al revés.
  if (has(SF25.REVERSED)) {
    seat('cs01', 'sense');
    w.senseReversed = true;
  }
  if (has(SF25.MISPLACED)) {
    seat('d01', 'd');
    w.diodeReversed = true;
  }
  // S11: el intento se reanuda con el circuito armado y energizado, en régimen.
  if (has(SF25.RESUME)) {
    if (!w.slots.sense) seat('cs01', 'sense');
    seat('r5', 'rs');
    seat('l300', 'l');
    if (!w.slots.d) seat('d01', 'd');
    w.supply.on = true;
    w.supply.setV = 10;
    w.sw.pos = 'charge';
    const Rt = resistors.r5.R + coils.l300.R + w.sensor.R + p.rSwitch + p.supply.rInt;
    coils.l300.i = sig(10 / Rt);
  }
  w.energy.u0 = magneticEnergyF25(w);
  w.initialTotals = { parts: conservedTotalsF25(w).parts };
  solveLive(w);
  return w;
}

// ─────────────────────────── Circuito ───────────────────────────

type Node = NodeId | 'NL';
const UNKNOWN: Node[] = ['S', 'N1', 'N2', 'N3', 'NL'];

interface El {
  a: Node;
  b: Node;
  g: number;
  /** Fuerza contraelectromotriz: I(a→b) = g (Va − Vb − e). */
  e: number;
  tag: string;
}

interface Net {
  els: El[];
  /** Fuente encendida en corriente constante: inyección en S (A) con su resistencia en paralelo (elemento 'cc'). */
  cc: number | null;
  /** Bobina en el zócalo. */
  coil: string | null;
  diodeOn: boolean;
}

/** Tensión ideal de la fuente en el instante t (V): continua, o cuadrada entre 0 y la consigna. */
export function sourceVoltageF25(w: F25World, t: number = w.timeS): number {
  const s = w.supply;
  if (!s.on) return 0;
  if (s.mode === 'dc') return s.setV;
  const k = Math.floor((t - s.phaseT0) * 2 * s.freqHz + 1e-9);
  return k % 2 === 0 ? s.setV : 0;
}

/** Pares de nodos de cada lugar de medida. */
const PAIR: Record<'L' | 'R' | 'S' | 'source', [NodeId, NodeId]> = { L: ['N3', 'GND'], R: ['N2', 'N3'], S: ['S', 'GND'], source: ['S', 'GND'] };

/** Resistencia de la rama del sensor (N1–N2) con el multímetro intercalado, o NaN si está abierta. */
function senseBranchR(w: F25World): number {
  const p = w.params;
  const id = w.slots.sense;
  let r = !id ? NaN : id === 'cs01' ? w.sensor.R : (w.resistors[id]?.R ?? NaN);
  if (w.meter.probes === 'series') {
    const m = w.meter.mode;
    const rm = m === 'A' ? (w.meter.fuseOk ? p.dmm.rA : NaN) : m === 'V' ? p.dmm.rV : NaN;
    r = Number.isFinite(rm) ? r + rm : NaN;
  }
  return r;
}

/** Elementos de la red con la configuración actual. */
function buildNet(w: F25World, t: number, diodeOn: boolean, cc: number | null): Net {
  const p = w.params;
  const real = p.scientificMode === 'REALISTIC';
  const els: El[] = [];
  const add = (a: Node, b: Node, R: number, tag: string, e = 0) => {
    if (Number.isFinite(R) && R > 0) els.push({ a, b, g: 1 / R, e, tag });
  };
  // Fuente: tensión con su resistencia interna (apagada queda en 0 V), o corriente constante con su resistencia en paralelo.
  if (cc !== null) add('S', 'GND', p.supply.rCc, 'cc');
  else add('GND', 'S', p.supply.rInt, 'source', -sourceVoltageF25(w, t));
  // Conmutador (el contacto de descarga es de solape: nunca deja el lazo abierto al pasar de carga a descarga).
  if (w.sw.pos === 'charge') add('S', 'N1', p.rSwitch, 'switch');
  else if (w.sw.pos === 'discharge') add('N1', 'GND', p.rSwitch, 'switch');
  // Rama del sensor (con el multímetro intercalado si corresponde).
  add('N1', 'N2', senseBranchR(w), 'sense');
  // Resistor en serie.
  const rsId = w.slots.rs;
  if (rsId) add('N2', 'N3', w.resistors[rsId]?.R ?? NaN, 'series');
  // Bobina: bobinado entre N3 y el nodo interno; la inductancia ideal lleva la corriente del nodo interno a GND.
  const cid = w.slots.l;
  if (cid) add('N3', 'NL', w.coils[cid].R, 'coilR');
  // Diodo de supresión: ánodo en GND y cátodo en N1 (o al revés).
  if (w.slots.d && diodeOn) {
    if (w.diodeReversed) add('N1', 'GND', w.diode.rd, 'diode', w.diode.vf);
    else add('GND', 'N1', w.diode.rd, 'diode', w.diode.vf);
  }
  // Multímetro en paralelo: voltímetro (10 MΩ) o amperímetro (cortocircuito de 0,05 Ω).
  const at = w.meter.probes;
  if (at !== 'none' && at !== 'series') {
    const [a, b] = PAIR[at];
    if (w.meter.mode === 'V' && real) add(a, b, p.dmm.rV, 'voltmeter');
    if (w.meter.mode === 'A' && w.meter.fuseOk) add(a, b, p.dmm.rA, 'ammeter');
  }
  return { els, cc, coil: cid, diodeOn };
}

/** Resuelve las tensiones de los nodos con la corriente de la bobina dada. */
function solveNodes(net: Net, iL: number): Record<Node | 'GND', number> {
  const idx = new Map<Node, number>();
  UNKNOWN.forEach((n, i) => idx.set(n, i));
  const k = UNKNOWN.length;
  const A = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const b = new Array<number>(k).fill(0);
  for (let i = 0; i < k; i++) A[i][i] += GMIN;
  for (const e of net.els) {
    const ia = e.a === 'GND' ? undefined : idx.get(e.a);
    const ib = e.b === 'GND' ? undefined : idx.get(e.b);
    if (ia !== undefined) {
      A[ia][ia] += e.g;
      if (ib !== undefined) A[ia][ib] -= e.g;
      b[ia] += e.g * e.e;
    }
    if (ib !== undefined) {
      A[ib][ib] += e.g;
      if (ia !== undefined) A[ib][ia] -= e.g;
      b[ib] -= e.g * e.e;
    }
  }
  if (net.coil) b[idx.get('NL')!] -= iL;
  if (net.cc !== null) b[idx.get('S')!] += net.cc;
  // Eliminación gaussiana con pivoteo parcial (k = 5).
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
  const out = { GND: 0 } as Record<Node | 'GND', number>;
  for (const n of UNKNOWN) out[n] = x[idx.get(n)!];
  return out;
}

/** Corriente de un elemento con las tensiones dadas (A, de a hacia b). */
const elI = (e: El, V: Record<Node | 'GND', number>) => e.g * (V[e.a] - V[e.b] - e.e);

/** Corriente de la fuente hacia S (A). */
function supplyCurrent(net: Net, V: Record<Node | 'GND', number>): number {
  const s = net.els.find((e) => e.tag === 'source');
  if (s) return elI(s, V);
  const c = net.els.find((e) => e.tag === 'cc');
  return (net.cc ?? 0) - (c ? elI(c, V) : 0);
}

/** Decide el estado del diodo y el modo de la fuente con la corriente de la bobina dada y devuelve la red del tramo. */
function netFor(w: F25World, t: number, iL: number): Net {
  let diodeOn = false;
  let cc: number | null = null;
  let net = buildNet(w, t, diodeOn, cc);
  for (let it = 0; it < 4; it++) {
    const V = solveNodes(net, iL);
    let changed = false;
    if (w.slots.d) {
      const [an, ca] = w.diodeReversed ? (['N1', 'GND'] as const) : (['GND', 'N1'] as const);
      if (!diodeOn && V[an] - V[ca] > w.diode.vf) {
        diodeOn = true;
        changed = true;
      } else if (diodeOn) {
        const d = net.els.find((e) => e.tag === 'diode');
        if (d && elI(d, V) < 1e-9) {
          diodeOn = false;
          changed = true;
        }
      }
    }
    if (w.supply.on && !changed) {
      if (cc === null) {
        const I = supplyCurrent(net, V);
        if (Math.abs(I) > w.params.supply.iLim) {
          cc = Math.sign(I) * w.params.supply.iLim;
          changed = true;
        }
      } else if (V.S * Math.sign(cc) > sourceVoltageF25(w, t) + 1e-9) {
        cc = null;
        changed = true;
      }
    }
    if (!changed) break;
    net = buildNet(w, t, diodeOn, cc);
  }
  return net;
}

/** Modelo afín de un tramo: tensiones de nodo = n0 + n1·i y tensión de la inductancia ideal a − b·i. */
interface Affine {
  n0: Record<Node | 'GND', number>;
  n1: Record<Node | 'GND', number>;
  a: number;
  b: number;
}

function affineOf(net: Net): Affine {
  const V0 = solveNodes(net, 0);
  const V1 = solveNodes(net, 1);
  const n1 = {} as Record<Node | 'GND', number>;
  for (const k of [...UNKNOWN, 'GND'] as Array<Node | 'GND'>) n1[k] = V1[k] - V0[k];
  return { n0: V0, n1, a: V0.NL, b: -n1.NL };
}

/** Corriente de la bobina enchufada (A). */
export const coilI = (w: F25World) => (w.slots.l ? w.coils[w.slots.l].i : 0);

/** Inductancia incremental de una bobina con corriente i, moviéndose en el sentido `dir` (H). */
function incL(c: InductorState, i: number, dir: number): number {
  if (!Number.isFinite(c.iSat)) return c.L;
  const a = Math.abs(i);
  if (a > c.iSat + 1e-12) return c.Lsat;
  if (a < c.iSat - 1e-12) return c.L;
  return dir * Math.sign(i || dir) > 0 ? c.Lsat : c.L;
}

/** Integrales exactas ∫i dt y ∫i² dt sobre un tramo de duración h con L di/dt = a − b i. */
function integrals(i0: number, a: number, b: number, L: number, h: number): { i1: number; I1: number; I2: number } {
  if (!(b > 0) || b * h < 1e-12 * L || !Number.isFinite(b)) {
    const k = a / L;
    const i1 = i0 + k * h;
    return { i1, I1: i0 * h + (k * h * h) / 2, I2: i0 * i0 * h + i0 * k * h * h + (k * k * h * h * h) / 3 };
  }
  const tau = L / b;
  const ii = a / b;
  const A0 = i0 - ii;
  const e1 = Math.exp(-h / tau);
  const E1 = tau * (1 - e1);
  const E2 = (tau / 2) * (1 - e1 * e1);
  return { i1: ii + A0 * e1, I1: ii * h + A0 * E1, I2: ii * ii * h + 2 * ii * A0 * E1 + A0 * A0 * E2 };
}

/** Instante (s) en que la corriente afín llega a `target`, o Infinity. */
function timeTo(i0: number, a: number, b: number, L: number, target: number): number {
  if (!(b > 0) || !Number.isFinite(b)) {
    const k = a / L;
    if (k === 0) return Infinity;
    const t = (target - i0) / k;
    return t > 1e-12 ? t : Infinity;
  }
  const ii = a / b;
  const tau = L / b;
  const r = (i0 - ii) / (target - ii);
  if (!(r > 1)) return Infinity;
  return tau * Math.log(r);
}

/** Avanza el circuito con la red fija hasta `h` (o hasta el primer evento: saturación, diodo que se apaga). Devuelve el tiempo avanzado. */
function advanceSegment(w: F25World, net: Net, h: number): number {
  const E = w.energy;
  const cid = net.coil;
  const af = affineOf(net);
  const c = cid ? w.coils[cid] : null;
  const i0 = c ? c.i : 0;
  let L = 1;
  let hh = h;
  let snap: number | null = null;
  if (c) {
    const dir = Math.sign(af.a - af.b * i0) || 1;
    L = incL(c, i0, dir);
    // Saturación: el tramo termina cuando |i| cruza i_sat.
    if (Number.isFinite(c.iSat)) {
      for (const tgt of [c.iSat, -c.iSat]) if (Math.abs(i0 - tgt) > 1e-12) hh = Math.min(hh, timeTo(i0, af.a, af.b, L, tgt));
    }
    // Diodo que conduce la corriente de la bobina: se apaga cuando su corriente llega a cero.
    const d = net.els.find((e) => e.tag === 'diode');
    if (d) {
      const p = d.g * (af.n0[d.a] - af.n0[d.b] - d.e);
      const q = d.g * (af.n1[d.a] - af.n1[d.b]);
      if (Math.abs(q) > 1e-12) {
        const tgt = -p / q;
        const td = timeTo(i0, af.a, af.b, L, tgt);
        if (td <= hh) {
          hh = td;
          snap = tgt;
        }
      }
    }
    hh = Math.max(hh, Math.min(h, 1e-9));
  }
  const { i1, I1, I2 } = c ? integrals(i0, af.a, af.b, L, hh) : { i1: 0, I1: 0, I2: 0 };
  // Calor de cada elemento (resistivo y su fuerza contraelectromotriz): ∫ I·Δ dt con I = g(Δ − e), Δ = p + q i.
  for (const e of net.els) {
    const p = af.n0[e.a] - af.n0[e.b];
    const q = af.n1[e.a] - af.n1[e.b];
    const pe = p - e.e;
    const intI2 = e.g * e.g * (pe * pe * hh + 2 * pe * q * I1 + q * q * I2);
    const intI = e.g * (pe * hh + q * I1);
    if (e.tag === 'source') {
      // La fuente entrega −e·∫I (su emf es −V) y su resistencia interna calienta.
      E.source += -e.e * intI;
      E.heat += intI2 / e.g;
    } else E.heat += intI2 / e.g + e.e * intI;
  }
  if (net.cc !== null) {
    // Corriente constante: trabajo cc·∫V_S dt (el resistor en paralelo ya está en el calor).
    E.source += net.cc * (af.n0.S * hh + af.n1.S * I1);
  }
  if (c) c.i = snap !== null && hh > 0 ? snap : i1;
  return hh;
}

/** Nodos y corrientes en el instante actual (para lecturas en vivo y la escena). */
function solveLive(w: F25World) {
  const i = coilI(w);
  const net = netFor(w, w.timeS, i);
  const V = solveNodes(net, i);
  const find = (tag: string) => net.els.find((e) => e.tag === tag);
  const sense = find('sense');
  const d = find('diode');
  const am = find('ammeter');
  w.live = {
    vS: V.S, vN1: V.N1, vN2: V.N2, vN3: V.N3, iS: supplyCurrent(net, V), iSense: sense ? elI(sense, V) : 0, iL: i,
    iDiode: d ? elI(d, V) : 0, iMeter: am ? elI(am, V) : w.meter.probes === 'series' && w.meter.mode === 'A' && sense ? elI(sense, V) : 0,
  };
  return { net, V };
}

/** Tensión verdadera de un nodo ahora (V). */
export function nodeVoltageF25(w: F25World, n: NodeId): number {
  if (n === 'GND') return 0;
  return w.live[n === 'S' ? 'vS' : n === 'N1' ? 'vN1' : n === 'N2' ? 'vN2' : 'vN3'];
}

/** Tensión verdadera entre los bornes de un lugar de medida (V). */
export function pairVoltageF25(w: F25World, at: 'L' | 'R' | 'S' | 'source'): number {
  const [a, b] = PAIR[at];
  return nodeVoltageF25(w, a) - nodeVoltageF25(w, b);
}

/** Resistencia total que ve la inductancia ideal (Ω) y τ verdadera del montaje (s), o NaN. */
export function trueRtotF25(w: F25World): number {
  if (!w.slots.l) return NaN;
  const net = netFor(w, w.timeS, coilI(w));
  const af = affineOf(net);
  return af.b > 0 && af.b < 1e5 ? af.b : NaN;
}

export function trueTauF25(w: F25World): number {
  const cid = w.slots.l;
  if (!cid) return NaN;
  const R = trueRtotF25(w);
  return Number.isFinite(R) ? w.coils[cid].L / R : NaN;
}

/** Tensión de la inductancia ideal (V): L di/dt. */
export function idealVLF25(w: F25World): number {
  if (!w.slots.l) return 0;
  const i = coilI(w);
  const af = affineOf(netFor(w, w.timeS, i));
  return af.a - af.b * i;
}

// ─────────────────────────── Instrumentos ───────────────────────────

/** Resistencia vista entre dos nodos con las fuentes anuladas, el diodo cortado y la bobina como su bobinado (Ω). */
function ohmsBetween(w: F25World, a: NodeId, b: NodeId): number {
  const net = buildNet(w, w.timeS, false, null);
  // El óhmetro inyecta 1 mA: la bobina ideal es un cortocircuito en continua.
  const els = net.els.filter((e) => !['voltmeter'].includes(e.tag)).map((e) => ({ ...e, e: 0 }));
  if (net.coil) els.push({ a: 'NL', b: 'GND', g: 1e6, e: 0, tag: 'L' });
  const nodes: Array<Node | 'GND'> = [...UNKNOWN, 'GND'];
  const unk = nodes.filter((n) => n !== b);
  const idx = new Map<string, number>();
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
  rhs[ia] = 1e-3;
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
  const R = x[ia] / 1e-3;
  return R > w.params.dmm.olOhm ? Infinity : R;
}

/** El circuito tiene la fuente aplicada (la fuente encendida y el conmutador en carga). */
export const poweredF25 = (w: F25World) => w.supply.on && w.sw.pos === 'charge';
/** Hay energía en el puesto: fuente aplicada o corriente en la bobina. */
export const energizedF25 = (w: F25World) => poweredF25(w) || Math.abs(coilI(w)) > TOUCH_I;

/** Lo que muestra el multímetro (unidad del modo) y sus banderas, a partir del estado verdadero. */
export function meterDisplayF25(w: F25World): { v: number; unit: 'V' | 'A' | 'Ω' | ''; flags: string[] } {
  const m = w.meter;
  const p = w.params.dmm;
  const flags: string[] = [];
  if (m.mode === 'off') return { v: NaN, unit: '', flags: ['METER_OFF'] };
  const unit = m.mode === 'V' ? 'V' : m.mode === 'A' ? 'A' : 'Ω';
  if (m.probes === 'none') return { v: NaN, unit, flags: ['NO_PROBES'] };
  if (m.mode === 'V') {
    if (m.probes === 'series') {
      flags.push('SERIES_V');
      return { v: quantizeReading(w.live.iSense * p.rV, p.vRes), unit, flags };
    }
    return { v: quantizeReading(pairVoltageF25(w, m.probes), p.vRes), unit, flags };
  }
  if (m.mode === 'A') {
    if (!m.fuseOk) return { v: 0, unit, flags: ['FUSE'] };
    if (m.probes !== 'series') flags.push('SHORT');
    return { v: quantizeReading(w.live.iMeter, p.aRes), unit, flags };
  }
  // Óhmetro.
  if (m.probes === 'series') return { v: NaN, unit, flags: ['OL'] };
  if (energizedF25(w)) flags.push('POWERED');
  const [a, b] = PAIR[m.probes];
  const R = ohmsBetween(w, a, b);
  if (!Number.isFinite(R)) return { v: NaN, unit, flags: [...flags, 'OL'] };
  // Con el circuito energizado la tensión del circuito se suma a la del óhmetro: la lectura sale contaminada.
  const bias = flags.includes('POWERED') ? pairVoltageF25(w, m.probes) / 1e-3 : 0;
  return { v: quantizeReading(R + bias, p.ohmRes), unit, flags };
}

/** Salida verdadera del sensor de corriente (A) antes del amplificador: corriente N1 → N2 con el signo de su montaje. */
export function sensorTrueF25(w: F25World): number {
  if (w.slots.sense !== 'cs01') return 0;
  return (w.senseReversed ? -1 : 1) * w.live.iSense;
}

/** Lo que entrega el amplificador de la sonda de corriente (A), sin retardo: ganancia, cero y saturación del rango. */
export function probeOutputF25(w: F25World, iTrue = sensorTrueF25(w)): number {
  if (!w.scope.ch2.plugged || w.slots.sense !== 'cs01') return 0;
  const s = w.sensor;
  return clamp(s.gain * iTrue + s.offset, -s.range * 1.02, s.range * 1.02);
}

export const recordingF25 = (w: F25World) => (w.recording !== null ? w.runs[w.recording] ?? null : null);

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F25Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F25Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'supplyPower', 'setSwitch', 'placePart', 'stopScope', 'setMeterMode', 'placeProbes', 'replaceFuse',
]);
/** Comandos que ajustan la fuente (F25-E06 durante un registro) y la configuración del osciloscopio (F25-E07). */
const ADJUST = new Set<F25Command['type']>(['setSupplyV', 'setSupplyMode', 'setSupplyFreq']);
const SCALE = new Set<F25Command['type']>(['setVdiv', 'setAdiv', 'setTdiv', 'setTrigger', 'setDiff', 'plugCurrent']);

export function dispatchF25(w: F25World, cmd: F25Command): F25DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && cmd.type === 'supplyPower' && cmd.on) return { ok: false, code: 'BLOCKED' };
  const before = w.configVersion;
  const snap = configSnap(w);
  const res = route(w, cmd);
  if (res.ok && (ADJUST.has(cmd.type) || SCALE.has(cmd.type)) && configSnap(w) !== snap) {
    if (w.configVersion === before) w.configVersion++;
    if (ADJUST.has(cmd.type)) markRun(w, 'ADJUSTED', 'E06', 'ADJUST_DURING_RUN', { cmd: cmd.type });
    else markRun(w, 'SCALE_CHANGED', 'E07', 'SCALE_DURING_RUN', { cmd: cmd.type });
  }
  if (res.ok) {
    solveLive(w);
    afterChange(w);
    solveLive(w);
  }
  return res;
}

const configSnap = (w: F25World) => {
  const s = w.scope;
  const u = w.supply;
  return `${s.ch1.at}|${s.ch1.reversed}|${s.ch2.plugged}|${s.ch1.vdiv}|${s.ch2.adiv}|${s.tdiv}|${s.trigger}|${u.mode}|${u.setV}|${u.freqHz}`;
};

/** Marca el registro en curso (una vez) y cuenta el error de técnica. */
function markRun(w: F25World, flag: string, code: string, event: string, params?: Record<string, number | string>) {
  const run = recordingF25(w);
  if (!run) return;
  if (!run.flags.includes(flag)) run.flags.push(flag);
  errF25(w, code, event, 'WARN', params);
}

/** Consecuencias inmediatas de una configuración: chispa al abrir el lazo, fusible, diodo al revés, lazo abierto. */
function afterChange(w: F25World, cause = 'E22') {
  checkArc(w, cause);
  checkFuse(w);
}

/** Abrir el lazo de la bobina con corriente y sin ruta de descarga: sobretensión y chispa (toda su energía al arco). */
function checkArc(w: F25World, cause: string) {
  const cid = w.slots.l;
  if (!cid) return;
  const c = w.coils[cid];
  if (Math.abs(c.i) < w.params.arcI) return;
  const af = affineOf(netFor(w, w.timeS, c.i));
  const v = af.a - af.b * c.i;
  if (Math.abs(v) < V_ARC) return;
  arc(w, c, cause, Math.min(Math.abs(v), 2000));
}

function arc(w: F25World, c: InductorState, cause: string, v: number) {
  const U = coilEnergyF25(c);
  w.energy.heat += U;
  w.energy.arc += U;
  c.i = 0;
  errF25(w, cause, cause === 'E33' ? 'COIL_PULLED' : 'OPEN_ARC', 'ALERT', { v: Math.round(v), mj: r2(U * 1000) });
  bumpF25(w, 'arc');
  w.evidence.arcAt = w.timeS + 1e-6;
  const run = recordingF25(w);
  if (run && !run.flags.includes('INTERRUPTED')) run.flags.push('INTERRUPTED');
  if (!w.safety.block) w.safety.block = { code: 'ARC', since: w.timeS };
}

/** Amperímetro con más corriente que su fusible. */
function checkFuse(w: F25World) {
  const m = w.meter;
  if (m.mode !== 'A' || !m.fuseOk || m.probes === 'none') return;
  if (Math.abs(w.live.iMeter) > w.params.dmm.fuseA) {
    m.fuseOk = false;
    bumpF25(w, 'fuse');
    emitF25(w, 'FUSE_BLOWN', 'ALERT');
    solveLive(w);
    checkArc(w, 'E22');
  }
}

function route(w: F25World, cmd: F25Command): F25DispatchResult {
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
      return setPose(w, cmd.id, cmd.pose, cmd.support, num(cmd.speed, 0));
    // B — tablero y fuente
    case 'placePart':
      return placePart(w, String(cmd.id), cmd.slot ?? null, !!cmd.reversed);
    case 'touchTerminal':
      return touchTerminal(w, cmd.target);
    case 'supplyPower':
      return supplyPower(w, !!cmd.on);
    case 'setSupplyV':
      w.supply.setV = r2(clamp(cmd.v, 0, p.supply.vMax));
      return { ok: true };
    case 'setSupplyMode':
      if (cmd.mode !== 'dc' && cmd.mode !== 'square') return { ok: false, code: 'UNKNOWN' };
      w.supply.mode = cmd.mode;
      w.supply.phaseT0 = w.timeS;
      emitF25(w, cmd.mode === 'dc' ? 'MODE_DC' : 'MODE_SQUARE', 'INFO');
      return { ok: true };
    case 'setSupplyFreq':
      w.supply.freqHz = Math.round(clamp(cmd.hz, p.supply.freqMin, p.supply.freqMax) * 10) / 10;
      return { ok: true };
    // C — conmutador
    case 'setSwitch':
      return setSwitch(w, cmd.pos);
    // D — multímetro y sonda de corriente
    case 'setMeterMode':
      return setMeterMode(w, cmd.mode);
    case 'placeProbes':
      return placeProbes(w, cmd.at);
    case 'replaceFuse':
      if (w.meter.fuseOk) return { ok: false, code: 'FUSE_OK' };
      if (w.meter.mode !== 'off') return { ok: false, code: 'METER_ON' };
      w.meter.fuseOk = true;
      emitF25(w, 'FUSE_REPLACED', 'INFO');
      return { ok: true };
    case 'readMeter':
      return readMeter(w);
    case 'zeroProbe':
      return zeroProbe(w);
    case 'calibrateProbe':
      return calibrateProbe(w);
    // E — osciloscopio
    case 'scopePower':
      w.scope.on = !!cmd.on;
      if (!cmd.on) {
        w.scope.armed = false;
        if (w.recording !== null) finishRun(w, w.runs[w.recording]);
      } else rearmErrF25(w, 'E01');
      emitF25(w, cmd.on ? 'SCOPE_ON' : 'SCOPE_OFF', 'INFO');
      return { ok: true };
    case 'setDiff': {
      if (!['none', 'L', 'R', 'S'].includes(cmd.at)) return { ok: false, code: 'UNKNOWN' };
      w.scope.ch1.at = cmd.at;
      w.scope.ch1.reversed = cmd.at !== 'none' && !!cmd.reversed;
      w.objects.ch1p.support = cmd.at === 'none' ? 'bench' : 'board01';
      if (!w.scope.ch1.reversed) rearmErrF25(w, 'E04');
      w.scope.lastCh1 = ch1True(w);
      return { ok: true };
    }
    case 'plugCurrent':
      if (cmd.on && w.slots.sense !== 'cs01') return { ok: false, code: 'NO_SENSOR' };
      w.scope.ch2.plugged = !!cmd.on;
      w.objects.ch2c.support = cmd.on ? 'board01' : 'bench';
      return { ok: true };
    case 'setVdiv': {
      const v = p.scope.vdivs.find((x) => Math.abs(x - num(cmd.v)) < 1e-9);
      if (v === undefined) return { ok: false, code: 'BAD_SCALE' };
      w.scope.ch1.vdiv = v;
      return { ok: true };
    }
    case 'setAdiv': {
      const a = p.scope.adivs.find((x) => Math.abs(x - num(cmd.a)) < 1e-9);
      if (a === undefined) return { ok: false, code: 'BAD_SCALE' };
      w.scope.ch2.adiv = a;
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
      return readCrossing(w, cmd.ch, num(cmd.level, 0), cmd.run);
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

function startWork(w: F25World): F25DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      const [ev, code] = PPE_ERR[k];
      bumpF25(w, `err:${ev}`);
      emitF25(w, code, 'WARN');
    }
    return { ok: false, code: 'PPE' };
  }
  w.ppe = true;
  emitF25(w, 'WORK_STARTED', 'INFO');
  return { ok: true };
}

const fmtOhm = (x: number) => `${String(r2(x)).replace('.', ',')} Ω`;

function inspect(w: F25World, target: string): F25DispatchResult {
  if (!w.objects[target]) return { ok: false, code: 'UNKNOWN' };
  w.evidence[`inspected:${target}`] = 1;
  const o = w.objects[target];
  const p = w.params;
  let params: Record<string, string | number> = {};
  if (o.kind === 'resistor') params = { nominal: fmtOhm(w.resistors[target].nominal), tol: `${Math.round(p.tolR * 100)} %` };
  if (o.kind === 'inductor') {
    const c = w.coils[target];
    params = { nominal: `${String(c.nominal).replace('.', ',')} H`, rl: fmtOhm(c.rNominal), sat: Number.isFinite(c.iSat) ? `${String(c.iSat).replace('.', ',')} A` : '—', tol: `${Math.round(p.tolL * 100)} %` };
  }
  if (o.kind === 'sensor') params = { r: fmtOhm(p.sensor.R), range: `±${String(w.sensor.range).replace('.', ',')} A` };
  if (o.kind === 'diode') params = { vf: `${String(w.diode.vf).replace('.', ',')} V`, imax: `${w.diode.iMax} A` };
  if (o.kind === 'supply') params = { vmax: `${p.supply.vMax} V`, ilim: `${p.supply.iLim} A` };
  emitF25(w, `INSPECT_${o.kind.toUpperCase()}`, 'INFO', params);
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

/** Pose de una pieza en la mano o soltada: el dominio decide si choca, si cae, si golpea. */
function setPose(w: F25World, id: string, pose: Pose, support: string | undefined, speed: number): F25DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'UNKNOWN' };
  if (!o.movable) {
    // Forzar un aparato atornillado: el gesto no lo mueve (F25-E14).
    errF25(w, 'E14', 'FORCED_FIXED', 'WARN', { id });
    return { ok: false, code: 'FIXED' };
  }
  if (support !== undefined && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'UNKNOWN' };
  const x = num(pose?.x, o.pose.x);
  const y = num(pose?.y, o.pose.y);
  let z = num(pose?.z, o.pose.z);
  // La mesada es un tope: nada la atraviesa (F25-E15).
  if (z < -0.2) {
    errF25(w, 'E15', 'BENCH_STOP', 'WARN', { id });
    z = 0;
  }
  // Lo que se lleva no se mete dentro de otra pieza apoyada (F25-E16); un cable sobre el núcleo de una bobina (F25-E40).
  if (support === 'hand' && (isModuleF25(w, id) || id === 'ch1p' || id === 'ch2c' || id === 'probes01')) {
    const mine = isModuleF25(w, id) ? moduleSolids(w, id, x, y, z) : [['body', box(x, y, z, 3, 2, 2)] as [string, ReturnType<typeof box>]];
    const hit = mine.flatMap(([, b]) => hitsAt(w, id, b))[0];
    if (hit) {
      const metal = !isModuleF25(w, id) && hit.obj in w.coils;
      errF25(w, metal ? 'E40' : 'E16', metal ? 'LEAD_ON_CORE' : 'PARTS_OVERLAP', 'WARN', { id, other: hit.obj });
      return { ok: false, code: 'COLLISION' };
    }
  }
  // Soltar en el aire, lejos de la mesada: cae por su peso (F25-E13); soltar con rapidez es un golpe (F25-E17).
  if (support === 'bench' && z > 3) {
    errF25(w, 'E13', 'DROPPED', 'WARN', { id, cm: Math.round(z) });
    z = 0;
  }
  if (support === 'bench' && speed > IMPACT_CMS) {
    errF25(w, 'E17', 'IMPACT', 'WARN', { id, v: Math.round(speed) });
    bumpF25(w, 'impact');
  }
  o.pose = { x, y, z, rotationRad: num(pose?.rotationRad, 0) };
  if (support !== undefined) o.support = support;
  return { ok: true };
}

function unsafe(w: F25World, code: string, event: string, what: string): F25DispatchResult {
  errF25(w, code, event, 'ALERT', { what });
  return { ok: false, code: 'UNSAFE' };
}

/** Interbloqueo: tocar el montaje con la fuente aplicada corta la fuente y la acción no se hace (F25-E31). */
function interlock(w: F25World, what: string): F25DispatchResult {
  w.supply.on = false;
  w.supply.limited = false;
  errF25(w, 'E31', 'INTERLOCK', 'ALERT', { what });
  bumpF25(w, 'interlock');
  return { ok: false, code: 'INTERLOCK' };
}

/** Tocar los bornes con la mano: con el circuito energizado la seguridad lo impide (F25-E18). */
function touchTerminal(w: F25World, target: 'L' | 'R' | 'S'): F25DispatchResult {
  if (!['L', 'R', 'S'].includes(target)) return { ok: false, code: 'UNKNOWN' };
  const live = target === 'S' ? w.supply.on : energizedF25(w);
  if (live) {
    errF25(w, 'E18', 'TOUCH_BLOCKED', 'ALERT', { at: target });
    if (!w.safety.block) w.safety.block = { code: 'TOUCH', since: w.timeS };
    return { ok: false, code: 'ENERGIZED' };
  }
  emitF25(w, 'TOUCH_SAFE', 'INFO', { at: target });
  return { ok: true };
}

// ─────────────────────────── Tablero ───────────────────────────

const SLOT_KIND: Record<SlotId, string[]> = { sense: ['sensor', 'jumper', 'resistor'], rs: ['resistor', 'jumper'], l: ['inductor'], d: ['diode'] };

/** ¿Está cerrado el lazo de carga (sensor o puente, resistor y bobina enchufados)? */
export const loopClosedF25 = (w: F25World) => Number.isFinite(senseBranchR(w)) && !!w.slots.rs && !!w.slots.l;

function placePart(w: F25World, id: string, slot: SlotId | null, reversed: boolean): F25DispatchResult {
  const o = w.objects[id];
  if (!o || !isModuleF25(w, id)) return { ok: false, code: 'UNKNOWN' };
  if (slot !== null && !SLOTS_F25.includes(slot)) return { ok: false, code: 'UNKNOWN' };
  if (slot && !SLOT_KIND[slot].includes(o.kind)) return { ok: false, code: 'WRONG_SLOT' };
  const from = slotOf(w, id);
  if (slot && w.slots[slot] && w.slots[slot] !== id) {
    errF25(w, 'E16', 'PARTS_OVERLAP', 'WARN', { id, other: w.slots[slot] as string });
    return { ok: false, code: 'SLOT_TAKEN' };
  }
  const changesLoop = from !== null || slot !== null;
  // Con la fuente aplicada, el interbloqueo corta la fuente y no deja tocar el montaje (F25-E31).
  if (changesLoop && poweredF25(w)) return interlock(w, id);
  const sameSpot = from === slot && slot !== null;
  if (sameSpot && ((slot === 'sense' && w.senseReversed === reversed) || (slot === 'd' && w.diodeReversed === reversed) || (slot !== 'sense' && slot !== 'd'))) return { ok: true };
  // Sacar la bobina (o abrir su lazo) con corriente: chispa y transitorio interrumpido (F25-E33 / E22).
  const pulling = from !== null && Math.abs(coilI(w)) >= w.params.arcI;
  if (pulling && o.kind === 'inductor') arc(w, w.coils[id], 'E33', V_ARC);
  if (from) w.slots[from] = null;
  if (slot) w.slots[slot] = id;
  if (slot === 'sense') w.senseReversed = o.kind === 'sensor' && reversed;
  if (slot === 'd') w.diodeReversed = reversed;
  if (from === 'l' && slot !== 'l') w.coils[id].i = 0;
  o.support = slot ? 'board01' : 'bench';
  // Sin sensor en su zócalo, el cable de la sonda de corriente queda suelto.
  if (w.slots.sense !== 'cs01' && w.scope.ch2.plugged) {
    w.scope.ch2.plugged = false;
    w.objects.ch2c.support = 'bench';
  }
  if (slot === 'sense' && w.senseReversed) emitF25(w, 'SENSOR_REVERSED', 'WARN');
  if (slot === 'sense' && !w.senseReversed) rearmErrF25(w, 'E24');
  if (slot === 'd') emitF25(w, w.diodeReversed ? 'DIODE_REVERSED' : 'DIODE_FORWARD', w.diodeReversed ? 'WARN' : 'INFO');
  if (from === 'd' || (slot === 'd' && !w.diodeReversed)) rearmErrF25(w, 'E32');
  if (from === 'rs' || slot === 'rs') {
    rearmErrF25(w, 'E21');
    rearmErrF25(w, 'E29');
  }
  emitF25(w, slot ? 'PART_PLACED' : 'PART_REMOVED', 'INFO', { id, slot: slot ?? '—' });
  w.configVersion++;
  const run = recordingF25(w);
  if (run && !run.flags.includes('R_CHANGED')) run.flags.push('R_CHANGED');
  if (!pulling || o.kind === 'inductor') return { ok: true };
  // Otra pieza del lazo con corriente: el lazo se abre ahora (si no hay ruta de descarga, chispa).
  solveLive(w);
  checkArc(w, 'E22');
  return { ok: true };
}

function supplyPower(w: F25World, on: boolean): F25DispatchResult {
  w.supply.on = on;
  w.supply.phaseT0 = w.timeS;
  emitF25(w, on ? 'SUPPLY_ON' : 'SUPPLY_OFF', 'INFO');
  if (!on) {
    for (const c of ['E21', 'E29', 'E32']) rearmErrF25(w, c);
    rearmErrF25(w, 'E19');
  }
  if (on && w.sw.pos === 'charge') checkLoop(w);
  return { ok: true };
}

/** Cargar la bobina sin ruta de retorno: el lazo está abierto y la corriente es nula (F25-E26). */
function checkLoop(w: F25World) {
  if (!loopClosedF25(w)) errF25(w, 'E26', 'NO_RETURN', 'WARN');
  else rearmErrF25(w, 'E26');
}

function setSwitch(w: F25World, pos: string): F25DispatchResult {
  if (pos !== 'charge' && pos !== 'open' && pos !== 'discharge') return { ok: false, code: 'UNKNOWN' };
  if (w.sw.pos === pos) return { ok: true };
  w.sw.pos = pos;
  w.sw.changedT = w.timeS;
  emitF25(w, pos === 'charge' ? 'SWITCH_CHARGE' : pos === 'discharge' ? 'SWITCH_DISCHARGE' : 'SWITCH_OPEN', 'INFO');
  if (pos === 'charge' && w.supply.on) {
    checkLoop(w);
    // Ensayo de ascenso con corriente residual del anterior (F25-E39).
    const i = Math.abs(coilI(w));
    if (i > 0.05) {
      errF25(w, 'E39', 'RESIDUAL_CURRENT', 'WARN', { a: r3(i) });
      w.evidence.residualAt = w.timeS + 1e-6;
    } else rearmErrF25(w, 'E39');
  }
  return { ok: true };
}

// ─────────────────────────── Multímetro y sonda de corriente ───────────────────────────

function meterChecks(w: F25World) {
  const m = w.meter;
  // Voltímetro en serie: el lazo queda casi abierto por sus 10 MΩ (F25-E27).
  if (m.mode === 'V' && m.probes === 'series') errF25(w, 'E27', 'VOLTMETER_SERIES', 'WARN');
  else rearmErrF25(w, 'E27');
  // Amperímetro en paralelo: cortocircuito protegido por el fusible (F25-E28).
  if (m.mode === 'A' && ['L', 'R', 'source'].includes(m.probes)) errF25(w, 'E28', 'AMMETER_PARALLEL', 'ALERT');
  else rearmErrF25(w, 'E28');
  m.settleUntil = w.timeS + w.params.dmm.settleS;
}

function setMeterMode(w: F25World, mode: MeterMode): F25DispatchResult {
  if (!['off', 'V', 'A', 'ohm'].includes(mode)) return { ok: false, code: 'UNKNOWN' };
  // Cambiar la función con el multímetro intercalado en serie y la fuente aplicada abre o cambia el lazo energizado.
  if (w.meter.probes === 'series' && poweredF25(w) && mode !== w.meter.mode) return interlock(w, 'dmm01');
  w.meter.mode = mode;
  if (mode !== 'off') rearmErrF25(w, 'E01');
  meterChecks(w);
  return { ok: true };
}

function placeProbes(w: F25World, at: ProbeAt): F25DispatchResult {
  if (!['none', 'L', 'R', 'series', 'source'].includes(at)) return { ok: false, code: 'UNKNOWN' };
  // Intercalar o sacar las puntas del lazo con la fuente aplicada (F25-E31).
  if ((at === 'series' || w.meter.probes === 'series') && at !== w.meter.probes && poweredF25(w)) return interlock(w, 'probes01');
  w.meter.probes = at;
  w.objects.probes01.support = at === 'none' ? 'bench' : 'board01';
  meterChecks(w);
  w.configVersion++;
  return { ok: true };
}

/** Cero de la sonda de corriente: con corriente circulando el cero queda corrido (F25-E03). */
function zeroProbe(w: F25World): F25DispatchResult {
  if (!w.scope.ch2.plugged || w.slots.sense !== 'cs01') return { ok: false, code: 'NO_SENSOR' };
  const now = w.sensor.gain * sensorTrueF25(w);
  if (Math.abs(sensorTrueF25(w)) > 0.02) {
    w.sensor.offset = sig(-now, 6);
    w.evidence.badZero = 1;
    errF25(w, 'E03', 'ZERO_UNDER_CURRENT', 'WARN', { a: r3(now) });
  } else {
    w.sensor.offset = 0;
    w.evidence.badZero = 0;
    rearmErrF25(w, 'E03');
    flagF25(w, 'probeZeroed');
    emitF25(w, 'PROBE_ZEROED', 'INFO');
  }
  w.probeZeroed = true;
  return { ok: true };
}

/** Calibración de la ganancia contra el amperímetro en serie, con la corriente estable (escenario S12). */
function calibrateProbe(w: F25World): F25DispatchResult {
  if (!w.scope.ch2.plugged || w.slots.sense !== 'cs01') return { ok: false, code: 'NO_SENSOR' };
  if (!(w.meter.mode === 'A' && w.meter.probes === 'series' && w.meter.fuseOk)) return { ok: false, code: 'NEED_AMMETER' };
  if (Math.abs(w.live.iSense) < 0.3 || Math.abs(idealVLF25(w)) > 0.05) return { ok: false, code: 'NEED_STEADY' };
  w.sensor.gain = 1;
  w.probeCalibrated = true;
  flagF25(w, 'probeCalibrated');
  emitF25(w, 'PROBE_CALIBRATED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── Cierre ───────────────────────────

function closeStation(w: F25World): F25DispatchResult {
  if (w.recording !== null) stopScope(w);
  if (w.supply.on) return unsafe(w, 'E19', 'UNSAFE_CLOSE', 'supply01');
  if (Math.abs(coilI(w)) > OFF_I) return unsafe(w, 'E34', 'MAGNETIC_ENERGY_LEFT', w.slots.l ?? 'l300');
  if (w.safety.block) return { ok: false, code: 'BLOCKED' };
  w.evidence.stationClosed = Math.max(0.01, w.timeS);
  emitF25(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F25World): F25DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (b.code === 'TOUCH' && energizedF25(w)) return { ok: false, code: 'STILL_ENERGIZED' };
  w.safety.block = null;
  emitF25(w, 'BLOCK_CLEARED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── Osciloscopio ───────────────────────────

/** Montaje actual (o el del registro). */
export function setupOfF25(w: F25World, run?: ScopeRun): F25Setup {
  if (run) return run.setup;
  const R = trueRtotF25(w);
  return {
    sense: w.slots.sense, rs: w.slots.rs, coil: w.slots.l, diode: w.slots.d, senseReversed: w.senseReversed, diodeReversed: w.diodeReversed,
    switchPos: w.sw.pos, supplyOn: w.supply.on, supplyMode: w.supply.mode, supplyV: w.supply.setV, freqHz: w.supply.freqHz, run: 0,
    i0: sig(coilI(w)), trueRtot: sig(num(R)), trueL: w.slots.l ? w.coils[w.slots.l].L : 0, trueTau: sig(num(trueTauF25(w))),
  };
}

const rateOf = (w: F25World, tdiv = w.scope.tdiv) => w.params.scope.ptsPerDiv / tdiv;

/** Tensión verdadera que ve la sonda diferencial (V). */
function ch1True(w: F25World): number {
  const at = w.scope.ch1.at;
  if (at === 'none') return 0;
  return (w.scope.ch1.reversed ? -1 : 1) * pairVoltageF25(w, at);
}

function newRun(w: F25World, t: number, triggered: boolean): ScopeRun {
  const id = (w.runOrder[w.runOrder.length - 1] ?? 0) + 1;
  const s = w.scope;
  const p = w.params.scope;
  const rate = rateOf(w);
  const setup = { ...setupOfF25(w), run: id };
  const flags: string[] = [];
  if (s.ch1.at === 'none') flags.push('ch1:UNPLUGGED');
  if (!s.ch2.plugged || w.slots.sense !== 'cs01') flags.push('ch2:UNPLUGGED');
  if (s.ch1.reversed) flags.push('ch1:INVERTED');
  if (w.senseReversed && w.slots.sense === 'cs01') flags.push('ch2:INVERTED_I');
  if (!w.probeZeroed) flags.push('ch2:NO_ZERO');
  if (w.evidence.badZero) flags.push('ch2:BAD_ZERO');
  if (!w.probeCalibrated) flags.push('ch2:UNCERTIFIED');
  if (!triggered) flags.push('NO_TRIGGER');
  const tau = setup.trueTau;
  if (tau > 0) {
    if (tau * rate < 10) flags.push('LOW_RATE');
    if (p.divsT * s.tdiv < 3 * tau) flags.push('SHORT_WINDOW');
  }
  if (w.meter.probes === 'series' && w.meter.mode === 'V') flags.push('SERIES_V');
  if (w.meter.mode === 'A' && ['L', 'R', 'source'].includes(w.meter.probes) && w.meter.fuseOk) flags.push('SHORT');
  if (w.diodeReversed && w.slots.d) flags.push('DIODE_REV');
  if (triggered && s.trigger === 'rise' && Math.abs(setup.i0) > 0.05) flags.push('RESIDUAL');
  w.trial++;
  const run: ScopeRun = {
    id, t0: t, tEnd: t, tdiv: s.tdiv, rateHz: rate, nPlanned: p.divsT * p.ptsPerDiv + 1, triggered, trigger: s.trigger,
    at: s.ch1.at, plugged: s.ch2.plugged && w.slots.sense === 'cs01', div: { ch1: s.ch1.vdiv, ch2: s.ch2.adiv },
    ch: { ch1: [], ch2: [] },
    lsb: { ch1: (s.ch1.vdiv * p.divsV) / 1024, ch2: (s.ch2.adiv * p.divsV) / 1024 },
    flags, trial: w.trial, setup, done: false, lagY: probeOutputF25(w),
  };
  w.runs[id] = run;
  w.runOrder.push(id);
  while (w.runOrder.length > MAX_RUNS) delete w.runs[w.runOrder.shift() as number];
  w.recording = id;
  s.armed = false;
  return run;
}

function armScope(w: F25World): F25DispatchResult {
  if (!w.scope.on) {
    // Registrar con el instrumento apagado: no hay lecturas nuevas (F25-E01).
    errF25(w, 'E01', 'INSTRUMENT_OFF', 'WARN', { inst: 'scope01' });
    return { ok: false, code: 'SCOPE_OFF' };
  }
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (w.scope.trigger === 'off') {
    const run = newRun(w, w.timeS, false);
    emitF25(w, 'SCOPE_RUNNING', 'INFO', { run: run.id });
    return { ok: true, value: run.id };
  }
  w.scope.armed = true;
  w.scope.lastCh1 = ch1True(w);
  emitF25(w, 'SCOPE_ARMED', 'INFO');
  return { ok: true };
}

function stopScope(w: F25World): F25DispatchResult {
  w.scope.armed = false;
  const run = recordingF25(w);
  if (!run) return { ok: true };
  finishRun(w, run);
  return { ok: true, value: run.id };
}

function finishRun(w: F25World, run: ScopeRun) {
  run.done = true;
  run.tEnd = w.timeS;
  w.recording = null;
  emitF25(w, 'SCOPE_STOPPED', 'INFO', { run: run.id, n: run.ch.ch1.length });
}

/** Guarda una muestra de un canal en cuentas del conversor, con su recorte. */
function pushSample(w: F25World, run: ScopeRun, ch: 'ch1' | 'ch2', v: number) {
  const p = w.params;
  const range = (run.div[ch] * p.scope.divsV) / 2;
  let x = v;
  if (p.scientificMode === 'REALISTIC') x += gaussF25(w) * ((ch === 'ch1' ? 0.01 : 0.002) + 0.5 * run.lsb[ch]) * p.noiseFactor;
  const sat = ch === 'ch2' && run.plugged && Math.abs(v) >= w.sensor.range * 1.0199;
  if (Math.abs(x) > range || sat) {
    if (Math.abs(x) > range) x = Math.sign(x) * range;
    const f = `${ch}:CLIPPED`;
    if (!run.flags.includes(f)) run.flags.push(f);
  }
  run.ch[ch].push(Math.round(x / run.lsb[ch]));
}

/** Muestra los dos canales en el instante actual del tramo. */
function sample(w: F25World, run: ScopeRun) {
  pushSample(w, run, 'ch1', run.at === 'none' ? 0 : ch1True(w));
  let y = 0;
  if (run.plugged) {
    const x = probeOutputF25(w);
    const lag = w.sensor.lagS;
    if (lag > 0) {
      const k = 1 - Math.exp(-1 / (run.rateHz * lag));
      run.lagY += (x - run.lagY) * k;
      y = run.lagY;
    } else y = x;
  }
  pushSample(w, run, 'ch2', y);
}

/** Señal de un canal (V o A) con sus instantes (s, desde t = 0 del registro). */
export function channelF25(run: ScopeRun, ch: 'ch1' | 'ch2'): { t: number[]; x: number[] } {
  const a = run.ch[ch] ?? [];
  return { t: a.map((_, k) => k / run.rateHz), x: a.map((v) => v * run.lsb[ch]) };
}

/** Primer cruce del nivel en un canal (s desde t = 0), interpolado entre muestras; NaN si no cruza. */
export function crossingF25(run: ScopeRun, ch: 'ch1' | 'ch2', level: number): number {
  const { t, x } = channelF25(run, ch);
  for (let k = 1; k < x.length; k++) {
    const a = x[k - 1] - level;
    const b = x[k] - level;
    if (a === 0) return t[k - 1];
    if (a * b < 0 || b === 0) return t[k - 1] + (t[k] - t[k - 1]) * (a / (a - b));
  }
  return NaN;
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF25['kind'], string> = { volt: 'V', amp: 'I', ohm: 'R', trace: 'c', crossing: 't' };

function addReading(w: F25World, r: Omit<ReadingF25, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number; trial?: number }): ReadingF25 {
  const n = w.readingOrder.length + 1;
  const { trial, ...rest } = r;
  const reading: ReadingF25 = { ...rest, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${trial ?? w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (!Number.isFinite(reading.uncertainty)) reading.uncertainty = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const FLAG_ERR: Record<string, [string, string]> = {
  UNPLUGGED: ['E02', 'NO_SIGNAL'],
  NO_ZERO: ['E03', 'NOT_ZEROED'],
  BAD_ZERO: ['E03', 'NOT_ZEROED'],
  INVERTED: ['E04', 'DIFF_REVERSED'],
  CLIPPED: ['E05', 'OUT_OF_RANGE'],
  ADJUSTED: ['E06', 'ADJUST_DURING_RUN'],
  UNSTABLE: ['E06', 'READ_BEFORE_STABLE'],
  TRANSIENT: ['E06', 'METER_TRANSIENT'],
  SCALE_CHANGED: ['E07', 'SCALE_DURING_RUN'],
  INVERTED_I: ['E24', 'SENSOR_REVERSED'],
  LOW_RATE: ['E25', 'LOW_RATE'],
  SHORT_WINDOW: ['E25', 'LOW_RATE'],
  SERIES_V: ['E27', 'VOLTMETER_SERIES'],
  SHORT: ['E28', 'AMMETER_PARALLEL'],
  DIODE_REV: ['E32', 'DIODE_REVERSED_LIMIT'],
  INTERRUPTED: ['E33', 'RUN_INTERRUPTED'],
  SATURATED: ['E38', 'CORE_SATURATED'],
  RESIDUAL: ['E39', 'RESIDUAL_CURRENT'],
};
export const FLAG_ERR_F25 = FLAG_ERR;

const raiseFlags = (w: F25World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF25(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF25(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

const KIND_OF: Record<Exclude<MeterMode, 'off'>, ReadingF25['kind']> = { V: 'volt', A: 'amp', ohm: 'ohm' };

function readMeter(w: F25World): F25DispatchResult {
  const m = w.meter;
  const p = w.params;
  if (m.mode === 'off') {
    errF25(w, 'E01', 'INSTRUMENT_OFF', 'WARN', { inst: 'dmm01' });
    return { ok: false, code: 'METER_OFF' };
  }
  if (m.probes === 'none') return { ok: false, code: 'NO_PROBES' };
  const d = meterDisplayF25(w);
  const qf = d.flags.filter((f) => f !== 'OL');
  if (w.timeS < m.settleUntil) qf.push('UNSTABLE');
  if ((m.mode === 'V' || m.mode === 'A') && w.slots.l && Math.abs(idealVLF25(w)) > 0.05) qf.push('TRANSIENT');
  raiseFlags(w, qf, 'dmm01');
  const kind = KIND_OF[m.mode];
  const res = m.mode === 'V' ? p.dmm.vRes : m.mode === 'A' ? p.dmm.aRes : p.dmm.ohmRes;
  let trueValue = 0;
  if (m.mode === 'V') trueValue = m.probes === 'series' ? 0 : pairVoltageF25(w, m.probes);
  else if (m.mode === 'A') trueValue = w.live.iMeter;
  else if (m.probes === 'R' && w.slots.rs) trueValue = w.resistors[w.slots.rs].R;
  else if (m.probes === 'L' && w.slots.l) trueValue = w.coils[w.slots.l].R;
  const u = m.mode === 'V' ? Math.max(p.uB.volt, res / Math.sqrt(3)) + 0.005 * Math.abs(num(d.v)) : m.mode === 'A' ? Math.max(p.uB.amp, res / Math.sqrt(3)) + 0.01 * Math.abs(num(d.v)) : p.uB.ohmAbs + Math.abs(num(d.v)) * p.uB.ohmRel;
  const r = addReading(w, {
    kind, instrumentId: 'dmm01', value: d.v, unit: d.unit === '' ? 'V' : d.unit, resolution: res, uncertainty: sig(u, 4), sourceObjectIds: ['dmm01', 'probes01'],
    qualityFlags: [...qf, ...(d.flags.includes('OL') ? ['OL'] : [])], trueValue: sig(trueValue), target: m.probes, aux: null, setup: setupOfF25(w),
  });
  emitF25(w, 'METER_READ', warnIf(qf), { v: d.v, unit: d.unit });
  return { ok: true, id: r.id, value: d.v };
}

const runFor = (w: F25World, runId?: number) => {
  const id = runId ?? w.runOrder[w.runOrder.length - 1];
  return id !== undefined ? w.runs[id] : undefined;
};

const CURSOR_FLAGS = ['CLIPPED', 'UNPLUGGED', 'NO_ZERO', 'BAD_ZERO', 'INVERTED', 'INVERTED_I', 'ADJUSTED', 'SCALE_CHANGED', 'R_CHANGED', 'INTERRUPTED', 'LIMITED', 'DIODE_REV', 'SERIES_V', 'SHORT', 'SATURATED', 'RESIDUAL', 'UNCERTIFIED'];
const CROSS_FLAGS = [...CURSOR_FLAGS, 'LOW_RATE', 'SHORT_WINDOW', 'NO_TRIGGER'];

function runFlags(run: ScopeRun, ch: 'ch1' | 'ch2', relevant: string[]): string[] {
  const all = [...run.flags.filter((f) => !f.includes(':')), ...run.flags.filter((f) => f.startsWith(`${ch}:`)).map((f) => f.slice(4))];
  return [...new Set(all.filter((f) => relevant.includes(f)))];
}

function scopeRead(w: F25World, ch: string, runId: number | undefined): ScopeRun | F25DispatchResult {
  if (ch !== 'ch1' && ch !== 'ch2') return { ok: false, code: 'UNKNOWN' };
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.ch[ch].length < 2) return { ok: false, code: 'NO_DATA' };
  return run;
}

const chTarget = (run: ScopeRun, ch: 'ch1' | 'ch2') => (ch === 'ch1' ? run.at : run.plugged ? 'I' : 'none');

function readCursor(w: F25World, ch: 'ch1' | 'ch2', tS: number, runId?: number): F25DispatchResult {
  const got = scopeRead(w, ch, runId);
  if (!('id' in got) || !('ch' in got)) return got as F25DispatchResult;
  const run = got;
  const n = run.ch[ch].length;
  const k = Math.max(0, Math.min(n - 1, Math.round(tS * run.rateHz)));
  const qf = runFlags(run, ch, CURSOR_FLAGS);
  raiseFlags(w, qf, 'scope01');
  const value = sig(run.ch[ch][k] * run.lsb[ch], 6);
  const tk = sig(k / run.rateHz, 6);
  const uB = ch === 'ch1' ? w.params.uB.volt : w.params.uB.probeA;
  const r = addReading(w, {
    kind: 'trace', instrumentId: 'scope01', value, unit: ch === 'ch1' ? 'V' : 'A', resolution: run.lsb[ch], uncertainty: sig(Math.max(uB, run.lsb[ch] / Math.sqrt(3)) + 0.02 * run.div[ch], 4),
    sourceObjectIds: ['scope01', ch === 'ch1' ? 'ch1p' : 'ch2c'], qualityFlags: qf, trueValue: value, channel: ch, target: chTarget(run, ch), aux: tk, run: run.id, setup: setupOfF25(w, run), trial: run.trial,
    valid: !qf.includes('UNPLUGGED'),
  });
  emitF25(w, 'CURSOR_READ', warnIf(qf), { v: value, s: tk, u: ch === 'ch1' ? 'V' : 'A' });
  return { ok: true, id: r.id, value };
}

function readCrossing(w: F25World, ch: 'ch1' | 'ch2', level: number, runId?: number): F25DispatchResult {
  const got = scopeRead(w, ch, runId);
  if (!('id' in got) || !('ch' in got)) return got as F25DispatchResult;
  const run = got;
  const tc = crossingF25(run, ch, level);
  if (!Number.isFinite(tc)) return { ok: false, code: 'NO_CROSSING' };
  const qf = runFlags(run, ch, CROSS_FLAGS);
  raiseFlags(w, qf, 'scope01');
  const res = 1 / run.rateHz;
  const value = sig(quantizeReading(tc, res / 10), 6);
  const r = addReading(w, {
    kind: 'crossing', instrumentId: 'scope01', value, unit: 's', resolution: res, uncertainty: sig(res / Math.sqrt(6) + 0.005 * value, 4),
    sourceObjectIds: ['scope01', ch === 'ch1' ? 'ch1p' : 'ch2c'], qualityFlags: qf, trueValue: value, channel: ch, target: chTarget(run, ch), aux: r3(level), run: run.id, setup: setupOfF25(w, run), trial: run.trial,
  });
  emitF25(w, 'CROSSING_READ', warnIf(qf), { s: value, v: r3(level), u: ch === 'ch1' ? 'V' : 'A' });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Paso ───────────────────────────

/** Próximo flanco de la cuadrada después de t (s), o Infinity. */
function nextEdge(w: F25World, t: number): number {
  const s = w.supply;
  if (!s.on || s.mode !== 'square') return Infinity;
  const half = 1 / (2 * s.freqHz);
  const k = Math.floor((t - s.phaseT0) / half + 1e-9) + 1;
  return s.phaseT0 + k * half;
}

/** Corriente de la fuente en límite: decide qué error de montaje la causó. */
function limitCause(w: F25World) {
  const d = Math.abs(w.live.iDiode);
  if (w.slots.d && w.diodeReversed && d > 0.1) return ['E32', 'DIODE_REVERSED_LIMIT'];
  if (w.meter.mode === 'A' && ['L', 'R', 'source'].includes(w.meter.probes)) return null;
  if (!w.slots.rs || w.slots.rs === 'jumper01') return ['E21', 'SHORTED_COIL'];
  return ['E29', 'CURRENT_LIMIT'];
}

export function stepF25World(w: F25World): void {
  const p = w.params;
  const dt = p.dtS;
  const tStart = w.timeS;
  const tEnd = tStart + dt;
  w.tick++;
  w.supply.limited = false;
  let t = tStart;
  let guard = 0;
  while (t < tEnd - 1e-12 && guard++ < 20000) {
    w.timeS = t;
    const i = coilI(w);
    // Sobretensión que quedó de un cambio (red abierta con corriente): chispa.
    checkArc(w, 'E22');
    const net = netFor(w, t, coilI(w));
    const V = solveNodes(net, coilI(w));
    if (net.cc !== null) {
      w.supply.limited = true;
      solveLive(w);
      const cause = limitCause(w);
      if (cause) errF25(w, cause[0], cause[1], cause[0] === 'E32' ? 'ALERT' : 'WARN');
      const r = recordingF25(w);
      if (r && !r.flags.includes('LIMITED')) r.flags.push('LIMITED');
    }
    void i;
    // Fusible del amperímetro.
    const am = net.els.find((e) => e.tag === 'ammeter');
    const sense = net.els.find((e) => e.tag === 'sense');
    const iMeter = am ? elI(am, V) : w.meter.probes === 'series' && w.meter.mode === 'A' && sense ? elI(sense, V) : 0;
    if (w.meter.mode === 'A' && w.meter.fuseOk && Math.abs(iMeter) > p.dmm.fuseA) {
      w.live.iMeter = iMeter;
      checkFuse(w);
      continue;
    }
    // Disparo: flanco del CH1 a través del nivel.
    const s = w.scope;
    if (s.armed && w.recording === null) {
      solveLiveAt(w, V, net);
      const v = ch1True(w);
      const L = s.trigger === 'fall' ? -p.scope.trigLevel : p.scope.trigLevel;
      const fire = s.trigger === 'rise' ? s.lastCh1 < L && v >= L : s.trigger === 'fall' ? s.lastCh1 > L && v <= L : false;
      s.lastCh1 = v;
      if (fire) {
        const run = newRun(w, t, true);
        emitF25(w, 'SCOPE_TRIGGERED', 'INFO', { run: run.id });
      }
    }
    // Muestras que caen en este instante.
    const run = recordingF25(w);
    let tNext = Math.min(tEnd, nextEdge(w, t));
    if (run) {
      let k = run.ch.ch1.length;
      if (k < run.nPlanned && run.t0 + k / run.rateHz <= t + 1e-12) solveLiveAt(w, V, net);
      while (k < run.nPlanned && run.t0 + k / run.rateHz <= t + 1e-12) {
        sample(w, run);
        const cid = w.slots.l;
        if (cid && Number.isFinite(w.coils[cid].iSat) && Math.abs(w.coils[cid].i) > w.coils[cid].iSat && !run.flags.includes('SATURATED')) run.flags.push('SATURATED');
        k++;
      }
      if (k >= run.nPlanned || k >= MAX_SAMPLES) finishRun(w, run);
      else tNext = Math.min(tNext, run.t0 + k / run.rateHz);
    } else if (s.armed) tNext = Math.min(tNext, t + 1 / rateOf(w));
    const active = w.supply.on || Math.abs(coilI(w)) > 1e-9;
    if (active) tNext = Math.min(tNext, t + H_ACTIVE);
    if (tNext <= t) tNext = Math.min(tEnd, t + 1e-9);
    const used = advanceSegment(w, net, tNext - t);
    t += Math.min(used, tNext - t);
  }
  w.timeS = r6(tEnd);
  if (!w.supply.limited) for (const c of ['E21', 'E29', 'E32']) rearmErrF25(w, c);
  solveLive(w);
  checkFuse(w);
}

/** Tensiones de nodo resueltas en el instante del tramo (para el disparo y las muestras). */
function solveLiveAt(w: F25World, V: Record<Node | 'GND', number>, net: Net) {
  const find = (tag: string) => net.els.find((e) => e.tag === tag);
  const sense = find('sense');
  const d = find('diode');
  const am = find('ammeter');
  w.live = {
    vS: V.S, vN1: V.N1, vN2: V.N2, vN3: V.N3, iS: supplyCurrent(net, V), iSense: sense ? elI(sense, V) : 0, iL: coilI(w),
    iDiode: d ? elI(d, V) : 0, iMeter: am ? elI(am, V) : w.meter.probes === 'series' && w.meter.mode === 'A' && sense ? elI(sense, V) : 0,
  };
}

const r6 = (x: number) => Math.round(x * 1e6) / 1e6;

export function runF25For(w: F25World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF25World(w);
}

export function f25Summary(w: F25World) {
  return {
    i: r3(coilI(w)),
    on: w.supply.on,
    sw: w.sw.pos,
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

export type { DiffAt };
export { GEOF25 };
