/**
 * Estado del mundo de F24 — generador eléctrico de espira giratoria: conversión mecánica–eléctrica. Datos puros,
 * serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio integra en SI: ángulo del rotor en
 * rad, velocidad angular en rad/s, par en N·m, flujo en Wb, fem y tensión en V, corriente en A, resistencias en Ω,
 * potencias en W y energías en J. Las lecturas conservan la unidad del instrumento: V del voltímetro y del canal v del
 * analizador, A del canal i, N·m del torquímetro, rpm del tacómetro, Hz de la frecuencia y W de las potencias.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F24ObjKind =
  | 'base' | 'rotor' | 'magnets' | 'guard' | 'crank' | 'brake' | 'pin' | 'brushes' | 'terminals' | 'load' | 'voltmeter' | 'probe'
  | 'tacho' | 'torque' | 'scope' | 'rack' | 'cartridge';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F24Object {
  id: string;
  kind: F24ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Número de vueltas de los rotores disponibles (cartuchos intercambiables). */
export type TurnsN = 50 | 100 | 200;

/** Rotor montado y su dinámica (ángulo y velocidad angular del eje del rotor). */
export interface RotorState {
  /** Vueltas del cartucho montado. */
  n: TurnsN;
  /** Vueltas efectivas (un cartucho golpeado pierde vueltas por espiras en cortocircuito, F24-E13). */
  nEff: number;
  /** Ángulo (rad, normalizado a [0, 2π)) y velocidad angular (rad/s, con signo) del eje del rotor. */
  theta: number;
  omega: number;
  /** Ángulo de la manivela (rad, normalizado a [0, 2π)): gira 1/`gear` de lo que gira el rotor. */
  crank: number;
  /** Momento de inercia total reflejado al eje del rotor (kg·m²). */
  J: number;
  /** Resistencia del bobinado (Ω). */
  rCoil: number;
}

/** Mano sobre la manivela: el gesto informa la rapidez de giro de la mano (rev/s de la manivela, con signo). */
export interface HandState {
  grip: boolean;
  /** Rapidez pedida por la mano (rev/s de la manivela) e instante del último cambio (s). */
  rps: number;
  changedT: number;
  /** Fase del temblor natural de la mano (rad) y su amplitud relativa. */
  jitterPh: number;
}

export interface CircuitState {
  /** Escobillas apoyadas sobre los anillos ('down') o levantadas ('up'). */
  brushes: 'down' | 'up';
  /** Resistencia de contacto de cada escobilla (Ω). */
  rBrush: number;
  /** Protección térmica de las escobillas: disparada (circuito abierto) y calor acumulado (A²·s sobre el umbral). */
  tripped: boolean;
  heat: number;
  /** Cables de la caja de carga en los bornes del generador. */
  loadWired: boolean;
  /** Interruptor de la carga cerrado. */
  loadOn: boolean;
  /** Posición del selector de la caja de carga (índice en `params.loads`; 0 = abierto). */
  loadIdx: number;
  /** Caja de carga sujeta a la mesada con sus dos prensas. */
  clamped: boolean;
  /** Contacto suelto por vibración (F24-E32): abierto en esta ventana. */
  looseOpen: boolean;
  /** Corriente y tensión en bornes al final del último subpaso (A, V) y fem (V). */
  i: number;
  v: number;
  emf: number;
}

export interface VoltmeterState {
  on: boolean;
  leads: boolean;
  mode: 'AC' | 'DC';
  rangeIdx: number;
  rangeChangedT: number;
}

export interface ProbeState {
  /** Pinza de corriente cerrada alrededor del cable y su orientación (+1 la flecha hacia la carga). */
  clamped: boolean;
  dir: 1 | -1;
}

export interface TachoState {
  on: boolean;
  /** Factor de escala (1 calibrado; S12 sin calibración certificada). */
  scale: number;
}

export interface TorqueState {
  zeroed: boolean;
  offset: number;
}

export interface ScopeState {
  on: boolean;
  rateHz: number;
  /** Rango vertical del canal v (índice en `params.scope.vRanges`). */
  vRangeIdx: number;
  /** Rotor declarado en el analizador (vueltas) para el término de inercia ½Jω². */
  rotorN: TurnsN;
}

/** Captura del analizador: canales muestreados a `rateHz` durante `window` s. */
export interface ScopeRun {
  id: number;
  t0: number;
  rateHz: number;
  window: number;
  done: boolean;
  /** Canales en cuentas enteras (× `lsb`): v (V), i (A), tau (N·m), w (rad/s). */
  ch: Record<'v' | 'i' | 'tau' | 'w', number[]>;
  lsb: Record<'v' | 'i' | 'tau' | 'w', number>;
  flags: string[];
  trial: number;
  setup: F24Setup;
  /** Velocidad angular verdadera al empezar y al terminar (rad/s). */
  w0: number;
  w1: number;
}

/** Montaje al empezar una captura o una lectura (para agrupar ensayos y detectar mezclas). */
export interface F24Setup {
  n: TurnsN;
  gapWide: boolean;
  flipped: boolean;
  loadOhm: number | null;
  closed: boolean;
  brushes: 'down' | 'up';
  rps: number;
  rotorSetting: TurnsN;
  run: number;
  /** Solo docente: B verdadero (T), N efectivo, ω media verdadera (rad/s) y resistencia total del circuito (Ω). */
  trueB: number;
  trueN: number;
  trueW: number;
  trueR: number;
}

export type ReadingKindF24 = 'vrms' | 'vdc' | 'speed' | 'peak' | 'freq' | 'current' | 'torque' | 'pin' | 'pout';

export interface ReadingF24 {
  id: string;
  trialId: string;
  kind: ReadingKindF24;
  instrumentId: string;
  value: number;
  unit: 'V' | 'A' | 'N·m' | 'rpm' | 'Hz' | 'W';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  target?: string;
  /** Captura del analizador de la que sale la lectura. */
  run?: number;
  /** Dato auxiliar: ω media de la captura (rad/s) o el término ΔU/Δt (W) de la potencia de entrada. */
  aux?: number | null;
  setup?: Partial<F24Setup>;
  configVersion: number;
}

export interface SafetyStateF24 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F24Params {
  dtS: number;
  /** Subpasos por paso lógico (el rotor y el circuito se integran a dtS/substeps). */
  substeps: number;
  /** 'CURRICULAR': rozamientos mínimos y sensores ideales; 'REALISTIC': pérdidas, ruido y desvíos declarados. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  /** Área de la espira (m²) y campo en el entrehierro angosto y ancho (T). */
  areaM2: number;
  bNarrow: number;
  bWide: number;
  /** Desvío del campo verdadero frente al rotulado (relativo, modo realista). */
  bSpread: number;
  /** Resistencia del bobinado por vuelta (Ω) y resistencia de contacto de cada escobilla (Ω). */
  rPerTurn: number;
  rBrush: number;
  /** Momento de inercia del rotor según sus vueltas (kg·m²) y de la manivela reflejada al rotor (kg·m²). */
  jRotor: Record<string, number>;
  jCrank: number;
  /** Relación de engranajes manivela → rotor. */
  gear: number;
  /** Rozamientos: seco de los rodamientos (N·m), viscoso (N·m·s/rad), de las escobillas apoyadas (N·m) y máximo del freno (N·m). */
  frictionC: number;
  frictionB: number;
  brushFriction: number;
  brakeMax: number;
  /** Mano: rigidez del agarre (N·m·s/rad, al eje del rotor), par máximo (N·m) y temblor relativo. */
  handK: number;
  handMax: number;
  handJitter: number;
  /** Rapidez máxima de la manivela (rev/s). */
  rpsMax: number;
  /** Cargas del selector (Ω; null = abierto). */
  loads: Array<number | null>;
  /** Protección de las escobillas: corriente de umbral (A) y calor de disparo (A²·s). */
  tripA: number;
  tripHeat: number;
  /** Voltímetro: rangos (V), resolución relativa al rango, exactitud (relativa) y ventana de promedio (s). */
  voltmeter: { ranges: number[]; resRel: number; acc: number; windowS: number };
  /** Analizador: tasas (Hz), ventana (s), rangos del canal v (V), resolución de i (A), τ (N·m) y ω (rad/s), ruido de cada canal. */
  scope: { rates: number[]; windowS: number; vRanges: number[]; iRes: number; tauRes: number; wRes: number; vNoise: number; iNoise: number; tauNoise: number; iDelayS: number };
  /** Torquímetro: cero sin hacer (N·m). Tacómetro: ventana (s), resolución (rpm). */
  torque: { offset: number };
  tacho: { windowS: number; resRpm: number };
  noiseFactor: number;
  uB: { vrms: number; rpm: number; torque: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía desde el inicio (J): W_mano = ΔE_cin + Q_roce + Q_freno + Q_bobina + Q_escobillas + Q_carga. */
export interface EnergyLedgerF24 {
  e0: number;
  hand: number;
  friction: number;
  brake: number;
  coil: number;
  brush: number;
  load: number;
}

export interface F24World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F24Params;
  mode: string;
  objects: Record<string, F24Object>;
  rotor: RotorState;
  /** Campo verdadero del entrehierro angosto y ancho (T). */
  bTrue: { narrow: number; wide: number };
  magnets: { gapWide: boolean; flipped: boolean };
  /** Cárter transparente cerrado y trabado. */
  guard: { closed: boolean; latched: boolean };
  /** Pasador de bloqueo del rotor puesto. */
  pinIn: boolean;
  /** Freno: posición de la perilla (0…1). */
  brake: number;
  hand: HandState;
  circuit: CircuitState;
  voltmeter: VoltmeterState;
  probe: ProbeState;
  tacho: TachoState;
  torque: TorqueState;
  scope: ScopeState;
  /** Cartuchos de repuesto en el soporte y vueltas perdidas por golpes de cada uno. */
  rack: Partial<Record<TurnsN, boolean>>;
  damage: Record<string, number>;
  /** Historial corto por paso lógico (últimos 40 pasos) para el voltímetro y el tacómetro: Σv², Σv y ω media. */
  hist: { v2: number[]; v1: number[]; w: number[] };
  recording: number | null;
  runs: Record<number, ScopeRun>;
  runOrder: number[];
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF24>;
  readingOrder: string[];
  safety: SafetyStateF24;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedgerF24;
  initialTotals: { massKg: number };
}
