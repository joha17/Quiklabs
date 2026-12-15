/**
 * Estado del mundo de F26 — oscilaciones eléctricas en un circuito LC. Datos puros, serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio calcula en SI: tensiones en V,
 * corrientes en A, resistencias en Ω, capacitancias en F, inductancias en H, energías en J y tiempos en s. Las lecturas
 * conservan la unidad del instrumento: V, Ω, µF y mH del multímetro LCR; V y s del osciloscopio (el canal 2 recibe la
 * pinza de corriente, que entrega 1 V por ampere).
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F26ObjKind =
  | 'supply' | 'board' | 'switch' | 'capacitor' | 'inductor' | 'multimeter' | 'probes' | 'scope' | 'scopeProbe' | 'groundClip' | 'clamp';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F26Object {
  id: string;
  kind: F26ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Zócalos del tablero: capacitor, capacitor auxiliar en paralelo (E30) y bobina. */
export type SlotId = 'c' | 'cp' | 'l';

/** Bornes de prueba: S (salida de la fuente, antes de S1), C (+ del capacitor), K (extremo de la bobina tras S2), AUX (libre) y GND. */
export type NodeId = 'S' | 'C' | 'K' | 'AUX' | 'GND';

export interface CapacitorState {
  nominal: number;
  C: number;
  /** Tensión propia entre sus terminales (V): la conserva fuera del tablero. */
  v: number;
  leakR: number;
  polarized: boolean;
  /** Tensión nominal (V). */
  vMax: number;
  /** Dañado por tensión inversa o por un golpe: fuga enorme hasta reemplazarlo. */
  damaged: boolean;
}

export interface InductorState {
  nominal: number;
  L: number;
  /** Resistencia del alambre (Ω). */
  R: number;
  damaged: boolean;
}

export interface SupplyState {
  on: boolean;
  setV: number;
  /** Protección por sobretensión disparada (F26-E22): la salida queda cortada hasta apagar y bajar la consigna. */
  ovp: boolean;
}

export interface SwitchState {
  /** S1: carga (fuente → 220 Ω → capacitor). */
  s1: boolean;
  /** S2: cierra el lazo capacitor–bobina. */
  s2: boolean;
  /** Barrera de descarga: 100 Ω en paralelo con el capacitor mientras se pulsa. */
  key: boolean;
  changedT: number;
}

export type MeterMode = 'off' | 'V' | 'ohm' | 'C' | 'L';
export type ProbeAt = 'none' | 'C' | 'L' | 'S' | 'short';

export interface MeterState {
  mode: MeterMode;
  probes: ProbeAt;
  /** Resistencia de las puntas anulada con la función REL (puntas en corto). */
  nulled: boolean;
  settleUntil: number;
}

export type TipAt = 'none' | 'S' | 'C' | 'K' | 'AUX';
export type ClampAt = 'none' | 'L' | 'S';

export interface ScopeState {
  on: boolean;
  ch1: { tip: TipAt; vdiv: number };
  ch2: { vdiv: number };
  /** Segundos por división (10 divisiones en pantalla). */
  tdiv: number;
  trigger: 'off' | 'rise' | 'fall';
  /** Nivel de disparo del CH1 (V). */
  trigLevel: number;
  armed: boolean;
  /** Pinza de masa de la punta del CH1. */
  ground: 'GND' | 'none';
  lastCh1: number;
}

/** Pinza de corriente conectada al CH2 (1 V/A): dónde abraza, sentido de la flecha, cero (desmagnetizado). */
export interface ClampState {
  at: ClampAt;
  /** +1 con la flecha en el sentido de la corriente del lazo; −1 al revés (F26-E04). */
  dir: 1 | -1;
  zeroed: boolean;
  /** Corrimiento de cero verdadero (V) hasta anularlo. */
  offset: number;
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
  trigLevel: number;
  tips: { ch1: TipAt; ch2: ClampAt };
  vdiv: { ch1: number; ch2: number };
  /** Canales en cuentas enteras del conversor (× `lsb`). */
  ch: { ch1: number[]; ch2: number[] };
  lsb: { ch1: number; ch2: number };
  flags: string[];
  /** El lazo LC estuvo cerrado con la bobina durante el registro. */
  lcSeen: boolean;
  trial: number;
  setup: F26Setup;
  done: boolean;
}

/** Montaje al momento de una lectura o de un registro. */
export interface F26Setup {
  cap: string | null;
  capAux: string | null;
  ind: string | null;
  capReversed: boolean;
  s1: boolean;
  s2: boolean;
  key: boolean;
  supplyOn: boolean;
  supplyV: number;
  clampAt: ClampAt;
  clampDir: number;
  clampZeroed: boolean;
  meterMode: MeterMode;
  meterAt: ProbeAt;
  run: number;
  /** Solo docente: C total, L y R del lazo verdaderos, frecuencia amortiguada y razón de amortiguamiento. */
  trueC: number;
  trueL: number;
  trueR: number;
  trueF: number;
  trueZeta: number;
}

export type ReadingKindF26 = 'volt' | 'ohm' | 'cap' | 'ind' | 'trace' | 'period' | 'peak';

export interface ReadingF26 {
  id: string;
  trialId: string;
  kind: ReadingKindF26;
  instrumentId: string;
  value: number;
  unit: 'V' | 'Ω' | 'µF' | 'mH' | 's';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  /** Dónde se midió: puntas del multímetro (C, L, S, short) o lo que tenía el canal (C, K, L…). */
  target?: string;
  channel?: string;
  /** Instante del cursor o del pico (s), o número de ciclos del período. */
  aux?: number | null;
  run?: number;
  setup?: Partial<F26Setup>;
  configVersion: number;
}

export interface SafetyStateF26 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F26Params {
  dtS: number;
  /** 'CURRICULAR': componentes nominales e instrumentos ideales; 'REALISTIC': tolerancias, fugas, cargas, ruido y cero de la pinza. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  supply: { vMax: number; rInt: number; vRes: number };
  /** Resistencia de carga del tablero (Ω): limita la corriente de la fuente. */
  rCharge: number;
  rSwitch: number;
  rKey: number;
  /** Capacitancia del tablero y los cables (F): el nodo C nunca queda sin capacidad. */
  cBoard: number;
  /** Valores nominales de las piezas: capacitores (F), bobinas (H) y resistencia de cada bobina (Ω). */
  parts: { c100u: number; c47u: number; ce100: number; l100m: number; l220m: number; lhr: number; rl100m: number; rl220m: number; rlhr: number };
  tolC: number;
  tolL: number;
  tolRL: number;
  capLeakR: number;
  capVmax: number;
  capReverseV: number;
  /** Multímetro LCR: voltímetro, fuente de prueba de Ω/C/L (1 kHz), resoluciones, puntas y estabilización. */
  dmm: { rV: number; rTest: number; testHz: number; settleV: number; settleLC: number; vRes: number; ohmRes: number; cRes: number; lRes: number; leadR: number; scaleLC: number; olOhm: number };
  scope: { rIn: number; vdivs: number[]; vdivs2: number[]; tdivs: number[]; ptsPerDiv: number; divsV: number; divsT: number; humV: number; humHz: number };
  clamp: { sens: number; offset: number; delayS: number };
  /** Corriente por encima de la cual abrir S2 dispara la sobretensión inductiva (A) y tensión que hace peligroso tocar (V). */
  flybackI: number;
  touchV: number;
  /** Tensión residual admisible para cerrar el puesto o retirar un capacitor (V). */
  safeV: number;
  /** Alturas de caída (cm): con más de `dropCm` la pieza cae (E13); con más de `impactCm`, se golpea y se daña (E17). */
  dropCm: number;
  impactCm: number;
  geometryTolCm: number;
  noiseFactor: number;
  uB: { volt: number; ohmRel: number; capRel: number; indRel: number; scopeRel: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía (J): U − U₀ − W_fuente + Q_calor = 0 (U = Σ½Cv² + ½Li²). */
export interface EnergyLedger {
  u0: number;
  source: number;
  heat: number;
}

export interface F26World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F26Params;
  mode: string;
  objects: Record<string, F26Object>;
  caps: Record<string, CapacitorState>;
  inds: Record<string, InductorState>;
  slots: Record<SlotId, string | null>;
  capReversed: boolean;
  /** Presillas del capacitor cerradas y tornillos de la bobina apretados. */
  clips: boolean;
  screws: boolean;
  /** Tensión del nodo C (V) y corriente de la bobina enchufada (A): el estado del circuito. */
  vNode: number;
  iL: number;
  supply: SupplyState;
  sw: SwitchState;
  meter: MeterState;
  scope: ScopeState;
  clamp: ClampState;
  /** Fase de la interferencia de red que captan las entradas flotantes (rad). */
  humPhase: number;
  recording: number | null;
  runs: Record<number, ScopeRun>;
  runOrder: number[];
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF26>;
  readingOrder: string[];
  safety: SafetyStateF26;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedger;
  /** Últimas tensiones y corrientes (para la vista y la descripción; se recalculan cada paso). */
  live: { vS: number; vC: number; vK: number; iL: number; iS: number };
  initialTotals: { parts: number };
}
