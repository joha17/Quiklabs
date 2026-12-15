/**
 * Mundo de F27 — circuito RLC serie: resonancia y amortiguamiento. Paso lógico fijo de 0,05 s (§6); la escena solo
 * dibuja este estado y envía hechos del gesto.
 *
 * - Topología REAL del protoboard: el lazo va desde la fila donde se clavó el cable del generador hasta GND (o hasta la
 *   fila donde quedó la pinza de masa del osciloscopio, que es tierra). Un zócalo vacío abre el lazo; la pinza en la
 *   fila del generador lo cortocircuita (F27-E24); un resistor en el zócalo `p` queda en paralelo con el generador.
 * - Circuito resuelto EXACTO por tramos (`models/f27/circuit.ts`): senoide por fasores más la exponencial de la matriz
 *   del lazo; la onda cuadrada se corta en cada flanco. Ningún integrador con paso fijo toca una oscilación de kHz.
 * - Tensiones de nodo como formas lineales de (fuente de Thévenin, corriente, tensión de los capacitores): el
 *   osciloscopio las muestrea en cualquier instante y el multímetro integra su cuadrado (valor eficaz verdadero).
 * - No idealidades (modo realista): tolerancias, resistencia de la bobina, ESR, saturación del núcleo, calentamiento
 *   de los resistores, ruido de las puntas, inductancia de los cables y error de calibración del generador.
 */
import type { F27Command, F27DispatchResult, PpeItem } from './commands';
import type {
  ClipAt, F27Object, F27Params, F27Setup, F27World, LeadsAt, MeterMode, PartState, Pose, ReadingF27, RowId, ScopeRun, SlotId, TipAt,
} from './types';
import { ROWS, SERIES_SLOTS } from './types';
import { hashRandom } from '../core/rng';
import { bumpF27, emitF27, errF27, flagF27, gaussF27, rearmErrF27 } from './events';
import { capEnergyF27, conservedTotalsF27 } from './conservation';
import { quantizeReading } from '../instruments/force-sensor';
import {
  cx, evalSum, intProduct, solveLoop, sourceTerms, steadyCurrentAmp, segmentIntegrals, stateAt, type LoopModel, type LoopSolution, type Term,
} from '../models/f27/circuit';
import { resonanceHz } from '../models/f27/equations';

export { emitF27, latchF27, rearmF27, bumpF27, flagF27, errF27 } from './events';
export { conservedTotalsF27, capEnergyF27 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const sig = (x: number, n = 6) => (x === 0 || !Number.isFinite(x) ? 0 : Number(x.toPrecision(n)));
const TAU = 2 * Math.PI;

/** Muestras máximas por canal y registros guardados. */
const MAX_SAMPLES = 1000;
const MAX_RUNS = 24;
/** Tensión bajo la cual un capacitor se considera descargado y seguro de manipular (V). */
const SAFE_CAP_V = 0.5;
/** Resistencia de la pinza de masa (Ω). */
const R_CLIP = 0.02;
/** Constante de la media del valor eficaz del multímetro (s). */
const METER_TAU = 0.3;
/** El régimen se considera estacionario cuando el transitorio cayó a 1 % (e^{−αt} < 0,01). */
const SETTLE_LN = Math.log(100);

/** Escenarios docentes (§10). */
export const SF27 = {
  BASE: 'F27-S01_nominal',
  ZERO: 'F27-S02_lcr_offset',
  RANGE: 'F27-S03_reduced_range',
  TOL: 'F27-S04_tolerance_limit',
  DELAY: 'F27-S05_sensor_delay',
  INVERTED: 'F27-S06_inverted_probe',
  MISPLACED: 'F27-S07_misplaced_setup',
  ALT: 'F27-S08_alt_components',
  IDEAL: 'F27-S09_ideal',
  LOSSY: 'F27-S10_lossy',
  RESUME: 'F27-S11_interrupted',
  UNCAL: 'F27-S12_uncalibrated',
} as const;

export interface F27WorldSpec {
  objects: F27Object[];
  scenarios: string[];
  mode: string;
}

const ROW_IDX: Record<RowId, number> = { IN: 0, S: 1, N1: 2, N2: 3, GND: 4 };
/** Fila de arriba (lado del generador) de cada zócalo en serie. */
const SLOT_FROM: Record<string, number> = { in: 0, s1: 1, s2: 2, s3: 3 };

// ─────────────────────────── Creación ───────────────────────────

export function createF27World(spec: F27WorldSpec, seed: number, params: F27Params): F27World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F27Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const p: F27Params = structuredClone(params);
  if (has(SF27.IDEAL)) {
    p.scientificMode = 'CURRICULAR';
    p.noiseFactor = 0;
  }
  if (has(SF27.LOSSY)) {
    p.rCoil = 120;
    p.esr = 2;
  }
  if (has(SF27.ZERO)) {
    p.lcr.offR *= 8;
    p.lcr.offL *= 8;
  }
  if (has(SF27.RANGE)) {
    p.scope.vdivs = p.scope.vdivs.filter((v) => v >= 0.2);
    p.gen.vppMax = 5;
  }
  if (has(SF27.DELAY)) {
    p.lcr.settleS = 3;
    p.dmm.settleS = 3;
  }
  if (has(SF27.UNCAL)) p.lcr.scale = 1.03;
  const realistic = p.scientificMode === 'REALISTIC';
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  /** Desvío de un componente dentro de su tolerancia (o en el límite, S04). */
  const dev = (k: string, tol: number, sign = 1) => (has(SF27.TOL) ? 1 + sign * tol : realistic ? 1 + 2 * tol * 0.8 * h(k) : 1);
  const P = p.parts;
  const lNom = has(SF27.ALT) ? 0.15 : P.l100m;
  const cNom = has(SF27.ALT) ? 68e-9 : P.c100n;
  const base = (kind: PartState['kind'], nominal: number, value: number, rs: number, extra: Partial<PartState> = {}): PartState => ({
    kind, nominal, value, rs, v: 0, polarized: false, ratingW: kind === 'R' ? p.ratingW : 0, tempC: p.thermal.ambientC, isat: 0, knocked: false, lf: 1, burned: false, ...extra,
  });
  const res = (id: string, n: number) => base('R', n, sig(n * dev(id, p.tolR)), 0);
  const parts: Record<string, PartState> = {
    r10: res('r10', P.r10),
    r100: res('r100', P.r100),
    r680: res('r680', P.r680),
    r2k2: res('r2k2', P.r2k2),
    l100m: base('L', lNom, sig(lNom * dev('l100m', p.tolL, -1)), realistic ? sig(p.rCoil * (1 + 0.1 * h('rl'))) : has(SF27.LOSSY) ? p.rCoil : 0, { isat: p.isat }),
    c100n: base('C', cNom, sig(cNom * dev('c100n', p.tolC)), realistic ? p.esr : has(SF27.LOSSY) ? p.esr : 0),
    c220n: base('C', P.c220n, sig(P.c220n * dev('c220n', p.tolC)), realistic ? p.esr : 0),
    c10u: base('C', P.c10u, sig(P.c10u * dev('c10u', 0.2)), realistic ? 1.5 : 0, { polarized: true }),
    jw1: base('J', 0, p.rJumper, 0),
    jw2: base('J', 0, p.rJumper, 0),
  };
  const slots: Record<SlotId, string | null> = { in: null, s1: null, s2: null, s3: null, p: null };
  let lead: F27World['lead'] = 'IN';
  if (has(SF27.MISPLACED)) {
    // Montaje heredado de otro grupo: el cable en la fila S y el resistor arriba (R-L-C), sin puente en la entrada.
    lead = 'S';
    slots.s1 = 'r100';
    slots.s2 = 'l100m';
    slots.s3 = 'c100n';
  }
  if (has(SF27.RESUME)) parts.c100n.v = 3;
  const w: F27World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects, parts, slots, lead, key: false,
    loopI: 0, peakI: 0,
    gen: {
      on: false, mode: 'sine', freq: 1000, vpp: 4, outZ: '50', phase0: 0, phaseT0: 0, changedT: 0, tripped: false,
    },
    scope: {
      ch1: { tip: 'none', vdiv: 1, x10: false }, ch2: { tip: 'none', vdiv: 1, x10: false }, inv: has(SF27.INVERTED),
      tdiv: 5e-4, trigger: 'off', armed: false, ground: 'none', lastCh1: 0,
    },
    meter: { mode: 'off', leads: 'none', settleUntil: 0, ms: 0 },
    lcr: { part: null, zeroed: false, settleUntil: 0 },
    recording: null, runs: {}, runOrder: [], trial: 0, configVersion: 1, readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false, paused: false,
    energy: { u0: 0, source: 0, heat: 0, switching: 0 },
    live: { vIN: 0, vS: 0, vN1: 0, vN2: 0, i: 0, vg: 0 },
    initialTotals: { parts: Object.keys(parts).length },
  };
  // Errores de calibración del generador (realista): frecuencia y amplitud.
  if (realistic) {
    w.evidence.__genFreqErr = sig(p.gen.freqErr * 2 * h('gf'), 4);
    w.evidence.__genAmpErr = sig(p.gen.ampErr * 2 * h('ga'), 4);
  }
  for (const [id, o] of Object.entries(objects)) if (id in parts) o.support = Object.values(slots).includes(id) ? 'board01' : 'bench';
  w.energy.u0 = storedEnergyF27(w);
  solveLive(w);
  return w;
}

// ─────────────────────────── Generador ───────────────────────────

/** Frecuencia verdadera de la salida (Hz): la de la pantalla con el error de calibración. */
export const trueFreqF27 = (w: F27World) => w.gen.freq * (1 + (w.evidence.__genFreqErr ?? 0));
/** Amplitud pico verdadera en vacío (V). */
export const trueAmpF27 = (w: F27World) => (w.gen.vpp / 2) * (1 + (w.evidence.__genAmpErr ?? 0));
const omegaOf = (w: F27World) => TAU * trueFreqF27(w);
/** Fase de la señal en el instante t (rad). */
const phaseAt = (w: F27World, t: number) => w.gen.phase0 + omegaOf(w) * (t - w.gen.phaseT0);
/** Generador entregando señal. */
export const genActiveF27 = (w: F27World) => w.gen.on && !w.gen.tripped;
const rGen = (w: F27World) => (w.gen.outZ === 'low' ? w.params.gen.rLow : w.params.gen.r50);

/** f.e.m. ideal del generador en el instante t (V). */
export function genEmfF27(w: F27World, t: number = w.timeS): number {
  if (!genActiveF27(w)) return 0;
  const ph = phaseAt(w, t);
  const A = trueAmpF27(w);
  if (w.gen.mode === 'sine') return A * Math.sin(ph);
  const m = ((ph % TAU) + TAU) % TAU;
  return m < Math.PI ? A : -A;
}

/** Próximo flanco de la cuadrada después de t (s), o Infinity. */
function nextEdge(w: F27World, t: number): number {
  if (!genActiveF27(w) || w.gen.mode !== 'square') return Infinity;
  const ph = phaseAt(w, t);
  const k = Math.floor(ph / Math.PI + 1e-9) + 1;
  return w.gen.phaseT0 + (k * Math.PI - w.gen.phase0) / omegaOf(w);
}

/** Cambia la señal manteniendo la fase continua. */
function retune(w: F27World, fn: () => void) {
  const ph = phaseAt(w, w.timeS);
  fn();
  w.gen.phase0 = ((ph % TAU) + TAU) % TAU;
  w.gen.phaseT0 = w.timeS;
  w.gen.changedT = w.timeS;
}

// ─────────────────────────── Lazo ───────────────────────────

/** Una forma lineal de las tensiones: s·v_th(t) + i·i(t) + v·v_C(t) + c. */
interface Form {
  s: number;
  i: number;
  v: number;
  c: number;
}
const F0: Form = { s: 0, i: 0, v: 0, c: 0 };
const fAdd = (a: Form, b: Form): Form => ({ s: a.s + b.s, i: a.i + b.i, v: a.v + b.v, c: a.c + b.c });
const fSub = (a: Form, b: Form): Form => ({ s: a.s - b.s, i: a.i - b.i, v: a.v - b.v, c: a.c - b.c });
const fScale = (a: Form, k: number): Form => ({ s: a.s * k, i: a.i * k, v: a.v * k, c: a.c * k });

/** Lo que hay en un zócalo del lazo. */
interface SlotEl {
  slot: SlotId;
  part: string | null;
  /** Resistencia serie (Ω), inductancia (H) e inversa de C (1/F) que aporta; open = no conduce. */
  R: number;
  L: number;
  K: number;
  open: boolean;
  /** El multímetro está sobre este zócalo (modo y si reemplaza al componente). */
  meter: MeterMode | null;
}

export interface LoopInfo {
  /** El lazo no tiene camino cerrado (zócalo vacío, resistor quemado o sin fuente ni carga en la entrada). */
  open: boolean;
  /** Fila del cable (a) y fila de retorno (g). */
  a: number;
  g: number;
  els: SlotEl[];
  /** Resistencia serie física (sin la de Thévenin), inductancia total y K = Σ 1/C. */
  Rser: number;
  L: number;
  K: number;
  caps: string[];
  /** Thévenin en la entrada: conductancias del generador y de lo que está en paralelo (p, llave, pinza, multímetro). */
  Gg: number;
  Gp: number;
  Rth: number;
  ratio: number;
  /** Nombres de lo que hay en el lazo (para banderas). */
  hasR: boolean;
  hasL: boolean;
  hasC: boolean;
  rParallel: boolean;
}

/** Resistencia efectiva de un resistor según su temperatura (modo realista) o NaN si se quemó. */
function resistorOhms(w: F27World, p: PartState): number {
  if (p.burned) return NaN;
  if (w.params.scientificMode !== 'REALISTIC') return p.value;
  return p.value * (1 + w.params.thermal.alpha * (p.tempC - w.params.thermal.ambientC));
}

const par = (a: number, b: number) => (a * b) / (a + b);

/** Composición del lazo con el estado actual. */
export function loopInfoF27(w: F27World): LoopInfo {
  const p = w.params;
  const real = p.scientificMode === 'REALISTIC';
  const a = ROW_IDX[w.lead];
  const clip = w.scope.ground === 'none' ? -1 : ROW_IDX[w.scope.ground];
  const g = clip > a && clip < 4 ? clip : 4;
  const els: SlotEl[] = [];
  let Rser = 0;
  let L = p.lWire;
  let K = 0;
  let open = false;
  const caps: string[] = [];
  let hasR = false;
  let hasL = false;
  let hasC = false;
  const m = w.meter;
  for (const slot of SERIES_SLOTS) {
    const k = SLOT_FROM[slot];
    if (k < a || k >= g) continue;
    const id = w.slots[slot];
    const part = id ? w.parts[id] : null;
    const meterHere = m.mode !== 'off' && ((m.leads === 'in' && slot === 'in') || (m.leads === 's3' && slot === 's3')) ? m.mode : null;
    const el: SlotEl = { slot, part: id, R: 0, L: 0, K: 0, open: false, meter: meterHere };
    const rm = meterHere === 'AAC' ? p.dmm.rA : meterHere === 'VAC' ? p.dmm.rV : NaN;
    if (!part) {
      if (meterHere) el.R = rm;
      else el.open = true;
    } else if (part.kind === 'R' || part.kind === 'J') {
      const R = part.kind === 'R' ? resistorOhms(w, part) : part.value;
      if (!Number.isFinite(R)) el.open = !meterHere;
      if (part.kind === 'R') hasR = hasR || !part.burned;
      if (meterHere === 'AAC') el.R = Number.isFinite(R) ? par(R, rm) : rm;
      else if (meterHere === 'VAC' && real) el.R = Number.isFinite(R) ? par(R, rm) : rm;
      else el.R = Number.isFinite(R) ? R : 0;
    } else if (meterHere === 'AAC') {
      // El amperímetro sobre una bobina o un capacitor lo puentea (F27-E24).
      el.R = rm;
    } else if (part.kind === 'L') {
      el.L = part.value * part.lf;
      el.R = part.rs;
      hasL = true;
    } else {
      el.K = 1 / part.value;
      el.R = part.rs;
      hasC = true;
      caps.push(id as string);
    }
    open = open || el.open;
    Rser += el.R;
    L += el.L;
    K += el.K;
    els.push(el);
  }
  // Thévenin en la fila del cable: el generador más lo que queda en paralelo con él.
  const Gg = genActiveF27(w) ? 1 / rGen(w) : 0;
  let Gp = 0;
  if (w.lead === 'IN') {
    const pid = w.slots.p;
    if (pid && w.parts[pid].kind === 'R') {
      const R = resistorOhms(w, w.parts[pid]);
      if (Number.isFinite(R)) Gp += 1 / R;
    }
    if (pid && w.parts[pid].kind === 'J') Gp += 1 / w.parts[pid].value;
    if (w.key) Gp += 1 / p.rKey;
  }
  if (clip === a) Gp += 1 / R_CLIP;
  if (m.leads === 'gen' && m.mode === 'AAC') Gp += 1 / p.dmm.rA;
  if (m.leads === 'gen' && m.mode === 'VAC' && real) Gp += 1 / p.dmm.rV;
  const G = Gg + Gp;
  if (G <= 0) open = true;
  const Rth = G > 0 ? 1 / G : 0;
  return {
    open: open || els.length === 0, a, g, els, Rser, L, K, caps, Gg, Gp, Rth, ratio: G > 0 ? Gg / G : 0, hasR, hasL, hasC,
    rParallel: w.lead === 'IN' && !!w.slots.p,
  };
}

/** Tensión total de los capacitores del lazo (V). */
const loopCapV = (w: F27World, info: LoopInfo) => info.caps.reduce((s, id) => s + w.parts[id].v, 0);

/** Energía almacenada (J): bobina del lazo y todos los capacitores. */
export function storedEnergyF27(w: F27World, info: LoopInfo = loopInfoF27(w)): number {
  const uL = info.open ? 0 : 0.5 * info.L * w.loopI * w.loopI;
  return uL + capEnergyF27(w);
}

/** Desbalance del libro de energía (J): debería quedar en cero salvo el redondeo. */
export function energyResidualF27(w: F27World): number {
  const e = w.energy;
  return storedEnergyF27(w) - e.u0 - e.source - e.switching + e.heat;
}

/** Tensión de una fila como forma lineal (ver `Form`). */
function rowForms(w: F27World, info: LoopInfo): Form[] {
  const V: Form[] = ROWS.map(() => ({ ...F0 }));
  const vc0 = loopCapV(w, info);
  const slotV = (el: SlotEl | undefined, i0: boolean): Form => {
    if (!el) return F0;
    const part = el.part ? w.parts[el.part] : null;
    if (part?.kind === 'C' && el.meter !== 'AAC') {
      if (i0 || info.K <= 0) return { ...F0, c: part.v };
      // Comparte la carga del lazo: v_k = v_k0 + (v_C − v_C0)·(1/C_k)/K.
      const share = 1 / part.value / info.K;
      return { s: 0, i: el.R, v: share, c: part.v - share * vc0 };
    }
    if (i0) return F0;
    // Bobina: L_k di/dt + R_k i con di/dt = (v_th − R_tot i − v_C)/L.
    if (el.L > 0) {
      const k = el.L / info.L;
      const Rtot = info.Rser + info.Rth;
      return { s: k, i: el.R - k * Rtot, v: -k, c: 0 };
    }
    return { s: 0, i: el.R, v: 0, c: 0 };
  };
  const elOf = (slotIdx: number) => info.els.find((e) => SLOT_FROM[e.slot] === slotIdx);
  /** Zócalo fuera del lazo: solo un capacitor sostiene tensión (sin corriente). */
  const idle = (slotIdx: number): Form => {
    const id = w.slots[SERIES_SLOTS[slotIdx]];
    const part = id ? w.parts[id] : null;
    return part?.kind === 'C' ? { ...F0, c: part.v } : F0;
  };
  const { a, g } = info;
  // Tramo puenteado por la pinza (filas entre g y GND): sin corriente.
  for (let r = 3; r > g; r--) V[r] = fAdd(V[r + 1], idle(r));
  if (!info.open) {
    for (let r = g - 1; r >= a; r--) V[r] = fAdd(V[r + 1], slotV(elOf(r), false));
  } else {
    // Lazo abierto: del lado de GND hacia arriba hasta el primer zócalo abierto, y del lado de la fuente hacia abajo.
    let r = g - 1;
    for (; r >= a; r--) {
      const el = elOf(r);
      if (!el || el.open) break;
      V[r] = fAdd(V[r + 1], slotV(el, true));
    }
    const openAt = r;
    if (openAt >= a) {
      V[a] = info.Gg + info.Gp > 0 ? { ...F0, s: 1 } : F0;
      for (let q = a + 1; q <= openAt; q++) V[q] = fSub(V[q - 1], slotV(elOf(q - 1), true));
    }
  }
  // Filas antes del cable: cuelgan de la fila a través de sus zócalos (sin corriente).
  for (let r = a - 1; r >= 0; r--) V[r] = fAdd(V[r + 1], idle(r));
  return V;
}

/** Forma de la tensión en la salida del generador (antes de la inductancia del cable). */
function genOutForm(info: LoopInfo): Form {
  if (info.Gg + info.Gp <= 0) return F0;
  return info.open ? { ...F0, s: 1 } : { s: 1, i: -info.Rth, v: 0, c: 0 };
}

/** Solución del tramo (o la del lazo abierto: corriente nula, capacitores quietos). */
function segmentSolution(w: F27World, info: LoopInfo, t: number): LoopSolution {
  const vg = genActiveF27(w) ? trueAmpF27(w) * info.ratio : 0;
  const ph = phaseAt(w, t);
  const src: LoopModel['src'] = !genActiveF27(w) || vg === 0
    ? { kind: 'dc', V: 0 }
    : w.gen.mode === 'sine' ? { kind: 'sine', Vp: vg, w: omegaOf(w), th: ph } : { kind: 'dc', V: genEmfF27(w, t + 1e-12) * info.ratio };
  const m: LoopModel = { R: info.Rser + info.Rth, L: info.L, K: info.K, src };
  if (info.open) {
    const vc = loopCapV(w, info);
    return { v: vc ? [{ c: cx(vc), z: cx(0) }] : [], i: [], src: sourceTerms(src), m };
  }
  return solveLoop(m, { v: loopCapV(w, info), i: w.loopI });
}

const formSum = (f: Form, sol: LoopSolution): Term[] => {
  const out: Term[] = [];
  const sc = (ts: Term[], k: number) => {
    if (k) for (const x of ts) out.push({ c: { re: x.c.re * k, im: x.c.im * k }, z: x.z });
  };
  sc(sol.src, f.s);
  sc(sol.i, f.i);
  sc(sol.v, f.v);
  if (f.c) out.push({ c: cx(f.c), z: cx(0) });
  return out;
};

const formAt = (f: Form, st: { vs: number; i: number; v: number }) => f.s * st.vs + f.i * st.i + f.v * st.v + f.c;

/** Tensiones de las filas y corriente ahora. */
function solveLive(w: F27World) {
  const info = loopInfoF27(w);
  if (info.open) w.loopI = 0;
  const V = rowForms(w, info);
  const st = { vs: genEmfF27(w) * info.ratio, i: w.loopI, v: loopCapV(w, info) };
  const at = (r: number) => formAt(V[r], st);
  w.live = { vIN: at(0), vS: at(1), vN1: at(2), vN2: at(3), i: w.loopI, vg: genEmfF27(w) };
  return info;
}

/** Tensión verdadera de una fila ahora (V). */
export function rowVoltageF27(w: F27World, r: RowId | TipAt): number {
  if (r === 'none' || r === 'GND') return 0;
  return w.live[r === 'IN' ? 'vIN' : r === 'S' ? 'vS' : r === 'N1' ? 'vN1' : 'vN2'];
}

/** f₀, R total, L y C verdaderos del lazo armado (solo docente). */
export function loopTruthF27(w: F27World): { f0: number; R: number; L: number; C: number; alpha: number } {
  const info = loopInfoF27(w);
  const C = info.K > 0 ? 1 / info.K : NaN;
  const R = info.Rser + info.Rth;
  return { f0: resonanceHz(info.L, C), R, L: info.L, C, alpha: R / (2 * info.L) };
}

/** Orden de los reactivos en s1–s2. */
const orderOf = (w: F27World) => [w.slots.s1, w.slots.s2].map((id) => (id ? w.parts[id].kind : '-')).join('');

/** Montaje actual (o el del registro). */
export function setupOfF27(w: F27World, run?: ScopeRun): F27Setup {
  if (run) return run.setup;
  const t = loopTruthF27(w);
  return {
    slots: { ...w.slots }, lead: w.lead, ground: w.scope.ground, genOn: genActiveF27(w), mode: w.gen.mode, freq: w.gen.freq, vpp: w.gen.vpp, outZ: w.gen.outZ,
    key: w.key, order: orderOf(w), run: 0,
    trueF0: sig(num(t.f0)), trueR: sig(num(t.R)), trueL: sig(num(t.L)), trueC: sig(num(t.C)), trueFreq: sig(trueFreqF27(w)),
  };
}

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F27Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect', 'pause']);
const DURING_BLOCK = new Set<F27Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'genPower', 'setGround', 'setMeterMode', 'placeLeads', 'stopScope', 'pause', 'setTip',
]);
/** Comandos que cambian la señal o el osciloscopio (F27-E06 si hay un registro en curso). */
const CONFIG = new Set<F27Command['type']>(['setTip', 'setGround', 'setVdiv', 'setTdiv', 'setTrigger', 'setGenAmp', 'setGenMode', 'setGenFreq', 'setGenZ', 'setProbeX10', 'setInvert', 'genPower', 'setLead']);

export function dispatchF27(w: F27World, cmd: F27Command): F27DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && cmd.type === 'genPower' && cmd.on) return { ok: false, code: 'BLOCKED' };
  const snap = configSnap(w);
  const loopSnap = loopKey(w);
  const u0 = storedEnergyF27(w);
  const res = route(w, cmd);
  if (res.ok) {
    if (CONFIG.has(cmd.type) && configSnap(w) !== snap) {
      w.configVersion++;
      markRun(w, 'CONFIG_CHANGED', 'E06', 'CONFIG_DURING_RUN', { cmd: cmd.type });
    }
    const info = solveLive(w);
    if (loopKey(w) !== loopSnap) {
      w.gen.changedT = w.timeS;
      w.meter.settleUntil = Math.max(w.meter.settleUntil, w.timeS + w.params.dmm.settleS);
      if (info.open) w.loopI = 0;
    }
    w.energy.switching += storedEnergyF27(w, info) - u0;
    afterChange(w);
  }
  return res;
}

const configSnap = (w: F27World) => {
  const s = w.scope;
  const g = w.gen;
  return `${s.ch1.tip}|${s.ch2.tip}|${s.ch1.vdiv}|${s.ch2.vdiv}|${s.ch1.x10}|${s.ch2.x10}|${s.inv}|${s.tdiv}|${s.trigger}|${s.ground}|${g.on}|${g.mode}|${g.freq}|${g.vpp}|${g.outZ}|${w.lead}`;
};

const loopKey = (w: F27World) => `${JSON.stringify(w.slots)}|${w.lead}|${w.key}|${w.scope.ground}|${w.meter.mode}|${w.meter.leads}|${w.gen.on}|${w.gen.tripped}|${w.gen.outZ}`;

export const recordingF27 = (w: F27World) => (w.recording !== null ? w.runs[w.recording] ?? null : null);

/** Marca el registro en curso (una vez) y cuenta el error de técnica. */
function markRun(w: F27World, flag: string, code: string, event: string, params?: Record<string, number | string>) {
  const run = recordingF27(w);
  if (!run) return;
  if (!run.flags.includes(flag)) run.flags.push(flag);
  errF27(w, code, event, 'WARN', params);
}

/** Consecuencias inmediatas de una configuración (cortocircuitos por la masa o por el amperímetro). */
function afterChange(w: F27World) {
  if (w.safety.block) return;
  if (genActiveF27(w) && w.scope.ground !== 'none' && w.scope.ground === w.lead) {
    errF27(w, 'E24', 'GROUND_SHORT', 'ALERT');
    w.safety.block = { code: 'GROUND_SHORT', since: w.timeS };
    bumpF27(w, 'short');
  } else if (genActiveF27(w) && w.meter.mode === 'AAC' && w.meter.leads === 'gen') {
    errF27(w, 'E24', 'METER_SHORT', 'ALERT');
    w.safety.block = { code: 'METER_SHORT', since: w.timeS };
    bumpF27(w, 'short');
  }
}

function route(w: F27World, cmd: F27Command): F27DispatchResult {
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
    case 'placePart':
      return placePart(w, String(cmd.id), cmd.slot ?? null, num(cmd.dropCm, 0), num(cmd.speedCmS, 0));
    case 'setLead':
      return setLead(w, cmd.row);
    case 'dischargeKey':
      w.key = !!cmd.on;
      emitF27(w, cmd.on ? 'KEY_DOWN' : 'KEY_UP', 'INFO');
      return { ok: true };
    case 'genPower':
      return genPower(w, !!cmd.on);
    case 'setGenMode':
      if (cmd.mode !== 'sine' && cmd.mode !== 'square') return { ok: false, code: 'UNKNOWN' };
      retune(w, () => { w.gen.mode = cmd.mode; });
      emitF27(w, cmd.mode === 'sine' ? 'MODE_SINE' : 'MODE_SQUARE', 'INFO');
      return { ok: true };
    case 'setGenFreq': {
      const hz = clamp(cmd.hz, p.gen.freqMin, p.gen.freqMax);
      retune(w, () => { w.gen.freq = Number(hz.toPrecision(4)); });
      return { ok: true };
    }
    case 'setGenAmp':
      retune(w, () => { w.gen.vpp = r2(clamp(cmd.vpp, 0, p.gen.vppMax)); });
      return { ok: true };
    case 'setGenZ':
      if (cmd.z !== '50' && cmd.z !== 'low') return { ok: false, code: 'UNKNOWN' };
      retune(w, () => { w.gen.outZ = cmd.z; });
      emitF27(w, cmd.z === 'low' ? 'OUT_LOW' : 'OUT_50', cmd.z === 'low' ? 'WARN' : 'INFO');
      return { ok: true };
    case 'readGen':
      return readGen(w);
    case 'setTip':
      return setTip(w, cmd.ch, cmd.at);
    case 'setGround':
      return setGround(w, cmd.at);
    case 'setProbeX10':
      if (cmd.ch !== 'ch1' && cmd.ch !== 'ch2') return { ok: false, code: 'UNKNOWN' };
      w.scope[cmd.ch].x10 = !!cmd.on;
      if (!w.scope.ch1.x10 && !w.scope.ch2.x10) rearmErrF27(w, 'E07');
      return { ok: true };
    case 'setInvert':
      w.scope.inv = !!cmd.on;
      if (!cmd.on) rearmErrF27(w, 'E04');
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
      if (cmd.mode !== 'off' && cmd.mode !== 'rise') return { ok: false, code: 'UNKNOWN' };
      w.scope.trigger = cmd.mode;
      return { ok: true };
    case 'armScope':
      return armScope(w);
    case 'stopScope':
      return stopScope(w);
    case 'measure':
      return measure(w, cmd.ch, cmd.qty, cmd.run);
    case 'readCursor':
      return readCursor(w, cmd.ch, num(cmd.tS, 0), cmd.run);
    case 'zeroLcr':
      if (w.lcr.part) return { ok: false, code: 'SOCKET_BUSY' };
      w.lcr.zeroed = true;
      rearmErrF27(w, 'E03');
      flagF27(w, 'lcrZeroed');
      emitF27(w, 'LCR_ZEROED', 'INFO');
      return { ok: true };
    case 'readLcr':
      return readLcr(w);
    case 'setMeterMode':
      return setMeter(w, cmd.mode, w.meter.leads);
    case 'placeLeads':
      return setMeter(w, w.meter.mode, cmd.at);
    case 'readMeter':
      return readMeter(w);
    case 'pause':
      w.paused = !!cmd.on;
      if (cmd.on && genActiveF27(w)) errF27(w, 'E40', 'PAUSED_POWERED', 'WARN');
      if (!cmd.on) rearmErrF27(w, 'E40');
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

function startWork(w: F27World): F27DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      const [ev, code] = PPE_ERR[k];
      bumpF27(w, `err:${ev}`);
      emitF27(w, code, 'WARN');
    }
    return { ok: false, code: 'PPE' };
  }
  w.ppe = true;
  emitF27(w, 'WORK_STARTED', 'INFO');
  return { ok: true };
}

/** Texto del valor nominal de un módulo. */
export function nominalTextF27(p: PartState): string {
  if (p.kind === 'R') return p.nominal >= 1000 ? `${r3(p.nominal / 1000)} kΩ` : `${p.nominal} Ω`;
  if (p.kind === 'L') return `${r3(p.nominal * 1000)} mH`;
  if (p.kind === 'C') return p.nominal >= 1e-6 ? `${r3(p.nominal * 1e6)} µF` : `${r3(p.nominal * 1e9)} nF`;
  return '0 Ω';
}

function inspect(w: F27World, target: string): F27DispatchResult {
  if (!w.objects[target]) return { ok: false, code: 'UNKNOWN' };
  w.evidence[`inspected:${target}`] = 1;
  const o = w.objects[target];
  const p = w.params;
  let params: Record<string, string | number> = {};
  const part = w.parts[target];
  if (part) {
    const tol = part.kind === 'R' ? p.tolR : part.kind === 'L' ? p.tolL : part.kind === 'C' ? (part.polarized ? 0.2 : p.tolC) : 0;
    params = { nominal: nominalTextF27(part), tol: `${Math.round(tol * 100)} %` };
    if (part.kind === 'R') params.watts = `${part.ratingW} W`;
    if (part.kind === 'L') params.isat = `${Math.round(part.isat * 1000)} mA`;
    if (part.kind === 'C') params.pol = part.polarized ? 'sí' : 'no';
  }
  emitF27(w, `INSPECT_${o.kind.toUpperCase()}`, 'INFO', params);
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand', 'board01']);

function setPose(w: F27World, id: string, pose: Pose, support?: string): F27DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'UNKNOWN' };
  if (!o.movable) {
    // Forzar un equipo fijo (atornillado a su lugar): el gesto queda limitado (F27-E14).
    errF27(w, 'E14', 'FORCED_FIXED', 'WARN', { id });
    return { ok: false, code: 'FIXED' };
  }
  if (support !== undefined && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'UNKNOWN' };
  let z = num(pose?.z, o.pose.z);
  if (z < -0.2) {
    // Un sólido no atraviesa la mesada (F27-E15): el contacto detiene el movimiento en la superficie.
    errF27(w, 'E15', 'BENCH_CONTACT', 'WARN', { id });
    z = 0;
  } else rearmErrF27(w, 'E15');
  o.pose = { x: num(pose?.x, o.pose.x), y: num(pose?.y, o.pose.y), z, rotationRad: num(pose?.rotationRad, 0) };
  if (support !== undefined) o.support = support;
  return { ok: true };
}

const capCharged = (w: F27World, id: string) => w.parts[id]?.kind === 'C' && Math.abs(w.parts[id].v) > SAFE_CAP_V;
/** Zócalo que ocupa una pieza (o 'lcr'). */
const slotOf = (w: F27World, id: string): SlotId | 'lcr' | null => {
  for (const s of Object.keys(w.slots) as SlotId[]) if (w.slots[s] === id) return s;
  return w.lcr.part === id ? 'lcr' : null;
};

/** El lazo (o el zócalo `p`) recibe la señal del generador. */
const slotPowered = (w: F27World, slot: SlotId | 'lcr' | null) => slot !== null && slot !== 'lcr' && genActiveF27(w);

function placePart(w: F27World, id: string, slot: SlotId | 'lcr' | null, dropCm: number, speed: number): F27DispatchResult {
  const part = w.parts[id];
  if (!part) return { ok: false, code: 'UNKNOWN' };
  if (slot !== null && slot !== 'lcr' && !(slot in w.slots)) return { ok: false, code: 'UNKNOWN' };
  const from = slotOf(w, id);
  if (from === slot) return { ok: true };
  if (slot && slot !== 'lcr' && w.slots[slot] && w.slots[slot] !== id) {
    // Dos módulos en el mismo zócalo: el encaje se rechaza (F27-E16).
    errF27(w, 'E16', 'SLOT_TAKEN', 'WARN', { slot });
    return { ok: false, code: 'SLOT_TAKEN' };
  }
  if (slot === 'lcr' && w.lcr.part && w.lcr.part !== id) {
    errF27(w, 'E16', 'SLOT_TAKEN', 'WARN', { slot: 'lcr' });
    return { ok: false, code: 'SLOT_TAKEN' };
  }
  if (slot === 'p' && part.kind !== 'R' && part.kind !== 'J') return { ok: false, code: 'WRONG_SLOT' };
  // Electrolítico polarizado con corriente alterna: el montaje se bloquea (F27-E44).
  if (part.polarized && slot && slot !== 'lcr') {
    errF27(w, 'E44', 'POLARIZED_AC', 'ALERT');
    return { ok: false, code: 'POLARIZED_AC' };
  }
  // Tocar terminales energizados: el interbloqueo lo impide (F27-E34 capacitor; F27-E18 el resto).
  if (slotPowered(w, from) || slotPowered(w, slot)) {
    if (part.kind === 'C') errF27(w, 'E34', 'CAP_LIVE', 'ALERT');
    else errF27(w, 'E18', 'TOUCH_LIVE', 'ALERT');
    return { ok: false, code: 'POWERED' };
  }
  // Un capacitor cargado no se saca ni se lleva al medidor (F27-E33).
  if (part.kind === 'C' && capCharged(w, id) && (from !== null || slot === 'lcr')) {
    errF27(w, 'E33', 'CAP_CHARGED', 'ALERT', { v: r2(Math.abs(part.v)) });
    return { ok: false, code: 'CAP_CHARGED' };
  }
  if (from === 'lcr') w.lcr.part = null;
  else if (from) w.slots[from] = null;
  if (slot === 'lcr') {
    w.lcr.part = id;
    w.lcr.settleUntil = w.timeS + w.params.lcr.settleS;
  } else if (slot) w.slots[slot] = id;
  w.objects[id].support = slot === 'lcr' ? 'lcr01' : slot ? 'board01' : 'bench';
  if (!slot && dropCm > 5) {
    // Soltado en el aire: cae y golpea la mesada (F27-E13).
    errF27(w, 'E13', 'PART_DROPPED', 'WARN', { id, cm: Math.round(dropCm) });
  }
  if (speed > 150 && !part.knocked) {
    // Golpe fuerte: el núcleo de la bobina se fisura o el cuerpo se daña (F27-E17).
    errF27(w, 'E17', 'PART_KNOCKED', 'ALERT', { id, v: Math.round(speed) });
    part.knocked = true;
    if (part.kind === 'L') part.value = sig(part.value * 0.97);
    else if (part.kind === 'R') part.value = sig(part.value * 1.02);
  }
  if (slot === 'p') errF27(w, 'E21', 'R_PARALLEL', 'WARN');
  if (from === 'p') rearmErrF27(w, 'E21');
  rearmErrF27(w, 'E16');
  emitF27(w, slot ? 'PART_PLACED' : 'PART_REMOVED', 'INFO', { id, slot: slot ?? '—' });
  w.configVersion++;
  if (w.recording !== null) markRun(w, 'CONFIG_CHANGED', 'E06', 'CONFIG_DURING_RUN', { cmd: 'placePart' });
  return { ok: true };
}

function setLead(w: F27World, row: RowId): F27DispatchResult {
  if (!['IN', 'S', 'N1', 'N2'].includes(row)) return { ok: false, code: 'UNKNOWN' };
  if (genActiveF27(w)) {
    errF27(w, 'E18', 'TOUCH_LIVE', 'ALERT');
    return { ok: false, code: 'POWERED' };
  }
  if (w.scope.ground === row) {
    errF27(w, 'E38', 'CONNECTOR_OVERLAP', 'WARN');
    return { ok: false, code: 'OVERLAP' };
  }
  w.lead = row;
  if (row !== 'IN') errF27(w, 'E41', 'WRONG_ROW', 'WARN', { row });
  else rearmErrF27(w, 'E41');
  emitF27(w, 'LEAD_PLACED', 'INFO', { row });
  return { ok: true };
}

function genPower(w: F27World, on: boolean): F27DispatchResult {
  if (on && !w.gen.on) {
    w.gen.phase0 = 0;
    w.gen.phaseT0 = w.timeS;
  }
  w.gen.on = on;
  w.gen.tripped = false;
  w.gen.changedT = w.timeS;
  emitF27(w, on ? 'GEN_ON' : 'GEN_OFF', 'INFO');
  if (!on) {
    rearmErrF27(w, 'E40');
    rearmErrF27(w, 'E28');
    rearmErrF27(w, 'E36');
  }
  return { ok: true };
}

function setTip(w: F27World, ch: 'ch1' | 'ch2', at: TipAt): F27DispatchResult {
  if (ch !== 'ch1' && ch !== 'ch2') return { ok: false, code: 'UNKNOWN' };
  if (!['none', 'IN', 'S', 'N1', 'N2'].includes(at)) return { ok: false, code: 'UNKNOWN' };
  if (at !== 'none' && w.scope.ground === at) {
    // La punta y la pinza en el mismo borne no entran a la vez (F27-E38).
    errF27(w, 'E38', 'CONNECTOR_OVERLAP', 'WARN');
    return { ok: false, code: 'OVERLAP' };
  }
  w.scope[ch].tip = at;
  return { ok: true };
}

function setGround(w: F27World, at: ClipAt): F27DispatchResult {
  if (!['none', 'IN', 'S', 'N1', 'N2', 'GND'].includes(at)) return { ok: false, code: 'UNKNOWN' };
  if (at !== 'none' && (w.scope.ch1.tip === at || w.scope.ch2.tip === at)) {
    errF27(w, 'E38', 'CONNECTOR_OVERLAP', 'WARN');
    return { ok: false, code: 'OVERLAP' };
  }
  if (at !== 'none' && at === w.lead && w.lead !== 'GND') {
    // La masa del osciloscopio (tierra) en la salida del generador: cortocircuito (F27-E24).
    errF27(w, 'E24', 'GROUND_SHORT', genActiveF27(w) ? 'ALERT' : 'WARN');
  } else if (at === 'IN' || at === 'S' || at === 'N1' || at === 'N2') {
    // Masa en un nodo intermedio: puentea a tierra lo que queda debajo (F27-E42).
    errF27(w, 'E42', 'GROUND_NODE', 'WARN', { row: at });
  }
  if (at === 'GND' || at === 'none') {
    rearmErrF27(w, 'E42');
    rearmErrF27(w, 'E24');
  }
  w.scope.ground = at;
  return { ok: true };
}

function setMeter(w: F27World, mode: MeterMode, leads: LeadsAt): F27DispatchResult {
  if (!['off', 'VAC', 'AAC'].includes(mode)) return { ok: false, code: 'UNKNOWN' };
  if (!['none', 'in', 's3', 'gen'].includes(leads)) return { ok: false, code: 'UNKNOWN' };
  w.meter.mode = mode;
  w.meter.leads = leads;
  w.meter.ms = 0;
  w.meter.settleUntil = w.timeS + w.params.dmm.settleS;
  w.objects.leads01.support = leads === 'none' ? 'bench' : leads === 'gen' ? 'gen01' : 'board01';
  // Voltímetro intercalado en serie (zócalo de entrada vacío): sus 10 MΩ abren el lazo (F27-E31).
  if (mode === 'VAC' && leads === 'in' && !w.slots.in) errF27(w, 'E31', 'VOLTMETER_SERIES', 'WARN');
  else rearmErrF27(w, 'E31');
  // Amperímetro sobre un componente o sobre el generador: lo puentea (F27-E24).
  const target = leads === 's3' ? w.slots.s3 : leads === 'in' ? w.slots.in : null;
  if (mode === 'AAC' && (leads === 'gen' || (target && w.parts[target].kind !== 'J'))) errF27(w, 'E24', 'AMMETER_PARALLEL', 'ALERT');
  w.configVersion++;
  return { ok: true };
}

function closeStation(w: F27World): F27DispatchResult {
  if (w.recording !== null) stopScope(w);
  const charged = Object.keys(w.parts).filter((id) => capCharged(w, id));
  if (genActiveF27(w) || w.gen.on || charged.length || w.key) {
    // Cerrar con energía en el puesto (F27-E19).
    errF27(w, 'E19', 'UNSAFE_CLOSE', 'ALERT', { what: w.gen.on ? 'gen01' : charged[0] ?? 'key01' });
    return { ok: false, code: 'UNSAFE' };
  }
  if (w.safety.block) return { ok: false, code: 'BLOCKED' };
  w.evidence.stationClosed = Math.max(0.01, w.timeS);
  emitF27(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F27World): F27DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (b.code === 'GROUND_SHORT' && genActiveF27(w) && w.scope.ground === w.lead) return { ok: false, code: 'STILL_SHORTED' };
  if (b.code === 'METER_SHORT' && genActiveF27(w) && w.meter.mode === 'AAC' && w.meter.leads === 'gen') return { ok: false, code: 'STILL_SHORTED' };
  w.safety.block = null;
  emitF27(w, 'BLOCK_CLEARED', 'INFO');
  return { ok: true };
}

// ─────────────────────────── Osciloscopio ───────────────────────────

const rateOf = (w: F27World, tdiv = w.scope.tdiv) => w.params.scope.ptsPerDiv / tdiv;

/** Frecuencia más alta presente en la señal (Hz): la del generador o la del timbre del lazo con la cuadrada. */
function signalHz(w: F27World): number {
  const f = trueFreqF27(w);
  if (w.gen.mode !== 'square') return f;
  const t = loopTruthF27(w);
  const w0 = TAU * t.f0;
  const wd = Number.isFinite(w0) && w0 > t.alpha ? Math.sqrt(w0 * w0 - t.alpha * t.alpha) : 0;
  return Math.max(f * 5, wd / TAU);
}

/** El transitorio del último cambio todavía no se apagó (régimen no estacionario). */
function unsettled(w: F27World, t: number): boolean {
  const info = loopInfoF27(w);
  if (info.open) return false;
  const alpha = (info.Rser + info.Rth) / (2 * info.L);
  const slow = info.K > 0 ? Math.min(alpha, info.K / Math.max(1e-9, 2 * alpha * info.L) ) : alpha;
  const rate = alpha > 0 ? Math.min(alpha, slow) : 0;
  return rate > 0 && t - w.gen.changedT < SETTLE_LN / rate;
}

function newRun(w: F27World, t: number, triggered: boolean): ScopeRun {
  const id = (w.runOrder[w.runOrder.length - 1] ?? 0) + 1;
  const s = w.scope;
  const p = w.params.scope;
  const rate = rateOf(w);
  const setup = { ...setupOfF27(w), run: id };
  const info = loopInfoF27(w);
  const flags: string[] = [];
  for (const ch of ['ch1', 'ch2'] as const) {
    if (s[ch].tip === 'none') flags.push(`${ch}:UNPLUGGED`);
    if (s[ch].x10) flags.push(`${ch}:ATTEN`);
  }
  if (s.ground === 'none') flags.push('NO_GROUND');
  if (!triggered) flags.push('NO_TRIGGER');
  if (!genActiveF27(w)) flags.push('NO_SOURCE');
  if (s.inv) flags.push('ch2:INVERTED');
  if (rate < 2.5 * signalHz(w)) flags.push('ALIASED');
  if (w.gen.mode === 'sine' && unsettled(w, t)) flags.push('TRANSIENT');
  if (!info.open) {
    if (!info.hasC) flags.push('NO_C');
    if (!info.hasL) flags.push('NO_L');
    if (info.Rser + info.Rth > 2000) flags.push('HIGH_R');
  }
  if (info.rParallel) flags.push('PARALLEL_R');
  if (w.lead !== 'IN') flags.push('WRONG_ROW');
  if (s.ground !== 'none' && s.ground !== 'GND') flags.push(s.ground === w.lead ? 'SHORT' : 'GROUND_NODE');
  if (w.meter.mode === 'VAC' && w.meter.leads === 'in' && !w.slots.in) flags.push('SERIES_V');
  if (w.meter.mode === 'AAC' && (w.meter.leads === 'gen' || w.meter.leads === 's3')) flags.push('SHORT');
  w.trial++;
  const run: ScopeRun = {
    id, t0: t, tEnd: t, tdiv: s.tdiv, rateHz: rate, nPlanned: p.divsT * p.ptsPerDiv + 1, triggered,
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

function armScope(w: F27World): F27DispatchResult {
  if (w.recording !== null) return { ok: false, code: 'RECORDING' };
  if (w.scope.trigger === 'off' || !genActiveF27(w)) {
    const run = newRun(w, w.timeS, false);
    emitF27(w, 'SCOPE_RUNNING', 'INFO', { run: run.id });
    return { ok: true, value: run.id };
  }
  w.scope.armed = true;
  w.scope.lastCh1 = rowVoltageF27(w, w.scope.ch1.tip);
  emitF27(w, 'SCOPE_ARMED', 'INFO');
  return { ok: true };
}

function stopScope(w: F27World): F27DispatchResult {
  w.scope.armed = false;
  const run = recordingF27(w);
  if (!run) return { ok: true };
  finishRun(w, run);
  return { ok: true, value: run.id };
}

function finishRun(w: F27World, run: ScopeRun) {
  run.done = true;
  run.tEnd = w.timeS;
  w.recording = null;
  emitF27(w, 'SCOPE_STOPPED', 'INFO', { run: run.id, n: run.ch.ch1.length });
}

/** Lo que entra a un canal (V en pantalla): la fila respecto de tierra, la llave ×10, la inversión y el zumbido. */
function channelVolt(w: F27World, run: ScopeRun, ch: 'ch1' | 'ch2', v: number, t: number): number {
  if (run.tips[ch] === 'none') return 0;
  let x = v;
  if (run.flags.includes(`${ch}:ATTEN`)) x /= 10;
  if (ch === 'ch2' && run.flags.includes('ch2:INVERTED')) x = -x;
  if (run.flags.includes('NO_GROUND')) x += w.params.scope.humV * Math.sin(TAU * 50 * t);
  return x;
}

/** Guarda una muestra de un canal en cuentas del conversor, con su recorte. */
function pushSample(w: F27World, run: ScopeRun, ch: 'ch1' | 'ch2', v: number) {
  const p = w.params;
  const range = (run.vdiv[ch] * p.scope.divsV) / 2;
  let x = v;
  if (p.scientificMode === 'REALISTIC') x += gaussF27(w) * (0.002 + 0.5 * run.lsb[ch]) * p.noiseFactor;
  if (Math.abs(x) > range) {
    x = Math.sign(x) * range;
    const f = `${ch}:CLIPPED`;
    if (!run.flags.includes(f)) run.flags.push(f);
  }
  run.ch[ch].push(Math.round(x / run.lsb[ch]));
}

/** Señal de un canal (V) con sus instantes (s, desde t = 0 del registro). */
export function channelF27(run: ScopeRun, ch: 'ch1' | 'ch2'): { t: number[]; x: number[] } {
  const a = run.ch[ch] ?? [];
  return { t: a.map((_, k) => k / run.rateHz), x: a.map((v) => v * run.lsb[ch]) };
}

/** Cruces ascendentes por el nivel medio de la señal (s), interpolados entre muestras. */
export function risingCrossingsF27(run: ScopeRun, ch: 'ch1' | 'ch2'): number[] {
  const { t, x } = channelF27(run, ch);
  if (x.length < 3) return [];
  const mid = (Math.max(...x) + Math.min(...x)) / 2;
  const out: number[] = [];
  // Histéresis de un 10 % de la excursión: el ruido no genera cruces falsos.
  const hy = 0.1 * (Math.max(...x) - Math.min(...x));
  let armed = x[0] < mid - hy;
  for (let k = 1; k < x.length; k++) {
    if (x[k] < mid - hy) armed = true;
    if (armed && x[k - 1] < mid && x[k] >= mid) {
      out.push(t[k - 1] + (t[k] - t[k - 1]) * ((mid - x[k - 1]) / (x[k] - x[k - 1])));
      armed = false;
    }
  }
  return out;
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF27['kind'], string> = { lcrR: 'R', lcrL: 'L', lcrC: 'C', vpp: 'p', freq: 'f', phase: 'g', trace: 'v', vac: 'V', aac: 'I', gen: 'h' };

function addReading(w: F27World, r: Omit<ReadingF27, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'> & { configVersion?: number; trial?: number }): ReadingF27 {
  const n = w.readingOrder.length + 1;
  const { trial, ...rest } = r;
  const reading: ReadingF27 = { ...rest, configVersion: r.configVersion ?? w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${trial ?? w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (!Number.isFinite(reading.uncertainty)) reading.uncertainty = 0;
  if (reading.aux !== undefined && reading.aux !== null && !Number.isFinite(reading.aux)) reading.aux = null;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

/** Bandera de calidad → error de técnica que la explica. */
const FLAG_ERR: Record<string, [string, string]> = {
  NO_SOURCE: ['E01', 'NO_SOURCE'],
  UNPLUGGED: ['E02', 'NO_SIGNAL'],
  NO_GROUND: ['E02', 'NO_SIGNAL'],
  NO_ZERO: ['E03', 'LCR_NOT_ZEROED'],
  INVERTED: ['E04', 'PROBE_INVERTED'],
  CLIPPED: ['E05', 'SCOPE_CLIPPED'],
  CONFIG_CHANGED: ['E06', 'CONFIG_DURING_RUN'],
  UNSTABLE: ['E06', 'READ_BEFORE_STABLE'],
  ATTEN: ['E07', 'ATTEN_MISMATCH'],
  PARALLEL_R: ['E21', 'R_PARALLEL'],
  NO_C: ['E22', 'NO_CAPACITOR'],
  NO_L: ['E23', 'NO_INDUCTOR'],
  SHORT: ['E24', 'AMMETER_PARALLEL'],
  TRANSIENT: ['E25', 'SWEEP_TOO_FAST'],
  HOT_R: ['E28', 'R_OVERPOWER'],
  SERIES_V: ['E31', 'VOLTMETER_SERIES'],
  HIGH_R: ['E35', 'HIGH_R'],
  SATURATED: ['E36', 'CORE_SATURATED'],
  WRONG_ROW: ['E41', 'WRONG_ROW'],
  GROUND_NODE: ['E42', 'GROUND_NODE'],
  ALIASED: ['E45', 'ALIASED'],
};
export const FLAG_ERR_F27 = FLAG_ERR;

const raiseFlags = (w: F27World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF27(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF27(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

/** Lectura del medidor LCR a 1 kHz (4 cifras): R, L (con su R serie) o C (con su ESR). */
export function lcrDisplayF27(w: F27World): { value: number; aux: number; unit: ReadingF27['unit']; kind: ReadingF27['kind'] } | null {
  const id = w.lcr.part;
  if (!id) return null;
  const P = w.params.lcr;
  const part = w.parts[id];
  const off = !w.lcr.zeroed;
  const q = (x: number) => sig(x, P.digits);
  if (part.kind === 'R' || part.kind === 'J') {
    const R = part.burned ? Infinity : part.kind === 'R' ? resistorOhms(w, part) : part.value;
    return { value: Number.isFinite(R) ? q((R + (off ? P.offR : 0)) * P.scale) : NaN, aux: 0, unit: 'Ω', kind: 'lcrR' };
  }
  if (part.kind === 'L') return { value: q((part.value + (off ? P.offL : 0)) * P.scale * 1000), aux: q(part.rs + (off ? P.offR : 0)), unit: 'mH', kind: 'lcrL' };
  const big = part.value >= 1e-6;
  return { value: q(part.value * P.scale * (big ? 1e6 : 1e9)), aux: q(part.rs + (off ? P.offR : 0)), unit: big ? 'µF' : 'nF', kind: 'lcrC' };
}

function readLcr(w: F27World): F27DispatchResult {
  const d = lcrDisplayF27(w);
  if (!d) return { ok: false, code: 'SOCKET_EMPTY' };
  const id = w.lcr.part as string;
  const part = w.parts[id];
  const P = w.params;
  const qf: string[] = [];
  if (!w.lcr.zeroed) qf.push('NO_ZERO');
  if (w.timeS < w.lcr.settleUntil) qf.push('UNSTABLE');
  if (P.lcr.scale !== 1) qf.push('UNCALIBRATED');
  raiseFlags(w, qf, 'lcr01');
  const res = Math.abs(d.value) > 0 ? 10 ** (Math.floor(Math.log10(Math.abs(d.value))) - (P.lcr.digits - 1)) : 0;
  const trueValue = part.kind === 'L' ? part.value * 1000 : part.kind === 'C' ? part.value * (d.unit === 'µF' ? 1e6 : 1e9) : part.value;
  const r = addReading(w, {
    kind: d.kind, instrumentId: 'lcr01', value: d.value, unit: d.unit, resolution: res, uncertainty: sig(Math.abs(d.value) * P.uB.lcrRel + res, 4),
    sourceObjectIds: ['lcr01', id], qualityFlags: qf, trueValue: sig(trueValue), target: id, aux: d.aux, setup: setupOfF27(w),
  });
  emitF27(w, 'LCR_READ', warnIf(qf), { v: d.value, unit: d.unit });
  return { ok: true, id: r.id, value: d.value };
}

function readGen(w: F27World): F27DispatchResult {
  const r = addReading(w, {
    kind: 'gen', instrumentId: 'gen01', value: w.gen.freq, unit: 'Hz', resolution: 10 ** (Math.floor(Math.log10(w.gen.freq)) - 3), uncertainty: sig(w.gen.freq * w.params.gen.freqErr, 3),
    sourceObjectIds: ['gen01'], qualityFlags: genActiveF27(w) ? [] : ['NO_SOURCE'], trueValue: sig(trueFreqF27(w)), aux: w.gen.vpp, setup: setupOfF27(w),
  });
  emitF27(w, 'GEN_READ', 'INFO', { hz: w.gen.freq, vpp: w.gen.vpp });
  return { ok: true, id: r.id, value: w.gen.freq };
}

const runFor = (w: F27World, runId?: number) => {
  const id = runId ?? w.runOrder[w.runOrder.length - 1];
  return id !== undefined ? w.runs[id] : undefined;
};

/** Banderas de un registro que valen para un canal. */
export function runFlagsF27(run: ScopeRun, ch: 'ch1' | 'ch2'): string[] {
  const all = [...run.flags.filter((f) => !f.includes(':')), ...run.flags.filter((f) => f.startsWith(`${ch}:`)).map((f) => f.slice(4))];
  return [...new Set(all)];
}

function scopeRead(w: F27World, ch: string, runId: number | undefined): ScopeRun | F27DispatchResult {
  if (ch !== 'ch1' && ch !== 'ch2') return { ok: false, code: 'UNKNOWN' };
  const run = runFor(w, runId);
  if (!run) return { ok: false, code: 'NO_RUN' };
  if (w.recording === run.id) return { ok: false, code: 'RECORDING' };
  if (run.ch[ch].length < 3) return { ok: false, code: 'NO_DATA' };
  return run;
}

function measure(w: F27World, ch: 'ch1' | 'ch2', qty: 'vpp' | 'freq' | 'phase', runId?: number): F27DispatchResult {
  const got = scopeRead(w, ch, runId);
  if (!('ch' in got)) return got;
  const run = got;
  const qf = runFlagsF27(run, ch);
  if (qty === 'phase') {
    // La fase necesita la referencia del CH1 en el mismo registro (F27-E30).
    if (run.tips.ch1 === 'none' || ch !== 'ch2') {
      errF27(w, 'E30', 'NO_REFERENCE', 'WARN');
      return { ok: false, code: 'NO_REFERENCE' };
    }
    for (const f of runFlagsF27(run, 'ch1')) if (!qf.includes(f)) qf.push(f);
  }
  if (qf.includes('ALIASED')) {
    // Medición rechazada: la base de tiempo no muestrea la señal (Nyquist, F27-E45).
    raiseFlags(w, ['ALIASED'], 'scope01');
    return { ok: false, code: 'ALIASED' };
  }
  const relevant = qf.filter((f) => qty === 'phase' || f !== 'INVERTED');
  raiseFlags(w, relevant, 'scope01');
  const { x } = channelF27(run, ch);
  let value: number;
  let unit: ReadingF27['unit'] = 'V';
  let res = run.lsb[ch];
  let u: number;
  let kind: ReadingF27['kind'] = 'vpp';
  if (qty === 'vpp') {
    value = sig((Math.max(...x) - Math.min(...x)), 5);
    u = Math.SQRT2 * Math.max(w.params.uB.volt, run.lsb[ch] / Math.sqrt(12)) + 0.02 * value;
  } else if (qty === 'freq') {
    const c = risingCrossingsF27(run, ch);
    if (c.length < 2) return { ok: false, code: 'NO_PERIOD' };
    value = sig((c.length - 1) / (c[c.length - 1] - c[0]), 5);
    unit = 'Hz';
    res = value * value / run.rateHz / Math.max(1, c.length - 1);
    u = value * w.params.uB.freqRel + res;
    kind = 'freq';
  } else {
    const c1 = risingCrossingsF27(run, 'ch1');
    const c2 = risingCrossingsF27(run, 'ch2');
    if (c1.length < 2 || c2.length < 1) return { ok: false, code: 'NO_PERIOD' };
    const T = (c1[c1.length - 1] - c1[0]) / (c1.length - 1);
    // Desfase del CH2 respecto del CH1 en (−180°, 180°]: positivo si el CH2 adelanta.
    const t2 = c2.find((t) => t >= c1[0]) ?? c2[0];
    let ph = (-360 * (t2 - c1[0])) / T;
    ph = ((((ph + 180) % 360) + 360) % 360) - 180;
    if (ph === -180) ph = 180;
    value = sig(ph, 4);
    unit = '°';
    res = (360 / T) / run.rateHz;
    u = Math.max(w.params.uB.phaseDeg, res / Math.sqrt(6));
    kind = 'phase';
  }
  const r = addReading(w, {
    kind, instrumentId: 'scope01', value, unit, resolution: sig(res, 3), uncertainty: sig(u, 3), sourceObjectIds: ['scope01', ch === 'ch1' ? 'ch1p' : 'ch2p'],
    qualityFlags: relevant, trueValue: value, channel: ch, target: run.tips[ch], aux: null, run: run.id, setup: setupOfF27(w, run), trial: run.trial,
  });
  emitF27(w, kind === 'vpp' ? 'VPP_READ' : kind === 'freq' ? 'FREQ_READ' : 'PHASE_READ', warnIf(relevant), { v: value, unit });
  return { ok: true, id: r.id, value };
}

function readCursor(w: F27World, ch: 'ch1' | 'ch2', tS: number, runId?: number): F27DispatchResult {
  const got = scopeRead(w, ch, runId);
  if (!('ch' in got)) return got;
  const run = got;
  const qf = runFlagsF27(run, ch).filter((f) => f !== 'INVERTED' && f !== 'TRANSIENT');
  if (qf.includes('ALIASED')) {
    raiseFlags(w, ['ALIASED'], 'scope01');
    return { ok: false, code: 'ALIASED' };
  }
  raiseFlags(w, qf, 'scope01');
  const n = run.ch[ch].length;
  const k = Math.max(0, Math.min(n - 1, Math.round(tS * run.rateHz)));
  const value = sig(run.ch[ch][k] * run.lsb[ch], 6);
  const tk = sig(k / run.rateHz, 6);
  const r = addReading(w, {
    kind: 'trace', instrumentId: 'scope01', value, unit: 'V', resolution: run.lsb[ch], uncertainty: sig(Math.max(w.params.uB.volt, run.lsb[ch] / Math.sqrt(3)) + 0.02 * run.vdiv[ch], 4),
    sourceObjectIds: ['scope01', ch === 'ch1' ? 'ch1p' : 'ch2p'], qualityFlags: qf, trueValue: value, channel: ch, target: run.tips[ch], aux: tk, run: run.id, setup: setupOfF27(w, run), trial: run.trial,
  });
  emitF27(w, 'CURSOR_READ', warnIf(qf), { v: value, s: tk });
  return { ok: true, id: r.id, value };
}

/** Lo que muestra el multímetro: valor eficaz verdadero (V o mA). */
export function meterDisplayF27(w: F27World): { v: number; unit: 'V' | 'mA' | ''; flags: string[] } {
  const m = w.meter;
  const p = w.params.dmm;
  if (m.mode === 'off') return { v: NaN, unit: '', flags: ['METER_OFF'] };
  const unit = m.mode === 'VAC' ? 'V' : 'mA';
  if (m.leads === 'none') return { v: NaN, unit, flags: ['NO_LEADS'] };
  const rms = Math.sqrt(Math.max(0, m.ms));
  return m.mode === 'VAC' ? { v: quantizeReading(rms, p.vRes), unit, flags: [] } : { v: quantizeReading(rms * 1000, p.aRes * 1000), unit, flags: [] };
}

function readMeter(w: F27World): F27DispatchResult {
  const m = w.meter;
  const p = w.params;
  if (m.mode === 'off') return { ok: false, code: 'METER_OFF' };
  if (m.leads === 'none') return { ok: false, code: 'NO_LEADS' };
  const d = meterDisplayF27(w);
  const qf: string[] = [];
  if (w.timeS < m.settleUntil) qf.push('UNSTABLE');
  if (genActiveF27(w) && w.gen.mode === 'sine' && unsettled(w, w.timeS)) qf.push('TRANSIENT');
  if (!genActiveF27(w)) qf.push('NO_SOURCE');
  if (m.mode === 'VAC' && m.leads === 'in' && !w.slots.in) qf.push('SERIES_V');
  if (m.mode === 'AAC' && m.leads !== 'in') qf.push('SHORT');
  raiseFlags(w, qf, 'dmm01');
  const res = m.mode === 'VAC' ? p.dmm.vRes : p.dmm.aRes * 1000;
  const u = m.mode === 'VAC' ? Math.max(p.uB.volt, res / Math.sqrt(3)) + 0.01 * Math.abs(num(d.v)) : Math.max(p.uB.amp, res / Math.sqrt(3)) + 0.015 * Math.abs(num(d.v));
  const r = addReading(w, {
    kind: m.mode === 'VAC' ? 'vac' : 'aac', instrumentId: 'dmm01', value: d.v, unit: m.mode === 'VAC' ? 'V' : 'mA', resolution: res, uncertainty: sig(u, 4),
    sourceObjectIds: ['dmm01', 'leads01'], qualityFlags: qf, trueValue: sig(num(d.v)), target: m.leads, aux: null, setup: setupOfF27(w),
  });
  emitF27(w, 'METER_READ', warnIf(qf), { v: d.v, unit: d.unit });
  return { ok: true, id: r.id, value: d.v };
}

// ─────────────────────────── Paso ───────────────────────────

/** Forma de la magnitud que mide el multímetro (tensión o corriente), o null. */
function meterForm(w: F27World, info: LoopInfo, V: Form[]): Form | null {
  const m = w.meter;
  if (m.mode === 'off' || m.leads === 'none') return null;
  if (m.mode === 'VAC') {
    if (m.leads === 'gen') return genOutForm(info);
    if (m.leads === 's3') return V[3];
    return fSub(V[0], V[1]);
  }
  // Amperímetro: la corriente por sus 10 mΩ… 1 Ω (`rA`).
  const rA = w.params.dmm.rA;
  if (m.leads === 'gen') return fScale(genOutForm(info), 1 / rA);
  const slot: SlotId = m.leads === 'in' ? 'in' : 's3';
  const el = info.els.find((e) => e.slot === slot);
  if (!el || info.open) return F0;
  const id = w.slots[slot];
  const part = id ? w.parts[id] : null;
  if (!part || part.kind === 'L' || part.kind === 'C') return { ...F0, i: 1 };
  const R = part.kind === 'R' ? resistorOhms(w, part) : part.value;
  return Number.isFinite(R) ? { ...F0, i: R / (R + rA) } : { ...F0, i: 1 };
}

export function stepF27World(w: F27World): void {
  const p = w.params;
  const dt = p.dtS;
  const tStart = w.timeS;
  const tEnd = tStart + dt;
  w.tick++;
  let t = tStart;
  let guard = 0;
  let meterAcc = 0;
  let peak = 0;
  const heatR: Record<string, number> = {};
  const info = loopInfoF27(w);
  if (info.open) w.loopI = 0;
  const V = rowForms(w, info);
  const mf = meterForm(w, info, V);
  const L = w.energy;
  // Resistor en el zócalo p (en paralelo con el generador): su parte del calor de la rama paralela, ∝ su conductancia.
  const pid = w.lead === 'IN' ? w.slots.p : null;
  const gpR = pid && w.parts[pid].kind === 'R' && info.Gp > 0 ? 1 / resistorOhms(w, w.parts[pid]) : 0;
  const pShare = Number.isFinite(gpR) && gpR > 0 ? gpR / info.Gp : 0;
  while (t < tEnd - 1e-12 && guard++ < 20000) {
    const tNext = Math.min(tEnd, nextEdge(w, t));
    const h = tNext - t;
    const sol = segmentSolution(w, info, t);
    sampleScope(w, sol, V, t, tNext);
    if (!info.open) {
      const I = segmentIntegrals(sol, h);
      // Libro de energía exacto del tramo (ver conservation.ts): fuente, su resistencia, lo que está en paralelo y el lazo.
      if (info.ratio > 0) {
        const Rg = 1 / info.Gg;
        const kap = info.Gp / ((info.Gg + info.Gp) * Rg);
        const rho = info.Rth / Rg;
        const gi = I.si / info.ratio;
        const g2 = I.s2 / (info.ratio * info.ratio);
        L.source += kap * g2 + rho * gi;
        L.heat += Rg * (kap * kap * g2 + 2 * kap * rho * gi + rho * rho * I.i2);
        const hp = info.Gp * (info.ratio * info.ratio * g2 - 2 * info.ratio * info.Rth * gi + info.Rth * info.Rth * I.i2);
        L.heat += hp;
        if (pShare > 0) heatR[pid as string] = (heatR[pid as string] ?? 0) + pShare * hp;
      } else L.heat += info.Rth * I.i2;
      L.heat += info.Rser * I.i2;
      for (const el of info.els) if (el.part && w.parts[el.part].kind === 'R' && el.meter === null) heatR[el.part] = (heatR[el.part] ?? 0) + el.R * I.i2;
      for (const id of info.caps) w.parts[id].v += I.q / w.parts[id].value;
      const end = stateAt(sol, h);
      w.loopI = end.i;
      peak = Math.max(peak, Math.abs(end.i));
    } else if (info.Gg > 0 && info.Gp > 0) {
      // Lazo abierto con algo en paralelo con el generador: la fuente solo alimenta esa rama.
      const s2 = intProduct(sol.src, sol.src, h) / (info.ratio * info.ratio);
      const G = info.Gg + info.Gp;
      L.source += (info.Gp * info.Gg / G) * s2;
      L.heat += (info.Gp * info.Gg / G) * s2;
      if (pShare > 0) heatR[pid as string] = (heatR[pid as string] ?? 0) + pShare * (info.Gp * info.Gg / G) * s2 * (info.Gg / G);
    }
    if (mf) meterAcc += intProduct(formSum(mf, sol), formSum(mf, sol), h);
    t = tNext;
  }
  w.timeS = Math.round(tEnd * 1e6) / 1e6;
  // Multímetro: media exponencial del cuadrado (valor eficaz verdadero, constante de 0,3 s).
  if (mf) {
    const a = 1 - Math.exp(-dt / METER_TAU);
    w.meter.ms = w.meter.ms * (1 - a) + a * (meterAcc / dt);
  }
  thermal(w, heatR, dt);
  saturation(w, info, peak);
  solveLive(w);
}

/** Muestras del osciloscopio y disparo dentro del tramo [t, tEnd]. */
function sampleScope(w: F27World, sol: LoopSolution, V: Form[], t: number, tEnd: number) {
  const s = w.scope;
  const rowOf = (tip: TipAt) => (tip === 'none' ? null : V[ROW_IDX[tip]]);
  const at = (f: Form | null, tau: number) => {
    if (!f) return 0;
    const st = stateAt(sol, tau);
    return formAt(f, st);
  };
  // Disparo: cruce ascendente del CH1 por el nivel, buscado en una grilla fina del tramo.
  if (s.armed && w.recording === null) {
    const f1 = rowOf(s.ch1.tip);
    const step = Math.min(1 / rateOf(w), 1 / (40 * trueFreqF27(w)));
    const L = w.params.scope.trigLevel;
    let last = s.lastCh1;
    for (let tau = 0; t + tau <= tEnd + 1e-12; tau += step) {
      const v = at(f1, tau);
      if (last < L && v >= L) {
        const tc = t + tau - step * ((v - L) / (v - last || 1));
        const run = newRun(w, Math.max(t, tc), true);
        emitF27(w, 'SCOPE_TRIGGERED', 'INFO', { run: run.id });
        break;
      }
      last = v;
    }
    s.lastCh1 = last;
  }
  const run = recordingF27(w);
  if (!run) return;
  const f1 = rowOf(run.tips.ch1);
  const f2 = rowOf(run.tips.ch2);
  let k = run.ch.ch1.length;
  while (k < run.nPlanned && k < MAX_SAMPLES) {
    const ts = run.t0 + k / run.rateHz;
    if (ts > tEnd + 1e-12) break;
    if (ts >= t - 1e-12) {
      const tau = Math.max(0, ts - t);
      pushSample(w, run, 'ch1', channelVolt(w, run, 'ch1', at(f1, tau), ts));
      pushSample(w, run, 'ch2', channelVolt(w, run, 'ch2', at(f2, tau), ts));
    } else {
      // Muestra anterior al tramo (no debería pasar): se repite la última.
      run.ch.ch1.push(run.ch.ch1[run.ch.ch1.length - 1] ?? 0);
      run.ch.ch2.push(run.ch.ch2[run.ch.ch2.length - 1] ?? 0);
    }
    k++;
  }
  if (k >= run.nPlanned || k >= MAX_SAMPLES) {
    const save = w.timeS;
    w.timeS = Math.min(tEnd, run.t0 + (k - 1) / run.rateHz);
    finishRun(w, run);
    w.timeS = save;
  }
}

/** Temperatura de los resistores (del lazo y del zócalo p; modelo de primer orden) y potencia nominal (F27-E28). */
function thermal(w: F27World, heatR: Record<string, number>, dt: number) {
  const T = w.params.thermal;
  const a = 1 - Math.exp(-dt / T.tauS);
  let over = false;
  for (const [id, part] of Object.entries(w.parts)) {
    if (part.kind !== 'R') continue;
    const P = (heatR[id] ?? 0) / dt;
    part.tempC = Math.round((part.tempC + a * (T.ambientC + P * T.kPerW - part.tempC)) * 1000) / 1000;
    if (P > part.ratingW) {
      over = true;
      errF27(w, 'E28', 'R_OVERPOWER', 'ALERT', { id, w: r3(P) });
      const run = recordingF27(w);
      if (run && !run.flags.includes('HOT_R')) run.flags.push('HOT_R');
    }
    if (!part.burned && part.tempC > T.burnC) {
      part.burned = true;
      bumpF27(w, 'burned');
      emitF27(w, 'R_BURNED', 'CRITICAL', { id });
    }
  }
  if (!over) rearmErrF27(w, 'E28');
}

/** Saturación del núcleo: la inductancia cae si el pico de corriente pasa I_sat (modo realista, F27-E36). */
function saturation(w: F27World, info: LoopInfo, peakEnd: number) {
  if (info.open) {
    w.peakI = 0;
    return;
  }
  const t = w.timeS;
  const vg = genActiveF27(w) ? trueAmpF27(w) * info.ratio : 0;
  const steady = genActiveF27(w) && w.gen.mode === 'sine'
    ? steadyCurrentAmp({ R: info.Rser + info.Rth, L: info.L, K: info.K, src: { kind: 'sine', Vp: vg, w: omegaOf(w), th: phaseAt(w, t) } })
    : 0;
  w.peakI = sig(Math.max(peakEnd, steady), 6);
  if (w.params.scientificMode !== 'REALISTIC') return;
  for (const el of info.els) {
    if (!el.part) continue;
    const part = w.parts[el.part];
    if (part.kind !== 'L' || part.isat <= 0) continue;
    const x = w.peakI / part.isat;
    const lf = x > 1 ? sig(1 / (1 + 0.5 * (x - 1) * (x - 1)), 6) : 1;
    if (lf !== part.lf) {
      const u0 = storedEnergyF27(w, info);
      part.lf = lf;
      const info2 = loopInfoF27(w);
      w.energy.switching += storedEnergyF27(w, info2) - u0;
    }
    if (x > 1) {
      errF27(w, 'E36', 'CORE_SATURATED', 'WARN', { ma: Math.round(w.peakI * 1000) });
      const run = recordingF27(w);
      if (run && !run.flags.includes('SATURATED')) run.flags.push('SATURATED');
    } else rearmErrF27(w, 'E36');
  }
  // Protección de la salida de baja impedancia.
  if (genActiveF27(w) && w.gen.outZ === 'low' && w.peakI > w.params.gen.tripA) {
    const u0 = storedEnergyF27(w, info);
    w.gen.tripped = true;
    w.gen.changedT = w.timeS;
    emitF27(w, 'GEN_TRIPPED', 'ALERT', { ma: Math.round(w.peakI * 1000) });
    const info2 = loopInfoF27(w);
    if (info2.open) w.loopI = 0;
    w.energy.switching += storedEnergyF27(w, info2) - u0;
  }
}

export function runF27For(w: F27World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF27World(w);
}

export function f27Summary(w: F27World) {
  const t = loopTruthF27(w);
  return {
    on: genActiveF27(w),
    f: w.gen.freq,
    i: sig(w.loopI, 4),
    f0: sig(num(t.f0), 5),
    runs: w.runOrder.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

/** Lista de piezas del kit por tipo (para la vista y las pruebas). */
export const partsOfKindF27 = (w: F27World, kind: PartState['kind']) => Object.keys(w.parts).filter((id) => w.parts[id].kind === kind);
export const evalSumF27 = evalSum;
