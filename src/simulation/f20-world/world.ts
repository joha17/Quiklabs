/**
 * Mundo de F20 — circuitos de corriente directa en protoboard: serie, paralelo y mixtos. Paso fijo determinista de
 * 0,05 s (§6); la escena solo dibuja este estado y envía hechos geométricos (en qué agujero quedó cada pata).
 *
 * - Grafo eléctrico por contactos (§6, especialización): cada pata asentada en un agujero toma el nodo de su franja o
 *   bus (`holeNode`); una pata apenas apoyada, fuera de la placa o una punta sobre un agujero tapado por el cuerpo de
 *   otra pieza queda en un nodo propio (circuito abierto). Nada se conecta por estar «cerca».
 * - Kirchhoff por análisis nodal modificado (`models/f20/circuit.ts`) con gmin y detección de nodos flotantes. La
 *   fuente es una fuente de tensión con resistencia interna que pasa a corriente constante al llegar a su límite y se
 *   protege si queda en cortocircuito. El voltímetro es su resistencia de entrada; el amperímetro y los sensores, su
 *   derivador (carga): conectarlos mal cambia la red, no un mensaje.
 * - Calor: cada resistor se calienta con su I²R hacia T_amb + P·R_th con constante τ y cambia su resistencia con el
 *   coeficiente térmico; sobre la temperatura de quemado se abre. El filamento del bombillo cambia su resistencia con
 *   la potencia (no óhmico). El fusible del multímetro se funde con la corriente.
 * - Balances: potencia entregada = potencia disipada en cada paso, libro de energía e inventario (`conservation.ts`).
 */
import type { F20Command, F20DispatchResult, PpeItem } from './commands';
import type {
  CircuitState, CurrentSensorState, F20Object, F20Params, F20Setup, F20World, HoleId, MeterMode, PartKind, PartState, Pose, ProbeTarget, ReadingF20, SensorId,
} from './types';
import { hashRandom } from '../core/rng';
import { bumpF20, emitF20, errF20, flagF20, gaussF20, rearmErrF20 } from './events';
import { conservedTotalsF20, energyResidualF20, powerResidualF20, totalPartsF20 } from './conservation';
import { GEOF20, RIGID, distCm, holeCovered, holeNode, isHole, overlapsF20, parseHole, spanLimits } from './geometry';
import { quantizeReading } from '../instruments/force-sensor';
import { elementPower, equivalentResistance, solveCircuit, type CircuitElement } from '../models/f20/circuit';
import { uDigital } from '../models/f20/uncertainty';

export { emitF20, latchF20, rearmF20, bumpF20, flagF20, errF20 } from './events';
export { conservedTotalsF20, energyResidualF20, powerResidualF20, totalPartsF20 };

const num = (v: unknown, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, num(v, a)));
const DEG = Math.PI / 180;
const r2 = (x: number) => Math.round(x * 100) / 100;
const r3 = (x: number) => Math.round(x * 1000) / 1000;
const r6 = (x: number) => Math.round(x * 1e6) / 1e6;
const G = GEOF20;

/** Escenarios docentes (§10). */
export const SF20 = {
  SERIES: 'F20-S01_series_prebuilt',
  PARALLEL: 'F20-S02_parallel_prebuilt',
  MIXED: 'F20-S03_mixed_prebuilt',
  SPLIT_BUS: 'F20-S04_split_bus',
  LOOSE_WIRE: 'F20-S05_loose_wire',
  LIMITED: 'F20-S06_current_limited',
  UNEQUAL: 'F20-S07_unequal_resistors',
  TOLERANCE: 'F20-S08_wide_tolerance',
  NONIDEAL_METER: 'F20-S09_nonideal_meter',
  HOT_RESISTOR: 'F20-S10_hot_resistor',
  SHORT: 'F20-S11_recoverable_short',
  BULB: 'F20-S12_bulb_load',
} as const;

export interface F20WorldSpec {
  objects: F20Object[];
  parts: Array<Pick<PartState, 'id' | 'kind' | 'nominal'> & { ratingW?: number; spares?: number }>;
  scenarios: string[];
  mode: string;
}

/** Red mixta objetivo (§3): nodos de cada resistor. La usa la comparación de topología (F20-E06/E41). */
export const TARGET_NET_F20: Record<string, [string, string]> = {
  r1: ['N0', 'N1'], r2: ['N1', 'N2'], r3: ['N1', 'N2'], r4: ['N1', 'N2'], r5: ['N2', 'N3'], r6: ['N3', 'N5'], r7: ['N3', 'N4'], r8: ['N4', 'N5'],
};
export const NETWORK_IDS_F20 = Object.keys(TARGET_NET_F20);

// ─────────────────────────── Creación ───────────────────────────

const OFF: { hole: null; seated: true } = { hole: null, seated: true };

export function createF20World(spec: F20WorldSpec, seed: number, params: F20Params): F20World {
  const has = (s: string) => spec.scenarios.includes(s);
  const objects: Record<string, F20Object> = {};
  for (const o of spec.objects) objects[o.id] = { ...o, pose: { ...o.pose } };
  const p: F20Params = structuredClone(params);
  const realistic = p.scientificMode === 'REALISTIC';
  if (has(SF20.TOLERANCE)) p.resistor.tolerance = Math.max(p.resistor.tolerance, 0.1);
  if (has(SF20.LIMITED)) p.supply.limitInit = 0.05;
  if (has(SF20.NONIDEAL_METER)) {
    p.meter.vIn = 1e6;
    p.meter.aBurden = p.meter.aBurden.map((b) => b * 10);
  }
  const h = (k: string) => hashRandom(seed, k) - 0.5;
  const parts: Record<string, PartState> = {};
  for (const s of spec.parts) {
    let kind: PartKind = s.kind;
    let nominal = s.nominal;
    if (has(SF20.UNEQUAL) && s.id === 'rb') nominal = 220;
    if (has(SF20.BULB) && s.id === 'rb') kind = 'bulb';
    const tol = kind === 'resistor' && realistic ? p.resistor.tolerance : 0;
    const rTrue = kind === 'bulb' ? p.bulb.rCold : r3(nominal * (1 + 2 * tol * h(`R${s.id}`) * 0.9));
    parts[s.id] = {
      id: s.id, kind, nominal: kind === 'bulb' ? p.bulb.rCold : nominal, rTrue,
      ratingW: has(SF20.HOT_RESISTOR) && s.id === 'ra' ? 0.125 : (s.ratingW ?? p.resistor.ratingW), tempC: p.ambientC, burnt: false,
      a: { ...OFF }, b: { ...OFF }, closed: false, filament: 0, spares: s.spares ?? (kind === 'resistor' ? 1 : 0),
    };
  }
  const sens = (id: SensorId): CurrentSensorState => ({
    offsetA: realistic ? r6(p.sensor.offsetA * (0.6 + 0.8 * (h(`o${id}`) + 0.5)) * (h(`s${id}`) > 0 ? 1 : -1)) : 0,
    scale: realistic ? r6(1 + (p.sensor.uncalScale - 1) * (0.7 + 0.6 * (h(`k${id}`) + 0.5)) * (h(`ks${id}`) > 0 ? 1 : -1)) : 1,
    zeroed: false, calibrated: false, rateHz: p.sensor.rates[0], sampleT: -1, sampleA: 0, sampleCfg: -1, settleUntil: 0,
  });
  const w: F20World = {
    timeS: 0, tick: 0, seed, rng: seed >>> 0 || 1, params: p, mode: spec.mode, objects, parts,
    supply: { setV: p.supply.vInit, limitA: p.supply.limitInit, on: false, pos: null, neg: null, cc: false, tripped: false, shortS: 0, lastPos: null, lastNeg: null },
    meter: { mode: 'OFF', rangeIdx: 1, red: null, black: null, relOhm: 0, relDone: false, fuseOk: true, fuseHeat: 0, settleUntil: 0 },
    sensors: { cs1: sens('cs1'), cs2: sens('cs2') },
    board: { secured: false, driftCm: 0, splitRails: has(SF20.SPLIT_BUS) },
    circuit: { v: {}, i: {}, supplyA: 0, supplyV: 0, pSupplied: 0, pDissipated: 0, floating: [], singular: false, sig: '' },
    trial: 0,
    configVersion: 1,
    readings: {}, readingOrder: [],
    safety: { ppe: { coat: false, goggles: false, shoes: false, hair: false }, block: null, stoppedByTeacher: false },
    events: [], evidence: {}, scenarios: [...spec.scenarios], ppe: false,
    energy: { supplied: 0, dissipated: 0 },
    initialTotals: { parts: 0 },
  };
  prebuild(w, spec.scenarios);
  refresh(w);
  w.initialTotals = { parts: totalPartsF20(w) };
  return w;
}

/** Montajes de partida de los escenarios (la fuente siempre empieza apagada y colgada). */
function prebuild(w: F20World, sc: string[]) {
  const put = (id: string, a: HoleId, b: HoleId, seatedB = true) => {
    const p = w.parts[id];
    if (!p) return;
    p.a = { hole: a, seated: true };
    p.b = { hole: b, seated: seatedB };
  };
  if (sc.includes(SF20.SERIES)) {
    put('j1', 'P5', 'a5');
    put('ra', 'b5', 'b9');
    put('rb', 'c9', 'c13');
    put('j2', 'a13', 'N13');
  } else if (sc.includes(SF20.PARALLEL)) {
    put('j1', 'P5', 'a5');
    put('ra', 'b5', 'b9');
    put('rb', 'c5', 'c9');
    put('j2', 'a9', 'N9');
  } else if (sc.includes(SF20.MIXED)) {
    for (const [id, a, b] of MIXED_LAYOUT_F20) put(id, a, b);
    put('j1', 'P12', 'a12');
    put('j3', 'f28', 'e28');
  }
  if (sc.includes(SF20.LOOSE_WIRE)) put('j5', 'P40', 'a40', false);
  if (sc.includes(SF20.SHORT)) put('j6', 'P58', 'N58');
}

/** Disposición de la red mixta en la placa (la misma que usa la ruta ideal): [pieza, pata a, pata b]. */
export const MIXED_LAYOUT_F20: Array<[string, HoleId, HoleId]> = [
  ['r1', 'c12', 'c16'],
  ['r4', 'b16', 'b20'], ['r2', 'd16', 'd20'], ['r3', 'e16', 'e20'],
  ['r5', 'c20', 'c24'],
  ['r6', 'b24', 'b28'], ['r7', 'd24', 'h24'], ['r8', 'g24', 'g28'],
  ['j2', 'a28', 'N28'],
];

// ─────────────────────────── Grafo eléctrico ───────────────────────────

const priv = (id: string, end: string) => `${id}:${end}`;

/** Nodo de un extremo de pieza: el de su agujero si está asentado; si no, un nodo propio (abierto). */
export function terminalNodeF20(w: F20World, id: string, end: 'a' | 'b'): string {
  const t = w.parts[id]?.[end];
  if (t?.hole && t.seated) return holeNode(t.hole, w.board.splitRails);
  return priv(id, end);
}

/** Nodo de una punta del multímetro (null si está enfundada). Una punta sobre un agujero tapado no hace contacto. */
export function probeNodeF20(w: F20World, which: 'red' | 'black'): string | null {
  const t = w.meter[which];
  if (!t) return null;
  if (isHole(t)) return holeCovered(w, t) ? `probe:${which}` : holeNode(t, w.board.splitRails);
  const [pid, end] = (t as string).split(':') as [string, 'a' | 'b'];
  if (!w.parts[pid]) return `probe:${which}`;
  return terminalNodeF20(w, pid, end);
}

const supplyNode = (w: F20World, which: 'pos' | 'neg') => (w.supply[which] ? holeNode(w.supply[which]!, w.board.splitRails) : null);

/** Contacto de una pata en la placa (Ω): suelto si la placa se corrió por no estar sujeta. */
function contactOhm(w: F20World): number {
  const p = w.params;
  return !w.board.secured && w.board.driftCm > 0.2 ? p.rContactLoose : p.rContact;
}

/** Resistencia de una pieza a su temperatura (Ω) sin contactos; Infinity si está abierta (quemada, interruptor abierto). */
export function partOhmF20(w: F20World, p: PartState): number {
  const P = w.params;
  if (p.burnt) return Infinity;
  switch (p.kind) {
    case 'resistor':
      return p.rTrue * (1 + P.resistor.tempco * (p.tempC - 25));
    case 'jumper':
      return P.rJumper;
    case 'switch':
      return p.closed ? Math.max(P.rJumper, 0.02) : Infinity;
    case 'bulb':
      return P.bulb.rCold + (P.bulb.rHot - P.bulb.rCold) * Math.sqrt(Math.max(0, p.filament));
    case 'sensor':
      return P.sensor.shunt;
  }
}

const meterOhm = (w: F20World): number | null => {
  const m = w.meter;
  const p = w.params.meter;
  if (m.mode === 'V') return p.vIn;
  if (m.mode === 'A') return m.fuseOk ? (p.aBurden[m.rangeIdx] ?? p.aBurden[1]) + p.probeOhm : null;
  return null;
};

interface Net {
  els: CircuitElement[];
  /** Elementos que son cargas (para potencia y firma) y los que son instrumentos. */
  ground: string;
}

/**
 * Lista de elementos del circuito. `withSupply`: incluye la fuente encendida (modo tensión o corriente). `meter`:
 * incluye el multímetro en V o A.
 */
function buildNet(w: F20World, opts: { withSupply: boolean; meter: boolean; cc?: boolean }): Net {
  const els: CircuitElement[] = [];
  const rc = contactOhm(w);
  for (const p of Object.values(w.parts)) {
    const r = partOhmF20(w, p);
    if (!Number.isFinite(r)) continue;
    const na = terminalNodeF20(w, p.id, 'a');
    const nb = terminalNodeF20(w, p.id, 'b');
    const contacts = (p.a.hole && p.a.seated ? rc : 0) + (p.b.hole && p.b.seated ? rc : 0);
    els.push({ id: p.id, kind: 'R', a: na, b: nb, r: Math.max(1e-6, r + contacts) });
  }
  const s = w.supply;
  const pos = supplyNode(w, 'pos');
  const neg = supplyNode(w, 'neg');
  if (opts.withSupply && s.on && !s.tripped && pos && neg) {
    if (opts.cc) els.push({ id: 'supply', kind: 'I', a: neg, b: pos, i: s.limitA });
    else {
      els.push({ id: 'supply', kind: 'V', a: 'S+', b: neg, v: s.setV });
      els.push({ id: 'rint', kind: 'R', a: 'S+', b: pos, r: Math.max(1e-4, w.params.supply.rInt) });
    }
  }
  if (opts.meter) {
    const r = meterOhm(w);
    const red = probeNodeF20(w, 'red');
    const black = probeNodeF20(w, 'black');
    if (r && red && black) els.push({ id: 'meter', kind: 'R', a: red, b: black, r });
  }
  return { els, ground: neg ?? 'n' };
}

/** Resuelve el banco: fuente en modo tensión; si pide más que el límite, en modo corriente (CC). */
function solveBench(w: F20World): CircuitState {
  const s = w.supply;
  const pos = supplyNode(w, 'pos');
  const neg = supplyNode(w, 'neg');
  const live = s.on && !s.tripped && !!pos && !!neg;
  let net = buildNet(w, { withSupply: true, meter: true });
  let sol = solveCircuit(net.els, net.ground);
  let cc = false;
  let supplyA = 0;
  let supplyV = 0;
  if (live) {
    if (pos === neg) {
      // Bornes en el mismo nodo: cortocircuito directo, la fuente entrega su límite con 0 V.
      cc = true;
      net = buildNet(w, { withSupply: false, meter: true });
      sol = solveCircuit(net.els, net.ground);
      supplyA = s.limitA;
      supplyV = 0;
    } else {
      supplyA = -(sol.i.supply ?? 0);
      if (supplyA > s.limitA) {
        cc = true;
        net = buildNet(w, { withSupply: true, meter: true, cc: true });
        sol = solveCircuit(net.els, net.ground);
        supplyA = s.limitA;
      }
      supplyV = (sol.v[pos!] ?? 0) - (sol.v[neg!] ?? 0);
    }
  }
  const pw = elementPower(net.els, sol);
  let pSup = 0;
  let pDis = 0;
  for (const e of net.els) {
    if (e.kind === 'R') pDis += pw[e.id] ?? 0;
    else pSup -= pw[e.id] ?? 0;
  }
  // Cortocircuito directo de los bornes: la fuente disipa su límite en su propio interior (r_int).
  if (live && pos === neg) {
    pSup += s.limitA * s.limitA * Math.max(1e-4, w.params.supply.rInt);
    pDis += s.limitA * s.limitA * Math.max(1e-4, w.params.supply.rInt);
  }
  w.supply.cc = cc;
  const v: Record<string, number> = {};
  for (const [k, x] of Object.entries(sol.v)) v[k] = r6(x);
  const i: Record<string, number> = {};
  for (const [k, x] of Object.entries(sol.i)) i[k] = Number(x.toPrecision(12));
  return {
    v, i, supplyA: Number(supplyA.toPrecision(12)), supplyV: r6(supplyV), pSupplied: Number(pSup.toPrecision(12)), pDissipated: Number(pDis.toPrecision(12)),
    floating: sol.floating.filter((n) => !n.includes(':')), singular: sol.singular, sig: loadSignatureF20(w),
  };
}

// ─────────────────────────── Topología de cargas ───────────────────────────

const LOAD_KINDS = new Set<PartKind>(['resistor', 'bulb']);

/** Raíces de los nodos unidos por elementos de resistencia casi nula (puentes, sensores, interruptor cerrado, amperímetro). */
function contracted(w: F20World, skip?: string): (n: string) => string {
  const parent = new Map<string, string>();
  const find = (x: string): string => {
    if (!parent.has(x)) parent.set(x, x);
    let r = x;
    while (parent.get(r) !== r) r = parent.get(r)!;
    parent.set(x, r);
    return r;
  };
  const union = (a: string, b: string) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent.set(ra < rb ? rb : ra, ra < rb ? ra : rb);
  };
  for (const p of Object.values(w.parts)) {
    if (p.id === skip) continue;
    const short = p.kind === 'jumper' || p.kind === 'sensor' || (p.kind === 'switch' && p.closed && !p.burnt);
    if (short) union(terminalNodeF20(w, p.id, 'a'), terminalNodeF20(w, p.id, 'b'));
  }
  if (w.meter.mode === 'A' && w.meter.fuseOk) {
    const a = probeNodeF20(w, 'red');
    const b = probeNodeF20(w, 'black');
    if (a && b) union(a, b);
  }
  return find;
}

/**
 * El sensor está EN PARALELO: sus dos puntas caen (por puentes) en los bornes de la fuente o en las patas de una carga.
 * Un sensor en serie con una carga de baja resistencia (un bombillo frío) también puede llevar la fuente al límite, y
 * eso no es F20-E03.
 */
function sensorAcross(w: F20World, sid: SensorId): boolean {
  const find = contracted(w, sid);
  const a = find(terminalNodeF20(w, sid, 'a'));
  const b = find(terminalNodeF20(w, sid, 'b'));
  if (a === b) return false;
  const same = (x: string, y: string) => (x === a && y === b) || (x === b && y === a);
  const s = w.supply;
  if (s.pos && s.neg && same(find(holeNode(s.pos, w.board.splitRails)), find(holeNode(s.neg, w.board.splitRails)))) return true;
  return seatedLoads(w).some((p) => same(find(terminalNodeF20(w, p.id, 'a')), find(terminalNodeF20(w, p.id, 'b'))));
}

/** Cargas en la placa con las dos patas asentadas (y no quemadas). */
const seatedLoads = (w: F20World) => Object.values(w.parts).filter((p) => LOAD_KINDS.has(p.kind) && !p.burnt && p.a.hole && p.a.seated && p.b.hole && p.b.seated);

/** Piezas en la placa con un extremo abierto (fuera, apoyado sin asentar o quemadas). */
export function openPartsF20(w: F20World): string[] {
  return Object.values(w.parts)
    .filter((p) => (p.a.hole || p.b.hole) && p.kind !== 'sensor' && (!p.a.hole || !p.a.seated || !p.b.hole || !p.b.seated || p.burnt || (p.kind === 'switch' && !p.closed)))
    .map((p) => p.id)
    .sort();
}

/**
 * Firma de la topología de cargas: cada carga con las etiquetas de sus dos nodos después de unir lo que tiene
 * resistencia casi nula (así mover un amperímetro dentro de una rama no cambia el ensayo, pero cambiar una conexión sí).
 */
export function loadSignatureF20(w: F20World): string {
  const find = contracted(w);
  const loads = seatedLoads(w);
  const label = new Map<string, string>();
  const tag = (root: string, t: string) => {
    const cur = label.get(root);
    if (!cur || t < cur) label.set(root, t);
  };
  for (const p of loads) {
    tag(find(terminalNodeF20(w, p.id, 'a')), `${p.id}.a`);
    tag(find(terminalNodeF20(w, p.id, 'b')), `${p.id}.b`);
  }
  const pos = supplyNode(w, 'pos');
  const neg = supplyNode(w, 'neg');
  if (pos) tag(find(pos), '+');
  if (neg) tag(find(neg), '-');
  const L = (n: string) => label.get(find(n)) ?? '?';
  const items = loads.map((p) => `${p.id}=${[L(terminalNodeF20(w, p.id, 'a')), L(terminalNodeF20(w, p.id, 'b'))].sort().join('~')}`).sort();
  return `${items.join(',')}|S=${pos ? L(pos) : '-'}~${neg ? L(neg) : '-'}`;
}

/** Cantidad de nodos compartidos entre cada par de la red mixta (después de contraer puentes y amperímetros). */
function sharedNodes(nodesOf: Record<string, [string, string]>, a: string, b: string): number {
  const A = new Set(nodesOf[a]);
  return [...new Set(nodesOf[b])].filter((n) => A.has(n)).length;
}

/** Compara la red armada con R1…R8 contra la de la fuente: 'ok', 'merged' (nodos unidos de más) o 'differs'. */
export function networkCheckF20(w: F20World, ignore: string[] = []): 'ok' | 'merged' | 'differs' | 'incomplete' {
  const find = contracted(w);
  const ids = NETWORK_IDS_F20.filter((id) => !ignore.includes(id));
  const placed = ids.every((id) => {
    const p = w.parts[id];
    return p && !p.burnt && p.a.hole && p.a.seated && p.b.hole && p.b.seated;
  });
  if (!placed) return 'incomplete';
  const nodes: Record<string, [string, string]> = {};
  for (const id of ids) nodes[id] = [find(terminalNodeF20(w, id, 'a')), find(terminalNodeF20(w, id, 'b'))];
  let merged = false;
  let differs = false;
  for (let i = 0; i < ids.length; i++) {
    for (let j = i + 1; j < ids.length; j++) {
      const a = ids[i];
      const b = ids[j];
      const s = sharedNodes(nodes, a, b);
      const t = sharedNodes(TARGET_NET_F20, a, b);
      if (s > t) merged = true;
      else if (s < t) differs = true;
    }
  }
  // Un resistor con sus dos patas en el mismo nodo también es una unión de más.
  if (ids.some((id) => nodes[id][0] === nodes[id][1])) merged = true;
  return merged ? 'merged' : differs ? 'differs' : 'ok';
}

/**
 * Estado de la red mixta para una lectura: 'ok' (la del esquema), 'open78' (la del esquema con la rama R7–R8 abierta:
 * R7 o R8 fuera o con una pata levantada), 'merged', 'differs' o 'none' (no está armada).
 */
export function networkStateF20(w: F20World): F20Setup['net'] {
  const full = networkCheckF20(w);
  if (full !== 'incomplete') return full;
  const loaded = (id: string) => {
    const p = w.parts[id];
    return !!p && !p.burnt && !!p.a.hole && p.a.seated && !!p.b.hole && p.b.seated;
  };
  for (const gone of ['r8', 'r7']) {
    if (!loaded(gone) && networkCheckF20(w, [gone]) === 'ok') return 'open78';
  }
  return 'none';
}

// ─────────────────────────── Consultas ───────────────────────────

/** Corriente por una pieza (A, de a → b) en la solución actual. */
export const partCurrentF20 = (w: F20World, id: string) => w.circuit.i[id] ?? 0;
/** Tensión entre los extremos de una pieza (V, a − b). */
export const partVoltageF20 = (w: F20World, id: string) => (w.circuit.v[terminalNodeF20(w, id, 'a')] ?? 0) - (w.circuit.v[terminalNodeF20(w, id, 'b')] ?? 0);
/** Potencia disipada por una pieza (W). */
export const partPowerF20 = (w: F20World, id: string) => partVoltageF20(w, id) * partCurrentF20(w, id);
/** Temperatura de régimen de un resistor con su potencia actual (°C). */
const steadyC = (w: F20World, p: PartState) => w.params.ambientC + Math.abs(partPowerF20(w, p.id)) * w.params.resistor.rthKW * (0.25 / Math.max(0.05, p.ratingW));

/** ¿Hay energía en el banco? (fuente encendida y conectada). */
export const poweredF20 = (w: F20World) => w.supply.on && !w.supply.tripped && !!w.supply.pos && !!w.supply.neg;

/** Lo que muestra la pantalla del multímetro (texto) — la escena la dibuja. */
export function meterDisplayF20(w: F20World): { text: string; value: number; unit: string; flags: string[] } {
  const m = w.meter;
  if (m.mode === 'OFF') return { text: '', value: NaN, unit: '', flags: [] };
  const r = meterValue(w, false);
  const unit = m.mode === 'V' ? 'V' : m.mode === 'A' ? 'mA' : 'Ω';
  if (r.flags.includes('OL') || r.flags.includes('CLIPPED')) return { text: 'OL', value: r.value, unit, flags: r.flags };
  if (!Number.isFinite(r.value)) return { text: '----', value: NaN, unit, flags: r.flags };
  return { text: r.value.toFixed(decimals(r.res)), value: r.value, unit, flags: r.flags };
}

/** Pantalla de un sensor de corriente (mA). */
export function sensorDisplayF20(w: F20World, id: SensorId): { value: number; flags: string[] } {
  const r = sensorValue(w, id, false);
  return { value: r.value, flags: r.flags };
}

/** Aguja de la fuente (V o A) leída sin paralaje. */
export const supplyNeedleF20 = (w: F20World) => ({ V: poweredF20(w) ? w.circuit.supplyV : 0, A: poweredF20(w) ? w.circuit.supplyA : 0 });

const decimals = (res: number) => Math.max(0, Math.round(-Math.log10(res) + 0.01));

// ─────────────────────────── Despacho ───────────────────────────

const BEFORE_PPE = new Set<F20Command['type']>(['equipPpe', 'startWork', 'teacherStop', 'acknowledge', 'inspect']);
const DURING_BLOCK = new Set<F20Command['type']>([
  'acknowledge', 'teacherStop', 'inspect', 'setPose', 'supplyOutput', 'place', 'seat', 'replacePart', 'probe', 'meterMode', 'supplyLead', 'replaceFuse',
]);
/** Comandos que cambian la configuración (sin cambiar la topología): versión de parámetros para F20-E32. */
const CONFIG = new Set<F20Command['type']>(['setVoltage', 'setLimit', 'meterRange', 'meterMode', 'sensorRate']);

export function dispatchF20(w: F20World, cmd: F20Command): F20DispatchResult {
  if (!cmd || typeof cmd !== 'object') return { ok: false, code: 'UNKNOWN' };
  if (w.safety.stoppedByTeacher && cmd.type !== 'teacherStop') return { ok: false, code: 'TEACHER_STOP' };
  if (!w.ppe && !BEFORE_PPE.has(cmd.type)) return { ok: false, code: 'PPE' };
  if (w.safety.block && !DURING_BLOCK.has(cmd.type)) return { ok: false, code: 'BLOCKED' };
  if (w.safety.block && cmd.type === 'supplyOutput' && cmd.on) return { ok: false, code: 'BLOCKED' };
  const snap = configSnap(w);
  const res = route(w, cmd);
  if (res.ok && CONFIG.has(cmd.type) && configSnap(w) !== snap) w.configVersion++;
  if (res.ok) refresh(w);
  return res;
}

const configSnap = (w: F20World) => `${w.supply.setV}|${w.supply.limitA}|${w.meter.mode}|${w.meter.rangeIdx}|${w.sensors.cs1.rateHz}|${w.sensors.cs2.rateHz}`;

function route(w: F20World, cmd: F20Command): F20DispatchResult {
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
    case 'secureBoard': {
      const on = !!cmd.on;
      if (w.board.secured === on) return { ok: true };
      w.board.secured = on;
      if (on) {
        w.board.driftCm = 0;
        rearmErrF20(w, 'E28');
        flagF20(w, 'boardSecured');
      }
      emitF20(w, on ? 'BOARD_SECURED' : 'BOARD_RELEASED', 'INFO');
      return { ok: true };
    }
    case 'place':
      return place(w, String(cmd.id), cmd.a ?? null, cmd.b ?? null);
    case 'seat':
      return seat(w, String(cmd.id), cmd.end === 'b' ? 'b' : 'a', !!cmd.on);
    case 'toggleSwitch': {
      const s = w.parts[String(cmd.id)];
      if (!s || s.kind !== 'switch') return { ok: false, code: 'NO_OBJECT' };
      hotCheck(w, [s.id]);
      s.closed = !s.closed;
      emitF20(w, s.closed ? 'SWITCH_CLOSED' : 'SWITCH_OPEN', 'INFO');
      return { ok: true };
    }
    case 'replacePart':
      return replacePart(w, String(cmd.id));
    // Fuente
    case 'setVoltage': {
      const v = Math.round(clamp(cmd.v, 0, p.supply.vMax) * 100) / 100;
      if (v === w.supply.setV) return { ok: true, value: v };
      w.supply.setV = v;
      return { ok: true, value: v };
    }
    case 'setLimit': {
      const a = Math.round(clamp(cmd.a, p.supply.limitMin, p.supply.limitMax) * 1000) / 1000;
      if (a === w.supply.limitA) return { ok: true, value: a };
      w.supply.limitA = a;
      return { ok: true, value: a };
    }
    case 'supplyOutput':
      return supplyOutput(w, !!cmd.on);
    case 'supplyLead':
      return supplyLead(w, cmd.which === 'neg' ? 'neg' : 'pos', cmd.hole ?? null);
    case 'readSupply':
      return readSupply(w, cmd.what === 'A' ? 'A' : 'V', num(cmd.viewDeg));
    // Multímetro
    case 'meterMode': {
      const mode: MeterMode = (['OFF', 'V', 'A', 'OHM'] as const).includes(cmd.mode) ? cmd.mode : 'OFF';
      if (mode === w.meter.mode) return { ok: true };
      hotCheckMeter(w);
      w.meter.mode = mode;
      w.meter.rangeIdx = mode === 'OHM' ? 1 : mode === 'A' ? 1 : 1;
      w.meter.settleUntil = r6(w.timeS + p.meter.settleS);
      emitF20(w, 'METER_MODE', 'INFO', { mode });
      return { ok: true };
    }
    case 'meterRange': {
      const n = rangesOf(w).length;
      if (!n) return { ok: false, code: 'METER_OFF' };
      const i = Math.round(clamp(cmd.idx, 0, n - 1));
      if (i === w.meter.rangeIdx) return { ok: true };
      w.meter.rangeIdx = i;
      w.meter.settleUntil = r6(w.timeS + p.meter.settleS);
      emitF20(w, 'METER_RANGE', 'INFO', { range: rangeLabel(w) });
      return { ok: true };
    }
    case 'meterRel':
      return meterRel(w);
    case 'probe':
      return probe(w, cmd.which === 'black' ? 'black' : 'red', cmd.at ?? null);
    case 'readMeter':
      return readMeter(w);
    case 'replaceFuse':
      if (w.meter.fuseOk) return { ok: true };
      if (w.meter.mode !== 'OFF') return { ok: false, code: 'METER_ON' };
      w.meter.fuseOk = true;
      w.meter.fuseHeat = 0;
      bumpF20(w, 'fuseReplaced');
      emitF20(w, 'FUSE_REPLACED', 'INFO');
      return { ok: true };
    // Sensores
    case 'zeroSensor':
      return zeroSensor(w, cmd.id === 'cs2' ? 'cs2' : 'cs1');
    case 'calibrateSensor':
      return calibrateSensor(w, cmd.id === 'cs2' ? 'cs2' : 'cs1');
    case 'sensorRate': {
      const s = w.sensors[cmd.id === 'cs2' ? 'cs2' : 'cs1'];
      const hz = Math.round(num(cmd.hz));
      if (!p.sensor.rates.includes(hz)) return { ok: false, code: 'BAD_RATE' };
      s.rateHz = hz;
      if (hz >= Math.max(...p.sensor.rates)) rearmErrF20(w, 'E24');
      emitF20(w, 'SENSOR_RATE', 'INFO', { id: cmd.id, hz });
      return { ok: true, value: hz };
    }
    case 'readSensor':
      return readSensor(w, cmd.id === 'cs2' ? 'cs2' : 'cs1');
    // Cierre y seguridad
    case 'closeStation':
      return closeStation(w);
    case 'acknowledge':
      return acknowledge(w);
    case 'teacherStop':
      w.safety.stoppedByTeacher = !!cmd.on;
      if (cmd.on) w.supply.on = false;
      emitF20(w, cmd.on ? 'TEACHER_STOP' : 'TEACHER_RESUME', cmd.on ? 'CRITICAL' : 'INFO');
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

function startWork(w: F20World): F20DispatchResult {
  const missing = (Object.keys(PPE_ERR) as PpeItem[]).filter((k) => !w.safety.ppe[k]);
  if (missing.length) {
    for (const k of missing) {
      bumpF20(w, `err:${PPE_ERR[k][0]}`);
      emitF20(w, PPE_ERR[k][1], 'CRITICAL');
    }
    return { ok: false, code: 'PPE_MISSING' };
  }
  w.ppe = true;
  flagF20(w, 'ppe');
  emitF20(w, 'PPE_OK', 'INFO');
  return { ok: true };
}

function inspect(w: F20World, target: string): F20DispatchResult {
  const o = w.objects[target];
  const part = w.parts[target];
  if (!o && !part) return { ok: false, code: 'NO_OBJECT' };
  flagF20(w, `inspected:${target}`);
  const p = w.params;
  if (part) {
    if (part.kind === 'resistor') emitF20(w, part.burnt ? 'INSPECT_RESISTOR_BURNT' : 'INSPECT_RESISTOR', part.burnt ? 'WARN' : 'INFO', { ohm: part.nominal, w: part.ratingW, tol: Math.round(p.resistor.tolerance * 100) });
    else if (part.kind === 'jumper') emitF20(w, 'INSPECT_JUMPER', 'INFO', { cm: G.jumper.maxSpan });
    else if (part.kind === 'switch') emitF20(w, 'INSPECT_SWITCH', 'INFO', { state: part.closed ? 'cerrado' : 'abierto' });
    else if (part.kind === 'bulb') emitF20(w, 'INSPECT_BULB', 'INFO', { v: 6, ma: 60 });
    else emitF20(w, 'INSPECT_SENSOR', 'INFO', { ma: p.sensor.rangeA * 1000, res: p.sensor.resA * 1000, ohm: p.sensor.shunt });
    return { ok: true };
  }
  switch (o!.kind) {
    case 'board':
      emitF20(w, w.board.splitRails ? 'INSPECT_BOARD_SPLIT' : 'INSPECT_BOARD', 'INFO', { holes: 840 });
      break;
    case 'supply':
      emitF20(w, 'INSPECT_SUPPLY', 'INFO', { v: p.supply.vMax, a: w.supply.limitA });
      break;
    case 'meter':
      emitF20(w, w.meter.fuseOk ? 'INSPECT_METER' : 'INSPECT_METER_FUSE', w.meter.fuseOk ? 'INFO' : 'WARN', { a: p.meter.fuseA });
      break;
    case 'tray':
      emitF20(w, 'INSPECT_TRAY', 'INFO');
      break;
    case 'sheet':
      emitF20(w, 'INSPECT_SHEET', 'INFO');
      break;
    default:
      emitF20(w, 'INSPECTED', 'INFO', { target });
  }
  return { ok: true };
}

const POSE_SUPPORTS = new Set(['bench', 'hand', 'tray', 'board']);

function setPose(w: F20World, id: string, pose: Pose, support?: string): F20DispatchResult {
  const o = w.objects[id];
  if (!o) return { ok: false, code: 'NO_OBJECT' };
  if (!o.movable) return { ok: false, code: 'FIXED' };
  if (!pose || ![pose.x, pose.y, pose.z].every((v) => Number.isFinite(v))) return { ok: false, code: 'BAD_POSE' };
  if (support && support !== o.support && !POSE_SUPPORTS.has(support)) return { ok: false, code: 'NO_SEAT' };
  o.pose = { x: pose.x, y: pose.y, z: pose.z, rotationRad: num(pose.rotationRad) };
  if (support) o.support = support;
  return { ok: true };
}

/** Cambiar el circuito con la fuente encendida (F20-E10): chispa en el contacto si por ahí había corriente o tensión. */
function hotCheck(w: F20World, ids: string[]) {
  if (!poweredF20(w)) return;
  const live = ids.some((id) => {
    const pt = w.parts[id];
    if (!pt) return false;
    const I = Math.abs(partCurrentF20(w, id));
    const v = (n: string) => Math.abs(w.circuit.v[n] ?? 0);
    return I > 5e-4 || ((pt.a.hole || pt.b.hole) && Math.max(v(terminalNodeF20(w, id, 'a')), v(terminalNodeF20(w, id, 'b'))) > 0.5);
  });
  if (!live) return;
  errF20(w, 'E10', 'HOT_CHANGE', 'WARN');
  bumpF20(w, 'hotChanges');
  emitF20(w, 'SPARK', 'WARN');
}

function hotCheckMeter(w: F20World) {
  if (!poweredF20(w) || (!w.meter.red && !w.meter.black)) return;
  if (Math.abs(w.circuit.i.meter ?? 0) > 5e-4) {
    errF20(w, 'E10', 'HOT_CHANGE', 'WARN');
    bumpF20(w, 'hotChanges');
  }
}

/** Agujeros ocupados por patas, puntas y bornes (menos los de `exceptId`). */
function occupied(w: F20World, exceptId?: string): Map<HoleId, string> {
  const m = new Map<HoleId, string>();
  for (const p of Object.values(w.parts)) {
    if (p.id === exceptId) continue;
    if (p.a.hole) m.set(p.a.hole, p.id);
    if (p.b.hole) m.set(p.b.hole, p.id);
  }
  if (exceptId !== 'probe:red' && w.meter.red && isHole(w.meter.red)) m.set(w.meter.red, 'probe:red');
  if (exceptId !== 'probe:black' && w.meter.black && isHole(w.meter.black)) m.set(w.meter.black, 'probe:black');
  if (exceptId !== 'supply:pos' && w.supply.pos) m.set(w.supply.pos, 'supply:pos');
  if (exceptId !== 'supply:neg' && w.supply.neg) m.set(w.supply.neg, 'supply:neg');
  return m;
}

/** Empujar patas con la placa suelta la corre (F20-E28). */
function push(w: F20World) {
  if (w.board.secured) return;
  w.board.driftCm = r3(w.board.driftCm + w.params.pushDriftCm);
  if (w.board.driftCm > 0.2) {
    errF20(w, 'E28', 'BOARD_DRIFT', 'WARN');
  }
}

function place(w: F20World, id: string, a: HoleId | null, b: HoleId | null): F20DispatchResult {
  const pt = w.parts[id];
  if (!pt) return { ok: false, code: 'NO_OBJECT' };
  for (const h of [a, b]) if (h !== null && !isHole(h)) return { ok: false, code: 'NO_HOLE' };
  const rigid = RIGID.has(pt.kind);
  if (rigid && (a === null) !== (b === null)) return { ok: false, code: 'BOTH_LEGS' };
  if (a !== null && a === b) return { ok: false, code: 'SAME_HOLE' };
  const occ = occupied(w, id);
  for (const h of [a, b]) if (h && occ.has(h)) return { ok: false, code: 'OCCUPIED' };
  if (a && b) {
    const d = distCm(a, b);
    const [mn, mx] = spanLimits(pt.kind);
    if (d < mn - 1e-6) return { ok: false, code: 'TOO_SHORT' };
    if (d > mx + 1e-6) return { ok: false, code: 'TOO_LONG' };
  }
  if (pt.kind === 'sensor') {
    // Las puntas del sensor llegan hasta 50 cm de su caja.
    const S = G.sensors[id as SensorId];
    for (const h of [a, b]) {
      if (!h) continue;
      const q = parseHole(h)!;
      const x = G.board.col1 + (q.col - 1) * G.pitch;
      if (Math.hypot(x - (S.x0 + S.x1) / 2, G.board.y0 - S.y1) > G.sensors.reach) return { ok: false, code: 'TOO_LONG' };
    }
  }
  const prev = { a: { ...pt.a }, b: { ...pt.b } };
  const moved = prev.a.hole !== a || prev.b.hole !== b;
  if (!moved) return { ok: true };
  hotCheck(w, [id]);
  pt.a = { hole: a, seated: a ? (prev.a.hole === a ? prev.a.seated : true) : true };
  pt.b = { hole: b, seated: b ? (prev.b.hole === b ? prev.b.seated : true) : true };
  // Ninguna pieza puede atravesar a otra: cuerpos, patas y tramos de los puentes (la misma caja que dibuja la escena).
  if (a || b) {
    const hit = overlapsF20(w).some((o) => o.a.startsWith(`${id}.`) || o.b.startsWith(`${id}.`));
    if (hit) {
      pt.a = prev.a;
      pt.b = prev.b;
      return { ok: false, code: 'COLLISION' };
    }
  }
  if (a || b) push(w);
  if (pt.kind === 'sensor') w.sensors[id as SensorId].settleUntil = r6(w.timeS + w.params.sensor.settleS);
  // Las dos patas en la misma franja: el componente queda puenteado (F20-E01).
  if (rigid && a && b && holeNode(a, w.board.splitRails) === holeNode(b, w.board.splitRails)) {
    errF20(w, 'E01', 'PART_SHORTED', 'WARN', { id });
    bumpF20(w, `shorted:${id}`);
  } else if (rigid) rearmErrF20(w, 'E01');
  if (!a && !b) emitF20(w, 'PART_REMOVED', 'INFO', { id });
  else emitF20(w, 'PART_PLACED', 'INFO', { id, a: a ?? '—', b: b ?? '—' });
  return { ok: true };
}

function seat(w: F20World, id: string, end: 'a' | 'b', on: boolean): F20DispatchResult {
  const pt = w.parts[id];
  if (!pt) return { ok: false, code: 'NO_OBJECT' };
  const t = pt[end];
  if (!t.hole) return { ok: false, code: 'NOT_ON_BOARD' };
  if (t.seated === on) return { ok: true };
  hotCheck(w, [id]);
  t.seated = on;
  if (on) push(w);
  emitF20(w, on ? 'LEAD_SEATED' : 'LEAD_LIFTED', 'INFO', { id, end });
  return { ok: true };
}

function replacePart(w: F20World, id: string): F20DispatchResult {
  const pt = w.parts[id];
  if (!pt) return { ok: false, code: 'NO_OBJECT' };
  if (!pt.burnt) return { ok: false, code: 'NOT_BURNT' };
  if (pt.a.hole || pt.b.hole) return { ok: false, code: 'ON_BOARD' };
  if (pt.spares <= 0) return { ok: false, code: 'NO_SPARE' };
  pt.spares--;
  w.evidence.discarded = (w.evidence.discarded ?? 0) + 1;
  pt.burnt = false;
  pt.tempC = w.params.ambientC;
  const tol = pt.kind === 'resistor' && w.params.scientificMode === 'REALISTIC' ? w.params.resistor.tolerance : 0;
  pt.rTrue = r3(pt.nominal * (1 + 2 * tol * (hashRandom(w.seed, `R${id}#${pt.spares}`) - 0.5) * 0.9));
  emitF20(w, 'PART_REPLACED', 'INFO', { id });
  return { ok: true };
}

function supplyOutput(w: F20World, on: boolean): F20DispatchResult {
  const s = w.supply;
  if (s.on === on && !(on && s.tripped)) return { ok: true };
  if (on) {
    s.tripped = false;
    s.shortS = 0;
  }
  s.on = on;
  if (on) {
    flagF20(w, 'supplyOn');
    // Bornes al revés de los buses marcados (rojo en el −, negro en el +): las tensiones salen con el signo cambiado (F20-E09).
    const row = (h: HoleId | null) => parseHole(h)?.row ?? '';
    if ((s.pos && /[Nn]/.test(row(s.pos))) || (s.neg && /[Pp]/.test(row(s.neg)))) errF20(w, 'E09', 'POLARITY_REVERSED', 'WARN');
    else rearmErrF20(w, 'E09');
  } else {
    rearmErrF20(w, 'E20');
    rearmErrF20(w, 'E14');
    rearmErrF20(w, 'E15');
    rearmErrF20(w, 'E05');
  }
  emitF20(w, on ? 'SUPPLY_ON' : 'SUPPLY_OFF', 'INFO', { v: s.setV, a: s.limitA });
  return { ok: true };
}

function supplyLead(w: F20World, which: 'pos' | 'neg', hole: HoleId | null): F20DispatchResult {
  const s = w.supply;
  if (hole !== null && !isHole(hole)) return { ok: false, code: 'NO_HOLE' };
  if (s[which] === hole) return { ok: true };
  if (s.on && s[which] && hole === null) {
    // Retirar un borne con la salida encendida: queda energía en el banco (F20-E40).
    errF20(w, 'E40', 'UNSAFE_DISMANTLE', 'CRITICAL', { what: which });
    bumpF20(w, 'unsafeDismantle');
    return { ok: false, code: 'POWERED' };
  }
  if (hole && occupied(w, `supply:${which}`).has(hole)) return { ok: false, code: 'OCCUPIED' };
  if (s.on) {
    errF20(w, 'E10', 'HOT_CHANGE', 'WARN');
    bumpF20(w, 'hotChanges');
  }
  s[which] = hole;
  if (hole) {
    if (which === 'pos') s.lastPos = hole;
    else s.lastNeg = hole;
    push(w);
  }
  emitF20(w, hole ? 'LEAD_IN' : 'LEAD_OUT', 'INFO', { which: which === 'pos' ? '+' : '−', hole: hole ?? '—' });
  return { ok: true };
}

// ─────────────────────────── Multímetro ───────────────────────────

function rangesOf(w: F20World): number[] {
  const m = w.params.meter;
  return w.meter.mode === 'V' ? m.vRanges : w.meter.mode === 'A' ? m.aRanges : w.meter.mode === 'OHM' ? m.ohmRanges : [];
}
function resOf(w: F20World): number {
  const m = w.params.meter;
  const i = w.meter.rangeIdx;
  return w.meter.mode === 'V' ? m.vRes[i] : w.meter.mode === 'A' ? m.aRes[i] * 1000 : m.ohmRes[i];
}
function rangeLabel(w: F20World): string {
  const r = rangesOf(w)[w.meter.rangeIdx];
  return w.meter.mode === 'A' ? `${r * 1000} mA` : w.meter.mode === 'OHM' ? `${r} Ω` : `${r} V`;
}

function probe(w: F20World, which: 'red' | 'black', at: ProbeTarget): F20DispatchResult {
  const m = w.meter;
  if (at !== null) {
    if (isHole(at)) {
      if (occupied(w, `probe:${which}`).has(at)) return { ok: false, code: 'OCCUPIED' };
    } else {
      const [pid, end] = String(at).split(':');
      if (!w.parts[pid] || (end !== 'a' && end !== 'b')) return { ok: false, code: 'NO_OBJECT' };
    }
  }
  if (m[which] === at) return { ok: true };
  hotCheckMeter(w);
  m[which] = at;
  m.settleUntil = r6(w.timeS + w.params.meter.settleS);
  if (at && isHole(at)) {
    const cov = holeCovered(w, at);
    if (cov) emitF20(w, 'PROBE_BLOCKED', 'WARN', { id: cov });
  }
  return { ok: true };
}

function meterRel(w: F20World): F20DispatchResult {
  const m = w.meter;
  if (m.mode !== 'OHM') return { ok: false, code: 'NOT_OHM' };
  const a = probeNodeF20(w, 'red');
  const b = probeNodeF20(w, 'black');
  if (!a || !b || a !== b) return { ok: false, code: 'PROBES_APART' };
  m.relOhm = w.params.meter.probeOhm;
  m.relDone = true;
  rearmErrF20(w, 'E21');
  flagF20(w, 'meterRel');
  emitF20(w, 'METER_REL', 'INFO', { ohm: m.relOhm });
  return { ok: true };
}

/** Resistencia que ve el óhmetro entre sus puntas (Ω) y la tensión externa presente (V). */
function ohmmeter(w: F20World): { r: number; ext: number } {
  const red = probeNodeF20(w, 'red');
  const black = probeNodeF20(w, 'black');
  if (!red || !black) return { r: NaN, ext: 0 };
  const ext = (w.circuit.v[red] ?? 0) - (w.circuit.v[black] ?? 0);
  const net = buildNet(w, { withSupply: false, meter: false });
  const r = red === black ? 0 : equivalentResistance(net.els, red, black);
  return { r, ext };
}

/** Lectura del multímetro (sin registrar). `noise`: con el ruido del instrumento (solo al registrar). */
function meterValue(w: F20World, noise: boolean): { value: number; truth: number; res: number; flags: string[] } {
  const m = w.meter;
  const P = w.params.meter;
  const flags: string[] = [];
  const res = resOf(w);
  const range = rangesOf(w)[m.rangeIdx];
  const nz = (scale: number) => (noise ? gaussF20(w) * scale * w.params.noiseFactor : 0);
  if (!m.red || !m.black) return { value: NaN, truth: NaN, res, flags: ['UNPLUGGED'] };
  for (const which of ['red', 'black'] as const) {
    const t = m[which];
    if (t && isHole(t) && holeCovered(w, t)) flags.push('OCCLUDED');
  }
  if (w.timeS < m.settleUntil) flags.push('UNSTABLE');
  if (m.mode === 'V') {
    const red = probeNodeF20(w, 'red')!;
    const black = probeNodeF20(w, 'black')!;
    const truth = (w.circuit.v[red] ?? 0) - (w.circuit.v[black] ?? 0);
    const Im = Math.abs(w.circuit.i.meter ?? 0);
    if (poweredF20(w) && w.circuit.supplyA > 1e-9 && Math.abs(Im - Math.abs(w.circuit.supplyA)) <= 0.01 * Math.abs(w.circuit.supplyA)) flags.push('SERIES_V');
    let v = truth + nz(res * 0.4);
    if (Math.abs(v) > range) {
      flags.push('CLIPPED');
      v = Math.sign(v) * range;
    }
    return { value: quantizeReading(v, res), truth, res, flags };
  }
  if (m.mode === 'A') {
    if (!m.fuseOk) flags.push('FUSE', 'POST_DAMAGE');
    const truth = (w.circuit.i.meter ?? 0) * 1000;
    let v = truth + nz(res * 0.5);
    if (Math.abs(v) > range * 1000) {
      flags.push('CLIPPED');
      v = Math.sign(v) * range * 1000;
    }
    return { value: quantizeReading(v, res), truth, res, flags };
  }
  if (m.mode === 'OHM') {
    const { r, ext } = ohmmeter(w);
    if (!m.relDone) flags.push('NO_ZERO');
    if (Math.abs(ext) > 0.02) {
      // Óhmetro con tensión externa: su fuente de prueba se suma a la del circuito y la lectura no significa nada (F20-E43).
      flags.push('INVALID');
      const bogus = (ext + P.ohmTestA * (Number.isFinite(r) ? r : 1e9)) / P.ohmTestA;
      if (!(Math.abs(bogus) <= range)) return { value: NaN, truth: r, res, flags: [...flags, 'OL'] };
      return { value: quantizeReading(bogus, res), truth: r, res, flags };
    }
    const truth = Number.isFinite(r) ? r : Infinity;
    if (!Number.isFinite(truth)) return { value: NaN, truth: NaN, res, flags: [...flags, 'OPEN'] };
    const shown = truth + P.probeOhm - m.relOhm + nz(res * 0.4);
    if (shown > range) return { value: NaN, truth, res, flags: [...flags, 'OL', 'CLIPPED'] };
    return { value: quantizeReading(Math.max(0, shown), res), truth, res, flags };
  }
  return { value: NaN, truth: NaN, res, flags: ['OFF'] };
}

// ─────────────────────────── Sensores de corriente ───────────────────────────

const sensorOnBoard = (w: F20World, id: SensorId) => {
  const p = w.parts[id];
  return !!p && !!p.a.hole && p.a.seated && !!p.b.hole && p.b.seated;
};

const cfgStamp = (w: F20World) => w.trial * 10000 + w.configVersion;

function sensorValue(w: F20World, id: SensorId, noise: boolean): { value: number; truth: number; flags: string[] } {
  const s = w.sensors[id];
  const P = w.params.sensor;
  const flags: string[] = [];
  if (!sensorOnBoard(w, id)) return { value: NaN, truth: NaN, flags: ['UNPLUGGED'] };
  if (w.timeS < s.settleUntil) flags.push('UNSTABLE');
  if (!s.zeroed) flags.push('NO_ZERO');
  if (!s.calibrated) flags.push('UNCALIBRATED');
  if (s.sampleCfg !== cfgStamp(w)) flags.push('STALE');
  const truth = partCurrentF20(w, id);
  let a = s.sampleA * s.scale + s.offsetA + (noise ? gaussF20(w) * P.noiseA * w.params.noiseFactor : 0);
  if (Math.abs(a) > P.rangeA) {
    flags.push('CLIPPED');
    a = Math.sign(a) * P.rangeA;
  }
  const mA = quantizeReading(a * 1000, P.resA * 1000);
  if (mA < 0 && Math.abs(truth) > 5e-4) flags.push('REVERSED');
  return { value: mA, truth: truth * 1000, flags };
}

function zeroSensor(w: F20World, id: SensorId): F20DispatchResult {
  const s = w.sensors[id];
  if (Math.abs(partCurrentF20(w, id)) > 5e-5) return { ok: false, code: 'CURRENT_FLOWING' };
  const bad = w.timeS < s.settleUntil;
  if (bad) {
    emitF20(w, 'ZEROED_UNSTABLE', 'WARN', { id });
    return { ok: true };
  }
  s.offsetA = 0;
  s.zeroed = true;
  rearmErrF20(w, 'E21');
  flagF20(w, `zero:${id}`);
  emitF20(w, 'SENSOR_ZEROED', 'INFO', { id });
  return { ok: true };
}

/** Calibración de pendiente contra el multímetro en serie (amperímetro de referencia): la misma corriente por los dos. */
function calibrateSensor(w: F20World, id: SensorId): F20DispatchResult {
  const s = w.sensors[id];
  const P = w.params;
  if (!sensorOnBoard(w, id)) return { ok: false, code: 'UNPLUGGED' };
  const I = partCurrentF20(w, id);
  const Im = w.meter.mode === 'A' && w.meter.fuseOk ? (w.circuit.i.meter ?? 0) : NaN;
  if (!Number.isFinite(Im) || Math.abs(I) < P.sensor.calMinA) return { ok: false, code: 'NO_REFERENCE' };
  if (Math.abs(Math.abs(Im) - Math.abs(I)) > 0.002 * Math.abs(I)) return { ok: false, code: 'NOT_IN_SERIES' };
  if (w.timeS < Math.max(s.settleUntil, w.meter.settleUntil)) return { ok: false, code: 'UNSTABLE' };
  s.scale = 1;
  s.calibrated = true;
  rearmErrF20(w, 'E27');
  flagF20(w, `cal:${id}`);
  emitF20(w, 'SENSOR_CALIBRATED', 'INFO', { id, ma: r2(Math.abs(Im) * 1000) });
  return { ok: true };
}

// ─────────────────────────── Lecturas ───────────────────────────

const PREFIX: Record<ReadingF20['kind'], string> = { voltage: 'V', current: 'I', resistance: 'R', supplyV: 'U', supplyA: 'A' };

function addReading(w: F20World, r: Omit<ReadingF20, 'id' | 't' | 'tick' | 'trialId' | 'configVersion'>): ReadingF20 {
  const n = w.readingOrder.length + 1;
  const reading: ReadingF20 = { ...r, configVersion: w.configVersion, id: `${PREFIX[r.kind]}${n}`, trialId: `T${w.trial}`, t: w.timeS, tick: w.tick };
  if (!Number.isFinite(reading.value)) reading.valid = false;
  if (!Number.isFinite(reading.trueValue)) reading.trueValue = 0;
  if (!Number.isFinite(reading.uncertainty)) reading.uncertainty = 0;
  w.readings[reading.id] = reading;
  w.readingOrder.push(reading.id);
  return reading;
}

const FLAG_ERR: Record<string, [string, string]> = {
  SERIES_V: ['E04', 'VOLTMETER_SERIES'],
  BURDEN: ['E17', 'AMMETER_BURDEN'],
  NO_ZERO: ['E21', 'NOT_ZEROED'],
  CLIPPED: ['E22', 'OVER_RANGE'],
  UNPLUGGED: ['E23', 'NO_SIGNAL'],
  STALE: ['E24', 'STALE_SAMPLE'],
  OCCLUDED: ['E25', 'PROBE_BLOCKED'],
  REVERSED: ['E26', 'SENSOR_REVERSED'],
  UNCALIBRATED: ['E27', 'SENSOR_UNCALIBRATED'],
  DRIFT: ['E28', 'BOARD_DRIFT'],
  PARALLAX: ['E29', 'NEEDLE_PARALLAX'],
  UNSTABLE: ['E30', 'READ_BEFORE_STABLE'],
  THERMAL: ['E30', 'READ_BEFORE_STABLE'],
  POST_DAMAGE: ['E39', 'READ_AFTER_DAMAGE'],
  INVALID: ['E43', 'OHMS_POWERED'],
};
export const FLAG_ERR_F20 = FLAG_ERR;

const raiseFlags = (w: F20World, qf: string[], inst: string) => {
  for (const f of qf) {
    if (!FLAG_ERR[f]) continue;
    errF20(w, FLAG_ERR[f][0], FLAG_ERR[f][1], 'WARN', { inst });
    bumpF20(w, `inst:${inst}:${FLAG_ERR[f][0]}`);
  }
};
const warnIf = (qf: string[]) => (qf.some((f) => FLAG_ERR[f]) ? 'WARN' : 'INFO');

/** Banderas del banco que valen para toda lectura: placa corrida, piezas calientes que todavía cambian, daño previo. */
function benchFlags(w: F20World): string[] {
  const f: string[] = [];
  if (!w.board.secured && w.board.driftCm > 0.2) f.push('DRIFT');
  const onBoard = Object.values(w.parts).filter((p) => p.kind === 'resistor' && p.a.hole && p.b.hole && !p.burnt);
  if (onBoard.some((p) => Math.abs(steadyC(w, p) - p.tempC) > 3)) f.push('THERMAL');
  if (Object.values(w.parts).some((p) => p.burnt && (p.a.hole || p.b.hole))) f.push('POST_DAMAGE');
  return f;
}

/** Montaje: qué piezas están entre las puntas, cuáles llevan la corriente del instrumento y si es la total. */
function setupOf(w: F20World, opts: { nodes?: [string | null, string | null]; holes?: Array<HoleId | null>; current?: number; kind?: 'V' | 'A' | 'OHM' }): F20Setup {
  const s = w.supply;
  const [na, nb] = opts.nodes ?? [null, null];
  const across = na && nb && na !== nb
    ? Object.values(w.parts).filter((p) => {
      const a = terminalNodeF20(w, p.id, 'a');
      const b = terminalNodeF20(w, p.id, 'b');
      return (a === na && b === nb) || (a === nb && b === na);
    }).map((p) => p.id).sort()
    : [];
  let series: string[] = [];
  let total = false;
  if (opts.current !== undefined && Math.abs(opts.current) > 1e-7) {
    const I = Math.abs(opts.current);
    series = Object.values(w.parts)
      .filter((p) => LOAD_KINDS.has(p.kind) && Math.abs(Math.abs(partCurrentF20(w, p.id)) - I) <= Math.max(2e-7, 1e-4 * I))
      .map((p) => p.id)
      .sort();
    total = poweredF20(w) && Math.abs(Math.abs(w.circuit.supplyA) - I) <= Math.max(2e-7, 1e-4 * I);
  }
  // Ω de los bornes de la red: la fuente retirada y las puntas en los nodos donde estuvieron sus bornes.
  const lp = s.lastPos ? holeNode(s.lastPos, w.board.splitRails) : null;
  const ln = s.lastNeg ? holeNode(s.lastNeg, w.board.splitRails) : null;
  const network = opts.kind === 'OHM' && !s.pos && !s.neg && !!lp && !!ln && !!na && !!nb && ((na === lp && nb === ln) || (na === ln && nb === lp));
  // Ω de una pieza aislada: está fuera de la placa (en la bandeja) y las puntas en sus patas.
  const isolated = opts.kind === 'OHM' && across.length === 1 && !w.parts[across[0]].a.hole && !w.parts[across[0]].b.hole;
  return {
    sig: w.circuit.sig, setV: s.setV, supplyOn: poweredF20(w), supplyConnected: !!s.pos && !!s.neg,
    across, series, total, nodes: [na ?? '', nb ?? ''], holes: opts.holes ?? [], open: openPartsF20(w), network, isolated, net: networkStateF20(w),
  };
}

function readMeter(w: F20World): F20DispatchResult {
  const m = w.meter;
  const P = w.params.meter;
  if (m.mode === 'OFF') return { ok: false, code: 'METER_OFF' };
  const r = meterValue(w, true);
  const flags = [...r.flags, ...benchFlags(w)];
  const red = probeNodeF20(w, 'red');
  const black = probeNodeF20(w, 'black');
  const holes = [m.red && isHole(m.red) ? m.red : null, m.black && isHole(m.black) ? m.black : null];
  let setup: F20Setup;
  if (m.mode === 'A') {
    const I = w.circuit.i.meter ?? 0;
    setup = setupOf(w, { nodes: [red, black], holes, current: I, kind: 'A' });
    // Amperímetro de 10 Ω (rango de 20 mA) en una rama de pocos ohmios: su carga cambia la corriente (F20-E17).
    const burden = P.aBurden[m.rangeIdx] ?? 0;
    const rBranch = setup.series.reduce((s, id) => s + partOhmF20(w, w.parts[id]), 0);
    if (rBranch > 0 && burden / rBranch >= 0.02) flags.push('BURDEN');
  } else setup = setupOf(w, { nodes: [red, black], holes, kind: m.mode === 'OHM' ? 'OHM' : 'V' });
  const qf = [...new Set(flags.filter((f) => f !== 'OFF'))];
  // Un circuito abierto es un resultado (continuidad), no un error de instrumento.
  raiseFlags(w, qf, 'meter01');
  const kind: ReadingF20['kind'] = m.mode === 'V' ? 'voltage' : m.mode === 'A' ? 'current' : 'resistance';
  const unit: ReadingF20['unit'] = m.mode === 'V' ? 'V' : m.mode === 'A' ? 'mA' : 'Ω';
  const acc = m.mode === 'V' ? P.accV : m.mode === 'A' ? P.accA : P.accOhm;
  const rd = addReading(w, {
    kind, instrumentId: 'meter01', value: r.value, unit, resolution: r.res, uncertainty: uDigital(r.value, acc[0], acc[1], r.res),
    sourceObjectIds: ['meter01'], qualityFlags: qf, trueValue: r.truth, target: m.mode, setup,
  });
  if (m.mode === 'OHM' && Number.isFinite(r.value) && r.value < P.beepOhm) emitF20(w, 'BEEP', 'INFO');
  emitF20(w, 'METER_READ', warnIf(qf), { v: Number.isFinite(r.value) ? r.value : 'OL', unit });
  return { ok: true, id: rd.id, value: r.value };
}

function readSensor(w: F20World, id: SensorId): F20DispatchResult {
  const P = w.params.sensor;
  const r = sensorValue(w, id, true);
  const flags = [...r.flags, ...benchFlags(w)];
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, id);
  const I = partCurrentF20(w, id);
  const pt = w.parts[id];
  const setup = setupOf(w, {
    nodes: [terminalNodeF20(w, id, 'a'), terminalNodeF20(w, id, 'b')], holes: [pt.a.hole, pt.b.hole], current: Number.isFinite(r.value) ? I : 0, kind: 'A',
  });
  const rd = addReading(w, {
    kind: 'current', instrumentId: id, value: r.value, unit: 'mA', resolution: P.resA * 1000, uncertainty: uDigital(r.value, 0.5, 2, P.resA * 1000),
    sourceObjectIds: [id], qualityFlags: qf, trueValue: r.truth, target: id, setup,
  });
  emitF20(w, 'SENSOR_READ', warnIf(qf), { id, ma: Number.isFinite(r.value) ? r.value : '—' });
  return { ok: true, id: rd.id, value: r.value };
}

/** Medidores analógicos de la fuente: la aguja va separada de la escala, mirada de costado se lee corrida (F20-E29). */
function readSupply(w: F20World, what: 'V' | 'A', viewDeg: number): F20DispatchResult {
  const S = w.params.supply;
  const flags: string[] = [];
  const view = clamp(viewDeg, -80, 80);
  const truth = what === 'V' ? supplyNeedleF20(w).V : supplyNeedleF20(w).A;
  const full = what === 'V' ? S.meterVFull : S.meterAFull;
  const res = what === 'V' ? S.meterVRes : S.meterARes;
  let shift = 0;
  if (Math.abs(view) > 5) {
    flags.push('PARALLAX');
    shift = (S.gapCm * Math.tan(view * DEG) / S.scaleCm) * full;
  }
  if (w.supply.cc) flags.push('CC');
  const value = quantizeReading(clamp(truth + shift, 0, full), res);
  const qf = [...new Set(flags)];
  raiseFlags(w, qf, 'supply01');
  const rd = addReading(w, {
    kind: what === 'V' ? 'supplyV' : 'supplyA', instrumentId: 'supply01', value, unit: what, resolution: res, uncertainty: (full * 0.025) / Math.sqrt(3),
    sourceObjectIds: ['supply01'], qualityFlags: qf, trueValue: truth, target: what,
    setup: setupOf(w, { nodes: [supplyNode(w, 'pos'), supplyNode(w, 'neg')], holes: [w.supply.pos, w.supply.neg], current: what === 'A' ? w.circuit.supplyA : undefined, kind: what === 'A' ? 'A' : 'V' }),
  });
  emitF20(w, 'SUPPLY_READ', warnIf(qf), { v: value, unit: what });
  return { ok: true, id: rd.id, value };
}

// ─────────────────────────── Cierre y bloqueos ───────────────────────────

function closeStation(w: F20World): F20DispatchResult {
  if (poweredF20(w) || w.supply.on) {
    // Cerrar con la fuente encendida: el puesto queda energizado (F20-E20).
    errF20(w, 'E20', 'CLOSE_POWERED', 'CRITICAL');
    return { ok: false, code: 'SUPPLY_ON' };
  }
  if (w.meter.mode !== 'OFF') return { ok: false, code: 'METER_ON' };
  if (Object.values(w.parts).some((p) => p.tempC > w.params.ambientC + 15)) return { ok: false, code: 'HOT_PARTS' };
  if (w.supply.pos || w.supply.neg) return { ok: false, code: 'LEADS_IN' };
  rearmErrF20(w, 'E20');
  rearmErrF20(w, 'E40');
  flagF20(w, 'stationClosed');
  emitF20(w, 'STATION_CLOSED', 'INFO');
  return { ok: true };
}

function acknowledge(w: F20World): F20DispatchResult {
  const b = w.safety.block;
  if (!b) return { ok: true };
  if (w.supply.on) return { ok: false, code: 'SUPPLY_ON' };
  if (b.code === 'SUPPLY_SHORT') {
    const pos = supplyNode(w, 'pos');
    const neg = supplyNode(w, 'neg');
    if (pos && neg) {
      const net = buildNet(w, { withSupply: false, meter: true });
      const r = pos === neg ? 0 : equivalentResistance(net.els, pos, neg);
      if (r < 2) return { ok: false, code: 'STILL_SHORTED' };
    }
  }
  if (b.code === 'PART_BURNT' && Object.values(w.parts).some((p) => p.burnt && (p.a.hole || p.b.hole))) return { ok: false, code: 'REMOVE_BURNT' };
  w.safety.block = null;
  emitF20(w, 'STATION_RESET', 'INFO', { code: b.code });
  return { ok: true };
}

// ─────────────────────────── Paso de simulación ───────────────────────────

/** Recalcula la red y vigila lo que cambió por la topología (abiertos, puentes, buses partidos, red objetivo). */
export function refresh(w: F20World) {
  const prevSig = w.circuit.sig;
  w.circuit = solveBench(w);
  if (prevSig && w.circuit.sig !== prevSig) w.trial++;
  watch(w);
}

function watch(w: F20World) {
  if (!poweredF20(w)) return;
  // Pata apoyada sin asentar en el agujero con la fuente encendida: esa rama está abierta (F20-E14).
  if (Object.values(w.parts).some((p) => (p.a.hole && !p.a.seated) || (p.b.hole && !p.b.seated))) errF20(w, 'E14', 'LEAD_NOT_SEATED', 'WARN');
  else rearmErrF20(w, 'E14');
  // Resistor puenteado por un camino de puentes: no cae tensión en él (F20-E15).
  const find = contracted(w);
  const bypassed = seatedLoads(w).filter((p) => {
    const a = terminalNodeF20(w, p.id, 'a');
    const b = terminalNodeF20(w, p.id, 'b');
    return a !== b && find(a) === find(b);
  });
  if (bypassed.length) errF20(w, 'E15', 'BYPASSED', 'WARN', { id: bypassed[0].id });
  // Buses partidos: algo enchufado en la mitad del bus que no recibe la fuente (F20-E05).
  if (w.board.splitRails) {
    const sup = [w.supply.pos, w.supply.neg].filter((h): h is HoleId => !!h).map((h) => holeNode(h, true));
    const dead = new Set<string>();
    for (const n of sup) if (/^[PNpn][LR]$/.test(n)) dead.add(n.slice(0, 1) + (n.endsWith('L') ? 'R' : 'L'));
    const used = Object.values(w.parts).flatMap((p) => [p.a, p.b]).filter((t) => t.hole && t.seated).map((t) => holeNode(t.hole!, true));
    if (used.some((n) => dead.has(n) && !sup.some((s) => find(s) === find(n)))) errF20(w, 'E05', 'RAIL_SPLIT', 'WARN');
  }
  // Red mixta distinta de la del esquema (F20-E06) o con nodos unidos de más (F20-E41).
  const chk = networkCheckF20(w);
  if (chk === 'merged') errF20(w, 'E41', 'NODES_MERGED', 'WARN');
  else if (chk === 'differs') errF20(w, 'E06', 'NETWORK_DIFFERS', 'WARN');
  else if (chk === 'ok') {
    rearmErrF20(w, 'E41');
    rearmErrF20(w, 'E06');
    flagF20(w, 'networkOk');
  }
  // Voltímetro en serie: toda la corriente de la fuente pasa por sus 10 MΩ (F20-E04).
  const Im = Math.abs(w.circuit.i.meter ?? 0);
  if (w.meter.mode === 'V' && w.circuit.supplyA > 1e-9 && Math.abs(Im - w.circuit.supplyA) <= 0.01 * w.circuit.supplyA) errF20(w, 'E04', 'VOLTMETER_SERIES', 'WARN');
}

/** Temperatura de cada pieza, filamento, fusible, protección de la fuente y muestreo de los sensores. */
export function stepF20World(w: F20World): void {
  const p = w.params;
  const dt = p.dtS;
  w.tick++;
  refresh(w);
  const c = w.circuit;
  // Libro de energía (la potencia del paso por el intervalo).
  w.energy.supplied = Number((w.energy.supplied + c.pSupplied * dt).toPrecision(14));
  w.energy.dissipated = Number((w.energy.dissipated + c.pDissipated * dt).toPrecision(14));
  // Calor en los resistores: hacia T_amb + P·R_th con τ; sobre la temperatura de quemado se abren (F20-E19).
  const k = 1 - Math.exp(-dt / p.resistor.tauS);
  for (const pt of Object.values(w.parts)) {
    if (pt.kind === 'resistor') {
      const target = steadyC(w, pt);
      pt.tempC = r3(pt.tempC + (target - pt.tempC) * k);
      if (!pt.burnt && pt.tempC > p.resistor.hotC && !w.evidence[`latch:hot:${pt.id}`]) {
        w.evidence[`latch:hot:${pt.id}`] = 1;
        emitF20(w, 'RESISTOR_HOT', 'WARN', { id: pt.id, c: Math.round(pt.tempC) });
      }
      if (!pt.burnt && pt.tempC > p.resistor.burnC) {
        pt.burnt = true;
        bumpF20(w, 'burn');
        errF20(w, 'E19', 'RESISTOR_BURNT', 'CRITICAL', { id: pt.id });
        w.safety.block = { code: 'PART_BURNT', since: w.timeS };
      }
    } else if (pt.kind === 'bulb') {
      const P = Math.abs(partPowerF20(w, pt.id));
      pt.filament = r6(pt.filament + (P / p.bulb.pNom - pt.filament) * (1 - Math.exp(-dt / p.bulb.tauS)));
    }
  }
  // Fusible del multímetro: corriente sobre la nominal durante su tiempo de fusión.
  const Im = Math.abs(c.i.meter ?? 0);
  if (w.meter.mode === 'A' && w.meter.fuseOk) {
    if (Im > p.meter.fuseA) w.meter.fuseHeat = r6(w.meter.fuseHeat + dt);
    else w.meter.fuseHeat = 0;
    if (w.meter.fuseHeat >= p.meter.fuseS) {
      w.meter.fuseOk = false;
      bumpF20(w, 'fuseBlown');
      errF20(w, 'E42', 'FUSE_BLOWN', 'CRITICAL');
    }
    // Multímetro en A puesto en paralelo con la fuente o una carga: casi toda la corriente va por él (F20-E42).
    if (poweredF20(w) && w.supply.cc && Im > 0.9 * w.supply.limitA) errF20(w, 'E42', 'AMMETER_PARALLEL', 'WARN');
  }
  // Sensor de corriente puesto en paralelo: su derivador de 0,1 Ω cortocircuita la fuente (F20-E03).
  for (const sid of ['cs1', 'cs2'] as const) {
    if (poweredF20(w) && w.supply.cc && Math.abs(c.i[sid] ?? 0) > 0.9 * w.supply.limitA && sensorAcross(w, sid)) errF20(w, 'E03', 'SENSOR_PARALLEL', 'WARN', { id: sid });
  }
  // Protección de la fuente: en CC con la salida casi en 0 V durante tripS, se corta y bloquea (F20-E02).
  const s = w.supply;
  if (poweredF20(w) && s.cc && c.supplyV < p.supply.shortV) {
    s.shortS = r6(s.shortS + dt);
    if (!w.evidence['latch:shortWarn']) {
      w.evidence['latch:shortWarn'] = 1;
      emitF20(w, 'SUPPLY_CC', 'WARN', { a: s.limitA });
    }
    if (s.shortS >= p.supply.tripS) {
      s.on = false;
      s.tripped = true;
      s.shortS = 0;
      bumpF20(w, 'shorts');
      const meterShort = w.meter.mode === 'A' && Im > 0.5 * s.limitA;
      const sensorShort = (['cs1', 'cs2'] as const).some((sid) => Math.abs(c.i[sid] ?? 0) > 0.5 * s.limitA);
      if (!meterShort && !sensorShort) errF20(w, 'E02', 'SUPPLY_SHORT', 'CRITICAL');
      else emitF20(w, 'SUPPLY_SHORT', 'CRITICAL');
      w.safety.block = { code: 'SUPPLY_SHORT', since: w.timeS };
      refresh(w);
    }
  } else {
    s.shortS = 0;
    if (w.evidence['latch:shortWarn'] && !s.cc) w.evidence['latch:shortWarn'] = 0;
  }
  // Muestreo de los sensores de corriente a su frecuencia (la pantalla muestra la última muestra).
  for (const sid of ['cs1', 'cs2'] as const) {
    const se = w.sensors[sid];
    if (w.timeS + dt + 1e-9 >= se.sampleT + 1 / se.rateHz || se.sampleT < 0) {
      se.sampleA = Number(partCurrentF20(w, sid).toPrecision(12));
      se.sampleT = r6(w.timeS + dt);
      se.sampleCfg = cfgStamp(w);
    }
  }
  w.timeS = r6(w.timeS + dt);
}

export function runF20For(w: F20World, seconds: number) {
  const n = Math.round(seconds / w.params.dtS);
  for (let i = 0; i < n; i++) stepF20World(w);
}

export function f20Summary(w: F20World) {
  return {
    V: r3(w.circuit.supplyV),
    I: r6(w.circuit.supplyA),
    on: w.supply.on,
    sig: w.circuit.sig.length,
    trial: w.trial,
    readings: w.readingOrder.length,
    cfg: w.configVersion,
  };
}

/** Lecturas de instrumentos en vivo para el docente y las pruebas. */
export { meterValue as meterValueF20, sensorValue as sensorValueF20, setupOf as setupOfF20 };

/** Para la escena: ¿la pata está en un agujero tapado o quedó apoyada? */
export const leadStateF20 = (w: F20World, id: string, end: 'a' | 'b') => {
  const t = w.parts[id]?.[end];
  return !t?.hole ? 'off' : t.seated ? 'seated' : 'loose';
};

export type { CircuitState };
