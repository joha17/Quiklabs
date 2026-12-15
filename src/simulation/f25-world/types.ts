/**
 * Estado del mundo de F25 — inductancia: establecimiento y extinción de corriente en un circuito RL. Datos puros,
 * serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio calcula en SI: tensiones en V,
 * corrientes en A, resistencias en Ω, inductancias en H, energías en J y tiempos en s. Las lecturas conservan la unidad
 * del instrumento: V, A y Ω del multímetro; V (canal 1, sonda diferencial) y A (canal 2, sonda de corriente) y s del
 * osciloscopio.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F25ObjKind =
  | 'supply' | 'board' | 'switch' | 'resistor' | 'jumper' | 'inductor' | 'diode' | 'sensor' | 'multimeter' | 'probes' | 'scope' | 'diffProbe' | 'currentLead';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F25Object {
  id: string;
  kind: F25ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/**
 * Zócalos del tablero: sonda de corriente (N1–N2), resistor en serie (N2–N3), bobina (N3–GND) y diodo de supresión
 * (cátodo en N1, ánodo en GND: en paralelo con toda la rama R–L).
 */
export type SlotId = 'sense' | 'rs' | 'l' | 'd';

/** Nodos: S (salida de la fuente), N1 (común del conmutador), N2, N3 (borne superior de la bobina) y GND. */
export type NodeId = 'S' | 'N1' | 'N2' | 'N3' | 'GND';

export interface ResistorState {
  /** Valor nominal impreso (Ω) y verdadero (Ω). El puente vale 0,01 Ω. */
  nominal: number;
  R: number;
}

export interface InductorState {
  /** Inductancia nominal impresa (H) y verdadera en la zona lineal (H). */
  nominal: number;
  L: number;
  /** Resistencia del bobinado: impresa (Ω) y verdadera (Ω). */
  rNominal: number;
  R: number;
  /** Corriente a la que satura el núcleo (A; Infinity si es lineal en el rango) e inductancia incremental saturada (H). */
  iSat: number;
  Lsat: number;
  /** Corriente propia de la bobina (A, positiva de N3 hacia GND). Fuera del tablero es 0. */
  i: number;
}

export interface DiodeState {
  /** Caída en conducción (V) y resistencia dinámica (Ω). */
  vf: number;
  rd: number;
  /** Corriente máxima que soporta (A). */
  iMax: number;
}

export interface SensorState {
  /** Resistencia en serie del sensor de corriente (Ω) y rango del amplificador (± A). */
  R: number;
  range: number;
  /** Desvío de cero (A) hasta ajustarlo y ganancia verdadera (1 si está calibrado). */
  offset: number;
  gain: number;
  /** Constante de tiempo del amplificador (s; 0 sin retardo). */
  lagS: number;
}

export interface SupplyState {
  on: boolean;
  mode: 'dc' | 'square';
  /** Tensión de consigna (V): en continua la salida; en cuadrada la salida alterna entre 0 y setV. */
  setV: number;
  freqHz: number;
  /** En límite de corriente en el último paso. */
  limited: boolean;
  /** Instante (s) desde el que la cuadrada empezó en alto. */
  phaseT0: number;
}

export interface SwitchState {
  /** Carga (S–N1), abierto, o descarga (N1–GND, contacto de solape: cierra antes de abrir). */
  pos: 'charge' | 'open' | 'discharge';
  changedT: number;
}

export type MeterMode = 'off' | 'V' | 'A' | 'ohm';
/** Dónde están las puntas del multímetro: sobre la bobina, sobre el resistor, intercaladas en serie o sobre la fuente. */
export type ProbeAt = 'none' | 'L' | 'R' | 'series' | 'source';

export interface MeterState {
  mode: MeterMode;
  probes: ProbeAt;
  fuseOk: boolean;
  settleUntil: number;
}

/** Dónde está la sonda diferencial del canal 1: sobre la bobina, sobre el resistor o sobre la fuente. */
export type DiffAt = 'none' | 'L' | 'R' | 'S';

export interface ScopeState {
  on: boolean;
  /** Canal 1: sonda diferencial de tensión y si sus pinzas están cruzadas. */
  ch1: { at: DiffAt; reversed: boolean; vdiv: number };
  /** Canal 2: cable de la sonda de corriente enchufado al sensor del zócalo. */
  ch2: { plugged: boolean; adiv: number };
  /** Segundos por división (10 divisiones en pantalla). */
  tdiv: number;
  trigger: 'off' | 'rise' | 'fall';
  /** Disparo armado esperando el flanco del CH1. */
  armed: boolean;
  /** Tensión del CH1 en el último instante evaluado (para detectar el flanco). */
  lastCh1: number;
}

/** Un registro del osciloscopio: muestras de los dos canales desde el disparo (o desde el armado sin disparo). */
export interface ScopeRun {
  id: number;
  t0: number;
  tEnd: number;
  tdiv: number;
  rateHz: number;
  nPlanned: number;
  triggered: boolean;
  trigger: 'off' | 'rise' | 'fall';
  at: DiffAt;
  plugged: boolean;
  /** Escalas: V/div del CH1 y A/div del CH2. */
  div: { ch1: number; ch2: number };
  /** Canales en cuentas enteras del conversor (× `lsb`). */
  ch: { ch1: number[]; ch2: number[] };
  lsb: { ch1: number; ch2: number };
  flags: string[];
  trial: number;
  setup: F25Setup;
  done: boolean;
  /** Salida filtrada del amplificador de la sonda de corriente (A) para el retardo. */
  lagY: number;
}

/** Montaje del circuito al momento de una lectura o de un registro. */
export interface F25Setup {
  sense: string | null;
  rs: string | null;
  coil: string | null;
  diode: string | null;
  senseReversed: boolean;
  diodeReversed: boolean;
  switchPos: SwitchState['pos'];
  supplyOn: boolean;
  supplyMode: SupplyState['mode'];
  supplyV: number;
  freqHz: number;
  run: number;
  /** Corriente de la bobina al empezar (A). */
  i0: number;
  /** Solo docente: resistencia total verdadera del lazo, L verdadera y τ verdadera. */
  trueRtot: number;
  trueL: number;
  trueTau: number;
}

export type ReadingKindF25 = 'volt' | 'amp' | 'ohm' | 'trace' | 'crossing';

export interface ReadingF25 {
  id: string;
  trialId: string;
  kind: ReadingKindF25;
  instrumentId: string;
  value: number;
  unit: 'V' | 'A' | 'Ω' | 's';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  /** Dónde se midió: puntas del multímetro (L, R, series, source) o la sonda del canal. */
  target?: string;
  channel?: string;
  /** Instante del cursor (s) o nivel del cruce (V o A). */
  aux?: number | null;
  run?: number;
  setup?: Partial<F25Setup>;
  configVersion: number;
}

export interface SafetyStateF25 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F25Params {
  dtS: number;
  /** 'CURRICULAR': componentes nominales e instrumentos ideales; 'REALISTIC': tolerancias, cargas de los instrumentos y ruido. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  /** Fuente: tensión máxima, resistencia interna, límite de corriente, resistencia en modo de corriente constante, frecuencias. */
  supply: { vMax: number; rInt: number; iLim: number; rCc: number; freqMin: number; freqMax: number; vRes: number };
  /** Valores nominales (Ω y H). */
  parts: { r1: number; r5: number; r10: number; jumper: number; l300: number; l150: number; lsat: number; rL300: number; rL150: number; rLsat: number; iSat: number; lSatInc: number };
  tolR: number;
  tolL: number;
  tolRL: number;
  rSwitch: number;
  diode: { vf: number; rd: number; iMax: number };
  sensor: { R: number; range: number; offset: number; gain: number; lagS: number; aRes: number };
  dmm: { rV: number; rA: number; settleS: number; vRes: number; aRes: number; ohmRes: number; olOhm: number; fuseA: number };
  scope: { rIn: number; vdivs: number[]; adivs: number[]; tdivs: number[]; ptsPerDiv: number; divsV: number; divsT: number; trigLevel: number };
  /** Corriente por encima de la cual la bobina saca chispa al abrirse el lazo (A). */
  arcI: number;
  noiseFactor: number;
  uB: { volt: number; ohmAbs: number; ohmRel: number; amp: number; probeA: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía del circuito (J): W_L − W₀ − W_fuente + Q_calor = 0 (W_L incluye la saturación del núcleo). */
export interface EnergyLedger {
  u0: number;
  source: number;
  heat: number;
  /** Parte del calor que se fue en chispas al abrir el lazo con corriente. */
  arc: number;
}

export interface F25World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F25Params;
  mode: string;
  objects: Record<string, F25Object>;
  resistors: Record<string, ResistorState>;
  coils: Record<string, InductorState>;
  diode: DiodeState;
  sensor: SensorState;
  slots: Record<SlotId, string | null>;
  senseReversed: boolean;
  diodeReversed: boolean;
  /** Sonda de corriente con el cero ajustado y calibrada. */
  probeZeroed: boolean;
  probeCalibrated: boolean;
  supply: SupplyState;
  sw: SwitchState;
  meter: MeterState;
  scope: ScopeState;
  recording: number | null;
  runs: Record<number, ScopeRun>;
  runOrder: number[];
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF25>;
  readingOrder: string[];
  safety: SafetyStateF25;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedger;
  /** Últimas tensiones y corrientes resueltas (solo para la vista y la descripción; se recalculan cada paso). */
  live: { vS: number; vN1: number; vN2: number; vN3: number; iS: number; iSense: number; iL: number; iDiode: number; iMeter: number };
  initialTotals: { parts: number };
}
