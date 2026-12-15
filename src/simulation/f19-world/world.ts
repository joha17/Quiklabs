/**
 * Mundo de F19 — corriente, resistencia y ley de Ohm. Paso fijo determinista de 0,05 s (§6); la escena solo dibuja
 * este estado y envía hechos geométricos.
 *
 * - Netlist por contactos (§6): cada pata de componente y cada punta ocupa un agujero; el nodo eléctrico sale de la
 *   tira o del bus de ese agujero. La red (componentes con su R(T), cables de la fuente, puentes, multímetros con su
 *   resistencia de entrada o su derivación, óhmetro con corriente de prueba, patrón de 1 V) se resuelve por análisis
 *   nodal modificado. La fuente pasa de tensión constante a corriente constante al tocar su límite.
 * - Calentamiento (§3): R = R₂₀[1 + α(T − 20 °C)]. Resistor: C dT/dt = P − (T − T_a)/R_th; por encima de su potencia
 *   nominal se recalienta, a 150 °C deriva y a 220 °C se quema (circuito abierto). Filamento de la lámpara:
 *   C dT/dt = P − k_rad (T⁴ − T_a⁴) − k_c (T − T_a), integrado en subpasos de 5 ms mientras está energizado: la lámpara
 *   NO es óhmica porque su R sigue a su temperatura.
 * - Multímetros: la pantalla promedia la magnitud sobre su compuerta (0,2 s o 1 s), con escala del conversor, cero
 *   (REL), resolución y fuera de rango; el fusible de mA se funde por sobrecorriente.
 * - Agujas de la fuente con paralaje y con la pata abatida; termopar con constante de tiempo.
 */
import type { F19Command, F19DispatchResult, PpeItem } from './commands';
import {
  COMP_IDS, DIAL, TIP_IDS, type CompId, type ComponentState, type DialPos, type F19Object, type F19Params, type F19Setup, type F19World, type MeterFn,
  type MeterId, type MeterState, type Pose, type ReadingF19, type TipId,
} from './types';
import { hashRandom } from '../core/rng';
import { bumpF19, emitF19, errF19, flagF19, gaussF19, rearmErrF19 } from './events';
import { GMIN, NodeSets, solveNet, vAcross, type Netlist, type Solution } from './circuit';
import { holeNode, isPlugPoint, isPost, legSpan, overlapsF19, parseHole, parseSocket, traySocket } from './geometry';
import { quantizeReading } from '../instruments/force-sensor';

export { emitF19, latchF19, rearmF19, bumpF19, flagF19, errF19 } from './events';

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const K0 = 273.15;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const quant = quantizeReading;

/** Temperatura sobre la cual tocar un componente quema (°C) y sobre la cual el puesto no se cierra (°C). */
const HOT_TOUCH = 70;
const HOT_CLOSE = 45;
/** Tensión de salida sobre la cual cablear o cambiar componentes es hacerlo «bajo tensión» (V). */
const LIVE_V = 0.2;
/** Variación del filamento (K/s) sobre la cual la lámpara aún no llegó a su temperatura (F19-E10). */
const TRANSIENT_KS = 15;
/** Variación relativa dentro de la compuerta lenta que delata un transitorio promediado (F19-E24). */
const SPREAD = 0.003;

/** Escenarios docentes (§10). */
export const SF19 = {
  R10: 'F19-S01_resistor_10',
  R50: 'F19-S02_resistor_50',
  R100: 'F19-S03_resistor_100',
  LAMP: 'F19-S04_lamp_6v',
  LIMIT: 'F19-S05_supply_at_limit',
  VOLTMETER: 'F19-S06_nonideal_voltmeter',
  AMMETER: 'F19-S07_nonideal_ammeter',
  HEATING: 'F19-S08_heating_resistor',
  TOLERANCE: 'F19-S09_high_tolerance',
  LOOSE: 'F19-S10_loose_contact',
  RANGE: 'F19-S11_sensor_out_of_range',
  NO_SUPPLY: 'F19-S12_circuit_without_supply',
} as const;

export interface F19WorldSpec {
  objects: F19Object[];
  scenarios: string[];
  mode: string;
}

/** Lugar de las patas en la protoboard para los escenarios que dejan algo montado (las mismas de la ruta). */
export const MAIN_LEGS = { a: 'c8', b: 'c12' };

// ─────────────────────────── Creación ───────────────────────────

export function createF19World(spec: F19WorldSpec, seed: number, params: F19Params): F19World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F19Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const realistic = params.scientificMode === 'REALISTIC';
  const p: F19Params = structuredClone(params);
  if (has(SF19.VOLTMETER)) p.meter.rinV = 1e4;
  if (has(SF19.AMMETER)) {
    p.meter.shuntmA *= 5;
    p.meter.shuntA2 *= 5;
  }
  if (has(SF19.HEATING)) {
    p.resistor.alpha = 0.0039;
    p.resistor.rth *= 2;
  }
  if (has(SF19.TOLERANCE)) p.resistor.tolPct = 10;
  const spreadR = realistic || has(SF19.TOLERANCE);
  const amb = p.ambientC;
  const comp = (c: CompId, nominal: number): ComponentState => {
    const isLamp = c === 'lamp';
    const tol = isLamp ? 5 : p.resistor.tolPct;
    // El valor verdadero cae dentro de la tolerancia rotulada (realista) o es el rotulado (curricular).
    const r20 = isLamp ? (spreadR ? r6(p.lamp.r20 * (1 + 0.06 * h('lamp'))) : p.lamp.r20) : spreadR ? r6(nominal * (1 + 1.8 * (tol / 100) * h(`r${c}`))) : nominal;
    return {
      at: null, nominal, tolPct: tol, r20, alpha: isLamp ? p.lamp.alpha : realistic || has(SF19.HEATING) ? p.resistor.alpha : 0,
      tC: amb, dTdt: 0, pMax: isLamp ? p.lamp.vRated * p.lamp.iRated : p.resistor.pMax, drift: 1, burnt: false, i: 0, p: 0,
    };
  };
  const meter = (id: MeterId): MeterState => ({
    dial: has(SF19.RANGE) ? (id === 'm1' ? 'V2' : 'A2') : 'OFF',
    gain: realistic ? r6(1 + 2 * p.meter.gainSpread * h(`g${id}`)) : 1,
    calibrated: false, relOhm: 0, relA: 0, zeroedOhm: false, zeroedA: false, fuseOk: true, rate: 'fast', cfg: 1,
    gateT0: 0, gateSum: 0, gateDt: 0, gateMin: Infinity, gateMax: -Infinity, shown: null, shownT0: 0, shownSpread: 0,
  });
  const tips = Object.fromEntries(TIP_IDS.map((t) => [t, null])) as Record<TipId, string | null>;
  const w: F19World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects,
    comps: { r10: comp('r10', 10), r50: comp('r50', 50), r100: comp('r100', 100), lamp: comp('lamp', p.lamp.vRated) },
    tips,
    supply: { vSet: 0, iLim: has(SF19.LIMIT) ? p.supply.iLimMin : p.supply.iLimDefault, out: false, tilted: false, mode: 'OFF', vOut: 0, iOut: 0 },
    meters: { m1: meter('m1'), m2: meter('m2') },
    thermo: { on: false, clip: null, spot: 'body', tJ: amb, offsetC: realistic ? r2(p.thermo.offsetC * Math.sign(h('tc') || 1)) : 0 },
    board: { secured: false, driftCm: 0 },
    // Contacto flojo del escenario en el primer agujero de cada bus; en el modo realista, un agujero gastado lejos de la ruta.
    loose: [...(has(SF19.LOOSE) ? ['+1', '-1', 'a1'] : []), ...(realistic ? ['e22'] : [])],
    point: 1, trial: 1, configVersion: 1, changedT: 0, trialCfg: {},
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { supplied: 0, dissipated: 0, stored: 0, toRoom: 0 },
    charge: { out: 0, back: 0 },
    initialTotals: { components: COMP_IDS.length },
  };
  // Escenarios que dejan algo montado: el componente a probar en la protoboard, o el circuito armado sin la fuente.
  const pre: CompId | null = has(SF19.R10) ? 'r10' : has(SF19.R50) ? 'r50' : has(SF19.R100) || has(SF19.NO_SUPPLY) ? 'r100' : has(SF19.LAMP) ? 'lamp' : null;
  if (pre) w.comps[pre].at = { ...MAIN_LEGS };
  if (has(SF19.NO_SUPPLY)) {
    w.tips.m2R = '+5';
    w.tips.m2K = 'a8';
    w.tips.m1R = 'e8';
    w.tips.m1K = 'e12';
    w.tips.j1a = 'a12';
    w.tips.j1b = '-12';
  }
  return w;
}

// ─────────────────────────── Consultas ───────────────────────────

export const fnOf = (d: DialPos): MeterFn => (d === 'OFF' ? 'OFF' : d.startsWith('V') ? 'V' : d.startsWith('Ω') ? 'OHM' : 'A');

/** Pantalla de cada posición: unidad, factor desde SI, resolución y fondo de escala. */
export const DIAL_SPEC: Record<Exclude<DialPos, 'OFF'>, { unit: ReadingF19['unit']; k: number; res: number; fs: number }> = {
  V20: { unit: 'V', k: 1, res: 0.01, fs: 19.99 },
  V2: { unit: 'V', k: 1, res: 0.001, fs: 1.999 },
  A2: { unit: 'A', k: 1, res: 0.001, fs: 1.999 },
  mA200: { unit: 'mA', k: 1000, res: 0.1, fs: 199.9 },
  'Ω200': { unit: 'Ω', k: 1, res: 0.1, fs: 199.9 },
  'Ω2k': { unit: 'Ω', k: 1, res: 1, fs: 1999 },
};

/** Resistencia verdadera de un componente a su temperatura (Ω); un componente quemado queda abierto. */
export function compRF19(w: F19World, c: CompId): number {
  const s = w.comps[c];
  if (s.burnt) return 1e9;
  return Math.max(1e-3, s.r20 * (1 + s.alpha * (s.tC - 20)) * s.drift);
}

const contactR = (w: F19World, at: string | null, salt: string) => {
  if (!at) return 0;
  const k = w.params.contact;
  if (!w.loose.includes(at)) return k.ok;
  // Contacto flojo: cambia sin control cada 0,4 s (reproducible por semilla y tiempo).
  const u = hashRandom(w.seed, `${at}:${salt}:${Math.floor(w.timeS / 0.4)}`);
  return k.looseMin + (k.looseMax - k.looseMin) * u;
};

/** Nodo de cada pata de un componente (agujero de la protoboard o zócalo de su pinza en la bandeja). */
export function compNodes(w: F19World, c: CompId): [string, string] {
  const at = w.comps[c].at;
  return at ? [holeNode(at.a), holeNode(at.b)] : [holeNode(traySocket(c, 'a')), holeNode(traySocket(c, 'b'))];
}

const tipNode = (w: F19World, t: TipId) => (w.tips[t] ? holeNode(w.tips[t]!) : null);

export const supplyConnected = (w: F19World) => !!w.tips.psP && !!w.tips.psN;
/** La fuente entrega tensión a la protoboard (salida encendida, cables puestos, tensión no nula). */
export const energizedF19 = (w: F19World) => w.supply.out && supplyConnected(w) && w.supply.vSet > LIVE_V * 0.25;

/** Netlist del estado actual (con la fuente en tensión constante o en corriente constante). */
function netlist(w: F19World, cc: boolean): Netlist {
  const p = w.params;
  const net: Netlist = { ground: 'S-', r: [], i: [], v: null };
  for (const c of COMP_IDS) {
    const [a, b] = compNodes(w, c);
    const at = w.comps[c].at;
    net.r.push({ a, b, r: compRF19(w, c) + contactR(w, at?.a ?? null, `${c}a`) + contactR(w, at?.b ?? null, `${c}b`), tag: `comp:${c}` });
  }
  // Cables de la fuente.
  for (const [t, post] of [['psP', 'S+'], ['psN', 'S-']] as const) {
    const n = tipNode(w, t);
    if (n) net.r.push({ a: post, b: n, r: p.supply.leadOhm + contactR(w, w.tips[t], t), tag: `lead:${t}` });
  }
  // Puentes.
  for (const k of ['1', '2', '3']) {
    const a = `j${k}a` as TipId;
    const b = `j${k}b` as TipId;
    const na = tipNode(w, a);
    const nb = tipNode(w, b);
    if (na && nb) net.r.push({ a: na, b: nb, r: p.jumperOhm + contactR(w, w.tips[a], a) + contactR(w, w.tips[b], b), tag: `jumper:${k}` });
  }
  // Multímetros.
  for (const id of ['m1', 'm2'] as const) {
    const m = w.meters[id];
    const a = tipNode(w, `${id}R` as TipId);
    const b = tipNode(w, `${id}K` as TipId);
    const fn = fnOf(m.dial);
    if (!a || !b || fn === 'OFF') continue;
    const cr = contactR(w, w.tips[`${id}R` as TipId], `${id}R`) + contactR(w, w.tips[`${id}K` as TipId], `${id}K`);
    if (fn === 'V') net.r.push({ a, b, r: p.meter.rinV + p.meter.leadOhm + cr, tag: `meter:${id}` });
    else if (fn === 'A') {
      const open = m.dial === 'mA200' && !m.fuseOk;
      net.r.push({ a, b, r: open ? 1e9 : (m.dial === 'mA200' ? p.meter.shuntmA : p.meter.shuntA2) + p.meter.leadOhm + cr, tag: `meter:${id}` });
    } else {
      net.r.push({ a, b, r: 1e6, tag: `meter:${id}` });
      net.i.push({ from: b, to: a, i: m.dial === 'Ω200' ? p.meter.iOhm200 : p.meter.iOhm2k, tag: `ohm:${id}` });
    }
  }
  // Patrón de 1 V (Norton: V/r en paralelo con r).
  net.r.push({ a: 'R+', b: 'R-', r: p.ref.r, tag: 'ref' });
  net.i.push({ from: 'R-', to: 'R+', i: p.ref.v / p.ref.r, tag: 'ref' });
  // Fuente: resistencia de descarga siempre; tensión o corriente constante con la salida encendida.
  net.r.push({ a: 'S+', b: 'S-', r: 1e6, tag: 'bleed' });
  if (w.supply.out) {
    if (cc) net.i.push({ from: 'S-', to: 'S+', i: w.supply.iLim, tag: 'supplyCC' });
    else net.v = { p: 'S+', n: 'S-', v: w.supply.vSet, tag: 'supply' };
  }
  return net;
}

export interface CircuitStateF19 {
  net: Netlist;
  sol: Solution;
  mode: 'CV' | 'CC' | 'OFF';
  vOut: number;
  iOut: number;
}

/** Resuelve el circuito: tensión constante y, si la corriente supera el límite, corriente constante. */
export function solveF19(w: F19World): CircuitStateF19 {
  let net = netlist(w, false);
  let sol = solveNet(net);
  if (!w.supply.out) return { net, sol, mode: 'OFF', vOut: vAcross(sol, 'S+', 'S-'), iOut: 0 };
  // La corriente que sale por el borne + (descontada la resistencia de descarga interna).
  let iOut = sol.iV - w.supply.vSet / 1e6;
  if (Math.abs(iOut) <= w.supply.iLim) return { net, sol, mode: 'CV', vOut: w.supply.vSet, iOut };
  net = netlist(w, true);
  sol = solveNet(net);
  const vOut = vAcross(sol, 'S+', 'S-');
  iOut = w.supply.iLim - vOut / 1e6;
  return { net, sol, mode: 'CC', vOut, iOut };
}

/** Corriente por un elemento de resistencia del netlist (A, de a hacia b). */
export const elemI = (c: CircuitStateF19, tag: string) => {
  const e = c.net.r.find((x) => x.tag === tag);
  return e ? vAcross(c.sol, e.a, e.b) / e.r : 0;
};

/** Magnitud verdadera (SI) que ve un multímetro en este instante y si está conectado. */
export function meterTrueF19(w: F19World, c: CircuitStateF19, id: MeterId): { q: number; ok: boolean } {
  const m = w.meters[id];
  const fn = fnOf(m.dial);
  const e = c.net.r.find((x) => x.tag === `meter:${id}`);
  if (fn === 'OFF' || !e) return { q: NaN, ok: false };
  const v = vAcross(c.sol, e.a, e.b);
  if (fn === 'V') return { q: v * (w.params.meter.rinV / e.r), ok: true };
  if (fn === 'A') return { q: v / e.r, ok: true };
  const it = m.dial === 'Ω200' ? w.params.meter.iOhm200 : w.params.meter.iOhm2k;
  return { q: v / it + w.params.meter.leadOhm, ok: true };
}

/** Lo que muestra la pantalla (unidad del rango) a partir de una magnitud verdadera en SI. */
export function meterShowF19(w: F19World, id: MeterId, q: number): { v: number; ol: boolean } {
  const m = w.meters[id];
  if (m.dial === 'OFF' || !Number.isFinite(q)) return { v: NaN, ol: false };
  const S = DIAL_SPEC[m.dial];
  const fn = fnOf(m.dial);
  const g = m.calibrated ? 1 : m.gain;
  const off = fn === 'A' ? w.params.meter.offA : 0;
  let v = g * (q + off) * S.k;
  if (fn === 'A') v -= m.relA * S.k;
  if (fn === 'OHM') v -= m.relOhm;
  return { v: quant(v, S.res), ol: Math.abs(v) > S.fs };
}

/** Pantalla del multímetro para la escena (texto). */
export function meterDisplayF19(w: F19World, id: MeterId): { text: string; unit: string } {
  const m = w.meters[id];
  if (m.dial === 'OFF') return { text: '', unit: '' };
  const S = DIAL_SPEC[m.dial];
  if (m.shown === null) return { text: '----', unit: S.unit };
  const s = meterShowF19(w, id, m.shown);
  const d = Math.max(0, Math.round(-Math.log10(S.res)));
  return { text: s.ol || !Number.isFinite(s.v) ? ' OL ' : s.v.toFixed(d), unit: S.unit };
}

/** Valor de la aguja de la fuente (V o A) sin paralaje, con su error de clase y la pata abatida. */
export function needleF19(w: F19World, what: 'V' | 'I'): number {
  const P = w.params.supply;
  const fs = what === 'V' ? P.needleV : P.needleA;
  const truth = what === 'V' ? (w.supply.out ? w.supply.vOut : 0) : w.supply.out ? w.supply.iOut : 0;
  const cls = w.params.scientificMode === 'REALISTIC' ? 0.012 * fs * (hashRandom(w.seed, `needle${what}`) - 0.5) : 0;
  return clamp(truth + cls + (w.supply.tilted ? P.tiltBias * fs : 0), 0, fs * 1.02);
}

/** Temperatura que ve la unión del termopar (°C): el cuerpo, una fracción de la pata o el aire. */
function thermoTarget(w: F19World): number {
  const th = w.thermo;
  const amb = w.params.ambientC;
  if (!th.clip) return amb;
  const T = w.comps[th.clip].tC;
  return th.spot === 'leg' ? amb + w.params.thermo.legFrac * (T - amb) : T;
}

export const thermoDisplayF19 = (w: F19World) => (w.thermo.on ? quant(w.thermo.tJ + w.thermo.offsetC, w.params.thermo.resC) : NaN);

/** Componentes en la protoboard. */
export const onBoardF19 = (w: F19World) => COMP_IDS.filter((c) => !!w.comps[c].at);

/**
 * Topología de medida (estructural): conjuntos de nodos unidos por cables, puentes y patas en la misma tira; el
 * camino de la fuente por componentes y amperímetros; el voltímetro en paralelo o en serie.
 */
export function topologyF19(w: F19World): { comp: CompId | null; ammeter: MeterId | null; voltmeter: MeterId | null; topo: F19Setup['topo'] } {
  const ns = new NodeSets();
  for (const [t, post] of [['psP', 'S+'], ['psN', 'S-']] as const) {
    const n = tipNode(w, t);
    if (n) ns.union(post, n);
  }
  for (const k of ['1', '2', '3']) {
    const a = tipNode(w, `j${k}a` as TipId);
    const b = tipNode(w, `j${k}b` as TipId);
    if (a && b) ns.union(a, b);
  }
  const P = ns.find('S+');
  const N = ns.find('S-');
  const meters = (['m1', 'm2'] as const).map((id) => {
    const a = tipNode(w, `${id}R` as TipId);
    const b = tipNode(w, `${id}K` as TipId);
    return { id, fn: fnOf(w.meters[id].dial), a: a ? ns.find(a) : null, b: b ? ns.find(b) : null };
  }).filter((m) => m.a && m.b && m.fn !== 'OFF');
  const comps = onBoardF19(w).map((c) => {
    const [a, b] = compNodes(w, c);
    return { c, a: ns.find(a), b: ns.find(b) };
  });
  const sameSet = (x: { a: string | null; b: string | null }, a: string, b: string) => (x.a === a && x.b === b) || (x.a === b && x.b === a);
  if (!supplyConnected(w)) return { comp: null, ammeter: null, voltmeter: null, topo: 'none' };
  if (P === N) return { comp: null, ammeter: null, voltmeter: null, topo: 'shorted' };
  // Amperímetro en paralelo con un componente o con la fuente.
  for (const m of meters.filter((x) => x.fn === 'A')) {
    if (sameSet(m, P, N) || comps.some((c) => sameSet(m, c.a, c.b))) return { comp: null, ammeter: m.id, voltmeter: null, topo: 'ammeterParallel' };
  }
  // Caminos simples de + a −: aristas = componentes, amperímetros y (aparte) voltímetros.
  type Edge = { u: string; v: string; kind: 'comp' | 'A' | 'V'; id: string };
  const edges: Edge[] = [
    ...comps.filter((c) => c.a !== c.b).map((c) => ({ u: c.a, v: c.b, kind: 'comp' as const, id: c.c })),
    ...meters.map((m) => ({ u: m.a!, v: m.b!, kind: (m.fn === 'A' ? 'A' : 'V') as 'A' | 'V', id: m.id })),
  ].filter((e) => e.u !== e.v);
  const paths = (allow: (e: Edge) => boolean): Edge[][] => {
    const out: Edge[][] = [];
    const walk = (at: string, seen: Set<string>, path: Edge[]) => {
      if (out.length > 16) return;
      if (at === N) {
        out.push([...path]);
        return;
      }
      for (const e of edges) {
        if (!allow(e) || path.includes(e)) continue;
        const next = e.u === at ? e.v : e.v === at ? e.u : null;
        if (!next || seen.has(next)) continue;
        seen.add(next);
        path.push(e);
        walk(next, seen, path);
        path.pop();
        seen.delete(next);
      }
    };
    walk(P, new Set([P]), []);
    return out;
  };
  const main = paths((e) => e.kind !== 'V');
  if (!main.length) {
    const withV = paths(() => true).filter((pth) => pth.some((e) => e.kind === 'V') && pth.some((e) => e.kind === 'comp'));
    if (withV.length) return { comp: withV[0].find((e) => e.kind === 'comp')!.id as CompId, ammeter: null, voltmeter: withV[0].find((e) => e.kind === 'V')!.id as MeterId, topo: 'voltmeterSeries' };
    return { comp: null, ammeter: null, voltmeter: null, topo: 'none' };
  }
  if (main.some((pth) => !pth.some((e) => e.kind === 'comp'))) return { comp: null, ammeter: null, voltmeter: null, topo: 'shorted' };
  const single = main.length === 1 && main[0].filter((e) => e.kind === 'comp').length === 1 ? main[0] : null;
  if (!single) return { comp: null, ammeter: null, voltmeter: null, topo: 'none' };
  const ce = single.find((e) => e.kind === 'comp')!;
  const am = single.find((e) => e.kind === 'A');
  const vm = meters.find((m) => m.fn === 'V' && sameSet(m, ce.u, ce.v));
  return { comp: ce.id as CompId, ammeter: (am?.id as MeterId) ?? null, voltmeter: vm?.id ?? null, topo: am && vm ? 'ok' : 'none' };
}

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F19Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F19Command['type']>(['acknowledge', 'teacherStop', 'inspect', 'setPose', 'supplyOutput', 'remove', 'setVoltage', 'readTemperature', 'thermoPower', 'clipThermo']);

export function dispatchF19(w: F19World, cmd: F19Command): F19DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && cmd.type === 'supplyOutput' && cmd.on) return { ok: false, code: 'BLOCKED' };
  return route(w, cmd);
}

function route(w: F19World, cmd: F19Command): F19DispatchResult {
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
    case 'secureBoard':
      w.board.secured = !!cmd.on;
      if (cmd.on) w.board.driftCm = 0;
      emitF19(w, cmd.on ? 'BOARD_SECURED' : 'BOARD_RELEASED', 'INFO');
      return { ok: true };
    case 'plug':
      return plug(w, cmd.tip, cmd.at);
    case 'insert':
      return insert(w, cmd.comp, String(cmd.a), String(cmd.b));
    case 'remove':
      return remove(w, cmd.comp);
    case 'supplyOutput':
      return supplyOutput(w, !!cmd.on);
    case 'setVoltage': {
      const v = r2(clamp(cmd.v, 0, w.params.supply.vMax));
      if (v === w.supply.vSet) return { ok: true };
      w.supply.vSet = v;
      changed(w);
      return { ok: true, value: v };
    }
    case 'setCurrentLimit': {
      const P = w.params.supply;
      const a = r2(clamp(cmd.a, P.iLimMin, P.iLimMax));
      if (a === w.supply.iLim) return { ok: true };
      w.supply.iLim = a;
      changed(w);
      emitF19(w, 'LIMIT_SET', 'INFO', { a });
      return { ok: true, value: a };
    }
    case 'tiltSupply':
      w.supply.tilted = !!cmd.on;
      emitF19(w, cmd.on ? 'SUPPLY_TILTED' : 'SUPPLY_LEVEL', 'INFO');
      return { ok: true };
    case 'readSupply':
      return readSupply(w, cmd.what === 'I' ? 'I' : 'V', num(cmd.viewDeg));
    case 'setDial':
      return setDial(w, cmd.meter, cmd.pos);
    case 'meterRel':
      return meterRel(w, cmd.meter);
    case 'calibrateMeter':
      return calibrateMeter(w, cmd.meter);
    case 'setMeterRate': {
      const m = w.meters[cmd.meter];
      if (!m) return { ok: false, code: 'NO_OBJECT' };
      const rate = cmd.rate === 'slow' ? 'slow' : 'fast';
      if (m.rate === rate) return { ok: true };
      m.rate = rate;
      reconfigure(w, m);
      emitF19(w, 'RATE_SET', 'INFO', { inst: meterObj(cmd.meter), rate: rate === 'slow' ? 1 : 0.2 });
      return { ok: true };
    }
    case 'replaceFuse': {
      const m = w.meters[cmd.meter];
      if (!m) return { ok: false, code: 'NO_OBJECT' };
      if (energizedF19(w)) return { ok: false, code: 'LIVE' };
      m.fuseOk = true;
      rearmErrF19(w, 'E01');
      emitF19(w, 'FUSE_REPLACED', 'INFO', { inst: meterObj(cmd.meter) });
      return { ok: true };
    }
    case 'readMeter':
      return readMeter(w, cmd.meter);
    case 'thermoPower':
      w.thermo.on = !!cmd.on;
      emitF19(w, cmd.on ? 'THERMO_ON' : 'THERMO_OFF', 'INFO');
      return { ok: true };
    case 'clipThermo':
      return clipThermo(w, cmd.comp, cmd.spot === 'leg' ? 'leg' : 'body');
    case 'readTemperature':
      return readTemperature(w);
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) {
        w.supply.out = false;
        settleSupply(w);
      }
      emitF19(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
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

function startWork(w: F19World): F19DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF19(w, `err:${PPE_ERR[k][0]}`);
      emitF19(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF19(w, 'ppe');
  emitF19(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

const meterObj = (id: MeterId) => (id === 'm1' ? 'mm1' : 'mm2');

function inspect(w: F19World, target: string): F19DispatchResult {
  const o = w.objects[target];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  flagF19(w, `inspected:${target}`);
  const p = w.params;
  switch (o.kind) {
    case 'board':
      emitF19(w, w.board.secured ? 'INSPECT_BOARD' : 'INSPECT_BOARD_LOOSE', w.board.secured ? 'INFO' : 'WARN', { n: 24 });
      break;
    case 'supply':
      emitF19(w, 'INSPECT_SUPPLY', 'INFO', { v: p.supply.vMax, a: w.supply.iLim });
      break;
    case 'tray':
      emitF19(w, 'INSPECT_TRAY', 'INFO');
      break;
    case 'resistor': {
      const c = w.comps[target as CompId];
      emitF19(w, 'INSPECT_RESISTOR', 'INFO', { r: c.nominal, tol: c.tolPct, w: c.pMax });
      break;
    }
    case 'lamp':
      emitF19(w, 'INSPECT_LAMP', 'INFO', { v: p.lamp.vRated, a: p.lamp.iRated });
      break;
    case 'meter': {
      const m = w.meters[target === 'mm1' ? 'm1' : 'm2'];
      emitF19(w, m.fuseOk ? 'INSPECT_METER' : 'INSPECT_METER_FUSE', m.fuseOk ? 'INFO' : 'WARN', { a: p.meter.fuseA });
      break;
    }
    case 'reference':
      emitF19(w, 'INSPECT_REF', 'INFO', { v: p.ref.v });
      break;
    case 'thermocouple':
      emitF19(w, 'INSPECT_THERMO', 'INFO', { res: p.thermo.resC });
      break;
    case 'lead':
      emitF19(w, 'INSPECT_LEADS', 'INFO');
      break;
    case 'jumper':
      emitF19(w, 'INSPECT_JUMPERS', 'INFO');
      break;
    default:
      emitF19(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand']);

function setPose(w: F19World, id: string, pose: Pose, support?: string): F19DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

/** El circuito o la fuente cambiaron: nuevo punto de operación. */
function changed(w: F19World) {
  w.point++;
  w.changedT = w.timeS;
  settleSupply(w);
}

/** Recalcula la fuente sin avanzar el tiempo (para que la escena y las agujas respondan al instante). */
function settleSupply(w: F19World) {
  const c = solveF19(w);
  w.supply.mode = c.mode;
  w.supply.vOut = r6(c.vOut);
  w.supply.iOut = r6(c.iOut);
  for (const k of COMP_IDS) {
    const i = elemI(c, `comp:${k}`);
    w.comps[k].i = i;
    w.comps[k].p = i * i * compRF19(w, k);
  }
}

/** Nueva configuración de un instrumento: la pantalla vuelve a empezar su compuerta. */
function reconfigure(w: F19World, m: MeterState) {
  m.cfg++;
  w.configVersion++;
  m.gateT0 = w.timeS;
  m.gateSum = 0;
  m.gateDt = 0;
  m.gateMin = Infinity;
  m.gateMax = -Infinity;
  m.shown = null;
}

/** Cablear con la fuente entregando tensión: chispa en el contacto (F19-E05); cambiar un componente así: F19-E15. */
function liveWork(w: F19World, code: 'E05' | 'E15', what: string) {
  if (!energizedF19(w) || w.supply.vSet < LIVE_V) return;
  errF19(w, code, code === 'E05' ? 'WIRED_LIVE' : 'SWAPPED_LIVE', 'WARN', { what });
  emitF19(w, 'SPARK', 'WARN');
}

/** Protoboard suelta: cada enchufe la corre; al llegar a 0,45 cm los cables de la fuente salen de su agujero (F19-E28). */
function nudgeBoard(w: F19World) {
  if (w.board.secured) return;
  w.board.driftCm = r3(w.board.driftCm + 0.15);
  if (w.board.driftCm >= 0.45) {
    const out = (['psP', 'psN'] as const).filter((t) => w.tips[t] && parseHole(w.tips[t]!));
    if (out.length) {
      for (const t of out) w.tips[t] = null;
      errF19(w, 'E28', 'BOARD_SLID', 'WARN');
      changed(w);
    }
    w.board.driftCm = 0;
  }
}

const occupiedBy = (w: F19World, at: string): string | null => {
  for (const t of TIP_IDS) if (w.tips[t] === at) return t;
  for (const c of COMP_IDS) {
    const s = w.comps[c].at;
    if (s && (s.a === at || s.b === at)) return c;
  }
  return null;
};

function plug(w: F19World, tip: TipId, at: string | null): F19DispatchResult {
  if (!TIP_IDS.includes(tip)) return { ok: false, code: 'NO_OBJECT' };
  const prev = w.tips[tip];
  if (at === prev) return { ok: true };
  if (at !== null) {
    if (typeof at !== 'string' || !isPlugPoint(at)) return { ok: false, code: 'NO_SEAT' };
    // Los cables de la fuente salen de sus bornes: van a la protoboard; las puntas de los multímetros también a los bornes y al patrón.
    if (isPost(at) && (tip.startsWith('ps') || tip.startsWith('j'))) return { ok: false, code: 'NO_SEAT' };
    if (parseSocket(at) && !tip.startsWith('m')) return { ok: false, code: 'NO_SEAT' };
    if (parseSocket(at) && w.comps[parseSocket(at)!.comp].at) return { ok: false, code: 'EMPTY_CLIP' };
    if (!isPost(at) && occupiedBy(w, at)) return { ok: false, code: 'OCCUPIED' };
  }
  w.tips[tip] = at;
  if (at !== null && overlapsF19(w, 0.02, (s) => s.part === `tip:${tip}`).length) {
    w.tips[tip] = prev;
    return { ok: false, code: 'NO_ROOM' };
  }
  const meter = tip[0] === 'm' ? w.meters[tip.slice(0, 2) as MeterId] : null;
  if (!meter || fnOf(meter.dial) === 'A') liveWork(w, 'E05', tip);
  emitF19(w, at ? 'TIP_PLUGGED' : 'TIP_UNPLUGGED', 'INFO', { tip, at: at ?? '—' });
  if ((prev && parseHole(prev)) || (at && parseHole(at))) nudgeBoard(w);
  changed(w);
  return { ok: true };
}

function insert(w: F19World, c: CompId, a: string, b: string): F19DispatchResult {
  const s = w.comps[c];
  if (!s) return { ok: false, code: 'NO_OBJECT' };
  if (s.at && s.at.a === a && s.at.b === b) return { ok: true };
  if (s.tC > HOT_TOUCH) {
    errF19(w, 'E09', 'TOUCHED_HOT', 'CRITICAL', { c: s.tC });
    return { ok: false, code: 'HOT' };
  }
  if (!parseHole(a) || !parseHole(b) || a === b) return { ok: false, code: 'NO_SEAT' };
  const span = legSpan(a, b);
  const G = { min: 4.4, max: 9.1 };
  if (!(span >= G.min && span <= G.max)) return { ok: false, code: 'BAD_SPAN' };
  const prev = s.at;
  s.at = null;
  const occ = occupiedBy(w, a) ?? occupiedBy(w, b);
  if (occ) {
    s.at = prev;
    return { ok: false, code: 'OCCUPIED' };
  }
  s.at = { a, b };
  // Las puntas de prueba que estaban en su pinza de la bandeja se sueltan (la pinza queda vacía).
  for (const t of TIP_IDS) if (w.tips[t] && parseSocket(w.tips[t]!)?.comp === c) w.tips[t] = null;
  if (overlapsF19(w, 0.02, (x) => x.obj === c).length) {
    s.at = prev;
    return { ok: false, code: 'NO_ROOM' };
  }
  liveWork(w, 'E15', c);
  if (holeNode(a) === holeNode(b)) errF19(w, 'E03', 'COMPONENT_SHORTED', 'WARN', { target: c });
  else rearmErrF19(w, 'E03');
  w.trial++;
  emitF19(w, 'COMPONENT_INSERTED', 'INFO', { target: c, a, b });
  nudgeBoard(w);
  changed(w);
  return { ok: true };
}

function remove(w: F19World, c: CompId): F19DispatchResult {
  const s = w.comps[c];
  if (!s) return { ok: false, code: 'NO_OBJECT' };
  if (!s.at) return { ok: true };
  if (s.tC > HOT_TOUCH) {
    // Tomar con la mano un componente caliente: quemadura (F19-E09). Hay que esperar a que se enfríe.
    errF19(w, 'E09', 'TOUCHED_HOT', 'CRITICAL', { c: Math.round(s.tC) });
    return { ok: false, code: 'HOT' };
  }
  liveWork(w, 'E15', c);
  s.at = null;
  if (w.thermo.clip === c) w.thermo.clip = null;
  w.trial++;
  emitF19(w, 'COMPONENT_REMOVED', 'INFO', { target: c });
  nudgeBoard(w);
  changed(w);
  return { ok: true };
}

function supplyOutput(w: F19World, on: boolean): F19DispatchResult {
  if (w.supply.out === on) return { ok: true };
  w.supply.out = on;
  changed(w);
  emitF19(w, on ? 'OUTPUT_ON' : 'OUTPUT_OFF', 'INFO', { v: w.supply.vSet });
  const cc = on && w.supply.mode === 'CC';
  if (cc) emitF19(w, 'SUPPLY_CC', 'WARN', { a: w.supply.iLim });
  return { ok: true };
}

function setDial(w: F19World, id: MeterId, pos: DialPos): F19DispatchResult {
  const m = w.meters[id];
  if (!m || !(DIAL as readonly string[]).includes(pos)) return { ok: false, code: 'UNKNOWN' };
  if (m.dial === pos) return { ok: true };
  m.dial = pos;
  reconfigure(w, m);
  settleSupply(w);
  emitF19(w, 'DIAL_SET', 'INFO', { inst: meterObj(id), pos });
  return { ok: true };
}

function meterRel(w: F19World, id: MeterId): F19DispatchResult {
  const m = w.meters[id];
  if (!m) return { ok: false, code: 'NO_OBJECT' };
  const fn = fnOf(m.dial);
  if (fn !== 'OHM' && fn !== 'A') return { ok: false, code: 'NO_REL' };
  const a = tipNode(w, `${id}R` as TipId);
  const b = tipNode(w, `${id}K` as TipId);
  if (!a || !b) return { ok: false, code: 'NOT_CONNECTED' };
  const c = solveF19(w);
  const { q } = meterTrueF19(w, c, id);
  if (fn === 'OHM') {
    // REL del óhmetro: con las puntas en cortocircuito (el mismo nodo), resta la resistencia de los cables.
    if (a !== b) return { ok: false, code: 'NOT_SHORTED' };
    m.relOhm = r3((m.calibrated ? 1 : m.gain) * q);
    m.zeroedOhm = true;
  } else {
    if (Math.abs(q) > 1e-5) return { ok: false, code: 'CURRENT_FLOWING' };
    m.relA = r6((m.calibrated ? 1 : m.gain) * w.params.meter.offA);
    m.zeroedA = true;
  }
  reconfigure(w, m);
  emitF19(w, 'METER_ZEROED', 'INFO', { inst: meterObj(id) });
  return { ok: true };
}

function calibrateMeter(w: F19World, id: MeterId): F19DispatchResult {
  const m = w.meters[id];
  if (!m) return { ok: false, code: 'NO_OBJECT' };
  if (m.dial !== 'V2') return { ok: false, code: 'WRONG_RANGE' };
  const r = w.tips[`${id}R` as TipId];
  const k = w.tips[`${id}K` as TipId];
  if (r === 'REF-' && k === 'REF+') return { ok: false, code: 'REVERSED' };
  if (r !== 'REF+' || k !== 'REF-') return { ok: false, code: 'NOT_ON_REF' };
  m.calibrated = true;
  reconfigure(w, m);
  flagF19(w, `cal:${id}`);
  emitF19(w, 'METER_CALIBRATED', 'INFO', { inst: meterObj(id), v: w.params.ref.v });
  return { ok: true };
}

function clipThermo(w: F19World, comp: CompId | null, spot: 'body' | 'leg'): F19DispatchResult {
  if (comp !== null && !COMP_IDS.includes(comp)) return { ok: false, code: 'NO_OBJECT' };
  if (comp === 'lamp') return { ok: false, code: 'NOT_CLIPPABLE' };
  const prev = { clip: w.thermo.clip, spot: w.thermo.spot };
  w.thermo.clip = comp;
  w.thermo.spot = spot;
  if (comp && overlapsF19(w, 0.02, (s) => s.obj === 'thermo01' && s.part === 'clip').length) {
    w.thermo.clip = prev.clip;
    w.thermo.spot = prev.spot;
    return { ok: false, code: 'NO_ROOM' };
  }
  emitF19(w, comp ? 'THERMO_CLIPPED' : 'THERMO_UNCLIPPED', 'INFO', { target: comp ?? '—' });
  return { ok: true };
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF19['kind'], string> = { voltage: 'V', current: 'I', resistance: 'R', supply: 'F', temperature: 'θ' };

function addReading(w: F19World, r: Omit<ReadingF19, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'>): ReadingF19 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF19 = { ...r, configVersion: w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

/** Bandera de calidad → error de técnica que la explica. */
const FLAG_ERR: Record<string, [string, string]> = {
  PARALLEL_A: ['E01', 'AMMETER_PARALLEL'],
  FUSE: ['E01', 'AMMETER_PARALLEL'],
  SERIES_V: ['E02', 'VOLTMETER_SERIES'],
  SHORTED: ['E03', 'COMPONENT_SHORTED'],
  COARSE: ['E08', 'RANGE_TOO_COARSE'],
  TRANSIENT: ['E10', 'FILAMENT_NOT_STEADY'],
  OVERPOWER: ['E14', 'OVERPOWER'],
  LOOSE: ['E16', 'LOOSE_CONTACT'],
  REVERSED: ['E17', 'POLARITY_REVERSED'],
  NO_ZERO: ['E21', 'NOT_ZEROED'],
  CLIPPED: ['E22', 'SENSOR_SATURATED'],
  UNPLUGGED: ['E23', 'NO_SIGNAL'],
  LOW_RATE: ['E24', 'LOW_RATE'],
  OFF_BODY: ['E25', 'THERMO_OFF_BODY'],
  TILTED: ['E26', 'SUPPLY_TILTED_READ'],
  UNCALIBRATED: ['E27', 'METER_UNCALIBRATED'],
  DRIFT: ['E28', 'BOARD_SLID'],
  PARALLAX: ['E29', 'NEEDLE_PARALLAX'],
  UNSTABLE: ['E30', 'READ_BEFORE_STABLE'],
  CONFIG_CHANGED: ['E32', 'CONFIG_DURING_SERIES'],
  DAMAGED: ['E39', 'READ_AFTER_DAMAGE'],
};
export const FLAG_ERR_F19 = FLAG_ERR;

const raiseFlags = (w: F19World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF19(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF19(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};

const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f] || f === 'LIVE') ? 'WARN' : 'INFO');

/** Montaje del instante (para emparejar lecturas y para el docente). */
function setupOf(w: F19World, comp: CompId | null, topo: F19Setup['topo']): F19Setup {
  const c = comp ? w.comps[comp] : null;
  return {
    comp, onBoard: onBoardF19(w), vSet: w.supply.vSet, out: w.supply.out, point: w.point, trial: w.trial, topo,
    trueV: c ? r6(c.i * compRF19(w, comp!)) : 0, trueI: c ? r6(c.i) : 0, tC: c ? r2(c.tC) : w.params.ambientC,
  };
}

/** Componente entre dos nodos (las puntas de un óhmetro o de un voltímetro). */
function compBetween(w: F19World, a: string, b: string): CompId | null {
  for (const c of COMP_IDS) {
    const [x, y] = compNodes(w, c);
    if ((x === a && y === b) || (x === b && y === a)) return c;
  }
  return null;
}

const looseInCircuit = (w: F19World) => w.loose.some((at) => occupiedBy(w, at));

function readMeter(w: F19World, id: MeterId): F19DispatchResult {
  const m = w.meters[id];
  if (!m) return { ok: false, code: 'NO_OBJECT' };
  const p = w.params;
  const fn = fnOf(m.dial);
  const inst = meterObj(id);
  const flags: string[] = [];
  const a = tipNode(w, `${id}R` as TipId);
  const b = tipNode(w, `${id}K` as TipId);
  const topo = topologyF19(w);
  const kind: ReadingF19['kind'] = fn === 'V' ? 'voltage' : fn === 'A' ? 'current' : 'resistance';
  const S = m.dial === 'OFF' ? DIAL_SPEC.V20 : DIAL_SPEC[m.dial];
  // Qué se mide: el componente entre las puntas (óhmetro, voltímetro), o el que conduce la corriente (amperímetro).
  let target: string | undefined;
  let comp: CompId | null = null;
  if (a && b) {
    if (fn === 'OHM' && a === b) {
      const ta = parseHole(w.tips[`${id}R` as TipId] ?? '');
      target = ta && (ta.row === '+' || ta.row === '-') ? 'bus' : ta ? 'strip' : 'continuity';
    } else {
      comp = compBetween(w, a, b);
      if (fn === 'A') comp = topo.ammeter === id ? topo.comp : comp;
      if (fn === 'V' && !comp && (a === 'S+' || b === 'S+')) target = 'supply';
      if ((a === 'R+' && b === 'R-') || (a === 'R-' && b === 'R+')) target = 'reference';
      target = target ?? comp ?? undefined;
    }
  }
  if (fn === 'OFF' || !a || !b) {
    flags.push('UNPLUGGED');
    raiseFlags(w, flags, inst);
    const r = addReading(w, {
      kind, instrumentId: inst, value: NaN, unit: S.unit, resolution: S.res, uncertainty: S.res, sourceObjectIds: [inst], qualityFlags: flags, trueValue: 0, target, dial: m.dial,
      setup: setupOf(w, comp, topo.topo),
    });
    emitF19(w, 'METER_NO_SIGNAL', 'WARN', { inst });
    return { ok: true, id: r.id, value: NaN };
  }
  const c = solveF19(w);
  const truth = meterTrueF19(w, c, id).q;
  const q = m.shown ?? truth;
  if (m.shown === null || m.shownT0 < w.changedT - 1e-9) flags.push('UNSTABLE');
  if (m.rate === 'slow' && m.shownSpread > SPREAD) flags.push('LOW_RATE');
  const shown = meterShowF19(w, id, q);
  const ol = shown.ol;
  let v = shown.v;
  if (Number.isFinite(v) && !ol && p.noiseFactor > 0 && fn !== 'OHM') v = quant(v + gaussF19(w) * p.meter.noiseCounts * S.res * 0.5 * p.noiseFactor, S.res);
  if (ol) {
    flags.push('CLIPPED');
    v = NaN;
  }
  if (!m.calibrated) flags.push('UNCALIBRATED');
  if (fn === 'OHM' && !m.zeroedOhm) flags.push('NO_ZERO');
  if (fn === 'A' && !m.zeroedA) flags.push('NO_ZERO');
  if (fn === 'A' && m.dial === 'mA200' && !m.fuseOk) flags.push('FUSE');
  if ((fn === 'V' || fn === 'A') && Number.isFinite(v) && v < -2 * S.res) flags.push('REVERSED');
  if ((fn === 'V' || fn === 'A') && Number.isFinite(v) && Math.abs(v) > 0 && Math.abs(v) < 0.04 * S.fs && energizedF19(w)) flags.push('COARSE');
  if (fn === 'OHM' && energizedF19(w)) flags.push('LIVE');
  if (topo.topo === 'ammeterParallel' && energizedF19(w)) flags.push('PARALLEL_A');
  if (topo.topo === 'voltmeterSeries' && energizedF19(w)) flags.push('SERIES_V');
  if (comp && w.comps[comp].at && holeNode(w.comps[comp].at!.a) === holeNode(w.comps[comp].at!.b)) flags.push('SHORTED');
  if (comp === 'lamp' && energizedF19(w) && Math.abs(w.comps.lamp.dTdt) > TRANSIENT_KS) flags.push('TRANSIENT');
  if (comp && comp !== 'lamp' && w.comps[comp].p > w.comps[comp].pMax * 1.0001 && energizedF19(w)) flags.push('OVERPOWER');
  if (comp && (w.comps[comp].drift !== 1 || w.comps[comp].burnt)) flags.push('DAMAGED');
  if ((fn === 'V' || fn === 'A') && energizedF19(w) && looseInCircuit(w)) flags.push('LOOSE');
  if (!w.board.secured && w.evidence['latch:e:E28']) flags.push('DRIFT');
  // Una serie con la misma función: si la configuración cambió entre sus lecturas, el ensayo mezcla dos condiciones.
  const key = `${w.trial}:${id}:${fn}`;
  if (w.trialCfg[key] === undefined) w.trialCfg[key] = m.cfg;
  else if (w.trialCfg[key] !== m.cfg) flags.push('CONFIG_CHANGED');
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, inst);
  const acc = fn === 'V' ? 0.005 : fn === 'A' ? 0.008 : 0.008;
  const u = Number.isFinite(v) ? Math.hypot(S.res / Math.sqrt(12), (acc * Math.abs(v)) / Math.sqrt(3)) : S.res;
  const r = addReading(w, {
    kind, instrumentId: inst, value: v, unit: S.unit, resolution: S.res, uncertainty: u, sourceObjectIds: [inst, ...(comp ? [comp] : [])], qualityFlags: qf,
    trueValue: truth * S.k, target, dial: m.dial, setup: setupOf(w, comp, topo.topo),
  });
  emitF19(w, 'METER_READ', warnIf(qf), { inst, v: Number.isFinite(v) ? v : '—', unit: S.unit });
  const live = qf.includes('LIVE');
  if (live) emitF19(w, 'OHM_LIVE', 'WARN', { inst });
  return { ok: true, id: r.id, value: v };
}

function readSupply(w: F19World, what: 'V' | 'I', viewDeg: number): F19DispatchResult {
  const P = w.params.supply;
  const flags: string[] = [];
  const view = clamp(viewDeg, -80, 80);
  const fs = what === 'V' ? P.needleV : P.needleA;
  let shift = 0;
  if (Math.abs(view) > 5) {
    // La aguja va separada de la escala: mirada de costado se proyecta sobre otra marca (escala de 10 cm).
    flags.push('PARALLAX');
    shift = ((P.gapCm * Math.tan(view * DEG)) / 10) * fs;
  }
  if (w.supply.tilted) flags.push('TILTED');
  if (w.timeS - w.changedT < 0.6) flags.push('UNSTABLE');
  const res = what === 'V' ? P.needleRes : P.needleRes / 10;
  const value = quant(needleF19(w, what) + shift, res);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'ps01');
  const topo = topologyF19(w);
  const r = addReading(w, {
    kind: 'supply', instrumentId: 'ps01', value, unit: what === 'V' ? 'V' : 'A', resolution: res, uncertainty: Math.hypot(res / Math.sqrt(12), (0.025 * fs) / Math.sqrt(3)), sourceObjectIds: ['ps01'],
    qualityFlags: qf, trueValue: what === 'V' ? w.supply.vOut : w.supply.iOut, target: what, setup: setupOf(w, topo.comp, topo.topo),
  });
  emitF19(w, 'SUPPLY_READ', warnIf(qf), { what, v: value });
  return { ok: true, id: r.id, value };
}

function readTemperature(w: F19World): F19DispatchResult {
  const p = w.params;
  const flags: string[] = [];
  if (!w.thermo.on) flags.push('UNPLUGGED');
  if (w.thermo.clip && w.thermo.spot === 'leg') flags.push('OFF_BODY');
  if (Math.abs(thermoTarget(w) - w.thermo.tJ) > 0.3) flags.push('UNSTABLE');
  const value = w.thermo.on ? quant(w.thermo.tJ + w.thermo.offsetC + gaussF19(w) * 0.03 * p.noiseFactor, p.thermo.resC) : NaN;
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'thermo01');
  const comp = w.thermo.clip;
  const topo = topologyF19(w);
  const r = addReading(w, {
    kind: 'temperature', instrumentId: 'thermo01', value, unit: '°C', resolution: p.thermo.resC, uncertainty: p.uB.thermoC, sourceObjectIds: ['thermo01', ...(comp ? [comp] : [])],
    qualityFlags: qf, trueValue: comp ? w.comps[comp].tC : p.ambientC, target: comp ?? 'air', setup: { ...setupOf(w, comp, topo.topo), trueV: comp ? w.comps[comp].p : 0 },
  });
  emitF19(w, 'TEMPERATURE_READ', warnIf(qf), { c: value });
  return { ok: true, id: r.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F19World): F19DispatchResult {
  const hot = COMP_IDS.some((c) => w.comps[c].tC > HOT_CLOSE);
  if (w.supply.out || hot) {
    // Cerrar con la fuente encendida o con un componente caliente: queda energía en el puesto (F19-E40).
    errF19(w, 'E40', 'UNSAFE_CLOSE', 'CRITICAL', { what: w.supply.out ? 'supply' : 'hot' });
    return { ok: false, code: w.supply.out ? 'OUTPUT_ON' : 'HOT' };
  }
  if (w.meters.m1.dial !== 'OFF' || w.meters.m2.dial !== 'OFF') return { ok: false, code: 'METER_ON' };
  if (w.thermo.on) return { ok: false, code: 'THERMO_ON' };
  if (w.safety.block) return { ok: false, code: 'BLOCKED' };
  rearmErrF19(w, 'E40');
  flagF19(w, 'stationClosed');
  emitF19(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F19World): F19DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (w.supply.out) return { ok: false, code: 'OUTPUT_ON' };
  if (b.code === 'COMPONENT_BURNT' && COMP_IDS.some((c) => w.comps[c].burnt && w.comps[c].at)) return { ok: false, code: 'REMOVE_FIRST' };
  w.safety.block = null;
  emitF19(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

/** Avance térmico de un componente durante `h` s con su potencia actual. */
function heat(w: F19World, c: CompId, h: number) {
  const s = w.comps[c];
  const p = w.params;
  const amb = p.ambientC;
  let loss: number;
  let C: number;
  if (c === 'lamp') {
    const L = p.lamp;
    const kRad = lampKRad(p);
    loss = kRad * ((s.tC + K0) ** 4 - (amb + K0) ** 4) + L.kCond * (s.tC - amb);
    C = L.cth;
  } else {
    loss = (s.tC - amb) / p.resistor.rth;
    C = p.resistor.cth;
  }
  const dT = ((s.p - loss) * h) / C;
  s.tC = r6(s.tC + dT);
  s.dTdt = dT / h;
  w.energy.stored += C * dT;
  w.energy.toRoom += loss * h;
}

/** Coeficiente de radiación del filamento (W/K⁴): a 6 V llega a la temperatura de diseño con la corriente nominal. */
export function lampKRad(p: F19Params): number {
  const L = p.lamp;
  const P = L.vRated * L.iRated;
  const amb = p.ambientC;
  return (P - L.kCond * (L.hotC - amb)) / ((L.hotC + K0) ** 4 - (amb + K0) ** 4);
}

/** Un subpaso: resuelve, reparte potencias, carga y energía, integra temperaturas y alimenta las compuertas. */
function substep(w: F19World, h: number) {
  const c = solveF19(w);
  w.supply.mode = c.mode;
  w.supply.vOut = r6(c.vOut);
  w.supply.iOut = r6(c.iOut);
  // Energía (teorema de Tellegen): lo que entregan las fuentes se disipa en las resistencias (y en gmin).
  let src = 0;
  let diss = 0;
  if (c.net.v) src += c.net.v.v * c.sol.iV;
  for (const e of c.net.i) src += vAcross(c.sol, e.to, e.from) * e.i;
  for (const e of c.net.r) diss += vAcross(c.sol, e.a, e.b) ** 2 / e.r;
  for (const [n, v] of Object.entries(c.sol.V)) if (n !== c.net.ground) diss += GMIN * v * v;
  w.energy.supplied += src * h;
  w.energy.dissipated += diss * h;
  w.charge.out += elemI(c, 'lead:psP') * h;
  w.charge.back -= elemI(c, 'lead:psN') * h;
  for (const k of COMP_IDS) {
    const i = elemI(c, `comp:${k}`);
    const s = w.comps[k];
    s.i = i;
    s.p = i * i * compRF19(w, k);
  }
  // Fusible de la entrada de mA.
  for (const id of ['m1', 'm2'] as const) {
    const m = w.meters[id];
    if (m.dial === 'mA200' && m.fuseOk && Math.abs(elemI(c, `meter:${id}`)) > w.params.meter.fuseA) {
      m.fuseOk = false;
      errF19(w, 'E01', 'FUSE_BLOWN', 'ALERT', { inst: meterObj(id) });
      changed(w);
    }
  }
  for (const k of COMP_IDS) heat(w, k, h);
  // Compuertas de los multímetros.
  for (const id of ['m1', 'm2'] as const) {
    const m = w.meters[id];
    const { q, ok } = meterTrueF19(w, c, id);
    if (!ok) continue;
    m.gateSum += q * h;
    m.gateDt += h;
    m.gateMin = Math.min(m.gateMin, q);
    m.gateMax = Math.max(m.gateMax, q);
  }
}

function closeGates(w: F19World) {
  for (const id of ['m1', 'm2'] as const) {
    const m = w.meters[id];
    if (m.dial === 'OFF') continue;
    const gate = m.rate === 'slow' ? 1 : 0.2;
    if (w.timeS - m.gateT0 < gate - 1e-9 || m.gateDt <= 0) continue;
    const avg = m.gateSum / m.gateDt;
    m.shown = avg;
    m.shownT0 = m.gateT0;
    m.shownSpread = Math.abs(avg) > 1e-12 ? (m.gateMax - m.gateMin) / Math.abs(avg) : 0;
    m.gateT0 = w.timeS;
    m.gateSum = 0;
    m.gateDt = 0;
    m.gateMin = Infinity;
    m.gateMax = -Infinity;
  }
}

/** Recalentamiento y quemado de los resistores; corriente constante de la fuente. */
function watch(w: F19World) {
  const p = w.params;
  for (const c of COMP_IDS) {
    const s = w.comps[c];
    if (c !== 'lamp' && s.p > s.pMax * 1.0001 && s.i !== 0) errF19(w, 'E14', 'OVERPOWER', 'WARN', { target: c, w: r2(s.p) });
    if (c === 'lamp' || s.burnt) continue;
    if (s.tC > p.resistor.driftC && s.drift === 1) {
      s.drift = 1.08;
      emitF19(w, 'RESISTOR_DRIFTED', 'ALERT', { target: c });
      changed(w);
    }
    if (s.tC > p.resistor.burnC) {
      s.burnt = true;
      bumpF19(w, 'burn');
      emitF19(w, 'RESISTOR_BURNT', 'CRITICAL', { target: c });
      w.safety.block = { code: 'COMPONENT_BURNT', since: w.timeS };
      changed(w);
    }
  }
  if (w.supply.mode === 'CC' && !w.evidence['latch:cc']) {
    w.evidence['latch:cc'] = 1;
    emitF19(w, 'SUPPLY_CC', 'WARN', { a: w.supply.iLim });
  } else if (w.supply.mode !== 'CC' && w.evidence['latch:cc']) w.evidence['latch:cc'] = 0;
  // Amperímetro en paralelo o voltímetro en serie con la fuente encendida: se cuenta el episodio.
  if (energizedF19(w)) {
    const t = topologyF19(w);
    if (t.topo === 'ammeterParallel') errF19(w, 'E01', 'AMMETER_PARALLEL', 'ALERT', { inst: t.ammeter ? meterObj(t.ammeter) : '—' });
    if (t.topo === 'voltmeterSeries') errF19(w, 'E02', 'VOLTMETER_SERIES', 'WARN', { inst: t.voltmeter ? meterObj(t.voltmeter) : '—' });
  }
}

/** ¿Hace falta integrar en subpasos? Solo con el filamento energizado (su transitorio dura décimas de segundo). */
const needsSubsteps = (w: F19World) => w.supply.out && !!w.comps.lamp.at && (Math.abs(w.comps.lamp.i) > 1e-4 || Math.abs(w.comps.lamp.dTdt) > 0.5);

export function stepF19World(w: F19World): void {
  const p = w.params;
  const dt = p.dtS;
  w.tick++;
  const n = needsSubsteps(w) ? Math.max(1, Math.round(p.substeps)) : 1;
  for (let k = 0; k < n; k++) substep(w, dt / n);
  // Termopar: la unión sigue al punto medido con su constante de tiempo.
  const th = w.thermo;
  th.tJ = r6(th.tJ + (thermoTarget(w) - th.tJ) * (1 - Math.exp(-dt / p.thermo.tauS)));
  w.timeS = r6(w.timeS + dt);
  closeGates(w);
  watch(w);
}

export function runF19For(w: F19World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF19World(w);
}

export function f19Summary(w: F19World) {
  return {
    v: w.supply.vSet,
    out: w.supply.out,
    i: r6(w.supply.iOut),
    temps: COMP_IDS.map((c) => Math.round(w.comps[c].tC * 10) / 10).join(','),
    pt: w.point,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

/** ¿Algo energizado o caliente? (el panel y el cierre lo muestran). */
export const busyF19 = (w: F19World) => w.supply.out || COMP_IDS.some((c) => w.comps[c].tC > HOT_CLOSE);
export { HOT_CLOSE as HOT_CLOSE_F19, HOT_TOUCH as HOT_TOUCH_F19 };
