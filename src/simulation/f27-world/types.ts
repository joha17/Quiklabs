/**
 * Estado del mundo de F27 — circuito RLC serie: resonancia y amortiguamiento. Datos puros, serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio calcula en SI: tensiones en V,
 * corrientes en A, resistencias en Ω, inductancias en H, capacitancias en F, energías en J, frecuencias en Hz y tiempos
 * en s. Las lecturas conservan la unidad del instrumento: Ω, mH y nF/µF del medidor LCR; V, Hz, ° y s del osciloscopio;
 * V y mA del multímetro; Hz y Vpp del generador.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F27ObjKind =
  | 'generator' | 'board' | 'lead' | 'key' | 'resistor' | 'inductor' | 'capacitor' | 'jumper' | 'lcr' | 'multimeter' | 'leads' | 'scope' | 'scopeProbe' | 'groundClip';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F27Object {
  id: string;
  kind: F27ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/**
 * Filas del protoboard, en orden a lo largo del lazo: IN (llega el cable del generador), S, N1, N2 y GND.
 * Zócalos en serie: `in` (IN–S), `s1` (S–N1), `s2` (N1–N2), `s3` (N2–GND); `p` queda entre IN y GND (en paralelo con
 * todo el lazo, F27-E21).
 */
export type RowId = 'IN' | 'S' | 'N1' | 'N2' | 'GND';
export type SlotId = 'in' | 's1' | 's2' | 's3' | 'p';
export const SERIES_SLOTS: SlotId[] = ['in', 's1', 's2', 's3'];
export const ROWS: RowId[] = ['IN', 'S', 'N1', 'N2', 'GND'];

export type PartKind = 'R' | 'L' | 'C' | 'J';

/** Un módulo enchufable: resistor, bobina, capacitor o puente. */
export interface PartState {
  kind: PartKind;
  /** Valor impreso (Ω, H o F; el puente 0). */
  nominal: number;
  /** Valor verdadero (Ω, H o F). */
  value: number;
  /** Resistencia serie verdadera: bobina (R_L), capacitor (ESR) o puente/contacto (Ω). */
  rs: number;
  /** Capacitor: tensión entre sus terminales (V), la conserva fuera del lazo. */
  v: number;
  /** Capacitor electrolítico polarizado (no apto para CA, F27-E44). */
  polarized: boolean;
  /** Potencia nominal del resistor (W) y temperatura (°C) del cuerpo. */
  ratingW: number;
  tempC: number;
  /** Bobina: corriente de saturación del núcleo (A). */
  isat: number;
  /** Golpe recibido (F27-E17): el valor ya no es el del rótulo. */
  knocked: boolean;
  /** Bobina: factor de inductancia por saturación del núcleo (1 = lineal, F27-E36). */
  lf: number;
  /** Resistor quemado por exceso de potencia (circuito abierto). */
  burned: boolean;
}

export interface GeneratorState {
  on: boolean;
  mode: 'sine' | 'square';
  /** Frecuencia de consigna (Hz, la que muestra la pantalla) y amplitud pico a pico en vacío (Vpp). */
  freq: number;
  vpp: number;
  /** Salida de 50 Ω o de baja impedancia (amplificador de potencia). */
  outZ: '50' | 'low';
  /** Fase de la señal (rad) en el instante `phaseT0` (s): la fase sigue continua al cambiar la frecuencia. */
  phase0: number;
  phaseT0: number;
  /** Último cambio de la señal o del lazo (s): desde ahí corre el transitorio (F27-E25). */
  changedT: number;
  /** La protección de sobrecorriente cortó la salida. */
  tripped: boolean;
}

export type TipAt = 'none' | 'IN' | 'S' | 'N1' | 'N2';
export type ClipAt = 'none' | 'IN' | 'S' | 'N1' | 'N2' | 'GND';

export interface ScopeChannel {
  tip: TipAt;
  /** Voltios por división (en la pantalla, para punta ×1). */
  vdiv: number;
  /** Llave ×10 de la punta (el osciloscopio supone ×1: F27-E07). */
  x10: boolean;
}

export interface ScopeState {
  ch1: ScopeChannel;
  ch2: ScopeChannel;
  /** CH2 invertido (F27-E04). */
  inv: boolean;
  tdiv: number;
  trigger: 'off' | 'rise';
  armed: boolean;
  /** Pinza de masa común de las dos puntas. */
  ground: ClipAt;
  lastCh1: number;
}

export type MeterMode = 'off' | 'VAC' | 'AAC';
/** Puntas del multímetro: sobre el zócalo `in` (en serie si está vacío), sobre `s3` o sobre la salida del generador. */
export type LeadsAt = 'none' | 'in' | 's3' | 'gen';

export interface MeterState {
  mode: MeterMode;
  leads: LeadsAt;
  settleUntil: number;
  /** Media móvil exponencial del cuadrado de la magnitud medida (V² o A²): el valor eficaz verdadero del multímetro. */
  ms: number;
}

export interface LcrState {
  /** Módulo en el zócalo de prueba. */
  part: string | null;
  /** Compensación de puntas en corto hecha (F27-E03). */
  zeroed: boolean;
  settleUntil: number;
}

/** Un registro del osciloscopio. */
export interface ScopeRun {
  id: number;
  t0: number;
  tEnd: number;
  tdiv: number;
  rateHz: number;
  nPlanned: number;
  triggered: boolean;
  tips: { ch1: TipAt; ch2: TipAt };
  vdiv: { ch1: number; ch2: number };
  ch: { ch1: number[]; ch2: number[] };
  lsb: { ch1: number; ch2: number };
  flags: string[];
  trial: number;
  setup: F27Setup;
  done: boolean;
}

/** Montaje y señal al momento de una lectura o de un registro. */
export interface F27Setup {
  slots: Record<SlotId, string | null>;
  lead: RowId;
  ground: ClipAt;
  genOn: boolean;
  mode: GeneratorState['mode'];
  freq: number;
  vpp: number;
  outZ: GeneratorState['outZ'];
  key: boolean;
  /** Orden de los reactivos en s1–s2 ('LC', 'CL' u otro). */
  order: string;
  run: number;
  /** Solo docente: f₀, R total, L, C verdaderos del lazo y frecuencia verdadera del generador. */
  trueF0: number;
  trueR: number;
  trueL: number;
  trueC: number;
  trueFreq: number;
}

export type ReadingKindF27 = 'lcrR' | 'lcrL' | 'lcrC' | 'vpp' | 'freq' | 'phase' | 'trace' | 'vac' | 'aac' | 'gen';

export interface ReadingF27 {
  id: string;
  trialId: string;
  kind: ReadingKindF27;
  instrumentId: string;
  value: number;
  unit: 'Ω' | 'mH' | 'nF' | 'µF' | 'V' | 'Hz' | '°' | 'mA';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente). */
  trueValue: number;
  valid?: boolean;
  /** Módulo medido (LCR), canal o puntas. */
  target?: string;
  channel?: string;
  /** Dato secundario: R serie del LCR (Ω), instante del cursor (s) o amplitud del generador (Vpp). */
  aux?: number | null;
  run?: number;
  setup?: Partial<F27Setup>;
  configVersion: number;
}

export interface SafetyStateF27 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F27Params {
  dtS: number;
  /** 'CURRICULAR': componentes nominales e ideales (bobina sin resistencia, sin saturación ni ruido); 'REALISTIC': tolerancias y pérdidas. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  gen: { vppMax: number; r50: number; rLow: number; tripA: number; freqMin: number; freqMax: number; freqErr: number; ampErr: number };
  /** Valores nominales de los módulos (Ω, H, F). */
  parts: { r10: number; r100: number; r680: number; r2k2: number; l100m: number; c100n: number; c220n: number; c10u: number };
  tolR: number;
  tolL: number;
  tolC: number;
  /** Resistencia de la bobina (Ω), ESR de los capacitores (Ω), puente (Ω), inductancia de los cables (H). */
  rCoil: number;
  esr: number;
  rJumper: number;
  lWire: number;
  /** Corriente de saturación de la bobina (A) y potencia nominal de los resistores (W). */
  isat: number;
  ratingW: number;
  /** Resistor: K/W hasta el ambiente, constante térmica (s), coeficiente de temperatura (1/K), temperatura de quemado (°C). */
  thermal: { kPerW: number; tauS: number; alpha: number; burnC: number; ambientC: number };
  /** Llave de descarga (Ω entre IN y GND). */
  rKey: number;
  lcr: { testHz: number; digits: number; settleS: number; offR: number; offL: number; scale: number; rel: number };
  dmm: { rV: number; rA: number; settleS: number; vRes: number; aRes: number };
  scope: { vdivs: number[]; tdivs: number[]; ptsPerDiv: number; divsV: number; divsT: number; trigLevel: number; humV: number };
  noiseFactor: number;
  uB: { lcrRel: number; volt: number; freqRel: number; phaseDeg: number; amp: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía (J): U − U₀ − W_fuente − W_cambios + Q_calor = 0 al redondeo. */
export interface EnergyLedger {
  u0: number;
  source: number;
  heat: number;
  /** Energía que entra o sale al cambiar la red (bobina interrumpida, módulo que entra cargado…). */
  switching: number;
}

export interface F27World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F27Params;
  mode: string;
  objects: Record<string, F27Object>;
  parts: Record<string, PartState>;
  slots: Record<SlotId, string | null>;
  lead: RowId;
  key: boolean;
  /** Corriente del lazo (A, la de la bobina) y su máximo |i| en el último paso (para la saturación). */
  loopI: number;
  peakI: number;
  gen: GeneratorState;
  scope: ScopeState;
  meter: MeterState;
  lcr: LcrState;
  recording: number | null;
  runs: Record<number, ScopeRun>;
  runOrder: number[];
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF27>;
  readingOrder: string[];
  safety: SafetyStateF27;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  paused: boolean;
  energy: EnergyLedger;
  /** Últimas tensiones de nodo y corriente (solo para la vista; se recalculan cada paso). */
  live: { vIN: number; vS: number; vN1: number; vN2: number; i: number; vg: number };
  initialTotals: { parts: number };
}
