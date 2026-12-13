/**
 * Estado del mundo de F15 — ondas mecánicas, rapidez del sonido y pulsaciones. Datos puros, serializables y
 * deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio integra en SI: el desplazamiento
 * transversal de la cuerda en m, la tensión en N, μ en kg/m, la longitud en m, el tiempo en s, las frecuencias en Hz,
 * la presión acústica en Pa y la temperatura del aire en °C (las diferencias de temperatura en K, que valen lo mismo).
 * Las fases SIEMPRE en radianes. Las lecturas conservan la unidad del instrumento: N del dinamómetro, g de la balanza,
 * cm de la regla, s del registrador, mm de los sensores ópticos, Hz del generador y del frecuencímetro, Pa del
 * micrófono y °C del termómetro.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F15ObjKind =
  | 'exciter' | 'string' | 'support' | 'dynamometer' | 'ruler' | 'sensor' | 'gauge' | 'balance' | 'spool' | 'generator' | 'tube' | 'speaker' | 'mic'
  | 'cap' | 'thermometer' | 'heater' | 'fork' | 'mallet' | 'logger';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F15Object {
  id: string;
  kind: F15ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

/** Tipo de cuerda montada: A (fina) o B (gruesa). */
export type StringType = 'A' | 'B';

/**
 * Cuerda de L = 2,00 m resuelta con diferencias finitas (salto de rana) en N segmentos. `y` es el desplazamiento
 * transversal (m) en el instante actual y `yp` en el subpaso anterior; el nodo 0 es el extremo del excitador.
 */
export interface StringState {
  mounted: boolean;
  type: StringType;
  /** μ verdadera de la cuerda montada (kg/m) y tensión verdadera (N). */
  mu: number;
  tension: number;
  /** Rotura por sobretensión: accidente, puesto bloqueado hasta montar otra. */
  snapped: boolean;
  /** Extremo lejano: fijo (abrazadera) o libre (anillo sobre varilla lisa). */
  farEnd: 'fixed' | 'free';
  y: number[];
  yp: number[];
  /** Envolvente de |y| en el último paso (m): la escena la dibuja como el borrón de la cuerda. */
  env: number[];
  /** Amortiguamiento verdadero γ (1/s) del modelo y_tt + 2γ y_t = v² y_xx. */
  gamma: number;
  /** Subpaso con que se avanzó por última vez (s): `y − yp` es la velocidad × h. */
  h: number;
  /** En reposo exacto: no se integra (ahorro sin cambiar la física). */
  rest: boolean;
}

/** Excitador mecánico (vibrador) en el extremo izquierdo: senoidal del generador o pulso de la palanca. */
export interface ExciterState {
  on: boolean;
  freqHz: number;
  /** Amplitud del vibrador (mm) y factor de arranque 0…1. */
  ampMm: number;
  drive: number;
  phase: number;
  /** Pulso de la palanca: instante de inicio (s), amplitud (m) y duración (s); start < 0 sin pulso. */
  pulseT0: number;
  pulseA: number;
  pulseW: number;
  changedT: number;
}

export interface SupportState {
  /** Base del soporte lejano asegurada con su traba. */
  secured: boolean;
  /** Corrimiento acumulado del soporte sin asegurar (cm): afloja la tensión. */
  driftCm: number;
}

export interface DynamometerState {
  zeroed: boolean;
  offsetN: number;
  settleUntil: number;
}

export interface BalanceState {
  tared: boolean;
  offsetG: number;
  sampleOn: boolean;
  settleUntil: number;
}

export type SensorId = 's1' | 's2';

/** Sensor óptico de desplazamiento sobre la cuerda (carro sobre el riel de atrás). */
export interface StringSensorState {
  connected: boolean;
  /** Posición del carro (cm desde la abrazadera del excitador). */
  xCm: number;
  tiltDeg: number;
  offsetM: number;
  scale: number;
  zeroed: boolean;
  calibrated: boolean;
  /** Golpeado por la cuerda (F15-E39): queda corrido hasta volver a ponerlo en cero. */
  knocked: boolean;
  settleUntil: number;
}

export interface TubeState {
  /** Tapa del extremo lejano (cerrado: el eco vuelve con la misma polaridad). */
  capped: boolean;
  /** Micrófono 1: distancia de su cápsula a la cara del altavoz (cm) y posición del altavoz en su riel (cm). */
  micCm: number;
  speakerCm: number;
  /** Temperatura verdadera del aire (°C), consigna y estado del calefactor. */
  airC: number;
  heaterOn: boolean;
  setpointC: number;
  /** Temperatura ambiente de la sala (°C). */
  roomC: number;
}

export interface ForkState {
  /** Frecuencia verdadera (Hz). */
  f: number;
  /** Amplitud en el micrófono 2 al golpear (Pa), instante del golpe (s), fase inicial (rad). 0: en reposo. */
  A0: number;
  t0: number;
  ph0: number;
}

export interface MicState {
  connected: boolean;
  settleUntil: number;
}

export interface ThermoState {
  connected: boolean;
  offsetC: number;
  settleUntil: number;
}

export type LoggerInput = 'string' | 'tube' | 'forks';

export interface LoggerState {
  input: LoggerInput;
  rateHz: number;
  /** Disparo armado: el tiempo 0 del registro es el pulso de la palanca o el clic del altavoz. */
  trigger: boolean;
  /** Rango de los sensores ópticos (índice) y ganancia de los micrófonos ('low' ±20 Pa, 'high' ±2 Pa). */
  rangeIdx: number;
  gain: 'low' | 'high';
}

/** Un registro del osciloscopio-registrador: canales muestreados a `rateHz` desde `tStart` (s, relativo a t0). */
export interface WaveRun {
  id: number;
  input: LoggerInput;
  /** Instante del mundo que vale t = 0 (el disparo o el inicio) y del inicio de la captura (s). */
  t0: number;
  tBegin: number;
  tEnd: number;
  /** Ventana de captura automática (s, con disparo) o 0 (manual). */
  window: number;
  rateHz: number;
  /** Instante relativo de la primera muestra (s) y número de muestras tomadas. */
  tStart: number;
  /** Canales en cuentas enteras del conversor (× `lsb`). */
  ch: Record<string, number[]>;
  lsb: Record<string, number>;
  flags: string[];
  triggered: boolean;
  trial: number;
  /** Montaje al empezar: tensión, cuerda, extremo, frecuencia del vibrador, posición de los sensores, del micrófono y del altavoz, temperatura, diapasones golpeados. */
  setup: F15Setup;
  /** Clics del altavoz dentro del registro del tubo: instante, distancia altavoz–micrófono (m), retroceso del altavoz (m), c del aire (m/s), tapa, micrófono fuera. */
  clicks: Array<{ t: number; d: number; s: number; c: number; capped: boolean; outside: boolean }>;
}

export interface F15Setup {
  tension: number;
  stringType: StringType;
  farEnd: 'fixed' | 'free';
  driving: boolean;
  freqHz: number;
  s1Cm: number;
  s2Cm: number;
  micCm: number;
  speakerCm: number;
  capped: boolean;
  airC: number;
  forks: string[];
  rateHz: number;
  run: number;
  /** Solo docente: v verdadera de la cuerda, c verdadera del aire y frecuencias verdaderas de los diapasones. */
  trueV: number;
  trueC: number;
  trueF1: number;
  trueF2: number;
}

export type ReadingKindF15 = 'tension' | 'mass' | 'ruler' | 'drive' | 'arrival' | 'amplitude' | 'temperature' | 'frequency' | 'envelope';

export interface ReadingF15 {
  id: string;
  trialId: string;
  kind: ReadingKindF15;
  instrumentId: string;
  value: number;
  unit: 'N' | 'g' | 'cm' | 'Hz' | 's' | 'mm' | '°C' | 'Pa';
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
  /** Canal del registro (s1, s2, m1, m2) y número de pulso o de máximo. */
  channel?: string;
  index?: number;
  /** Signo del pulso (+1/−1), amplitud del máximo de la envolvente (Pa) o instante del máximo (s). */
  aux?: number | null;
  run?: number;
  setup?: Partial<F15Setup>;
  configVersion: number;
}

export interface SafetyStateF15 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F15Params {
  dtS: number;
  /** Segmentos de la cuerda y número de Courant máximo (CFL ≤ 1). */
  segments: number;
  courantMax: number;
  /** 'CURRICULAR': cuerda casi sin pérdidas, c lineal en T, sensores ideales; 'REALISTIC': pérdidas, c por √T y sensores reales. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  /** Longitud de la cuerda entre abrazaderas (m) y μ nominal de cada tipo (kg/m). */
  L: number;
  muA: number;
  muB: number;
  /** Desvío de μ frente al nominal en modo realista (relativo). */
  muSpread: number;
  /** Tensión máxima del tensor (N), de rotura (N) y bajo la cual la cuerda queda floja (N). */
  tensionMax: number;
  tensionBreak: number;
  tensionSlack: number;
  /** Amortiguamiento γ de la cuerda (1/s). */
  gamma: number;
  /** Vibrador: frecuencia máxima (Hz), amplitud máxima (mm) y rampa de arranque (s). */
  freqMax: number;
  ampMaxMm: number;
  rampS: number;
  /** Pulso de la palanca: duración (s) y amplitud por defecto (m). */
  pulseW: number;
  pulseA: number;
  /** Sensores ópticos: rangos (±m), resolución (m), ruido (m), cero sin hacer (m), escala sin calibrar, holgura al cabezal (m). */
  sensor: { ranges: number[]; resM: number; noiseM: number; offsetM: number; uncalScale: number; gapM: number; settleS: number };
  /** Dinamómetro: rango (N), resolución (N), cero sin hacer (N), estabilización (s). */
  dyn: { rangeN: number; resN: number; offsetN: number; settleS: number };
  /** Balanza: resolución (g), tara sin hacer (g), estabilización (s); muestra de 1,000 m de cuerda. */
  balance: { resG: number; offsetG: number; settleS: number; sampleM: number };
  rulerResCm: number;
  /** Separación índice–escala de la regla (cm): da el paralaje. */
  rulerGapCm: number;
  /** Tubo: largo (m), radio (m), latencia del altavoz (s), presión de referencia del clic (Pa·m), ancho del clic (s). */
  tube: { L: number; latencyS: number; clickPaM: number; clickSigmaS: number; noisePa: number; ambientPa: number };
  /** Micrófonos: rango por ganancia (Pa) y resolución (Pa). */
  mic: { rangeLow: number; rangeHigh: number; resLow: number; resHigh: number; settleS: number };
  thermo: { resC: number; offsetC: number; settleS: number; tauHeatS: number; tauCoolS: number; maxC: number; minC: number };
  /** Diapasones: frecuencia del 1, del 2 sin jinete (Hz) y corrimiento por mm de jinete (Hz/mm), amplitud por golpe (Pa), decaimiento τ (s). */
  forks: { f1: number; f2Base: number; riderHzPerMm: number; riderMaxMm: number; ampPa: number; tauS: number };
  rates: number[];
  noiseFactor: number;
  uB: { dynN: number; massG: number; rulerCm: number; thermoC: number; freqHz: number };
  calibration: Record<string, CalibrationStatus>;
}

/** Libro de energía de la cuerda desde la última reposición (J): E − E₀ − W_excitador + Q_amortiguamiento = 0. */
export interface EnergyLedger {
  e0: number;
  work: number;
  heat: number;
}

export interface F15World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F15Params;
  mode: string;
  objects: Record<string, F15Object>;
  string: StringState;
  exciter: ExciterState;
  support: SupportState;
  dyn: DynamometerState;
  balance: BalanceState;
  sensors: Record<SensorId, StringSensorState>;
  /** Bloque patrón de calibración en su asiento bajo el riel de los sensores. */
  gaugeIn: boolean;
  /** Asiento del bloque: 0 junto al excitador, 1 junto al tensor. */
  gaugeSeat: number;
  /** μ verdadera de cada tipo de cuerda (kg/m). */
  muTrue: Record<StringType, number>;
  tube: TubeState;
  forks: { fork1: ForkState; fork2: ForkState; riderMm: number };
  mics: { mic1: MicState; mic2: MicState };
  thermo: ThermoState;
  logger: LoggerState;
  recording: number | null;
  runs: Record<number, WaveRun>;
  runOrder: number[];
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF15>;
  readingOrder: string[];
  safety: SafetyStateF15;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  energy: EnergyLedger;
  /** Calor total disipado en la cuerda desde el inicio (J). */
  thermal: number;
  initialTotals: { massKg: number };
}
