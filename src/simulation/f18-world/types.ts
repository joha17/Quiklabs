/**
 * Estado del mundo de F18 — capacitancia, dieléctricos y transitorios RC. Datos puros, serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio calcula en SI: tensiones en V,
 * corrientes en A, resistencias en Ω, capacitancias en F, cargas en C, energías en J, distancias de las placas en m y
 * tiempos en s. Las lecturas conservan la unidad del instrumento: V, µA y kΩ del multímetro, V y s del osciloscopio,
 * nC y V del electrómetro, mm del vernier del carro de las placas.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F18ObjKind =
  | 'supply' | 'board' | 'switch' | 'resistor' | 'capacitor' | 'jumper' | 'multimeter' | 'probes' | 'scope' | 'scopeProbe' | 'groundClip'
  | 'plates' | 'slab' | 'battery' | 'electrometer' | 'refcap' | 'feeler';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F18Object {
  id: string;
  kind: F18ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Ranuras del protoboard: resistor en serie (entre el conmutador y el capacitor), resistor en paralelo con el capacitor y el capacitor. */
export type SlotId = 'rs' | 'rp' | 'c';

/** Nodos del circuito: S (salida de la fuente), N1 (común del conmutador), N2 (+ del capacitor) y GND. */
export type NodeId = 'S' | 'N1' | 'N2' | 'GND';

export interface ResistorState {
  /** Valor nominal impreso (Ω) y verdadero (Ω). El puente vale 0,05 Ω. */
  nominal: number;
  R: number;
}

export interface CapacitorState {
  nominal: number;
  C: number;
  /** Tensión propia entre sus terminales + y − (V): la conserva fuera del protoboard. */
  v: number;
  /** Resistencia de fuga verdadera (Ω). */
  leakR: number;
  polarized: boolean;
  /** Dañado por tensión inversa (F18-E06): fuga enorme hasta reemplazarlo. */
  damaged: boolean;
}

export interface SupplyState {
  on: boolean;
  mode: 'dc' | 'square';
  /** Tensión de consigna (V): en continua la salida; en cuadrada la amplitud A (salida ±A, Vpp = 2A). */
  setV: number;
  freqHz: number;
  /** En límite de corriente en el último paso (F18-E02). */
  limited: boolean;
  /** Instante (s) desde el que la cuadrada empezó en +A. */
  phaseT0: number;
}

export interface SwitchState {
  pos: 'charge' | 'open' | 'discharge';
  /** Llave de descarga (1 kΩ en paralelo con el capacitor) pulsada. */
  key: boolean;
  changedT: number;
}

export type MeterMode = 'off' | 'V' | 'A' | 'ohm';
export type ProbeAt = 'none' | 'C' | 'R' | 'series' | 'source';

export interface MeterState {
  mode: MeterMode;
  probes: ProbeAt;
  fuseOk: boolean;
  settleUntil: number;
}

export type TipAt = 'none' | 'S' | 'N1' | 'N2';

export interface ScopeChannel {
  tip: TipAt;
  /** Voltios por división. */
  vdiv: number;
}

export interface ScopeState {
  ch1: ScopeChannel;
  ch2: ScopeChannel;
  /** Segundos por división (10 divisiones en pantalla). */
  tdiv: number;
  trigger: 'off' | 'rise' | 'fall';
  /** Disparo armado esperando el flanco del CH1. */
  armed: boolean;
  /** Pinza de masa de las puntas: en GND (correcto), en N2 (cortocircuita el capacitor, F18-E43) o suelta. */
  ground: 'GND' | 'N2' | 'none';
  /** Tensión del CH1 en el último instante evaluado (para detectar el flanco). */
  lastCh1: number;
}

export interface PlatesState {
  /** Separación verdadera entre las caras internas (m). */
  d: number;
  /** Carro trabado (sin trabar, la atracción lo acerca: F18-E28). */
  locked: boolean;
  /** Giro de la placa móvil respecto de la paralela (°). */
  tiltDeg: number;
  /** Fracción del área cubierta por la lámina dieléctrica (0 fuera, 1 completa). */
  slabF: number;
  /** Batería conectada a las placas (V fija) o desconectada (Q fija). */
  battery: boolean;
  /** Carga verdadera de la placa positiva (C). */
  Q: number;
  /** Galga de 4,00 mm entre las placas (F18-E25 si queda puesta al medir). */
  feeler: boolean;
  /** Cero del vernier del carro (m que se suman a la lectura) y si se ajustó con la galga. */
  zeroM: number;
  zeroed: boolean;
  settleUntil: number;
}

export interface ElectrometerState {
  connected: boolean;
  zeroed: boolean;
  offsetQ: number;
  /** Factor de escala de la carga hasta calibrar con el capacitor patrón. */
  scale: number;
  calibrated: boolean;
  /** Capacitor patrón de 100 pF conectado a la entrada. */
  refOn: boolean;
  settleUntil: number;
}

/** Un registro del osciloscopio: muestras de los dos canales desde el disparo (o desde el armado sin disparo). */
export interface ScopeRun {
  id: number;
  /** Instante del mundo que vale t = 0 (disparo o inicio). */
  t0: number;
  tEnd: number;
  tdiv: number;
  rateHz: number;
  nPlanned: number;
  triggered: boolean;
  trigger: 'off' | 'rise' | 'fall';
  tips: { ch1: TipAt; ch2: TipAt };
  vdiv: { ch1: number; ch2: number };
  /** Canales en cuentas enteras del conversor (× `lsb`). */
  ch: { ch1: number[]; ch2: number[] };
  lsb: { ch1: number; ch2: number };
  flags: string[];
  trial: number;
  setup: F18Setup;
  done: boolean;
}

/** Montaje del circuito y de las placas al momento de una lectura o de un registro. */
export interface F18Setup {
  rs: string | null;
  rp: string | null;
  cap: string | null;
  capReversed: boolean;
  switchPos: SwitchState['pos'];
  key: boolean;
  supplyOn: boolean;
  supplyMode: SupplyState['mode'];
  supplyV: number;
  freqHz: number;
  d: number;
  slabF: number;
  battery: boolean;
  tiltDeg: number;
  feeler: boolean;
  refOn: boolean;
  run: number;
  /** Solo docente: R y C verdaderos del circuito y τ verdadera; C verdadera de las placas. */
  trueR: number;
  trueC: number;
  trueTau: number;
  trueCp: number;
}

export type ReadingKindF18 = 'volt' | 'amp' | 'ohm' | 'trace' | 'crossing' | 'gap' | 'charge' | 'potential';

export interface ReadingF18 {
  id: string;
  trialId: string;
  kind: ReadingKindF18;
  instrumentId: string;
  value: number;
  unit: 'V' | 'µA' | 'kΩ' | 's' | 'mm' | 'nC';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  /** Dónde se midió: puntas del multímetro (C, R, series, source), canal del osciloscopio, caras del vernier. */
  target?: string;
  channel?: string;
  /** Instante del cursor (s) o nivel del cruce (V). */
  aux?: number | null;
  run?: number;
  setup?: Partial<F18Setup>;
  configVersion: number;
}

export interface SafetyStateF18 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F18Params {
  dtS: number;
  /** 'CURRICULAR': componentes nominales, instrumentos ideales y placas sin borde; 'REALISTIC': tolerancias, cargas de los instrumentos, fugas y borde. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  supply: { vMax: number; rInt: number; iLim: number; freqMin: number; freqMax: number; vRes: number };
  /** Valores nominales de las piezas (Ω y F). */
  parts: { r56k: number; r100k: number; r1k: number; jumper: number; c10u: number; c100n: number };
  /** Tolerancias relativas (desvío máximo en modo realista). */
  tolR: number;
  tolC: number;
  tolCn: number;
  /** Fuga del electrolítico (Ω), tensión nominal (V) y tensión inversa que lo daña (V). */
  capLeakR: number;
  capVmax: number;
  capReverseV: number;
  rSwitch: number;
  rKey: number;
  dmm: { rV: number; rA: number; settleS: number; vRes: number; aRes: number; ohmRes: number; olOhm: number; fuseA: number };
  scope: { rIn: number; vdivs: number[]; tdivs: number[]; ptsPerDiv: number; divsV: number; divsT: number; trigLevel: number };
  /** Placas: lado (m), espesor de cada placa (m), lámina (espesor, εr), separación mínima y máxima (m), galga (m). */
  plates: { a: number; thick: number; slabT: number; er: number; dMin: number; dMax: number; feeler: number; vernierResMm: number; zeroM: number; driftMps: number; edge: boolean; leakTauS: number; settleS: number };
  battery: { V: number };
  elec: { qRes: number; vRes: number; offsetQ: number; uncalScale: number; cStray: number; cRef: number; settleS: number };
  rulerGapCm: number;
  noiseFactor: number;
  uB: { volt: number; ohmRel: number; amp: number; gapMm: number; chargeNc: number; potV: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía del circuito (J): Σ ½Cv² − U₀ − W_fuente + Q_calor = 0. */
export interface EnergyLedger {
  u0: number;
  source: number;
  heat: number;
}

/** Libro de energía de las placas (J): U − U₀ − W_batería − W_mano + Q_descarga = 0. */
export interface PlateLedger {
  u0: number;
  battery: number;
  hand: number;
  heat: number;
}

export interface F18World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F18Params;
  mode: string;
  objects: Record<string, F18Object>;
  resistors: Record<string, ResistorState>;
  caps: Record<string, CapacitorState>;
  slots: Record<SlotId, string | null>;
  capReversed: boolean;
  supply: SupplyState;
  sw: SwitchState;
  meter: MeterState;
  scope: ScopeState;
  plates: PlatesState;
  elec: ElectrometerState;
  recording: number | null;
  runs: Record<number, ScopeRun>;
  runOrder: number[];
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF18>;
  readingOrder: string[];
  safety: SafetyStateF18;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedger;
  plateEnergy: PlateLedger;
  /** Últimas corrientes y tensiones resueltas (solo para la vista y la descripción; se recalculan cada paso). */
  live: { vS: number; vN1: number; vN2: number; iS: number; iLoop: number };
  initialTotals: { chargeC: number };
}
