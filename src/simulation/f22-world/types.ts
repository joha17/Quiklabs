/**
 * Estado del mundo de F22 — fuerza magnética sobre conductores y espiras. Datos puros, serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio calcula en SI: corriente en A,
 * campo en T, longitudes del conductor en m, fuerza en N, torque en N·m, masa de la balanza en g (como la muestra el
 * instrumento), temperatura en °C, ángulos SIEMPRE en grados en el estado (el goniómetro) y en radianes dentro de las
 * fórmulas. Las lecturas conservan la unidad del instrumento: A del amperímetro, g de la balanza, T del teslámetro,
 * N y N·m del sensor, ° del goniómetro, cm de la regla y °C del termómetro.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F22ObjKind =
  | 'source' | 'ammeter' | 'leads' | 'balance' | 'magnets' | 'stand' | 'plate' | 'rack' | 'magbox' | 'ruler' | 'teslameter' | 'probe'
  | 'electromagnet' | 'fieldctl' | 'goniometer' | 'fsensor' | 'rod' | 'loop' | 'mountrack' | 'thermometer';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F22Object {
  id: string;
  kind: F22ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Placas intercambiables: id y largo del tramo horizontal inferior (cm). */
export type PlateId = 'p1' | 'p2' | 'p3' | 'p4' | 'p6' | 'p8';

/** Cables: rojo (fuente + → amperímetro A), negro (COM del amperímetro → carga) y azul (carga → fuente −). */
export type LeadId = 'red' | 'black' | 'blue';
/** Destino de un cable: el portaplacas de la balanza, los bornes del goniómetro (varilla o espira) o el borne − (cortocircuito). */
export type LeadTarget = 'ammeter' | 'holder' | 'stage' | 'srcMinus' | null;

export interface LeadState {
  to: LeadTarget;
  /** Conector apretado; flojo agrega resistencia de contacto intermitente. */
  tight: boolean;
}

/** Fuente de corriente continua con límite de tensión (CC/CV), polaridad, protección y paro de emergencia. */
export interface SourceState {
  output: boolean;
  /** Consigna de corriente de la perilla (A). */
  iSet: number;
  /** +1 normal, −1 invertida (conmutador de polaridad). */
  polarity: 1 | -1;
  /** Corriente verdadera en la carga (A, con signo) y tensión en bornes (V). */
  i: number;
  v: number;
  /** Modo CV (la corriente quedó limitada por la tensión máxima). */
  cv: boolean;
  /** Protección disparada por cortocircuito: salida cortada hasta reponer. */
  tripped: boolean;
  /** Tiempo acumulado en cortocircuito (s). */
  shortS: number;
  /** Instante del último cambio de consigna, polaridad o salida (s). */
  changedT: number;
  /** Fase de la intermitencia de un contacto flojo (circuito abierto hasta este instante). */
  openUntil: number;
}

export interface AmmeterState {
  /** Índice del rango (0: 2 A, 1: 10 A). */
  rangeIdx: number;
}

/** Balanza de precisión con el portaimanes sobre el platillo. */
export interface BalanceState {
  /** Masa mostrada sin tara (g), filtrada con la constante de tiempo de la balanza. */
  disp: number;
  /** Tara (g): lo que se resta al mostrar. */
  tareG: number;
  /** Masa del platillo al tarar (g, sin la reacción magnética): si cambió, la tara quedó vieja. */
  tarePan: number;
  tared: boolean;
  /** Se taró con corriente circulando por la placa (la tara incluye la fuerza). */
  taredLive: boolean;
  offsetG: number;
  settleUntil: number;
}

/** Portaimanes sobre el platillo: número de pares de imanes y orientación. */
export interface MagnetState {
  n: number;
  flipped: boolean;
}

/** Soporte en T con brazo y portaplacas. */
export interface StandState {
  /** Altura del brazo (cm sobre la mesada). */
  armZ: number;
  /** Desplazamiento lateral de la base (cm, + hacia atrás). */
  dy: number;
  /** Placa montada en el portaplacas (null: vacío) y traba del portaplacas. */
  plate: PlateId | null;
  clamped: boolean;
  /** Corrimiento vertical de una placa suelta empujada por la fuerza (cm, con signo). */
  slip: number;
}

export type ProbeAt = 'rest' | 'gap' | 'em';

export interface ProbeState {
  connected: boolean;
  at: ProbeAt;
  flipped: boolean;
  /** Índice del rango (0: 0,2 T, 1: 2 T). */
  rangeIdx: number;
  offsetT: number;
  zeroed: boolean;
  /** Se puso en cero dentro de un campo (el cero absorbió el campo). */
  zeroInField: boolean;
  /** Factor de escala del teslámetro (1 calibrado). */
  scale: number;
  settleUntil: number;
}

/** Electroimán con su control de corriente de bobina; B = k·I_bobina en el entrehierro. */
export interface ElectromagnetState {
  on: boolean;
  /** Consigna de campo (T) y campo verdadero (T) con su transitorio. */
  bSet: number;
  b: number;
  /** +1 o −1: sentido de la corriente de las bobinas. */
  polarity: 1 | -1;
  changedT: number;
}

export type MountKind = 'rod' | 'loop' | null;

/** Goniómetro con eje vertical, traba y la pieza montada; θ en grados (varilla: entre la varilla y B; espira: entre la normal y B). */
export interface StageState {
  mount: MountKind;
  locked: boolean;
  theta: number;
  /** Velocidad angular (°/s) cuando gira suelta. */
  omega: number;
  changedT: number;
}

/** Sensor de fuerza vertical y torque sobre el eje del goniómetro. */
export interface ForceSensorState {
  connected: boolean;
  offsetN: number;
  offsetNm: number;
  zeroed: boolean;
  /** Se puso en cero con corriente circulando (el cero absorbió la fuerza magnética). */
  zeroLoaded: boolean;
  settleUntil: number;
}

/** Temperaturas de los conductores (°C). */
export interface ThermalState {
  room: number;
  plate: number;
  rod: number;
  loop: number;
}

export type ReadingKindF22 = 'current' | 'mass' | 'field' | 'force' | 'torque' | 'angle' | 'length' | 'temperature';

/** Montaje al leer: lo que define el ensayo. */
export interface F22Setup {
  /** Corriente verdadera (A, con signo), placa y largo (cm), imanes y orientación, altura del conductor respecto del centro del entrehierro (cm). */
  i: number;
  plate: PlateId | null;
  plateCm: number;
  n: number;
  magFlip: boolean;
  wireDz: number;
  /** Electroimán: campo verdadero (T), pieza montada, θ (°), traba. */
  bEm: number;
  mount: MountKind;
  theta: number;
  locked: boolean;
  /** Carga del circuito ('holder', 'stage' o ninguna) y polaridad de la fuente. */
  load: string;
  polarity: number;
  /** Solo docente: campo verdadero en el entrehierro de la balanza (T) y fuerza verdadera (N). */
  bBal: number;
  trueF: number;
  /** Sonda Hall: dónde estaba. */
  probeAt: ProbeAt;
}

export interface ReadingF22 {
  id: string;
  trialId: string;
  kind: ReadingKindF22;
  instrumentId: string;
  value: number;
  unit: 'A' | 'g' | 'T' | 'N' | 'N·m' | '°' | 'cm' | '°C';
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
  setup: F22Setup;
  configVersion: number;
}

export interface SafetyStateF22 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F22Params {
  dtS: number;
  /** 'CURRICULAR': campo uniforme, sin ruido ni corrimientos, conductores sin calentamiento apreciable; 'REALISTIC': bordes del campo, ruido, ceros y calor de Joule. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  g: number;
  /** Fuente: corriente máxima de la perilla (A), tensión máxima (V), respuesta (s), tiempo de disparo en cortocircuito (s). */
  source: { iMax: number; vMax: number; tauS: number; tripS: number };
  /** Amperímetro: rangos (A) y resoluciones (A). */
  ammeter: { ranges: number[]; res: number[] };
  /** Resistencias (Ω, a 20 °C): cables, portaplacas con placa (por cm de placa), varilla, espira, contacto flojo y umbral de cortocircuito. */
  r: { leads: number; holder: number; platePerCm: number; rod: number; loop: number; loose: number; short: number; alpha: number };
  /** Imanes de la balanza: campo por par (T), saturación por par adicional, máximo de pares, masa del portaimanes y de cada par (g). */
  magnets: { bPer: number; sat: number; nMax: number; yokeG: number; pairG: number };
  /** Ancho de borde del campo (cm) en el modelo realista y semialtura de la región uniforme del entrehierro (cm). */
  fringeCm: number;
  uniformCm: number;
  /** Balanza: alcance (g), resolución (g), corrimiento sin tarar (g), constante de tiempo (s), estabilización (s), ruido (g). */
  balance: { maxG: number; resG: number; offsetG: number; tauS: number; settleS: number; noiseG: number };
  /** Teslámetro: rangos (T), resoluciones (T), cero sin hacer (T), ruido (T), estabilización (s). */
  probe: { ranges: number[]; res: number[]; offsetT: number; noiseT: number; settleS: number };
  /** Electroimán: campo máximo (T), constante de tiempo (s). */
  em: { bMax: number; tauS: number };
  /** Varilla: largo en el campo (m). Espira: vueltas, área (m²), corriente nominal (A), momento de inercia (kg·m²), amortiguamiento (N·m·s). */
  rod: { L: number };
  loop: { N: number; A: number; iRated: number; inertia: number; damping: number };
  /** Sensor de fuerza y torque: rangos, resoluciones, ruido, cero sin hacer, estabilización. */
  fsensor: { rangeN: number; resN: number; noiseN: number; offsetN: number; rangeNm: number; resNm: number; noiseNm: number; offsetNm: number; settleS: number };
  /** Térmico de cada conductor: capacidad (J/K), pérdida al aire (W/K). Temperatura de alarma y de bloqueo de la espira (°C). */
  thermal: { cPlate: number; hPlate: number; cRod: number; hRod: number; cLoop: number; hLoop: number; warnC: number; blockC: number; safeC: number };
  /** Regla: resolución (cm) y separación del borde (cm): paralaje. */
  rulerResCm: number;
  rulerGapCm: number;
  thermoResC: number;
  noiseFactor: number;
  uB: { currentA: number; massG: number; fieldT: number; forceN: number; torqueNm: number; angleDeg: number; rulerCm: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía eléctrica desde el inicio (J): calor de Joule = calor guardado en los conductores + calor cedido al aire. */
export interface EnergyLedgerF22 {
  joule: number;
  toAir: number;
  /** Trabajo magnético sobre la espira suelta y lo disipado por el amortiguamiento del eje (J). */
  mech: number;
  friction: number;
}

export interface F22World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F22Params;
  mode: string;
  objects: Record<string, F22Object>;
  leads: Record<LeadId, LeadState>;
  source: SourceState;
  ammeter: AmmeterState;
  balance: BalanceState;
  magnets: MagnetState;
  stand: StandState;
  probe: ProbeState;
  em: ElectromagnetState;
  stage: StageState;
  fsensor: ForceSensorState;
  thermal: ThermalState;
  /** Largo verdadero del tramo inferior de cada placa (cm). */
  plates: Record<PlateId, number>;
  /** Campo por par de imanes verdadero (T). */
  bPer: number;
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF22>;
  readingOrder: string[];
  safety: SafetyStateF22;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedgerF22;
  initialTotals: { massG: number };
}
