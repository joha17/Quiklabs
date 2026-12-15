/**
 * Estado del mundo de F21 — cartografía de campos magnéticos: imán, campo terrestre y bobina cuadrada. Datos puros,
 * serializables y deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm; z de la física hacia arriba, que la escena
 * lleva a su eje Y). El dominio calcula los campos en SI (T, A, m, A·m²) y los muestra en µT; la corriente en A, la
 * resistencia en Ω, la temperatura del alambre en °C (las diferencias en K valen lo mismo) y la energía en J. Los
 * ángulos de la brújula y del inclinómetro en grados. Coordenadas de la cuadrícula en cm desde su centro.
 * Norte magnético del aula: hacia el fondo de la mesada (+y) girado la declinación del sitio.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F21ObjKind =
  | 'compass' | 'dip' | 'grid' | 'probe' | 'magnet' | 'tray' | 'iron' | 'teslameter' | 'frame' | 'spool' | 'supply' | 'ammeter' | 'reverser'
  | 'thermo';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F21Object {
  id: string;
  kind: F21ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

export type ProbeId = 'p1' | 'p2';

/** Sonda Hall uniaxial. */
export interface ProbeState {
  connected: boolean;
  /** Eje sensible: giro en el plano horizontal desde +x hacia +y (°) e inclinación hacia arriba (°). */
  yawDeg: number;
  pitchDeg: number;
  /** Funda de mu-metal (cámara de cero) puesta sobre la punta. */
  sleeve: boolean;
  /** Corrimiento propio verdadero por rango (µT) y compensación guardada por rango (µT, null sin cero en ese rango). */
  offset: number[];
  comp: Array<number | null>;
  /** Tipo de cero de cada rango: absoluto (con la funda) o relativo (en el aire, resta el campo ambiente). */
  zeroMode: Array<'abs' | 'rel' | null>;
  /** El cero relativo se hizo con una fuente cerca (imán en la cuadrícula o bobina energizada): queda sesgado. */
  zeroBiased: Array<boolean>;
  /** Signo de montaje (−1: sonda montada al revés, escenario S06) y factor de escala verdadero. */
  sign: number;
  scale: number;
  /** Valor que indica la sonda con su retardo de primer orden (µT, antes del corrimiento y la compensación). */
  lag: number;
  /** Instante desde el cual la sonda está quieta en su lugar (s). */
  settledFrom: number;
}

/** Aguja de una brújula (horizontal) o del inclinómetro: ángulo (°), velocidad (°/s) y si quedó pegada por fricción. */
export interface NeedleState {
  angle: number;
  omega: number;
}

export interface CompassState {
  /** Sobre la cuadrícula (coordenadas del centro de la cuadrícula, cm) o en su lugar de la mesada. */
  onGrid: boolean;
  gx: number;
  gy: number;
  needle: NeedleState;
}

export interface DipState {
  /** Rumbo del plano del inclinómetro desde +y hacia +x (°). */
  betaDeg: number;
  needle: NeedleState;
}

export interface MagnetState {
  onGrid: boolean;
  gx: number;
  gy: number;
  /** Dirección del polo norte en el plano, desde +x hacia +y (°). */
  deg: number;
}

export interface IronState {
  /** Posición del centro del bloque de acero (cm de la sala). */
  x: number;
  y: number;
}

/** Fuente DC con interruptor, perilla de corriente (límite) y de tensión, y salida con arranque suave. */
export interface SupplyState {
  on: boolean;
  iSet: number;
  vSet: number;
  /** Corriente de salida verdadera (A, con el signo del inversor) y la que pide el circuito. */
  iOut: number;
  /** Instante del último cambio de consigna o de circuito (s). */
  changedT: number;
}

/** Bobina: lados enrollados (4 lados = 1 vuelta), extremos conectados a los bornes, inversor y temperatura del alambre. */
export interface CoilState {
  sides: number;
  leadA: boolean;
  leadB: boolean;
  /** Inversor de doble polo: +1, 0 (abierto) o −1. */
  polarity: number;
  /** Temperatura verdadera del alambre (°C) y de la sala. */
  tempC: number;
  roomC: number;
}

export interface TeslaState {
  on: boolean;
  rangeIdx: number;
}

export type ReadingKindF21 = 'heading' | 'dip' | 'field' | 'current' | 'turns' | 'temperature';

export interface F21Setup {
  site: string;
  magnetOn: boolean;
  mx: number;
  my: number;
  mDeg: number;
  /** Sonda: posición (cm de la cuadrícula para p1; s a lo largo del eje de la bobina para p2), ejes y rango. */
  px: number;
  py: number;
  s: number;
  yaw: number;
  pitch: number;
  rangeIdx: number;
  zeroMode: string;
  /** Brújula: posición sobre la cuadrícula (o fuera). */
  cOnGrid: boolean;
  cx: number;
  cy: number;
  /** Bobina: vueltas, polaridad del inversor y corriente verdadera. */
  N: number;
  polarity: number;
  I: number;
  ironX: number;
  ironY: number;
  /** Solo docente: campo verdadero en el punto (µT) y temperatura del alambre. */
  trueB: number;
  tempC: number;
}

export interface ReadingF21 {
  id: string;
  trialId: string;
  kind: ReadingKindF21;
  instrumentId: string;
  value: number;
  unit: '°' | 'µT' | 'A' | '—' | '°C';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  /** Sonda (p1/p2), brújula u otro destino. */
  target?: string;
  aux?: number | null;
  setup?: Partial<F21Setup>;
  configVersion: number;
}

export interface SafetyStateF21 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface SiteF21 {
  /** Componente horizontal (µT), vertical hacia abajo (µT, negativa hacia arriba) y declinación (° desde +y hacia +x). */
  bh: number;
  bDown: number;
  decl: number;
}

export interface F21Params {
  dtS: number;
  /** 'CURRICULAR': instrumentos ideales y sin fricción; 'REALISTIC': corrimientos, ruido, retardo y fricción del pivote. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  site: string;
  sites: Record<string, SiteF21>;
  /** Imán de barra: momento (A·m²), largo (cm), sección (cm), separación de polos efectiva (fracción del largo), suavizado (cm). */
  magnet: { m: number; len: number; w: number; h: number; poleFrac: number; epsCm: number };
  /** Bloque de acero: volumen (m³) y susceptibilidad efectiva de su dipolo inducido (adimensional, esfera de μr alto ⇒ 3). */
  iron: { volM3: number; chiEff: number };
  /** Brújula y aguja del inclinómetro: ω₀² por tesla (rad/(s²·T)), amortiguamiento ζ, fricción del pivote (°), resolución (°). */
  needle: { kPerT: number; zeta: number; frictionDeg: number; tiltFrictionDeg: number; resDeg: number; dialGapMm: number };
  /** Teslámetro: rangos (µT), resolución por rango (µT), ruido (µT), corrimiento sin cero (µT), retardo (s), blindaje de la funda. */
  tesla: { ranges: number[]; res: number[]; noise: number; offset: number; tauS: number; shield: number; settleS: number };
  /** Bobina: lado (m), diámetro del alambre (mm), paso entre vueltas (mm), lados máximos, resistencia de cables y amperímetro (Ω). */
  coil: { a: number; wireMm: number; pitchMm: number; maxSides: number; rExtra: number; rho20: number; alpha: number };
  /** Calor del alambre: capacidad por metro (J/(K·m)), disipación por metro (W/(K·m)), corte térmico y rearme (°C). */
  heat: { cPerM: number; hPerM: number; tripC: number; resetC: number };
  /** Fuente: corriente máxima (A), tensión máxima (V), rampa (A/s). */
  supply: { iMax: number; vMax: number; slewAps: number };
  /** Amperímetro y termopar: resolución. */
  ammeterRes: number;
  thermoRes: number;
  noiseFactor: number;
  uB: { fieldUT: number; deg: number; amp: number; tempC: number; posCm: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía del alambre desde el inicio (J): calor guardado − calor inicial − trabajo eléctrico + calor cedido = 0. */
export interface EnergyLedger {
  u0: number;
  work: number;
  lost: number;
}

export interface F21World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F21Params;
  mode: string;
  objects: Record<string, F21Object>;
  /** Cuadrícula nivelada con sus tornillos (fuera de nivel: la brújula roza). */
  gridLevel: boolean;
  compass: CompassState;
  dip: DipState;
  magnet: MagnetState;
  iron: IronState;
  /** Carro X/Y de la sonda 1 (cm desde el centro de la cuadrícula) y posición de la sonda 2 en el eje de la bobina (cm). */
  carriage: { gx: number; gy: number };
  probe2S: number;
  probes: Record<ProbeId, ProbeState>;
  tesla: TeslaState;
  supply: SupplyState;
  coil: CoilState;
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF21>;
  readingOrder: string[];
  safety: SafetyStateF21;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedger;
  initialTotals: { massKg: number };
}
