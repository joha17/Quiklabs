/**
 * Estado del mundo de F28 — espectro solar e intensidad de luz: dispersión con una red y ley de la distancia. Datos
 * puros, serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio calcula en SI: λ y d en m (la
 * interfaz los muestra en nm y µm), distancias del riel en m, potencias en W, irradiancias en W/m², iluminancias en lx
 * (lm/m²), intensidades en cd. Los ÁNGULOS del goniómetro y de los polarizadores se guardan en grados porque así los
 * lee el instrumento; toda trigonometría convierte a radianes. Las lecturas conservan la unidad del instrumento: ° del
 * codificador, cuentas del detector, lx o W/m² del luxómetro-radiómetro, cm de la regla del riel y ° del aro graduado.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';
import type { AtmProfile, FilterColor } from '../models/f28/spectra';

export type { Pose, Severity, SimEvent, AtmProfile, FilterColor };

export type F28ObjKind =
  | 'hglamp' | 'slit' | 'collimator' | 'grating' | 'arm' | 'readout' | 'solar' | 'fiber' | 'rail' | 'bulb' | 'panel' | 'supply' | 'luxhead' | 'luxmeter'
  | 'cap' | 'polarizer' | 'filter' | 'lights';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F28Object {
  id: string;
  kind: F28ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Qué ilumina la rendija del espectrómetro: la lámpara de mercurio, la fibra del simulador solar o nada. */
export type SpectroSource = 'hg' | 'fiber' | null;

export interface SpectrometerState {
  source: SpectroSource;
  /** Ancho de la rendija (µm) y obturador de la rendija (cerrado: oscuridad para el cero del detector). */
  slitUm: number;
  shutter: boolean;
  /** Ángulo verdadero del brazo del detector (°) medido desde la dirección del haz sin desviar. */
  armDeg: number;
  /** Giro verdadero de la mesa de la red (°) respecto de la normal al haz, y su tornillo de traba. */
  tableDeg: number;
  tableLocked: boolean;
  /** Paso verdadero de la red (m). */
  d: number;
  /** Codificador: corrimiento de fábrica (°), cero hecho, lectura cruda en el cero. */
  encOffset: number;
  encZeroed: boolean;
  encZero: number;
  /** Detector: encendido, cable al lector, ganancia, oscuridad restada, corrimiento de oscuridad (cuentas). */
  power: boolean;
  plugged: boolean;
  gain: number;
  darkZeroed: boolean;
  darkCounts: number;
  /** Instante hasta el que la lectura está en transitorio (brazo recién movido, ganancia cambiada). */
  settleUntil: number;
  /** Contador de movimientos del brazo (distingue repeticiones). */
  moves: number;
  /** Barrido registrado: pares [ángulo mostrado (°), cuentas] cuando el brazo se mueve con el detector encendido. */
  scan: Array<[number, number]>;
}

export interface HgLampState {
  on: boolean;
  /** Calentamiento 0…1 (el vapor de mercurio tarda en llegar a régimen). */
  warm: number;
  /** En su asiento frente a la rendija o a un lado de la mesada. */
  seated: boolean;
}

export interface SolarState {
  shutter: boolean;
  profile: AtmProfile;
  fiberSeated: boolean;
  lampOn: boolean;
}

export type RailSource = 'bulb' | 'panel';

export interface RailState {
  /** Fuente montada en el origen del riel (la otra queda a un lado). */
  source: RailSource;
  /** Fuente de alimentación: encendida y tensión (V). */
  supplyOn: boolean;
  volts: number;
  /** Temperatura verdadera del filamento (K) y salida relativa del panel (0–1), con su respuesta temporal. */
  filamentK: number;
  panelOut: number;
  changedT: number;
  /** Posición del índice del sensor sobre la regla del riel (cm desde el filamento) y giro del cabezal (°). */
  sensorCm: number;
  headDeg: number;
  movedT: number;
  /** Luces de la sala. */
  roomLights: boolean;
}

export interface LuxmeterState {
  power: boolean;
  plugged: boolean;
  mode: 'lux' | 'irr';
  rangeIdx: number;
  zeroed: boolean;
  /** Corrimientos de cero (lx y W/m²) sin hacer. */
  offsetLx: number;
  offsetW: number;
  capOn: boolean;
  settleUntil: number;
}

/** Asientos del riel para los elementos ópticos (cm desde el filamento). */
export type RailSeat = 'p1' | 'p2' | 'f';

export interface PolarizerState {
  /** Asiento en el riel o null (a un lado). */
  seat: RailSeat | null;
  /** Ángulo verdadero del eje de transmisión (°) y del aro graduado (lo que se lee). */
  deg: number;
  /** Rayado por un golpe (F28-E17): fuga cruzada mayor. */
  damaged: boolean;
}

export interface FilterState {
  seat: RailSeat | null;
  color: FilterColor;
  damaged: boolean;
}

export type ReadingKindF28 = 'angle' | 'light' | 'ruler' | 'ring';

export interface F28Setup {
  /** Espectrómetro. */
  source: SpectroSource;
  profile: AtmProfile;
  slitUm: number;
  tableDeg: number;
  gain: number;
  /** Riel. */
  railSource: RailSource;
  volts: number;
  sensorCm: number;
  headDeg: number;
  lampOn: boolean;
  roomLights: boolean;
  mode: 'lux' | 'irr';
  rangeLx: number;
  /** Elementos en el riel: polarizadores (ángulo relativo del analizador) y filtro. */
  pols: number;
  analyzerDeg: number | null;
  filter: FilterColor | null;
  /** Solo docente: valores verdaderos. */
  trueD: number;
  trueE: number;
}

export interface ReadingF28 {
  id: string;
  trialId: string;
  kind: ReadingKindF28;
  instrumentId: string;
  value: number;
  unit: '°' | 'lx' | 'W/m²' | 'cm';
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
  /** Cuentas del detector en la lectura de ángulo (o null). */
  aux?: number | null;
  /** Solo docente: línea y orden en que estaba centrado el detector (o null). */
  line?: string | null;
  order?: number | null;
  /** Número de movimiento del brazo al leer (repeticiones). */
  move?: number;
  setup?: Partial<F28Setup>;
  configVersion: number;
}

export interface SafetyStateF28 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F28Params {
  dtS: number;
  /** 'CURRICULAR': sin ruido ni corrimientos y polarizadores ideales; 'REALISTIC': instrumentos y elementos reales. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  /** Red: líneas por mm nominales, dispersión de fábrica del paso (relativa), eficiencia por |orden| (0, 1, 2, 3). */
  linesPerMm: number;
  pitchSpread: number;
  orderEff: number[];
  /** Colimador: focal (m); rendija del detector (µm); rendija ancha (µm) sobre la cual se pierde resolución. */
  focalM: number;
  detSlitUm: number;
  slitMinUm: number;
  slitMaxUm: number;
  slitWideUm: number;
  /** Brazo: tope mecánico (°), tolerancia de la mesa (°), giro máximo de la mesa (°). */
  armMaxDeg: number;
  tableTolDeg: number;
  tableMaxDeg: number;
  /** Codificador: resolución (°) y corrimiento de fábrica (°). */
  enc: { resDeg: number; offsetDeg: number };
  /** Detector: escalas de cuentas (Hg con ganancia 1 en la línea verde, Sol con ganancia 1 a 550 nm), oscuridad, ruido, saturación, ganancias, integración (s), umbral de «sin banda». */
  det: { hgCounts: number; solarCounts: number; dark: number; noise: number; maxCounts: number; gains: number[]; settleS: number; noLight: number };
  /** Lámpara de Hg: constante de calentamiento (s). */
  hgWarmS: number;
  /** Lámpara de filamento: tensión nominal (V), corriente nominal (A), temperatura nominal (K), fracción radiada, transmisión de la ampolla, τ térmica (s), radio del bulbo y frente de la carcasa (cm desde el filamento). */
  bulb: { V0: number; I0: number; T0: number; radFrac: number; glassT: number; tauS: number; housingCm: number };
  /** Panel difusor (fuente extendida): radio (m), intensidad axial a tensión nominal (cd), eficacia (lm/W). */
  panel: { radiusM: number; I0cd: number; efficacy: number; tauS: number };
  supplyMaxV: number;
  /** Luz ambiente con las luces encendidas o apagadas (lx, W/m²). */
  ambient: { onLx: number; offLx: number; onW: number; offW: number };
  /** Luxómetro: rangos (lx) y resoluciones, rango y resolución del radiómetro (W/m²), cero sin hacer, ruido relativo, estabilización (s). */
  lux: { ranges: number[]; res: number[]; irrRange: number; irrRes: number; offsetLx: number; offsetW: number; noiseRel: number; settleS: number; moveS: number };
  /** Regla del riel: resolución (cm), largo (cm), posición mínima y máxima del índice del sensor (cm). */
  rail: { resCm: number; lenCm: number; minCm: number; maxCm: number };
  /** Polarizadores (transmitancias paralela y cruzada), fuga de uno rayado, filtros (escala del máximo), resolución del aro (°). */
  pol: { k1: number; k2: number; k2Damaged: number; ringResDeg: number };
  filterPeak: number;
  /** Caída: altura (cm) desde la que un elemento suelto se considera sin soporte y desde la que se raya. */
  dropCm: number;
  damageCm: number;
  noiseFactor: number;
  uB: { encDeg: number; rulerCm: number; ringDeg: number; luxRel: number; irrRel: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía óptica del riel (W): lo que entra a cada elemento = transmitido + absorbido/reflejado (§17). */
export interface OpticalBudget {
  incident: number;
  transmitted: number;
  lost: number;
}

export interface F28World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F28Params;
  mode: string;
  objects: Record<string, F28Object>;
  spectro: SpectrometerState;
  hg: HgLampState;
  solar: SolarState;
  rail: RailState;
  lux: LuxmeterState;
  pols: { pol1: PolarizerState; pol2: PolarizerState };
  filter: FilterState;
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF28>;
  readingOrder: string[];
  safety: SafetyStateF28;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  budget: OpticalBudget;
  initialTotals: { massKg: number };
}
