/**
 * Estado del mundo de F13 — movimiento armónico simple: masa-resorte y péndulo. Datos puros, serializables y
 * deterministas.
 *
 * Unidades declaradas (regla de §3): la sala en cm (1 unidad 3D = 1 cm). El dominio integra en SI: la elongación del
 * resorte en m, su velocidad en m/s, las masas en kg, k en N/m, los ángulos del péndulo SIEMPRE en radianes y la
 * longitud del péndulo en m. Las lecturas conservan la unidad del instrumento: m del detector de movimiento, s de la
 * fotopuerta y de las crestas del registro, g de la balanza, cm de la regla y grados del transportador.
 */
import type { Pose, Severity, SimEvent } from '../entities/types';

export type { Pose, Severity, SimEvent };

export type F13ObjKind =
  | 'stand' | 'spring' | 'hanger' | 'rack' | 'vane' | 'jack' | 'sensor' | 'guard' | 'reference' | 'logger' | 'balance'
  | 'pstand' | 'pivot' | 'bob' | 'protractor' | 'scale' | 'gate';

export type CalibrationStatus = 'verified' | 'hypothetical' | 'pending';

export interface F13Object {
  id: string;
  kind: F13ObjKind;
  pose: Pose;
  support: string;
  movable: boolean;
}

export type GuardPos = 'off' | 'ring' | 'beam';
export type RefPos = 'aside' | 'near' | 'far';
export type StandId = 'spring' | 'pendulum';

/** Oscilador masa-resorte vertical. `x` es la elongación (m, hacia abajo positiva) desde el largo natural. */
export interface SpringState {
  onHook: boolean;
  /** Pestillo del gancho cerrado (sin él el resorte se zafa con carga y oscilación, F13-E01). */
  latched: boolean;
  /** Portamasas colgado del resorte (si no, está en el soporte de masas o en la balanza). */
  hanger: boolean;
  /** Discos ranurados de 50 g sobre el portamasas (los demás en el soporte o en la balanza). */
  disks: number;
  /** Excentricidad de la pila de discos (cm, F13-E17). */
  offsetCm: number;
  vane: boolean;
  x: number;
  v: number;
  /** La mano sostiene la masa (desplazada) o no. */
  held: boolean;
  /** Balanceo lateral de la masa (rad) y su velocidad angular (rad/s): solo con carga excéntrica. */
  sway: number;
  swayV: number;
  /** La masa se cayó (resorte zafado o desmontaje inseguro) y descansa sobre la protección o el sensor. */
  fallen: boolean;
  /** Hundimiento del gancho por el soporte sin asegurar (cm, F13-E28). */
  driftCm: number;
  /** Última suelta: desplazamiento desde el equilibrio (m), velocidad (m/s) e instante (s). */
  releaseAmp: number;
  releaseV: number;
  releaseT: number;
  /** Impulso extra por cambiar la carga en movimiento (F13-E06) en el ensayo en curso. */
  jolted: boolean;
}

export interface SensorState {
  connected: boolean;
  /** Altura del gato elevador (cm) e inclinación del sensor sobre él (°). */
  jackCm: number;
  tiltDeg: number;
  guard: GuardPos;
  /** Cero y escala propios del transductor; `zeroed`/`calibrated` tras el contraste con la referencia. */
  offset: number;
  scale: number;
  zeroed: boolean;
  calibrated: boolean;
  rangeIdx: number;
  rateHz: number;
  /** Hasta cuándo el sensor no está estable (s) tras conectarlo, moverlo o cambiar su rango. */
  settleUntil: number;
  /** Golpeado por la masa al caer sin protección. */
  damaged: boolean;
}

export interface Sample {
  t: number;
  d: number;
}

/** Un registro del detector de movimiento: muestras (t relativo al inicio, distancia mostrada en m). */
export interface MotionRun {
  id: number;
  t0: number;
  t1: number;
  rateHz: number;
  rangeIdx: number;
  /** Carga al empezar: discos, aleta y masa verdadera (kg, solo docente). */
  disks: number;
  vane: boolean;
  massKg: number;
  samples: Sample[];
  /** Banderas del registro (configuración cambiada, empujón, sin sensor, referencia en el haz…). */
  flags: string[];
  /** Desplazamiento inicial (m) de la suelta dentro del registro, o null si no hubo suelta. */
  releaseAmp: number | null;
  /** Instante de la suelta relativo al inicio del registro (s), o null. */
  releaseT: number | null;
  /** Subpasos transcurridos desde el inicio (las tasas dividen 200 Hz: cada muestra cae en un subpaso). */
  sub: number;
  pushed: boolean;
  trial: number;
}

export interface PendulumState {
  /** Longitud efectiva pivote–centro del balín (m). */
  L: number;
  /** Ángulo en el plano del transportador y transversal (rad) con sus velocidades (rad/s). */
  theta: number;
  omega: number;
  phi: number;
  phiDot: number;
  held: boolean;
  /** Ángulo y velocidad de la última suelta (rad, rad/s). */
  releaseTheta: number;
  releaseOmega: number;
  releaseT: number;
  /** Componente transversal de la última suelta (rad). */
  releasePhi: number;
  /** Longitud cambiada con el péndulo oscilando (F13-E13) desde la última suelta. */
  lengthChanged: boolean;
  /** El balín golpeó la fotopuerta desde la última suelta (F13-E39). */
  impact: boolean;
  /** Deriva del pivote por el soporte sin asegurar (cm, F13-E28). */
  driftCm: number;
}

export interface GateState {
  connected: boolean;
  /** Altura del haz sobre la mesada (cm). */
  z: number;
  /** Comienzos de interrupción del haz (s) desde la última suelta. */
  blocks: number[];
  blocked: boolean;
  /** Posición x del balín respecto del haz en el subpaso anterior (cm). */
  lastX: number;
}

export interface BalanceState {
  item: 'hanger' | 'disks' | null;
  tared: boolean;
  offsetG: number;
}

/** Copia del montaje en un instante (va con cada lectura). */
export interface F13Setup {
  disks: number;
  vane: boolean;
  rateHz: number;
  range: number;
  run: number;
  L: number;
  /** Solo docente: masa verdadera (kg), elongación de equilibrio (m) y amplitud angular actual (°). */
  trueM: number;
  trueXeq: number;
  trueAmpDeg: number;
}

export type ReadingKindF13 = 'distance' | 'crest' | 'period' | 'angle' | 'length' | 'mass';

export interface ReadingF13 {
  id: string;
  trialId: string;
  kind: ReadingKindF13;
  instrumentId: string;
  value: number;
  unit: 'm' | 's' | '°' | 'cm' | 'g';
  resolution: number;
  uncertainty: number;
  t: number;
  tick: number;
  sourceObjectIds: string[];
  qualityFlags: string[];
  /** Valor físico que correspondía (solo docente; nunca en evaluación). */
  trueValue: number;
  valid?: boolean;
  /** Qué se midió: 'eq', 'crest', 'gate', 'release', 'top'/'bottom', 'hanger'/'disks'. */
  target?: string;
  /** Cresta: número de cresta dentro del registro y distancia mostrada en ella (m). */
  index?: number;
  aux?: number | null;
  /** Registro del detector (crestas) y carga con que se tomó la lectura. */
  run?: number;
  disks?: number;
  vane?: boolean;
  /** Longitud del péndulo (m) con que se tomó la lectura. */
  L?: number;
  setup?: Partial<F13Setup>;
  configVersion: number;
}

export interface SafetyStateF13 {
  ppe: { coat: boolean; goggles: boolean; shoes: boolean; hair: boolean };
  block: { code: string; since: number } | null;
  stoppedByTeacher: boolean;
}

export interface F13Params {
  dtS: number;
  subSteps: number;
  /** 'CURRICULAR': resorte y péndulo ideales (sin rozamiento ni ruido); 'REALISTIC': pérdidas y sensores reales. */
  scientificMode: 'CURRICULAR' | 'REALISTIC';
  g: number;
  /** Resorte: constante (N/m), masa propia (kg), largo natural (cm) y límite elástico (m). */
  k: number;
  springMass: number;
  L0cm: number;
  xMax: number;
  /** Masas verdaderas (kg): portamasas, cada disco, aleta. */
  hangerKg: number;
  diskKg: number[];
  vaneKg: number;
  /** Rozamiento viscoso del aire con la masa (N·s/m) y el que agrega la aleta. */
  bAir: number;
  bVane: number;
  /** Péndulo: rozamiento angular (1/s), masa y radio del balín. */
  cPend: number;
  bobKg: number;
  bobRcm: number;
  /** Detector de movimiento: rangos (m), mínimo (m), resolución (m), ruido (m), tiempo de estabilización (s). */
  sensor: { ranges: number[]; minM: number; resM: number; noiseM: number; settleS: number; offsetM: number; uncalScale: number };
  rates: number[];
  gateResS: number;
  balance: { resG: number; offsetG: number };
  scaleResCm: number;
  protractorResDeg: number;
  /** Distancia entre el plano del hilo y la regla de la varilla (cm): da el paralaje. */
  scaleGapCm: number;
  /** Separación del transportador detrás del hilo (cm) y su radio de lectura (cm). */
  protractorGapCm: number;
  protractorRcm: number;
  /** Deriva máxima de los soportes sin asegurar (cm). */
  driftMaxCm: number;
  noiseFactor: number;
  uB: { sensorM: number; gateS: number; balanceG: number; scaleCm: number; protractorDeg: number };
  calibration: Record<string, CalibrationStatus>;
}

export interface F13World {
  timeS: number;
  tick: number;
  seed: number;
  rng: number;
  params: F13Params;
  mode: string;
  objects: Record<string, F13Object>;
  spring: SpringState;
  sensor: SensorState;
  /** Placa de referencia vertical: a un costado o sobre el sensor a 0,25 m o 0,50 m. */
  reference: RefPos;
  /** Registro en curso y registros guardados. */
  recording: number | null;
  runs: Record<number, MotionRun>;
  runOrder: number[];
  pendulum: PendulumState;
  gate: GateState;
  balance: BalanceState;
  secured: Record<StandId, boolean>;
  trial: number;
  configVersion: number;
  readings: Record<string, ReadingF13>;
  readingOrder: string[];
  safety: SafetyStateF13;
  events: SimEvent[];
  evidence: Record<string, number>;
  scenarios: string[];
  ppe: boolean;
  /** Energía mecánica (J) del resorte y del péndulo al soltar: balance con la disipación. */
  energy: { spring0: number; springLost: number; pend0: number; pendLost: number };
  initialTotals: { massKg: number };
}
